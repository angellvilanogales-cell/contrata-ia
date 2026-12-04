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
    if (!pricePattern.test(history) && !pricePattern.test(market)) details.push("[REFERENCIA ECONÓMICA PENDIENTE] Incorpore el precio de comparación y su fuente.");
    return `${row.reference} · ${row.description}. Precio propuesto: ${money.format(row.unitPriceCents / 100)} por ${row.unit}, IVA excluido. ${details.join(" ")}`;
  });
  return lines.length
    ? ["Los precios unitarios propuestos se recogen junto con los datos de comparación aportados para cada artículo, incluidas las diferencias de formato, prestaciones y volumen cuando figuran en las referencias. Los importes del catálogo resultan de aplicar a las cantidades previstas los respectivos precios unitarios sin IVA.", ...lines].join("\n\n")
    : "";
}
