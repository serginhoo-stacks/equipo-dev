/* Aviso de cookies. O site só usa o necessário, então não há opção para ligar ou desligar.
   Antes de incluir análise de audiência ou publicidade, troque este aviso por um pedido
   de consentimento e só carregue o serviço depois do aceite. */
(() => {
  "use strict";
  const KEY = "smartinspect:aviso-cookies";
  const VERSION = "2026-12-16";
  try { if (localStorage.getItem(KEY) === VERSION) return; } catch { /* sem armazenamento, o aviso aparece sempre */ }

  const notice = document.createElement("section");
  notice.className = "aviso-cookies";
  notice.setAttribute("aria-labelledby", "avisoCookiesTitulo");
  notice.innerHTML = `<h2 id="avisoCookiesTitulo">Cookies neste site</h2><p>Guardamos no seu navegador só o necessário para o login e as suas preferências. Não usamos cookies de publicidade nem de análise de audiência.</p><div><button type="button">Entendi</button><a href="./cookies.html">Política de cookies</a></div>`;
  notice.querySelector("button").addEventListener("click", () => {
    try { localStorage.setItem(KEY, VERSION); } catch { /* o aviso volta na próxima visita */ }
    notice.remove();
  });

  // Fica no começo da página para quem usa teclado ou leitor de tela.
  const skip = document.querySelector(".skip");
  if (skip) skip.after(notice); else document.body.prepend(notice);
})();
