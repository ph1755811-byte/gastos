// Supabase Edge Function "pluggy-sync": busca as transações do Meu Pluggy (Open Finance)
// e concilia com o app, sem duplicar. Roda pelo agendamento (a cada 6 h) ou pelo botão
// "Sincronizar agora" do app. O Client Secret fica no Supabase Vault e nunca sai do servidor.
// Configuração na publicação: "Verify JWT" DESLIGADO (a própria função confere o usuário ou o agendamento).

const PLUGGY = 'https://api.pluggy.ai';
const SUPABASE_URL = 'https://hrlgsxezabxrlxlgwdus.supabase.co';
const PUBLISHABLE_KEY = 'sb_publishable_rLXcwNdb7Ml4yWco6G1P-w_l0-ApZIx';
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, content-type, apikey, x-cron-secret',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

// ------------------------------------------------------------------ regras (iguais às do app)
const round2 = (v) => Math.round((Number(v) || 0) * 100) / 100;
const pad = (n) => String(n).padStart(2, '0');
export function addDays(iso, n) {
  const [y, m, d] = iso.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
}
export function diffDays(a, b) {
  const [ay, am, ad] = a.split('-').map(Number), [by, bm, bd] = b.split('-').map(Number);
  return Math.round((Date.UTC(ay, am - 1, ad) - Date.UTC(by, bm - 1, bd)) / 864e5);
}
export function hojeBR() {
  const t = new Date(Date.now() - 3 * 3600e3);
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
}
/** "2026-12-10T00:00:00.000Z" -> "2026-12-10"; horários reais são convertidos para o horário de Brasília. */
export function dataBR(iso) {
  if (!iso) return null;
  const d = new Date(iso);
  if (d.getUTCHours() === 0 && d.getUTCMinutes() === 0 && d.getUTCSeconds() === 0 && d.getUTCMilliseconds() === 0) return String(iso).slice(0, 10);
  const t = new Date(d.getTime() - 3 * 3600e3);
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
}
export function merchantKey(desc) {
  let s = String(desc || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  s = s.replace(/parcela \d+\/\d+/g, '');
  s = s.split(' - ').slice(0, 2).join(' ');
  s = s.replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim();
  return s.split(' ').slice(0, 6).join(' ');
}

// Categorias do Pluggy (quando vierem) -> categorias do app. O que não estiver aqui vai para "Conciliar".
const CATEGORIAS_PLUGGY = [
  [/supermarket|groceries|supermercado/i, 'Mercado'],
  [/food delivery|delivery/i, 'Delivery'],
  [/restaurant|bars|eating out|restaurante/i, 'Restaurante'],
  [/bakery|padaria/i, 'Padaria'],
  [/pharmac|drugstore|farmacia|farmácia/i, 'Farmácia'],
  [/gas station|fuel|combust/i, 'Combustível'],
  [/taxi|ride|uber|public transport|transporte/i, 'Transporte'],
  [/streaming|subscription|assinatura/i, 'Assinaturas'],
  [/salary|salario|salário|payroll/i, 'Salário'],
  [/credit card payment|pagamento (d[aeo] )?fatura/i, 'Pagamento de fatura'],
  [/health|hospital|clinic|dentist|saude|saúde/i, 'Saúde'],
  [/education|school|course|educa/i, 'Educação'],
  [/electricity|water|internet|telecom|utilities|energia/i, 'Contas da casa'],
  [/rent|aluguel/i, 'Moradia'],
  [/investment|investimento/i, 'Investimentos'],
];
// Padrões fixos da família (iguais aos do app): valem antes das regras aprendidas.
const semAcento = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const FIXOS = [
  [/ifood|\bifd\b|keeta|uber ?eats/, 'Delivery', ['delivery']],
  [/\buber\b|uber ?rides|\*uber|(^|[^\d])99 ?(app|pop|taxi|tecnologia|\*)|99app|^99 /, 'Uber e táxi', ['uber', 'taxi']],
];
export function categoriaFixa(desc, categorias) {
  const d = ' ' + semAcento(desc) + ' ';
  if (d.split(' - ').length > 1 && /transfer|pix/.test(d)) return null;   // Pix para a empresa não é corrida
  const f = FIXOS.find(([re]) => re.test(d)); if (!f) return null;
  const [, alvo, apelidos] = f;
  if (!categorias || categorias.includes(alvo)) return alvo;
  return categorias.find((c) => apelidos.some((a) => semAcento(c).includes(a))) || null;
}
// <classificador> — este bloco é copiado igual para a função pluggy-sync (não use nada de fora dele)
const semAcentoC = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const SEPARADOR_DESC = /\s+-\s+|\s*\|\s*/;
/** Nome da pessoa num Pix/transferência do Nubank ("Transferência enviada pelo Pix - FULANO - ..." ou "...pelo Pix|FULANO"). */
export function pessoaDoPix(desc) {
  const d = String(desc || '');
  if (!/\b(transfer[eê]ncia|pix|ted|doc)\b/i.test(d)) return null;
  const partes = d.split(SEPARADOR_DESC).map(x => x.trim());
  return partes.length >= 2 && /[a-z]/i.test(partes[1]) ? partes[1] : null;
}
// tipo do lançamento que o banco põe antes do nome
const TIPOS_LANC = /^(compra (no|de) (debito|credito)|compra|pagamento (efetuado|de boleto|boleto)?|pagamento|transferencia (enviada|recebida)( pelo pix)?|pix (enviado|recebido)|debito automatico|boleto)$/;
// prefixos de maquininha / intermediador e sufixos que não ajudam a achar a loja
const PREFIXOS_MAQ = /^(mp|mercadopago|pag|pg|pgto|ec|sumup|sum|ifd|pagseguro|ps|stone|cielo|getnet|rede|picpay|ppro|dl|ebanx|paypal|htm|hotmart|ame|cw|lj)\s*\*\s*/;
const RUIDO_LOJA = /\b(ltda|me|epp|eireli|s ?\/? ?a|sa|cia|comercio de|com de|com|ind|lj|loja|filial|unid|unidade|br|bra|brasil|sao paulo|sp|rj|go|mg|df)\b|\b(lj)?\d+\b/g;
/** "Compra no débito|MP *YURIFRUTARIA LJ22" -> "yurifrutaria" (nome da loja, sem acento, sem códigos) */
export function nomeLoja(desc) {
  const partes = String(desc || '').split(SEPARADOR_DESC).map(x => semAcentoC(x).trim()).filter(Boolean);
  let n = partes.length > 1 && TIPOS_LANC.test(partes[0]) ? partes[1] : partes.length > 1 ? partes.slice(0, 2).join(' ') : (partes[0] || '');
  n = n.replace(PREFIXOS_MAQ, '').replace(/\*/g, ' ').replace(RUIDO_LOJA, ' ').replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim();
  return n;
}
export const DICIONARIO = [
  [/\b(uber ?eats|ifood|ifd|rappi|ze delivery|keeta|aiqfome|james delivery)\b/, 'Delivery'],
  [/\b(uber|99 ?(app|pop|taxi|tecnologia)|99app|cabify|indriver|taxi)\b/, 'Uber e táxi'],
  [/\b(netflix|spotify|disney|hbo|max\.com|globoplay|prime video|primevideo|youtube|deezer|paramount|crunchyroll|apple tv|telecine|star\+)\b/, 'Streaming'],
  [/\b(apple\.com|icloud|google (one|storage|play)|microsoft|openai|chatgpt|anthropic|claude\.ai|canva|dropbox|adobe|amazon prime|kindle unlimited)\b/, 'Assinaturas'],
  [/\b(drogasil|droga ?raia|raia|pague menos|panvel|drogaria|farmacia|pacheco|ultrafarma|onofre|drogao|nissei)\b/, 'Farmácia'],
  [/\b(carrefour|assai|atacadao|pao de acucar|extra|supermercado|supermerc|mercado(?! ?(livre|pago))|mercadinho|hortifruti|sacolao|sams club|oxxo|dia brasil|big bompreco|savegnago|guanabara|zaffari|condor|tenda atacado|fort atacadista)\b/, 'Mercado'],
  [/\b(padaria|panificadora|confeitaria)\b/, 'Padaria'],
  [/\b(acougue|casa de carnes|boutique de carnes)\b/, 'Açougue'],
  [/\b(starbucks|cafeteria|cafe|coffee|kopenhagen|cacau show|sorveteria|lanchonete|pastelaria)\b/, 'Lanches e café'],
  [/\b(mc ?donalds|burger king|bk brasil|subway|outback|habibs|giraffas|coco bambu|madero|spoleto|china in box|kfc|pizza|pizzaria|restaurante|churrascaria|sushi|hamburgueria|bistro|cantina)\b/, 'Restaurantes'],
  [/\b(bar|boteco|choperia|cervejaria|pub)\b/, 'Bares'],
  [/\b(posto|shell|ipiranga|petrobras|br mania|auto posto|combustivel|gasolina|ale combust|raizen)\b/, 'Combustível'],
  [/\b(sem parar|veloe|conectcar|move mais|estapar|estacionamento|pedagio|parking|zona azul)\b/, 'Estacionamento e pedágio'],
  [/\b(oficina|auto pecas|autopecas|borracharia|lava ?jato|lava rapido|mecanica|pneus)\b/, 'Manutenção do carro'],
  [/\b(detran|ipva|licenciamento)\b/, 'IPVA e licenciamento'],
  [/\b(vivo|claro|tim|oi movel|telefonica|recarga)\b/, 'Celular'],
  [/\b(net virtua|fibra|internet|provedor|desktop sa|brisanet|algar)\b/, 'Internet'],
  [/\b(cemig|enel|cpfl|copel|light sa|neoenergia|coelba|celpe|cosern|equatorial|energisa|elektro|celesc|rge|energia eletrica)\b/, 'Energia'],
  [/\b(sabesp|copasa|sanepar|embasa|cedae|aguas do|saneamento|compesa|caesb|cagece)\b/, 'Água'],
  [/\b(comgas|naturgy|ultragaz|liquigas|supergasbras|gas)\b/, 'Gás'],
  [/\b(condominio)\b/, 'Condomínio'],
  [/\b(aluguel|imobiliaria|quinto andar|quintoandar)\b/, 'Aluguel'],
  [/\b(iptu)\b/, 'IPTU'],
  [/\b(smart ?fit|bluefit|bodytech|selfit|gympass|wellhub|totalpass|academia|crossfit|pilates)\b/, 'Academia'],
  [/\b(unimed|amil|bradesco saude|sulamerica|hapvida|notredame|plano de saude|porto saude)\b/, 'Plano de saúde'],
  [/\b(odonto|dentista|clinica odonto|ortodont)\b/, 'Dentista'],
  [/\b(hospital|clinica|laboratorio|lab |exame|consulta|medic|fleury|dasa|hermes pardini|psicolog|fisioterap)\b/, 'Saúde'],
  [/\b(boticario|natura|sephora|avon|eudora|salao|barbearia|cabeleireir|manicure|estetica|beleza)\b/, 'Beleza e cuidados'],
  [/\b(petz|cobasi|petshop|pet shop|veterinari|racao|petlove)\b/, 'Pets'],
  [/\b(renner|c&a|cea|riachuelo|zara|centauro|nike|adidas|netshoes|havaianas|hering|marisa|youcom|shein|calcados|sapataria)\b/, 'Vestuário'],
  [/\b(kabum|fast shop|samsung|apple store|dell|lenovo|pichau|terabyte)\b/, 'Eletrônicos'],
  [/\b(leroy|telhanorte|c&c|cec|obramax|madeireira|deposito|material de construcao|materiais de construcao|casa do construtor|tintas|ferragens|cimento)\b/, 'Material de construção'],
  [/\b(tok ?stok|tokstok|madeira ?madeira|mobly|ikea|etna|moveis|marcenaria|planejados)\b/, 'Móveis e planejados'],
  [/\b(camicado|casa ?e ?video|havan|decor)\b/, 'Casa e decoração'],
  [/\b(mercado ?livre|mercadolivre|amazon|amzn|shopee|magalu|magazine luiza|americanas|aliexpress|temu|casas bahia|ponto frio|submarino|olist)\b/, 'Compras'],
  [/\b(latam|gol linhas|voegol|azul linhas|voeazul|airbnb|booking|decolar|hotel|pousada|hostel|123 ?milhas|maxmilhas|cvc|rodoviaria|buser|clickbus)\b/, 'Viagem'],
  [/\b(cinema|cinemark|ingresso|sympla|eventim|ticket|teatro|show|parque)\b/, 'Lazer'],
  [/\b(escola|colegio|faculdade|universidade|mensalidade escolar)\b/, 'Escola'],
  [/\b(curso|udemy|alura|hotmart|coursera|duolingo|livraria|saraiva)\b/, 'Cursos'],
  [/\b(creche|bercario|fralda)\b/, 'Creche e babá'],
  [/\b(infantil|brinquedo|brinquedos|ri happy|pbkids|baby|bebe)\b/, 'Filhos'],
  [/\b(diarista|faxina|faxineira|passadeira)\b/, 'Diarista'],
  [/\b(pedreiro|encanador|eletricista|pintor|gesseiro|azulejista|serralheiro|vidraceiro|marceneiro|servente|mao de obra)\b/, 'Mão de obra'],
  [/\b(igreja|paroquia|dizimo|dizimos|oferta|ofertas|congregacao|assembleia de deus|ministerio)\b/, 'Dízimos e ofertas'],
  [/\b(doacao|doacoes|vakinha|vaquinha|abrinq|unicef|msf|medicos sem fronteiras|cruz vermelha|apoia\.se|catarse)\b/, 'Doações'],
  [/\b(seguro|seguradora|porto seguro|azul seguros|tokio marine|mapfre|allianz)\b/, 'Seguros'],
  [/\b(tarifa|anuidade|pacote de servicos|cesta de servicos)\b/, 'Tarifas bancárias'],
  [/\b(juros|multa|iof|encargos|mora)\b/, 'Juros e multas'],
  [/\b(darf|gps|das |simples nacional|receita federal|imposto|tributo)\b/, 'Impostos e taxas'],
  [/\b(emprestimo|financiamento|consorcio|parcela do contrato)\b/, 'Empréstimos e financiamentos'],
];

// pedaços de palavra (nomes abreviados ou grudados, como "PADAR E CONFE", "DROGA RAPHAEL", "YURIFRUTARIA")
export const RADICAIS = [
  [/(padar|panif|confeit|\bconfe\b|\bpaes\b|\bpao\b|biscoit)/, 'Padaria'],
  [/(drog|farma|\bdrogs?\b|manipula)/, 'Farmácia'],
  [/(frutar|hortifr|sacolao|verdur|quitand|\bfeira\b|frutas)/, 'Hortifruti'],
  [/(acoug|carnes|frigorif|\bcasa de carne)/, 'Açougue'],
  [/(supermerc|mercad(?!o ?(livre|pago))|mercear|armazem|atacad|emporio|condiment|distribuidora|minimerc|\bmerc\b)/, 'Mercado'],
  [/(marmit|restaur|\brest\b|churrasc|pizz|burger|hamburg|espetin|self ?service|buffet|cozinha|grill|sushi|temaki|comida|refeic|\bbistro|lanchonete|bar e rest)/, 'Restaurantes'],
  [/(salgad|lanch|pastel|caldo de cana|\bacai|sorvet|gelat|doceria|\bdoces\b|cafeter|\bcafe\b|bombonier|conveniencia|tapioca|\bcoxinha)/, 'Lanches e café'],
  [/(\bbar\b|boteco|choper|cervej|adega|tabacaria)/, 'Bares'],
  [/(\bposto\b|auto posto|combust|\bgas station)/, 'Combustível'],
  [/(estacion|\bpark|pedagio)/, 'Estacionamento e pedágio'],
  [/(petshop|pet shop|agropet|\bpet\b|racao|veterin)/, 'Pets'],
  [/(barbear|cabelei|salao|manicure|estetic|cosmetic|perfum)/, 'Beleza e cuidados'],
  [/(otica|oculos|clinic|laborat|odonto|hospital|\bmed\b|medic)/, 'Saúde'],
  [/(papelar|livrar)/, 'Educação'],
  [/(roupa|modas|\bmoda\b|calcad|confecc|boutique|magazine)/, 'Vestuário'],
  [/(lava ?jato|auto pecas|autopecas|auto eletric|mecanic|borrach|pneu|oficina)/, 'Manutenção do carro'],
  [/(material de constr|mat constr|madeir|ferrag|ferragist|eletrica|hidraulic|tintas|vidrac|marmor)/, 'Material de construção'],
];
/** Só pelos pedaços de palavra do nome (para Pix: "GONCALVES MARMITEX" é restaurante; "UBER DO BRASIL" não é corrida). */
const PIX_COMERCIO = /(\b(ltda|me|epp|eireli)\b|marmit|restaur|padar|panif|drogaria|farmac|lanchonete|supermerc|mercadinho|mercearia|acougue|hortifr|frutaria|pizzar|churrascar|\bposto\b|pet ?shop|barbearia|lava ?jato|auto ?pecas|material de constr)/;
export function categoriaPorRadical(desc) {
  const n = ' ' + nomeLoja(desc) + ' ';
  if (n.trim().length < 3) return null;
  if (pessoaDoPix(desc) && !PIX_COMERCIO.test(semAcentoC(String(desc)))) return null;   // Pix a pessoa: só com cara de comércio
  for (const [re, c] of RADICAIS) if (re.test(n)) return c;
  return null;
}
/** Categoria pela loja: dicionário de marcas, depois pedaços de palavra. Para Pix, só pedaços de palavra. */
export function categoriaPorLoja(desc) {
  if (pessoaDoPix(desc)) return categoriaPorRadical(desc);
  const d = ' ' + semAcentoC(String(desc || '').replace(/\|/g, ' - ')) + ' ';
  for (const [re, c] of DICIONARIO) if (re.test(d)) return c;
  const n = ' ' + nomeLoja(desc) + ' ';
  if (n.trim().length < 3) return null;
  for (const [re, c] of RADICAIS) if (re.test(n)) return c;
  return null;
}
// saldo que o banco repassa de uma fatura para a outra (atraso, saldo anterior, fatura parcelada):
// repete compras que já foram contadas, então é movimentação, não gasto. O "Crédito de atraso" é o par dele
// (fecha a fatura antiga) e também não é pagamento nem estorno.
export const SALDO_ROLADO = /^\s*(saldo em atraso|saldo anterior|saldo da fatura anterior|parcelamento de fatura|cr[eé]dito de atraso)/i;
// </classificador>

const normCat = (s) => semAcento(s).replace(/\s+/g, ' ').trim();
const plurais = (n) => [n + 's', n + 'es', n.replace(/l$/, 'is'), n.replace(/ao$/, 'oes'), n.replace(/m$/, 'ns'), n.replace(/ao$/, 'aes')];
/** O nome que a casa usa: "Restaurante" vira "Restaurantes" se só existir o plural (e vice-versa). */
export function nomeNaCasa(nome, categorias) {
  if (!nome || !categorias || categorias.includes(nome)) return nome;
  const n = normCat(nome);
  return categorias.find((c) => { const m = normCat(c); return m === n || plurais(n).includes(m) || plurais(m).includes(n); }) || nome;
}
export function categorizar(desc, pluggyCat, opType, rules, categorias = null, amount = -1) {
  return nomeNaCasa(categorizar0(desc, pluggyCat, opType, rules, categorias, amount), categorias);
}
function categorizar0(desc, pluggyCat, opType, rules, categorias = null, amount = -1) {
  const k = merchantKey(desc);
  if (SALDO_ROLADO.test(desc || '')) return 'Pagamento de fatura';
  const fixo = amount < 0 ? categoriaFixa(desc, categorias) : null;
  if (fixo) return fixo;
  if (rules.has(k)) return rules.get(k);
  // loja reconhecida pelo nome (dicionário e pedaços de palavra); Pix para pessoa nunca
  if (amount < 0) {
    const loja = categoriaPorLoja(desc);
    const temCat = (c) => !categorias || categorias.includes(nomeNaCasa(c, categorias));
    if (loja && temCat(loja)) return loja;
  }
  if (amount > 0 && /empr[eé]stimo|cr[eé]dito pessoal|valor liberado/i.test(desc || '') && (!categorias || categorias.includes(nomeNaCasa('Empréstimo', categorias)))) return 'Empréstimo';
  if (opType === 'PAGAMENTO_FATURA' || /pagamento (d[aeo] )?fatura|pagamento recebido/i.test(desc || '')) return 'Pagamento de fatura';
  for (const [re, cat] of CATEGORIAS_PLUGGY) if (pluggyCat && re.test(pluggyCat)) return cat;
  return null;
}

/** Transação do Pluggy -> formato do app. Conta: negativo = saída. Cartão: compra vem positiva, pagamento negativo (o app inverte). */
export function converter(t, tipoConta) {
  const cartao = tipoConta === 'CREDIT';
  const meta = t.creditCardMetadata || {};
  const total = Number(meta.totalInstallments) || 0, n = Number(meta.installmentNumber) || 0;
  return {
    pluggyId: t.id,
    external_id: 'pluggy:' + t.id,
    date: dataBR(cartao && meta.purchaseDate && total <= 1 ? meta.purchaseDate : t.date),
    description: (t.description || t.descriptionRaw || '').trim() || 'Transação',
    amount: round2(cartao ? -Number(t.amount) : Number(t.amount)),
    pluggyCategory: t.category || null,
    operationType: t.operationType || null,
    installment: total > 1 && n ? `${n}/${total}` : null,
  };
}

/** Dia do mês (1–31) de uma data do Pluggy, ou null. */
export function diaDoMes(iso) { const d = dataBR(iso); return d ? Number(d.slice(8, 10)) : null; }

/** Cartão do banco sem cartão no app: dados para criar o cartão no app. */
export function novoCartao(pa) {
  const nome = String(pa.name || 'Cartão').trim();
  const due = diaDoMes(pa.dueDate);
  // sem a data de fechamento: o Nubank fecha 7 dias antes do vencimento
  const closing = diaDoMes(pa.closeDate) || (due ? ((due - 7 + 30) % 30) || 30 : null);
  return { name: /nubank|nu pagamentos/i.test(nome) ? nome : `Nubank ${nome}`, kind: 'cartao', closing_day: closing, due_day: due };
}

/** Soma meses a uma data AAAA-MM-DD (mantém o dia, ou o último dia do mês). */
export function addMeses(iso, n) {
  const [y, m, d] = iso.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1 + n, 1));
  const ult = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate();
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(Math.min(d, ult))}`;
}

/** Empréstimo do Pluggy -> linha da tabela loans (null se já quitado). */
export function converterEmprestimo(l) {
  const inst = l.installments || {};
  const total = Number(inst.totalNumberOfInstallments) || null, pagas = Number(inst.paidInstallments) || 0;
  const saldo = l.payments?.contractOutstandingBalance != null ? Number(l.payments.contractOutstandingBalance) : null;
  const restante = l.totalRemainingAmount != null ? Number(l.totalRemainingAmount) : null;
  if ((total && pagas >= total) || (saldo === 0 && !restante)) return null;
  const primeira = dataBR(l.firstInstallmentDueDate);
  const mensal = !l.installmentPeriodicity || l.installmentPeriodicity === 'MONTHLY';
  return {
    external_id: 'pluggy:' + l.id,
    nome: l.productName || l.type || 'Empréstimo',
    contrato: l.contractAmount != null ? round2(l.contractAmount) : null,
    saldo: saldo != null ? round2(saldo) : null,
    restante: restante != null ? round2(restante) : null,
    parcela: l.nextInstallmentAmount != null ? round2(l.nextInstallmentAmount) : null,
    pagas, total,
    atrasadas: Number(inst.pastDueInstallments) || 0,
    proxima: primeira && mensal ? addMeses(primeira, pagas) : null,
    fim: dataBR(l.dueDate),
  };
}

/** Só troca o saldo da conta se o dado do banco for mais novo que o saldo guardado. */
export function deveAtualizarSaldo(balanceAt, ref) {
  return !balanceAt || new Date(ref).getTime() > new Date(balanceAt).getTime();
}

const AGENDADOS = new Set(['fixo', 'agenda', 'orcamento']);
/** Mesma regra do app: agendado (±7 dias, ±10%), agendado já baixado à mão (valor exato, ±10 dias), demais (valor exato, ±3 dias). */
export function acharCorrespondente(inc, candidatos) {
  let best = null, bestScore = Infinity;
  for (const t of candidatos) {
    if (t.external_id) continue;
    const dd = Math.abs(diffDays(t.date, inc.date));
    if (t.status === 'previsto') {
      if (dd > 7 || Math.sign(t.amount) !== Math.sign(inc.amount)) continue;
      if (Math.abs(t.amount - inc.amount) > Math.abs(t.amount) * 0.1 + 0.01) continue;
    } else if (dd > (AGENDADOS.has(t.source) ? 10 : 3) || Math.abs(t.amount - inc.amount) > 0.01) continue;
    const score = dd + (t.status === 'previsto' ? 10 : 0);
    if (score < bestScore) { best = t; bestScore = score; }
  }
  return best;
}

/**
 * Decide o que fazer com cada transação recebida, para UMA conta do app.
 * existentes: lançamentos dessa conta (id, date, amount, status, source, external_id, category).
 * Devolve { updates: [{id, patch}], inserts: [rows] }.
 */
export function reconciliar(recebidas, existentes, rules, categorias = null) {
  const porExt = new Map(existentes.filter((e) => e.external_id).map((e) => [e.external_id, e]));
  const recebidosIds = new Set(recebidas.map((r) => r.external_id));
  const inicio = recebidas.reduce((m, r) => (r.date < m ? r.date : m), '9999-12-31');
  // lançamentos que vieram do Pluggy antes e sumiram (ex.: pendente que virou efetivado com outro id)
  const antigos = existentes.filter((e) => e.external_id?.startsWith('pluggy:') && !recebidosIds.has(e.external_id) && e.date >= inicio);
  const usados = new Set(), updates = [], inserts = [];
  for (const inc of recebidas) {
    if (!inc.date) continue;
    const ja = porExt.get(inc.external_id);
    if (ja) {
      if (Math.abs(ja.amount - inc.amount) > 0.009 || ja.date !== inc.date) updates.push({ id: ja.id, patch: { amount: inc.amount, date: inc.date } });
      continue;
    }
    const cat = categorizar(inc.description, inc.pluggyCategory, inc.operationType, rules, categorias, inc.amount);
    const velho = antigos.find((e) => !usados.has(e.id) && Math.abs(e.amount - inc.amount) < 0.01 && Math.abs(diffDays(e.date, inc.date)) <= 5);
    if (velho) { usados.add(velho.id); updates.push({ id: velho.id, patch: { external_id: inc.external_id, date: inc.date, amount: inc.amount } }); continue; }
    const par = acharCorrespondente(inc, existentes.filter((e) => !usados.has(e.id)));
    if (par) {
      usados.add(par.id);
      const categoria = par.category || cat;
      updates.push({ id: par.id, patch: { external_id: inc.external_id, amount: inc.amount,
        date: par.status === 'previsto' ? inc.date : par.date, category: categoria, status: categoria ? 'conciliado' : 'a_conciliar' } });
      continue;
    }
    inserts.push({ date: inc.date, description: inc.description, merchant_key: merchantKey(inc.description), amount: inc.amount,
      category: cat, status: cat ? 'conciliado' : 'a_conciliar', source: 'openfinance', external_id: inc.external_id, installment: inc.installment });
  }
  return { updates, inserts };
}

// ------------------------------------------------------------------ Pluggy
async function pluggy(path, apiKey, init = {}) {
  const r = await fetch(PLUGGY + path, { ...init, headers: { 'Content-Type': 'application/json', ...(apiKey ? { 'X-API-KEY': apiKey } : {}), ...(init.headers || {}) } });
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`Pluggy ${path.split('?')[0]}: ${r.status} ${body.code || ''} ${body.message || ''}`.trim());
  return body;
}
export function proximaPagina(next, accountId, de, ate) {
  if (!next) return null;
  let q = String(next);
  if (/^https?:\/\//.test(q)) { const u = new URL(q); q = u.search; }
  else if (!q.startsWith('?')) q = `?accountId=${encodeURIComponent(accountId)}&after=${encodeURIComponent(q)}`;
  if (!/[?&]dateFrom=/.test(q)) q += `&dateFrom=${de}&dateTo=${ate}`;
  return q;
}
async function transacoes(apiKey, accountId, de, ate) {
  const out = [];
  let q = `?accountId=${encodeURIComponent(accountId)}&dateFrom=${de}&dateTo=${ate}`;
  for (let i = 0; i < 50 && q; i++) {
    const page = await pluggy('/v2/transactions' + q, apiKey);
    out.push(...(page.results || []));
    q = proximaPagina(page.next, accountId, de, ate);
  }
  return out;
}

/** Fatura oficial do banco (Pluggy /bills) -> linha da tabela faturas_banco. */
export function converterFatura(b) {
  const vence = dataBR(b.dueDate);
  if (!b.id || !vence || b.totalAmount == null || Number.isNaN(Number(b.totalAmount))) return null;
  return { external_id: `pluggy:${b.id}`, vence, fecha: dataBR(b.billClosingDate), total: round2(b.totalAmount) };
}

async function sincronizarPessoa(sql, link) {
  const [seg] = await sql`select decrypted_secret from vault.decrypted_secrets where id = ${link.secret_id}`;
  if (!seg) throw new Error('Client Secret não encontrado');
  const { apiKey } = await pluggy('/auth', null, { method: 'POST', body: JSON.stringify({ clientId: link.client_id, clientSecret: seg.decrypted_secret }) });

  const avisos = [], contasPluggy = [], emprestimos = [];
  let bancoEm = null; // quando o Meu Pluggy buscou os dados no banco pela última vez
  for (const itemId of link.item_ids || []) {
    try {
      const item = await pluggy(`/items/${itemId}`, apiKey);
      const em = item.lastUpdatedAt || item.updatedAt;
      if (em && (!bancoEm || em > bancoEm)) bancoEm = em;
      if (item.status === 'LOGIN_ERROR' || item.error?.code === 'USER_AUTHORIZATION_EXPIRED')
        avisos.push('A autorização do Open Finance expirou: renove em dashboard.pluggy.ai (Conectar conta → MeuPluggy).');
      const acc = await pluggy(`/accounts?itemId=${itemId}`, apiKey);
      for (const a of acc.results || []) contasPluggy.push({ id: a.id, itemId, name: a.marketingName || a.name, type: a.type, subtype: a.subtype, number: a.number, balance: a.balance,
        closeDate: a.creditData?.balanceCloseDate || null, dueDate: a.creditData?.balanceDueDate || null });
      try {
        const lo = await pluggy(`/loans?itemId=${itemId}`, apiKey);
        for (const l of lo.results || []) emprestimos.push(l);
      } catch (e) { /* banco sem empréstimos ou sem permissão: segue */ }
    } catch (e) { avisos.push(`Conexão ${String(itemId).slice(0, 8)}…: ${e.message}`); }
  }

  const minhas = await sql`select id, name, kind, balance_at from accounts where owner_id = ${link.member_id} and household_id = ${link.household_id} and not archived`;
  const mapa = { ...(link.account_map || {}) }, criados = [], novosIds = new Set();
  const ocupadas = new Set(Object.values(mapa));
  for (const pa of contasPluggy) {
    if (mapa[pa.id]) continue;
    if (pa.type === 'BANK' && pa.subtype && pa.subtype !== 'CHECKING_ACCOUNT') continue; // poupança: só se a pessoa vincular à mão
    const kind = pa.type === 'CREDIT' ? 'cartao' : 'conta';
    const livres = minhas.filter((a) => a.kind === kind && !ocupadas.has(a.id));
    if (livres.length === 1) { mapa[pa.id] = livres[0].id; ocupadas.add(livres[0].id); continue; }
    // cartão do banco que não existe no app: cria o cartão e já liga
    if (kind === 'cartao' && !livres.length) {
      const c = novoCartao(pa);
      const [nova] = await sql`insert into accounts ${sql({ ...c, household_id: link.household_id, owner_id: link.member_id })} returning id, name, kind, balance_at`;
      minhas.push(nova); mapa[pa.id] = nova.id; ocupadas.add(nova.id); criados.push(c.name); novosIds.add(nova.id);
    }
  }

  const rules = new Map((await sql`select merchant_key, category from rules where household_id = ${link.household_id}`).map((r) => [r.merchant_key, r.category]));
  const cats = (await sql`select name from categories where household_id = ${link.household_id} and not archived`).map((r) => r.name);
  const categorias = cats.length ? cats : null;
  const hoje = hojeBR();
  const de = link.last_sync_at ? addDays(new Date(link.last_sync_at).toISOString().slice(0, 10), -15) : addDays(hoje, -90);
  const ate = addDays(hoje, 400); // inclui parcelas futuras do cartão
  let novos = 0, conciliados = 0;

  for (const pa of contasPluggy) {
    const appId = mapa[pa.id];
    if (!appId || !minhas.some((a) => a.id === appId)) continue;
    const desde = novosIds.has(appId) ? addDays(hoje, -90) : de;   // cartão recém-criado: traz os últimos 90 dias
    const recebidas = (await transacoes(apiKey, pa.id, desde, ate)).map((t) => converter(t, pa.type));
    const existentes = (await sql`select id, date::text as date, amount::float8 as amount, status, source, external_id, category
      from transactions where account_id = ${appId} and date >= ${addDays(desde, -20)}`);
    const { updates, inserts } = reconciliar(recebidas, existentes, rules, categorias);
    for (const u of updates) { await sql`update transactions set ${sql(u.patch)} where id = ${u.id}`; if (u.patch.external_id) conciliados++; }
    if (inserts.length) {
      const rows = inserts.map((r) => ({ ...r, household_id: link.household_id, account_id: appId, created_by: link.member_id }));
      for (let i = 0; i < rows.length; i += 200) {
        const res = await sql`insert into transactions ${sql(rows.slice(i, i + 200))} on conflict (account_id, external_id) where external_id is not null do nothing returning id`;
        novos += res.length;
      }
    }
    // saldo da conta = saldo real do banco
    if (pa.type === 'BANK' && pa.balance != null && !Number.isNaN(Number(pa.balance))) {
      // o saldo do banco é do momento em que o Meu Pluggy leu o banco (não de agora): guarda esse momento,
      // e não sobrescreve um saldo mais recente (ex.: corrigido à mão no app)
      const ref = bancoEm ? new Date(bancoEm) : new Date();
      const atual = minhas.find((a) => a.id === appId)?.balance_at;
      if (deveAtualizarSaldo(atual, ref)) {
        const dia = dataBR(ref.toISOString());
        const [{ soma }] = await sql`select coalesce(sum(amount), 0)::float8 as soma from transactions
          where account_id = ${appId} and status <> 'previsto' and date > ${dia}`;
        await sql`update accounts set initial_balance = ${round2(Number(pa.balance) - soma)}, balance_at = ${ref} where id = ${appId}`;
      }
    }
  }

  // empréstimos: guarda a situação de cada contrato (as parcelas debitadas já entram pela conta)
  let nEmp = 0;
  if (emprestimos.length || contasPluggy.length) {
    try {
      const rows = emprestimos.map(converterEmprestimo).filter(Boolean).map((r) => ({ ...r, household_id: link.household_id, owner_id: link.member_id, atualizado: new Date() }));
      for (const r of rows) {
        await sql`insert into loans ${sql(r)} on conflict (external_id) do update set ${sql(r, 'nome', 'contrato', 'saldo', 'restante', 'parcela', 'pagas', 'total', 'atrasadas', 'proxima', 'fim', 'atualizado')}`;
      }
      const vivos = rows.map((r) => r.external_id);
      if (!avisos.length) await sql`delete from loans where owner_id = ${link.member_id} and not (external_id = any(${vivos}))`;
      nEmp = rows.length;
    } catch (e) { avisos.push('Empréstimos: ' + e.message); }
  }

  // faturas oficiais do cartão (só as fechadas; o banco nem sempre entrega)
  let nFat = 0;
  for (const pa of contasPluggy) {
    const appId = mapa[pa.id];
    if (pa.type !== 'CREDIT' || !appId || !minhas.some((a) => a.id === appId)) continue;
    try {
      const fs = ((await pluggy(`/bills?accountId=${encodeURIComponent(pa.id)}`, apiKey)).results || []).map(converterFatura).filter(Boolean);
      for (const f of fs) {
        const linha = { ...f, account_id: appId, household_id: link.household_id, atualizado: new Date() };
        await sql`insert into faturas_banco ${sql(linha)} on conflict (external_id) do update set ${sql(linha, 'account_id', 'vence', 'fecha', 'total', 'atualizado')}`;
      }
      nFat += fs.length;
    } catch (e) { avisos.push('Faturas do cartão: ' + e.message); }
  }

  const semVinculo = contasPluggy.filter((pa) => !mapa[pa.id]).length;
  const bancoTxt = bancoEm ? `Meu Pluggy atualizou o banco em ${new Date(bancoEm).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' })}` : '';
  const status = [`${novos} novo(s), ${conciliados} conciliado(s) com o que já existia`, bancoTxt,
    criados.length ? `cartão criado no app: ${criados.join(', ')}` : '', nEmp ? `${nEmp} empréstimo(s) em andamento` : '', nFat ? `${nFat} fatura(s) oficial(is) do banco` : '', semVinculo ? `${semVinculo} conta(s) do banco sem vínculo — escolha em Mais → Open Finance` : '', ...avisos].filter(Boolean).join(' · ');
  if (avisos.length && !contasPluggy.length)
    await sql`update pluggy_links set accounts = ${sql.json(contasPluggy)}, account_map = ${sql.json(mapa)}, last_status = ${status} where member_id = ${link.member_id}`;
  else
    await sql`update pluggy_links set accounts = ${sql.json(contasPluggy)}, account_map = ${sql.json(mapa)}, last_sync_at = now(), last_status = ${status} where member_id = ${link.member_id}`;
  return { novos, conciliados, contas: contasPluggy.length, semVinculo, avisos, status, bancoEm, criados, emprestimos: nEmp };
}

