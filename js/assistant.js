(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const form = $("nexoraForm");
  const input = $("nexoraInput");
  const list = $("nexoraMessages");
  const send = $("nexoraSend");
  const status = $("nexoraStatus");

  function addMessage(role, text, label = "") {
    const item = document.createElement("article");
    item.className = `nexora-message nexora-message--${role}`;
    const byline = document.createElement("span");
    byline.className = "nexora-message-byline";
    byline.textContent = label || (role === "user" ? "Você" : "Nexora");
    const content = document.createElement("p");
    content.textContent = text;
    item.append(byline, content);
    list.append(item);
    list.scrollTop = list.scrollHeight;
    return item;
  }

  async function sendMessage(raw) {
    const message = String(raw || "").trim();
    if (!message || send.disabled) return;
    addMessage("user", message);
    input.value = "";
    input.style.height = "auto";
    send.disabled = true;
    status.textContent = "A Nexora está consultando os dados autorizados da empresa…";
    const pending = addMessage("assistant", "Consultando os dados da empresa…", "Nexora · trabalhando");
    pending.setAttribute("aria-live", "polite");

    try {
      const result = await window.SmartInspectNexora.request("chat", message);
      pending.querySelector("p").textContent = result.resposta || "Não recebi uma resposta válida.";
      pending.querySelector(".nexora-message-byline").textContent = `Nexora · ${result.empresa || "empresa autorizada"}`;
      status.textContent = "Resposta baseada no contexto autorizado desta empresa.";
    } catch (error) {
      pending.querySelector("p").textContent = error.message;
      pending.classList.add("nexora-message--error");
      pending.querySelector(".nexora-message-byline").textContent = "Nexora · aviso";
      status.textContent = "A solicitação não foi concluída.";
    } finally {
      send.disabled = false;
      input.focus();
      list.scrollTop = list.scrollHeight;
    }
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
      if (input.value.trim()) sendMessage(input.value);
    }, true);
    input.addEventListener("input", () => {
      input.style.height = "auto";
      input.style.height = `${Math.min(input.scrollHeight, 180)}px`;
    });
    if (!window.SMARTINSPECT_AI_WORKER_URL) {
      status.textContent = "A IA precisa da URL pública do Cloudflare Worker em ia/config.js para conectar.";
      status.classList.add("nexora-status--warning");
    }
  });
})();
