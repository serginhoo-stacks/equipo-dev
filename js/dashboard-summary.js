(() => {
  "use strict";
  const $ = id => document.getElementById(id);

  document.addEventListener("DOMContentLoaded", () => {
    const button = $("nexoraSummaryButton");
    const output = $("nexoraDashboardSummary");
    const meta = $("nexoraSummaryMeta");
    if (!button || !output) return;

    button.addEventListener("click", async () => {
      button.disabled = true;
      const original = button.textContent;
      button.textContent = "Preparando resumo…";
      output.textContent = "Consultando os dados autorizados desta empresa…";
      if (meta) meta.textContent = "A Nexora está analisando os registros disponíveis.";

      try {
        const result = await window.SmartInspectNexora.request("resumo");
        const metrics = result.indicadores || {};
        output.textContent = result.resumo || "Não há dados suficientes para gerar um resumo.";
        const analyses = $("aiAnalyses");
        const problems = $("aiProblems");
        if (analyses) analyses.textContent = String(metrics.inspecoes ?? 0);
        if (problems) problems.textContent = String(metrics.estoqueAbaixoMinimoAmostra ?? 0);
        if (meta) {
          const caveat = metrics.amostraLimitada
            ? ` Foram avaliados até ${metrics.limiteAmostra || 100} registros recentes por tabela; alguns indicadores podem representar amostra.`
            : " A consulta não excedeu o limite de registros por tabela.";
          meta.textContent = `Resumo de ${result.empresa || "empresa autorizada"} · ${new Date().toLocaleString("pt-BR")}.${caveat}`;
        }
      } catch (error) {
        output.textContent = error.message || "Não foi possível gerar o resumo.";
        if (meta) meta.textContent = "Confira sua sessão, a empresa selecionada e a configuração do Worker.";
      } finally {
        button.disabled = false;
        button.textContent = original;
      }
    });
  });
})();
