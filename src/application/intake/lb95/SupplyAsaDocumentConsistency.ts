import type { UniversalEvidenceRecord } from "../lb52/UniversalEvidenceWorkspace";

export function parseSupplyPaymentRegime(value: unknown): { mode: "SINGLE" | "PARTIAL"; description: string } | undefined {
  if (typeof value !== "string") return;
  const text = value.trim();
  const labelled = /^(Pago único|Pago sucesivo|Pagos parciales)\s*:\s*(.+)$/is.exec(text);
  if (labelled) return { mode: /^Pago único$/i.test(labelled[1]!) ? "SINGLE" : "PARTIAL", description: labelled[2]!.trim() };
  const partial = /^(?:un (?:abono|pago) (?:por|tras cada)|(?:pagos|abonos) (?:parciales|sucesivos|por )|pago parcial por cada)/i.test(text);
  const single = /^(?:un (?:único|solo) (?:abono|pago)|(?:abono|pago) (?:único|en un solo plazo))/i.test(text);
  if (partial && !single && !/pago único|un solo pago/i.test(text)) return { mode:"PARTIAL",description:text };
  if (single && !partial && !/(?:por cada remesa|pagos parciales|abonos sucesivos)/i.test(text)) return { mode:"SINGLE",description:text };
}

export function supplyVariantIssue(record: UniversalEvidenceRecord): string | undefined {
  const needs = record.fields["economic.needsBasedContractDa33"]?.value;
  const variant = record.fields["technical.supplyVariant"]?.value;
  const price = record.fields["economic.priceDeterminationRegime"]?.value;
  if (needs === true && (variant === "ORDINARY_GLOBAL_PRICE" || (typeof price === "string" && /precio global|tanto alzado/i.test(price)))) {
    return "La modalidad técnica y el precio deben concordar con el suministro por necesidades: confirme la modalidad del PPT y los precios unitarios antes de generar.";
  }
  if (needs === false && variant === "CATALOGUE_NEEDS") {
    return "El PPT no puede declarar suministro por necesidades si se han validado cantidades determinadas. Revise la modalidad técnica.";
  }
}
