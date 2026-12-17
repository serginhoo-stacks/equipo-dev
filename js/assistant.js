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

  async function sendMessage(raw) {
    const image = photo;
    const message = String(raw || "").trim() || (image ? "O que dá para ver nesta foto?" : "");
    if (!message || send.disabled) return;
    const sent = addMessage("user", message, "", image);
    input.value = "";
    input.style.height = "auto";
    removePhoto();
    started(true);
    send.disabled = clear.disabled = true;
    status.textContent = "";
    const pending = element("article", undefined, "nexora-message nexora-message--assistant nexora-message--pending");
    pending.append(element("span", "Nexora", "nexora-message-byline"), element("p", image ? "Olhando a foto…" : "Escrevendo…"));
    list.append(pending);
    list.scrollTop = list.scrollHeight;

    try {
      const result = await window.SmartInspectNexora.request("chat", message, image ? { imagem: image } : {});
      pending.remove();
      addMessage("assistant", result.resposta || "Não recebi uma resposta. Tente de novo.");
    } catch (error) {
      pending.remove();
      const failed = element("article", undefined, "nexora-message nexora-message--error");
      const retry = element("button", "Tentar de novo", "nexora-copy");
      retry.type = "button";
      retry.addEventListener("click", () => {
        if (send.disabled) return;
        failed.remove();
        sent.remove();
        photo = image;
        sendMessage(message);
      });
      failed.append(element("span", "Aviso", "nexora-message-byline"), element("p", error.message), retry);
      list.append(failed);
    } finally {
      send.disabled = clear.disabled = false;
      input.focus();
      list.scrollTop = list.scrollHeight;
    }
  }

  async function loadHistory() {
    // Espera a empresa ser confirmada pela barra lateral, quando ela existe.
    await window.smartInspectCargo;
    const result = await window.SmartInspectNexora.request("exportar_historico");
    const history = Array.isArray(result.historico) ? result.historico : [];
    if (!history.length || clear.hidden === false) return;
    history.forEach(item => addMessage(item.role === "user" ? "user" : "assistant", item.content));
    started(true);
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
    loadHistory().catch(error => console.warn("A conversa anterior não foi carregada:", error.message));
  });
})();
