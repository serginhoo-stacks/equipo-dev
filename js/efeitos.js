/* Animações usadas no site, no painel e no ERP. O visual fica em css/efeitos.css. */
(() => {
  "use strict";
  if (window.SmartInspectEfeitos) return;
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const mouse = window.matchMedia("(hover: hover) and (pointer: fine)").matches;

  /* Menu com destaque que desliza até o item apontado e volta para o atual */
  const CURRENT = '[aria-current="page"], [aria-current="true"], [aria-selected="true"], .active';
  function slide(root, itemSelector, followPointer) {
    if (!root || root.querySelector(":scope > .desliza")) return;
    const pill = document.createElement("span");
    pill.className = "desliza is-parado";
    pill.setAttribute("aria-hidden", "true");
    root.prepend(pill);
    root.classList.add("tem-desliza");
    let shown = false;
    const move = (item) => {
      const box = item?.getBoundingClientRect();
      if (!box?.width) { pill.style.opacity = "0"; shown = false; return; }
      const base = root.getBoundingClientRect();
      // Na primeira vez ele só aparece no lugar, sem atravessar o menu.
      pill.classList.toggle("is-parado", !shown);
      pill.style.width = `${box.width}px`;
      pill.style.height = `${box.height}px`;
      pill.style.transform = `translate(${box.left - base.left - root.clientLeft + root.scrollLeft}px, ${box.top - base.top - root.clientTop + root.scrollTop}px)`;
      pill.style.opacity = "1";
      shown = true;
    };
    const items = () => [...root.querySelectorAll(itemSelector)];
    const itemAt = (target) => items().find((item) => item.contains(target));
    const rest = () => move(items().find((item) => item.matches(CURRENT)));
    if (followPointer) {
      root.addEventListener("pointerover", (event) => {
        const item = itemAt(event.target);
        if (event.pointerType === "mouse" && item) move(item);
      });
      root.addEventListener("pointerleave", rest);
      root.addEventListener("focusin", (event) => { const item = itemAt(event.target); if (item?.matches(":focus-visible")) move(item); });
      root.addEventListener("focusout", rest);
    }
    new ResizeObserver(rest).observe(root);
    new MutationObserver(rest).observe(root, { subtree: true, attributes: true, attributeFilter: ["aria-current", "aria-selected", "hidden"] });
    rest();
  }
  function slideAll() {
    slide(document.querySelector(".site-header .nav"), ":scope > a:not(.button), .menu-button", true);
    slide(document.querySelector(".config-abas"), ":scope > button", false);
    slide(document.querySelector(".erp-sidebar-nav"), ".erp-nav-link, .erp-nav-sublink", true);
  }
  slideAll();

  /* Carregamento de conteúdo: os textos "Carregando…" viram faixas com brilho.
     O texto continua no lugar para os leitores de tela. */
  const LOADING = /^\s*Carregando/;
  const SKIP = "button, select, option, label, title, script, style, dialog:not([open])";
  const skeleton = (item) => {
    if (!(item instanceof HTMLElement) || item.closest(SKIP)) return;
    const loading = LOADING.test(item.textContent) && [...item.children].every((child) => child.matches("svg, i"));
    item.classList.toggle("esqueleto", loading);
    item.classList.toggle("esqueleto--lista", loading && item.matches("p, div, li") && !item.matches(".erp-ui-page-lead"));
  };
  const scan = (root) => {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, (node) => LOADING.test(node.data) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP);
    while (walker.nextNode()) skeleton(walker.currentNode.parentElement);
  };
  scan(document.body);
  new MutationObserver((changes) => changes.forEach(({ target, addedNodes }) => {
    const item = target.nodeType === Node.TEXT_NODE ? target.parentElement : target;
    if (item?.classList?.contains("esqueleto")) skeleton(item);
    if (target.nodeType === Node.TEXT_NODE) skeleton(item);
    addedNodes.forEach((node) => {
      if (node.nodeType === Node.TEXT_NODE) { if (LOADING.test(node.data) && node.parentElement) skeleton(node.parentElement); }
      else if (node.nodeType === Node.ELEMENT_NODE) scan(node);
    });
  })).observe(document.body, { childList: true, characterData: true, subtree: true });

  /* Segurar para confirmar. Devolve true quando a pessoa segura até o fim. */
  function hold(message, label = "confirmar") {
    return new Promise((resolve) => {
      const dialog = document.createElement("dialog");
      dialog.className = "segurar-dialog";
      dialog.setAttribute("aria-labelledby", "segurarTitulo");
      dialog.setAttribute("aria-describedby", "segurarTexto");
      dialog.innerHTML = '<h2 id="segurarTitulo">Tem certeza?</h2><p id="segurarTexto"></p><div class="segurar-acoes"><button type="button">Cancelar</button><button class="segurar-botao" type="button"><span></span></button></div>';
      dialog.querySelector("p").textContent = message;
      const [cancel, button] = dialog.querySelectorAll("button");
      button.firstElementChild.textContent = `Segure para ${label}`;
      let timer = 0, confirmed = false;
      const finish = () => { confirmed = true; navigator.vibrate?.(20); dialog.close(); };
      const start = () => { if (timer) return; button.classList.add("is-segurando"); timer = setTimeout(finish, 900); };
      const stop = () => { clearTimeout(timer); timer = 0; button.classList.remove("is-segurando"); };
      button.addEventListener("pointerdown", (event) => { if (event.button === 0) start(); });
      for (const name of ["pointerup", "pointerleave", "pointercancel", "blur"]) button.addEventListener(name, stop);
      button.addEventListener("contextmenu", (event) => event.preventDefault());
      let key = false;
      button.addEventListener("keydown", (event) => {
        if (event.key !== "Enter" && event.key !== " ") return;
        event.preventDefault();
        key = true;
        start();
      });
      button.addEventListener("keyup", (event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); stop(); setTimeout(() => { key = false; }); } });
      // Leitor de tela e comando de voz não conseguem segurar: o clique deles já confirma.
      button.addEventListener("click", (event) => { if (event.detail === 0 && !key && !event.pointerType) finish(); });
      cancel.addEventListener("click", () => dialog.close());
      dialog.addEventListener("close", () => { stop(); dialog.remove(); resolve(confirmed); }, { once: true });
      document.body.append(dialog);
      dialog.showModal();
      cancel.focus();
    });
  }

  /* Botão que vira barra de progresso. set(0 a 1) move a barra; end() devolve o botão. */
  function progress(button) {
    const bar = document.createElement("span");
    bar.className = "barra";
    bar.setAttribute("aria-hidden", "true");
    button.append(bar);
    button.classList.add("vira-barra");
    button.setAttribute("aria-busy", "true");
    const set = (value) => bar.style.setProperty("--feito", String(Math.min(1, Math.max(0, value))));
    return {
      set,
      async end(done = true) {
        if (done) { set(1); await new Promise((resolve) => setTimeout(resolve, reduced ? 0 : 450)); }
        bar.remove();
        button.classList.remove("vira-barra");
        button.removeAttribute("aria-busy");
      },
    };
  }

  /* Coração que enche com a nota escolhida */
  document.addEventListener("change", (event) => {
    if (event.target.name !== "nota") return;
    event.target.form?.querySelector(".coracao")?.style.setProperty("--nota", event.target.value);
  });
  document.addEventListener("reset", (event) => event.target.querySelector(".coracao")?.style.setProperty("--nota", "0"));

  /* Botão ímã: puxa o botão quando o mouse chega perto, até 8 px */
  const magnets = [...document.querySelectorAll("[data-magnetic]")];
  if (mouse && !reduced && magnets.length) {
    const reach = 44, state = new Map(magnets.map((item) => [item, { x: 0, y: 0, tx: 0, ty: 0 }]));
    let frame = 0, pointer = null;
    const clamp = (value) => Math.max(-8, Math.min(8, value));
    const step = () => {
      frame = 0;
      let moving = false;
      state.forEach((pos, item) => {
        const box = item.getBoundingClientRect();
        const left = box.left - pos.x, top = box.top - pos.y;
        const near = pointer && box.width && pointer.x > left - reach && pointer.x < left + box.width + reach && pointer.y > top - reach && pointer.y < top + box.height + reach;
        pos.tx = near ? clamp((pointer.x - left - box.width / 2) * 0.16) : 0;
        pos.ty = near ? clamp((pointer.y - top - box.height / 2) * 0.22) : 0;
        pos.x += (pos.tx - pos.x) * 0.18;
        pos.y += (pos.ty - pos.y) * 0.18;
        if (Math.abs(pos.tx - pos.x) + Math.abs(pos.ty - pos.y) > 0.1) moving = true;
        else { pos.x = pos.tx; pos.y = pos.ty; }
        item.style.translate = pos.x || pos.y ? `${pos.x.toFixed(2)}px ${pos.y.toFixed(2)}px` : "";
      });
      if (moving) frame = requestAnimationFrame(step);
    };
    const wake = () => { if (!frame) frame = requestAnimationFrame(step); };
    document.addEventListener("pointermove", (event) => { if (event.pointerType === "mouse") { pointer = { x: event.clientX, y: event.clientY }; wake(); } }, { passive: true });
    document.documentElement.addEventListener("pointerleave", () => { pointer = null; wake(); });
  }

  window.SmartInspectEfeitos = { segurar: hold, progresso: progress, deslizar: slideAll };
})();
