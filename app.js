import { createDB, isDemo } from './db.js';
import * as L from './logic.js';
import { seedDemo } from './demo.js';

const S = { view: 'inicio', scope: 'minhas', month: L.monthKey(L.todayISO()), owner: 'todos', cardInv: {}, alertSeen: null, agenda: 'pagar', fluxoMeses: 3, obra: null, projects: [] };
let db;
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = L.fmtBRL;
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
async function safe(fn) { try { await fn(); } catch (e) { console.error(e); toast('Erro: ' + (e.message || e), 5000); } }

// ================================================================ início
async function boot() {
  try {
    db = await createDB();
    if (!isDemo && !(await db.user())) return renderLogin();
    await afterLogin();
  } catch (e) { console.error(e); document.body.innerHTML = `<div class="center"><h2>Não foi possível abrir</h2><p>${esc(e.message)}</p><button onclick="location.reload()">Tentar de novo</button></div>`; }
}
async function afterLogin() {
  const p = await db.loadProfile();
  if (!p.me) return renderOnboarding();
  Object.assign(S, p);
  await reload();
  await ensureRecurring();
  renderShell(); render();
  db.subscribe(debounce(async () => { await reload(); render(); }, 400));
}
async function reload() { Object.assign(S, await db.loadAll()); }
async function ensureRecurring() {
  const rows = L.recurringToCreate(S.recurring, S.transactions, L.monthKey(L.todayISO()));
  if (rows.length) { await db.insertRecurringIgnore(rows); await reload(); }
}

