import { SUPPLY_CATALOGUE_CELL_STYLE, SUPPLY_CATALOGUE_COLUMN_WEIGHTS, SUPPLY_CATALOGUE_HEADER_STYLE, SUPPLY_CATALOGUE_ROW_STYLE, SUPPLY_CATALOGUE_TEXT_STYLE } from "../lb105/SupplyCanonicalOdtNormalization";
import { createHash } from "node:crypto";
import { readOdtZip, writeOdtZip, type OdtZipEntry } from "../lb23/OdtPackageCodec";
import { computeOdtStyleFingerprint } from "../lb23/UniversalOdtProductionRenderer";
import type { SupplyDerivedTemplateEvidence, SupplyGeneralTemplateKind } from "./SupplyGeneralEditableTemplateDerivation";

export interface SupplyGeneralTemplateValue {
  slotId: string;
  value: unknown;
}

export interface SupplyGeneralTableValue {
  kind: "ODT_TABLE";
  name: string;
  headers: readonly string[];
  rows: readonly (readonly string[])[];
}

export interface SupplyGeneralRenderedDocument {
  kind: SupplyGeneralTemplateKind;
  templateId: string;
  fileName: string;
  mediaType: "application/vnd.oasis.opendocument.text";
  bytes: Uint8Array;
  sourceTemplateSha256: string;
  renderedSha256: string;
  styleFingerprint: string;
  appliedSlots: readonly string[];
  humanValidationRequired: true;
}

export type SupplyGeneralValueFormatter = (value: unknown) => string;

function hash(bytes: Uint8Array): string { return createHash("sha256").update(bytes).digest("hex"); }
function xmlEscape(value: string): string { return value.replace(/\u00ad/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;"); }
function entry(entries: readonly OdtZipEntry[], name: string): OdtZipEntry { const found = entries.find(item => item.name === name); if (!found) throw new Error(`ODT inválido: falta ${name}.`); return found; }
function replace(entries: readonly OdtZipEntry[], name: string, text: string): OdtZipEntry[] { return entries.map(item => item.name === name ? { ...item, bytes: Buffer.from(text, "utf8") } : item); }
function count(text: string, token: string): number { if (!token) return 0; let total = 0; let cursor = 0; while ((cursor = text.indexOf(token, cursor)) >= 0) { total += 1; cursor += token.length; } return total; }

function isTableValue(value: unknown): value is SupplyGeneralTableValue {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const table = value as Partial<SupplyGeneralTableValue>;
  return table.kind === "ODT_TABLE" && typeof table.name === "string" && Array.isArray(table.headers) && Array.isArray(table.rows);
}

function tableXml(value: SupplyGeneralTableValue, slotId: string, content: string): string {
  if (!value.headers.length || value.headers.length > 8) throw new Error(`La tabla ${slotId} debe tener entre una y ocho columnas.`);
  if (!value.rows.length) throw new Error(`La tabla ${slotId} no contiene filas.`);
  if (value.rows.some(row => row.length !== value.headers.length)) throw new Error(`La tabla ${slotId} contiene filas con un número de columnas incoherente.`);
  const styled = content.includes(`style:name="${SUPPLY_CATALOGUE_CELL_STYLE}"`)
    && SUPPLY_CATALOGUE_COLUMN_WEIGHTS[value.name]?.length === value.headers.length;
  const cell = (text: string, header = false) => `<table:table-cell${styled ? ` table:style-name="${header ? SUPPLY_CATALOGUE_HEADER_STYLE : SUPPLY_CATALOGUE_CELL_STYLE}"` : ""} office:value-type="string"><text:p${header ? ' text:style-name="CI_LB105_Heading2"' : ` text:style-name="${styled ? SUPPLY_CATALOGUE_TEXT_STYLE : "CI_LB105_Body"}"`}>${xmlEscape(text)}</text:p></table:table-cell>`;
  const row = (values: readonly string[], header = false) => `<table:table-row${styled ? ` table:style-name="${SUPPLY_CATALOGUE_ROW_STYLE}"` : ""}>${values.map(item => cell(item, header)).join("")}</table:table-row>`;
  // Without physical column declarations Writer renders only the first cell.
  const columns = value.headers.map((_, index) => styled ? `<table:table-column table:style-name="${value.name}_Col${index + 1}"/>` : "<table:table-column/>").join("");
  return `<table:table table:name="${xmlEscape(value.name)}"${styled ? ` table:style-name="${value.name}"` : ""}>${columns}<table:table-header-rows>${row(value.headers, true)}</table:table-header-rows><table:table-rows>${value.rows.map(item => row(item)).join("")}</table:table-rows></table:table>`;
}

/** Mantiene texto plano y estilos: los saltos de párrafo se convierten en
 * párrafos ODF reales cuando el anclaje es de texto; nunca se interpreta XML del usuario. */
function replaceTextSlot(content:string, token:string, value:string):string {
  const parts=value.split(/\r?\n[\t ]*\r?\n+/).map(part=>part.trim()).filter(Boolean);
  const plain=(part:string)=>xmlEscape(part).replace(/\r?\n/g,"<text:line-break/>");
  if(parts.length<2)return content.replace(token,()=>plain(value));
  const escapedToken=token.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");
  const p=new RegExp(`<text:p\\b([^>]*)>([^<]*?)${escapedToken}([^<]*?)<\\/text:p>`);
  if(p.test(content))return content.replace(p,(_whole:string,attrs:string,before:string,after:string)=>parts.map((part,index)=>`<text:p${attrs}>${index===0?before:""}${plain(part)}${index===parts.length-1?after:""}</text:p>`).join(""));
  return content.replace(token,()=>parts.map(plain).join("<text:line-break/><text:line-break/>"));
}

function formatDefault(value: unknown, slotId: string): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return value;
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw new Error(`El slot ${slotId} contiene un número no finito.`);
    return String(value);
  }
  if (typeof value === "boolean") return value ? "Sí" : "No";
  if (Array.isArray(value) && value.every(item => ["string", "number", "boolean"].includes(typeof item))) {
    return value.map(item => typeof item === "boolean" ? (item ? "Sí" : "No") : String(item)).join("; ");
  }
  throw new Error(`El slot estructurado ${slotId} exige formateador documental explícito.`);
}

