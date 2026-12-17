/* Conversa com a Nexora, no ERP. */
(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const form = $("nexoraForm");
  const input = $("nexoraInput");
  const list = $("nexoraMessages");
  const send = $("nexoraSend");
  const status = $("nexoraStatus");
  const suggestions = $("nexoraSuggestions");
  const clear = $("nexoraClear");
  const photoInput = $("nexoraPhoto");
  const preview = $("nexoraPreview");
  let photo = "";

  const element = (tag, text, className) => {
    const item = document.createElement(tag);
    if (text !== undefined) item.textContent = text;
    if (className) item.className = className;
    return item;
  };

  /* Monta parágrafos, listas e negrito sem usar HTML vindo da resposta. */
  function inline(target, text) {
    text.split(/(\*\*[^*]+\*\*)/).forEach(part => {
      if (part.startsWith("**") && part.endsWith("**") && part.length > 4) target.append(element("strong", part.slice(2, -2)));
      else if (part) target.append(part);
    });
    return target;
  }
  function format(text) {
    const box = element("div", undefined, "nexora-text");
    let group = null;
    let paragraph = null;
    for (const raw of String(text).replace(/\r/g, "").split("\n")) {
      const line = raw.trim();
      const bullet = line.match(/^[-*•]\s+(.+)$/);
      const numbered = line.match(/^(\d{1,3})[.)]\s+(.+)$/);
      if (bullet || numbered) {
        const tag = bullet ? "UL" : "OL";
        if (group?.tagName !== tag) {
          group = element(tag);
          if (numbered) group.start = Number(numbered[1]);
          box.append(group);
        }
        group.append(inline(element("li"), bullet ? bullet[1] : numbered[2]));
        paragraph = null;
        continue;
      }
      if (!line) { paragraph = null; continue; }
      group = null;
      if (paragraph) paragraph.append(element("br"));
      else { paragraph = element("p"); box.append(paragraph); }
      inline(paragraph, line.replace(/^#{1,6}\s+/, ""));
    }
    return box;
  }

  function addMessage(role, text, label = "", image = "") {
    const item = element("article", undefined, `nexora-message nexora-message--${role}`);
    item.append(element("span", label || (role === "user" ? "Você" : "Nexora"), "nexora-message-byline"));
    if (image) {
      const picture = element("img", undefined, "nexora-message-photo");
      picture.src = image;
      picture.alt = "Foto enviada";
      item.append(picture);
    }
    item.append(role === "user" ? element("p", text) : format(text));
    if (role === "assistant") addCopy(item, text);
    list.append(item);
    list.scrollTop = list.scrollHeight;
    return item;
  }

  function addCopy(item, text) {
    const copy = element("button", "Copiar", "nexora-copy");
    copy.type = "button";
    copy.addEventListener("click", async () => {
      try { await navigator.clipboard.writeText(text.replace(/\*\*/g, "")); copy.textContent = "Copiado"; }
      catch { copy.textContent = "Não foi possível copiar"; }
      setTimeout(() => { copy.textContent = "Copiar"; }, 2000);
    });
    item.append(copy);
  }

  function started(value) {
    suggestions.hidden = value;
    clear.hidden = !value;
  }

  function removePhoto() {
    photo = "";
    photoInput.value = "";
    preview.hidden = true;
  }

  /* Diminui a foto no aparelho. Redesenhar também tira a localização gravada no arquivo. */
  async function readPhoto(file) {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    const scale = Math.min(1, 1280 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d");
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    for (const quality of [0.82, 0.65, 0.45]) {
      const data = canvas.toDataURL("image/jpeg", quality);
      if (data.length < 1_300_000) return data;
    }
    throw new Error("foto_grande");
  }

  /* A pergunta em andamento fica só nesta aba, até a resposta chegar. */
  const PENDING = "smartinspect:nexora-pendente";
  const WAIT_LIMIT = 75_000;
  const WAITS = [2, 3, 5, 8, 12, 15];
  const pause = seconds => new Promise(resolve => setTimeout(resolve, seconds * 1000));
  let remembers = false;

  async function userId() {
    const { data } = await window.banco.auth.getSession();
    return data?.session?.user?.id || "";
  }
  function forget() {
    try { sessionStorage.removeItem(PENDING); } catch { /* armazenamento bloqueado */ }
  }
  function remember(ask) {
    try { sessionStorage.setItem(PENDING, JSON.stringify(ask)); } catch { /* armazenamento bloqueado */ }
  }
  async function unfinished() {
    let ask = null;
    try { ask = JSON.parse(sessionStorage.getItem(PENDING)); } catch { /* valor inválido */ }
    if (!ask?.id || typeof ask.text !== "string") return null;
    if (ask.user !== await userId()) { forget(); return null; }
    return ask.company === window.SmartInspectNexora.companyId() ? ask : null;
  }

  function lock(value) {
    send.disabled = clear.disabled = value;
    suggestions.querySelectorAll("button").forEach(button => { button.disabled = value; });
  }

  function addPending(text) {
    const item = element("article", undefined, "nexora-message nexora-message--assistant nexora-message--pending");
    item.append(element("span", "Nexora", "nexora-message-byline"), element("p", text));
    if (remembers) item.append(element("small", "Pode sair desta tela. A resposta aparece aqui quando você voltar."));
    list.append(item);
    list.scrollTop = list.scrollHeight;
    return item;
  }

  function addFailure(text, sent, retry) {
    const failed = element("article", undefined, "nexora-message nexora-message--error");
    failed.append(element("span", "Aviso", "nexora-message-byline"), element("p", text));
    if (retry) {
      const button = element("button", "Tentar de novo", "nexora-copy");
      button.type = "button";
      button.addEventListener("click", () => {
        if (send.disabled) return;
        failed.remove();
        sent.remove();
        retry();
      });
      failed.append(button);
    }
    list.append(failed);
    list.scrollTop = list.scrollHeight;
  }

  /* O servidor continua escrevendo sem esta tela. Aqui só esperamos a resposta ficar pronta. */
  async function waitAnswer(ask) {
    for (let turn = 0; Date.now() - ask.at < WAIT_LIMIT; turn += 1) {
      await pause(WAITS[Math.min(turn, WAITS.length - 1)]);
      try {
        const { historico } = await window.SmartInspectNexora.request("exportar_historico");
        const answer = findAnswer(historico, ask.id);
        if (answer) return answer;
      } catch (error) {
        if (!error.semConexao && error.status !== 429) break;
      }
    }
    throw new Error("A resposta não ficou pronta. Tente de novo.");
  }
  const findAnswer = (history, id) =>
    (Array.isArray(history) ? history : []).find(item => item.id === id && item.role === "assistant")?.content;

  async function sendMessage(raw, again) {
    const image = again?.image || photo;
    const message = String(raw || "").trim() || (image ? "O que dá para ver nesta foto?" : "");
    if (!message || send.disabled) return;
    const sent = addMessage("user", message, "", image);
    input.value = "";
    input.style.height = "auto";
    removePhoto();
    started(true);
    lock(true);
    status.textContent = "";
    const pending = addPending(image ? "Olhando a foto…" : "Escrevendo…");
    const ask = { id: again?.id || crypto.randomUUID(), text: message, photo: Boolean(image), at: Date.now() };

    try {
      ask.user = await userId();
      ask.company = window.SmartInspectNexora.companyId();
      remember(ask);
      let answer;
      try {
        answer = (await window.SmartInspectNexora.request("chat", message, { pedidoId: ask.id, ...(image ? { imagem: image } : {}) })).resposta;
      } catch (error) {
        // A conexão caiu no meio: a resposta pode estar pronta no servidor.
        if (!error.semConexao || !remembers || !navigator.onLine) throw error;
        answer = await waitAnswer(ask);
      }
      pending.remove();
      addMessage("assistant", answer || "Não recebi uma resposta. Tente de novo.");
    } catch (error) {
      pending.remove();
      addFailure(error.message, sent, () => sendMessage(message, { id: ask.id, image }));
    } finally {
      forget();
      lock(false);
      input.focus();
      list.scrollTop = list.scrollHeight;
    }
  }

  async function resume(ask) {
    const sent = addMessage("user", ask.photo ? `[Foto enviada] ${ask.text}` : ask.text);
    started(true);
    const pending = addPending("Terminando a sua resposta…");
    try {
      const answer = await waitAnswer(ask);
      pending.remove();
      addMessage("assistant", answer);
    } catch (error) {
      pending.remove();
      if (ask.photo) addFailure("A resposta não ficou pronta. Envie a foto de novo.", sent);
      else addFailure(error.message, sent, () => sendMessage(ask.text, { id: ask.id }));
    }
    forget();
  }

  async function loadHistory() {
    const waiting = await unfinished();
    if (waiting) lock(true);
    try {
      // Espera a empresa ser confirmada pela barra lateral, quando ela existe.
      await window.smartInspectCargo;
      let history = [];
      try {
        const result = await window.SmartInspectNexora.request("exportar_historico");
        history = Array.isArray(result.historico) ? result.historico : [];
        remembers = result.memoria === true;
      } catch (error) {
        console.warn("A conversa anterior não foi carregada:", error.message);
      }
      // Se a pessoa já escreveu, a conversa antiga não entra no meio da nova.
      if (history.length && clear.hidden) {
        history.forEach(item => addMessage(item.role === "user" ? "user" : "assistant", item.content));
        started(true);
      }
      if (!waiting) return;
      if (findAnswer(history, waiting.id)) forget();
      else await resume(waiting);
    } finally { if (waiting) lock(false); }
  }

  document.addEventListener("DOMContentLoaded", () => {
    form.addEventListener("submit", event => {
      event.preventDefault();
      sendMessage(input.value);
    });
    input.addEventListener("keydown", event => {
      if (event.key !== "Enter" || event.shiftKey || event.isComposing) return;
      event.preventDefault();
      event.stopPropagation();
      sendMessage(input.value);
    }, true);
    input.addEventListener("input", () => {
      input.style.height = "auto";
      input.style.height = `${Math.min(input.scrollHeight, 180)}px`;
    });
    suggestions.addEventListener("click", event => {
      const button = event.target.closest("button");
      if (button) sendMessage(button.textContent);
    });
    $("nexoraPhotoButton").addEventListener("click", () => photoInput.click());
    $("nexoraPreviewRemove").addEventListener("click", () => { removePhoto(); input.focus(); });
    photoInput.addEventListener("change", async () => {
      const file = photoInput.files[0];
      if (!file) return;
      status.textContent = "Preparando a foto…";
      try {
        photo = await readPhoto(file);
        preview.querySelector("img").src = photo;
        preview.hidden = false;
        status.textContent = "";
        input.focus();
      } catch {
        removePhoto();
        status.textContent = "Não foi possível abrir essa foto. Use uma imagem JPG, PNG ou WebP.";
      }
    });
    clear.addEventListener("click", async () => {
      const confirm = window.SmartInspectEfeitos?.segurar || (async text => window.confirm(text));
      if (!await confirm("Esta conversa será apagada e não dá para recuperar.", "apagar")) return;
      clear.disabled = true;
      try {
        await window.SmartInspectNexora.request("apagar_historico");
        list.querySelectorAll(".nexora-message:not([data-fixa])").forEach(item => item.remove());
        started(false);
        status.textContent = "Conversa apagada.";
        input.focus();
      } catch (error) { status.textContent = error.message; }
      finally { clear.disabled = false; }
    });
    loadHistory().catch(error => console.warn("Não foi possível retomar a conversa:", error.message));
  });
})();