// ================================================================ login
function renderLogin() {
  document.body.innerHTML = `<div class="center card login">
    <img src="icon-192.png" class="logo" alt="">
    <h1>Gastos da Família</h1>
    <form id="f">
      <label>E-mail<input name="email" type="email" required autocomplete="email"></label>
      <label>Senha<input name="pw" type="password" required minlength="6" autocomplete="current-password"></label>
      <button class="primary" name="acao" value="entrar">Entrar</button>
      <button class="ghost" name="acao" value="criar">Criar conta</button>
    </form><p class="muted" id="msg"></p></div>`;
  $('#f').addEventListener('submit', e => {
    e.preventDefault();
    const fd = new FormData(e.target), acao = e.submitter?.value;
    safe(async () => {
      if (acao === 'criar') {
        const logged = await db.signUp(fd.get('email'), fd.get('pw'));
        if (!logged) { $('#msg').textContent = 'Conta criada! Confirme pelo link enviado ao seu e-mail e depois entre.'; return; }
      } else await db.signIn(fd.get('email'), fd.get('pw'));
      await afterLogin();
    });
  });
}
function renderOnboarding() {
  document.body.innerHTML = `<div class="center card login">
    <img src="icon-192.png" class="logo" alt="">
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
  document.querySelectorAll('[data-m]').forEach(b => b.onclick = () => {
    modo = b.dataset.m; document.querySelectorAll('[data-m]').forEach(x => x.classList.toggle('on', x === b));
    $('#lcasa').classList.toggle('hidden', modo !== 'criar'); $('#lcod').classList.toggle('hidden', modo === 'criar');
  });
  $('#f').addEventListener('submit', e => {
    e.preventDefault(); const fd = new FormData(e.target);
    safe(async () => {
      if (modo === 'criar') await db.createHousehold(fd.get('casa') || 'Nossa casa', fd.get('nome'));
      else await db.joinHousehold(fd.get('codigo'), fd.get('nome'));
      await afterLogin();
    });
  });
}

// ================================================================ estrutura
const TABS = [['inicio', '🏠', 'Início'], ['lancamentos', '📋', 'Lançamentos'], ['conciliar', '✅', 'Conciliar'], ['agenda', '📅', 'Agenda'], ['obras', '🏗️', 'Obras'], ['mais', '⚙️', 'Mais']];
function renderShell() {
  document.body.innerHTML = `
  <header class="top">
    <div class="brand"><img src="icon-192.png" alt=""><span>${esc(S.household.name)}</span>${isDemo ? '<em class="tag">demo</em>' : ''}</div>
    <div class="seg" id="scope"><button data-action="scope" data-v="minhas">Minhas</button><button data-action="scope" data-v="casa">Da casa</button></div>
  </header>
  <main id="view"></main>
  <button class="fab" data-action="add" aria-label="Novo lançamento">+</button>
  <nav class="tabs">${TABS.map(([k, i, t]) => `<button data-action="tab" data-v="${k}"><span>${i}</span>${t}<b class="badge" id="b-${k}"></b></button>`).join('')}</nav>
  <div id="modal" class="modal hidden"></div><div id="toast" class="toast"></div>
  <datalist id="cats">${L.CATEGORIAS.map(c => `<option value="${esc(c)}">`).join('')}</datalist>`;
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
const balance = a => L.round2(a.initial_balance + sum(S.transactions.filter(t => t.account_id === a.id && t.status !== 'previsto').map(t => t.amount)));
const ruleCat = key => (S.rules.find(r => r.merchant_key === key) || {}).category || null;
const myAccounts = () => S.accounts.filter(a => !a.archived && a.owner_id === me());
const projName = id => (S.projects.find(p => p.id === id) || {}).name;
const activeProjects = () => S.projects.filter(p => p.active !== false);
const projOptions = sel => `<option value="">— nenhuma —</option>` + S.projects.filter(p => p.active !== false || p.id === sel).map(p => `<option value="${p.id}" ${p.id === sel ? 'selected' : ''}>${esc(p.name)}</option>`).join('');

function invoices(card, extra = []) {
  const cl = card.closing_day || 1, du = card.due_day || 8, map = new Map();
  const get = key => { if (!map.has(key)) map.set(key, { ...L.invoiceByKey(key, cl, du), total: 0, paid: 0, items: [], payments: [] }); return map.get(key); };
  get(L.invoiceFor(L.todayISO(), cl, du).key);
  for (const t of [...S.transactions, ...extra]) {
    if (t.account_id !== card.id) continue;
    if (t.amount > 0 && (t.invoice_ref || t.category === 'Pagamento de fatura')) {
      const o = get(t.invoice_ref || L.addMonthKey(L.invoiceFor(t.date, cl, du).key, -1)); o.paid += t.amount; o.payments.push(t);
    } else { const o = get(L.invoiceFor(t.date, cl, du).key); o.total -= t.amount; o.items.push(t); }
  }
  const today = L.todayISO();
  return [...map.values()].map(i => {
    i.total = L.round2(i.total); i.paid = L.round2(i.paid);
    // faturas que venceram antes do cartão ser cadastrado no app já foram pagas fora dele
    if (card.created_at && i.dueDate < card.created_at.slice(0, 10) && i.paid < i.total) i.paid = i.total;
    i.remaining = L.round2(i.total - i.paid);
    i.status = today < i.closeDate ? 'aberta' : i.remaining <= 0.01 ? 'paga' : today > i.dueDate ? 'vencida' : 'fechada';
    i.items.sort((a, b) => b.date.localeCompare(a.date));
    return i;
  }).sort((a, b) => a.key.localeCompare(b.key));
}
const STATUS_FAT = { aberta: 'Aberta', fechada: 'Fechada', paga: 'Paga', vencida: 'Vencida' };

function txRow(t, extra = '') {
  const a = accById(t.account_id) || {};
  const badges = [
    t.status === 'previsto' ? '<i class="b prev">previsto</i>' : '',
    t.status === 'a_conciliar' ? '<i class="b pend">a conciliar</i>' : '',
    t.external_id ? '<i class="b ok" title="Confirmado pelo banco">✓ banco</i>' : '',
    t.source === 'atalho' ? '<i class="b">⚡ Apple Pay</i>' : '',
    t.private ? '<i class="b">🔒</i>' : '',
    t.project_id ? `<i class="b obra">🏗️ ${esc(projName(t.project_id) || 'obra')}</i>` : '',
  ].join('');
  return `<li class="tx" data-action="edit" data-id="${t.id}">
    <div class="tx-main"><strong>${esc(t.description || '(sem descrição)')}</strong>
      <small>${L.fmtDate(t.date)} · ${esc(t.category || 'sem categoria')} · ${esc(a.name || '')}${S.scope === 'casa' ? ' · ' + esc(memberName(a.owner_id)) : ''}</small>
      <div>${badges}</div></div>
    <div class="amt ${t.amount < 0 ? 'neg' : 'pos'}">${money(t.amount)}</div>${extra}</li>`;
}

// ================================================================ telas
function render() {
  document.querySelectorAll('[data-action="tab"]').forEach(b => b.classList.toggle('on', b.dataset.v === S.view));
  document.querySelectorAll('[data-action="scope"]').forEach(b => b.classList.toggle('on', b.dataset.v === S.scope));
  const pend = S.transactions.filter(t => t.status === 'a_conciliar').length;
  const bp = $('#b-conciliar'); if (bp) bp.textContent = pend || '';
  const v = $('#view'); if (!v) return;
  v.innerHTML = ({ inicio: viewInicio, lancamentos: viewLancamentos, conciliar: viewConciliar, agenda: viewAgenda, obras: viewObras, mais: viewMais })[S.view]();
  if (S.view === 'inicio') notifyAlerts();
}

function currentAlerts() { return L.spendingAlerts(scopeTx(), L.todayISO()); }

function notifyAlerts() {
  // notificação do navegador (quando o app está aberto/instalado e a pessoa permitiu)
  const al = currentAlerts(); const sig = al.map(a => a.texto).join('|');
  if (!al.length || sig === S.alertSeen) return; S.alertSeen = sig;
  let seen = []; try { seen = JSON.parse(localStorage.getItem('alertas-vistos') || '[]'); } catch {}
  const novos = al.filter(a => !seen.includes(L.todayISO() + a.texto));
  if (!novos.length) return;
  try { localStorage.setItem('alertas-vistos', JSON.stringify([...seen, ...novos.map(a => L.todayISO() + a.texto)].slice(-200))); } catch {}
  if ('Notification' in window && Notification.permission === 'granted') {
    navigator.serviceWorker?.ready.then(r => r.showNotification('⚠️ Pico de gastos', { body: novos[0].texto, icon: 'icon-192.png', tag: 'pico' }))
      .catch(() => {});
  }
}

function viewInicio() {
  const accs = scopeAccounts(), contas = accs.filter(a => a.kind === 'conta'), cards = accs.filter(a => a.kind === 'cartao');
  const today = L.todayISO(), mk = L.monthKey(today);
  const contaIds = new Set(contas.map(a => a.id));
  const saldo = sum(contas.map(balance));
  const prevRest = sum(S.transactions.filter(t => t.status === 'previsto' && contaIds.has(t.account_id) && L.monthKey(t.date) === mk).map(t => t.amount));
  const allInv = cards.flatMap(c => invoices(c).map(i => ({ ...i, card: c })));
  const fatMes = allInv.filter(i => L.monthKey(i.dueDate) === mk && i.remaining > 0.01);
  const previsto = L.round2(saldo + prevRest - sum(fatMes.map(i => i.remaining)));
  const tx = scopeTx(), pend = tx.filter(t => t.status === 'a_conciliar').length;

  const proximos = [
    ...tx.filter(t => t.status === 'previsto' && t.date >= today).map(t => ({ date: t.date, txt: t.description, v: t.amount, who: ownerOf(t) })),
    ...allInv.filter(i => i.remaining > 0.01 && i.dueDate >= today && L.diffDays(i.dueDate, today) <= 35)
      .map(i => ({ date: i.dueDate, txt: `Fatura ${i.card.name} (${STATUS_FAT[i.status].toLowerCase()})`, v: -i.remaining, who: i.card.owner_id })),
  ].sort((a, b) => a.date.localeCompare(b.date)).slice(0, 8);

  const doMes = tx.filter(t => L.monthKey(t.date) === mk && t.status !== 'previsto' && !L.NAO_GASTO.has(t.category));
  const porCat = {};
  for (const t of doMes) if (t.amount < 0) porCat[t.category || 'Sem categoria'] = (porCat[t.category || 'Sem categoria'] || 0) - t.amount;
  const cats = Object.entries(porCat).sort((a, b) => b[1] - a[1]);
  const totGasto = sum(cats.map(c => c[1])), maxCat = cats[0]?.[1] || 1;
  const entradas = sum(doMes.filter(t => t.amount > 0 && contaIds.has(t.account_id)).map(t => t.amount));
  const alerts = currentAlerts();

  if (!S.accounts.length) return `<section class="card"><h2>Vamos começar</h2>
    <p>Cadastre a conta e o cartão Nubank de cada um em <b>Mais → Contas e cartões</b>.</p>
    <button class="primary" data-action="account-new">Cadastrar conta ou cartão</button>
    ${isDemo ? '<button class="ghost" data-action="demo-seed">Ver com dados de exemplo</button>' : ''}</section>`;

  return `
  ${alerts.length ? `<section class="card alert"><h3>⚠️ Picos de gastos</h3><ul>${alerts.slice(0, 4).map(a => `<li class="${a.nivel}">${esc(a.texto)}</li>`).join('')}</ul>
    ${'Notification' in window && Notification.permission === 'default' ? '<button class="ghost small" data-action="notif">Avisar por notificação</button>' : ''}</section>` : ''}
  <section class="grid2">
    <div class="card kpi"><small>Saldo em conta</small><b class="${saldo < 0 ? 'neg' : ''}">${money(saldo)}</b></div>
    <div class="card kpi"><small>Previsto fim do mês</small><b class="${previsto < 0 ? 'neg' : ''}">${money(previsto)}</b></div>
    <div class="card kpi"><small>Gastos em ${L.monthLabel(mk).split(' ')[0]}</small><b>${money(totGasto)}</b></div>
    <div class="card kpi"><small>Entradas no mês</small><b class="pos">${money(entradas)}</b></div>
  </section>
  ${pend ? `<button class="card banner" data-action="tab" data-v="conciliar">✅ ${pend} lançamento${pend > 1 ? 's' : ''} para conciliar →</button>` : ''}
  <section class="card"><h3>Contas</h3><ul class="list">${contas.map(a => `<li><span>${esc(a.name)}${S.scope === 'casa' ? ` <small>· ${esc(memberName(a.owner_id))}</small>` : ''}</span><b class="${balance(a) < 0 ? 'neg' : ''}">${money(balance(a))}</b></li>`).join('') || '<li class="muted">Nenhuma conta</li>'}</ul></section>
  <section class="card"><h3>Faturas</h3><ul class="list">${cards.map(c => { const i = invoices(c).find(x => x.status === 'aberta') || invoices(c).at(-1); return `<li data-action="agenda" data-v="cartoes"><span>${esc(c.name)}${S.scope === 'casa' ? ` <small>· ${esc(memberName(c.owner_id))}</small>` : ''}<br><small>aberta · vence ${L.fmtDate(i.dueDate)}</small></span><b>${money(i.total)}</b></li>`; }).join('') || '<li class="muted">Nenhum cartão</li>'}</ul></section>
  ${obrasResumo()}
  <section class="card"><div class="row"><h3>Próximos vencimentos e recebimentos</h3><button class="small ghost" data-action="agenda" data-v="pagar">ver agenda</button></div><ul class="list">${proximos.map(p => `<li><span>${L.fmtDate(p.date)} · ${esc(p.txt)}${S.scope === 'casa' ? ` <small>· ${esc(memberName(p.who))}</small>` : ''}</span><b class="${p.v < 0 ? 'neg' : 'pos'}">${money(p.v)}</b></li>`).join('') || '<li class="muted">Nada nos próximos dias</li>'}</ul></section>
  <section class="card"><h3>Gastos do mês por categoria</h3>${cats.map(([c, v]) => `<div class="bar"><span>${esc(c)}</span><i style="width:${Math.max(3, v / maxCat * 100)}%"></i><b>${money(v)}</b></div>`).join('') || '<p class="muted">Sem gastos ainda.</p>'}</section>`;
}

function monthNav() {
  return `<div class="monthnav"><button data-action="month" data-v="-1">‹</button><b>${L.monthLabel(S.month)}</b><button data-action="month" data-v="1">›</button></div>`;
}
function viewLancamentos() {
  let tx = scopeTx().filter(t => L.monthKey(t.date) === S.month);
  if (S.scope === 'casa' && S.owner !== 'todos') tx = tx.filter(t => ownerOf(t) === S.owner);
  tx.sort((a, b) => b.date.localeCompare(a.date) || (b.created_at || '').localeCompare(a.created_at || ''));
  const chips = S.scope === 'casa' ? `<div class="chips">${[['todos', 'Todos'], ...S.members.map(m => [m.id, m.name])].map(([v, n]) => `<button data-action="owner" data-v="${v}" class="${S.owner === v ? 'on' : ''}">${esc(n)}</button>`).join('')}</div>` : '';
  const ent = sum(tx.filter(t => t.amount > 0 && t.status !== 'previsto' && !L.NAO_GASTO.has(t.category)).map(t => t.amount));
  const sai = sum(tx.filter(t => t.amount < 0 && t.status !== 'previsto' && !L.NAO_GASTO.has(t.category)).map(t => t.amount));
  return `${monthNav()}${chips}
  <div class="grid2"><div class="card kpi"><small>Entradas</small><b class="pos">${money(ent)}</b></div><div class="card kpi"><small>Gastos</small><b class="neg">${money(sai)}</b></div></div>
  <ul class="card txlist">${tx.map(txRow).join('') || '<li class="muted pad">Nenhum lançamento neste mês.</li>'}</ul>`;
}

function viewConciliar() {
  const today = L.todayISO();
  const tx = (S.scope === 'casa' ? S.transactions : scopeTx());
  const pend = tx.filter(t => t.status === 'a_conciliar').sort((a, b) => b.date.localeCompare(a.date));
  const venc = tx.filter(t => t.status === 'previsto' && t.date < today).sort((a, b) => a.date.localeCompare(b.date));
  return `<section class="card"><h3>Para conciliar (${pend.length})</h3>
    <p class="muted small">Escolha a categoria. Marcando "lembrar", as próximas compras no mesmo lugar são conciliadas sozinhas.</p>
    ${pend.map(t => { const a = accById(t.account_id) || {}; const key = t.merchant_key || L.merchantKey(t.description); return `
    <form class="concil" data-id="${t.id}">
      <div class="row"><div><strong>${esc(t.description)}</strong><small>${L.fmtDate(t.date)} · ${esc(a.name || '')} · ${esc(memberName(a.owner_id))}</small></div><b class="${t.amount < 0 ? 'neg' : 'pos'}">${money(t.amount)}</b></div>
      <div class="row"><input name="cat" list="cats" placeholder="Categoria" required value="${esc(t.category || ruleCat(key) || '')}">
      <button class="primary small">Conciliar</button></div>
      ${S.projects.length ? `<div class="row"><select name="proj">${projOptions(t.project_id)}</select></div>` : ''}
      ${key ? `<label class="check"><input type="checkbox" name="lembrar" checked> Lembrar para "${esc(key)}"</label>` : ''}
    </form>`; }).join('') || '<p class="muted">Tudo conciliado. 🎉</p>'}</section>
  ${venc.length ? `<section class="card"><h3>Previstos que já venceram</h3><p class="muted small">Confirme se foram pagos/recebidos, ou ajuste o valor.</p><ul class="txlist">${venc.map(t => txRow(t, `<div class="row end"><button class="small" data-action="edit" data-id="${t.id}">Ajustar</button><button class="primary small" data-action="confirm" data-id="${t.id}">Confirmar</button></div>`)).join('')}</ul></section>` : ''}`;
}

function viewCartoes() {
  const cards = scopeAccounts().filter(a => a.kind === 'cartao');
  if (!cards.length) return `<section class="card"><p>Nenhum cartão cadastrado.</p><button class="primary" data-action="account-new">Cadastrar cartão</button></section>`;
  return cards.map(c => {
    const inv = invoices(c);
    const atual = inv.find(i => i.status === 'aberta') || inv.at(-1);
    const selKey = S.cardInv[c.id] || atual.key, sel = inv.find(i => i.key === selKey) || atual;
    const shown = inv.filter(i => i.key >= L.addMonthKey(atual.key, -4) || i.remaining > 0.01);
    return `<section class="card">
      <div class="row"><h3>💳 ${esc(c.name)}${S.scope === 'casa' ? ` <small>· ${esc(memberName(c.owner_id))}</small>` : ''}</h3><small class="muted">fecha dia ${c.closing_day} · vence dia ${c.due_day}</small></div>
      <div class="chips scroll">${shown.map(i => `<button data-action="inv" data-card="${c.id}" data-v="${i.key}" class="${i.key === sel.key ? 'on' : ''} st-${i.status}">${L.monthLabel(i.key).split(' ')[0].slice(0, 3)}/${i.key.slice(2, 4)}<br><small>${money(i.total)}</small></button>`).join('')}</div>
      <div class="invhead"><div><small>Fatura de ${L.monthLabel(sel.key)} · <span class="st-${sel.status}">${STATUS_FAT[sel.status]}</span></small>
        <b>${money(sel.total)}</b><small>fecha ${L.fmtDate(sel.closeDate)} · vence ${L.fmtDate(sel.dueDate)}${sel.paid ? ` · pago ${money(sel.paid)}` : ''}</small></div>
        ${sel.remaining > 0.01 && c.owner_id === me() ? `<button class="primary small" data-action="pay" data-card="${c.id}" data-v="${sel.key}">Pagar</button>` : ''}</div>
      <ul class="txlist">${sel.items.map(txRow).join('') || '<li class="muted pad">Sem compras nesta fatura.</li>'}</ul>
    </section>`;
  }).join('');
}

function viewFixos() {
  const ids = scopeIds(), mk = L.monthKey(L.todayISO());
  const recs = S.recurring.filter(r => ids.has(r.account_id)).sort((a, b) => a.day - b.day);
  const st = r => { const t = S.transactions.find(t => t.recurring_id === r.id && t.ref_month === mk); return !t ? '' : t.status === 'previsto' ? '<i class="b prev">previsto</i>' : '<i class="b ok">✓ este mês</i>'; };
  const li = r => `<li data-action="rec-edit" data-id="${r.id}" class="${r.active ? '' : 'off'}"><span>dia ${r.day} · <b>${esc(r.description)}</b><br><small>${esc(accById(r.account_id)?.name || '')}${S.scope === 'casa' ? ' · ' + esc(memberName(accById(r.account_id)?.owner_id)) : ''} · ${esc(r.category || '')}</small> ${st(r)}</span><b class="${r.kind === 'receita' ? 'pos' : 'neg'}">${money(r.kind === 'receita' ? r.amount : -r.amount)}</b></li>`;
  const rec = recs.filter(r => r.kind === 'receita'), desp = recs.filter(r => r.kind === 'despesa');
  return `<section class="card"><div class="row"><h3>💰 Recebimentos</h3><b class="pos">${money(sum(rec.filter(r => r.active).map(r => r.amount)))}</b></div><ul class="list">${rec.map(li).join('') || '<li class="muted">Cadastre salários e outras entradas do mês.</li>'}</ul></section>
  <section class="card"><div class="row"><h3>📅 Gastos fixos</h3><b class="neg">${money(-sum(desp.filter(r => r.active).map(r => r.amount)))}</b></div><ul class="list">${desp.map(li).join('') || '<li class="muted">Aluguel, luz, internet, escola, assinaturas…</li>'}</ul></section>
  <button class="primary block" data-action="rec-new">+ Novo fixo ou recebimento</button>`;
}

function viewMais() {
  const info = db.ingestInfo(S.me);
  return `<section class="card"><div class="row"><h3>Contas e cartões</h3><button class="small" data-action="account-new">+ Adicionar</button></div>
    <ul class="list">${S.accounts.filter(a => !a.archived).map(a => `<li data-action="account-edit" data-id="${a.id}"><span>${a.kind === 'cartao' ? '💳' : '🏦'} ${esc(a.name)} <small>· ${esc(memberName(a.owner_id))}</small></span><b>${a.kind === 'conta' ? money(balance(a)) : 'fatura'}</b></li>`).join('') || '<li class="muted">Nenhuma ainda.</li>'}</ul></section>
  <section class="card"><h3>Importar extrato ou fatura do Nubank</h3>
    <p class="small muted">No app do Nubank, exporte o extrato da conta ou a fatura do cartão em CSV. O app confere com o que já foi lançado e concilia sozinho.</p>
    <button class="primary" data-action="import">Importar arquivo CSV</button></section>
  <section class="card"><h3>⚡ Atalho do iPhone (Apple Pay)</h3>
    ${info ? `<p class="small">Use estes dados no Atalho do <b>seu</b> iPhone (o guia completo está no arquivo LEIAME). Cada pessoa tem o seu código.</p>
      ${['url', 'apikey', 'token'].map(k => `<label>${{ url: 'Endereço (URL)', apikey: 'apikey', token: 'Seu código (p_token) — não compartilhe' }[k]}<div class="row"><input readonly value="${esc(info[k])}"><button class="small" data-action="copy" data-v="${esc(info[k])}">Copiar</button></div></label>`).join('')}
      <button class="ghost small" data-action="new-token">Gerar novo código</button>`
      : '<p class="small muted">Disponível depois de conectar o Supabase (veja o LEIAME). No modo demonstração os dados ficam só neste aparelho.</p>'}
  </section>
  <section class="card"><h3>Regras aprendidas (${S.rules.length})</h3><ul class="list">${S.rules.slice().sort((a, b) => a.merchant_key.localeCompare(b.merchant_key)).map(r => `<li><span>${esc(r.merchant_key)} → <b>${esc(r.category)}</b></span><button class="small ghost" data-action="rule-del" data-id="${r.id}">×</button></li>`).join('') || '<li class="muted">As regras aparecem conforme vocês conciliam.</li>'}</ul></section>
  <section class="card"><h3>Casa</h3>
    <p>Membros: ${S.members.map(m => esc(m.name)).join(', ')}</p>
    ${!isDemo ? `<p>Código de convite para a outra pessoa entrar: <b class="code">${esc(S.household.invite_code)}</b></p>` : ''}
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
    ev.push({ date: t.date, amount: t.amount, description: t.description, tipo: t.virtual ? 'fixo' : t.recurring_id ? 'fixo' : 'agenda', id: t.virtual ? null : t.id,
      project_id: t.project_id, who: accById(t.account_id)?.owner_id });
  }
  for (const c of accs.filter(a => a.kind === 'cartao')) {
    for (const i of invoices(c, recV.filter(r => r.account_id === c.id))) {
      if (i.remaining > 0.01 && i.dueDate <= fim) ev.push({ date: i.dueDate, amount: -i.remaining, description: `Fatura ${c.name} (${L.monthLabel(i.key).split(' ')[0]})`, tipo: 'fatura', card: c.id, key: i.key, who: c.owner_id, aberta: i.status === 'aberta' });
    }
  }
  return { saldo: sum(accs.filter(a => a.kind === 'conta').map(balance)), ev };
}

