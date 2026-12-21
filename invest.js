// Módulo Investimentos — PRÉVIA com dados de exemplo (nada daqui vai para o banco).
// Tem moldura, menu e cores próprias; usa o mesmo login e as mesmas pessoas do app de gastos.
const svg = d => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
/** Cifrão com duas setas em volta. */
export const ICONE_INVEST = svg('<path d="M3.4 10.6A8.8 8.8 0 0 1 19.6 7.6"/><path d="M20.6 13.4A8.8 8.8 0 0 1 4.4 16.4"/><path d="m15.8 8.300 4.200 1.700 1.900-4"/><path d="m8.200 15.700-4.200-1.700-1.900 4"/><path d="M14.400 9.700c-.4-.8-1.300-1.200-2.400-1.200-1.400 0-2.400.6-2.400 1.700 0 2.500 5 1.100 5 3.600 0 1.100-1.100 1.700-2.600 1.700-1.100 0-2.100-.4-2.500-1.200M12 7v1.500M12 15.500V17"/>');
const IC = {
  resumo: '<path d="M4 20V10M10 20V4M16 20v-7M21 20H3"/>',
  carteira: '<rect x="3" y="6.5" width="18" height="13" rx="2"/><path d="M8 6.5V5a1.5 1.5 0 0 1 1.500-1.500h5A1.500 1.500 0 0 1 16 5v1.500M3 12h18"/>',
  mercado: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.500 4.500"/>',
  proventos: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7v10M14.500 9.200c-.6-.7-1.500-1-2.500-1-3.500 0-3.500 3.600 0 3.800 3.500.2 3.500 3.800 0 3.800-1 0-2-.3-2.600-1"/>',
  metas: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r=".8"/>',
};
const TABS = [['resumo', 'Resumo'], ['carteira', 'Carteira'], ['mercado', 'Ativos'], ['proventos', 'Proventos'], ['metas', 'Metas']];
// cor fixa por tipo (validada para daltonismo no fundo branco)
const TIPOS = { fixa: ['Renda fixa', '#009974'], acoes: ['Ações', '#b07a1e'], fiis: ['Fundos imobiliários', '#3b6fc4'], cripto: ['Criptomoedas', '#c8457a'], tesouro: ['Tesouro Direto', '#6b55b8'] };
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

// ------------------------------------------------------------ dados de exemplo (ativos inventados)
const ATIVOS = [
  { id: 'BNCO4', nome: 'Banco Exemplo', tipo: 'acoes', preco: 28.4, dia: 1.34, ind: { 'P/L': '7,60', 'P/VP': '1,45', DY: '6,20%', ROE: '19,1%' }, setor: 'Bancos', r: [1.2, -3.1, 14.2] },
  { id: 'ENRG3', nome: 'Energia Exemplo', tipo: 'acoes', preco: 41.15, dia: -0.42, ind: { 'P/L': '9,10', 'P/VP': '1,80', DY: '8,40%', ROE: '21,3%' }, setor: 'Energia elétrica', r: [-0.8, 2.4, 9.7] },
  { id: 'VRJO3', nome: 'Varejo Exemplo', tipo: 'acoes', preco: 9.72, dia: -2.1, ind: { 'P/L': '22,4', 'P/VP': '2,10', DY: '0,90%', ROE: '8,2%' }, setor: 'Varejo', r: [-6.2, -11.5, -18.3] },
  { id: 'LOGI11', nome: 'FII Logística Exemplo', tipo: 'fiis', preco: 102.3, dia: 0.25, ind: { 'P/VP': '0,97', DY: '9,80%', 'Vacância': '3,1%', 'Último rend.': 'R$ 0,82' }, setor: 'Galpões', r: [0.9, 3.2, 8.1] },
  { id: 'SHOP11', nome: 'FII Shoppings Exemplo', tipo: 'fiis', preco: 96.8, dia: 0.61, ind: { 'P/VP': '0,92', DY: '9,10%', 'Vacância': '5,4%', 'Último rend.': 'R$ 0,73' }, setor: 'Shoppings', r: [1.4, 1.1, 5.6] },
  { id: 'CAIXINHA', nome: 'Caixinha Reserva', tipo: 'fixa', preco: 1.062, dia: 0.04, ind: { Rende: '100% do CDI', Resgate: 'na hora', Emissor: 'Nubank', Vence: '—' }, setor: 'Liquidez diária', r: [0.9, 2.8, 11.6] },
  { id: 'CDB 2028', nome: 'CDB Exemplo 2028', tipo: 'fixa', preco: 1.091, dia: 0.05, ind: { Rende: '110% do CDI', Resgate: 'no vencimento', Emissor: 'Banco Exemplo', Vence: '15/03/28' }, setor: 'CDB', r: [1, 3.1, 12.8] },
  { id: 'SELIC 2029', nome: 'Tesouro Selic 2029', tipo: 'tesouro', preco: 1.058, dia: 0.04, ind: { Rende: 'Selic', Resgate: '1 dia útil', Emissor: 'Tesouro Nacional', Vence: '01/03/29' }, setor: 'Pós-fixado', r: [0.9, 2.7, 11.2] },
  { id: 'BTC', nome: 'Bitcoin', tipo: 'cripto', preco: 250000, dia: -3.2, ind: { '24h': '-3,20%', '7 dias': '1,10%', '30 dias': '-6,40%', '1 ano': '-22,0%' }, setor: 'Cripto', r: [-6.4, -9.8, -22] },
];
const EX = [ // [ativo, mês, quantidade, preço, pessoa 0/1]
  ['CAIXINHA', 1, 2000, 1, 0], ['SELIC 2029', 2, 1800, 1, 0], ['CAIXINHA', 3, 1500, 1.018, 1], ['BNCO4', 4, 60, 25.1, 0], ['LOGI11', 5, 14, 99.4, 1],
  ['CDB 2028', 6, 2500, 1, 0], ['ENRG3', 7, 30, 38.9, 1], ['SHOP11', 8, 10, 98.2, 0], ['BTC', 9, 0.003, 281000, 0], ['VRJO3', 9, 50, 11.4, 0], ['CAIXINHA', 10, 900, 1.048, 1], ['LOGI11', 11, 8, 101.1, 0], ['BNCO4', 12, 20, 27.8, 0],
].map(([a, m, q, p, d], i) => ({ i, a, data: `2026-${String(m).padStart(2, '0')}-12`, op: 'C', q, p, d }));
const PROV = [ // [ativo, mês, valor por cota, tipo]
  ...[6, 7, 8, 9, 10, 11, 12].map(m => ['LOGI11', m, 0.82, 'Rendimento']), ...[9, 10, 11, 12].map(m => ['SHOP11', m, 0.73, 'Rendimento']),
  ['BNCO4', 6, 0.31, 'JCP'], ['BNCO4', 9, 0.34, 'JCP'], ['BNCO4', 12, 0.42, 'Dividendo'], ['ENRG3', 8, 0.95, 'Dividendo'], ['ENRG3', 11, 1.1, 'Dividendo']];
