import "server-only";
import { inflateSync } from "node:zlib";
import type { AgentAttachment } from "@/types/system";

const MAX_FILES = 5;
const MAX_TOTAL_BYTES = 2_800_000;
const MAX_TEXT_CHARS = 22_000;
const ALLOWED_MIME = new Set([
  "image/png", "image/jpeg", "image/webp", "application/pdf",
  "text/plain", "text/csv", "application/json",
]);

function decodePdfLiteral(value: string) {
  return value.replace(/\\([nrtbf()\\])/g, (_m, c: string) => ({ n: "\n", r: "\r", t: "\t", b: "\b", f: "\f", "(": "(", ")": ")", "\\": "\\" }[c] || c))
    .replace(/\\([0-7]{1,3})/g, (_m, oct: string) => String.fromCharCode(parseInt(oct, 8)));
}

function extractTextOperators(source: string) {
  const texts: string[] = [];
  const blockRe = /\(((?:\\.|[^\\)])*)\)\s*Tj/g;
  let match: RegExpExecArray | null;
  while ((match = blockRe.exec(source))) texts.push(decodePdfLiteral(match[1]));
  const hexRe = /<([0-9a-fA-F]{8,})>\s*Tj/g;
  while ((match = hexRe.exec(source))) {
    const hex = match[1].replace(/(..)/g, "$1 ").trim().split(/\s+/);
    texts.push(String.fromCharCode(...hex.map((x) => parseInt(x, 16)).filter((n) => Number.isFinite(n))));
  }
  const arrayRe = /\[((?:.|\n|\r)*?)\]\s*TJ/g;
  while ((match = arrayRe.exec(source))) {
    const parts = match[1].match(/\(((?:\\.|[^\\)])*)\)/g) || [];
    texts.push(parts.map((p) => decodePdfLiteral(p.slice(1, -1))).join(""));
  }
  return texts;
}

function extractPdfText(base64: string) {
  const bytes = Buffer.from(base64, "base64");
  const raw = bytes.toString("latin1");
  const candidates = [raw];
  const streamRe = /<<(.*?)>>\s*stream\r?\n([\s\S]*?)\r?\nendstream/g;
  let match: RegExpExecArray | null;
  while ((match = streamRe.exec(raw))) {
    if (!match[1].includes("FlateDecode")) continue;
    try {
      const start = match.index + match[0].indexOf("stream") + 6;
      const end = match.index + match[0].lastIndexOf("endstream");
      const inflated = inflateSync(bytes.subarray(start, end));
      candidates.push(inflated.toString("latin1"));
    } catch { /* skip unsupported/compressed object */ }
  }
  return candidates.flatMap(extractTextOperators).join(" ").replace(/\s+/g, " ").trim().slice(0, MAX_TEXT_CHARS);
}

export function validateAndDescribeAttachments(input: unknown): { attachments: AgentAttachment[]; context: string; images: AgentAttachment[] } {
  if (input === undefined || input === null) return { attachments: [], context: "", images: [] };
  if (!Array.isArray(input) || input.length > MAX_FILES) throw new Error("Attach up to 5 files at a time.");
  const attachments: AgentAttachment[] = [];
  let totalBytes = 0;
  const snippets: string[] = [];
  for (const raw of input) {
    if (!raw || typeof raw !== "object") throw new Error("Invalid attachment payload.");
    const item = raw as Partial<AgentAttachment>;
    const name = String(item.name || "attachment").slice(0, 160);
    const mimeType = String(item.mimeType || "application/octet-stream").toLowerCase();
    if (!ALLOWED_MIME.has(mimeType)) throw new Error(`Unsupported file type: ${mimeType}`);
    let size = Math.max(0, Number(item.size) || 0);
    const dataBase64 = typeof item.dataBase64 === "string" ? item.dataBase64 : undefined;
    if (dataBase64) {
      if (!/^[A-Za-z0-9+/]*={0,2}$/.test(dataBase64)) throw new Error(`${name} has invalid file data.`);
      size = Math.max(size, Buffer.from(dataBase64, "base64").byteLength);
    }
    totalBytes += size;
    if (totalBytes > MAX_TOTAL_BYTES) throw new Error("Combined upload size must be under 2.8 MB.");
    const textContent = typeof item.textContent === "string" ? item.textContent.slice(0, MAX_TEXT_CHARS) : undefined;
    if ((mimeType === "image/png" || mimeType === "image/jpeg" || mimeType === "image/webp" || mimeType === "application/pdf") && !dataBase64) {
      throw new Error(`${name} could not be read. Please re-attach it.`);
    }
    const attachment: AgentAttachment = { name, mimeType, size, dataBase64, textContent };
    attachments.push(attachment);
    if (mimeType.startsWith("image/")) {
      snippets.push(`[Image attached: ${name} (${mimeType}). ${dataBase64 ? "Visual analysis is available when Gemini is enabled; otherwise use the filename and any text supplied by the user." : ""}]`);
    } else if (mimeType === "application/pdf") {
      const extracted = extractPdfText(dataBase64 || "");
      snippets.push(`[PDF: ${name}] ${extracted || "No selectable text could be extracted; this may be a scanned/image PDF."}`);
    } else {
      const text = textContent || "";
      snippets.push(`[File: ${name} (${mimeType})]\n${text.slice(0, MAX_TEXT_CHARS) || "(empty file)"}`);
    }
  }
  return { attachments, context: snippets.join("\n\n").slice(0, MAX_TEXT_CHARS * 3), images: attachments.filter((a) => a.mimeType.startsWith("image/") && a.dataBase64) };
}
