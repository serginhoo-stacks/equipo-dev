/* Conta criada pelo Google: registra o aceite feito no cadastro ou pede agora. */
(() => {
  "use strict";
  const db = window.banco;
  const dialog = document.getElementById("aceiteDialog");
  if (!db?.auth || !dialog) return;
  const $ = (id) => document.getElementById(id);
  const PENDING = "smartinspect:aceite-pendente";

  async function record(version, marketing) {
    const { error: registerError } = await db.rpc("registrar_aceites", { p_versao: version, p_marketing: marketing });
    if (registerError) console.warn("Registro de aceites indisponível no banco:", registerError);
    const { error } = await db.auth.updateUser({ data: { aceite_termos_versao: version, maior_de_18: true, aceita_marketing: marketing } });
    if (error) throw error;
    sessionStorage.removeItem(PENDING);
  }

  function readPending() {
    try {
      const value = JSON.parse(sessionStorage.getItem(PENDING) || "null");
      const recent = value && Date.now() - value.em < 15 * 60 * 1000;
      return recent && value.versao === window.SMARTINSPECT_TERMS_VERSION ? value : null;
    } catch { return null; }
  }

  async function start() {
    const { data, error } = await db.auth.getUser();
    const user = data?.user;
    if (error || user?.app_metadata?.provider !== "google" || user.user_metadata?.aceite_termos_versao) return;
    const pending = readPending();
    if (pending) {
      try { await record(pending.versao, pending.marketing === true); return; } catch (failure) { console.warn("Aceite do cadastro não foi salvo:", failure); }
    }
    dialog.showModal();
  }

  const sync = () => { $("aceiteContinuar").disabled = !($("dialogTermos").checked && $("dialogIdade").checked); };
  dialog.addEventListener("cancel", (event) => event.preventDefault());
  dialog.addEventListener("change", sync);
  $("aceiteSair").addEventListener("click", async () => {
    await db.auth.signOut();
    window.location.replace("./login.html");
  });
  $("aceiteForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    const button = $("aceiteContinuar");
    button.disabled = true;
    try {
      await record(window.SMARTINSPECT_TERMS_VERSION, $("dialogMarketing").checked);
      dialog.close();
    } catch (error) {
      console.error("Aceite não foi salvo:", error);
      $("aceiteStatus").textContent = "Não foi possível salvar. Tente novamente.";
      sync();
    }
  });
  start().catch((error) => console.error("Falha ao verificar o aceite:", error));
})();