function viewAgenda() {
  const segs = [['pagar', 'A pagar/receber'], ['fluxo', 'Fluxo de caixa'], ['fixos', 'Fixos'], ['cartoes', 'Cartões']];
  const body = ({ pagar: viewPagar, fluxo: viewFluxo, fixos: viewFixos, cartoes: viewCartoes })[S.agenda]();
  return `<div class="seg wide sub">${segs.map(([k, t]) => `<button data-action="agenda" data-v="${k}" class="${S.agenda === k ? 'on' : ''}">${t}</button>`).join('')}</div>${body}`;
}

function viewPagar() {
  const today = L.todayISO(), { ev } = fluxoEventos(3);
  const grupos = [['Vencidas', e => e.date < today], ['Hoje', e => e.date === today], ['Próximos 7 dias', e => e.date > today && L.diffDays(e.date, today) <= 7],
    ['Próximos 30 dias', e => L.diffDays(e.date, today) > 7 && L.diffDays(e.date, today) <= 30], ['Depois', e => L.diffDays(e.date, today) > 30]];
  ev.sort((a, b) => a.date.localeCompare(b.date));
  const in30 = ev.filter(e => L.diffDays(e.date, today) <= 30);
  const item = e => `<li><span><b>${L.fmtDate(e.date)}</b> · ${esc(e.description)}<br><small>${{ fixo: 'fixo', agenda: 'agendado', fatura: e.aberta ? 'fatura aberta' : 'fatura fechada' }[e.tipo]}${S.scope === 'casa' ? ' · ' + esc(memberName(e.who)) : ''}${e.project_id ? ' · 🏗️ ' + esc(projName(e.project_id)) : ''}</small></span>
    <span class="right"><b class="${e.amount < 0 ? 'neg' : 'pos'}">${money(e.amount)}</b>
    ${e.id ? `<span class="acts"><button class="small ghost" data-action="edit" data-id="${e.id}">Editar</button><button class="small primary" data-action="confirm" data-id="${e.id}">${e.amount < 0 ? 'Pagar' : 'Recebido'}</button></span>` : ''}
    ${e.tipo === 'fatura' && accById(e.card)?.owner_id === me() ? `<span class="acts"><button class="small primary" data-action="pay" data-card="${e.card}" data-v="${e.key}">Pagar</button></span>` : ''}</span></li>`;
  return `<div class="grid2"><div class="card kpi"><small>A pagar em 30 dias</small><b class="neg">${money(sum(in30.filter(e => e.amount < 0).map(e => e.amount)))}</b></div>
    <div class="card kpi"><small>A receber em 30 dias</small><b class="pos">${money(sum(in30.filter(e => e.amount > 0).map(e => e.amount)))}</b></div></div>
  <div class="grid2 btns"><button class="primary" data-action="payable-new" data-v="pagar">+ Conta a pagar</button><button data-action="payable-new" data-v="receber">+ A receber</button></div>
  ${grupos.map(([t, f]) => { const l = ev.filter(f); return l.length ? `<section class="card"><div class="row"><h3 class="${t === 'Vencidas' ? 'neg' : ''}">${t}</h3><b>${money(sum(l.map(e => e.amount)))}</b></div><ul class="list agenda">${l.map(item).join('')}</ul></section>` : ''; }).join('')
    || '<section class="card muted">Nada a pagar ou receber nos próximos 3 meses.</section>'}
  <p class="small muted pad">Contas de outras pessoas da casa aparecem em "Da casa". Ao pagar, se o pagamento aparecer no extrato importado, ele é conciliado automaticamente.</p>`;
}

