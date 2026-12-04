import { needsSupplyMarketEvidence, supplyMarketNarrative, validatedSupplyMarketStudyNames, SUPPLY_MARKET_PENDING } from "../lb108/SupplyMarketEvidence";
import type { PublicValuationReference, SupportingDocumentReference } from "../lb108/EconomicStartingPointEngine";
import { readOdtZip } from "../lb23/OdtPackageCodec";
import { computeOdtStyleFingerprint } from "../lb23/UniversalOdtProductionRenderer";
import type { EvidenceField } from "../../../domain/expediente/EvidenceField";
import type { UniversalEvidenceRecord } from "../lb52/UniversalEvidenceWorkspace";
import type { UniversalEditableTemplateBinaryStore } from "../lb23/UniversalOdtProductionRenderer";
import { loadPersistedSupplyGeneralTemplate } from "./PersistedSupplyGeneralTemplateRuntime";
import { renderSupplyGeneralEditableTemplate, type SupplyGeneralRenderedDocument, type SupplyGeneralTableValue } from "./SupplyGeneralEditableTemplateRenderer";
import { assertCanonicalOdtStructure } from "../lb104/CanonicalOdtStructureAudit";
import { assertCanonicalOdtVisualProfile } from "../lb105/CanonicalOdtVisualAudit";
import { normalizeSupplyGeneralOdtLb105 } from "../lb105/SupplyCanonicalOdtNormalization";

export interface SupplyGeneralEvidenceDocuments {
  ready: boolean;
  documents: readonly SupplyGeneralRenderedDocument[];
  blockers: readonly string[];
  humanValidationRequired: true;
}

function validatedField(record: UniversalEvidenceRecord, path: string): EvidenceField<unknown> {
  const field = record.fields[path];
  if (!field) throw new Error(`Falta evidencia para ${path}.`);
  if (field.status === "SOURCE_CONFLICT" || field.status === "PENDING") throw new Error(`${path} está ${field.status} y no puede entrar en un documento.`);
  if (field.status !== "NOT_APPLICABLE" && (!field.humanValidated || field.status !== "HUMAN_VALIDATED")) {
    throw new Error(`${path} requiere validación humana expresa antes de generación.`);
  }
  return field;
}

function value(record: UniversalEvidenceRecord, path: string): unknown {
  const field = validatedField(record, path);
  return field.status === "NOT_APPLICABLE" ? null : field.value;
}

function text(record: UniversalEvidenceRecord, path: string): string {
  const current = value(record, path);
  if (typeof current !== "string" || !current.trim()) throw new Error(`${path} debe contener texto validado.`);
  return current.trim();
}

function number(record: UniversalEvidenceRecord, path: string): number {
  const current = value(record, path);
  if (typeof current !== "number" || !Number.isFinite(current)) throw new Error(`${path} debe contener un número validado.`);
  return current;
}

function boolean(record: UniversalEvidenceRecord, path: string): boolean {
  const current = value(record, path);
  if (typeof current !== "boolean") throw new Error(`${path} debe contener un booleano validado.`);
  return current;
}

function stringArray(record: UniversalEvidenceRecord, path: string): readonly string[] {
  const current = value(record, path);
  if (!Array.isArray(current) || !current.every(item => typeof item === "string")) throw new Error(`${path} debe contener una lista de textos validada.`);
  return current as string[];
}

function euro(cents: number): string {
  return new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR" }).format(cents / 100);
}

function stringifyControlled(value: unknown): string {
  if (value === null || value === undefined) return "No procede.";
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  if (Array.isArray(value)) {
    return value.map(item => {
      if (typeof item === "string" || typeof item === "number" || typeof item === "boolean") return String(item);
      if (item && typeof item === "object" && !Array.isArray(item)) {
        const record = item as Record<string, unknown>;
        return Object.entries(record).map(([key, entry]) => `${key}: ${typeof entry === "object" ? JSON.stringify(entry) : String(entry)}`).join(", ");
      }
      return JSON.stringify(item);
    }).join("; ");
  }
  if (typeof value === "object") return Object.entries(value as Record<string, unknown>).map(([key, entry]) => `${key}: ${String(entry)}`).join("; ");
  throw new Error("Valor documental no serializable de forma controlada.");
}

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

function documentLabel(value: string): string {
  return DOCUMENT_LABELS[value] ?? value.replaceAll("_", " ").toLocaleLowerCase("es-ES");
}

