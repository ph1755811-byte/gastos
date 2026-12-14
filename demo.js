// Dados de exemplo para o modo demonstração.
import * as L from './logic.js';

export async function seedDemo(db, S) {
  const [eu, ela] = S.members;
  const today = L.todayISO();
  const [cEu, kEu, cEla, kEla] = await db.insert('accounts', [
    { name: 'Nubank conta', kind: 'conta', owner_id: eu.id, initial_balance: 48000 },
    { name: 'Nubank cartão', kind: 'cartao', owner_id: eu.id, closing_day: 3, due_day: 10, wallet_name: 'Nubank' },
    { name: 'Nubank conta', kind: 'conta', owner_id: ela.id, initial_balance: 31000 },
    { name: 'Nubank cartão', kind: 'cartao', owner_id: ela.id, closing_day: 27, due_day: 5, wallet_name: 'Nubank' },
  ]);
  await db.insert('recurring', [
    { description: 'Salário', amount: 5200, day: 5, kind: 'receita', account_id: cEu.id, category: 'Salário' },
    { description: 'Salário', amount: 4300, day: 5, kind: 'receita', account_id: cEla.id, category: 'Salário' },
    { description: 'Aluguel', amount: 1800, day: 10, kind: 'despesa', account_id: cEu.id, category: 'Moradia' },
    { description: 'Escola das crianças', amount: 950, day: 8, kind: 'despesa', account_id: cEla.id, category: 'Filhos' },
    { description: 'Internet', amount: 119.9, day: 15, kind: 'despesa', account_id: kEu.id, category: 'Contas da casa' },
    { description: 'Energia', amount: 260, day: 20, kind: 'despesa', account_id: cEu.id, category: 'Contas da casa' },
    { description: 'Netflix', amount: 55.9, day: 22, kind: 'despesa', account_id: kEla.id, category: 'Assinaturas' },
  ]);
  for (const [k, c] of [['padaria pao quente', 'Padaria'], ['supermercado bom preco', 'Mercado'], ['ifood', 'Delivery'], ['posto shell', 'Combustível'], ['drogasil', 'Farmácia'], ['restaurante sabor', 'Restaurante']]) await db.upsertRule(k, c);

  // 4 meses de histórico, com um pico de delivery/restaurante no mês atual
  const lojas = [
    ['Padaria Pão Quente', 'Padaria', 18, 45], ['Supermercado Bom Preço', 'Mercado', 120, 380], ['iFood', 'Delivery', 40, 90],
    ['Posto Shell', 'Combustível', 150, 230], ['Drogasil', 'Farmácia', 30, 120], ['Restaurante Sabor', 'Restaurante', 60, 140],
  ];
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const rows = [];
  for (let back = 100; back >= 0; back--) {
    const date = L.addDays(today, -back);
    const n = back <= 6 ? 2 : rnd() < 0.55 ? 1 : 0;
    for (let i = 0; i < n; i++) {
      let [desc, cat, min, max] = lojas[Math.floor(rnd() * lojas.length)];
      if (back <= 6 && i === 0) [desc, cat, min, max] = rnd() < 0.5 ? lojas[2] : lojas[5];
      const card = rnd() < 0.5 ? kEu : kEla;
      rows.push({ account_id: card.id, date, description: desc, merchant_key: L.merchantKey(desc), amount: -L.round2(min + rnd() * (max - min)),
        category: cat, status: 'conciliado', source: rnd() < 0.6 ? 'atalho' : 'importacao' });
    }
  }
  rows.push(
    { account_id: kEla.id, date: today, description: 'Loja Infantil Arco-Íris', merchant_key: L.merchantKey('Loja Infantil Arco-Íris'), amount: -189.9, status: 'a_conciliar', source: 'atalho' },
    { account_id: cEu.id, date: L.addDays(today, -1), description: 'Transferência enviada pelo Pix - JOÃO DA SILVA', merchant_key: L.merchantKey('Transferência enviada pelo Pix - JOÃO DA SILVA'), amount: -80, status: 'a_conciliar', source: 'importacao' },
    { account_id: kEu.id, date: L.addDays(today, -2), description: 'Magazine Tech', merchant_key: L.merchantKey('Magazine Tech'), amount: -1200, status: 'a_conciliar', source: 'manual' },
  );
  rows.push(...L.splitInstallments({ account_id: kEu.id, date: L.addDays(today, -40), description: 'Geladeira', merchant_key: 'geladeira', amount: -3600, category: 'Compras', status: 'conciliado', source: 'manual' }, 10));
  await db.insert('transactions', rows);

  // 3 obras com orçamento, gastos e contas a pagar
  const [o1, o2, o3] = await db.insert('projects', [
    { name: 'Reforma da cozinha', budget: 25000 }, { name: 'Obra da casa nova', budget: 120000 }, { name: 'Reforma do banheiro', budget: 9000 }]);
  const ob = (project, conta, back, desc, cat, v, extra = {}) => ({ account_id: conta.id, date: L.addDays(today, -back), description: desc, merchant_key: L.merchantKey(desc),
    amount: -v, category: cat, status: 'conciliado', source: 'importacao', project_id: project.id, ...extra });
  await db.insert('transactions', [
    ob(o1, cEu, 30, 'Depósito Construmais', 'Material de construção', 4300), ob(o1, cEu, 15, 'Marceneiro Paulo - sinal', 'Mão de obra', 3000),
    ob(o1, kEu, 6, 'Leroy Merlin', 'Material de construção', 1890.5),
    ob(o2, cEu, 60, 'Projeto arquitetônico', 'Projeto e taxas de obra', 6500), ob(o2, cEla, 40, 'Pedreiro José - medição 1', 'Mão de obra', 8000),
    ob(o2, cEla, 10, 'Pedreiro José - medição 2', 'Mão de obra', 8000), ob(o2, cEu, 20, 'Cimento e areia - Casa do Construtor', 'Material de construção', 5200),
    ob(o3, kEla, 12, 'Revestimentos Portobello', 'Material de construção', 2400),
    ob(o3, cEla, 3, 'Encanador Marcos', 'Mão de obra', 950, { status: 'a_conciliar', category: null }),
  ]);
  const ag = (project, conta, inDays, desc, cat, v, n = 1) => {
    const base = { account_id: conta.id, date: L.addDays(today, inDays), description: desc, merchant_key: L.merchantKey(desc), amount: -v,
      category: cat, status: 'previsto', source: 'agenda', project_id: project.id };
    return n > 1 ? L.splitInstallments(base, n).map(r => ({ ...r, status: 'previsto' })) : [base];
  };
  await db.insert('transactions', [
    ...ag(o2, cEla, 4, 'Pedreiro José - medição 3', 'Mão de obra', 8000),
    ...ag(o2, cEu, 12, 'Esquadrias - Vidraçaria Sol', 'Material de construção', 9600, 3),
    ...ag(o1, cEu, 9, 'Marceneiro Paulo - saldo', 'Mão de obra', 7000),
    ...ag(o3, cEla, -2, 'Boleto Revestimentos', 'Material de construção', 1200),
  ]);

  // orçamentos: 3 cotações de móveis planejados (uma aprovada) e pedreiro aprovado
  const [m1, , , p1] = await db.insert('quotes', [
    { project_id: o1.id, item: 'Móveis planejados', supplier: 'Marcenaria Silva', total: 18500, status: 'aprovado', category: 'Móveis e planejados', account_id: cEu.id,
      entry_amount: 5500, entry_date: L.addDays(today, -20), installments: 4, first_due: L.addDays(today, 10), notes: 'Cozinha + área de serviço, prazo 45 dias' },
    { project_id: o1.id, item: 'Móveis planejados', supplier: 'Todeschini', total: 23900, status: 'recusado', category: 'Móveis e planejados', account_id: cEu.id, installments: 10 },
    { project_id: o1.id, item: 'Móveis planejados', supplier: 'Móveis Bela Casa', total: 19800, status: 'cotacao', category: 'Móveis e planejados', account_id: cEu.id, installments: 6 },
    { project_id: o2.id, item: 'Pedreiro / mão de obra', supplier: 'José Pereira', total: 32000, status: 'aprovado', category: 'Mão de obra', account_id: cEla.id,
      installments: 4, first_due: L.addDays(today, -40), notes: 'Medições mensais' },
    { project_id: o2.id, item: 'Elétrica', supplier: 'Eletricista Carlos', total: 6800, status: 'cotacao', category: 'Mão de obra', account_id: cEu.id, installments: 2 },
    { project_id: o2.id, item: 'Elétrica', supplier: 'Volt Instalações', total: 7450, status: 'cotacao', category: 'Mão de obra', account_id: cEu.id, installments: 1 },
  ]);
  const sched = [...L.quoteSchedule(m1, 0), ...L.quoteSchedule(p1, 0)].map(r => r.date < today ? { ...r, status: 'conciliado' } : r);
  await db.insert('transactions', sched);
}