function viewFluxo() {
  const today = L.todayISO(), { saldo, ev } = fluxoEventos(S.fluxoMeses);
  const cf = L.cashFlow(saldo, ev, today);
  return `<div class="chips">${[3, 6, 12].map(n => `<button data-action="fluxo-meses" data-v="${n}" class="${S.fluxoMeses === n ? 'on' : ''}">${n} meses</button>`).join('')}</div>
  <section class="grid2">
    <div class="card kpi"><small>Saldo hoje (contas)</small><b class="${saldo < 0 ? 'neg' : ''}">${money(saldo)}</b></div>
    <div class="card kpi"><small>Saldo ao final</small><b class="${cf.saldoFinal < 0 ? 'neg' : ''}">${money(cf.saldoFinal)}</b></div>
  </section>
  ${cf.menor.saldo < 0 ? `<section class="card alert"><b>⚠️ O caixa fica negativo</b><br>Menor saldo: <b class="neg">${money(cf.menor.saldo)}</b> em ${L.fmtDate(cf.menor.date)}.</section>`
    : `<section class="card"><small class="muted">Menor saldo no período</small><br><b>${money(cf.menor.saldo)}</b> em ${L.fmtDate(cf.menor.date)}</section>`}
  <section class="card"><h3>Por mês</h3><table class="tbl"><thead><tr><th>Mês</th><th>Entradas</th><th>Saídas</th><th>Saldo final</th></tr></thead><tbody>
    ${cf.meses.map(m => `<tr><td>${L.monthLabel(m.mk).replace(' de ', '/').slice(0, 3)}/${m.mk.slice(2, 4)}</td><td class="pos">${money(m.entradas)}</td><td class="neg">${money(m.saidas)}</td><td class="${m.saldoFinal < 0 ? 'neg' : ''}"><b>${money(m.saldoFinal)}</b></td></tr>`).join('')}
  </tbody></table></section>
  <section class="card"><h3>Dia a dia</h3><table class="tbl"><thead><tr><th>Data</th><th>Descrição</th><th>Valor</th><th>Saldo</th></tr></thead><tbody>
    ${cf.eventos.map(e => `<tr class="${e.atrasado ? 'late' : ''}"><td>${L.fmtDate(e.date)}</td><td>${esc(e.description)}${e.atrasado ? ' <small class="neg">(vencido)</small>' : ''}</td><td class="${e.amount < 0 ? 'neg' : 'pos'}">${money(e.amount)}</td><td class="${e.saldo < 0 ? 'neg' : ''}">${money(e.saldo)}</td></tr>`).join('') || '<tr><td colspan="4" class="muted">Sem movimentos previstos.</td></tr>'}
  </tbody></table>
  <p class="small muted">Inclui: gastos fixos e recebimentos, contas agendadas e faturas dos cartões (com parcelas futuras). Vencidos não pagos entram como hoje.</p></section>`;
}