export function renderSupplyGeneralEditableTemplate(input: {
  template: SupplyDerivedTemplateEvidence;
  values: readonly SupplyGeneralTemplateValue[];
  formatters?: Readonly<Record<string, SupplyGeneralValueFormatter>>;
  caseId: string;
}): SupplyGeneralRenderedDocument {
  if (!input.template.ready) throw new Error(`La plantilla derivada ${input.template.templateId} no está acreditada: ${input.template.blockers.join("; ")}`);
  if (!input.caseId.trim()) throw new Error("El render Supply exige identificador de expediente.");
  let entries = readOdtZip(input.template.bytes);
  const initialStyle = computeOdtStyleFingerprint(entries);
  if (initialStyle !== input.template.derivedStyleFingerprint) throw new Error("La huella de estilo de la plantilla derivada no coincide con su acreditación.");
  let content = Buffer.from(entry(entries, "content.xml").bytes).toString("utf8");

  const bySlot = new Map(input.values.map(item => [item.slotId, item.value] as const));
  bySlot.set("caseId", input.caseId);
  const placeholders: string[] = [...content.matchAll(/\{\{([A-Za-z0-9.]+)\}\}/g)].map(match => match[1]!);
  const unique: string[] = [...new Set(placeholders)];
  if (unique.length !== placeholders.length) throw new Error("La plantilla general contiene slots físicos duplicados; cada slot debe tener un anclaje único.");

  const applied: string[] = [];
  for (const slotId of unique) {
    if (!bySlot.has(slotId)) throw new Error(`Falta valor documental para el slot obligatorio ${slotId}.`);
    const token = `{{${slotId}}}`;
    if (count(content, token) !== 1) throw new Error(`El slot ${slotId} no tiene anclaje físico único.`);
    const rawValue = bySlot.get(slotId);
    if (isTableValue(rawValue)) {
      const paragraphPattern = new RegExp(`<text:p\\b[^>]*>\\s*${token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*</text:p>`);
      if (!paragraphPattern.test(content)) throw new Error(`El slot tabular ${slotId} debe ocupar un párrafo físico independiente.`);
      content = content.replace(paragraphPattern, () => tableXml(rawValue, slotId, content));
    } else {
      const formatter = input.formatters?.[slotId];
      const formatted = formatter ? formatter(rawValue) : formatDefault(rawValue, slotId);
      content = replaceTextSlot(content, token, formatted);
    }
    applied.push(slotId);
  }

  if (/\{\{[A-Za-z0-9.]+\}\}/.test(content)) throw new Error("El render deja slots documentales pendientes.");
  entries = replace(entries, "content.xml", content);
  // El binario fuente permanece acreditado: solo la copia generada elimina
  // metadatos/miniaturas heredados del expediente donante, ajenos al pliego.
  if (entries.some(item => item.name === "meta.xml")) {
    entries = replace(entries, "meta.xml", '<?xml version="1.0" encoding="UTF-8"?><office:document-meta xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:dc="http://purl.org/dc/elements/1.1/" office:version="1.3"><office:meta><dc:title>Contrata-IA · Borrador de suministro</dc:title><dc:subject>Revisión humana obligatoria</dc:subject></office:meta></office:document-meta>');
  }
  entries = entries.filter(item => !item.name.startsWith("Thumbnails/"));
  const manifest = entries.find(item => item.name === "META-INF/manifest.xml");
  if (manifest) entries = replace(entries, manifest.name, Buffer.from(manifest.bytes).toString("utf8").replace(/<manifest:file-entry\b[^>]*manifest:full-path="Thumbnails\/[^"]*"[^>]*\/>/g, ""));
  const renderedStyle = computeOdtStyleFingerprint(entries);
  if (renderedStyle !== initialStyle) throw new Error("El render Supply alteró la huella física de estilos de la plantilla.");
  const bytes = writeOdtZip(entries);
  const safeId = input.caseId.replace(/[^A-Za-z0-9._-]+/g, "-");
  return {
    kind: input.template.kind,
    templateId: input.template.templateId,
    fileName: `${safeId}_${input.template.kind === "MEMORY" ? "Memoria_Justificativa" : "PPT"}_Contrata-IA.odt`,
    mediaType: "application/vnd.oasis.opendocument.text",
    bytes,
    sourceTemplateSha256: input.template.derivedSha256,
    renderedSha256: hash(bytes),
    styleFingerprint: renderedStyle,
    appliedSlots: applied,
    humanValidationRequired: true,
  };
}
