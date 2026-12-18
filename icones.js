// Ícones dos lançamentos e das contas.
// 1) Lojas e bancos conhecidos aparecem com o logo da marca (buscado pelo domínio do site).
// 2) O resto aparece com um desenho da categoria, numa cor por grupo.
// Se o logo não carregar (sem internet, por exemplo), fica o desenho da categoria.

// ---------------------------------------------------------------- desenhos (linha, 24x24)
const D = {
  carrinho: '<circle cx="9" cy="20" r="1.4"/><circle cx="17" cy="20" r="1.4"/><path d="M3 4h2l2.4 11h10.2l2-8H6.2"/>',
  pao: '<path d="M5 11a7 5 0 0 1 14 0v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2z"/><path d="M9.5 9v3M12 8v4M14.5 9v3"/>',
  carne: '<path d="M14.5 4.5a6 6 0 0 1 3 10.5l-5 4a4 4 0 0 1-6-5l3-6a6 6 0 0 1 5-3.5z"/><circle cx="14" cy="10" r="1.6"/>',
  folha: '<path d="M5 19C5 10 11 5 20 5c0 9-5 15-14 15z"/><path d="m5 19 8-8"/>',
  talher: '<path d="M7 3v18M5 3v5a2 2 0 0 0 4 0V3M17 21V3c-2 1-3 4-3 7h3"/>',
  moto: '<circle cx="6" cy="17" r="2.5"/><circle cx="18" cy="17" r="2.5"/><path d="M8.5 17h7M14 6h2.5l2.5 11M4 12h7l2.5 5"/>',
  cafe: '<path d="M4 9h12v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z"/><path d="M16 10h1.5a2.5 2.5 0 0 1 0 5H16M8 3v3M12 3v3"/>',
  taca: '<path d="M7 3h10l-1 6a4 4 0 0 1-8 0zM12 13v8M8 21h8"/>',
  casa: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V20a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V9.5"/>',
  predio: '<rect x="5" y="3" width="14" height="18" rx="1"/><path d="M9 7h1M14 7h1M9 11h1M14 11h1M9 15h1M14 15h1M11 21v-3h2v3"/>',
  raio: '<path d="M13 2 5 14h6l-1 8 8-12h-6z"/>',
  gota: '<path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z"/>',
  chama: '<path d="M12 3c1 4 5 6 5 11a5 5 0 0 1-10 0c0-2.5 1.5-4 2.5-5 .5 2 1.5 3 2.5 3-1-3 0-6 0-9z"/>',
  wifi: '<path d="M2.5 9a14 14 0 0 1 19 0M5.5 12.5a9.5 9.5 0 0 1 13 0M8.5 16a5 5 0 0 1 7 0"/><circle cx="12" cy="19.5" r=".8"/>',
  celular: '<rect x="7" y="2.5" width="10" height="19" rx="2"/><path d="M11 18.5h2"/>',
  recibo: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6M9 16h3"/>',
  chave: '<path d="M15 4a5 5 0 0 0-4.6 6.9L4 17.3V20h2.7l6.4-6.4A5 5 0 0 0 20 9l-3 1-2-2 1-3z"/>',
  spray: '<path d="M8 9h7v11a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1zM10 9V6h3v3M13 6h3l2-2M16 8h3"/>',
  sofa: '<path d="M4 11V8a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v3"/><path d="M3 12a2 2 0 0 1 4 0v2h10v-2a2 2 0 0 1 4 0v5H3zM5 17v2M19 17v2"/>',
  tv: '<rect x="3" y="5" width="18" height="12" rx="2"/><path d="M8 21h8M12 17v4"/>',
  carro: '<path d="M3 13l2-6h14l2 6v5h-3v-2H6v2H3z"/><path d="M3 13h18"/>',
  bomba: '<path d="M5 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16M4 21h12M5 10h10M15 8l3 2v7a1.5 1.5 0 0 0 3 0V8l-3-3"/>',
  placaP: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M10 16V8h3a2.5 2.5 0 0 1 0 5h-3"/>',
  escudo: '<path d="M12 3 5 6v5c0 5 3 8.5 7 10 4-1.5 7-5 7-10V6z"/>',
  coracao: '<path d="M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.5-7 10-7 10z"/>',
  cruz: '<path d="M9.5 3.5h5v6h6v5h-6v6h-5v-6h-6v-5h6z"/>',
  pilula: '<path d="M10.5 3.5a5 5 0 0 1 7 7l-7 7a5 5 0 0 1-7-7z"/><path d="m7 7 7 7"/>',
  dente: '<path d="M7 4c-2 0-3 2-3 4 0 3 1.5 4 2 7s1 6 2.5 6S10 16 12 16s2 5 3.5 5S17 18 18 15s2-4 2-7c0-2-1-4-3-4-2 0-3 1-5 1S9 4 7 4z"/>',
  haltere: '<path d="M6 7v10M3 9v6M18 7v10M21 9v6M6 12h12"/>',
  tesoura: '<circle cx="6" cy="7" r="2.5"/><circle cx="6" cy="17" r="2.5"/><path d="M8 8.5 20 18M8 15.5 20 6"/>',
  capelo: '<path d="M2 9l10-5 10 5-10 5z"/><path d="M6 11v5c3 2 9 2 12 0v-5M22 9v6"/>',
  rosto: '<circle cx="12" cy="12" r="9"/><path d="M9 14.5a4 4 0 0 0 6 0M9 9.5h.01M15 9.5h.01"/>',
  pata: '<circle cx="6.5" cy="10" r="1.7"/><circle cx="10" cy="6" r="1.7"/><circle cx="14" cy="6" r="1.7"/><circle cx="17.5" cy="10" r="1.7"/><path d="M12 11c-3 0-5.5 4-5.5 6.5S9 20 12 19s5.5 1 5.5-1.5S15 11 12 11z"/>',
  sacola: '<path d="M5 8h14l-1 12.5H6z"/><path d="M9 10V7a3 3 0 0 1 6 0v3"/>',
  camiseta: '<path d="M8.5 3 3 6l2 4 2-1v12h10V9l2 1 2-4-5.5-3a3.5 3.5 0 0 1-7 0z"/>',
  notebook: '<rect x="5" y="5" width="14" height="10" rx="1"/><path d="M3 19h18"/>',
  repetir: '<path d="M4 12a8 8 0 0 1 14-5.3L20 9M20 4v5h-5M20 12a8 8 0 0 1-14 5.3L4 15M4 20v-5h5"/>',
  play: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="m10 9 5 3-5 3z"/>',
  ingresso: '<path d="M3 7h18v3a2 2 0 0 0 0 4v3H3v-3a2 2 0 0 0 0-4z"/><path d="M14 8v2M14 12v.5M14 14.5v1.5"/>',
  aviao: '<path d="M21 16v-2l-8-5V4.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V18l-2 1.5V21l3.5-1 3.5 1v-1.5L13 18v-4.5z"/>',
  presente: '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M5 12v9h14v-9M12 8v13M12 8S10 3 7.5 4.5 9 8 12 8zM12 8s2-5 4.5-3.5S15 8 12 8z"/>',
  tijolo: '<path d="M3 6h18v12H3zM3 10h18M3 14h18M9 6v4M15 6v4M6 10v4M12 10v4M18 10v4M9 14v4M15 14v4"/>',
  capacete: '<path d="M3 17h18M5 17a7 7 0 0 1 14 0M10 10.5V6h4v4.5"/>',
  planta: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 10h7V3M10 15h11M15 15v6"/>',
  banco: '<path d="M3 9 12 4l9 5M5 9v9M9.5 9v9M14.5 9v9M19 9v9M3 20h18"/>',
  porcento: '<path d="M19 5 5 19"/><circle cx="7" cy="7" r="2.5"/><circle cx="17" cy="17" r="2.5"/>',
  dinheiro: '<rect x="2.5" y="6" width="19" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6 9.5v.01M18 14.5v.01"/>',
  maleta: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 13h18"/>',
  grafico: '<path d="M3 17l6-6 4 4 8-8M15 7h6v6"/>',
  voltar: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
  setas: '<path d="M4 8h15l-4-4M20 16H5l4 4"/>',
  cartao: '<rect x="2.5" y="5" width="19" height="14" rx="2"/><path d="M2.5 10h19M6 15h4"/>',
  etiqueta: '<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8" r="1.2"/>',
  igreja: '<path d="M12 2v5M9.5 4.5h5M5 21V12l7-5 7 5v9M10 21v-5h4v5M3 21h18"/>',
  carteira: '<path d="M4 7h15a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h12"/><path d="M16 13.5h.01"/>',
};

