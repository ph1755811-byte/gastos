import { createDB, isDemo } from './db.js';
import * as L from './logic.js';
import { seedDemo } from './demo.js';
import { iconeTx, iconeConta, iconeCategoria } from './icones.js';

const S = { busca: '', fCat: '', fAcc: '', view: 'inicio', scope: 'casa', fTipo: '', month: L.monthKey(L.todayISO()), owner: 'todos', cardInv: {}, alertSeen: null, agenda: 'pagar', fluxoMeses: 3, obra: null, projects: [], quotes: [], budgets: [], categories: [], quote: null, orcObra: 'todas', inicioMes: L.monthKey(L.todayISO()), ocultar: !!localStorage.getItem('ocultar-valores'), concFiltro: 'todos', concRecolhido: !!localStorage.getItem('conc-recolhido'), benRecolhido: !!localStorage.getItem('ben-recolhido'), concAbertos: new Set() };
let db;
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// olho no topo: com os valores escondidos, todo valor do app vira "R$ •••"
// ícone do app: no site publicado os arquivos ficam na raiz; no computador, na pasta icons/
const ICONE_APP = (document.querySelector('link[rel="apple-touch-icon"]')?.getAttribute('href') || 'icons/icon-180.png').replace('180', '192');
const money = v => S.ocultar ? 'R$ •••' : L.fmtBRL(v);
const mascara = txt => S.ocultar ? String(txt).replace(/-?R\$\s?-?[\d.]+(,\d{2})?/g, 'R$ •••') : txt;
const sum = arr => L.round2(arr.reduce((a, b) => a + (Number(b) || 0), 0));
const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };

function toast(msg, ms = 2600) {
  const t = $('#toast'); if (!t) return console.log(msg);
  t.textContent = msg; t.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), ms);
}
/** Confirmação dentro do app (funciona em qualquer navegador, sem janelas do sistema). */
function ask(msg) {
  return new Promise(res => {
    const d = document.createElement('div'); d.className = 'ask';
    d.innerHTML = `<div class="askbox"><p>${esc(msg)}</p><div class="row end"><button data-r="0">Cancelar</button><button class="primary" data-r="1">OK</button></div></div>`;
    d.addEventListener('click', e => { const b = e.target.closest('[data-r]'); if (!b && e.target !== d) return; e.stopPropagation(); d.remove(); res(b?.dataset.r === '1'); });
    document.body.appendChild(d); d.querySelector('.primary').focus();
  });
}
const NAV_INTERNO = /GSA\/|FBAN|FBAV|Instagram|Line\/|WhatsApp|; wv\)/i.test(navigator.userAgent);
async function safe(fn) {
  try { await fn(); } catch (e) {
    console.error(e);
    const m = String(e.message || e);
    if (m === 'SESSAO' || /JWT|not authenticated/i.test(m)) return sessaoPerdida();
    toast('Erro: ' + m, 5000);
  }
}
function sessaoPerdida() {
  document.body.innerHTML = `<div class="center card login"><img src="${ICONE_APP}" class="logo" alt="">
    <h2>Entre de novo</h2>
    <p>${NAV_INTERNO ? 'Você abriu o app dentro de outro aplicativo (Google, Gmail, WhatsApp…), que não guarda o login.' : 'Seu login não foi encontrado neste navegador.'}</p>
    <p><b>Abra o app pelo Safari</b> (ou pelo ícone na tela de início) e entre com seu e-mail e senha. Sua conta já está criada.</p>
    <button class="primary" onclick="location.href=location.pathname">Ir para a tela de entrada</button></div>`;
}

// ================================================================ início
async function boot() {
  try {
    // link de confirmação aberto dentro do Google/Gmail/WhatsApp: confirma e orienta a abrir no Safari
    const recuperando = /type=recovery/.test(location.hash) || /type=recovery/.test(location.search);
    if (NAV_INTERNO && !recuperando && /access_token|type=signup/.test(location.hash)) {
      document.body.innerHTML = `<div class="center card login"><img src="${ICONE_APP}" class="logo" alt="">
        <h2>E-mail confirmado ✅</h2><p>Agora abra o app pelo <b>Safari</b> (ou pelo ícone na tela de início) e entre com seu e-mail e senha.</p>
        <p class="small muted">${esc(location.origin + location.pathname)}</p></div>`;
      return;
    }
    db = await createDB();
    if (!isDemo && recuperando && (await db.user())) return renderNovaSenha();
    if (!isDemo && /error_code=otp_expired|error=access_denied/.test(location.hash)) { history.replaceState(null, '', location.pathname); return renderLogin('Esse link expirou ou já foi usado. Toque em "Esqueci a senha" para receber outro.'); }
    if (!isDemo && !(await db.user())) return renderLogin();
    await afterLogin();
  } catch (e) { console.error(e); document.body.innerHTML = `<div class="center"><h2>Não foi possível abrir</h2><p>${esc(e.message)}</p><button onclick="location.reload()">Tentar de novo</button></div>`; }
}
// lançamento manual que o banco também trouxe: fica o do banco (com a categoria escolhida à mão, se ele não tiver)
async function removerManuaisDuplicados() {
  const todos = L.manuaisDuplicados(S.transactions, id => !!accById(id)?.balance_at).filter(p => podeMexer(accById(p.manual.account_id)));
  // só bate valor e data: não apaga, mostra no Conciliar para você decidir ("são diferentes" fica lembrado)
  const ok = new Set(JSON.parse(localStorage.getItem('dup-diferentes') || '[]'));
  S.dupSuspeitos = todos.filter(p => !p.certeza && !ok.has(p.manual.id + '|' + p.banco.id));
  const pares = todos.filter(p => p.certeza);
  for (const { manual, banco } of pares) {
    if (manual.category && (!banco.category || banco.status === 'a_conciliar'))
      await db.update('transactions', banco.id, { category: manual.category, status: 'conciliado', ...(manual.project_id && !banco.project_id ? { project_id: manual.project_id } : {}) });
    await db.remove('transactions', manual.id);
  }
  if (pares.length) { await reload(); toast(`${pares.length} lançamento${pares.length > 1 ? 's' : ''} manual${pares.length > 1 ? 'is' : ''} já ${pares.length > 1 ? 'vieram' : 'veio'} do banco — fiquei com o do banco`, 5000); }
  return pares.length;
}
// dinheiro que saiu de uma conta da casa e entrou em outra (ex.: Pedro → Lari para pagar o cartão) é transferência
async function marcarTransferenciasInternas() {
  const contas = new Set(S.accounts.filter(a => a.kind === 'conta').map(a => a.id));
  const pares = L.transferenciasInternas(S.transactions, id => contas.has(id));
  const mudar = pares.flatMap(p => [p.sai, p.entra]).filter(t => t.category !== 'Transferência' && podeMexer(accById(t.account_id)));
  for (const t of mudar) await db.update('transactions', t.id, { category: 'Transferência', status: 'conciliado' });
  if (mudar.length) await reload();
  return mudar.length;
}
// empréstimo lançado à mão que o Open Finance já trouxe: tira as parcelas previstas (fica só o do banco)
async function trocarParceladosManuais() {
  const ids = L.parceladosTrocadosPorEmprestimo(S.transactions, S.loans, id => accById(id)?.owner_id);
  if (!ids.length) return false;
  for (const id of ids) await db.remove('transactions', id);
  await reload();
  toast('Empréstimo lançado à mão trocado pelo que veio do banco', 5000);
  return true;
}
// classifica sozinho o que está em Conciliar quando a certeza é alta (padrão da família, regra, histórico, nome da loja)
const FONTES_SEGURAS = new Set(['padrão', 'regra', 'histórico', 'loja', 'movimentação']);
async function autoConciliar() {
  const pend = S.transactions.filter(t => t.status === 'a_conciliar' && !t.quote_id);
  if (!pend.length) return false;
  const ctx = ctxConciliador(), porCat = new Map();
  for (const t of pend) {
    const s = L.sugerirCategoria(t, ctx);
    if (!s || !FONTES_SEGURAS.has(s.fonte)) continue;
    const dono = accById(t.account_id)?.owner_id;
    if (L.previstosCandidatos(t, S.transactions.filter(p => !dono || ownerOf(p) === dono), 10).length) continue;   // pode ser um agendado: fica para vocês ligarem
    if (!porCat.has(s.category)) porCat.set(s.category, []);
    porCat.get(s.category).push(t.id);
  }
  if (!porCat.size) return false;
  let n = 0;
  for (const [cat, ids] of porCat) { await db.updateMany('transactions', ids, { category: cat, status: 'conciliado' }); n += ids.length; }
  await reload();
  toast(`Assistente classificou ${n} lançamento(s) sozinho`, 5000);
  return true;
}
async function afterLogin() {
  const p = await db.loadProfile();
  if (!p.me) return renderOnboarding();
  Object.assign(S, p);
  await reload();
  await safe(trocarParceladosManuais);
  await safe(marcarTransferenciasInternas);
  await safe(removerManuaisDuplicados);
  await safe(autoConciliar);
  await garantirCategorias();
  await ensureRecurring();
  renderShell(); render();
  if (S.mostrarConvite) { S.mostrarConvite = false; conviteModal(); }
  db.subscribe(debounce(async () => { await reload(); await safe(trocarParceladosManuais); await safe(marcarTransferenciasInternas); await safe(removerManuaisDuplicados); await safe(autoConciliar); if (L.monthKey(L.todayISO()) !== S.mesFixos) await ensureRecurring(); else await juntarFixosPrevistos(); renderSeguro(); }, 400));
}
async function reload() { Object.assign(S, await db.loadAll()); }
// atualização ao vivo: espera a pessoa terminar de digitar na tela antes de redesenhar
function renderSeguro() {
  const a = document.activeElement;
  if (a && a.closest?.('#view') && /INPUT|SELECT|TEXTAREA/.test(a.tagName)) { clearTimeout(renderSeguro.t); renderSeguro.t = setTimeout(renderSeguro, 1500); return; }
  render();
}
async function ensureRecurring() {
  S.mesFixos = L.monthKey(L.todayISO());
  const usados = new Set(), novos = [];
  let mudou = false;
  for (const r of L.recurringToCreate(S.recurring, S.transactions, S.mesFixos)) {
    // o banco já trouxe este pagamento: não cria outro, só marca o do banco como o fixo do mês
    const b = L.bancoDoFixo(r, S.transactions, usados);
    if (b) { usados.add(b.id); await db.update('transactions', b.id, L.patchFixoNoBanco(r, b)); mudou = true; }
    else novos.push(r);
  }
  if (novos.length) { await db.insertRecurringIgnore(novos); mudou = true; }
  if (mudou) await reload();
  await juntarFixosPrevistos();
}
// fixo ainda "previsto" que o banco trouxe depois (ou antes): junta sozinho
async function juntarFixosPrevistos() {
  const pares = L.fixosDuplicados(S.transactions).filter(p => p.fixo.status === 'previsto');
  for (const p of pares) await juntarFixo(p);
  if (pares.length) await reload();
  return pares.length;
}
async function juntarFixo({ fixo, banco }) {
  await db.remove('transactions', fixo.id);
  await db.update('transactions', banco.id, L.patchFixoNoBanco(fixo, banco));
}
const dupIgnorados = () => { try { return new Set(JSON.parse(localStorage.getItem('fixo-nao-dup') || '[]')); } catch { return new Set(); } };
const fixosDup = () => L.fixosDuplicados(S.transactions, dupIgnorados()).filter(p => p.fixo.status !== 'previsto');

// ================================================================ login
function renderLogin(aviso = '') {
  document.body.innerHTML = `<div class="center card login">
    <img src="${ICONE_APP}" class="logo" alt="">
    <h1>Gastos da Família</h1>
    <form id="f">
      <label>E-mail<input name="email" type="email" required autocomplete="email"></label>
      <label>Senha<input name="pw" type="password" required minlength="6" autocomplete="current-password"></label>
      ${NAV_INTERNO ? '<p class="small warn">⚠️ Você está num navegador interno (Google/Gmail/WhatsApp). Para o login funcionar, abra este link no Safari.</p>' : ''}
      <button class="primary" name="acao" value="entrar">Entrar</button>
      <button class="ghost" name="acao" value="criar">Criar conta</button>
      <button class="link esqueci" type="button" id="esqueci">Esqueci a senha</button>
    </form><p class="muted" id="msg">${esc(aviso)}</p></div>`;
  $('#esqueci').addEventListener('click', () => {
    const email = $('#f').email.value.trim();
    if (!email || !$('#f').email.checkValidity()) { $('#msg').textContent = 'Digite seu e-mail no campo acima e toque de novo em "Esqueci a senha".'; $('#f').email.focus(); return; }
    safe(async () => {
      await db.resetSenha(email);
      $('#msg').innerHTML = `Enviamos um link para <b>${esc(email)}</b>. Abra o e-mail (veja também o spam), toque no link e crie a senha nova. O link vale por 1 hora.`;
    });
  });
  $('#f').addEventListener('click', e => { const b = e.target.closest('button'); if (b) $('#f')._sub = b.value; });
  $('#f').addEventListener('submit', e => {
    e.preventDefault();
    const fd = new FormData(e.target), acao = e.submitter?.value || e.target._sub;
    safe(async () => {
      if (acao === 'criar') {
        const logged = await db.signUp(fd.get('email'), fd.get('pw'));
        if (!logged) { $('#msg').textContent = 'Conta criada! Confirme pelo link enviado ao seu e-mail e depois entre.'; return; }
      } else await db.signIn(fd.get('email'), fd.get('pw'));
      await afterLogin();
    });
  });
}
// aberto pelo link "Esqueci a senha": escolhe a senha nova
function renderNovaSenha() {
  document.body.innerHTML = `<div class="center card login">
    <img src="${ICONE_APP}" class="logo" alt="">
    <h2>Criar senha nova</h2>
    <form id="f">
      <label>Senha nova<input name="pw" type="password" required minlength="6" autocomplete="new-password"></label>
      <label>Repita a senha<input name="pw2" type="password" required minlength="6" autocomplete="new-password"></label>
      <button class="primary">Salvar e entrar</button>
    </form><p class="muted" id="msg">Mínimo de 6 caracteres.</p></div>`;
  $('#f').addEventListener('submit', e => {
    e.preventDefault();
    const fd = new FormData(e.target);
    if (fd.get('pw') !== fd.get('pw2')) { $('#msg').textContent = 'As duas senhas não são iguais.'; return; }
    safe(async () => {
      await db.novaSenha(fd.get('pw'));
      history.replaceState(null, '', location.pathname);
      toast('Senha alterada');
      if (NAV_INTERNO) {
        document.body.innerHTML = `<div class="center card login"><img src="${ICONE_APP}" class="logo" alt="">
          <h2>Senha alterada ✅</h2><p>Agora abra o app pelo <b>Safari</b> (ou pelo ícone na tela de início) e entre com seu e-mail e a senha nova.</p></div>`;
        return;
      }
      await afterLogin();
    });
  });
}
function renderOnboarding() {
  document.body.innerHTML = `<div class="center card login">
    <img src="${ICONE_APP}" class="logo" alt="">
    <h2>Bem-vindo(a)!</h2>
    <form id="f">
      <label>Seu nome<input name="nome" required></label>
      <div class="seg wide"><button type="button" data-m="criar" class="on">Criar a casa</button><button type="button" data-m="entrar">Tenho um código</button></div>
      <label id="lcasa">Nome da casa<input name="casa" value="Nossa casa"></label>
      <label id="lcod" class="hidden">Código de convite<input name="codigo" autocapitalize="characters"></label>
      <button class="primary">Continuar</button>
    </form>
    <p class="muted">Quem cria a casa recebe um código para a outra pessoa entrar.</p></div>`;
  let modo = 'criar';
  const convite = new URLSearchParams(location.search).get('convite');
  if (convite) setTimeout(() => { document.querySelector('[data-m="entrar"]').click(); document.querySelector('[name=codigo]').value = convite; }, 0);
  document.querySelectorAll('[data-m]').forEach(b => b.onclick = () => {
    modo = b.dataset.m; document.querySelectorAll('[data-m]').forEach(x => x.classList.toggle('on', x === b));
    $('#lcasa').classList.toggle('hidden', modo !== 'criar'); $('#lcod').classList.toggle('hidden', modo === 'criar');
  });
  $('#f').addEventListener('submit', e => {
    e.preventDefault(); const fd = new FormData(e.target);
    safe(async () => {
      if (modo === 'criar') { await db.createHousehold(fd.get('casa') || 'Nossa casa', fd.get('nome')); S.mostrarConvite = true; }
      else await db.joinHousehold(fd.get('codigo'), fd.get('nome'));
      history.replaceState(null, '', location.pathname);
      await afterLogin();
    });
  });
}

function conviteModal() {
  const code = S.household.invite_code;
  const link = `${location.origin}${location.pathname}?convite=${encodeURIComponent(code)}`;
  const msg = `Entra no nosso app de gastos da família: ${link}\nCrie sua conta, confirme o e-mail e use o código de convite: ${code}`;
  openModal(`<h2>Casa criada! 🎉</h2>
    <p>Envie este código para sua esposa entrar na casa:</p>
    <p class="code big center-text">${esc(code)}</p>
    <a class="btn primary block" href="https://wa.me/?text=${encodeURIComponent(msg)}" target="_blank" rel="noopener">Enviar pelo WhatsApp</a>
    <button class="block" data-action="copy" data-v="${esc(msg)}">Copiar mensagem</button>
    <button class="ghost block" data-action="close">Continuar</button>
    <p class="small muted">O código também fica em Mais → Casa.</p>`);
}

