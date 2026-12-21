// Camada de dados: Supabase (nuvem, sincroniza os dois celulares) ou modo demonstração (localStorage).
import { CONFIG } from './config.js';

export const isDemo = !CONFIG.SUPABASE_URL || !CONFIG.SUPABASE_ANON_KEY || new URLSearchParams(location.search).has('demo');
const TABLES = ['accounts', 'transactions', 'recurring', 'rules', 'projects', 'quotes', 'budgets', 'categories'];
// tabelas onde o nome da categoria aparece (para renomear em todo lugar)
const COM_CATEGORIA = ['transactions', 'recurring', 'rules', 'budgets', 'quotes'];

export async function createDB() {
  return isDemo ? new LocalDB() : await SupaDB.create();
}

const uuid = () => (crypto.randomUUID ? crypto.randomUUID()
  : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => { const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16); }));

// ------------------------------------------------------------------ Supabase
class SupaDB {
  static async create() {
    const { createClient } = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm');
    const d = new SupaDB();
    d.c = createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_ANON_KEY, { auth: { persistSession: true } });
    return d;
  }
  ok({ data, error }) { if (error) throw new Error(error.message); return data; }
  async user() { const { data } = await this.c.auth.getSession(); return data.session?.user || null; }
  async signIn(email, password) { this.ok(await this.c.auth.signInWithPassword({ email, password })); }
  async signUp(email, password) { const r = this.ok(await this.c.auth.signUp({ email, password, options: { emailRedirectTo: location.origin + location.pathname + location.search } })); return !!r.session; }
  async signOut() { await this.c.auth.signOut(); }
  // esqueci a senha: manda um link por e-mail; ao abrir, o app pede a senha nova
  async resetSenha(email) { this.ok(await this.c.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname })); }
  async novaSenha(password) { this.ok(await this.c.auth.updateUser({ password })); }

  async loadProfile() {
    const u = await this.user();
    const member = this.ok(await this.c.from('members').select('id,household_id,name').eq('id', u.id).maybeSingle());
    if (!member) return { member: null };
    this.hid = member.household_id;
    const household = this.ok(await this.c.from('households').select('*').eq('id', this.hid).single());
    const members = this.ok(await this.c.from('members').select('id,name,household_id').eq('household_id', this.hid));
    member.ingest_token = this.ok(await this.c.rpc('my_ingest_token'));
    return { me: member, household, members };
  }
  async exigeSessao() {
    const { data } = await this.c.auth.getSession();
    if (!data.session) throw new Error('SESSAO');
  }
  async createHousehold(name, memberName) { await this.exigeSessao(); this.ok(await this.c.rpc('create_household', { p_name: name, p_member_name: memberName })); }
  async joinHousehold(code, memberName) { await this.exigeSessao(); this.ok(await this.c.rpc('join_household', { p_code: code, p_member_name: memberName })); }
  async regenerateToken() { return this.ok(await this.c.rpc('regenerate_ingest_token')); }

  async all(table) {
    const out = [];
    for (let from = 0; ; from += 1000) {
      const data = this.ok(await this.c.from(table).select('*').eq('household_id', this.hid).order('id').range(from, from + 999));
      out.push(...data);
      if (data.length < 1000) break;
    }
    return out;
  }
  async loadAll() {
    const [accounts, transactions, recurring, rules, projects, quotes, budgets, categories, members] = await Promise.all([...TABLES.map(t => this.all(t)),
      this.c.from('members').select('id,name,household_id').eq('household_id', this.hid).then(r => this.ok(r))]);
    // empréstimos do Open Finance (se a tabela ainda não existir, fica vazio)
    const loans = await this.c.from('loans').select('*').eq('household_id', this.hid).then(r => r.error ? [] : r.data.map(fixNum), () => []);
    const faturas = await this.c.from('faturas_banco').select('account_id,vence,fecha,total').eq('household_id', this.hid).then(r => r.error ? [] : r.data.map(fixNum), () => []);
    return { loans, faturas, accounts: accounts.map(fixNum), transactions: transactions.map(fixNum), recurring: recurring.map(fixNum), rules, projects: projects.map(fixNum), quotes: quotes.map(fixNum), budgets: budgets.map(fixNum), categories, members };
  }
  // módulo Investimentos
  async investLanc() { return this.all('invest_lanc'); }
  async cotacoes(body) {
    const { data } = await this.c.auth.getSession();
    const r = await fetch(`${CONFIG.SUPABASE_URL.replace(/\/$/, '')}/functions/v1/cotacoes`, {
      method: 'POST', headers: { Authorization: `Bearer ${data.session?.access_token || ''}`, apikey: CONFIG.SUPABASE_ANON_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.erro || `cotações: falha ${r.status}`);
    return j;
  }
  async investPrecos(tickers, desde) {
    const out = [];
    for (let i = 0; ; i += 1000) { const d = this.ok(await this.c.from('invest_preco').select('ticker,data,preco').in('ticker', tickers).gte('data', desde).order('data').range(i, i + 999)); out.push(...d); if (d.length < 1000) break; }
    return out;
  }
  async investMetas() { return this.ok(await this.c.from('invest_meta').select('chave,valor').eq('household_id', this.hid)); }
  async investMetaSalvar(rows) { this.ok(await this.c.from('invest_meta').upsert(rows.map(r => ({ ...r, household_id: this.hid })), { onConflict: 'household_id,chave' })); }
  async insert(table, rows) {
    rows = (Array.isArray(rows) ? rows : [rows]).map(r => ({ ...r, household_id: this.hid }));
    return this.ok(await this.c.from(table).insert(rows).select());
  }
  async update(table, id, patch) { this.ok(await this.c.from(table).update(patch).eq('id', id)); }
  async updateMany(table, ids, patch) { for (let i = 0; i < ids.length; i += 100) this.ok(await this.c.from(table).update(patch).in('id', ids.slice(i, i + 100))); }
  async remove(table, id) { this.ok(await this.c.from(table).delete().eq('id', id)); }
  async upsertRule(merchant_key, category) {
    this.ok(await this.c.from('rules').upsert({ household_id: this.hid, merchant_key, category }, { onConflict: 'household_id,merchant_key' }));
  }
  async insertRecurringIgnore(rows) {
    rows = rows.map(r => ({ ...r, household_id: this.hid }));
    this.ok(await this.c.from('transactions').upsert(rows, { onConflict: 'recurring_id,ref_month', ignoreDuplicates: true }));
  }
  async seedCategories(rows) {
    rows = rows.map(r => ({ ...r, household_id: this.hid }));
    this.ok(await this.c.from('categories').upsert(rows, { onConflict: 'household_id,name', ignoreDuplicates: true }));
  }
  async renameCategory(antigo, novo) {
    for (const t of COM_CATEGORIA) this.ok(await this.c.from(t).update({ category: novo }).eq('household_id', this.hid).eq('category', antigo));
  }
  async updateHousehold(patch) { this.ok(await this.c.from('households').update(patch).eq('id', this.hid)); }
  async updateMe(patch) { const u = await this.user(); this.ok(await this.c.from('members').update(patch).eq('id', u.id)); }
  async updateMember(id, patch) { const r = this.ok(await this.c.from('members').update(patch).eq('id', id).select('id')); if (!r.length) throw new Error('Sem permissão para alterar este membro.'); }
  subscribe(cb) {
    const ch = this.c.channel('casa');
    for (const t of TABLES) ch.on('postgres_changes', { event: '*', schema: 'public', table: t }, cb);
    ch.subscribe(st => { if (st !== 'SUBSCRIBED') console.warn('tempo real:', st); });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) cb(); });
  }
  // ---------- Open Finance (Meu Pluggy)
  async pluggyStatus() { return this.ok(await this.c.rpc('pluggy_status')); }
  async pluggySave(clientId, secret, itemIds) { return this.ok(await this.c.rpc('pluggy_save', { p_client_id: clientId, p_client_secret: secret, p_item_ids: itemIds })); }
  async pluggySetMap(map) { return this.ok(await this.c.rpc('pluggy_set_map', { p_map: map })); }
  async pluggyDelete() { return this.ok(await this.c.rpc('pluggy_delete')); }
  async pluggySync() {
    const { data } = await this.c.auth.getSession();
    const r = await fetch(`${CONFIG.SUPABASE_URL.replace(/\/$/, '')}/functions/v1/pluggy-sync`, {
      method: 'POST', headers: { Authorization: `Bearer ${data.session?.access_token || ''}`, apikey: CONFIG.SUPABASE_ANON_KEY, 'Content-Type': 'application/json' }, body: '{}' });
    const body = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(body.erro || `falha ${r.status}`);
    return body;
  }
  ingestInfo(me) {
    const base = `${CONFIG.SUPABASE_URL.replace(/\/$/, '')}/rest/v1/rpc`;
    return { url: `${base}/ingest_purchase`, digest: `${base}/daily_digest`, apikey: CONFIG.SUPABASE_ANON_KEY, token: me.ingest_token };
  }
}
const fixNum = r => {
  const o = { ...r };
  for (const k of ['amount', 'initial_balance', 'budget', 'total', 'entry_amount']) if (k in o && o[k] != null) o[k] = Number(o[k]);
  return o;
};