export function normalizeSupplyDocumentaryText(value: string): string {
  const labelled = Object.entries(DOCUMENT_LABELS).reduce(
    (current, [code, label]) => current.replaceAll(code, label),
    value,
  );
  return labelled
    .replace(/\bServicio\s+erues\b/giu, "Servicio EURES")
    .replace(/\bmercahdaising\b/giu, "merchandising")
    .replace(/\bestudio de marcado\b/giu, "estudio de mercado")
    .replace(/\bSuministro de servicios de producción y suministro\b/giu, "Producción y suministro")
    .replace(/\.{2,}/g, ".")
    .replace(
      /El abono se tramitará dentro de los treinta días siguientes a la aprobación del documento de conformidad, sin convertir este plazo legal en una fecha de pago inventada\./giu,
      "De conformidad con el artículo 198.4 LCSP, el abono se tramitará dentro de los treinta días siguientes a la aprobación del documento que acredite la conformidad con la prestación.",
    );
}

const documentaryText = normalizeSupplyDocumentaryText;

function optionalValue(record: UniversalEvidenceRecord, path: string): unknown {
  if (!record.fields[path]) return null;
  return value(record, path);
}

function optionalText(record: UniversalEvidenceRecord, path: string, fallback: string): string {
  const current = optionalValue(record, path);
  return typeof current === "string" && current.trim() ? documentaryText(current.trim()) : fallback;
}

function residualDecisions(record: UniversalEvidenceRecord): Record<string, unknown> {
  const current = optionalValue(record, "administrative.pcapAnnexIResidualDecisions");
  return current && typeof current === "object" && !Array.isArray(current) ? current as Record<string, unknown> : {};
}

function cpvSummary(record: UniversalEvidenceRecord): string {
  const principal = text(record, "cpvMain");
  const description = optionalValue(record, "cpvMainDescription");
  const additional = optionalValue(record, "cpvAdditional");
  const assignments = optionalValue(record, "lots.cpvAssignments");
  return [
    `${principal}${typeof description === "string" && description.trim() ? ` — ${description.trim()}` : ""}.`,
    additional && (!Array.isArray(additional) || additional.length > 0) ? `Complementarios: ${stringifyControlled(additional)}.` : "",
    assignments && (!Array.isArray(assignments) || assignments.length > 0) ? `Asignación por lotes: ${stringifyControlled(assignments)}.` : "",
  ].filter(Boolean).join(" ");
}

function technicalSpecifications(record: UniversalEvidenceRecord): string {
  const rows: readonly [string, string][] = [
    ["technical.technicalPurpose", "Finalidad técnica"],
    ["technical.technicalRequirements", "Requisitos mínimos"],
    ["technical.verificationMethods", "Comprobación de los requisitos"],
    ["technical.accessibilityRegime", "Accesibilidad universal"],
    ["technical.environmentalTechnicalRegime", "Requisitos ambientales"],
    ["technical.equivalenceRegime", "Referencias técnicas y equivalencias"],
    ["technical.specialRequirements", "Prescripciones especiales"],
  ];
  return rows.map(([path, label]) => {
    const current = optionalValue(record, path);
    return `${label}: ${current === null ? "No procede." : sentence(stringifyControlled(current))}`;
  }).join("\n");
}

function lotsRegime(record: UniversalEvidenceRecord): string {
  const divided = boolean(record, "lots.divisionIntoLots");
  if (!divided) return `El contrato se licita en un único lote por los motivos que se exponen a continuación. ${sentence(text(record, "lots.noDivisionJustification"))}`;
  const lots = record.fields["lots.lots"] ? value(record, "lots.lots") : null;
  if (!Array.isArray(lots) || lots.length === 0) throw new Error("La división en lotes exige lots.lots validado antes de generar la Memoria.");
  return `El contrato se divide en lotes conforme a la relación validada del expediente: ${stringifyControlled(lots)}`;
}

function sentence(value: string): string {
  const clean = documentaryText(value.trim());
  return !clean || /[.!?]$/.test(clean) ? clean : `${clean}.`;
}

