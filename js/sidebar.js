(() => {
  "use strict";

  // Animações do ERP: todas as telas com menu lateral recebem daqui.
  const effects = document.createElement("script");
  effects.src = new URL("../js/efeitos.js", window.location.href).href;
  document.head.append(effects);

  const HOST_SELECTOR = ".menu-container";
  const SIDEBAR_URL = new URL("../componentes/sidebar.html", window.location.href);
  const LOGIN_URL = new URL("../login.html", window.location.href);
  const DRAWER_SEED = "7q4x-3914";
  const COLLAPSED_KEY = "smartinspect:erp-sidebar-collapsed";

  // O que cada cargo do banco mostra na tela.
  const ROLE_NAMES = { owner: "Dono", admin: "Gerente", gestor: "Supervisor", colaborador: "Funcionário", contratante: "Contratante da obra", engenheiro: "Supervisor", inspetor: "Funcionário" };
  window.smartInspectNomeDoCargo = (role) => ROLE_NAMES[String(role || "").toLowerCase()] || "Membro";
  // Páginas que funcionam sem empresa selecionada.
  const NO_COMPANY = /\/(suporte|perfil|nova-senha|configuracoes|notificacoes)(\.html)?$/i;
  let finishRole;
  window.smartInspectCargo = new Promise((resolve) => { finishRole = resolve; });
  // Marca o cargo na página, para o estilo esconder o que ele não usa. Quem decide de verdade é o banco.
  function informRole(role) {
    const page = document.documentElement;
    if (role) page.dataset.cargo = role;
    page.toggleAttribute("data-gere", ["owner", "admin", "gestor", "engenheiro"].includes(role));
    page.toggleAttribute("data-pessoas", ["owner", "admin"].includes(role));
    finishRole(role);
  }
  // Telas de cadastro que só dono, gerente e supervisor usam, e para onde os outros cargos voltam.
  const MANAGER_PAGES = { nova_obra: "obras", novo_imovel: "imoveis", novo_estoque: "estoque", movimentar_estoque: "estoque" };

  // Cada plano tem a própria pasta: ERP (Autônomo), ERP2 (Micro-empresarial) e ERP3 (Empresarial).
  // Teste gratuito e empresa sem plano ativo usam a ERP.
  function planFolder(plan) {
    const name = plan.situacao === "ativa" ? String(plan.plano || "").toLowerCase() : "";
    if (name.includes("micro")) return "ERP2";
    return name.includes("empresarial") ? "ERP3" : "ERP";
  }

  // Telas que só existem nas pastas ERP2 e ERP3. Na ERP, elas levam ao Dashboard.
  const PLAN_PAGES = /\/(chat|checklist|registros|calculadora)(\.html)?$/i;
  const inPlanFolder = /\/ERP[23]\//.test(window.location.pathname);

  // Confere se a pessoa participa da empresa aberta. Se só tiver uma, abre essa.
  // Devolve true quando a página vai ser trocada.
  async function resolveCompany(userId) {
    const { data, error } = await window.banco.from("membros_empresa").select("empresa_id,cargo").eq("usuario_id", userId).eq("ativo", true);
    if (error) {
      console.warn("Não foi possível conferir a empresa:", error.message);
      informRole(null);
      return false;
    }
    const current = (data || []).find((item) => item.empresa_id === window.smartInspectCompanyId);
    if (current?.cargo === "contratante" && !NO_COMPANY.test(window.location.pathname)) {
      informRole(current.cargo);
      window.location.replace(new URL(`../acompanhar.html?empresa_id=${current.empresa_id}`, window.location.href).href);
      return true;
    }
    const back = MANAGER_PAGES[window.location.pathname.split("/").pop().replace(/\.html$/, "")];
    if (current && back && ["colaborador", "inspetor"].includes(current.cargo)) {
      window.location.replace(new URL(`${back}.html?empresa_id=${current.empresa_id}`, window.location.href).href);
      return true;
    }
    if (current && !NO_COMPANY.test(window.location.pathname)) {
      const { data: plan } = await window.banco.rpc("minha_assinatura", { p_empresa_id: current.empresa_id });
      // Só é "false" depois do arquivo 12 do banco. Até lá, todas as empresas entram.
      if (plan?.[0]?.liberada === false) {
        informRole(current.cargo);
        window.location.replace(new URL(`../painel-pessoal.html?assinar=${current.empresa_id}`, window.location.href).href);
        return true;
      }
      // Quem abre a pasta de outro plano vai para a mesma tela na pasta certa.
      if (plan?.[0]) {
        const target = new URL(window.location.href);
        target.pathname = target.pathname.replace(/\/ERP[23]?\/(?=[^/]*$)/, `/${planFolder(plan[0])}/`);
        if (target.pathname !== window.location.pathname) {
          if (/\/ERP\//.test(target.pathname) && PLAN_PAGES.test(target.pathname)) {
            target.pathname = target.pathname.replace(PLAN_PAGES, "/dashboard.html");
            target.searchParams.delete("id");
          }
          window.location.replace(target.href);
          return true;
        }
        if (plan[0].situacao === "ativa" && plan[0].plano) window.smartInspectPlano = plan[0].plano;
      }
    }
    if (current || NO_COMPANY.test(window.location.pathname)) {
      informRole(current?.cargo || null);
      return false;
    }
    try { localStorage.removeItem("smartinspect:empresa_id"); } catch { /* storage opcional */ }
    if (data?.length === 1) {
      const target = new URL(window.location.href);
      // O registro que estava no endereço era de outra empresa.
      target.search = "";
      target.searchParams.set("empresa_id", data[0].empresa_id);
      window.location.replace(target.href);
    } else {
      window.location.replace(new URL("../painel-pessoal.html", window.location.href).href);
    }
    return true;
  }

  // Nenhuma página do ERP aparece antes de confirmar a sessão.
  document.documentElement.style.visibility = "hidden";
  (async () => {
    try {
      const { data, error } = await window.banco.auth.getUser();
      if (error || !data?.user) throw error || new Error("Sem sessão");
      if (await resolveCompany(data.user.id)) return;
      document.documentElement.style.visibility = "";
    } catch (error) {
      informRole(null);
      if (error && /fetch|network/i.test(String(error.message || error.name))) {
        document.body.textContent = "Sem conexão para confirmar seu acesso. Atualize a página.";
        document.documentElement.style.visibility = "";
        return;
      }
      window.location.replace(LOGIN_URL.href);
    }
  })();

  // Deixa o contexto disponível para scripts inline que executam antes do DOMContentLoaded.
  window.smartInspectCompanyId = new URLSearchParams(window.location.search).get("empresa_id") ||
    new URLSearchParams(window.location.search).get("empresa") ||
    (() => { try { return localStorage.getItem("smartinspect:empresa_id") || ""; } catch { return ""; } })();

  function readCachedUser() {
    try {
      return JSON.parse(localStorage.getItem("usuario") || "null");
    } catch {
      return null;
    }
  }

  function currentCompanyId() {
    const params = new URLSearchParams(window.location.search);
    const fromUrl = params.get("empresa_id") || params.get("empresa") || "";
    if (fromUrl) {
      try { localStorage.setItem("smartinspect:empresa_id", fromUrl); } catch { /* storage opcional */ }
      window.smartInspectCompanyId = fromUrl;
      return fromUrl;
    }
    let saved = "";
    try { saved = localStorage.getItem("smartinspect:empresa_id") || ""; } catch { /* storage opcional */ }
    window.smartInspectCompanyId = saved;
    return saved;
  }

  function resolveAvatarUrl(value) {
    const path = String(value || "").trim();
    if (!path) return "";
    try {
      const url = new URL(path);
      return ["http:", "https:"].includes(url.protocol) ? url.href : "";
    } catch {
      const cleanPath = path.replace(/^\/+/, "");
      const storage = window.banco?.storage;
      if (!storage || cleanPath.includes("..")) return "";
      return storage.from("avatars-perfil").getPublicUrl(cleanPath)?.data?.publicUrl || "";
    }
  }

  function addCompanyContext(root) {
    const companyId = currentCompanyId();
    if (!companyId) return;

    root.querySelectorAll("a[data-company-context]").forEach((link) => {
      const target = new URL(link.getAttribute("href"), window.location.href);
      target.searchParams.delete("empresa");
      target.searchParams.set("empresa_id", companyId);
      link.href = `${target.pathname}${target.search}${target.hash}`;
      if (link.title === "") link.title = link.textContent.trim();
    });

    const label = root.querySelector("[data-sidebar-company]");
    if (label) label.textContent = "Carregando empresa…";
  }

  function setProfile(root, profile, authUser, cargo) {
    const cached = readCachedUser() || {};
    const user = profile || cached;
    const name = String(user.nome || user.name || authUser?.user_metadata?.nome || authUser?.email?.split("@")[0] || "Usuário").trim();
    const role = cargo ? window.smartInspectNomeDoCargo(cargo) : "Conta conectada";
    const nameElement = root.querySelector("[data-sidebar-user-name]");
    const roleElement = root.querySelector("[data-sidebar-user-role]");
    const avatar = root.querySelector("[data-sidebar-avatar]");

    if (nameElement) nameElement.textContent = name || "Usuário";
    if (roleElement) roleElement.textContent = role || "Conta conectada";
    if (avatar) {
      const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toLocaleUpperCase("pt-BR") || "U";
      const fotoUrl = resolveAvatarUrl(user.foto_url || user.avatar_url);
      if (fotoUrl) {
        const image = document.createElement("img");
        image.src = fotoUrl;
        image.alt = "";
        image.referrerPolicy = "no-referrer";
        image.onerror = () => { avatar.replaceChildren(document.createTextNode(initials)); };
        avatar.replaceChildren(image);
      } else {
        avatar.textContent = initials;
      }
    }
  }

  async function loadAccountFromDatabase(root) {
    const db = window.banco;
    if (!db?.auth || typeof db.from !== "function") {
      setProfile(root, null, null);
      return null;
    }

    try {
      const { data: authResult, error: authError } = await db.auth.getUser();
      if (authError || !authResult?.user) {
        setProfile(root, null, null);
        return null;
      }

      let profile = null;
      const { data, error } = await db.rpc("perfil_obter_meu");
      if (!error) {
        profile = Array.isArray(data) ? data[0] || null : data;
      } else {
        // O Auth continua sendo um fallback válido caso a RPC ainda não esteja publicada.
        console.warn("Não foi possível carregar perfil_obter_meu; usando dados do Auth:", error.message);
      }

      setProfile(root, profile, authResult.user, await window.smartInspectCargo);
      return { profile, authUser: authResult.user };
    } catch (error) {
      console.warn("Falha ao carregar o perfil da conta:", error);
      setProfile(root, null, null);
      return null;
    }
  }

  async function loadCompanyName(root) {
    const companyId = currentCompanyId();
    const label = root.querySelector("[data-sidebar-company]");
    if (!label) return;
    if (!companyId) {
      label.textContent = "Selecione uma empresa";
      return;
    }

    try {
      const db = window.banco;
      if (!db?.from) throw new Error("Cliente Supabase indisponível");
      const { data, error } = await db.from("empresas").select("id,nome").eq("id", companyId).maybeSingle();
      if (error) throw error;
      label.textContent = data?.nome || "Empresa em uso";
      await window.smartInspectCargo;
      const planLabel = root.querySelector("[data-sidebar-plan]");
      if (planLabel && window.smartInspectPlano) planLabel.textContent = `PLANO ${window.smartInspectPlano.toLocaleUpperCase("pt-BR")}`;
    } catch (error) {
      console.warn("Não foi possível carregar o nome da empresa:", error?.message || error);
      label.textContent = "Empresa em uso";
    }
  }

  window.smartInspectFoto = resolveAvatarUrl;

  // O mesmo arquivo serve o painel pessoal, a página de notificações e este contador.
  function loadNotificationsScript() {
    if (window.SmartInspectNotifications) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = new URL("../js/notificacoes.js", window.location.href).href;
      script.onload = resolve;
      script.onerror = () => reject(new Error("notificacoes.js não carregou"));
      document.head.append(script);
    });
  }

  async function watchNotifications(root, account) {
    const badge = root.querySelector("#badgeNotificacoes");
    if (!badge || !account?.authUser?.id) return;
    try {
      await loadNotificationsScript();
      window.SmartInspectNotifications.watch(window.banco, account.authUser.id, (items) => {
        if (!items) return;
        const unread = items.filter((item) => !item.lida).length;
        badge.textContent = unread > 99 ? "99+" : String(unread);
        badge.hidden = unread === 0;
        const chatBadge = root.querySelector("#badgeChat");
        const chats = items.filter((item) => !item.lida && item.tipo === "chat_message" && item.dados?.empresa_id === window.smartInspectCompanyId).length;
        chatBadge.textContent = chats > 99 ? "99+" : String(chats);
        chatBadge.hidden = chats === 0;
      });
    } catch (error) {
      console.warn("Contador de notificações indisponível:", error?.message || error);
    }
  }

  function bindOpinion(root) {
    const dialog = root.querySelector("#opiniaoDialog");
    const form = root.querySelector("#opiniaoForm");
    const button = root.querySelector("#abrirOpiniao");
    if (!dialog || !form || !button) return;
    const status = root.querySelector("#opiniaoStatus");
    button.addEventListener("click", () => { status.textContent = ""; dialog.showModal(); });
    root.querySelector("#fecharOpiniao").addEventListener("click", () => dialog.close());
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      const submit = event.submitter;
      submit.disabled = true;
      const values = new FormData(form);
      const { error } = await window.banco.from("opinioes").insert({
        empresa_id: currentCompanyId() || null,
        nota: Number(values.get("nota")),
        falta: String(values.get("falta") || "").trim(),
        pagina: window.location.pathname.split("/").pop().replace(/\.html$/i, ""),
      });
      submit.disabled = false;
      if (error) {
        console.warn("Opinião não enviada:", error);
        status.textContent = "Não foi possível enviar. Tente de novo ou fale com o suporte.";
        return;
      }
      form.reset();
      status.textContent = "Opinião enviada. Obrigado por ajudar.";
    });
  }

  async function loadCompanyAndAccount(root) {
    const [account] = await Promise.all([
      loadAccountFromDatabase(root),
      loadCompanyName(root),
    ]);
    await watchNotifications(root, account);
  }

  function setActiveLink(root) {
    const currentPage = window.location.pathname.split("/").pop().replace(/\.html?$/i, "").toLowerCase();
    root.querySelectorAll(".erp-nav-link, .erp-nav-sublink").forEach((link) => {
      const pages = (link.dataset.pages || "").split(/\s+/).filter(Boolean);
      const active = pages.includes(currentPage);
      const label = link.querySelector("span:not(.erp-nav-badge)")?.textContent.trim() || link.textContent.trim();
      if (label) {
        link.title = label;
        link.setAttribute("aria-label", label);
      }
      if (active) {
        link.classList.add("active");
        link.setAttribute("aria-current", "page");
      } else {
        link.classList.remove("active");
        link.removeAttribute("aria-current");
      }
    });
  }

  function bindCollapse(root) {
    const button = root.querySelector("[data-sidebar-collapse]");
    if (!button) return;

    const isCollapsed = () => document.body.classList.contains("erp-sidebar-collapsed");
    const render = (collapsed, persist = true) => {
      document.body.classList.toggle("erp-sidebar-collapsed", collapsed);
      button.setAttribute("aria-expanded", String(!collapsed));
      button.setAttribute("aria-label", collapsed ? "Expandir menu" : "Recolher menu");
      button.title = collapsed ? "Expandir menu" : "Recolher menu";
      if (persist) {
        try { localStorage.setItem(COLLAPSED_KEY, collapsed ? "1" : "0"); } catch { /* preferência opcional */ }
      }
    };

    let saved = false;
    try { saved = localStorage.getItem(COLLAPSED_KEY) === "1"; } catch { /* preferência opcional */ }
    render(saved && window.innerWidth > 900, false);
    window.addEventListener("resize", () => {
      let preferred = false;
      try { preferred = localStorage.getItem(COLLAPSED_KEY) === "1"; } catch { /* preferência opcional */ }
      render(preferred && window.innerWidth > 900, false);
    });
    button.addEventListener("click", () => render(!isCollapsed()));
  }

  function bindDrawer(root) {
    const toggle = root.querySelector("[data-sidebar-toggle]");
    const closeButton = root.querySelector("[data-sidebar-close]");
    const backdrop = root.querySelector("[data-sidebar-backdrop]");
    const drawer = root.querySelector("#erpSidebar");

    const close = () => {
      document.body.classList.remove("erp-sidebar-open");
      if (toggle) toggle.setAttribute("aria-expanded", "false");
      if (backdrop) backdrop.hidden = true;
    };
    const open = () => {
      document.body.classList.add("erp-sidebar-open");
      if (toggle) toggle.setAttribute("aria-expanded", "true");
      if (backdrop) backdrop.hidden = false;
      closeButton?.focus();
    };

    toggle?.addEventListener("click", open);
    closeButton?.addEventListener("click", close);
    backdrop?.addEventListener("click", close);
    drawer?.querySelectorAll("a").forEach((link) => link.addEventListener("click", close));
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape") close();
    });
    window.addEventListener("resize", () => {
      if (window.innerWidth > 900) close();
    });
  }

  function preserveCompanyOnInternalLinks() {
    document.addEventListener("click", (event) => {
      const link = event.target.closest?.("a[href]");
      const companyId = currentCompanyId();
      if (!link || !companyId || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || link.target === "_blank") return;
      const target = new URL(link.href, window.location.href);
      if (target.origin !== window.location.origin || !/\/ERP[23]?\//.test(target.pathname) || !target.pathname.endsWith(".html")) return;
      if (target.pathname.endsWith("/perfil.html") || target.pathname.endsWith("/nova-senha.html")) return;
      if (!target.searchParams.has("empresa_id")) target.searchParams.set("empresa_id", companyId);
      link.href = `${target.pathname}${target.search}${target.hash}`;
    }, true);
  }

  function bindLogout(root) {
    const button = root.querySelector("[data-sidebar-logout]");
    if (!button) return;

    button.addEventListener("click", async () => {
      button.disabled = true;
      try {
        if (window.banco?.auth) {
          const { error } = await window.banco.auth.signOut();
          if (error) console.error("Não foi possível encerrar a sessão Supabase:", error);
        }
      } catch (error) {
        console.error("Erro ao sair da conta:", error);
      } finally {
        try { localStorage.removeItem("usuario"); } catch { /* storage indisponível */ }
        window.location.assign(LOGIN_URL.href);
      }
    });
  }

  async function loadSidebar(host) {
    try {
      const response = await fetch(SIDEBAR_URL, { credentials: "same-origin" });
      if (!response.ok) throw new Error(`Falha ao carregar a sidebar (${response.status})`);
      host.innerHTML = await response.text();

      const sidebar = host.querySelector(".erp-sidebar");
      if (!sidebar) throw new Error("O componente compartilhado não contém .erp-sidebar");

      document.body.classList.add("has-erp-sidebar");
      sidebar.dataset.seed = DRAWER_SEED;
      if (inPlanFolder) host.querySelectorAll("[data-plano-micro]").forEach((link) => { link.hidden = false; });
      addCompanyContext(host);
      setActiveLink(host);
      window.SmartInspectEfeitos?.deslizar();
      bindCollapse(host);
      bindDrawer(host);
      bindLogout(host);
      bindOpinion(host);
      preserveCompanyOnInternalLinks();
      void loadCompanyAndAccount(host);
    } catch (error) {
      console.error("Não foi possível carregar a navegação do ERP:", error);
    }
  }

  document.addEventListener("DOMContentLoaded", () => {
    document.querySelectorAll(HOST_SELECTOR).forEach(loadSidebar);
    // A ligação toca em qualquer tela destes planos.
    if (inPlanFolder && !window.SmartInspectLigacao) {
      const calls = document.createElement("script");
      calls.src = new URL("../js/ligacao.js", window.location.href).href;
      document.head.append(calls);
    }
  });
})();
