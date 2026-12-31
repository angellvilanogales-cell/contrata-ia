import type { OdtZipEntry } from "../lb23/OdtPackageCodec";

/**
 * Narrow editorial repair for the two pinned October 2026 supply models.
 * Both originals contain these label/placeholder boundaries. Only after a
 * contracting-authority value has been rendered may they be repaired. Keep
 * all spans, styles, legal clauses, identifiers and bidder forms intact.
 */
const RESIDUAL_LABEL = /^(?:Información a la que se le atribuye carácter confidencial|Plazo durante el que la persona contratista deberá mantener el deber de confidencialidad \(mínimo 5 años\)|En su caso, términos del seguro|En caso afirmativo, las reglas a aplicar serán las siguientes):\s*(_)(?=[^_\s])/u;
const JOINED_LABEL = /^(?:Exigencia, en su caso, de un programa de trabajo|Criterios y forma de valoración de las operaciones preparatorias|Plan de amortización de los abonos a cuenta|Programa de trabajo):(?!Sí\s*\/\s*No)(?=[^_\s])/u;
const JOINED_AMOUNT = /^(?:Importe total \(IVA excluido\)|Importe del IVA|Importe total \(IVA incluido\)):\s*[\d.,]+(?=euros\.)/u;

// Record offsets of visible XML text without collapsing span boundaries or
// consuming legitimate ODF spaces. The edits below only ever touch ASCII
// underscore or insert an ODF space at a confirmed value boundary.
function projectedText(paragraph: string): { text: string; offsets: number[] } {
  let text = "";
  const offsets: number[] = [];
  for (const token of paragraph.matchAll(/<[^>]*>|[^<]+/gu)) {
    const start = token.index!;
    const part = token[0];
    if (part.startsWith("<")) {
      const explicitSpace = /^<text:s(?:\s+text:c="(\d+)")?\s*\/>$/u.exec(part);
      const n = explicitSpace ? Number(explicitSpace[1] ?? 1) : /^<text:(?:tab|line-break)\s*\/>$/u.test(part) ? 1 : 0;
      text += " ".repeat(n);
      for (let i = 0; i < n; i++) offsets.push(start);
    } else {
      text += part;
      for (let i = 0; i < part.length; i++) offsets.push(start + i);
    }
  }
  return { text, offsets };
}

export function normalizeSupplyAsaAnnexEditorialXml(xml: string): string {
  const valueStyles = new Map<string, string>();
  let active = false;
  let previous = "";
  const updated = xml.replace(/<text:p\b(?![^>]*\/>)[^>]*>[\s\S]*?<\/text:p>/gu, paragraph => {
    const { text, offsets } = projectedText(paragraph);
    if (text.trim() === "CARACTERÍSTICAS DEL CONTRATO" && previous === "ANEXO I") active = true;
    if (text.trim() === "ANEXO II") active = false;
    previous = text.trim();
    if (!active) return paragraph;

    const residual = RESIDUAL_LABEL.exec(text);
    if (residual) {
      const i = offsets[residual[0].length - 1];
      if(i===undefined)return paragraph;
      // The label may itself provide the space, or its placeholder began
      // directly at ':'. Replace with ODF space only in the latter case.
      const replacement = /:\s+_$/u.test(residual[0]) ? "" : "<text:s/>";
      const repaired = paragraph.slice(0, i) + replacement + paragraph.slice(i + 1);
      // The pinned template also assigned 10 pt to the replacement spans.
      // Clone only the exact value style, keeping its other attributes and
      // leaving every use of the original style elsewhere unchanged.
      const suffix = repaired.slice(i + replacement.length);
      const leaf = /<text:span\b[^>]*text:style-name="([^"]+)"[^>]*>[^<]+<\/text:span>/u.exec(suffix);
      if (!leaf) return repaired;
      const name = leaf[1];
      const definition = [...xml.matchAll(/<style:style\b(?![^>]*\/>)[^>]*>[\s\S]*?<\/style:style>/gu)].find(match => match[0].slice(0, match[0].indexOf(">")).includes(`style:name="${name}"`))?.[0];
      if (!definition || !/fo:font-size="10pt"/u.test(definition)) return repaired;
      const cloned = `ContrataEditorial_${name}`;
      valueStyles.set(cloned, definition.replace(`style:name="${name}"`, `style:name="${cloned}"`).replace(/((?:fo|style):font-size(?:-asian|-complex)?=)"10pt"/gu, '$1"10.5pt"'));
      const updatedLeaf = leaf[0].replace(`text:style-name="${name}"`, `text:style-name="${cloned}"`);
      const j = i + replacement.length + leaf.index;
      return repaired.slice(0, j) + updatedLeaf + repaired.slice(j + leaf[0].length);
    }
    const joined = JOINED_LABEL.exec(text) ?? JOINED_AMOUNT.exec(text);
    if (joined) {
      const i = offsets[joined[0].length];
      if(i===undefined)return paragraph;
      return paragraph.slice(0, i) + "<text:s/>" + paragraph.slice(i);
    }
    return paragraph;
  });
  return valueStyles.size ? updated.replace("</office:automatic-styles>", [...valueStyles.values()].join("") + "</office:automatic-styles>") : updated;
}

export function applySupplyAsaAnnexEditorialEntries(entries: readonly OdtZipEntry[]): OdtZipEntry[] {
  return entries.map(entry => {
    if (entry.name !== "content.xml") return entry;
    const original = Buffer.from(entry.bytes).toString("utf8");
    const normalized = normalizeSupplyAsaAnnexEditorialXml(original);
    return normalized === original ? entry : { ...entry, bytes: Buffer.from(normalized, "utf8") };
  });
}
