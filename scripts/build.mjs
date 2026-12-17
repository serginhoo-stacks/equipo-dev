
// Gera a pasta dist, a única que vai ao ar. Uso: node scripts/build.mjs
// Remove comentários e espaços, copia só o que é público e falha se achar segredo ou source map.
import { promises as fs } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const out = path.join(root, "dist");
const publicDirs = ["ERP", "ERP2", "ERP3", "componentes", "css", "js"];
const publicFiles = [/^[\w-]+\.html$/, /^avisos-sw\.js$/, /^app\.webmanifest$/, /^favicon\.ico$/, /^robots\.txt$/, /^sitemap\.xml$/];

const KEYWORDS_BEFORE_REGEX = /(?:^|[^\w$.])(?:return|typeof|case|in|of|do|else|void|delete|throw|new|instanceof|yield|await)$/;

// Remove comentários e recuo. Mantém as quebras de linha para não depender de ponto e vírgula.
export function minifyJs(source) {
  let result = "";
  let i = 0;
  const templateDepth = [];
  const parens = [];
  let closedControl = false;
  const regexAllowed = () => {
    const before = result.trimEnd();
    if (!before) return true;
    const last = before.at(-1);
    if (last === ")") return closedControl;
    if (last === "]" || last === "}") return last === "}" && /\n\s*$/.test(result);
    if (/[\w$]/.test(last)) return KEYWORDS_BEFORE_REGEX.test(before);
    if (/["'`]/.test(last)) return false;
    return !/(?:\+\+|--)$/.test(before);
  };
  const readTemplate = () => {
    while (i < source.length) {
      if (source[i] === "\\") { result += source.slice(i, i + 2); i += 2; continue; }
      if (source[i] === "`") { result += "`"; i += 1; return; }
      if (source[i] === "$" && source[i + 1] === "{") { result += "${"; i += 2; templateDepth.push(0); return; }
      result += source[i]; i += 1;
    }
  };
  while (i < source.length) {
    const char = source[i];
    const next = source[i + 1];
    if (char === "/" && next === "/") { while (i < source.length && source[i] !== "\n") i += 1; continue; }
    if (char === "/" && next === "*") {
      const end = source.indexOf("*/", i + 2);
      const comment = source.slice(i, end + 2);
      i = end + 2;
      result += comment.includes("\n") ? "\n" : " ";
      continue;
    }
    if (char === '"' || char === "'") {
      const start = i; i += 1;
      while (i < source.length && source[i] !== char) i += source[i] === "\\" ? 2 : 1;
      i += 1; result += source.slice(start, i); continue;
    }
    if (char === "`") { result += "`"; i += 1; readTemplate(); continue; }
    if (char === "/" && regexAllowed()) {
      const start = i; let inClass = false; i += 1;
      while (i < source.length) {
        if (source[i] === "\\") { i += 2; continue; }
        if (source[i] === "[") inClass = true;
        else if (source[i] === "]") inClass = false;
        else if (source[i] === "/" && !inClass) break;
        i += 1;
      }
      i += 1;
      while (/[a-z]/i.test(source[i] || "")) i += 1;
      result += source.slice(start, i); continue;
    }
    if (templateDepth.length) {
      if (char === "{") templateDepth[templateDepth.length - 1] += 1;
      if (char === "}") {
        if (templateDepth.at(-1) === 0) { templateDepth.pop(); result += "}"; i += 1; readTemplate(); continue; }
        templateDepth[templateDepth.length - 1] -= 1;
      }
    }
    if (char === "(") parens.push(/(?:^|[^\w$.])(?:if|while|for|with)\s*$/.test(result.slice(-20)));
    if (char === ")") closedControl = parens.pop() || false;
    if (/\s/.test(char)) {
      let line = false;
      while (i < source.length && /\s/.test(source[i])) { if (source[i] === "\n") line = true; i += 1; }
      if (line) { result = result.replace(/[ \t]+$/, ""); if (result && !result.endsWith("\n")) result += "\n"; }
      else if (!/\s$/.test(result)) result += " ";
      continue;
    }
    result += char; i += 1;
  }
  return result.trim();
}

export function minifyCss(source) {
  return source
    .replace(/("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')|\/\*[\s\S]*?\*\//g, (match, string) => string ?? "")
    .split(/("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')/)
    .map((part, index) => index % 2 ? part : part.replace(/\s+/g, " ").replace(/\s*([{};])\s*/g, "$1").replace(/;}/g, "}"))
    .join("").trim();
}

export function minifyHtml(source) {
  const kept = [];
  const keep = (text) => `\u0000${kept.push(text) - 1}\u0000`;
  return source
    .replace(/<(script|style|textarea|pre)\b([^>]*)>([\s\S]*?)<\/\1>/gi, (match, tag, attributes, body) => {
      const name = tag.toLowerCase();
      if (name === "style") return keep(`<style${attributes}>${minifyCss(body)}</style>`);
      if (name === "script" && /ld\+json/.test(attributes)) return keep(`<script${attributes}>${JSON.stringify(JSON.parse(body))}</script>`);
      if (name === "script") return keep(`<script${attributes}>${body.trim() ? minifyJs(body) : ""}</script>`);
      return keep(match);
    })
    .replace(/<!--(?!\[if)[\s\S]*?-->/g, "")
    .replace(/\s*\n\s*/g, "\n")
    .replace(/\u0000(\d+)\u0000/g, (match, index) => kept[Number(index)])
    .trim() + "\n";
}

const forbidden = [
  [/sb_secret_[A-Za-z0-9_-]{8,}/, "chave secreta do Supabase"],
  [/\bsk-[A-Za-z0-9_-]{20,}/, "chave de API"],
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, "chave privada"],
  [/sourceMappingURL=/, "source map"],
];

function check(text, name) {
  for (const [pattern, label] of forbidden) if (pattern.test(text)) throw new Error(`${name}: ${label} encontrada. Publicação interrompida.`);
  for (const [token] of text.matchAll(/eyJ[\w-]+\.eyJ[\w-]+\.[\w-]+/g)) {
    const payload = Buffer.from(token.split(".")[1], "base64url").toString();
    if (/service_role/.test(payload)) throw new Error(`${name}: chave service_role encontrada. Publicação interrompida.`);
  }
}

// Os dados da empresa ficam em empresa.json e entram nas páginas aqui.
const company = JSON.parse(await fs.readFile(path.join(root, "empresa.json"), "utf8"));
const missing = new Set();
const escapeHtml = (text) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function fillCompany(html) {
  return html
    .replace(/<mark class="todo">\[preencher: ([^\]]+)\]<\/mark>/g, (mark, name) => {
      const value = String(company[name] ?? "").trim();
      if (!value) { missing.add(name); return mark; }
      if (name === "link") return `<a href="${escapeHtml(value)}" target="_blank" rel="noopener noreferrer">Ver contrato</a>`;
      return escapeHtml(value);
    })
    // O rodapé só mostra a linha da empresa quando ela está completa.
    .replace(/<p class="footer-empresa"[^>]*>[\s\S]*?<\/p>/g, (line) => line.includes('class="todo"') ? "" : line);
}

async function emit(relative) {
  const from = path.join(root, relative);
  const to = path.join(out, relative);
  const extension = path.extname(relative).toLowerCase();

  if (extension === ".map") return;

  // Não interrompe o build quando um arquivo opcional não existe.
  try {
    await fs.access(from);
  } catch (error) {
    if (error.code === "ENOENT") {
      console.warn(`Arquivo opcional não encontrado: ${relative}`);
      return;
    }
    throw error;
  }

  await fs.mkdir(path.dirname(to), { recursive: true });
  const transform = { ".js": minifyJs, ".css": minifyCss, ".html": minifyHtml }[extension];

  if (!transform) {
    await fs.copyFile(from, to);
    return;
  }

  const source = await fs.readFile(from, "utf8");
  const text = transform(extension === ".html" ? fillCompany(source) : source);
  check(text, relative);
  await fs.writeFile(to, text);
}

async function walk(directory) {
  for (const entry of await fs.readdir(path.join(root, directory), { withFileTypes: true })) {
    const relative = path.join(directory, entry.name);
    if (entry.isDirectory()) await walk(relative);
    else if (!entry.name.startsWith(".")) await emit(relative);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await fs.rm(out, { recursive: true, force: true });

  for (const name of await fs.readdir(root)) {
    if (publicFiles.some((pattern) => pattern.test(name))) await emit(name);
  }

  for (const directory of publicDirs) await walk(directory);

  // logo.png fica disponível porque os e-mails já enviados podem apontar para ela.
  const images = new Set(["logo.png"]);

  for (const entry of await fs.readdir(out, { recursive: true })) {
    if (!/\.(html|css|js|webmanifest)$/.test(entry)) continue;
    const text = await fs.readFile(path.join(out, entry), "utf8");
    for (const [, name] of text.matchAll(/imagens\/([\w.-]+)/g)) images.add(name);
  }

  for (const name of images) await emit(path.join("imagens", name));

  if (missing.size) console.warn(`Falta preencher em empresa.json: ${[...missing].join(", ")}`);

  console.log("Pronto: dist");
}