const METAS = [{ nome: 'Reserva de emergência', alvo: 15000, tipos: ['fixa'], mes: 500 }, { nome: 'Viagem em família', alvo: 6000, tipos: ['tesouro'], mes: 300 }];
const IDEAL = { fixa: 50, tesouro: 20, fiis: 15, acoes: 12, cripto: 3 };
// partes para avaliar na prévia
const PARTES = { patrimonio: 'Patrimônio e lucro', evolucao: 'Evolução do patrimônio', divisao: 'Divisão por tipo', rentab: 'Rentabilidade x CDI', carteira: 'Lista da carteira', lanc: 'Aportes e resgates', busca: 'Pesquisa e cotações do dia', ranking: 'Rankings', ficha: 'Página do ativo', checklist: 'Checklist', comparar: 'Comparar ativos', prov: 'Proventos por mês', provlista: 'Agenda de proventos', metas: 'Metas', ideal: 'Divisão desejada' };

let X, V, ligado = false;   // X: o que vem do app; V: estado desta interface
const fm = (v, d = 2) => Number(v).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
const R = v => X.oculto() ? 'R$ •••' : (v < 0 ? '-' : '') + 'R$ ' + fm(Math.abs(v));
const at = id => ATIVOS.find(a => a.id === id);
const pct = (v, d = 2) => `<span class="iv-p ${v < 0 ? 'cai' : 'sobe'}">${v < 0 ? '▼' : '▲'} ${fm(Math.abs(v), d)}%</span>`;
const voto = k => `<span class="iv-voto"><button data-iv="voto" data-k="${k}" data-v="sim" class="${V.votos[k] === 'sim' ? 'on' : ''}" aria-label="Quero: ${esc(PARTES[k])}">👍</button><button data-iv="voto" data-k="${k}" data-v="nao" class="${V.votos[k] === 'nao' ? 'on' : ''}" aria-label="Não preciso: ${esc(PARTES[k])}">👎</button></span>`;
const bloco = (k, titulo, corpo, extra = '') => `<section class="iv-card"><header><h3>${titulo}</h3>${voto(k)}</header><div class="iv-corpo">${extra}${corpo}</div></section>`;
const meus = () => V.movs.filter(m => X.S.scope === 'casa' || m.d === V.eu);
const soma = (l, f) => l.reduce((s, x) => s + f(x), 0);
const mes2 = m => String(m).padStart(2, '0');