// ------------------------------------------------------------------ entrada HTTP
async function handler(req) {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  const json = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
  const { default: postgres } = await import('npm:postgres@3.4.5');
  const sql = postgres(Deno.env.get('SUPABASE_DB_URL'), { prepare: false, max: 1 });
  try {
    let links;
    const cron = req.headers.get('x-cron-secret');
    if (cron) {
      const [s] = await sql`select value from app_secrets where key = 'cron'`;
      if (!s || s.value !== cron) return json({ erro: 'não autorizado' }, 401);
      links = await sql`select * from pluggy_links`;
    } else {
      const r = await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers: { apikey: PUBLISHABLE_KEY, Authorization: req.headers.get('authorization') || '' } });
      if (!r.ok) return json({ erro: 'faça login no app' }, 401);
      const user = await r.json();
      links = await sql`select * from pluggy_links where member_id = ${user.id}`;
      if (!links.length) return json({ erro: 'Open Finance ainda não configurado para você' }, 400);
    }
    const resultados = [];
    for (const link of links) {
      try { resultados.push({ membro: link.member_id, ...(await sincronizarPessoa(sql, link)) }); }
      catch (e) {
        const msg = `Erro: ${e.message}`;
        await sql`update pluggy_links set last_status = ${msg} where member_id = ${link.member_id}`;
        resultados.push({ membro: link.member_id, erro: msg });
      }
    }
    return json({ ok: true, resultados });
  } catch (e) {
    return json({ erro: e.message }, 500);
  } finally {
    await sql.end({ timeout: 5 });
  }
}

if (globalThis.Deno) Deno.serve(handler);
