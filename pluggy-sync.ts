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
  [/\buber\b|(^|[^\d])99 ?(app|pop|taxi|tecnologia|\*)|99app|^99 /, 'Uber e táxi', ['uber', 'taxi']],
];
export function categoriaFixa(desc, categorias) {
  const d = ' ' + semAcento(desc) + ' ';
  if (d.split(' - ').length > 1 && /transfer|pix/.test(d)) return null;   // Pix para a empresa não é corrida
  const f = FIXOS.find(([re]) => re.test(d)); if (!f) return null;
  const [, alvo, apelidos] = f;
  if (!categorias || categorias.includes(alvo)) return alvo;
  return categorias.find((c) => apelidos.some((a) => semAcento(c).includes(a))) || null;
}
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
  const fixo = amount < 0 ? categoriaFixa(desc, categorias) : null;
  if (fixo) return fixo;
  if (rules.has(k)) return rules.get(k);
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

async function sincronizarPessoa(sql, link) {
  const [seg] = await sql`select decrypted_secret from vault.decrypted_secrets where id = ${link.secret_id}`;
  if (!seg) throw new Error('Client Secret não encontrado');
  const { apiKey } = await pluggy('/auth', null, { method: 'POST', body: JSON.stringify({ clientId: link.client_id, clientSecret: seg.decrypted_secret }) });

  const avisos = [], contasPluggy = [];
  let bancoEm = null; // quando o Meu Pluggy buscou os dados no banco pela última vez
  for (const itemId of link.item_ids || []) {
    try {
      const item = await pluggy(`/items/${itemId}`, apiKey);
      const em = item.lastUpdatedAt || item.updatedAt;
      if (em && (!bancoEm || em > bancoEm)) bancoEm = em;
      if (item.status === 'LOGIN_ERROR' || item.error?.code === 'USER_AUTHORIZATION_EXPIRED')
        avisos.push('A autorização do Open Finance expirou: renove em dashboard.pluggy.ai (Conectar conta → MeuPluggy).');
      const acc = await pluggy(`/accounts?itemId=${itemId}`, apiKey);
      for (const a of acc.results || []) contasPluggy.push({ id: a.id, itemId, name: a.marketingName || a.name, type: a.type, subtype: a.subtype, number: a.number, balance: a.balance });
    } catch (e) { avisos.push(`Conexão ${String(itemId).slice(0, 8)}…: ${e.message}`); }
  }

  const minhas = await sql`select id, name, kind, balance_at from accounts where owner_id = ${link.member_id} and household_id = ${link.household_id} and not archived`;
  const mapa = { ...(link.account_map || {}) };
  const ocupadas = new Set(Object.values(mapa));
  for (const pa of contasPluggy) {
    if (mapa[pa.id]) continue;
    if (pa.type === 'BANK' && pa.subtype && pa.subtype !== 'CHECKING_ACCOUNT') continue; // poupança: só se a pessoa vincular à mão
    const kind = pa.type === 'CREDIT' ? 'cartao' : 'conta';
    const livres = minhas.filter((a) => a.kind === kind && !ocupadas.has(a.id));
    if (livres.length === 1) { mapa[pa.id] = livres[0].id; ocupadas.add(livres[0].id); }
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
    const recebidas = (await transacoes(apiKey, pa.id, de, ate)).map((t) => converter(t, pa.type));
    const existentes = (await sql`select id, date::text as date, amount::float8 as amount, status, source, external_id, category
      from transactions where account_id = ${appId} and date >= ${addDays(de, -20)}`);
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

  const semVinculo = contasPluggy.filter((pa) => !mapa[pa.id]).length;
  const bancoTxt = bancoEm ? `Meu Pluggy atualizou o banco em ${new Date(bancoEm).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' })}` : '';
  const status = [`${novos} novo(s), ${conciliados} conciliado(s) com o que já existia`, bancoTxt, semVinculo ? `${semVinculo} conta(s) do banco sem vínculo — escolha em Mais → Open Finance` : '', ...avisos].filter(Boolean).join(' · ');
  if (avisos.length && !contasPluggy.length)
    await sql`update pluggy_links set accounts = ${sql.json(contasPluggy)}, account_map = ${sql.json(mapa)}, last_status = ${status} where member_id = ${link.member_id}`;
  else
    await sql`update pluggy_links set accounts = ${sql.json(contasPluggy)}, account_map = ${sql.json(mapa)}, last_sync_at = now(), last_status = ${status} where member_id = ${link.member_id}`;
  return { novos, conciliados, contas: contasPluggy.length, semVinculo, avisos, status, bancoEm };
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