/** Posição por ativo até o mês pedido: quantidade, preço médio, aplicado, valor atual. */
export function posicoes(movs, ate = '9999') {
  const o = {};
  for (const m of [...movs].sort((a, b) => a.data.localeCompare(b.data))) {
    if (m.data.slice(0, 7) > ate) continue;
    const p = o[m.a] ||= { id: m.a, q: 0, custo: 0 };
    if (m.op === 'C') { p.q += m.q; p.custo += m.q * m.p; } else { const f = p.q ? Math.min(1, m.q / p.q) : 0; p.custo *= 1 - f; p.q *= 1 - f; }
  }
  return Object.values(o).filter(p => p.q > 1e-9).map(p => { const a = at(p.id), atual = p.q * a.preco; return { ...p, a, pm: p.custo / p.q, atual, lucro: atual - p.custo }; }).sort((x, y) => y.atual - x.atual);
}
// exemplo: o ganho de cada ativo aparece aos poucos, do primeiro aporte até dezembro
const evolucao = () => MESES.map((n, i) => {
  const ps = posicoes(meus(), `2026-${mes2(i + 1)}`);
  return { n, custo: soma(ps, p => p.custo), ganho: soma(ps, p => { const m0 = +meus().find(m => m.a === p.id).data.slice(5, 7); return p.lucro * (m0 >= 12 ? 1 : (i + 1 - m0) / (12 - m0)); }) };
});
const proventos = () => PROV.map(([a, m, v, t]) => { const p = posicoes(meus(), `2026-${mes2(m)}`).find(x => x.id === a); return { a, m, t, v: p ? p.q * v : 0 }; }).filter(p => p.v > 0);

// ------------------------------------------------------------ gráficos (SVG simples, com valor ao tocar)
const eixoMax = v => { const b = 10 ** Math.floor(Math.log10(Math.max(v, 1))); return [1, 2, 2.5, 5, 10].map(k => k * b).find(k => k >= v); };
const curto = v => X.oculto() ? '•••' : v >= 1000 ? fm(v / 1000, v % 1000 ? 1 : 0) + ' mil' : fm(v, 0);
function barras(dados, partes) {
  const W = 330, H = 170, e = 44, b = 20, w = (W - e) / dados.length;
  const mx = eixoMax(Math.max(...dados.map(d => soma(partes, p => Math.max(0, p.f(d))))));
  const y = v => 6 + (H - b - 6) * (1 - v / mx);
  const grade = [0, .5, 1].map(k => `<line x1="${e}" x2="${W}" y1="${y(mx * k)}" y2="${y(mx * k)}" class="gd"/><text x="${e - 5}" y="${y(mx * k) + 3}" text-anchor="end">${curto(mx * k)}</text>`).join('');
  const cols = dados.map((d, i) => {
    let base = 0;
    const segs = partes.map(p => { const v = Math.max(0, p.f(d)); if (!v) return ''; const y1 = y(base + v), h = Math.max(.6, y(base) - y1 - (base ? 1.5 : 0)); base += v; return `<rect x="${e + i * w + w * .2}" y="${y1}" width="${w * .6}" height="${h}" rx="2" fill="${p.c}"/>`; }).join('');
    return `<g data-dica="${esc(`${d.n}: ${partes.map(p => `${p.t} ${R(p.f(d))}`).join(' · ')}`)}"><rect x="${e + i * w}" y="0" width="${w}" height="${H}" fill="transparent"/>${segs}<text x="${e + i * w + w / 2}" y="${H - 5}" text-anchor="middle">${d.n}</text></g>`;
  }).join('');
  return `<svg class="iv-gr" viewBox="0 0 ${W} ${H}" role="img">${grade}${cols}</svg><p class="iv-dica">Toque numa barra para ver o valor</p>`;
}
function linhas(series, rot, suf = '') {
  const W = 330, H = 170, e = 44, b = 20, all = series.flatMap(s => s.v), mn = Math.min(...all), mx = Math.max(...all);
  const y = v => 8 + (H - b - 14) * (1 - (v - mn) / (mx - mn || 1)), x = i => e + 8 + i * (W - e - 20) / (rot.length - 1);
  const rotulo = v => mx >= 10000 ? curto(v) : fm(v, mx < 2 ? 3 : 1) + suf;
  const grade = [0, .5, 1].map(k => { const v = mn + (mx - mn) * k; return `<line x1="${e}" x2="${W}" y1="${y(v)}" y2="${y(v)}" class="gd"/><text x="${e - 5}" y="${y(v) + 3}" text-anchor="end">${rotulo(v)}</text>`; }).join('');
  const ls = series.map(s => `${s.area ? `<path d="M${x(0)} ${H - b}${s.v.map((v, i) => `L${x(i)} ${y(v)}`).join('')}L${x(rot.length - 1)} ${H - b}Z" fill="${s.c}" opacity=".14"/>` : ''}<polyline points="${s.v.map((v, i) => `${x(i)},${y(v)}`).join(' ')}" fill="none" stroke="${s.c}" stroke-width="2"/>`).join('');
  const toque = rot.map((r, i) => `<g data-dica="${esc(`${r}: ${series.map(s => `${s.t} ${fm(s.v[i], mx < 2 ? 3 : 2)}${suf}`).join(' · ')}`)}"><rect x="${x(i) - 12}" y="0" width="24" height="${H}" fill="transparent"/>${i % 2 ? '' : `<text x="${x(i)}" y="${H - 5}" text-anchor="middle">${r}</text>`}</g>`).join('');
  return `<svg class="iv-gr" viewBox="0 0 ${W} ${H}" role="img">${grade}${ls}${toque}</svg><p class="iv-dica">Toque no gráfico para ver o valor</p>`;
}
const legenda = l => `<div class="iv-leg">${l.map(([t, c]) => `<span><i style="background:${c}"></i>${t}</span>`).join('')}</div>`;
function rosca(fatias) {
  const t = soma(fatias, f => f.v) || 1, C = 2 * Math.PI * 42; let a = 0;
  const arcos = fatias.map(f => { const p = f.v / t * C, s = `<circle data-dica="${esc(`${f.t}: ${R(f.v)}`)}" cx="60" cy="60" r="42" stroke="${f.c}" stroke-width="20" stroke-dasharray="${Math.max(.5, p - 2)} ${C}" stroke-dashoffset="${-a}" transform="rotate(-90 60 60)"/>`; a += p; return s; }).join('');
  return `<div class="iv-rosca"><svg viewBox="0 0 120 120" role="img">${arcos}</svg><ul>${fatias.map(f => `<li><i style="background:${f.c}"></i><span>${f.t}</span><b>${fm(f.v / t * 100, 1)}%</b></li>`).join('')}</ul></div>`;
}
const serieAtivo = a => {
  let s = [...a.id].reduce((x, c) => x + c.charCodeAt(0), 7); const rnd = () => (s = s * 16807 % 2147483647) / 2147483647, ini = a.preco / (1 + a.r[2] / 100), osc = ['fixa', 'tesouro'].includes(a.tipo) ? 0 : a.preco * .12;
  return MESES.map((_, i) => i === 11 ? a.preco : ini + (a.preco - ini) * i / 11 + (rnd() - .5) * osc);
};

