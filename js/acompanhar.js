/* Andamento da obra para o contratante. Mostra só as obras que a empresa ligou a esta pessoa. */
(async () => {
  "use strict";
  const G = window.Gestao, { $, el, showDate } = G, db = window.banco;
  const { data: session } = await db.auth.getSession();
  if (!session?.session) { window.location.replace("./login.html"); return; }
  const company = new URLSearchParams(window.location.search).get("empresa_id") || "";
  const FINISHED = { Aprovado: "is-bom", Resolvido: "is-bom", Reprovado: "is-ruim" };
  const NAMES = { Aprovado: "Aprovada", Resolvido: "Resolvida", Reprovado: "Em correção", Pendente: "Em análise" };
  let photos = [], index = 0;

  function show(position) {
    index = (position + photos.length) % photos.length;
    $("fotoImagem").src = photos[index].url;
    $("fotoImagem").alt = photos[index].text;
    $("fotoTexto").textContent = `${photos[index].text} (${index + 1} de ${photos.length})`;
    $("fotoAnterior").hidden = $("fotoProxima").hidden = photos.length < 2;
    if (!$("fotoDialog").open) $("fotoDialog").showModal();
  }

  function inspection(item, links) {
    const pictures = item.fotos.map((path, i) => ({ url: links.get(path), text: `${item.tipo || "Inspeção"} de ${showDate(item.data)}, foto ${i + 1}` })).filter((photo) => photo.url);
    return el("li", {},
      el("div", { class: "g-cartao-topo", style: "margin:0" }, el("strong", item.tipo || "Inspeção"), el("span", { class: `g-selo ${FINISHED[item.status] || ""}`.trim(), text: NAMES[item.status] || item.status })),
      el("small", `${showDate(item.data) || "Sem data"}${item.fotos.length ? ` · ${item.fotos.length} ${item.fotos.length === 1 ? "foto" : "fotos"}` : ""}`),
      pictures.length > 0 && el("div", { class: "g-fotos" }, ...pictures.map((photo, i) =>
        el("button", { type: "button", "aria-label": `Ampliar: ${photo.text}`, click: () => { photos = pictures; show(i); } }, el("img", { src: photo.url, alt: "", loading: "lazy" })))));
  }

  function work(item, links) {
    const done = item.inspecoes.filter((row) => ["Aprovado", "Resolvido"].includes(row.status)).length;
    const progress = item.andamento;
    const late = item.previsao_entrega && item.previsao_entrega < G.today() && !/finaliz|conclu/i.test(item.status || "");
    return el("section", { class: "card g-cartao" },
      el("div", { class: "g-cartao-topo" }, el("h2", item.nome), el("span", { class: "g-selo", text: item.status || "Em andamento" })),
      el("p", { class: "g-nota", style: "margin-top:0" }, item.endereco || "Endereço não informado"),
      progress === null ? el("p", { class: "g-nota", text: "A empresa ainda não informou a porcentagem concluída." }) : el("div", { class: "g-progresso" },
        el("div", {}, el("span", "Obra concluída"), el("strong", `${progress}%`)),
        el("progress", { max: 100, value: progress, "aria-label": `${item.nome}: ${progress}% concluída` })),
      el("div", { class: "g-numeros", style: "margin:18px 0" },
        G.tile("Início", showDate(item.data_inicio) || "Não informado"),
        G.tile("Previsão de entrega", showDate(item.previsao_entrega) || "Não informada", late ? "A data já passou. Fale com a empresa." : "", late ? "is-ruim" : ""),
        G.tile("Inspeções concluídas", `${done} de ${item.inspecoes.length}`),
        G.tile("Responsável", item.responsavel || "Não informado")),
      el("h3", "Últimas inspeções"),
      item.inspecoes.length ? el("ul", { class: "g-historico g-historico--livre" }, ...item.inspecoes.map((row) => inspection(row, links))) : G.empty("Nenhuma inspeção registrada ainda."));
  }

  $("fotoFechar").addEventListener("click", () => $("fotoDialog").close());
  $("fotoAnterior").addEventListener("click", () => show(index - 1));
  $("fotoProxima").addEventListener("click", () => show(index + 1));
  $("fotoDialog").addEventListener("keydown", (event) => { if (photos.length > 1 && event.key === "ArrowLeft") show(index - 1); if (photos.length > 1 && event.key === "ArrowRight") show(index + 1); });

  try {
    if (!/^[0-9a-f-]{36}$/i.test(company)) { window.location.replace("./painel-pessoal.html"); return; }
    const [{ data: works, error }, { data: firm }] = await Promise.all([db.rpc("acompanhar_obras", { p_empresa_id: company }), db.from("empresas").select("nome").eq("id", company).maybeSingle()]);
    if (error) throw error;
    if (firm?.nome) $("empresa").textContent = `Obras acompanhadas com ${firm.nome}.`;
    const paths = works.flatMap((item) => item.inspecoes.flatMap((row) => row.fotos)), links = new Map();
    for (let from = 0; from < paths.length; from += 200) {
      const { data: signed } = await db.storage.from("inspecao-fotos").createSignedUrls(paths.slice(from, from + 200), 3600);
      for (const item of signed || []) if (item.signedUrl) links.set(item.path, item.signedUrl);
    }
    $("conteudo").replaceChildren(...(works.length ? works.map((item) => work(item, links)) : [G.empty("Nenhuma obra ligada à sua conta. Peça para a empresa escolher qual obra você acompanha.")]));
  } catch (error) { $("conteudo").replaceChildren(G.empty(G.explain(error, "Não foi possível carregar a obra. Atualize a página."))); }
})();