// ------------------------------------------------------------- Demonstração
const KEY = 'gastos-familia-demo-v1';
class LocalDB {
  constructor() {
    try { this.s = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { this.s = null; }
    if (!this.s) this.reset();
    this.s.projects ||= [];
    this.s.quotes ||= [];
    this.s.invest_lanc ||= [];
  }
  reset() {
    const hid = uuid(), me = uuid(), esposa = uuid();
    this.s = {
      household: { id: hid, admin_id: me, name: 'Nossa casa', invite_code: 'DEMO1234' },
      members: [{ id: me, household_id: hid, name: 'Você', ingest_token: 'demo' }, { id: esposa, household_id: hid, name: 'Esposa', ingest_token: 'demo2' }],
      accounts: [], transactions: [], recurring: [], rules: [], projects: [], quotes: [], budgets: [], categories: [], invest_lanc: [],
    };
    this.save();
  }
  save() { try { localStorage.setItem(KEY, JSON.stringify(this.s)); } catch { /* sem armazenamento: fica só na memória */ } }
  async user() { return { id: this.s.members[0].id }; }
  async investLanc() { return structuredClone(this.s.invest_lanc ||= []); }
  async cotacoes() { throw new Error('cotações da bolsa só no app com login'); }
  async investPrecos() { return []; }
  async investMetas() { return Object.entries(this.s.invest_meta || {}).map(([chave, valor]) => ({ chave, valor })); }
  async investMetaSalvar(rows) { this.s.invest_meta ||= {}; for (const r of rows) this.s.invest_meta[r.chave] = r.valor; this.save(); }
  async resetSenha() {}
  async novaSenha() {}
  async signOut() {}
  async loadProfile() { return { me: this.s.members[0], household: this.s.household, members: this.s.members }; }
  async loadAll() { this.s.budgets ||= []; this.s.categories ||= []; return structuredClone({ loans: this.s.loans || [], accounts: this.s.accounts, transactions: this.s.transactions, recurring: this.s.recurring, rules: this.s.rules, projects: this.s.projects, quotes: this.s.quotes, budgets: this.s.budgets, categories: this.s.categories }); }
  async seedCategories(rows) {
    const tem = new Set(this.s.categories.map(c => c.name));
    this.s.categories.push(...rows.filter(r => !tem.has(r.name)).map(r => ({ id: uuid(), household_id: this.s.household.id, archived: false, ...r })));
    this.save();
  }
  async renameCategory(antigo, novo) {
    for (const t of COM_CATEGORIA) for (const r of this.s[t] || []) if (r.category === antigo) r.category = novo;
    this.save();
  }
  async insert(table, rows) {
    rows = (Array.isArray(rows) ? rows : [rows]).map(r => ({
      id: uuid(), household_id: this.s.household.id, created_at: new Date().toISOString(),
      ...(table === 'transactions' ? { created_by: this.s.members[0].id, private: false, status: 'a_conciliar', source: 'manual' } : {}),
      ...(table === 'accounts' ? { archived: false, initial_balance: 0 } : {}),
      ...(table === 'recurring' || table === 'projects' ? { active: true } : {}),
      ...(table === 'quotes' ? { status: 'cotacao', installments: 1 } : {}),
      ...r,
    }));
    this.s[table].push(...rows); this.save(); return structuredClone(rows);
  }
  async update(table, id, patch) { const r = this.s[table].find(x => x.id === id); if (r) Object.assign(r, patch); this.save(); }
  async updateMany(table, ids, patch) { const set = new Set(ids); for (const r of this.s[table]) if (set.has(r.id)) Object.assign(r, patch); this.save(); }
  async remove(table, id) { this.s[table] = this.s[table].filter(x => x.id !== id); this.save(); }
  async upsertRule(merchant_key, category) {
    const r = this.s.rules.find(x => x.merchant_key === merchant_key);
    if (r) r.category = category; else this.s.rules.push({ id: uuid(), household_id: this.s.household.id, merchant_key, category });
    this.save();
  }
  async insertRecurringIgnore(rows) {
    const have = new Set(this.s.transactions.filter(t => t.recurring_id).map(t => t.recurring_id + '|' + t.ref_month));
    await this.insert('transactions', rows.filter(r => !have.has(r.recurring_id + '|' + r.ref_month)));
  }
  async updateHousehold(patch) { Object.assign(this.s.household, patch); this.save(); }
  async updateMe(patch) { Object.assign(this.s.members[0], patch); this.save(); }
  async updateMember(id, patch) { Object.assign(this.s.members.find(m => m.id === id), patch); this.save(); }
  async regenerateToken() { return 'demo'; }
  subscribe(cb) { window.addEventListener('storage', e => { if (e.key === KEY && e.newValue) { this.s = JSON.parse(e.newValue); cb(); } }); }
  ingestInfo() { return null; }
  async pluggyStatus() { return { conectado: false, demo: true }; }
}
