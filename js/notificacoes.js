/* SmartInspect Notifications: fonte única de dados para painel pessoal e ERP. */
(function (global) {
  "use strict";

  async function currentProfile(db) {
    if (!db?.auth || typeof db.from !== "function") return null;
    const { data: authData, error: authError } = await db.auth.getUser();
    if (authError || !authData?.user) return null;
    let profile = null;
    const { data, error } = await db.rpc("perfil_obter_meu");
    if (!error) profile = Array.isArray(data) ? data[0] || null : data;
    return { ...(profile || {}), id: authData.user.id, auth_id: authData.user.id, email: profile?.email || authData.user.email };
  }

  async function list(db, profileId, options = {}) {
    if (!db?.from || !profileId) return [];
    let query = db.from("notificacoes").select("*").eq("user_id", profileId).order("criada_em", { ascending: false });
    if (options.limit) query = query.limit(options.limit);
    const { data, error } = await query;
    if (error) throw error;
    // A tabela guarda os avisos do sistema e os do ERP em colunas diferentes.
    return (data || []).map((item) => ({
      ...item,
      mensagem: item.mensagem || item.corpo || "",
      lida: item.lida === true || Boolean(item.lida_em),
      criado_em: item.criado_em || item.criada_em
    }));
  }

  function normalize(value) {
    return String(value || "")
      .toLocaleLowerCase("pt-BR")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");
  }

  const TYPES = {
    chat_message: ["mensagem", "Mensagem", '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12a8 8 0 0 1-8 8H4l2-3.200A8 8 0 1 1 21 12ZM9 11h7M9 14h4"></path></svg>'],
    call_audio: ["ligacao", "Ligação", '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h4l2 5-2.500 1.500a11 11 0 0 0 5 5L16 12l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 4 5a2 2 0 0 1 2-2Z"></path></svg>'],
    call_video: ["ligacao", "Ligação de vídeo", '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7h12v10H3zM15 11l6-3v8l-6-3"></path></svg>'],
  };

  function notificationMeta(notification = {}) {
    const type = TYPES[notification.tipo];
    if (type) return { key: type[0], label: type[1], priority: "informativo", icon: type[2] };
    const source = normalize([
      notification.categoria,
      notification.prioridade,
      notification.titulo,
      notification.mensagem,
      notification.problema,
    ].join(" "));

    if (/recusad|rejeitad/.test(source)) {
      return {
        key: "recusado",
        label: "Recusado",
        priority: "critico",
        icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"></circle><path d="m9 9 6 6m0-6-6 6"></path></svg>',
      };
    }

    if (/nao conforme|reprovad|irregular/.test(source)) {
      return {
        key: "nao-conforme",
        label: "Não conforme",
        priority: "critico",
        icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 9 17H3L12 3Z"></path><path d="M12 8v5M12 16h.01"></path></svg>',
      };
    }

    if (/nova inspecao|inspecao criada|inspecao agendada/.test(source)) {
      return {
        key: "nova-inspecao",
        label: "Nova inspeção",
        priority: "informativo",
        icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5h6M9 3h6a2 2 0 0 1 2 2v1h2v15H5V6h2V5a2 2 0 0 1 2-2Z"></path><path d="M12 10v5M9.5 12.5h5"></path></svg>',
      };
    }

    if (/aprovad|concluid|resolvid|finalizad/.test(source)) {
      return {
        key: "concluido",
        label: "Concluído",
        priority: "concluido",
        icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"></circle><path d="m8 12 2.5 2.5L16 9"></path></svg>',
      };
    }

    if (/pendente|aguardando|atencao|atenção/.test(source)) {
      return {
        key: "atencao",
        label: "Atenção",
        priority: "atencao",
        icon: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"></circle><path d="M12 7v5M12 16h.01"></path></svg>',
      };
    }

    const priority = /crit|urg/.test(source) ? "critico" : /atenc|pend|aguard/.test(source) ? "atencao" : /concl|resolv/.test(source) ? "concluido" : "informativo";
    const fallback = {
      critico: ["Crítico", '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 9 17H3L12 3Z"></path><path d="M12 8v5M12 16h.01"></path></svg>'],
      atencao: ["Atenção", '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"></circle><path d="M12 7v5M12 16h.01"></path></svg>'],
      concluido: ["Concluído", '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"></circle><path d="m8 12 2.5 2.5L16 9"></path></svg>'],
      informativo: ["Informativo", '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"></path></svg>'],
    }[priority];
    return { key: priority, label: fallback[0], priority, icon: fallback[1] };
  }

  async function change(query) {
    const { error } = await query;
    if (error) throw error;
  }
  const readNow = () => ({ lida: true, lida_em: new Date().toISOString() });
  const markRead = (db, id) => change(db.from("notificacoes").update(readNow()).eq("id", id));
  const markAllRead = (db, userId) => change(db.from("notificacoes").update(readNow()).eq("user_id", userId).is("lida_em", null));

  async function remove(db, id) {
    const { data, error } = await db.from("notificacoes").delete().eq("id", id).select("id");
    if (error || !data?.length) throw error || new Error("Nada foi excluído.");
  }

  // Endereço da tela ligada ao aviso. Só aceita páginas do próprio sistema.
  const inErp = /\/ERP[23]?\//.test(global.location.pathname);
  function link(item) {
    const target = String(item.dados?.link || "");
    if (item.tipo === "company_invite") return inErp ? "../painel-pessoal.html" : "";
    if (!/^[a-z_]+\.html(\?id=\d+)?$/i.test(target)) return "";
    if (/^(suporte|testes|Atendimento)\.html$/.test(target)) return (inErp ? "../" : "./") + target;
    const company = String(item.dados?.empresa_id || "");
    if (!/^[0-9a-f-]{36}$/i.test(company)) return "";
    // Estas telas não existem na pasta ERP. A ERP2 leva quem é do Empresarial para a ERP3.
    const onlyPlan = /^(chat|checklist|registros)\.html/.test(target) && !/\/ERP[23]\//.test(global.location.pathname);
    return `${onlyPlan ? `${inErp ? "../" : "./"}ERP2/` : inErp ? "" : "./ERP/"}${target}${target.includes("?") ? "&" : "?"}empresa_id=${company}`;
  }

  /* Aviso no dispositivo, com o site aberto. O celular só aceita avisos feitos pelo arquivo avisos-sw.js. */
  const root = inErp ? "../" : "./";
  const supported = "Notification" in global;
  const worker = () => navigator.serviceWorker ? navigator.serviceWorker.register(`${root}avisos-sw.js`).then(() => navigator.serviceWorker.ready) : Promise.reject(new Error("Sem suporte"));

  async function showOnDevice(item) {
    if (!supported || Notification.permission !== "granted") return;
    // Quem está com o chat na frente já vê a mensagem chegar.
    if (item.tipo === "chat_message" && !document.hidden && /\/chat(\.html)?$/.test(global.location.pathname)) return;
    const options = {
      body: item.mensagem,
      icon: new URL(`${root}imagens/logo.png`, global.location.href).href,
      tag: String(item.id),
      data: { url: new URL(link(item) || `${root}painel-pessoal.html`, global.location.href).href },
    };
    try {
      await (await worker()).showNotification(item.titulo, options);
    } catch (error) {
      console.warn("Aviso no dispositivo indisponível:", error);
    }
  }

  function bindPermission(button, message) {
    const render = () => {
      const permission = supported && navigator.serviceWorker && global.isSecureContext ? Notification.permission : "unsupported";
      button.disabled = permission !== "default";
      button.textContent = { granted: "Avisos ativados", denied: "Avisos bloqueados", default: "Ativar avisos neste aparelho", unsupported: "Avisos indisponíveis" }[permission];
      message.textContent = {
        granted: "Os avisos aparecem enquanto o SmartInspect estiver aberto.",
        denied: "Você bloqueou os avisos. Para mudar, abra as permissões deste site no navegador.",
        default: "Receba os avisos mesmo quando estiver em outra aba.",
        unsupported: "Este navegador não mostra avisos.",
      }[permission];
    };
    render();
    button.addEventListener("click", async () => {
      button.disabled = true;
      try {
        if (await Notification.requestPermission() === "granted") await showOnDevice({ id: "teste", titulo: "Avisos ativados", mensagem: "Os próximos avisos aparecem aqui." });
      } catch (error) {
        console.warn("Permissão de avisos não concedida:", error);
      }
      render();
    });
  }

  /* Acompanha os avisos de uma pessoa. Uma só ligação por página, com várias telas ouvindo. */
  const listeners = new Set();
  let watching = null;
  let latest = null;
  const SEEN = "smartinspect:ultimo-aviso";
  const readSeen = () => { try { return localStorage.getItem(SEEN) || ""; } catch { return ""; } };
  const saveSeen = (value) => { try { localStorage.setItem(SEEN, value); } catch { /* armazenamento opcional */ } };

  function watch(db, userId, onChange) {
    listeners.add(onChange);
    if (watching) {
      if (latest) onChange(latest);
      return watching.refresh;
    }
    const refresh = async () => {
      try {
        latest = await list(db, userId, { limit: 100 });
      } catch (error) {
        console.warn("Não foi possível atualizar os avisos:", error?.message || error);
        listeners.forEach((listener) => listener(null));
        return;
      }
      const newest = latest[0]?.criada_em || "";
      const seen = readSeen();
      // Na primeira vez, o que já existia não vira aviso.
      if (seen) latest.filter((item) => !item.lida && Date.parse(item.criada_em) > Date.parse(seen)).slice(0, 3).forEach(showOnDevice);
      if (!seen || Date.parse(newest) > Date.parse(seen)) saveSeen(newest || new Date().toISOString());
      listeners.forEach((listener) => listener(latest));
    };
    watching = { refresh };
    if (global.isSecureContext) worker().catch(() => {});
    db.channel(`avisos-${userId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "notificacoes", filter: `user_id=eq.${userId}` }, refresh)
      .subscribe();
    // Reserva para quando a ligação em tempo real cair.
    setInterval(() => { if (!document.hidden) void refresh(); }, 60000);
    document.addEventListener("visibilitychange", () => { if (!document.hidden) void refresh(); });
    void refresh();
    return refresh;
  }

  global.SmartInspectNotifications = { currentProfile, notificationMeta, watch, markRead, markAllRead, remove, link, bindPermission, showOnDevice };
})(window);
