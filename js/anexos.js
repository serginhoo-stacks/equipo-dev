/* Abre anexos do suporte com link temporário, válido por 2 minutos.
   Aceita o caminho do arquivo ou o endereço público salvo por versões antigas. */
window.abrirAnexoSuporte = async function abrirAnexoSuporte(reference) {
  const marker = "/object/public/suporte/";
  const value = String(reference || "");
  const path = value.includes(marker) ? decodeURIComponent(value.split(marker)[1].split("?")[0]) : value;
  if (!path || path.includes("..") || /^https?:/i.test(path)) throw new Error("Anexo inválido.");
  const tab = window.open("", "_blank");
  const { data, error } = await window.banco.storage.from("suporte").createSignedUrl(path, 120);
  if (error || !data?.signedUrl) {
    tab?.close();
    throw new Error("Não foi possível abrir o anexo.");
  }
  if (tab) { tab.opener = null; tab.location.replace(data.signedUrl); }
  else window.location.assign(data.signedUrl);
};

window.botaoAnexoSuporte = function botaoAnexoSuporte(message) {
  if (message?.tipo !== "arquivo" || !message.url) return null;
  const button = document.createElement("button");
  button.type = "button";
  button.className = "abrir-anexo";
  button.textContent = "Abrir anexo";
  button.addEventListener("click", () => window.abrirAnexoSuporte(message.url).catch((error) => { button.textContent = error.message; }));
  return button;
};