// ------------------------------------------------------------ telas
const porTipo = ps => Object.entries(TIPOS).map(([k, [t, c]]) => { const l = ps.filter(p => p.a.tipo === k); return { k, t, c, ps: l, v: soma(l, p => p.atual) }; }).filter(g => g.v > 0).sort((a, b) => b.v - a.v);
const linhaAtivo = (a, dir) => `<li data-iv="ativo" data-v="${a.id}"><span class="iv-logo" style="--c:${TIPOS[a.tipo][1]}">${a.id.slice(0, 2)}</span><span class="iv-nm"><b>${a.id}</b><small>${esc(a.nome)}</small></span><span class="iv-vl">${dir}</span></li>`;
const busca = () => { const q = V.busca.toLowerCase(); return ATIVOS.filter(a => (a.id + ' ' + a.nome).toLowerCase().includes(q) && (V.tipo === 'todos' || a.tipo === V.tipo)).map(a => linhaAtivo(a, `<b>R$ ${fm(a.preco, a.preco < 2 ? 3 : 2)}</b>${pct(a.dia)}`)).join('') || '<li>Nenhum ativo encontrado.</li>'; };
const avaliacao = () => {
  const n = s => Object.keys(PARTES).filter(k => V.votos[k] === s).map(k => PARTES[k]).join(', ') || '—', f = Object.keys(PARTES).filter(k => !V.votos[k]).map(k => PARTES[k]);
  return `<section class="iv-card"><header><h3>Sua avaliação</h3></header><div class="iv-corpo"><p><b>👍 Quero:</b> ${n('sim')}</p><p><b>👎 Não preciso:</b> ${n('nao')}</p><p class="iv-dica">${f.length ? `Falta avaliar ${f.length}: ${f.join(', ')}.` : 'Tudo avaliado.'}</p></div></section>`;
};
const mini = (t, v) => `<div class="iv-mini"><h4>${t}</h4><b>${v}</b></div>`;
const T = {
  resumo() {
    const ps = posicoes(meus()), tot = soma(ps, p => p.atual), custo = soma(ps, p => p.custo), prov = soma(proventos(), p => p.v), luc = tot - custo;
    return `<div class="iv-cab"><div class="iv-cabl"><small>Patrimônio total</small>${voto('patrimonio')}</div><strong>${R(tot)}</strong><div>${pct(custo ? luc / custo * 100 : 0)} <small>desde o início</small></div>
      <div class="iv-kpis"><div><small>Valor aplicado</small><b>${R(custo)}</b></div><div><small>Lucro</small><b>${R(luc)}</b></div><div><small>Proventos em 2026</small><b>${R(prov)}</b></div><div><small>Lucro + proventos</small><b>${R(luc + prov)}</b></div></div></div>
    ${bloco('evolucao', 'Evolução do patrimônio', barras(evolucao(), [{ t: 'aplicado', c: '#009974', f: d => d.custo + Math.min(0, d.ganho) }, { t: 'ganho', c: '#b07a1e', f: d => d.ganho }]), legenda([['Valor aplicado', '#009974'], ['Ganho', '#b07a1e']]))}
    ${bloco('divisao', 'Divisão da carteira', rosca(porTipo(ps)))}
    ${bloco('rentab', 'Rentabilidade x CDI', linhas([{ t: 'Carteira', c: '#009974', v: [0, .8, 1.9, 2.4, 3.8, 4.5, 5.9, 6.4, 6.1, 7.7, 8.9, 9.8] }, { t: 'CDI', c: '#b07a1e', v: [.9, 1.8, 2.7, 3.6, 4.6, 5.5, 6.5, 7.4, 8.4, 9.4, 10.3, 11.3] }, { t: 'IBOV', c: '#3b6fc4', v: [1.5, -.6, 2.2, 3.9, 2.8, 5.1, 6.8, 4.4, 5.6, 8.2, 7.1, 8.6] }], MESES, '%'), legenda([['Carteira', '#009974'], ['CDI', '#b07a1e'], ['IBOV', '#3b6fc4']]))}
    ${avaliacao()}`;
  },
  carteira() {
    const ps = posicoes(meus()), tot = soma(ps, p => p.atual);
    const grupos = porTipo(ps).map(g => `<details class="iv-grupo" ${V.fechados.has(g.k) ? '' : 'open'} data-g="${g.k}"><summary><i style="background:${g.c}"></i><span>${g.t}<small>${g.ps.length} ativo${g.ps.length > 1 ? 's' : ''} · ${fm(g.v / tot * 100, 1)}%</small></span><b>${R(g.v)}</b></summary><ul class="iv-lista">${g.ps.map(p => linhaAtivo(p.a, `<b>${R(p.atual)}</b>${pct(p.lucro / p.custo * 100)}`)).join('')}</ul></details>`).join('');
    const movs = [...meus()].sort((a, b) => b.data.localeCompare(a.data) || b.i - a.i).map(m => `<li data-iv="ativo" data-v="${m.a}"><span class="iv-op ${m.op}">${m.op === 'C' ? 'Aporte' : 'Resgate'}</span><span class="iv-nm"><b>${m.a}</b><small>${m.data.slice(8)}/${m.data.slice(5, 7)}/${m.data.slice(2, 4)} · ${esc(X.S.members[m.d]?.name || '')}</small></span><span class="iv-vl"><b>${R(m.q * m.p)}</b></span></li>`).join('');
    return bloco('carteira', 'Minha carteira', grupos) + bloco('lanc', 'Aportes e resgates', `<ul class="iv-lista">${movs}</ul>`);
  },
  mercado() {
    const n = s => parseFloat(String(s || '0').replace(',', '.'));
    const rk = (t, g, txt) => `<div class="iv-rank"><h4>${t}</h4><ul class="iv-lista">${ATIVOS.filter(a => g(a) > 0).sort((a, b) => g(b) - g(a)).slice(0, 3).map(a => linhaAtivo(a, `<b>${txt(a)}</b>`)).join('')}</ul></div>`;
    return `<div class="iv-hero"><div class="iv-cabl"><p>Pesquise pelo ativo</p>${voto('busca')}</div><input id="iv-q" type="search" placeholder="Nome ou código" value="${esc(V.busca)}" aria-label="Pesquisar ativo"></div>
    <div class="iv-fita"><span>IBOV ${pct(1.36)}</span><span>IFIX ${pct(.41)}</span><span>Dólar ${pct(-.22)}</span><span>CDI ${pct(.05)}</span></div>
    <div class="iv-pills">${[['todos', 'Todos'], ...Object.entries(TIPOS).map(([k, v]) => [k, v[0]])].map(([k, t]) => `<button data-iv="tipo" data-v="${k}" class="${V.tipo === k ? 'on' : ''}">${t}</button>`).join('')}</div>
    <section class="iv-card"><ul class="iv-lista iv-corpo" id="iv-res">${busca()}</ul></section>
    ${bloco('ranking', 'Rankings', `<div class="iv-ranks">${rk('Maiores Dividend Yield', a => n(a.ind.DY), a => a.ind.DY)}${rk('Maiores altas do dia', a => a.dia, a => fm(a.dia) + '%')}${rk('Maiores altas em 1 ano', a => a.r[2], a => fm(a.r[2]) + '%')}</div>`)}`;
  },
  proventos() {
    const pr = proventos(), tot = soma(pr, p => p.v), por = MESES.map((n, i) => ({ n, v: soma(pr.filter(p => p.m === i + 1), p => p.v) }));
    return `<div class="iv-duo topo">${mini('Recebido em 2026', R(tot))}${mini('Média por mês', R(tot / 12))}</div>
    ${bloco('prov', 'Proventos por mês', barras(por, [{ t: 'recebido', c: '#009974', f: d => d.v }]))}
    ${bloco('provlista', 'Agenda de proventos', `<ul class="iv-lista">${[...pr].sort((a, b) => b.m - a.m).map(p => linhaAtivo(at(p.a), `<b>${R(p.v)}</b><small>${p.t} · 15/${mes2(p.m)}</small>`)).join('') || '<li>Nenhum provento.</li>'}</ul>`)}`;
  },
  metas() {
    const ps = posicoes(meus()), tot = soma(ps, p => p.atual), val = k => soma(ps.filter(p => p.a.tipo === k), p => p.atual);
    const metas = METAS.map(m => { const v = soma(m.tipos, val), f = Math.max(0, m.alvo - v), p = Math.min(100, v / m.alvo * 100); return `<div class="iv-meta"><div><b>${m.nome}</b><span>${fm(p, 0)}%</span></div><div class="iv-barra"><i style="width:${p}%"></i></div><small>${R(v)} de ${R(m.alvo)} · ${f ? `guardando ${R(m.mes)}/mês, faltam ${Math.ceil(f / m.mes)} meses` : 'meta batida'}</small></div>`; }).join('');
    const linhasIdeal = Object.entries(IDEAL).map(([k, i]) => { const d = i / 100 * tot - val(k); return `<tr><td><i style="background:${TIPOS[k][1]}"></i>${TIPOS[k][0]}</td><td>${fm(tot ? val(k) / tot * 100 : 0, 0)}%</td><td>${i}%</td><td>${d > 0 ? 'falta' : 'sobra'} ${R(Math.abs(d))}</td></tr>`; }).join('');
    return `<div class="iv-esp"></div>${bloco('metas', 'Metas', metas)}${bloco('ideal', 'Divisão desejada', `<table class="iv-tab"><tr><th>Tipo</th><th>Hoje</th><th>Meta</th><th>Diferença</th></tr>${linhasIdeal}</table><p class="iv-dica">Os percentuais são só exemplo: quem define é você.</p>`)}`;
  },
  ativo() {
    const a = at(V.ativo), pos = posicoes(meus()), p = pos.find(x => x.id === a.id), outros = ATIVOS.filter(o => o.tipo === a.tipo), casas = a.preco < 2 ? 3 : 2;
    const corpo = {
      cotacao: () => `<div class="iv-duo">${mini('Cotação', `R$ ${fm(a.preco, casas)} ${pct(a.dia)}`)}${mini('Variação (12m)', pct(a.r[2]))}${Object.entries(a.ind).slice(0, 2).map(([k, v]) => mini(k, v)).join('')}</div>
        ${bloco('ficha', `Cotação ${a.id}`, linhas([{ t: 'R$', c: '#009974', v: serieAtivo(a), area: 1 }], MESES))}
        <section class="iv-card"><header><h3>Rentabilidade</h3></header><div class="iv-corpo iv-tres">${['1 mês', '3 meses', '1 ano'].map((t, i) => `<div><small>${t}</small>${pct(a.r[i])}</div>`).join('')}</div></section>
        ${p ? `<section class="iv-card"><header><h3>Minha posição</h3></header><div class="iv-corpo"><table class="iv-tab"><tr><td>Quantidade</td><td>${X.oculto() ? '•••' : fm(p.q, p.q < 1 ? 4 : 0)}</td></tr><tr><td>Preço médio</td><td>R$ ${fm(p.pm, casas)}</td></tr><tr><td>Valor aplicado</td><td>${R(p.custo)}</td></tr><tr><td>Valor atual</td><td>${R(p.atual)}</td></tr><tr><td>Lucro</td><td>${R(p.lucro)} ${pct(p.lucro / p.custo * 100)}</td></tr></table></div></section>` : ''}`,
      indicadores: () => `<div class="iv-duo">${Object.entries(a.ind).map(([k, v]) => mini(k, v)).join('')}${mini('Setor', a.setor)}${mini('Tipo', TIPOS[a.tipo][0])}</div>`,
      checklist: () => bloco('checklist', 'Checklist', `<ul class="iv-check">${[['Rentabilidade positiva em 1 ano', a.r[2] > 0], ['Subiu nos últimos 3 meses', a.r[1] > 0], ['Paga proventos', !!a.ind.DY], ['É menos de 20% da carteira', !p || p.atual / soma(pos, x => x.atual) < .2]].map(([t, ok]) => `<li class="${ok ? 'ok' : ''}"><b>${ok ? '✓' : '✕'}</b>${t}</li>`).join('')}</ul><p class="iv-dica">É só conferência de números, não recomendação.</p>`),
      dividendos: () => { const l = proventos().filter(x => x.a === a.id).reverse(); return bloco('provlista', 'Proventos recebidos', l.length ? `<table class="iv-tab"><tr><th>Data</th><th>Tipo</th><th>Valor</th></tr>${l.map(x => `<tr><td>15/${mes2(x.m)}/26</td><td>${x.t}</td><td>${R(x.v)}</td></tr>`).join('')}</table>` : '<p>Você não recebeu proventos deste ativo.</p>'); },
      comparar: () => bloco('comparar', 'Comparar', `<div class="iv-rola"><table class="iv-tab"><tr><th></th>${outros.map(o => `<th>${o.id}</th>`).join('')}</tr>${Object.keys(a.ind).map(k => `<tr><td>${k}</td>${outros.map(o => `<td>${o.ind[k] || '—'}</td>`).join('')}</tr>`).join('')}<tr><td>1 ano</td>${outros.map(o => `<td>${pct(o.r[2], 1)}</td>`).join('')}</tr></table></div>`),
    };
    return `<div class="iv-topo"><button data-iv="voltar" aria-label="Voltar">‹</button><span class="iv-logo g" style="--c:${TIPOS[a.tipo][1]}">${a.id.slice(0, 2)}</span><div><strong>${a.id}</strong><small>${esc(a.nome)}</small></div><button data-iv="novo" data-v="${a.id}" class="iv-ouro">+ Aporte</button></div>
    <div class="iv-abas">${[['cotacao', 'Cotação'], ['indicadores', 'Indicadores'], ['checklist', 'Checklist'], ['dividendos', 'Dividendos'], ['comparar', 'Comparar']].map(([k, t]) => `<button data-iv="aba" data-v="${k}" class="${V.aba === k ? 'on' : ''}">${t}</button>`).join('')}</div>${corpo[V.aba]()}`;
  },
};

