/* Financeiro da empresa: entradas, saídas, orçamento das obras, resultado e contas. */
(async () => {
  "use strict";
  const G = window.Gestao, { $, el, money, cents, sum, showDate } = G, db = window.banco;
  const access = await G.start("O financeiro");
  if (!access) return;
  const company = access.company;
  let works = [], accounts = [], entries = [], items = [];

  const PAYMENTS = ["Pix", "Boleto", "Cartão de crédito", "Cartão de débito", "Transferência", "Dinheiro", "Cheque"];
  const isExpense = (entry) => entry.tipo === "despesa";
  const isLate = (entry) => !entry.pago_em && entry.vencimento < G.today();
  const value = (entry) => cents(entry.valor);
  const itemTotal = (item) => Math.round(Number(item.quantidade) * cents(item.valor_unitario));
  const workName = (id) => works.find((work) => work.id === id)?.nome || "";
  const accountName = (id) => accounts.find((account) => account.id === id)?.nome || "";
  const workId = () => Number($("filtroObra").value) || null;
  const ofWork = (list) => workId() ? list.filter((entry) => entry.obra_id === workId()) : list;
  const spentIn = (list) => sum(list.filter((entry) => isExpense(entry) && entry.pago_em), value);
  const owedIn = (list) => sum(list.filter((entry) => isExpense(entry) && !entry.pago_em), value);

  async function load() {
    const table = (name) => G.readAll(() => db.from(name).select("*").eq("empresa_id", company).order("id"));
    [works, accounts, entries, items] = await Promise.all([
      G.readAll(() => db.from("obras").select("id,nome").eq("empresa_id", company).order("id")),
      table("financeiro_contas"), table("financeiro_lancamentos"), table("orcamento_itens"),
    ]);
    const list = works.map((work) => [String(work.id), work.nome]);
    G.options($("filtroObra"), list, "Todas as obras");
    G.options($("lancamentoForm").elements.obra_id, list, "Nenhuma, é da empresa");
    G.options($("itemForm").elements.obra_id, list);
    G.options($("lancamentoForm").elements.conta_id, accounts.map((account) => [account.id, account.nome]), "Não informar");
    draw();
  }
  // Depois de gravar, lê de novo. Se só a leitura falhar, o que foi gravado continua valendo.
  async function refresh(text) {
    try { await load(); G.notice(text); }
    catch (error) { G.notice(G.explain(error, `${text} Atualize a página para ver.`), true); }
  }
  // O banco não devolve erro quando a regra de acesso impede a mudança: só não muda nenhuma linha.
  async function change(query, text) {
    try {
      const { data, error } = await query.select("id");
      if (error) throw error;
      if (!data.length) { G.notice("Seu cargo não permite fazer isso.", true); return; }
      await refresh(text);
    } catch (error) { G.notice(error.code === "23503" ? "Esta conta tem lançamentos. Troque a conta deles antes de excluir." : G.explain(error, "Não foi possível concluir. Tente de novo."), true); }
  }

  /* ---------- Visão geral ---------- */
  function drawOverview() {
    const list = ofWork(entries), open = list.filter((entry) => !entry.pago_em), late = open.filter(isLate);
    const balance = sum(list.filter((entry) => entry.pago_em), (entry) => isExpense(entry) ? -value(entry) : value(entry))
      + (workId() ? 0 : sum(accounts, (account) => cents(account.saldo_inicial)));
    const receive = open.filter((entry) => !isExpense(entry)), pay = open.filter(isExpense);
    $("numeros").replaceChildren(
      G.tile(workId() ? "Saldo da obra" : "Saldo em caixa", money(balance), workId() ? "Recebido menos pago" : "Contas mais o que entrou e saiu", balance < 0 ? "is-ruim" : ""),
      G.tile("A receber", money(sum(receive, value)), `${receive.length} em aberto`),
      G.tile("A pagar", money(sum(pay, value)), `${pay.length} em aberto`),
      G.tile("Vencidos", money(sum(late, value)), late.length ? `${late.length} para resolver` : "Nada atrasado", late.length ? "is-ruim" : ""));
    drawBudgetChart($("graficoOrcamento"));
    drawMonths(list);
    const next = open.sort((a, b) => a.vencimento.localeCompare(b.vencimento)).slice(0, 6);
    $("proximos").replaceChildren(next.length ? entryTable("Próximos vencimentos", next) : G.empty("Nada em aberto."));
  }

  // Compara o previsto com o gasto: por obra ou, com uma obra escolhida, por categoria.
  function budgetRows() {
    const list = ofWork(items), expenses = ofWork(entries).filter(isExpense);
    const groups = workId()
      ? [...new Set([...list, ...expenses].map((item) => item.categoria))].map((name) => [name, (item) => item.categoria === name])
      : works.map((work) => [work.nome, (item) => item.obra_id === work.id]);
    return groups.map(([name, test]) => ({ name, planned: sum(list.filter(test), itemTotal), spent: spentIn(expenses.filter(test)), owed: owedIn(expenses.filter(test)) }))
      .filter((row) => row.planned || row.spent || row.owed).sort((a, b) => Math.max(b.planned, b.spent) - Math.max(a.planned, a.spent));
  }
  function drawBudgetChart(target) {
    const rows = budgetRows();
    if (!rows.length) { target.replaceChildren(G.empty("Monte o orçamento de uma obra e lance as despesas para comparar aqui.")); return; }
    const top = Math.max(...rows.map((row) => Math.max(row.planned, row.spent)), 1);
    target.replaceChildren(
      el("p", { class: "g-legenda" }, el("span", { class: "g-cor g-cor--previsto" }), "Previsto", el("span", { class: "g-cor g-cor--gasto" }), "Já gasto"),
      el("ul", { class: "g-barras" }, ...rows.map((row) => {
        const extra = row.spent + row.owed - row.planned;
        const percent = row.planned ? ` (${Math.round((row.spent / row.planned) * 100)}%)` : "";
        const bars = el("div", { class: "g-trilho" },
          el("span", { class: "g-barra g-barra--previsto", style: `width:${(row.planned / top) * 100}%` }),
          el("span", { class: "g-barra g-barra--gasto", style: `width:${(row.spent / top) * 100}%` }));
        G.hint(bars, `${row.name}: previsto ${money(row.planned)}, gasto ${money(row.spent)}${percent}, falta pagar ${money(row.owed)}`);
        let warning = null;
        if (!row.planned) warning = "Sem orçamento";
        else if (row.spent > row.planned) warning = `Passou ${money(row.spent - row.planned)}`;
        else if (extra > 0) warning = `Com o que falta pagar, passa ${money(extra)}`;
        return el("li", {},
          el("div", { class: "g-barras-topo" }, el("strong", row.name), el("span", row.planned ? `${money(row.spent)} de ${money(row.planned)}${percent}` : money(row.spent))),
          bars, warning && el("p", { class: "g-alerta" }, G.icon("alerta"), warning));
      })));
  }

  function drawMonths(list) {
    const now = G.today().slice(0, 7);
    const months = [-3, -2, -1, 0, 1, 2].map((step) => G.addMonths(`${now}-01`, step).slice(0, 7)).map((month) => {
      const inside = list.filter((entry) => (entry.pago_em || entry.vencimento).startsWith(month));
      return { month, income: sum(inside.filter((entry) => !isExpense(entry)), value), expense: sum(inside.filter(isExpense), value) };
    });
    const top = Math.max(...months.flatMap((item) => [item.income, item.expense]));
    if (!top) { $("graficoMeses").replaceChildren(G.empty("As entradas e saídas aparecem aqui conforme você lança.")); return; }
    const name = (month) => new Date(`${month}-15T12:00:00`).toLocaleDateString("pt-BR", { month: "short" }).replace(".", "");
    $("graficoMeses").replaceChildren(
      el("p", { class: "g-legenda" }, el("span", { class: "g-cor g-cor--gasto" }), "Entradas", el("span", { class: "g-cor g-cor--saida" }), "Saídas"),
      el("div", { class: "g-meses" }, ...months.map((item) => {
        const bar = (amount, kind) => el("span", { class: `g-coluna g-coluna--${kind}`, style: `height:${amount ? Math.max(2, (amount / top) * 100) : 0}%` });
        const group = el("div", { class: "g-colunas" }, bar(item.income, "entrada"), bar(item.expense, "saida"));
        G.hint(group, `${name(item.month)}${item.month > now ? ", previsto" : ""}: entradas ${money(item.income)}, saídas ${money(item.expense)}`);
        return el("div", { class: "g-mes" }, group, el("strong", name(item.month)), el("small", item.month > now ? "previsto" : item.month === now ? "este mês" : ""));
      })),
      el("details", { class: "g-detalhes" }, el("summary", "Ver os valores em tabela"),
        G.table("Entradas e saídas por mês", ["Mês", "Entradas", "Saídas", "Diferença"], months.map((item) => [`${name(item.month)} ${item.month.slice(0, 4)}`, money(item.income), money(item.expense), money(item.income - item.expense)]))));
  }

  /* ---------- Lançamentos ---------- */
  function state(entry) {
    if (entry.pago_em) return el("span", { class: "g-selo is-bom", text: `${isExpense(entry) ? "Pago" : "Recebido"} em ${showDate(entry.pago_em)}` });
    if (isLate(entry)) return el("span", { class: "g-selo is-ruim", text: "Vencido" });
    return el("span", { class: "g-selo", text: isExpense(entry) ? "A pagar" : "A receber" });
  }
  const part = (entry) => entry.parcelas > 1 ? ` (${entry.parcela}/${entry.parcelas})` : "";
  function entryTable(caption, list) {
    return G.table(caption, ["Descrição", "Obra", "Vencimento", "Situação", "Valor", "Ações"], list.map((entry) => [
      el("div", {}, el("strong", entry.descricao + part(entry)), el("small", [entry.categoria, entry.pessoa].filter(Boolean).join(" · "))),
      workName(entry.obra_id) || "Empresa", showDate(entry.vencimento), state(entry),
      el("strong", { class: isExpense(entry) ? "g-saida" : "g-entrada", text: `${isExpense(entry) ? "- " : "+ "}${money(value(entry))}` }),
      el("div", { class: "g-acoes" },
        entry.pago_em
          ? G.action("desfazer", "Desfazer", entry.descricao, () => change(db.from("financeiro_lancamentos").update({ pago_em: null }).eq("id", entry.id), "Voltou para em aberto."))
          : G.action("pagar", isExpense(entry) ? "Marcar pago" : "Marcar recebido", entry.descricao, () => change(db.from("financeiro_lancamentos").update({ pago_em: G.today() }).eq("id", entry.id), "Baixa registrada com a data de hoje."), "g-acao--texto"),
        G.action("editar", "Editar", entry.descricao, () => openEntry(entry)),
        access.manager && G.action("excluir", "Excluir", entry.descricao, async () => {
          if (await G.hold(`${entry.descricao}, ${money(value(entry))}. Não dá para desfazer.`, "excluir")) await change(db.from("financeiro_lancamentos").delete().eq("id", entry.id), "Lançamento excluído.");
        }, "is-perigo")),
    ]));
  }
  function filtered() {
    const kind = $("filtroTipo").value, status = $("filtroSituacao").value, month = $("filtroMes").value, text = $("filtroTexto").value.trim().toLowerCase();
    return ofWork(entries).filter((entry) => (!kind || entry.tipo === kind)
      && (!status || (status === "pago" ? entry.pago_em : status === "vencido" ? isLate(entry) : !entry.pago_em))
      && (!month || (entry.pago_em || entry.vencimento).startsWith(month))
      && (!text || [entry.descricao, entry.pessoa, entry.categoria, entry.documento].join(" ").toLowerCase().includes(text)))
      .sort((a, b) => b.vencimento.localeCompare(a.vencimento) || b.id - a.id);
  }
  function drawEntries() {
    const list = filtered();
    const income = sum(list.filter((entry) => !isExpense(entry)), value), expense = sum(list.filter(isExpense), value);
    $("lancamentosResumo").textContent = list.length ? `${list.length} ${list.length === 1 ? "lançamento" : "lançamentos"}. Entradas ${money(income)}, saídas ${money(expense)}.` : "";
    $("lancamentosLista").replaceChildren(list.length ? entryTable("Lançamentos", list.slice(0, 200)) : G.empty(entries.length ? "Nada encontrado com esses filtros." : "Nenhum lançamento ainda. Comece pelo botão Novo lançamento."));
    if (list.length > 200) $("lancamentosLista").append(el("p", { class: "g-nota", text: "Mostrando os 200 mais recentes. Use os filtros ou baixe a planilha para ver todos." }));
  }
  function exportEntries() {
    G.downloadCsv(`lancamentos-${G.today()}.csv`, [["Tipo", "Descrição", "Categoria", "Obra", "Cliente ou fornecedor", "Vencimento", "Pago em", "Conta", "Forma", "Documento", "Valor"],
      ...filtered().map((entry) => [entry.tipo, entry.descricao + part(entry), entry.categoria, workName(entry.obra_id), entry.pessoa, showDate(entry.vencimento), showDate(entry.pago_em), accountName(entry.conta_id), entry.forma_pagamento, entry.documento, G.toInput(entry.valor)])]);
  }

  let editing = null;
  const entryDialog = G.dialogForm($("lancamentoDialog"), async (form) => {
    const f = form.elements, amount = G.parseNumber(f.valor.value);
    if (!(amount > 0) || amount > 999999999) return "Informe um valor maior que zero.";
    if (f.pago.checked && !f.pago_em.value) return "Informe a data em que foi pago ou recebido.";
    const base = {
      empresa_id: company, tipo: f.tipo.value, descricao: f.descricao.value.trim(), categoria: f.categoria.value,
      obra_id: Number(f.obra_id.value) || null, conta_id: f.conta_id.value || null, pessoa: f.pessoa.value.trim() || null,
      forma_pagamento: f.forma_pagamento.value || null, documento: f.documento.value.trim() || null, observacao: f.observacao.value.trim() || null,
    };
    const paid = f.pago.checked ? f.pago_em.value : null;
    let query;
    if (editing) query = db.from("financeiro_lancamentos").update({ ...base, valor: amount, vencimento: f.vencimento.value, pago_em: paid }).eq("id", editing);
    else {
      const times = f.repetir.value ? Number(f.vezes.value) : 1;
      if (!(Number.isInteger(times) && times >= 1 && times <= 120)) return "Informe de 2 a 120 vezes.";
      const total = cents(amount), split = f.repetir.value === "parcelar", share = Math.floor(total / times), group = times > 1 ? crypto.randomUUID() : null;
      if (split && !share) return "O valor é pequeno demais para tantas parcelas.";
      // A sobra dos centavos entra na primeira parcela, para a soma bater com o total.
      query = db.from("financeiro_lancamentos").insert(Array.from({ length: times }, (_, i) => ({
        ...base, valor: (split ? share + (i ? 0 : total - share * times) : total) / 100, vencimento: G.addMonths(f.vencimento.value, i),
        pago_em: i ? null : paid, grupo: group, parcela: group && i + 1, parcelas: group && times,
      })));
    }
    const { data, error } = await query.select("id");
    if (error) throw error;
    if (!data.length) return "Não foi possível salvar este lançamento.";
    void refresh(editing ? "Lançamento atualizado." : "Lançamento salvo.");
    return "";
  });
  const entryForm = $("lancamentoForm").elements;
  function syncEntryForm() {
    const expense = entryForm.tipo.value === "despesa";
    G.options(entryForm.categoria, expense ? G.EXPENSES : G.INCOMES);
    $("rotuloPessoa").textContent = expense ? "De quem comprou" : "Cliente";
    $("rotuloPago").textContent = expense ? "Já foi pago" : "Já foi recebido";
    $("campoPagoEm").hidden = !entryForm.pago.checked;
    if (entryForm.pago.checked && !entryForm.pago_em.value) entryForm.pago_em.value = G.today();
    $("campoVezes").hidden = !entryForm.repetir.value;
    $("campoRepetir").hidden = Boolean(editing);
    $("notaRepetir").textContent = entryForm.repetir.value === "parcelar" ? "O valor é dividido entre os meses." : "O valor inteiro se repete a cada mês.";
  }
  $("lancamentoForm").addEventListener("change", syncEntryForm);
  function openEntry(entry = {}) {
    editing = entry.id || null;
    $("lancamentoTitulo").textContent = editing ? "Editar lançamento" : "Novo lançamento";
    const kind = entry.tipo || "despesa";
    G.options(entryForm.categoria, kind === "despesa" ? G.EXPENSES : G.INCOMES);
    entryDialog.open({ vencimento: G.today(), obra_id: workId() || "", vezes: 2, ...entry, tipo: kind, valor: entry.valor ? G.toInput(entry.valor) : "", pago: Boolean(entry.pago_em) });
    syncEntryForm();
    if (entry.categoria) entryForm.categoria.value = entry.categoria;
  }

  /* ---------- Orçamento ---------- */
  function drawBudget() {
    const id = workId(), target = $("orcamentoConteudo");
    $("novoItem").disabled = !works.length;
    if (!works.length) { target.replaceChildren(G.empty("Cadastre uma obra para montar o orçamento dela.")); return; }
    const list = ofWork(items), bought = ofWork(entries).filter((entry) => isExpense(entry) && entry.obra_id);
    const planned = sum(list, itemTotal), spent = spentIn(bought), owed = owedIn(bought), left = planned - spent - owed;
    const chart = el("div");
    drawBudgetChart(chart);
    const byAmount = [...bought].sort((a, b) => (b.pago_em || b.vencimento).localeCompare(a.pago_em || a.vencimento));
    target.replaceChildren(
      el("div", { class: "g-numeros" },
        G.tile("Previsto", money(planned), `${list.length} ${list.length === 1 ? "item" : "itens"} no orçamento`),
        G.tile("Já gasto", money(spent), planned ? `${Math.round((spent / planned) * 100)}% do previsto` : ""),
        G.tile("Falta pagar", money(owed), "Compras em aberto"),
        G.tile(left < 0 ? "Passou do previsto" : "Ainda pode gastar", money(Math.abs(left)), "", left < 0 ? "is-ruim" : "")),
      el("section", { class: "card g-cartao" }, el("h2", id ? "Previsto e gasto por categoria" : "Previsto e gasto por obra"), chart),
      el("section", { class: "card g-cartao" }, el("h2", "Itens do orçamento"),
        list.length ? G.table("Itens do orçamento", ["Item", ...(id ? [] : ["Obra"]), "Quantidade", "Preço unitário", "Valor", "Ações"], list.map((item) => [
          el("div", {}, el("strong", item.descricao), el("small", [item.categoria, item.fornecedor].filter(Boolean).join(" · "))),
          ...(id ? [] : [workName(item.obra_id)]),
          `${Number(item.quantidade).toLocaleString("pt-BR")} ${item.unidade}`, money(cents(item.valor_unitario)), el("strong", money(itemTotal(item))),
          el("div", { class: "g-acoes" },
            G.action("comprar", "Lançar compra", item.descricao, () => openEntry({ descricao: item.descricao, categoria: item.categoria, obra_id: item.obra_id, pessoa: item.fornecedor, valor: itemTotal(item) / 100 })),
            G.action("editar", "Editar", item.descricao, () => openItem(item)),
            G.action("excluir", "Excluir", item.descricao, async () => {
              if (await G.hold(`${item.descricao} sai do orçamento. As compras já lançadas continuam.`, "excluir")) await change(db.from("orcamento_itens").delete().eq("id", item.id), "Item excluído.");
            }, "is-perigo")),
        ])) : G.empty("Nenhum item ainda. Adicione materiais, mão de obra e serviços previstos.")),
      el("section", { class: "card g-cartao" }, el("h2", "O que foi comprado"), el("p", { class: "g-nota", text: "Cada compra, de quem foi e com qual dinheiro foi paga." }),
        byAmount.length ? G.table("Compras da obra", ["Compra", "Comprado de", "Pago com", "Data", "Valor"], byAmount.map((entry) => [
          el("div", {}, el("strong", entry.descricao + part(entry)), el("small", [entry.categoria, id ? "" : workName(entry.obra_id)].filter(Boolean).join(" · "))),
          entry.pessoa || "Não informado", entry.pago_em ? [accountName(entry.conta_id), entry.forma_pagamento].filter(Boolean).join(", ") || "Não informado" : state(entry),
          showDate(entry.pago_em || entry.vencimento), el("strong", money(value(entry)))])) : G.empty("Nenhuma compra lançada para esta obra.")));
  }
  let editingItem = null;
  const itemDialog = G.dialogForm($("itemDialog"), async (form) => {
    const f = form.elements, quantity = G.parseNumber(f.quantidade.value), price = G.parseNumber(f.valor_unitario.value);
    if (!(quantity > 0)) return "Informe uma quantidade maior que zero.";
    if (!(price >= 0)) return "Informe o preço de cada unidade.";
    const row = { empresa_id: company, obra_id: Number(f.obra_id.value), categoria: f.categoria.value, descricao: f.descricao.value.trim(), unidade: f.unidade.value, quantidade: quantity, valor_unitario: price, fornecedor: f.fornecedor.value.trim() || null };
    const { data, error } = await (editingItem ? db.from("orcamento_itens").update(row).eq("id", editingItem) : db.from("orcamento_itens").insert(row)).select("id");
    if (error) throw error;
    if (!data.length) return "Não foi possível salvar este item.";
    void refresh("Orçamento atualizado.");
    return "";
  });
  function openItem(item = {}) {
    editingItem = item.id || null;
    $("itemTitulo").textContent = editingItem ? "Editar item" : "Novo item do orçamento";
    itemDialog.open({ obra_id: workId() || works[0]?.id, categoria: G.EXPENSES[0], unidade: "un", ...item, quantidade: item.quantidade ? Number(item.quantidade).toLocaleString("pt-BR", { maximumFractionDigits: 3 }) : "1", valor_unitario: item.id ? G.toInput(item.valor_unitario) : "" });
  }

  /* ---------- Resultado ---------- */
  function period() {
    const now = G.today(), month = `${now.slice(0, 7)}-01`, choice = $("periodo").value;
    const endOf = (first) => G.iso(new Date(Number(first.slice(0, 4)), Number(first.slice(5, 7)), 0));
    if (choice === "passado") { const first = G.addMonths(month, -1); return [first, endOf(first)]; }
    if (choice === "ano") return [`${now.slice(0, 4)}-01-01`, `${now.slice(0, 4)}-12-31`];
    if (choice === "livre") return [$("de").value || "0000-01-01", $("ate").value || "9999-12-31"];
    return [month, endOf(month)];
  }
  function resultRows() {
    const [from, to] = period(), list = ofWork(entries).filter((entry) => entry.pago_em && entry.pago_em >= from && entry.pago_em <= to);
    const group = (test) => {
      const inside = list.filter(test);
      return { total: sum(inside, value), rows: [...new Set(inside.map((entry) => entry.categoria))].map((name) => [name, sum(inside.filter((entry) => entry.categoria === name), value)]).sort((a, b) => b[1] - a[1]) };
    };
    return { income: group((entry) => !isExpense(entry)), expense: group(isExpense) };
  }
  function drawResult() {
    $("campoDatas").hidden = $("periodo").value !== "livre";
    const { income, expense } = resultRows(), result = income.total - expense.total;
    const line = (name, amount, kind = "") => el("tr", { class: kind }, el("th", { scope: "row", text: name }), el("td", { class: "g-direita", text: money(amount) }));
    $("resultadoConteudo").replaceChildren(
      el("table", { class: "g-resultado" }, el("caption", { class: "g-leitor", text: "Resultado do período" }), el("tbody", {},
        line("Entradas", income.total, "is-grupo"), ...income.rows.map((row) => line(...row)),
        line("Saídas", -expense.total, "is-grupo"), ...expense.rows.map(([name, amount]) => line(name, -amount)),
        line(result < 0 ? "Prejuízo no período" : "Sobrou no período", result, result < 0 ? "is-total is-ruim" : "is-total"))),
      el("p", { class: "g-nota", text: "Conta só o que já foi pago ou recebido no período. Serve para acompanhar a empresa e não substitui o contador." }));
  }

  /* ---------- Contas ---------- */
  const accountBalance = (id) => cents(accounts.find((account) => account.id === id)?.saldo_inicial)
    + sum(entries.filter((entry) => entry.pago_em && entry.conta_id === id), (entry) => isExpense(entry) ? -value(entry) : value(entry));
  function drawAccounts() {
    const loose = entries.filter((entry) => entry.pago_em && !entry.conta_id);
    $("contasLista").replaceChildren(accounts.length ? G.table("Contas da empresa", ["Conta", "Saldo inicial", "Saldo atual", "Ações"], accounts.map((account) => [
      el("strong", account.nome), money(cents(account.saldo_inicial)), el("strong", { class: accountBalance(account.id) < 0 ? "g-saida" : "", text: money(accountBalance(account.id)) }),
      el("div", { class: "g-acoes" }, G.action("editar", "Editar", account.nome, () => openAccount(account)),
        access.manager && G.action("excluir", "Excluir", account.nome, async () => {
          if (await G.hold(`A conta ${account.nome} será excluída.`, "excluir")) await change(db.from("financeiro_contas").delete().eq("id", account.id), "Conta excluída.");
        }, "is-perigo"))])) : G.empty("Cadastre o caixa, o banco ou o cartão para saber com qual dinheiro cada compra foi paga."));
    if (loose.length) $("contasLista").append(el("p", { class: "g-nota", text: `${loose.length} ${loose.length === 1 ? "lançamento pago está" : "lançamentos pagos estão"} sem conta. ${loose.length === 1 ? "Ele entra" : "Eles entram"} no saldo geral, mas não no saldo de cada conta.` }));
  }
  let editingAccount = null;
  const accountDialog = G.dialogForm($("contaDialog"), async (form) => {
    const balance = G.parseNumber(form.elements.saldo_inicial.value || "0");
    if (Number.isNaN(balance)) return "Informe o saldo, por exemplo 1.500,00.";
    const row = { empresa_id: company, nome: form.elements.nome.value.trim(), saldo_inicial: balance };
    const { data, error } = await (editingAccount ? db.from("financeiro_contas").update(row).eq("id", editingAccount) : db.from("financeiro_contas").insert(row)).select("id");
    if (error) throw error;
    if (!data.length) return "Não foi possível salvar esta conta.";
    void refresh("Conta salva.");
    return "";
  });
  function openAccount(account = {}) {
    editingAccount = account.id || null;
    $("contaTitulo").textContent = editingAccount ? "Editar conta" : "Nova conta";
    accountDialog.open({ nome: account.nome, saldo_inicial: G.toInput(account.saldo_inicial) });
  }

  function draw() { drawOverview(); drawEntries(); drawBudget(); drawResult(); drawAccounts(); }

  G.options($("itemForm").elements.categoria, G.EXPENSES);
  G.options($("itemForm").elements.unidade, G.UNITS);
  G.options(entryForm.forma_pagamento, PAYMENTS, "Não informar");
  const showTab = G.tabs($("abas"));
  for (const id of ["filtroTipo", "filtroSituacao", "filtroMes"]) $(id).addEventListener("change", drawEntries);
  $("filtroTexto").addEventListener("input", drawEntries);
  for (const id of ["periodo", "de", "ate"]) $(id).addEventListener("change", drawResult);
  $("filtroObra").addEventListener("change", draw);
  $("novoLancamento").addEventListener("click", () => openEntry());
  $("novoItem").addEventListener("click", () => openItem());
  $("novaConta").addEventListener("click", () => openAccount());
  $("baixarLancamentos").addEventListener("click", exportEntries);
  $("baixarResultado").addEventListener("click", () => {
    const { income, expense } = resultRows();
    G.downloadCsv(`resultado-${G.today()}.csv`, [["Grupo", "Categoria", "Valor"], ...income.rows.map(([name, amount]) => ["Entradas", name, G.toInput(amount / 100)]), ...expense.rows.map(([name, amount]) => ["Saídas", name, G.toInput(-amount / 100)]), ["Resultado", "", G.toInput((income.total - expense.total) / 100)]]);
  });

  try {
    await load();
    // A tela de fornecedores manda para cá depois de guardar um preço no orçamento.
    const params = new URLSearchParams(location.search), wanted = params.get("obra");
    if (works.some((work) => String(work.id) === wanted)) { $("filtroObra").value = wanted; draw(); }
    if (params.get("aba") === "orcamento") showTab("abaOrcamento");
    $("telas").hidden = false;
  } catch (error) { $("conteudo").replaceChildren(G.empty(G.explain(error, "Não foi possível carregar o financeiro. Atualize a página."))); }
})();
