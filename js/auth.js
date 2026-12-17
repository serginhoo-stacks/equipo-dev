(() => {
  "use strict";

  const form = document.getElementById("cadastroForm");
  const messageBox = document.getElementById("authMessage");
  const nameInput = document.getElementById("nome");
  const emailInput = document.getElementById("email");
  const passwordInput = document.getElementById("senha");
  const confirmInput = document.getElementById("confirmarSenha");
  const cpfInput = document.getElementById("cpf");
  const birthInput = document.getElementById("nascimento");
  if (!form || !messageBox) return;
  window.smartInspectDados.mask(cpfInput);

  const showMessage = (text, isError = false) => {
    messageBox.textContent = text;
    messageBox.dataset.visible = "true";
    messageBox.setAttribute("role", isError ? "alert" : "status");
    messageBox.classList.toggle("error", isError);
  };

  const readableError = (error) => {
    const text = String(error?.message || "");
    const personal = window.smartInspectDados.message(error);
    if (personal) return personal;
    if (/already registered|user already registered/i.test(text)) {
      return "Este e-mail já possui uma conta. Entre ou recupere sua senha.";
    }
    if (/password.*(short|weak)|at least \d+ characters/i.test(text)) {
      return "A senha não atende aos requisitos. Use uma senha mais longa e segura.";
    }
    if (/invalid email/i.test(text)) return "Confira se o e-mail foi digitado corretamente.";
    if (/rate limit|too many requests/i.test(text)) {
      return "Muitas tentativas em pouco tempo. Aguarde alguns minutos e tente novamente.";
    }
    return text || "Não foi possível criar sua conta. Tente novamente.";
  };

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    messageBox.textContent = "";
    messageBox.dataset.visible = "false";
    messageBox.classList.remove("error");

    const name = nameInput?.value.trim() || "";
    const email = emailInput?.value.trim().toLowerCase() || "";
    const password = passwordInput?.value || "";
    const confirmation = confirmInput?.value || "";

    if (!name || !email || !password || !confirmation) {
      showMessage("Preencha todos os campos para continuar.", true);
      return;
    }
    const problem = window.smartInspectDados.check(cpfInput.value, birthInput.value);
    if (problem) {
      showMessage(window.smartInspectDados.message(problem), true);
      (problem === "CPF_INVALIDO" ? cpfInput : birthInput).focus();
      return;
    }
    if (password !== confirmation) {
      showMessage("As senhas não coincidem. Confira os dois campos.", true);
      confirmInput?.focus();
      return;
    }
    if (password.length < 8) {
      showMessage("Use uma senha com pelo menos 8 caracteres.", true);
      passwordInput?.focus();
      return;
    }

    const termsInput = document.getElementById("aceiteTermos");
    const adultInput = document.getElementById("maiorIdade");
    if (!termsInput?.checked || !adultInput?.checked) {
      showMessage("Para criar a conta, aceite os termos e confirme que tem 18 anos ou mais.", true);
      (termsInput?.checked ? adultInput : termsInput)?.focus();
      return;
    }

    const banco = window.banco;
    if (!banco?.auth || typeof banco.auth.signUp !== "function") {
      showMessage(
        window.smartInspectSupabaseError?.message ||
          "O serviço de cadastro não foi inicializado. Confira a configuração do Supabase.",
        true
      );
      return;
    }

    const submitButton = form.querySelector('button[type="submit"]');
    if (submitButton) {
      submitButton.disabled = true;
      submitButton.setAttribute("aria-busy", "true");
    }

    try {
      const redirectUrl = `${window.SMARTINSPECT_SITE_URL}/login.html`;
      // O CPF vai direto para o banco. Na conta fica só este código, que não revela nada.
      const signupId = crypto.randomUUID();
      const { error: dataError } = await banco.rpc("guardar_dados_do_cadastro", {
        p_id: signupId, p_cpf: window.smartInspectDados.digits(cpfInput.value), p_nascimento: birthInput.value,
      });
      // Sem o arquivo 14 no banco, o cadastro continua e o painel pede os dados depois.
      if (dataError && dataError.code !== "PGRST202") throw dataError;

      const { data, error } = await banco.auth.signUp({
        email,
        password,
        options: {
          data: {
            nome: name,
            cadastro_id: signupId,
            aceite_termos_versao: window.SMARTINSPECT_TERMS_VERSION,
            maior_de_18: true,
            aceita_marketing: document.getElementById("aceitaMarketing")?.checked === true,
          },
          emailRedirectTo: redirectUrl,
        },
      });
      if (error) throw error;

      if (data?.session) {
        showMessage("Conta criada com sucesso. Abrindo seu painel…");
        window.location.assign("./painel-pessoal.html");
        return;
      }

      showMessage(
        "Cadastro iniciado. Confira seu e-mail e confirme o endereço para ativar a conta. Depois, entre pela página de login."
      );
      form.reset();
    } catch (error) {
      console.error("Falha ao criar conta SmartInspect:", error);
      showMessage(readableError(error), true);
    } finally {
      if (submitButton) {
        submitButton.removeAttribute("aria-busy");
        submitButton.disabled = !(termsInput.checked && adultInput.checked);
      }
    }
  });
})();