function payableForm(tipo = 'pagar') {
  const accs = S.accounts.filter(a => !a.archived);
  if (!accs.length) return toast('Cadastre primeiro uma conta.');
  const def = myAccounts().find(a => a.kind === 'conta') || accs[0];
  openModal(`<h2>${tipo === 'pagar' ? 'Nova conta a pagar' : 'Novo valor a receber'}</h2><form>
    <label>Descrição / fornecedor<input name="desc" required autofocus placeholder="${tipo === 'pagar' ? 'Ex.: Pedreiro João, Depósito de material' : 'Ex.: Reembolso, Venda'}"></label>
    <div class="grid2"><label>Valor${tipo === 'pagar' ? ' (total)' : ''}<input name="valor" inputmode="decimal" required placeholder="0,00"></label>
    <label>Vencimento<input type="date" name="date" required value="${L.todayISO()}"></label></div>
    <div class="grid2"><label>Parcelas (mensais)<input name="parc" type="number" min="1" max="60" value="1"></label>
    <label>${tipo === 'pagar' ? 'Pagar com' : 'Receber em'}<select name="acc">${accOptions(def.id, accs)}</select></label></div>
    <label>Categoria<input name="cat" list="cats"></label>
    ${S.projects.length ? `<label>Obra / centro de custo<select name="proj">${projOptions(S.obra)}</select></label>` : ''}
    <button class="primary">Agendar</button></form>`, async fd => {
    const v = Math.abs(L.parseMoney(fd.valor)); if (!v) throw new Error('Informe o valor.');
    const base = { account_id: fd.acc, date: fd.date, description: fd.desc.trim(), merchant_key: L.merchantKey(fd.desc), amount: tipo === 'pagar' ? -v : v,
      category: fd.cat.trim() || null, status: 'previsto', source: 'agenda', project_id: fd.proj || null };
    const n = parseInt(fd.parc || '1', 10);
    await db.insert('transactions', n > 1 ? L.splitInstallments(base, n).map(r => ({ ...r, status: 'previsto' })) : base);
    toast(n > 1 ? `${n} parcelas agendadas` : 'Agendado');
  });
}