// cor de cada grupo
const COR = {
  comida: '#f2a93b', casa: '#6aa1f7', contas: '#3cc6db', transp: '#a48cf5', saude: '#f07aa8',
  educ: '#47c998', lazer: '#f57f7f', compras: '#f28c4a', obra: '#d4b157', fin: '#94a3b8', receita: '#4fd27e', pet: '#e8b04a',
};

// categoria padrão → [desenho, grupo]
const CAT = {
  'Mercado': ['carrinho', 'comida'], 'Padaria': ['pao', 'comida'], 'Açougue': ['carne', 'comida'], 'Hortifruti': ['folha', 'comida'],
  'Restaurante': ['talher', 'comida'], 'Delivery': ['moto', 'comida'], 'Lanches e café': ['cafe', 'comida'], 'Bares': ['taca', 'comida'],
  'Alimentação': ['talher', 'comida'],
  'Moradia': ['casa', 'casa'], 'Aluguel': ['predio', 'casa'], 'Condomínio': ['predio', 'casa'], 'IPTU': ['recibo', 'casa'],
  'Energia': ['raio', 'contas'], 'Água': ['gota', 'contas'], 'Gás': ['chama', 'contas'], 'Internet': ['wifi', 'contas'],
  'Celular': ['celular', 'contas'], 'Contas da casa': ['recibo', 'contas'],
  'Manutenção da casa': ['chave', 'casa'], 'Limpeza e higiene': ['spray', 'casa'], 'Diarista': ['spray', 'casa'],
  'Casa e decoração': ['sofa', 'casa'], 'Eletrodomésticos': ['tv', 'casa'], 'Móveis e planejados': ['sofa', 'casa'],
  'Transporte': ['carro', 'transp'], 'Uber e táxi': ['carro', 'transp'], 'Combustível': ['bomba', 'transp'],
  'Estacionamento e pedágio': ['placaP', 'transp'], 'Manutenção do carro': ['chave', 'transp'], 'Seguro do carro': ['escudo', 'transp'],
  'IPVA e licenciamento': ['recibo', 'transp'],
  'Saúde': ['coracao', 'saude'], 'Plano de saúde': ['cruz', 'saude'], 'Farmácia': ['pilula', 'saude'], 'Dentista': ['dente', 'saude'],
  'Academia': ['haltere', 'saude'], 'Beleza e cuidados': ['tesoura', 'saude'],
  'Educação': ['capelo', 'educ'], 'Escola': ['capelo', 'educ'], 'Cursos': ['capelo', 'educ'], 'Filhos': ['rosto', 'educ'], 'Creche e babá': ['rosto', 'educ'],
  'Pets': ['pata', 'pet'],
  'Compras': ['sacola', 'compras'], 'Vestuário': ['camiseta', 'compras'], 'Eletrônicos': ['notebook', 'compras'], 'Presentes': ['presente', 'compras'],
  'Assinaturas': ['repetir', 'lazer'], 'Streaming': ['play', 'lazer'], 'Lazer': ['ingresso', 'lazer'], 'Viagem': ['aviao', 'lazer'],
  'Doações': ['coracao', 'lazer'], 'Dízimos e ofertas': ['igreja', 'lazer'], 'Doações e dízimo': ['coracao', 'lazer'],
  'Material de construção': ['tijolo', 'obra'], 'Mão de obra': ['capacete', 'obra'], 'Projeto e taxas de obra': ['planta', 'obra'],
  'Impostos e taxas': ['recibo', 'fin'], 'Tarifas bancárias': ['banco', 'fin'], 'Juros e multas': ['porcento', 'fin'],
  'Empréstimos e financiamentos': ['dinheiro', 'fin'], 'Seguros': ['escudo', 'fin'], 'Outros': ['etiqueta', 'fin'],
  'Salário': ['dinheiro', 'receita'], 'Adiantamento': ['dinheiro', 'receita'], 'Vale-alimentação': ['talher', 'receita'], 'Vale-transporte': ['carro', 'receita'],
  '13º e férias': ['presente', 'receita'], 'Freelance e extras': ['maleta', 'receita'], 'Aluguel recebido': ['casa', 'receita'],
  'Rendimentos': ['grafico', 'receita'], 'Reembolso': ['voltar', 'receita'], 'Outras receitas': ['dinheiro', 'receita'],
  'Transferência': ['setas', 'fin'], 'Pagamento de fatura': ['cartao', 'fin'], 'Investimentos': ['grafico', 'fin'],
};