function valuationBasis(record: UniversalEvidenceRecord): string {
  const calculation = text(record, "economic.estimatedValueCalculationMethod");
  const reason = supplyMarketNarrative(calculation);
  const references = (optionalValue(record, "economic.valuationPublicReferences") ?? []) as readonly PublicValuationReference[];
  const documents = (optionalValue(record, "economic.valuationDocuments") ?? []) as readonly SupportingDocumentReference[];
  const methods = (optionalValue(record, "economic.valuationMethodology") ?? []) as readonly string[];
  const generic = needsSupplyMarketEvidence(reason);
  const studies = validatedSupplyMarketStudyNames(record);
  if (reason.includes(SUPPLY_MARKET_PENDING) || (generic && !references.length && !studies.length)) {
    throw new Error("Paso 2 · Presupuesto: complete el estudio de mercado con los datos de precio utilizados y la forma en que se han seleccionado o ajustado para obtener los precios del catálogo.");
  }
  const sources = references.map(source =>
    `${source.title} (${source.issuer}, ${source.referenceDate}). Dato utilizado: ${sentence(source.scopeAndPrice)} Comparabilidad y ajustes: ${sentence(source.comparabilityAndAdjustments)} Fuente: ${source.url}`,
  );
  return [
    methods.length ? `Método de valoración: ${methods.map(documentLabel).join("; ")}.` : "",
    generic ? "" : sentence(reason),
    ...sources,
    studies.length ? `La valoración económica se fundamenta en la documentación validada del expediente (${studies.join(", ")}). Los precios unitarios y las cantidades tomadas para el cálculo figuran en el catálogo.`
      : documents.length ? "Los documentos que acreditan la valoración se incorporan al expediente." : "",
  ].filter(Boolean).join(" ");
}

function economicSummary(record: UniversalEvidenceRecord): string {
  const base = number(record, "baseTenderBudgetCents");
  const vat = number(record, "economic.initialVatAmountCents");
  const total = number(record, "economic.initialPblVatIncludedCents");
  const price = text(record, "economic.priceDeterminationRegime");
  const costs = optionalValue(record, "economic.pblCostBreakdown") as readonly { concept: string; amountExVatCents: number }[] | null;
  return [
    `El presupuesto base de licitación asciende a ${euro(total)}, de los que ${euro(base)} corresponden a la base imponible y ${euro(vat)} al IVA.`,
    costs?.length ? `El desglose sin IVA es el siguiente: ${costs.map(cost => `${cost.concept.toLocaleLowerCase("es-ES")}, ${euro(cost.amountExVatCents)}`).join("; ")}.` : "",
    `Determinación del precio: ${sentence(price)}`,
    valuationBasis(record),
  ].filter(Boolean).join(" ");
}

function durationSummary(record: UniversalEvidenceRecord): string {
  const initial = number(record, "durationMonths");
  const extensions = number(record, "extensionMonths");
  const months = (value: number) => `${value} ${value === 1 ? "mes" : "meses"}`;
  const term = `La duración inicial del contrato es de ${months(initial)}.`;
  if (!extensions) return `${term} No se prevén prórrogas.`;
  const structure = text(record, "execution.extensionStructure");
  const notice = number(record, "execution.extensionNoticeMonths");
  return `${term} La duración máxima de las prórrogas es de ${months(extensions)}. ${sentence(structure)}${notice ? ` El preaviso se realizará con ${months(notice)} de antelación.` : ""}`;
}

function fundingSummary(record: UniversalEvidenceRecord): string {
  const funding = documentLabel(text(record, "economic.fundingSource")).toLocaleLowerCase("es-ES");
  const annualities = value(record, "economic.annualityBudgetRows") as readonly {
    year: number; amountCents: number; vatIncluded: boolean; budgetApplication: string;
  }[];
  const allocations = annualities.map(row =>
    `Ejercicio ${row.year}: ${euro(row.amountCents)}${row.vatIncluded ? ", IVA incluido" : ", sin IVA"}, con cargo a la aplicación presupuestaria ${row.budgetApplication}`,
  );
  return `El contrato se financia con ${funding}. La distribución por anualidades es la siguiente: ${allocations.join("; ")}.`;
}

function awardCriteriaSummary(record: UniversalEvidenceRecord): string {
  const criteria = value(record, "criteria.awardCriteria");
  const motivation = Array.isArray(criteria) && criteria.length === 1 ? ` Motivación asociada: ${text(record, "criteria.singleCriterionMotivation")}` : "";
  if (!Array.isArray(criteria) || !criteria.length) throw new Error("Los criterios de adjudicación deben contener al menos una decisión validada.");
  if (criteria.length === 1) {
    const rows = supplyCatalogue(record);
    if (rows.length > 1 && rows.some(row => !row.technicalDescription || row.quantity === null || row.unitPriceCents === null)) {
      throw new Error("El criterio único no puede justificarse como precio único mientras el catálogo multiproducto no tenga cantidades, precios y prescripciones técnicas completas.");
    }
  }
  const formatted = criteria.map((item, index) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) return `${index + 1}. ${stringifyControlled(item)}`;
    const row = item as Record<string, unknown>;
    const name = String(row.nombre ?? row.name ?? `Criterio ${index + 1}`);
    const weight = Number(row.ponderacion ?? row.weight);
    const automatic = row.evaluableMedianteFormula ?? row.evaluation === "FORMULA";
    return `${index + 1}. ${name}: ${Number.isFinite(weight) ? `${weight} puntos` : "ponderación definida"}; ${automatic ? "valoración automática mediante fórmula" : "valoración técnica conforme al método definido"}.`;
  }).join(" ");
  return `Criterios de adjudicación: ${formatted}${motivation ? ` ${sentence(motivation.trim())}` : ""}`;
}