// ================================================================ obras / centros de custo
function obraNums(p) {
  const tx = S.transactions.filter(t => t.project_id === p.id);
  const realizado = -sum(tx.filter(t => t.status !== 'previsto').map(t => t.amount));
  const aPagar = -sum(tx.filter(t => t.status === 'previsto').map(t => t.amount));
  const orc = Number(p.budget) || 0;
  return { tx, realizado, aPagar, orc, comprometido: L.round2(realizado + aPagar), saldo: L.round2(orc - realizado - aPagar) };
}
function obraBar(n) {
  if (!n.orc) return '';
  const r = Math.min(100, n.realizado / n.orc * 100), a = Math.min(100 - r, n.aPagar / n.orc * 100);
  return `<div class="pbar"><i style="width:${r}%"></i><i class="ap" style="width:${a}%"></i></div>`;
}
function obrasResumo() {
  const ps = activeProjects(); if (!ps.length) return '';
  return `<section class="card"><div class="row"><h3>🏗️ Obras</h3><button class="small ghost" data-action="tab" data-v="obras">ver</button></div><ul class="list">${ps.map(p => { const n = obraNums(p);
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
    <section class="card"><div class="row"><h2>🏗️ ${esc(p.name)}</h2><button class="small" data-action="project-edit" data-id="${p.id}">Editar</button></div>
      ${obraBar(n)}
      <div class="grid2 nums"><div><small>Orçamento</small><b>${n.orc ? money(n.orc) : '—'}</b></div><div><small>Realizado (pago)</small><b>${money(n.realizado)}</b></div>
      <div><small>A pagar (agendado)</small><b>${money(n.aPagar)}</b></div><div><small>Saldo do orçamento</small><b class="${n.saldo < 0 ? 'neg' : 'pos'}">${n.orc ? money(n.saldo) : '—'}</b></div></div>
      <button class="primary block" data-action="payable-new" data-v="pagar">+ Agendar pagamento desta obra</button></section>
    <section class="card"><h3>Por categoria</h3>${cl.map(([c, v]) => `<div class="bar"><span>${esc(c)}</span><i style="width:${Math.max(3, v / max * 100)}%"></i><b>${money(v)}</b></div>`).join('') || '<p class="muted">Nenhum gasto ainda. Ao lançar ou conciliar, escolha esta obra.</p>'}</section>
    ${prev.length ? `<section class="card"><h3>A pagar</h3><ul class="txlist">${prev.map(t => txRow(t, `<div class="row end"><button class="primary small" data-action="confirm" data-id="${t.id}">Pagar</button></div>`)).join('')}</ul></section>` : ''}
    <section class="card"><h3>Gastos realizados</h3><ul class="txlist">${real.map(t => txRow(t)).join('') || '<li class="muted pad">—</li>'}</ul></section>`;
  }
  const ps = S.projects.slice().sort((a, b) => (b.active !== false) - (a.active !== false) || a.name.localeCompare(b.name));
  const tot = ps.filter(p => p.active !== false).map(obraNums);
  return `${ps.length ? `<section class="grid2"><div class="card kpi"><small>Total realizado nas obras</small><b>${money(sum(tot.map(n => n.realizado)))}</b></div><div class="card kpi"><small>A pagar nas obras</small><b class="neg">${money(sum(tot.map(n => n.aPagar)))}</b></div></section>` : ''}
  ${ps.map(p => { const n = obraNums(p); return `<section class="card obra ${p.active === false ? 'off' : ''}" data-action="obra" data-id="${p.id}">
    <div class="row"><h3>🏗️ ${esc(p.name)}</h3><b>${money(n.realizado)}</b></div>${obraBar(n)}
    <small class="muted">${n.orc ? `Orçamento ${money(n.orc)} · a pagar ${money(n.aPagar)} · saldo <span class="${n.saldo < 0 ? 'neg' : ''}">${money(n.saldo)}</span>` : `a pagar ${money(n.aPagar)} · sem orçamento definido`}</small></section>`; }).join('')
    || '<section class="card"><p>Cadastre cada obra ou reforma para acompanhar orçamento, gastos e contas a pagar separadamente.</p></section>'}
  <button class="primary block" data-action="project-new">+ Nova obra / centro de custo</button>`;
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
  if (f && onSubmit) f.addEventListener('submit', e => {
    e.preventDefault();
    const fd = Object.fromEntries(new FormData(f)); fd._submitter = e.submitter?.value;
    safe(async () => { const keep = await onSubmit(fd, f); if (keep !== true) { closeModal(); await reload(); render(); } });
  });
  setTimeout(() => m.querySelector('[autofocus]')?.focus(), 50);
  return m;
}
const closeModal = () => $('#modal').classList.add('hidden');
const accOptions = (sel, list = myAccounts()) => list.map(a => `<option value="${a.id}" ${a.id === sel ? 'selected' : ''}>${a.kind === 'cartao' ? '💳' : '🏦'} ${esc(a.name)}${S.members.length > 1 && a.owner_id !== me() ? ' · ' + esc(memberName(a.owner_id)) : ''}</option>`).join('');

