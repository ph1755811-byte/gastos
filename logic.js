// Regras de negócio puras (sem tela, sem banco) — testáveis com Node.

// Categorias padrão (cada casa pode criar, renomear, arquivar e pôr limite nas suas — tabela "categories")
export const CATEGORIAS_PADRAO = {
  gasto: [
    // alimentação
    'Mercado', 'Padaria', 'Açougue', 'Hortifruti', 'Restaurante', 'Delivery', 'Lanches e café', 'Bares',
    // casa
    'Moradia', 'Aluguel', 'Condomínio', 'IPTU', 'Energia', 'Água', 'Gás', 'Internet', 'Celular', 'Contas da casa',
    'Manutenção da casa', 'Limpeza e higiene', 'Diarista', 'Casa e decoração', 'Eletrodomésticos',
    // transporte
    'Transporte', 'Uber e táxi', 'Combustível', 'Estacionamento e pedágio', 'Manutenção do carro', 'Seguro do carro', 'IPVA e licenciamento',
    // saúde e cuidados
    'Saúde', 'Plano de saúde', 'Farmácia', 'Dentista', 'Academia', 'Beleza e cuidados',
    // família e educação
    'Educação', 'Escola', 'Cursos', 'Filhos', 'Creche e babá', 'Pets',
    // compras e lazer
    'Compras', 'Vestuário', 'Eletrônicos', 'Assinaturas', 'Streaming', 'Lazer', 'Viagem', 'Presentes', 'Doações', 'Dízimos e ofertas',
    // obra
    'Móveis e planejados', 'Material de construção', 'Mão de obra', 'Projeto e taxas de obra',
    // financeiro
    'Impostos e taxas', 'Tarifas bancárias', 'Juros e multas', 'Empréstimos e financiamentos', 'Seguros', 'Outros',
  ],
  receita: ['Salário', 'Adiantamento', 'Vale-transporte', 'Vale-alimentação', '13º e férias', 'Freelance e extras', 'Aluguel recebido', 'Rendimentos', 'Reembolso', 'Outras receitas'],
};
// Movimentações: não são gasto nem receita (só mudam o dinheiro de lugar) — fixas, não editáveis
export const MOVIMENTACOES = ['Transferência', 'Pagamento de fatura', 'Investimentos'];
export const CATEGORIAS = [...CATEGORIAS_PADRAO.gasto, ...CATEGORIAS_PADRAO.receita, ...MOVIMENTACOES];
// Categorias que não contam como "gasto" (só movem dinheiro de um lugar para outro)
export const NAO_GASTO = new Set(['Transferência', 'Pagamento de fatura', 'Investimentos']);

const BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
export const fmtBRL = v => BRL.format(Number(v) || 0);
// arredonda centavos sem o erro do ponto flutuante (1.005 -> 1.01)
export const round2 = v => { const n = Number(v) || 0; return (n < 0 ? -1 : 1) * Math.round(Number((Math.abs(n) * 100).toPrecision(12))) / 100 || 0; };
/** Divide um total em n partes exatas em centavos: os centavos que sobram vão um a um nas primeiras. */
export function splitCents(total, n) {
  const c = Math.round(Math.abs(Number(total) || 0) * 100), sg = Number(total) < 0 ? -1 : 1;
  const q = Math.floor(c / n), r = c - q * n;
  return Array.from({ length: n }, (_, i) => sg * (q + (i < r ? 1 : 0)) / 100 + 0);
}

/** Aceita "R$ 1.234,56", "-45,90", "45.9", "1.234", 12.5 … */
export function parseMoney(s) {
  if (typeof s === 'number') return s;
  s = String(s ?? '').trim().replace(/[\u2212\u2013\u2014]/g, '-');
  const neg = s.includes('-');
  let v = s.replace(/[^\d,.]/g, '');
  if (/,\d{1,2}$/.test(v)) v = v.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(v)) v = v.replace(/\./g, '');
  else v = v.replace(/,/g, '');
  const n = parseFloat(v) || 0;
  return neg ? -n : n;
}

// ---------- datas (sempre "AAAA-MM-DD") ----------
const pad = n => String(n).padStart(2, '0');
export const toISO = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;
export function parseISO(iso) { const [y, m, d] = iso.slice(0, 10).split('-').map(Number); return { y, m, d }; }
export const daysInMonth = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
export function todayISO(now = new Date()) { return toISO(now.getFullYear(), now.getMonth() + 1, now.getDate()); }
export const monthKey = iso => iso.slice(0, 7);

// Saldo da conta: o "saldo atual" informado (ou vindo do banco) já inclui tudo o que
// aconteceu até aquele momento (balance_at). Só entra o que é posterior a ele:
// data depois do dia de referência, ou do mesmo dia mas lançado depois.
export function countsInBalance(a, t) {
  if (t.account_id !== a.id || t.status === 'previsto') return false;
  // lançado com data futura (ex.: marcado como recebido antes do dia) ainda não está na conta
  if (t.date > todayISO()) return false;
  if (!a.balance_at) return true;
  // conta ligada ao banco: baixa à mão de fixo, conta agendada ou obra não mexe no saldo (o banco é quem informa;
  // quando o pagamento aparecer no extrato, ele é juntado a esta baixa)
  if (!t.external_id && ['fixo', 'agenda', 'orcamento'].includes(t.source)) return false;
  const ref = Date.parse(a.balance_at), dia = todayISO(new Date(ref));
  if (t.date !== dia) return t.date > dia;
  // do mesmo dia: o que veio do banco (Open Finance) já está no saldo que o banco informou
  if (String(t.external_id || '').startsWith('pluggy:')) return false;
  return !t.created_at || Date.parse(t.created_at) > ref;
}
export function accountBalance(a, txs) {
  let s = Number(a.initial_balance) || 0;
  for (const t of txs) if (countsInBalance(a, t)) s += Number(t.amount);
  return Math.round(s * 100) / 100;
}
export function addMonthKey(mk, n) {
  let [y, m] = mk.split('-').map(Number);
  m += n; while (m > 12) { m -= 12; y++; } while (m < 1) { m += 12; y--; }
  return `${y}-${pad(m)}`;
}
export function dayInMonth(mk, day) { const [y, m] = mk.split('-').map(Number); return toISO(y, m, Math.min(day, daysInMonth(y, m))); }
export function addMonths(iso, n) { return dayInMonth(addMonthKey(monthKey(iso), n), parseISO(iso).d); }
export function addDays(iso, n) { const { y, m, d } = parseISO(iso); const t = new Date(Date.UTC(y, m - 1, d + n)); return toISO(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate()); }
export function diffDays(a, b) { const A = parseISO(a), B = parseISO(b); return Math.round((Date.UTC(A.y, A.m - 1, A.d) - Date.UTC(B.y, B.m - 1, B.d)) / 864e5); }
export const fmtDate = iso => { const { d, m } = parseISO(iso); return `${pad(d)}/${pad(m)}`; };
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
export const monthLabel = mk => { const [y, m] = mk.split('-').map(Number); return `${MESES[m - 1]} de ${y}`; };

// ---------- fatura do cartão ----------
/** Fatura oficial do banco ([{ account_id, vence, total }]) desta fatura do app: a de vencimento mais próximo, até 10 dias. */
export function faturaOficial(faturas, accountId, dueDate) {
  return (faturas || []).filter(f => f.account_id === accountId && Math.abs(diffDays(f.vence, dueDate)) <= 10)
    .sort((a, b) => Math.abs(diffDays(a.vence, dueDate)) - Math.abs(diffDays(b.vence, dueDate)))[0] || null;
}
/** Em qual fatura cai uma compra. Compras no dia do fechamento ou depois vão para a fatura seguinte (regra do Nubank). */
export function invoiceFor(iso, closing, due) {
  const { y, m, d } = parseISO(iso);
  const closeThisMonth = Math.min(closing, daysInMonth(y, m));
  let closeMk = `${y}-${pad(m)}`;
  if (d >= closeThisMonth) closeMk = addMonthKey(closeMk, 1);
  const dueMk = due <= closing ? addMonthKey(closeMk, 1) : closeMk;
  return invoiceByKey(dueMk, closing, due);
}
/** Mês de gasto de uma compra no cartão: o mês do meio do ciclo da fatura dela (fechamento − 15 dias).
 *  Assim o gasto do mês bate com a fatura (ex.: fecha dia 3 → compras de 03/12 a 02/01 contam em dezembro). */
export function competenciaCartao(iso, closing, due) { return monthKey(addDays(invoiceFor(iso, closing, due).closeDate, -15)); }
/** A fatura é identificada pelo mês de vencimento ("2026-12"). */
export function invoiceByKey(key, closing, due) {
  const closeMk = due <= closing ? addMonthKey(key, -1) : key;
  return { key, closeDate: dayInMonth(closeMk, closing), dueDate: dayInMonth(key, due) };
}

// ---------- identificação do estabelecimento ----------
/** Chave usada para aprender categorias. Precisa ser IGUAL à função merchant_key do banco (schema.sql). */
export function merchantKey(desc) {
  let s = String(desc || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  s = s.replace(/parcela \d+\/\d+/g, '');
  s = s.split(' - ').slice(0, 2).join(' ');
  s = s.replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim();
  return s.split(' ').slice(0, 6).join(' ');
}

// ---------- CSV do Nubank ----------
export function parseCSV(text) {
  text = text.replace(/^﻿/, '');
  const first = text.split(/\r?\n/)[0] || '';
  const sep = (first.match(/;/g) || []).length > (first.match(/,/g) || []).length ? ';' : ',';
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === sep) { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); cell = '';
      if (row.some(x => x.trim() !== '')) rows.push(row);
      row = [];
    } else cell += c;
  }
  row.push(cell); if (row.some(x => x.trim() !== '')) rows.push(row);
  return rows;
}
export function parseDateFlexible(s) {
  s = String(s).trim();
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/); if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/); if (m) return toISO(+m[3], +m[2], +m[1]);
  throw new Error('Data não reconhecida: ' + s);
}
const norm = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

