/* Assinatura da empresa no painel: situação, teste gratuito e pagamento na Hotmart.
   Enquanto o SQL 08 não estiver no banco, nada disto aparece. */
(() => {
  "use strict";
  const db = window.banco;
  const $ = (id) => document.getElementById(id);
  if (!db || !$("assinarDialog")) return;

  const CHOICE = "smartinspect:plano-escolhido";
  const money = (value) => Number(value).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  const day = (value) => new Date(value).toLocaleDateString("pt-BR");
  const isAdmin = (row) => ["owner", "admin"].includes(row.cargo);
  const asked = new URLSearchParams(window.location.search).get("assinar");
  let options = null;
  let companies = [];
  let opened = false;

  function describe(plan) {
    if (plan.situacao === "sem_assinatura") return "Sem assinatura";
    if (plan.situacao === "encerrada") return plan.teste ? "Teste gratuito encerrado" : "Assinatura encerrada";
    if (plan.teste) return `Teste gratuito até ${day(plan.valida_ate)}`;
    if (!plan.valida_ate) return "Assinatura ativa";
    return `${plan.plano || "Assinatura"}, ${plan.renova ? "ativa até" : "não renova, acesso até"} ${day(plan.valida_ate)}`;
  }

  async function read(companyId) {
    const { data, error } = await db.rpc("minha_assinatura", { p_empresa_id: companyId });
    if (error) throw error;
    return data?.[0] || null;
  }

  async function update(row, card) {
    let plan = await read(row.empresa_id);
    if (!plan) return;
    if (plan.situacao !== "ativa" && isAdmin(row)) {
      // Procura um teste liberado ou uma compra feita com o e-mail desta conta.
      const { data: found } = await db.rpc("ativar_meu_acesso", { p_empresa_id: row.empresa_id });
      if (found === "teste" || found === "compra") {
        plan = await read(row.empresa_id);
        $("pageMessage").textContent = found === "teste" ? `${describe(plan)}. Já pode entrar na empresa.` : "Pagamento encontrado. O acesso está liberado.";
      }
    }
    row.plan = plan;
    const text = document.createElement("small");
    text.className = "company-plan";
    text.textContent = describe(plan);
    card.querySelector("[data-company-text]").append(text);
    if (isAdmin(row) && options.length && (plan.situacao !== "ativa" || plan.teste)) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "secondary-button";
      button.textContent = "Assinar";
      button.addEventListener("click", () => open(row.empresa_id));
      card.querySelector("[data-company-actions]").prepend(button);
    }
  }

  document.addEventListener("smartinspect:empresas", async (event) => {
    companies = event.detail.map((row) => ({ ...row }));
    try {
      if (!options) {
        const { data, error } = await db.rpc("opcoes_de_pagamento");
        if (error) throw error;
        options = data || [];
      }
      await Promise.all(companies.map((row) => {
        const card = document.querySelector(`[data-company="${row.empresa_id}"]`);
        return card ? update(row, card) : null;
      }));
    } catch (error) {
      console.warn("Situação da assinatura indisponível:", error?.message || error);
      return;
    }
    if (opened) return;
    const target = companies.find((row) => row.empresa_id === asked) || (savedChoice() && companies.filter(isAdmin).length === 1 ? companies.find(isAdmin) : null);
    if (!target?.plan || (target.plan.situacao === "ativa" && !target.plan.teste)) return;
    opened = true;
    if (!isAdmin(target)) { $("pageMessage").textContent = "A assinatura desta empresa não está ativa. Fale com o administrador dela."; return; }
    if (!options.length) { $("pageMessage").textContent = "Esta empresa está sem assinatura ativa. Fale com o suporte para liberar o acesso."; return; }
    open(target.empresa_id);
  });

  function savedChoice() {
    try { return JSON.parse(sessionStorage.getItem(CHOICE) || "null"); } catch { return null; }
  }

  function open(companyId) {
    const admin = companies.filter(isAdmin);
    $("assinarEmpresa").replaceChildren(...admin.map((row) => new Option(row.nome, row.empresa_id, false, row.empresa_id === companyId)));
    const choice = savedChoice();
    const plans = [...new Map(options.map((item) => [item.codigo, item.plano]))];
    const selected = plans.some(([code]) => code === choice?.plano) ? choice.plano : plans[0][0];
    $("assinarPlano").replaceChildren(...plans.map(([code, name]) => new Option(name, code, false, code === selected)));
    renderTerms(choice?.meses);
    $("assinarDialog").showModal();
  }

  function renderTerms(preferred) {
    const list = options.filter((item) => item.codigo === $("assinarPlano").value);
    const chosen = list.find((item) => item.meses === preferred) || list[0];
    $("assinarPrazo").replaceChildren(...list.map((item) =>
      new Option(item.meses === 1 ? "Sem fidelidade" : `${item.meses} meses`, item.meses, false, item === chosen)));
    renderTotal();
  }

  const current = () => options.find((item) => item.codigo === $("assinarPlano").value && String(item.meses) === $("assinarPrazo").value);
  function renderTotal() {
    const item = current();
    $("assinarTotal").textContent = item.meses === 1
      ? `${money(item.preco_total)} por mês. Renova todo mês até você cancelar.`
      : `${money(item.preco_total)} a cada ${item.meses} meses. Renova automaticamente até você cancelar.`;
  }
  $("assinarPlano").addEventListener("change", () => renderTerms(Number($("assinarPrazo").value)));
  $("assinarPrazo").addEventListener("change", renderTotal);
  $("assinarFechar").addEventListener("click", () => $("assinarDialog").close());

  $("assinarForm").addEventListener("submit", (event) => {
    event.preventDefault();
    const url = new URL(current().link);
    if (url.origin !== "https://pay.hotmart.com") return;
    // Diz à Hotmart qual empresa está sendo paga. Nome e e-mail não vão no endereço.
    url.searchParams.set("sck", $("assinarEmpresa").value);
    url.searchParams.set("xcod", $("assinarEmpresa").value);
    try { sessionStorage.removeItem(CHOICE); } catch { /* armazenamento opcional */ }
    window.location.assign(url.href);
  });
})();