function txForm(t = {}) {
  const novo = !t.id, entrada = t.amount > 0;
  const accs = novo ? myAccounts() : S.accounts.filter(a => !a.archived);
  if (novo && !accs.length) { toast('Cadastre primeiro uma conta ou cartão (Mais → Contas).'); return; }
  const acc = accById(t.account_id) || accs.find(a => a.kind === 'cartao') || accs[0];
  openModal(`<h2>${novo ? 'Novo lançamento' : 'Editar lançamento'}</h2><form>
    <div class="seg wide"><label><input type="radio" name="tipo" value="saida" ${entrada ? '' : 'checked'}>Saída</label><label><input type="radio" name="tipo" value="entrada" ${entrada ? 'checked' : ''}>Entrada</label></div>
    <label>Valor<input name="valor" inputmode="decimal" required placeholder="0,00" ${novo ? 'autofocus' : ''} value="${t.amount != null ? String(Math.abs(t.amount)).replace('.', ',') : ''}"></label>
    <label>Descrição<input name="desc" required value="${esc(t.description || '')}" id="fdesc"></label>
    <label>Categoria<input name="cat" list="cats" value="${esc(t.category || '')}" id="fcat" placeholder="deixe vazio para conciliar depois"></label>
    <div class="grid2"><label>Data<input type="date" name="date" required value="${t.date || L.todayISO()}"></label>
    <label>Conta / cartão<select name="acc" id="facc">${accOptions(acc?.id, accs)}</select></label></div>
    ${S.projects.length ? `<label>Obra / centro de custo<select name="proj">${projOptions(t.project_id)}</select></label>` : ''}
    ${novo ? `<label id="lparc">Parcelas (só cartão)<input name="parc" type="number" min="1" max="48" value="1"></label>` : ''}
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
    if (fd.cat.trim()) await db.upsertRule(key, fd.cat.trim());
    if (!novo) {
      if (t.status === 'previsto' && fd._submitter !== 'confirmar') base.status = 'previsto';
      await db.update('transactions', t.id, base); return;
    }
    const n = parseInt(fd.parc || '1', 10), a = accById(fd.acc);
    if (n > 1 && a.kind === 'cartao') { await db.insert('transactions', L.splitInstallments({ ...base, source: 'manual' }, n)); return; }
    const prev = L.findMatch(base, S.transactions.filter(x => x.status === 'previsto'), fd.acc);
    if (prev && await ask(`Isso é o "${prev.description}" previsto para ${L.fmtDate(prev.date)}? (OK = sim, confirmar o fixo)`)) {
      await db.update('transactions', prev.id, { ...base, description: prev.description, category: category || prev.category, status: (category || prev.category) ? 'conciliado' : 'a_conciliar' });
      return;
    }
    await db.insert('transactions', { ...base, source: 'manual' });
  });
  const d = $('#fdesc'), c = $('#fcat');
  d?.addEventListener('change', () => { if (!c.value) c.value = ruleCat(L.merchantKey(d.value)) || ''; });
  const syncParc = () => { const lp = $('#lparc'); if (lp) lp.classList.toggle('hidden', accById($('#facc').value)?.kind !== 'cartao'); };
  $('#facc')?.addEventListener('change', syncParc); syncParc();
}

function accountForm(a = {}) {
  const novo = !a.id;
  openModal(`<h2>${novo ? 'Nova conta ou cartão' : 'Editar ' + esc(a.name)}</h2><form>
    <div class="seg wide"><label><input type="radio" name="kind" value="conta" ${a.kind !== 'cartao' ? 'checked' : ''}>🏦 Conta</label><label><input type="radio" name="kind" value="cartao" ${a.kind === 'cartao' ? 'checked' : ''}>💳 Cartão de crédito</label></div>
    <label>Nome<input name="name" required value="${esc(a.name || '')}" placeholder="Ex.: Nubank conta, Nubank cartão"></label>
    <label>Dono(a)<select name="owner">${S.members.map(m => `<option value="${m.id}" ${(a.owner_id || me()) === m.id ? 'selected' : ''}>${esc(m.name)}</option>`).join('')}</select></label>
    <label class="kconta">Saldo atual (como aparece no banco)<input name="saldo" inputmode="decimal" value="${a.id ? String(balance(a)).replace('.', ',') : ''}" placeholder="0,00"></label>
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
      const alvo = L.parseMoney(fd.saldo || '0');
      const mov = a.id ? sum(S.transactions.filter(t => t.account_id === a.id && t.status !== 'previsto').map(t => t.amount)) : 0;
      row.initial_balance = L.round2(alvo - mov);
    }
    if (novo) await db.insert('accounts', row); else await db.update('accounts', a.id, row);
  });
  const sync = () => { const k = document.querySelector('[name=kind]:checked').value;
    document.querySelectorAll('.kconta').forEach(e => e.classList.toggle('hidden', k !== 'conta'));
    document.querySelectorAll('.kcartao').forEach(e => e.classList.toggle('hidden', k !== 'cartao')); };
  document.querySelectorAll('[name=kind]').forEach(r => r.addEventListener('change', sync)); sync();
}

