/* Engenheiros: registro no CREA, pedidos de autorização e assinatura feita à mão. */
(async () => {
  "use strict";
  const G = window.Gestao, { $, el } = G, db = window.banco;
  const access = await G.start();
  const company = access.company;
  const { data: session } = await db.auth.getUser();
  const me = session?.user?.id;
  const TYPES = [["liberacao", "Liberação de serviço"], ["laudo", "Laudo"], ["parecer", "Parecer técnico"], ["recebimento", "Recebimento de serviço"], ["paralisacao", "Paralisação de serviço"], ["outro", "Outro documento"]];
  const STATES = { aguardando: ["Aguardando assinatura", ""], assinado: ["Assinado", "is-bom"], recusado: ["Recusado", "is-ruim"], cancelado: ["Cancelado", ""] };
  const CHECKS = { pendente: ["A conferir", ""], conferido: ["Conferido", "is-bom"], bloqueado: ["Bloqueado", "is-ruim"] };
  const LIST = "id,obra_id,obra_nome,tipo,titulo,solicitante_id,solicitante_nome,engenheiro_id,engenheiro_nome,engenheiro_registro,situacao,decidido_em,criado_em";
  const typeName = (id) => TYPES.find(([key]) => key === id)?.[1] || "Documento";
  const badge = ([text, tone]) => el("span", { class: `g-selo ${tone}`.trim(), text });
  const when = (value) => new Date(value).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
  // As mensagens P0001 são escritas no banco para a pessoa ler.
  const say = (error, fallback) => error?.code === "P0001" ? error.message : G.explain(error, fallback);
  let documents = [], records = [], inspections = [], opened = null, checking = null;

  async function call(name, args) {
    const { data, error } = await db.rpc(name, args);
    if (error) throw error;
    return data;
  }
  async function load() {
    const [docs, people, works] = await Promise.all([
      G.readAll(() => db.from("documentos_tecnicos").select(LIST).eq("empresa_id", company).order("id", { ascending: false })),
      G.readAll(() => db.from("registros_profissionais").select("*").eq("empresa_id", company).order("id")),
      G.readAll(() => db.from("obras").select("id,nome").eq("empresa_id", company).order("id")),
    ]);
    documents = docs;
    records = people;
    G.options($("pedidoForm").elements.obra_id, works.map((work) => [String(work.id), work.nome]), "Nenhuma obra");
    G.options($("filtroObra"), works.map((work) => [String(work.id), work.nome]), "Todas as obras");
    draw();
  }
  async function refresh(text) {
    try { await load(); G.notice(text); } catch (error) { G.notice(G.explain(error, `${text} Atualize a página para ver.`), true); }
  }

  function draw() {
    const waiting = documents.filter((item) => item.situacao === "aguardando");
    const mine = waiting.filter((item) => item.engenheiro_id === me);
    const toCheck = records.filter((item) => item.situacao === "pendente");
    $("numeros").replaceChildren(
      G.tile("Para você assinar", String(mine.length), mine.length ? "Esperando por você" : "Nada pendente", mine.length ? "is-ruim" : ""),
      G.tile("Aguardando assinatura", String(waiting.length), "Em toda a empresa"),
      G.tile("Assinados", String(documents.filter((item) => item.situacao === "assinado").length), "Não podem ser alterados"),
      G.tile("Registros a conferir", String(toCheck.length), toCheck.length ? "O dono ou um gerente confere" : "Todos conferidos"));
    drawDocuments();
    drawRecords();
  }
  function drawDocuments() {
    const text = $("filtroTexto").value.trim().toLowerCase(), state = $("filtroSituacao").value, work = $("filtroObra").value;
    const list = documents.filter((item) => (!state || (state === "meus" ? item.situacao === "aguardando" && item.engenheiro_id === me : item.situacao === state))
      && (!work || String(item.obra_id) === work)
      && (!text || [item.titulo, item.engenheiro_nome, item.obra_nome, item.solicitante_nome].join(" ").toLowerCase().includes(text)));
    $("documentosLista").replaceChildren(list.length ? G.table("Documentos", ["Documento", "Obra", "Engenheiro", "Pedido em", "Situação", "Ações"], list.map((item) => [
      el("div", {}, el("strong", item.titulo), el("small", `${typeName(item.tipo)} · pedido por ${item.solicitante_nome}`)),
      item.obra_nome || "Sem obra",
      el("div", {}, item.engenheiro_nome, el("small", item.engenheiro_registro)),
      new Date(item.criado_em).toLocaleDateString("pt-BR"),
      badge(STATES[item.situacao]),
      el("div", { class: "g-acoes" }, el("button", { type: "button", class: `g-botao ${item.situacao === "aguardando" && item.engenheiro_id === me ? "g-botao--forte" : ""}`.trim(), text: item.situacao === "aguardando" && item.engenheiro_id === me ? "Ler e assinar" : "Abrir", "aria-label": `Abrir ${item.titulo}`, click: () => openDocument(item.id) })),
    ])) : G.empty(documents.length ? "Nenhum documento com esses filtros." : "Nenhum documento ainda. Use Pedir autorização para enviar o primeiro."));
  }
  function drawRecords() {
    const own = records.find((item) => item.usuario_id === me);
    $("meuRegistro").replaceChildren(
      el("p", { class: "g-nota", text: own
        ? { pendente: "Seu registro foi enviado. O dono ou um gerente precisa conferir antes de você assinar.", conferido: "Seu registro está conferido. Você pode assinar documentos desta empresa.", bloqueado: "Seu registro está bloqueado. Fale com o dono ou um gerente da empresa." }[own.situacao]
        : "Você é engenheiro ou arquiteto? Cadastre o seu registro para receber e assinar documentos desta empresa." }),
      own ? el("p", {}, el("strong", own.nome), el("br"), `${own.titulo}, ${own.conselho}-${own.uf} ${own.numero} `, badge(CHECKS[own.situacao])) : "");
    $("editarRegistro").textContent = own ? "Alterar meu registro" : "Cadastrar meu CREA";
    $("registrosLista").replaceChildren(records.length ? G.table("Profissionais", ["Profissional", "Registro", "Situação", "Conferido por", "Ações"], records.map((item) => [
      el("div", {}, el("strong", item.nome), el("small", item.titulo)),
      `${item.conselho}-${item.uf} ${item.numero}`,
      badge(CHECKS[item.situacao]),
      item.conferido_em ? el("div", {}, item.conferido_por_nome || "Administração", el("small", when(item.conferido_em))) : "Ninguém ainda",
      access.admin ? el("div", { class: "g-acoes" },
        item.situacao !== "conferido" && el("button", { type: "button", class: "g-botao", text: "Conferir", "aria-label": `Conferir ${item.nome}`, click: () => openCheck(item) }),
        item.situacao !== "bloqueado" && el("button", { type: "button", class: "g-botao", text: "Bloquear", "aria-label": `Bloquear ${item.nome}`, click: async () => {
          if (!await G.hold(`${item.nome} não poderá mais assinar documentos.`, "bloquear")) return;
          try { await call("conferir_registro", { p_id: item.id, p_situacao: "bloqueado", p_numero: item.numero }); await refresh("Registro bloqueado."); }
          catch (error) { G.notice(say(error, "Não foi possível bloquear. Tente de novo."), true); }
        } })) : "Dono ou gerente",
    ])) : G.empty("Nenhum engenheiro cadastrado. Cada profissional cadastra o próprio registro com a conta dele."));
    const ready = records.filter((item) => item.situacao === "conferido");
    G.options($("pedidoForm").elements.engenheiro_id, ready.map((item) => [item.usuario_id, `${item.nome} (${item.conselho}-${item.uf} ${item.numero})`]));
  }

  /* ---------- Registro do profissional ---------- */
  const recordDialog = G.dialogForm($("registroDialog"), async (form) => {
    const f = form.elements, number = f.numero.value.trim().toUpperCase().replace(/\s+/g, "");
    if (!/^[0-9A-Z./-]{4,20}$/.test(number) || !/\d{3}/.test(number)) return "Confira o número do registro.";
    if (f.nome.value.trim().split(/\s+/).length < 2) return "Escreva o nome completo, como está no registro.";
    await call("salvar_meu_registro", { p_empresa_id: company, p_nome: f.nome.value.trim().replace(/\s+/g, " "), p_conselho: f.conselho.value, p_numero: number, p_uf: f.uf.value, p_titulo: f.titulo.value.trim() });
    void refresh("Registro salvo. Agora o dono ou um gerente precisa conferir.");
    return "";
  });
  const checkDialog = G.dialogForm($("conferirDialog"), async () => {
    try { await call("conferir_registro", { p_id: checking.id, p_situacao: "conferido", p_numero: checking.numero }); }
    catch (error) { if (error.code === "40001") return "O profissional mudou o registro agora. Feche e confira de novo."; throw error; }
    void refresh(`${checking.nome} já pode assinar documentos.`);
    return "";
  });
  function openCheck(item) {
    checking = item;
    $("conferirDados").replaceChildren(el("strong", item.nome), el("br"), `${item.titulo}, ${item.conselho}-${item.uf} ${item.numero}`);
    $("conferirAjuda").textContent = item.conselho === "CREA"
      ? `Procure o nome e o número na consulta de profissionais do site do CREA de ${item.uf}. Veja se o registro está ativo.`
      : "Procure o nome e o número na consulta de profissionais do site do CAU. Veja se o registro está ativo.";
    checkDialog.open();
  }

  /* ---------- Pedido de autorização ---------- */
  const request = $("pedidoForm").elements;
  const requestDialog = G.dialogForm($("pedidoDialog"), async () => {
    const id = await call("pedir_documento", { p_empresa_id: company, p_obra_id: Number(request.obra_id.value) || null, p_engenheiro_id: request.engenheiro_id.value, p_tipo: request.tipo.value, p_titulo: request.titulo.value.trim(), p_texto: request.texto.value.trim(), p_art: request.art.value.trim() || null });
    void refresh("Pedido enviado. O engenheiro recebe um aviso.").then(() => { if (id && request.engenheiro_id.value === me) void openDocument(id); });
    return "";
  });
  async function loadInspections() {
    const work = Number(request.obra_id.value);
    $("pedidoInspecao").hidden = true;
    inspections = [];
    if (!work) return;
    const { data, error } = await db.from("inspecoes").select("id,tipo,data_inspecao,responsavel,observacao,status").eq("obra_id", work).order("id", { ascending: false }).limit(100);
    if (error || !data.length || Number(request.obra_id.value) !== work) return;
    inspections = data;
    G.options(request.inspecao, data.map((item) => [String(item.id), `${item.tipo || "Inspeção"} de ${G.showDate(item.data_inspecao)}`]), "Não usar");
    $("pedidoInspecao").hidden = false;
  }
  request.obra_id.addEventListener("change", loadInspections);
  request.inspecao.addEventListener("change", () => {
    const item = inspections.find((row) => String(row.id) === request.inspecao.value);
    if (!item) return;
    request.titulo.value = `${item.tipo || "Inspeção"} de ${G.showDate(item.data_inspecao)}`.slice(0, 160);
    request.texto.value = [`Inspeção número ${item.id}, feita em ${G.showDate(item.data_inspecao)}.`, item.responsavel && `Responsável pela inspeção: ${item.responsavel}.`, `Situação: ${item.status || "Pendente"}.`, item.observacao && `Observações: ${item.observacao}`].filter(Boolean).join("\n").slice(0, 6000);
  });
  $("pedir").addEventListener("click", () => {
    if (!records.some((item) => item.situacao === "conferido")) {
      showTab("abaEngenheiros");
      G.notice("Antes do primeiro pedido, um engenheiro precisa cadastrar o CREA e ter o registro conferido.", true);
      return;
    }
    requestDialog.open({ tipo: "liberacao" });
    void loadInspections();
  });

  /* ---------- Assinatura feita à mão ---------- */
  const canvas = $("assinaturaArea"), pen = canvas.getContext("2d");
  let strokes = [], drawing = null;
  function paint() {
    pen.clearRect(0, 0, canvas.width, canvas.height);
    pen.lineCap = pen.lineJoin = "round";
    pen.lineWidth = 5;
    pen.strokeStyle = pen.fillStyle = "#0b1f4d";
    for (const points of strokes) {
      pen.beginPath();
      pen.moveTo(...points[0]);
      for (let i = 1; i < points.length - 1; i += 1) pen.quadraticCurveTo(...points[i], (points[i][0] + points[i + 1][0]) / 2, (points[i][1] + points[i + 1][1]) / 2);
      pen.lineTo(...points.at(-1));
      pen.stroke();
    }
    $("assinaturaDica").hidden = strokes.length > 0;
  }
  const point = (event) => {
    const box = canvas.getBoundingClientRect();
    return [(event.clientX - box.left) * canvas.width / box.width, (event.clientY - box.top) * canvas.height / box.height];
  };
  canvas.addEventListener("pointerdown", (event) => {
    if (event.button) return;
    event.preventDefault();
    canvas.setPointerCapture(event.pointerId);
    drawing = event.pointerId;
    strokes.push([point(event)]);
    paint();
  });
  canvas.addEventListener("pointermove", (event) => {
    if (drawing !== event.pointerId) return;
    const steps = event.getCoalescedEvents?.() || [];
    for (const step of steps.length ? steps : [event]) strokes.at(-1).push(point(step));
    paint();
  });
  for (const name of ["pointerup", "pointercancel"]) canvas.addEventListener(name, (event) => { if (drawing === event.pointerId) drawing = null; });
  // Um risco curto ou um toque sem querer não vale como assinatura.
  const inkLength = () => strokes.reduce((total, points) => total + points.slice(1).reduce((part, p, i) => part + Math.hypot(p[0] - points[i][0], p[1] - points[i][1]), 0), 0);
  const clearSignature = () => { strokes = []; drawing = null; paint(); };
  $("limparAssinatura").addEventListener("click", clearSignature);

  /* ---------- Documento ---------- */
  function paper(doc) {
    const line = (label, value) => value && el("p", {}, el("strong", `${label}: `), value);
    return el("article", { class: "g-folha" },
      el("header", {}, el("strong", doc.empresa_nome), el("span", typeName(doc.tipo))),
      el("h1", doc.titulo),
      line("Obra", doc.obra_nome), line("ART ou RRT informada", doc.art), line("Pedido por", `${doc.solicitante_nome}, em ${when(doc.criado_em)}`),
      el("div", { class: "g-folha-texto", text: doc.texto }),
      doc.situacao === "recusado" && el("p", {}, el("strong", `Recusado em ${when(doc.decidido_em)}: `), doc.motivo),
      doc.situacao === "cancelado" && el("p", {}, el("strong", `Cancelado em ${when(doc.decidido_em)}.`)),
      el("footer", {},
        doc.assinatura && el("img", { src: doc.assinatura, alt: `Assinatura de ${doc.engenheiro_nome}` }),
        el("div", { class: "g-folha-linha" }, el("strong", doc.engenheiro_nome), el("span", doc.engenheiro_titulo), el("span", doc.engenheiro_registro)),
        doc.situacao === "assinado"
          ? el("p", { class: "g-folha-codigo", text: `Assinado eletronicamente no SmartInspect em ${when(doc.decidido_em)}. Documento ${doc.id}. Código de conferência: ${doc.codigo.match(/.{1,8}/g).join(" ")}` })
          : el("p", { class: "g-folha-codigo", text: "Documento sem assinatura. Ainda não tem validade." })));
  }
  async function openDocument(id) {
    const { data: doc, error } = await db.from("documentos_tecnicos").select("*").eq("id", id).eq("empresa_id", company).maybeSingle();
    if (error || !doc) { G.notice(error ? G.explain(error, "Não foi possível abrir o documento.") : "Documento não encontrado nesta empresa.", true); return; }
    opened = doc;
    const waiting = doc.situacao === "aguardando", canSign = waiting && doc.engenheiro_id === me;
    $("documentoPapel").replaceChildren(paper(doc));
    $("assinar").hidden = !canSign;
    $("cancelarPedido").hidden = !(waiting && (doc.solicitante_id === me || access.admin));
    $("imprimir").hidden = waiting;
    $("documentoIntegro").textContent = "";
    for (const name of ["li", "motivo"]) $(name)[name === "li" ? "checked" : "value"] = name === "li" ? false : "";
    $("recusa").open = false;
    $("documentoErro").textContent = "";
    clearSignature();
    if (!$("documentoDialog").open) $("documentoDialog").showModal();
    $("documentoDialog").scrollTop = 0;
    if (doc.situacao !== "assinado") return;
    const { data: same, error: failed } = await db.rpc("documento_esta_integro", { p_id: doc.id });
    if (opened !== doc || failed) return;
    $("documentoIntegro").textContent = same ? "Conferido: nada mudou desde a assinatura." : "Atenção: este documento está diferente do que foi assinado. Não use e fale com o suporte.";
    $("documentoIntegro").className = `g-nota ${same ? "g-entrada" : "g-saida"}`;
  }
  async function decide(button, args, text) {
    const id = opened.id;
    button.disabled = true;
    $("documentoErro").textContent = "";
    try {
      await call("decidir_documento", { p_id: id, ...args });
      await refresh(text);
      await openDocument(id);
    } catch (error) { $("documentoErro").textContent = say(error, "Não foi possível concluir. Tente de novo."); }
    finally { button.disabled = false; }
  }
  $("confirmarAssinatura").addEventListener("click", (event) => {
    if (inkLength() < canvas.width * 0.35) { $("documentoErro").textContent = "Desenhe a sua assinatura no quadro."; return; }
    if (!$("li").checked) { $("documentoErro").textContent = "Marque que você leu o documento."; $("li").focus(); return; }
    void decide(event.currentTarget, { p_assinatura: canvas.toDataURL("image/png") }, "Documento assinado.");
  });
  $("confirmarRecusa").addEventListener("click", (event) => {
    const reason = $("motivo").value.trim();
    if (reason.length < 3) { $("documentoErro").textContent = "Escreva o motivo da recusa."; $("motivo").focus(); return; }
    void decide(event.currentTarget, { p_motivo: reason }, "Documento recusado.");
  });
  $("cancelarPedido").addEventListener("click", async () => {
    const doc = opened;
    $("documentoDialog").close();
    if (!await G.hold(`O pedido "${doc.titulo}" será cancelado.`, "cancelar")) return;
    try { await call("cancelar_documento", { p_id: doc.id }); await refresh("Pedido cancelado."); }
    catch (error) { G.notice(say(error, "Não foi possível cancelar. Tente de novo."), true); }
  });
  $("fecharDocumento").addEventListener("click", () => $("documentoDialog").close());
  $("imprimir").addEventListener("click", async () => {
    const sheet = paper(opened), before = document.title;
    sheet.id = "impressao";
    document.body.append(sheet);
    await sheet.querySelector("img")?.decode().catch(() => {});
    document.title = `${opened.titulo} - documento ${opened.id}`;
    const open = $("documentoDialog").open;
    $("documentoDialog").close();
    window.print();
    document.title = before;
    sheet.remove();
    if (open) $("documentoDialog").showModal();
  });

  const showTab = G.tabs($("abas"));
  G.options(request.tipo, TYPES);
  G.options($("registroForm").elements.uf, G.STATES, "Escolha");
  $("editarRegistro").addEventListener("click", () => recordDialog.open(records.find((item) => item.usuario_id === me) || { conselho: "CREA" }));
  for (const name of ["filtroSituacao", "filtroObra"]) $(name).addEventListener("change", drawDocuments);
  $("filtroTexto").addEventListener("input", drawDocuments);
  try {
    await load();
    $("telas").hidden = false;
    const asked = new URLSearchParams(window.location.search).get("id");
    if (/^\d+$/.test(asked || "")) await openDocument(Number(asked));
  } catch (error) { $("conteudo").replaceChildren(G.empty(G.explain(error, "Não foi possível carregar. Atualize a página."))); }
})();
