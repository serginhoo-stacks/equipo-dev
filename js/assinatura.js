/* Criação da empresa e assinatura no painel: o plano é contratado ao criar a empresa.
   Enquanto os SQL 08 e 13 não estiverem no banco, a empresa é criada sem plano. */
(() => {
  "use strict";
  const db = window.banco;
  const $ = (id) => document.getElementById(id);
  if (!db || !$("assinarDialog")) return;

  const CHOICE = "smartinspect:plano-escolhido";
  const COMING = ["Micro-empresarial", "Empresarial"];
  const money = (value) => Number(value).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  const day = (value) => new Date(value).toLocaleDateString("pt-BR");
  // Só o dono paga. Quem criou a empresa antes do arquivo 18 do banco ainda aparece como "admin".
  const isOwner = (row) => row.cargo === "owner" || (row.cargo === "admin" && row.criada_por_mim);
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
    if (plan.situacao !== "ativa" && isOwner(row)) {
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
    // Sem pagamento confirmado, a empresa aparece na lista, mas não abre.
    if (plan.liberada === false) card.querySelector("[data-company-enter]").hidden = true;
    if (isOwner(row) && options.length && (plan.situacao !== "ativa" || plan.teste)) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "secondary-button";
      button.textContent = "Assinar";
      button.addEventListener("click", () => open(row.empresa_id));
      card.querySelector("[data-company-actions]").prepend(button);
    }
  }

  document.addEventListener("smartinspect:empresas", async (event) => {
    // O contratante da obra não vê nada da assinatura.
    companies = event.detail.filter((row) => row.cargo !== "contratante").map((row) => ({ ...row }));
    try {
      await loadOptions();
      await Promise.all(companies.map((row) => {
        const card = document.querySelector(`[data-company="${row.empresa_id}"]`);
        return card ? update(row, card) : null;
      }));
    } catch (error) {
      console.warn("Situação da assinatura indisponível:", error?.message || error);
      return;
    }
    if (opened) return;
    if (!companies.length && savedChoice() && !document.querySelector("dialog[open]")) { opened = true; void newCompany(); return; }
    const target = companies.find((row) => row.empresa_id === asked) || (savedChoice() && companies.filter(isOwner).length === 1 ? companies.find(isOwner) : null);
    if (!target?.plan || (target.plan.situacao === "ativa" && !target.plan.teste)) return;
    opened = true;
    if (!isOwner(target)) { $("pageMessage").textContent = "A assinatura desta empresa não está ativa. Fale com o dono dela."; return; }
    if (!options.length) { $("pageMessage").textContent = "Esta empresa está sem assinatura ativa. Fale com o suporte para liberar o acesso."; return; }
    open(target.empresa_id);
  });

  async function loadOptions() {
    if (options) return;
    const { data, error } = await db.rpc("opcoes_de_pagamento");
    if (error) throw error;
    options = data || [];
  }

  function savedChoice() {
    try { return JSON.parse(sessionStorage.getItem(CHOICE) || "null"); } catch { return null; }
  }

  // A empresa que paga: a própria ou a do contrato que cobre várias.
  const payer = (row) => row.plan?.contrato_empresa_id || row.empresa_id;

  function open(companyId) {
    const admin = companies.filter(isOwner);
    const selected = payer(admin.find((row) => row.empresa_id === companyId));
    const payers = [...new Set(admin.map(payer))];
    $("assinarEmpresa").replaceChildren(...payers.map((id) => {
      const row = admin.find((item) => item.empresa_id === id) || admin.find((item) => payer(item) === id);
      return new Option(row.nome, id, false, id === selected);
    }));
    subscribe.fill();
    $("assinarDialog").showModal();
  }

  // Campos de plano, prazo e total, usados ao assinar e ao criar a empresa.
  function picker(prefix) {
    const plan = $(`${prefix}Plano`), term = $(`${prefix}Prazo`), total = $(`${prefix}Total`);
    const current = () => options.find((item) => item.codigo === plan.value && String(item.meses) === term.value);
    const showTotal = () => {
      const item = current();
      total.textContent = item.meses === 1
        ? `${money(item.preco_total)} por mês. Renova todo mês até você cancelar.`
        : `${money(item.preco_total)} a cada ${item.meses} meses. Renova automaticamente até você cancelar.`;
    };
    const showTerms = (preferred) => {
      const list = options.filter((item) => item.codigo === plan.value);
      const chosen = list.find((item) => item.meses === preferred) || list[0];
      term.replaceChildren(...list.map((item) =>
        new Option(item.meses === 1 ? "Sem fidelidade" : `${item.meses} meses`, item.meses, false, item === chosen)));
      showTotal();
    };
    plan.addEventListener("change", () => showTerms(Number(term.value)));
    term.addEventListener("change", showTotal);
    return {
      current,
      fill() {
        const choice = savedChoice();
        const plans = [...new Map(options.map((item) => [item.codigo, item.plano]))];
        const selected = plans.some(([code]) => code === choice?.plano) ? choice.plano : plans[0][0];
        plan.replaceChildren(...plans.map(([code, name]) => new Option(name, code, false, code === selected)));
        // Planos sem pagamento ainda aparecem, mas não podem ser escolhidos.
        const names = plans.map(([, name]) => name);
        for (const name of COMING) {
          if (names.includes(name)) continue;
          const soon = new Option(`${name} (em desenvolvimento)`, "");
          soon.disabled = true;
          plan.append(soon);
        }
        showTerms(choice?.meses);
      },
    };
  }
  const subscribe = picker("assinar");
  const create = picker("company");

  function pay(item, companyId) {
    const url = new URL(item.link);
    if (url.origin !== "https://pay.hotmart.com") throw new Error("O link de pagamento deste plano está errado. Fale com o suporte.");
    // Diz à Hotmart qual empresa está sendo paga. Nome e e-mail não vão no endereço.
    url.searchParams.set("sck", companyId);
    url.searchParams.set("xcod", companyId);
    try { sessionStorage.removeItem(CHOICE); } catch { /* armazenamento opcional */ }
    window.location.assign(url.href);
  }

  $("assinarFechar").addEventListener("click", () => $("assinarDialog").close());
  $("assinarForm").addEventListener("submit", (event) => {
    event.preventDefault();
    try { pay(subscribe.current(), $("assinarEmpresa").value); } catch (error) {
      $("assinarDialog").close();
      $("pageMessage").textContent = error.message;
    }
  });

  // Quem volta da Hotmart pelo botão do navegador vê a situação atual.
  window.addEventListener("pageshow", (event) => { if (event.persisted) window.location.reload(); });

  /* Criar empresa */
  let next = { tipo: "livre" };
  const say = (text, error = false) => {
    $("companyStatus").textContent = text;
    $("companyStatus").classList.toggle("error-text", error);
  };

  async function newCompany() {
    const buttons = [$("createCompanyButton"), $("createCompanyQuickButton")];
    buttons.forEach((button) => { button.disabled = true; });
    try {
      const { data, error } = await db.rpc("situacao_nova_empresa");
      if (error) throw error;
      await loadOptions();
      next = data;
    } catch (error) {
      console.warn("Criação de empresa sem plano:", error?.message || error);
      next = { tipo: "livre" };
    } finally {
      buttons.forEach((button) => { button.disabled = false; });
    }

    if (next.tipo === "pendente") {
      $("pageMessage").textContent = `Antes de criar outra empresa, conclua o pagamento de ${next.nome}.`;
      if (companies.some((row) => row.empresa_id === next.empresa_id)) open(next.empresa_id);
      return;
    }
    const hire = next.tipo === "contratar";
    $("companyPlanoCampos").hidden = !hire;
    $("companyPlanoCampos").disabled = !hire;
    if (hire) create.fill();
    $("companyNota").textContent = {
      vaga: `Esta empresa entra no seu plano${next.plano ? ` ${next.plano}` : ""}, sem cobrança a mais. Você usa ${next.usadas} de ${next.limite} empresas.`,
      liberado: next.origem === "teste" ? "Seu teste gratuito começa quando você criar a empresa." : "Seu pagamento já foi aprovado. Crie a empresa para usar.",
      contratar: next.limite ? `Seu plano já tem ${next.limite} empresas. Para criar mais uma, contrate outro plano.` : "Informe a empresa e escolha o plano dela.",
    }[next.tipo] || "Crie o ambiente da sua empresa para acessar o painel de gestão e inspeções.";
    $("submitCompanyBtn").textContent = hire ? "Criar e ir para o pagamento" : "Criar empresa e entrar";
    say("");
    $("companyDialog").showModal();
  }
  $("createCompanyButton").addEventListener("click", newCompany);
  $("createCompanyQuickButton").addEventListener("click", newCompany);

  $("companyForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    const name = $("companyName").value.trim();
    if (!name) { say("O nome da empresa é obrigatório.", true); return; }
    const button = $("submitCompanyBtn");
    const item = next.tipo === "contratar" ? create.current() : null;
    button.disabled = true;
    say("Criando empresa…");
    try {
      const { data: id, error } = await db.rpc("criar_minha_empresa", { p_nome: name, p_cnpj: $("companyCnpj").value.trim() || null });
      if (error) throw error;
      if (item) {
        say("Empresa criada. Abrindo o pagamento…");
        pay(item, id);
      } else {
        say("Empresa criada. Entrando…");
        window.location.assign(`empresa.html?empresa=${id}`);
      }
    } catch (error) {
      say(error.message || "Não foi possível criar a empresa. Tente de novo.", true);
      button.disabled = false;
    }
  });
})();
