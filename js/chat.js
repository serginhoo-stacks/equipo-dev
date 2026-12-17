/* Chat da empresa: conversas de duas pessoas e grupos, com áudio, foto, vídeo, arquivo e ligação. */
(async () => {
  "use strict";
  const G = window.Gestao, F = window.SmartInspectArquivos, C = window.SmartInspectLigacao, { $, el } = G, db = window.banco;
  const access = await G.start();
  if (!access) return;
  const company = access.company, PAGE = 40, EDIT_LIMIT = 15 * 60000;
  const I = {
    mais: "M12 5v14M5 12h14", pontos: "M12 5h.01M12 12h.01M12 19h.01", voltar: "m15 5-7 7 7 7", enviar: "M4 12 20 4l-5 16-3.500-6.500L4 12Z", mic: "M12 3a3 3 0 0 1 3 3v6a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3ZM5 11a7 7 0 0 0 14 0M12 18v3",
    rosto: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM8.500 14.500a4.500 4.500 0 0 0 7 0M9 10h.01M15 10h.01", clipe: "m20 11-8.500 8.500a5 5 0 0 1-7-7L13 4a3.500 3.500 0 0 1 5 5l-8.500 8.500a2 2 0 0 1-3-3L14 7", foto: "M4 7h4l2-3h4l2 3h4v13H4zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z",
    galeria: "M3 5h18v14H3zM3 16l5-5 5 5 3-3 5 4M16 9h.01", arquivo: "M6 3h8l5 5v13H6zM14 3v5h5M9 13h6M9 17h6", video: "M3 7h12v10H3zM15 11l6-3v8l-6-3", busca: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14ZM20 20l-4-4", grupo: "M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM2 21a7 7 0 0 1 14 0M16 3.500a4 4 0 0 1 0 7M18 14.500a7 7 0 0 1 4 6.500",
    responder: "M9 14 4 9l5-5M4 9h10a6 6 0 0 1 6 6v4", encaminhar: "m15 14 5-5-5-5M20 9H10a6 6 0 0 0-6 6v4", copiar: "M9 9h11v12H9zM5 15H4V3h11v1", baixar: "M12 4v11M7 10l5 5 5-5M4 20h16", info: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 11v5M12 8h.01",
    mudo: "M4 9v6h4l5 4V5L8 9H4ZM17 9l5 6M22 9l-5 6", som: "M4 9v6h4l5 4V5L8 9H4ZM17 9a4 4 0 0 1 0 6", fixar: "M9 3h6l-1 6 4 4H6l4-4-1-6ZM12 13v8", guardar: "M3 4h18v5H3zM5 9v11h14V9M10 13h4", limpar: "M4 7h16M6 7l1 13h10l1-13M9 7V4h6v3", sair: "M10 17l5-5-5-5M15 12H3M21 19V5a2 2 0 0 0-2-2h-5",
    tocar: "M8 5v14l11-7Z", pausar: "M8 5v14M16 5v14", uma: "m5 12 5 5L20 7", duas: "m2 12 4.500 5L15 7M11 15.500 12.500 17 21 7", fechar: "M6 6l12 12M18 6 6 18", perdida: "M6 3h4l2 5-2.500 1.500a11 11 0 0 0 5 5L16 12l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 4 5a2 2 0 0 1 2-2ZM16 3l5 5M21 3l-5 5",
  };
  const icon = (name) => G.icon(I[name] || name);
  const iconButton = (name, label, click, extra = "") => el("button", { type: "button", class: `z-icone ${extra}`.trim(), "aria-label": label, title: label, click }, icon(name));
  const EMOJIS = "😀 😁 😂 🤣 😊 😍 😘 😎 🤔 😐 🙄 😴 😢 😭 😡 😱 🤯 🥳 😇 🤝 👍 👎 👏 🙏 💪 👌 ✌️ 👋 ☝️ 👀 ❤️ 💙 💚 💛 🔥 ⭐ ✅ ❌ ⚠️ ❓ ❗ 🎉 🎯 💡 📌 📍 📷 📄 📎 📅 ⏰ 💰 🏠 🏗️ 🏢 👷 🦺 ⛑️ 🔧 🔨 🪛 🪚 🧱 🪵 🪜 ⚡ 💧 🎨 🚧 🚛 🚜 ☀️ 🌧️ ☕ 🍽️".split(" ");
  const QUICK = ["👍", "❤️", "😂", "😮", "😢", "🙏"];
  const screen = $("chat"), list = $("conversas"), thread = $("mensagens"), input = $("texto");

  let me = "", team = [], chats = [], current = null, messages = [], pending = [], hasOlder = false, loading = false, replying = null, editing = null, filter = "todas", presence = null;
  const nodes = new Map(), drafts = new Map(), typing = new Map();
  const people = () => new Map([...team, ...chats.flatMap((chat) => chat.pessoas)].map((person) => [person.id, person]));
  const chatOf = (id) => chats.find((chat) => chat.id === Number(id));
  const title = (chat) => chat.tipo === "grupo" ? chat.nome : chat.pessoas[0]?.nome || "Pessoa que saiu";
  const time = (value) => new Date(value).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  const clock = (seconds) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds) % 60).padStart(2, "0")}`;
  function day(value) {
    const key = G.iso(new Date(value)), yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    return key === G.today() ? "Hoje" : key === G.iso(yesterday) ? "Ontem" : G.showDate(key);
  }
  let failTimer = 0;
  const fail = (error, text = "Não foi possível concluir. Tente de novo.") => { clearTimeout(failTimer); failTimer = setTimeout(() => G.notice(""), 8000); G.notice(error?.code === "P0001" ? error.message : /^O arquivo/.test(error?.message || "") ? error.message : G.explain(error, text), true); };
  async function rpc(name, values) { const { data, error } = await db.rpc(name, values); if (error) throw error; return data; }
  function avatar(person, group) {
    const box = el("span", { class: "z-foto", "aria-hidden": "true" });
    const photo = !group && window.smartInspectFoto?.(person?.foto);
    if (group) box.append(icon("grupo"));
    else if (photo) box.append(el("img", { src: photo, alt: "", loading: "lazy" }));
    else box.textContent = (person?.nome || "M").trim().charAt(0).toUpperCase();
    return box;
  }
  const faceOf = (chat) => avatar(chat.pessoas[0], chat.tipo === "grupo");

  /* Menu que abre ao lado de um botão. */
  let menuBox = null, menuFrom = null;
  function closeMenu(back) { if (!menuBox) return; menuBox.remove(); menuBox = null; if (back) menuFrom?.focus(); }
  function openMenu(from, items, top) {
    if (menuBox && menuFrom === from) return closeMenu();
    closeMenu();
    menuFrom = from;
    menuBox = el("div", { class: "z-menu", role: "menu" }, top, ...items.filter(Boolean).map(([name, label, run, danger]) => el("button", { type: "button", role: "menuitem", class: danger ? "is-perigo" : undefined, click: () => { closeMenu(); run(); } }, icon(name), label)));
    document.body.append(menuBox);
    const box = from.getBoundingClientRect();
    menuBox.style.left = `${Math.max(8, Math.min(box.right - menuBox.offsetWidth, innerWidth - menuBox.offsetWidth - 8))}px`;
    menuBox.style.top = `${box.bottom + menuBox.offsetHeight + 8 < innerHeight ? box.bottom + 4 : Math.max(8, box.top - menuBox.offsetHeight - 4)}px`;
    menuBox.querySelector("button")?.focus();
  }
  document.addEventListener("pointerdown", (event) => { if (menuBox && !menuBox.contains(event.target) && !menuFrom.contains(event.target)) closeMenu(); });
  document.addEventListener("keydown", (event) => {
    if (!menuBox) return;
    if (event.key === "Escape") { event.preventDefault(); closeMenu(true); }
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const buttons = [...menuBox.querySelectorAll("button")];
    buttons[(buttons.indexOf(document.activeElement) + step + buttons.length) % buttons.length].focus();
  });

  /* Lista de conversas */
  const KINDS = { imagem: "Foto", video: "Vídeo", audio: "Áudio", arquivo: "Arquivo" };
  function summary(message) {
    if (!message) return "";
    if (message.apagada_em) return "Mensagem apagada";
    if (message.tipo === "sistema") return `${message.autor_id === me ? "Você" : message.autor_nome} ${message.texto}`;
    if (message.tipo === "ligacao") return callText(message);
    return message.texto?.replace(/([*_~])([^*_~\n]+)\1/g, "$2") || message.arquivo_nome && message.tipo === "arquivo" && message.arquivo_nome || KINDS[message.tipo] || "";
  }
  const callText = (message) => `Ligação de ${message.texto === "video" ? "vídeo" : "voz"}${message.duracao === null ? message.autor_id === me ? " não atendida" : " perdida" : `, ${clock(message.duracao)}`}`;
  function drawList() {
    const search = $("buscaConversa").value.trim().toLocaleLowerCase("pt-BR");
    const shown = chats.filter((chat) => (filter === "arquivadas" ? chat.arquivada : !chat.arquivada || search)
      && (filter !== "naolidas" || chat.nao_lidas) && (filter !== "grupos" || chat.tipo === "grupo")
      && (!search || [title(chat), ...chat.pessoas.map((person) => person.nome)].some((text) => text.toLocaleLowerCase("pt-BR").includes(search))));
    list.replaceChildren(...shown.map((chat) => {
      const last = chat.ultima, someone = typing.get(chat.id), draft = current?.id !== chat.id && drafts.get(chat.id);
      const item = el("button", { type: "button", class: "z-item", click: () => openChat(chat.id) },
        faceOf(chat),
        el("span", { class: "z-item-texto" },
          el("span", {}, el("b", title(chat)), last && el("time", { class: chat.nao_lidas ? "is-nova" : undefined, text: day(last.criado_em) === "Hoje" ? time(last.criado_em) : day(last.criado_em) })),
          el("span", {}, el("small", { class: someone ? "is-nova" : undefined, text: someone ? "digitando" : draft ? `Rascunho: ${draft}` : `${last && last.autor_id === me && !["sistema", "ligacao"].includes(last.tipo) ? "Você: " : last && chat.tipo === "grupo" && !["sistema", "ligacao"].includes(last.tipo) ? `${last.autor_nome.split(" ")[0]}: ` : ""}${summary(last) || "Sem mensagens"}` }),
            el("span", { class: "z-marcas" }, chat.fixada && icon("fixar"), chat.silenciada && icon("mudo"), chat.nao_lidas > 0 && el("em", { "aria-label": `${chat.nao_lidas} não lidas`, text: chat.nao_lidas > 99 ? "99+" : String(chat.nao_lidas) })))));
      if (chat.id === current?.id) item.setAttribute("aria-current", "true");
      return el("li", {}, item);
    }));
    $("semConversas").hidden = shown.length > 0;
    $("semConversas").textContent = chats.length ? "Nenhuma conversa aqui." : team.length ? "Nenhuma conversa ainda. Comece uma com alguém da equipe." : "Convide sua equipe em Convidar equipe para começar a conversar.";
    const unread = chats.filter((chat) => chat.nao_lidas && !chat.silenciada).length;
    document.title = `${unread ? `(${unread}) ` : ""}Chat - SmartInspect AI`;
  }
  let listTurn = 0;
  async function loadList() {
    const mine = ++listTurn, data = await rpc("listar_conversas", { p_empresa_id: company });
    if (mine !== listTurn) return;
    chats = data;
    if (current) {
      const updated = chatOf(current.id);
      if (!updated) return closeChat();
      const before = JSON.stringify([current.nome, current.pessoas]);
      current = updated;
      if (before !== JSON.stringify([current.nome, current.pessoas])) { drawHead(); drawThread(); }
    }
    drawList();
  }
  let listTimer = 0;
  const loadListSoon = () => { clearTimeout(listTimer); listTimer = setTimeout(() => loadList().catch((error) => console.warn("Chat:", error)), 250); };

  /* Textos: negrito, itálico, riscado e endereços, sempre sem HTML. */
  function rich(text) {
    const parts = [], pattern = /(https?:\/\/[^\s<>"]+)|\*([^*\n]+)\*|_([^_\n]+)_|~([^~\n]+)~/g;
    let at = 0, found;
    while ((found = pattern.exec(text))) {
      parts.push(text.slice(at, found.index));
      if (found[1]) parts.push(el("a", { href: found[1], target: "_blank", rel: "noopener noreferrer", text: found[1] }));
      else parts.push(el(found[2] ? "strong" : found[3] ? "em" : "s", found[2] || found[3] || found[4]));
      at = pattern.lastIndex;
    }
    return [...parts, text.slice(at)].filter(Boolean);
  }
  // Junta os pedidos de link feitos no mesmo instante em um só.
  let wanted = [];
  function link(path) {
    return new Promise((resolve, reject) => {
      if (!wanted.length) setTimeout(async () => {
        const batch = wanted;
        wanted = [];
        try { (await F.urls(batch.map((item) => item.path))).forEach((url, index) => batch[index].resolve(url)); }
        catch (error) { batch.forEach((item) => item.reject(error)); }
      });
      wanted.push({ path, resolve, reject });
    });
  }

  let playing = null;
  function voice(message) {
    const audio = new Audio(), button = iconButton("tocar", "Ouvir áudio"), bar = el("input", { type: "range", min: "0", max: "1000", value: "0", "aria-label": "Posição do áudio" });
    const label = el("span", clock(message.duracao || 0)), speed = el("button", { type: "button", class: "z-ritmo", text: "1x", "aria-label": "Velocidade: 1x" });
    audio.preload = "none";
    const total = () => message.duracao || (Number.isFinite(audio.duration) ? audio.duration : 0);
    const swap = (name, text) => { button.replaceChildren(icon(name)); button.setAttribute("aria-label", text); button.title = text; };
    button.addEventListener("click", async () => {
      if (!audio.paused) { audio.pause(); return; }
      try {
        if (!audio.src) audio.src = await link(message.arquivo);
        if (playing && playing !== audio) playing.pause();
        playing = audio;
        await audio.play();
      } catch (error) { fail(error, "Não foi possível tocar este áudio."); }
    });
    audio.addEventListener("play", () => swap("pausar", "Pausar áudio"));
    audio.addEventListener("pause", () => swap("tocar", "Ouvir áudio"));
    audio.addEventListener("ended", () => { bar.value = 0; label.textContent = clock(total()); });
    audio.addEventListener("timeupdate", () => { if (total()) bar.value = audio.currentTime / total() * 1000; label.textContent = clock(audio.currentTime); });
    bar.addEventListener("input", () => { if (audio.src && total()) audio.currentTime = bar.value / 1000 * total(); });
    speed.addEventListener("click", () => {
      audio.playbackRate = audio.playbackRate === 1 ? 1.5 : audio.playbackRate === 1.5 ? 2 : 1;
      speed.textContent = `${String(audio.playbackRate).replace(".", ",")}x`;
      speed.setAttribute("aria-label", `Velocidade: ${speed.textContent}`);
    });
    return el("div", { class: "z-audio" }, button, bar, label, speed);
  }
  function content(message) {
    const gone = () => el("p", { class: "z-apagada", text: "Não foi possível abrir este arquivo." });
    if (message.tipo === "imagem") {
      const button = el("button", { type: "button", class: "z-imagem", "aria-label": "Abrir foto" });
      link(message.arquivo).then((url) => {
        if (!url) return button.replaceWith(gone());
        button.append(el("img", { src: url, alt: "" }));
        button.querySelector("img").addEventListener("load", keepEnd);
        button.addEventListener("click", () => F.view(url, `Foto de ${message.autor_nome}`));
      }).catch(() => button.replaceWith(gone()));
      return button;
    }
    if (message.tipo === "video") {
      const video = el("video", { class: "z-video", controls: true, playsInline: true, preload: "metadata" });
      video.addEventListener("loadedmetadata", keepEnd);
      link(message.arquivo).then((url) => { if (url) video.src = url; else video.replaceWith(gone()); }).catch(() => video.replaceWith(gone()));
      return video;
    }
    if (message.tipo === "audio") return voice(message);
    if (message.tipo === "arquivo") return el("button", { type: "button", class: "z-arquivo", "aria-label": `Baixar ${message.arquivo_nome || "arquivo"}`, click: () => F.download(message.arquivo, message.arquivo_nome).catch(fail) },
      icon("arquivo"), el("span", {}, el("b", message.arquivo_nome || "Arquivo"), el("small", F.size(message.arquivo_tamanho))), icon("baixar"));
    return null;
  }

  function readState(message) {
    const readers = current.pessoas.filter((person) => person.lido_ate >= message.id);
    return current.pessoas.length > 0 && readers.length === current.pessoas.length;
  }
  function bubble(message, first) {
    const mine = message.autor_id === me;
    if (message.tipo === "sistema") return el("li", { class: "z-sistema" }, el("span", summary(message)));
    if (message.tipo === "ligacao") return el("li", { class: `z-linha ${mine ? "is-minha" : ""}` }, el("div", { class: "z-balao z-ligacao" }, icon(message.duracao === null ? "perdida" : message.texto === "video" ? "video" : "telefone"), el("span", callText(message)), el("footer", {}, el("time", time(message.criado_em)))));
    const quoted = message.responde_id && messages.find((item) => item.id === message.responde_id);
    const reactions = Object.entries(message.reacoes || {}), counts = new Map();
    reactions.forEach(([, emoji]) => counts.set(emoji, (counts.get(emoji) || 0) + 1));
    const more = iconButton("pontos", `Opções da mensagem de ${mine ? "você" : message.autor_nome}`, () => messageMenu(message, more), "z-mais z-pontos");
    const balloon = el("div", { class: "z-balao" },
      !mine && first && current.tipo === "grupo" && el("strong", { class: "z-autor", text: message.autor_nome }),
      message.encaminhada && !message.apagada_em && el("small", { class: "z-encaminhada" }, icon("encaminhar"), "Encaminhada"),
      message.responde_id && !message.apagada_em && el("button", { type: "button", class: "z-citacao", click: () => jump(message.responde_id) }, el("b", quoted ? quoted.autor_id === me ? "Você" : quoted.autor_nome : "Resposta"), el("span", quoted ? summary(quoted) : "Ver a mensagem")),
      message.apagada_em ? el("p", { class: "z-apagada", text: mine ? "Você apagou esta mensagem" : "Esta mensagem foi apagada" }) : content(message),
      message.texto && el("p", { class: "z-texto" }, ...rich(message.texto)),
      el("footer", {}, message.editada_em && el("span", "editada"), el("time", { dateTime: message.criado_em, text: time(message.criado_em) }), mine && !message.apagada_em && el("span", { class: readState(message) ? "z-lida" : undefined, role: "img", "aria-label": readState(message) ? "Lida" : "Enviada" }, icon(readState(message) ? "duas" : "uma"))));
    if (counts.size) balloon.append(el("button", { type: "button", class: "z-reacoes", "aria-label": "Ver reações", click: () => showReactions(message) }, [...counts].map(([emoji, amount]) => amount > 1 ? `${emoji} ${amount}` : emoji).join(" ")));
    const row = el("li", { class: `z-linha ${mine ? "is-minha" : ""} ${first ? "is-primeira" : ""} ${counts.size ? "tem-reacao" : ""}`, "data-id": message.id }, balloon, more);
    balloon.addEventListener("dblclick", (event) => { if (!message.apagada_em && !event.target.closest("button, a, video, input")) startReply(message); });
    return row;
  }
  function waiting(item) {
    return el("li", { class: "z-linha is-minha is-primeira" }, el("div", { class: "z-balao" },
      item.preview && el("span", { class: "z-imagem" }, el("img", { src: item.preview, alt: "" })),
      item.file && !item.preview && el("p", { class: "z-texto", text: item.tipo === "audio" ? "Áudio" : item.file.name }),
      item.texto && el("p", { class: "z-texto", text: item.texto }),
      el("footer", {}, el("span", item.error ? "Não enviada" : "Enviando")),
      item.error && el("div", { class: "g-acoes" }, el("button", { type: "button", class: "g-botao", text: "Tentar de novo", click: () => { item.error = false; drawThread(); void deliver(item); } }), el("button", { type: "button", class: "g-botao", text: "Descartar", click: () => { pending = pending.filter((other) => other !== item); drawThread(); } }))));
  }
  const atEnd = () => thread.scrollHeight - thread.scrollTop - thread.clientHeight < 120;
  let stick = true;
  function keepEnd() { if (stick) thread.scrollTop = thread.scrollHeight; }
  function drawThread(toEnd) {
    if (!current) return;
    if (toEnd) stick = true;
    const rows = [], used = new Set();
    let lastDay = "", previous = null;
    for (const message of messages) {
      const label = day(message.criado_em);
      if (label !== lastDay) { rows.push(el("li", { class: "z-dia" }, el("span", label))); lastDay = label; previous = null; }
      const first = !previous || previous.autor_id !== message.autor_id || ["sistema", "ligacao"].includes(previous.tipo);
      const quoted = message.responde_id && messages.find((item) => item.id === message.responde_id);
      // Só refaz o balão que mudou, para não interromper um áudio que está tocando.
      const key = JSON.stringify([message, first, message.autor_id === me && readState(message), quoted && summary(quoted)]);
      if (nodes.get(message.id)?.key !== key) nodes.set(message.id, { key, node: bubble(message, first) });
      rows.push(nodes.get(message.id).node);
      used.add(message.id);
      previous = message;
    }
    for (const id of nodes.keys()) if (!used.has(id)) nodes.delete(id);
    rows.push(...pending.filter((item) => item.chat === current.id).map(waiting));
    const someone = typing.get(current.id);
    if (someone) rows.push(el("li", { class: "z-linha" }, el("div", { class: "z-balao z-digitando", role: "status", "aria-label": `${someone} está digitando` }, el("i"), el("i"), el("i"))));
    if (!rows.length) rows.push(el("li", { class: "z-sistema" }, el("span", "Escreva a primeira mensagem")));
    // Troca só o que está fora do lugar: um elemento que sai da página pararia o áudio.
    rows.forEach((row, index) => { if (thread.children[index] !== row) thread.insertBefore(row, thread.children[index] || null); });
    while (thread.children.length > rows.length) thread.lastChild.remove();
    keepEnd();
    $("descer").hidden = stick;
  }
  let lastTop = 0;
  thread.addEventListener("scroll", () => {
    // Só deixa de acompanhar o fim quando a pessoa sobe a conversa, e não quando uma foto termina de abrir.
    if (atEnd()) stick = true;
    else if (thread.scrollTop < lastTop - 2) stick = false;
    lastTop = thread.scrollTop;
    $("descer").hidden = stick;
    if (thread.scrollTop < 100 && hasOlder && !loading) void loadOlder();
  }, { passive: true });
  $("descer").addEventListener("click", () => { stick = true; keepEnd(); });

  const base = () => db.from("conversa_mensagens").select("*").eq("conversa_id", current.id);
  async function loadOlder(until) {
    if (!messages.length) return;
    const chat = current.id, height = thread.scrollHeight, top = thread.scrollTop;
    loading = true;
    try {
      let request = base().lt("id", messages[0].id).order("id", { ascending: false });
      request = until ? request.gte("id", until).limit(1000) : request.limit(PAGE);
      const { data, error } = await request;
      if (error) throw error;
      if (current?.id !== chat) return;
      hasOlder = until ? true : data.length === PAGE;
      messages = [...data.reverse(), ...messages];
      stick = false;
      drawThread();
      thread.scrollTop = top + thread.scrollHeight - height;
    } catch (error) { hasOlder = false; fail(error, "Não foi possível carregar as mensagens antigas."); }
    finally { loading = false; }
  }
  async function jump(id) {
    if (!messages.some((item) => item.id === id) && id < (messages[0]?.id || 0)) await loadOlder(id);
    const node = thread.querySelector(`[data-id="${id}"]`);
    if (!node) { G.notice("Esta mensagem não está mais na conversa."); return; }
    stick = false;
    node.scrollIntoView({ block: "center" });
    node.classList.add("is-destaque");
    setTimeout(() => node.classList.remove("is-destaque"), 1800);
  }
  async function loadNew() {
    if (!current) return;
    const chat = current.id, { data, error } = await base().gt("id", messages.at(-1)?.id || 0).order("id").limit(500);
    if (error) throw error;
    if (current?.id !== chat || !data.length) return;
    data.forEach(put);
    drawThread();
    markRead();
  }
  function put(message) {
    const index = messages.findIndex((item) => item.id === message.id);
    if (index >= 0) messages[index] = { ...messages[index], ...message };
    else { messages.push(message); messages.sort((a, b) => a.id - b.id); }
  }
  let readTimer = 0;
  function markRead() {
    clearTimeout(readTimer);
    if (!current || document.hidden || !messages.length) return;
    const chat = current, last = messages.at(-1).id;
    chat.nao_lidas = 0;
    drawList();
    readTimer = setTimeout(() => rpc("marcar_conversa_lida", { p_conversa_id: chat.id, p_ate: last }).catch((error) => console.warn("Chat:", error)), 300);
  }
  document.addEventListener("visibilitychange", () => { if (!document.hidden) { markRead(); loadListSoon(); void loadNew().catch(() => {}); } });

  function drawHead() {
    const group = current.tipo === "grupo", someone = typing.get(current.id);
    const online = !group && presence && Date.now() - Date.parse(presence) < 130000;
    $("cabeca").replaceChildren(iconButton("voltar", "Voltar para as conversas", () => history.state?.chat && narrow() ? history.back() : closeChat(), "z-voltar"),
      el("button", { type: "button", class: "z-quem", "aria-label": `Dados de ${title(current)}`, click: openInfo }, faceOf(current),
        el("span", {}, el("b", title(current)), el("small", someone ? `${group ? `${someone} está ` : ""}digitando` : group ? ["Você", ...current.pessoas.map((person) => person.nome.split(" ")[0])].join(", ") : online ? "online" : presence ? `visto ${day(presence).toLowerCase()} às ${time(presence)}` : "Toque para ver os dados"))),
      ...(!group && current.pessoas.length ? [iconButton("telefone", "Ligação de voz", () => callNow(false)), iconButton("video", "Ligação de vídeo", () => callNow(true))] : []),
      iconButton("busca", "Buscar nesta conversa", openSearch, "z-so-largo"),
      iconButton("pontos", "Opções da conversa", (event) => chatMenu(event.currentTarget), "z-pontos"));
  }
  const callNow = (video) => C.ligar(current.id, current.pessoas[0], video).catch((error) => G.notice(error.message, true));
  async function loadPresence() {
    const chat = current;
    if (!chat || chat.tipo === "grupo" || !chat.pessoas[0]) return;
    const { data } = await db.from("presenca_equipe").select("ultimo_heartbeat").eq("empresa_id", company).eq("usuario_id", chat.pessoas[0].id).maybeSingle();
    if (current?.id !== chat.id) return;
    presence = data?.ultimo_heartbeat || null;
    drawHead();
  }
  const narrow = () => matchMedia("(max-width: 900px)").matches;
  async function openChat(id) {
    const chat = chatOf(id);
    if (!chat) return;
    if (current?.id === chat.id) { input.focus(); return; }
    keepDraft();
    if (recorder) stopRecording(false);
    cancelContext();
    current = chat;
    presence = null;
    messages = [];
    nodes.clear();
    stick = true;
    const url = new URL(location.href);
    url.searchParams.set("id", chat.id);
    if (narrow() && !history.state?.chat) history.pushState({ chat: chat.id }, "", url);
    else history.replaceState({ ...history.state, ...(narrow() && { chat: chat.id }) }, "", url);
    screen.classList.add("is-aberta");
    $("painel").hidden = false;
    $("semConversa").hidden = true;
    input.value = drafts.get(chat.id) || "";
    grow();
    thread.replaceChildren(el("li", { class: "z-sistema" }, el("span", "Carregando")));
    const gone = chat.tipo === "privada" && !chat.pessoas.length;
    $("escrever").hidden = gone;
    $("semEscrever").hidden = !gone;
    drawHead();
    drawList();
    void loadPresence().catch(() => {});
    try {
      const { data, error } = await base().order("id", { ascending: false }).limit(PAGE);
      if (error) throw error;
      if (current?.id !== chat.id) return;
      hasOlder = data.length === PAGE;
      messages = data.reverse();
      drawThread(true);
      markRead();
      if (!narrow()) input.focus();
    } catch (error) { thread.replaceChildren(el("li", { class: "z-sistema" }, el("span", G.explain(error, "Não foi possível abrir a conversa.")))); }
  }
  function closeChat() {
    keepDraft();
    if (recorder) stopRecording(false);
    current = null;
    messages = [];
    nodes.clear();
    screen.classList.remove("is-aberta");
    $("painel").hidden = true;
    $("semConversa").hidden = false;
    const url = new URL(location.href);
    url.searchParams.delete("id");
    history.replaceState(null, "", url);
    drawList();
  }
  window.addEventListener("popstate", () => { if (current && narrow()) closeChat(); });

  /* Escrever */
  const keepDraft = () => { if (!current || editing) return; const text = input.value.trim(); if (text) drafts.set(current.id, text); else drafts.delete(current.id); };
  function grow() {
    input.style.height = "auto";
    input.style.height = `${Math.min(input.scrollHeight + 2, 140)}px`;
    const text = Boolean(input.value.trim()) || Boolean(editing);
    $("enviar").hidden = !text;
    $("gravar").hidden = text;
  }
  input.addEventListener("input", () => { grow(); if (input.value.trim() && !editing) C.digitando(current.id); });
  input.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && !event.shiftKey && !event.isComposing && !matchMedia("(pointer: coarse)").matches) { event.preventDefault(); $("escrever").requestSubmit(); }
    if (event.key === "Escape" && (editing || replying)) { event.stopPropagation(); cancelContext(); }
  });
  function cancelContext() {
    const was = editing;
    replying = editing = null;
    $("contexto").hidden = true;
    if (was && current) input.value = drafts.get(current.id) || "";
    grow();
  }
  function showContext(label, text) {
    $("contexto").replaceChildren(el("span", {}, el("b", label), el("small", text)), iconButton("fechar", "Cancelar", cancelContext));
    $("contexto").hidden = false;
    input.focus();
  }
  function startReply(message) { cancelContext(); replying = message; showContext(`Responder ${message.autor_id === me ? "você" : message.autor_nome}`, summary(message)); }
  function startEdit(message) { keepDraft(); cancelContext(); editing = message; input.value = message.texto; showContext("Editar mensagem", message.texto); grow(); }

  async function deliver(item) {
    try {
      if (item.file && !item.path) item.path = await F.send(item.file, company, me, "chat");
      const message = await rpc("enviar_mensagem", { p_conversa_id: item.chat, p_tipo: item.tipo, p_texto: item.texto || null, p_arquivo: item.path || null, p_arquivo_nome: item.file?.name || null, p_arquivo_tamanho: item.file?.size || null, p_duracao: item.duracao ?? null, p_responde_id: item.responde || null });
      pending = pending.filter((other) => other !== item);
      if (item.preview) setTimeout(() => URL.revokeObjectURL(item.preview), 5000);
      receive(message);
    } catch (error) {
      item.error = true;
      drawThread();
      fail(error, "A mensagem não foi enviada. Tente de novo.");
    }
  }
  function queue(values) {
    const item = { chat: current.id, responde: replying?.id, ...values };
    pending.push(item);
    if (replying) { replying = null; $("contexto").hidden = true; }
    drawThread(true);
    return deliver(item);
  }
  $("escrever").addEventListener("submit", async (event) => {
    event.preventDefault();
    const text = input.value.trim();
    if (!text || !current) return;
    if (editing) {
      const message = editing;
      try {
        await rpc("editar_mensagem", { p_id: message.id, p_texto: text });
        cancelContext();
        put({ ...message, texto: text, editada_em: new Date().toISOString() });
        drawThread();
        loadListSoon();
      } catch (error) { fail(error); }
      return;
    }
    input.value = "";
    drafts.delete(current.id);
    grow();
    input.focus();
    void queue({ tipo: "texto", texto: text });
  });

  /* Fotos, vídeos e arquivos: mostra antes de enviar. */
  let chosen = [];
  const kindOf = (file) => /^image\/(jpeg|png|webp|gif)$/.test(file.type) ? "imagem" : /^video\/(mp4|webm|quicktime)$/.test(file.type) ? "video" : /^audio\//.test(file.type) ? "audio" : "arquivo";
  function choose(files, asFile) {
    if (!current) return;
    const good = [...files].filter((file) => file.size > 0 && file.size <= F.LIMIT);
    if (good.length < files.length) G.notice("Cada arquivo pode ter até 50 MB e não pode estar vazio.", true);
    chosen.forEach((item) => item.preview && URL.revokeObjectURL(item.preview));
    chosen = good.slice(0, 10).map((file) => { const tipo = asFile ? "arquivo" : kindOf(file); return { file, tipo, preview: tipo === "imagem" ? URL.createObjectURL(file) : "" }; });
    if (good.length > 10) G.notice("Envie até 10 arquivos por vez.", true);
    if (!chosen.length) return;
    $("anexosLista").replaceChildren(...chosen.map((item) => item.preview ? el("img", { src: item.preview, alt: item.file.name }) : el("p", { class: "z-arquivo" }, icon(item.tipo === "video" ? "video" : "arquivo"), el("span", {}, el("b", item.file.name), el("small", F.size(item.file.size))))));
    attach.open({ legenda: input.value.trim() });
  }
  const attach = G.dialogForm($("anexosDialog"), async (form) => {
    const items = chosen, caption = form.elements.legenda.value.trim();
    chosen = [];
    input.value = "";
    drafts.delete(current.id);
    grow();
    void (async () => {
      const chat = current.id;
      for (const [index, item] of items.entries()) {
        const file = item.tipo === "imagem" ? await F.shrink(item.file) : item.file;
        if (current?.id === chat) await queue({ ...item, file, texto: index ? "" : caption });
        else { const late = { chat, ...item, file, texto: index ? "" : caption }; pending.push(late); await deliver(late); }
      }
    })();
  });
  $("anexar").addEventListener("click", (event) => openMenu(event.currentTarget, [
    ["galeria", "Fotos e vídeos", () => $("pegarMidia").click()], ["foto", "Câmera", () => $("pegarCamera").click()], ["arquivo", "Arquivo", () => $("pegarArquivo").click()]]));
  for (const id of ["pegarMidia", "pegarCamera", "pegarArquivo"]) $(id).addEventListener("change", (event) => { const files = [...event.target.files]; event.target.value = ""; choose(files, id === "pegarArquivo"); });
  input.addEventListener("paste", (event) => { const files = [...event.clipboardData.files]; if (files.length) { event.preventDefault(); choose(files); } });
  const panel = $("painel");
  panel.addEventListener("dragover", (event) => { if ([...event.dataTransfer.types].includes("Files")) { event.preventDefault(); panel.classList.add("is-soltar"); } });
  panel.addEventListener("dragleave", (event) => { if (!panel.contains(event.relatedTarget)) panel.classList.remove("is-soltar"); });
  panel.addEventListener("drop", (event) => { panel.classList.remove("is-soltar"); if (event.dataTransfer.files.length) { event.preventDefault(); choose([...event.dataTransfer.files]); } });

  $("emoji").addEventListener("click", (event) => {
    const grid = el("div", { class: "z-emojis" }, ...EMOJIS.map((emoji) => el("button", { type: "button", text: emoji, click: () => { input.setRangeText(emoji, input.selectionStart, input.selectionEnd, "end"); grow(); } })));
    openMenu(event.currentTarget, [], grid);
  });

  /* Gravar áudio */
  let recorder = null;
  async function startRecording() {
    if (recorder) return;
    if (!navigator.mediaDevices || !window.MediaRecorder) { G.notice("Este navegador não grava áudio.", true); return; }
    try {
      const chat = current.id, stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      if (current?.id !== chat || recorder) { stream.getTracks().forEach((track) => track.stop()); return; }
      const type = ["audio/mp4;codecs=mp4a.40.2", "audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus"].find((name) => MediaRecorder.isTypeSupported(name));
      const media = new MediaRecorder(stream, { ...(type && { mimeType: type }), audioBitsPerSecond: 48000 }), parts = [];
      const job = recorder = { media, stream, seconds: 0, send: false, timer: 0 };
      media.addEventListener("dataavailable", (event) => { if (event.data.size) parts.push(event.data); });
      media.addEventListener("stop", () => {
        stream.getTracks().forEach((track) => track.stop());
        if (!job.send) return;
        const kind = (media.mimeType || "audio/webm").split(";")[0], extension = kind.includes("mp4") ? "m4a" : kind.includes("ogg") ? "ogg" : "webm";
        const file = new File(parts, `audio-${G.today()}.${extension}`, { type: kind });
        if (!file.size || job.seconds < 1) { G.notice("Áudio muito curto. Grave de novo.", true); return; }
        void queue({ tipo: "audio", file, duracao: Math.round(job.seconds) });
      });
      media.start(1000);
      let last = Date.now();
      job.timer = setInterval(() => {
        const now = Date.now();
        if (media.state === "recording") job.seconds += (now - last) / 1000;
        last = now;
        $("tempoGravacao").textContent = clock(job.seconds);
        if (job.seconds >= 900) { stopRecording(true); G.notice("O áudio chegou ao limite de 15 minutos e foi enviado."); }
      }, 200);
      $("tempoGravacao").textContent = "0:00";
      pauseIcon();
      $("gravando").hidden = false;
      $("campos").hidden = true;
      $("enviarAudio").focus();
    } catch (error) { G.notice(C.explain(error), true); }
  }
  function pauseIcon() {
    const paused = recorder?.media.state === "paused", label = paused ? "Continuar gravação" : "Pausar gravação";
    $("pausarAudio").replaceChildren(icon(paused ? "mic" : "pausar"));
    $("pausarAudio").setAttribute("aria-label", label);
    $("gravando").classList.toggle("is-pausado", paused);
  }
  function stopRecording(send) {
    const job = recorder;
    if (!job) return;
    recorder = null;
    job.send = send;
    clearInterval(job.timer);
    job.media.stop();
    $("gravando").hidden = true;
    $("campos").hidden = false;
    grow();
  }
  $("gravar").addEventListener("click", startRecording);
  $("enviarAudio").addEventListener("click", () => stopRecording(true));
  $("cancelarAudio").addEventListener("click", () => stopRecording(false));
  $("pausarAudio").addEventListener("click", () => { if (!recorder) return; if (recorder.media.state === "paused") recorder.media.resume(); else recorder.media.pause(); pauseIcon(); });

  /* Opções de cada mensagem */
  async function react(message, emoji) {
    const next = { ...message.reacoes };
    if (next[me] === emoji) delete next[me]; else next[me] = emoji;
    try { await rpc("reagir_mensagem", { p_id: message.id, p_emoji: next[me] || "" }); put({ ...message, reacoes: next }); drawThread(); }
    catch (error) { fail(error); }
  }
  async function remove(message) {
    if (!await G.hold("A mensagem some para todos da conversa.", "apagar")) return;
    try {
      const path = await rpc("apagar_mensagem", { p_id: message.id });
      if (path) void F.remove([path]);
      put({ ...message, apagada_em: new Date().toISOString(), texto: null, arquivo: null, arquivo_nome: null, reacoes: {} });
      drawThread();
      loadListSoon();
    } catch (error) { fail(error); }
  }
  async function hide(message) {
    try { await rpc("ocultar_mensagem", { p_id: message.id }); messages = messages.filter((item) => item.id !== message.id); drawThread(); loadListSoon(); }
    catch (error) { fail(error); }
  }
  function messageMenu(message, from) {
    const mine = message.autor_id === me, gone = message.apagada_em;
    const quick = !gone && el("div", { class: "z-rapidas" }, ...QUICK.map((emoji) => { const item = el("button", { type: "button", text: emoji, "aria-label": `Reagir com ${emoji}`, click: () => { closeMenu(); void react(message, emoji); } }); item.setAttribute("aria-pressed", String(message.reacoes?.[me] === emoji)); return item; }));
    openMenu(from, [
      !gone && ["responder", "Responder", () => startReply(message)],
      !gone && ["encaminhar", "Encaminhar", () => openForward(message)],
      message.texto && ["copiar", "Copiar texto", async () => { try { await navigator.clipboard.writeText(message.texto); G.notice("Texto copiado."); } catch { G.notice("O navegador não deixou copiar.", true); } }],
      message.arquivo && ["baixar", "Baixar", () => F.download(message.arquivo, message.arquivo_nome).catch(fail)],
      mine && !gone && message.tipo === "texto" && !message.encaminhada && Date.now() - Date.parse(message.criado_em) < EDIT_LIMIT && ["editar", "Editar", () => startEdit(message)],
      mine && !gone && ["info", "Quem já leu", () => openReaders(message)],
      ["fechar", "Apagar só para mim", () => hide(message)],
      (mine || current.admin) && !gone && ["limpar", "Apagar para todos", () => remove(message), true],
    ], quick);
  }
  const showPeople = (heading, rows) => { $("pessoasTitulo").textContent = heading; $("pessoasLista").replaceChildren(...(rows.length ? rows : [el("li", { class: "g-nota", text: "Ninguém ainda." })])); $("pessoasDialog").showModal(); };
  const personRow = (person, extra) => el("li", { class: "z-pessoa" }, avatar(person), el("span", {}, el("b", person.id === me ? "Você" : person.nome), typeof extra === "string" ? el("small", extra) : null), extra instanceof Node && extra);
  const openReaders = (message) => showPeople("Quem já leu", current.pessoas.map((person) => personRow(person, person.lido_ate >= message.id ? "Leu" : "Ainda não leu")));
  const showReactions = (message) => { const all = people(); showPeople("Reações", Object.entries(message.reacoes).map(([id, emoji]) => personRow(all.get(id) || { id, nome: "Membro da equipe" }, emoji))); };
  for (const id of ["pessoasDialog", "dadosDialog", "buscaDialog"]) $(id).querySelector("[data-fechar]").addEventListener("click", () => $(id).close());

  /* Listas com caixas de marcar, usadas em encaminhar, novo grupo e adicionar pessoas. */
  function checks(box, items) {
    box.replaceChildren(...(items.length ? items.map(({ id, nome, face, detail }) => el("label", { class: "z-marcar" }, el("input", { type: "checkbox", value: String(id) }), face, el("span", {}, el("b", nome), detail && el("small", detail)))) : [el("p", { class: "g-nota", text: "Ninguém para escolher." })]));
  }
  const checked = (box) => [...box.querySelectorAll("input:checked")].map((item) => item.value);
  const teamItems = (without = []) => team.filter((person) => !without.includes(person.id)).map((person) => ({ ...person, face: avatar(person), detail: person.cargo }));

  let forwarding = null;
  const forward = G.dialogForm($("encaminharDialog"), async () => {
    const ids = checked($("encaminharLista"));
    if (!ids.length) return "Escolha pelo menos uma conversa.";
    if (ids.length > 5) return "Encaminhe para até 5 conversas por vez.";
    for (const id of ids) receive(await rpc("enviar_mensagem", { p_conversa_id: Number(id), p_tipo: forwarding.tipo, p_texto: forwarding.texto, p_arquivo: forwarding.arquivo, p_arquivo_nome: forwarding.arquivo_nome, p_arquivo_tamanho: forwarding.arquivo_tamanho, p_duracao: forwarding.duracao, p_encaminhada: true }));
    G.notice("Mensagem encaminhada.");
  });
  function openForward(message) {
    forwarding = message;
    checks($("encaminharLista"), chats.filter((chat) => chat.tipo === "grupo" || chat.pessoas.length).map((chat) => ({ id: chat.id, nome: title(chat), face: faceOf(chat) })));
    forward.open();
  }

  /* Nova conversa e grupos */
  $("novaConversa").addEventListener("click", () => {
    checks($("pessoasEquipe"), []);
    $("pessoasEquipe").replaceChildren(...(team.length ? team.map((person) => el("button", { type: "button", class: "z-marcar", click: async () => {
      $("novaDialog").close();
      try { const id = await rpc("abrir_conversa", { p_empresa_id: company, p_usuario_id: person.id }); await loadList(); await openChat(id); } catch (error) { fail(error); }
    } }, avatar(person), el("span", {}, el("b", person.nome), el("small", person.cargo)))) : [el("p", { class: "g-nota", text: "Convide sua equipe em Convidar equipe para começar a conversar." })]));
    $("novaDialog").showModal();
  });
  $("novaDialog").querySelector("[data-fechar]").addEventListener("click", () => $("novaDialog").close());
  const group = G.dialogForm($("grupoDialog"), async (form) => {
    const ids = checked($("grupoPessoas"));
    if (!ids.length) return "Escolha pelo menos uma pessoa.";
    const id = await rpc("criar_grupo", { p_empresa_id: company, p_nome: form.elements.nome.value.trim(), p_pessoas: ids });
    await loadList();
    void openChat(id);
  });
  $("novoGrupo").addEventListener("click", () => { $("novaDialog").close(); checks($("grupoPessoas"), teamItems()); group.open(); });
  const addition = G.dialogForm($("adicionarDialog"), async (form) => {
    const ids = checked($("adicionarPessoas")), name = form.elements.nome.value.trim();
    await rpc("mudar_grupo", { p_id: current.id, p_nome: name === current.nome ? null : name, p_adicionar: ids });
    await loadList();
    await loadNew();
    G.notice("Grupo atualizado.");
  });

  async function adjust(values, text) {
    try { await rpc("ajustar_conversa", { p_id: current.id, ...values }); await loadList(); G.notice(text); } catch (error) { fail(error); }
  }
  function chatMenu(from) {
    const chat = current;
    openMenu(from, [
      ["info", chat.tipo === "grupo" ? "Dados do grupo" : "Dados da conversa", openInfo],
      ["busca", "Buscar", openSearch],
      [chat.silenciada ? "som" : "mudo", chat.silenciada ? "Ativar avisos" : "Silenciar", () => adjust({ p_silenciada: !chat.silenciada }, chat.silenciada ? "Avisos ativados." : "Conversa silenciada.")],
      ["fixar", chat.fixada ? "Tirar do topo" : "Fixar no topo", () => adjust({ p_fixada: !chat.fixada }, chat.fixada ? "Conversa solta." : "Conversa fixada.")],
      ["guardar", chat.arquivada ? "Desarquivar" : "Arquivar", () => adjust({ p_arquivada: !chat.arquivada }, chat.arquivada ? "Conversa desarquivada." : "Conversa arquivada.")],
      ["limpar", "Limpar conversa", async () => {
        if (!await G.hold("As mensagens somem só para você. Não dá para desfazer.", "limpar")) return;
        await adjust({ p_limpar: true }, "Conversa limpa.");
        messages = [];
        drawThread();
      }, true],
      chat.tipo === "grupo" && ["sair", "Sair do grupo", async () => {
        if (!await G.hold(`Você deixa de ver o grupo ${chat.nome}.`, "sair")) return;
        try { await rpc("sair_do_grupo", { p_id: chat.id }); closeChat(); await loadList(); G.notice("Você saiu do grupo."); } catch (error) { fail(error); }
      }, true],
    ]);
  }
  async function openInfo() {
    const chat = current, grouped = chat.tipo === "grupo", person = chat.pessoas[0];
    $("dadosTitulo").textContent = title(chat);
    $("dadosTexto").textContent = grouped ? `Grupo com ${chat.pessoas.length + 1} pessoas, criado em ${G.showDate(G.iso(new Date(chat.criada_em)))}.` : team.find((item) => item.id === person?.id)?.cargo || "";
    $("dadosPessoas").replaceChildren(...(grouped ? [personRow({ id: me, nome: "Você" }, chat.admin ? "Administra o grupo" : "Participa"), ...chat.pessoas.map((item) => {
      const row = personRow(item, item.admin ? "Administra o grupo" : "Participa");
      if (chat.admin) row.append(G.action("excluir", "Tirar do grupo", item.nome, async () => {
        if (!await G.hold(`${item.nome} deixa de ver o grupo.`, "tirar")) return;
        try { await rpc("mudar_grupo", { p_id: chat.id, p_remover: [item.id] }); await loadList(); await loadNew(); void openInfo(); } catch (error) { $("dadosDialog").close(); fail(error); }
      }, "is-perigo"));
      return row;
    })] : []));
    $("editarGrupo").hidden = !grouped || !chat.admin;
    $("dadosMidia").replaceChildren(el("p", { class: "g-nota", text: "Carregando" }));
    if (!$("dadosDialog").open) $("dadosDialog").showModal();
    try {
      const { data, error } = await base().in("tipo", ["imagem", "video", "arquivo"]).is("apagada_em", null).order("id", { ascending: false }).limit(60);
      if (error) throw error;
      const photos = data.filter((item) => item.tipo === "imagem"), urls = photos.length ? await F.urls(photos.map((item) => item.arquivo)) : [];
      $("dadosMidia").replaceChildren(...(data.length ? [
        photos.length > 0 && el("div", { class: "r-fotos" }, ...photos.map((item, index) => urls[index] && el("button", { type: "button", "aria-label": `Foto de ${item.autor_nome}`, click: () => F.view(urls[index], `Foto de ${item.autor_nome}`) }, el("img", { src: urls[index], alt: "", loading: "lazy" })))),
        ...data.filter((item) => item.tipo !== "imagem").map((item) => el("button", { type: "button", class: "z-arquivo", click: () => F.download(item.arquivo, item.arquivo_nome).catch(fail) }, icon(item.tipo === "video" ? "video" : "arquivo"), el("span", {}, el("b", item.arquivo_nome || KINDS[item.tipo]), el("small", `${item.autor_nome}, ${day(item.criado_em)}`)), icon("baixar"))),
      ].filter(Boolean) : [el("p", { class: "g-nota", text: "Nenhuma foto, vídeo ou arquivo." })]));
    } catch (error) { $("dadosMidia").replaceChildren(el("p", { class: "g-nota", text: G.explain(error, "Não foi possível carregar os arquivos.") })); }
  }
  $("editarGrupo").addEventListener("click", () => {
    $("dadosDialog").close();
    checks($("adicionarPessoas"), teamItems(current.pessoas.map((person) => person.id)));
    addition.open({ nome: current.nome });
  });

  let searchTimer = 0;
  function openSearch() { $("buscaMensagem").value = ""; $("buscaResultado").replaceChildren(); $("buscaDialog").showModal(); }
  $("buscaMensagem").addEventListener("input", () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(async () => {
      const text = $("buscaMensagem").value.trim();
      if (text.length < 2) { $("buscaResultado").replaceChildren(); return; }
      try {
        const { data, error } = await base().ilike("texto", `%${text.replace(/[\\%_]/g, "\\$&")}%`).in("tipo", ["texto", "imagem", "video", "arquivo"]).order("id", { ascending: false }).limit(50);
        if (error) throw error;
        if ($("buscaMensagem").value.trim() !== text) return;
        $("buscaResultado").replaceChildren(...(data.length ? data.map((item) => el("li", {}, el("button", { type: "button", class: "z-achado", click: () => { $("buscaDialog").close(); void jump(item.id); } }, el("b", item.autor_id === me ? "Você" : item.autor_nome), el("small", `${day(item.criado_em)}, ${time(item.criado_em)}`), el("span", item.texto)))) : [el("li", { class: "g-nota", text: "Nada encontrado." })]));
      } catch (error) { $("buscaResultado").replaceChildren(el("li", { class: "g-nota", text: G.explain(error, "Não foi possível buscar.") })); }
    }, 300);
  });

  /* O que chega na hora */
  function receive(row) {
    const chat = chatOf(row.conversa_id);
    if (!chat) { loadListSoon(); return; }
    const fresh = !chat.ultima || row.id > chat.ultima.id;
    if (fresh || row.id === chat.ultima.id) chat.ultima = { ...chat.ultima, ...row };
    typing.delete(chat.id);
    if (fresh && row.autor_id !== me && row.tipo !== "sistema" && (current?.id !== chat.id || document.hidden)) chat.nao_lidas += 1;
    if (fresh && chat.arquivada && !chat.silenciada) chat.arquivada = false;
    if (fresh) chats.sort((a, b) => Number(b.fixada) - Number(a.fixada) || (b.ultima?.id || 0) - (a.ultima?.id || 0));
    if (fresh && row.tipo === "sistema") loadListSoon();
    if (current?.id === chat.id && (messages.some((item) => item.id === row.id) || row.id > (messages.at(-1)?.id || 0))) {
      put(row);
      drawThread(row.autor_id === me && fresh);
      drawHead();
      if (fresh && row.autor_id !== me) markRead();
    }
    drawList();
  }
  function readBy(row) {
    const chat = chatOf(row.conversa_id), person = chat?.pessoas.find((item) => item.id === row.usuario_id);
    if (!person || person.admin !== row.admin || !row.ativo) { loadListSoon(); return; }
    person.lido_ate = row.lido_ate;
    if (current?.id === chat.id) drawThread();
  }
  document.addEventListener("smartinspect:digitando", ({ detail }) => {
    const chat = chatOf(detail.conversa), person = chat?.pessoas.find((item) => item.id === detail.de);
    if (!person) return;
    const name = person.nome.split(" ")[0], redraw = () => { drawList(); if (current?.id === chat.id) { drawHead(); drawThread(); } };
    typing.set(chat.id, name);
    clearTimeout(chat.typingTimer);
    chat.typingTimer = setTimeout(() => { typing.delete(chat.id); redraw(); }, 6000);
    redraw();
  });
  document.addEventListener("smartinspect:ligacao", () => { void loadNew().catch(() => {}); loadListSoon(); });

  $("filtros").addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button) return;
    filter = button.value;
    for (const item of $("filtros").children) item.setAttribute("aria-pressed", String(item === button));
    drawList();
  });
  $("buscaConversa").addEventListener("input", drawList);

  try {
    const user = await db.auth.getUser();
    me = user.data.user.id;
    const members = await db.from("membros_empresa").select("usuario_id,cargo").eq("empresa_id", company).eq("ativo", true);
    if (members.error) throw members.error;
    const others = members.data.filter((item) => item.usuario_id !== me && item.cargo !== "contratante");
    const profiles = others.length ? await db.from("perfis").select("id,nome,avatar_url").in("id", others.map((item) => item.usuario_id)) : { data: [] };
    team = others.map((item) => { const profile = profiles.data?.find((row) => row.id === item.usuario_id); return { id: item.usuario_id, nome: profile?.nome || "Membro da equipe", foto: profile?.avatar_url, cargo: window.smartInspectNomeDoCargo(item.cargo) }; }).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
    await loadList();
    screen.hidden = false;
    const wish = new URLSearchParams(location.search).get("id");
    if (wish && chatOf(wish)) void openChat(wish);
    db.channel(`chat-${me}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "conversa_mensagens" }, (change) => receive(change.new))
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "conversa_mensagens" }, (change) => receive(change.new))
      .on("postgres_changes", { event: "*", schema: "public", table: "conversa_participantes" }, (change) => { if (change.new?.usuario_id) readBy(change.new); })
      .subscribe((state) => { if (state === "SUBSCRIBED") void loadNew().catch(() => {}); });
    // Reserva para quando a entrega na hora cair.
    setInterval(() => { if (!document.hidden) { loadListSoon(); void loadNew().catch(() => {}); } }, 20000);
    setInterval(() => { if (!document.hidden) void loadPresence().catch(() => {}); }, 45000);
  } catch (error) { $("conteudo").replaceChildren(G.empty(G.explain(error, "Não foi possível abrir o chat. Atualize a página."))); }
})();
