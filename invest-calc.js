// Contas do módulo Investimentos (sem tela): posição, preço médio, lucro, proventos e evolução mês a mês.
// Lançamento: { tipo, ativo, op: compra|venda|provento|cotacao, data, quantidade, preco, custos, owner_id, created_at }
// Renda fixa e Tesouro são lançados pelo VALOR: a quantidade vira cotas (valor ÷ preço da cota, que começa em 1).
export const PELO_VALOR = new Set(['fixa', 'tesouro']);
export const chave = l => [l.tipo, String(l.ativo).trim().toUpperCase(), PELO_VALOR.has(l.tipo) ? l.owner_id : ''].join('|');
const ordem = (a, b) => a.data.localeCompare(b.data) || String(a.created_at || '9').localeCompare(String(b.created_at || '9'));
const soma = (l, f) => l.reduce((s, x) => s + f(x), 0);

// ---------- mercado: { cdi: [[AAAA-MM-DD, % ao dia]] em ordem, precos: { 'tipo|ATIVO': [[AAAA-MM-DD, preço]] } }
const primeiroDesde = (l, d) => { let a = 0, b = l.length; while (a < b) { const m = (a + b) >> 1; if (l[m][0] < d) a = m + 1; else b = m; } return a; };
/** Quanto R$ 1 vira de 'de' até 'ate' rendendo pct% do CDI (cada dia útil rende a taxa daquele dia). */
export function fatorCDI(cdi, de, ate, pct) {
  if (!cdi?.length || !(pct > 0) || !(ate > de)) return 1;
  let f = 1; for (let i = primeiroDesde(cdi, de); i < cdi.length && cdi[i][0] < ate; i++) f *= 1 + cdi[i][1] / 100 * pct / 100;
  return f;
}
/** CDI acumulado em cada mês, em %. */
export const cdiMes = (cdi, mks) => mks.map(mk => ({ mk, v: (fatorCDI(cdi, mk + '-01', mk + '-32', 100) - 1) * 100 }));
// precos: { 'acoes|PETR4': [[data, preço]], 'cripto|BTC': [...] }
const cotacoesMercado = precos => Object.entries(precos || {}).flatMap(([k, l]) => { const [tipo, ativo] = k.split('|'); return l.map(([data, preco]) => ({ tipo, ativo, op: 'cotacao', data, quantidade: 0, preco, owner_id: '', created_at: '~' })); });
export const BOLSA = new Set(['acoes', 'fiis', 'etf', 'exterior']);

/** Posições até a data (inclusive). dono: só os lançamentos dessa pessoa (o preço de mercado vale para todos).
 *  mercado: renda fixa com % do CDI rende dia a dia; cripto usa o preço do dia. */
export function posicoes(lancs, ate = '9999-12-31', dono = '', mercado = {}) {
  const o = new Map();
  const crescer = (p, d) => { if (p.pct && p.dPreco && d > p.dPreco) p.preco *= fatorCDI(mercado.cdi, p.dPreco, d, p.pct); if (!p.dPreco || d > p.dPreco) p.dPreco = d; };
  for (const l of [...lancs, ...cotacoesMercado(mercado.precos)].sort(ordem)) {
    if (l.data > ate) continue;
    const k = chave(l), q = +l.quantidade, v = +l.preco, c = +l.custos || 0;
    if (!o.has(k)) o.set(k, { k, tipo: l.tipo, ativo: String(l.ativo).trim(), owner_id: l.owner_id, q: 0, custo: 0, preco: 0, comprado: 0, realizado: 0, proventos: 0, meu: false, falta: false, pct: 0, dPreco: '' });
    const p = o.get(k);
    crescer(p, l.data);
    if (l.op !== 'provento') p.preco = v;
    if (l.op === 'compra' && PELO_VALOR.has(l.tipo) && +l.indice > 0) p.pct = +l.indice;
    if (dono && l.owner_id !== dono) continue;
    if (l.op !== 'cotacao') p.meu = true;
    if (l.op === 'compra') { p.q += q; p.custo += q * v + c; p.comprado += q * v + c; }
    if (l.op === 'venda') {
      if ((q - p.q) * v > 0.005) p.falta = true;
      const f = p.q > 0 ? Math.min(1, q / p.q) : 0;
      p.realizado += p.q * f * v - c - p.custo * f; p.custo *= 1 - f; p.q *= 1 - f;
      if (p.q * v < 0.005) { p.q = 0; p.custo = 0; }
    }
    if (l.op === 'provento') p.proventos += q * v;
  }
  for (const p of o.values()) crescer(p, ate);
  return [...o.values()].filter(p => p.meu).map(p => { const saldo = p.q * p.preco, ganho = saldo - p.custo;
    return { ...p, saldo, ganho, pm: p.q ? p.custo / p.q : 0, lucro: ganho + p.realizado + p.proventos }; }).sort((a, b) => b.saldo - a.saldo);
}
/** variacao: só o preço (o que está na carteira); rentab: preço + vendas + proventos sobre tudo o que foi aplicado. */
export function totais(ps) {
  const t = { saldo: soma(ps, p => p.saldo), custo: soma(ps, p => p.custo), ganho: soma(ps, p => p.ganho), realizado: soma(ps, p => p.realizado), proventos: soma(ps, p => p.proventos), comprado: soma(ps, p => p.comprado) };
  t.capital = t.ganho + t.realizado; t.lucro = t.capital + t.proventos;
  t.variacao = t.custo ? t.ganho / t.custo * 100 : 0; t.rentab = t.comprado ? t.lucro / t.comprado * 100 : 0;
  return t;
}
export const maisMes = (mk, n) => { const [a, m] = mk.split('-').map(Number), i = a * 12 + m - 1 + n; return `${Math.floor(i / 12)}-${String(i % 12 + 1).padStart(2, '0')}`; };
/** Meses do período: '12' (de 12 meses atrás até agora), 'ano' ou 'tudo' (desde o primeiro lançamento). fim: até que mês. */
export function meses(periodo, hoje, lancs = [], fim = hoje.slice(0, 7)) {
  const prim = lancs.reduce((m, l) => l.data < m ? l.data : m, hoje).slice(0, 7), out = [];
  for (let mk = periodo === 'ano' ? hoje.slice(0, 4) + '-01' : periodo === 'tudo' ? prim : maisMes(hoje.slice(0, 7), -12); mk <= fim; mk = maisMes(mk, 1)) out.push(mk);
  return out;
}
export const evolucao = (lancs, mks, hoje, dono = '', tipo = '', mercado = {}) => mks.map(mk => ({ mk, ...totais(posicoes(lancs, mk + '-31' < hoje ? mk + '-31' : hoje, dono, mercado).filter(p => !tipo || p.tipo === tipo)) }));

