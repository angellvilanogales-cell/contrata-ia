import type { UniversalEvidenceRecord } from "../lb52/UniversalEvidenceWorkspace";

export const SUPPLY_MARKET_PENDING = "[REFERENCIA ECONÓMICA PENDIENTE]";

export function supplyMarketNarrative(calculation: string): string {
  return /Fuente o método de valoración declarado:\s*([\s\S]*?)(?=\s*Metodologías estructuradas:|$)/i.exec(calculation)?.[1]?.trim() || calculation.trim();
}

export function needsSupplyMarketEvidence(narrative: string): boolean {
  return /^(?:estudio|consulta|sondeo) de mercado[.\s]*$/i.test(narrative);
}

export function withSupplyMarketNarrative(calculation: string, narrative: string): string {
  const section = /(Fuente o método de valoración declarado:)\s*[\s\S]*?(?=\s*Metodologías estructuradas:|$)/i;
  return section.test(calculation)
    ? calculation.replace(section, (_previous, label) => `${label} ${narrative} `)
    : narrative;
}

export function validatedSupplyMarketStudyNames(record: UniversalEvidenceRecord): string[] {
  const documents = record.fields["economic.valuationDocuments"];
  const sufficient = record.fields["economic.valuationEvidenceSufficient"];
  if (sufficient?.status !== "HUMAN_VALIDATED" || !sufficient.humanValidated || sufficient.value !== true ||
      documents?.status !== "HUMAN_VALIDATED" || !documents.humanValidated || !Array.isArray(documents.value)) return [];
  return [...new Set<string>(documents.value.filter(doc =>
    doc?.id && typeof doc.fileName === "string" && doc.fileName.trim() &&
    /^[a-f0-9]{64}$/i.test(doc.sha256) && Number.isSafeInteger(doc.size) && doc.size > 0,
  ).map(doc => doc.fileName.trim()))];
}

export interface SupplyPriceReferenceRow {
  reference: string;
  priceSource?: string;
  historicalPriceReference?: string;
  priceSourceDate?: string;
  priceAdjustment?: string;
}

export function draftSupplyMarketNarrative(
  catalogue: readonly (SupplyPriceReferenceRow & { description: string; unit: string; unitPriceCents: number })[],
  references: readonly SupplyPriceReferenceRow[] = [],
): string {
  const sources = new Map(references.map(reference => [reference.reference.trim().toUpperCase(), reference]));
  const money = new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR" });
  const pricePattern = /\d[\d.,]*\s*(?:€|euros?\b)/i;
  let pricedReferences = 0;
  const lines = catalogue.map(row => {
    const source = sources.get(row.reference.trim().toUpperCase()) ?? row;
    const history = source.historicalPriceReference?.trim() || "";
    const market = source.priceSource?.trim() || "";
    const adjustment = source.priceAdjustment?.trim() || "";
    const details = [
      history && `Antecedente: ${history}`,
      market && `Referencia de mercado${source.priceSourceDate ? ` (${source.priceSourceDate})` : ""}: ${market}`,
      adjustment && `Criterio de selección o ajuste: ${adjustment}`,
    ].filter(Boolean);
    if (pricePattern.test(history) || pricePattern.test(market)) pricedReferences++;
    else details.push("La documentación recuperada no recoge un importe de comparación individual para este artículo.");
    return `${row.reference} · ${row.description}. Precio propuesto: ${money.format(row.unitPriceCents / 100)} por ${row.unit}, IVA excluido. ${details.join(" ")}`;
  });
  const introduction = pricedReferences
    ? `El estudio recoge datos históricos o de mercado con importe para ${pricedReferences} de los ${catalogue.length} artículos. Se exponen los datos de comparación disponibles y, cuando se han documentado, las diferencias de formato, prestaciones y volumen. Los importes del catálogo resultan de aplicar a las cantidades previstas los respectivos precios unitarios sin IVA.`
    : "[REFERENCIA ECONÓMICA PENDIENTE] Vincule el estudio económico o recupere del Excel los datos de comparación.";
  return [introduction, ...lines].join("\n\n");
}