/** Lê o CSV exportado pelo app do Nubank: fatura do cartão (date,title,amount) ou extrato da conta (Data,Valor,Identificador,Descrição). */
export function parseNubankCSV(text) {
  const rows = parseCSV(text);
  if (!rows.length) throw new Error('Arquivo vazio.');
  const h = rows[0].map(norm);
  const idx = name => h.indexOf(name);
  const seen = {};
  const uniq = id => { seen[id] = (seen[id] || 0) + 1; return seen[id] > 1 ? `${id}#${seen[id]}` : id; };
  if (idx('title') >= 0 && idx('amount') >= 0) {
    const iD = idx('date'), iT = idx('title'), iA = idx('amount');
    return {
      kind: 'cartao',
      rows: rows.slice(1).map(r => {
        const date = parseDateFlexible(r[iD]), description = r[iT].trim(), amount = round2(-parseMoney(r[iA]));
        return { date, description, amount, external_id: uniq(`nuc:${date}|${amount}|${description}`) };
      }),
    };
  }
  if (idx('valor') >= 0 && idx('data') >= 0) {
    const iD = idx('data'), iV = idx('valor'), iI = idx('identificador'), iDesc = idx('descricao');
    return {
      kind: 'conta',
      rows: rows.slice(1).map(r => {
        const date = parseDateFlexible(r[iD]), amount = round2(parseMoney(r[iV])), description = (r[iDesc] || '').trim();
        const id = iI >= 0 && r[iI] ? `nu:${r[iI].trim()}` : `nu:${date}|${amount}|${description}`;
        return { date, description, amount, external_id: uniq(id) };
      }),
    };
  }
  throw new Error('Formato não reconhecido. Use o CSV exportado pelo app do Nubank (fatura ou extrato).');
}

// ---------- conciliação ----------
/** Procura um lançamento já existente que corresponde a este (mesma conta, mesmo valor, data próxima). Previstos aceitam valor ±10%. */
const AGENDADOS = new Set(['fixo', 'agenda', 'orcamento']);
export function findMatch(row, txs, accountId) {
  let best = null, bestScore = Infinity;
  for (const t of txs) {
    if (t.account_id !== accountId || t.external_id) continue;
    const dd = Math.abs(diffDays(t.date, row.date));
    if (t.status === 'previsto') {
      if (dd > 7 || Math.sign(t.amount) !== Math.sign(row.amount)) continue;
      if (Math.abs(t.amount - row.amount) > Math.abs(t.amount) * 0.1 + 0.01) continue;
    } else if (dd > (AGENDADOS.has(t.source) ? 10 : 3) || Math.abs(t.amount - row.amount) > 0.01) continue;
    const score = dd + (t.status === 'previsto' ? 10 : 0);
    if (score < bestScore) { best = t; bestScore = score; }
  }
  return best;
}

export function planImport(rows, txs, accountId, rules) {
  const ruleMap = new Map(rules.map(r => [r.merchant_key, r.category]));
  const ext = new Set(txs.filter(t => t.account_id === accountId && t.external_id).map(t => t.external_id));
  const used = new Set();
  return rows.map(row => {
    if (ext.has(row.external_id)) return { type: 'dup', row };
    const key = merchantKey(row.description);
    const cat = (SALDO_ROLADO.test(row.description || '') ? 'Pagamento de fatura' : null) || ruleMap.get(key) || (/pagamento (d[aeo] )?fatura|pagamento recebido/i.test(row.description) ? 'Pagamento de fatura' : null);
    const tx = findMatch(row, txs.filter(t => !used.has(t.id)), accountId);
    if (tx) { used.add(tx.id); return { type: 'match', row, tx, key, cat }; }
    return { type: 'new', row, key, cat };
  });
}

// ---------- gastos fixos e recebimentos ----------
/** Domingo de Páscoa (calendário gregoriano). */
function pascoa(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = b >> 2, e = b % 4, g = Math.floor((8 * b + 13) / 25), h = (19 * a + b - d - g + 15) % 30;
  const i = c >> 2, k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), n = h + l - 7 * m + 114;
  return toISO(y, Math.floor(n / 31), n % 31 + 1);
}
/** Feriados do ano: nacionais, Corpus Christi e 9 de julho (SP). Carnaval e municipais não entram (vão em "outros dias"). */
export function feriados(y) {
  const p = pascoa(y);
  return new Map([['01-01', 'Ano Novo'], ['04-21', 'Tiradentes'], ['05-01', 'Dia do Trabalho'], ['07-09', 'Revolução de 1932 (SP)'], ['09-07', 'Independência'], ['10-12', 'N. Sra. Aparecida'],
    ['11-02', 'Finados'], ['11-15', 'Proclamação da República'], ['11-20', 'Consciência Negra'], ['12-25', 'Natal']].map(([d, n]) => [`${y}-${d}`, n])
    .concat([[addDays(p, -2), 'Sexta-feira Santa'], [addDays(p, 60), 'Corpus Christi']]));
}
/**
 * Dias presenciais de um mês: os dias da semana escolhidos (0 = dom … 6 = sáb), menos feriados e `fora` (datas ISO).
 * Devolve { dias, descontados: [{ date, nome }] } (só o que caiu num dia presencial).
 */
export function diasPresenciais(mk, semana, fora = []) {
  const { y, m } = parseISO(mk + '-01'), fer = feriados(y), out = { dias: 0, descontados: [] };
  for (let d = 1; d <= daysInMonth(y, m); d++) {
    const iso = toISO(y, m, d);
    if (!semana.includes(new Date(Date.UTC(y, m - 1, d)).getUTCDay())) continue;
    if (fer.has(iso)) out.descontados.push({ date: iso, nome: fer.get(iso) });
    else if (fora.includes(iso)) out.descontados.push({ date: iso, nome: 'dia sem ir' });
    else out.dias++;
  }
  return out;
}
/**
 * Valor do fixo no mês mk. Com `por_dia` ({ valor, semana, ref: 'seguinte' | 'mesmo', fora }) = dias presenciais × valor do dia,
 * contando os dias do mês seguinte (vale pago adiantado) ou do próprio mês.
 */
export function valorFixo(r, mk) {
  const p = r.por_dia;
  if (!p?.valor) return Math.abs(r.amount);
  return round2(diasPresenciais(p.ref === 'mesmo' ? mk : addMonthKey(mk, 1), p.semana || [], p.fora || []).dias * p.valor);
}
export function recurringToCreate(recs, txs, mk) {
  const have = new Set(txs.filter(t => t.recurring_id && t.ref_month === mk).map(t => t.recurring_id));
  return recs.filter(r => r.active && r.account_id && !have.has(r.id) && !(r.por_dia && !valorFixo(r, mk))).map(r => ({
    account_id: r.account_id, date: dayInMonth(mk, r.day), description: r.description,
    merchant_key: merchantKey(r.description),
    amount: r.kind === 'receita' ? valorFixo(r, mk) : -valorFixo(r, mk),
    category: r.category || null, status: 'previsto', source: 'fixo', recurring_id: r.id, ref_month: mk,
  }));
}

/**
 * Saída/entrada que o banco já trouxe e que é este fixo: mesma conta, mesmo sinal, valor até 10% diferente,
 * até 7 dias de distância, ainda não ligada a nenhum fixo.
 */
export function bancoDoFixo(f, txs, usados = new Set()) {
  let best = null, bs = Infinity;
  for (const t of txs) {
    if (!t.external_id || t.recurring_id || t.id === f.id || t.account_id !== f.account_id || usados.has(t.id)) continue;
    if (Math.sign(t.amount) !== Math.sign(f.amount) || !f.amount) continue;
    if (Math.abs(t.amount - f.amount) > Math.abs(f.amount) * 0.1 + 0.01) continue;
    const dd = Math.abs(diffDays(t.date, f.date));
    if (dd > 7) continue;
    const score = dd + (Math.abs(t.amount - f.amount) > 0.01 ? 3 : 0);
    if (score < bs) { best = t; bs = score; }
  }
  return best;
}
/** Fixos lançados à mão (previsto ou já baixado) que o banco também trouxe: { fixo, banco }. */
export function fixosDuplicados(txs, ignorar = new Set()) {
  const usados = new Set(), out = [];
  for (const f of txs.filter(t => t.recurring_id && !t.external_id && t.amount && !ignorar.has(t.id)).sort((a, b) => a.date.localeCompare(b.date))) {
    const b = bancoDoFixo(f, txs, usados);
    if (b) { usados.add(b.id); out.push({ fixo: f, banco: b }); }
  }
  return out;
}
/** O lançamento do banco passa a ser o fixo do mês (fica com a categoria do fixo). */
export function patchFixoNoBanco(fixo, banco) {
  const category = fixo.category || banco.category || null;
  return { recurring_id: fixo.recurring_id, ref_month: fixo.ref_month, category, status: category ? 'conciliado' : 'a_conciliar',
    ...(fixo.project_id && !banco.project_id ? { project_id: fixo.project_id } : {}) };
}

/**
 * Parcelas mensais. Com o dia de fechamento do cartão, a data de cada parcela é ajustada para não
 * pular de fatura em meses curtos (ex.: compra dia 29, fechamento dia 30, fevereiro com 28 dias).
 */
export function splitInstallments(base, n, closing = null) {
  const valores = splitCents(base.amount, n);
  const { d: dia } = parseISO(base.date);
  return Array.from({ length: n }, (_, i) => {
    let date = addMonths(base.date, i);
    if (closing && dia < closing) {
      const { y, m, d } = parseISO(date), fech = Math.min(closing, daysInMonth(y, m));
      if (d >= fech) date = toISO(y, m, Math.max(1, fech - 1));
    }
    return {
    ...base,
    date,
    amount: valores[i],
    description: `${base.description} (${i + 1}/${n})`,
    installment: `${i + 1}/${n}`,
    };
  });
}

// ---------- alertas de pico de gastos ----------
// parcelas a partir da 2ª já eram esperadas: não contam como pico
// gastos de obra têm orçamento próprio (aba Obras/Orçamentos) e não entram nos alertas de pico
const isGasto = t => t.amount < 0 && t.status !== 'previsto' && !NAO_GASTO.has(t.category) && !t.project_id && !(t.installment && !t.installment.startsWith('1/'));