// ------------------------------------------------------------ moldura
function desenha() {
  document.querySelector('#iv-view').innerHTML = `<p class="iv-aviso">PRÉVIA · valores de exemplo, não são o dinheiro de vocês</p>${T[V.tela]()}`;
  document.querySelectorAll('#iv-tabs button').forEach(b => b.classList.toggle('on', b.dataset.v === (V.tela === 'ativo' ? V.origem : V.tela)));
  document.querySelectorAll('.iv-seg button').forEach(b => b.classList.toggle('on', b.dataset.v === X.S.scope));
}
const numero = s => { s = String(s).trim(); return s.includes(',') ? +s.replace(/\./g, '').replace(',', '.') : +s; };
function formulario(id = '') {
  const m = document.querySelector('#iv-modal'); m.classList.remove('hidden');
  m.innerHTML = `<form class="iv-folha"><h2>Novo lançamento</h2><div class="iv-pills"><label><input type="radio" name="op" value="C" checked> Aporte</label><label><input type="radio" name="op" value="V"> Resgate</label></div>
    <label>Ativo<select name="a">${ATIVOS.map(a => `<option ${a.id === id ? 'selected' : ''} value="${a.id}">${a.id} · ${esc(a.nome)}</option>`).join('')}</select></label>
    <div class="iv-duo"><label>Quantidade<input name="q" inputmode="decimal" required placeholder="10"></label><label>Preço (R$)<input name="p" inputmode="decimal" required></label></div>
    <div class="iv-duo"><label>Data<input name="data" type="date" value="${X.hoje()}" max="${X.hoje()}" required></label><label>De quem<select name="d">${X.S.members.map((x, i) => `<option value="${i}" ${i === V.eu ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label></div>
    <p class="iv-dica" id="iv-total"></p><div class="iv-duo"><button type="button" data-iv="fechar">Cancelar</button><button class="iv-ouro">Salvar</button></div></form>`;
  const f = m.firstElementChild;
  const total = () => { const t = numero(f.q.value) * numero(f.p.value); m.querySelector('#iv-total').textContent = t > 0 ? `Total: ${R(t)}` : 'O preço já vem com a cotação; pode mudar.'; };
  const preco = () => { const a = at(f.a.value); f.p.value = fm(a.preco, a.preco < 2 ? 3 : 2); total(); };
  f.a.addEventListener('change', preco); f.addEventListener('input', total); preco();
  f.addEventListener('submit', e => {
    e.preventDefault(); const q = numero(f.q.value), p = numero(f.p.value), d = +f.d.value, op = f.op.value;
    if (!(q > 0 && p > 0)) return X.toast('Confira a quantidade e o preço');
    const tem = posicoes(V.movs.filter(x => x.d === d)).find(x => x.id === f.a.value)?.q || 0;
    if (op === 'V' && q > tem + 1e-9) return X.toast(`${X.S.members[d].name} só tem ${fm(tem, tem < 1 ? 4 : 0)} de ${f.a.value}`);
    V.movs.push({ i: V.movs.length, a: f.a.value, data: f.data.value, op, q, p, d }); fechar(); desenha(); X.toast('Lançado (só na prévia)');
  });
}
const fechar = () => { const m = document.querySelector('#iv-modal'); m.classList.add('hidden'); m.innerHTML = ''; };
function clique(e) {
  if (!document.body.classList.contains('iv')) return;
  if (e.target.id === 'iv-modal') return fechar();
  const g = e.target.closest('[data-dica]');
  if (g) { const c = g.closest('.iv-corpo'), d = c.querySelector('.iv-dica') || c.appendChild(document.createElement('p')); d.textContent = g.dataset.dica; d.className = 'iv-dica viva'; return; }
  const s = e.target.closest('summary'); if (s) { const k = s.parentElement.dataset.g; V.fechados.has(k) ? V.fechados.delete(k) : V.fechados.add(k); return; }
  const b = e.target.closest('[data-iv]'); if (!b) return;
  const v = b.dataset.v, topo = () => { desenha(); scrollTo(0, 0); };
  switch (b.dataset.iv) {
    case 'sair': document.body.className = ''; X.sair(); break;
    case 'tela': V.tela = v; topo(); break;
    case 'ativo': if (V.tela !== 'ativo') V.origem = V.tela; V.tela = 'ativo'; V.ativo = v; V.aba = 'cotacao'; topo(); break;
    case 'voltar': V.tela = V.origem; topo(); break;
    case 'aba': V.aba = v; desenha(); break;
    case 'tipo': V.tipo = v; desenha(); break;
    case 'escopo': X.S.scope = v; desenha(); break;
    case 'olho': X.alternarOlho(); desenha(); break;
    case 'novo': formulario(v || ''); break;
    case 'fechar': fechar(); break;
    case 'voto': { const k = b.dataset.k; V.votos[k] = V.votos[k] === v ? '' : v; localStorage.setItem('invest-votos', JSON.stringify(V.votos)); desenha(); break; }
  }
}
/** Abre a interface de investimentos. ctx: { S, eu, oculto, alternarOlho, sair, toast, hoje, modulos } */
export function abrirInvest(ctx) {
  X = ctx;
  V ||= { tela: 'resumo', origem: 'mercado', ativo: 'BNCO4', aba: 'cotacao', tipo: 'todos', busca: '', movs: [...EX], fechados: new Set(), votos: JSON.parse(localStorage.getItem('invest-votos') || '{}'), eu: Math.max(0, ctx.eu) };
  document.body.className = 'iv';
  document.body.innerHTML = `<header class="iv-top">${ctx.modulos}<div class="iv-ac"><button data-iv="olho" class="iv-olho" aria-label="Esconder ou mostrar valores">${svg('<path d="M2 12s3.600-7 10-7 10 7 10 7-3.600 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>')}</button><div class="iv-seg"><button data-iv="escopo" data-v="minhas">Minhas</button><button data-iv="escopo" data-v="casa">Da casa</button></div></div></header>
  <main id="iv-view"></main><button class="iv-fab" data-iv="novo" aria-label="Novo lançamento">${svg('<path d="M12 5v14M5 12h14"/>')}</button>
  <nav id="iv-tabs">${TABS.map(([k, t]) => `<button data-iv="tela" data-v="${k}">${svg(IC[k])}${t}</button>`).join('')}</nav><div id="iv-modal" class="hidden"></div><div id="toast" class="toast"></div>`;
  if (!ligado) {
    ligado = true; document.addEventListener('click', clique);
    document.addEventListener('input', e => { if (e.target.id === 'iv-q') { V.busca = e.target.value; document.querySelector('#iv-res').innerHTML = busca(); } });
  }
  desenha(); scrollTo(0, 0);
}
