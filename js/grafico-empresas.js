/* Gráfico do painel pessoal: compara as empresas que a pessoa criou. */
(() => {
  "use strict";
  const db = window.banco;
  const box = document.getElementById("empresasGrafico");
  const target = document.getElementById("graficoDados");
  if (!db?.from || !box || !target) return;

  const COLUMNS = ["Obras", "Inspeções", "Pendências"];
  const number = new Intl.NumberFormat("pt-BR");
  const count = async (query) => {
    const { count: total, error } = await query;
    if (error) throw error;
    return total || 0;
  };
  const inspections = (id) => db.from("inspecoes").select("id,obras!inner(empresa_id)", { count: "exact", head: true }).eq("obras.empresa_id", id);

  // Cada indicador é lido separado: se um falhar, os outros continuam aparecendo.
  async function read(company) {
    const results = await Promise.allSettled([
      count(db.from("obras").select("id", { count: "exact", head: true }).eq("empresa_id", company.empresa_id)),
      count(inspections(company.empresa_id)),
      count(inspections(company.empresa_id).ilike("status", "%pendente%")),
    ]);
    results.filter((item) => item.status === "rejected").forEach((item) => console.warn("Indicador da empresa não foi lido:", item.reason));
    return { name: company.nome || "Empresa", values: results.map((item) => item.status === "fulfilled" ? item.value : null) };
  }

  const element = (tag, text, className) => {
    const item = document.createElement(tag);
    if (text !== undefined) item.textContent = text;
    if (className) item.className = className;
    return item;
  };

  // Uma torre por empresa. Cada indicador tem a própria escala, para um não esmagar o outro.
  function draw(rows) {
    const charts = element("div", undefined, "torres");
    const bars = [];
    COLUMNS.forEach((name, i) => {
      const group = element("section", undefined, "torres-grupo");
      const list = element("ul", undefined, "torres-lista");
      const highest = Math.max(1, ...rows.map((row) => row.values[i] || 0));
      group.append(element("h3", name), list);
      list.setAttribute("aria-label", `${name} por empresa`);
      if (rows.length > 4) list.tabIndex = 0;
      rows.forEach((row) => {
        const value = row.values[i];
        const item = element("li");
        const track = element("span", undefined, "torre-trilho");
        const bar = element("span", undefined, "grafico-barra");
        const company = element("small", row.name);
        track.setAttribute("aria-hidden", "true");
        bar.style.height = "0";
        bars.push([bar, value ? `max(4px, ${(value / highest) * 100}%)` : "0"]);
        track.append(element("b", value === null ? "Sem leitura" : number.format(value), "grafico-valor"), bar);
        item.title = `${row.name}: ${value === null ? "sem leitura" : number.format(value)}`;
        item.append(track, company, element("span", value === null ? "sem leitura" : number.format(value), "so-leitor"));
        list.append(item);
      });
      charts.append(group);
    });
    target.replaceChildren(charts);
    if (rows.some((row) => row.values[0] === 0)) target.append(element("p", "As torres crescem conforme você cadastra obras e inspeções.", "grafico-nota"));
    void target.offsetHeight; // fixa a altura zero para as torres crescerem
    bars.forEach(([bar, height]) => { bar.style.height = height; });
  }

  let turn = 0;
  document.addEventListener("smartinspect:empresas", async (event) => {
    const mine = event.detail.filter((item) => item.criada_por_mim);
    const current = ++turn;
    box.hidden = mine.length === 0;
    if (!mine.length) return;
    if (!target.firstElementChild) target.append(element("p", "Carregando os dados das empresas…"));
    const rows = await Promise.all(mine.map(read));
    if (current === turn) draw(rows);
  });
})();