/**
 * Compara o que já foi gasto no mês com a média dos 3 meses anteriores ATÉ O MESMO DIA,
 * detecta compras muito acima do normal e dias com gasto fora do padrão.
 */
export function spendingAlerts(txs, today, opts = {}) {
  const { fator = 1.3, minimo = 100 } = opts;
  const alerts = [];
  const g = txs.filter(isGasto);
  const day = parseISO(today).d, mk = monthKey(today);

  // 1) categoria acima da média (mesmo período do mês)
  const ate = (t, m) => monthKey(t.date) === m && parseISO(t.date).d <= day;
  const cats = new Map();
  for (const t of g) {
    const c = t.category || 'Sem categoria';
    if (!cats.has(c)) cats.set(c, { atual: 0, ant: [0, 0, 0] });
    const o = cats.get(c);
    if (ate(t, mk)) o.atual += -t.amount;
    for (let i = 1; i <= 3; i++) if (ate(t, addMonthKey(mk, -i))) o.ant[i - 1] += -t.amount;
  }
  const mesesComDados = [1, 2, 3].filter(i => g.some(t => monthKey(t.date) === addMonthKey(mk, -i))).length;
  if (mesesComDados > 0) {
    for (const [c, o] of cats) {
      const media = o.ant.reduce((a, b) => a + b, 0) / mesesComDados;
      if (media > 0 && o.atual > media * fator && o.atual - media >= minimo) {
        const pct = Math.round((o.atual / media - 1) * 100);
        alerts.push({ tipo: 'categoria', nivel: pct >= 80 ? 'alto' : 'medio', categoria: c, valor: round2(o.atual), media: round2(media),
          texto: `${c}: ${fmtBRL(o.atual)} até hoje, ${pct}% acima do normal para esta altura do mês (${fmtBRL(media)}).` });
      }
    }
  }

  // 2) compra muito acima do normal para a categoria (últimos 7 dias)
  for (const t of g) {
    if (diffDays(today, t.date) > 7 || diffDays(today, t.date) < 0 || !t.category) continue;
    const hist = g.filter(o => o !== t && o.category === t.category && diffDays(t.date, o.date) > 0 && diffDays(t.date, o.date) <= 120).map(o => -o.amount);
    if (hist.length < 4) continue;
    const media = hist.reduce((a, b) => a + b, 0) / hist.length;
    if (-t.amount > media * 3 && -t.amount >= minimo) {
      alerts.push({ tipo: 'compra', nivel: 'medio', categoria: t.category, valor: -t.amount, media: round2(media), tx: t.id,
        texto: `Compra alta em ${t.category}: ${t.description} — ${fmtBRL(-t.amount)} (normal: ${fmtBRL(media)}).` });
    }
  }

  // 3) dia com gasto fora do padrão (hoje vs. média diária dos 60 dias anteriores)
  const hoje = g.filter(t => t.date === today).reduce((a, t) => a - t.amount, 0);
  const prev = g.filter(t => { const dd = diffDays(today, t.date); return dd >= 1 && dd <= 60; });
  if (prev.length >= 10) {
    // média por dia do histórico que existe (até 60 dias), e não sempre dividido por 60
    const dias = Math.min(60, Math.max(...prev.map(t => diffDays(today, t.date))));
    const mediaDia = prev.reduce((a, t) => a - t.amount, 0) / dias;
    if (hoje > mediaDia * 2.5 && hoje >= minimo * 1.5) {
      alerts.push({ tipo: 'dia', nivel: 'medio', valor: round2(hoje), media: round2(mediaDia),
        texto: `Hoje já foram ${fmtBRL(hoje)} em gastos — o normal é ${fmtBRL(mediaDia)} por dia.` });
    }
  }
  const peso = { alto: 0, medio: 1 };
  return alerts.sort((a, b) => peso[a.nivel] - peso[b.nivel] || b.valor - a.valor);
}

// ---------- fluxo de caixa ----------
/** Ocorrências futuras dos fixos (meses ainda não gerados), só para projeção. */
export function virtualRecurring(recs, txs, fromMk, toMk) {
  const out = [];
  for (let mk = fromMk; mk <= toMk; mk = addMonthKey(mk, 1)) out.push(...recurringToCreate(recs, txs, mk).map(r => ({ ...r, virtual: true })));
  return out;
}

/**
 * Parcelas futuras dos empréstimos do banco (tabela loans), até `fim`. Pula a parcela que já saiu da conta
 * (débito realizado de valor parecido até 5 dias da data), para não contar de novo antes do banco atualizar.
 */
export function parcelasEmprestimo(loans, fim, pagos = []) {
  const out = [];
  for (const l of loans || []) {
    const v = Math.abs(Number(l.parcela) || 0);
    if (!v || !l.proxima) continue;
    const restantes = l.total ? Math.max(0, l.total - (l.pagas || 0)) : null;
    for (let i = 0; restantes == null || i < restantes; i++) {
      const d = addMonths(l.proxima, i);
      if (d > fim || (l.fim && d > l.fim)) break;
      if (pagos.some(p => Math.abs(-p.amount - v) <= v * 0.05 && Math.abs(diffDays(p.date, d)) <= 5)) continue;
      const k = (l.pagas || 0) + i + 1;
      out.push({ date: d, amount: -round2(v), description: `${l.nome || 'Empréstimo'}${l.total ? ` (${k}/${l.total})` : ''}`, tipo: 'emprestimo', who: l.owner_id });
    }
  }
  return out;
}

/**
 * Gasto do dia a dia por mês (30 dias), pela média dos últimos `dias` dias completos, para estimar o que ainda não
 * está agendado. Se o banco só tem histórico mais curto, divide pelos dias que existem (mês pela metade não conta
 * como mês cheio). Dinheiro que voltou na mesma categoria (estorno, coleta) abate o gasto.
 * Fica de fora o que o fluxo já projeta ou que é pontual: fixos (ligados ou de mesma categoria e valor parecido),
 * obras, compras parceladas, empréstimos, juros e multas, o que não é gasto (transferência, fatura, investimento)
 * e compra única de R$ 1.000 ou mais que não se repetiu em outro mês.
 * tipoConta(account_id) -> 'conta' | 'cartao' | outro.
 * Devolve { conta: valor, cartao: { [id]: valor }, itens: { conta: [tx], [id]: [tx] }, pontuais: [tx], de, ate }.
 */
export const GASTO_PONTUAL = 1000;
export function gastoVariavelMensal(txs, tipoConta, today, { dias = 90, fixos = [] } = {}) {
  const de = addDays(today, -dias), por = new Map(), primeira = {}, pontuais = [];
  const parecido = (a, b) => Math.abs(Math.abs(a) - Math.abs(b)) <= Math.abs(b) * 0.1 + 0.01;
  const despesas = fixos.filter(f => f.kind !== 'receita' && f.active !== false);
  const cands = [];
  for (const t of txs) {
    if (t.status === 'previsto' || t.date >= today) continue;
    const k = tipoConta(t.account_id), b = k === 'conta' ? 'conta' : k === 'cartao' ? t.account_id : null;
    if (!b) continue;
    if (!primeira[b] || t.date < primeira[b]) primeira[b] = t.date;
    const cat = t.category || '';
    if (t.date < de || NAO_GASTO.has(cat) || CATEGORIAS_OBRA.has(cat) || /empr[eé]stimo|financiamento|juros e multas|mat[eé]ria(l)? de constru/i.test(cat)) continue;
    if (t.recurring_id || t.quote_id || t.project_id || t.installment || t.source === 'orcamento' || SALDO_ROLADO.test(t.description || '')) continue;
    if (t.amount < 0 && despesas.some(f => f.category && f.category === cat && parecido(t.amount, f.amount))) continue;
    cands.push({ t, b, cat });
  }
  for (const { t, b, cat } of cands) {
    if (t.amount <= -GASTO_PONTUAL && !cands.some(o => o.t !== t && o.cat === cat && monthKey(o.t.date) !== monthKey(t.date) && parecido(o.t.amount, t.amount) && o.t.amount < 0)) { pontuais.push(t); continue; }
    if (!por.has(b)) por.set(b, new Map());
    const m = por.get(b); if (!m.has(cat)) m.set(cat, []); m.get(cat).push(t);
  }
  const out = { conta: 0, cartao: {}, itens: {}, pontuais, de, ate: addDays(today, -1) };
  for (const [b, cats] of por) {
    let total = 0; const itens = [];
    for (const [cat, l] of cats) {
      const gastos = l.filter(t => t.amount < 0); if (!gastos.length) continue;
      const usados = cat ? l : gastos;   // entrada sem categoria não abate nada
      const v = -usados.reduce((a, t) => a + Number(t.amount), 0);
      if (v > 0) { total += v; itens.push(...usados); }
    }
    const n = Math.max(30, Math.min(dias, diffDays(today, primeira[b])));
    const v = round2(total / n * 30);
    if (b === 'conta') out.conta = v; else out.cartao[b] = v;
    out.itens[b] = itens;
  }
  return out;
}