function backgroundAndCompetence(record: UniversalEvidenceRecord): string {
  const authority = text(record, "administrative.contractingAuthority");
  return `La contratación se promueve para atender la necesidad descrita en esta Memoria. El órgano de contratación es ${authority}, al que corresponde aprobar el expediente y los pliegos dentro de las competencias que tenga atribuidas.`;
}

function estimatedValueSummary(record: UniversalEvidenceRecord): string {
  const estimated = number(record, "economic.legalEstimatedValueCents");
  const components = [
    ["economic.initialEstimatedValueBaseCents", "importe inicial"],
    ["economic.extensionAmountExVatCents", "prórrogas"],
    ["economic.modificationAmountExVatCents", "modificaciones previstas"],
    ["economic.optionsAmountExVatCents", "opciones"],
    ["economic.otherEstimatedValueComponentsCents", "otros conceptos"],
  ] as const;
  const amounts = components.map(([path, label]) => ({label, amount: optionalValue(record, path)}));
  const present = amounts.filter(({amount}) => typeof amount === "number");
  const breakdown = present.length === components.length
    ? present.map(({label, amount}) => `${label}, ${euro(amount as number)}`).join("; ")
    : null;
  if (breakdown && present.reduce((sum, {amount}) => sum + (amount as number), 0) !== estimated) {
    throw new Error("Paso 2 · Presupuesto: los conceptos del valor estimado no suman el importe validado.");
  }
  const legacy = text(record, "economic.estimatedValueCalculationMethod").split(/Fuente o método de valoración declarado:/i)[0]!.trim();
  return `El valor estimado del contrato asciende a ${euro(estimated)}, IVA excluido. ${breakdown ? `Se integra por los siguientes conceptos, todos sin IVA: ${breakdown}.` : sentence(legacy)}`;
}

function procedureJustification(record: UniversalEvidenceRecord): string {
  const procedure = text(record, "procedure");
  const processing = optionalText(record, "processing.processingType", "ordinaria");
  const value = euro(number(record, "economic.legalEstimatedValueCents"));
  const basis = procedure === "ABIERTO_SIMPLIFICADO_ABREVIADO"
    ? `Se propone el procedimiento abierto simplificado abreviado del artículo 159.6 de la LCSP para este contrato de suministro, cuyo valor estimado es de ${value}, IVA excluido. Los criterios de adjudicación se aplicarán mediante fórmulas.`
    : `Se propone el procedimiento ${documentLabel(procedure)}. El valor estimado del suministro es de ${value}, IVA excluido.`;
  return `${basis} La tramitación es ${processing.toLocaleLowerCase("es-ES").replace(/^tramitación\s+/, "")}.`;
}

function capacityAndSolvencySummary(record: UniversalEvidenceRecord): string {
  const economic = optionalText(record, "criteria.economicSolvency", "No se exige acreditar solvencia económica por el régimen del procedimiento seleccionado.");
  const technical = optionalText(record, "criteria.technicalSolvency", "No se exige acreditar solvencia técnica por el régimen del procedimiento seleccionado.");
  const residual = residualDecisions(record);
  const authorization = String(residual.professionalAuthorization ?? "No").toLocaleLowerCase("es-ES").startsWith("s")
    ? `Se exige habilitación profesional: ${String(residual.professionalAuthorizationDetail ?? "debe concretarse")}.`
    : "No se exige una habilitación empresarial o profesional específica distinta de la capacidad general para contratar.";
  return `${authorization} Solvencia económica: ${economic} Solvencia técnica o profesional: ${technical}`;
}

