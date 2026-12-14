(() => {
  "use strict";

  const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  function workerUrl() {
    return String(window.SMARTINSPECT_AI_WORKER_URL || "").trim().replace(/\/+$/, "");
  }

  function companyId() {
    const params = new URLSearchParams(window.location.search);
    const candidate = String(window.smartInspectCompanyId || params.get("empresa_id") || params.get("empresa") ||
      localStorage.getItem("smartinspect:empresa_id") || "").trim();
    return UUID_RE.test(candidate) ? candidate : "";
  }

  async function request(mode, message = "", support = {}) {
    const base = workerUrl();
    if (!base) throw new Error("A URL do Worker ainda não foi configurada em js/config.js.");
    if (!window.banco?.auth) throw new Error("Não foi possível iniciar a conexão segura com o SmartInspect.");

    const { data, error } = await window.banco.auth.getSession();
    const token = data?.session?.access_token;
    if (error || !token) throw new Error("Sua sessão expirou. Entre novamente no SmartInspect.");

    let payload;
    if (mode === "suporte") {
      const ticketId = String(support.ticketId || "").trim();
      if (!UUID_RE.test(ticketId)) throw new Error("O ticket está sem um ID válido. Atualize a página e tente novamente.");
      const supportMessage = String(message || support.mensagem || "").trim();
      payload = { modo: mode, ticketId, mensagem: supportMessage };
    } else {
      payload = { modo: mode };
      const selectedCompanyId = companyId();
      if (selectedCompanyId) payload.empresaId = selectedCompanyId;
    }
    if (mode === "chat") payload.mensagem = message;
    if (mode === "suporte" && support.mensagemId) payload.mensagemId = support.mensagemId;

    let response;
    try {
      response = await fetch(base, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify(payload)
      });
    } catch {
      throw new Error("Não foi possível conectar ao Worker da Nexora. Verifique a configuração e tente novamente.");
    }

    let result;
    try { result = await response.json(); }
    catch { throw new Error("A Nexora retornou uma resposta inválida."); }

    if (!response.ok) {
      const errorMessage = result?.selecionarEmpresa
        ? "Selecione uma empresa no ERP antes de usar a Nexora."
        : result?.erro || "Não foi possível concluir a solicitação.";
      const error = new Error(errorMessage);
      error.status = response.status;
      error.data = result;
      throw error;
    }
    return result;
  }

  window.SmartInspectNexora = Object.freeze({ request });
})();
