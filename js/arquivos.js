/* Arquivos do chat e dos registros da obra: pasta privada, aberta só com link temporário. */
window.SmartInspectArquivos = (() => {
  "use strict";
  const BUCKET = "plano-arquivos", LIMIT = 50 * 1024 * 1024;
  const db = window.banco;

  // Diminui a foto antes de enviar. Isso também tira a localização gravada pela câmera.
  async function shrink(file) {
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return file;
    try {
      const image = await createImageBitmap(file, { imageOrientation: "from-image" });
      const scale = Math.min(1, 1920 / Math.max(image.width, image.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(image.width * scale);
      canvas.height = Math.round(image.height * scale);
      const context = canvas.getContext("2d");
      context.fillStyle = "#fff";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      image.close();
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
      return blob ? new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" }) : file;
    } catch { return file; }
  }

  async function send(file, company, user, folder) {
    if (!file.size) throw new Error("O arquivo está vazio.");
    if (file.size > LIMIT) throw new Error("O arquivo passa de 50 MB.");
    const extension = (file.name.match(/\.([a-z0-9]{1,8})$/i)?.[1] || "bin").toLowerCase();
    const path = `${company}/${folder}/${user}/${crypto.randomUUID()}.${extension}`;
    const { error } = await db.storage.from(BUCKET).upload(path, file, { contentType: file.type.split(";")[0] || "application/octet-stream", upsert: false });
    if (error) throw error;
    return path;
  }

  // Guarda cada link por 50 minutos. Ele vale 1 hora.
  const links = new Map();
  async function urls(paths) {
    const missing = [...new Set(paths)].filter((path) => !(links.get(path)?.until > Date.now()));
    if (missing.length) {
      const { data, error } = await db.storage.from(BUCKET).createSignedUrls(missing, 3600);
      if (error) throw error;
      data.forEach((item) => { if (item.signedUrl) links.set(item.path, { url: item.signedUrl, until: Date.now() + 3e6 }); });
    }
    return paths.map((path) => links.get(path)?.url || "");
  }
  async function download(path, name) {
    const { data, error } = await db.storage.from(BUCKET).createSignedUrl(path, 120, { download: name || true });
    if (error) throw error;
    const link = document.createElement("a");
    link.href = data.signedUrl;
    link.rel = "noopener";
    link.click();
  }
  const remove = (paths) => db.storage.from(BUCKET).remove(paths);
  const size = (bytes) => !bytes ? "" : bytes < 1048576 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1048576).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} MB`;

  // Foto em tela cheia.
  let viewer;
  function view(url, title = "Foto") {
    if (!viewer) {
      viewer = document.createElement("dialog");
      viewer.className = "a-foto";
      viewer.innerHTML = '<button type="button" aria-label="Fechar"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"></path></svg></button><img alt="">';
      viewer.addEventListener("click", (event) => { if (event.target.tagName !== "IMG") viewer.close(); });
      document.body.append(viewer);
    }
    viewer.setAttribute("aria-label", title);
    viewer.querySelector("img").src = url;
    viewer.querySelector("img").alt = title;
    viewer.showModal();
  }
  return { shrink, send, urls, download, remove, size, view, LIMIT };
})();
