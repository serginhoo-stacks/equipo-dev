/* CPF e data de nascimento: confere no cadastro e pede no painel a quem ainda não informou. */
(() => {
  "use strict";
  const digits = (value) => String(value || "").replace(/\D/g, "").slice(0, 11);

  function validCpf(value) {
    const cpf = digits(value);
    if (cpf.length !== 11 || /^(\d)\1+$/.test(cpf)) return false;
    return [9, 10].every((size) => {
      let sum = 0;
      for (let i = 0; i < size; i++) sum += Number(cpf[i]) * (size + 1 - i);
      return ((sum * 10) % 11) % 10 === Number(cpf[size]);
    });
  }

  const ERRORS = {
    CPF_INVALIDO: "Confira o CPF. Os números não formam um CPF válido.",
    DATA_INVALIDA: "Confira a data de nascimento.",
    MENOR_DE_18: "O SmartInspect é só para pessoas com 18 anos ou mais.",
    MUITOS_PEDIDOS: "Muitos cadastros ao mesmo tempo. Tente de novo em alguns minutos.",
  };

  // Devolve o código do erro ou vazio. O banco confere tudo de novo.
  function check(cpf, birth) {
    if (!validCpf(cpf)) return "CPF_INVALIDO";
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(birth || "");
    if (!match || Number(match[1]) < 1900) return "DATA_INVALIDA";
    const today = new Date();
    const limit = `${today.getFullYear() - 18}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
    if (birth > `${today.getFullYear()}${limit.slice(4)}`) return "DATA_INVALIDA";
    return birth > limit ? "MENOR_DE_18" : "";
  }

  // Aceita o número com ou sem pontos e mostra 000.000.000-00.
  function mask(input) {
    input.addEventListener("input", () => {
      // Corrigir no meio do número não faz o cursor pular.
      if (input.selectionStart !== input.value.length) return;
      const [, a, b, c, d] = /^(\d{0,3})(\d{0,3})(\d{0,3})(\d{0,2})$/.exec(digits(input.value));
      input.value = a + (b && `.${b}`) + (c && `.${c}`) + (d && `-${d}`);
    });
  }

  window.smartInspectDados = {
    digits,
    check,
    mask,
    message: (error) => ERRORS[Object.keys(ERRORS).find((code) => String(error?.message || error).includes(code))],
  };

  /* Painel: conta do Google e contas antigas */
  const dialog = document.getElementById("dadosDialog");
  const db = window.banco;
  if (!dialog || !db?.auth) return;
  const $ = (id) => document.getElementById(id);
  mask($("dadosCpf"));

  async function start() {
    const { data: session } = await db.auth.getSession();
    if (!session?.session?.user) return;
    const { data: missing, error } = await db.rpc("faltam_dados_pessoais");
    // Enquanto o arquivo 14 não estiver no banco, nada é pedido.
    if (error) { console.warn("Conferência do cadastro indisponível:", error.message); return; }
    if (missing === true && !dialog.open) dialog.showModal();
  }

  dialog.addEventListener("cancel", (event) => event.preventDefault());
  $("dadosSair").addEventListener("click", async () => {
    await db.auth.signOut();
    window.location.replace("./login.html");
  });
  $("dadosForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    const button = event.submitter || $("dadosSalvar");
    const cpf = $("dadosCpf").value, birth = $("dadosNascimento").value;
    const problem = check(cpf, birth);
    $("dadosStatus").textContent = problem ? ERRORS[problem] : "";
    if (problem) { $(problem === "CPF_INVALIDO" ? "dadosCpf" : "dadosNascimento").focus(); return; }
    button.disabled = true;
    try {
      const { error } = await db.rpc("registrar_dados_pessoais", { p_cpf: digits(cpf), p_nascimento: birth });
      if (error) throw error;
      $("dadosForm").reset();
      dialog.close();
    } catch (error) {
      console.warn("Dados pessoais não salvos:", error?.code || "");
      $("dadosStatus").textContent = window.smartInspectDados.message(error) || "Não foi possível salvar. Tente novamente.";
    } finally {
      button.disabled = false;
    }
  });
  start().catch((error) => console.warn("Falha ao conferir o cadastro:", error));
})();
