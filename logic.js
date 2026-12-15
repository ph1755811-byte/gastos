// Regras de negócio puras (sem tela, sem banco) — testáveis com Node.

export const CATEGORIAS = [
  'Mercado', 'Restaurante', 'Delivery', 'Padaria', 'Transporte', 'Combustível', 'Moradia',
  'Contas da casa', 'Saúde', 'Farmácia', 'Educação', 'Filhos', 'Lazer', 'Compras', 'Vestuário',
  'Assinaturas', 'Móveis e planejados', 'Material de construção', 'Mão de obra', 'Projeto e taxas de obra', 'Pets', 'Viagem', 'Presentes', 'Impostos e taxas', 'Salário', 'Outras receitas',
  'Transferência', 'Pagamento de fatura', 'Investimentos', 'Outros',
];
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
  if (!a.balance_at) return true;
  const ref = Date.parse(a.balance_at), dia = todayISO(new Date(ref));
  if (t.date !== dia) return t.date > dia;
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
/** Em qual fatura cai uma compra. Compras no dia do fechamento ou depois vão para a fatura seguinte (regra do Nubank). */
export function invoiceFor(iso, closing, due) {
  const { y, m, d } = parseISO(iso);
  const closeThisMonth = Math.min(closing, daysInMonth(y, m));
  let closeMk = `${y}-${pad(m)}`;
  if (d >= closeThisMonth) closeMk = addMonthKey(closeMk, 1);
  const dueMk = due <= closing ? addMonthKey(closeMk, 1) : closeMk;
  return invoiceByKey(dueMk, closing, due);
}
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
    const cat = ruleMap.get(key) || (/pagamento (d[aeo] )?fatura|pagamento recebido/i.test(row.description) ? 'Pagamento de fatura' : null);
    const tx = findMatch(row, txs.filter(t => !used.has(t.id)), accountId);
    if (tx) { used.add(tx.id); return { type: 'match', row, tx, key, cat }; }
    return { type: 'new', row, key, cat };
  });
}

// ---------- gastos fixos e recebimentos ----------
export function recurringToCreate(recs, txs, mk) {
  const have = new Set(txs.filter(t => t.recurring_id && t.ref_month === mk).map(t => t.recurring_id));
  return recs.filter(r => r.active && r.account_id && !have.has(r.id)).map(r => ({
    account_id: r.account_id, date: dayInMonth(mk, r.day), description: r.description,
    merchant_key: merchantKey(r.description),
    amount: r.kind === 'receita' ? Math.abs(r.amount) : -Math.abs(r.amount),
    category: r.category || null, status: 'previsto', source: 'fixo', recurring_id: r.id, ref_month: mk,
  }));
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
 * Fluxo de caixa projetado. eventos: [{date, amount, description, ...}].
 * Vencidos e não pagos entram na data de hoje. No mesmo dia, saídas antes das entradas (visão conservadora).
 */
export function cashFlow(saldoInicial, eventos, today) {
  const ev = eventos.map(e => ({ ...e, original: e.date, atrasado: e.date < today, date: e.date < today ? today : e.date }))
    .sort((a, b) => a.date.localeCompare(b.date) || a.amount - b.amount);
  let s = round2(saldoInicial), menor = { saldo: s, date: today };
  const meses = new Map();
  for (const e of ev) {
    s = round2(s + e.amount); e.saldo = s;
    if (s < menor.saldo) menor = { saldo: s, date: e.date };
    const mk = monthKey(e.date);
    if (!meses.has(mk)) meses.set(mk, { mk, entradas: 0, saidas: 0, saldoFinal: s });
    const m = meses.get(mk);
    if (e.amount > 0) m.entradas = round2(m.entradas + e.amount); else m.saidas = round2(m.saidas + e.amount);
    m.saldoFinal = s;
  }
  return { eventos: ev, meses: [...meses.values()], menor, saldoFinal: s };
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
