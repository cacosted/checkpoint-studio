// Lee el HTML que exporta Cacoscript (y el de Notion) pasándolo al mismo .md que ya sabemos leer.
// Cacoscript: <span class="fg" data-color="green">…</span> · Notion: <span class="highlight-teal">…</span>
import { parseGuionMarkdown } from "./guion-md.js";

const SKIP = new Set(["NAV", "SCRIPT", "STYLE", "IMG", "SVG", "HEAD", "TEMPLATE"]);
const BLOCK = /^(P|H[1-6]|LI|UL|OL|DIV|BLOCKQUOTE|ARTICLE|SECTION|HEADER|MAIN|DETAILS|SUMMARY|FIGURE|TABLE|TBODY|THEAD|TR|TD|TH|PRE|HR)$/;

function escapeText(text) {
  return text.replace(/\s+/g, " ").replace(/[\\*`~<>&]/g, (char) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;" })[char] || `\\${char}`);
}

function colorOf(element) {
  const color = element.getAttribute("data-color");
  if (color) return { color, background: element.tagName === "MARK" || element.classList.contains("bg") };
  const notion = [...element.classList].map((name) => name.match(/^highlight-([a-z]+?)(_background)?$/)).find(Boolean);
  return notion && notion[1] !== "default" ? { color: notion[1], background: Boolean(notion[2]) } : null;
}

// Texto de una línea, con los colores escritos igual que en el .md de Cacoscript.
function inline(node) {
  if (node.nodeType === Node.TEXT_NODE) return escapeText(node.nodeValue);
  if (node.nodeType !== Node.ELEMENT_NODE || SKIP.has(node.tagName)) return "";
  if (node.tagName === "BR") return "<br>";
  const inner = [...node.childNodes].map(inline).join("");
  const color = colorOf(node);
  if (!color) return inner;
  const tag = color.background ? "mark" : "span";
  return `<${tag} data-color="${color.color}">${inner}</${tag}>`;
}

function hasBlockChild(element) {
  return [...element.children].some((child) => BLOCK.test(child.tagName));
}

function walk(element, lines, inItem = false) {
  if (SKIP.has(element.tagName)) return;
  const tag = element.tagName;
  const heading = tag.match(/^H([1-6])$/);
  if (heading) {
    lines.push("", `${"#".repeat(Number(heading[1]))} ${inline(element).trim()}`, "");
    return;
  }
  if (tag === "LI") {
    // El primer bloque del ítem es la línea; las listas anidadas van como ítems propios.
    let first = true;
    const loose = [];
    const flush = () => {
      const text = loose.map(inline).join("").trim();
      loose.length = 0;
      if (!text) return;
      lines.push(first ? `1. ${text}` : `   ${text}`);
      first = false;
    };
    for (const child of element.childNodes) {
      if (child.nodeType === Node.ELEMENT_NODE && BLOCK.test(child.tagName)) {
        flush();
        if (/^(UL|OL)$/.test(child.tagName)) walk(child, lines, true);
        else if (hasBlockChild(child)) walk(child, lines, true);
        else {
          const text = inline(child).trim();
          if (text) lines.push(first ? `1. ${text}` : `   ${text}`);
          if (text) first = false;
        }
      } else loose.push(child);
    }
    flush();
    if (!inItem) lines.push("");
    return;
  }
  if (tag === "HR") {
    lines.push("", "---", "");
    return;
  }
  if (!hasBlockChild(element) && tag !== "UL" && tag !== "OL") {
    const text = inline(element).trim();
    if (text) lines.push("", text, "");
    return;
  }
  for (const child of element.children) walk(child, lines, inItem && /^(UL|OL)$/.test(tag));
  if (/^(UL|OL)$/.test(tag) && !inItem) lines.push("");
}

export function htmlToMarkdown(html) {
  const doc = new DOMParser().parseFromString(html, "text/html");
  // Cacoscript deja el título y el índice fuera de .doc; Notion usa .page-body.
  const root = doc.querySelector(".doc, .page-body") || doc.body;
  const lines = [];
  walk(root, lines);
  return lines.join("\n").replace(/\n{3,}/g, "\n\n").trim() + "\n";
}

export function isGuionHtml(filename) {
  return /\.html?$/i.test(filename || "");
}

export async function parseGuionHtml(html, filename = "guion.html") {
  return parseGuionMarkdown(htmlToMarkdown(html), filename);
}
