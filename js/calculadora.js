/* Calculadora de obra: material por serviço, conta comum e troca de medidas. Nada é guardado. */
(async () => {
  "use strict";
  const G = window.Gestao, { $, el } = G;
  if (!await G.start()) return;

  const number = (value, digits = 2) => value.toLocaleString("pt-BR", { maximumFractionDigits: digits });
  const up = (value) => Math.ceil(value - 1e-9);
  const plural = (amount, one, many) => `${number(amount, 0)} ${amount === 1 ? one : many}`;
  const margin = ["perda", "Sobra para perdas (%)", 10];

  /* Quantidades pelo volume real de cada material. O saco de 50 kg de cimento enche 2 latas de 18 litros. */
  function mix(volume, sand, stone, water) {
    const bag = 36, sandKg = sand * bag * 1.5 / 50, stoneKg = stone * bag * 1.4 / 50;
    const cement = 1000 / (1 / 3.1 + sandKg / 2.63 + stoneKg / 2.65 + water) * volume;
    const bags = cement / 50;
    return [
      ["Cimento", plural(up(bags), "saco de 50 kg", "sacos de 50 kg"), `${number(cement, 0)} kg`],
      ["Areia", `${number(bags * sand * bag / 1000)} m³`, `cerca de ${plural(up(bags * sand * 2), "lata", "latas")} de 18 litros`],
      ...(stone ? [["Brita", `${number(bags * stone * bag / 1000)} m³`, `cerca de ${plural(up(bags * stone * 2), "lata", "latas")} de 18 litros`]] : []),
      ["Água", `${number(cement * water, 0)} litros`, "ponha aos poucos, até dar o ponto"],
    ];
  }
  const BLOCKS = [["19x19x9", "Tijolo furado 9 x 19 x 19 cm"], ["29x19x9", "Tijolo furado 9 x 19 x 29 cm"], ["39x19x9", "Bloco 9 x 19 x 39 cm"], ["39x19x14", "Bloco 14 x 19 x 39 cm"], ["39x19x19", "Bloco 19 x 19 x 39 cm"], ["20x5x10", "Tijolo maciço 10 x 5 x 20 cm"]];

  // Cada campo: nome, rótulo e valor inicial, ou uma lista de opções.
  const JOBS = {
    concreto: {
      name: "Concreto",
      fields: [["comprimento", "Comprimento (m)", 5], ["largura", "Largura (m)", 4], ["altura", "Altura ou espessura (cm)", 10],
        ["traco", "Traço: cimento, areia e brita", [["2:3:0.55", "1 : 2 : 3, mais forte"], ["3:3:0.65", "1 : 3 : 3, pisos e calçadas"], ["3:6:0.9", "1 : 3 : 6, concreto magro"]]], margin],
      work(v) {
        const volume = v.comprimento * v.largura * v.altura / 100 * (1 + v.perda / 100);
        return [["Concreto", `${number(volume)} m³`, "já com a sobra"], ...mix(volume, ...v.traco.split(":").map(Number))];
      },
      note: "Em laje, viga, pilar e fundação, use o traço definido pelo engenheiro da obra.",
    },
    parede: {
      name: "Parede",
      fields: [["comprimento", "Comprimento (m)", 5], ["altura", "Altura (m)", 2.8], ["aberturas", "Portas e janelas (m²)", 0], ["bloco", "Tijolo ou bloco", BLOCKS], ["junta", "Junta de massa (cm)", 1], margin],
      work(v) {
        const [length, height, depth] = v.bloco.split("x").map(Number), area = v.comprimento * v.altura - v.aberturas;
        if (area <= 0) return "As portas e janelas são maiores que a parede.";
        const perMeter = 10000 / ((length + v.junta) * (height + v.junta)), loss = 1 + v.perda / 100;
        const mortar = area * (1 - perMeter * length * height / 10000) * depth / 100 * loss;
        return [["Área da parede", `${number(area)} m²`, "sem as portas e janelas"], ["Tijolos ou blocos", plural(up(area * perMeter * loss), "unidade", "unidades"), `${number(perMeter, 1)} por m², mais a sobra`],
          ["Massa para assentar", `${number(mortar, 3)} m³`, `cerca de ${number(up(mortar * 1700), 0)} kg de massa pronta`]];
      },
    },
    reboco: {
      name: "Reboco e contrapiso",
      fields: [["area", "Área (m²)", 20], ["espessura", "Espessura (cm)", 2], ["areia", "Traço: cimento e areia", [["3", "1 : 3, contrapiso e chapisco"], ["4", "1 : 4"], ["5", "1 : 5"], ["6", "1 : 6, reboco"]]], margin],
      work(v) {
        const volume = v.area * v.espessura / 100 * (1 + v.perda / 100), sand = Number(v.areia);
        return [["Massa", `${number(volume)} m³`, "já com a sobra"], ...mix(volume, sand, 0, 0.25 + 0.1 * sand)];
      },
      note: "Reboco com cal usa outro traço. Neste caso, siga a embalagem da cal ou o responsável pela obra.",
    },
    piso: {
      name: "Piso e revestimento",
      fields: [["area", "Área (m²)", 20], ["lado1", "Comprimento da peça (cm)", 60], ["lado2", "Largura da peça (cm)", 60], ["espessura", "Espessura da peça (mm)", 9], ["junta", "Junta (mm)", 3], ["caixa", "Área que vem na caixa (m²)", 1.44],
        ["cola", "Argamassa colante", [["8", "Duas camadas, cerca de 8 kg por m²"], ["5", "Uma camada, cerca de 5 kg por m²"]]], margin],
      work(v) {
        const total = v.area * (1 + v.perda / 100), a = v.lado1 * 10, b = v.lado2 * 10, glue = v.area * Number(v.cola);
        if (!v.caixa) return "Informe a área que vem na caixa.";
        return [["Piso", plural(up(total / v.caixa), "caixa", "caixas"), `${number(total)} m² com a sobra`], ["Peças", plural(up(total / (a * b / 1e6)), "peça", "peças"), ""],
          ["Argamassa colante", plural(up(glue / 20), "saco de 20 kg", "sacos de 20 kg"), `${number(glue, 0)} kg`], ["Rejunte", `${number(v.area * (a + b) / (a * b) * v.espessura * v.junta * 1.58 * (1 + v.perda / 100), 1)} kg`, ""]];
      },
      note: "Peças com lado maior que 30 cm costumam pedir duas camadas de argamassa. Confira na embalagem.",
    },
    pintura: {
      name: "Pintura",
      fields: [["area", "Área para pintar (m²)", 60], ["aberturas", "Portas e janelas (m²)", 0], ["demaos", "Demãos", 2], ["rendimento", "Rendimento por demão (m² por litro)", 10], margin],
      work(v) {
        const area = v.area - v.aberturas;
        if (area <= 0) return "As portas e janelas são maiores que a área para pintar.";
        if (!v.rendimento) return "Informe o rendimento que está na lata.";
        const liters = area * v.demaos / v.rendimento * (1 + v.perda / 100), big = Math.floor(liters / 18 + 1e-9), small = up((liters - big * 18) / 3.6);
        const cans = small === 5 ? [big + 1, 0] : [big, small];
        return [["Tinta", `${number(liters, 1)} litros`, `${number(area)} m² em ${plural(v.demaos, "demão", "demãos")}`],
          ["Comprar", [cans[0] && plural(cans[0], "lata de 18 litros", "latas de 18 litros"), cans[1] && plural(cans[1], "galão de 3,6 litros", "galões de 3,6 litros")].filter(Boolean).join(" e "), ""]];
      },
      note: "O rendimento muda de tinta para tinta. Use o número que está na lata.",
    },
    telhado: {
      name: "Telhado",
      fields: [["comprimento", "Comprimento visto de cima (m)", 10], ["largura", "Largura vista de cima (m)", 8], ["inclinacao", "Inclinação (%)", 30], ["telhas", "Telhas por m²", 16], margin],
      work(v) {
        const area = v.comprimento * v.largura * Math.hypot(1, v.inclinacao / 100);
        return [["Área do telhado", `${number(area)} m²`, "contando a inclinação"], ["Telhas", plural(up(area * v.telhas * (1 + v.perda / 100)), "telha", "telhas"), "sem as peças da cumeeira"]];
      },
      note: "Conte os beirais nas medidas. A quantidade por m² vem no catálogo da telha.",
    },
    aco: {
      name: "Aço",
      fields: [["bitola", "Bitola", [["5", "5,0 mm"], ["6.3", "6,3 mm (1/4)"], ["8", "8,0 mm (5/16)"], ["10", "10,0 mm (3/8)"], ["12.5", "12,5 mm (1/2)"], ["16", "16,0 mm (5/8)"], ["20", "20,0 mm (3/4)"], ["25", "25,0 mm (1)"]]],
        ["pecas", "Quantidade de peças", 20], ["comprimento", "Comprimento de cada peça (m)", 3], margin],
      work(v) {
        if (v.comprimento <= 0) return "Informe o comprimento de cada peça.";
        const meters = v.pecas * v.comprimento * (1 + v.perda / 100), perMeter = Number(v.bitola) ** 2 * 0.006165;
        const perBar = Math.floor(12 / v.comprimento + 1e-9);
        return [["Comprimento total", `${number(meters)} m`, "já com a sobra"], ["Peso", `${number(meters * perMeter, 1)} kg`, `${number(perMeter, 3)} kg por metro`],
          ["Barras de 12 m", perBar ? plural(Math.max(up(meters / 12), up(v.pecas / perBar)), "barra", "barras") : plural(up(meters / 12), "barra", "barras"), perBar ? `${plural(perBar, "peça", "peças")} por barra` : "a peça é maior que a barra: conte a emenda"]];
      },
    },
    escada: {
      name: "Escada",
      fields: [["altura", "Altura entre os pisos (m)", 2.8], ["espelho", "Altura desejada do degrau (cm)", 17.5]],
      work(v) {
        if (!v.espelho || v.altura <= 0) return "Informe a altura e o degrau.";
        const steps = Math.max(1, Math.round(v.altura * 100 / v.espelho)), rise = v.altura * 100 / steps, tread = 63 - 2 * rise;
        if (tread < 20) return "Com este degrau, o espaço para pisar fica pequeno. Use uma altura menor.";
        return [["Degraus", plural(steps, "degrau", "degraus"), ""], ["Altura de cada degrau", `${number(rise, 1)} cm`, ""], ["Espaço para pisar", `${number(tread, 1)} cm`, "duas alturas mais uma pisada somam 63 cm"], ["Comprimento da escada", `${number((steps - 1) * tread / 100)} m`, "em um lance reto"]];
      },
      note: "Escadas de uso comum seguem normas de segurança. Confirme as medidas com o responsável técnico.",
    },
  };

  const form = $("servicoForm"), result = $("servicoResultado");
  let current = "concreto", text = "";
  function fields() {
    form.replaceChildren(...JOBS[current].fields.map(([name, label, value]) => {
      const input = Array.isArray(value) ? el("select", { name }) : el("input", { name, inputmode: "decimal", autocomplete: "off", maxlength: "12" });
      if (Array.isArray(value)) G.options(input, value);
      else input.value = number(value, 3);
      return el("label", {}, label, input);
    }));
    calculate();
  }
  function calculate() {
    const job = JOBS[current], values = {};
    let problem = "";
    for (const [name, label, initial] of job.fields) {
      const raw = form.elements[name].value;
      values[name] = Array.isArray(initial) ? raw : G.parseNumber(raw);
      const wrong = !Array.isArray(initial) && !(values[name] >= 0 && values[name] <= 1e6);
      form.elements[name].setAttribute("aria-invalid", String(wrong));
      if (wrong && !problem) problem = `Confira o campo: ${label}.`;
    }
    let rows = problem || job.work(values);
    if (typeof rows !== "string" && /∞|NaN/.test(rows.flat().join())) problem = "Confira as medidas: alguma ficou em zero.", rows = problem;
    $("copiar").disabled = typeof rows === "string";
    $("servicoNota").textContent = job.note || "";
    if (typeof rows === "string") { result.replaceChildren(G.empty(rows)); return; }
    text = [`${job.name} (SmartInspect)`, ...rows.map(([name, value, extra]) => `${name}: ${value}${extra ? ` (${extra})` : ""}`)].join("\n");
    result.replaceChildren(el("dl", { class: "c-resultado" }, ...rows.map(([name, value, extra]) => el("div", {}, el("dt", name), el("dd", {}, el("strong", value), extra && el("small", extra))))));
  }
  G.options($("servico"), Object.entries(JOBS).map(([id, job]) => [id, job.name]));
  $("servico").addEventListener("change", (event) => { current = event.target.value; fields(); });
  form.addEventListener("input", calculate);
  form.addEventListener("submit", (event) => event.preventDefault());
  $("copiar").addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(text); G.notice("Resultado copiado."); }
    catch { G.notice("O navegador não deixou copiar.", true); }
  });

  /* Conta comum. A leitura é feita aqui, sem executar o texto digitado. */
  function solve(source) {
    const parts = source.replace(/\s/g, "").match(/\d*\.?\d+|[-+*/()%]/g) || [];
    if (parts.join("") !== source.replace(/\s/g, "")) throw new Error("conta");
    let at = 0;
    const atom = () => {
      const part = parts[at++];
      if (part === "-") return -atom();
      if (part === "+") return atom();
      let value;
      if (part === "(") { value = add(); if (parts[at++] !== ")") throw new Error("parêntese"); }
      else value = Number(part);
      if (part === undefined || Number.isNaN(value)) throw new Error("número");
      return value;
    };
    // "200 + 10%" soma 10% de 200, como nas calculadoras de mão.
    const factor = () => { const value = atom(); if (parts[at] !== "%") return { value }; at += 1; return { value: value / 100, percent: true }; };
    const multiply = () => {
      let left = factor();
      while (parts[at] === "*" || parts[at] === "/") { const sign = parts[at++], right = factor().value; left = { value: sign === "*" ? left.value * right : left.value / right }; }
      return left;
    };
    function add() {
      let left = multiply().value;
      while (parts[at] === "+" || parts[at] === "-") { const sign = parts[at++] === "+" ? 1 : -1, right = multiply(); left += sign * (right.percent ? left * right.value : right.value); }
      return left;
    }
    const value = add();
    if (at < parts.length || !Number.isFinite(value)) throw new Error("conta");
    return value;
  }
  const display = $("conta"), answer = $("contaResultado");
  const parse = () => solve(display.value.replace(/\./g, "").replace(/,/g, ".").replace(/[×x]/gi, "*").replace(/÷/g, "/").replace(/−/g, "-"));
  function preview() { try { answer.textContent = display.value.trim() ? `= ${number(parse(), 8)}` : ""; } catch { answer.textContent = ""; } }
  function finish() {
    if (!display.value.trim()) return;
    try {
      const value = number(parse(), 8), line = `${display.value} = ${value}`;
      $("contaAnteriores").prepend(el("li", line));
      while ($("contaAnteriores").children.length > 6) $("contaAnteriores").lastChild.remove();
      display.value = value;
      answer.textContent = "";
    } catch { answer.textContent = "Confira a conta."; }
  }
  $("teclas").addEventListener("click", (event) => {
    const key = event.target.closest("button")?.value;
    if (!key) return;
    if (key === "=") return finish();
    if (key === "C") display.value = "";
    else if (key === "<") display.value = display.value.slice(0, -1);
    else if (display.value.length < 80) display.value += key;
    preview();
  });
  display.addEventListener("input", preview);
  display.addEventListener("keydown", (event) => { if (event.key === "Enter") { event.preventDefault(); finish(); } });

  const UNITS = {
    Comprimento: [["Metros", 1], ["Centímetros", 0.01], ["Milímetros", 0.001], ["Quilômetros", 1000], ["Polegadas", 0.0254], ["Pés", 0.3048], ["Braças", 2.2]],
    Área: [["Metros quadrados", 1], ["Centímetros quadrados", 0.0001], ["Hectares", 10000], ["Alqueires paulistas", 24200], ["Alqueires mineiros", 48400], ["Pés quadrados", 0.09290304]],
    Volume: [["Metros cúbicos", 1], ["Litros", 0.001], ["Latas de 18 litros", 0.018], ["Carrinhos de mão de 60 litros", 0.06]],
    Peso: [["Quilos", 1], ["Gramas", 0.001], ["Toneladas", 1000], ["Sacos de 50 kg", 50], ["Libras", 0.45359237]],
  };
  const kind = $("medidaTipo"), amount = $("medidaValor"), from = $("medidaDe"), to = $("medidaPara");
  const convert = () => {
    const value = G.parseNumber(amount.value);
    $("medidaResultado").textContent = Number.isFinite(value) ? `${(value * Number(from.value) / Number(to.value)).toLocaleString("pt-BR", { maximumSignificantDigits: 8 })} ${to.selectedOptions[0].text.toLowerCase()}` : "Digite um número.";
  };
  const choose = () => {
    for (const select of [from, to]) G.options(select, UNITS[kind.value].map(([name, size]) => [String(size), name]));
    from.selectedIndex = 0;
    to.selectedIndex = 1;
    convert();
  };
  G.options(kind, Object.keys(UNITS));
  kind.addEventListener("change", choose);
  for (const field of [amount, from, to]) field.addEventListener("input", convert);
  G.tabs($("abas"));
  fields();
  choose();
})();