function recForm(r = {}) {
  const novo = !r.id;
  const accs = S.accounts.filter(a => !a.archived);
  if (!accs.length) return toast('Cadastre primeiro uma conta ou cartão.');
  openModal(`<h2>${novo ? 'Novo fixo' : 'Editar fixo'}</h2><form>
    <div class="seg wide"><label><input type="radio" name="kind" value="despesa" ${r.kind !== 'receita' ? 'checked' : ''}>Gasto fixo</label><label><input type="radio" name="kind" value="receita" ${r.kind === 'receita' ? 'checked' : ''}>Recebimento</label></div>
    <label>Descrição<input name="desc" required value="${esc(r.description || '')}" placeholder="Ex.: Aluguel, Salário, Escola"></label>
    <div class="grid2"><label>Valor<input name="valor" inputmode="decimal" required value="${r.amount != null ? String(r.amount).replace('.', ',') : ''}"></label>
    <label>Dia do mês<input name="day" type="number" min="1" max="31" required value="${r.day || ''}"></label></div>
    <label>Conta / cartão<select name="acc">${accOptions(r.account_id, accs)}</select></label>
    <label>Categoria<input name="cat" list="cats" value="${esc(r.category || '')}"></label>
    <label class="check"><input type="checkbox" name="active" ${r.active !== false ? 'checked' : ''}> Ativo</label>
    <button class="primary" value="salvar">Salvar</button>
    ${!novo ? '<button class="ghost danger" value="excluir" formnovalidate>Excluir</button>' : ''}
  </form>`, async fd => {
    if (fd._submitter === 'excluir') {
      if (!await ask('Excluir este fixo? Os lançamentos já feitos continuam.')) return true;
      const p = S.transactions.find(t => t.recurring_id === r.id && t.status === 'previsto'); if (p) await db.remove('transactions', p.id);
      await db.remove('recurring', r.id); return;
    }
    const row = { kind: fd.kind, description: fd.desc.trim(), amount: Math.abs(L.parseMoney(fd.valor)), day: parseInt(fd.day, 10),
      account_id: fd.acc, category: fd.cat.trim() || (fd.kind === 'receita' ? 'Salário' : null), active: !!fd.active };
    if (novo) await db.insert('recurring', row);
    else {
      await db.update('recurring', r.id, row);
      const p = S.transactions.find(t => t.recurring_id === r.id && t.status === 'previsto');
      if (p) await db.remove('transactions', p.id);
    }
    await reload(); await ensureRecurring();
  });
}

function payForm(card, key) {
  const inv = invoices(card).find(i => i.key === key);
  const contas = myAccounts().filter(a => a.kind === 'conta');
  openModal(`<h2>Pagar fatura ${esc(card.name)}</h2><p>${L.monthLabel(key)} · falta ${money(inv.remaining)}</p><form>
    <label>Valor<input name="valor" inputmode="decimal" required value="${String(inv.remaining).replace('.', ',')}"></label>
    <div class="grid2"><label>Data<input type="date" name="date" value="${L.todayISO()}"></label>
    <label>Pagar com<select name="acc">${accOptions(contas[0]?.id, contas)}</select></label></div>
    <button class="primary">Registrar pagamento</button></form>`, async fd => {
    const v = Math.abs(L.parseMoney(fd.valor)); if (!v) throw new Error('Valor inválido');
    const desc = `Fatura ${card.name} ${L.monthLabel(key)}`;
    const rows = [{ account_id: card.id, date: fd.date, description: desc, amount: v, category: 'Pagamento de fatura', status: 'conciliado', invoice_ref: key, source: 'manual' }];
    if (fd.acc) rows.push({ account_id: fd.acc, date: fd.date, description: desc, amount: -v, category: 'Pagamento de fatura', status: 'conciliado', source: 'manual' });
    await db.insert('transactions', rows);
  });
}

function importForm() {
  const accs = S.accounts.filter(a => !a.archived);
  if (!accs.length) return toast('Cadastre primeiro a conta ou o cartão.');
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
async function conciliar(id, category, lembrar, project_id) {
  const t = S.transactions.find(x => x.id === id);
  await db.update('transactions', id, { category, status: 'conciliado', ...(project_id !== undefined ? { project_id: project_id || null } : {}) });
  if (lembrar) {
    const key = t.merchant_key || L.merchantKey(t.description);
    if (key) {
      await db.upsertRule(key, category);
      const outros = S.transactions.filter(o => o.id !== id && o.status === 'a_conciliar' && (o.merchant_key || L.merchantKey(o.description)) === key);
      for (const o of outros) await db.update('transactions', o.id, { category, status: 'conciliado' });
      if (outros.length) toast(`+${outros.length} outro(s) de "${key}" conciliado(s) automaticamente`);
    }
  }
  await reload(); render();
}

function onClick(e) {
  const el = e.target.closest('[data-action]'); if (!el) return;
  const { action, v, id } = el.dataset;
  const go = fn => { e.preventDefault(); safe(fn); };
  switch (action) {
    case 'tab': S.view = v; render(); scrollTo(0, 0); break;
    case 'scope': S.scope = v; render(); break;
    case 'owner': S.owner = v; render(); break;
    case 'month': S.month = L.addMonthKey(S.month, +v); render(); break;
    case 'inv': S.cardInv[el.dataset.card] = v; render(); break;
    case 'add': txForm(); break;
    case 'edit': if (e.target.closest('button') && e.target.closest('button') !== el) return; txForm(S.transactions.find(t => t.id === id)); break;
    case 'confirm': go(async () => { const t = S.transactions.find(t => t.id === id); await db.update('transactions', id, { status: t.category ? 'conciliado' : 'a_conciliar', ...(t.date > L.todayISO() ? { date: L.todayISO() } : {}) }); toast('Baixado ✓'); await reload(); render(); }); break;
    case 'close': closeModal(); break;
    case 'agenda': S.view = 'agenda'; S.agenda = v; render(); scrollTo(0, 0); break;
    case 'fluxo-meses': S.fluxoMeses = +v; render(); break;
    case 'obra': S.view = 'obras'; S.obra = id || null; render(); scrollTo(0, 0); break;
    case 'project-new': projectForm(); break;
    case 'project-edit': projectForm(S.projects.find(p => p.id === id)); break;
    case 'payable-new': payableForm(v); break;
    case 'account-new': accountForm(); break;
    case 'account-edit': accountForm(accById(id)); break;
    case 'rec-new': recForm(); break;
    case 'rec-edit': recForm(S.recurring.find(r => r.id === id)); break;
    case 'pay': payForm(accById(el.dataset.card), v); break;
    case 'import': importForm(); break;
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
  safe(() => conciliar(f.dataset.id, fd.get('cat').trim(), !!fd.get('lembrar'), fd.has('proj') ? fd.get('proj') : undefined));
});
document.addEventListener('click', e => { if (e.target.id === 'modal') closeModal(); });

if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
boot();
