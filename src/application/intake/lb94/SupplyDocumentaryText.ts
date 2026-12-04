const DOCUMENT_LABELS: Readonly<Record<string, string>> = {
  ABIERTO: "Abierto",
  ABIERTO_SIMPLIFICADO: "Abierto simplificado",
  ABIERTO_SIMPLIFICADO_ORDINARIO: "Abierto simplificado ordinario",
  ABIERTO_SIMPLIFICADO_ABREVIADO: "Abierto simplificado abreviado",
  AUTOFINANCED: "Fondos propios",
  AUTOFINANCIADA: "Fondos propios",
  EU_FUNDS: "Fondos europeos",
  OTHER: "Otra fuente de financiación",
  ORDINARY_GLOBAL_PRICE: "Suministro ordinario con cantidades determinadas y precio global",
  CATALOGUE_NEEDS: "Suministro por necesidades sucesivas y precios unitarios",
  QUOTES_OR_CATALOGUES: "Ofertas, tarifas o catálogos contrastables",
  COST_STUDY: "Estudio de costes",
  PRIOR_CONTRACTS: "Contratos anteriores comparables",
  MARKET_CONSULTATION: "Consulta preliminar de mercado",
};

export function documentLabel(value: string): string {
  return DOCUMENT_LABELS[value] ?? value.replaceAll("_", " ").toLocaleLowerCase("es-ES");
}

export function normalizeSupplyDocumentaryText(value: string): string {
  const labelled = Object.entries(DOCUMENT_LABELS).reduce(
    (current, [code, label]) => current.replaceAll(code, label),
    value,
  );
  return labelled
    .replace(/\bServicio\s+erues\b/giu, "Servicio EURES")
    .replace(/\b(?:mercahdaising|merchandasing|merchandaising|merchandising)\b/giu, "merchandising")
    .replace(/\b(?:eures|erues)\b/giu, "EURES")
    .replace(/\bss\.?\s*cc\.?\s+(?:del\s+)?sae\b/giu, "Servicios Centrales del Servicio Andaluz de Empleo")
    .replace(/\bestudio de marcado\b/giu, "estudio de mercado")
    .replace(/\bSuministro de servicios de producción y suministro\b/giu, "Producción y suministro")
    .replace(/\.{2,}/g, ".")
    .replace(
      /El abono se tramitará dentro de los treinta días siguientes a la aprobación del documento de conformidad, sin convertir este plazo legal en una fecha de pago inventada\./giu,
      "De conformidad con el artículo 198.4 LCSP, el abono se tramitará dentro de los treinta días siguientes a la aprobación del documento que acredite la conformidad con la prestación.",
    );
}
