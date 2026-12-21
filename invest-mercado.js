// Dados de mercado buscados direto do aparelho (fontes públicas e gratuitas), guardados no aparelho para abrir rápido e funcionar sem internet.
// CDI, Selic, dólar e IPCA: Banco Central (SGS). Criptomoedas: CoinGecko.
const BCB = s => `https://api.bcb.gov.br/dados/serie/bcdata.sgs.${s}/dados`;
const CG = 'https://api.coingecko.com/api/v3';
const br = iso => iso.split('-').reverse().join('/');
const deBr = d => d.split('/').reverse().join('-');
const H = 36e5;
function ler(k) { try { return JSON.parse(localStorage.getItem('mercado:' + k)); } catch { return null; } }
function gravar(k, v) { try { localStorage.setItem('mercado:' + k, JSON.stringify({ t: Date.now(), v })); } catch { /* sem espaço: segue sem guardar */ } }
async function json(u) { const r = await fetch(u); if (!r.ok) throw new Error('fonte respondeu ' + r.status); return r.json(); }
/** Usa o guardado se for recente; senão busca. Sem internet, devolve o guardado (mesmo velho) e marca o erro. */
async function comCache(k, ms, buscar) {
  const c = ler(k);
  if (c && Date.now() - c.t < ms) return { v: c.v, t: c.t };
  try { const v = await buscar(c?.v); gravar(k, v); return { v, t: Date.now() }; }
  catch (e) { if (c) return { v: c.v, t: c.t, erro: String(e.message || e) }; throw e; }
}
const serie = async (s, de, ate) => (await json(`${BCB(s)}?formato=json&dataInicial=${br(de)}&dataFinal=${br(ate)}`)).map(x => [deBr(x.data), +x.valor]);
const ultimos = async (s, n) => (await json(`${BCB(s)}/ultimos/${n}?formato=json`)).map(x => [deBr(x.data), +x.valor]);

/** CDI diário (% ao dia) de 'desde' até hoje: [[AAAA-MM-DD, taxa]]. Busca só o que falta. */
export async function cdi(desde, hoje) {
  return comCache('cdi:' + desde.slice(0, 7), 6 * H, async velho => {
    const ja = (velho || []).filter(x => x[0] >= desde), ultimo = ja.at(-1)?.[0];
    if (!ultimo) return serie(12, desde, hoje);
    const novos = ultimo < hoje ? await serie(12, ultimo, hoje).catch(e => { if (/404/.test(e.message)) return []; throw e; }) : [];
    return [...ja, ...novos.filter(x => x[0] > ultimo)];
  });
}
/** Selic meta, dólar (PTAX venda, com o dia anterior) e IPCA acumulado em 12 meses. */
export const indicadores = () => comCache('indicadores', 3 * H, async () => {
  const [selic, dolar, ipca] = await Promise.all([ultimos(432, 1), ultimos(1, 2), ultimos(13522, 1)]);
  return { selic: selic[0], dolar: dolar.at(-1), dolarAnt: dolar[0], ipca: ipca[0] };
});

// ---------- criptomoedas
/** Código (BTC) -> id da CoinGecko (bitcoin). Escolhe a moeda mais conhecida com esse código. */
export async function idsCripto(simbolos) {
  const mapa = ler('ids')?.v || { BTC: 'bitcoin', ETH: 'ethereum', SOL: 'solana', USDT: 'tether', USDC: 'usd-coin', BNB: 'binancecoin', XRP: 'ripple', ADA: 'cardano', DOGE: 'dogecoin', LTC: 'litecoin', DOT: 'polkadot', TRX: 'tron', LINK: 'chainlink', AVAX: 'avalanche-2', MATIC: 'matic-network', POL: 'polygon-ecosystem-token' };
  for (const s of simbolos) {
    if (s in mapa) continue;
    try { const r = await json(`${CG}/search?query=${encodeURIComponent(s)}`); mapa[s] = r.coins.filter(c => c.symbol.toUpperCase() === s).sort((a, b) => (a.market_cap_rank || 1e9) - (b.market_cap_rank || 1e9))[0]?.id || null; }
    catch { /* tenta de novo na próxima vez */ }
  }
  gravar('ids', mapa);
  return mapa;
}
/** Preço diário em reais do último ano: [[AAAA-MM-DD, preço]]; o último ponto é o preço de agora. */
export const historicoCripto = id => comCache('hist:' + id, 2 * H, async () => {
  const r = await json(`${CG}/coins/${encodeURIComponent(id)}/market_chart?vs_currency=brl&days=365&interval=daily`), dia = new Map();
  for (const [ms, v] of r.prices) dia.set(new Date(ms - 3 * H).toISOString().slice(0, 10), v);   // horário de Brasília
  return [...dia];
});
const campos = c => ({ id: c.id, simbolo: c.symbol.toUpperCase(), nome: c.name, img: c.image, preco: c.current_price, d1: c.price_change_percentage_24h_in_currency, d7: c.price_change_percentage_7d_in_currency, a1: c.price_change_percentage_1y_in_currency, spark: (c.sparkline_in_7d?.price || []).filter((_, i) => i % 4 === 0) });
const mercados = q => json(`${CG}/coins/markets?vs_currency=brl&sparkline=true&price_change_percentage=24h,7d,1y&${q}`).then(l => l.map(campos));
/** As maiores do mercado mais as que a pessoa acompanha. */
export const listaCripto = (seguidas = []) => comCache('lista:' + [...seguidas].sort().join(','), 10 * 6e4, async () => {
  const [top, minhas] = await Promise.all([mercados('per_page=10&page=1&order=market_cap_desc'), seguidas.length ? mercados('ids=' + seguidas.map(encodeURIComponent).join(',')) : []]);
  return { top, minhas };
});
export async function buscaCripto(q) { const r = await json(`${CG}/search?query=${encodeURIComponent(q)}`); return r.coins.slice(0, 8).map(c => ({ id: c.id, simbolo: c.symbol.toUpperCase(), nome: c.name, img: c.thumb })); }

// ---------- bolsa (ações, FIIs, ETFs): pela função cotacoes do Supabase, que guarda a chave da brapi
/** Preço de agora e histórico (o que a brapi mandou + o que já está guardado no banco). */
export const bolsa = (db, tickers, desde) => comCache('bolsa:' + [...tickers].sort().join(','), 30 * 6e4, async () => {
  const [r, guardados] = await Promise.all([db.cotacoes({ tickers }), db.investPrecos(tickers.filter(t => !t.startsWith('^')), desde).catch(() => [])]);
  const out = {};
  for (const [t, c] of Object.entries(r.cotacoes || {})) {
    const hist = new Map(guardados.filter(g => g.ticker === t).map(g => [g.data, +g.preco]));
    for (const [d, p] of c.hist) hist.set(d, p);
    out[t] = { ...c, hist: [...hist].sort((a, b) => a[0].localeCompare(b[0])) };
  }
  return { cotacoes: out, erros: r.erros || {} };
});
export const buscaBolsa = async (db, q) => (await db.cotacoes({ busca: q })).ativos || [];
