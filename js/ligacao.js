/* Ligação de voz e vídeo entre duas pessoas da empresa. Toca em qualquer tela do sistema que esteja aberta.
   O som e a imagem vão de um aparelho para o outro, criptografados. O banco só passa o convite. */
window.SmartInspectLigacao = (() => {
  "use strict";
  const db = window.banco, device = crypto.randomUUID();
  const RING = 45000;
  const PATHS = {
    mic: '<path d="M12 3a3 3 0 0 1 3 3v6a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3ZM5 11a7 7 0 0 0 14 0M12 18v3"></path><path class="lig-risco" d="m4 3 16 18"></path>',
    camera: '<path d="M3 7h12v10H3zM15 11l6-3v8l-6-3"></path><path class="lig-risco" d="m4 3 16 18"></path>',
    trocar: '<path d="M4 9a8 8 0 0 1 14-3l2 2M20 4v4h-4M20 15a8 8 0 0 1-14 3l-2-2M4 20v-4h4"></path>',
    tela: '<path d="M3 4h18v12H3zM8 21h8M12 16v5M12 13V7M9 10l3-3 3 3"></path>',
    fone: '<path d="M5 4h4l2 5-3 2a12 12 0 0 0 5 5l2-3 5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2Z"></path>',
  };
  const svg = (name) => `<svg viewBox="0 0 24 24" aria-hidden="true">${PATHS[name]}</svg>`;
  let call = null, me = "", ui = null, servers = null;

  const explain = (error) => ({
    NotAllowedError: "O navegador bloqueou o microfone ou a câmera. Libere o acesso nas permissões deste site.",
    NotFoundError: "Nenhum microfone foi encontrado neste aparelho.",
    NotReadableError: "Outro aplicativo está usando o microfone ou a câmera.",
  })[error?.name] || (["42P01", "PGRST205", "PGRST202"].includes(error?.code) ? "A ligação ainda está sendo ativada. Tente mais tarde." : error?.code === "P0001" ? error.message : "Não foi possível completar a ligação. Tente de novo.");

  async function signal(conversation, type, id, data = {}) {
    const { error } = await db.rpc("enviar_sinal", { p_conversa_id: conversation, p_tipo: type, p_chamada: id, p_dados: data });
    if (error) throw error;
  }
  const quietly = (promise) => promise.catch((error) => console.warn("Ligação:", error?.message || error));

  /* Servidores que ajudam um aparelho a achar o outro. Com a chave TURN no Worker, funciona também em redes fechadas. */
  async function iceServers() {
    if (servers?.until > Date.now()) return servers.list;
    const basic = [{ urls: "stun:stun.cloudflare.com:3478" }];
    try {
      if (!window.SMARTINSPECT_AI_WORKER_URL) {
        await new Promise((resolve, reject) => {
          const script = document.createElement("script");
          script.src = new URL("../js/config.js", location.href).href;
          script.onload = resolve;
          script.onerror = reject;
          document.head.append(script);
        });
      }
      const { data } = await db.auth.getSession();
      const answer = await fetch(window.SMARTINSPECT_AI_WORKER_URL, { method: "POST", signal: AbortSignal.timeout(3000), headers: { "Content-Type": "application/json", Authorization: `Bearer ${data.session.access_token}` }, body: JSON.stringify({ modo: "ligacao", empresaId: window.smartInspectCompanyId }) });
      const result = await answer.json();
      if (answer.ok && result.iceServers?.length) { servers = { list: result.iceServers, until: Date.now() + 3600000 }; return servers.list; }
    } catch { /* segue só com o servidor básico */ }
    return basic;
  }

  /* Toque feito no próprio aparelho, sem arquivo de som. */
  let sound = null;
  function ring(incoming) {
    silence();
    try {
      const context = new AudioContext(), gain = context.createGain();
      gain.gain.value = 0;
      gain.connect(context.destination);
      const tones = (incoming ? [660, 880] : [425]).map((frequency) => { const tone = context.createOscillator(); tone.frequency.value = frequency; tone.connect(gain); tone.start(); return tone; });
      const beat = () => {
        const now = context.currentTime, length = incoming ? 0.9 : 1;
        gain.gain.cancelScheduledValues(now);
        gain.gain.setValueAtTime(0, now);
        gain.gain.linearRampToValueAtTime(incoming ? 0.12 : 0.05, now + 0.04);
        gain.gain.setValueAtTime(incoming ? 0.12 : 0.05, now + length);
        gain.gain.linearRampToValueAtTime(0, now + length + 0.08);
        if (incoming) navigator.vibrate?.(500);
      };
      beat();
      sound = { context, tones, timer: setInterval(beat, incoming ? 2200 : 4000) };
    } catch { /* o navegador só toca depois do primeiro clique na página */ }
  }
  function silence() {
    if (!sound) return;
    clearInterval(sound.timer);
    sound.tones.forEach((tone) => tone.stop());
    void sound.context.close();
    sound = null;
  }

  function build() {
    const dialog = document.createElement("dialog");
    dialog.className = "lig";
    dialog.setAttribute("aria-labelledby", "ligNome");
    dialog.innerHTML = `<audio data-som autoplay></audio><video data-remoto autoplay playsinline muted></video>
      <div class="lig-pessoa"><span class="lig-foto" data-foto aria-hidden="true"></span><h2 id="ligNome"></h2><p data-estado role="status" aria-live="polite"></p></div>
      <video data-local autoplay playsinline muted aria-label="Sua câmera"></video>
      <div class="lig-botoes">
        <button type="button" data-b="mic" aria-pressed="false" aria-label="Desligar microfone">${svg("mic")}</button>
        <button type="button" data-b="camera" aria-pressed="false" aria-label="Ligar câmera">${svg("camera")}</button>
        <button type="button" data-b="trocar" aria-label="Trocar de câmera">${svg("trocar")}</button>
        <button type="button" data-b="tela" aria-pressed="false" aria-label="Mostrar a tela">${svg("tela")}</button>
        <button type="button" data-b="recusar" class="lig-fim" aria-label="Recusar">${svg("fone")}</button>
        <button type="button" data-b="atender" class="lig-sim" aria-label="Atender">${svg("fone")}</button>
        <button type="button" data-b="fim" class="lig-fim" aria-label="Encerrar ligação">${svg("fone")}</button>
      </div>`;
    const part = (name) => dialog.querySelector(`[data-${name}]`), button = (name) => dialog.querySelector(`[data-b=${name}]`);
    // A tecla Esc não derruba a ligação sem querer.
    dialog.addEventListener("cancel", (event) => event.preventDefault());
    button("fim").addEventListener("click", () => hangUp("Ligação encerrada"));
    button("recusar").addEventListener("click", () => { if (call) quietly(signal(call.conversation, "recusar", call.id)); finish("Ligação recusada"); });
    button("atender").addEventListener("click", () => accept());
    button("mic").addEventListener("click", () => {
      const track = call?.local?.getAudioTracks()[0];
      if (!track) return;
      track.enabled = !track.enabled;
      press("mic", !track.enabled, track.enabled ? "Desligar microfone" : "Ligar microfone");
    });
    button("camera").addEventListener("click", () => guarded(async () => { if (call.camera && !call.sharing) setVideo(null); else await openCamera(); }));
    button("trocar").addEventListener("click", () => guarded(async () => { call.facing = call.facing === "user" ? "environment" : "user"; await openCamera(); }));
    button("tela").addEventListener("click", () => guarded(async () => {
      if (call.sharing) { setVideo(null); return; }
      const current = call, stream = await navigator.mediaDevices.getDisplayMedia({ video: true });
      const track = stream.getVideoTracks()[0];
      if (call !== current) { track.stop(); return; }
      track.addEventListener("ended", () => { if (call === current && call.camera === track) setVideo(null); });
      setVideo(track, true);
    }));
    document.body.append(dialog);
    ui = { dialog, part, button };
  }
  const press = (name, on, label) => { const item = ui.button(name); item.setAttribute("aria-pressed", String(on)); if (label) { item.setAttribute("aria-label", label); item.title = label; } };
  async function guarded(work) {
    if (!call || call.busy) return;
    const current = call;
    current.busy = true;
    try { await work(); }
    catch (error) { if (call === current && error?.name !== "NotAllowedError") say(explain(error)); else if (call === current && !current.sharing) say("Acesso não liberado pelo navegador."); }
    current.busy = false;
  }
  const say = (text) => { ui.part("estado").textContent = text; };

  function show(person, phase) {
    if (!ui) build();
    ui.part("foto").replaceChildren();
    ui.dialog.querySelector("h2").textContent = person.nome || "Membro da equipe";
    const photo = window.smartInspectFoto?.(person.foto);
    if (photo) { const image = new Image(); image.src = photo; image.alt = ""; ui.part("foto").append(image); }
    else ui.part("foto").textContent = (person.nome || "M").trim()[0].toUpperCase();
    stage(phase);
    if (!ui.dialog.open) ui.dialog.showModal();
  }
  function stage(phase) {
    call.phase = phase;
    const incoming = phase === "tocando";
    for (const name of ["atender", "recusar"]) ui.button(name).hidden = !incoming;
    ui.button("fim").hidden = incoming;
    ui.button("mic").hidden = incoming;
    ui.button("camera").hidden = incoming;
    ui.button("tela").hidden = incoming || !navigator.mediaDevices?.getDisplayMedia || matchMedia("(pointer: coarse)").matches;
    picture();
  }
  function picture() {
    const remote = Boolean(call?.remoteVideo);
    ui.part("remoto").hidden = !remote;
    ui.part("local").hidden = !call?.camera;
    ui.part("local").classList.toggle("is-espelho", call?.facing === "user" && !call?.sharing);
    ui.button("trocar").hidden = !call?.camera || call.sharing || !matchMedia("(pointer: coarse)").matches;
    ui.dialog.classList.toggle("is-video", remote);
    press("camera", Boolean(call?.camera && !call.sharing), call?.camera && !call.sharing ? "Desligar câmera" : "Ligar câmera");
    press("tela", Boolean(call?.sharing), call?.sharing ? "Parar de mostrar a tela" : "Mostrar a tela");
  }

  function setVideo(track, sharing = false) {
    const before = call.camera;
    call.camera = track;
    call.sharing = Boolean(track && sharing);
    ui.part("local").srcObject = track ? new MediaStream([track]) : null;
    void call.sender?.replaceTrack(track);
    if (before && before !== track) before.stop();
    tell();
    picture();
  }
  async function openCamera() {
    const current = call;
    // No celular, a câmera antiga precisa parar antes de a outra abrir.
    current.camera?.stop();
    const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: current.facing, width: { ideal: 1280 } } }).catch((error) => { if (call === current) setVideo(null); throw error; });
    const track = stream.getVideoTracks()[0];
    if (call !== current) { track.stop(); return; }
    setVideo(track);
  }
  // Conta ao outro aparelho se há imagem, para ele mostrar o vídeo ou a foto.
  function tell() { if (call?.line?.readyState === "open") call.line.send(JSON.stringify({ video: Boolean(call.camera) })); }

  async function connect() {
    const current = call, peer = new RTCPeerConnection({ iceServers: await iceServers() });
    if (call !== current) { peer.close(); throw new Error("encerrada"); }
    current.peer = peer;
    current.line = peer.createDataChannel("estado", { negotiated: true, id: 0 });
    current.line.addEventListener("open", tell);
    current.line.addEventListener("message", (event) => { try { current.remoteVideo = JSON.parse(event.data).video === true; if (call === current) picture(); } catch { /* recado inválido */ } });
    const sound = new MediaStream(), image = new MediaStream();
    ui.part("som").srcObject = sound;
    ui.part("remoto").srcObject = image;
    peer.addEventListener("track", (event) => {
      (event.track.kind === "audio" ? sound : image).addTrack(event.track);
      void ui.part(event.track.kind === "audio" ? "som" : "remoto").play().catch(() => {});
    });
    peer.addEventListener("connectionstatechange", () => {
      if (call !== current) return;
      clearTimeout(current.drop);
      if (peer.connectionState === "connected") {
        if (!current.since) { current.since = Date.now(); stage("ativa"); current.clock = setInterval(clock, 1000); }
        clock();
      } else if (peer.connectionState === "failed") hangUp(current.since ? "A ligação caiu" : "As redes dos dois aparelhos não conseguiram se conectar");
      else if (peer.connectionState === "disconnected") { say("Reconectando"); current.drop = setTimeout(() => { if (call === current) hangUp("A ligação caiu"); }, 12000); }
    });
    return peer;
  }
  function clock() {
    if (!call?.since || call.peer.connectionState !== "connected") return;
    const seconds = Math.floor((Date.now() - call.since) / 1000), two = (value) => String(value).padStart(2, "0");
    say(`${seconds >= 3600 ? `${Math.floor(seconds / 3600)}:` : ""}${two(Math.floor(seconds / 60) % 60)}:${two(seconds % 60)}`);
  }
  // Espera os caminhos de rede, para mandar tudo em um recado só.
  const gathered = (peer) => new Promise((resolve) => {
    if (peer.iceGatheringState === "complete") return resolve();
    const done = () => { clearTimeout(limit); resolve(); };
    const limit = setTimeout(done, 3000);
    peer.addEventListener("icegatheringstatechange", () => { if (peer.iceGatheringState === "complete") done(); });
  });
  async function media(video) {
    const current = call;
    const audio = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    if (call !== current) { audio.getTracks().forEach((track) => track.stop()); throw new Error("encerrada"); }
    current.local = audio;
    // Sem câmera, a ligação continua só com voz.
    if (video) await openCamera().catch((error) => console.warn("Câmera indisponível:", error?.name));
    if (call !== current) throw new Error("encerrada");
  }
  const start = (conversation, person, values) => { call = { conversation, person, facing: "user", camera: null, ...values }; return call; };

  async function dial(conversation, person, video) {
    if (call) return;
    if (!navigator.mediaDevices || !window.RTCPeerConnection) throw new Error("Este navegador não faz ligações.");
    const current = start(conversation, person, { id: crypto.randomUUID(), video, mine: true });
    show(person, "chamando");
    say("Preparando");
    try {
      await media(video);
      const peer = await connect();
      peer.addTrack(current.local.getAudioTracks()[0], current.local);
      current.sender = peer.addTransceiver(current.camera || "video", { direction: "sendrecv" }).sender;
      await peer.setLocalDescription(await peer.createOffer());
      await gathered(peer);
      if (call !== current) return;
      await signal(conversation, "chamar", current.id, { sdp: peer.localDescription.sdp, video });
      if (call !== current) return quietly(signal(conversation, "encerrar", current.id));
      current.sent = true;
      say("Chamando");
      ring(false);
      current.timer = setTimeout(() => { if (call === current && !current.answered) hangUp("Ninguém atendeu"); }, RING);
    } catch (error) {
      if (call !== current) return;
      console.warn("Ligação:", error);
      finish(explain(error), 5000);
    }
  }

  async function accept() {
    const current = call;
    if (!current || current.phase !== "tocando") return;
    silence();
    clearTimeout(current.timer);
    stage("ligando");
    say("Conectando");
    try {
      await media(current.video);
      const peer = await connect();
      await peer.setRemoteDescription({ type: "offer", sdp: current.sdp });
      for (const item of peer.getTransceivers()) {
        item.direction = "sendrecv";
        if (item.receiver.track.kind === "audio") await item.sender.replaceTrack(current.local.getAudioTracks()[0]);
        else { current.sender = item.sender; if (current.camera) await item.sender.replaceTrack(current.camera); }
      }
      await peer.setLocalDescription(await peer.createAnswer());
      await gathered(peer);
      if (call !== current) return;
      await signal(current.conversation, "atender", current.id, { sdp: peer.localDescription.sdp, aparelho: device });
    } catch (error) {
      if (call !== current) return;
      console.warn("Ligação:", error);
      quietly(signal(current.conversation, "encerrar", current.id));
      finish(explain(error), 5000);
    }
  }

  function hangUp(text) {
    if (!call) return;
    if (!call.mine || call.sent) quietly(signal(call.conversation, "encerrar", call.id));
    finish(text);
  }
  // Fecha tudo. Quem ligou deixa o resultado na conversa.
  function finish(text, wait = 1800) {
    const ended = call;
    if (!ended) return;
    call = null;
    silence();
    clearInterval(ended.clock);
    clearTimeout(ended.timer);
    clearTimeout(ended.drop);
    ended.local?.getTracks().forEach((track) => track.stop());
    ended.camera?.stop();
    ended.peer?.close();
    for (const name of ["som", "remoto", "local"]) { ui.part(name).srcObject = null; }
    for (const name of ["remoto", "local"]) ui.part(name).hidden = true;
    ui.dialog.classList.remove("is-video");
    press("mic", false, "Desligar microfone");
    say(text);
    ui.dialog.querySelectorAll(".lig-botoes button").forEach((button) => { button.hidden = true; });
    setTimeout(() => { if (!call) ui.dialog.close(); }, wait);
    if (ended.mine && ended.sent) quietly(db.rpc("registrar_ligacao", { p_conversa_id: ended.conversation, p_video: ended.video, p_duracao: ended.since ? Math.round((Date.now() - ended.since) / 1000) : null }).then(({ error }) => { if (error) throw error; document.dispatchEvent(new CustomEvent("smartinspect:ligacao", { detail: ended.conversation })); }));
  }

  async function receive(row) {
    const data = row.dados || {};
    if (row.tipo === "digitando") { document.dispatchEvent(new CustomEvent("smartinspect:digitando", { detail: { conversa: row.conversa_id, de: row.de } })); return; }
    if (row.tipo === "chamar") {
      if (call?.id === row.chamada) return;
      if (call) { quietly(signal(row.conversa_id, "ocupado", row.chamada)); return; }
      if (typeof data.sdp !== "string") return;
      const current = start(row.conversa_id, { nome: data.nome, foto: data.foto }, { id: row.chamada, video: data.video === true, sdp: data.sdp, mine: false });
      show(current.person, "tocando");
      say(current.video ? "Ligação de vídeo" : "Ligação de voz");
      ring(true);
      current.timer = setTimeout(() => { if (call === current) finish("Ligação perdida"); }, RING + 5000);
      if (document.hidden) void window.SmartInspectNotifications?.showOnDevice({ id: `ligacao-${row.chamada}`, titulo: data.nome || "Ligação", mensagem: current.video ? "Ligação de vídeo" : "Ligação de voz", dados: { link: `chat.html?id=${row.conversa_id}`, empresa_id: window.smartInspectCompanyId } });
      return;
    }
    if (!call || call.id !== row.chamada) return;
    if (row.tipo === "atender" && call.mine && !call.answered) {
      const current = call;
      current.answered = true;
      silence();
      clearTimeout(current.timer);
      stage("ligando");
      say("Conectando");
      // Faz os outros aparelhos da pessoa pararem de tocar.
      quietly(signal(current.conversation, "encerrar", current.id, { aparelho: String(data.aparelho || "") }));
      try { await current.peer.setRemoteDescription({ type: "answer", sdp: data.sdp }); }
      catch (error) { console.warn("Ligação:", error); if (call === current) hangUp("Não foi possível completar a ligação"); }
    } else if (row.tipo === "encerrar") {
      if (data.aparelho) { if (data.aparelho !== device) finish("Atendida em outro aparelho"); return; }
      finish(call.since ? "Ligação encerrada" : call.mine ? "Ligação recusada" : "Ligação perdida");
    } else if (row.tipo === "recusar" && call.mine) {
      if (!call.answered) finish("Ligação recusada");
    } else if (row.tipo === "ocupado" && call.mine && !call.answered) hangUp("A pessoa está em outra ligação");
  }

  // Se a página abriu enquanto o telefone tocava, a ligação ainda aparece.
  async function catchUp() {
    const { data, error } = await db.from("conversa_sinais").select("*").eq("para", me).neq("tipo", "digitando").gte("criado_em", new Date(Date.now() - RING).toISOString()).order("id", { ascending: false }).limit(30);
    if (error || call) return;
    const pending = data.find((row) => row.tipo === "chamar");
    if (pending && !data.some((row) => row.chamada === pending.chamada && row.tipo === "encerrar")) await receive(pending);
  }
  async function listen() {
    document.head.append(Object.assign(document.createElement("link"), { rel: "stylesheet", href: new URL("../css/ligacao.css", location.href).href }));
    const { data } = await db.auth.getUser();
    me = data?.user?.id || "";
    if (!me || !await window.smartInspectCargo) return;
    db.channel(`sinais-${me}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "conversa_sinais", filter: `para=eq.${me}` }, (change) => void receive(change.new))
      .subscribe((state) => { if (state === "SUBSCRIBED") void catchUp(); });
    const beat = () => {
      if (document.hidden || !window.smartInspectCompanyId) return;
      const now = new Date().toISOString();
      quietly(Promise.resolve(db.from("presenca_equipe").upsert({ empresa_id: window.smartInspectCompanyId, usuario_id: me, ultimo_heartbeat: now, ultimo_acesso: now }, { onConflict: "empresa_id,usuario_id" })));
    };
    beat();
    setInterval(beat, 60000);
  }
  window.addEventListener("beforeunload", (event) => { if (call) event.preventDefault(); });
  window.addEventListener("pagehide", () => { if (call) hangUp("Ligação encerrada"); });
  void listen();

  const lastTyping = new Map();
  function typing(conversation) {
    if (Date.now() - (lastTyping.get(conversation) || 0) < 4000) return;
    lastTyping.set(conversation, Date.now());
    quietly(signal(conversation, "digitando", null));
  }
  return { ligar: dial, digitando: typing, explain };
})();
