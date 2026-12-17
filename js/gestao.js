/* Peças usadas pelas telas Financeiro, Fornecedores, Clientes e Anunciar produtos. */
window.Gestao = (() => {
  "use strict";
  const $ = (id) => document.getElementById(id);

  // Tudo o que vem do banco entra como texto, nunca como HTML.
  function el(tag, options = {}, ...children) {
    const node = document.createElement(tag);
    const settings = typeof options === "string" ? { text: options } : options;
    for (const [key, value] of Object.entries(settings)) {
      if (value === undefined || value === null) continue;
      if (key === "text") node.textContent = value;
      else if (key === "class") node.className = value;
      else if (key === "click") node.addEventListener("click", value);
      else if (key in node && key !== "list") node[key] = value;
      else node.setAttribute(key, value);
    }
    node.append(...children.filter((child) => child !== null && child !== undefined && child !== false));
    return node;
  }

  const ICONS = {
    pagar: "m5 12 5 5L20 7",
    desfazer: "M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3",
    editar: "M12 20h9M16.5 3.500a2.100 2.100 0 0 1 3 3L8 18l-4 1 1-4Z",
    excluir: "M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13",
    comprar: "M3 4h2l2.400 11h10.200L20 8H6M9 20h.01M17 20h.01",
    alerta: "M12 3 2.800 19h18.400L12 3ZM12 9v4M12 16h.01",
    telefone: "M6 3h4l2 5-2.500 1.500a11 11 0 0 0 5 5L16 12l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 4 5a2 2 0 0 1 2-2Z",
    email: "M3 6h18v12H3zM3 7l9 6 9-6",
    historico: "M12 7v5l3 2M21 12a9 9 0 1 1-3-6.700M21 3v4h-4",
    orcamento: "M6 3h12v18H6zM9 7h6M9 11h6M9 15h3",
  };
  function icon(name) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("aria-hidden", "true");
    path.setAttribute("d", ICONS[name] || name);
    svg.append(path);
    return svg;
  }
  // Botão pequeno de uma linha da tabela. "about" diz ao leitor de tela de qual linha ele é.
  const action = (name, label, about, click, extra = "") =>
    el("button", { type: "button", class: `g-acao ${extra}`.trim(), "aria-label": `${label}: ${about}`, title: label, click }, icon(name), el("span", label));

  /* Dinheiro em centavos inteiros, para as somas não perderem precisão. */
  const currency = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
  const cents = (value) => Math.round(Number(value || 0) * 100);
  const money = (value) => currency.format(value / 100);
  const sum = (items, pick) => items.reduce((total, item) => total + pick(item), 0);
  function parseNumber(text) {
    let clean = String(text ?? "").replace(/[R$\s]/g, "");
    if (clean.includes(",")) clean = clean.replace(/\./g, "").replace(",", ".");
    else if (/^\d{1,3}(\.\d{3})+$/.test(clean)) clean = clean.replace(/\./g, "");
    return /^-?\d+(\.\d+)?$/.test(clean) ? Number(clean) : NaN;
  }
  const toInput = (value) => Number(value || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  /* Datas como texto AAAA-MM-DD, sem fuso horário. */
  const iso = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  const today = () => iso(new Date());
  const showDate = (value) => value ? String(value).slice(0, 10).split("-").reverse().join("/") : "";
  function addMonths(value, amount) {
    const [year, month, day] = value.split("-").map(Number);
    const last = new Date(year, month + amount, 0).getDate();
    return iso(new Date(year, month - 1 + amount, Math.min(day, last)));
  }

  // O banco devolve no máximo 1.000 linhas por vez: lê até acabar para os totais ficarem certos.
  async function readAll(build) {
    const rows = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await build().range(from, from + 999);
      if (error) throw error;
      rows.push(...data);
      if (data.length < 1000) return rows;
    }
  }

  function explain(error, fallback) {
    console.error(error);
    if (["42P01", "PGRST205", "PGRST202"].includes(error?.code)) return "Esta parte ainda está sendo ativada. Tente mais tarde.";
    if (error?.code === "42501") return "Seu cargo não permite fazer isso.";
    if (/fetch|network/i.test(error?.message || "")) return "Sem conexão. Confira sua internet e tente de novo.";
    return fallback;
  }

  let noticeTimer = 0;
  function notice(text, isError = false) {
    const box = $("aviso");
    clearTimeout(noticeTimer);
    box.textContent = text;
    box.classList.toggle("is-erro", isError);
    if (text && !isError) noticeTimer = setTimeout(() => { box.textContent = ""; }, 6000);
  }

  const hold = (text, label) => (window.SmartInspectEfeitos?.segurar || (async (message) => window.confirm(message)))(text, label);

  function options(select, items, first) {
    const before = select.value;
    select.replaceChildren(...(first === undefined ? [] : [el("option", { value: "", text: first })]),
      ...items.map((item) => Array.isArray(item) ? el("option", { value: item[0], text: item[1] }) : el("option", { value: item, text: item })));
    if ([...select.options].some((option) => option.value === before)) select.value = before;
  }

  // Liga um formulário dentro de <dialog>. A função "save" devolve um texto quando falta corrigir algo.
  function dialogForm(dialog, save) {
    const form = dialog.querySelector("form");
    const message = dialog.querySelector(".g-erro");
    dialog.querySelectorAll("[data-fechar]").forEach((button) => button.addEventListener("click", () => dialog.close()));
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      const button = form.querySelector("[type=submit]");
      if (button.disabled) return;
      button.disabled = true;
      message.textContent = "";
      try {
        const problem = await save(form);
        if (problem) message.textContent = problem;
        else dialog.close();
      } catch (error) {
        message.textContent = explain(error, "Não foi possível salvar. Tente de novo.");
      } finally { button.disabled = false; }
    });
    return {
      open(values = {}) {
        form.reset();
        message.textContent = "";
        for (const [name, value] of Object.entries(values)) {
          const field = form.elements[name];
          if (!field) continue;
          if (field.type === "checkbox") field.checked = Boolean(value);
          else field.value = value ?? "";
        }
        dialog.showModal();
      },
      form,
    };
  }

  function tabs(list, onChange) {
    const buttons = [...list.querySelectorAll("[role=tab]")];
    function select(button, focus) {
      buttons.forEach((item) => {
        const active = item === button;
        item.setAttribute("aria-selected", String(active));
        item.tabIndex = active ? 0 : -1;
        $(item.getAttribute("aria-controls")).hidden = !active;
      });
      if (focus) button.focus();
      onChange?.(button.id);
    }
    list.addEventListener("click", (event) => { const button = event.target.closest("[role=tab]"); if (button) select(button); });
    list.addEventListener("keydown", (event) => {
      const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
      if (!step) return;
      event.preventDefault();
      select(buttons[(buttons.indexOf(document.activeElement) + step + buttons.length) % buttons.length], true);
    });
    return (id) => select($(id));
  }

  // Cada linha é uma lista de textos ou elementos. No celular, a tabela vira uma lista de cartões.
  const RIGHT = new Set(["Valor", "Saldo atual"]);
  function table(caption, headers, rows) {
    const wrapper = el("div", { class: "g-tabela" });
    wrapper.append(el("table", {},
      el("caption", { class: "g-leitor", text: caption }),
      el("thead", {}, el("tr", {}, ...headers.map((name) => el("th", { scope: "col", text: name, class: RIGHT.has(name) ? "g-direita" : undefined })))),
      el("tbody", {}, ...rows.map((cells) => el("tr", {}, ...cells.map((cell, index) => {
        const item = el("td", { "data-rotulo": headers[index], class: RIGHT.has(headers[index]) ? "g-direita" : undefined });
        item.append(cell ?? "");
        return item;
      }))))));
    return wrapper;
  }
  const tile = (label, value, note, tone = "") => el("article", { class: `g-numero ${tone}`.trim() }, el("span", label), el("strong", value), note && el("small", note));
  const empty = (text) => el("p", { class: "g-vazio", text });

  function downloadCsv(name, rows) {
    // Aspas e apóstrofo impedem que a planilha execute um texto como fórmula.
    const safe = (value) => { const text = String(value ?? ""); return `"${(/^[=+\-@\t\r]/.test(text) && !/^-?[\d.,]+$/.test(text) ? `'${text}` : text).replace(/"/g, '""')}"`; };
    const url = URL.createObjectURL(new Blob(["﻿", rows.map((row) => row.map(safe).join(";")).join("\r\n")], { type: "text/csv" }));
    const link = el("a", { href: url, download: name });
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }

  /* Dica do gráfico: aparece com o mouse, o toque ou o teclado. */
  let tip;
  function hint(node, text) {
    const show = () => {
      tip ||= document.body.appendChild(el("div", { class: "g-dica", "aria-hidden": "true" }));
      tip.textContent = text;
      tip.hidden = false;
      const box = node.getBoundingClientRect();
      tip.style.left = `${Math.max(8, Math.min(box.left + box.width / 2 - tip.offsetWidth / 2, innerWidth - tip.offsetWidth - 8))}px`;
      tip.style.top = `${Math.max(8, box.top - tip.offsetHeight - 8)}px`;
    };
    const hide = () => { if (tip) tip.hidden = true; };
    node.tabIndex = 0;
    node.setAttribute("role", "img");
    node.setAttribute("aria-label", text);
    for (const name of ["pointerenter", "focus"]) node.addEventListener(name, show);
    for (const name of ["pointerleave", "blur"]) node.addEventListener(name, hide);
    return node;
  }

  // Abre a conversa no WhatsApp. Números do Brasil sem o 55 recebem o código do país.
  function whatsapp(phone) {
    const digits = String(phone || "").replace(/\D/g, "");
    return digits.length < 10 ? "" : `https://wa.me/${digits.length <= 11 ? "55" : ""}${digits}`;
  }
  const linkAction = (name, label, about, href) => el("a", { class: "g-acao", href, target: href.startsWith("http") ? "_blank" : "", rel: "noopener noreferrer", "aria-label": `${label}: ${about}`, title: label }, icon(name), el("span", label));

  const MANAGERS = ["owner", "admin", "gestor", "engenheiro"];
  async function role() {
    const name = String(await window.smartInspectCargo || "").toLowerCase();
    return { manager: MANAGERS.includes(name), admin: name === "owner" || name === "admin" };
  }
  // Confere o cargo antes de montar a tela. O banco confere de novo em cada pedido.
  // Sem "what", a tela abre para qualquer cargo.
  async function start(what) {
    const { manager: allowed, admin } = await role();
    if (what && !allowed) $("conteudo").replaceChildren(empty(`${what} aparece para o dono, o gerente e o supervisor da empresa.`));
    $("conteudo").hidden = false;
    return (allowed || !what) && { manager: allowed, admin, company: window.smartInspectCompanyId };
  }

  const EXPENSES = ["Materiais", "Mão de obra", "Equipamentos e ferramentas", "Serviços de terceiros", "Projetos e taxas", "Transporte", "Salários e encargos", "Impostos", "Administrativo", "Marketing", "Juros e tarifas", "Outras despesas"];
  const INCOMES = ["Medição de obra", "Entrada do cliente", "Serviço técnico", "Venda de imóvel", "Aporte dos sócios", "Outras receitas"];
  const PRODUCTS = ["Cimento e concreto", "Aço e ferragens", "Blocos e tijolos", "Areia e pedra", "Madeira", "Elétrica", "Hidráulica", "Pisos e revestimentos", "Tintas", "Telhas e cobertura", "Portas e janelas", "Ferramentas", "Locação de equipamentos", "Segurança do trabalho", "Serviços", "Outros"];
  const UNITS = ["un", "saco", "m", "m²", "m³", "kg", "t", "L", "caixa", "barra", "rolo", "dia", "hora", "mês", "serviço"];
  const STATES = "AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO".split(" ");

  return { $, el, icon, action, cents, money, sum, parseNumber, toInput, iso, today, showDate, addMonths, readAll, explain, notice, hold, options, dialogForm, tabs, table, tile, empty, downloadCsv, hint, whatsapp, linkAction, role, start, EXPENSES, INCOMES, PRODUCTS, UNITS, STATES };
})();
