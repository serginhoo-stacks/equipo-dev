/* Checklists da empresa: modelos prontos, responsável, prazo e quem marcou cada item. */
(async () => {
  "use strict";
  const G = window.Gestao, { $, el } = G, db = window.banco;
  const access = await G.start();
  if (!access) return;
  const company = access.company;
  const MODELS = {
    "Começar a obra": ["Alvará e licenças na obra", "ART ou RRT registrada", "Projetos impressos e atualizados", "Placa da obra instalada", "Tapume e sinalização", "Água e energia ligadas", "Banheiro e local para refeições", "Local para guardar o material"],
    "Segurança do dia": ["Todos com capacete e botina", "Cinto de segurança no trabalho em altura", "Andaimes firmes e com guarda-corpo", "Aberturas e poços protegidos", "Fios sem emendas expostas", "Extintor no lugar e dentro da validade", "Passagens livres e limpas", "Kit de primeiros socorros completo"],
    "Antes de concretar": ["Fôrmas alinhadas, limpas e molhadas", "Escoramento conferido", "Ferragem conforme o projeto", "Espaçadores colocados", "Tubulações e caixas no lugar", "Traço ou pedido do concreto conferido", "Vibrador funcionando", "Liberação do engenheiro"],
    "Instalação elétrica": ["Pontos conforme o projeto", "Eletrodutos sem amassados", "Cores dos fios corretas", "Quadro com identificação dos circuitos", "Disjuntores conforme o projeto", "Aterramento feito", "Tomadas e interruptores testados"],
    "Instalação de água e esgoto": ["Pontos conforme o projeto", "Teste de pressão sem vazamento", "Caimento do esgoto conferido", "Ralos com água escoando", "Registros funcionando", "Caixa d'água limpa e tampada"],
    "Entrega da obra": ["Pintura sem falhas", "Pisos sem peças soltas ou trincadas", "Portas e janelas abrindo bem", "Torneiras, chuveiros e descargas testados", "Tomadas e luzes testadas", "Limpeza final feita", "Entulho retirado", "Chaves e manuais entregues ao cliente"],
  };
  let lists = [], works = [], team = [], open = new Set(), me = "";
  const workName = (id) => works.find((work) => String(work.id) === String(id))?.nome || "";
  const personName = (id) => team.find((person) => person.id === id)?.nome || "Membro da equipe";
  const late = (item) => !item.feito && item.prazo && item.prazo < G.today();

  async function load() {
    const [rows, items, projects, members, user] = await Promise.all([
      G.readAll(() => db.from("checklists").select("*").eq("empresa_id", company).order("id", { ascending: false })),
      G.readAll(() => db.from("checklist_itens").select("*,checklists!inner(empresa_id)").eq("checklists.empresa_id", company).order("ordem").order("id")),
      G.readAll(() => db.from("obras").select("id,nome").eq("empresa_id", company).order("id")),
      db.from("membros_empresa").select("usuario_id,cargo").eq("empresa_id", company).eq("ativo", true),
      db.auth.getUser(),
    ]);
    if (members.error) throw members.error;
    const ids = members.data.filter((item) => item.cargo !== "contratante").map((item) => item.usuario_id);
    const profiles = await db.from("perfis").select("id,nome").in("id", ids);
    team = ids.map((id) => ({ id, nome: profiles.data?.find((person) => person.id === id)?.nome || "Membro da equipe" })).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
    me = user.data.user.id;
    works = projects;
    lists = rows.map((list) => ({ ...list, itens: items.filter((item) => item.checklist_id === list.id) }));
    const options = works.map((work) => [String(work.id), work.nome]);
    G.options($("filtroObra"), options, "Todas as obras");
    G.options($("novaForm").elements.obra_id, options, "Nenhuma obra");
    G.options($("itemForm").elements.responsavel_id, team.map((person) => [person.id, person.nome]), "Ninguém definido");
    draw();
  }
  async function change(query, text, after) {
    try {
      const { data, error } = await query.select("id");
      if (error) throw error;
      if (!data.length) { G.notice("Só quem criou, o dono, o gerente ou o supervisor podem fazer isso.", true); return; }
      await load();
      after?.();
      if (text) G.notice(text);
    } catch (error) { G.notice(G.explain(error, "Não foi possível concluir. Tente de novo."), true); draw(); }
  }

  function itemRow(item) {
    const box = el("input", { type: "checkbox" });
    box.checked = item.feito;
    box.addEventListener("change", async () => {
      box.disabled = true;
      const { data, error } = await db.from("checklist_itens").update({ feito: box.checked }).eq("id", item.id).select("*");
      if (error || !data.length) { box.checked = item.feito; box.disabled = false; G.notice(G.explain(error, "Não foi possível marcar. Tente de novo."), true); return; }
      Object.assign(item, data[0]);
      draw(item.id);
    });
    const details = [item.responsavel_id && `Com ${personName(item.responsavel_id)}`, item.prazo && !item.feito && `${late(item) ? "Atrasado desde" : "Até"} ${G.showDate(item.prazo)}`,
      item.feito && `Feito por ${item.feito_por} em ${new Date(item.feito_em).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}`].filter(Boolean).join(" · ");
    box.id = `item-${item.id}`;
    return el("li", { class: item.feito ? "is-feito" : undefined },
      el("label", { for: box.id }, box, el("span", {}, el("b", item.texto), details && el("small", { class: late(item) ? "g-saida" : undefined, text: details }))),
      el("div", { class: "g-acoes" },
        G.action("editar", "Editar", item.texto, () => openItem(item)),
        G.action("excluir", "Excluir", item.texto, async () => {
          if (await G.hold(`O item "${item.texto}" sai da lista.`, "excluir")) await change(db.from("checklist_itens").delete().eq("id", item.id), "Item excluído.");
        }, "is-perigo")));
  }

  function card(list) {
    const done = list.itens.filter((item) => item.feito).length, total = list.itens.length, wait = list.itens.filter(late).length;
    const body = el("details", { class: "l-lista" });
    body.open = open.has(list.id);
    body.addEventListener("toggle", () => { if (body.open) open.add(list.id); else open.delete(list.id); });
    const add = el("form", { class: "l-novo" }, el("input", { name: "texto", maxlength: "300", required: true, "aria-label": `Novo item em ${list.titulo}`, placeholder: "Novo item" }), el("button", { class: "g-botao", type: "submit", text: "Adicionar" }));
    add.addEventListener("submit", (event) => {
      event.preventDefault();
      const text = add.elements.texto.value.trim();
      if (!text) return;
      add.querySelector("button").disabled = true;
      void change(db.from("checklist_itens").insert({ checklist_id: list.id, texto: text, ordem: Math.max(0, ...list.itens.map((item) => item.ordem)) + 1 }), "", () => document.querySelector(`[data-lista="${list.id}"] .l-novo input`)?.focus());
    });
    const canRemove = access.manager || list.autor_id === me;
    body.append(
      el("summary", {},
        el("span", { class: "l-titulo" }, el("strong", list.titulo), el("small", [workName(list.obra_id) || "Sem obra", `criado em ${new Date(list.criado_em).toLocaleDateString("pt-BR")}`].join(" · "))),
        el("span", { class: `g-selo ${total && done === total ? "is-bom" : wait ? "is-ruim" : ""}`, text: total && done === total ? "Pronto" : wait ? `${done} de ${total}, ${wait} ${wait === 1 ? "atrasado" : "atrasados"}` : `${done} de ${total}` }),
        el("span", { class: "l-barra", "aria-hidden": "true" }, el("i", { style: `width:${total ? done / total * 100 : 0}%` }))),
      total ? el("ul", { class: "l-itens" }, ...list.itens.map(itemRow)) : G.empty("Esta lista ainda não tem itens."),
      add,
      el("div", { class: "l-rodape" },
        G.action("historico", "Repetir esta lista", list.titulo, () => repeat(list), "g-acao--texto"),
        canRemove && G.action("excluir", "Excluir lista", list.titulo, async () => {
          if (await G.hold(`A lista "${list.titulo}" e todos os itens. Não dá para desfazer.`, "excluir")) await change(db.from("checklists").delete().eq("id", list.id), "Lista excluída.");
        }, "is-perigo g-acao--texto")));
    return el("section", { class: "card g-cartao l-cartao", "data-lista": list.id }, body);
  }

  function draw(focus) {
    const search = $("busca").value.trim().toLocaleLowerCase("pt-BR"), work = $("filtroObra").value, state = $("filtroSituacao").value;
    const finished = (list) => list.itens.length > 0 && list.itens.every((item) => item.feito);
    const shown = lists.filter((list) => (!work || String(list.obra_id) === work)
      && (!state || (state === "pronto" ? finished(list) : state === "atrasado" ? list.itens.some(late) : state === "meu" ? list.itens.some((item) => item.responsavel_id === me && !item.feito) : !finished(list)))
      && (!search || [list.titulo, ...list.itens.map((item) => item.texto)].some((text) => text.toLocaleLowerCase("pt-BR").includes(search))));
    const items = lists.flatMap((list) => list.itens);
    $("numeros").replaceChildren(
      G.tile("Listas abertas", String(lists.filter((list) => !finished(list)).length)),
      G.tile("Itens para fazer", String(items.filter((item) => !item.feito).length)),
      G.tile("Itens atrasados", String(items.filter(late).length), "", items.some(late) ? "is-ruim" : ""),
      G.tile("Com você", String(items.filter((item) => item.responsavel_id === me && !item.feito).length)));
    $("listas").replaceChildren(...(shown.length ? shown.map(card) : [G.empty(lists.length ? "Nenhuma lista com este filtro." : "Nenhum checklist ainda. Crie o primeiro, do zero ou com um modelo pronto.")]));
    if (focus) document.getElementById(`item-${focus}`)?.focus();
  }

  async function create(values, texts) {
    const { data, error } = await db.from("checklists").insert({ empresa_id: company, autor_id: me, ...values }).select("id").single();
    if (error) throw error;
    if (texts.length) {
      const saved = await db.from("checklist_itens").insert(texts.map((texto, index) => ({ checklist_id: data.id, texto, ordem: index + 1 })));
      if (saved.error) throw saved.error;
    }
    open.add(data.id);
    await load();
  }
  async function repeat(list) {
    try { await create({ titulo: list.titulo, obra_id: list.obra_id }, list.itens.map((item) => item.texto)); G.notice("Lista nova criada, com os mesmos itens para fazer."); }
    catch (error) { G.notice(G.explain(error, "Não foi possível repetir a lista."), true); }
  }
  const creation = G.dialogForm($("novaDialog"), async (form) => {
    const texts = form.elements.itens.value.split("\n").map((line) => line.trim()).filter(Boolean);
    if (texts.length > 200) return "Use até 200 itens por lista.";
    if (texts.some((text) => text.length > 300)) return "Cada item pode ter até 300 letras.";
    await create({ titulo: form.elements.titulo.value.trim(), obra_id: form.elements.obra_id.value ? Number(form.elements.obra_id.value) : null }, texts);
    G.notice("Checklist criado.");
  });
  G.options($("novaForm").elements.modelo, Object.keys(MODELS), "Começar do zero");
  $("novaForm").elements.modelo.addEventListener("change", (event) => {
    const model = event.target.value, fields = $("novaForm").elements;
    if (!model) return;
    fields.titulo.value = model;
    fields.itens.value = MODELS[model].join("\n");
  });
  $("novaLista").addEventListener("click", () => creation.open({ obra_id: $("filtroObra").value }));

  let editing = null;
  const edition = G.dialogForm($("itemDialog"), async (form) => {
    const { data, error } = await db.from("checklist_itens").update({ texto: form.elements.texto.value.trim(), responsavel_id: form.elements.responsavel_id.value || null, prazo: form.elements.prazo.value || null }).eq("id", editing.id).select("id");
    if (error) throw error;
    if (!data.length) return "Este item não existe mais.";
    await load();
    G.notice("Item salvo.");
  });
  function openItem(item) { editing = item; edition.open(item); }

  for (const id of ["busca", "filtroObra", "filtroSituacao"]) $(id).addEventListener("input", () => draw());
  try { await load(); $("telas").hidden = false; }
  catch (error) { $("conteudo").replaceChildren(G.empty(G.explain(error, "Não foi possível carregar. Atualize a página."))); }
})();
