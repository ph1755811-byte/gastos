// Módulo Investimentos: moldura, menu e cores próprias, com o mesmo login e as mesmas pessoas do app de gastos.
import { posicoes, totais, meses, maisMes, evolucao, fatorCDI, cdiMes, BOLSA, valorProv, filtraProv, proventosPor, prov12, historico, montar, vendaSemSaldo, chave, PELO_VALOR } from './invest-calc.js';
import * as M from './invest-mercado.js';
const svg = d => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
/** Barras subindo com a linha de tendência. */
export const ICONE_INVEST = svg('<path d="M4 20.5v-4M9.500 20.500v-6.500M15 20.500v-5M20.500 20.500V11"/><path d="m3.500 11.500 5.500-5 4 3.500 7-6.500"/><path d="M15.800 3.500H20v4.200"/>');
const IC = {
  resumo: '<path d="M5.500 19a9 9 0 1 1 13 0z"/><path d="m12 14 3.500-4"/>',
  posicoes: '<rect x="4" y="4" width="6.500" height="6.500" rx="1"/><rect x="13.500" y="4" width="6.500" height="6.500" rx="1"/><rect x="4" y="13.500" width="6.500" height="6.500" rx="1"/><rect x="13.500" y="13.500" width="6.500" height="6.500" rx="1"/>',
  proventos: '<ellipse cx="9" cy="5.500" rx="5.500" ry="2.300"/><path d="M3.500 5.500v9c0 1.300 2.200 2.300 5 2.300M3.500 10c0 1.300 2.200 2.300 5 2.300M14.500 5.500V8"/><ellipse cx="15.500" cy="11" rx="5" ry="2.200"/><path d="M10.500 11v7c0 1.200 2.200 2.200 5 2.200s5-1 5-2.200v-7M10.500 14.500c0 1.200 2.200 2.200 5 2.200s5-1 5-2.200"/>',
  patrimonio: '<path d="M4 11c0-3 3-5 7-5 1.500 0 2.800.3 4 .8L18 5v3.500c.8.700 1.300 1.500 1.600 2.500H21v4h-2l-1.500 1.700V20h-3v-1.700h-5V20h-3v-2.700C5 16 4 13.500 4 11z"/><path d="M9 9h4M15.500 11.500h.010"/>',
  rentabilidade: '<path d="M4 4v14.500a1.500 1.500 0 0 0 1.500 1.500H20"/><path d="m8 15 4-4.500 3 2.500 5-6"/>',
  mercado: '<path d="M3 20h18"/><path d="M6 16V9M6 9V6M10 13v-3M10 10V4M14 15v-4M14 11V8M18 12V7M18 7V4"/><rect x="4.500" y="9" width="3" height="7" rx=".5"/><rect x="8.500" y="4.500" width="3" height="5.500" rx=".5"/><rect x="12.500" y="8" width="3" height="7" rx=".5"/><rect x="16.500" y="7" width="3" height="5" rx=".5"/>',
  lupa: '<circle cx="11" cy="11" r="6.500"/><path d="m16 16 4.500 4.500"/>',
  estrela: '<path d="m12 3.500 2.600 5.300 5.900.9-4.300 4.100 1 5.800L12 16.900l-5.200 2.700 1-5.800L3.500 9.700l5.900-.9z"/>',
  lancamentos: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.010M4 12h.010M4 18h.010"/>',
  lucro: '<circle cx="12" cy="8.500" r="5.500"/><path d="M12 5.500v6M13.500 6.800c-1-.8-3-.6-3 .6 0 1.400 3 .8 3 2.200 0 1.100-2 1.300-3 .5M12 14v6M7 17.500c2 0 5 .5 5 2.500 0-2 3-2.500 5-2.500"/>',
  mais: '<path d="M12 5v14M5 12h14"/>', cal: '<rect x="4" y="5.500" width="16" height="14.500" rx="1.500"/><path d="M4 10h16M8 3.500v4M16 3.500v4"/>',
  tipo: '<circle cx="12" cy="12" r="8.500"/><path d="M12 7v10M14.500 9.200c-1.500-1.500-5-1-5 .8 0 2.300 5 1.400 5 3.800 0 1.900-3.500 2.300-5 .8"/>',
  olho: '<path d="M2 12s3.600-7 10-7 10 7 10 7-3.600 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>', olhoNao: '<path d="M3 3l18 18M10.600 5.100A10.800 10.800 0 0 1 12 5c6.400 0 10 7 10 7a17 17 0 0 1-3.200 4.100M6.600 6.600C3.800 8.400 2 12 2 12s3.600 7 10 7c1.900 0 3.600-.6 5-1.400"/>',
  lua: '<path d="M20 14.500A8.500 8.500 0 0 1 9.500 4a8.500 8.500 0 1 0 10.500 10.500z"/>', ir: '<circle cx="12" cy="12" r="9"/><path d="m9 15 6-6M10 9h5v5"/>', seta: '<path d="m6 9 6 6 6-6"/>', fatia: '<path d="M12 4a8 8 0 1 0 8 8h-8z"/><path d="M15.500 3.800a8 8 0 0 1 4.700 4.700h-4.700z"/>',
  compra: '<path d="M20 11v5a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4V8a4 4 0 0 1 4-4h5"/><path d="M21 3l-5 5M16 4.500V8h3.500M12 8.500v7M13.800 10c-1-.9-3.600-.7-3.600.7 0 1.500 3.600.9 3.600 2.500 0 1.400-2.600 1.500-3.600.6"/>',
  venda: '<path d="M20 11v5a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4V8a4 4 0 0 1 4-4h5"/><path d="m16 8 5-5M17.500 3H21v3.500M12 8.500v7M13.800 10c-1-.9-3.600-.7-3.600.7 0 1.500 3.600.9 3.600 2.500 0 1.400-2.600 1.500-3.600.6"/>',
};
// ícones dos tipos em dois tons (o dourado vem da classe .o)
const IT = {
  acoes: '<path class="o" d="M4 4h16v9c0 4-3 7-8 8-5-1-8-4-8-8z"/><path d="M12 7v10M14.500 9.200c-1.300-1.400-5-1-5 .9 0 2.200 5 1.300 5 3.700 0 1.900-3.700 2.200-5 .8"/>',
  fiis: '<path class="o" d="M3.500 20V9.500L8 7v3M14.500 8V3.500L20 5v15"/><path d="M7.500 20v-9.500h8V20M10.200 20v-6M12.800 20v-6M2.500 20.500h19"/>',
  fixa: '<path d="M13 4H8a4 4 0 0 0-4 4v8a4 4 0 0 0 4 4h8a4 4 0 0 0 4-4v-5"/><path class="o" d="m5 14 4-3 3 1.500L16 8M13.500 8H16v2.500"/><path d="M16.500 4V2.500M19.800 7.500h1.700M18.800 5.200l1.200-1.200"/>',
  etf: '<path d="M20.500 11.500A8.500 8.500 0 1 0 12 20.500M4 9.500c4 0 5 1.500 5 3.500s2 2 2 4v3M15 4c-1 2-3 2-3 4s3 2 5 2 2 1 3.500 1"/><path class="o" d="M17.500 12.500v8M19.600 14.300c-1.200-1.100-4-.8-4 .8 0 1.700 4 1 4 2.900 0 1.600-2.900 1.700-4 .6"/>',
  tesouro: '<path d="M11 20.500H6a2 2 0 0 1-2-2v-13a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2V11M8 8h8M8 12h3"/><path class="o" d="m13 15 4-2.200 4 2.200zM14.500 15v4M17 15v4M19.500 15v4M13 20h8"/>',
  exterior: '<circle cx="12" cy="12" r="8.500"/><path class="o" d="M3.500 12h17M12 3.500c3 3 3 14 0 17M12 3.500c-3 3-3 14 0 17"/>',
  cripto: '<circle class="o" cx="12" cy="12" r="8.500"/><path d="M9.500 8h4a2 2 0 0 1 0 4h-4zM9.500 12h4.500a2 2 0 0 1 0 4H9.500zM11 6.500V8M13 6.500V8M11 16v1.500M13 16v1.500"/>',
};
const TABS = [['resumo', 'Resumo'], ['posicoes', 'Posições'], ['proventos', 'Proventos'], ['patrimonio', 'Patrimônio'], ['rentabilidade', 'Rentabilidade'], ['lancamentos', 'Lançamentos'], ['mercado', 'Mercado']];
const TIPOS = { acoes: ['Ações', 'var(--g1)'], fiis: ['FIIs', 'var(--g2)'], fixa: ['Renda Fixa', 'var(--g3)'], etf: ['ETFs', 'var(--g4)'], tesouro: ['Tesouro Direto', 'var(--g5)'], exterior: ['Exterior', 'var(--g6)'], cripto: ['Criptomoedas', 'var(--g7)'] };
const PALETA = ['var(--g1)', 'var(--g2)', 'var(--g3)', 'var(--g4)', 'var(--g5)', 'var(--g6)', 'var(--g7)', 'var(--g8)'];
const OPS = { compra: 'Compra', venda: 'Venda', provento: 'Provento', cotacao: 'Atualizar valor' };
const PAGTOS = ['Dividendos', 'JCP', 'Rendimentos', 'Juros', 'Amortização'];
const PERIODOS = [['12', 'Últimos 12 meses'], ['ano', 'Este ano'], ['tudo', 'Desde o início']];
const MES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

