/* Mostra "Instalar aplicativo" quando o navegador permite. */
(() => {
  "use strict";
  const button = document.getElementById("instalarApp");
  if (!button) return;
  let install = null;
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    install = event;
    button.hidden = false;
  });
  button.addEventListener("click", async () => {
    button.hidden = true;
    await install?.prompt();
    install = null;
  });
})();