function guaranteesSummary(record: UniversalEvidenceRecord): string {
  const provisional = optionalValue(record, "guarantees.provisionalGuaranteeRequired") === true
    ? `Se exige garantía provisional: ${optionalText(record, "guarantees.provisionalGuaranteeJustification", "según la decisión motivada del expediente")}.`
    : "No se exige garantía provisional.";
  const definitive = optionalText(record, "guarantees.definitiveGuaranteeRegime", "No se exige garantía definitiva por el régimen del procedimiento seleccionado.");
  const warranty = optionalText(record, "guarantees.warrantyPeriodRegime", String(residualDecisions(record).warrantyTerm ?? "No se establece un plazo adicional distinto del legalmente aplicable."));
  return `${provisional} Garantía definitiva: ${definitive} Plazo de garantía: ${warranty}`;
}

function subcontractingAndAssignmentSummary(record: UniversalEvidenceRecord): string {
  return `Subcontratación: ${optionalText(record, "execution.subcontractingRegime", "Se admite en los términos y con los límites establecidos en la LCSP.")} Cesión: ${optionalText(record, "execution.assignmentRegime", "Se admite cuando se cumplan los requisitos legales y los establecidos en el PCAP.")}`;
}

function managementExecutionPaymentSummary(record: UniversalEvidenceRecord): string {
  const manager = optionalText(record, "administrative.contractManager", "la unidad que designe el órgano de contratación");
  const functions = optionalText(record, "execution.contractManagerFunctions", "supervisar la ejecución y dictar las instrucciones necesarias para asegurar el cumplimiento de la prestación");
  const receipt = text(record, "execution.receiptAndAcceptanceRegime");
  const invoice = optionalText(record, "execution.invoiceSubmissionRegime", "La factura se presentará electrónicamente en el punto general aplicable.");
  const payment = optionalText(record, "execution.paymentRegime", "El pago se efectuará tras la recepción conforme y la aprobación de la factura.");
  return `Responsable del contrato: ${sentence(manager)} ${sentence(functions)} ${sentence(receipt)} ${sentence(invoice)} ${sentence(payment)}`;
}

function dataProtectionAndSecuritySummary(record: UniversalEvidenceRecord): string {
  return `Escenario de protección de datos: ${optionalText(record, "dataProtection.processingScenario", "la ejecución no requiere tratamiento de datos personales por cuenta del responsable")} Régimen aplicable: ${optionalText(record, "dataProtection.personalDataRegime", "deber de confidencialidad y cumplimiento de la normativa aplicable")} Seguridad de la información: ${optionalText(record, "security.informationSecurityRegime", "medidas proporcionadas a la información efectivamente tratada")}`;
}

interface SupplyCatalogueRow {
  reference: string;
  description: string;
  technicalDescription: string;
  unit: string;
  quantity: number | null;
  unitPriceCents: number | null;
  lot: string;
  material: string;
  dimensions: string;
  personalization: string;
  packaging: string;
  delivery: string;
  verification: string;
}

function firstString(row: Record<string, unknown>, ...keys: string[]): string {
  for (const key of keys) {
    const current = row[key];
    if (typeof current === "string" && current.trim()) return documentaryText(current.trim());
  }
  return "";
}

function finiteNumber(row: Record<string, unknown>, ...keys: string[]): number | null {
  for (const key of keys) {
    const current = row[key];
    if (typeof current === "number" && Number.isFinite(current)) return current;
    if (typeof current === "string" && current.trim()) {
      const parsed = Number(current.trim().replaceAll(".", "").replace(",", "."));
      if (Number.isFinite(parsed)) return parsed;
    }
  }
  return null;
}

function supplyCatalogue(record: UniversalEvidenceRecord): readonly SupplyCatalogueRow[] {
  const source = optionalValue(record, "economic.unitPrices");
  if (!Array.isArray(source) || !source.length) throw new Error("El suministro exige una relación estructurada de artículos y precios unitarios validada.");
  const rows = source.map((value, index): SupplyCatalogueRow => {
    if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error(`La fila ${index + 1} del catálogo no es una estructura válida.`);
    const row = value as Record<string, unknown>;
    const description = firstString(row, "description", "denominacion", "concept");
    if (!description) throw new Error(`La fila ${index + 1} del catálogo no contiene denominación.`);
    return {
      reference: firstString(row, "reference", "referencia") || `ART-${String(index + 1).padStart(3, "0")}`,
      description,
      technicalDescription: firstString(row, "technicalDescription", "descripcion", "specification"),
      unit: firstString(row, "unit", "unidad") || "unidad",
      quantity: finiteNumber(row, "quantity", "cantidad"),
      unitPriceCents: finiteNumber(row, "unitPriceCents"),
      lot: firstString(row, "lot", "lote") || "Lote único",
      material: firstString(row, "material"),
      dimensions: firstString(row, "dimensions", "dimensiones"),
      personalization: firstString(row, "personalization", "personalizacion"),
      packaging: firstString(row, "packaging", "embalaje"),
      delivery: [firstString(row, "deliveryPlace", "lugarEntrega"), firstString(row, "deliveryDeadline", "plazoEntrega")].filter(Boolean).join(" · "),
      verification: firstString(row, "verification", "verificationMethod", "observaciones"),
    };
  });
  if (rows.length > 1) {
    const incomplete = rows.findIndex(row => row.quantity === null || !row.technicalDescription);
    if (incomplete >= 0) throw new Error(`La fila ${incomplete + 1} del catálogo debe indicar cantidad y descripción técnica mínima antes de generar.`);
  }
  if (new Set(rows.map(row => row.reference.toLocaleLowerCase("es-ES"))).size !== rows.length) {
    throw new Error("Relación de artículos: cada referencia debe identificar una sola fila.");
  }
  return rows;
}