let X, V, ligado = false;   // X: o que vem do app; V: estado desta interface
const $ = s => document.querySelector(s);
const fm = (v, d = 2) => Number(v || 0).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
const N = v => X.oculto() ? '•••' : fm(v);
const R = v => X.oculto() ? 'R$ •••' : (v < -0.004 ? '-' : '') + 'R$ ' + fm(Math.abs(v));
const cor = v => v > 0.004 ? 'sobe' : v < -0.004 ? 'cai' : '';
const pct = v => `<span class="iv-pct ${cor(v)}">${fm(v)}%${v > 0.004 ? ' <i>▲</i>' : v < -0.004 ? ' <i>▼</i>' : ''}</span>`;
const selo = (v, tem) => `<span class="iv-selo ${tem ? cor(v) : ''}">${tem ? `${fm(v)}% ${v > 0.004 ? '↗' : v < -0.004 ? '↘' : '→'}` : '-'}</span>`;
const mm = mk => mk.length === 4 ? mk : mk.slice(5) + '/' + mk.slice(2, 4);
const dt = d => d ? d.slice(8) + '/' + d.slice(5, 7) + '/' + d.slice(0, 4) : '—';
const nome = id => X.S.members.find(m => m.id === id)?.name || '';
const pos = () => posicoes(V.l, X.hoje(), V.dono, V.mk);
const posQ = () => pos().filter(p => bate(p.ativo, TIPOS[p.tipo][0]));
const qt = q => X.oculto() ? '•••' : (+q).toLocaleString('pt-BR', { maximumFractionDigits: 8 });
const soma = (l, f) => l.reduce((s, x) => s + f(x), 0);
const metaTipo = k => +V.metas['tipo:' + k] || 0;

