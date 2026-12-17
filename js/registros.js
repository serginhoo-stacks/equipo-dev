/* Registros da obra: o que aconteceu em cada dia, com equipe, clima, ocorrências e fotos. */
(async () => {
  "use strict";
  const G = window.Gestao, F = window.SmartInspectArquivos, { $, el } = G, db = window.banco;
  const access = await G.start();
  if (!access) return;
  const company = access.company, PAGE = 30, MAX_PHOTOS = 20;
  const WEATHER = ["Sol", "Nublado", "Chuva fraca", "Chuva forte", "Sem trabalho por causa da chuva"];
  let records = [], works = [], me = "", editing = null, photos = [], more = false, turn = 0;
  const workName = (id) => works.find((work) => String(work.id) === String(id))?.nome || "Obra";
  const weekday = (value) => { const text = new Date(`${value}T12:00:00`).toLocaleDateString("pt-BR", { weekday: "long" }); return text[0].toUpperCase() + text.slice(1); };

  function query() {
    const work = $("filtroObra").value, from = $("filtroDe").value, to = $("filtroAte").value, search = $("busca").value.trim().replace(/[%_,()\\"]/g, " ").trim();
    let request = db.from("registros_obra").select("*").eq("empresa_id", company).order("data", { ascending: false }).order("id", { ascending: false });
    if (work) request = request.eq("obra_id", work);
    if (from) request = request.gte("data", from);
    if (to) request = request.lte("data", to);
    if (search) request = request.or(`texto.ilike.%${search}%,ocorrencias.ilike.%${search}%`);
    return request;
  }
  async function load(add = false) {
    const mine = ++turn, start = add ? records.length : 0;
    const { data, error } = await query().range(start, start + PAGE);
    if (error) throw error;
    if (mine !== turn) return;
    more = data.length > PAGE;
    records = (add ? records : []).concat(data.slice(0, PAGE));
    draw();
  }
  const reload = (add) => load(add).catch((error) => G.notice(G.explain(error, "Não foi possível carregar os registros."), true));

  function gallery(paths, about) {
    const box = el("div", { class: "r-fotos" }, ...paths.map((path, index) => el("button", { type: "button", "aria-label": `Abrir foto ${index + 1} de ${about}` })));
    F.urls(paths).then((links) => links.forEach((url, index) => {
      const button = box.children[index];
      if (!url) { button.remove(); return; }
      button.append(el("img", { src: url, alt: "", loading: "lazy" }));
      button.addEventListener("click", () => F.view(url, `Foto ${index + 1} de ${about}`));
    })).catch(() => box.replaceChildren(el("p", { class: "g-nota", text: "Não foi possível abrir as fotos agora." })));
    return box;
  }
  function card(record) {
    const about = `${workName(record.obra_id)}, ${G.showDate(record.data)}`, mine = record.autor_id === me;
    return el("li", { class: "card g-cartao r-registro" },
      el("div", { class: "g-cartao-topo" },
        el("div", {}, el("h2", `${weekday(record.data)}, ${G.showDate(record.data)}`), el("p", { class: "g-nota", text: workName(record.obra_id) })),
        (mine || access.admin) && el("div", { class: "g-acoes" },
          mine && G.action("editar", "Editar", about, () => openRecord(record)),
          G.action("excluir", "Excluir", about, async () => {
            if (!await G.hold(`O registro de ${about}, com as fotos. Não dá para desfazer.`, "excluir")) return;
            try {
              const { data, error } = await db.from("registros_obra").delete().eq("id", record.id).select("id");
              if (error) throw error;
              if (!data.length) throw Object.assign(new Error("recusado"), { code: "42501" });
              if (mine && record.fotos.length) await F.remove(record.fotos);
              await load();
              G.notice("Registro excluído.");
            } catch (error) { G.notice(G.explain(error, "Não foi possível excluir."), true); }
          }, "is-perigo"))),
      (record.clima || record.pessoas != null) && el("p", { class: "r-selos" }, record.clima && el("span", { class: "g-selo", text: record.clima }), record.pessoas != null && el("span", { class: "g-selo", text: `${record.pessoas} ${record.pessoas === 1 ? "pessoa" : "pessoas"} na obra` })),
      el("p", { class: "r-texto", text: record.texto }),
      record.ocorrencias && el("div", { class: "r-ocorrencia" }, el("strong", "Ocorrências"), el("p", { class: "r-texto", text: record.ocorrencias })),
      record.fotos.length > 0 && gallery(record.fotos, about),
      el("p", { class: "g-nota", text: `Escrito por ${record.autor_nome} em ${new Date(record.criado_em).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}${record.mudado_em ? `, mudado em ${new Date(record.mudado_em).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}` : ""}.` }));
  }
  function draw() {
    const filtered = ["filtroObra", "filtroDe", "filtroAte", "busca"].some((id) => $(id).value);
    $("lista").replaceChildren(...records.map(card));
    $("vazio").replaceChildren(...(records.length ? [] : [G.empty(works.length ? filtered ? "Nenhum registro com este filtro." : "Nenhum registro ainda. Conte o que foi feito hoje na obra." : "Cadastre uma obra antes de escrever o primeiro registro.")]));
    $("mais").hidden = !more;
    $("imprimir").disabled = !records.length;
    $("novoRegistro").disabled = !works.length;
  }

  /* Fotos do formulário: as que já estavam guardadas e as que ainda vão ser enviadas. */
  function drawPhotos() {
    $("registroFotos").replaceChildren(...photos.map((photo, index) => el("div", {}, el("img", { src: photo.url, alt: `Foto ${index + 1}` }),
      el("button", { type: "button", "aria-label": `Tirar a foto ${index + 1}`, click: () => { photos.splice(index, 1); drawPhotos(); } }, G.icon("excluir")))));
  }
  $("escolherFotos").addEventListener("click", () => $("arquivosFotos").click());
  $("arquivosFotos").addEventListener("change", async (event) => {
    const chosen = [...event.target.files].filter((file) => file.type.startsWith("image/"));
    event.target.value = "";
    if (photos.length + chosen.length > MAX_PHOTOS) $("registroForm").querySelector(".g-erro").textContent = `Cada registro aceita até ${MAX_PHOTOS} fotos.`;
    for (const file of chosen.slice(0, MAX_PHOTOS - photos.length)) {
      const small = await F.shrink(file);
      photos.push({ file: small, url: URL.createObjectURL(small) });
    }
    drawPhotos();
  });
  const dialog = G.dialogForm($("registroDialog"), async (form) => {
    const people = form.elements.pessoas.value.trim();
    if (people && !/^\d{1,4}$/.test(people)) return "Informe quantas pessoas trabalharam, só com números.";
    if (form.elements.data.value > G.today()) return "A data não pode ser depois de hoje.";
    const before = editing?.fotos || [], sent = [];
    try {
      for (const photo of photos) if (photo.file) { photo.path = await F.send(photo.file, company, me, "registros"); sent.push(photo.path); }
      const values = { obra_id: Number(form.elements.obra_id.value), data: form.elements.data.value, clima: form.elements.clima.value || null, pessoas: people ? Number(people) : null,
        texto: form.elements.texto.value.trim(), ocorrencias: form.elements.ocorrencias.value.trim() || null, fotos: photos.map((photo) => photo.path) };
      const { data, error } = await (editing ? db.from("registros_obra").update(values).eq("id", editing.id) : db.from("registros_obra").insert({ empresa_id: company, ...values })).select("id");
      if (error) throw error;
      if (!data.length) throw Object.assign(new Error("recusado"), { code: "42501" });
    } catch (error) {
      if (sent.length) void F.remove(sent);
      if (error.message?.startsWith("O arquivo")) return error.message;
      throw error;
    }
    const left = before.filter((path) => !photos.some((photo) => photo.path === path));
    if (left.length) void F.remove(left);
    await load();
    G.notice("Registro salvo.");
  });
  async function openRecord(record) {
    editing = record || null;
    $("registroTitulo").textContent = record ? "Editar registro" : "Novo registro";
    photos = [];
    if (record?.fotos.length) {
      try { photos = (await F.urls(record.fotos)).map((url, index) => ({ path: record.fotos[index], url })); }
      catch (error) { G.notice(G.explain(error, "Não foi possível abrir as fotos deste registro."), true); return; }
    }
    drawPhotos();
    dialog.open(record || { data: G.today(), obra_id: $("filtroObra").value || String(works.length === 1 ? works[0].id : "") });
  }
  $("novoRegistro").addEventListener("click", () => openRecord());
  $("mais").addEventListener("click", () => reload(true));

  // Imprime todos os registros do filtro, e não só os que já apareceram na tela.
  $("imprimir").addEventListener("click", async () => {
    $("imprimir").disabled = true;
    try {
      const all = (await G.readAll(query)).reverse(), name = document.querySelector("[data-sidebar-company]")?.textContent || "";
      const links = new Map(), paths = all.flatMap((record) => record.fotos);
      for (let from = 0; from < paths.length; from += 100) { const part = paths.slice(from, from + 100); (await F.urls(part)).forEach((url, index) => links.set(part[index], url)); }
      const sheet = el("div", { id: "impressao", class: "g-folha" }, el("header", {}, el("strong", name), el("span", `Impresso em ${G.showDate(G.today())}`)), el("h1", "Registros da obra"),
        ...all.map((record) => el("section", { class: "r-folha" }, el("h2", `${weekday(record.data)}, ${G.showDate(record.data)}: ${workName(record.obra_id)}`),
          el("p", [record.clima && `Clima: ${record.clima}`, record.pessoas != null && `Pessoas na obra: ${record.pessoas}`].filter(Boolean).join(". ")),
          el("p", { class: "r-texto", text: record.texto }), record.ocorrencias && el("p", { class: "r-texto", text: `Ocorrências: ${record.ocorrencias}` }),
          el("div", { class: "r-fotos" }, ...record.fotos.filter((path) => links.get(path)).map((path) => el("img", { src: links.get(path), alt: "" }))),
          el("p", `Escrito por ${record.autor_nome}.`))));
      $("impressao")?.remove();
      document.body.append(sheet);
      await Promise.all([...sheet.querySelectorAll("img")].map((image) => image.decode().catch(() => {})));
      window.print();
    } catch (error) { G.notice(G.explain(error, "Não foi possível preparar a impressão."), true); }
    $("imprimir").disabled = false;
  });
  window.addEventListener("afterprint", () => $("impressao")?.remove());

  let wait = 0;
  for (const id of ["filtroObra", "filtroDe", "filtroAte"]) $(id).addEventListener("change", () => reload());
  $("busca").addEventListener("input", () => { clearTimeout(wait); wait = setTimeout(reload, 350); });
  G.options($("registroForm").elements.clima, WEATHER, "Não informado");
  $("registroForm").elements.data.max = G.today();
  try {
    const [projects, user] = await Promise.all([G.readAll(() => db.from("obras").select("id,nome").eq("empresa_id", company).order("id")), db.auth.getUser()]);
    works = projects;
    me = user.data.user.id;
    G.options($("filtroObra"), works.map((work) => [String(work.id), work.nome]), "Todas as obras");
    G.options($("registroForm").elements.obra_id, works.map((work) => [String(work.id), work.nome]), "Escolha a obra");
    await load();
    $("telas").hidden = false;
  } catch (error) { $("conteudo").replaceChildren(G.empty(G.explain(error, "Não foi possível carregar. Atualize a página."))); }
})();