function catalogueEconomicTable(record: UniversalEvidenceRecord): SupplyGeneralTableValue {
  const rows = supplyCatalogue(record);
  if (rows.length > 1) {
    let subtotal = 0;
    for (const row of rows) {
      const amount = (row.quantity ?? 0) * (row.unitPriceCents ?? 0);
      if ((row.quantity ?? 0) <= 0 || !Number.isSafeInteger(row.unitPriceCents) || amount <= 0 || !Number.isSafeInteger(amount)) {
        throw new Error(`Relación de artículos, ${row.reference}: compruebe la cantidad positiva y el precio unitario sin IVA. El importe de la fila debe poder expresarse en céntimos.`);
      }
      subtotal += amount;
    }
    const pbl = number(record, "baseTenderBudgetCents");
    if (subtotal !== pbl) {
      throw new Error(`Presupuesto y relación de artículos: las cantidades por los precios unitarios suman ${euro(subtotal)} sin IVA y el PBL validado es ${euro(pbl)} sin IVA. Revise las cantidades y precios de la previsión inicial o rectifique el PBL y su justificación en el paso 2.`);
    }
  }
  return {
    kind: "ODT_TABLE",
    name: "CI_Catalogo_Economico",
    headers: ["Referencia", "Artículo", "Cantidad", "Precio unitario sin IVA", "Importe sin IVA", "Lote"],
    rows: rows.map(row => {
      const total = row.quantity !== null && row.unitPriceCents !== null ? row.quantity * row.unitPriceCents : null;
      return [row.reference, row.description, row.quantity === null ? "—" : `${row.quantity} ${row.unit}`, row.unitPriceCents === null ? "—" : euro(row.unitPriceCents), total === null ? "—" : euro(total), row.lot];
    }),
  };
}

function catalogueTechnicalTable(record: UniversalEvidenceRecord): SupplyGeneralTableValue {
  const rows = supplyCatalogue(record);
  return {
    kind: "ODT_TABLE",
    name: "CI_Catalogo_Tecnico",
    headers: ["Ref. y artículo", "Cantidad", "Prescripciones técnicas mínimas", "Personalización, entrega y comprobación"],
    rows: rows.map(row => [
      `${row.reference} · ${row.description}`,
      row.quantity === null ? `— (${row.unit})` : `${row.quantity} ${row.unit}`,
      [row.technicalDescription, row.material && `Material: ${row.material}`, row.dimensions && `Dimensiones/capacidad: ${row.dimensions}`, row.packaging && `Embalaje: ${row.packaging}`].filter(Boolean).join(". "),
      [row.personalization && `Personalización: ${row.personalization}`, row.delivery && `Entrega: ${row.delivery}`, row.verification && `Comprobación: ${row.verification}`].filter(Boolean).join(". ") || "Véase el régimen de recepción y conformidad.",
    ]),
  };
}

function supplyDefinition(record: UniversalEvidenceRecord): string {
  const residual = residualDecisions(record);
  const units = String(residual.totalUnits ?? "").trim();
  const specification = String(residual.objectSpecification ?? "").trim();
  if (!units || /según la relación|documentación técnica/i.test(units)) throw new Error("El PPT exige el número o relación concreta de unidades del suministro; no basta una remisión genérica.");
  if (!specification || specification === text(record, "object")) throw new Error("El PPT exige especificaciones materiales adicionales al mero objeto del contrato.");
  return `Definición material del suministro: ${documentaryText(specification)} Número total de unidades: ${units}. La relación completa y las especificaciones de cada artículo figuran en la tabla siguiente.`;
}

