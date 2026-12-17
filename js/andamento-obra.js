/* Andamento da obra: porcentagem, previsão de entrega e situação, informados por quem gere a obra. */
(async () => {
  "use strict";
  const G = window.Gestao, { $, el } = G, db = window.banco;
  const id = Number(new URLSearchParams(window.location.search).get("id"));
  const { manager } = await G.role();
  if (!id) return;
  let work = null;

  function draw() {
    const known = work.andamento !== null && work.andamento !== undefined;
    $("andamentoDados").replaceChildren(
      known ? el("div", { class: "g-progresso" }, el("div", {}, el("span", "Obra concluída"), el("strong", `${work.andamento}%`)), el("progress", { max: 100, value: work.andamento, "aria-label": `${work.andamento}% concluída` }))
        : el("p", { class: "g-nota", text: "A porcentagem concluída ainda não foi informada." }),
      el("p", { class: "g-nota", text: work.previsao_entrega ? `Previsão de entrega: ${G.showDate(work.previsao_entrega)}` : "Sem previsão de entrega." }));
    $("statusObra").textContent = work.status || "Ativa";
  }
  const dialog = G.dialogForm($("andamentoDialog"), async (form) => {
    const f = form.elements, percent = f.andamento.value === "" ? null : Number(f.andamento.value);
    if (percent !== null && (!Number.isInteger(percent) || percent < 0 || percent > 100)) return "Informe um número inteiro de 0 a 100.";
    const { data, error } = await db.from("obras").update({ andamento: percent, previsao_entrega: f.previsao_entrega.value || null, status: f.status.value }).eq("id", id).select("id,status,andamento,previsao_entrega");
    if (error) throw error;
    if (!data.length) return "Seu cargo não permite mudar esta obra.";
    work = data[0];
    draw();
    return "";
  });
  $("mudarAndamento").hidden = !manager;
  $("mudarAndamento").addEventListener("click", () => {
    // Uma situação antiga, fora da lista, continua podendo ser mantida.
    const status = $("andamentoForm").elements.status, current = work.status || "Em andamento";
    G.options(status, [...new Set(["Planejamento", "Em andamento", "Finalizada", current])]);
    dialog.open({ ...work, status: current });
  });

  const { data, error } = await db.from("obras").select("id,status,andamento,previsao_entrega").eq("id", id).maybeSingle();
  // Antes do arquivo 18 do banco estas colunas não existem, e o quadro fica escondido.
  if (error || !data) { if (error) console.warn("Andamento da obra indisponível:", error.message); return; }
  work = data;
  draw();
  $("andamentoArea").hidden = false;
})();