/** Segunda-feira da semana de uma data. */
export function inicioSemana(iso) { const { y, m, d } = parseISO(iso); return addDays(iso, -((new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7)); }

/**
 * Reparte a estimativa mensal da conta por semana (segunda a domingo, cortada na virada do mês), só nos dias depois de hoje.
 * agendado: { 'AAAA-MM': valor } já lançado no mês (conta de luz, celular…), que sai da estimativa para não contar 2x.
 */
export function estimativaSemanal(mensal, today, fim, agendado = {}) {
  const out = [];
  if (!(mensal > 0)) return out;
  for (let mk = monthKey(today); mk <= monthKey(fim); mk = addMonthKey(mk, 1)) {
    const ult = parseISO(dayInMonth(mk, 31)).d, fimMes = dayInMonth(mk, 31), sem = [];
    for (let ini = dayInMonth(mk, 1); ini <= fimMes;) {
      const dom = addDays(inicioSemana(ini), 6), f = dom < fimMes ? dom : fimMes, de = ini <= today ? addDays(today, 1) : ini;
      if (de <= f && f <= fim) sem.push({ de, date: f, dias: diffDays(f, de) + 1 });
      ini = addDays(f, 1);
    }
    const nd = sem.reduce((s, x) => s + x.dias, 0), bruto = mensal * nd / ult, liquido = Math.max(0, bruto - (agendado[mk] || 0));
    for (const s of sem) { const v = round2(liquido * s.dias / nd); if (v > 0) out.push({ ...s, amount: -v }); }
  }
  return out;
}

/**
 * Fechamento do ano, mês a mês (mesmas regras da Início, para os números baterem):
 * - receitas: entradas nas contas correntes, pela data, fora transferências/fatura/investimentos e fora
 *   categorias de gasto (entrada em categoria de gasto é estorno e abate o custo);
 * - custos por categoria: saídas − estornos da categoria; cartão pelo ciclo da fatura (mesGasto).
 * opts: { ano, mesGasto(t) -> 'YYYY-MM', ehConta(account_id), ehCartao(account_id), catGasto: Set,
 *   cartaoPorFatura: regime de caixa — compras do cartão ficam de fora e entra a linha "Fatura do cartão" com o que
 *   foi pago no mês (detalhe por conta pagadora, nomeConta(account_id)) }.
 * receitaValida(t): receita só conta quando entrou no banco; o resto vai para `provisao` (só visualização).
 * Entrada de empréstimo vai para `financeiro` (fica fora do resultado, entra só na sobra de caixa).
 * Devolve { meses: [12 chaves], receitas, custos, financeiro: { cat: [12] }, comDados: [12 bool] }.
 */
/**
 * Caixa real das contas correntes, mês a mês: saldo no fim de cada mês = saldo de hoje − o que entrou/saiu depois;
 * entradas/saídas = tudo o que movimentou a conta no mês (inclusive transferências, fatura e investimentos);
 * faturas = pagamentos de fatura de cartão saídos da conta. movs: [{date, amount, category, description}] só do
 * que de fato passou pela conta (lançamentos do banco). Devolve { ini, ent, sai, faturas, fim }; meses futuros = null.
 */
export function caixaMensal(movs, saldoHoje, meses, hoje = todayISO()) {
  const out = { ini: [], ent: [], sai: [], faturas: [], transf: [], fim: [] };
  const ehTransf = t => t.category === 'Transferência';
  for (const mk of meses) {
    const f = dayInMonth(mk, 31);
    if (dayInMonth(mk, 1) > hoje) { for (const k of Object.keys(out)) out[k].push(null); continue; }
    const doMes = movs.filter(t => monthKey(t.date) === mk && t.date <= hoje);
    const depois = movs.filter(t => t.date > f && t.date <= hoje).reduce((a, t) => a + t.amount, 0);
    const ent = round2(doMes.filter(t => t.amount > 0 && !ehTransf(t)).reduce((a, t) => a + t.amount, 0));
    const sai = round2(-doMes.filter(t => t.amount < 0 && !ehTransf(t)).reduce((a, t) => a + t.amount, 0));
    const tr = round2(doMes.filter(ehTransf).reduce((a, t) => a + t.amount, 0));
    const fat = round2(-doMes.filter(t => t.amount < 0 && t.category === 'Pagamento de fatura' && !SALDO_ROLADO.test(t.description || '')).reduce((a, t) => a + t.amount, 0));
    const sf = round2(saldoHoje - depois);
    out.fim.push(sf); out.ent.push(ent); out.sai.push(sai); out.faturas.push(fat); out.transf.push(tr); out.ini.push(round2(sf - ent + sai - tr));
  }
  return out;
}

/**
 * Transferências entre as contas da casa (ex.: Pedro manda para a Lari pagar o cartão): o mesmo valor sai de uma
 * conta corrente da casa e entra em outra até 3 dias depois. Não é receita nem despesa. Devolve os pares
 * [{ sai, entra }] (lançamentos). Fica de fora o que está ligado a fixo, obra ou conta agendada.
 */
export function transferenciasInternas(txs, ehContaDaCasa) {
  const livre = t => t.status !== 'previsto' && ehContaDaCasa(t.account_id) && !t.recurring_id && !t.quote_id
    && !['fixo', 'agenda', 'orcamento'].includes(t.source) && t.category !== 'Pagamento de fatura' && t.category !== 'Investimentos';
  const saidas = txs.filter(t => livre(t) && t.amount < 0).sort((a, b) => a.date.localeCompare(b.date));
  const entradas = txs.filter(t => livre(t) && t.amount > 0);
  const usadas = new Set(), pares = [];
  for (const s of saidas) {
    const e = entradas.filter(e => !usadas.has(e.id) && e.account_id !== s.account_id && Math.abs(e.amount + s.amount) < 0.01 && Math.abs(diffDays(e.date, s.date)) <= 3)
      .sort((a, b) => Math.abs(diffDays(a.date, s.date)) - Math.abs(diffDays(b.date, s.date)))[0];
    if (e) { usadas.add(e.id); pares.push({ sai: s, entra: e }); }
  }
  return pares;
}

/**
 * Lançamento manual que o banco também trouxe (mesma conta, mesmo valor, até 3 dias de diferença): o do banco fica,
 * o manual sai. Pareamento 1 para 1 (duas compras iguais só somem quando o banco trouxer as duas).
 * temBanco(account_id): a conta recebe dados do banco (Open Finance). Devolve [{ manual, banco, certeza }]:
 * certeza = mesma loja/pessoa ou mesma categoria (pode remover sozinho); senão é só "possível duplicado".
 */
export function manuaisDuplicados(txs, temBanco, dias = 3) {
  const manuais = txs.filter(t => !t.external_id && t.status !== 'previsto' && ['manual', 'atalho'].includes(t.source) && temBanco(t.account_id))
    .sort((a, b) => a.date.localeCompare(b.date));
  const usados = new Set(), pares = [];
  for (const m of manuais) {
    const b = txs.filter(b => b.external_id && !usados.has(b.id) && b.account_id === m.account_id && Math.abs(b.amount - m.amount) < 0.01 && Math.abs(diffDays(b.date, m.date)) <= dias)
      .sort((x, y) => Math.abs(diffDays(x.date, m.date)) - Math.abs(diffDays(y.date, m.date)))[0];
    if (b) { usados.add(b.id); pares.push({ manual: m, banco: b, certeza: mesmoLancamento(m, b) }); }
  }
  return pares;
}
/** Os dois falam da mesma loja/pessoa (alguma palavra do nome em comum) ou têm a mesma categoria. */
function mesmoLancamento(m, b) {
  if (m.category && b.category && m.category === b.category) return true;
  if (m.merchant_key && b.merchant_key && m.merchant_key === b.merchant_key) return true;
  const pal = d => new Set(nomeLoja(d).split(' ').filter(p => p.length >= 3));
  const a = pal(m.description), c = pal(b.description);
  return [...a].some(p => c.has(p));
}

/** Entrada de empréstimo/financiamento na conta: é dinheiro de terceiros, não receita (vai para "movimentação financeira"). */
export const EMPRESTIMO_RECEBIDO = /empr[eé]stimo|financiamento/i;

export function fechamentoAno(txs, { ano, mesGasto, ehConta, ehCartao, catGasto, cartaoPorFatura = false, nomeConta = () => 'Conta', ehInterna = () => false, receitaValida = () => true }) {
  const meses = Array.from({ length: 12 }, (_, i) => `${ano}-${pad(i + 1)}`);
  const idx = new Map(meses.map((m, i) => [m, i]));
  const receitas = {}, custos = {}, financeiro = {}, detalhe = {}, comDados = meses.map(() => false);
  const transf = { recebidas: {}, enviadas: {}, internas: {} };
  const provisao = Array(12).fill(0);   // receita provisionada que ainda não entrou no banco (só para ver)   // nome -> [12]; fora do resultado, só para conferir
  const nomeDe = t => (nomeLoja(t.description) || String(t.description || '').trim() || 'sem descrição').replace(/\b\w/g, m => m.toUpperCase());
  const soma = (o, c, i, v) => { (o[c] ||= Array(12).fill(0))[i] += v; };
  for (const t of txs) {
    // provisão de receita (prevista, ou baixada à mão sem o crédito do banco): não entra no resultado
    if (t.amount > 0 && ehConta(t.account_id) && !NAO_GASTO.has(t.category) && !catGasto.has(t.category) && (t.status === 'previsto' || !receitaValida(t))) {
      const i = idx.get(monthKey(t.date)); if (i != null) provisao[i] += t.amount;
      continue;
    }
    if (t.status === 'previsto') continue;
    // regime de caixa: o cartão entra pela fatura paga (saída da conta), não pelas compras
    if (cartaoPorFatura) {
      if (!ehConta(t.account_id)) continue;
      if (t.amount < 0 && t.category === 'Pagamento de fatura' && !SALDO_ROLADO.test(t.description || '')) {
        const i = idx.get(monthKey(t.date)); if (i == null) continue;
        soma(custos, 'Fatura do cartão', i, -t.amount); soma(detalhe['Fatura do cartão'] ||= {}, nomeConta(t.account_id), i, -t.amount); comDados[i] = true;
        continue;
      }
    }
    if (t.category === 'Transferência' && ehConta(t.account_id)) {
      const i = idx.get(monthKey(t.date)); if (i == null) continue;
      if (ehInterna(t)) { if (t.amount < 0) soma(transf.internas, `${nomeConta(t.account_id).replace(/^Paga pela conta de /, '')} → ${nomeDe(t)}`, i, -t.amount); continue; }
      soma(t.amount > 0 ? transf.recebidas : transf.enviadas, nomeDe(t), i, Math.abs(t.amount)); continue;
    }
    if (NAO_GASTO.has(t.category)) continue;
    // receita: pela data, só contas correntes
    if (t.amount > 0 && ehConta(t.account_id) && !catGasto.has(t.category)) {
      const i = idx.get(monthKey(t.date)); if (i == null) continue;
      soma(EMPRESTIMO_RECEBIDO.test(t.category || '') ? financeiro : receitas, t.category || 'Outras entradas', i, t.amount); comDados[i] = true; continue;
    }
    const abate = t.amount > 0 && (catGasto.has(t.category) || (ehCartao(t.account_id) && !!t.category));
    if (t.amount > 0 && !abate) continue;
    const i = idx.get(mesGasto(t)); if (i == null) continue;
    const cat = t.category || 'Sem categoria';
    soma(custos, cat, i, -t.amount); comDados[i] = true;
    // conta por conta: estabelecimento/descrição dentro da categoria
    soma(detalhe[cat] ||= {}, nomeDe(t), i, -t.amount);
  }
  for (const o of [transf.recebidas, transf.enviadas, transf.internas]) for (const nm of Object.keys(o)) o[nm] = o[nm].map(round2);
  for (const c of Object.keys(detalhe)) for (const nm of Object.keys(detalhe[c])) {
    detalhe[c][nm] = detalhe[c][nm].map(round2);
    if (detalhe[c][nm].every(v => Math.abs(v) < 0.005)) delete detalhe[c][nm];
  }
  for (const o of [receitas, custos, financeiro]) for (const c of Object.keys(o)) {
    o[c] = o[c].map(v => (round2(v) <= 0.004 && o === custos ? 0 : round2(v)));
    if (o[c].every(v => Math.abs(v) < 0.005)) delete o[c];
  }
  return { meses, receitas, custos, financeiro, detalhe, transf, provisao: provisao.map(round2), comDados };
}

/**
 * Fluxo de caixa projetado. eventos: [{date, amount, description, ...}].
 * Vencidos e não pagos entram na data de hoje. No mesmo dia, saídas antes das entradas (visão conservadora).
 * realizados: o que já passou pelas contas neste mês; o mês atual sai inteiro (saldo do dia 1º + já feito + previsto).
 */
export function cashFlow(saldoInicial, eventos, today, fim = null, realizados = []) {
  const ev = eventos.map(e => ({ ...e, original: e.date, atrasado: e.date < today, date: e.date < today ? today : e.date }))
    .sort((a, b) => a.date.localeCompare(b.date) || a.amount - b.amount);
  let s = round2(saldoInicial), menor = { saldo: s, date: today };
  const meses = new Map();
  const abrir = mk => { if (!meses.has(mk)) meses.set(mk, { mk, saldoInicial: s, entradas: 0, saidas: 0, saldoFinal: s }); return meses.get(mk); };
  let cur = monthKey(today);
  if (fim || realizados.length) {
    const m = abrir(cur);
    for (const t of realizados) if (t.amount > 0) m.entradas = round2(m.entradas + t.amount); else m.saidas = round2(m.saidas + t.amount);
    m.saldoInicial = round2(s - m.entradas - m.saidas);
  }
  for (const e of ev) {
    if (fim) while (cur < monthKey(e.date)) { cur = addMonthKey(cur, 1); abrir(cur); }
    const m = abrir(monthKey(e.date));
    s = round2(s + e.amount); e.saldo = s;
    if (s < menor.saldo) menor = { saldo: s, date: e.date };
    if (e.amount > 0) m.entradas = round2(m.entradas + e.amount); else m.saidas = round2(m.saidas + e.amount);
    m.saldoFinal = s;
  }
  if (fim) while (cur < monthKey(fim)) { cur = addMonthKey(cur, 1); abrir(cur); }
  return { eventos: ev, meses: [...meses.values()], menor, saldoFinal: s };
}

/**
 * As semanas (segunda a domingo, cortadas na virada do mês) de um mês do fluxo: [{ de, ate, saldoInicial, entradas, saidas, saldoFinal }].
 * m = mês do cashFlow; movs = tudo o que entra e sai nele ({ date, amount }: já realizado + previsto). A última fecha com o saldo final do mês.
 */
export function semanasDoMes(m, movs) {
  const fim = dayInMonth(m.mk, 31), out = [];
  let s = m.saldoInicial;
  for (let de = dayInMonth(m.mk, 1); de <= fim;) {
    const dom = addDays(inicioSemana(de), 6), ate = dom < fim ? dom : fim, l = movs.filter(t => t.date >= de && t.date <= ate);
    const entradas = round2(l.filter(t => t.amount > 0).reduce((a, t) => a + t.amount, 0)), saidas = round2(l.filter(t => t.amount < 0).reduce((a, t) => a + t.amount, 0));
    const saldoFinal = round2(s + entradas + saidas);
    out.push({ de, ate, saldoInicial: s, entradas, saidas, saldoFinal });
    s = saldoFinal; de = addDays(ate, 1);
  }
  return out;
}

// ---------- orçamentos de obra ----------
export const ITENS_OBRA = ['Móveis planejados', 'Pedreiro / mão de obra', 'Elétrica', 'Hidráulica', 'Pintura', 'Gesso e forro', 'Marmoraria',
  'Vidraçaria e esquadrias', 'Piso e revestimento', 'Material de construção', 'Marcenaria', 'Serralheria', 'Ar-condicionado', 'Projeto / arquiteto'];

/** Categoria sugerida a partir do item do orçamento. */
export function categoriaDoItem(item) {
  const s = String(item || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  if (/movei|planejad|marcenar/.test(s)) return 'Móveis e planejados';
  if (/projeto|arquitet|engenh|taxa|alvara|art\b/.test(s)) return 'Projeto e taxas de obra';
  if (/pedreir|mao de obra|pintur|pintor|eletric|encanad|hidraul|gesso|instala|servi/.test(s)) return 'Mão de obra';
  return 'Material de construção';
}

/** Totais de um orçamento a partir dos lançamentos ligados a ele. */
export function quoteProgress(q, txs) {
  const ligados = txs.filter(t => t.quote_id === q.id);
  const pago = round2(-ligados.filter(t => t.status !== 'previsto').reduce((a, t) => a + t.amount, 0));
  const agendado = round2(-ligados.filter(t => t.status === 'previsto').reduce((a, t) => a + t.amount, 0));
  const total = Math.abs(Number(q.total) || 0);
  return { ligados, pago, agendado, total, semAgenda: round2(total - pago - agendado), pct: total ? Math.min(100, pago / total * 100) : 0 };
}

/**
 * Pagamentos previstos de um orçamento aprovado: entrada (se ainda nada foi pago) + parcelas mensais
 * do valor que falta. Cada linha leva quote_id/project_id, então nada é lançado em duplicidade.
 */
export function quoteSchedule(q, pago = 0, hoje = todayISO(), { pagas = 0, reprogramar = false } = {}) {
  const restante = round2(Math.abs(Number(q.total) || 0) - pago);
  if (restante <= 0.009) return [];
  const nome = `${q.item} — ${q.supplier}`;
  const base = { account_id: q.account_id, project_id: q.project_id || null, quote_id: q.id, category: q.category || categoriaDoItem(q.item),
    status: 'previsto', source: 'orcamento', merchant_key: merchantKey(q.supplier) };
  // ao reprogramar, nada é criado com data no passado
  const ajusta = d => (reprogramar && d < hoje ? hoje : d);
  const rows = [];
  let resto = restante;
  const entrada = pago > 0 ? 0 : Math.min(Math.abs(Number(q.entry_amount) || 0), restante);
  const dataEntrada = q.entry_date || hoje;
  if (entrada > 0) {
    rows.push({ ...base, date: ajusta(dataEntrada), description: `${nome} (entrada)`, amount: -round2(entrada), installment: null });
    resto = round2(resto - entrada);
  }
  if (resto > 0.009) {
    const N = Math.max(1, parseInt(q.installments, 10) || 1);
    if (pagas >= N) {
      // todas as parcelas já pagas e ainda sobra valor (ex.: aditivo): um pagamento de saldo
      rows.push({ ...base, date: ajusta(q.first_due ? addMonths(q.first_due, N) : hoje), amount: -resto, description: `${nome} (saldo)`, installment: null });
      return rows;
    }
    const abertas = N - pagas;                            // parcelas que ainda faltam
    let inicio = q.first_due ? addMonths(q.first_due, pagas) : (entrada > 0 ? addMonths(ajusta(dataEntrada), 1) : hoje);
    if (reprogramar && inicio < hoje) inicio = hoje;      // atrasadas: recomeça hoje e segue mês a mês
    const valores = splitCents(resto, abertas);
    for (let i = 0; i < abertas; i++) {
      const k = pagas + i + 1;
      const amount = valores[i];
      rows.push({ ...base, date: addMonths(inicio, i), amount: -amount,
        description: N > 1 ? `${nome} (${k}/${N})` : nome, installment: N > 1 ? `${k}/${N}` : null });
    }
  }
  return rows;
}

// ---------- ciclos de receita (ex.: gastos de 21 a 05 saem da receita do dia 05; de 06 a 20, da receita do dia 20) ----------
const ehReceita = t => t.amount > 0 && !NAO_GASTO.has(t.category) && (t.category || t.status === 'previsto');
const ehGastoCiclo = t => t.amount < 0 && !NAO_GASTO.has(t.category);

/** Datas de recebimento (dias do mês) entre fromMk e toMk, em ordem. */
function paydayDates(days, fromMk, toMk) {
  const out = new Set();
  for (let mk = fromMk; mk <= toMk; mk = addMonthKey(mk, 1)) for (const d of days) out.add(dayInMonth(mk, d));
  return [...out].sort();
}

/**
 * Ciclos de receita. Cada ciclo termina num dia de recebimento e começa no dia seguinte ao recebimento anterior.
 * Receitas entram no ciclo do dia de recebimento mais próximo (salário que cai 1 dia antes/depois não muda de ciclo).
 * Gastos (inclusive compras no cartão, pela data da compra) entram pela data.
 */
export function payCycles(paydays, txs, today, { antes = 5, depois = 1, contas = null } = {}) {
  const days = [...new Set(paydays.map(Number).filter(d => d >= 1 && d <= 31))].sort((a, b) => a - b);
  if (!days.length) return { ciclos: [], atual: -1 };
  const mk = monthKey(today);
  const datas = paydayDates(days, addMonthKey(mk, -(antes + 2)), addMonthKey(mk, depois + 2));
  const ciclos = [];
  for (let i = 1; i < datas.length; i++) ciclos.push({ inicio: addDays(datas[i - 1], 1), fim: datas[i], pagamento: datas[i],
    receitas: 0, receitasPrevistas: 0, gastos: 0, previstos: 0, porCategoria: {}, entradas: [] });
  const doDia = d => ciclos.find(c => c.inicio <= d && d <= c.fim);
  // receita que cai até 3 dias antes/depois de um dia de recebimento fica nesse ciclo; fora disso, no ciclo da própria data
  const maisProximo = d => { const b = ciclos.reduce((best, c) => { const dd = Math.abs(diffDays(c.pagamento, d)); return !best || dd < best.dd || (dd === best.dd && c.pagamento > best.c.pagamento) ? { c, dd } : best; }, null); return b && b.dd <= 3 ? b.c : doDia(d); };
  for (const t of txs) {
    if (ehReceita(t) && (!contas || contas.has(t.account_id))) {
      const c = maisProximo(t.date); if (!c) continue;
      if (t.status === 'previsto') c.receitasPrevistas += t.amount; else { c.receitas += t.amount; c.entradas.push(t); }
    } else if (ehGastoCiclo(t)) {
      const c = doDia(t.date); if (!c) continue;
      if (t.status === 'previsto') c.previstos -= t.amount;
      else { c.gastos -= t.amount; const k = t.category || 'Sem categoria'; c.porCategoria[k] = (c.porCategoria[k] || 0) - t.amount; }
    }
  }
  for (const c of ciclos) {
    for (const k of ['receitas', 'receitasPrevistas', 'gastos', 'previstos']) c[k] = round2(c[k]);
    c.receitaTotal = round2(c.receitas + c.receitasPrevistas);
    c.saldo = round2(c.receitaTotal - c.gastos - c.previstos);
    c.dias = diffDays(c.fim, c.inicio) + 1;
  }
  const atual = ciclos.findIndex(c => c.inicio <= today && today <= c.fim);
  const ini = Math.max(0, atual - antes);
  return { ciclos: ciclos.slice(ini, atual + depois + 1), atual: atual - ini };
}

// ---------- metas de orçamento por categoria ----------
const RECEITAS = new Set(CATEGORIAS_PADRAO.receita);
export const CATEGORIAS_GASTO = CATEGORIAS.filter(c => !NAO_GASTO.has(c) && !RECEITAS.has(c));
export const CATEGORIAS_OBRA = new Set(['Móveis e planejados', 'Material de construção', 'Mão de obra', 'Projeto e taxas de obra']);

/**
 * Andamento das metas do mês: quanto já foi gasto (realizado), quanto ainda está agendado (previsto)
 * e a projeção pelo ritmo do mês. Gasto = saídas da categoria no mês; estornos (entradas na categoria) abatem.
 */
export function budgetProgress(budgets, txs, mk, today) {
  const { y, m } = parseISO(`${mk}-01`), dim = daysInMonth(y, m);
  const dia = monthKey(today) === mk ? parseISO(today).d : (mk < monthKey(today) ? dim : 0);
  return budgets.filter(b => Number(b.amount) > 0).map(b => {
    const doMes = txs.filter(t => t.category === b.category && monthKey(t.date) === mk);
    const gasto = round2(Math.max(0, -doMes.filter(t => t.status !== 'previsto').reduce((s, t) => s + Number(t.amount), 0)));
    const agendado = round2(-doMes.filter(t => t.status === 'previsto' && t.amount < 0).reduce((s, t) => s + Number(t.amount), 0));
    const meta = Number(b.amount);
    const projecao = dia > 0 ? round2(gasto / dia * dim) : 0;
    const pct = Math.round(gasto / meta * 100);
    const total = gasto + agendado;
    const status = total > meta + 0.009 ? 'estourou' : (pct >= 80 || (dia >= 7 && projecao > meta)) ? 'atencao' : 'ok';
    return { category: b.category, meta, gasto, agendado, resta: round2(meta - total), pct, projecao, status, id: b.id };
  }).sort((a, b) => b.gasto / b.meta - a.gasto / a.meta);
}

/** Média mensal por categoria nos últimos `meses` meses fechados — base para sugerir metas. */
export function categoryAverages(txs, today, meses = 3, receitas = RECEITAS) {
  const mk = monthKey(today), soma = {}, comDados = new Set();
  for (const t of txs) {
    // gastos de obra/orçamento são pontuais e têm controle próprio: não entram na média do dia a dia
    if (t.status === 'previsto' || !t.category || NAO_GASTO.has(t.category) || receitas.has(t.category) || t.project_id || t.quote_id || CATEGORIAS_OBRA.has(t.category)) continue;
    const k = monthKey(t.date);
    if (k >= mk || k < addMonthKey(mk, -meses)) continue;
    comDados.add(k);
    soma[t.category] = (soma[t.category] || 0) - Number(t.amount);
  }
  const n = Math.max(1, comDados.size), out = {};
  for (const [c, v] of Object.entries(soma)) if (v > 0) out[c] = round2(v / n);
  return out;
}

export function budgetAlerts(progress) {
  return progress.filter(p => p.status !== 'ok').map(p => ({
    tipo: 'meta', nivel: p.status === 'estourou' ? 'alto' : 'medio', categoria: p.category, valor: p.gasto, media: p.meta,
    texto: p.status === 'estourou'
      ? `Meta de ${p.category} estourada: ${fmtBRL(p.gasto + p.agendado)} de ${fmtBRL(p.meta)}${p.agendado ? ' (contando o agendado)' : ''}.`
      : p.pct >= 80 ? `${p.category}: ${p.pct}% da meta já usada (${fmtBRL(p.gasto)} de ${fmtBRL(p.meta)}).`
      : `${p.category}: no ritmo atual o mês fecha em ${fmtBRL(p.projecao)}, acima da meta de ${fmtBRL(p.meta)}.`,
  }));
}

// ---------- assistente: lançamento por texto ("gastei 45,90 na padaria ontem no cartão") ----------
const semAcento = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const PALAVRAS_CATEGORIA = [
  [/\b(supermercado|mercado|hortifruti|sacolao|feira|atacadao|assai|carrefour)\b/, 'Mercado'],
  [/\b(padaria|pao|paes)\b/, 'Padaria'],
  [/\b(ifood|delivery|rappi|ze delivery)\b/, 'Delivery'],
  [/\b(restaurante|almoco|jantar|lanche|lanchonete|pizza|hamburguer|sushi|cafe|cafeteria)\b/, 'Restaurante'],
  [/\b(uber|99|taxi|onibus|metro|estacionamento|pedagio|passagem de onibus)\b/, 'Transporte'],
  [/\b(gasolina|combustivel|posto|etanol|alcool|diesel|abastec\w*)\b/, 'Combustível'],
  [/\b(farmacia|remedio|remedios|drogaria|drogasil|raia)\b/, 'Farmácia'],
  [/\b(medico|consulta|exame|dentista|plano de saude|hospital|psicolog\w*|fisioterap\w*)\b/, 'Saúde'],
  [/\b(escola|curso|faculdade|mensalidade escolar|livro|livros|material escolar)\b/, 'Educação'],
  [/\b(luz|energia|agua|internet|gas|telefone|celular|condominio|iptu)\b/, 'Contas da casa'],
  [/\b(aluguel)\b/, 'Moradia'],
  [/\b(pedreiro|mao de obra|eletricista|encanador|pintor|gesseiro|azulejista|diarista|servente)\b/, 'Mão de obra'],
  [/\b(cimento|areia|tijolo|piso|pisos|porcelanato|argamassa|tinta|material de construcao|madeira|ferragem)\b/, 'Material de construção'],
  [/\b(moveis|movel|marcenaria|marceneiro|planejad\w*|sofa|colchao)\b/, 'Móveis e planejados'],
  [/\b(netflix|spotify|assinatura|amazon prime|disney|hbo|youtube premium|icloud)\b/, 'Assinaturas'],
  [/\b(roupa|roupas|sapato|tenis|camisa|calca|vestido)\b/, 'Vestuário'],
  [/\b(pet|petshop|racao|veterinario|banho e tosa)\b/, 'Pets'],
  [/\b(cinema|show|teatro|bar|balada|passeio)\b/, 'Lazer'],
  [/\b(presente|presentes)\b/, 'Presentes'],
  [/\b(geladeira|fogao|microondas|maquina de lavar|eletrodomestico\w*|televisao|notebook)\b/, 'Compras'],
  [/\b(hotel|pousada|viagem|passagem aerea|airbnb)\b/, 'Viagem'],
  [/\b(fralda|fraldas|creche|baba)\b/, 'Filhos'],
  [/\b(salario|adiantamento)\b/, 'Salário'],
];
const VERBOS_ENTRADA = /\b(recebi|recebemos|ganhei|ganhamos|entrou|caiu|reembolso|reembolsaram|me pagaram|depositaram)\b/;
const RUIDO = new Set(('gastei gastamos paguei pagamos comprei compramos recebi recebemos ganhei ganhamos entrou caiu foi foram deu custou ' +
  'de do da dos das no na nos nas em com pra para pro o a os as um uma uns umas e reais real conto contos pila r$ rs hoje ontem anteontem dia ' +
  'cartao credito debito pix conta corrente via pelo pela meu minha nosso nossa lancar lanca anota anotar registra registrar mil vezes parcelado parcelada sem juros x')
  .split(' '));

/**
 * Interpreta um texto livre em um lançamento. Devolve só o que conseguiu entender:
 * { amount (negativo = saída), date, description, category, account_id, parcelas, entendido: [...], faltando: [...] }.
 * ctx: { today, accounts, me, members, ruleCat(key) }
 */
export function parseAssistente(texto, ctx) {
  const today = ctx.today || todayISO();
  let s = ' ' + semAcento(texto).replace(/[!?;]/g, ' ') + ' ';
  const out = { parcelas: 1, entendido: [], faltando: [] };

  // parcelas: "3x", "em 3 vezes", "parcelado em 10"
  const mp = s.match(/\b(\d{1,2})\s*x\b|\bem\s+(\d{1,2})\s*(?:x|vezes)\b|\bparcelad[oa]\s+em\s+(\d{1,2})\b/);
  if (mp) { out.parcelas = Math.max(1, parseInt(mp[1] || mp[2] || mp[3], 10)); s = s.replace(mp[0], ' '); }

  // data: dd/mm(/aa), "dia 12", hoje, ontem, anteontem
  let date = today;
  const md = s.match(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/);
  const mdia = s.match(/\bdia\s+(\d{1,2})\b/);
  const { y: ty, m: tm } = parseISO(today);
  if (md) {
    const yy = md[3] ? (md[3].length === 2 ? 2000 + +md[3] : +md[3]) : ty;
    let d = toISO(yy, +md[2], Math.min(+md[1], daysInMonth(yy, +md[2])));
    if (!md[3] && d > today) d = toISO(yy - 1, +md[2], +md[1]);
    date = d; s = s.replace(md[0], ' ');
  } else if (mdia) {
    let d = dayInMonth(monthKey(today), +mdia[1]);
    if (d > today) d = dayInMonth(addMonthKey(monthKey(today), -1), +mdia[1]);
    date = d; s = s.replace(mdia[0], ' ');
  } else if (/\banteontem\b/.test(s)) date = addDays(today, -2);
  else if (/\bontem\b/.test(s)) date = addDays(today, -1);
  out.date = date;
  if (date !== today) out.entendido.push('data');

  // valor: "45,90", "R$ 1.200", "1200", "2 mil", "1,5 mil"
  const mv = s.match(/(?:r\$\s*)?(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)(\s*mil\b)?/);
  if (mv) {
    let v = parseMoney(mv[1].includes(',') || /\.\d{3}$/.test(mv[1]) ? mv[1] : mv[1].replace('.', ','));
    if (mv[2]) v *= 1000;
    out.valor = round2(v); s = s.replace(mv[0], ' ');
  } else out.faltando.push('valor');

  const entrada = VERBOS_ENTRADA.test(s);

  // conta: nome de outra pessoa da casa, banco citado, cartão x conta
  const visiveis = (ctx.accounts || []).filter(a => !a.archived);
  let dono = ctx.me;
  for (const m of ctx.members || []) {
    const nome = semAcento(m.name).trim().split(/\s+/)[0];
    if (m.id !== ctx.me && nome.length >= 3 && new RegExp(`\\b${nome}\\b`).test(s) && visiveis.some(a => a.owner_id === m.id)) {
      dono = m.id; s = s.replace(new RegExp(`\\b(d[ao]\\s+)?${nome}\\b`), ' ');
    }
  }
  let kind = /\b(cartao|credito)\b/.test(s) || out.parcelas > 1 ? 'cartao' : /\b(pix|debito|conta|boleto|transferencia|ted)\b/.test(s) || entrada ? 'conta' : null;
  let cands = visiveis.filter(a => a.owner_id === dono);
  const porNome = cands.filter(a => semAcento(a.name).split(/\s+/).some(w => w.length >= 3 && !['conta', 'cartao', 'corrente'].includes(w) && new RegExp(`\\b${w}\\b`).test(s)));
  if (porNome.length) { cands = porNome; for (const a of porNome) for (const w of semAcento(a.name).split(/\s+/)) if (w.length >= 3) s = s.replace(new RegExp(`\\b${w}\\b`, 'g'), ' '); }
  const acc = (kind && cands.find(a => a.kind === kind)) || cands.find(a => a.kind === 'conta') || cands[0];
  if (acc) { out.account_id = acc.id; if (kind || dono !== ctx.me || porNome.length) out.entendido.push('conta'); }

  // descrição: o que sobra sem as palavras de ligação
  const palavras = s.replace(/[^\p{L}\p{N}\s&-]/gu, ' ').split(/\s+/).filter(w => w && !RUIDO.has(w) && !/^\d+$/.test(w));
  const original = String(texto || '').split(/\s+/);
  const bonita = palavras.map(w => original.find(o => semAcento(o).replace(/[^\p{L}\p{N}&-]/gu, '') === w)?.replace(/[^\p{L}\p{N}&-]/gu, '') || w);
  const desc = bonita.join(' ').trim();
  out.description = desc ? desc.charAt(0).toUpperCase() + desc.slice(1) : (entrada ? 'Recebimento' : '');
  if (!desc) out.faltando.push('descrição');

  // categoria: regra aprendida > palavras-chave > receita genérica
  const key = merchantKey(out.description);
  let cat = (ctx.ruleCat && desc && ctx.ruleCat(key)) || null;
  if (!cat && ctx.categorias?.length) {
    const alvo = ' ' + semAcento(texto) + ' ';
    const achada = [...ctx.categorias].sort((a, b) => b.length - a.length).find(c => { const n = semAcento(c); return n.length >= 3 && alvo.includes(' ' + n + ' '); });
    if (achada) cat = achada;
  }
  if (!cat) { const alvo = ' ' + semAcento(texto) + ' '; for (const [re, c] of PALAVRAS_CATEGORIA) if (re.test(alvo)) { cat = c; break; } }
  if (cat && ctx.categorias?.length && !ctx.categorias.includes(cat) && !MOVIMENTACOES.includes(cat)) cat = null;
  if (!cat && entrada) cat = 'Outras receitas';
  if (cat === 'Salário' && !entrada) cat = null;
  out.category = cat;
  if (cat) out.entendido.push('categoria');

  if (out.valor != null) out.amount = entrada ? out.valor : -out.valor;
  out.ok = out.valor != null && !!out.description && !!out.account_id;
  return out;
}

// ---------- assistente conciliador ----------
// Dicionário de lojas e palavras comuns em extratos brasileiros → categoria padrão.
// A ordem importa: o primeiro que casar vence (mais específico primeiro).
// Padrões fixos (pedido da família): iFood/Keeta/Uber Eats → Delivery; Uber/99 → categoria do Uber.
// Se a casa usa outro nome (ex.: "Uber"), vale a categoria que tiver a palavra.
export const FIXOS = [
  [/ifood|\bifd\b|keeta|uber ?eats/, 'Delivery', ['delivery']],
  [/\buber\b|uber ?rides|\*uber|(^|[^\d])99 ?(app|pop|taxi|tecnologia|\*)|99app|^99 /, 'Uber e táxi', ['uber', 'taxi']],
];
export function categoriaFixa(desc, categorias) {
  const d = ' ' + semAcento(desc) + ' ';
  const f = FIXOS.find(([re]) => re.test(d)); if (!f) return null;
  const [, alvo, apelidos] = f;
  if (!categorias || categorias.includes(alvo)) return alvo;
  return categorias.find(c => apelidos.some(a => semAcento(c).includes(a))) || null;
}
// movimentações do próprio dinheiro (não são gasto nem receita)
const MOV_FATURA = /\b(pagamento (d[aeo] )?fatura|pagamento recebido|pgto fatura)\b/;
const MOV_INVEST = /\b(aplicacao|resgate|rdb|cdb|caixinha|dinheiro guardado|dinheiro resgatado|investimento|tesouro direto|poupanca)\b/;
const RECEITA_SALARIO = /\b(salario|folha de pagamento|proventos|pagamento de salario|vencimentos)\b/;
const RECEITA_RENDIMENTO = /\b(rendimento|rendimentos|juros sobre)\b/;
const RECEITA_REEMBOLSO = /\b(estorno|reembolso|cashback|devolucao)\b/;

/** O nome no Pix é desta pessoa? ("PEDRO SERVICOS CONTABEIS LTDA" bate com "Pedro") */
export function nomeBate(nomePix, nome) {
  const p = ' ' + semAcento(nomePix).replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim() + ' ';
  const nomes = [].concat(nome || []).map(n => semAcento(n).trim()).filter(n => n.length >= 3);
  return nomes.some(n => p.includes(' ' + n + ' '));
}
/** Transferência sua para você: dia 3–9 salário, 17–23 adiantamento, 27–2 vale-transporte. */
export function receitaPeloDia(iso) {
  const d = parseISO(iso).d;
  if (d >= 3 && d <= 9) return 'Salário';
  if (d >= 17 && d <= 23) return 'Adiantamento';
  if (d >= 27 || d <= 2) return 'Vale-transporte';
  return null;
}

/**
 * Sugere a categoria de um lançamento para conciliar.
 * ctx: { rules: Map(merchantKey→categoria), historico: Map(merchantKey→categoria), categorias: [nomes ativos], pessoas: [nomes da família] }
 * Devolve { category, fonte } ou null. fonte: 'regra' | 'histórico' | 'movimentação' | 'loja' | 'tipo'
 */
export function sugerirCategoria(t, ctx = {}) {
  const r0 = sugerirCategoria0(t, ctx);
  return r0 && ctx.categorias ? { ...r0, category: nomeNaCasa(r0.category, ctx.categorias) } : r0;
}
function sugerirCategoria0(t, ctx = {}) {
  const key = t.merchant_key || merchantKey(t.description);
  const existe = c => c && (MOVIMENTACOES.includes(c) || !ctx.categorias || ctx.categorias.includes(c) || ctx.categorias.includes(nomeNaCasa(c, ctx.categorias)));
  // padrão fixo da família: vale antes de regra e histórico
  if (SALDO_ROLADO.test(t.description || '')) return { category: 'Pagamento de fatura', fonte: 'movimentação' };
  const fixo = t.amount < 0 && !pessoaDoPix(t.description) ? categoriaFixa(t.description, ctx.categorias) : null;
  if (fixo) return { category: fixo, fonte: 'padrão' };
  const r = ctx.rules?.get(key); if (existe(r)) return { category: r, fonte: 'regra' };
  const h = ctx.historico?.get(key); if (existe(h)) return { category: h, fonte: 'histórico' };
  const d = ' ' + semAcento(t.description) + ' ';
  if (MOV_FATURA.test(d)) return { category: 'Pagamento de fatura', fonte: 'movimentação' };
  if (MOV_INVEST.test(d)) return { category: 'Investimentos', fonte: 'movimentação' };
  const pessoa = pessoaDoPix(t.description);
  // transferência que você mesmo fez para você (da PJ ou de outra conta sua): receita pelo dia do mês
  if (pessoa && t.amount > 0 && ctx.donoNome && nomeBate(pessoa, ctx.donoNome(t))) {
    const c = receitaPeloDia(t.date);
    return existe(c) ? { category: c, fonte: 'dia' } : null;
  }
  if (pessoa && ctx.pessoas?.some(n => nomeBate(pessoa, n))) return { category: 'Transferência', fonte: 'movimentação' };
  if (t.amount > 0) {
    const c = RECEITA_SALARIO.test(d) ? 'Salário' : RECEITA_RENDIMENTO.test(d) ? 'Rendimentos' : RECEITA_REEMBOLSO.test(d) ? 'Reembolso'
      : /\b(emprestimo|credito pessoal|valor liberado|contratacao de credito)\b/.test(d) ? 'Empréstimo' : null;
    return existe(c) ? { category: c, fonte: 'tipo' } : null;
  }
  const loja = categoriaPorLoja(t.description);
  if (pessoa && !loja) return null;   // Pix para uma pessoa: só vocês sabem o que foi (Pix para "GONCALVES MARMITEX" é loja)
  if (pessoa && t.amount > 0) return null;
  if (loja && existe(loja)) return { category: loja, fonte: 'loja' };
  const parecido = categoriaPorPalavras(t.description, ctx.palavras);
  if (parecido && existe(parecido)) return { category: parecido, fonte: 'parecido' };
  return null;
}

/** Categoria mais usada por loja nos lançamentos já conciliados (para sugerir pelo histórico). */
export function historicoCategorias(txs) {
  const cont = new Map();
  for (const t of txs) {
    if (t.status !== 'conciliado' || !t.category || t.quote_id || t.recurring_id) continue;
    const k = t.merchant_key || merchantKey(t.description); if (!k) continue;
    const m = cont.get(k) || new Map(); m.set(t.category, (m.get(t.category) || 0) + 1); cont.set(k, m);
  }
  return new Map([...cont].map(([k, m]) => [k, [...m].sort((a, b) => b[1] - a[1])[0][0]]));
}

/** Agrupa pendentes por loja, com a sugestão de cada grupo. Grupos maiores primeiro. */
export const ehTransferencia = desc => !!pessoaDoPix(desc) || /\b(transfer[eê]ncia|pix|ted|doc)\b/i.test(String(desc || ''));
export function gruposConciliar(pendentes, ctx) {
  const g = new Map();
  for (const t of pendentes) {
    // Pix e transferências ficam sempre separados: cada um pode ser uma coisa diferente
    const k = ehTransferencia(t.description) ? t.id : (t.merchant_key || merchantKey(t.description) || t.id);
    const sinal = t.amount < 0 ? '-' : '+';
    const id = k + sinal;
    if (!g.has(id)) g.set(id, { key: k, itens: [], total: 0 });
    const x = g.get(id); x.itens.push(t); x.total = round2(x.total + t.amount);
  }
  return [...g.values()].map(x => ({ ...x, individual: x.key === x.itens[0].id, sugestao: sugerirCategoria(x.itens[0], ctx) }))
    .sort((a, b) => b.itens.length - a.itens.length || Math.abs(b.total) - Math.abs(a.total));
}

/**
 * Recebimentos (ou pagamentos) previstos que podem ser este lançamento do banco:
 * mesmo sentido (entrada/saída), até `dias` de distância. Mais perto na data primeiro; empate, valor mais parecido.
 */
export function previstosCandidatos(t, txs, dias = 20) {
  // saídas: só valores parecidos (até 30% de diferença); entradas: qualquer valor (transferência da PJ pode vir diferente)
  const perto = p => t.amount > 0 || Math.abs(Math.abs(p.amount) - Math.abs(t.amount)) <= Math.abs(p.amount) * 0.3;
  return txs.filter(p => p.status === 'previsto' && p.id !== t.id && Math.sign(p.amount) === Math.sign(t.amount) && Math.abs(diffDays(p.date, t.date)) <= dias && perto(p))
    .map(p => ({ p, dd: Math.abs(diffDays(p.date, t.date)), dv: Math.abs(Math.abs(p.amount) - Math.abs(t.amount)) }))
    .sort((a, b) => a.dd - b.dd || a.dv - b.dv).map(x => x.p);
}

/** O previsto que dá para ligar sozinho: até 7 dias e até 25% de diferença no valor. */
export function previstoProvavel(t, cands) {
  const p = cands[0];
  return p && Math.abs(diffDays(p.date, t.date)) <= 7 && Math.abs(Math.abs(p.amount) - Math.abs(t.amount)) <= Math.abs(p.amount) * 0.25 ? p : null;
}

// ---------- categorias repetidas (singular x plural, maiúsculas, acentos) ----------
const normCat = s => semAcento(s).replace(/\s+/g, ' ').trim();
const plurais = n => [n + 's', n + 'es', n.replace(/l$/, 'is'), n.replace(/ao$/, 'oes'), n.replace(/m$/, 'ns'), n.replace(/ao$/, 'aes')];
/** O nome que a casa usa: "Restaurante" vira "Restaurantes" se só existir o plural (e vice-versa). */
export function nomeNaCasa(nome, categorias) {
  if (!nome || !categorias || categorias.includes(nome)) return nome;
  const n = normCat(nome);
  return categorias.find(c => { const m = normCat(c); return m === n || plurais(n).includes(m) || plurais(m).includes(n); }) || nome;
}
/** Pares a juntar: { de, para } — sempre fica a do plural (ou, se iguais, a ativa/mais antiga). */
export function categoriasDuplicadas(cats) {
  const out = [], usados = new Set();
  const ativos = [...cats].sort((a, b) => (a.archived ? 1 : 0) - (b.archived ? 1 : 0));
  for (const a of ativos) {
    if (usados.has(a.id)) continue;
    const na = normCat(a.name);
    for (const b of ativos) {
      if (b.id === a.id || usados.has(b.id) || b.kind !== a.kind) continue;
      const nb = normCat(b.name);
      if (nb === na) { out.push({ de: b, para: a }); usados.add(b.id); }
      else if (plurais(na).includes(nb)) { out.push({ de: a, para: b }); usados.add(a.id); break; }
      else if (plurais(nb).includes(na)) { out.push({ de: b, para: a }); usados.add(b.id); }
    }
  }
  return out;
}

/** Fixo com prazo: n parcelas mensais de `valor`, no dia `dia`, a partir do mês `mk0` (YYYY-MM). */
export function parcelasFixas({ account_id, description, valor, dia, mk0, n, kind = 'despesa', category = null }) {
  return Array.from({ length: n }, (_, i) => {
    const mk = addMonthKey(mk0, i);
    return { account_id, date: dayInMonth(mk, dia), description: `${description} (${i + 1}/${n})`, merchant_key: merchantKey(description),
      amount: kind === 'receita' ? Math.abs(valor) : -Math.abs(valor), category, status: 'previsto', source: 'agenda', installment: `${i + 1}/${n}` };
  });
}

/**
 * Parcelado lançado à mão que já veio do banco como empréstimo (Open Finance): mesma pessoa e parcela até 5% diferente.
 * Devolve os ids das parcelas ainda previstas a remover (as já pagas ficam). donoDaConta(account_id) -> member id.
 */
export function parceladosTrocadosPorEmprestimo(txs, loans, donoDaConta) {
  if (!loans?.length) return [];
  const grupos = new Map();
  for (const t of txs) {
    if (t.source !== 'agenda' || !t.installment || t.external_id) continue;
    const base = String(t.description || '').replace(/\s*\(\d+\/\d+\)\s*$/, ''), k = t.account_id + '|' + base + '|' + t.installment.split('/')[1];
    if (!grupos.has(k)) grupos.set(k, { dono: donoDaConta(t.account_id), itens: [] });
    grupos.get(k).itens.push(t);
  }
  const usados = new Set(), fora = [];
  for (const g of grupos.values()) {
    const pend = g.itens.filter(t => t.status === 'previsto'); if (!pend.length) continue;
    const ehEmprestimo = /empr[eé]st|financ|cr[eé]dito pessoal|consignad/i.test(g.itens[0].description + ' ' + (g.itens[0].category || ''));
    if (!ehEmprestimo) continue;   // sofá parcelado de R$ 700 não é o empréstimo de R$ 715
    const valor = Math.abs(pend[0].amount);
    const l = loans.filter(l => !usados.has(l.id) && l.owner_id === g.dono && l.parcela && Math.abs(l.parcela - valor) <= valor * 0.05)
      .sort((a, b) => Math.abs(a.parcela - valor) - Math.abs(b.parcela - valor))[0];
    if (!l) continue;
    usados.add(l.id); fora.push(...pend.map(t => t.id));
  }
  return fora;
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

// ---------- aprendizado por palavras: o que vocês já classificaram ensina nomes parecidos ----------
const PALAVRAS_FRACAS = new Set(['compra', 'debito', 'credito', 'pagamento', 'transferencia', 'enviada', 'recebida', 'pelo', 'para', 'servicos', 'servico', 'comercio', 'pix', 'loja', 'casa', 'center', 'centro', 'brasil', 'silva', 'santos', 'souza', 'oliveira', 'pereira', 'costa', 'alves', 'lima', 'ferreira', 'rodrigues', 'gomes', 'martins']);
const palavrasDe = desc => [...new Set(nomeLoja(desc).split(' ').filter(w => w.length >= 4 && !PALAVRAS_FRACAS.has(w)))];
/** Mapa palavra -> Map(categoria -> vezes), a partir dos lançamentos já conciliados (sem Pix a pessoas). */
export function aprenderPalavras(txs) {
  const m = new Map();
  for (const t of txs) {
    if (t.status !== 'conciliado' || !t.category || t.quote_id || t.recurring_id || t.amount >= 0 || pessoaDoPix(t.description)) continue;
    for (const w of palavrasDe(t.description)) { const c = m.get(w) || new Map(); c.set(t.category, (c.get(t.category) || 0) + 1); m.set(w, c); }
  }
  return m;
}
/** Categoria de um nome novo pelas palavras que ele divide com lojas já classificadas (só se as palavras concordam). */
export function categoriaPorPalavras(desc, mapa) {
  if (!mapa?.size) return null;
  const votos = new Map();
  for (const w of palavrasDe(desc)) {
    const c = mapa.get(w); if (!c) continue;
    const tot = [...c.values()].reduce((a, b) => a + b, 0), [cat, n] = [...c].sort((a, b) => b[1] - a[1])[0];
    if (n / tot >= 0.8) votos.set(cat, (votos.get(cat) || 0) + n);
  }
  if (votos.size !== 1) return null;
  return [...votos.keys()][0];
}