// categoria criada pela família: adivinha pelo nome
const PISTAS = [
  [/mercad|super|feira|atacad/i, 'carrinho', 'comida'], [/pad|confeit|doce/i, 'pao', 'comida'], [/restaur|almo[çc]|jantar|comida|aliment|refei/i, 'talher', 'comida'],
  [/caf[eé]|lanche/i, 'cafe', 'comida'], [/bar|cerve|bebida|vinho/i, 'taca', 'comida'], [/delivery|ifood|entrega/i, 'moto', 'comida'],
  [/alugu|condom|apart/i, 'predio', 'casa'], [/casa|lar|morad/i, 'casa', 'casa'], [/luz|energ/i, 'raio', 'contas'], [/[aá]gua/i, 'gota', 'contas'],
  [/g[aá]s/i, 'chama', 'contas'], [/internet|wi-?fi|fibra/i, 'wifi', 'contas'], [/celular|telefon|plano/i, 'celular', 'contas'],
  [/limp|faxin|diarist/i, 'spray', 'casa'], [/m[oó]v|decor/i, 'sofa', 'casa'], [/reparo|conserto|manuten/i, 'chave', 'casa'],
  [/carro|moto|ve[ií]c|uber|t[aá]xi|transp|[oô]nibus|metr[oô]/i, 'carro', 'transp'], [/combust|gasol|etanol|posto|diesel/i, 'bomba', 'transp'],
  [/estacion|ped[aá]gio/i, 'placaP', 'transp'], [/seguro/i, 'escudo', 'fin'],
  [/farm|rem[eé]d/i, 'pilula', 'saude'], [/dent|odonto/i, 'dente', 'saude'], [/m[eé]dic|sa[uú]de|exame|consulta|hospital|terap|psic/i, 'cruz', 'saude'],
  [/academ|gin[aá]s|esporte|crossfit|pilates|treino/i, 'haltere', 'saude'], [/cabel|barb|sal[aã]o|beleza|unha|est[eé]tic|manicure/i, 'tesoura', 'saude'],
  [/escol|faculd|curso|educa|livro|material escolar/i, 'capelo', 'educ'], [/filh|beb[eê]|crian|bab[aá]|creche|fralda/i, 'rosto', 'educ'],
  [/pet|cachorr|gato|vet|ra[çc][aã]o/i, 'pata', 'pet'],
  [/roupa|vestu|cal[çc]ado|t[eê]nis/i, 'camiseta', 'compras'], [/eletr[oô]n|celular|computad|inform/i, 'notebook', 'compras'],
  [/presente|anivers/i, 'presente', 'compras'], [/compra|shopping|loja/i, 'sacola', 'compras'],
  [/assinat/i, 'repetir', 'lazer'], [/stream|netflix|spotify|m[uú]sica|filme/i, 'play', 'lazer'], [/viag|hotel|passag|f[eé]rias/i, 'aviao', 'lazer'],
  [/lazer|cinema|show|passeio|festa|divers/i, 'ingresso', 'lazer'], [/d[ií]zimo|igreja|ofert/i, 'igreja', 'lazer'], [/doa[çc]/i, 'coracao', 'lazer'],
  [/obra|constru|reforma|material/i, 'tijolo', 'obra'], [/pedreiro|m[aã]o de obra|pintor|eletricist|encanad/i, 'capacete', 'obra'],
  [/imposto|taxa|tribut|darf|das\b/i, 'recibo', 'fin'], [/juro|multa/i, 'porcento', 'fin'], [/empr[eé]st|financ|cons[oó]rcio/i, 'dinheiro', 'fin'],
  [/invest|poupan|a[çc][oõ]es|cdb|tesouro/i, 'grafico', 'fin'], [/banco|tarifa/i, 'banco', 'fin'],
  [/sal[aá]rio|pr[oó]-?labore|renda|receb/i, 'dinheiro', 'receita'], [/reembols|estorno/i, 'voltar', 'receita'],
];