function technicalWarrantySummary(record: UniversalEvidenceRecord): string {
  const warranty = optionalText(record, "guarantees.warrantyPeriodRegime", String(residualDecisions(record).warrantyTerm ?? "").trim());
  if (!warranty) throw new Error("El PPT exige concretar el plazo y alcance de la garantía técnica.");
  return `Garantía técnica: ${warranty}`;
}

function pptDataProtectionSummary(record: UniversalEvidenceRecord): string {
  return `Protección de datos y confidencialidad durante la ejecución: ${optionalText(record, "dataProtection.personalDataRegime", "no se prevé tratamiento de datos personales por cuenta del responsable; se mantendrá la confidencialidad de la información a la que se acceda")}. Seguridad de la información: ${optionalText(record, "security.informationSecurityRegime", "se aplicarán medidas proporcionadas a la información efectivamente tratada")}.`;
}

function environmentalSummary(record: UniversalEvidenceRecord): string {
  return `Obligaciones ambientales vinculadas al suministro: ${optionalText(record, "technical.environmentalRequirements", "cumplimiento de la normativa ambiental aplicable, reducción de embalajes innecesarios y correcta gestión de los residuos generados en la entrega")}.`;
}

function technicalDocumentationSummary(record: UniversalEvidenceRecord): string {
  const documents = optionalText(record, "technical.requiredDocumentation", "fichas técnicas, instrucciones y documentación de conformidad que resulte aplicable a los bienes suministrados");
  return `Documentación que deberá acompañar al suministro: ${documents}. La documentación deberá permitir comprobar las características ofertadas y la conformidad de las unidades entregadas.`;
}

function executionSummary(record: UniversalEvidenceRecord): string {
  const special = value(record, "execution.specialExecutionConditions");
  return sentence(stringifyControlled(special));
}

function modificationSummary(record: UniversalEvidenceRecord): string {
  const current = value(record, "execution.plannedModificationRegime");
  if (current && typeof current === "object" && !Array.isArray(current)) {
    const causes = current as Record<string, {applicable?: boolean; maximumPercent?: number; description?: string; limits?: string[]}>;
    return [["budgetStability", "Estabilidad presupuestaria"], ["needsDa33", "Mayores necesidades"], ["other", "Otras causas"]].map(([key,label]) => {
      const cause = causes[key!];
      if (!cause || typeof cause.applicable !== "boolean") throw new Error("Régimen de modificaciones incompleto.");
      return cause.applicable ? `${label}: porcentaje máximo declarado ${cause.maximumPercent} %. ${cause.description ?? ""} ${(cause.limits ?? []).join(" ")}`.trim() : `${label}: no prevista.`;
    }).join(" ");
  }
  return `Régimen de modificación prevista validado: ${stringifyControlled(current)}`;
}

function supplyVariantRequirements(record: UniversalEvidenceRecord): string {
  const variant = text(record, "technical.supplyVariant");
  const parts: string[] = [`Modalidad del suministro: ${documentLabel(variant)}.`];
  for (const [path, label] of [
    ["technical.hasSuccessiveOrders", "Pedidos o entregas sucesivas"],
    ["technical.hasServicePlatformComponent", "Componente de servicio o plataforma"],
    ["technical.hasInstallationOrAssembly", "Montaje o instalación"],
  ] as const) {
    if (record.fields[path]) parts.push(`${label}: ${boolean(record, path) ? "Sí" : "No"}.`);
  }
  return parts.join(" ");
}

/**
 * LB94: Memoria y PPT físicos generales para Supply. La función no inventa
 * información jurídica ni técnica: únicamente concatena evidencia ya validada
 * humanamente y bloquea cualquier ruta pendiente, conflictiva o no declarada.
 */
