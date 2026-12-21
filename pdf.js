// Monta um PDF de tabela (A4 deitado) direto no aparelho, sem depender da impressão do navegador
// (no iPhone, com o app aberto pela tela de início, a impressão não abre).
const LARG = [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584];
const ESPECIAIS = { '−': 0x96, '–': 0x96, '—': 0x97, '•': 0x95, '…': 0x85, '“': 0x93, '”': 0x94, '‘': 0x91, '’': 0x92, '€': 0x80 };
/** Texto → códigos que a fonte do PDF conhece; ícones e setas somem. */
export function codigos(s) {
  return [...String(s).normalize('NFC').replace(/\s+/g, ' ')].map(c => ESPECIAIS[c] ?? c.charCodeAt(0)).filter((v, i, a) => v >= 32 && v <= 255 && !(v > 126 && v < 161 && !Object.values(ESPECIAIS).includes(v)));
}
const largCod = c => { if (c < 127) return LARG[c - 32]; if (c === 0x95) return 350; if (c === 0x96) return 556; if (c === 0x97 || c === 0x85) return 1000;
  const b = String.fromCharCode(c).normalize('NFD').charCodeAt(0); return b < 127 ? LARG[b - 32] : 584; };
export const largura = (s, tam, negrito) => codigos(s).reduce((a, c) => a + largCod(c), 0) * tam / 1000 * (negrito && /[a-z]/i.test(s) ? 1.07 : 1);
const cabe = (s, max, tam, neg) => { s = String(s).trim(); if (largura(s, tam, neg) <= max) return s; while (s && largura(s + '…', tam, neg) > max) s = s.slice(0, -1); return s.trim() + '…'; };
const quebra = (s, max, tam) => { const ls = []; let l = ''; for (const p of String(s).trim().split(/\s+/)) { const t = l ? l + ' ' + p : p; if (l && largura(t, tam) > max) { ls.push(l); l = p; } else l = t; } if (l) ls.push(l); return ls; };

/**
 * cab: [textos]; linhas: [{ cels: [{ t, cor }], fundo, negrito, recuo, cor, tam, antes, risco }]
 * cores: [r, g, b] de 0 a 1. Devolve os bytes do arquivo.
 */
export function tabelaPDF({ titulo, sub, cab, linhas, nota }) {
  const W = 842, H = 595, M = 28, AL = 13, util = W - 2 * M, n = cab.length - 1;
  const rot = Math.max(212, util - n * 62), col = (util - rot) / n;
  const f = v => +v.toFixed(2), rgb = c => c.map(f).join(' ');
  const hex = s => codigos(s).map(c => c.toString(16).padStart(2, '0')).join('');
  const pags = []; let o, y;
  const texto = (s, x, yy, tam, neg, cor = [0, 0, 0]) => { if (s) o.push(`BT /${neg ? 'F2' : 'F1'} ${tam} Tf ${rgb(cor)} rg ${f(x)} ${f(yy)} Td <${hex(s)}> Tj ET`); };
  const ret = (x, yy, w, h, cor) => o.push(`${rgb(cor)} rg ${f(x)} ${f(yy)} ${f(w)} ${f(h)} re f`);
  const linha = l => {
    const tam = l.tam || 7.5, h = AL;
    y -= h;
    if (l.fundo) ret(M, y, util, h, l.fundo);
    ret(M, y, util, .4, [.8, .8, .8]);
    if (l.risco) ret(M, y + h - .5, util, 1, l.risco);
    const base = y + (h - tam) / 2 + 1.2;
    l.cels.forEach((c, i) => {
      const cor = c.cor || l.cor || [0, 0, 0], neg = l.negrito || (i === n);
      if (!i) { const x = M + 4 + (l.recuo || 0); texto(cabe(c.t, rot - 6 - (l.recuo || 0), tam, neg), x, base, tam, neg, cor); }
      else { const s = cabe(c.t, col - 3, tam, neg); texto(s, M + rot + col * i - 3 - largura(s, tam, neg), base, tam, neg, cor); }
    });
  };
  const nova = () => { o = []; pags.push(o); y = H - M;
    if (pags.length === 1) { texto(titulo, M, y - 12, 14, true); texto(sub, M, y - 26, 9, false, [.3, .3, .3]); y -= 34; }
    linha({ cels: cab.map(t => ({ t })), negrito: true, cor: [.2, .2, .2] }); };
  nova();
  linhas.forEach((l, i) => {
    // título de grupo não fica sozinho no pé da página
    const precisa = (l.antes || 0) + AL * (l.fundo && linhas[i + 1] ? 2 : 1);
    if (y - precisa < M + 12) nova(); else y -= l.antes || 0;
    linha(l);
  });
  if (nota) { const ls = quebra(nota, util, 7); if (y - 8 - ls.length * 9 < M + 12) { o = []; pags.push(o); y = H - M; } y -= 8;
    for (const s of ls) { y -= 9; texto(s, M, y, 7, false, [.35, .35, .35]); } }
  pags.forEach((p, i) => { o = p; const s = `${i + 1} de ${pags.length}`; texto(s, W - M - largura(s, 7), M - 8, 7, false, [.4, .4, .4]); });

  const objs = ['<< /Type /Catalog /Pages 2 0 R >>', `<< /Type /Pages /Kids [${pags.map((_, i) => `${6 + i * 2} 0 R`).join(' ')}] /Count ${pags.length} >>`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>',
    `<< /Title <${hex(titulo)}> >>`];
  pags.forEach((p, i) => { const s = p.join('\n');
    objs.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${7 + i * 2} 0 R >>`, `<< /Length ${s.length} >>\nstream\n${s}\nendstream`); });
  let out = '%PDF-1.4\n'; const pos = [];
  objs.forEach((b, i) => { pos.push(out.length); out += `${i + 1} 0 obj\n${b}\nendobj\n`; });
  const x = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${pos.map(p => String(p).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size ${objs.length + 1} /Root 1 0 R /Info 5 0 R >>\nstartxref\n${x}\n%%EOF`;
  return Uint8Array.from(out, c => c.charCodeAt(0));   // só há caracteres simples: posição em texto = posição em bytes
}
