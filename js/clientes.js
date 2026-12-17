/* Clientes (CRM): do primeiro contato até o contrato fechado. */
(async () => {
  "use strict";
  const G = window.Gestao, { $, el, money, cents, sum, showDate } = G, db = window.banco;
  const access = await G.start("O controle de clientes");
  if (!access) return;
  const company = access.company;
  const STAGES = [["novo", "Novo"], ["contato", "Em contato"], ["visita", "Visita"], ["proposta", "Proposta enviada"], ["fechado", "Fechado"], ["perdido", "Não fechou"]];
  const ORIGINS = ["Indicação", "Instagram", "WhatsApp", "Site", "Google", "Cliente antigo", "Placa na obra", "Outro"];
  const CONTACTS = [["ligacao", "Ligação"], ["mensagem", "Mensagem"], ["visita", "Visita"], ["reuniao", "Reunião"], ["proposta", "Proposta"], ["nota", "Anotação"]];
  const isOpen = (client) => !["fechado", "perdido"].includes(client.etapa);
  const value = (client) => cents(client.valor_estimado);
  const isDue = (client) => isOpen(client) && client.proximo_contato && client.proximo_contato <= G.today();
  let clients = [], editing = null, viewing = null, author = "";

  async function load() {
    const [list, works] = await Promise.all([
      G.readAll(() => db.from("clientes").select("*").eq("empresa_id", company).order("id")),
      G.readAll(() => db.from("obras").select("id,nome").eq("empresa_id", company).order("id")),
    ]);
    clients = list;
    G.options($("clienteForm").elements.obra_id, works.map((work) => [String(work.id), work.nome]), "Nenhuma ainda");
    draw();
  }
  async function refresh(text) {
    try { await load(); G.notice(text); }
    catch (error) { G.notice(G.explain(error, `${text} Atualize a página para ver.`), true); }
  }
  async function change(query, text) {
    try {
      const { data, error } = await query.select("id");
      if (error) throw error;
      if (!data.length) { G.notice("Seu cargo não permite fazer isso.", true); return; }
      await refresh(text);
    } catch (error) { G.notice(G.explain(error, "Não foi possível concluir. Tente de novo."), true); draw(); }
  }

  function card(client) {
    const chat = G.whatsapp(client.telefone);
    const stage = el("select", { "aria-label": `Etapa de ${client.nome}` });
    G.options(stage, STAGES);
    stage.value = client.etapa;
    stage.addEventListener("change", () => change(db.from("clientes").update({ etapa: stage.value }).eq("id", client.id), `${client.nome}: ${STAGES.find(([id]) => id === stage.value)[1]}.`));
    return el("li", { class: "g-cliente" },
      el("h3", client.nome),
      (client.servico || client.valor_estimado) && el("p", [client.servico, client.valor_estimado ? money(value(client)) : ""].filter(Boolean).join(" · ")),
      client.responsavel && el("p", `Com ${client.responsavel}`),
      client.proximo_contato && isOpen(client) && el("p", {}, el("span", { class: `g-selo ${isDue(client) ? "is-ruim" : ""}`, text: `${isDue(client) ? "Falar agora" : "Falar em"} ${showDate(client.proximo_contato)}` })),
      stage,
      el("div", { class: "g-acoes" },
        G.action("historico", "Histórico", client.nome, () => openHistory(client)),
        G.action("editar", "Editar", client.nome, () => openClient(client)),
        chat && G.linkAction("telefone", "WhatsApp", client.nome, chat),
        access.manager && G.action("excluir", "Excluir", client.nome, async () => {
          if (await G.hold(`${client.nome} e todo o histórico de contatos. Não dá para desfazer.`, "excluir")) await change(db.from("clientes").delete().eq("id", client.id), "Cliente excluído.");
        }, "is-perigo")));
  }

  function draw() {
    const open = clients.filter(isOpen), due = clients.filter(isDue), won = clients.filter((client) => client.etapa === "fechado"), lost = clients.filter((client) => client.etapa === "perdido");
    $("numeros").replaceChildren(
      G.tile("Em negociação", money(sum(open, value)), `${open.length} ${open.length === 1 ? "cliente" : "clientes"}`),
      G.tile("Para falar hoje", String(due.length), due.length ? "Contatos no dia ou atrasados" : "Nenhum contato atrasado", due.length ? "is-ruim" : ""),
      G.tile("Fechados", money(sum(won, value)), `${won.length} ${won.length === 1 ? "contrato" : "contratos"}`),
      G.tile("De cada 100, fecham", won.length + lost.length ? String(Math.round((won.length / (won.length + lost.length)) * 100)) : "Sem dados", "Entre os que já decidiram"));
    const text = $("busca").value.trim().toLowerCase(), onlyDue = $("soHoje").checked;
    const list = clients.filter((client) => (!onlyDue || isDue(client)) && (!text || [client.nome, client.servico, client.telefone, client.email, client.responsavel].join(" ").toLowerCase().includes(text)))
      .sort((a, b) => (a.proximo_contato || "9999").localeCompare(b.proximo_contato || "9999") || b.id - a.id);
    if (!clients.length) { $("etapas").replaceChildren(G.empty("Nenhum cliente ainda. Comece pelo botão Novo cliente.")); return; }
    $("etapas").replaceChildren(...STAGES.map(([id, name]) => {
      const inside = list.filter((client) => client.etapa === id);
      return el("section", { class: "g-etapa", "aria-label": name }, el("h2", {}, name, el("span", String(inside.length))), el("p", money(sum(inside, value))),
        inside.length ? el("ul", {}, ...inside.map(card)) : el("p", "Ninguém nesta etapa."));
    }));
  }

  const clientDialog = G.dialogForm($("clienteDialog"), async (form) => {
    const f = form.elements, amount = f.valor_estimado.value.trim() ? G.parseNumber(f.valor_estimado.value) : null;
    if (amount !== null && !(amount >= 0)) return "Confira o valor, por exemplo 15.000,00.";
    const text = (name) => f[name].value.trim() || null;
    const row = { empresa_id: company, nome: f.nome.value.trim(), telefone: text("telefone"), email: text("email"), origem: text("origem"), servico: text("servico"), etapa: f.etapa.value, valor_estimado: amount, responsavel: text("responsavel"), obra_id: Number(f.obra_id.value) || null, proximo_contato: f.proximo_contato.value || null, observacao: text("observacao") };
    const { data, error } = await (editing ? db.from("clientes").update(row).eq("id", editing) : db.from("clientes").insert(row)).select("id");
    if (error) throw error;
    if (!data.length) return "Não foi possível salvar este cliente.";
    void refresh(editing ? "Cliente atualizado." : "Cliente salvo.");
    return "";
  });
  function openClient(client = {}) {
    editing = client.id || null;
    $("clienteTitulo").textContent = editing ? "Editar cliente" : "Novo cliente";
    clientDialog.open({ etapa: "novo", responsavel: author, ...client, valor_estimado: client.valor_estimado ? G.toInput(client.valor_estimado) : "" });
  }

  async function readHistory() {
    const id = viewing.id;
    const { data, error } = await db.from("clientes_historico").select("*").eq("cliente_id", id).order("criado_em", { ascending: false }).limit(100);
    if (viewing?.id !== id) return;
    if (error) { $("historicoLista").replaceChildren(el("li", G.explain(error, "Não foi possível ler o histórico."))); return; }
    $("historicoLista").replaceChildren(...(data.length ? data.map((item) => el("li", {},
      el("small", [CONTACTS.find(([key]) => key === item.tipo)?.[1], new Date(item.criado_em).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }), item.autor].filter(Boolean).join(" · ")), el("p", item.texto))) : [el("li", "Nenhum contato registrado.")]));
  }
  const historyDialog = G.dialogForm($("historicoDialog"), async (form) => {
    const f = form.elements;
    const { error } = await db.from("clientes_historico").insert({ empresa_id: company, cliente_id: viewing.id, tipo: f.tipo.value, texto: f.texto.value.trim(), autor: author || null }).select("id");
    if (error) throw error;
    // Limpa antes de mudar a data: se ela falhar, o mesmo texto não é gravado duas vezes.
    f.texto.value = "";
    const next = f.proximo_contato.value || null;
    if (next !== (viewing.proximo_contato || null)) {
      const { error: failed } = await db.from("clientes").update({ proximo_contato: next }).eq("id", viewing.id).select("id");
      if (failed) { G.notice("O contato foi registrado, mas a data do próximo contato não mudou.", true); return ""; }
    }
    void refresh("Contato registrado.");
    return "";
  });
  function openHistory(client) {
    viewing = client;
    $("historicoTitulo").textContent = client.nome;
    $("historicoDados").textContent = [client.telefone, client.email, client.origem && `Veio por ${client.origem}`, client.observacao].filter(Boolean).join(" · ");
    $("historicoLista").replaceChildren(el("li", "Abrindo o histórico…"));
    historyDialog.open({ proximo_contato: client.proximo_contato });
    void readHistory();
  }

  const form = $("clienteForm").elements;
  G.options(form.etapa, STAGES);
  G.options(form.origem, ORIGINS, "Não informar");
  G.options($("historicoForm").elements.tipo, CONTACTS);
  $("novoCliente").addEventListener("click", () => openClient());
  $("busca").addEventListener("input", draw);
  $("soHoje").addEventListener("change", draw);
  try {
    const [, profile] = await Promise.all([load(), db.rpc("perfil_obter_meu")]);
    author = [].concat(profile.data || [])[0]?.nome || "";
    $("telas").hidden = false;
  } catch (error) { $("conteudo").replaceChildren(G.empty(G.explain(error, "Não foi possível carregar os clientes. Atualize a página."))); }
})();