// ---------- proventos: pago = data de pagamento até hoje; depois disso, a receber
export const valorProv = l => l.quantidade * l.preco;
export const filtraProv = (lancs, { dono = '', tipo = '', ativo = '' } = {}) => lancs.filter(l => l.op === 'provento' && (!dono || l.owner_id === dono) && (!tipo || l.tipo === tipo) && (!ativo || l.ativo.toUpperCase() === ativo.toUpperCase()));
/** Soma por período; tam 7 = mês (AAAA-MM), 4 = ano. */
export const proventosPor = (provs, chaves, hoje, tam = 7) => chaves.map(mk => { const l = provs.filter(p => p.data.slice(0, tam) === mk); return { mk, pago: soma(l.filter(p => p.data <= hoje), valorProv), receber: soma(l.filter(p => p.data > hoje), valorProv) }; });
/** Recebido nos últimos 12 meses (o mês atual e os 11 anteriores). */
export const prov12 = (provs, hoje) => provs.filter(p => p.data <= hoje && p.data.slice(0, 7) >= maisMes(hoje.slice(0, 7), -11));
/** Uma linha por ano, do mais novo ao mais antigo; a média do ano atual usa só os meses que já passaram. */
export function historico(provs, hoje) {
  const anos = [...new Set(provs.map(p => p.data.slice(0, 4)))].sort().reverse();
  return anos.map(a => { const m = Array.from({ length: 12 }, (_, i) => soma(provs.filter(p => p.data.slice(0, 7) === `${a}-${String(i + 1).padStart(2, '0')}`), valorProv)), total = soma(m, v => v);
    return { ano: a, m, total, media: total / (a === hoje.slice(0, 4) ? +hoje.slice(5, 7) : 12) }; });
}

/** Transforma o que foi digitado em { quantidade, preco } ou { erro }. d: { op, tipo, ativo, data, owner_id, valor | quantidade+preco } */
export function montar(d, outros, mercado = {}) {
  if (!String(d.ativo || '').trim()) return { erro: 'Informe o ativo' };
  const val = PELO_VALOR.has(d.tipo);
  if (d.op === 'provento' && val) return d.valor > 0 ? { quantidade: 1, preco: d.valor } : { erro: 'Informe o valor recebido' };
  if (!val) return d.op === 'cotacao' ? (d.preco > 0 ? { quantidade: 0, preco: d.preco } : { erro: 'Informe o preço' })
    : d.quantidade > 0 && d.preco > 0 ? { quantidade: d.quantidade, preco: d.preco } : { erro: 'Confira a quantidade e o preço' };
  if (!(d.valor > 0)) return { erro: 'Informe o valor' };
  const p = posicoes(outros, d.data, '', mercado).find(x => x.k === chave(d));
  if (d.op === 'cotacao') return p?.q ? { quantidade: 0, preco: d.valor / p.q } : { erro: 'Lance primeiro a compra desse ativo' };
  const preco = p?.q ? p.preco : 1;
  return { quantidade: d.valor / preco, preco };
}
/** Ativo que ficaria com venda maior que a posição, ou null. */
export const vendaSemSaldo = lancs => [...new Set(lancs.map(l => l.owner_id))].flatMap(d => posicoes(lancs, undefined, d)).find(p => p.falta) || null;