// ================================================================ estrutura
// ícones de linha (estilo iOS)
const ICON = {
  inicio: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V20a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V9.5"/>',
  lancamentos: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/>',
  conciliar: '<circle cx="12" cy="12" r="9"/><path d="m8 12.5 2.7 2.7L16.5 9.5"/>',
  agenda: '<rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  orcamentos: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/>',
  fechamento: '<rect x="3.5" y="4" width="17" height="16.5" rx="2"/><path d="M8.5 16.5v-4M12 16.5v-7M15.5 16.5v-5.5"/>',
  mais: '<circle cx="5.5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="18.5" cy="12" r="1.3"/>',
};
const OLHO = ['<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  '<path d="M3 3l18 18M10.6 5.1A10.8 10.8 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4.1M6.6 6.6C3.8 8.4 2 12 2 12s3.6 7 10 7c1.9 0 3.6-.6 5-1.4M9.9 9.9a3 3 0 0 0 4.2 4.2"/>'];
const svg = (d, vb = '0 0 24 24') => `<svg viewBox="${vb}" aria-hidden="true">${d}</svg>`;
const TABS = [['inicio', 'Início'], ['lancamentos', 'Extrato'], ['conciliar', 'Conciliar'], ['agenda', 'Contas'], ['orcamentos', 'Orçamentos'], ['fechamento', 'Fechamento'], ['mais', 'Mais']];
function renderShell() {
  document.body.innerHTML = `
  <header class="top">
    <div class="brand"><span class="brand-ico">${svg('<path d="M4 21V5a1 1 0 0 1 1-1h9a1 1 0 0 1 1 1v16"/><path d="M15 10h4a1 1 0 0 1 1 1v10"/><path d="M2.5 21h19"/><path d="M7.5 8h1.5M10.5 8H12M7.5 11.5h1.5M10.5 11.5H12M7.5 15h1.5M10.5 15H12M17.5 14h.01M17.5 17h.01"/><path d="M8.5 21v-2.5h3V21"/>')}</span><span>${esc(S.household.name)}</span>${isDemo ? '<em class="tag">demo</em>' : ''}</div>
    <div class="top-acoes"><button class="olho" data-action="olho" aria-label="Esconder ou mostrar valores">${svg(OLHO[S.ocultar ? 1 : 0])}</button>
    <div class="seg" id="scope"><button data-action="scope" data-v="minhas">Minhas</button><button data-action="scope" data-v="casa">Da casa</button></div></div>
  </header>
  <main id="view"></main>
  <button class="fab" data-action="add" aria-label="Novo lançamento">${svg('<path d="M12 5v14M5 12h14"/>')}</button>
  <nav class="tabs">${TABS.map(([k, t]) => `<button data-action="tab" data-v="${k}">${svg(ICON[k])}${t}<b class="badge" id="b-${k}"></b></button>`).join('')}</nav>
  <div id="modal" class="modal hidden"></div><div id="toast" class="toast"></div>
  <datalist id="itens">${L.ITENS_OBRA.map(c => `<option value="${esc(c)}">`).join('')}</datalist>`;
  document.addEventListener('click', onClick);
}

// ================================================================ ajudantes
const me = () => S.me.id;
const accById = id => S.accounts.find(a => a.id === id);
const memberName = id => (S.members.find(m => m.id === id) || {}).name || '—';
const ownerOf = t => accById(t.account_id)?.owner_id;
const scopeAccounts = () => S.accounts.filter(a => !a.archived && (S.scope === 'casa' || a.owner_id === me()));
const scopeIds = () => new Set(scopeAccounts().map(a => a.id));
const scopeTx = () => { const ids = scopeIds(); return S.transactions.filter(t => ids.has(t.account_id)); };
const balance = a => L.accountBalance(a, S.transactions);
const ruleCat = key => (S.rules.find(r => r.merchant_key === key) || {}).category || null;
const myAccounts = () => S.accounts.filter(a => !a.archived && a.owner_id === me());
// administrador da casa (quem criou): pode lançar e pagar também nas contas dos outros e mudar o nome deles
const isAdmin = () => isDemo || (S.household?.admin_id && S.household.admin_id === me());
// receita só conta quando o dinheiro entrou no banco (conta sem Open Finance: o lançado à mão vale)
// fatura paga saindo da conta corrente: é o gasto do cartão no regime de caixa (vermelho e conta nos gastos)
const pagouFatura = t => t.amount < 0 && t.category === 'Pagamento de fatura' && accById(t.account_id)?.kind === 'conta' && !L.SALDO_ROLADO.test(t.description || '');
const doBanco = t => !!t.external_id || accById(t.account_id)?.kind === 'beneficio' && t.status !== 'previsto';
const receitaDoBanco = t => !!t.external_id || !accById(t.account_id)?.balance_at;
const podeMexer = a => a && (a.owner_id === me() || isAdmin());
const projName = id => (S.projects.find(p => p.id === id) || {}).name;
const activeProjects = () => S.projects.filter(p => p.active !== false);
const projOptions = sel => `<option value="">— nenhuma —</option>` + S.projects.filter(p => p.active !== false || p.id === sel).map(p => `<option value="${p.id}" ${p.id === sel ? 'selected' : ''}>${esc(p.name)}</option>`).join('');

function invoices(card, extra = []) {
  const cl = card.closing_day || 1, du = card.due_day || 8, map = new Map();
  const get = key => { if (!map.has(key)) map.set(key, { ...L.invoiceByKey(key, cl, du), total: 0, paid: 0, items: [], payments: [] }); return map.get(key); };
  get(L.invoiceFor(L.todayISO(), cl, du).key);
  for (const t of [...S.transactions, ...extra]) {
    if (t.account_id !== card.id) continue;
    if (t.amount > 0 && (t.invoice_ref || (t.category === 'Pagamento de fatura' && !L.SALDO_ROLADO.test(t.description || '')))) {
      const o = get(t.invoice_ref || L.addMonthKey(L.invoiceFor(t.date, cl, du).key, -1)); o.paid += t.amount; o.payments.push(t);
    } else { const o = get(L.invoiceFor(t.date, cl, du).key); o.total -= t.amount; o.items.push(t); }
  }
  // pagamento de fatura que veio só pelo extrato da conta (débito "Pagamento de fatura"), sem o crédito no cartão
  const norm = x => String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const doDono = S.accounts.filter(a => a.kind === 'cartao' && !a.archived && a.owner_id === card.owner_id);
  const creditos = S.transactions.filter(t => t.account_id === card.id && t.amount > 0);
  for (const t of S.transactions) {
    const a = accById(t.account_id);
    if (!a || a.kind !== 'conta' || a.owner_id !== card.owner_id || t.amount >= 0 || t.category !== 'Pagamento de fatura' || t.invoice_ref || t.status === 'previsto') continue;
    if (doDono.length > 1 && !norm(t.description).includes(norm(card.name))) continue;
    if (creditos.some(c => Math.abs(c.amount + t.amount) < 0.01 && Math.abs(L.diffDays(c.date, t.date)) <= 3)) continue;
    const o = get(L.addMonthKey(L.invoiceFor(t.date, cl, du).key, -1)); o.paid -= t.amount; o.payments.push(t);
  }
  const today = L.todayISO();
  return [...map.values()].map(i => {
    i.total = L.round2(i.total); i.paid = L.round2(i.paid);
    // fatura fechada: vale o total que o banco informou (Open Finance); a soma das compras fica para conferir
    const of = today >= i.closeDate ? L.faturaOficial(S.faturas, card.id, i.dueDate) : null;
    if (of) { i.soma = i.total; i.total = of.total; i.oficial = true; }
    // faturas que venceram antes do cartão ser cadastrado no app já foram pagas fora dele
    if (card.created_at && i.dueDate < L.todayISO(new Date(card.created_at)) && i.paid < i.total) i.paid = i.total;
    i.remaining = L.round2(i.total - i.paid);
    i.status = today < i.closeDate ? 'aberta' : i.remaining <= 0.01 ? 'paga' : today > i.dueDate ? 'vencida' : 'fechada';
    i.items.sort((a, b) => b.date.localeCompare(a.date));
    return i;
  }).sort((a, b) => a.key.localeCompare(b.key));
}
const STATUS_FAT = { aberta: 'Aberta', fechada: 'Fechada', paga: 'Paga', vencida: 'Vencida' };

// "Compra no débito|DROGA RAPHAEL" -> { t: 'DROGA RAPHAEL', tipo: 'Compra no débito' }
function tituloLanc(desc) {
  const d = String(desc || ''), p = d.split(/\s*\|\s*|\s+-\s+/).map(x => x.trim()).filter(Boolean);
  if (p.length > 1 && /^(compra|pagamento|transfer|pix|d[eé]bito|boleto|saque|dep[oó]sito)/i.test(p[0])) return { t: p[1], tipo: p[0] };
  return { t: d, tipo: '' };
}
function txRow(t, extra = '') {
  const a = accById(t.account_id) || {};
  const badges = [
    t.status === 'previsto' ? '<i class="b prev">previsto</i>' : '',
    t.status === 'a_conciliar' ? '<i class="b pend">a conciliar</i>' : '',
    t.external_id ? '<i class="b ok" title="Confirmado pelo banco">✓ banco</i>' : '',
    t.source === 'atalho' ? '<i class="b">⚡ Apple Pay</i>' : '',
    t.source === 'openfinance' ? '<i class="b">Open Finance</i>' : '',
    t.private ? '<i class="b">🔒</i>' : '',
    t.project_id ? `<i class="b obra">${esc(projName(t.project_id) || 'obra')}</i>` : '',
    t.quote_id ? '<i class="b">orçamento</i>' : '',
  ].join('');
  return `<li class="tx" data-action="edit" data-id="${t.id}">${iconeTx(t, a)}
    <div class="tx-main"><strong>${esc(t.description || '(sem descrição)')}</strong>
      <small>${L.fmtDate(t.date)} · ${esc(t.category || 'sem categoria')} · ${esc(a.name || '')}${S.scope === 'casa' ? ' · ' + esc(memberName(a.owner_id)) : ''}</small>
      <div>${badges}</div></div>
    <div class="amt ${L.NAO_GASTO.has(t.category) && !pagouFatura(t) ? 'mov' : t.amount < 0 ? 'neg' : 'pos'}">${money(t.amount)}</div>${extra}</li>`;
}

// ================================================================ telas
// cartões de qualquer tela que recolhem tocando no título (o app lembra quais ficaram fechados)
const DOBRAS = new Set(JSON.parse(localStorage.getItem('inicio-fechados') || '["ciclo"]'));
function ligarDobras(raiz = document) {
  const tela = S.view === 'inicio' ? '' : S.view + (S.view === 'agenda' ? ':' + S.agenda : '') + ':';
  raiz.querySelectorAll('#view section.card').forEach(sec => {
    if (sec.closest('form') || sec.classList.contains('banner')) return;
    const h = sec.querySelector(':scope > h3, :scope > .row:first-child > h3'); if (!h) return;
    const key = tela + (sec.dataset.dobra || h.textContent.replace(/[\d/]+/g, '').replace(/\s+/g, ' ').trim().split(' ').slice(0, 2).join(' '));
    sec.classList.add('dobra'); sec.classList.toggle('fechada', DOBRAS.has(key));
    h.dataset.action = 'dobra'; h.dataset.v = key;
    if (!h.querySelector('.seta')) h.insertAdjacentHTML('beforeend', `<span class="seta">${svg('<path d="m6 9 6 6 6-6"/>')}</span>`);
  });
}
function render() {
  document.querySelectorAll('[data-action="tab"]').forEach(b => b.classList.toggle('on', b.dataset.v === (S.view === 'obras' ? 'orcamentos' : S.view)));
  const fab = $('.fab');
  if (fab) fab.setAttribute('aria-label', { orcamentos: 'Novo orçamento', obras: S.obra ? 'Novo orçamento da obra' : 'Nova obra' }[S.view]
    || (S.view === 'agenda' && S.agenda === 'fixos' ? 'Novo fixo' : S.view === 'agenda' && S.agenda === 'pagar' ? 'Nova conta a pagar' : 'Novo lançamento'));
  document.querySelectorAll('[data-action="scope"]').forEach(b => b.classList.toggle('on', b.dataset.v === S.scope));
  const pend = scopeTx().filter(t => t.status === 'a_conciliar').length;   // igual à tela: sem contas arquivadas
  const bp = $('#b-conciliar'); if (bp) bp.textContent = pend || '';
  const v = $('#view'); if (!v) return;
  v.innerHTML = ({ inicio: viewInicio, lancamentos: viewLancamentos, conciliar: viewConciliar, agenda: viewAgenda, obras: viewObras, orcamentos: viewOrcamentos, mais: viewMais, fechamento: viewFechamento })[S.view]();
  if (S.view === 'inicio') notifyAlerts();
  if (S.view === 'mais') safe(carregarOF);
  if (S.view === 'lancamentos') ligarExtrato();
  if (S.view === 'agenda' && S.agenda === 'cartoes') ligarCartoes();
  if (S.view === 'fechamento') { const w = $('.fech-wrap'); if (w) w.scrollLeft = w.scrollWidth; }   // abre nos meses mais recentes
  ligarDobras();
  ligarAssistente();
}

function currentAlerts() {
  const hoje = L.todayISO();
  return [...L.budgetAlerts(metasDoMes(hoje)), ...L.spendingAlerts(scopeTx(), hoje)];
}
// metas são da casa: contam os gastos de todos (menos os privados que você não vê)
const metasDoMes = (hoje = L.todayISO()) => L.budgetProgress(S.budgets || [], S.transactions, L.monthKey(hoje), hoje);

function notifyAlerts() {
  // notificação do navegador (quando o app está aberto/instalado e a pessoa permitiu)
  const al = currentAlerts(); const sig = al.map(a => a.texto).join('|');
  if (!al.length || sig === S.alertSeen) return; S.alertSeen = sig;
  let seen = []; try { seen = JSON.parse(localStorage.getItem('alertas-vistos') || '[]'); } catch {}
  const novos = al.filter(a => !seen.includes(L.todayISO() + a.texto));
  if (!novos.length) return;
  try { localStorage.setItem('alertas-vistos', JSON.stringify([...seen, ...novos.map(a => L.todayISO() + a.texto)].slice(-200))); } catch {}
  if ('Notification' in window && Notification.permission === 'granted') {
    navigator.serviceWorker?.ready.then(r => r.showNotification('⚠️ Pico de gastos', { body: novos[0].texto, icon: ICONE_APP, tag: 'pico' }))
      .catch(() => {});
  }
}


// ================================================================ ciclos de receita (família)
// Ciclos da família: dois grupos por mês.
// Grupo 1: receitas dos dias 30 e 05 cobrem os gastos de 21 a 05. Grupo 2: receitas dos dias 15 e 20 cobrem os gastos de 06 a 20.
const FIM_CICLOS = [5, 20];
const GRUPO_RECEITAS = { 5: 'receitas dos dias 30 e 05', 20: 'receitas dos dias 15 e 20' };
function paydays() { return FIM_CICLOS; }
function ciclosCard() {
  const today = L.todayISO(), dias = paydays();
  const mk = L.monthKey(today);
  const futuros = L.virtualRecurring(S.recurring, S.transactions, L.addMonthKey(mk, 1), L.addMonthKey(mk, 2));
  const contas = new Set(S.accounts.filter(a => a.kind === 'conta').map(a => a.id));
  const { ciclos, atual } = L.payCycles(dias, [...S.transactions, ...futuros], today, { contas });
  if (atual < 0) return '';
  const c = ciclos[atual], ant = ciclos[atual - 1];
  const rest = L.diffDays(c.fim, today) + 1;
  const usado = c.receitaTotal ? Math.min(100, (c.gastos + c.previstos) / c.receitaTotal * 100) : 0;
  const prevPct = c.receitaTotal ? Math.min(100 - Math.min(100, c.gastos / c.receitaTotal * 100), c.previstos / c.receitaTotal * 100) : 0;
  const cats = Object.entries(c.porCategoria).sort((a, b) => b[1] - a[1]).slice(0, 6);
  const max = cats[0]?.[1] || 1;
  const hist = ciclos.filter(x => x.fim <= c.fim).reverse();
  const per = x => `${L.fmtDate(x.inicio)} a ${L.fmtDate(x.fim)}`;
  return `<section class="card ciclo" data-dobra="ciclo">
    <div class="row"><h3>Gastos de ${per(c)}</h3><small class="muted">família · ${GRUPO_RECEITAS[L.parseISO(c.pagamento).d] || 'receitas do período'}</small></div>
    <div class="grid3">
      <div><small>Receitas</small><b class="pos">${money(c.receitaTotal)}</b>${c.receitasPrevistas ? `<small>${money(c.receitasPrevistas)} a receber</small>` : ''}</div>
      <div><small>Gastos</small><b class="neg">${money(c.gastos)}</b>${c.previstos ? `<small>+ ${money(c.previstos)} previstos</small>` : ''}</div>
      <div><small>Sobra</small><b class="${c.saldo < 0 ? 'neg' : 'pos'}">${money(c.saldo)}</b><small>${rest} dia${rest > 1 ? 's' : ''} · ${money(Math.max(0, c.saldo) / rest)}/dia</small></div>
    </div>
    <div class="pbar"><i class="g" style="width:${c.receitaTotal ? Math.min(100, c.gastos / c.receitaTotal * 100) : 0}%"></i><i class="ap" style="width:${prevPct}%"></i></div>
    <small class="muted">${Math.round(usado)}% da receita já gasta ou comprometida${!S.recurring.some(r => r.kind === 'receita') ? ' · cadastre as receitas em Contas → Fixos para a previsão' : ''}</small>
    ${cats.length ? `<h4>Onde está indo (compare com o ciclo anterior)</h4>${cats.map(([k, v]) => { const a = ant?.porCategoria[k] || 0; return `<div class="bar"><span>${esc(k)}</span><i style="width:${Math.max(3, v / max * 100)}%"></i><b>${money(v)}${ant ? ` <small class="${v > a ? 'neg' : 'pos'}">${a ? (v > a ? '▲' : '▼') : 'novo'}</small>` : ''}</b></div>`; }).join('')}` : ''}
    <details><summary>Ciclos anteriores e receitas por data</summary>
      <table class="tbl"><thead><tr><th>Gastos de</th><th>Receitas</th><th>Gastos</th><th>Sobra</th></tr></thead><tbody>
      ${hist.map(x => `<tr><td>${per(x)}</td><td class="pos">${money(x.receitaTotal)}</td><td class="neg">${money(x.gastos + x.previstos)}</td><td class="${x.saldo < 0 ? 'neg' : ''}"><b>${money(x.saldo)}</b></td></tr>`).join('')}
      </tbody></table>
      <h4>Receitas deste ciclo</h4><ul class="list">${c.entradas.sort((a, b) => a.date.localeCompare(b.date)).map(t => `<li><span>${L.fmtDate(t.date)} · ${esc(t.description)} <small>· ${esc(memberName(ownerOf(t)))}</small></span><b class="pos">${money(t.amount)}</b></li>`).join('') || '<li class="muted">Nenhuma receita recebida ainda neste ciclo.</li>'}</ul>
    </details>
  </section>`;
}

// explica de onde vem cada número do topo da Início
function kpiModal(qual) {
  const k = S.kpi; if (!k) return;
  // n = valor numérico: verde se positivo, vermelho se negativo (gastos sempre vermelho)
  const linha = (t, v, cls = '', n = null) => `<div class="conta-l ${cls}"><span>${t}</span><b class="${n == null ? '' : n < 0 ? 'neg' : n > 0 ? 'pos' : ''}">${v}</b></div>`;
  const top = k.cats.slice(0, 4).map(([c, v]) => linha(esc(c), money(v), '', -1)).join('');
  const html = {
    gastos: `<h2>Gastos em ${k.nomeMes}</h2>
      <p class="small">Tudo o que saiu das contas em ${k.nomeMes}, já pago ou conciliado, <b>menos as entradas da mesma categoria</b> (estorno, devolução, reembolso). O cartão entra uma vez só, pela <b>fatura paga no mês</b> — as compras dele não somam de novo. É o mesmo número do Fechamento.</p>
      <div class="conta">${top}${k.cats.length > 4 ? linha(`outras ${k.cats.length - 4} categorias`, money(L.round2(k.totGasto - sum(k.cats.slice(0, 4).map(c => c[1])))), '', -1) : ''}${linha('Total', money(k.totGasto), 'tot', -1)}</div>
      ${k.agendadoMes ? `<p class="small muted">Ainda faltam <b>${money(k.agendadoMes)}</b> agendados para este mês (fixos e contas a pagar). Eles não estão no total até serem pagos.</p>` : ''}
      ${k.totAnt ? `<p class="small muted">No mês anterior foram ${money(k.totAnt)}.</p>` : ''}
      <p class="small muted">Não contam como gasto: transferência entre contas, investimentos e as compras do cartão uma a uma (elas já estão na fatura paga).</p>`,
    entradas: `<h2>Entradas em ${k.nomeMes}</h2>
      <p class="small">Dinheiro que <b>entrou no banco</b>, nas suas contas, com data em ${k.nomeMes}: salário, adiantamento, vale-transporte, rendimentos… Entrada numa categoria de gasto (um estorno no Mercado, por exemplo) não entra aqui: ela já abate o gasto dessa categoria.</p>
      <div class="conta">${linha('Total', money(k.entradas), 'tot', k.entradas)}</div>
      <p class="small muted">Não contam: transferência entre as suas próprias contas, provisões — mesmo marcadas como recebidas à mão, só contam quando o crédito aparecer no banco e empréstimo recebido, que é dinheiro emprestado e não receita${k.emprestimos ? ` (${money(k.emprestimos)} neste mês, mostrado no Resultado)` : ''}.</p>`,
    resultado: `<h2>Resultado de ${k.nomeMes}</h2>
      <p class="small">Quanto sobrou (ou faltou) no mês: o que entrou menos o que foi gasto. Empréstimo recebido não entra no resultado; ele aparece embaixo, na sobra de caixa.</p>
      <div class="conta">${linha('Entradas', money(k.entradas), '', k.entradas)}${linha('− Gastos', money(-k.totGasto), '', -1)}${linha('= Resultado', money(L.round2(k.entradas - k.totGasto)), 'tot', k.entradas - k.totGasto)}
        ${k.emprestimos ? linha('+ Empréstimo recebido', money(k.emprestimos), '', 1) + linha('= Sobra de caixa', money(L.round2(k.entradas - k.totGasto + k.emprestimos)), 'tot', k.entradas - k.totGasto + k.emprestimos) : ''}</div>
      <p class="small muted">Negativo quer dizer que o mês gastou mais do que entrou até agora — normal no começo do mês, antes do salário.</p>`,
    previsto: `<h2>Saldo no fim do mês</h2>
      <p class="small">Quanto deve sobrar nas contas no último dia do mês, se tudo o que está agendado acontecer.</p>
      <div class="conta">${linha(`Saldo hoje (${k.nContas} conta${k.nContas > 1 ? 's' : ''})`, money(k.saldo), '', k.saldo)}${linha('+ a receber até o fim do mês', money(k.receber), '', k.receber)}${linha('− contas a pagar e fixos', money(-k.pagar), '', -k.pagar)}${linha('− faturas do cartão a vencer', money(-k.faturas), '', -k.faturas)}${linha('= Saldo no fim do mês', money(k.previsto), 'tot', k.previsto)}</div>
      <p class="small muted">Os valores a receber e a pagar vêm da aba Contas (fixos, contas a pagar e recebimentos). Inclui o que já venceu e ainda não foi baixado.</p>`,
    saldo: `<h2>Saldo em conta hoje</h2><p class="small">Soma do saldo atual das suas contas (sem cartão de crédito). Com o Open Finance, é o saldo que o banco informou.</p>
      <div class="conta">${linha('Total', money(k.saldo), 'tot', k.saldo)}</div>`,
  }[qual];
  openModal(html + (qual === 'gastos' || qual === 'entradas' ? `<button class="primary block" data-action="kpi-extrato" data-v="${qual}">Ver os lançamentos</button>` : ''));
}

function viewInicio() {
  const accs = scopeAccounts(), contas = accs.filter(a => a.kind === 'conta'), cards = accs.filter(a => a.kind === 'cartao'), bens = accs.filter(a => a.kind === 'beneficio');
  const today = L.todayISO(), mk = L.monthKey(today);
  const contaIds = new Set(contas.map(a => a.id));
  const saldo = sum(contas.map(balance));
  // previstos do mês + o que já foi marcado como pago/recebido mas tem data futura (ainda não está no saldo)
  const prevRest = sum(S.transactions.filter(t => (t.status === 'previsto' || t.date > today) && contaIds.has(t.account_id) && L.monthKey(t.date) <= mk).map(t => t.amount));
  const allInv = cards.flatMap(c => invoices(c).map(i => ({ ...i, card: c })));
  const fatMes = allInv.filter(i => L.monthKey(i.dueDate) <= mk && i.remaining > 0.01);  // do mês e as que já venceram
  const previsto = L.round2(saldo + prevRest - sum(fatMes.map(i => i.remaining)));
  const tx = scopeTx(), pend = tx.filter(t => t.status === 'a_conciliar').length;

  const proximos = [
    ...tx.filter(t => t.status === 'previsto' && t.date >= today).map(t => ({ date: t.date, txt: t.description, v: t.amount, who: ownerOf(t) })),
    ...allInv.filter(i => i.remaining > 0.01 && i.dueDate >= today && L.diffDays(i.dueDate, today) <= 35)
      .map(i => ({ date: i.dueDate, txt: `Fatura ${i.card.name} (${STATUS_FAT[i.status].toLowerCase()})`, v: -i.remaining, who: i.card.owner_id })),
  ].sort((a, b) => a.date.localeCompare(b.date)).slice(0, 8);

  // números do mês escolhido no seletor (padrão: mês atual)
  const sel = S.inicioMes || mk, atual = sel === mk;
  // Gasto por categoria = saídas − entradas da categoria (estorno, devolução, reembolso).
  // Conta: pela data. Cartão: pelo mês da fatura (fechamento a fechamento), igual à fatura,
  // para o gasto de cartão do mês bater com o valor da fatura.
  const catGasto = new Set(catNomes('gasto'));
  const mesGasto = t => { const a = accById(t.account_id); return a?.kind === 'cartao' ? L.competenciaCartao(t.date, a.closing_day || 1, a.due_day || 8) : L.monthKey(t.date); };
  const entradaQueAbate = t => t.amount > 0 && (catGasto.has(t.category) || (accById(t.account_id)?.kind === 'cartao' && !!t.category));
  const gastosDoMes = k => { const o = {};
    for (const t of tx) {
      if (t.status === 'previsto' || L.NAO_GASTO.has(t.category) || mesGasto(t) !== k) continue;
      if (t.amount > 0 && !entradaQueAbate(t)) continue;
      const c = t.category || 'Sem categoria'; o[c] = (o[c] || 0) - t.amount;
    }
    for (const c of Object.keys(o)) { o[c] = L.round2(o[c]); if (o[c] <= 0.004) delete o[c]; }
    return o; };
  // gastos pelo regime de caixa: o cartão entra pela fatura paga no mês (igual ao Fechamento), não pelas compras
  const colunaMes = k => { const f = fechamentoDoAno(+k.slice(0, 4)), i = f.meses.indexOf(k), o = {};
    for (const [c, arr] of Object.entries(f.custos)) if (arr[i] > 0.004) o[c] = arr[i];
    return { custos: o, receitas: L.round2(Object.values(f.receitas).reduce((a, v) => a + v[i], 0)), emprestimos: L.round2(Object.values(f.financeiro).reduce((a, v) => a + v[i], 0)) }; };
  const colSel = colunaMes(sel);
  const porCat = colSel.custos, antCat = colunaMes(L.addMonthKey(sel, -1)).custos;
  const cats = Object.entries(porCat).sort((a, b) => b[1] - a[1]);
  const totGasto = L.round2(sum(cats.map(c => c[1]))), maxCat = cats[0]?.[1] || 1;
  const totAnt = L.round2(sum(Object.values(antCat)));
  // entrada em categoria de gasto já abate o gasto; entrada de empréstimo não é receita (vai à parte)
  const entradasMes = tx.filter(t => L.monthKey(t.date) === sel && t.status !== 'previsto' && !L.NAO_GASTO.has(t.category) && t.amount > 0 && contaIds.has(t.account_id) && !catGasto.has(t.category) && receitaDoBanco(t));
  const emprestimos = colSel.emprestimos, entradas = colSel.receitas;   // iguais ao Fechamento
  const agendadoMes = atual ? L.round2(-sum(tx.filter(t => L.monthKey(t.date) === sel && t.status === 'previsto' && t.amount < 0 && !L.NAO_GASTO.has(t.category)).map(t => t.amount))) : 0;
  const nomeMes = L.monthLabel(sel).split(' ')[0];
  const alerts = atual ? currentAlerts() : [];
  const nDup = fixosDup().length;
  const prevMes = S.transactions.filter(t => (t.status === 'previsto' || t.date > today) && contaIds.has(t.account_id) && L.monthKey(t.date) <= mk);
  S.kpi = { nomeMes, sel, atual, totGasto, totAnt, agendadoMes, entradas, emprestimos, saldo, previsto, cats,
    receber: L.round2(sum(prevMes.filter(t => t.amount > 0).map(t => t.amount))), pagar: L.round2(-sum(prevMes.filter(t => t.amount < 0).map(t => t.amount))),
    faturas: L.round2(sum(fatMes.map(i => i.remaining))), nContas: contas.length };
  const info = '<i class="kpi-i" aria-hidden="true">i</i>';

  if (!S.accounts.length) return `<section class="card"><h2>Vamos começar</h2>
    <p>Cadastre a conta e o cartão Nubank de cada um em <b>Mais → Contas e cartões</b>.</p>
    <button class="primary" data-action="account-new">Cadastrar conta ou cartão</button>
    ${isDemo ? '<button class="ghost" data-action="demo-seed">Ver com dados de exemplo</button>' : ''}</section>`;

  // próximos vencimentos (e recebimentos): o que está agendado, faturas e parcelas de empréstimo, vencidos primeiro
  const venc = fluxoEventos(2).ev.filter(e => L.diffDays(e.date, today) <= 30).sort((x, y) => x.date.localeCompare(y.date) || x.amount - y.amount);
  const aPagar30 = -sum(venc.filter(e => e.amount < 0).map(e => e.amount));
  const tipoV = e => ({ fixo: 'fixo', agenda: 'agendado', fatura: 'fatura do cartão', emprestimo: 'empréstimo' })[e.tipo] || '';
  // ✓ dá baixa à mão: agendado/fixo do mês → pago/recebido hoje; fatura → tela de pagamento da fatura
  const chk = e => e.id && podeMexer(accById(S.transactions.find(t => t.id === e.id)?.account_id))
    ? `<button class="chk" data-action="confirm" data-id="${e.id}" aria-label="${e.amount < 0 ? 'Marcar como pago' : 'Marcar como recebido'}">✓</button>`
    : !e.id && e.recurring_id && podeMexer(accById(e.account_id)) ? `<button class="chk" data-action="fixo-antecipar" data-id="${e.recurring_id}" data-v="${e.ref_month}" aria-label="Marcar como já pago (antecipado)">✓</button>`
    : e.tipo === 'fatura' && podeMexer(accById(e.card)) ? `<button class="chk" data-action="pay" data-card="${e.card}" data-v="${e.key}" aria-label="Pagar fatura">✓</button>`
    : '<span class="chk off" title="Dá baixa sozinho quando o banco trouxer"></span>';
  const icoV = e => e.tipo === 'fatura' ? iconeConta(accById(e.card), true)
    : e.tipo === 'emprestimo' ? iconeCategoria('Empréstimos e financiamentos', true)
    : iconeTx({ description: e.description, category: e.category, amount: e.amount }, accById(e.account_id));
  const liV = e => { const d = e.date < today ? 'atr' : e.date === today ? 'hoje' : '';
    const quando = d === 'hoje' ? '<b class="neg">hoje</b>' : d === 'atr' ? `<b class="neg">${L.fmtDate(e.date)} · vencido</b>` : L.fmtDate(e.date);
    const abrir = e.id ? `data-action="edit" data-id="${e.id}"` : e.recurring_id ? `data-action="rec-edit" data-id="${e.recurring_id}"`
      : e.tipo === 'fatura' ? `data-action="ver-cartao" data-id="${e.card}"` : `data-action="agenda" data-v="pagar"`;
    return `<li class="link" ${abrir}>${icoV(e)}<span class="tx"><b>${esc(e.description)}</b><small>${quando}${tipoV(e) ? ' · ' + tipoV(e) : ''}${S.scope === 'casa' && e.who ? ' · ' + esc(memberName(e.who)) : ''}</small></span><span class="vl ${e.amount < 0 ? 'neg' : 'pos'}">${e.amount > 0 ? '+' : ''}${money(e.amount)}</span>${chk(e)}</li>`; };
  const resMes = L.round2(entradas - totGasto), pctGasto = entradas ? Math.round(totGasto / entradas * 100) : null;
  return `
  <div class="monthnav"><button data-action="inicio-mes" data-v="-1" aria-label="Mês anterior">‹</button><b>${L.monthLabel(sel)}</b>
    <button data-action="inicio-mes" data-v="1" aria-label="Próximo mês" ${atual ? 'disabled' : ''}>›</button></div>
  ${!atual ? '<button class="ghost small voltar-mes" data-action="inicio-mes" data-v="0">Voltar para o mês atual</button>' : ''}
  ${nDup ? `<section class="card alert"><p class="small"><b>${nDup} fixo${nDup > 1 ? 's' : ''} lançado${nDup > 1 ? 's' : ''} duas vezes</b> (à mão e pelo banco).</p><button class="primary small" data-action="tab" data-v="conciliar">Ver e juntar</button></section>` : ''}
  <section class="card ini-hero" data-action="kpi" data-v="resultado">
    <small>Resultado de ${nomeMes}${info}</small>
    <b class="num ${resMes < 0 ? 'neg' : 'pos'}">${money(resMes)}</b>
    <div class="ini-barra"><i class="${pctGasto > 100 ? 'over' : ''}" style="width:${Math.min(100, pctGasto ?? 0)}%"></i></div>
    <small>${pctGasto == null ? 'sem entradas no mês ainda' : `${pctGasto}% da receita gasta`} · entrou ${money(entradas)} · saiu ${money(totGasto)}</small>
    ${emprestimos ? `<small class="muted" style="display:block;margin-top:.2rem">+ empréstimo recebido ${money(emprestimos)} (fora do resultado)</small>` : ''}
  </section>
  <section class="card ini-saldo" data-action="saldo-contas">
    <small class="muted">Saldo nas contas hoje${info}</small>
    <b class="num ${saldo < 0 ? 'neg' : ''}">${money(saldo)}</b>
    ${atual ? `<small class="muted">fim do mês previsto <b class="${previsto < 0 ? 'neg' : ''}">${money(previsto)}</b></small>` : ''}
  </section>
  ${pend ? `<button class="card banner" data-action="tab" data-v="conciliar">${pend} lançamento${pend > 1 ? 's' : ''} para conciliar →</button>` : ''}
  <section class="card"><div class="row"><h3>Próximos vencimentos</h3><small class="muted">30 dias · <b class="neg">${money(-aPagar30)}</b></small></div>
    ${venc.length ? `<ul class="venc">${venc.slice(0, 7).map(liV).join('')}</ul>` : '<p class="muted small">Nada vencendo nos próximos 30 dias.</p>'}
    <button class="ver-mais" data-action="agenda" data-v="pagar">Ver contas a pagar${venc.length > 7 ? ` (+${venc.length - 7})` : ''}</button></section>
`;
}

/** Saldo nas contas: o que compõe o total (conta por conta, com ícone) e os benefícios à parte. */
function saldoContasModal() {
  const accs = scopeAccounts(), contas = accs.filter(a => a.kind === 'conta'), bens = accs.filter(a => a.kind === 'beneficio');
  const li = a => `<li data-action="account-edit" data-id="${a.id}"><span class="lead">${iconeConta(a, true)}<span>${esc(a.name)}${S.scope === 'casa' ? ` <small>· ${esc(memberName(a.owner_id))}</small>` : ''}${a.balance_at ? `<br><small class="muted">atualizado ${L.fmtDate(L.todayISO(new Date(a.balance_at)))}</small>` : ''}</span></span><b class="${balance(a) < 0 ? 'neg' : ''}">${money(balance(a))}</b></li>`;
  openModal(`<h2>Saldo nas contas</h2>
    <ul class="list">${contas.map(li).join('') || '<li class="muted">Nenhuma conta</li>'}</ul>
    <div class="conta-l tot" style="display:flex;justify-content:space-between;padding:.6rem 0;border-top:1px solid var(--line-2);font-weight:600"><span>Total</span><b>${money(sum(contas.map(balance)))}</b></div>
    ${bens.length ? `<h3 class="sub">Benefícios <small class="muted">(não entram no total)</small></h3><ul class="list">${bens.map(li).join('')}</ul>` : ''}
    <button class="ghost" data-action="kpi" data-v="previsto">Ver saldo previsto no fim do mês</button>`);
}

function monthNav() {
  return `<div class="monthnav"><button data-action="month" data-v="-1">‹</button><b>${L.monthLabel(S.month)}</b><button data-action="month" data-v="1">›</button></div>`;
}
// ---------------- Extrato: busca, filtros e total por dia
const normTxt = x => String(x ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const DIAS_SEM = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const contaNoTotal = t => t.status !== 'previsto' && !L.NAO_GASTO.has(t.category);
function extratoFiltrados() {
  const q = normTxt(S.busca || '').trim();
  let tx = scopeTx();
  // o Extrato mostra só o que veio do banco (benefício não tem banco ligado: vale o que entrou pelo atalho/à mão)
  S.extManuais = tx.filter(t => !doBanco(t) && (!q ? L.monthKey(t.date) === S.month : true)).length;
  if (!S.extVerManuais) tx = tx.filter(doBanco);
  if (!q) tx = tx.filter(t => L.monthKey(t.date) === S.month);        // com busca, procura em todos os meses
  const cartaoSel = String(S.owner || '').startsWith('cartao:') ? S.owner.slice(7) : null;
  if (cartaoSel) tx = tx.filter(t => t.account_id === cartaoSel);
  else {
    // lançamentos do cartão ficam no botão do cartão (a busca e o filtro de conta continuam achando tudo)
    if (!q && !S.fAcc) tx = tx.filter(t => accById(t.account_id)?.kind !== 'cartao');
    if (S.scope === 'casa' && S.owner && S.owner !== 'todos') tx = tx.filter(t => ownerOf(t) === S.owner);
  }
  if (S.fCat) tx = tx.filter(t => S.fCat === '__sem' ? !t.category : t.category === S.fCat);
  if (S.fAcc) tx = tx.filter(t => t.account_id === S.fAcc);
  // todas as palavras, em qualquer ordem ("joao pix" acha "Transferência enviada pelo Pix - JOÃO")
  const palavras = q.split(/\s+/).filter(Boolean);
  if (q) tx = tx.filter(t => { const alvo = normTxt([t.description, t.category, accById(t.account_id)?.name, memberName(ownerOf(t)), projName(t.project_id),
    String(Math.abs(t.amount)).replace('.', ','), money(Math.abs(t.amount))].join(' ')); return palavras.every(p => alvo.includes(p)); });
  return tx.sort((a, b) => b.date.localeCompare(a.date) || (b.created_at || '').localeCompare(a.created_at || ''));
}
function extratoResultado() {
  const tx = extratoFiltrados();
  // mesma regra da Início: entrada = receita que entrou no banco (conta corrente); estorno abate o gasto;
  // pagamento de fatura, transferência e investimento não são entrada nem gasto
  const catGasto = new Set(catNomes('gasto'));
  const ehEntrada = t => t.amount > 0 && contaNoTotal(t) && accById(t.account_id)?.kind === 'conta' && !catGasto.has(t.category) && receitaDoBanco(t) && !L.EMPRESTIMO_RECEBIDO.test(t.category || '');
  const ehGasto = t => (t.status !== 'previsto' && pagouFatura(t)) || (contaNoTotal(t) && (t.amount < 0 || (!ehEntrada(t) && (catGasto.has(t.category) || accById(t.account_id)?.kind === 'cartao'))));
  const ent = sum(tx.filter(ehEntrada).map(t => t.amount));
  const sai = sum(tx.filter(ehGasto).map(t => t.amount));
  const lista = S.fTipo === 'saida' ? tx.filter(ehGasto) : S.fTipo === 'entrada' ? tx.filter(ehEntrada) : tx;
  const dias = new Map();
  for (const t of lista) { if (!dias.has(t.date)) dias.set(t.date, []); dias.get(t.date).push(t); }
  const blocos = [...dias].map(([d, ts]) => {
    const tot = sum(ts.filter(t => contaNoTotal(t) || (t.status !== 'previsto' && pagouFatura(t))).map(t => t.amount));
    const { y, m, d: dd } = L.parseISO(d);
    const sem = DIAS_SEM[new Date(Date.UTC(y, m - 1, dd)).getUTCDay()];
    return `<div class="dia"><span>${sem}, ${L.fmtDate(d)}${S.busca ? `/${String(y).slice(2)}` : ''}</span><b class="${tot < 0 ? 'neg' : tot > 0 ? 'pos' : 'muted'}">${tot ? money(tot) : '—'}</b></div><ul class="txlist">${ts.map(t => txRow(t)).join('')}</ul>`;
  }).join('');
  const dica = v => S.fTipo === v ? 'toque para ver tudo' : 'toque para filtrar';
  return `<div class="grid2"><div class="card kpi filtro-tipo ${S.fTipo === 'entrada' ? 'on' : ''}" data-action="ext-tipo" data-v="entrada"><small>Entradas</small><b class="pos">${money(ent)}</b><small>${dica('entrada')}</small></div><div class="card kpi filtro-tipo ${S.fTipo === 'saida' ? 'on' : ''}" data-action="ext-tipo" data-v="saida"><small>Gastos</small><b class="neg">${money(sai)}</b><small>${dica('saida')}</small></div></div>
    ${S.fTipo ? `<p class="small muted">Mostrando só as <b>${S.fTipo === 'saida' ? 'saídas' : 'entradas'}</b> (${lista.length}) · <a href="#" data-action="ext-tipo" data-v="${S.fTipo}">ver tudo</a></p>` : ''}
    ${S.busca ? `<p class="small muted">${tx.length} resultado(s) procurando em <b>todos os meses</b>${tx.length ? ` · de ${L.fmtDate(tx.at(-1).date)}/${tx.at(-1).date.slice(2, 4)} a ${L.fmtDate(tx[0].date)}/${tx[0].date.slice(2, 4)}` : ''}${S.scope !== 'casa' ? ' · só nas suas contas (toque em "Da casa" para incluir todos)' : ''}</p>` : ''}
    <div class="card txlist">${blocos || `<p class="muted pad">${S.busca || S.fCat || S.fAcc || S.fTipo ? 'Nada encontrado com esses filtros.' : 'Nenhum lançamento neste mês.'}</p>`}</div>
    ${S.extManuais ? `<p class="small muted pad">Só lançamentos que vieram do banco. <a href="#" data-action="ext-manuais">${S.extVerManuais ? 'Esconder' : 'Ver também'} os ${S.extManuais} lançados à mão / previstos</a></p>` : ''}`;
}
function viewLancamentos() {
  // contas (todos / cada pessoa) e, ao lado, cada cartão: os lançamentos do cartão ficam só no botão dele
  const cartoesExt = scopeAccounts().filter(a => a.kind === 'cartao');
  const opcoes = [...(S.scope === 'casa' ? [['todos', 'Todos'], ...S.members.map(m => [m.id, m.name])] : [['todos', 'Minhas contas']]),
    ...cartoesExt.map(c => ['cartao:' + c.id, (S.scope === 'casa' && cartoesExt.length > 1 ? `${c.name} · ${memberName(c.owner_id)}` : c.name)])];
  const chips = `<div class="chips scroll">${opcoes.map(([v, n]) => `<button data-action="owner" data-v="${v}" class="${(S.owner || 'todos') === v ? 'on' : ''}${v.startsWith('cartao:') ? ' chip-cartao' : ''}">${esc(n)}</button>`).join('')}</div>`;
  const usadas = [...new Set(scopeTx().map(t => t.category).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  const contas = scopeAccounts();
  const filtros = S.busca || S.fCat || S.fAcc || S.fTipo;
  return `${assistenteBox()}${S.busca ? '' : monthNav()}${chips}
  <div class="filtros">
    <input type="search" id="busca" placeholder="🔎 Buscar (ex.: pedreiro, ifood, 45,90)" value="${esc(S.busca || '')}" autocomplete="off" enterkeyhint="search">
    <div class="grid2">
      <select id="fcat"><option value="">Todas as categorias</option><option value="__sem" ${S.fCat === '__sem' ? 'selected' : ''}>Sem categoria</option>${usadas.map(c => `<option ${S.fCat === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>
      <select id="facc2"><option value="">Todas as contas</option>${contas.map(a => `<option value="${a.id}" ${S.fAcc === a.id ? 'selected' : ''}>${esc(a.name)}${S.scope === 'casa' ? ' · ' + esc(memberName(a.owner_id)) : ''}</option>`).join('')}</select>
    </div>
    ${filtros ? '<button class="ghost small" data-action="limpar-filtros">Limpar filtros</button>' : ''}
  </div>
  <div id="extrato-res">${extratoResultado()}</div>`;
}
function ligarExtrato() {
  const b = $('#busca'); if (!b) return;
  b.addEventListener('input', debounce(() => {
    const tinhaBusca = !!S.busca; S.busca = b.value;
    if (!!S.busca !== tinhaBusca) { render(); const nb = $('#busca'); nb.focus(); nb.setSelectionRange(nb.value.length, nb.value.length); }
    else $('#extrato-res').innerHTML = extratoResultado();
  }, 200));
  $('#fcat').addEventListener('change', e => { S.fCat = e.target.value; render(); });
  $('#facc2').addEventListener('change', e => { S.fAcc = e.target.value; render(); });
}

// contexto do assistente conciliador (regras, histórico, categorias e nomes da família)
function ctxConciliador() {
  const pessoas = S.members.flatMap(m => { const n = String(m.name || '').trim(); return n ? [n, n.split(/\s+/)[0]] : []; });
  return { rules: new Map(S.rules.map(r => [r.merchant_key, r.category])), historico: L.historicoCategorias(S.transactions), palavras: L.aprenderPalavras(S.transactions),
    categorias: [...catNomes('gasto'), ...catNomes('receita')], pessoas,
    donoNome: t => { const n = String(S.members.find(m => m.id === ownerOf(t))?.name || '').trim(); return n ? [n, n.split(/\s+/)[0]] : []; } };
}
const FONTE_SUG = { 'padrão': 'padrão da família', dia: 'transferência sua, pelo dia do mês', regra: 'regra aprendida', 'histórico': 'como vocês já classificaram', 'movimentação': 'movimentação entre contas', loja: 'pelo nome da loja', parecido: 'parecido com lojas que vocês já classificaram', tipo: 'pelo tipo de entrada' };
function viewConciliar() {
  const today = L.todayISO();
  const tx = scopeTx();   // contas e cartões arquivados não aparecem
  // aba Conta x Cartão de crédito: as compras do cartão ficam separadas
  const ehCartao = t => accById(t.account_id)?.kind === 'cartao';
  const todosPend = tx.filter(t => t.status === 'a_conciliar');
  const nCartao = todosPend.filter(ehCartao).length, nConta = todosPend.length - nCartao;
  if (!S.concAba) S.concAba = nConta || !nCartao ? 'conta' : 'cartao';
  if (S.concCartao && !S.accounts.some(a => a.id === S.concCartao)) S.concCartao = '';
  const naAba = t => (S.concAba === 'cartao') === ehCartao(t) && (S.concAba !== 'cartao' || !S.concCartao || t.account_id === S.concCartao);
  const pend = todosPend.filter(naAba).sort((a, b) => b.date.localeCompare(a.date));
  const venc = tx.filter(t => t.status === 'previsto' && t.date < today && naAba(t)).sort((a, b) => a.date.localeCompare(b.date));
  const abas = `<div class="seg wide sub">${[['conta', `Conta${nConta ? ` (${nConta})` : ''}`], ['cartao', `Cartão de crédito${nCartao ? ` (${nCartao})` : ''}`]]
    .map(([k, t]) => `<button data-action="conc-aba" data-v="${k}" class="${S.concAba === k ? 'on' : ''}">${t}</button>`).join('')}</div>
    ${S.concAba === 'cartao' && nCartao ? (() => { const cs = [...new Set(todosPend.filter(ehCartao).map(t => t.account_id))].map(accById).filter(Boolean);
      return cs.length > 1 || S.concCartao ? `<div class="chips">${[['', 'Todos os cartões'], ...cs.map(c => [c.id, c.name + (S.scope === 'casa' ? ' · ' + memberName(c.owner_id) : '')])]
        .map(([id, n]) => `<button data-action="conc-cartao" data-id="${id}" class="${(S.concCartao || '') === id ? 'on' : ''}">${esc(n)}</button>`).join('')}</div>` : ''; })() : ''}`;
  const grupos = L.gruposConciliar(pend, ctxConciliador());
  S.gruposConc = grupos;
  // entrada/saída avulsa: pode ser um recebimento ou pagamento previsto (salário do dia 30, conta agendada...)
  for (const g of grupos) {
    const t0 = g.itens[0], dono = accById(t0.account_id)?.owner_id;
    g.cands = g.itens.length === 1 ? L.previstosCandidatos(t0, S.transactions.filter(p => !dono || ownerOf(p) === dono)) : [];
    g.pre = L.previstoProvavel(t0, g.cands);
  }
  const comSug = grupos.filter(g => g.sugestao && !g.pre), qtdSug = comSug.reduce((n, g) => n + g.itens.length, 0);
  const grupo = (g, i) => {
    const t0 = g.itens[0], a = accById(t0.account_id) || {}, n = g.itens.length;
    const datas = n > 1 ? `${L.fmtDate(g.itens.at(-1).date)} a ${L.fmtDate(t0.date)}` : L.fmtDate(t0.date);
    const fechado = S.concRecolhido && !S.concAbertos.has(g.key + Math.sign(g.total));
    const cands = g.cands, pre = g.pre;
    const catIni = g.sugestao?.category || t0.category || pre?.category || '';
    const tit = tituloLanc(t0.description);
    return `<form class="concil${fechado ? ' fechado' : ''}" data-grupo="${i}">
      <div class="row cab" data-action="conc-abre" data-v="${esc(g.key + Math.sign(g.total))}"><div class="lead">${iconeTx({ ...t0, category: g.sugestao?.category || t0.category }, a)}<div><strong>${esc(tit.t)}</strong>
        <small>${n > 1 ? `<b>${n}×</b> · ` : ''}${datas}${tit.tipo ? ' · ' + esc(tit.tipo) : ''} · ${esc(a.name || '')}${S.scope === 'casa' ? ' · ' + esc(memberName(a.owner_id)) : ''}</small>
        ${g.sugestao && !fechado ? `<small class="sug" title="${esc(FONTE_SUG[g.sugestao.fonte] || '')}">✨ ${esc(g.sugestao.category)}</small>` : ''}</div></div>
        <b class="${g.total < 0 ? 'neg' : 'pos'}">${money(g.total)}${fechado ? `<small class="sug-mini">${g.sugestao ? esc(g.sugestao.category) : 'sem sugestão'}</small>` : ''}</b></div>
      ${cands.length ? `<label class="prev-sel">${t0.amount > 0 ? 'É o recebimento de' : 'É o pagamento de'}<select name="prev">
        <option value="">— nenhum (só classificar) —</option>${cands.map(p => `<option value="${p.id}" ${pre && pre.id === p.id ? 'selected' : ''}>${esc(p.description)} · ${L.fmtDate(p.date)} · ${money(p.amount)}</option>`).join('')}</select></label>` : ''}
      <div class="row">${catSelect({ value: catIni, tipo: t0.amount > 0 ? 'receita' : 'gasto', required: !cands.length, vazio: cands.length ? 'Categoria do previsto' : 'Escolha a categoria' })}
      <button class="primary small">${n > 1 ? `Conciliar ${n}` : 'Conciliar'}</button></div>
      ${S.projects.length || (g.key && !g.key.includes('-')) ? `<details class="mais-op"><summary>mais opções</summary>
        ${S.projects.length ? `<label class="small muted">Obra<select name="proj">${projOptions(t0.project_id)}</select></label>` : ''}
        ${g.key && !g.key.includes('-') ? `<label class="check"><input type="checkbox" name="lembrar" checked> Fazer sozinho nas próximas vezes</label>` : ''}</details>` : ''}
      ${n > 1 ? `<details class="itens"><summary>ver os ${n}</summary><ul class="txlist">${g.itens.map(t => `<li class="tx" data-action="edit" data-id="${t.id}"><div class="tx-main"><strong>${esc(t.description)}</strong><small>${L.fmtDate(t.date)}</small></div><div class="amt ${t.amount < 0 ? 'neg' : 'pos'}">${money(t.amount)}</div></li>`).join('')}</ul></details>` : ''}
    </form>`;
  };
  const dups = fixosDup();
  const sus = (S.dupSuspeitos || []).filter(p => S.transactions.some(t => t.id === p.manual.id));
  const susCard = sus.length ? `<section class="card alert"><h3>Possível duplicado</h3><p class="small muted">Você lançou à mão e o banco trouxe um lançamento com o mesmo valor e data próxima, mas com outro nome. Confira:</p>
    ${sus.map(p => `<div class="dup-par"><ul class="txlist">${txRow(p.manual)}${txRow(p.banco)}</ul><div class="row end acts"><button class="small ghost" data-action="dupm-nao" data-id="${p.manual.id}" data-v="${p.banco.id}">São diferentes</button><button class="small primary" data-action="dupm-sim" data-id="${p.manual.id}" data-v="${p.banco.id}">É o mesmo (apagar o manual)</button></div></div>`).join('')}</section>` : '';
  const dupCard = dups.length ? `<section class="card alert dup-fixo"><h3>Fixo lançado duas vezes?</h3>
    <p class="small">O banco trouxe ${dups.length > 1 ? 'estes pagamentos' : 'este pagamento'} e o fixo também foi baixado à mão. Ao juntar, fica só o do banco (com a categoria do fixo) e o lançado à mão sai.</p>
    ${dups.map(p => `<div class="par"><ul class="txlist">${txRow(p.fixo)}${txRow(p.banco)}</ul><div class="row end"><button class="small ghost" data-action="dup-nao" data-id="${p.fixo.id}">Não é o mesmo</button><button class="primary small" data-action="dup-juntar" data-id="${p.fixo.id}">Juntar</button></div></div>`).join('')}
    ${dups.length > 1 ? `<button class="primary" data-action="dup-juntar" data-id="">Juntar os ${dups.length}</button>` : ''}</section>` : '';
  return `${abas}${susCard}${S.concAba === 'conta' ? dupCard : ''}${pend.length ? `<section class="card assist-conc">
      <div class="row"><h3>Assistente conciliador</h3><small class="muted">${pend.length} pendente${pend.length > 1 ? 's' : ''}</small></div>
      ${qtdSug ? `<p class="small">Já sei a categoria de <b>${qtdSug} de ${pend.length}</b> lançamentos (${comSug.length} loja${comSug.length > 1 ? 's' : ''}). Confira abaixo e aceite tudo de uma vez — as próximas compras nesses lugares já chegam conciliadas.</p>
        <button class="primary" data-action="conc-tudo">Aceitar ${qtdSug} sugest${qtdSug > 1 ? 'ões' : 'ão'}</button>`
      : '<p class="small muted">Não reconheci estes lançamentos. Escolha a categoria de cada loja uma vez e o app aprende.</p>'}
      ${grupos.length < pend.length ? `<p class="small muted">Agrupei ${pend.length} lançamentos em ${grupos.length} lojas/pessoas para você classificar menos.</p>` : ''}
    </section>` : ''}
  <section class="card"><div class="row"><h3>Para conciliar</h3>${grupos.length ? `<button class="small ghost" data-action="conc-recolher">${S.concRecolhido ? 'Expandir tudo' : 'Recolher tudo'}</button>` : ''}</div>
    ${grupos.length ? `<div class="chips">${[['todos', `Todos (${grupos.length})`], ['com', `Com sugestão (${comSug.length})`], ['sem', `Sem sugestão (${grupos.length - comSug.length})`]]
      .map(([k, t]) => `<button class="${S.concFiltro === k ? 'on' : ''}" data-action="conc-filtro" data-v="${k}">${t}</button>`).join('')}</div>` : ''}
    ${grupos.map((g, i) => S.concFiltro === 'com' && !g.sugestao || S.concFiltro === 'sem' && g.sugestao ? '' : grupo(g, i)).join('')
      || (grupos.length ? '<p class="muted small">Nada neste filtro.</p>' : `<p class="muted">${S.concAba === 'cartao' ? 'Nenhuma compra do cartão para conciliar.' : 'Tudo conciliado na conta.'}</p>`)}</section>
  ${venc.length ? `<section class="card"><h3>Previstos que já venceram</h3><p class="muted small">Confirme se foram pagos/recebidos, ou ajuste o valor.</p><ul class="txlist">${venc.map(t => txRow(t, `<div class="row end"><button class="small" data-action="edit" data-id="${t.id}">Ajustar</button><button class="primary small" data-action="confirm" data-id="${t.id}">Confirmar</button></div>`)).join('')}</ul></section>` : ''}`;
}

// ---------------- Benefícios (Flash, Alelo...): saldo informado menos o que foi pago com o iPhone
function viewBeneficios() {
  const bens = scopeAccounts().filter(a => a.kind === 'beneficio');
  if (!bens.length) return `<section class="card"><p>Nenhum cartão de benefício cadastrado.</p><p class="small muted">Cadastre em Mais → Contas e cartões, tipo <b>Benefício</b>, com o nome do cartão como aparece na Carteira do iPhone.</p><button class="primary" data-action="account-new">Cadastrar benefício</button></section>`;
  const topo = `<div class="row end ben-topo"><button class="small ghost" data-action="ben-recolher">${S.benRecolhido ? 'Mostrar lançamentos' : 'Recolher lançamentos'}</button></div>`;
  return topo + bens.map(a => {
    const sal = balance(a), ref = a.balance_at ? new Date(a.balance_at) : null;
    // só de hoje em diante: nada anterior ao cadastro do benefício (ou ao saldo informado)
    const desde = L.todayISO(new Date(Math.max(Date.parse(a.created_at || 0) || 0, ref ? ref.getTime() : 0) || Date.now()));
    const movs = S.transactions.filter(t => t.account_id === a.id && t.status !== 'previsto' && t.date >= desde).sort((x, y) => y.date.localeCompare(x.date) || (y.created_at || '').localeCompare(x.created_at || ''));
    const gastoDesde = ref ? -sum(movs.filter(t => t.amount < 0 && (t.date > L.todayISO(ref) || (t.date === L.todayISO(ref) && t.created_at && Date.parse(t.created_at) > ref.getTime()))).map(t => t.amount)) : 0;
    return `<section class="card ben" id="ben-${a.id}">
      <div class="row"><h3 class="lead">${iconeConta(a, true)}<span>${esc(a.name)}${S.scope === 'casa' ? ` <small>· ${esc(memberName(a.owner_id))}</small>` : ''}</span></h3><button class="small" data-action="ben-saldo" data-id="${a.id}">Informar saldo</button></div>
      <div class="invhead"><div><small>Saldo agora</small><b class="${sal < 0 ? 'neg' : 'pos'}">${money(sal)}</b>
        <small>${ref ? `saldo de ${money(a.initial_balance)} informado em ${L.fmtDate(L.todayISO(ref))}${gastoDesde ? ` · gasto desde então ${money(gastoDesde)}` : ''}` : 'informe o saldo para começar'}</small></div></div>
      ${a.wallet_name ? '' : '<p class="small warn">⚠️ Preencha "Nome do cartão na Carteira do iPhone" (toque em Informar saldo → Editar) para os pagamentos entrarem aqui.</p>'}
      ${movs.length ? `<details class="ben-lista" ${S.benRecolhido ? '' : 'open'}><summary>${movs.length} pagamento${movs.length > 1 ? 's' : ''} · ${money(-sum(movs.filter(t => t.amount < 0).map(t => t.amount)))}</summary>
        <ul class="txlist">${movs.slice(0, 60).map(t => txRow(t)).join('')}</ul></details>`
      : '<ul class="txlist"><li class="muted pad">Nenhum pagamento ainda. Os pagamentos com o iPhone entram aqui na hora.</li></ul>'}
    </section>`;
  }).join('') + `<p class="small muted pad">Cada pagamento feito com o iPhone (Apple Pay) usando estes cartões entra aqui na hora e desconta do saldo. Compras com o cartão físico não chegam ao app: lance à mão ou corrija o saldo.</p>`;
}
function beneficioSaldoForm(a) {
  openModal(`<h2>${iconeConta(a, true)} ${esc(a.name)}</h2><form>
    <label>Saldo do benefício agora<input name="saldo" inputmode="decimal" required value="${a.balance_at ? String(balance(a)).replace('.', ',') : ''}" placeholder="0,00"></label>
    <p class="small muted">Veja o saldo no app da ${esc(a.name)} e digite aqui. A partir de agora, cada pagamento com o iPhone desconta deste valor. Quando cair a recarga do mês, é só informar o saldo novo.</p>
    <button class="primary" value="salvar">Salvar saldo</button>
    <button class="ghost" value="editar" formnovalidate>Editar cartão (nome, nome na Carteira)</button></form>`, async fd => {
    if (fd._submitter === 'editar') { setTimeout(() => accountForm(a), 50); return; }
    const alvo = L.round2(L.parseMoney(fd.saldo || '0')), hoje = L.todayISO();
    const futuros = sum(S.transactions.filter(t => t.account_id === a.id && t.status !== 'previsto' && t.date > hoje).map(t => t.amount));
    await db.update('accounts', a.id, { initial_balance: L.round2(alvo - futuros), balance_at: new Date().toISOString() });
    toast(`Saldo da ${a.name}: ${money(alvo)}`);
  });
}

// ordem e busca das compras do cartão
const ORDENS_CARTAO = [['data', 'Mais recentes'], ['maior', 'Maior → menor'], ['menor', 'Menor → maior']];
function ordenarCompras(lista) {
  const o = S.cardOrdem || 'data';
  return [...lista].sort((a, b) => o === 'maior' ? Math.abs(b.amount) - Math.abs(a.amount) : o === 'menor' ? Math.abs(a.amount) - Math.abs(b.amount) : b.date.localeCompare(a.date));
}
const bateBusca = (t, q) => { const alvo = normTxt([t.description, t.category, money(Math.abs(t.amount)), String(Math.abs(t.amount)).replace('.', ',')].join(' ')); return q.split(/\s+/).filter(Boolean).every(p => alvo.includes(p)); };
function viewCartoes() {
  const cards = scopeAccounts().filter(a => a.kind === 'cartao');
  if (!cards.length) return `<section class="card"><p>Nenhum cartão cadastrado.</p><button class="primary" data-action="account-new">Cadastrar cartão</button></section>`;
  const filtros = `<div class="filtros"><input type="search" id="cartao-busca" placeholder="🔎 Buscar compra (ex.: sodimac, uber, 89,90)" value="${esc(S.cardBusca || '')}" autocomplete="off" enterkeyhint="search">
    <div class="chips">${ORDENS_CARTAO.map(([k, t]) => `<button data-action="cartao-ordem" data-v="${k}" class="${(S.cardOrdem || 'data') === k ? 'on' : ''}">${t}</button>`).join('')}</div></div>`;
  return filtros + `<div id="cartoes-res">${cartoesResultado(cards)}</div>`;
}
/** De onde vem o total da fatura e, na fechada, se a soma das compras bate com o banco. */
function notaFatura(f, c) {
  if (f.oficial) {
    const d = L.round2(f.total - f.soma);
    return `<small class="muted">✓ total oficial do banco${Math.abs(d) > 0.01 ? ` · compras no app somam ${money(f.soma)} (diferença ${money(d)})` : ' · igual à soma das compras'}</small>`;
  }
  return f.items.some(t => t.external_id) ? `<small class="muted">${f.status === 'aberta' ? 'soma das compras que o banco já mandou; o total oficial chega quando a fatura fechar' : 'soma das compras do app'}</small>` : '';
}
function cartoesResultado(cards = scopeAccounts().filter(a => a.kind === 'cartao')) {
  const q = normTxt(S.cardBusca || '').trim();
  return cards.map(c => {
    const inv = invoices(c);
    const atual = inv.find(i => i.status === 'aberta') || inv.at(-1);
    const selKey = S.cardInv[c.id] || atual.key, sel = inv.find(i => i.key === selKey) || atual;
    const shown = inv.filter(i => i.key >= L.addMonthKey(atual.key, -4) || i.remaining > 0.01);
    const nPend = S.transactions.filter(t => t.account_id === c.id && t.status === 'a_conciliar').length;
    return `<section class="card" id="cartao-${c.id}">
      <div class="row cart-head"><h3 class="lead">${iconeConta(c, true)}<span>${esc(c.name)}${S.scope === 'casa' ? ` <small>· ${esc(memberName(c.owner_id))}</small>` : ''}</span></h3><small class="muted">${c.closing_day ? `fecha dia ${c.closing_day} · ` : ''}vence dia ${c.due_day || '?'}</small></div>
      ${nPend ? `<button class="card banner" data-action="conc-cartao" data-id="${c.id}">${nPend} compra${nPend > 1 ? 's' : ''} deste cartão para conciliar →</button>` : ''}
      <div class="chips scroll">${shown.map(i => `<button data-action="inv" data-card="${c.id}" data-v="${i.key}" class="${i.key === sel.key ? 'on' : ''} st-${i.status}">${L.monthLabel(i.key).split(' ')[0].slice(0, 3)}/${i.key.slice(2, 4)}<br><small>${money(i.total)}</small></button>`).join('')}</div>
      <div class="invhead"><div><small>Fatura de ${L.monthLabel(sel.key)} · <span class="st-${sel.status}">${STATUS_FAT[sel.status]}</span></small>
        <b>${money(sel.total)}</b><small>fecha ${L.fmtDate(sel.closeDate)} · vence ${L.fmtDate(sel.dueDate)}${sel.paid ? ` · pago ${money(sel.paid)}` : ''}</small>${notaFatura(sel, c)}</div>
        ${sel.remaining > 0.01 && podeMexer(c) ? `<button class="primary small" data-action="pay" data-card="${c.id}" data-v="${sel.key}">Pagar</button>` : ''}</div>
      ${q ? (() => { const achou = ordenarCompras(inv.flatMap(i => i.items).filter(t => bateBusca(t, q)));
          return `<p class="small muted">${achou.length} compra${achou.length === 1 ? '' : 's'} com "${esc(S.cardBusca.trim())}" em <b>todas as faturas</b>${achou.length ? ` · total ${money(-sum(achou.map(t => t.amount)))}` : ''}</p>
            <ul class="txlist">${achou.map(t => txRow(t)).join('') || '<li class="muted pad">Nada encontrado neste cartão.</li>'}</ul>`; })()
        : `<ul class="txlist">${ordenarCompras(sel.items).map(t => txRow(t)).join('') || '<li class="muted pad">Sem compras nesta fatura.</li>'}</ul>`}
    </section>`;
  }).join('');
}
function ligarCartoes() {
  const b = $('#cartao-busca'); if (!b) return;
  b.addEventListener('input', debounce(() => { S.cardBusca = b.value; const r = $('#cartoes-res'); if (r) { r.innerHTML = cartoesResultado(); ligarDobras(); } }, 200));
}

function viewFixos() {
  const ids = scopeIds(), mk = L.monthKey(L.todayISO());
  const recs = S.recurring.filter(r => ids.has(r.account_id)).sort((a, b) => a.day - b.day);
  const st = r => { const t = S.transactions.find(t => t.recurring_id === r.id && t.ref_month === mk); return !t ? '' : t.status === 'previsto' ? '<i class="b prev">previsto</i>' : '<i class="b ok">✓ este mês</i>'; };
  const li = r => `<li data-action="rec-edit" data-id="${r.id}" class="${r.active ? '' : 'off'}"><span>dia ${r.day} · <b>${esc(r.description)}</b><br><small>${esc(accById(r.account_id)?.name || '')}${S.scope === 'casa' ? ' · ' + esc(memberName(accById(r.account_id)?.owner_id)) : ''} · ${esc(r.category || '')}${r.por_dia ? `<br>${esc(textoPorDia(r.por_dia, mk))}` : ''}</small> ${st(r)}</span><b class="${r.kind === 'receita' ? 'pos' : 'neg'}">${money(r.kind === 'receita' ? L.valorFixo(r, mk) : -L.valorFixo(r, mk))}</b></li>`;
  const rec = recs.filter(r => r.kind === 'receita'), desp = recs.filter(r => r.kind === 'despesa');
  // fixos com número de parcelas: viram contas a pagar mês a mês, mas aparecem aqui agrupados
  const parc = new Map();
  for (const t of S.transactions) {
    if (t.source !== 'agenda' || !t.installment || !ids.has(t.account_id)) continue;
    const base = t.description.replace(/\s*\(\d+\/\d+\)\s*$/, ''), k = t.account_id + '|' + base + '|' + t.installment.split('/')[1];
    if (!parc.has(k)) parc.set(k, { base, conta: accById(t.account_id), n: +t.installment.split('/')[1], itens: [] });
    parc.get(k).itens.push(t);
  }
  const parcs = [...parc.values()].map(g => { const pend = g.itens.filter(t => t.status === 'previsto').sort((a, b) => a.date.localeCompare(b.date));
    return { ...g, pend, pagas: g.n - pend.length, prox: pend[0], falta: -sum(pend.map(t => t.amount)), valor: g.itens[0].amount }; })
    .filter(g => g.pend.length).sort((a, b) => a.prox.date.localeCompare(b.prox.date));
  const liP = g => `<li data-action="edit" data-id="${g.prox.id}"><span>dia ${+g.prox.date.slice(8)} · <b>${esc(g.base)}</b><br><small>${esc(g.conta?.name || '')}${S.scope === 'casa' ? ' · ' + esc(memberName(g.conta?.owner_id)) : ''} · ${esc(g.itens[0].category || '')}</small>
    <i class="b prev">${g.pagas}/${g.n} pagas · próxima ${L.fmtDate(g.prox.date)}</i><br><small class="muted">faltam ${money(g.falta)}</small></span><b class="${g.valor > 0 ? 'pos' : 'neg'}">${money(g.valor)}</b></li>`;
  // empréstimos que vieram do banco (Open Finance)
  const emps = (S.loans || []).filter(l => S.scope === 'casa' || l.owner_id === me()).sort((a, b) => (a.proxima || '9').localeCompare(b.proxima || '9'));
  const liE = l => `<li><span>${l.proxima ? `dia ${+l.proxima.slice(8)} · ` : ''}<b>${esc(l.nome)}</b> <small class="muted">· banco</small><br><small>${S.scope === 'casa' ? esc(memberName(l.owner_id)) + ' · ' : ''}Empréstimos e financiamentos${l.contrato ? ` · contrato ${money(l.contrato)}` : ''}</small>
    <i class="b prev">${l.pagas}${l.total ? '/' + l.total : ''} pagas${l.proxima ? ` · próxima ${L.fmtDate(l.proxima)}` : ''}</i>${l.atrasadas ? ` <i class="b atraso">${l.atrasadas} atrasada${l.atrasadas > 1 ? 's' : ''}</i>` : ''}<br>
    <small class="muted">${l.restante != null ? `faltam ${money(l.restante)}` : ''}${l.saldo != null ? ` · quitar hoje ${money(l.saldo)}` : ''}${l.fim ? ` · termina ${L.fmtDate(l.fim)}/${l.fim.slice(2, 4)}` : ''}</small></span><b class="neg">${l.parcela != null ? money(-l.parcela) : ''}</b></li>`;
  const totMes = sum(parcs.filter(g => g.valor < 0).map(g => g.valor)) - sum(emps.map(l => l.parcela || 0));
  const parcCard = parcs.length || emps.length ? `<section class="card"><div class="row"><h3>Parcelados</h3><b class="neg">${money(totMes)}/mês</b></div>
    <ul class="list">${emps.map(liE).join('')}${parcs.map(liP).join('')}</ul>
    <p class="small muted">${parcs.length ? 'Os parcelados cadastrados aqui também aparecem em Contas → A pagar. ' : ''}${emps.length ? 'Empréstimos marcados "banco" vêm do Open Finance e se atualizam sozinhos; cada parcela paga entra no extrato da conta.' : ''}</p></section>` : '';
  return `<section class="card"><div class="row"><h3>Recebimentos</h3><b class="pos">${money(sum(rec.filter(r => r.active).map(r => L.valorFixo(r, mk))))}</b></div><ul class="list">${rec.map(li).join('') || '<li class="muted">Cadastre salários e outras entradas do mês.</li>'}</ul></section>
  <section class="card"><div class="row"><h3>Gastos fixos</h3><b class="neg">${money(-sum(desp.filter(r => r.active).map(r => L.valorFixo(r, mk))))}</b></div><ul class="list">${desp.map(li).join('') || '<li class="muted">Aluguel, luz, internet, escola, assinaturas…</li>'}</ul></section>
  ${parcCard}
  <button class="primary block" data-action="rec-new">+ Novo fixo ou recebimento</button>`;
}

// ================================================================ fechamento: receitas, custos por categoria e resultado, mês a mês
/** Fechamento do ano no regime de caixa (cartão pela fatura paga) — o mesmo número na Início e no Fechamento. */
function fechamentoDoAno(ano) {
  const contaIds = new Set(scopeAccounts().filter(a => a.kind === 'conta').map(a => a.id));
  const catGasto = new Set(catNomes('gasto'));
  const contasCasa = new Set(S.accounts.filter(a => a.kind === 'conta').map(a => a.id));
  const idsInternos = new Set(L.transferenciasInternas(S.transactions, id => contasCasa.has(id)).flatMap(p => [p.sai.id, p.entra.id]));
  return L.fechamentoAno(scopeTx(), { ano, catGasto, cartaoPorFatura: true, ehInterna: t => idsInternos.has(t.id), receitaValida: receitaDoBanco,
    nomeConta: id => `Paga pela conta de ${memberName(accById(id)?.owner_id)}`,
    ehConta: id => contaIds.has(id), ehCartao: id => accById(id)?.kind === 'cartao',
    mesGasto: t => { const a = accById(t.account_id); return a?.kind === 'cartao' ? L.competenciaCartao(t.date, a.closing_day || 1, a.due_day || 8) : L.monthKey(t.date); } });
}
function viewFechamento() {
  const hoje = L.todayISO(), mkHoje = L.monthKey(hoje), ano = S.fechAno || +hoje.slice(0, 4);
  const contaIds = new Set(scopeAccounts().filter(a => a.kind === 'conta').map(a => a.id));
  const f = fechamentoDoAno(ano);
  const tot = arr => L.round2(arr.reduce((a, b) => a + b, 0));
  const somaCol = o => f.meses.map((_, i) => L.round2(Object.values(o).reduce((a, v) => a + v[i], 0)));
  const rec = somaCol(f.receitas), cus = somaCol(f.custos), res = rec.map((v, i) => L.round2(v - cus[i]));
  const fin = somaCol(f.financeiro), temFin = Object.keys(f.financeiro).length > 0;
  const fechadas = new Set(S.fechFechadas || []);
  // caixa real: só o que passou pelas contas (lançamentos do banco; conta sem Open Finance: tudo)
  const contas = scopeAccounts().filter(a => a.kind === 'conta');
  const movs = S.transactions.filter(t => contaIds.has(t.account_id) && t.status !== 'previsto' && (t.external_id || !accById(t.account_id)?.balance_at));
  const cx = L.caixaMensal(movs, sum(contas.map(balance)), f.meses, hoje);
  const celCx = (v, cls = '') => `<td class="${cls}">${v == null ? '' : n(v)}</td>`;
  const ultimo = (arr) => { for (let i = arr.length - 1; i >= 0; i--) if (arr[i] != null) return arr[i]; return null; };
  const primeiro = (arr) => { for (let i = 0; i < arr.length; i++) if (arr[i] != null && f.comDados[i]) return arr[i]; return null; };
  const somaCx = arr => L.round2(arr.reduce((a, v) => a + (v || 0), 0));
  // transferências: fora do resultado, abertas por nome para revisar (e reclassificar no Extrato)
  const blocoTransf = () => {
    const grupos = [['__tint', '⇄ Entre as contas da casa', f.transf.internas], ['__tin', '(+) Recebidas de outras pessoas', f.transf.recebidas], ['__tout', '(−) Enviadas para outras pessoas', f.transf.enviadas]].filter(g => Object.keys(g[2]).length);
    if (!grupos.length) return '';
    return `<tr class="grp sep"><th>Transferências — só para visualização</th>${f.meses.map(() => '<td></td>').join('')}<td class="tot"></td></tr>` + grupos.map(([k, rot, o]) => {
      const arr = somaCol(o), aberta = !fechadas.has(k), det = ordem(o);
      return `<tr class="sub link vis" data-action="fech-toggle" data-v="${k}"><th>${aberta ? '▾ ' : '▸ '}${rot}</th>${arr.map((v, i) => cel(v, i)).join('')}${totCel(arr)}</tr>` +
        (aberta ? det.map(([nm, a2]) => { const ir = mk => `data-action="fech-ir" data-v="Transferência" data-nome="${esc(nm)}" data-mes="${mk}"`;
          const um = f.meses.filter((_, i) => ativo(i) && Math.abs(a2[i]) > 0.004).at(-1) || mkHoje;
          return `<tr class="det link vis"><th ${ir(um)}>${esc(nm)}</th>${a2.map((v, i) => cel(v, i).replace('<td', `<td ${ir(f.meses[i])}`)).join('')}<td class="tot" ${ir(um)}>${n(tot(a2.filter((_, i) => ativo(i))))}</td></tr>`; }).join('') : '');
    }).join('');
  };
  // saldo: o saldo real das contas no início do mês + o resultado do mês = saldo no fim
  const blocoCaixa = () => { const fimCalc = cx.ini.map((v, i) => v == null ? null : L.round2(v + (ativo(i) ? res[i] : 0))); return `
    <tr class="grp sep"><th>Saldo das contas</th>${f.meses.map(() => '<td></td>').join('')}<td class="tot"></td></tr>
    <tr class="sub"><th>Saldo no início do mês</th>${cx.ini.map((v, i) => celCx(ativo(i) ? v : null)).join('')}<td class="tot">${primeiro(cx.ini) == null ? '' : n(primeiro(cx.ini))}</td></tr>
    <tr class="sub"><th>(±) Resultado do mês</th>${res.map((v, i) => celCx(ativo(i) ? v : null, v < 0 ? 'neg' : 'pos')).join('')}<td class="tot">${n(tot(res.filter((_, i) => ativo(i))))}</td></tr>
    <tr class="res"><th>(=) Saldo no fim do mês</th>${fimCalc.map((v, i) => celCx(ativo(i) ? v : null, v != null && v < 0 ? 'neg' : '')).join('')}<td class="tot"></td></tr>`; };
  const ativo = i => f.comDados[i] && f.meses[i] <= mkHoje;           // mês com lançamentos (e não futuro)
  const n = v => S.ocultar ? '•••' : v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const cel = (v, i, cls = '') => `<td class="${cls}">${ativo(i) ? (Math.abs(v) < 0.005 ? '<span class="muted">–</span>' : n(v)) : ''}</td>`;
  const totCel = (arr, cls = '') => `<td class="tot ${cls}">${n(tot(arr.filter((_, i) => ativo(i))))}</td>`;
  const ordem = o => Object.entries(o).sort((a, b) => tot(b[1]) - tot(a[1]));
  const linha = (nome, arr, cls, extra = '') => `<tr class="${cls}" ${extra}><th>${nome}</th>${arr.map((v, i) => cel(v, i)).join('')}${totCel(arr)}</tr>`;
  const cabec = `<tr><th></th>${f.meses.map(m => `<th class="${m === mkHoje ? 'atual' : ''}">${L.monthLabel(m).slice(0, 3)}${m === mkHoje ? '*' : ''}</th>`).join('')}<th class="tot">Total</th></tr>`;
  const corpo = [
    linha('Receitas', rec, 'grp'),
    ...ordem(f.receitas).map(([c, arr]) => linha(esc(c), arr, 'sub')),
    linha('(−) Custos', cus, 'grp'),
    ...ordem(f.custos).flatMap(([c, arr]) => { const aberta = !fechadas.has(c), det = ordem(f.detalhe[c] || {});
      return [`<tr class="sub link" data-action="fech-toggle" data-v="${esc(c)}"><th>${det.length ? (aberta ? '▾ ' : '▸ ') : ''}${esc(c)}</th>${arr.map((v, i) => cel(v, i)).join('')}${totCel(arr)}</tr>`,
        ...(aberta ? det.map(([nm, a2]) => { const ir = mk => `data-action="fech-ir" data-v="${esc(c)}" data-nome="${esc(nm)}" data-mes="${mk}"`;
          const ultimoMes = f.meses.filter((_, i) => ativo(i) && Math.abs(a2[i]) > 0.004).at(-1) || mkHoje;
          return `<tr class="det link"><th ${ir(ultimoMes)}>${esc(nm)}</th>${a2.map((v, i) => cel(v, i).replace('<td', `<td ${ir(f.meses[i])}`)).join('')}<td class="tot" ${ir(ultimoMes)}>${n(tot(a2.filter((_, i) => ativo(i))))}</td></tr>`; }) : [])]; }),
    `<tr class="res"><th>(=) Resultado</th>${res.map((v, i) => cel(v, i, v < 0 ? 'neg' : 'pos')).join('')}${totCel(res, tot(res.filter((_, i) => ativo(i))) < 0 ? 'neg' : 'pos')}</tr>`,
    `<tr class="pct"><th>% da receita</th>${res.map((v, i) => `<td>${ativo(i) && rec[i] ? Math.round(v / rec[i] * 100) + '%' : ''}</td>`).join('')}<td class="tot">${(() => { const r = tot(rec.filter((_, i) => ativo(i))); return r ? Math.round(tot(res.filter((_, i) => ativo(i))) / r * 100) + '%' : ''; })()}</td></tr>`,
    ...(temFin ? [linha("Empréstimos recebidos (fora do resultado)", fin, "det fin info")] : []),
    ...(f.provisao.some(v => v > 0.004) ? [`<tr class="det info"><th>Provisionado e ainda não recebido (fora da conta)</th>${f.provisao.map((v, i) => `<td>${f.meses[i] <= L.monthKey(hoje) && v > 0.004 ? n(v) : ''}</td>`).join('')}<td class="tot"></td></tr>`] : []),
    blocoCaixa(),
    blocoTransf(),
  ].join('');
  const temDados = f.comDados.some(Boolean);
  return `<div class="monthnav"><button data-action="fech-ano" data-v="-1" aria-label="Ano anterior">‹</button><b>Fechamento ${ano}</b>
    <button data-action="fech-ano" data-v="1" aria-label="Próximo ano" ${ano >= +hoje.slice(0, 4) ? 'disabled' : ''}>›</button></div>
  ${temDados ? `<div class="row end fech-acts"><button class="small ghost" data-action="fech-todas" data-v="${fechadas.size ? 'abrir' : 'fechar'}">${fechadas.size ? 'Abrir todas as despesas' : 'Recolher despesas'}</button><button class="small" data-action="fech-pdf">⬇︎ Exportar PDF</button></div>
  <div class="print-only"><h2>Fechamento ${ano}</h2><p>${esc(S.household?.name || 'Nossa casa')} · ${S.scope === 'casa' ? 'todos da casa' : esc(memberName(me()))} · gerado em ${L.fmtDate(hoje)}/${hoje.slice(0, 4)}</p></div>
  <section class="card fech"><div class="fech-wrap"><table class="fech-tbl"><thead>${cabec}</thead><tbody>${corpo}</tbody></table></div>
    <p class="small muted">Valores em R$. ${f.meses.includes(mkHoje) ? '* mês em andamento. ' : ''}Receitas: entradas nas contas pela data (sem transferências entre contas, resgates e pagamento de fatura). Custos: saídas das contas por categoria, mais a <b>fatura do cartão paga no mês</b> (as compras do cartão não aparecem separadas). Estornos abatem a categoria. Receita só conta quando o dinheiro entra no banco; provisão (mesmo marcada como recebida à mão) aparece à parte, só para ver. Empréstimo recebido não é receita: fica fora do resultado. Transferências ficam fora do resultado: "entre as contas da casa" é o que saiu de uma conta e entrou na outra (ex.: para pagar o cartão, que já conta na fatura); "outras pessoas" é para revisar — toque num nome para ver e reclassificar no Extrato. Saldo das contas: o saldo real no início do mês (pelo banco) mais o resultado do mês. Transferências ficam no fim, só para visualização. Toque numa categoria para abrir ou fechar o detalhe. Regime de caixa: por isso os custos aqui podem diferir da Início, que mostra o cartão pelas compras do mês.</p></section>`
    : `<section class="card muted">Sem lançamentos em ${ano}.</section>`}`;
}

function viewMais() {
  const info = db.ingestInfo(S.me);
  return `<section class="card"><div class="row"><h3>Contas e cartões</h3><button class="small" data-action="account-new">+ Adicionar</button></div>
    <ul class="list">${S.accounts.filter(a => !a.archived).map(a => `<li data-action="account-edit" data-id="${a.id}"><span class="lead">${iconeConta(a, true)}<span>${esc(a.name)} <small>· ${esc(memberName(a.owner_id))}</small></span></span><b>${a.kind === 'cartao' ? 'fatura' : money(balance(a))}</b></li>`).join('') || '<li class="muted">Nenhuma ainda.</li>'}</ul></section>
  <section class="card"><h3>Open Finance (Meu Pluggy)</h3><div id="ofbox"><p class="small muted">Carregando…</p></div></section>
  <section class="card"><h3>Importar extrato ou fatura do Nubank</h3>
    <p class="small muted">No app do Nubank, exporte o extrato da conta ou a fatura do cartão em CSV. O app confere com o que já foi lançado e concilia sozinho.</p>
    <button class="primary" data-action="import">Importar arquivo CSV</button></section>
  <section class="card"><h3>Atalho do iPhone (Apple Pay)</h3>
    ${info ? `<p class="small">Use estes dados no Atalho do <b>seu</b> iPhone (o guia completo está no arquivo LEIAME). Cada pessoa tem o seu código.</p>
      ${['url', 'apikey', 'token'].map(k => `<label>${{ url: 'Endereço (URL)', apikey: 'apikey', token: 'Seu código (p_token) — não compartilhe' }[k]}<div class="row"><input readonly value="${esc(info[k])}"><button class="small" data-action="copy" data-v="${esc(info[k])}">Copiar</button></div></label>`).join('')}
      <button class="ghost small" data-action="new-token">Gerar novo código</button>
      <h3 class="sub">Alerta diário de vencimento</h3>
      <p class="small">Automação "Hora do Dia" (ex.: 8h) no Atalhos, com o mesmo apikey e o seu código. Avisa contas vencidas, de hoje e de amanhã e as faturas do cartão.</p>
      <label>Endereço do alerta (URL)<div class="row"><input readonly value="${esc(info.digest)}"><button class="small" data-action="copy" data-v="${esc(info.digest)}">Copiar</button></div></label>`
      : '<p class="small muted">Disponível depois de conectar o Supabase (veja o LEIAME). No modo demonstração os dados ficam só neste aparelho.</p>'}
  </section>
  <section class="card"><div class="row"><h3>Categorias e limites</h3><button class="small" data-action="categorias">Gerenciar</button></div>
    <p class="small muted">${catsAtivas().length} categorias · ${(S.budgets || []).filter(b => b.amount > 0).length} com limite mensal. Crie, renomeie ou arquive as suas.</p></section>
  <section class="card"><h3>Regras aprendidas (${S.rules.length})</h3><ul class="list">${S.rules.slice().sort((a, b) => a.merchant_key.localeCompare(b.merchant_key)).map(r => `<li><span>${esc(r.merchant_key)} → <b>${esc(r.category)}</b></span><button class="small ghost" data-action="rule-del" data-id="${r.id}">×</button></li>`).join('') || '<li class="muted">As regras aparecem conforme vocês conciliam.</li>'}</ul></section>
  <section class="card"><h3>Casa</h3>
    <ul class="list">${S.members.map(m => `<li ${m.id === me() || isAdmin() ? `data-action="member-edit" data-id="${m.id}"` : ''}><span>${esc(m.name)}${m.id === me() ? ' <small>(você)</small>' : ''}${S.household?.admin_id === m.id ? ' <small>· administrador</small>' : ''}</span>${m.id === me() || isAdmin() ? '<small class="muted">editar</small>' : ''}</li>`).join('')}</ul>
    ${isAdmin() && S.members.length > 1 ? '<p class="small muted">Como administrador, você pode editar as contas, fixos, lançamentos e faturas de todos da casa (lançamentos marcados como 🔒 privados continuam só de quem criou).</p>' : ''}
    ${!isDemo ? `<p>Código de convite para a outra pessoa entrar: <b class="code">${esc(S.household.invite_code)}</b></p><button class="small" data-action="convite">Enviar convite pelo WhatsApp</button>` : ''}
    ${'Notification' in window ? `<button class="ghost small" data-action="notif">Notificações de pico: ${Notification.permission === 'granted' ? 'ativadas' : 'ativar'}</button>` : ''}
    ${isDemo ? `<button class="ghost small" data-action="demo-seed">Carregar dados de exemplo</button> <button class="ghost small danger" data-action="demo-reset">Apagar dados do demo</button>`
      : '<button class="ghost small" data-action="logout">Sair</button>'}
    <p class="small muted">Para instalar: no Safari, toque em Compartilhar → "Adicionar à Tela de Início".</p></section>`;
}


// ================================================================ agenda: contas a pagar/receber, fluxo de caixa, fixos, cartões
function fluxoEventos(meses) {
  const today = L.todayISO(), mk = L.monthKey(today), ate = L.addMonthKey(mk, meses - 1), fim = L.dayInMonth(ate, 31);
  const accs = scopeAccounts(), contaIds = new Set(accs.filter(a => a.kind === 'conta').map(a => a.id));
  const recV = L.virtualRecurring(S.recurring, S.transactions, L.addMonthKey(mk, 1), ate);
  const ev = [];
  for (const t of [...S.transactions.filter(t => t.status === 'previsto'), ...recV]) {
    if (!contaIds.has(t.account_id) || t.date > fim) continue;
    ev.push({ date: t.date, amount: t.amount, description: t.description, category: t.category, account_id: t.account_id, tipo: t.virtual ? 'fixo' : t.recurring_id ? 'fixo' : 'agenda', id: t.virtual ? null : t.id,
      recurring_id: t.recurring_id || null, ref_month: t.ref_month || null, quote_id: t.quote_id || null,
      project_id: t.project_id, who: accById(t.account_id)?.owner_id });
  }
  for (const c of accs.filter(a => a.kind === 'cartao')) {
    for (const i of invoices(c, recV.filter(r => r.account_id === c.id))) {
      if (i.remaining > 0.01 && i.dueDate <= fim) ev.push({ date: i.dueDate, amount: -i.remaining, description: `Fatura ${c.name} (${L.monthLabel(i.key).split(' ')[0]})`, tipo: 'fatura', card: c.id, key: i.key, who: c.owner_id, aberta: i.status === 'aberta' });
    }
  }
  // empréstimos do banco: a parcela sai da conta todo mês (o lançamento à mão foi trocado pelo do banco)
  const donos = new Set(accs.map(a => a.owner_id));
  const pagos = S.transactions.filter(t => contaIds.has(t.account_id) && t.status !== 'previsto' && t.amount < 0 && L.diffDays(today, t.date) <= 40);
  ev.push(...L.parcelasEmprestimo((S.loans || []).filter(l => donos.has(l.owner_id)), fim, pagos));
  return { saldo: sum(accs.filter(a => a.kind === 'conta').map(balance)), ev, fim };
}

/** Estimativa do gasto do dia a dia ainda não agendado (média dos últimos 90 dias), de amanhã até `fim`. */
function estimativaDiaADia(fim, agenda = []) {
  const today = L.todayISO(), accs = scopeAccounts();
  const g = L.gastoVariavelMensal(S.transactions.filter(t => accs.some(a => a.id === t.account_id)), id => accById(id)?.kind, today, { fixos: S.recurring });
  // conta já agendada no mês (luz, celular…) sai da estimativa daquele mês, para não contar duas vezes
  const agendado = {};
  for (const e of agenda) if (e.tipo === 'agenda' && e.amount < 0 && e.amount > -L.GASTO_PONTUAL && !e.quote_id && !e.project_id) {
    const mk = L.monthKey(e.date < today ? today : e.date); agendado[mk] = (agendado[mk] || 0) - e.amount; }
  const ev = L.estimativaSemanal(g.conta, today, fim, agendado).map(s => ({ ...s, description: `Gastos do dia a dia, ${L.fmtDate(s.de)} a ${L.fmtDate(s.date)} (estimativa)`, tipo: 'estimativa', base: 'conta' }));
  // no cartão: a média entra na fatura de cada ciclo; o ciclo atual só pela parte que ainda falta
  for (const c of accs.filter(a => a.kind === 'cartao')) {
    const v = g.cartao[c.id]; if (!(v > 0)) continue;
    const cl = c.closing_day || 1, du = c.due_day || 8;
    for (let k = L.invoiceFor(today, cl, du).key; ; k = L.addMonthKey(k, 1)) {
      const i = L.invoiceByKey(k, cl, du); if (i.dueDate > fim) break;
      const frac = Math.max(0, Math.min(1, L.diffDays(i.closeDate, today) / 30));
      if (frac > 0.02) ev.push({ date: i.dueDate, amount: -L.round2(v * frac), description: `Gastos no ${c.name} (estimativa)`, tipo: 'estimativa', base: c.id });
    }
  }
  return { ev, g, media: L.round2(g.conta + sum(Object.values(g.cartao))) };
}

/** Abre o que forma uma linha do fluxo: o lançamento, a fatura ou, na estimativa, os gastos que deram a média. */
function fluxoAbrir(i) {
  const e = S._fluxo?.cf.eventos[i]; if (!e) return;
  if (e.id) return txForm(S.transactions.find(t => t.id === e.id));
  if (e.tipo === 'fatura') {
    const f = invoices(accById(e.card), L.virtualRecurring(S.recurring, S.transactions, L.addMonthKey(L.monthKey(L.todayISO()), 1), e.key).filter(r => r.account_id === e.card)).find(x => x.key === e.key);
    const resto = L.round2(-f.remaining - sum(f.items.map(t => t.amount)));
    return openModal(`<h2>${esc(e.description)}</h2><p class="small muted">Vence em ${L.fmtDate(f.dueDate)} · falta pagar <b>${money(f.remaining)}</b></p><ul class="list">${f.items.map(liFluxo).join('')}${Math.abs(resto) > 0.01 ? `<li><span>Pagamentos e saldo da fatura anterior</span><b class="${resto < 0 ? 'neg' : 'pos'}">${money(resto)}</b></li>` : ''}</ul>`);
  }
  if (e.tipo !== 'estimativa') { if (e.recurring_id) return recForm(S.recurring.find(r => r.id === e.recurring_id)); return openModal(`<h2>${esc(e.description)}</h2><p>${L.fmtDate(e.original)} · <b>${money(e.amount)}</b></p>`); }
  const g = S._fluxo.est.g, its = g.itens[e.base] || [], cats = new Map();
  for (const t of its) { const c = t.category || 'Sem categoria'; if (!cats.has(c)) cats.set(c, []); cats.get(c).push(t); }
  const lista = [...cats].map(([c, l]) => ({ c, l: l.sort((a, b) => b.date.localeCompare(a.date)), v: sum(l.map(t => t.amount)) })).sort((a, b) => a.v - b.v);
  // parte de cada categoria no valor da linha: a soma fecha com ele (o arredondamento fica na maior)
  const tot = sum(lista.map(x => x.v)) || 1;
  for (const x of lista) x.parte = L.round2(e.amount * x.v / tot);
  if (lista[0]) lista[0].parte = L.round2(lista[0].parte + e.amount - sum(lista.map(x => x.parte)));
  const naSemana = e.base === 'conta' ? S._fluxo.cf.eventos.filter(x => x.tipo !== 'estimativa' && x.date >= e.de && x.date <= e.date) : [];
  const pontuais = g.pontuais.filter(t => e.base === 'conta' ? accById(t.account_id)?.kind === 'conta' : t.account_id === e.base);
  openModal(`<h2>${e.base === 'conta' ? `Semana de ${L.fmtDate(e.de)} a ${L.fmtDate(e.date)}` : esc(e.description)}</h2>
    <div class="row"><h3>O que compõe o valor</h3><b class="neg">${money(e.amount)}</b></div>
    ${lista.map(x => `<details class="fl-cat"><summary><span>${esc(x.c)} <small class="muted">${x.l.length} lançamento${x.l.length > 1 ? 's' : ''}</small></span><b>${money(x.parte)}</b></summary><p class="small muted">${money(x.v)} de ${L.fmtDate(g.de)} a ${L.fmtDate(g.ate)}; a parte ${e.base === 'conta' ? 'desta semana' : 'desta fatura'} é ${money(x.parte)}.</p><ul class="list">${x.l.map(liFluxo).join('')}</ul></details>`).join('')}
    <p class="small muted">${e.base === 'conta' ? 'Essa semana' : 'Essa parte da fatura'} ainda não aconteceu: o valor é a média destes lançamentos dos últimos 90 dias${e.base === 'conta' ? ', menos as contas já agendadas no mês' : ''}. Toque numa categoria para ver cada um.</p>
    ${naSemana.length ? `<h3 class="sub">Agendado nesta semana <small class="muted">(em linhas próprias, fora deste valor)</small></h3><ul class="list">${naSemana.map(x => liFluxo({ ...x, date: x.original })).join('')}</ul>` : ''}
    ${pontuais.length ? `<h3 class="sub">Fora da média <small class="muted">(compra única de ${money(L.GASTO_PONTUAL)} ou mais)</small></h3><ul class="list">${pontuais.map(liFluxo).join('')}</ul>` : ''}`);
}
const liFluxo = t => `<li ${t.id ? `data-action="edit" data-id="${t.id}"` : ''}><span>${L.fmtDate(t.date)} · ${esc(tituloLanc(t.description).t)}${t.category ? `<br><small class="muted">${esc(t.category)}</small>` : ''}</span><b class="${t.amount < 0 ? 'neg' : 'pos'}">${money(t.amount)}</b></li>`;
const semanasFluxo = m => L.semanasDoMes(m, [...S._fluxo.feitos, ...S._fluxo.cf.eventos]);
/** Abre os lançamentos de um mês ('2026-12') ou de uma semana ('2026-12-21') do fluxo. */
function fluxoMes(v) {
  const cf = S._fluxo?.cf, mk = v.slice(0, 7), mes = cf?.meses.find(x => x.mk === mk); if (!mes) return;
  const sem = v.length > 7 ? semanasFluxo(mes).find(s => s.de === v) : null, m = sem || mes;
  const de = sem ? sem.de : L.dayInMonth(mk, 1), ate = sem ? sem.ate : L.dayInMonth(mk, 31);
  const li = (e, i) => e.date < de || e.date > ate ? '' : `<li data-action="fluxo-abrir" data-v="${i}"><span>${L.fmtDate(e.date)} · ${esc(e.description)}</span><b class="${e.amount < 0 ? 'neg' : 'pos'}">${money(e.amount)}</b></li>`;
  // no mês atual: primeiro o que já passou no banco, depois o que falta
  const feitos = S._fluxo.feitos.filter(t => t.date >= de && t.date <= ate);
  const bloco = (nome, total, sinal, ja, falta) => {
    const f = feitos.filter(t => sinal * t.amount > 0), p = cf.eventos.map((e, i) => sinal * e.amount > 0 ? li(e, i) : '').join(''), vf = L.round2(sum(f.map(t => t.amount)));
    return `<div class="row"><h3>${nome}</h3><b class="${sinal < 0 ? 'neg' : 'pos'}">${money(total)}</b></div>`
      + (f.length ? `<h3 class="sub">${falta} ${money(L.round2(total - vf))}</h3>` : '') + `<ul class="list">${p || '<li class="muted">Nada previsto.</li>'}</ul>`
      + (f.length ? `<h3 class="sub">${ja} ${money(vf)}</h3><ul class="list">${f.map(liFluxo).join('')}</ul>` : '');
  };
  openModal(`<h2>${sem ? `Semana de ${L.fmtDate(de)} a ${L.fmtDate(ate)}` : L.monthLabel(mk)}</h2>
    ${bloco('Entradas', m.entradas, 1, 'Já entrou', 'Falta entrar')}
    ${bloco('Saídas', m.saidas, -1, 'Já saiu', 'Falta sair')}`);
}

function viewAgenda() {
  const segs = [['pagar', 'A pagar/receber'], ['fluxo', 'Fluxo de caixa'], ['fixos', 'Fixos'], ['cartoes', 'Cartões'], ['beneficios', 'Benefícios']];
  const body = ({ pagar: viewPagar, fluxo: viewFluxo, fixos: viewFixos, cartoes: viewCartoes, beneficios: viewBeneficios })[S.agenda]();
  return `<div class="seg wide sub">${segs.map(([k, t]) => `<button data-action="agenda" data-v="${k}" class="${S.agenda === k ? 'on' : ''}">${t}</button>`).join('')}</div>${body}`;
}

function viewPagar() {
  const today = L.todayISO(), atual = L.monthKey(today), prox = L.addMonthKey(atual, 1);
  // período: um mês (YYYY-MM), 'dois' (este mês e o próximo) ou 'tudo' (tudo o que está previsto, até 12 meses)
  const per = S.pagarMk || atual, umMes = per !== 'dois' && per !== 'tudo', mk = umMes ? per : atual;
  const tipo = S.pagarTipo || '';
  let n = per === 'tudo' ? 12 : per === 'dois' ? 2 : 1; if (umMes) for (let k = atual; k < mk; k = L.addMonthKey(k, 1)) n++;
  let { ev } = fluxoEventos(n);
  // um mês: só as contas dele (no mês atual, as vencidas também)
  if (umMes) ev = ev.filter(e => L.monthKey(e.date) === mk || (mk === atual && e.date < today));
  if (tipo) ev = ev.filter(e => tipo === 'pagar' ? e.amount < 0 : e.amount > 0);
  const fimMes = L.dayInMonth(atual, 31);
  // o que já foi pago/recebido no período: o que estava previsto (fixos, agendados, obras), faturas, empréstimos e receitas
  const mesesVis = umMes ? [mk] : Array.from({ length: per === 'dois' ? 2 : 12 }, (_, i) => L.addMonthKey(atual, i));
  const contaIds = new Set(scopeAccounts().filter(a => a.kind === 'conta').map(a => a.id)), catRec = new Set(catNomes('receita'));
  let feitos = S.transactions.filter(t => contaIds.has(t.account_id) && t.status !== 'previsto' && mesesVis.includes(L.monthKey(t.date))
    && (t.recurring_id || t.quote_id || ['fixo', 'agenda', 'orcamento'].includes(t.source)
      || (t.amount < 0 && (t.category === 'Pagamento de fatura' || /empr[eé]stimo|financiamento/i.test(t.category || '')))
      || (t.amount > 0 && catRec.has(t.category) && !L.NAO_GASTO.has(t.category))));
  if (tipo) feitos = feitos.filter(t => tipo === 'pagar' ? t.amount < 0 : t.amount > 0);
  feitos.sort((a, b) => a.date.localeCompare(b.date));
  const grupos = !umMes || mk === atual
    ? [['Vencidas', e => e.date < today], ['Hoje', e => e.date === today], ['Próximos 7 dias', e => e.date > today && L.diffDays(e.date, today) <= 7],
      ['Até o fim do mês', e => L.diffDays(e.date, today) > 7 && e.date <= fimMes],
      ...(umMes ? [] : [[L.monthLabel(prox), e => L.monthKey(e.date) === prox && L.diffDays(e.date, today) > 7], ...(per === 'tudo' ? [['Depois', e => L.monthKey(e.date) > prox]] : [])])]
    : [[mk < atual ? `Não pagos em ${L.monthLabel(mk).split(' ')[0]}` : L.monthLabel(mk), () => true]];
  ev.sort((a, b) => a.date.localeCompare(b.date));
  const in30 = ev;
  const rotulo = per === 'tudo' ? 'previsto' : per === 'dois' ? 'em 2 meses' : mk === atual ? 'neste mês' : 'em ' + L.monthLabel(mk).split(' ')[0];
  const chip = (v, t, on) => `<button data-action="pagar-mes" data-v="${v}" class="${on ? 'on' : ''}">${t}</button>`;
  const filtros = `<div class="chips">${chip('0', 'Este mês', per === atual)}${chip('prox', 'Próximo mês', per === prox)}${chip('dois', 'Próximos 2 meses', per === 'dois')}${chip('tudo', 'Tudo', per === 'tudo')}</div>
    ${umMes ? `<div class="monthnav"><button data-action="pagar-mes" data-v="-1" aria-label="Mês anterior" ${mk <= L.addMonthKey(atual, -12) ? 'disabled' : ''}>‹</button>
    <b>${L.monthLabel(mk)}</b><button data-action="pagar-mes" data-v="1" aria-label="Próximo mês" ${mk >= L.addMonthKey(atual, 11) ? 'disabled' : ''}>›</button></div>` : ''}
    <div class="chips">${[['', 'Pagar e receber'], ['pagar', 'Só a pagar'], ['receber', 'Só a receber']].map(([k, t]) => `<button data-action="pagar-tipo" data-v="${k}" class="${tipo === k ? 'on' : ''}">${t}</button>`).join('')}</div>`;
  // cada conta em duas linhas: descrição e valor em cima; detalhes e botões (sempre do mesmo tamanho) embaixo
  const item = e => {
    const acts = e.id ? `<button class="small ghost" data-action="edit" data-id="${e.id}">Editar</button><button class="small primary" data-action="confirm" data-id="${e.id}">${e.amount < 0 ? 'Pagar' : 'Recebido'}</button>`
      : e.tipo === 'fatura' && podeMexer(accById(e.card)) ? `<button class="small primary" data-action="pay" data-card="${e.card}" data-v="${e.key}">Pagar</button>` : '';
    return `<li class="pg"><span class="pg-tit"><b>${L.fmtDate(e.date)}</b> · ${esc(e.description)}</span><b class="pg-val ${e.amount < 0 ? 'neg' : 'pos'}">${money(e.amount)}</b>
    <small class="pg-meta">${{ fixo: 'fixo', agenda: 'agendado', fatura: e.aberta ? 'fatura aberta' : 'fatura fechada', emprestimo: 'empréstimo · banco' }[e.tipo]}${S.scope === 'casa' ? ' · ' + esc(memberName(e.who)) : ''}${e.project_id ? ' · ' + esc(projName(e.project_id)) : ''}</small>
    ${acts ? `<span class="acts pg-acts">${acts}</span>` : ''}</li>`;
  };
  const origem = t => t.recurring_id || t.source === 'fixo' ? 'fixo' : t.quote_id || t.source === 'orcamento' ? 'obra' : t.source === 'agenda' ? 'agendado'
    : t.category === 'Pagamento de fatura' ? 'fatura' : t.amount < 0 ? 'empréstimo' : esc(t.category || '');
  const itemFeito = t => `<li class="pg feito"><span class="pg-tit"><b>${L.fmtDate(t.date)}</b> · ${esc(t.description)}</span><b class="pg-val ${t.amount < 0 ? 'neg' : 'pos'}">${money(t.amount)}</b>
    <small class="pg-meta">✓ ${t.amount < 0 ? 'pago' : 'recebido'} · ${origem(t)}${S.scope === 'casa' ? ' · ' + esc(memberName(accById(t.account_id)?.owner_id)) : ''}${t.project_id ? ' · ' + esc(projName(t.project_id)) : ''}</small>
    <span class="acts pg-acts"><button class="small ghost" data-action="edit" data-id="${t.id}">Ver</button></span></li>`;
  const kpi = (sinal, nome, cls) => { const falta = sum(in30.filter(e => sinal * e.amount > 0).map(e => e.amount)), feito = sum(feitos.filter(t => sinal * t.amount > 0).map(t => t.amount));
    return `<div class="card kpi"><small>${nome} ${rotulo}</small><b class="${cls}">${money(falta)}</b><small>falta${feito ? ` · já ${sinal < 0 ? 'pago' : 'recebido'} ${money(feito)} · total ${money(L.round2(falta + feito))}` : ''}</small></div>`; };
  return `${filtros}<div class="grid2">${kpi(-1, 'A pagar', 'neg')}${kpi(1, 'A receber', 'pos')}</div>
  <div class="grid2 btns"><button class="primary" data-action="payable-new" data-v="pagar">+ Conta a pagar</button><button data-action="payable-new" data-v="receber">+ A receber</button></div>
  ${grupos.map(([t, f]) => { const l = ev.filter(f); return l.length ? `<section class="card"><div class="row"><h3 class="${t === 'Vencidas' ? 'neg' : ''}">${t}</h3><b>${money(sum(l.map(e => e.amount)))}</b></div><ul class="list agenda">${l.map(item).join('')}</ul></section>` : ''; }).join('')
    || `<section class="card muted">${feitos.length ? `Nada pendente ${per === 'tudo' ? '' : rotulo} — tudo já foi ${tipo === 'receber' ? 'recebido' : tipo === 'pagar' ? 'pago' : 'pago ou recebido'}.` : `Nada ${tipo === 'receber' ? 'a receber' : tipo === 'pagar' ? 'a pagar' : 'a pagar ou receber'} ${per === 'tudo' ? 'previsto' : rotulo}.`}</section>`}
  ${feitos.length ? `<section class="card"><div class="row"><h3>${tipo === 'receber' ? 'Já recebidos' : tipo === 'pagar' ? 'Já pagos' : 'Já pagos e recebidos'}</h3><b>${money(sum(feitos.map(t => t.amount)))}</b></div><ul class="list agenda">${feitos.map(itemFeito).join('')}</ul></section>` : ''}
  <p class="small muted pad">Contas de outras pessoas da casa aparecem em "Da casa". Ao pagar, se o pagamento aparecer no extrato importado, ele é conciliado automaticamente.</p>`;
}

function viewFluxo() {
  // "3 meses" = o resto deste mês + os 3 seguintes
  const today = L.todayISO(), { saldo, ev, fim } = fluxoEventos(S.fluxoMeses + 1);
  // lançamentos já marcados como pagos/recebidos, mas com data futura: entram no dia deles
  const contaIds = new Set(scopeAccounts().filter(a => a.kind === 'conta').map(a => a.id));
  for (const t of S.transactions) if (contaIds.has(t.account_id) && t.status !== 'previsto' && t.date > today && t.date <= fim)
    ev.push({ id: t.id, date: t.date, amount: t.amount, description: t.description, category: t.category, quote_id: t.quote_id, project_id: t.project_id, tipo: t.recurring_id ? 'fixo' : 'agenda' });
  // o mês atual inteiro: o que já passou no banco desde o dia 1º (transferência entre as próprias contas não é entrada nem saída)
  const doMes = S.transactions.filter(t => contaIds.has(t.account_id) && t.status !== 'previsto' && L.monthKey(t.date) === L.monthKey(today) && t.date <= today && (t.external_id || !accById(t.account_id)?.balance_at));
  const internas = new Set(L.transferenciasInternas(doMes, id => contaIds.has(id)).flatMap(p => [p.sai.id, p.entra.id]));
  const feitos = doMes.filter(t => !internas.has(t.id)).sort((a, b) => b.date.localeCompare(a.date));
  const est = estimativaDiaADia(fim, ev), comEst = S.fluxoEstim !== false;
  const cf = L.cashFlow(saldo, comEst ? [...ev, ...est.ev] : ev, today, fim, feitos);
  S._fluxo = { cf, est, feitos };
  const n0 = v => money(v).replace(/R\$\s?/, '');
  return `<div class="chips">${[3, 6, 12].map(n => `<button data-action="fluxo-meses" data-v="${n}" class="${S.fluxoMeses === n ? 'on' : ''}">${n} meses</button>`).join('')}
    <button data-action="fluxo-estim" class="${comEst ? 'on' : ''}">${comEst ? '✓ ' : ''}Com gastos do dia a dia</button></div>
  ${est.media > 0 ? `<p class="small muted pad">${comEst ? `Inclui uma estimativa de <b>${money(est.media)}/mês</b> de gastos do dia a dia (média dos últimos 90 dias, sem fixos, parcelados, obras, empréstimos, juros e compras únicas acima de R$ 1.000): na conta, por semana; no cartão, na fatura.` : 'Só o que está agendado: fixos, contas, faturas e empréstimos. Os gastos do dia a dia ainda não lançados ficam de fora.'}</p>` : ''}
  <section class="grid2">
    <div class="card kpi"><small>Saldo hoje (contas)</small><b class="${saldo < 0 ? 'neg' : ''}">${money(saldo)}</b></div>
    <div class="card kpi"><small>Saldo ao final</small><b class="${cf.saldoFinal < 0 ? 'neg' : ''}">${money(cf.saldoFinal)}</b></div>
  </section>
  ${cf.menor.saldo < 0 ? `<section class="card alert"><b>⚠️ O caixa fica negativo</b><br>Menor saldo: <b class="neg">${money(cf.menor.saldo)}</b> em ${L.fmtDate(cf.menor.date)}.</section>`
    : `<section class="card"><small class="muted">Menor saldo no período</small><br><b>${money(cf.menor.saldo)}</b> em ${L.fmtDate(cf.menor.date)}</section>`}
  <section class="card"><h3>Por mês e semana</h3><table class="tbl fl-mes"><thead><tr><th>Mês</th><th>Saldo inicial</th><th>Entradas</th><th>Saídas</th><th>Saldo final</th></tr></thead><tbody>
    ${cf.meses.map(m => `<tr data-action="fluxo-mes" data-v="${m.mk}"><td>${L.monthLabel(m.mk).slice(0, 3)}/${m.mk.slice(2, 4)}</td><td class="${m.saldoInicial < 0 ? 'neg' : ''}">${n0(m.saldoInicial)}</td><td class="pos">${n0(m.entradas)}</td><td class="neg">${n0(m.saidas)}</td><td class="${m.saldoFinal < 0 ? 'neg' : ''}"><b>${n0(m.saldoFinal)}</b></td></tr>`
      + semanasFluxo(m).map(s => `<tr data-action="fluxo-mes" data-v="${s.de}" class="sem ${s.de <= today && today <= s.ate ? 'atual' : ''}"><td>${s.de.slice(8)} a ${s.ate.slice(8)}</td><td class="${s.saldoInicial < 0 ? 'neg' : ''}">${n0(s.saldoInicial)}</td><td class="pos">${n0(s.entradas)}</td><td class="neg">${n0(s.saidas)}</td><td class="${s.saldoFinal < 0 ? 'neg' : ''}">${n0(s.saldoFinal)}</td></tr>`).join('')).join('')}
  </tbody></table><p class="small muted">Saldo inicial + entradas − saídas = saldo final. O mês atual é inteiro: o que já passou no banco desde o dia 1º mais o que ainda falta. Semanas de segunda a domingo, cortadas na virada do mês; a semana de hoje está destacada. Toque num mês ou numa semana para abrir os lançamentos.</p></section>
  <section class="card"><h3>Dia a dia <small class="muted">(de hoje em diante)</small></h3><table class="tbl"><thead><tr><th>Data</th><th>Descrição</th><th>Valor</th><th>Saldo</th></tr></thead><tbody>
    ${cf.eventos.map((e, i) => `<tr data-action="fluxo-abrir" data-v="${i}" class="${e.atrasado ? 'late' : ''}${e.tipo === 'estimativa' ? ' est' : ''}"><td>${L.fmtDate(e.date)}</td><td>${esc(e.description)}${e.atrasado ? ' <small class="neg">(vencido)</small>' : ''}</td><td class="${e.amount < 0 ? 'neg' : 'pos'}">${money(e.amount)}</td><td class="${e.saldo < 0 ? 'neg' : ''}">${money(e.saldo)}</td></tr>`).join('') || '<tr><td colspan="4" class="muted">Sem movimentos previstos.</td></tr>'}
  </tbody></table>
  <p class="small muted">Inclui: gastos fixos e recebimentos, contas agendadas, orçamentos aprovados, parcelas dos empréstimos do banco e faturas dos cartões (com parcelas futuras)${comEst ? ', mais a estimativa do dia a dia (em itálico)' : ''}. Vencidos não pagos entram como hoje. Saldo de hoje = contas correntes (benefícios ficam de fora).</p></section>`;
}

function payableForm(tipo = 'pagar') {
  const accs = S.accounts.filter(a => !a.archived);
  if (exigeContaPropria()) return;
  const def = myAccounts().find(a => a.kind === 'conta') || myAccounts()[0];
  openModal(`<h2>${tipo === 'pagar' ? 'Nova conta a pagar' : 'Novo valor a receber'}</h2><form>
    <label>Descrição / fornecedor<input name="desc" required autofocus placeholder="${tipo === 'pagar' ? 'Ex.: Pedreiro João, Depósito de material' : 'Ex.: Reembolso, Venda'}"></label>
    <div class="grid2"><label>Valor${tipo === 'pagar' ? ' (total)' : ''}<input name="valor" inputmode="decimal" required placeholder="0,00"></label>
    <label>Vencimento<input type="date" name="date" required value="${L.todayISO()}"></label></div>
    <div class="grid2"><label>Parcelas (mensais)<input name="parc" type="number" min="1" max="60" value="1"></label>
    <label>${tipo === 'pagar' ? 'Pagar com' : 'Receber em'}<select name="acc">${accOptions(def.id, accs)}</select></label></div>
    <label>Categoria${catSelect({ tipo: tipo === 'pagar' ? 'gasto' : 'receita' })}</label>
    ${S.projects.length ? `<label>Obra / centro de custo<select name="proj">${projOptions(S.obra)}</select></label>` : ''}
    <button class="primary">Agendar</button></form>`, async fd => {
    const v = Math.abs(L.parseMoney(fd.valor)); if (!v) throw new Error('Informe o valor.');
    const base = { account_id: fd.acc, date: fd.date, description: fd.desc.trim(), merchant_key: L.merchantKey(fd.desc), amount: tipo === 'pagar' ? -v : v,
      category: fd.cat.trim() || null, status: 'previsto', source: 'agenda', project_id: fd.proj || null };
    const n = parseInt(fd.parc || '1', 10);
    const cAcc = accById(fd.acc);
    await db.insert('transactions', n > 1 ? L.splitInstallments(base, n, cAcc?.kind === 'cartao' ? cAcc.closing_day : null).map(r => ({ ...r, status: 'previsto' })) : base);
    toast(n > 1 ? `${n} parcelas agendadas` : 'Agendado');
  });
}


// ================================================================ orçamentos
const ST_ORC = { cotacao: 'Em cotação', aprovado: 'Aprovado', recusado: 'Recusado', concluido: 'Concluído' };
function quoteLi(q) {
  const p = L.quoteProgress(q, S.transactions);
  const ativo = q.status === 'aprovado' || q.status === 'concluido';
  return `<li data-action="quote" data-id="${q.id}" class="${q.status === 'recusado' ? 'off' : ''}"><span><b>${esc(q.supplier)}</b> <i class="b st-${q.status}">${ST_ORC[q.status]}</i><br>
    <small>${esc(q.item)}${q.installments > 1 ? ` · ${q.installments}x` : ''}${ativo ? ` · pago ${money(p.pago)}` : ''}</small>
    ${ativo ? `<div class="pbar thin"><i style="width:${p.pct}%"></i><i class="ap" style="width:${p.total ? Math.min(100 - p.pct, p.agendado / p.total * 100) : 0}%"></i></div>` : ''}</span><b>${money(q.total)}</b></li>`;
}
function viewOrcamentos() {
  if (S.quote) { const q = S.quotes.find(x => x.id === S.quote); if (q) return viewQuote(q); S.quote = null; }
  const f = S.orcObra;
  const qs = S.quotes.filter(q => f === 'todas' || (f === 'sem' ? !q.project_id : q.project_id === f));
  const pr = qs.map(q => ({ q, p: L.quoteProgress(q, S.transactions) }));
  const ap = pr.filter(x => x.q.status === 'aprovado' || x.q.status === 'concluido');
  const cot = pr.filter(x => x.q.status === 'cotacao');
  const chips = [['todas', 'Todas'], ...activeProjects().map(p => [p.id, p.name]), ...(S.quotes.some(q => !q.project_id) ? [['sem', 'Sem obra']] : [])];
  const grupos = new Map();
  for (const q of qs) { const k = (q.project_id || '') + '|' + q.item.trim().toLowerCase(); if (!grupos.has(k)) grupos.set(k, []); grupos.get(k).push(q); }
  const ordem = { aprovado: 0, concluido: 1, cotacao: 2, recusado: 3 };
  return `<section class="grid2">
    <div class="card kpi"><small>Aprovados</small><b>${money(sum(ap.map(x => x.q.total)))}</b></div>
    <div class="card kpi"><small>Já pago</small><b class="pos">${money(sum(ap.map(x => x.p.pago)))}</b></div>
    <div class="card kpi"><small>A pagar (agendado)</small><b class="neg">${money(sum(ap.map(x => x.p.agendado)))}</b></div>
    <div class="card kpi"><small>Em cotação (${cot.length})</small><b>${money(sum(cot.map(x => x.q.total)))}</b></div></section>
  ${chips.length > 1 ? `<div class="chips scroll">${chips.map(([v, n]) => `<button data-action="orc-obra" data-v="${v}" class="${f === v ? 'on' : ''}">${esc(n)}</button>`).join('')}</div>` : ''}
  ${[...grupos.values()].map(g => {
    g.sort((a, b) => ordem[a.status] - ordem[b.status] || a.total - b.total);
    const abertos = g.filter(q => q.status === 'cotacao'), menor = abertos.length > 1 ? Math.min(...abertos.map(q => q.total)) : null;
    return `<section class="card"><div class="row"><h3>${esc(g[0].item)}</h3><small class="muted">${esc(projName(g[0].project_id) || 'sem obra')}</small></div>
      <ul class="list">${g.map(q => quoteLi(q).replace('</b></li>', `</b></li>`).replace(`<i class="b st-cotacao">`, menor !== null && q.total === menor ? `<i class="b ok">mais barato</i> <i class="b st-cotacao">` : `<i class="b st-cotacao">`)).join('')}</ul></section>`;
  }).join('') || '<section class="card"><p>Lance aqui os orçamentos das obras (móveis planejados, pedreiro, elétrica…). Compare fornecedores e, ao aprovar, o app agenda os pagamentos e alimenta a obra, a agenda e o fluxo de caixa.</p></section>'}
  <button class="primary block" data-action="quote-new" data-v="${f !== 'todas' && f !== 'sem' ? f : ''}">+ Novo orçamento</button>
  <button class="ghost block" data-action="obra">${S.projects.length ? 'Obras: orçamento total, pago e a pagar' : 'Agrupar orçamentos por obra (opcional)'}</button>`;
}
function viewQuote(q) {
  const p = L.quoteProgress(q, S.transactions);
  const acc = accById(q.account_id);
  const rivais = S.quotes.filter(o => o.id !== q.id && o.item.trim().toLowerCase() === q.item.trim().toLowerCase() && (o.project_id || null) === (q.project_id || null));
  const cond = [q.entry_amount ? `entrada de ${money(q.entry_amount)}${q.entry_date ? ' em ' + L.fmtDate(q.entry_date) : ''}` : '',
    q.installments > 1 ? `${q.installments} parcelas a partir de ${q.first_due ? L.fmtDate(q.first_due) : '—'}` : (q.first_due ? `pagamento em ${L.fmtDate(q.first_due)}` : '')].filter(Boolean).join(' + ');
  const acoes = {
    cotacao: `<button class="primary" data-action="quote-approve" data-id="${q.id}">Aprovar e agendar pagamentos</button><div class="grid2 btns"><button data-action="quote-edit" data-id="${q.id}">Editar</button><button data-action="quote-status" data-id="${q.id}" data-v="recusado">Recusar</button></div>`,
    aprovado: `<div class="grid2 btns"><button data-action="quote-edit" data-id="${q.id}">Editar / reprogramar</button><button data-action="quote-extra" data-id="${q.id}">+ Pagamento extra</button></div><div class="grid2 btns"><button data-action="quote-status" data-id="${q.id}" data-v="concluido">Concluir</button><button data-action="quote-status" data-id="${q.id}" data-v="cotacao">Desfazer aprovação</button></div>`,
    recusado: `<div class="grid2 btns"><button data-action="quote-status" data-id="${q.id}" data-v="cotacao">Voltar para cotação</button><button class="danger" data-action="quote-del" data-id="${q.id}">Excluir</button></div>`,
    concluido: `<div class="grid2 btns"><button data-action="quote-status" data-id="${q.id}" data-v="aprovado">Reabrir</button><button data-action="quote-edit" data-id="${q.id}">Editar</button></div>`,
  }[q.status];
  return `<div class="row"><button class="ghost small" data-action="quote">‹ Todos os orçamentos</button><button class="small primary" data-action="quote-new" data-v="${q.project_id || ''}">+ Novo orçamento</button></div>
  <section class="card"><div class="row"><h2>${esc(q.item)}</h2><i class="b st-${q.status}">${ST_ORC[q.status]}</i></div>
    <p><b>${esc(q.supplier)}</b>${q.project_id ? ` · ${esc(projName(q.project_id))}` : ''}</p>
    <b class="big">${money(q.total)}</b>
    <p class="small muted">${esc(cond || 'condição de pagamento não informada')}${acc ? ` · pagar com ${esc(acc.name)} (${esc(memberName(acc.owner_id))})` : ''} · ${esc(q.category || L.categoriaDoItem(q.item))}</p>
    ${q.notes ? `<p class="small">${esc(q.notes)}</p>` : ''}
    ${q.status === 'aprovado' || q.status === 'concluido' ? `<div class="pbar"><i style="width:${p.pct}%"></i><i class="ap" style="width:${p.total ? Math.min(100 - p.pct, p.agendado / p.total * 100) : 0}%"></i></div>
    <div class="grid2 nums"><div><small>Pago</small><b class="pos">${money(p.pago)}</b></div><div><small>Agendado</small><b>${money(p.agendado)}</b></div></div>
    ${Math.abs(p.semAgenda) > 0.01 && q.status === 'aprovado' ? `<p class="small warn">⚠️ ${p.semAgenda > 0 ? `${money(p.semAgenda)} ainda sem pagamento agendado` : `pagamentos passam do total em ${money(-p.semAgenda)}`}. Toque em "Editar / reprogramar".</p>` : ''}` : ''}
    ${acoes}
    ${q.status !== 'recusado' ? `<button class="ghost small danger" data-action="quote-del" data-id="${q.id}">Excluir orçamento</button>` : ''}
  </section>
  ${p.ligados.length ? `<section class="card"><h3>Pagamentos</h3><ul class="txlist">${p.ligados.slice().sort((a, b) => a.date.localeCompare(b.date)).map(t => txRow(t, t.status === 'previsto' ? `<div class="row end"><button class="primary small" data-action="confirm" data-id="${t.id}">Pagar</button></div>` : '')).join('')}</ul>
    <p class="small muted">Cada pagamento aparece em Contas, no fluxo de caixa e na obra. Quando sair do banco (importação ou Open Finance), ele é conciliado neste mesmo lançamento, sem duplicar.</p></section>` : ''}
  ${rivais.length ? `<section class="card"><h3>Comparar com outros orçamentos de ${esc(q.item)}</h3><ul class="list">${rivais.map(o => `<li data-action="quote" data-id="${o.id}"><span>${esc(o.supplier)} <i class="b st-${o.status}">${ST_ORC[o.status]}</i></span><span class="right"><b>${money(o.total)}</b><small class="${o.total < q.total ? 'pos' : 'neg'}">${o.total === q.total ? 'mesmo valor' : (o.total < q.total ? '' : '+') + money(o.total - q.total)}</small></span></li>`).join('')}</ul></section>` : ''}`;
}
function quoteForm(q = {}, projectId) {
  const novo = !q.id;
  const accs = S.accounts.filter(a => !a.archived);
  if (novo && exigeContaPropria()) return;
  const def = q.account_id || (myAccounts().find(a => a.kind === 'conta') || myAccounts()[0]).id;
  openModal(`<h2>${novo ? 'Novo orçamento' : 'Editar orçamento'}</h2><form>
    ${S.projects.length ? `<label>Obra<select name="proj">${projOptions(q.project_id ?? projectId)}</select></label>` : ''}
    <label>Item / serviço<input name="item" list="itens" required value="${esc(q.item || '')}" placeholder="Móveis planejados, Pedreiro…" ${novo ? 'autofocus' : ''} id="qitem"></label>
    <label>Fornecedor / prestador<input name="supplier" required value="${esc(q.supplier || '')}"></label>
    <div class="grid2"><label>Valor total<input name="total" inputmode="decimal" required value="${q.total != null ? String(q.total).replace('.', ',') : ''}" placeholder="0,00"></label>
    <label>Categoria${catSelect({ value: q.category || '', id: 'qcat', vazio: 'Automática pelo item' })}</label></div>
    <h3 class="sub">Condição de pagamento</h3>
    <div class="grid2"><label>Entrada (opcional)<input name="entry" inputmode="decimal" value="${q.entry_amount ? String(q.entry_amount).replace('.', ',') : ''}" placeholder="0,00"></label>
    <label>Data da entrada<input type="date" name="entry_date" value="${q.entry_date || ''}"></label></div>
    <div class="grid2"><label>Nº de parcelas<input name="n" type="number" min="1" max="120" value="${q.installments || 1}"></label>
    <label>1º vencimento<input type="date" name="first_due" value="${q.first_due || ''}"></label></div>
    <label>Pagar com<select name="acc">${accOptions(def, accs)}</select></label>
    <label>Observações (prazo, contato, o que inclui)<input name="notes" value="${esc(q.notes || '')}"></label>
    ${novo ? '<label class="check"><input type="checkbox" name="aprovar"> Já está aprovado — agendar os pagamentos agora</label>' : ''}
    ${q.status === 'aprovado' ? '<p class="small muted">Ao salvar, os pagamentos ainda não feitos são reprogramados com a nova condição. O que já foi pago é mantido.</p>' : ''}
    <button class="primary">Salvar</button></form>`, async fd => {
    const total = Math.abs(L.parseMoney(fd.total)); if (!total) throw new Error('Informe o valor total.');
    const row = { project_id: fd.proj || null, item: fd.item.trim(), supplier: fd.supplier.trim(), total, category: fd.cat.trim() || L.categoriaDoItem(fd.item),
      entry_amount: fd.entry ? Math.abs(L.parseMoney(fd.entry)) : null, entry_date: fd.entry_date || null,
      installments: Math.max(1, parseInt(fd.n || '1', 10)), first_due: fd.first_due || null, account_id: fd.acc || null, notes: fd.notes.trim() || null };
    if (!('proj' in fd)) delete row.project_id;
    if (row.entry_amount && row.entry_amount >= total) throw new Error('A entrada não pode ser maior ou igual ao total.');
    if (novo) {
      const [criado] = await db.insert('quotes', row);
      S.quote = criado.id; S.view = 'orcamentos';
      await reload(); render();
      if (fd.aprovar) { try { await approveQuote(criado); } catch (e) { toast('Orçamento salvo, mas não foi aprovado: ' + (e.message || e), 6000); } }
    } else {
      await db.update('quotes', q.id, row);
      if (q.status === 'aprovado') {
        const mudouCondicao = ['total', 'entry_amount', 'entry_date', 'installments', 'first_due', 'account_id'].some(k => String(q[k] ?? '') !== String(row[k] ?? ''));
        await reload();
        if (mudouCondicao) { await reprogramQuote({ ...q, ...row }, true); toast('Pagamentos reprogramados'); }
        else for (const t of L.quoteProgress(q, S.transactions).ligados.filter(t => t.status === 'previsto'))
          await db.update('transactions', t.id, { project_id: row.project_id ?? q.project_id ?? null, category: row.category });
      }
    }
  });
  const it = $('#qitem'), ct = $('#qcat');
  it?.addEventListener('change', () => { if (!ct.value) ct.value = L.categoriaDoItem(it.value); });
}
async function reprogramQuote(q, reprogramar = false) {
  const p = L.quoteProgress(q, S.transactions);
  for (const t of p.ligados.filter(t => t.status === 'previsto')) await db.remove('transactions', t.id);
  const pagas = p.ligados.filter(t => t.status !== 'previsto' && t.installment).length;
  const rows = L.quoteSchedule(q, p.pago, L.todayISO(), { pagas, reprogramar });
  if (rows.length) await db.insert('transactions', rows);
  await reload();
}
async function approveQuote(q) {
  if (!q.account_id) throw new Error('Escolha a conta que vai pagar (Editar).');
  if (!q.first_due && !q.entry_date) q = { ...q, first_due: L.todayISO() };
  await db.update('quotes', q.id, { status: 'aprovado', approved_at: new Date().toISOString(), first_due: q.first_due || null });
  await reprogramQuote({ ...q, status: 'aprovado' });
  const outros = S.quotes.filter(o => o.id !== q.id && o.status === 'cotacao' && o.item.trim().toLowerCase() === q.item.trim().toLowerCase() && (o.project_id || null) === (q.project_id || null));
  if (outros.length && await ask(`Marcar os outros ${outros.length} orçamento(s) de "${q.item}" como recusados?`)) for (const o of outros) await db.update('quotes', o.id, { status: 'recusado' });
  toast('Aprovado: pagamentos agendados em Contas, no fluxo de caixa e na obra');
}
async function setQuoteStatus(q, st) {
  const p = L.quoteProgress(q, S.transactions);
  const previstos = p.ligados.filter(t => t.status === 'previsto');
  if (st === 'aprovado' && q.status === 'concluido') { await db.update('quotes', q.id, { status: 'aprovado' }); return; }
  if ((st === 'cotacao' || st === 'recusado' || st === 'concluido') && previstos.length) {
    const msg = st === 'concluido' ? `Concluir e remover ${previstos.length} pagamento(s) ainda agendado(s) (${money(p.agendado)})?` : `Remover ${previstos.length} pagamento(s) agendado(s) deste orçamento? O que já foi pago fica registrado.`;
    if (!await ask(msg)) return;
    for (const t of previstos) await db.remove('transactions', t.id);
  }
  await db.update('quotes', q.id, { status: st });
}
async function deleteQuote(q) {
  const p = L.quoteProgress(q, S.transactions);
  if (!await ask(`Excluir o orçamento de ${q.supplier}?${p.pago ? ` Os ${money(p.pago)} já pagos continuam nos lançamentos e na obra.` : ''}`)) return;
  for (const t of p.ligados) { if (t.status === 'previsto') await db.remove('transactions', t.id); else await db.update('transactions', t.id, { quote_id: null }); }
  await db.remove('quotes', q.id); S.quote = null;
}
function quoteExtraForm(q) {
  const accs = S.accounts.filter(a => !a.archived);
  openModal(`<h2>Pagamento extra — ${esc(q.supplier)}</h2><form>
    <label>Descrição<input name="desc" required value="${esc(q.item)} — ${esc(q.supplier)} (extra)"></label>
    <div class="grid2"><label>Valor<input name="valor" inputmode="decimal" required autofocus></label><label>Data<input type="date" name="date" required value="${L.todayISO()}"></label></div>
    <label>Pagar com<select name="acc">${accOptions(q.account_id, accs)}</select></label>
    <label class="check"><input type="checkbox" name="pago" checked> Já foi pago</label>
    <label class="check"><input type="checkbox" name="aditivo" checked> Somar ao total do orçamento (aditivo)</label>
    <button class="primary">Salvar</button></form>`, async fd => {
    const v = Math.abs(L.parseMoney(fd.valor)); if (!v) throw new Error('Informe o valor.');
    await db.insert('transactions', { account_id: fd.acc, date: fd.date, description: fd.desc.trim(), merchant_key: L.merchantKey(q.supplier), amount: -v,
      category: q.category || L.categoriaDoItem(q.item), status: fd.pago ? 'conciliado' : 'previsto', source: 'orcamento', project_id: q.project_id || null, quote_id: q.id });
    if (fd.aditivo) await db.update('quotes', q.id, { total: L.round2(Number(q.total) + v) });
  });
}


// ================================================================ Open Finance (Meu Pluggy)
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// traduz os erros do Pluggy para algo que dá para resolver
function erroOF(txt) {
  if (!txt) return '';
  if (/uuid|ID inv[aá]lido|404|not found/i.test(txt)) return 'O "ID da conexão" está errado. Ele é um código longo, como a1b2c3d4-5e6f-7a8b-9c0d-1e2f3a4b5c6d, que aparece em dashboard.pluggy.ai → sua aplicação → Demo → Itens conectados. Toque em "Alterar chaves" e cole esse código.';
  if (/401|403|credenciais|unauthorized|clientId|clientSecret/i.test(txt)) return 'O Client ID ou o Client Secret não confere. Copie de novo em dashboard.pluggy.ai → sua aplicação e toque em "Alterar chaves".';
  if (/expirou|LOGIN_ERROR|AUTHORIZATION/i.test(txt)) return 'A autorização do Nubank expirou. Renove em meu.pluggy.ai e depois toque em Sincronizar.';
  return '';
}
async function carregarOF() {
  const box = $('#ofbox'); if (!box) return;
  const st = await db.pluggyStatus(); S.of = st;
  if (!$('#ofbox')) return;
  if (st.demo) { box.innerHTML = '<p class="small muted">Disponível na versão conectada (fora do modo demonstração).</p>'; return; }
  if (!st.conectado) {
    box.innerHTML = `<p class="small">Liga o seu Nubank ao app: Pix, débito, crédito e saldo entram sozinhos (atualização diária do Meu Pluggy; o app busca a cada 6 horas) e já chegam conciliados com o que estava agendado.</p>
      <p class="small muted">Cada pessoa conecta só as próprias contas. É gratuito e somente leitura — ninguém consegue movimentar dinheiro por aqui.</p>
      <button class="primary" data-action="of-config">Conectar meu Open Finance</button>`;
    return;
  }
  const minhas = myAccounts();
  const contas = st.accounts || [];
  const quando = st.last_sync_at ? `última busca ${new Date(st.last_sync_at).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}` : 'ainda não sincronizado';
  const erro = st.last_status && (erroOF(st.last_status) || /^Erro|Conex[aã]o .*:/.test(st.last_status));
  const bancoEm = (st.last_status || '').match(/Meu Pluggy atualizou o banco em ([^·]+)/)?.[1]?.trim();
  const resumo = (st.last_status || '').replace(/\s*·?\s*Meu Pluggy atualizou o banco em [^·]+/, '').replace(/\s*·?\s*\d+ conta\(s\) do banco sem vínculo — escolha em Mais → Open Finance/, '');
  const semVinc = contas.filter(c => !(st.account_map || {})[c.id]);
  box.innerHTML = `<div class="of-status"><span class="of-dot ${erro ? 'erro' : ''}"></span><div><b>${erro ? 'Conectado, com erro na última busca' : 'Conectado'}</b><small>App buscou: ${quando.replace('última busca ', '')}</small>${bancoEm ? `<small>Dados do banco de: <b>${esc(bancoEm)}</b></small>` : ''}</div></div>
    <p class="small muted">O Meu Pluggy busca no Nubank <b>1 vez por dia</b>, sozinho; o app pega o que ele trouxe a cada 6 horas. "Sincronizar agora" não força o banco: só busca o que o Meu Pluggy já tem.</p>
    ${semVinc.length ? `<div class="card alert"><p class="small"><b>${semVinc.map(c => esc(c.name || 'Conta')).join(', ')}</b> ainda não ${semVinc.length > 1 ? 'estão ligadas' : 'está ligada'} a uma conta do app — ${semVinc.some(c => c.type === 'CREDIT') ? 'as compras no cartão de crédito não estão entrando' : 'os lançamentos dela não estão entrando'}. Escolha abaixo${semVinc.some(c => c.type === 'CREDIT') && !minhas.some(a => a.kind === 'cartao') ? ' (primeiro cadastre o cartão em <b>Contas e cartões</b>, no topo desta tela, como tipo Cartão)' : ''}.</p></div>` : ''}
    ${st.last_status ? (erro
      ? `<div class="card alert"><p class="small"><b>Não foi possível buscar as transações.</b> ${esc(erroOF(st.last_status) || st.last_status)}</p><p class="small muted">Detalhe técnico: ${esc(st.last_status)}</p></div>`
      : `<p class="small muted of-resumo">${esc(resumo)}</p>`) : ''}
    ${contas.length ? `<h3 class="sub">Contas do banco → contas do app</h3><div class="of-contas">${contas.map(c => {
      const cartao = c.type === 'CREDIT';
      return `<div class="of-conta"><div class="lead">${iconeConta({ name: 'Nubank ' + (c.name || ''), kind: cartao ? 'cartao' : 'conta' }, true)}<div><b>${esc(c.name || 'Conta')}</b><small>${cartao ? 'Cartão de crédito' : 'Conta'}${c.number ? ` · final ${esc(String(c.number).slice(-4))}` : ''}</small></div></div>
      <select data-ofmap="${esc(c.id)}" aria-label="Conta do app para ${esc(c.name || 'esta conta')}"><option value="">— escolha —</option><option value="ignorar" ${(() => { const v = (st.account_map || {})[c.id]; return v && (v === 'ignorar' || !minhas.some(a => a.id === v)) ? 'selected' : ''; })()}>Não importar</option>${minhas.filter(a => a.kind === (cartao ? 'cartao' : 'conta')).map(a => `<option value="${a.id}" ${(st.account_map || {})[c.id] === a.id ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}</select></div>`; }).join('')}</div>` : ''}
    <h3 class="sub">Bancos conectados</h3><div class="of-contas">${(st.item_ids || []).map(id => {
      const doItem = contas.filter(c => c.itemId === id), banco = doItem.find(c => c.type === 'BANK') || doItem[0];
      const nome = banco ? String(banco.name || '').replace(/\s*-\s*Institui[cç][aã]o de Pagamento.*$/i, '').replace(/\s*\(.*\)\s*$/, '') : 'Conexão';
      return `<div class="of-conta"><div class="lead">${iconeConta({ name: nome, kind: 'conta' }, true)}<div><b>${esc(nome || 'Conexão')}</b><small>${doItem.length ? `${doItem.length} conta${doItem.length > 1 ? 's' : ''} · ` : 'ainda não sincronizado · '}ID ${esc(id.slice(0, 8))}…</small></div></div>
        ${(st.item_ids || []).length > 1 ? `<button class="small ghost danger" data-action="of-item-del" data-v="${esc(id)}">Remover</button>` : ''}</div>`; }).join('')}</div>
    <button class="block" data-action="of-item-add">+ Adicionar banco</button>
    <button class="primary block" data-action="of-sync">Sincronizar agora</button>
    <div class="grid2 of-btns"><button data-action="of-config">Alterar chaves</button><button class="danger" data-action="of-del">Desconectar</button></div>`;
  box.querySelectorAll('[data-ofmap]').forEach(sel => sel.addEventListener('change', () => safe(async () => {
    const map = {}; box.querySelectorAll('[data-ofmap]').forEach(x => { if (x.value) map[x.dataset.ofmap] = x.value; });
    await db.pluggySetMap(map); toast('Vínculo salvo');
  })));
}
// mais um banco: só o ID da conexão nova (as chaves continuam as mesmas)
function ofItemForm() {
  const st = S.of || {};
  openModal(`<h2>Adicionar banco</h2>
    <ol class="small passos">
      <li>Na <b>Carteira do Pluggy</b> (meu.pluggy.ai), conecte o banco novo e autorize no app do banco.</li>
      <li>Em <b>dashboard.pluggy.ai</b> → sua aplicação → <b>Demo</b>, toque em <b>Conectar conta → MeuPluggy</b> (se o banco ainda não aparecer em "Itens conectados").</li>
      <li>Em <b>Itens conectados</b>, abra o item novo e toque em <b>Copiar Item ID</b>.</li>
    </ol>
    <form><label>ID da conexão nova<input name="item" required autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="a1b2c3d4-5e6f-7a8b-9c0d-1e2f3a4b5c6d"></label>
      <button class="primary">Adicionar e sincronizar</button></form>`, async fd => {
    const id = fd.item.trim();
    if (!UUID_RE.test(id)) throw new Error('Isso não é um ID da conexão. É um código longo, como a1b2c3d4-5e6f-7a8b-9c0d-1e2f3a4b5c6d.');
    if ((st.item_ids || []).includes(id)) throw new Error('Esse banco já está conectado.');
    await db.pluggySave(st.client_id, '', [...(st.item_ids || []), id]);
    toast('Banco adicionado. Buscando transações…', 4000);
    setTimeout(() => safe(async () => { await sincronizarOF(); carregarOF(); }), 300);
  });
}
function ofForm() {
  const st = S.of || {};
  openModal(`<h2>Conectar Open Finance</h2>
    <ol class="small passos">
      <li>Em <b>meu.pluggy.ai</b>: crie a conta e toque em <b>Conectar Minha Conta</b> → Nubank (autorize no app do Nubank).</li>
      <li>Em <b>dashboard.pluggy.ai</b> (mesmo e-mail): crie uma <b>aplicação</b>; em "Conectar conta" escolha <b>MeuPluggy</b>.</li>
      <li>Na aplicação, copie o <b>Client ID</b> e o <b>Client Secret</b> (aba Aplicação) e o <b>ID da conexão</b> (em Demo → Itens conectados).</li>
    </ol>
    <form>
      <label>Client ID<input name="cid" required autocomplete="off" value="${esc(st.client_id || '')}"></label>
      <label>Client Secret<input name="secret" type="password" autocomplete="new-password" ${st.conectado ? 'placeholder="deixe vazio para manter o atual"' : 'required'}></label>
      <label>ID(s) da conexão (um por linha)<textarea name="items" rows="3" required placeholder="a1b2c3d4-5e6f-7a8b-9c0d-1e2f3a4b5c6d" autocapitalize="off" spellcheck="false">${esc((st.item_ids || []).join('\n'))}</textarea></label>
      <p class="small muted">A chave secreta é guardada criptografada no servidor (Supabase Vault) e nunca volta para o app nem fica no GitHub.</p>
      <button class="primary">Salvar e sincronizar</button></form>`, async fd => {
    const items = fd.items.split(/[\s,;]+/).map(x => x.trim()).filter(Boolean);
    if (!items.length) throw new Error('Informe o ID da conexão.');
    const ruins = items.filter(x => !UUID_RE.test(x));
    if (ruins.length) throw new Error(`"${ruins[0]}" não é um ID da conexão. O ID é um código longo, como a1b2c3d4-5e6f-7a8b-9c0d-1e2f3a4b5c6d: em dashboard.pluggy.ai, abra sua aplicação → Demo → Itens conectados e copie o ID do Nubank.`);
    await db.pluggySave(fd.cid.trim(), fd.secret, items);
    toast('Chaves salvas. Buscando transações…', 4000);
    setTimeout(() => safe(sincronizarOF), 300);
  });
}
async function sincronizarOF() {
  toast('Buscando transações no banco…', 8000);
  const r = await db.pluggySync();
  const res = (r.resultados || [])[0] || {};
  if (res.erro) { await reload(); render(); throw new Error(erroOF(res.erro) || res.erro); }
  if (res.avisos?.length && !res.contas) { await reload(); render(); throw new Error(erroOF(res.avisos.join(' ')) || res.avisos.join(' ')); }
  const em = res.bancoEm ? new Date(res.bancoEm).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '';
  toast(`Open Finance: ${res.novos || 0} novo(s), ${res.conciliados || 0} conciliado(s)${em ? ` · dados do banco de ${em}` : ''}${!res.novos && em ? ' (o Meu Pluggy ainda não trouxe nada mais novo)' : ''}${res.semVinculo ? ` · ${res.semVinculo} conta(s) sem vínculo` : ''}`, 8000);
  await reload(); await juntarFixosPrevistos(); render();
}

// ================================================================ obras / centros de custo
function obraNums(p) {
  const tx = S.transactions.filter(t => t.project_id === p.id);
  const realizado = -sum(tx.filter(t => t.status !== 'previsto').map(t => t.amount));
  const aPagar = -sum(tx.filter(t => t.status === 'previsto').map(t => t.amount));
  const orc = Number(p.budget) || 0;
  const orcado = sum(S.quotes.filter(q => q.project_id === p.id && (q.status === 'aprovado' || q.status === 'concluido')).map(q => q.total));
  return { tx, realizado, aPagar, orc, orcado, comprometido: L.round2(realizado + aPagar), saldo: L.round2(orc - realizado - aPagar) };
}
function obraBar(n) {
  if (!n.orc) return '';
  const r = Math.min(100, n.realizado / n.orc * 100), a = Math.min(100 - r, n.aPagar / n.orc * 100);
  return `<div class="pbar"><i style="width:${r}%"></i><i class="ap" style="width:${a}%"></i></div>`;
}
function obrasResumo() {
  const ps = activeProjects(); if (!ps.length) return '';
  return `<section class="card"><div class="row"><h3>Obras</h3><button class="small ghost" data-action="tab" data-v="obras">ver</button></div><ul class="list">${ps.map(p => { const n = obraNums(p);
    return `<li data-action="obra" data-id="${p.id}"><span>${esc(p.name)}<br><small>${n.orc ? `${Math.round(n.comprometido / n.orc * 100)}% do orçamento comprometido` : 'sem orçamento'}</small></span><b>${money(n.realizado)}</b></li>`; }).join('')}</ul></section>`;
}
function viewObras() {
  const p = S.obra && S.projects.find(x => x.id === S.obra);
  if (p) {
    const n = obraNums(p);
    const cats = {};
    for (const t of n.tx) if (t.status !== 'previsto') cats[t.category || 'Sem categoria'] = (cats[t.category || 'Sem categoria'] || 0) - t.amount;
    const cl = Object.entries(cats).sort((a, b) => b[1] - a[1]), max = cl[0]?.[1] || 1;
    const prev = n.tx.filter(t => t.status === 'previsto').sort((a, b) => a.date.localeCompare(b.date));
    const real = n.tx.filter(t => t.status !== 'previsto').sort((a, b) => b.date.localeCompare(a.date));
    return `<button class="ghost small" data-action="obra">‹ Todas as obras</button>
    <section class="card"><div class="row"><h2>${esc(p.name)}</h2><button class="small" data-action="project-edit" data-id="${p.id}">Editar</button></div>
      ${obraBar(n)}
      <div class="grid2 nums"><div><small>Orçamento</small><b>${n.orc ? money(n.orc) : '—'}</b></div><div><small>Realizado (pago)</small><b>${money(n.realizado)}</b></div>
      <div><small>A pagar (agendado)</small><b>${money(n.aPagar)}</b></div><div><small>Saldo do orçamento</small><b class="${n.saldo < 0 ? 'neg' : 'pos'}">${n.orc ? money(n.saldo) : '—'}</b></div></div>
      ${n.orcado ? `<p class="small">Orçamentos aprovados: <b>${money(n.orcado)}</b>${n.orc ? ` · ${Math.round(n.orcado / n.orc * 100)}% do orçamento da obra` : ''}</p>` : ''}
      <div class="grid2 btns"><button class="primary" data-action="quote-new" data-v="${p.id}">+ Orçamento</button><button data-action="payable-new" data-v="pagar">+ Pagamento avulso</button></div></section>
    ${(() => { const qs = S.quotes.filter(q => q.project_id === p.id && q.status !== 'recusado'); return qs.length ? `<section class="card"><h3>Orçamentos</h3><ul class="list">${qs.map(quoteLi).join('')}</ul></section>` : ''; })()}
    <section class="card"><h3>Por categoria</h3>${cl.map(([c, v]) => `<div class="bar"><span>${esc(c)}</span><i style="width:${Math.max(3, v / max * 100)}%"></i><b>${money(v)}</b></div>`).join('') || '<p class="muted">Nenhum gasto ainda. Ao lançar ou conciliar, escolha esta obra.</p>'}</section>
    ${prev.length ? `<section class="card"><h3>A pagar</h3><ul class="txlist">${prev.map(t => txRow(t, `<div class="row end"><button class="primary small" data-action="confirm" data-id="${t.id}">Pagar</button></div>`)).join('')}</ul></section>` : ''}
    <section class="card"><h3>Gastos realizados</h3><ul class="txlist">${real.map(t => txRow(t)).join('') || '<li class="muted pad">—</li>'}</ul></section>`;
  }
  const ps = S.projects.slice().sort((a, b) => (b.active !== false) - (a.active !== false) || a.name.localeCompare(b.name));
  const tot = ps.filter(p => p.active !== false).map(obraNums);
  return `${ps.length ? `<section class="grid2"><div class="card kpi"><small>Total realizado nas obras</small><b>${money(sum(tot.map(n => n.realizado)))}</b></div><div class="card kpi"><small>A pagar nas obras</small><b class="neg">${money(sum(tot.map(n => n.aPagar)))}</b></div></section>` : ''}
  ${ps.map(p => { const n = obraNums(p); return `<section class="card obra ${p.active === false ? 'off' : ''}" data-action="obra" data-id="${p.id}">
    <div class="row"><h3>${esc(p.name)}</h3><b>${money(n.realizado)}</b></div>${obraBar(n)}
    <small class="muted">${n.orc ? `Orçamento ${money(n.orc)} · a pagar ${money(n.aPagar)} · saldo <span class="${n.saldo < 0 ? 'neg' : ''}">${money(n.saldo)}</span>` : `a pagar ${money(n.aPagar)} · sem orçamento definido`}</small></section>`; }).join('')
    || '<section class="card"><p>Cadastre cada obra ou reforma para acompanhar orçamento, gastos e contas a pagar separadamente.</p></section>'}
  <button class="primary block" data-action="project-new">+ Nova obra / centro de custo</button>
  <button class="ghost block" data-action="tab" data-v="orcamentos">‹ Voltar para Orçamentos</button>`;
}
function projectForm(p = {}) {
  openModal(`<h2>${p.id ? 'Editar obra' : 'Nova obra / centro de custo'}</h2><form>
    <label>Nome<input name="name" required autofocus value="${esc(p.name || '')}" placeholder="Ex.: Reforma da cozinha"></label>
    <label>Orçamento total (opcional)<input name="budget" inputmode="decimal" value="${p.budget ? String(p.budget).replace('.', ',') : ''}" placeholder="0,00"></label>
    ${p.id ? `<label class="check"><input type="checkbox" name="active" ${p.active !== false ? 'checked' : ''}> Em andamento</label>` : ''}
    <button class="primary">Salvar</button></form>`, async fd => {
    const row = { name: fd.name.trim(), budget: fd.budget ? Math.abs(L.parseMoney(fd.budget)) : null };
    if (p.id) await db.update('projects', p.id, { ...row, active: !!fd.active }); else await db.insert('projects', row);
  });
}

// ================================================================ modais
function openModal(html, onSubmit) {
  const m = $('#modal');
  m.innerHTML = `<div class="sheet"><button class="x" data-action="close">×</button>${html}</div>`;
  m.classList.remove('hidden');
  const f = m.querySelector('form');
  if (f) f.addEventListener('click', e => { const b = e.target.closest('button'); if (b) f._sub = b.value; });
  if (f && onSubmit) {
    f.insertAdjacentHTML('beforeend', '<p class="form-erro" role="alert"></p>');
    f.addEventListener('input', () => { f.querySelector('.form-erro').textContent = ''; });
    f.addEventListener('submit', async e => {
      e.preventDefault();
      if (f._busy) return;
      const fd = Object.fromEntries(new FormData(f)); fd._submitter = e.submitter?.value || f._sub; f._sub = null;
      document.activeElement?.blur?.();
      const btn = e.submitter || f.querySelector('button.primary'), texto = btn?.textContent;
      f._busy = true; f.querySelectorAll('button').forEach(b => b.disabled = true); if (btn) btn.textContent = 'Salvando…';
      try {
        const keep = await onSubmit(fd, f);
        if (keep !== true) { if (m.contains(f)) m.classList.add('hidden'); await reload(); render(); }
      } catch (err) {
        console.error(err);
        const msg = String(err.message || err);
        if (msg === 'SESSAO' || /JWT|not authenticated/i.test(msg)) return sessaoPerdida();
        f.querySelector('.form-erro').textContent = msg;
      } finally {
        f._busy = false; f.querySelectorAll('button').forEach(b => b.disabled = false); if (btn && texto) btn.textContent = texto;
      }
    });
  }
  setTimeout(() => m.querySelector('[autofocus]')?.focus(), 50);
  return m;
}
const closeModal = () => { const m = $('#modal'); if (m.querySelector('form')?._busy) return; m.classList.add('hidden'); };
// contas separadas por dono: as minhas primeiro; as dos outros num grupo com o nome da pessoa
const accOptions = (sel, list = myAccounts()) => {
  const opt = a => `<option value="${a.id}" ${a.id === sel ? 'selected' : ''}>${esc(a.name)}${a.kind === 'cartao' && !/cart/i.test(a.name) ? ' (cartão)' : ''}${S.members.length > 1 && a.owner_id !== me() ? ' · ' + esc(memberName(a.owner_id)) : ''}</option>`;
  const minhas = list.filter(a => a.owner_id === me()), outras = list.filter(a => a.owner_id !== me());
  if (!outras.length) return minhas.map(opt).join('');
  const donos = [...new Set(outras.map(a => a.owner_id))];
  return (minhas.length ? `<optgroup label="Minhas contas">${minhas.map(opt).join('')}</optgroup>` : '')
    + donos.map(o => `<optgroup label="Contas de ${esc(memberName(o))}">${outras.filter(a => a.owner_id === o).map(opt).join('')}</optgroup>`).join('');
};
// quem ainda não cadastrou a própria conta não pode lançar receita/fixo/importação na conta do outro sem querer
function exigeContaPropria() {
  if (myAccounts().length) return false;
  toast('Primeiro cadastre a SUA conta (ou cartão). Assim o lançamento fica no seu nome e não no de outra pessoa.', 6000);
  accountForm();
  return true;
}

function txForm(t = {}) {
  const novo = !t.id, entrada = t.amount > 0;
  const accs = novo ? S.accounts.filter(a => !a.archived && podeMexer(a)) : S.accounts.filter(a => !a.archived || a.id === t.account_id);
  if (novo && exigeContaPropria()) return;
  const acc = accById(t.account_id) || accs.find(a => a.kind === 'cartao') || accs[0];
  openModal(`<h2>${novo ? 'Novo lançamento' : 'Editar lançamento'}</h2>${t._nota ? `<p class="small assist-nota">${t._nota}</p>` : ''}<form>
    <div class="seg wide"><label><input type="radio" name="tipo" value="saida" ${entrada ? '' : 'checked'}>Saída</label><label><input type="radio" name="tipo" value="entrada" ${entrada ? 'checked' : ''}>Entrada</label></div>
    <label>Valor<input name="valor" inputmode="decimal" required placeholder="0,00" ${novo ? 'autofocus' : ''} value="${t.amount != null ? String(Math.abs(t.amount)).replace('.', ',') : ''}"></label>
    <label>Descrição<input name="desc" required value="${esc(t.description || '')}" id="fdesc"></label>
    <label>Categoria${catSelect({ value: t.category || '', id: 'txcat', tipo: entrada ? 'receita' : 'gasto', vazio: 'Sem categoria (conciliar depois)' })}</label>
    <div class="grid2"><label>Data<input type="date" name="date" required value="${t.date || L.todayISO()}"></label>
    <label>Conta / cartão<select name="acc" id="facc">${accOptions(acc?.id, accs)}</select></label></div>
    ${S.projects.length ? `<label>Obra / centro de custo<select name="proj">${projOptions(t.project_id)}</select></label>` : ''}
    ${novo ? `<label id="lparc">Parcelas (só cartão)<input name="parc" type="number" min="1" max="48" value="${t.parcelas || 1}"></label>` : ''}
    <label class="check"><input type="checkbox" name="priv" ${t.private ? 'checked' : ''}> Privado (só eu vejo)</label>
    <button class="primary" value="salvar">Salvar</button>
    ${t.status === 'previsto' ? '<button class="ghost" value="confirmar">Confirmar como pago/recebido</button>' : ''}
    ${!novo ? `<button class="ghost danger" value="excluir" formnovalidate>${t.recurring_id ? 'Pular este mês' : 'Excluir'}</button>` : ''}
    ${!novo ? `<p class="small muted">Origem: ${esc(t.source)}${t.external_id ? ' · confirmado pelo extrato do banco' : ''}${t.installment ? ' · parcela ' + esc(t.installment) : ''}</p>` : ''}
  </form>`, async fd => {
    if (fd._submitter === 'excluir') {
      if (!await ask(t.recurring_id ? 'Pular este fixo neste mês?' : 'Excluir este lançamento?')) return true;
      if (t.recurring_id) await db.update('transactions', t.id, { amount: 0, status: 'conciliado', description: t.description + ' (pulado)' });
      else await db.remove('transactions', t.id);
      return;
    }
    const amount = (fd.tipo === 'entrada' ? 1 : -1) * Math.abs(L.parseMoney(fd.valor));
    if (!amount) throw new Error('Informe o valor.');
    const description = fd.desc.trim(), key = L.merchantKey(description);
    const category = fd.cat.trim() || ruleCat(key) || null;
    const base = { account_id: fd.acc, date: fd.date, description, merchant_key: key, amount: L.round2(amount), category, private: !!fd.priv,
      status: category ? 'conciliado' : 'a_conciliar' };
    if ('proj' in fd) base.project_id = fd.proj || null;
    if (fd.cat.trim() && !t.quote_id && !t.installment && !t.recurring_id) await db.upsertRule(key, fd.cat.trim());
    if (!novo) {
      if (t.status === 'previsto' && fd._submitter !== 'confirmar') base.status = 'previsto';
      await db.update('transactions', t.id, base); return;
    }
    const n = parseInt(fd.parc || '1', 10), a = accById(fd.acc);
    if (n > 1 && a.kind === 'cartao') { await db.insert('transactions', L.splitInstallments({ ...base, source: t._source || 'manual' }, n, a.closing_day)); return; }
    // o banco já trouxe este lançamento? então não cria de novo (só passa a categoria para o do banco)
    let diferenteDe = null;
    if (a?.balance_at) {
      const [par] = L.manuaisDuplicados([...S.transactions, { ...base, id: '_novo', source: 'manual' }], id => id === fd.acc).filter(p => p.manual.id === '_novo');
      if (par && (par.certeza || await ask(`O banco já trouxe ${money(par.banco.amount)} em ${L.fmtDate(par.banco.date)}: "${par.banco.description}". É este mesmo lançamento? (OK = sim, não criar de novo · Cancelar = são diferentes, criar)`))) {
        if (category && (!par.banco.category || par.banco.status === 'a_conciliar')) await db.update('transactions', par.banco.id, { category, status: 'conciliado' });
        toast(`Esse lançamento já veio do banco (${L.fmtDate(par.banco.date)} · ${par.banco.description}) — não criei de novo`, 6000); return;
      }
      if (par) diferenteDe = par.banco.id;   // você disse que são diferentes: não perguntar de novo
    }
    const prev = L.findMatch(base, S.transactions.filter(x => x.status === 'previsto'), fd.acc);
    if (prev && await ask(`Isso é o "${prev.description}" previsto para ${L.fmtDate(prev.date)}? (OK = sim, confirmar o fixo)`)) {
      await db.update('transactions', prev.id, { ...base, description: prev.description, project_id: base.project_id || prev.project_id || null, category: category || prev.category, status: (category || prev.category) ? 'conciliado' : 'a_conciliar' });
      return;
    }
    const [novoTx] = await db.insert('transactions', { ...base, source: t._source || 'manual' }) || [];
    if (diferenteDe && novoTx?.id) { const k = JSON.parse(localStorage.getItem('dup-diferentes') || '[]'); k.push(novoTx.id + '|' + diferenteDe); localStorage.setItem('dup-diferentes', JSON.stringify(k)); }
  });
  const d = $('#fdesc'), c = $('#txcat');
  d?.addEventListener('change', () => { if (!c.value) c.value = ruleCat(L.merchantKey(d.value)) || ''; });
  const syncParc = () => { const lp = $('#lparc'); if (lp) lp.classList.toggle('hidden', accById($('#facc').value)?.kind !== 'cartao'); };
  $('#facc')?.addEventListener('change', syncParc); syncParc();
}

// ---------------- metas de orçamento por categoria
function metasCard(mk = L.monthKey(L.todayISO())) {
  const hoje = L.todayISO(), prog = L.budgetProgress(S.budgets || [], S.transactions, mk, hoje);
  if (!prog.length) {
    if (!S.transactions.length) return '';
    return `<section class="card"><div class="row"><h3>Metas por categoria</h3><button class="small" data-action="metas">Definir metas</button></div>
      <p class="small muted">Defina quanto a casa pode gastar por mês em cada categoria (Mercado, Delivery, Lazer…). O app acompanha, avisa aos 80% e quando o ritmo vai estourar. Dá para sugerir os valores pela média dos últimos meses.</p></section>`;
  }
  const tot = prog.reduce((a, p) => ({ meta: a.meta + p.meta, gasto: a.gasto + p.gasto }), { meta: 0, gasto: 0 });
  const cor = { ok: '', atencao: 'warn', estourou: 'neg' };
  return `<section class="card metas" data-dobra="metas"><div class="row"><h3>Metas de ${L.monthLabel(mk).split(' ')[0]}</h3><button class="small ghost" data-action="metas">editar</button></div>
    <p class="small muted">Usado ${money(tot.gasto)} de ${money(tot.meta)} · ${money(Math.max(0, tot.meta - tot.gasto))} livres nas categorias com meta</p>
    ${prog.map(p => {
      const g = Math.min(100, p.gasto / p.meta * 100), a = Math.max(0, Math.min(100 - g, p.agendado / p.meta * 100));
      return `<div class="meta ${cor[p.status]}" data-action="meta-extrato" data-v="${esc(p.category)}">
        <div class="row"><span class="lead">${iconeCategoria(p.category, true)}<span>${esc(p.category)}</span></span><b>${money(p.gasto)} <small class="muted">de ${money(p.meta)}</small></b></div>
        <div class="pbar thin"><i class="${p.status === 'estourou' ? 'g' : ''}" style="width:${g}%"></i><i class="ap" style="width:${a}%"></i></div>
        <small class="muted">${p.status === 'estourou' ? `passou ${money(-p.resta)}` : `resta ${money(p.resta)}`}${p.agendado ? ` · ${money(p.agendado)} agendado` : ''}${p.status === 'atencao' && p.projecao > p.meta ? ` · ritmo leva a ${money(p.projecao)}` : ''}</small></div>`;
    }).join('')}</section>`;
}
function budgetForm() {
  const hoje = L.todayISO(), medias = L.categoryAverages(S.transactions, hoje, 3, new Set(catNomes('receita'))), atual = Object.fromEntries((S.budgets || []).map(b => [b.category, b]));
  const cats = catNomes('gasto').sort((a, b) => (medias[b] || 0) - (medias[a] || 0) || a.localeCompare(b, 'pt-BR'));
  const fmt = v => (v ? String(L.round2(v)).replace('.', ',') : '');
  openModal(`<h2>Metas por mês</h2>
    <p class="small muted">Quanto a casa pode gastar por mês em cada categoria. Deixe vazio para não ter meta. Ao lado, a média dos últimos 3 meses.</p>
    <button class="ghost small" type="button" id="sugerir">Sugerir pela média (10% abaixo)</button>
    <form class="metas-form">${cats.map(c => `<label class="row"><span>${esc(c)}${medias[c] ? ` <small class="muted">média ${money(medias[c])}</small>` : ''}</span>
      <input name="m:${esc(c)}" inputmode="decimal" placeholder="—" value="${fmt(atual[c]?.amount)}" data-media="${medias[c] || ''}" style="max-width:7.5rem"></label>`).join('')}
    <button class="primary">Salvar metas</button></form>`, async fd => {
    for (const c of cats) {
      const v = L.round2(Math.abs(L.parseMoney(fd['m:' + c] || '0')));
      const b = atual[c];
      if (v > 0 && !b) await db.insert('budgets', { category: c, amount: v });
      else if (v > 0 && Math.abs(b.amount - v) > 0.004) await db.update('budgets', b.id, { amount: v });
      else if (!v && b) await db.remove('budgets', b.id);
    }
    toast('Metas salvas');
  });
  $('#sugerir')?.addEventListener('click', () => {
    document.querySelectorAll('.metas-form input[data-media]').forEach(i => {
      const m = Number(i.dataset.media); if (m && !i.value) i.value = String(Math.round(m * 0.9 / 10) * 10).replace('.', ',');
    });
  });
}

// ---------------- assistente de lançamento por texto (digitado ou ditado pelo microfone do teclado)
function assistenteBox() {
  if (!S.accounts.length) return '';
  return `<form class="assist" id="assist-form" autocomplete="off">
    <input id="assist" enterkeyhint="send" placeholder="Ex.: gastei 45,90 na padaria no cartão">
    <button class="primary" aria-label="Lançar">${svg('<path d="M5 12h14M13 6l6 6-6 6"/>')}</button></form>`;
}
function ligarAssistente() {
  const f = $('#assist-form'); if (!f || f._ligado) return; f._ligado = true;
  f.addEventListener('submit', e => {
    e.preventDefault();
    const txt = $('#assist').value.trim(); if (!txt) return;
    if (exigeContaPropria()) return;
    const r = L.parseAssistente(txt, { today: L.todayISO(), me: me(), members: S.members, ruleCat, categorias: [...catNomes('gasto'), ...catNomes('receita')],
      accounts: S.accounts.filter(a => !a.archived && podeMexer(a)) });
    if (r.valor == null) { toast('Não achei o valor. Ex.: "mercado 312,40" ou "recebi 3700 salário".', 5000); return; }
    const acc = accById(r.account_id);
    const partes = [`${r.amount > 0 ? 'Entrada' : 'Saída'} de <b>${money(Math.abs(r.amount))}</b>`, r.parcelas > 1 ? `em ${r.parcelas}x` : '',
      `em ${esc(L.fmtDate(r.date))}`, acc ? `· ${esc(acc.name)}${acc.owner_id !== me() ? ' de ' + esc(memberName(acc.owner_id)) : ''}` : '',
      r.category ? `· ${esc(r.category)}` : '· sem categoria (pode escolher abaixo)'];
    $('#assist').value = '';
    txForm({ description: r.description, amount: r.amount, date: r.date, account_id: r.account_id, category: r.category, parcelas: r.parcelas,
      _source: 'assistente', _nota: `Entendi: ${partes.filter(Boolean).join(' ')}. Confira e toque em Salvar.` });
  });
}

// ---------------- categorias da casa
const catsAtivas = () => (S.categories || []).filter(c => !c.archived);
function catNomes(kind) {
  const lista = catsAtivas().filter(c => c.kind === kind).map(c => c.name);
  return lista.length ? lista.sort((a, b) => a.localeCompare(b, 'pt-BR')) : [...L.CATEGORIAS_PADRAO[kind]];
}
async function garantirCategorias() {
  // categorias que entraram depois no padrão: cria uma vez nas casas que já existiam
  const NOVAS = [['Vale-transporte', 'receita'], ['Doações', 'gasto'], ['Dízimos e ofertas', 'gasto']];
  if ((S.categories || []).length) {
    // "Doações e dízimo" virou duas: Doações (fica com o que já foi lançado) e Dízimos e ofertas (nova)
    const velha = S.categories.find(c => c.name === 'Doações e dízimo');
    if (velha && !S.categories.some(c => c.name === 'Doações')) {
      await db.update('categories', velha.id, { name: 'Doações' }); await db.renameCategory('Doações e dízimo', 'Doações'); await reload();
    }
    const falta = NOVAS.filter(([n]) => !S.categories.some(c => c.name === n) && !localStorage.getItem('cat-nova:' + n));
    if (!falta.length) return;
    await db.seedCategories(falta.map(([name, kind]) => ({ name, kind })));
    falta.forEach(([n]) => localStorage.setItem('cat-nova:' + n, '1'));
    return reload();
  }
  await db.seedCategories([...L.CATEGORIAS_PADRAO.gasto.map(name => ({ name, kind: 'gasto' })), ...L.CATEGORIAS_PADRAO.receita.map(name => ({ name, kind: 'receita' }))]);
  await reload();
}
/** Lista de categorias (select de verdade: no iPhone abre a roda com todas as opções). */
function catSelect({ name = 'cat', value = '', tipo = 'gasto', id = '', required = false, vazio = 'Sem categoria' } = {}) {
  const outro = tipo === 'receita' ? 'gasto' : 'receita';
  const grupos = [[tipo === 'receita' ? 'Receitas' : 'Gastos', catNomes(tipo)], [outro === 'receita' ? 'Receitas' : 'Gastos', catNomes(outro)], ['Movimentações (não contam como gasto)', L.MOVIMENTACOES]];
  const todas = grupos.flatMap(g => g[1]);
  const opt = c => `<option value="${esc(c)}" ${c === value ? 'selected' : ''}>${esc(c)}</option>`;
  return `<select name="${name}" ${id ? `id="${id}"` : ''} ${required ? 'required' : ''} data-cat="${tipo}">
    <option value="">${esc(vazio)}</option>
    ${value && !todas.includes(value) ? opt(value) : ''}
    ${grupos.map(([g, l]) => `<optgroup label="${esc(g)}">${l.map(opt).join('')}</optgroup>`).join('')}
    <option value="__nova">+ Nova categoria…</option></select>`;
}
// "+ Nova categoria…" em qualquer lista: cria na hora e já seleciona
document.addEventListener('change', e => {
  const sel = e.target.closest?.('select[data-cat]'); if (!sel || sel.value !== '__nova') return;
  const nome = (prompt('Nome da nova categoria:') || '').trim().replace(/\s+/g, ' ');
  if (!nome) { sel.value = ''; return; }
  const existe = [...sel.options].find(o => o.value.toLowerCase() === nome.toLowerCase());
  if (existe) { sel.value = existe.value; return; }
  const kind = sel.dataset.cat === 'receita' ? 'receita' : 'gasto';
  const o = new Option(nome, nome, true, true); sel.insertBefore(o, sel.lastElementChild); sel.value = nome;
  safe(async () => { await db.insert('categories', { name: nome, kind }); S.categories.push({ name: nome, kind, archived: false }); toast(`Categoria "${nome}" criada`); });
});

// junta a categoria "de" na "para": lançamentos, fixos, regras, metas e orçamentos passam para "para"; "de" é excluída
async function juntarCategoria(de, para) {
  const bDe = (S.budgets || []).find(b => b.category === de.name), bPara = (S.budgets || []).find(b => b.category === para.name);
  if (bDe && bPara) await db.remove('budgets', bDe.id);      // a meta que fica é a da categoria que fica
  await db.renameCategory(de.name, para.name);
  await db.remove('categories', de.id);
}
function categoriasModal() {
  const metas = Object.fromEntries((S.budgets || []).map(b => [b.category, b.amount]));
  const dup = L.categoriasDuplicadas(S.categories || []);
  S.catDup = dup;
  const usoCat = n => S.transactions.filter(t => t.category === n).length;
  const linha = c => `<li data-action="cat-edit" data-id="${c.id}"><span class="lead">${iconeCategoria(c.name, true)}<span>${esc(c.name)}</span></span>${metas[c.name] ? `<small>limite ${money(metas[c.name])}/mês</small>` : '<small class="muted">sem limite</small>'}</li>`;
  const grupo = kind => catsAtivas().filter(c => c.kind === kind).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  const arq = (S.categories || []).filter(c => c.archived);
  openModal(`<h2>Categorias e limites</h2>
    <p class="small muted">Toque numa categoria para renomear, pôr limite mensal ou arquivar. O limite vira meta na tela Início.</p>
    ${dup.length ? `<div class="card alert dup"><p class="small"><b>Encontrei ${dup.length} categoria${dup.length > 1 ? 's' : ''} repetida${dup.length > 1 ? 's' : ''}.</b> Ao juntar, os lançamentos, fixos, regras e metas passam para a da direita e a da esquerda é excluída.</p>
      <ul class="list">${dup.map((d, i) => `<li><span>${esc(d.de.name)} <small>(${usoCat(d.de.name)})</small> → <b>${esc(d.para.name)}</b> <small>(${usoCat(d.para.name)})</small></span><button class="small" type="button" data-action="cat-juntar" data-v="${i}">Juntar</button></li>`).join('')}</ul>
      ${dup.length > 1 ? `<button class="primary" type="button" data-action="cat-juntar" data-v="todas">Juntar todas</button>` : ''}</div>` : ''}
    <button class="primary" type="button" data-action="cat-new">Nova categoria</button>
    <h3 class="sub">Gastos</h3><ul class="list">${grupo('gasto').map(linha).join('')}</ul>
    <h3 class="sub">Receitas</h3><ul class="list">${grupo('receita').map(linha).join('')}</ul>
    ${arq.length ? `<h3 class="sub">Arquivadas</h3><ul class="list">${arq.map(c => `<li data-action="cat-edit" data-id="${c.id}" class="off"><span>${esc(c.name)}</span><small>reativar</small></li>`).join('')}</ul>` : ''}
    <h3 class="sub">Movimentações</h3><p class="small muted">${L.MOVIMENTACOES.join(', ')}: fixas, não contam como gasto nem receita.</p>`);
}
function categoriaForm(c = {}) {
  const nova = !c.id, meta = (S.budgets || []).find(b => b.category === c.name);
  openModal(`<h2>${nova ? 'Nova categoria' : 'Editar categoria'}</h2><form>
    <label>Nome<input name="nome" required maxlength="40" value="${esc(c.name || '')}"></label>
    <div class="seg wide"><label><input type="radio" name="kind" value="gasto" ${c.kind !== 'receita' ? 'checked' : ''}>Gasto</label><label><input type="radio" name="kind" value="receita" ${c.kind === 'receita' ? 'checked' : ''}>Receita</label></div>
    <label class="klim">Limite por mês (opcional)<input name="limite" inputmode="decimal" placeholder="Sem limite" value="${meta ? String(meta.amount).replace('.', ',') : ''}"></label>
    ${!nova ? '<p class="small muted">Ao renomear, todos os lançamentos, fixos e regras com esta categoria passam a usar o novo nome.</p>' : ''}
    <button class="primary" value="salvar">Salvar</button>
    ${!nova ? `<button class="ghost ${c.archived ? '' : 'danger'}" value="arquivar" formnovalidate>${c.archived ? 'Reativar' : 'Arquivar (some das listas)'}</button>
      <details class="juntar"><summary>Juntar com outra categoria</summary>
        <p class="small muted">Tudo de "${esc(c.name)}" passa para a escolhida, e "${esc(c.name)}" é excluída.</p>
        <select name="juntar"><option value="">Escolha a categoria que fica</option>${(S.categories || []).filter(x => x.id !== c.id && x.kind === c.kind && !x.archived).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')).map(x => `<option value="${x.id}">${esc(x.name)}</option>`).join('')}</select>
        <button class="danger" value="juntar" formnovalidate>Juntar e excluir "${esc(c.name)}"</button></details>` : ''}
  </form>`, async fd => {
    if (fd._submitter === 'juntar') {
      const para = (S.categories || []).find(x => x.id === fd.juntar); if (!para) throw new Error('Escolha a categoria que fica.');
      if (!await ask(`Juntar "${c.name}" em "${para.name}"? "${c.name}" será excluída.`)) return;
      await juntarCategoria(c, para); toast(`"${c.name}" juntada em "${para.name}"`); await reload(); setTimeout(categoriasModal, 50); return;
    }
    if (fd._submitter === 'arquivar') { await db.update('categories', c.id, { archived: !c.archived }); await reload(); setTimeout(categoriasModal, 50); return; }
    const nome = fd.nome.trim().replace(/\s+/g, ' ');
    if (L.MOVIMENTACOES.includes(nome)) throw new Error('Esse nome é reservado.');
    if ((S.categories || []).some(x => x.id !== c.id && x.name.toLowerCase() === nome.toLowerCase())) throw new Error('Já existe uma categoria com esse nome.');
    if (nova) await db.insert('categories', { name: nome, kind: fd.kind });
    else {
      await db.update('categories', c.id, { name: nome, kind: fd.kind });
      if (nome !== c.name) await db.renameCategory(c.name, nome);
    }
    const lim = L.round2(Math.abs(L.parseMoney(fd.limite || '0')));
    const b = (S.budgets || []).find(x => x.category === nome) || meta;
    if (fd.kind === 'gasto' && lim > 0) { if (b) await db.update('budgets', b.id, { amount: lim, category: nome }); else await db.insert('budgets', { category: nome, amount: lim }); }
    else if (b) await db.remove('budgets', b.id);
    await reload(); setTimeout(categoriasModal, 50);
  });
  const sync = () => $('.klim')?.classList.toggle('hidden', document.querySelector('[name=kind]:checked')?.value !== 'gasto');
  document.querySelectorAll('[name=kind]').forEach(r => r.addEventListener('change', sync)); sync();
}

function memberForm(m) {
  if (!m) return;
  openModal(`<h2>Editar ${m.id === me() ? 'meu nome' : esc(m.name)}</h2><form>
    <label>Nome<input name="nome" required value="${esc((m.name || '').trim())}"></label>
    <button class="primary">Salvar</button></form>`, async fd => {
    await db.updateMember(m.id, { name: fd.nome.trim() });
    await reload();
  });
}

function accountForm(a = {}) {
  const novo = !a.id;
  openModal(`<h2>${novo ? 'Nova conta ou cartão' : 'Editar ' + esc(a.name)}</h2><form>
    <div class="seg wide"><label><input type="radio" name="kind" value="conta" ${!a.kind || a.kind === 'conta' ? 'checked' : ''}>Conta</label><label><input type="radio" name="kind" value="cartao" ${a.kind === 'cartao' ? 'checked' : ''}>Cartão de crédito</label><label><input type="radio" name="kind" value="beneficio" ${a.kind === 'beneficio' ? 'checked' : ''}>Benefício</label></div>
    <label>Nome<input name="name" required value="${esc(a.name || '')}" placeholder="Ex.: Nubank conta, Nubank cartão"></label>
    <label>Dono(a)<select name="owner">${S.members.map(m => `<option value="${m.id}" ${(a.owner_id || me()) === m.id ? 'selected' : ''}>${esc(m.name)}</option>`).join('')}</select></label>
    <label class="kconta">Saldo atual (como aparece no banco agora)<input name="saldo" inputmode="decimal" value="${a.id ? String(balance(a)).replace('.', ',') : ''}" placeholder="0,00"></label>
    <p class="small muted kconta">O saldo digitado já inclui tudo o que aconteceu até agora: lançamentos de datas anteriores (salário já recebido, pagamentos já feitos) não mexem mais nele. Se o saldo do app ficar diferente do banco, é só corrigir aqui.${a.balance_at ? ` Saldo de referência informado em ${L.fmtDate(L.todayISO(new Date(a.balance_at)))}.` : ''}</p>
    <div class="grid2 kcartao"><label>Dia de fechamento<input name="closing" type="number" min="1" max="31" value="${a.closing_day || ''}"></label>
    <label>Dia de vencimento<input name="due" type="number" min="1" max="31" value="${a.due_day || ''}"></label></div>
    <label>Nome do cartão na Carteira do iPhone<input name="wallet" value="${esc(a.wallet_name || '')}" placeholder="Ex.: Nubank"></label>
    <p class="small muted">Esse nome liga as compras feitas por Apple Pay a esta conta ou cartão.</p>
    <button class="primary" value="salvar">Salvar</button>
    ${!novo ? '<button class="ghost danger" value="arquivar" formnovalidate>Arquivar</button>' : ''}
  </form>`, async fd => {
    if (fd._submitter === 'arquivar') { if (await ask('Arquivar? Os lançamentos continuam guardados.')) await db.update('accounts', a.id, { archived: true }); return; }
    const row = { name: fd.name.trim(), kind: fd.kind, owner_id: fd.owner, wallet_name: fd.wallet.trim() || null };
    if (fd.kind === 'cartao') {
      row.closing_day = parseInt(fd.closing, 10); row.due_day = parseInt(fd.due, 10);
      if (!row.closing_day || !row.due_day) throw new Error('Informe os dias de fechamento e vencimento.');
    } else {
      const alvo = L.round2(L.parseMoney(fd.saldo || '0'));
      if (novo || a.kind !== fd.kind || Math.abs(alvo - balance(a)) > 0.004) {
        // o saldo digitado vale "agora": tudo o que já foi lançado até aqui está dentro dele;
        // só lançamentos com data futura (já baixados) ficam de fora
        const agora = new Date().toISOString(), hoje = L.todayISO();
        const futuros = novo ? 0 : sum(S.transactions.filter(t => t.account_id === a.id && t.status !== 'previsto' && t.date > hoje).map(t => t.amount));
        row.initial_balance = L.round2(alvo - futuros);
        row.balance_at = agora;
      }
    }
    if (novo) await db.insert('accounts', row); else await db.update('accounts', a.id, row);
  });
  const sync = () => { const k = document.querySelector('[name=kind]:checked').value;
    document.querySelectorAll('.kconta').forEach(e => e.classList.toggle('hidden', k === 'cartao'));
    document.querySelectorAll('.kcartao').forEach(e => e.classList.toggle('hidden', k !== 'cartao')); };
  document.querySelectorAll('[name=kind]').forEach(r => r.addEventListener('change', sync)); sync();
}

const SEM_PRES = [[1, 'Seg'], [2, 'Ter'], [3, 'Qua'], [4, 'Qui'], [5, 'Sex']];
/** "16 dias em janeiro × R$ 18,76" do fixo calculado por dia presencial, no recebimento do mês mk. */
function textoPorDia(p, mk) {
  const ref = p.ref === 'mesmo' ? mk : L.addMonthKey(mk, 1), d = L.diasPresenciais(ref, p.semana, p.fora || []);
  return `${d.dias} dia${d.dias === 1 ? '' : 's'} em ${L.monthLabel(ref).split(' ')[0]} × ${money(p.valor)}`;
}
/** Datas digitadas "25/01/2027, 08/02" → ISO (sem ano = a próxima vez que a data acontece). */
function lerDatas(txt) {
  const hoje = L.todayISO();
  return String(txt || '').split(/[,;\s]+/).filter(Boolean).map(s => {
    const m = s.match(/^(\d{1,2})\/(\d{1,2})(?:\/(\d{2}|\d{4}))?$/);
    const mk = m && `${m[3] ? (m[3].length === 2 ? '20' + m[3] : m[3]) : hoje.slice(0, 4)}-${m[2].padStart(2, '0')}`;
    if (!m || +m[2] < 1 || +m[2] > 12 || +m[1] < 1 || L.dayInMonth(mk, 31).slice(8) < +m[1]) throw new Error(`Data inválida: ${s}. Use dia/mês, separados por vírgula.`);
    const iso = `${mk}-${m[1].padStart(2, '0')}`;
    return !m[3] && iso.slice(0, 7) < hoje.slice(0, 7) ? `${+iso.slice(0, 4) + 1}${iso.slice(4)}` : iso;
  });
}
function lerPorDia(fd) {
  if (!fd.pdOn) return null;
  const p = { valor: Math.abs(L.parseMoney(fd.pdValor || '0')) || 0, semana: SEM_PRES.map(d => d[0]).filter(d => fd['pd' + d]), ref: fd.pdRef, fora: lerDatas(fd.pdFora) };
  if (!p.valor) throw new Error('Informe o valor por dia.');
  if (!p.semana.length) throw new Error('Marque os dias em que você vai presencial.');
  return p;
}
function recForm(r = {}) {
  const novo = !r.id;
  const accs = S.accounts.filter(a => !a.archived || a.id === r.account_id);
  if (novo && exigeContaPropria()) return;
  const defAcc = r.account_id || (myAccounts().find(a => a.kind === 'conta') || myAccounts()[0]).id;
  const pd = r.por_dia || null, mkAtual = L.monthKey(L.todayISO());
  const modal = openModal(`<h2>${novo ? 'Novo fixo' : 'Editar fixo'}</h2><form>
    <div class="seg wide"><label><input type="radio" name="kind" value="despesa" ${r.kind !== 'receita' ? 'checked' : ''}>Gasto fixo</label><label><input type="radio" name="kind" value="receita" ${r.kind === 'receita' ? 'checked' : ''}>Recebimento</label></div>
    <label>Descrição<input name="desc" required value="${esc(r.description || '')}" placeholder="Ex.: Aluguel, Salário, Escola"></label>
    <div class="grid2"><label>Valor<input name="valor" inputmode="decimal" required value="${r.amount != null ? String(r.amount).replace('.', ',') : ''}"></label>
    <label>Dia do mês<input name="day" type="number" min="1" max="31" required value="${r.day || ''}"></label></div>
    ${novo ? `<div class="grid2"><label>Parcelas <small class="muted">(se houver)</small><input name="parc" type="number" min="2" max="120" inputmode="numeric" placeholder="Todo mês"></label>
    <label>1ª parcela em<input name="mes0" type="month" value="${L.monthKey(L.todayISO())}"></label></div>
    <p class="small muted parc-nota">Com parcelas, o app agenda uma por mês com o valor acima ("(1/10)", "(2/10)"…) e para na última. Vazio = repete todo mês.</p>` : ''}
    <label class="check"><input type="checkbox" name="pdOn" ${pd ? 'checked' : ''}> Calcular por dia presencial (vale-transporte)</label>
    <div class="pd ${pd ? '' : 'hidden'}"><label>Valor por dia<input name="pdValor" inputmode="decimal" value="${pd ? String(pd.valor).replace('.', ',') : ''}" placeholder="0,00"></label>
      <p class="small muted">Dias em que vai presencial</p><div class="pd-sem">${SEM_PRES.map(([d, n]) => `<label class="check"><input type="checkbox" name="pd${d}" ${!pd || pd.semana.includes(d) ? 'checked' : ''}>${n}</label>`).join('')}</div>
      <label>O valor recebido cobre<select name="pdRef"><option value="seguinte">os dias do mês seguinte (adiantado)</option><option value="mesmo" ${pd?.ref === 'mesmo' ? 'selected' : ''}>os dias do próprio mês</option></select></label>
      <label>Outros dias sem ir <small class="muted">(férias, Carnaval, feriado da cidade)</small><input name="pdFora" value="${(pd?.fora || []).map(d => d.split('-').reverse().join('/')).join(', ')}" placeholder="Ex.: 08/02, 09/02"></label>
      <p class="small pd-previa"></p></div>
    <label>Conta / cartão (de quem é)<select name="acc">${accOptions(defAcc, accs)}</select></label>
    <label>Categoria${catSelect({ value: r.category || '', tipo: r.kind === 'receita' ? 'receita' : 'gasto' })}</label>
    <label class="check"><input type="checkbox" name="active" ${r.active !== false ? 'checked' : ''}> Ativo</label>
    <button class="primary" value="salvar">Salvar</button>
    ${!novo ? '<button class="ghost danger" value="excluir" formnovalidate>Excluir</button>' : ''}
  </form>`, async fd => {
    if (fd._submitter === 'excluir') {
      if (!await ask('Excluir este fixo? Os lançamentos já feitos continuam.')) return true;
      for (const p of S.transactions.filter(t => t.recurring_id === r.id && t.status === 'previsto' && t.ref_month >= L.monthKey(L.todayISO()))) await db.remove('transactions', p.id);
      await db.remove('recurring', r.id); return;
    }
    const porDia = lerPorDia(fd);
    const row = { kind: fd.kind, description: fd.desc.trim(), amount: porDia ? L.valorFixo({ por_dia: porDia }, mkAtual) : Math.abs(L.parseMoney(fd.valor)), day: parseInt(fd.day, 10),
      account_id: fd.acc, category: fd.cat.trim() || (fd.kind === 'receita' ? 'Salário' : null), active: !!fd.active };
    if (porDia || pd) row.por_dia = porDia;
    const n = parseInt(fd.parc || '0', 10);
    if (novo && n >= 2) {
      if (!row.amount) throw new Error('Informe o valor da parcela.');
      if (!/^\d{4}-\d{2}$/.test(fd.mes0 || '')) throw new Error('Informe o mês da 1ª parcela.');
      await db.insert('transactions', L.parcelasFixas({ account_id: row.account_id, description: row.description, valor: row.amount, dia: row.day, mk0: fd.mes0, n, kind: row.kind, category: row.category }));
      toast(`${n} parcelas agendadas de ${L.monthLabel(fd.mes0)} a ${L.monthLabel(L.addMonthKey(fd.mes0, n - 1))}`, 4500);
      return;
    }
    if (novo) await db.insert('recurring', row);
    else {
      await db.update('recurring', r.id, row);
      for (const p of S.transactions.filter(t => t.recurring_id === r.id && t.status === 'previsto' && t.ref_month >= L.monthKey(L.todayISO()))) await db.remove('transactions', p.id);
    }
    await reload(); await ensureRecurring();
  });
  // prévia: quantos dias, quais feriados saíram e o valor dos próximos meses
  const f = modal.querySelector('form'), previa = () => {
    const on = f.elements.pdOn.checked, cx = f.querySelector('.pd'), out = f.querySelector('.pd-previa');
    cx.classList.toggle('hidden', !on); f.elements.valor.readOnly = on;
    if (!on) return;
    try {
      const p = lerPorDia(Object.fromEntries(new FormData(f)));
      f.elements.valor.value = String(L.valorFixo({ por_dia: p }, mkAtual).toFixed(2)).replace('.', ',');
      out.innerHTML = [0, 1, 2, 3].map(i => { const mk = L.addMonthKey(mkAtual, i), ds = L.diasPresenciais(p.ref === 'mesmo' ? mk : L.addMonthKey(mk, 1), p.semana, p.fora).descontados;
        return `Recebe em <b>${L.monthLabel(mk).split(' ')[0]}</b>: ${textoPorDia(p, mk)} = <b>${money(L.valorFixo({ por_dia: p }, mk))}</b>${ds.length ? ` <span class="muted">(sem ${ds.map(x => `${L.fmtDate(x.date)} ${esc(x.nome)}`).join(', ')})</span>` : ''}`; }).join('<br>');
    } catch (e) { out.textContent = e.message; }
  };
  f.addEventListener('input', previa); previa();
}

function payForm(card, key) {
  const inv = invoices(card).find(i => i.key === key);
  const contas = S.accounts.filter(a => !a.archived && a.kind === 'conta' && podeMexer(a))
    .sort((a, b) => (b.owner_id === card.owner_id) - (a.owner_id === card.owner_id));   // conta do dono do cartão primeiro
  openModal(`<h2>Pagar fatura ${esc(card.name)}</h2><p>${L.monthLabel(key)} · falta ${money(inv.remaining)}</p><form>
    <label>Valor<input name="valor" inputmode="decimal" required value="${String(inv.remaining).replace('.', ',')}"></label>
    <div class="grid2"><label>Data<input type="date" name="date" required value="${L.todayISO()}"></label>
    <label>Pagar com<select name="acc">${accOptions(contas[0]?.id, contas)}</select></label></div>
    <button class="primary">Registrar pagamento</button></form>`, async fd => {
    const v = Math.abs(L.parseMoney(fd.valor)); if (!v) throw new Error('Valor inválido');
    const desc = `Fatura ${card.name} ${L.monthLabel(key)}`;
    const rows = [{ account_id: card.id, date: fd.date, description: desc, amount: v, category: 'Pagamento de fatura', status: 'conciliado', invoice_ref: key, source: 'manual' }];
    if (fd.acc) rows.push({ account_id: fd.acc, date: fd.date, description: desc, amount: -v, category: 'Pagamento de fatura', status: 'conciliado', source: 'manual', invoice_ref: key });
    await db.insert('transactions', rows);
  });
}

function importForm() {
  const accs = S.accounts.filter(a => !a.archived);
  if (exigeContaPropria()) return;
  openModal(`<h2>Importar do Nubank</h2><form>
    <label>Para qual conta/cartão?<select name="acc">${accOptions(myAccounts()[0]?.id, accs)}</select></label>
    <label>Arquivo CSV<input type="file" name="file" accept=".csv,text/csv" required></label>
    <div id="prev"></div>
    <button class="primary" id="ibtn">Analisar</button></form>`, async (fd, form) => {
    if (!form._plan) {
      const text = await fd.file.text();
      const parsed = L.parseNubankCSV(text);
      const acc = accById(fd.acc);
      if (parsed.kind !== acc.kind) throw new Error(parsed.kind === 'cartao' ? 'Esse arquivo é de FATURA de cartão — escolha um cartão.' : 'Esse arquivo é de EXTRATO de conta — escolha uma conta.');
      const plan = L.planImport(parsed.rows, S.transactions, fd.acc, S.rules);
      form._plan = plan; form._acc = fd.acc;
      const c = t => plan.filter(p => p.type === t).length, auto = plan.filter(p => p.type === 'new' && p.cat).length;
      $('#prev').innerHTML = `<ul class="list">
        <li><span>Já lançados — serão confirmados</span><b>${c('match')}</b></li>
        <li><span>Novos, categoria reconhecida</span><b>${auto}</b></li>
        <li><span>Novos, para conciliar</span><b>${c('new') - auto}</b></li>
        <li><span>Já importados antes (ignorados)</span><b>${c('dup')}</b></li></ul>`;
      $('#ibtn').textContent = 'Importar';
      return true;
    }
    const plan = form._plan, accId = form._acc;
    for (const p of plan.filter(p => p.type === 'match')) {
      const cat = p.tx.category || p.cat;
      await db.update('transactions', p.tx.id, { external_id: p.row.external_id, amount: p.row.amount,
        date: p.tx.status === 'previsto' ? p.row.date : p.tx.date, category: cat || null, status: cat ? 'conciliado' : 'a_conciliar' });
    }
    const novos = plan.filter(p => p.type === 'new').map(p => ({ account_id: accId, date: p.row.date, description: p.row.description,
      merchant_key: p.key, amount: p.row.amount, category: p.cat, status: p.cat ? 'conciliado' : 'a_conciliar', source: 'importacao', external_id: p.row.external_id }));
    for (let i = 0; i < novos.length; i += 200) await db.insert('transactions', novos.slice(i, i + 200));
    toast(`Importação concluída: ${novos.length} novos, ${plan.filter(p => p.type === 'match').length} confirmados.`);
  });
}

// ================================================================ ações
async function conciliarGrupo(g, category, lembrar, project_id) {
  const ids = g.itens.map(t => t.id);
  await db.updateMany('transactions', ids, { category, status: 'conciliado', ...(project_id !== undefined ? { project_id: project_id || null } : {}) });
  let extra = 0;
  if (lembrar && g.key && !g.key.includes('-')) {
    await db.upsertRule(g.key, category);
    const outros = S.transactions.filter(o => !ids.includes(o.id) && o.status === 'a_conciliar' && (o.merchant_key || L.merchantKey(o.description)) === g.key && Math.sign(o.amount) === Math.sign(g.total));
    if (outros.length) { await db.updateMany('transactions', outros.map(o => o.id), { category, status: 'conciliado' }); extra = outros.length; }
  }
  return ids.length + extra;
}
// O lançamento do banco "vira" o previsto: o previsto fica com valor, data e conta reais, e a cópia do banco sai.
async function baixarPrevisto(t, prevId, cat) {
  const p = S.transactions.find(x => x.id === prevId); if (!p) throw new Error('Previsto não encontrado. Atualize a tela.');
  const category = (cat && cat !== '__nova' ? cat : '') || p.category || null;
  await db.remove('transactions', t.id);   // sai antes, para o código do banco poder ir para o previsto
  await db.update('transactions', p.id, { amount: t.amount, date: t.date, account_id: t.account_id, external_id: t.external_id || null,
    category, status: category ? 'conciliado' : 'a_conciliar' });
  toast(`Baixado em "${p.description}" (${L.fmtDate(p.date)}) com ${money(t.amount)} de ${L.fmtDate(t.date)}`, 5000);
  await reload(); render();
}
async function conciliarTudo() {
  const grupos = (S.gruposConc || []).filter(g => g.sugestao && !g.pre);   // o que parece um previsto fica para você confirmar
  if (!grupos.length) return;
  let n = 0;
  for (const g of grupos) n += await conciliarGrupo(g, g.sugestao.category, true);
  toast(`${n} lançamento${n > 1 ? 's' : ''} conciliado${n > 1 ? 's' : ''} e ${grupos.length} regra${grupos.length > 1 ? 's' : ''} aprendida${grupos.length > 1 ? 's' : ''}`, 5000);
  await reload(); render();
}

const EM_ANDAMENTO = new Set();
function onClick(e) {
  const el = e.target.closest('[data-action]'); if (!el) return;
  const { action, v, id } = el.dataset;
  const go = fn => { e.preventDefault(); const k = action + (id || v || ''); if (EM_ANDAMENTO.has(k)) return; EM_ANDAMENTO.add(k); el.classList.add('wait'); safe(fn).finally(() => { EM_ANDAMENTO.delete(k); el.classList?.remove('wait'); }); };
  switch (action) {
    case 'tab': S.view = v; if (el.closest('.tabs')) { S.quote = null; S.obra = null; } render(); scrollTo(0, 0); break;
    case 'scope': S.scope = v; render(); break;
    case 'owner': S.owner = v; render(); break;
    case 'limpar-filtros': S.busca = ''; S.fCat = ''; S.fAcc = ''; S.fTipo = ''; render(); break;
    case 'ext-manuais': e.preventDefault?.(); S.extVerManuais = !S.extVerManuais; render(); break;
    case 'ext-tipo': e.preventDefault?.(); S.fTipo = S.fTipo === v ? '' : v; render(); break;
    case 'month': S.month = L.addMonthKey(S.month, +v); render(); break;
    case 'inv': S.cardInv[el.dataset.card] = v; render(); break;
    case 'add': {
      // o "+" abre o formulário da aba em que a pessoa está
      if (S.view === 'orcamentos') { const q = S.quote && S.quotes.find(x => x.id === S.quote); quoteForm({}, q?.project_id || (S.orcObra !== 'todas' && S.orcObra !== 'sem' ? S.orcObra : null)); }
      else if (S.view === 'obras' && S.obra) quoteForm({}, S.obra);
      else if (S.view === 'obras') projectForm();
      else if (S.view === 'agenda' && S.agenda === 'fixos') recForm();
      else if (S.view === 'agenda' && S.agenda === 'pagar') payableForm('pagar');
      else txForm();
      break;
    }
    case 'edit': if (e.target.closest('button') && e.target.closest('button') !== el) return; txForm(S.transactions.find(t => t.id === id)); break;
    case 'confirm': go(async () => { const t = S.transactions.find(t => t.id === id);
      const b = t.recurring_id && L.bancoDoFixo(t, S.transactions);
      if (b) { await juntarFixo({ fixo: t, banco: b }); toast(`O banco já trouxe este pagamento (${L.fmtDate(b.date)}) — juntei os dois ✓`, 5000); await reload(); render(); return; }
      await db.update('transactions', id, { status: t.category ? 'conciliado' : 'a_conciliar', ...(t.date > L.todayISO() ? { date: L.todayISO() } : {}) }); toast('Baixado ✓'); await reload(); render(); }); break;
    case 'dup-juntar': go(async () => {
      const pares = fixosDup().filter(p => !id || p.fixo.id === id);
      if (!pares.length || !await ask(pares.length > 1 ? `Juntar os ${pares.length} pares? Os lançados à mão serão excluídos e ficam os do banco.` : `Juntar? "${pares[0].fixo.description}" (lançado à mão) será excluído e fica "${pares[0].banco.description}" do banco.`)) return;
      for (const p of pares) await juntarFixo(p);
      toast(`Juntei ${pares.length} ✓`); await reload(); render(); }); break;
    case 'dup-nao': { const s = dupIgnorados(); s.add(id); localStorage.setItem('fixo-nao-dup', JSON.stringify([...s])); render(); break; }
    case 'close': closeModal(); break;
    case 'convite': conviteModal(); break;
    case 'agenda': S.view = 'agenda'; S.agenda = v; render(); scrollTo(0, 0); break;
    case 'fluxo-abrir': fluxoAbrir(+v); break;
    case 'fluxo-mes': fluxoMes(v); break;
    case 'fluxo-meses': S.fluxoMeses = +v; render(); break;
    case 'fluxo-estim': S.fluxoEstim = S.fluxoEstim === false; render(); break;
    case 'pagar-mes': { const atual = L.monthKey(L.todayISO()), cur = S.pagarMk || atual;
      if (v === 'tudo' || v === 'dois') S.pagarMk = v;
      else if (v === '0') S.pagarMk = atual;
      else if (v === 'prox') S.pagarMk = L.addMonthKey(atual, 1);
      else { const nv = L.addMonthKey(/^\d{4}-\d{2}$/.test(cur) ? cur : atual, +v); if (nv >= L.addMonthKey(atual, -12) && nv <= L.addMonthKey(atual, 11)) S.pagarMk = nv; }
      render(); break; }
    case 'pagar-tipo': S.pagarTipo = v; render(); break;
    case 'obra': S.view = 'obras'; S.obra = id || null; render(); scrollTo(0, 0); break;
    case 'project-new': projectForm(); break;
    case 'project-edit': projectForm(S.projects.find(p => p.id === id)); break;
    case 'payable-new': payableForm(v); break;
    case 'orc-obra': S.orcObra = v; render(); break;
    case 'of-config': ofForm(); break;
    case 'of-sync': go(sincronizarOF); break;
    case 'of-item-add': ofItemForm(); break;
    case 'of-item-del': go(async () => {
      const st = S.of || {}, resto = (st.item_ids || []).filter(x => x !== v);
      if (!resto.length) return;
      if (!await ask('Remover este banco do Open Finance? Os lançamentos já importados continuam; só param de chegar novos.')) return;
      await db.pluggySave(st.client_id, '', resto); toast('Banco removido'); carregarOF();
    }); break;
    case 'of-del': go(async () => { if (!await ask('Desconectar o Open Finance? A chave guardada é apagada; os lançamentos já importados continuam.')) return; await db.pluggyDelete(); toast('Desconectado'); render(); }); break;
    case 'quote': S.view = 'orcamentos'; S.quote = id || null; render(); scrollTo(0, 0); break;
    case 'quote-new': quoteForm({}, v || null); break;
    case 'quote-edit': quoteForm(S.quotes.find(q => q.id === id)); break;
    case 'quote-extra': quoteExtraForm(S.quotes.find(q => q.id === id)); break;
    case 'quote-approve': go(async () => { await approveQuote(S.quotes.find(q => q.id === id)); await reload(); render(); }); break;
    case 'quote-status': go(async () => { await setQuoteStatus(S.quotes.find(q => q.id === id), v); await reload(); render(); }); break;
    case 'quote-del': go(async () => { await deleteQuote(S.quotes.find(q => q.id === id)); await reload(); render(); }); break;
    case 'account-new': accountForm(); break;
    case 'account-edit': accountForm(accById(id)); break;
    case 'ben-recolher': S.benRecolhido = !S.benRecolhido; S.benRecolhido ? localStorage.setItem('ben-recolhido', '1') : localStorage.removeItem('ben-recolhido'); render(); break;
    case 'ben-saldo': { const a = accById(id); if (a) beneficioSaldoForm(a); } break;
    case 'member-edit': memberForm(S.members.find(m => m.id === id)); break;
    case 'metas': budgetForm(); break;
    case 'categorias': categoriasModal(); break;
    case 'cat-new': categoriaForm(); break;
    case 'cat-edit': categoriaForm((S.categories || []).find(c => c.id === id)); break;
    case 'meta-extrato': S.view = 'lancamentos'; S.fCat = v; S.busca = ''; S.month = L.monthKey(L.todayISO()); render(); break;
    case 'rec-new': recForm(); break;
    case 'dupm-sim': go(async () => { const m = S.transactions.find(t => t.id === id), b = S.transactions.find(t => t.id === v); if (!m || !b) return;
      if (m.category && (!b.category || b.status === 'a_conciliar')) await db.update('transactions', b.id, { category: m.category, status: 'conciliado' });
      await db.remove('transactions', m.id); S.dupSuspeitos = (S.dupSuspeitos || []).filter(p => p.manual.id !== id); toast('Fiquei com o do banco ✓'); await reload(); render(); }); break;
    case 'dupm-nao': { const k = JSON.parse(localStorage.getItem('dup-diferentes') || '[]'); k.push(id + '|' + v); localStorage.setItem('dup-diferentes', JSON.stringify(k));
      S.dupSuspeitos = (S.dupSuspeitos || []).filter(p => p.manual.id !== id); render(); break; }
    case 'fixo-antecipar': go(async () => {   // fixo de um mês seguinte já pago: lança como pago hoje, ligado ao mês dele
      const r = S.recurring.find(r => r.id === id); if (!r) return;
      const [row] = L.recurringToCreate([r], S.transactions, v);
      if (!row) { toast('Este mês já está lançado'); return; }
      await db.insert('transactions', { ...row, date: L.todayISO(), status: row.category ? 'conciliado' : 'a_conciliar', source: 'fixo' });
      toast(`${r.description} de ${L.monthLabel(v).split(' ')[0]} marcado como pago ✓`); await reload(); render(); }); break;
    case 'rec-edit': recForm(S.recurring.find(r => r.id === id)); break;
    case 'pay': payForm(accById(el.dataset.card), v); break;
    case 'import': importForm(); break;
    case 'conc-tudo': go(conciliarTudo); break;
    case 'cat-juntar': go(async () => {
      const lista = v === 'todas' ? (S.catDup || []) : [(S.catDup || [])[+v]].filter(Boolean);
      if (!lista.length) return;
      if (!await ask(lista.length > 1 ? `Juntar ${lista.length} pares de categorias? As da esquerda serão excluídas e tudo passa para as do plural.` : `Juntar "${lista[0].de.name}" em "${lista[0].para.name}"? "${lista[0].de.name}" será excluída e tudo passa para "${lista[0].para.name}".`)) return;
      for (const d of lista) await juntarCategoria(d.de, d.para);
      toast(`${lista.length} categoria${lista.length > 1 ? 's' : ''} juntada${lista.length > 1 ? 's' : ''}`); await reload(); categoriasModal();
    }); break;
    case 'inicio-mes': { const hoje = L.monthKey(L.todayISO()); S.inicioMes = +v === 0 ? hoje : L.addMonthKey(S.inicioMes || hoje, +v); if (S.inicioMes > hoje) S.inicioMes = hoje; render(); const c = el.dataset.fica && $('[data-dobra="categorias"]'); c ? scrollTo(0, c.getBoundingClientRect().top + scrollY - ($('header')?.offsetHeight || 60) - 8) : scrollTo(0, 0); break; }
    case 'kpi': kpiModal(v); break;
    case 'saldo-contas': saldoContasModal(); break;
    case 'fechamento': S.view = 'fechamento'; render(); scrollTo(0, 0); break;
    case 'fech-pdf': { const t = document.title; document.title = `Fechamento ${S.fechAno || L.todayISO().slice(0, 4)}`;
      document.body.classList.add('imprimindo'); setTimeout(() => { window.print(); setTimeout(() => { document.body.classList.remove('imprimindo'); document.title = t; }, 500); }, 50); break; }
    case 'fech-toggle': { const st = new Set(S.fechFechadas || []); st.has(v) ? st.delete(v) : st.add(v); S.fechFechadas = [...st]; const y = scrollY, x = $('.fech-wrap')?.scrollLeft; render(); scrollTo(0, y); const w2 = $('.fech-wrap'); if (w2 && x != null) w2.scrollLeft = x; break; }
    case 'fech-todas': S.fechFechadas = v === 'abrir' ? [] : null; if (v !== 'abrir') { const c = document.querySelectorAll('[data-action=fech-toggle]'); S.fechFechadas = [...c].map(e => e.dataset.v); } render(); break;
    case 'fech-ir': { // despesa do Fechamento → Extrato daquele mês, já filtrado no lançamento
      S.view = 'lancamentos'; S.fAcc = ''; S.fTipo = ''; S.month = el.dataset.mes || L.monthKey(L.todayISO());
      if (v === 'Fatura do cartão') { S.busca = ''; S.fCat = 'Pagamento de fatura'; }
      else { S.fCat = v === 'Sem categoria' ? '__sem' : v; S.busca = el.dataset.nome === 'Sem Descrição' ? '' : el.dataset.nome; }
      render(); scrollTo(0, 0); break; }
    case 'fech-ano': S.fechAno = (S.fechAno || +L.todayISO().slice(0, 4)) + +v; render(); break;
    case 'fech-cat': { const ano = S.fechAno || +L.todayISO().slice(0, 4), mk = L.monthKey(L.todayISO());
      S.view = 'lancamentos'; S.month = String(ano) === mk.slice(0, 4) ? mk : `${ano}-12`; S.busca = ''; S.fAcc = ''; S.fCat = v === 'Sem categoria' ? '__sem' : v; render(); scrollTo(0, 0); break; }
    case 'kpi-extrato': closeModal(); S.view = 'lancamentos'; S.month = S.inicioMes || L.monthKey(L.todayISO()); S.busca = ''; S.fAcc = ''; S.fCat = ''; render(); scrollTo(0, 0); break;
    case 'cat-mes': S.view = 'lancamentos'; S.month = S.inicioMes || L.monthKey(L.todayISO()); S.busca = ''; S.fAcc = ''; S.fCat = v === 'Sem categoria' ? '__sem' : v; render(); scrollTo(0, 0); break;
    case 'olho': S.ocultar = !S.ocultar; localStorage.setItem('ocultar-valores', S.ocultar ? '1' : ''); el.innerHTML = svg(OLHO[S.ocultar ? 1 : 0]); render(); break;
    case 'dobra': { const sec = el.closest('section'); const f = !sec.classList.contains('fechada'); sec.classList.toggle('fechada', f); f ? DOBRAS.add(v) : DOBRAS.delete(v); localStorage.setItem('inicio-fechados', JSON.stringify([...DOBRAS])); break; }
    case 'conc-filtro': S.concFiltro = v; render(); break;
    case 'cartao-ordem': S.cardOrdem = v; { const r = $('#cartoes-res'); if (r) { r.innerHTML = cartoesResultado(); ligarDobras(); } } document.querySelectorAll('[data-action="cartao-ordem"]').forEach(x => x.classList.toggle('on', x.dataset.v === v)); break;
    case 'conc-aba': S.concAba = v; S.concFiltro = 'todos'; S.concCartao = ''; render(); scrollTo(0, 0); break;
    case 'conc-cartao': S.view = 'conciliar'; S.concAba = 'cartao'; S.concCartao = id || ''; S.concFiltro = 'todos'; render(); scrollTo(0, 0); break;
    case 'ver-cartao': S.view = 'agenda'; S.agenda = 'cartoes'; render(); setTimeout(() => { const el = document.getElementById('cartao-' + id); if (el) { el.scrollIntoView({ block: 'start' }); scrollBy(0, -70); } }, 30); break;
    case 'conc-recolher': S.concRecolhido = !S.concRecolhido; S.concAbertos.clear(); localStorage.setItem('conc-recolhido', S.concRecolhido ? '1' : ''); render(); break;
    case 'conc-abre': if (!S.concRecolhido) break; S.concAbertos.has(v) ? S.concAbertos.delete(v) : S.concAbertos.add(v); render(); break;
    case 'rule-del': go(async () => { await db.remove('rules', id); await reload(); render(); }); break;
    case 'copy': navigator.clipboard?.writeText(v).then(() => toast('Copiado!')); break;
    case 'new-token': go(async () => { if (!await ask('Gerar um novo código? O Atalho antigo para de funcionar até você trocar o código nele.')) return; S.me.ingest_token = await db.regenerateToken(); render(); }); break;
    case 'notif': go(async () => { const p = await Notification.requestPermission(); toast(p === 'granted' ? 'Notificações ativadas' : 'Notificações não permitidas'); render(); }); break;
    case 'logout': go(async () => { await db.signOut(); location.reload(); }); break;
    case 'demo-seed': go(async () => { await seedDemo(db, S); await reload(); await ensureRecurring(); S.view = 'inicio'; render(); }); break;
    case 'demo-reset': go(async () => { if (await ask('Apagar todos os dados do demo?')) { db.reset(); location.reload(); } }); break;
  }
}
document.addEventListener('submit', e => {
  const f = e.target.closest('form.concil'); if (!f) return;
  e.preventDefault(); const fd = new FormData(f);
  const g = (S.gruposConc || [])[+f.dataset.grupo]; if (!g) return;
  const prevId = String(fd.get('prev') || '');
  if (prevId) return safe(() => baixarPrevisto(g.itens[0], prevId, String(fd.get('cat') || '').trim()));
  const cat = String(fd.get('cat') || '').trim(); if (!cat || cat === '__nova') return toast('Escolha a categoria');
  safe(async () => {
    const n = await conciliarGrupo(g, cat, !!fd.get('lembrar'), fd.has('proj') ? fd.get('proj') : undefined);
    toast(`${n} conciliado${n > 1 ? 's' : ''} como ${cat}`); await reload(); render();
  });
});
document.addEventListener('click', e => { if (e.target.id === 'modal') closeModal(); });

if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
boot();
