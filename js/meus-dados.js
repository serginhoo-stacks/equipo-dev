/* Seus dados e assinatura: baixar dados, cancelar assinatura e excluir conta. */
(() => {
  "use strict";
  const db = window.banco;
  const $ = (id) => document.getElementById(id);
  if (!db?.auth || !$("meusDados")) return;

  const say = (id, text, error = false) => {
    const target = $(id);
    target.textContent = text;
    target.classList.toggle("error-text", error);
  };

  async function currentUser() {
    const { data, error } = await db.auth.getUser();
    if (error || !data?.user) throw new Error("Sua sessão expirou. Entre novamente.");
    return data.user;
  }

  async function companyIds(user) {
    const { data, error } = await db.from("membros_empresa").select("empresa_id").eq("usuario_id", user.id).eq("ativo", true);
    if (error) throw error;
    return (data || []).map((row) => row.empresa_id);
  }

  async function nexora(mode, companyId) {
    const base = String(window.SMARTINSPECT_AI_WORKER_URL || "").replace(/\/+$/, "");
    const { data } = await db.auth.getSession();
    const response = await fetch(base, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${data?.session?.access_token || ""}` },
      body: JSON.stringify({ modo: mode, empresaId: companyId }),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.erro || "Nexora indisponível.");
    return result;
  }

  async function openTicket(user, subject, message) {
    const { error } = await db.from("solicitacoes_suporte").insert({
      usuario_id: user.id,
      nome: user.user_metadata?.nome || user.user_metadata?.full_name || user.email,
      email: user.email,
      assunto: subject,
      mensagem: message,
      status: "pendente",
      lido_adm: false,
    });
    if (error) throw error;
  }

  async function collect(user, onProgress) {
    const missing = [];
    let done = 0, total = 12;
    const step = () => onProgress?.(++done / total);
    const read = async (label, query) => {
      try {
        const { data, error } = await query;
        if (error) throw error;
        return data;
      } catch (error) {
        console.warn(`Exportação: ${label} não foi lido.`, error);
        missing.push(label);
        return null;
      } finally {
        step();
      }
    };
    const own = (table) => db.from(table).select("*").eq("usuario_id", user.id);
    const [perfil, empresas, convites, solicitacoes, chamados, notificacoes, presenca, aceites, opinioes, pessoais, registros, assinados, anuncios, mensagensChat, registrosObra, checklists] = await Promise.all([
      read("perfil", db.rpc("perfil_obter_meu")),
      read("vínculos com empresas", db.from("membros_empresa").select("empresa_id,cargo,ativo,empresa:empresas(nome)").eq("usuario_id", user.id)),
      read("convites", db.from("convites_empresa").select("id,empresa_id,email,status").eq("email", user.email || "")),
      read("solicitações de vínculo", own("solicitacoes_empresa")),
      read("chamados de suporte", own("solicitacoes_suporte")),
      read("notificações", own("notificacoes")),
      read("último acesso", own("presenca_equipe")),
      read("aceites", own("aceites")),
      read("opiniões", own("opinioes")),
      read("CPF e data de nascimento", own("perfil_dados_pessoais")),
      read("registros profissionais", own("registros_profissionais")),
      read("documentos assinados", db.from("documentos_tecnicos").select("*").eq("engenheiro_id", user.id)),
      read("anúncios de produtos", db.from("fornecedores").select("*,produtos:fornecedor_produtos(*)").eq("dono_id", user.id)),
      read("mensagens do chat", db.from("conversa_mensagens").select("*").eq("autor_id", user.id)),
      read("registros da obra", db.from("registros_obra").select("*").eq("autor_id", user.id)),
      read("checklists", db.from("checklists").select("*,itens:checklist_itens(*)").eq("autor_id", user.id)),
    ]);
    const ticketIds = (chamados || []).map((ticket) => ticket.id);
    const mensagens = ticketIds.length
      ? await read("mensagens de suporte", db.from("suporte_mensagens").select("*").in("chamado_id", ticketIds))
      : [];
    const conversas = [];
    total = 18 + (empresas || []).filter((item) => item.ativo).length;
    for (const company of (empresas || []).filter((item) => item.ativo)) {
      try {
        const result = await nexora("exportar_historico", company.empresa_id);
        conversas.push({ empresa_id: company.empresa_id, mensagens: result.historico || [] });
      } catch (error) {
        console.warn("Exportação: conversa da Nexora não foi lida.", error);
        if (!missing.includes("conversas com a Nexora")) missing.push("conversas com a Nexora");
      }
      step();
    }
    return {
      missing,
      content: {
        gerado_em: new Date().toISOString(),
        conta: { id: user.id, email: user.email, criada_em: user.created_at, ultimo_login: user.last_sign_in_at, dados_do_cadastro: user.user_metadata },
        perfil, empresas, convites, solicitacoes_de_vinculo: solicitacoes, chamados_de_suporte: chamados,
        mensagens_de_suporte: mensagens, notificacoes, ultimo_acesso: presenca, aceites, opinioes, cpf_e_nascimento: pessoais, anuncios_de_produtos: anuncios, mensagens_do_chat: mensagensChat, registros_da_obra: registrosObra, checklists, registros_profissionais: registros, documentos_para_assinar: assinados, conversas_com_a_nexora: conversas,
        nao_incluidos: missing,
      },
    };
  }

  $("baixarDados").addEventListener("click", async (event) => {
    const button = event.currentTarget;
    button.disabled = true;
    say("meusDadosStatus", "Reunindo seus dados…");
    const bar = window.SmartInspectEfeitos?.progresso(button);
    try {
      const { content, missing } = await collect(await currentUser(), bar?.set);
      await bar?.end();
      const url = URL.createObjectURL(new Blob([JSON.stringify(content, null, 2)], { type: "application/json" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = `meus-dados-smartinspect-${new Date().toISOString().slice(0, 10)}.json`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      say("meusDadosStatus", missing.length
        ? `Arquivo gerado, mas faltou: ${missing.join(", ")}. Peça essa parte pelo suporte.`
        : "Arquivo gerado com todos os seus dados.", missing.length > 0);
    } catch (error) {
      void bar?.end(false);
      say("meusDadosStatus", error.message || "Não foi possível gerar o arquivo.", true);
    } finally {
      button.disabled = false;
    }
  });

  // A opção só aparece quando o registro de aceites existe no banco.
  async function loadMarketing() {
    const { data: session } = await db.auth.getSession();
    const id = session?.session?.user?.id;
    if (!id) return;
    const { data, error } = await db.from("aceites").select("aceito").eq("usuario_id", id).eq("tipo", "marketing").order("id", { ascending: false }).limit(1);
    if (error) { console.warn("Preferência de marketing indisponível:", error); return; }
    $("marketingAceito").checked = data?.[0]?.aceito === true;
    $("marketingOpcao").hidden = false;
  }
  loadMarketing().catch((error) => console.warn("Preferência de marketing indisponível:", error));

  $("marketingAceito").addEventListener("change", async (event) => {
    const input = event.currentTarget;
    const wanted = input.checked;
    input.disabled = true;
    try {
      const { error } = await db.rpc("definir_marketing", { p_aceita: wanted });
      if (error) throw error;
      say("meusDadosStatus", wanted ? "Pronto. Você vai receber novidades por e-mail." : "Pronto. Você não vai mais receber novidades por e-mail.");
    } catch (error) {
      console.warn("Preferência de marketing não foi salva:", error);
      input.checked = !wanted;
      say("meusDadosStatus", "A preferência não foi salva. Tente de novo ou peça pelo suporte.", true);
    } finally {
      input.disabled = false;
    }
  });

  document.querySelectorAll("[data-fechar]").forEach((button) => button.addEventListener("click", () => button.closest("dialog").close()));
  $("abrirCancelamento").addEventListener("click", () => { say("cancelarStatus", ""); $("cancelarDialog").showModal(); });
  $("abrirExclusao").addEventListener("click", () => { say("excluirStatus", ""); $("excluirForm").reset(); $("excluirDialog").showModal(); });

  // Quem entra só com o Google não tem senha aqui: a confirmação é ter entrado há pouco.
  const usesPassword = (user) => (user?.app_metadata?.providers || ["email"]).includes("email");
  db.auth.getSession().then(({ data }) => {
    if (!data?.session?.user || usesPassword(data.session.user)) return;
    $("excluirSenhaCampo").hidden = true;
    $("excluirSenha").required = false;
  }).catch((error) => console.warn("Não foi possível ler a sessão:", error));

  $("cancelarForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    const button = event.submitter;
    button.disabled = true;
    try {
      const when = new Date().toLocaleString("pt-BR");
      await openTicket(await currentUser(), "Cancelamento de assinatura", `Pedido de cancelamento da assinatura feito pelo painel em ${when}. Verificar se está no prazo de 7 dias para reembolso.`);
      $("cancelarDialog").close();
      say("meusDadosStatus", `Pedido de cancelamento registrado em ${when}. Acompanhe em Suporte.`);
    } catch (error) {
      say("cancelarStatus", `O pedido não foi registrado. ${error.message || ""} Tente de novo ou use o WhatsApp (81) 98626-5652.`, true);
    } finally {
      button.disabled = false;
    }
  });

  function clearBrowser() {
    for (const store of [localStorage, sessionStorage]) {
      Object.keys(store).filter((key) => key === "usuario" || /^(smartinspect:|sb-)/.test(key)).forEach((key) => store.removeItem(key));
    }
  }

  $("excluirForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    const button = event.submitter;
    if ($("excluirPalavra").value.trim().toUpperCase() !== "EXCLUIR") {
      say("excluirStatus", "Digite EXCLUIR para confirmar.", true);
      return;
    }
    button.disabled = true;
    say("excluirStatus", "Confirmando seu acesso…");
    try {
      const user = await currentUser();
      const { error: passwordError } = usesPassword(user)
        ? await db.auth.signInWithPassword({ email: user.email, password: $("excluirSenha").value })
        : { error: null };
      if (passwordError) {
        say("excluirStatus", "Senha incorreta. Nada foi apagado.", true);
        return;
      }
      say("excluirStatus", "Excluindo sua conta…");
      const companies = await companyIds(user).catch(() => []);
      for (const companyId of companies) {
        await nexora("apagar_historico", companyId).catch((error) => console.warn("Histórico da Nexora não foi apagado agora; ele expira em 30 dias.", error));
      }
      const { error } = await db.rpc("excluir_minha_conta");
      if (error && /CONFIRME_O_ACESSO/.test(error.message || "")) {
        say("excluirStatus", "Por segurança, saia, entre de novo e exclua a conta em até 10 minutos. Ela ainda não foi apagada.", true);
        return;
      }
      if (error) {
        console.warn("Exclusão automática indisponível:", error);
        await openTicket(user, "Exclusão de conta e dados", `Pedido de exclusão feito pelo painel em ${new Date().toLocaleString("pt-BR")}. Motivo de não ter sido automático: ${error.message}`);
        $("excluirDialog").close();
        const ownsCompany = /EMPRESA_SEM_OUTRO_PROPRIETARIO/.test(error.message || "");
        say("meusDadosStatus", ownsCompany
          ? "Sua conta ainda existe: você é a única pessoa proprietária de uma empresa. Registramos o pedido e o suporte vai combinar o destino dela com você."
          : "Sua conta ainda existe. Registramos o pedido de exclusão e o suporte vai concluí-lo. Acompanhe em Suporte.", true);
        return;
      }
      clearBrowser();
      window.location.replace("./index.html");
    } catch (error) {
      say("excluirStatus", error.message || "Não foi possível excluir a conta.", true);
    } finally {
      $("excluirSenha").value = "";
      button.disabled = false;
    }
  });
})();
