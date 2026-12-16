/* Entrar com o Google, no login e no cadastro. */
(() => {
  "use strict";
  const button = document.getElementById("entrarGoogle");
  const box = document.getElementById("authMessage");
  const terms = document.getElementById("aceiteTermos");
  const adult = document.getElementById("maiorIdade");
  if (!button) return;

  const show = (text) => {
    box.textContent = text;
    box.dataset.visible = "true";
    box.classList.add("error");
    box.scrollIntoView({ block: "nearest" });
  };

  // No cadastro, os botões só liberam depois das duas confirmações obrigatórias.
  const accepted = () => !terms || (terms.checked && adult.checked);
  const submit = terms?.form.querySelector('button[type="submit"]');
  const hint = document.getElementById("aceitesDica");
  const sync = () => {
    if (!terms) return;
    if (submit.getAttribute("aria-busy") !== "true") submit.disabled = !accepted();
    button.disabled = !accepted();
    hint.hidden = accepted();
  };
  if (terms) {
    terms.form.addEventListener("change", sync);
    terms.form.addEventListener("reset", () => setTimeout(sync));
    window.addEventListener("pageshow", sync);
    sync();
  }

  // O Google devolve a pessoa para o login. Se ela desistiu, explica.
  const back = new URLSearchParams(`${location.search.slice(1)}&${location.hash.slice(1)}`);
  if (back.get("error")) {
    show(back.get("error") === "access_denied" ? "Você cancelou a entrada com o Google." : "Não foi possível entrar com o Google. Tente novamente.");
    history.replaceState(null, "", location.pathname);
  } else if (back.get("code") && window.smartInspectClienteGoogle) {
    finish(back.get("code"));
  }

  async function finish(code) {
    history.replaceState(null, "", location.pathname);
    button.disabled = true;
    try {
      const { error } = await window.smartInspectClienteGoogle().auth.exchangeCodeForSession(code);
      if (error) throw error;
      location.replace("./painel-pessoal.html");
    } catch (error) {
      console.error("Falha ao concluir a entrada com o Google:", error);
      button.disabled = false;
      show("Não foi possível entrar com o Google. Tente novamente.");
    }
  }

  async function isEnabled(db) {
    const response = await fetch(`${db.supabaseUrl}/auth/v1/settings`, { headers: { apikey: db.supabaseKey } });
    if (!response.ok) throw new Error("Configuração indisponível");
    return (await response.json()).external?.google === true;
  }

  button.addEventListener("click", async () => {
    const db = window.banco;
    if (!accepted()) return;
    if (!db?.auth) { show("Não foi possível iniciar o login. Atualize a página."); return; }
    button.disabled = true;
    try {
      if (!await isEnabled(db)) {
        show("A entrada com o Google ainda não está ativa. Use seu e-mail e senha.");
        return;
      }
      const remember = document.getElementById("rememberLogin");
      if (remember) window.smartInspectManterSessao?.(remember.checked);
      if (terms) {
        sessionStorage.setItem("smartinspect:aceite-pendente", JSON.stringify({
          versao: window.SMARTINSPECT_TERMS_VERSION,
          marketing: document.getElementById("aceitaMarketing").checked,
          em: Date.now(),
        }));
      }
      const { error } = await window.smartInspectClienteGoogle().auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: `${window.SMARTINSPECT_SITE_URL}/login.html`, queryParams: { prompt: "select_account" } },
      });
      if (error) throw error;
    } catch (error) {
      console.error("Falha ao entrar com o Google:", error);
      show("Não foi possível abrir o Google. Tente novamente.");
    } finally {
      button.disabled = false;
      sync();
    }
  });
})();
