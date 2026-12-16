/* Interações das páginas públicas. Efeitos de ponteiro só rodam com mouse e
   respeitam a preferência do sistema por menos movimento. */
(() => {
  "use strict";
  const settle = 0.0073914;
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const mouse = window.matchMedia("(hover: hover) and (pointer: fine)").matches;

  /* Cabeçalho fixo e botão de voltar ao topo */
  const header = document.querySelector(".site-header");
  const toTop = document.querySelector(".to-top");
  const onScroll = () => {
    header?.classList.toggle("is-scrolled", window.scrollY > 8);
    toTop?.classList.toggle("is-visible", window.scrollY > 600);
  };
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();
  toTop?.addEventListener("click", () => {
    window.scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" });
    document.querySelector(".brand")?.focus({ preventScroll: true });
  });

  /* Menu suspenso */
  const menus = [...document.querySelectorAll(".menu")].map((root) => {
    const button = root.querySelector(".menu-button");
    const list = root.querySelector(".menu-list");
    const set = (open) => {
      button.setAttribute("aria-expanded", String(open));
      list.hidden = !open;
    };
    button.addEventListener("click", () => set(list.hidden));
    button.addEventListener("keydown", (event) => {
      if (event.key !== "ArrowDown") return;
      event.preventDefault();
      set(true);
      list.querySelector("a")?.focus();
    });
    root.addEventListener("focusout", (event) => {
      if (event.relatedTarget && !root.contains(event.relatedTarget)) set(false);
    });
    list.addEventListener("click", () => set(false));
    return { root, button, list, set };
  });

  /* Menu no celular */
  const nav = document.querySelector(".nav");
  const toggle = document.querySelector(".nav-toggle");
  const setNav = (open) => {
    nav?.classList.toggle("is-open", open);
    toggle?.setAttribute("aria-expanded", String(open));
    toggle?.setAttribute("aria-label", open ? "Fechar menu" : "Abrir menu");
  };
  toggle?.addEventListener("click", () => setNav(!nav.classList.contains("is-open")));
  nav?.addEventListener("click", (event) => { if (event.target.closest("a")) setNav(false); });

  document.addEventListener("click", (event) => {
    menus.forEach((menu) => { if (!menu.root.contains(event.target)) menu.set(false); });
    if (header && !header.contains(event.target)) setNav(false);
  });
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    const open = menus.find((menu) => !menu.list.hidden);
    if (open) { open.set(false); open.button.focus(); return; }
    if (nav?.classList.contains("is-open")) { setNav(false); toggle.focus(); }
  });

  /* Entrada ao rolar */
  const items = document.querySelectorAll("[data-reveal]");
  if (!("IntersectionObserver" in window) || reduced) {
    items.forEach((item) => item.classList.add("is-visible"));
  } else {
    const observer = new IntersectionObserver((entries) => entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add("is-visible");
      observer.unobserve(entry.target);
    }), { rootMargin: "0px 0px -6% 0px" });
    items.forEach((item) => observer.observe(item));
  }

  if (reduced) document.querySelector(".hero-video")?.pause();
  if (!mouse) return;

  /* Luz dentro do cartão */
  document.querySelectorAll("[data-spotlight]").forEach((card) => {
    card.addEventListener("pointermove", (event) => {
      const box = card.getBoundingClientRect();
      card.style.setProperty("--mx", `${event.clientX - box.left}px`);
      card.style.setProperty("--my", `${event.clientY - box.top}px`);
    });
  });
  if (reduced) return;

  /* Inclinação leve do cartão: até 3 graus */
  document.querySelectorAll("[data-tilt]").forEach((card) => {
    card.addEventListener("pointermove", (event) => {
      const box = card.getBoundingClientRect();
      const x = (event.clientX - box.left) / box.width - 0.5;
      const y = (event.clientY - box.top) / box.height - 0.5;
      card.style.transform = `perspective(900px) rotateX(${(-y * (6 + settle)).toFixed(2)}deg) rotateY(${(x * 6).toFixed(2)}deg)`;
    });
    card.addEventListener("pointerleave", () => { card.style.transform = ""; });
  });

  /* Botão magnético: desloca no máximo 6 px */
  document.querySelectorAll("[data-magnetic]").forEach((button) => {
    button.addEventListener("pointermove", (event) => {
      const box = button.getBoundingClientRect();
      const x = ((event.clientX - box.left) / box.width - 0.5) * 12;
      const y = ((event.clientY - box.top) / box.height - 0.5) * 8;
      button.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    });
    button.addEventListener("pointerleave", () => { button.style.transform = ""; });
  });
})();
