/* Fornecedores: busca de preços por região e envio do preço para o orçamento da obra. */
(async () => {
  "use strict";
  const G = window.Gestao, { $, el, money, cents } = G, db = window.banco;
  const access = await G.start();
  let works = [], chosen = null, turn = 0;

  G.options($("categoria"), G.PRODUCTS, "Todas");
  G.options($("uf"), G.STATES, "Brasil todo");

  // Cada produto entra no orçamento em uma categoria do financeiro.
  const budgetCategory = (category) => ({ "Serviços": "Serviços de terceiros", "Ferramentas": "Equipamentos e ferramentas", "Locação de equipamentos": "Equipamentos e ferramentas", "Segurança do trabalho": "Equipamentos e ferramentas" })[category] || "Materiais";

  const addDialog = G.dialogForm($("orcamentoDialog"), async (form) => {
    const quantity = G.parseNumber(form.elements.quantidade.value), work = Number(form.elements.obra_id.value);
    if (!(quantity > 0)) return "Informe uma quantidade maior que zero.";
    const { error } = await db.from("orcamento_itens").insert({
      empresa_id: access.company, obra_id: work, categoria: budgetCategory(chosen.categoria), descricao: chosen.produto,
      unidade: chosen.unidade, quantidade: quantity, valor_unitario: Number(chosen.preco), fornecedor: chosen.fornecedor,
    }).select("id");
    if (error) throw error;
    G.notice("Preço guardado no orçamento da obra. ");
    $("aviso").append(el("a", { href: `financeiro.html?empresa_id=${access.company}&aba=orcamento&obra=${work}`, text: "Ver orçamento", style: "color:#5cecff" }));
    return "";
  });

  function card(item) {
    const chat = G.whatsapp(item.telefone);
    return el("li", { class: "g-produto" },
      el("h3", item.produto),
      el("div", { class: "g-preco", text: money(cents(item.preco)) }, el("small", ` por ${item.unidade}`)),
      el("p", {}, el("strong", item.fornecedor), el("br"), `${item.cidade}, ${item.uf}`),
      item.entrega && el("p", `Entrega: ${item.entrega}`),
      item.descricao && el("p", item.descricao),
      el("p", `Preço informado em ${new Date(item.atualizado_em).toLocaleDateString("pt-BR")}`),
      el("div", { class: "g-acoes" },
        access.manager && works.length > 0 && el("button", { type: "button", class: "g-botao", text: "Pôr no orçamento", click: () => {
          chosen = item;
          $("orcamentoProduto").textContent = `${item.produto}, ${money(cents(item.preco))} por ${item.unidade}, de ${item.fornecedor}.`;
          addDialog.open({ obra_id: works[0].id, quantidade: "1" });
        } }),
        chat && G.linkAction("telefone", "WhatsApp", item.fornecedor, chat),
        item.email && G.linkAction("email", "E-mail", item.fornecedor, `mailto:${encodeURIComponent(item.email)}`)));
  }

  async function search() {
    const current = ++turn;
    $("resultado").replaceChildren(el("p", "Carregando preços…"));
    const { data, error } = await db.rpc("buscar_precos", { p_busca: $("busca").value.trim(), p_categoria: $("categoria").value || null, p_uf: $("uf").value || null, p_cidade: $("cidade").value.trim() || null });
    if (current !== turn) return;
    if (error) { $("resultado").replaceChildren(G.empty(G.explain(error, "Não foi possível buscar os preços. Tente de novo."))); return; }
    if (!data.length) {
      const filtered = ["busca", "categoria", "uf", "cidade"].some((id) => $(id).value);
      $("resultado").replaceChildren(G.empty(filtered ? "Nenhum preço encontrado. Tente outra palavra ou uma região maior." : "Ainda não há fornecedores anunciando. Os preços aparecem aqui assim que eles entrarem."));
      return;
    }
    const featured = data.filter((item) => item.destaque).slice(0, 3);
    $("resultado").replaceChildren(
      featured.length ? el("section", { class: "g-patrocinados" }, el("h2", "Em destaque"), el("p", { class: "g-nota", text: "Anúncio: estas empresas pagam para aparecer primeiro." }), el("ul", { class: "g-produtos", style: "margin-top:12px" }, ...featured.map(card))) : "",
      el("h2", "Do menor preço para o maior"),
      el("ul", { class: "g-produtos" }, ...data.map(card)),
      data.length === 200 ? el("p", { class: "g-nota", text: "Mostrando os 200 menores preços. Use os filtros para achar o restante." }) : "");
  }

  $("buscaForm").addEventListener("submit", (event) => { event.preventDefault(); void search(); });
  for (const id of ["categoria", "uf"]) $(id).addEventListener("change", search);

  // Começa pela região da empresa, quando ela está no cadastro.
  const [{ data: company }, worksResult] = await Promise.all([
    db.from("empresas").select("cidade,estado").eq("id", access.company).maybeSingle(),
    access.manager ? db.from("obras").select("id,nome").eq("empresa_id", access.company).order("id") : { data: [] },
  ]);
  works = worksResult.data || [];
  G.options($("orcamentoForm").elements.obra_id, works.map((work) => [work.id, work.nome]));
  const state = String(company?.estado || "").trim().toUpperCase();
  if (G.STATES.includes(state)) $("uf").value = state;
  await search();
})();
