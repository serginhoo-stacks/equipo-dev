/* Tela do administrador do SmartInspect: testes gratuitos e opiniões. O banco confere o papel em cada pedido. */
(async () => {
  "use strict";
  const db = window.banco;
  const $ = (id) => document.getElementById(id);
  const { data: session } = await db.auth.getSession();
  if (!session?.session) { window.location.replace("./login.html"); return; }
  const { data: role } = await db.rpc("equipe_erp_meu_papel");
  if (String(role || "").toLowerCase() !== "adm") { window.location.replace("./painel-pessoal.html"); return; }
  $("conteudo").hidden = false;

  const day = (value) => new Date(value).toLocaleDateString("pt-BR");
  const say = (text, error = false) => { $("estado").textContent = text; $("estado").classList.toggle("error-text", error); };
  function element(tag, text, parent) {
    const node = document.createElement(tag);
    node.textContent = text;
    parent?.append(node);
    return node;
  }
  function situation(item) {
    if (item.encerrado_em) return `Encerrado em ${day(item.encerrado_em)}`;
    if (!item.comeca_em) return `${item.dias} dias. Aguardando a pessoa criar a conta e a empresa`;
    return `${new Date(item.termina_em) > new Date() ? "Até" : "Terminou em"} ${day(item.termina_em)}`;
  }

  async function loadTests() {
    const { data, error } = await db.rpc("listar_testes");
    $("testes").replaceChildren();
    if (error) { console.error(error); element("li", "Não foi possível carregar. Confira se o arquivo 10_testes_gratuitos.sql já foi executado.", $("testes")); return; }
    if (!data.length) element("li", "Ninguém ainda.", $("testes"));
    for (const item of data) {
      const row = element("li", "", $("testes"));
      const text = element("div", "", row);
      element("strong", item.email, text);
      element("small", [item.empresa, situation(item)].filter(Boolean).join(". "), text);
      if (item.encerrado_em || (item.termina_em && new Date(item.termina_em) <= new Date())) continue;
      const button = element("button", "Encerrar", row);
      button.type = "button";
      button.className = "secondary-button";
      button.setAttribute("aria-label", `Encerrar o teste de ${item.email}`);
      button.addEventListener("click", async () => {
        if (!(await (window.SmartInspectEfeitos?.segurar || window.confirm)(`O teste de ${item.email} termina agora. Os dados da empresa continuam guardados.`, "encerrar"))) return;
        button.disabled = true;
        const { error: failed } = await db.rpc("encerrar_teste", { p_id: item.id });
        if (failed) { console.error(failed); say("O teste não foi encerrado. Tente de novo.", true); button.disabled = false; return; }
        say("Teste encerrado.");
        await loadTests();
      });
    }
  }

  async function loadOpinions() {
    const { data, error } = await db.rpc("listar_opinioes");
    $("opinioes").replaceChildren();
    if (error) { console.error(error); element("li", "Não foi possível carregar as opiniões.", $("opinioes")); return; }
    $("media").textContent = data.length ? `Nota média: ${(data.reduce((total, item) => total + item.nota, 0) / data.length).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} de 5, em ${data.length} ${data.length === 1 ? "resposta" : "respostas"}.` : "";
    if (!data.length) element("li", "Nenhuma opinião ainda. Elas chegam pelo botão Dar opinião, no menu do sistema.", $("opinioes"));
    for (const item of data) {
      const text = element("div", "", element("li", "", $("opinioes")));
      element("strong", `Nota ${item.nota} de 5`, text);
      element("small", [item.email, item.empresa, item.em_teste ? "em teste" : "", day(item.criado_em)].filter(Boolean).join(", "), text);
      if (item.falta) element("p", item.falta, text);
    }
  }

  $("liberarForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    event.submitter.disabled = true;
    const email = $("email").value.trim().toLowerCase(), days = Number($("dias").value);
    const { data, error } = await db.rpc("liberar_teste", { p_email: email, p_dias: days });
    event.submitter.disabled = false;
    if (error) { console.error(error); say(["22023", "23505", "42501"].includes(error.code) ? error.message : "Não foi possível liberar. Confira se o arquivo 10_testes_gratuitos.sql já foi executado.", true); return; }
    say(data === "ativo" ? "Teste liberado. A pessoa já pode entrar." : "Teste guardado. Ele começa quando a pessoa criar a conta e a empresa.");
    $("copiarConvite").hidden = false;
    $("copiarConvite").onclick = async () => {
      const text = `Olá! Liberei um teste gratuito do SmartInspect para você.\n\n1. Crie sua conta com o e-mail ${email}: ${window.SMARTINSPECT_SITE_URL}/cadastro.html\n2. Crie sua empresa no painel. O prazo de ${days} dias começa nessa hora.\n3. Depois de usar, clique em Dar opinião, no menu, e conte o que falta.`;
      try { await navigator.clipboard.writeText(text); say("Convite copiado. Cole no WhatsApp ou no e-mail."); }
      catch { prompt("Copie o convite:", text); }
    };
    $("liberarForm").reset();
    await loadTests();
  });

  await Promise.all([loadTests(), loadOpinions()]);
})();
