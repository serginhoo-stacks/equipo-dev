/* Dentro da inspeção: enviar mais fotos, contar o que foi feito e marcar como resolvido. */
(async () => {
  "use strict";
  const G = window.Gestao, { $, el } = G, db = window.banco;
  const id = Number(new URLSearchParams(window.location.search).get("id"));
  if (!id) return;
  const { manager } = await G.role();
  const TYPES = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
  const say = (text, isError = false) => { $("respostaAviso").textContent = text; $("respostaAviso").className = `g-nota ${isError ? "g-saida" : "g-entrada"}`; };

  async function load() {
    const { data, error } = await db.from("inspecao_respostas").select("*").eq("inspecao_id", id).order("id", { ascending: false }).limit(200);
    if (error) throw error;
    $("respostasLista").replaceChildren(...data.map((item) => el("li", {},
      el("small", [item.autor_nome, new Date(item.criado_em).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }), item.situacao && `marcou como ${item.situacao}`].filter(Boolean).join(" · ")),
      el("p", item.texto))));
  }

  // Devolve quantas fotos não foram enviadas.
  async function sendPhotos(files) {
    const { data: last } = await db.from("inspecao_fotos").select("ordem").eq("inspecao_id", id).order("ordem", { ascending: false }).limit(1);
    const start = Number(last?.[0]?.ordem) || 0, rows = [];
    for (const [i, file] of files.entries()) {
      const path = `inspecoes/${id}/${Date.now()}-${i}.${TYPES[file.type]}`;
      const { error } = await db.storage.from("inspecao-fotos").upload(path, file, { contentType: file.type, upsert: false });
      if (error) console.error("Foto não enviada:", error);
      else rows.push({ inspecao_id: id, caminho: path, nome_arquivo: file.name.slice(0, 200), ordem: start + i + 1 });
    }
    if (!rows.length) return files.length;
    const { error } = await db.from("inspecao_fotos").insert(rows);
    if (error) { console.error("Fotos não registradas:", error); return files.length; }
    return files.length - rows.length;
  }

  const form = $("respostaForm"), f = form.elements;
  G.options(f.situacao, [["Resolvido", "Marcar como resolvido"], ...(manager ? [["Aprovado", "Aprovar"], ["Reprovado", "Reprovar"], ["Pendente", "Reabrir"]] : [])], "Não mudar a situação");
  f.fotos.addEventListener("change", () => {
    const total = f.fotos.files.length;
    $("fotosEscolhidas").textContent = total ? `${total} ${total === 1 ? "foto escolhida" : "fotos escolhidas"}` : "";
  });
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const button = form.querySelector("[type=submit]"), files = [...f.fotos.files], text = f.texto.value.trim(), status = f.situacao.value || null;
    if (button.disabled) return;
    if (!text && !files.length) { say("Escreva o que foi feito ou escolha uma foto.", true); return; }
    if (status && text.length < 3) { say("Escreva o que foi feito antes de mudar a situação.", true); f.texto.focus(); return; }
    if (files.length > 20) { say("Envie no máximo 20 fotos por vez.", true); return; }
    if (files.some((file) => !TYPES[file.type] || file.size > 10 * 1024 * 1024)) { say("Use fotos JPG, PNG ou WebP de até 10 MB cada.", true); return; }
    button.disabled = true;
    say("Enviando…");
    try {
      const failed = files.length ? await sendPhotos(files) : 0;
      // Sem todas as fotos, a situação não muda: a pessoa pode tentar de novo.
      if (failed) { f.fotos.value = ""; $("fotosEscolhidas").textContent = ""; say(`${failed} ${failed === 1 ? "foto não foi enviada" : "fotos não foram enviadas"}. Escolha de novo e envie.`, true); document.dispatchEvent(new Event("smartinspect:inspecao")); return; }
      f.fotos.value = "";
      $("fotosEscolhidas").textContent = "";
      const { error } = await db.rpc("responder_inspecao", { p_id: id, p_texto: text.length >= 3 ? text : `Enviou ${files.length} ${files.length === 1 ? "foto" : "fotos"}.`, p_situacao: status });
      if (error) throw error;
      form.reset();
      say(status ? `Situação mudou para ${status}.` : "Resposta enviada.");
      document.dispatchEvent(new Event("smartinspect:inspecao"));
      await load();
    } catch (error) { say(G.explain(error, "Não foi possível enviar. Tente de novo."), true); }
    finally { button.disabled = false; }
  });

  // Antes do arquivo 18 do banco esta parte não existe, e o quadro fica escondido.
  try { await load(); $("respostaArea").hidden = false; } catch (error) { console.warn("Respostas da inspeção indisponíveis:", error.message); }
})();
