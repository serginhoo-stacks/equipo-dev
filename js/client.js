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

  async function request(mode, message = "", extra = {}) {
    const base = workerUrl();
    if (!base) throw new Error("A URL do Worker ainda não foi configurada em js/config.js.");
    if (!window.banco?.auth) throw new Error("Não foi possível iniciar a conexão segura com o SmartInspect.");

    const { data, error } = await window.banco.auth.getSession();
    const token = data?.session?.access_token;
    if (error || !token) throw new Error("Sua sessão expirou. Entre novamente no SmartInspect.");

    const payload = { ...extra, modo: mode };
    const selectedCompanyId = mode === "suporte" ? "" : companyId();
    if (selectedCompanyId) payload.empresaId = selectedCompanyId;
    if (mode === "chat") payload.mensagem = message;

    const body = JSON.stringify(payload);
    let response;
    try {
      response = await fetch(base, {
        method: "POST",
        // A pergunta chega ao servidor mesmo se a pessoa trocar de tela logo depois de enviar.
        keepalive: mode === "chat" && body.length < 15_000,
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`
        },
        body
      });
    } catch {
      const error = new Error("Não foi possível falar com a Nexora. Confira sua internet e tente de novo.");
      error.semConexao = true;
      throw error;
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

  window.SmartInspectNexora = Object.freeze({ request, companyId });
})();