function categoria(nome) {
  if (!nome) return ['etiqueta', 'fin'];
  if (CAT[nome]) return CAT[nome];
  const p = PISTAS.find(([re]) => re.test(nome));
  return p ? [p[1], p[2]] : ['etiqueta', 'fin'];
}

// ---------------------------------------------------------------- marcas
// [como aparece na descrição, domínio do site, cor da marca]
const LOJAS = [
  [/\buber\s?\*?\s?eats/i, 'ubereats.com', '#06c167'], [/\buber\b|uberrides|uber ?trip/i, 'uber.com', '#000000'], [/(^|[^\d])99\s?(app|pop|taxi|t[aá]xi|food|tecnologia|\*)/i, '99app.com', '#ffdd00'],
  [/\bcabify/i, 'cabify.com', '#7145d6'], [/i\s?food|\bifd\*/i, 'ifood.com.br', '#ea1d2c'], [/\brappi/i, 'rappi.com.br', '#ff441f'],
  [/z[eé] delivery/i, 'ze.delivery', '#ffc700'], [/keeta/i, 'keeta-global.com', '#ffd100'],
  [/mercado ?livre|mercadolivre|\bmeli\b/i, 'mercadolivre.com.br', '#ffe600'], [/mercado ?pago|mercadopago/i, 'mercadopago.com.br', '#00b1ea'],
  [/amazon ?prime|prime ?video/i, 'primevideo.com', '#00a8e1'], [/amazon|amzn/i, 'amazon.com.br', '#ff9900'],
  [/shopee/i, 'shopee.com.br', '#ee4d2d'], [/aliexpress/i, 'aliexpress.com', '#e43225'], [/\bshein/i, 'shein.com', '#000000'], [/\btemu\b/i, 'temu.com', '#fb7701'],
  [/magalu|magazine ?luiza/i, 'magazineluiza.com.br', '#0086ff', 16], [/americanas/i, 'americanas.com.br', '#e60014'], [/casas ?bahia/i, 'casasbahia.com.br', '#0033a0'],
  [/kabum/i, 'kabum.com.br', '#ff6500'], [/netflix/i, 'netflix.com', '#e50914'], [/spotify/i, 'spotify.com', '#1db954'],
  [/disney/i, 'disneyplus.com', '#113ccf'], [/hbo ?max|\bmax\.com|warner/i, 'max.com', '#002be7'], [/globoplay/i, 'globoplay.globo.com', '#fb0234'],
  [/paramount/i, 'paramountplus.com', '#0064ff'], [/youtube/i, 'youtube.com', '#ff0000'], [/deezer/i, 'deezer.com', '#a238ff'],
  [/apple\.com|\bapple\b|itunes|icloud/i, 'apple.com', '#000000'], [/google|gsuite/i, 'google.com', '#4285f4'], [/microsoft|xbox/i, 'microsoft.com', '#00a4ef'],
  [/playstation|\bpsn\b|sony/i, 'playstation.com', '#003791'], [/steam/i, 'steampowered.com', '#1b2838'], [/nintendo/i, 'nintendo.com', '#e60012'],
  [/openai|chatgpt/i, 'openai.com', '#10a37f'], [/moises/i, 'moises.ai', '#000000'], [/hotmart/i, 'hotmart.com', '#f04e23'], [/\bclaude\b|anthropic/i, 'anthropic.com', '#d97757'], [/canva/i, 'canva.com', '#00c4cc'],
  [/starbucks/i, 'starbucks.com.br', '#00704a'], [/mc ?donald|\bmcdonalds|arcos dourados/i, 'mcdonalds.com.br', '#ffbc0d'],
  [/burger ?king|\bbk\b/i, 'burgerking.com.br', '#d62300'], [/subway/i, 'subway.com', '#008c15'], [/outback/i, 'outback.com.br', '#7a1f1f'],
  [/habib/i, 'habibs.com.br', '#e3001b'], [/coco bambu/i, 'cocobambu.com', '#b5121b'], [/giraffas/i, 'giraffas.com.br', '#ff6c00'],
  [/carrefour/i, 'carrefour.fr', '#1e5bc6'], [/p[aã]o de a[çc][uú]car|\bgpa\b/i, 'paodeacucar.com', '#7cb342'], [/assa[ií]/i, 'assai.com.br', '#f7a600'],
  [/atacad[aã]o/i, 'atacadao.com.br', '#ef7d00'], [/sam'?s club/i, 'samsclub.com.br', '#0067a0'], [/\bextra\b/i, 'clubeextra.com.br', '#e30613'],
  [/\bdia\b supermerc|\bdia brasil/i, 'dia.com.br', '#e30613'], [/oxxo/i, 'oxxo.com.br', '#e30613'],
  [/drogasil/i, 'drogasil.com.br', '#e3001b'], [/droga ?raia|\braia\b/i, 'drogaraia.com.br', '#00843d'], [/pague ?menos/i, 'paguemenos.com.br', '#004b93'],
  [/panvel/i, 'panvel.com', '#0067b1'], [/drogaria s[aã]o paulo|\bdsp\b/i, 'drogariasaopaulo.com.br', '#e30613'], [/pacheco/i, 'drogariaspacheco.com.br', '#e30613'],
  [/\bpetz\b/i, 'petz.com.br', '#00a0df'], [/cobasi/i, 'cobasi.com.br', '#00519f'],
  [/renner/i, 'lojasrenner.com.br', '#e4002b'], [/\bc ?& ?a\b|\bcea\b/i, 'cea.com.br', '#0050a0'], [/riachuelo/i, 'riachuelo.com.br', '#000000'],
  [/\bzara\b/i, 'zara.com', '#000000'], [/centauro/i, 'centauro.com.br', '#e4002b'], [/decathlon/i, 'decathlon.com.br', '#0082c3'],
  [/\bnike\b/i, 'nike.com.br', '#000000'], [/netshoes/i, 'netshoes.com.br', '#5c2d91'], [/havaianas/i, 'havaianas.com.br', '#ffd200'],
  [/boticario|botic[aá]rio/i, 'boticario.com.br', '#00664f'], [/natura/i, 'natura.com.br', '#f47920'], [/sephora/i, 'sephora.com.br', '#000000'],
  [/leroy ?merlin/i, 'leroymerlin.com.br', '#78be20'], [/sodimac/i, 'sodimac.com.br', '#e4002b'], [/telhanorte/i, 'telhanorte.com.br', '#e30613'], [/tok ?& ?stok|tokstok/i, 'tokstok.com.br', '#000000'],
  [/\bikea\b/i, 'ikea.com', '#0058a3'], [/madeira ?madeira/i, 'madeiramadeira.com.br', '#f9a11b'],
  [/smart ?fit/i, 'smartfit.com.br', '#ffc20e'], [/gympass|wellhub/i, 'wellhub.com', '#d8385e'], [/bluefit/i, 'bluefit.com.br', '#0047bb'],
  [/\bshell\b|ra[ií]zen/i, 'shell.com.br', '#fbce07'], [/ipiranga/i, 'ipiranga.com.br', '#004e9e'], [/petrobras|posto br\b|\bvibra\b/i, 'petrobras.com.br', '#008542'],
  [/\bale\b combust|postos? ale/i, 'ale.com.br', '#0054a6'],
  [/sem ?parar/i, 'semparar.com.br', '#e30613'], [/veloe/i, 'veloe.com.br', '#3c1053'], [/conect ?car/i, 'conectcar.com', '#ff6b00'],
  [/\bclaro\b|\bnet servi/i, 'claro.com.br', '#e3262e'], [/\bvivo\b|telef[oô]nica/i, 'vivo.com.br', '#660099', 16], [/\btim\b/i, 'tim.it', '#004691'],
  [/\boi\b fibra|\boi s\.?a/i, 'oi.com.br', '#f9b800'], [/\bsky\b/i, 'sky.com.br', '#e30613'],
  [/airbnb/i, 'airbnb.com.br', '#ff5a5f'], [/booking/i, 'booking.com', '#003580'], [/decolar/i, 'decolar.com', '#5c1fa4'],
  [/latam/i, 'latamairlines.com', '#e3002b'], [/\bgol\b linhas|voegol/i, 'voegol.com.br', '#ff7020'], [/\bazul\b linhas|voeazul/i, 'voeazul.com.br', '#003da5'],
  [/cemig/i, 'cemig.com.br', '#00843d'], [/\benel\b|eletropaulo/i, 'enel.com', '#0555fa'], [/\blight\b s\.?a|light servi/i, 'light.com.br', '#f9a11b'],
  [/cpfl/i, 'cpfl.com.br', '#00a3e0'], [/copel/i, 'copel.com', '#0067b1'], [/neoenergia|coelba|celpe|cosern/i, 'neoenergia.com', '#00a443'],
  [/equatorial/i, 'equatorialenergia.com.br', '#00346b'], [/energisa/i, 'energisa.com.br', '#00843d'], [/sabesp/i, 'sabesp.com.br', '#0073bc'],
  [/copasa/i, 'copasa.com.br', '#0072bc'], [/cedae|[aá]guas do rio/i, 'aguasdorio.com.br', '#0072bc'], [/comg[aá]s/i, 'comgas.com.br', '#004b8d'],
  [/sanepar/i, 'sanepar.com.br', '#00a0df'], [/embasa/i, 'embasa.ba.gov.br', '#0072bc'],
];

// bancos: [nome da conta, como aparece no extrato (mais rígido), domínio, cor, sigla]
// O segundo padrão é mais rígido para não confundir "caixa d'água" com a Caixa, por exemplo.
const BANCOS = [
  [/nubank|\bnu\b/i, /nubank|nu pagamentos/i, 'nubank.com.br', '#820ad1', 'nu'],
  [/ita[uú]/i, /ita[uú]/i, 'itau.com.br', '#ec7000', 'itaú'],
  [/bradesco/i, /bradesco/i, 'bradesco.com.br', '#cc092f', 'B'],
  [/santander/i, /santander/i, 'santander.com.br', '#ec0000', 'S'],
  [/banco do brasil|\bbb\b/i, /banco do brasil|\bbco do brasil/i, 'bb.com.br', '#fcfc30', 'BB'],
  [/caixa|\bcef\b/i, /caixa econ|\bcef\b/i, 'caixa.gov.br', '#005ca9', 'CX'],
  [/\binter\b/i, /banco inter|\binter (s\.?a|&|co)/i, 'inter.co', '#ff7a00', 'inter'],
  [/\bc6\b/i, /\bc6 ?(bank|s\.?a)|banco c6/i, 'c6bank.com.br', '#242424', 'C6'],
  [/btg/i, /btg pactual/i, 'btgpactual.com', '#0d2240', 'BTG'],
  [/\bxp\b/i, /xp invest/i, 'xpi.com.br', '#000000', 'XP'],
  [/picpay/i, /picpay/i, 'picpay.com', '#11c76f', 'P'],
  [/mercado ?pago/i, /mercado ?pago/i, 'mercadopago.com.br', '#00b1ea', 'MP'],
  [/pagbank|pagseguro/i, /pagbank|pagseguro/i, 'pagbank.com.br', '#00a868', 'PB'],
  [/\bneon\b/i, /neon pagamentos|banco neon/i, 'neon.com.br', '#00e5ff', 'N'],
  [/\bnext\b/i, /banco next|\bnext\b.*bradesco/i, 'next.me', '#00ff5f', 'nx'],
  [/original/i, /banco original/i, 'original.com.br', '#00a857', 'O'],
  [/sicoob/i, /sicoob/i, 'sicoob.com.br', '#003641', 'S'],
  [/sicredi/i, /sicredi/i, 'sicredi.com.br', '#3fa110', 'S'],
  [/banrisul/i, /banrisul/i, '', '#0068b3', 'B'],
  [/will ?bank/i, /will ?bank/i, 'willbank.com.br', '#ffd500', 'W'],
  [/safra/i, /banco safra/i, 'safra.com.br', '#00205b', 'S'],
  [/porto ?(bank|seguro)/i, /porto ?(bank|seguro)/i, 'portoseguro.com.br', '#00a1e4', 'P'],
  [/\bwise\b/i, /\bwise\b/i, 'wise.com', '#9fe870', 'W'],
  [/nomad/i, /nomad/i, 'nomadglobal.com', '#ffd400', 'N'],
  [/avenue/i, /avenue/i, 'avenue.us', '#1a1a1a', 'A'],
  [/\bpan\b/i, /banco pan\b/i, 'bancopan.com.br', '#00aeef', 'pan'],
  [/digio/i, /digio/i, 'digio.com.br', '#0d1c3d', 'D'],
  [/\bbs2\b/i, /banco bs2/i, 'bs2.com', '#0bbbef', 'BS2'],
  [/\bame\b/i, /ame digital/i, '', '#ef3b59', 'A'],
  // cartões de benefício
  [/flash/i, /flash (benef|app|tecnologia)/i, 'flashapp.com.br', '#ff2d87', 'f'],
  [/alelo/i, /\balelo\b/i, 'meualelo.com.br', '#0b6e3a', 'alelo'],
];

const acha = (lista, txt) => { if (!txt) return null; const m = lista.find(([re]) => re.test(txt)); return m ? { dominio: m[1], cor: m[2], min: m[3] } : null; };
export const marcaLoja = txt => acha(LOJAS, txt);
const banco = m => m ? { dominio: m[2], cor: m[3], sigla: m[4] } : null;
export const marcaBanco = txt => txt ? banco(BANCOS.find(b => b[0].test(txt))) : null;
export const bancoNoExtrato = txt => txt ? banco(BANCOS.find(b => b[1].test(txt))) : null;

// ---------------------------------------------------------------- HTML
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const desenho = k => `<svg viewBox="0 0 24 24" aria-hidden="true">${D[k] || D.etiqueta}</svg>`;
// Três fontes de logo, em ordem (a do DuckDuckGo por último, porque às vezes devolve uma seta genérica). Se uma não tiver logo bom (pequeno demais), tenta a próxima.
const fontes = d => [`https://www.google.com/s2/favicons?domain=${d}&sz=128`, `https://icon.horse/icon/${d}`, `https://icons.duckduckgo.com/ip3/${d}.ico`];
const LOGO_MIN = 40;
if (typeof globalThis !== 'undefined') {
  globalThis.logoOk = img => {
    if (img.naturalWidth >= (+img.dataset.min || LOGO_MIN)) return img.parentNode.classList.add('ok');
    globalThis.logoErro(img);
  };
  globalThis.logoErro = img => {
    const resto = (img.dataset.alt || '').split('|').filter(Boolean);
    if (resto.length) { img.dataset.alt = resto.slice(1).join('|'); img.src = resto[0]; return; }
    const sp = img.parentNode; img.remove();
    if (sp && sp.dataset.sigla) sp.classList.add('sigla');   // nenhuma fonte tem logo: mostra a sigla na cor do banco
  };
}
const claro = hex => { const n = parseInt(hex.slice(1), 16); return ((n >> 16) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000 > 150; };

// O desenho fica por baixo; se o logo carregar, ele cobre o desenho.
function bolha(chave, grupo, marca, extra = '') {
  const cor = COR[grupo] || COR.fin;
  if (!marca) return `<span class="ico${extra}" style="--c:${cor}">${desenho(chave)}</span>`;
  if (!marca.dominio && marca.sigla)   // banco sem logo bom em nenhuma fonte: só a sigla
    return `<span class="ico${extra} sigla" style="--c:${cor};--m:${marca.cor};--mt:${claro(marca.cor) ? '#111' : '#fff'}" data-s="${esc(marca.sigla)}">${desenho(chave)}</span>`;
  const [src, ...alt] = fontes(encodeURIComponent(marca.dominio));
  const sig = marca.sigla ? ` data-sigla="${esc(marca.sigla)}" data-s="${esc(marca.sigla)}"` : '';
  const sigStyle = marca.sigla ? `;--m:${marca.cor};--mt:${claro(marca.cor) ? '#111' : '#fff'}` : '';
  return `<span class="ico${extra}" style="--c:${cor}${sigStyle}"${sig}>${desenho(chave)}<img src="${src}" data-alt="${alt.join('|')}"${marca.min ? ` data-min="${marca.min}"` : ''} alt="" loading="lazy" referrerpolicy="no-referrer" onload="logoOk(this)" onerror="logoErro(this)"></span>`;
}

const MOVIMENTO = new Set(['Transferência', 'Pagamento de fatura']);
export function iconeTx(t, conta) {
  const [k, g] = categoria(t.category);
  const contaBanco = () => marcaBanco(conta && `${conta.wallet_name || ''} ${conta.name || ''}`);
  let marca;
  if (MOVIMENTO.has(t.category)) marca = bancoNoExtrato(t.description) || contaBanco();   // Pix/transferência: banco de quem recebeu
  else marca = marcaLoja(t.description) || bancoNoExtrato(t.description)                   // loja; senão banco citado (boleto, empréstimo)
    || (t.category === 'Tarifas bancárias' || t.category === 'Juros e multas' ? contaBanco() : null);
  return bolha(k, g, marca);
}
export function iconeCategoria(nome, pequeno = false) {
  const [k, g] = categoria(nome);
  return bolha(k, g, null, pequeno ? ' sm' : '');
}
export function iconeConta(a, pequeno = false) {
  const marca = marcaBanco(`${a.wallet_name || ''} ${a.name || ''}`);
  return bolha(a.kind === 'cartao' ? 'cartao' : 'carteira', 'fin', marca, pequeno ? ' sm' : '');
}
export const _teste = { categoria, esc };