// ------------------------------------------------------------ peças
const sel = (k, ic, ops, rot) => `<label class="iv-sel">${svg(IC[ic])}<select data-ivs="${k}" aria-label="${rot}">${ops.map(([o, t]) => `<option value="${esc(o)}" ${o === V[k] ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`;
const selTipo = (k, t = 'Todos os tipos') => sel(k, 'tipo', [['', t], ...Object.entries(TIPOS).map(([a, b]) => [a, b[0]])], 'Tipo de ativo');
const selPer = k => sel(k, 'cal', PERIODOS, 'Período');
const selAtivo = (k, l) => { const as = [...new Set(l.map(x => x.ativo.toUpperCase()))].sort(); if (V[k] && !as.includes(V[k])) V[k] = ''; return sel(k, 'tipo', [['', 'Ativos'], ...as.map(a => [a, a])], 'Ativo'); };
const idPainel = t => (V.tela + ':' + t.replace(/<[^>]+>/g, '')).trim();
const fechado = id => V.recolhidos.has(id);
/** Bloco com título; tocar no título recolhe ou abre (fica lembrado). */
const painel = (titulo, filtros, corpo, cls = '') => { const id = idPainel(titulo), f = fechado(id);
  return `<section class="iv-painel ${cls} ${f ? 'recolhido' : ''}"><header><h3 data-iv="recolher" data-v="${esc(id)}" role="button" tabindex="0" aria-expanded="${!f}"><span class="iv-seta">${svg(IC.seta)}</span>${titulo}</h3>${f ? '' : `<div>${filtros}</div>`}</header>${f ? '' : corpo}</section>`; };
const ajuda = t => `<button class="iv-i" data-iv="ajuda" data-v="${esc(t)}" aria-label="Explicação">i</button>`;
const cartao = (i, ic, t, txt, valor, baixo) => `<article class="iv-kpi"><span class="iv-ic">${svg(IC[ic])}</span>${ajuda(txt)}<h4>${t}</h4><strong>${valor}</strong><div class="iv-sub">${baixo.map(([a, b]) => `<div><small>${a}</small><b>${b}</b></div>`).join('')}</div><p class="iv-pts">${[0, 1, 2, 3].map(n => `<i class="${n === i ? 'on' : ''}"></i>`).join('')}</p></article>`;
const nada = (t = 'Nenhum resultado encontrado', s = 'Você pode adicionar um novo item à lista.') => `<div class="iv-nada"><b>${t}</b><p>${s}</p></div>`;
const btAdd = (tipo = '', op = 'compra', t = 'Adicionar Lançamento') => `<button class="iv-escuro" data-iv="novo" data-v="${tipo}" data-op="${op}">${svg(IC.mais)}${t}</button>`;
const legenda = l => `<div class="iv-leg">${l.map(([t, c]) => `<span><i style="background:${c}"></i>${t}</span>`).join('')}</div>`;

// gráficos desenhados na largura real do cartão, para o texto não esticar
const passo = mx => { const b = 10 ** Math.floor(Math.log10(mx / 6)); return [1, 2, 2.5, 5, 10].find(k => k * b >= mx / 6 - 1e-12) * b; };
const eixo = (v, st) => X.oculto() ? '•••' : 'R$ ' + fm(v, st < 1 ? 2 : 0);
/** o: { clique: ação ao tocar na barra, reto: rótulos na horizontal } */
function grBarras(W, dados, partes, o = {}) {
  const H = W < 480 ? 270 : 340, e = 66, b = o.reto ? 26 : 44, top = 8, mx0 = Math.max(0, ...dados.map(d => soma(partes, p => Math.max(0, p.f(d))))), st = mx0 ? passo(mx0) : 1, mx = mx0 ? Math.ceil(mx0 / st - 1e-9) * st : 1;
  const y = v => top + (H - b - top) * (1 - v / mx), w = (W - e) / dados.length, lw = Math.min(46, w * .7), dir = Math.max(o.reto ? Math.ceil(52 / w) : 1, Math.ceil(dados.length / (W < 480 ? 13 : 24)));
  const gr = (mx0 ? Array.from({ length: Math.round(mx / st) + 1 }, (_, i) => i * st) : [0]).map(v => `<line x1="${e}" x2="${W}" y1="${y(v)}" y2="${y(v)}" class="${v ? 'gd' : 'bx'}"/><text x="${e - 8}" y="${y(v) + 4}" text-anchor="end">${o.fmt ? fm(v, st < 1 ? 2 : 1) + '%' : eixo(v, st)}</text>`).join('');
  const cs = dados.map((d, i) => { let base = 0; const x = e + i * w + w / 2, cheias = partes.filter(p => p.f(d) > 0.004);
    const r = cheias.map((p, n) => { const y0 = y(base), y1 = y(base += p.f(d)), a = n === cheias.length - 1 ? Math.min(4, y0 - y1, lw / 2) : 0; return `<path fill="${p.c}" d="M${x - lw / 2} ${y0}V${y1 + a}q0 ${-a} ${a} ${-a}h${lw - 2 * a}q${a} 0 ${a} ${a}V${y0}z"/>`; }).join('');
    const rot = i % dir ? '' : o.reto ? `<text x="${i === dados.length - 1 && w < 56 ? W - 2 : x}" y="${H - 8}" text-anchor="${i === dados.length - 1 && w < 56 ? 'end' : 'middle'}">${d.mk.length === 4 ? d.mk : d.mk.slice(5) + '/' + d.mk.slice(0, 4)}</text>` : `<text transform="translate(${x + 5} ${H - b + 16}) rotate(-45)" text-anchor="end">${mm(d.mk)}</text>`;
    return `<g ${o.clique && cheias.length ? `data-iv="${o.clique}" data-v="${d.mk}"` : ''} data-dica="${esc(`<b>${mm(d.mk)}</b>` + partes.map(p => `<span><i style="background:${p.c}"></i>${p.t}: ${(o.fmt || R)((p.r || p.f)(d))}</span>`).join(''))}"><rect x="${e + i * w}" y="0" width="${w}" height="${H - b}" fill="transparent"/>${r}${rot}</g>`; }).join('');
  return `<svg width="${W}" height="${H}" role="img">${gr}${cs}</svg>`;
}
function grLinha(W, dados, f, c, t, fmt = v => fm(v) + '%', fmtEixo) {
  const H = W < 480 ? 250 : 300, e = 62, b = 44, top = 10, vs = dados.map(f), a = Math.min(0, ...vs), z = Math.max(0, ...vs), tem = z - a > 0.004, st = tem ? passo(z - a) : 1, mn = tem ? Math.floor(a / st) * st : 0, mx = tem ? Math.ceil(z / st) * st : 1;
  const y = v => top + (H - b - top) * (1 - (v - mn) / (mx - mn)), w = (W - e) / dados.length, x = i => e + i * w + w / 2, dir = Math.ceil(dados.length / (W < 480 ? 13 : 24));
  const gr = (tem ? Array.from({ length: Math.round((mx - mn) / st) + 1 }, (_, i) => mn + i * st) : [0]).map(v => `<line x1="${e}" x2="${W}" y1="${y(v)}" y2="${y(v)}" class="${Math.abs(v) < 1e-9 ? 'bx' : 'gd'}"/><text x="${e - 8}" y="${y(v) + 4}" text-anchor="end">${fmtEixo ? fmtEixo(v, st) : fm(v, st < 1 ? 2 : st % 1 ? 1 : 0) + '%'}</text>`).join('');
  return `<svg width="${W}" height="${H}" role="img">${gr}${tem ? `<polyline fill="none" stroke="${c}" stroke-width="2.5" stroke-linejoin="round" points="${vs.map((v, i) => `${x(i)},${y(v)}`).join(' ')}"/>` : ''}${dados.map((d, i) => `<g data-dica="${esc(`<b>${d.rot || mm(d.mk)}</b><span><i style="background:${c}"></i>${t}: ${fmt(vs[i])}</span>`)}"><rect x="${e + i * w}" y="0" width="${w}" height="${H - b}" fill="transparent"/>${tem ? `<circle cx="${x(i)}" cy="${y(vs[i])}" r="4" fill="${c}"/>` : ''}${i % dir ? '' : `<text transform="translate(${x(i) + 5} ${H - b + 16}) rotate(-45)" text-anchor="end">${d.rot || mm(d.mk)}</text>`}</g>`).join('')}</svg>`;
}
function rosca(fat, vazio, max = 99) {
  const t = soma(fat, f => f.v), C = 2 * Math.PI * 84; let a = 0;
  const arcos = fat.map(f => { const p = f.v / t * C, s = `<circle cx="112" cy="112" r="84" stroke="${f.c}" stroke-width="56" stroke-dasharray="${p} ${C}" stroke-dashoffset="${-a}" transform="rotate(-90 112 112)" data-dica="${esc(`<b>${esc(f.t)}</b><span>${R(f.v)} · ${fm(f.v / t * 100)}%</span>`)}"/>`; a += p; return s; }).join('');
  return `<div class="iv-rosca"><svg viewBox="0 0 224 224" role="img">${arcos || '<circle cx="112" cy="112" r="84" class="nada" stroke-width="56"/>'}</svg>${fat.length ? `<ul>${fat.slice(0, max).map(f => `<li><i style="background:${f.c}"></i>${esc(f.t)}<b>${fm(f.v / t * 100)}%</b></li>`).join('')}</ul>` : `<p class="iv-cinza">${vazio}</p>`}</div>`;
}
const provGraf = () => { const ps = filtraProv(V.l, { dono: V.dono, tipo: V.pTipo, ativo: V.pAtivo }), h = X.hoje(), fim = ps.reduce((m, p) => p.data > m ? p.data : m, h).slice(0, 7), mks = meses(V.pPer, h, ps, fim);
  return V.pMod === 'ano' ? proventosPor(ps, [...new Set(mks.map(m => m.slice(0, 4)))], h, 4) : proventosPor(ps, mks, h); };
const ev = per => evolucao(V.l, meses(per, X.hoje(), V.l), X.hoje(), V.dono, V.tEvol, V.mk);
const GR = {
  evol: W => grBarras(W, ev(V.periodo), [{ t: 'Valor aplicado', c: 'var(--g1)', f: d => Math.min(d.custo, d.saldo), r: d => d.custo }, { t: 'Ganho de Capital', c: 'var(--g2)', f: d => Math.max(0, d.ganho), r: d => d.ganho }]),
  prov: W => grBarras(W, provGraf(), [{ t: 'Recebidos', c: 'var(--g1)', f: d => d.pago }, { t: 'A receber', c: 'var(--g5)', f: d => d.receber }], { reto: true, clique: 'mesprov' }),
  cdi: W => grBarras(W, cdiMes(V.mk.cdi, meses('12', X.hoje()).slice(1)), [{ t: 'CDI no mês', c: 'var(--g1)', f: d => d.v }], { fmt: v => fm(v) + '%' }),
  papel: W => { const h = V.papel?.hist || [], passo = Math.max(1, Math.ceil(h.length / 60)), l = h.filter((_, i) => i % passo === 0 || i === h.length - 1).map(([d, v]) => ({ rot: d.slice(8) + '/' + d.slice(5, 7), v })); return l.length > 1 ? grLinha(W, l, d => d.v, 'var(--g1)', 'Preço', R, v => X.oculto() ? '•••' : 'R$ ' + fm(v, v < 100 ? 2 : 0)) : '<p class="iv-cinza">O histórico deste ativo vai se formando dia a dia, a partir de hoje.</p>'; },
  cripto: W => { const h = V.moeda?.hist || [], passo = Math.max(1, Math.ceil(h.length / 60)), l = h.filter((_, i) => i % passo === 0 || i === h.length - 1).map(([d, v]) => ({ rot: d.slice(8) + '/' + d.slice(5, 7), v })); return l.length > 1 ? grLinha(W, l, d => d.v, 'var(--g1)', 'Preço', R, v => X.oculto() ? '•••' : 'R$ ' + fm(v, v < 10 ? 2 : 0)) : '<p class="iv-cinza">Sem histórico de preço.</p>'; },
  rent: W => grLinha(W, ev(V.periodo), d => d.rentab, 'var(--g1)', 'Rentabilidade'),
};
const painelEvol = () => painel('Evolução do Patrimônio', selPer('periodo') + selTipo('tEvol'), legenda([['Valor aplicado', 'var(--g1)'], ['Ganho de Capital', 'var(--g2)']]) + '<div class="iv-gr" data-gr="evol"></div>');

// ------------------------------------------------------------ telas
const sig = p => `<span class="iv-sig">${svg(IT[p.tipo])}</span>`;
const tabAtivos = (ps, tot) => `<div class="iv-rola"><table class="iv-tab iv-clica"><tr><th>Ativo</th><th>Quant.</th><th>Preço médio</th><th>Preço atual</th><th>Variação</th><th>Rentabilidade</th><th>Saldo</th><th>% carteira</th></tr>${ps.map(p => { const val = PELO_VALOR.has(p.tipo), t = totais([p]); return `<tr data-iv="ativo" data-v="${esc(p.k)}"><td><span class="iv-at">${sig(p)}<span><b>${esc(p.ativo)}</b>${val && !V.dono ? `<small>${esc(nome(p.owner_id))}</small>` : ''}</span></span></td><td>${val ? '—' : qt(p.q)}</td><td>${val ? '—' : R(p.pm)}</td><td>${val ? '—' : R(p.preco)}</td><td>${pct(t.variacao)}</td><td>${selo(t.rentab, true)}</td><td><b>${R(p.saldo)}</b></td><td>${fm(tot ? p.saldo / tot * 100 : 0, 1)}%</td></tr>`; }).join('')}</table></div>`;
function grupoTipo(k, ps, tot) {
  const l = ps.filter(p => p.tipo === k && bate(p.ativo, TIPOS[k][0]));
  if (V.q && !l.length) return '';
  const at = l.filter(p => p.q > 0), t = totais(l), aberto = V.abertos.has(k), tem = l.length > 0, col = (a, b, c = '') => `<span class="c ${c}"><small>${a}</small><b>${b}</b></span>`;
  return `<section class="iv-grupo ${aberto ? 'aberto' : ''}"><div class="iv-gcab" data-iv="grupo" data-v="${k}" role="button" tabindex="0" aria-expanded="${aberto}"><span class="iv-gic">${svg(IT[k])}</span><h3>${TIPOS[k][0]}</h3>
    ${col('Ativos', at.length)}${col('Valor total', R(t.saldo))}${col('Variação', tem ? pct(t.variacao) : '<span class="iv-tr">-</span>')}${col('Rentabilidade', selo(t.rentab, tem))}
    <span class="c" data-iv="metas"><small>% na carteira</small><b class="iv-meta">${svg(IC.fatia)}${fm(tot ? t.saldo / tot * 100 : 0, 0)}% <em>/</em> ${fm(metaTipo(k), 0)}%</b></span><span class="iv-seta">${svg(IC.seta)}</span></div>
    ${aberto ? `${at.length ? tabAtivos(at, tot) : nada()}<div class="iv-pegr"><button class="iv-link" data-iv="filtrar" data-v="${k}" data-tela="lancamentos">Lançamentos ${svg(IC.ir)}</button><button class="iv-claro" data-iv="filtrar" data-v="${k}" data-tela="patrimonio">${svg(IC.rentabilidade)}Gráficos</button>${btAdd(k)}</div>` : ''}</section>`;
}
const linhaLanc = l => { const val = PELO_VALOR.has(l.tipo); return `<li data-iv="editar" data-v="${l.id}"><span class="iv-op ${l.op}">${OPS[l.op]}</span><span class="iv-nm"><b>${esc(l.ativo)}</b><small>${dt(l.data)} · ${TIPOS[l.tipo]?.[0] || ''} · ${esc(nome(l.owner_id))}</small></span><span class="iv-vl"><b>${l.op === 'cotacao' ? (val ? '' : R(l.preco)) : R(l.quantidade * l.preco + (l.op === 'compra' ? l.custos : l.op === 'venda' ? -l.custos : 0))}</b>${val || l.op === 'cotacao' ? '' : `<small>${qt(l.quantidade)} × ${R(l.preco)}</small>`}</span></li>`; };
const recentes = l => [...l].sort((a, b) => b.data.localeCompare(a.data) || String(b.created_at).localeCompare(String(a.created_at)));
const bate = (...t) => !V.q || t.some(x => String(x || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').includes(V.q));
const meusLanc = () => recentes(V.l.filter(l => (!V.dono || l.owner_id === V.dono) && bate(l.ativo, TIPOS[l.tipo]?.[0], l.pagamento)));
const COLS = [['ativo', 'Ativo'], ['tipo', 'Tipo de ativo'], ['', 'Status do pagamento'], ['pagamento', 'Tipo de pagamento'], ['data_com', 'Data Com'], ['data', 'Data Pagamento'], ['quantidade', 'Quantidade'], ['preco', 'Valor do div.']];
function blocoBolsa() {
  if (!V.bolsa) return `<p class="iv-cinza">${V.mkErro ? 'Não consegui buscar as cotações agora.' : 'Carregando…'}</p>`;
  const naCarteira = new Set(V.l.filter(l => BOLSA.has(l.tipo)).map(l => l.ativo.toUpperCase())), segue = t => +V.metas['seguirb:' + t] > 0;
  const l = Object.entries(V.bolsa).filter(([t]) => !t.startsWith('^') && (naCarteira.has(t) || segue(t)) && bate(t, V.bolsa[t].nome)).sort((a, b) => a[0].localeCompare(b[0]));
  if (!l.length) return '<p class="iv-cinza">Nenhum ativo da bolsa na carteira ainda. Busque um código acima para ver a cotação e acompanhar.</p>';
  const spark = h => { const v = h.slice(-30).map(x => x[1]); if (v.length < 2) return ''; const a = Math.min(...v), z = Math.max(...v), y = n => 26 - (n - a) / (z - a || 1) * 22; return `<svg class="iv-spark" viewBox="0 0 100 30"><polyline fill="none" stroke="${v.at(-1) >= v[0] ? 'var(--v)' : 'var(--m)'}" stroke-width="1.6" points="${v.map((n, i) => `${(i / (v.length - 1) * 100).toFixed(1)},${y(n).toFixed(1)}`).join(' ')}"/></svg>`; };
  return `<div class="iv-rola"><table class="iv-tab iv-clica iv-cripto"><tr><th>Ativo</th><th>Preço</th><th>Hoje</th><th class="iv-sp">Último mês</th><th></th></tr>${l.map(([t, c]) => `<tr data-iv="papel" data-v="${esc(t)}"><td><span class="iv-at">${c.logo ? `<img src="${esc(c.logo)}" alt="" width="26" height="26" loading="lazy">` : ''}<span><b>${esc(t)}</b><small>${esc(c.nome)}${naCarteira.has(t) ? ' · na carteira' : ''}</small></span></span></td><td><b>${R(c.preco)}</b></td><td>${pct(c.variacao || 0)}</td><td class="iv-sp">${spark(c.hist)}</td><td><button class="iv-estrela ${segue(t) ? 'on' : ''}" data-iv="seguirb" data-v="${esc(t)}" aria-label="${segue(t) ? 'Deixar de acompanhar' : 'Acompanhar'} ${esc(t)}">${svg(IC.estrela)}</button></td></tr>`).join('')}</table></div>`;
}
const T = {
  resumo() {
    const ps = pos(), t = totais(ps), pq = posQ(), p12 = soma(prov12(filtraProv(V.l, { dono: V.dono }), X.hoje()), valorProv);
    const fat = V.tRosca ? ps.filter(p => p.tipo === V.tRosca && p.saldo > 0.004).map((p, i) => ({ t: p.ativo, v: p.saldo, c: PALETA[i % 8] })) : Object.entries(TIPOS).map(([k, [n, c]]) => ({ t: n, c, v: soma(ps.filter(p => p.tipo === k), p => p.saldo) })).filter(f => f.v > 0.004).sort((a, b) => b.v - a.v);
    return `<div class="iv-kpis">
      ${cartao(0, 'patrimonio', 'Patrimônio total', 'Quanto a carteira vale hoje, pelo último valor informado de cada ativo.', `${R(t.saldo)} ${pct(t.variacao)}`, [['Valor investido', R(t.custo)]])}
      ${cartao(1, 'lucro', 'Lucro total', 'Ganho de capital (o que valorizou, vendido ou não) mais os dividendos recebidos.', `<span class="${cor(t.lucro)}">${R(t.lucro)}</span>`, [['Ganho de Capital', R(t.capital)], ['Dividendos Recebidos', R(t.proventos)]])}
      ${cartao(2, 'proventos', 'Proventos Recebidos (12M)', 'Dividendos, juros e rendimentos pagos neste mês e nos 11 anteriores.', R(p12), [['Total', R(t.proventos)]])}
      ${cartao(3, 'rentabilidade', 'Rentabilidade', 'Lucro total dividido por tudo o que já foi aplicado.', pct(t.rentab), [['Total aplicado', R(t.comprado)]])}</div>
    <div class="iv-dois">${painelEvol()}${painel('Ativos na Carteira', selTipo('tRosca'), rosca(fat, 'Nenhum ativo na carteira.'))}</div>
    ${Object.keys(TIPOS).map(k => grupoTipo(k, ps, t.saldo)).join('') || (V.q ? nada('Nenhum ativo encontrado', 'Confira o que foi digitado na pesquisa.') : '')}`;
  },
  posicoes() { const ps = pos().filter(p => p.q > 0), l = ps.filter(p => (!V.tEvol || p.tipo === V.tEvol) && bate(p.ativo, TIPOS[p.tipo][0])); return painel('Posições', selTipo('tEvol'), (l.length ? tabAtivos(l, soma(ps, p => p.saldo)) : nada()) + `<div class="iv-pegr">${btAdd()}</div>`); },
  proventos() {
    const h = X.hoje(), todos = filtraProv(V.l, { dono: V.dono }), p12 = prov12(todos, h), t12 = soma(p12, valorProv), media = t12 / 12, meta = +V.metas.proventos || 0, porA = new Map();
    for (const p of p12) porA.set(p.ativo.toUpperCase(), (porA.get(p.ativo.toUpperCase()) || 0) + valorProv(p));
    const dist = [...porA].sort((a, b) => b[1] - a[1]).map(([t, v], i) => ({ t, v, c: PALETA[i % 8] }));
    const hs = filtraProv(V.l, { dono: V.dono, tipo: V.hTipo, ativo: V.hAtivo }).filter(p => V.hSt === 'todos' || (V.hSt === 'pagos') === (p.data <= h)), hist = historico(hs, h);
    const anos = [...new Set([h.slice(0, 4), ...todos.map(p => p.data.slice(0, 4))])].sort().reverse(), [ok, od] = V.ord;
    const ms = filtraProv(V.l, { dono: V.dono, tipo: V.mTipo, ativo: V.mAtivo }).filter(p => (!V.mAno || p.data.startsWith(V.mAno)) && bate(p.ativo, p.pagamento)).sort((a, b) => (typeof a[ok] === 'number' ? a[ok] - b[ok] : String(a[ok] || '').localeCompare(String(b[ok] || ''))) * od);
    const tot = l => `<span class="iv-total">Total <b>${R(soma(l, valorProv))}</b></span>`;
    return `<div class="iv-prov"><section class="iv-painel iv-res ${fechado('proventos:Resumo') ? 'recolhido' : ''}"><h3 data-iv="recolher" data-v="proventos:Resumo" role="button" tabindex="0"><span class="iv-seta">${svg(IC.seta)}</span>Resumo</h3><div><small>Média Mensal (últ. 12 meses)</small><p class="iv-media"><b>${R(media)}</b><button class="iv-link" data-iv="metaprov">/ ${meta ? 'Meta ' + R(meta) : 'Criar meta'} ${svg(IC.ir)}</button><span>${fm(meta ? media / meta * 100 : 0)}%</span></p><div class="iv-barra"><i style="width:${meta ? Math.min(100, media / meta * 100) : 0}%"></i></div></div>
      <div><small>Total de 12 meses ${ajuda('O que foi pago neste mês e nos 11 anteriores.')}</small><b>${R(t12)}</b></div><div><small>Total da carteira</small><b>${R(soma(todos.filter(p => p.data <= h), valorProv))}</b></div>
      <div><small>Distribuição de proventos em 12 meses</small>${rosca(dist, 'Nenhum provento recebido.', V.provTodos ? 99 : 3)}${dist.length > 3 ? `<p class="iv-dir"><button class="iv-claro" data-iv="provtodos">${V.provTodos ? 'Ver menos' : 'Ver todos'}</button></p>` : ''}</div></section>
    ${painel('Evolução de Proventos', `<span class="iv-seg">${[['mes', 'Mensal'], ['ano', 'Anual']].map(([k, t]) => `<button data-iv="pmod" data-v="${k}" class="${V.pMod === k ? 'on' : ''}">${t}</button>`).join('')}</span>${selPer('pPer')}${selTipo('pTipo', 'Tipo de ativo')}${selAtivo('pAtivo', todos)}`, `${legenda([['Proventos recebidos', 'var(--g1)'], ['Proventos a receber', 'var(--g5)']])}<div class="iv-gr" data-gr="prov"></div><p class="iv-aviso">Você pode clicar nas barras para visualizar os detalhes de cada mês.</p>`)}</div>
    ${painel('Histórico mensal', tot(hs) + sel('hSt', 'cal', [['pagos', 'Recebidos'], ['receber', 'A receber'], ['todos', 'Todos']], 'Situação') + selTipo('hTipo', 'Tipo de ativo') + selAtivo('hAtivo', todos), hist.length ? `<div class="iv-rola"><table class="iv-tab iv-zebra"><tr><th>Ano</th>${MES.map(m => `<th>${m}</th>`).join('')}<th>Média</th><th>Total</th></tr>${hist.map(a => `<tr><td><b>${a.ano}</b></td>${a.m.map(v => `<td>${N(v)}</td>`).join('')}<td><b>${N(a.media)}</b></td><td><b>${N(a.total)}</b></td></tr>`).join('')}</table></div>` : nada(undefined, 'O histórico aparece quando você lançar o primeiro provento.'), 'iv-cheio')}
    ${painel('Meus proventos', tot(ms) + sel('mAno', 'cal', [['', 'Todos os anos'], ...anos.map(a => [a, a])], 'Ano') + selTipo('mTipo', 'Tipo de ativo') + selAtivo('mAtivo', todos), (ms.length ? `<div class="iv-rola"><table class="iv-tab iv-zebra iv-clica iv-esq"><tr>${COLS.map(([k, t]) => `<th ${k ? `data-iv="ordem" data-v="${k}"` : ''}>${t}${k ? ` <i>${ok === k ? (od > 0 ? '↑' : '↓') : '⇅'}</i>` : ''}</th>`).join('')}</tr>${ms.map(p => `<tr data-iv="editar" data-v="${p.id}"><td><span class="iv-at">${sig(p)}<b>${esc(p.ativo)}</b></span></td><td><span class="iv-tag">${svg(IT[p.tipo])}${TIPOS[p.tipo][0]}</span></td><td><span class="iv-st ${p.data <= h ? 'pago' : ''}">${svg(IC.proventos)}${p.data <= h ? 'Pago' : 'A receber'}</span></td><td>${esc(p.pagamento || '—')}</td><td>${dt(p.data_com)}</td><td>${dt(p.data)}</td><td>${PELO_VALOR.has(p.tipo) ? '—' : qt(p.quantidade)}</td><td>${R(p.preco)}</td></tr>`).join('')}</table></div>` : nada()) + `<div class="iv-pegr">${btAdd('', 'provento', 'Adicionar Provento')}</div>`, 'iv-cheio')}`;
  },
  patrimonio() { return painelEvol() + painel('Mês a mês', '', `<div class="iv-rola"><table class="iv-tab"><tr><th>Mês</th><th>Aplicado</th><th>Ganho</th><th>Patrimônio</th></tr>${ev(V.periodo).reverse().map(d => `<tr><td>${mm(d.mk)}</td><td>${R(d.custo)}</td><td class="${cor(d.ganho)}">${R(d.ganho)}</td><td><b>${R(d.saldo)}</b></td></tr>`).join('')}</table></div>`); },
  rentabilidade() {
    const ps = posQ().filter(p => p.comprado > 0 && (!V.tEvol || p.tipo === V.tEvol)).map(p => ({ p, r: p.lucro / p.comprado * 100 })).sort((a, b) => b.r - a.r);
    return painel('Rentabilidade acumulada', selPer('periodo') + selTipo('tEvol'), '<div class="iv-gr" data-gr="rent"></div>') + painel('Por ativo', '', ps.length ? `<ul class="iv-lista">${ps.map(({ p, r }) => `<li data-iv="ativo" data-v="${esc(p.k)}">${sig(p)}<span class="iv-nm"><b>${esc(p.ativo)}</b><small>lucro ${R(p.lucro)}</small></span><span class="iv-vl">${selo(r, true)}</span></li>`).join('')}</ul>` : nada());
  },
  mercado() {
    const I = V.ind, h = X.hoje(), cdiDia = V.mk.cdi?.at(-1), aa = cdiDia ? ((1 + cdiDia[1] / 100) ** 252 - 1) * 100 : null, c12 = V.mk.cdi?.length ? (fatorCDI(V.mk.cdi, maisMes(h.slice(0, 7), -12) + h.slice(7), h, 100) - 1) * 100 : null;
    const kpi = (t, v, s) => `<article class="iv-kpi iv-ind"><h4>${t}</h4><strong>${v ?? '—'}</strong><small>${s || ''}</small></article>`;
    const dolVar = I ? (I.dolar[1] / I.dolarAnt[1] - 1) * 100 : 0, cr = V.cripto, segue = id => +V.metas['seguir:' + id] > 0;
    const spark = l => { if (!l?.length) return ''; const a = Math.min(...l), z = Math.max(...l), y = v => 26 - (v - a) / (z - a || 1) * 22; return `<svg class="iv-spark" viewBox="0 0 100 30"><polyline fill="none" stroke="${l.at(-1) >= l[0] ? 'var(--v)' : 'var(--m)'}" stroke-width="1.6" points="${l.map((v, i) => `${(i / (l.length - 1) * 100).toFixed(1)},${y(v).toFixed(1)}`).join(' ')}"/></svg>`; };
    const linha = c => `<tr data-iv="moeda" data-v="${esc(c.id)}"><td><span class="iv-at">${c.img ? `<img src="${esc(c.img)}" alt="" width="26" height="26" loading="lazy">` : ''}<span><b>${esc(c.nome)}</b><small>${esc(c.simbolo)}</small></span></span></td><td><b>${R(c.preco)}</b></td><td>${pct(c.d1 || 0)}</td><td>${pct(c.d7 || 0)}</td><td class="iv-sp">${spark(c.spark)}</td><td><button class="iv-estrela ${segue(c.id) ? 'on' : ''}" data-iv="seguir" data-v="${esc(c.id)}" aria-label="${segue(c.id) ? 'Deixar de acompanhar' : 'Acompanhar'} ${esc(c.nome)}">${svg(IC.estrela)}</button></td></tr>`;
    const tabela = l => `<div class="iv-rola"><table class="iv-tab iv-clica iv-cripto"><tr><th>Moeda</th><th>Preço</th><th>24h</th><th>7 dias</th><th class="iv-sp">Últimos 7 dias</th><th></th></tr>${l.map(linha).join('')}</table></div>`;
    const minhas = cr ? cr.minhas.filter(c => bate(c.nome, c.simbolo)) : [], top = cr ? cr.top.filter(c => !cr.minhas.some(m => m.id === c.id) && bate(c.nome, c.simbolo)) : [];
    return `<p class="iv-atual">${V.mkBuscando ? 'Atualizando…' : V.mkT ? `Atualizado às ${new Date(V.mkT).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}${new Date(V.mkT).toISOString().slice(0, 10) !== h ? ' de ' + new Date(V.mkT).toLocaleDateString('pt-BR') : ''}` : ''}${V.mkErro ? ' · sem conexão com a fonte, mostrando o último valor guardado' : ''} <button class="iv-link" data-iv="atualizar">Atualizar</button></p>
    <div class="iv-kpis iv-inds">${kpi('Ibovespa', V.bolsa?.['^BVSP'] ? fm(V.bolsa['^BVSP'].preco, 0) + ' pts' : null, V.bolsa?.['^BVSP'] ? pct(V.bolsa['^BVSP'].variacao || 0) + ' hoje' : '')}${kpi('CDI', aa == null ? null : fm(aa) + '% a.a.', cdiDia ? `${fm(c12 ?? 0)}% em 12 meses` : '')}${kpi('Selic meta', I ? fm(I.selic[1]) + '% a.a.' : null, I ? 'definida pelo Copom' : '')}${kpi('Dólar', I ? 'R$ ' + fm(I.dolar[1], 4) : null, I ? `${pct(dolVar)} · PTAX de ${dt(I.dolar[0])}` : '')}${kpi('IPCA', I ? fm(I.ipca[1]) + '%' : null, I ? 'em 12 meses, até ' + I.ipca[0].slice(5, 7) + '/' + I.ipca[0].slice(0, 4) : '')}</div>
    ${painel('CDI mês a mês', '', '<div class="iv-gr" data-gr="cdi"></div><p class="iv-aviso">É quanto rendeu, em cada mês, uma aplicação de 100% do CDI.</p>')}
    ${painel('Criptomoedas', `<label class="iv-busca">${svg(IC.lupa)}<input id="iv-bc" type="search" placeholder="Buscar moeda" autocomplete="off" value="${esc(V.bc || '')}" aria-label="Buscar criptomoeda"></label>`, `<div id="iv-bres"></div>${cr ? (minhas.length ? `<h4 class="iv-sub4">Acompanhando</h4>${tabela(minhas)}<h4 class="iv-sub4">Maiores do mercado</h4>` : '') + (top.length ? tabela(top) : '<p class="iv-cinza">Nenhuma moeda da lista bate com a pesquisa. Use "Buscar moeda" para procurar outras.</p>') : `<p class="iv-cinza">${V.mkErro ? 'Não consegui buscar as cotações agora.' : 'Carregando…'}</p>`}<p class="iv-aviso">Preços em reais da CoinGecko, com alguns minutos de atraso. Toque numa moeda para ver o gráfico; na estrela, para acompanhar.</p>`)}
    ${painel('Ações, FIIs e ETFs', `<label class="iv-busca">${svg(IC.lupa)}<input id="iv-bb" type="search" placeholder="Buscar ação ou FII" autocomplete="off" value="${esc(V.bb || '')}" aria-label="Buscar ação ou FII"></label>`, `<div id="iv-bbres"></div>${blocoBolsa()}<p class="iv-aviso">Cotações da brapi, com alguns minutos de atraso. Toque num ativo para ver o gráfico; na estrela, para acompanhar.</p>`)}`;
  },
  lancamentos() { const l = meusLanc().filter(x => !V.tEvol || x.tipo === V.tEvol); return painel('Lançamentos', selTipo('tEvol'), (l.length ? `<ul class="iv-lista">${l.map(linhaLanc).join('')}</ul>` : nada()) + `<div class="iv-pegr">${btAdd(V.tEvol)}</div>`); },
};

// ------------------------------------------------------------ moldura
function graficos() { document.querySelectorAll('[data-gr]').forEach(g => { const w = Math.floor(g.clientWidth); if (w) g.innerHTML = GR[g.dataset.gr](w); }); }
function desenha() {
  const v = $('#iv-view'); if (!v) return;
  $('.iv-olho').innerHTML = svg(IC[X.oculto() ? 'olhoNao' : 'olho']); $('#iv-tip').hidden = true;
  document.querySelectorAll('.iv-nav [data-iv="tela"]').forEach(b => b.classList.toggle('on', b.dataset.v === V.tela));
  if (V.erro) { v.innerHTML = `<section class="iv-painel"><p>Não consegui carregar os investimentos: ${esc(V.erro)}</p><button class="iv-escuro" data-iv="recarregar">Tentar de novo</button></section>`; return; }
  if (!V.l) { v.innerHTML = '<p class="iv-cinza">Carregando…</p>'; return; }
  v.innerHTML = T[V.tela](); graficos();
}
// ---------- mercado: CDI para a renda fixa, preço da cripto e a aba Mercado
async function atualizarMercado(forcar) {
  if (V.mkBuscando) return; V.mkBuscando = true;
  if (forcar) for (const k of Object.keys(localStorage)) if (k.startsWith('mercado:') && k !== 'mercado:ids') localStorage.removeItem(k);
  const h = X.hoje(), erros = [], marca = r => { if (r?.erro) erros.push(r.erro); return r; };
  try {
    const desde = [maisMes(h.slice(0, 7), -13) + '-01', ...V.l.filter(l => l.indice > 0).map(l => l.data)].sort()[0];
    const tarefas = [M.cdi(desde, h).then(marca).then(r => { V.mk.cdi = r.v; V.mkT = Math.max(V.mkT || 0, r.t); })];
    const sims = [...new Set(V.l.filter(l => l.tipo === 'cripto').map(l => l.ativo.toUpperCase()))];
    if (sims.length) tarefas.push(M.idsCripto(sims).then(async ids => { const precos = {}; for (const s of sims) if (ids[s]) { const r = marca(await M.historicoCripto(ids[s]).catch(e => { erros.push(e.message); return null; })); if (r) precos['cripto|' + s] = r.v; } V.mkC = precos; juntarPrecos(); }));
    tarefas.push(carregarBolsa(marca));
    if (V.tela === 'mercado') tarefas.push(carregarTelaMercado(marca));
    await Promise.all(tarefas.map(p => p.catch(e => erros.push(String(e.message || e)))));
  } finally { V.mkBuscando = false; V.mkErro = erros[0] || ''; desenha(); }
}
// preços da bolsa: ativos da carteira, os acompanhados e o Ibovespa
const tickersBolsa = () => [...new Set([...V.l.filter(l => BOLSA.has(l.tipo)).map(l => l.ativo.toUpperCase()), ...Object.entries(V.metas).filter(([k, v]) => k.startsWith('seguirb:') && v > 0).map(([k]) => k.slice(8)), '^BVSP'])];
function juntarPrecos() { V.mk.precos = { ...(V.mkB || {}), ...(V.mkC || {}) }; }
async function carregarBolsa(marca = r => r) {
  const h = X.hoje(), r = marca(await M.bolsa(X.db, tickersBolsa(), maisMes(h.slice(0, 7), -13) + '-01'));
  V.bolsa = r.v.cotacoes; V.bolsaErros = r.v.erros; V.mkT = Math.max(V.mkT || 0, r.t);
  const b = {};
  for (const l of V.l) { const a = l.ativo.toUpperCase(), c = V.bolsa[a]; if (!BOLSA.has(l.tipo) || !c) continue;
    const hist = c.hist.filter(x => x[0] < h); b[l.tipo + '|' + a] = [...hist, [h, c.preco]]; }
  V.mkB = b; juntarPrecos();
}
async function carregarTelaMercado(marca = r => r) {
  const seguidas = Object.entries(V.metas).filter(([k, v]) => k.startsWith('seguir:') && v > 0).map(([k]) => k.slice(7));
  const [ind, lista] = await Promise.all([M.indicadores().then(marca), M.listaCripto(seguidas).then(marca)]);
  V.ind = ind.v; V.cripto = lista.v; V.mkT = Math.max(V.mkT || 0, ind.t, lista.t);
  V.mkPreco = Object.fromEntries([...lista.v.top, ...lista.v.minhas].map(c => [c.simbolo, c.preco]));
}
async function carregar() {
  try { const [l, m] = await Promise.all([X.db.investLanc(), X.db.investMetas()]); V.metas = Object.fromEntries(m.map(x => [x.chave, +x.valor])); V.l = l.map(x => ({ ...x, quantidade: +x.quantidade, preco: +x.preco, custos: +x.custos || 0 })); V.erro = ''; }
  catch (e) { V.erro = String(e.message || e); }
  desenha(); if (V.l) atualizarMercado();
}
const fechar = () => { const m = $('#iv-modal'); m.classList.add('hidden'); m.innerHTML = ''; };
const folha = (t, h) => { const m = $('#iv-modal'); $('#iv-tip').hidden = true; m.innerHTML = `<div class="iv-folha" role="dialog" aria-label="${esc(t)}"><header><h2>${esc(t)}</h2><button data-iv="fechar" aria-label="Fechar">${svg('<path d="M5 5l14 14M19 5 5 19"/>')}</button></header>${h}</div>`; m.classList.remove('hidden'); return m.firstElementChild; };
const numero = s => { s = String(s ?? '').replace(/[R$%\s]/g, ''); return s.includes(',') ? +s.replace(/\./g, '').replace(',', '.') : +s; };
const digita = v => Number(v).toLocaleString('pt-BR', { useGrouping: false, maximumFractionDigits: 8 });
async function gravar(f, fn) { if (f.dataset.ocupado) return; f.dataset.ocupado = 1; try { await fn(); fechar(); await carregar(); X.toast('Salvo'); } catch (e) { delete f.dataset.ocupado; X.toast('Erro: ' + (e.message || e), 5000); } }
const cRS = (n, t, v, extra = '', nota = '') => `<label><span>${t}${nota ? `<em>${nota}</em>` : ''}</span><span class="iv-rs"><i>R$</i><input name="${n}" inputmode="decimal" autocomplete="off" placeholder="0,00" value="${v}" ${extra}></span></label>`;

/** l: lançamento salvo (editar) ou sugestões para um novo. */
function formulario(l = {}) {
  const d = { op: 'compra', tipo: 'acoes', ativo: '', data: X.hoje(), owner_id: V.dono || X.S.me.id, pagamento: '', data_com: '', ...l }, novo = !l.id, cv = ['compra', 'venda'].includes(d.op), outros = V.l.filter(x => x.id !== l.id);
  const acao = { compra: 'Lançamento', venda: 'Lançamento', provento: 'Provento', cotacao: '' }[d.op], titulo = d.op === 'cotacao' ? 'Atualizar valor' : (novo ? 'Adicionar ' : 'Editar ') + acao;
  const f = folha(titulo, `<form>${cv ? `<div class="iv-cv">${['compra', 'venda'].map(o => `<label class="${o}"><input type="radio" name="op" value="${o}" ${o === d.op ? 'checked' : ''}>${svg(IC[o])}${OPS[o]}</label>`).join('')}</div>` : `<input type="hidden" name="op" value="${d.op}">`}
    <div class="iv-campos"><label><span>Tipo de ativo</span><select name="tipo">${Object.entries(TIPOS).map(([k, t]) => `<option value="${k}" ${k === d.tipo ? 'selected' : ''}>${t[0]}</option>`).join('')}</select></label><label><span>Ativo</span><input name="ativo" list="iv-ats" autocomplete="off" maxlength="60" value="${esc(d.ativo)}"></label><datalist id="iv-ats"></datalist>
    <label><span>${d.op === 'provento' ? 'Data Pagamento' : d.op === 'cotacao' ? 'Data' : 'Data da transação'}</span><input name="data" type="date" required ${d.op === 'provento' ? '' : `max="${X.hoje()}"`} value="${d.data}"></label><div id="iv-var"></div>
    <label><span>De quem</span><select name="owner_id">${X.S.members.map(m => `<option value="${m.id}" ${m.id === d.owner_id ? 'selected' : ''}>${esc(m.name)}</option>`).join('')}</select></label></div>
    <p class="iv-cinza" id="iv-dicaf"></p><div class="iv-vt"><b>Valor total</b><b id="iv-tot"></b></div>
    <footer>${novo ? '' : '<button type="button" class="iv-link iv-apaga">Excluir</button>'}<button type="button" class="iv-link" data-iv="fechar">Cancelar</button><button class="iv-escuro">${svg(IC.mais)}${novo && d.op !== 'cotacao' ? titulo : 'Salvar'}</button></footer></form>`).querySelector('form');
  const q0 = novo ? 0 : posicoes(outros, d.data, '', V.mk).find(p => p.k === chave(d))?.q || 0;
  const ini = { quantidade: novo ? '' : digita(d.quantidade), preco: novo ? '' : digita(d.preco), custos: novo || !d.custos ? '' : digita(d.custos), pagamento: d.pagamento, data_com: d.data_com || '', indice: d.indice ? digita(d.indice) : '', valor: novo ? '' : digita(Math.round((d.op === 'cotacao' ? d.preco * q0 : d.quantidade * d.preco) * 100) / 100) };
  const val = () => PELO_VALOR.has(f.tipo.value);
  const total = () => { const n = k => numero(f[k]?.value) || 0, b = val() ? n('valor') : f.op.value === 'cotacao' ? n('preco') : n('quantidade') * n('preco'); f.querySelector('#iv-tot').textContent = 'R$ ' + fm(b + (f.op.value === 'compra' ? n('custos') : f.op.value === 'venda' ? -n('custos') : 0)); };
  const campos = () => {
    const op = f.op.value, v = val(); f.querySelectorAll('#iv-var [name]').forEach(i => ini[i.name] = i.value);
    const q = `<label><span>Quantidade</span><input name="quantidade" inputmode="decimal" autocomplete="off" placeholder="0" value="${ini.quantidade}"></label>`, custos = cRS('custos', 'Outros custos', ini.custos, '', '(Opcional)');
    f.querySelector('#iv-var').innerHTML = op === 'provento' ? `<label><span>Data Com<em>(Opcional)</em></span><input name="data_com" type="date" value="${ini.data_com}"></label><label><span>Tipo de pagamento</span><select name="pagamento">${PAGTOS.map(p => `<option ${p === (ini.pagamento || (v ? 'Juros' : 'Dividendos')) ? 'selected' : ''}>${p}</option>`).join('')}</select></label>${v ? cRS('valor', 'Valor recebido', ini.valor) : q + cRS('preco', 'Valor por unidade', ini.preco)}`
      : op === 'cotacao' ? (v ? cRS('valor', 'Quanto vale hoje', ini.valor) : cRS('preco', 'Preço atual', ini.preco))
      : v ? cRS('valor', op === 'compra' ? 'Valor aplicado' : 'Valor resgatado', ini.valor) + (op === 'compra' ? `<label><span>Rende<em>(Opcional)</em></span><span class="iv-rs"><input name="indice" inputmode="decimal" autocomplete="off" placeholder="Ex.: 100" value="${ini.indice}"><i class="dir">% do CDI</i></span></label>` : custos) : q + cRS('preco', 'Preço', ini.preco) + custos;
    f.ativo.placeholder = { fixa: 'Ex.: Caixinha, CDB', tesouro: 'Ex.: Tesouro Selic 2029', cripto: 'Ex.: BTC' }[f.tipo.value] || 'Código do ativo';
    f.querySelector('#iv-ats').innerHTML = [...new Set(V.l.filter(x => x.tipo === f.tipo.value).map(x => x.ativo))].map(a => `<option value="${esc(a)}">`).join('');
    f.querySelector('#iv-dicaf').textContent = op === 'compra' && v ? 'Com o % do CDI, o saldo rende sozinho todo dia útil (valor bruto, antes do IR).' : op !== 'cotacao' ? '' : v ? 'Informe o total que o banco mostra hoje; a diferença vira ganho.' : 'O preço vale para todos que têm esse ativo.';
    f.querySelector('.iv-vt').hidden = op === 'cotacao'; total();
  };
  // provento: a quantidade já vem com o que a pessoa tinha na Data Com (ou na data do pagamento)
  const sugerir = () => { if (f.op.value !== 'provento' || val() || !novo || f.dataset.qmao) return; const p = posicoes(outros, f.data_com.value || f.data.value, f.owner_id.value).find(x => x.tipo === f.tipo.value && x.ativo.toUpperCase() === f.ativo.value.trim().toUpperCase()); if (p?.q) { f.quantidade.value = digita(p.q); total(); } };
  // compra: repete o % do CDI do mesmo ativo e, na cripto, traz o preço de agora
  const sugerirMais = () => { if (!novo || f.op.value !== 'compra') return; const a = f.ativo.value.trim().toUpperCase();
    if (val() && f.indice && !f.indice.value) { const ult = recentes(V.l.filter(x => x.op === 'compra' && x.tipo === f.tipo.value && x.ativo.toUpperCase() === a && x.indice)).at(0); if (ult) f.indice.value = digita(ult.indice); }
    if ((f.tipo.value === 'cripto' || BOLSA.has(f.tipo.value)) && f.preco && !f.preco.value) { const h = V.mk.precos?.[f.tipo.value + '|' + a] || (f.tipo.value === 'cripto' ? V.mkPreco?.[a] : V.bolsa?.[a]?.preco); const pr = Array.isArray(h) ? h.at(-1)?.[1] : h; if (pr) { f.preco.value = digita(Math.round(pr * 100) / 100); total(); } } };
  campos(); sugerir(); sugerirMais(); f.ativo.addEventListener('change', sugerirMais);
  f.addEventListener('change', e => { if (['op', 'tipo'].includes(e.target.name)) campos(); if (e.target.name !== 'quantidade') sugerir(); });
  f.addEventListener('input', e => { if (e.target.name === 'quantidade') f.dataset.qmao = 1; total(); });
  f.addEventListener('submit', e => { e.preventDefault();
    const o = { op: f.op.value, tipo: f.tipo.value, ativo: f.ativo.value.trim(), data: f.data.value, owner_id: f.owner_id.value, custos: numero(f.custos?.value || 0), pagamento: f.pagamento?.value || null, data_com: f.data_com?.value || null };
    if (!val()) o.ativo = o.ativo.toUpperCase();
    const c = montar({ ...o, valor: numero(f.valor?.value), quantidade: numero(f.quantidade?.value), preco: numero(f.preco?.value) }, outros, V.mk);
    if (o.op === 'compra' && val()) { const i = numero(f.indice?.value || 0); if (!(i >= 0 && i <= 1000)) return X.toast('Confira o % do CDI'); o.indice = i || null; } if (c.erro) return X.toast(c.erro);
    if (!(o.custos >= 0)) return X.toast('Confira os outros custos');
    const linha = { ...o, ...c }, ruim = vendaSemSaldo([...outros, { ...linha, created_at: l.created_at }]); if (ruim) return X.toast(`${ruim.ativo}: a venda é maior do que a posição nessa data`, 4000);
    gravar(f, () => novo ? X.db.insert('invest_lanc', linha) : X.db.update('invest_lanc', l.id, linha)); });
  f.querySelector('.iv-apaga')?.addEventListener('click', async () => { const ruim = vendaSemSaldo(outros); if (ruim) return X.toast(`${ruim.ativo}: apague antes a venda que depende desta compra`, 4000);
    if (await X.ask(`Excluir este lançamento de ${l.ativo}? Não dá para desfazer.`)) gravar(f, () => X.db.remove('invest_lanc', l.id)); });
}
/** Metas: divisão desejada por tipo (soma 100%) ou média mensal de proventos. */
function formMetas(prov) {
  const f = folha(prov ? 'Meta de proventos' : 'Divisão desejada da carteira', `<form><div class="iv-campos">${prov ? cRS('proventos', 'Média por mês', V.metas.proventos ? digita(V.metas.proventos) : '') : Object.entries(TIPOS).map(([k, t]) => `<label><span>${t[0]}</span><span class="iv-rs"><i>%</i><input name="tipo:${k}" inputmode="decimal" autocomplete="off" placeholder="0" value="${metaTipo(k) ? digita(metaTipo(k)) : ''}"></span></label>`).join('')}</div>${prov ? '' : '<div class="iv-vt"><b>Soma</b><b id="iv-tot"></b></div>'}<footer><button type="button" class="iv-link" data-iv="fechar">Cancelar</button><button class="iv-escuro">Salvar</button></footer></form>`).querySelector('form');
  const itens = () => [...f.querySelectorAll('.iv-campos input')].map(i => ({ chave: i.name, valor: numero(i.value || 0) })), s = () => soma(itens(), i => i.valor || 0), mostra = () => { if (!prov) f.querySelector('#iv-tot').textContent = fm(s(), 0) + '%'; };
  mostra(); f.addEventListener('input', mostra);
  f.addEventListener('submit', e => { e.preventDefault(); const l = itens(); if (l.some(i => !(i.valor >= 0))) return X.toast('Confira os valores'); if (!prov && s() > 0 && Math.abs(s() - 100) > 0.01) return X.toast(`A soma precisa dar 100% (está em ${fm(s(), 0)}%)`); gravar(f, () => X.db.investMetaSalvar(l)); });
}
function verAtivo(k) {
  const p = pos().find(x => x.k === k); if (!p) return; const val = PELO_VALOR.has(p.tipo), t = totais([p]); V.ativo = p;
  const fonte = p.pct ? `Rende ${fm(p.pct, 0)}% do CDI: atualizado sozinho até ${dt(p.dPreco)} (valor bruto, antes do IR).` : V.mk.precos?.[p.tipo + '|' + p.ativo.toUpperCase()] ? `Preço atualizado sozinho (${p.tipo === 'cripto' ? 'CoinGecko' : 'brapi, com atraso de alguns minutos'}).` : 'Preço pelo último valor lançado. Para mudar, use "Atualizar valor".';
  folha(p.ativo, `<div class="iv-det"><p class="iv-cinza">${fonte}</p><table class="iv-tab">${[...(val ? [] : [['Quantidade', qt(p.q)], ['Preço médio', R(p.pm)], ['Preço atual', R(p.preco)]]), ['Valor aplicado', R(p.custo)], ['Valor atual', `<b>${R(p.saldo)}</b>`], ['Ganho de capital', `<span class="${cor(t.capital)}">${R(t.capital)}</span>`], ['Proventos', R(p.proventos)], ['Rentabilidade', selo(t.rentab, true)]].map(([a, b]) => `<tr><td>${a}</td><td>${b}</td></tr>`).join('')}</table>
    <div class="iv-acoes">${Object.entries(OPS).map(([o, x]) => `<button class="iv-claro" data-iv="novo-op" data-v="${o}">${x}</button>`).join('')}</div><ul class="iv-lista">${meusLanc().filter(l => chave(l) === k).map(linhaLanc).join('')}</ul></div>`);
}
const tipoDe = (t, tipo) => /^[A-Z]{4}3[45]$/.test(t) ? 'exterior' : tipo === 'fund' ? (/11$/.test(t) ? 'fiis' : 'etf') : 'acoes';
async function verPapel(t, info) {
  let c = V.bolsa?.[t];
  if (!c) { folha(t, '<div class="iv-det"><p class="iv-cinza">Buscando cotação…</p></div>'); try { const r = await X.db.cotacoes({ tickers: [t] }); c = r.cotacoes?.[t]; if (!c) throw new Error(r.erros?.[t] || 'não encontrado'); } catch (e) { folha(t, `<div class="iv-det"><p class="iv-cinza">Não consegui buscar ${esc(t)}: ${esc(e.message || e)}</p></div>`); return; } }
  V.papel = c; const tp = V.l.find(l => BOLSA.has(l.tipo) && l.ativo.toUpperCase() === t)?.tipo || tipoDe(t, info?.tipo), segue = +V.metas['seguirb:' + t] > 0;
  folha(`${t} · ${c.nome}`, `<div class="iv-det"><p class="iv-preco"><b>${R(c.preco)}</b> ${pct(c.variacao || 0)} <small>hoje</small></p><div class="iv-gr" data-gr="papel"></div><footer><button class="iv-claro" data-iv="seguirb" data-v="${esc(t)}">${segue ? 'Deixar de acompanhar' : 'Acompanhar'}</button><button class="iv-escuro" data-iv="comprar-papel" data-v="${esc(t)}" data-tipo="${tp}">${svg(IC.mais)}Adicionar compra</button></footer></div>`); graficos();
}
async function verMoeda(id) {
  const c = [...(V.cripto?.minhas || []), ...(V.cripto?.top || []), ...(V.busca || [])].find(x => x.id === id) || { id, nome: id, simbolo: '' };
  V.moeda = { ...c, hist: [] };
  const abre = () => { const f = folha(`${c.nome}${c.simbolo ? ' · ' + c.simbolo : ''}`, `<div class="iv-det">${c.preco ? `<p class="iv-preco"><b>${R(c.preco)}</b> ${pct(c.d1 || 0)} <small>24h</small></p><div class="iv-tres"><div><small>7 dias</small>${pct(c.d7 || 0)}</div><div><small>1 ano</small>${pct(c.a1 || 0)}</div></div>` : ''}<div class="iv-gr" data-gr="cripto"></div><footer><button class="iv-escuro" data-iv="comprar-cripto" data-v="${esc(c.simbolo)}">${svg(IC.mais)}Adicionar compra</button></footer></div>`); graficos(); return f; };
  abre();
  try { const r = await M.historicoCripto(id); if (V.moeda?.id !== id) return; V.moeda.hist = r.v; if (!$('#iv-modal').classList.contains('hidden')) graficos(); }
  catch (e) { const g = $('#iv-modal [data-gr="cripto"]'); if (g) g.innerHTML = '<p class="iv-cinza">Não consegui buscar o histórico agora.</p>'; }
}
function dica(e) {
  const t = $('#iv-tip'); if (!t) return; const g = e.target.closest?.('[data-dica]'); if (!g) { t.hidden = true; return; }
  t.innerHTML = g.dataset.dica; t.hidden = false; const w = t.offsetWidth;
  t.style.left = Math.max(6, Math.min(innerWidth - w - 6, e.clientX - w / 2)) + 'px'; t.style.top = Math.max(6, e.clientY - t.offsetHeight - 14) + 'px';
}
function clique(e) {
  if (!document.body.classList.contains('iv')) return;
  dica(e); if (e.target.id === 'iv-modal') return fechar();
  const b = e.target.closest('[data-iv]'); if (!b) return; const v = b.dataset.v, topo = () => { desenha(); scrollTo(0, 0); };
  switch (b.dataset.iv) {
    case 'sair': document.body.className = ''; X.sair(); break;
    case 'tela': V.tela = v; V.tEvol = ''; if (v === 'mercado' && V.l && !V.cripto) carregarTelaMercado().catch(er => { V.mkErro = String(er.message || er); }).finally(desenha); topo(); b.scrollIntoView({ inline: 'center', block: 'nearest' }); break;
    case 'filtrar': V.tela = b.dataset.tela; V.tEvol = v; topo(); $('.iv-nav .on')?.scrollIntoView({ inline: 'center', block: 'nearest' }); break;
    case 'grupo': V.abertos.has(v) ? V.abertos.delete(v) : V.abertos.add(v); desenha(); break;
    case 'metas': if (V.l) formMetas(false); break;
    case 'metaprov': formMetas(true); break;
    case 'provtodos': V.provTodos = !V.provTodos; desenha(); break;
    case 'pmod': V.pMod = v; desenha(); break;
    case 'ordem': V.ord = [v, V.ord[0] === v ? -V.ord[1] : 1]; desenha(); break;
    case 'mesprov': { const l = recentes(filtraProv(V.l, { dono: V.dono, tipo: V.pTipo, ativo: V.pAtivo }).filter(p => p.data.startsWith(v))); folha(`Proventos de ${v.length === 4 ? v : MES[+v.slice(5) - 1] + '/' + v.slice(0, 4)}`, `<div class="iv-det"><div class="iv-vt"><b>Total</b><b>${R(soma(l, valorProv))}</b></div><ul class="iv-lista">${l.map(linhaLanc).join('')}</ul></div>`); break; }
    case 'olho': X.alternarOlho(); desenha(); break;
    case 'lua': localStorage.setItem('invest-noite', document.body.classList.toggle('noite') ? '1' : ''); break;
    case 'ajuda': X.toast(v, 5000); break;
    case 'recarregar': V.erro = ''; V.l = null; desenha(); carregar(); break;
    case 'novo': if (V.l) formulario({ ...(v ? { tipo: v } : {}), op: b.dataset.op || 'compra' }); break;
    case 'novo-op': formulario({ op: v, tipo: V.ativo.tipo, ativo: V.ativo.ativo, ...(PELO_VALOR.has(V.ativo.tipo) ? { owner_id: V.ativo.owner_id } : {}) }); break;
    case 'editar': formulario(V.l.find(l => l.id === v)); break;
    case 'ativo': verAtivo(v); break;
    case 'recolher': V.recolhidos.has(v) ? V.recolhidos.delete(v) : V.recolhidos.add(v); localStorage.setItem('invest-recolhidos', JSON.stringify([...V.recolhidos])); desenha(); break;
    case 'lupa': { const bar = $('.iv-pesq'); if (bar.hidden) { bar.hidden = false; $('#iv-q').focus(); } else if (!V.q) bar.hidden = true; else $('#iv-q').focus(); break; }
    case 'limpar': V.q = ''; V.qTxt = ''; $('#iv-q').value = ''; $('.iv-pesq').hidden = true; desenha(); break;
    case 'atualizar': atualizarMercado(true); desenha(); break;
    case 'seguir': { const on = +V.metas['seguir:' + v] > 0; V.metas['seguir:' + v] = on ? 0 : 1; X.db.investMetaSalvar([{ chave: 'seguir:' + v, valor: on ? 0 : 1 }]).then(() => carregarTelaMercado()).then(desenha).catch(er => X.toast('Erro: ' + (er.message || er), 5000)); desenha(); break; }
    case 'moeda': verMoeda(v); break;
    case 'comprar-cripto': formulario({ op: 'compra', tipo: 'cripto', ativo: v }); break;
    case 'papel': verPapel(v, (V.bbRes || []).find(x => x.ticker === v)); break;
    case 'comprar-papel': formulario({ op: 'compra', tipo: b.dataset.tipo, ativo: v }); break;
    case 'seguirb': { const on = +V.metas['seguirb:' + v] > 0; V.metas['seguirb:' + v] = on ? 0 : 1; fechar(); desenha(); X.db.investMetaSalvar([{ chave: 'seguirb:' + v, valor: on ? 0 : 1 }]).then(() => carregarBolsa()).then(desenha).catch(er => X.toast('Erro: ' + (er.message || er), 5000)); break; }
    case 'fechar': fechar(); break;
  }
}
/** Abre a interface de investimentos. ctx: { S, db, oculto, alternarOlho, sair, toast, ask, hoje, modulos } */
export function abrirInvest(ctx) {
  X = ctx;
  V ||= { q: '', qTxt: '', recolhidos: new Set(JSON.parse(localStorage.getItem('invest-recolhidos') || '["mercado:CDI mês a mês"]')), mk: { cdi: [], precos: {} }, tela: 'resumo', dono: '', periodo: '12', tEvol: '', tRosca: '', pMod: 'mes', pPer: '12', pTipo: '', pAtivo: '', hSt: 'pagos', hTipo: '', hAtivo: '', mAno: '', mTipo: '', mAtivo: '', ord: ['data', -1], provTodos: false, abertos: new Set(['acoes']), metas: {}, l: null, erro: '' };
  document.body.className = 'iv' + (localStorage.getItem('invest-noite') ? ' noite' : '');
  document.body.innerHTML = `<header class="iv-top">${ctx.modulos}<div class="iv-ac"><label class="iv-cart"><select data-ivs="dono" aria-label="Carteira"><option value="">Carteira da casa</option>${ctx.S.members.map(m => `<option value="${m.id}" ${m.id === V.dono ? 'selected' : ''}>Carteira ${esc(m.name)}</option>`).join('')}</select></label><button data-iv="olho" class="iv-olho" aria-label="Esconder ou mostrar valores"></button><button data-iv="lua" aria-label="Modo escuro">${svg(IC.lua)}</button></div></header>
  <div class="iv-nav"><nav>${TABS.map(([k, t]) => `<button data-iv="tela" data-v="${k}">${svg(IC[k])}${t}</button>`).join('')}</nav><button class="iv-lupa" data-iv="lupa" aria-label="Pesquisar">${svg(IC.lupa)}</button><button class="iv-escuro iv-add" data-iv="novo" data-v="">${svg(IC.mais)}<span>Adicionar Lançamento</span></button></div>
  <div class="iv-pesq" ${V.q ? '' : 'hidden'}><label>${svg(IC.lupa)}<input id="iv-q" type="search" placeholder="Pesquisar ativo, tipo ou moeda" autocomplete="off" value="${esc(V.qTxt || '')}" aria-label="Pesquisar"></label><button class="iv-link" data-iv="limpar">Limpar</button></div>
  <main id="iv-view"></main><div id="iv-modal" class="hidden"></div><div id="iv-tip" hidden></div><div id="toast" class="toast"></div>`;
  if (!ligado) {
    ligado = true; document.addEventListener('click', clique); document.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') dica(e); });
    document.addEventListener('keydown', e => { if (!document.body.classList.contains('iv')) return; if (e.key === 'Escape') fechar(); if (e.key === 'Enter' && (e.target.classList?.contains('iv-gcab') || e.target.dataset?.iv === 'recolher')) e.target.click(); });
    document.addEventListener('change', e => { const k = e.target.dataset?.ivs; if (k) { V[k] = e.target.value; desenha(); } });
    let t; addEventListener('resize', () => { clearTimeout(t); t = setTimeout(graficos, 120); });
    let tq; document.addEventListener('input', e => { if (e.target.id !== 'iv-q') return; V.qTxt = e.target.value; clearTimeout(tq); tq = setTimeout(() => { V.q = V.qTxt.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); desenha(); }, 250); });
    let tbb; document.addEventListener('input', e => { if (e.target.id !== 'iv-bb') return; V.bb = e.target.value.trim(); clearTimeout(tbb); const out = $('#iv-bbres');
      if (V.bb.length < 2) { out.innerHTML = ''; return; }
      tbb = setTimeout(async () => { try { V.bbRes = await M.buscaBolsa(X.db, V.bb); out.innerHTML = `<ul class="iv-lista">${V.bbRes.map(a => `<li data-iv="papel" data-v="${esc(a.ticker)}">${a.logo ? `<img src="${esc(a.logo)}" alt="" width="24" height="24">` : ''}<span class="iv-nm"><b>${esc(a.ticker)}</b><small>${esc(a.nome)}</small></span><span class="iv-vl"><b>${R(a.preco)}</b>${pct(a.variacao || 0)}</span></li>`).join('') || '<li>Nenhum ativo encontrado.</li>'}</ul>`; } catch (er) { out.innerHTML = `<p class="iv-cinza">Não consegui buscar agora: ${esc(er.message || er)}</p>`; } }, 400); });
    let tb; document.addEventListener('input', e => { if (e.target.id !== 'iv-bc') return; V.bc = e.target.value.trim(); clearTimeout(tb); const out = $('#iv-bres');
      if (V.bc.length < 2) { out.innerHTML = ''; return; }
      tb = setTimeout(async () => { try { V.busca = await M.buscaCripto(V.bc); out.innerHTML = `<ul class="iv-lista">${V.busca.map(c => `<li data-iv="moeda" data-v="${esc(c.id)}"><img src="${esc(c.img)}" alt="" width="24" height="24"><span class="iv-nm"><b>${esc(c.nome)}</b><small>${esc(c.simbolo)}</small></span></li>`).join('') || '<li>Nenhuma moeda encontrada.</li>'}</ul>`; } catch { out.innerHTML = '<p class="iv-cinza">Não consegui buscar agora.</p>'; } }, 400); });
  }
  desenha(); scrollTo(0, 0); carregar();
}
