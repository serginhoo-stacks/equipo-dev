/* Anunciar produtos: a empresa fornecedora cadastra preços e a equipe do SmartInspect confere. */
(async () => {
  "use strict";
  const G = window.Gestao, { $, el, money, cents, showDate } = G, db = window.banco;
  const { data: session } = await db.auth.getSession();
  if (!session?.session) { window.location.replace("./login.html"); return; }
  const me = session.session.user;
  let supplier = null, products = [], editing = null;

  // Dígitos do CNPJ. Aceita também o formato novo, com letras.
  function validCnpj(cnpj) {
    if (!/^[0-9A-Z]{12}\d{2}$/.test(cnpj) || /^(.)\1+$/.test(cnpj)) return false;
    const digit = (size) => {
      let total = 0;
      for (let i = 0; i < size; i += 1) total += (cnpj.charCodeAt(i) - 48) * (((size - 1 - i) % 8) + 2);
      const rest = total % 11;
      return rest < 2 ? 0 : 11 - rest;
    };
    return digit(12) === Number(cnpj[12]) && digit(13) === Number(cnpj[13]);
  }

  function drawStatus() {
    const late = supplier?.situacao === "ativo" && supplier.valido_ate < G.today();
    let text = "Preencha os dados da sua empresa para começar.";
    if (supplier?.situacao === "recusado") text = "O cadastro não foi aprovado. Fale com o suporte para saber o motivo.";
    else if (supplier?.situacao === "analise") text = "Cadastro em análise. Seus preços aparecem depois que a equipe do SmartInspect liberar. Enquanto isso, já pode cadastrar os produtos.";
    else if (late) text = `O período de anúncio terminou em ${showDate(supplier.valido_ate)}. Fale com o suporte para renovar.`;
    else if (supplier) text = `Anúncio no ar até ${showDate(supplier.valido_ate)}.`;
    $("situacao").textContent = text;
    $("produtosArea").hidden = !supplier;
    $("salvarEmpresa").textContent = supplier ? "Salvar alterações" : "Enviar para análise";
  }
  function drawProducts() {
    $("produtosLista").replaceChildren(products.length ? G.table("Seus produtos", ["Produto", "Atualizado em", "Valor", "Ações"], products.map((item) => [
      el("div", {}, el("strong", item.nome), el("small", item.categoria)),
      new Date(item.atualizado_em).toLocaleDateString("pt-BR"),
      `${money(cents(item.preco))} por ${item.unidade}`,
      el("div", { class: "g-acoes" }, G.action("editar", "Editar", item.nome, () => openProduct(item)),
        G.action("excluir", "Excluir", item.nome, async () => {
          if (!await G.hold(`${item.nome} sai da busca.`, "excluir")) return;
          const { error } = await db.from("fornecedor_produtos").delete().eq("id", item.id);
          if (error) G.notice(G.explain(error, "Não foi possível excluir. Tente de novo."), true);
          else { await loadProducts(); G.notice("Produto excluído."); }
        }, "is-perigo"))])) : G.empty("Nenhum produto ainda."));
  }
  async function loadProducts() {
    if (!supplier) return;
    const { data, error } = await db.from("fornecedor_produtos").select("*").eq("fornecedor_id", supplier.id).order("nome");
    if (error) throw error;
    products = data;
    drawProducts();
  }

  const form = $("empresaForm"), f = form.elements;
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const button = $("salvarEmpresa"), say = (text) => { $("empresaErro").textContent = text; };
    const text = (name) => f[name].value.trim();
    const row = { nome: text("nome"), cnpj: text("cnpj").toUpperCase().replace(/[^0-9A-Z]/g, ""), telefone: text("telefone").replace(/\D/g, ""), email: text("email") || null, cidade: text("cidade"), uf: f.uf.value, entrega: text("entrega") || null, descricao: text("descricao") || null };
    if (!validCnpj(row.cnpj)) { say("Confira o CNPJ."); f.cnpj.focus(); return; }
    if (!/^\d{10,13}$/.test(row.telefone)) { say("Informe o telefone com DDD."); f.telefone.focus(); return; }
    button.disabled = true;
    say("");
    try {
      const { data, error } = await (supplier ? db.from("fornecedores").update(row).eq("id", supplier.id) : db.from("fornecedores").insert(row)).select("*").single();
      if (error) throw error;
      const first = !supplier;
      supplier = data;
      drawStatus();
      if (first) await loadProducts();
      G.notice(first ? "Cadastro enviado para análise." : "Dados salvos.");
    } catch (error) { say(G.explain(error, "Não foi possível salvar. Tente de novo.")); }
    finally { button.disabled = false; }
  });

  const productDialog = G.dialogForm($("produtoDialog"), async (target) => {
    const p = target.elements, price = G.parseNumber(p.preco.value);
    if (!(price > 0) || price > 99999999) return "Informe um preço maior que zero.";
    const row = { nome: p.nome.value.trim(), categoria: p.categoria.value, unidade: p.unidade.value, preco: price, descricao: p.descricao.value.trim() || null };
    const { error } = await (editing ? db.from("fornecedor_produtos").update(row).eq("id", editing) : db.from("fornecedor_produtos").insert({ ...row, fornecedor_id: supplier.id })).select("id");
    if (error) return error.code === "22023" ? "Você chegou ao limite de 300 produtos." : G.explain(error, "Não foi possível salvar. Tente de novo.");
    await loadProducts();
    G.notice("Produto salvo.");
    return "";
  });
  function openProduct(item = {}) {
    editing = item.id || null;
    $("produtoTitulo").textContent = editing ? "Editar produto" : "Novo produto";
    productDialog.open({ categoria: G.PRODUCTS[0], unidade: "un", ...item, preco: item.preco ? G.toInput(item.preco) : "" });
  }

  /* ---------- Só para o administrador do SmartInspect ---------- */
  async function loadReview() {
    const { data, error } = await db.rpc("listar_fornecedores");
    if (error) { $("analiseLista").replaceChildren(G.empty(G.explain(error, "Não foi possível carregar os fornecedores."))); return; }
    const names = { analise: "Em análise", ativo: "No ar", recusado: "Recusado" };
    $("analiseLista").replaceChildren(data.length ? G.table("Fornecedores cadastrados", ["Empresa", "Contato", "Situação", "Liberar até", "Ações"], data.map((item) => {
      const until = el("input", { type: "date", min: G.today(), value: item.valido_ate || G.addMonths(G.today(), 1), "aria-label": `Liberar ${item.nome} até` });
      const featured = el("input", { type: "checkbox", checked: item.destaque });
      const decide = async (status) => {
        const { error: failed } = await db.rpc("decidir_fornecedor", { p_id: item.id, p_situacao: status, p_valido_ate: until.value || null, p_destaque: featured.checked });
        if (failed) { G.notice(failed.code === "22023" ? "Escolha uma data a partir de hoje." : G.explain(failed, "Não foi possível salvar. Tente de novo."), true); return; }
        G.notice(status === "ativo" ? `${item.nome} está no ar até ${showDate(until.value)}.` : `${item.nome} não aparece mais na busca.`);
        await loadReview();
      };
      const expired = item.situacao === "ativo" && item.valido_ate < G.today();
      const tone = expired || item.situacao === "recusado" ? "is-ruim" : item.situacao === "ativo" ? "is-bom" : "";
      return [
        el("div", {}, el("strong", item.nome), el("small", `CNPJ ${item.cnpj} · ${item.cidade}, ${item.uf} · ${item.produtos} ${item.produtos === 1 ? "produto" : "produtos"}`)),
        el("div", {}, item.telefone, el("small", item.email || "")),
        el("span", { class: `g-selo ${tone}`, text: expired ? "Prazo terminou" : names[item.situacao] }),
        el("div", { class: "g-form" }, until, el("label", { class: "g-marcar g-marcar--linha" }, featured, "Em destaque")),
        el("div", { class: "g-acoes" },
          el("button", { type: "button", class: "g-botao", text: item.situacao === "ativo" ? "Salvar" : "Liberar", click: () => decide("ativo") }),
          el("button", { type: "button", class: "g-botao", text: "Recusar", click: async () => { if (await G.hold(`${item.nome} sai da busca.`, "recusar")) await decide("recusado"); } })),
      ];
    })) : G.empty("Nenhum fornecedor cadastrado."));
  }

  G.options(f.uf, G.STATES, "Escolha");
  G.options($("produtoForm").elements.categoria, G.PRODUCTS);
  G.options($("produtoForm").elements.unidade, G.UNITS);
  $("novoProduto").addEventListener("click", () => openProduct());
  try {
    const [{ data, error }, { data: role }] = await Promise.all([db.from("fornecedores").select("*").eq("dono_id", me.id).maybeSingle(), db.rpc("equipe_erp_meu_papel")]);
    if (error) throw error;
    supplier = data;
    if (supplier) for (const name of ["nome", "cnpj", "telefone", "email", "cidade", "uf", "entrega", "descricao"]) f[name].value = supplier[name] || "";
    drawStatus();
    await loadProducts();
    if (String(role || "").toLowerCase() === "adm") { $("analise").hidden = false; await loadReview(); }
  } catch (error) { $("conteudo").replaceChildren(G.empty(G.explain(error, "Não foi possível carregar. Atualize a página."))); }
  $("conteudo").hidden = false;
})();