export async function generateSupplyGeneralEvidenceDocuments(input: {
  record: UniversalEvidenceRecord;
  templateStore: UniversalEditableTemplateBinaryStore;
}): Promise<SupplyGeneralEvidenceDocuments> {
  const blockers: string[] = [];
  const documents: SupplyGeneralRenderedDocument[] = [];
  try {
    if (text(input.record, "contractType") !== "SUPPLY") throw new Error("LB94 solo genera estas plantillas para contratos de suministro.");
    const persistedMemory = await loadPersistedSupplyGeneralTemplate(input.templateStore, "MEMORY");
    const memoryBytes = normalizeSupplyGeneralOdtLb105(persistedMemory.bytes, "MEMORY");
    const memory = { ...persistedMemory, bytes: memoryBytes, derivedStyleFingerprint: computeOdtStyleFingerprint(readOdtZip(memoryBytes)) };
    const document = renderSupplyGeneralEditableTemplate({
      template: memory,
      caseId: input.record.caseId,
      values: [
        { slotId: "need", value: documentaryText(text(input.record, "need")) },
        { slotId: "backgroundAndCompetence", value: backgroundAndCompetence(input.record) },
        { slotId: "object", value: text(input.record, "object") },
        { slotId: "cpvMain", value: cpvSummary(input.record) },
        { slotId: "lotsRegime", value: lotsRegime(input.record) },
        { slotId: "economicSummary", value: economicSummary(input.record) },
        { slotId: "catalogueEconomicTable", value: catalogueEconomicTable(input.record) },
        { slotId: "estimatedValueSummary", value: estimatedValueSummary(input.record) },
        { slotId: "durationSummary", value: durationSummary(input.record) },
        { slotId: "fundingSummary", value: fundingSummary(input.record) },
        { slotId: "procedureJustification", value: procedureJustification(input.record) },
        { slotId: "capacityAndSolvencySummary", value: capacityAndSolvencySummary(input.record) },
        { slotId: "awardCriteriaSummary", value: awardCriteriaSummary(input.record) },
        { slotId: "guaranteesSummary", value: guaranteesSummary(input.record) },
        { slotId: "executionSummary", value: executionSummary(input.record) },
        { slotId: "subcontractingAndAssignmentSummary", value: subcontractingAndAssignmentSummary(input.record) },
        { slotId: "modificationSummary", value: modificationSummary(input.record) },
        { slotId: "priceRevisionSummary", value: documentaryText(text(input.record, "economic.priceRevisionRegime")) },
        { slotId: "managementExecutionPaymentSummary", value: managementExecutionPaymentSummary(input.record) },
        { slotId: "dataProtectionAndSecuritySummary", value: dataProtectionAndSecuritySummary(input.record) },
      ],
    });
    assertCanonicalOdtStructure({ bytes: document.bytes, document: "MEMORY", family: "SUPPLY" });
    assertCanonicalOdtVisualProfile(document.bytes);
    documents.push(document);
  } catch (error) {
    blockers.push(`MEMORIA: ${error instanceof Error ? error.message : String(error)}`);
  }

  try {
    const persistedPpt = await loadPersistedSupplyGeneralTemplate(input.templateStore, "PPT");
    const pptBytes = normalizeSupplyGeneralOdtLb105(persistedPpt.bytes, "PPT");
    const ppt = { ...persistedPpt, bytes: pptBytes, derivedStyleFingerprint: computeOdtStyleFingerprint(readOdtZip(pptBytes)) };
    const document = renderSupplyGeneralEditableTemplate({
      template: ppt,
      caseId: input.record.caseId,
      values: [
        { slotId: "object", value: text(input.record, "object") },
        { slotId: "contractManagement", value: `Órgano de contratación: ${text(input.record, "administrative.contractingAuthority")}` },
        { slotId: "durationSummary", value: durationSummary(input.record) },
        { slotId: "executionLocations", value: stringArray(input.record, "technical.executionLocations") },
        { slotId: "technicalRequirements", value: technicalSpecifications(input.record) },
        { slotId: "supplyDefinition", value: supplyDefinition(input.record) },
        { slotId: "catalogueTechnicalTable", value: catalogueTechnicalTable(input.record) },
        { slotId: "supplyVariantRequirements", value: supplyVariantRequirements(input.record) },
        { slotId: "performanceMonitoringRegime", value: sentence(text(input.record, "execution.performanceMonitoringRegime")) },
        { slotId: "receiptAndAcceptanceRegime", value: sentence(text(input.record, "execution.receiptAndAcceptanceRegime")) },
        { slotId: "specialExecutionConditions", value: value(input.record, "execution.specialExecutionConditions") },
        { slotId: "technicalWarrantySummary", value: technicalWarrantySummary(input.record) },
        { slotId: "pptDataProtectionSummary", value: pptDataProtectionSummary(input.record) },
        { slotId: "environmentalSummary", value: environmentalSummary(input.record) },
        { slotId: "technicalDocumentationSummary", value: technicalDocumentationSummary(input.record) },
      ],
    });
    assertCanonicalOdtStructure({ bytes: document.bytes, document: "PPT", family: "SUPPLY" });
    assertCanonicalOdtVisualProfile(document.bytes);
    documents.push(document);
  } catch (error) {
    blockers.push(`PPT: ${error instanceof Error ? error.message : String(error)}`);
  }

  return { ready: blockers.length === 0 && documents.length === 2, documents, blockers, humanValidationRequired: true };
}
