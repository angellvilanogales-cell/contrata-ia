import { EU_MANAGEMENT_LABELS, isEuManagementMode } from "../lb96/ServiceAsaEuFunding";
import { hasSpecificFundingReference } from "../lb96/ServiceAsaEuBranding";
import { supplyEqualPayDecision, equalPayDecisionIsValidated } from "../lb105/EqualPayLegalOverlay";
import { SUPPLY_EDITORIAL_REVIEW_FIELDS, supplyEditorialFact } from "./SupplyEditorialReviewFacts";
import { supplyDataProcessingClauses } from "../lb95/SupplyAsaDataProcessing";
import { supplyAbnormality, supplyTieBreak } from "../lb95/SupplyAsaAnnexRemaining";
import { isYes, isNotApplicable, supplyVariantLines, hasSupplyUnitPriceRegime } from "../lb95/SupplyAsaConditionalFields";
import { documentLabel, normalizeSupplyDocumentaryText } from "./SupplyDocumentaryText";
export { normalizeSupplyDocumentaryText } from "./SupplyDocumentaryText";
import { sumSupplyCatalogueCents } from "../lb108/SupplyCatalogueBudget";
import { needsSupplyMarketEvidence, supplyMarketNarrative, validatedSupplyMarketStudyNames, SUPPLY_MARKET_PENDING, SUPPLY_MARKET_PARTIAL } from "../lb108/SupplyMarketEvidence";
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
import { prepareSupplyEditorialLayout } from "./SupplyEditorialLayout";
import type { CanonicalOverlay } from "../../../domain/documentModel/CanonicalMemoryPptStructure";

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
  return new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR", useGrouping: "always" }).format(cents / 100);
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

const documentaryText = normalizeSupplyDocumentaryText;

function optionalValue(record: UniversalEvidenceRecord, path: string): unknown {
  if (!record.fields[path]) return null;
  return value(record, path);
}

function optionalText(record: UniversalEvidenceRecord, path: string, fallback: string): string {
  const current = optionalValue(record, path);
  return typeof current === "string" && current.trim() ? documentaryText(current.trim()) : fallback;
}

/** Texto adicional únicamente cuando existe una decisión expresamente validada. */
function observed(record: UniversalEvidenceRecord, path: string): unknown {
  const field = record.fields[path];
  return field?.status === "HUMAN_VALIDATED" && field.humanValidated ? field.value : null;
}
function observedText(record: UniversalEvidenceRecord, path: string): string {
  const current = observed(record, path);
  return typeof current === "string" && current.trim() ? sentence(current) : "";
}
function paragraphs(...parts: readonly (string | null | false | undefined)[]): string {
  return parts.filter((x): x is string => typeof x === "string" && Boolean(x.trim())).map(sentence).join("\n\n");
}
function needsBased(record: UniversalEvidenceRecord): boolean {
  return observed(record, "economic.needsBasedContractDa33") === true;
}
function affirmative(value: unknown): boolean {
  return value === true || (typeof value === "string" && /^(?:sí|si|yes)$/i.test(value.trim()));
}
function labelled(record: UniversalEvidenceRecord, path: string, label: string): string {
  const t = observedText(record, path); return t ? `${label}: ${t}` : "";
}
function needSummary(record: UniversalEvidenceRecord): string {
  return paragraphs(
    text(record, "need"),
    "Conforme a los artículos 28 y 116.1 de la LCSP, la necesidad y la idoneidad han de quedar motivadas antes de iniciar la licitación. El alcance del suministro se concreta mediante las referencias, las características y las cantidades que se relacionan en el catálogo, y debe corresponder al resultado que se pretende obtener.",
    needsBased(record) ? "La determinación de cantidades estimadas permite adaptar los pedidos al consumo efectivo, sin comprometer gasto por unidades innecesarias. El límite presupuestario y el régimen de modificación constituyen controles independientes de la previsión de consumo." : "Las cantidades definidas y las características mínimas del catálogo delimitan la prestación; su comprobación permite apreciar si los bienes sirven efectivamente a la finalidad indicada. Las unidades y condiciones no se amplían por el mero hecho de figurar en esta memoria."
  );
}
function sectoralText(record:UniversalEvidenceRecord):string{
  const sector=residualDecisions(record).sectoralRegime;
  return typeof sector==="string"&&sector.trim()?isNotApplicable(sector)?"No se establece régimen jurídico sectorial específico por razón del objeto, sin perjuicio de las normas generales aplicables.":"Régimen jurídico específico por razón del objeto: "+sentence(sector):"";
}
function memoryObject(record: UniversalEvidenceRecord): string {
  return paragraphs(text(record,"object"),sectoralText(record),"La prestación se encuadra en la adquisición de bienes muebles en los términos del artículo 16 LCSP. Su alcance y condiciones técnicas se desarrollan en el PPT, sin modificar la delimitación del objeto ni las reglas de concurrencia del PCAP.");
}
function pptObject(record: UniversalEvidenceRecord): string {
  return paragraphs(text(record,"object"),observedText(record,"technical.technicalPurpose"),"El presente pliego concreta las características de los bienes, los requisitos mínimos por referencia, las condiciones de entrega y las comprobaciones necesarias para su recepción. La definición técnica se aplicará conjuntamente con el PCAP y con la oferta adjudicada, sin que una mera denominación comercial sustituya la acreditación de las prestaciones exigidas.");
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
  return paragraphs(sectoralText(record),...supplyVariantLines(residualDecisions(record)),...rows.flatMap(([path,label])=>{
    // La finalidad y las obligaciones ambientales se desarrollan en sus propios epígrafes; no se duplican aquí.
    if(path==="technical.technicalPurpose"||path==="technical.environmentalTechnicalRegime")return[];
    const current=observed(record,path);return current===null?[]:[`${label}: ${sentence(stringifyControlled(current))}`];
  }));
}

function lotsRegime(record: UniversalEvidenceRecord): string {
  const divided = boolean(record, "lots.divisionIntoLots");
  const residual = residualDecisions(record);
  const reserved = observed(record,"administrative.reservedContractDa4");
  const scope = reserved === true ? `Reserva del contrato: ${String(residual.reservedScope ?? "debe identificarse en el expediente")}.` : reserved === false ? "No se ha establecido la reserva examinada conforme a la disposición adicional cuarta." : "";
  if (!divided) return paragraphs(
    "El artículo 99.3 LCSP exige valorar la realización independiente de las partes del contrato cuando su naturaleza lo permita. En este expediente la opción validada es el lote único.",
    `Motivación específica: ${text(record, "lots.noDivisionJustification")}`,
    "No resultan aplicables los límites de lotes ofertables o adjudicables ni las reglas de combinación de lotes. La motivación debe contrastarse con las circunstancias efectivas del suministro y con el principio de concurrencia, con carácter previo a la aprobación del expediente.", scope);
  const lots = value(record, "lots.lots");
  if (!Array.isArray(lots) || lots.length === 0) throw new Error("La división en lotes exige lots.lots validado antes de generar la Memoria.");
  const lines=lots.map((item,index)=>{
    if(typeof item==="string")return item;
    if(!item||typeof item!=="object")return `Lote ${index+1}`;
    const row=item as Record<string,unknown>;
    return [String(row.name??row.nombre??row.title??row.id??`Lote ${index+1}`),String(row.description??row.descripcion??row.scope??"")].filter(Boolean).join(": ");
  });
  return paragraphs("De conformidad con el artículo 99 LCSP se prevé la realización independiente de las prestaciones siguientes.",...lines,
    "Para determinar los umbrales y el procedimiento se considera el valor estimado conjunto de las prestaciones, sin perjuicio de las reglas legales específicas aplicables a los lotes.",
    residual.maxOfferableLots ? `Lotes ofertables: ${residual.maxOfferableLots}. Lotes adjudicables: ${residual.maxAwardableLots ?? "según PCAP"}.` : "", scope);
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
  if (reason.includes(SUPPLY_MARKET_PENDING) || reason.includes(SUPPLY_MARKET_PARTIAL) || (generic && !references.length && !studies.length)) {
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
  ].filter(Boolean).join("\n\n");
}

function economicSummary(record: UniversalEvidenceRecord): string {
  const base = number(record, "baseTenderBudgetCents");
  const vat = number(record, "economic.initialVatAmountCents");
  const total = number(record, "economic.initialPblVatIncludedCents");
  const price = text(record, "economic.priceDeterminationRegime");
  const costs = optionalValue(record, "economic.pblCostBreakdown") as readonly { concept: string; amountExVatCents: number }[] | null;
  const rows=supplyCatalogue(record);
  const unitary=hasSupplyUnitPriceRegime(record),binding=residualDecisions(record).unitRateCapBinding;
  const unitPolicy=!unitary?"":isYes(binding)
    ?"Se ha validado que los importes unitarios del catálogo son topes máximos vinculantes para cada artículo, además del límite total del presupuesto. Esta regla se traslada al PCAP (Anexo I y Anexo V)."
    :typeof binding==="string"&&/^no$/iu.test(binding.trim())
      ?"Se ha validado que los importes unitarios del catálogo son referencias económicas para calcular el presupuesto y no topes individuales de admisibilidad. Se mantiene el límite total del presupuesto y las demás reglas del PCAP."
      :"Debe concretarse en el PCAP si los importes de referencia del catálogo constituyen topes vinculantes; no se presume ese carácter.";
  return paragraphs(
    `De acuerdo con el artículo 100 LCSP, el presupuesto base de licitación constituye el límite de gasto previsto para el contrato. El importe total asciende a ${euro(total)}, desglosado en ${euro(base)} de base imponible y ${euro(vat)} de IVA. El valor estimado, que cumple una función diferente, se calcula en el epígrafe siguiente sin incluir el impuesto.`,
    costs?.length ? `Desglose de costes sin IVA: ${costs.map(cost => `${cost.concept.toLocaleLowerCase("es-ES")}, ${euro(cost.amountExVatCents)}`).join("; ")}.` : "La documentación económica que integra el expediente deberá permitir comprobar la composición del presupuesto y su adecuación a los costes del suministro.",
    `Sistema de determinación del precio (artículo 102 LCSP): ${sentence(price)} La tabla económica identifica ${rows.length} ${rows.length===1?"referencia":"referencias"}, sus unidades de medida, cantidades e importes sin IVA.`,
    needsBased(record) ? "Las cantidades sirven para estimar el presupuesto y comparar las ofertas; no constituyen una obligación de consumo íntegro. El importe que se devengue se determinará por las unidades efectivamente solicitadas, entregadas y recibidas de conformidad, según los precios unitarios adjudicados, y dentro del límite vigente." : "La valoración de las unidades comprendidas en el suministro permite justificar la cuantía global y verificar su concordancia con el catálogo.",
    unitPolicy,
    unitary?"El importe de comparación de las ofertas se calcula multiplicando cada precio unitario ofrecido por la cantidad de la referencia prevista para el periodo inicial completo y sumando las líneas del Anexo V. No se recalculan las ofertas sobre una sola anualidad. "+(needsBased(record)?"El importe de comparación no sustituye el presupuesto máximo de consumo por necesidades. ":"")+"La comprobación de cantidades y topes es distinta del trámite de justificación de ofertas anormalmente bajas.":"",
    valuationBasis(record),
    "Se relacionan a continuación las unidades y precios empleados en el cálculo. La estimación económica deberá contrastarse con las condiciones de entrega, la duración y las prestaciones efectivamente incluidas."
  );
}

function durationSummary(record: UniversalEvidenceRecord): string {
  const initial = number(record, "durationMonths");
  const extensions = number(record, "extensionMonths");
  const months = (value: number) => `${value} ${value === 1 ? "mes" : "meses"}`;
  const term = `La duración inicial del contrato es de ${months(initial)}. Su fijación debe ser coherente con la necesidad, la planificación de las entregas y el artículo 29 LCSP.`;
  const partial=String(residualDecisions(record).partialDeadlines??"").trim();
  const deadlines=partial&&!/^no procede[.]?$/i.test(partial)?`Plazos parciales: ${partial}`:"";
  if (!extensions) return paragraphs(term,"No se prevén prórrogas. Las entregas, recepciones y obligaciones de garantía se rigen por los plazos declarados en los pliegos.",deadlines);
  const structure = text(record, "execution.extensionStructure");
  const notice = number(record, "execution.extensionNoticeMonths");
  return paragraphs(term,`Se prevén prórrogas con una duración máxima conjunta de ${months(extensions)}. ${sentence(structure)}${notice ? ` El preaviso se realizará con ${months(notice)} de antelación.` : ""} Su aplicación requiere el acuerdo correspondiente dentro de los límites legales y contractuales; no se presume la prórroga tácita.`,deadlines);
}

function fundingSummary(record: UniversalEvidenceRecord): string {
  const rawFunding=text(record,"economic.fundingSource");
  const funding = documentLabel(rawFunding).toLocaleLowerCase("es-ES");
  const annualities = value(record, "economic.annualityBudgetRows") as readonly {year:number;amountCents:number;vatIncluded:boolean;budgetApplication:string;}[];
  const allocations = annualities.map(row=>`Ejercicio ${row.year}: ${euro(row.amountCents)}${row.vatIncluded ? ", IVA incluido" : ", sin IVA"}, con cargo a la aplicación presupuestaria ${row.budgetApplication}.`);
  const residual=residualDecisions(record),spending=String(residual.spendingMode??"").trim();
  const fund=typeof residual.euFundName==="string"&&residual.euFundName.trim()?residual.euFundName.trim():undefined;
  const mode=isEuManagementMode(residual.euManagementMode)?residual.euManagementMode:undefined;
  const percent=Number(String(residual.euCofinancingPercent??"").replace(",", "."));
  return paragraphs(`El contrato se financia con ${funding}. La imputación por ejercicios se establece de acuerdo con las anualidades declaradas en el expediente.`,...allocations,
    spending?`Tramitación del gasto: ${spending}.`:"",
    "El artículo 116.3 LCSP exige incorporar la existencia de crédito o el documento equivalente y, cuando corresponda, la fiscalización previa. La relación de aplicaciones e importes no acredita por sí sola el crédito disponible ni su aprobación.",
    ...(rawFunding==="EU_FUNDS"?[
      `Fondo y programa declarado: ${fund??"pendiente de acreditar"}.`,
      `Régimen de gestión: ${mode?EU_MANAGEMENT_LABELS[mode]:"pendiente de acreditar (no se presume la gestión compartida)"}.`,
      `Referencia de financiación: ${hasSpecificFundingReference(residual.euOperationReference)?residual.euOperationReference:"pendiente de acreditar"}.`,
      percent>0&&percent<=100?`Cofinanciación declarada: ${new Intl.NumberFormat("es-ES",{maximumFractionDigits:4}).format(percent)} %.`:"Porcentaje de cofinanciación pendiente de acreditar.",
      "Las obligaciones concretas de financiación y su verificación deben acreditarse en el expediente; no se extienden por analogía obligaciones de programas distintos."
    ]:[]));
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
    const name = documentaryText(String(row.nombre ?? row.name ?? `Criterio ${index + 1}`));
    const weight = Number(row.ponderacion ?? row.weight);
    const automatic = row.evaluableMedianteFormula ?? row.evaluation === "FORMULA";
    const method = typeof row.formulaOrMethod === "string" && row.formulaOrMethod.trim() ? ` ${sentence(row.formulaOrMethod)}` : "";
    const reason = typeof row.objectLinkReason === "string" && row.objectLinkReason.trim() ? ` Vinculación con el objeto: ${sentence(row.objectLinkReason)}` : "";
    return `${index + 1}. ${name}: ${Number.isFinite(weight) ? `${weight} puntos` : "ponderación definida"}; ${automatic ? "valoración automática mediante fórmula" : "valoración técnica conforme al método definido"}.${method}${reason}`;
  }).join("\n\n");
  return paragraphs("La selección de la oferta se ajustará a los criterios y ponderaciones definidos en este expediente, conforme a los artículos 145 y 146 LCSP. La comparación debe ser objetiva, reproducible y vinculada al objeto, sin que la exigencia de requisitos mínimos técnicos se convierta por sí sola en una mejora puntuable.",formatted,...(isYes(residualDecisions(record).allowVariants)?["Variantes admitidas conforme al artículo 142 LCSP. Las alternativas autorizadas deben constar expresamente en el anuncio de licitación.",...supplyVariantLines(residualDecisions(record))]:["No se admiten variantes a la prestación definida."]),motivation?sentence(motivation.trim()):"",supplyAbnormality(record)?("Ofertas anormalmente bajas: "+supplyAbnormality(record)):"", "Desempate: "+supplyTieBreak(record),"Las fórmulas, el método de acreditación y las reglas complementarias se materializan en el PCAP. Para validar su funcionamiento debe comprobarse que las puntuaciones suman cien, que las ofertas comparables producen resultados reproducibles y que se tratan los casos límite.");
}

function backgroundAndCompetence(record: UniversalEvidenceRecord): string {
  const authority = text(record, "administrative.contractingAuthority");
  const promoter=supplyEditorialFact(record,"administrative.promotingUnit");
  const competence=supplyEditorialFact(record,"administrative.competenceBasis");
  return paragraphs("La presente memoria se redacta para motivar la preparación de un contrato de suministro y dejar constancia de las decisiones que determinan su necesidad, objeto, economía, procedimiento y condiciones de ejecución, de acuerdo con los artículos 28 y 116 LCSP.",
    promoter?`Unidad promotora: ${sentence(promoter)}`:SUPPLY_EDITORIAL_REVIEW_FIELDS[0].unknownText,
    `Órgano de contratación identificado: ${authority}. ${competence?`Título competencial: ${sentence(competence)}`:SUPPLY_EDITORIAL_REVIEW_FIELDS[1].unknownText}`,
    "La memoria, el pliego de cláusulas administrativas particulares y el pliego de prescripciones técnicas deberán integrarse en el expediente con los informes y actuaciones preparatorias que correspondan, sin sustituir el acuerdo de aprobación del órgano competente.");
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
  return paragraphs(`El valor estimado del contrato asciende a ${euro(estimated)}, IVA excluido, conforme al artículo 101 LCSP. Es la magnitud que sirve para determinar los umbrales y el régimen de adjudicación, distinta del presupuesto base de licitación con IVA.`,breakdown?`Se integra por los siguientes conceptos, todos sin IVA: ${breakdown}.`:sentence(legacy),"El cálculo debe considerar la totalidad de la prestación, las prórrogas y opciones previstas y las modificaciones computables. No procede agregar importes que no formen parte del alcance temporal o económico declarado, ni duplicar componentes incluidos en el presupuesto.");
}

function procedureJustification(record: UniversalEvidenceRecord): string {
  const procedure = text(record, "procedure");
  const processing = optionalText(record, "processing.processingType", "ordinaria");
  const ve = euro(number(record, "economic.legalEstimatedValueCents"));
  const basis = procedure === "ABIERTO_SIMPLIFICADO_ABREVIADO"
    ? `Se propone el procedimiento abierto simplificado abreviado regulado en el artículo 159.6 LCSP. El valor estimado es de ${ve}, IVA excluido, inferior al umbral previsto para esta modalidad en contratos de suministro. Se han definido criterios evaluables mediante fórmulas; la concreta regulación del procedimiento deberá ajustarse a las especialidades de dicho precepto.`
    : `Se propone el procedimiento ${documentLabel(procedure)}. El valor estimado del suministro es de ${ve}, IVA excluido.`;
  const board=residualDecisions(record).procurementBoard;
  return paragraphs(basis,`La tramitación del procedimiento es ${processing.toLocaleLowerCase("es-ES").replace(/^tramitación\s+/, "")}. Esta decisión se distingue de la tramitación presupuestaria del gasto. No se aplica el importe con IVA como umbral procedimental.`,
    board!==undefined?`Mesa de contratación: ${affirmative(board)?"se prevé su constitución":"no se prevé su constitución, en el marco de las reglas que resulten aplicables al procedimiento"}.`:"",
    "La elección del procedimiento y la configuración de los criterios se motivan de forma conjunta. El PCAP determinará las condiciones de participación, presentación y valoración de las proposiciones conforme a la normativa aplicable.");
}

function capacityAndSolvencySummary(record: UniversalEvidenceRecord): string {
  const economic = optionalText(record, "criteria.economicSolvency", "No se exige acreditar solvencia económica por el régimen del procedimiento seleccionado.");
  const technical = optionalText(record, "criteria.technicalSolvency", "No se exige acreditar solvencia técnica por el régimen del procedimiento seleccionado.");
  const residual = residualDecisions(record);
  const authorization = affirmative(residual.professionalAuthorization)
    ? `Habilitación empresarial o profesional exigida: ${String(residual.professionalAuthorizationDetail ?? "debe concretarse")}.`
    : "No se exige una habilitación empresarial o profesional específica distinta de la capacidad general para contratar.";
  return paragraphs("Los artículos 65 y siguientes LCSP distinguen la aptitud para contratar, la ausencia de prohibiciones y, en su caso, la habilitación necesaria para ejecutar la actividad. No se debe confundir la habilitación sectorial con la acreditación de solvencia.",authorization,`Solvencia económica y financiera: ${economic}`,`Solvencia técnica o profesional: ${technical}`,"En los contratos de suministro no se exige clasificación empresarial (artículo 77 LCSP). La exención de acreditación de solvencia que corresponda al procedimiento no sustituye las restantes condiciones de aptitud.");
}

function guaranteesSummary(record: UniversalEvidenceRecord): string {
  const provisional = optionalValue(record, "guarantees.provisionalGuaranteeRequired") === true
    ? `Se exige garantía provisional: ${optionalText(record, "guarantees.provisionalGuaranteeJustification", "según la decisión motivada del expediente")}.`
    : "No se exige garantía provisional.";
  const definitive = optionalText(record, "guarantees.definitiveGuaranteeRegime", "No se exige garantía definitiva por el régimen del procedimiento seleccionado.");
  const warranty = optionalText(record, "guarantees.warrantyPeriodRegime", String(residualDecisions(record).warrantyTerm ?? "No se establece un plazo adicional distinto del legalmente aplicable."));
  const comp=observed(record,"guarantees.complementaryGuaranteePercent");
  return paragraphs(`Garantía provisional (artículo 106 LCSP). ${provisional}`,`Garantía definitiva. ${definitive}`,
    typeof comp==="number"?comp>0?`Garantía complementaria: ${comp} %. ${observedText(record,"guarantees.complementaryGuaranteeJustification")}`:"No se establece garantía complementaria.":"",
    `Plazo de garantía: ${warranty} El plazo de garantía se diferencia de las garantías económicas del procedimiento. Los derechos de comprobación, reparación o reposición de bienes defectuosos se aplicarán en los términos de los artículos 210 y 305 LCSP y de lo pactado en los pliegos.`);
}

function subcontractingAndAssignmentSummary(record: UniversalEvidenceRecord): string {
  return paragraphs(`Subcontratación (artículos 215 a 217 LCSP): ${text(record,"execution.subcontractingRegime")}`,
    labelled(record,"execution.subcontractingPriorOfferDisclosure","Información en la oferta"),labelled(record,"execution.subcontractingCommunicationRegime","Comunicación"),labelled(record,"execution.subcontractingCriticalTasks","Tareas de ejecución directa"),labelled(record,"execution.subcontractingPaymentControlRegime","Control de pagos"),
    "La intervención de subcontratistas no sustituye la responsabilidad contractual del adjudicatario frente a la Administración. Las restricciones, si existen, deben ajustarse a la naturaleza de las prestaciones y a las condiciones legales previamente motivadas.",
    `Cesión (artículo 214 LCSP): ${text(record,"execution.assignmentRegime")}`,labelled(record,"execution.assignmentRequirements","Requisitos de cesión"),"La cesión supone un cambio de la posición contractual y se tramitará conforme al régimen expresamente establecido en el PCAP; no se identifica con la subcontratación parcial.");
}

function managementExecutionPaymentSummary(record: UniversalEvidenceRecord): string {
  const manager=text(record,"administrative.contractManager");
  const functions=observedText(record,"execution.contractManagerFunctions");
  const receipt=text(record,"execution.receiptAndAcceptanceRegime");
  const invoice=observedText(record,"execution.invoiceSubmissionRegime");
  const payment=text(record,"execution.paymentRegime");
  return paragraphs(`De acuerdo con el artículo 62 LCSP, la supervisión de la prestación corresponde a la persona o unidad responsable del contrato. Responsable identificado: ${manager}. ${functions}`,
    `Seguimiento: ${text(record,"execution.performanceMonitoringRegime")}`,
    `Recepción y conformidad: ${receipt}`,isYes(residualDecisions(record).preparatoryAdvance)?sentence("Abonos a cuenta preparatorios: "+["advanceOperations","advanceProgramme","advanceValuation","advanceAmortization"].map(key=>String(residualDecisions(record)[key])).join("; ")):"No se prevén abonos a cuenta por operaciones preparatorias.",residualDecisions(record).conformityDays?`La aprobación de los documentos de conformidad deberá realizarse dentro de los ${residualDecisions(record).conformityDays} días naturales siguientes a la entrega efectiva (artículo 198.4 LCSP).`:"",invoice?`Facturación: ${invoice}`:"La facturación se vinculará a las prestaciones cuya conformidad se haya documentado. La Administración deberá facilitar los códigos de facturación que procedan.",
    `Régimen de pago: ${payment}`,"El artículo 198 LCSP vincula el abono al cumplimiento de la prestación y a la aprobación del documento de conformidad. La recepción, la conformidad, la factura y la orden de pago son actuaciones diferentes y han de conservar su trazabilidad para el control del gasto.");
}

function dataProtectionAndSecuritySummary(record: UniversalEvidenceRecord): string {
  return paragraphs(`Escenario de protección de datos: ${text(record,"dataProtection.processingScenario")}`,labelled(record,"dataProtection.personalDataRegime","Régimen aplicable"),labelled(record,"dataProtection.processorAgreementRegime","Encargo de tratamiento"),labelled(record,"dataProtection.serverLocationAndSubprocessingRegime","Servidores y subencargos"),labelled(record,"dataProtection.internationalTransferRegime","Transferencias internacionales"),
    `Seguridad de la información: ${text(record,"security.informationSecurityRegime")}`,labelled(record,"security.ensRegime","Esquema Nacional de Seguridad"),labelled(record,"security.incidentContinuityRegime","Incidentes y continuidad"),...supplyDataProcessingClauses(record,residualDecisions(record)),"Las obligaciones de tratamiento, acceso y seguridad deben responder al escenario efectivo del suministro, conforme al artículo 122.2 LCSP y a la normativa de protección de datos. No se presume la existencia de un encargo de tratamiento o de sistemas sujetos al ENS por la sola naturaleza del contrato.");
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
  const subtotal = sumSupplyCatalogueCents(rows);
  if (rows.length > 1 && subtotal === undefined) {
    throw new Error("Relación de artículos: compruebe las cantidades y los precios unitarios sin IVA. Cada importe debe poder expresarse en céntimos.");
  }
  const pbl = number(record, "baseTenderBudgetCents");
  if (subtotal !== undefined && subtotal !== pbl) {
    throw new Error(`Presupuesto y relación de artículos: las cantidades por los precios unitarios suman ${euro(subtotal)} sin IVA y el PBL validado es ${euro(pbl)} sin IVA. Revise la propuesta en el paso 2.`);
  }
  return {
    kind: "ODT_TABLE",
    name: "CI_Catalogo_Economico",
    headers: ["Referencia", "Artículo", "Cantidad", "Precio unitario sin IVA", "Importe sin IVA", "Lote"],
    rows: rows.map(row => {
      const total = row.quantity !== null && row.unitPriceCents !== null ? row.quantity * row.unitPriceCents : null;
      return [row.reference, row.description, row.quantity === null ? "—" : `${new Intl.NumberFormat("es-ES",{useGrouping:"always"}).format(row.quantity)} · ${row.unit}`, row.unitPriceCents === null ? "—" : euro(row.unitPriceCents), total === null ? "—" : euro(total), row.lot];
    }),
  };
}

function catalogueTechnicalTable(record: UniversalEvidenceRecord): SupplyGeneralTableValue {
  const rows = supplyCatalogue(record), commonVerification=observedText(record,"technical.verificationMethods");
  return {
    kind: "ODT_TABLE",
    name: "CI_Catalogo_Tecnico",
    headers: ["Ref. y artículo", "Cantidad", "Prescripciones técnicas mínimas", "Personalización, entrega y comprobación"],
    rows: rows.map(row => [
      `${row.reference} · ${row.description}`,
      row.quantity === null ? `— (${row.unit})` : `${new Intl.NumberFormat("es-ES",{useGrouping:"always"}).format(row.quantity)} · ${row.unit}`,
      [row.technicalDescription, row.material && `Material: ${row.material}`, row.dimensions && `Dimensiones/capacidad: ${row.dimensions}`, row.packaging && `Embalaje: ${row.packaging}`].filter(Boolean).join(". "),
      [row.personalization && `Personalización: ${row.personalization}`, row.delivery && `Entrega: ${row.delivery}`, row.verification?`Comprobación específica: ${row.verification}`:commonVerification?"Comprobación de esta referencia: aplicar el método común de verificación a las características de esta fila.":"Comprobación de esta referencia: aplicar el régimen de recepción y conformidad a las características de esta fila."].filter(Boolean).join(". "),
    ]),
  };
}

function supplyDefinition(record: UniversalEvidenceRecord): string {
  const residual = residualDecisions(record);
  const units = String(residual.totalUnits ?? "").trim();
  const specification = String(residual.objectSpecification ?? "").trim();
  if (!units || /según la relación|documentación técnica/i.test(units)) throw new Error("El PPT exige el número o relación concreta de unidades del suministro; no basta una remisión genérica.");
  if (!specification || specification === text(record, "object")) throw new Error("El PPT exige especificaciones materiales adicionales al mero objeto del contrato.");
  return paragraphs(`Definición material del suministro: ${documentaryText(specification)}`,`Número ${needsBased(record)?"estimado":"total"} de unidades: ${units}`,"La relación completa y las especificaciones de cada artículo figuran en la tabla técnica de este pliego. El cumplimiento de los mínimos se comprobará por referencia, sin sustituirlos por una denominación comercial o por una remisión genérica.");
}

function technicalWarrantySummary(record: UniversalEvidenceRecord): string {
  const warranty = optionalText(record, "guarantees.warrantyPeriodRegime", String(residualDecisions(record).warrantyTerm ?? "").trim());
  if (!warranty) throw new Error("El PPT exige concretar el plazo y alcance de la garantía técnica.");
  return paragraphs(`Garantía técnica: ${warranty}`,"Durante el período de garantía, las incidencias imputables a vicios o defectos del suministro deberán quedar registradas de forma que se identifiquen la referencia, la entrega y el defecto observado. En los términos del artículo 305 LCSP, la Administración podrá exigir la reposición o reparación de los bienes defectuosos cuando proceda.","No se entenderán incluidos servicios adicionales de mantenimiento, asistencia ni ampliaciones de garantía no previstos en las condiciones técnicas o en la oferta adjudicada.");
}

function pptDataProtectionSummary(record: UniversalEvidenceRecord): string {
  const scenario=text(record,"dataProtection.processingScenario");
  return paragraphs(scenario,labelled(record,"dataProtection.personalDataRegime","Confidencialidad y protección de datos"),`Seguridad de la información: ${text(record,"security.informationSecurityRegime")}`,labelled(record,"security.ensRegime","Aplicación del ENS"),labelled(record,"security.incidentContinuityRegime","Incidencias"),...supplyDataProcessingClauses(record,residualDecisions(record)),"La empresa solo utilizará la información necesaria para ejecutar las prestaciones en los términos pactados. Cualquier cambio en el escenario de acceso o tratamiento requiere una valoración específica previa, sin que este pliego técnico sustituya las cláusulas jurídicas del PCAP.");
}

function environmentalSummary(record: UniversalEvidenceRecord): string {
  const environmental=observedText(record,"technical.environmentalTechnicalRegime")||observedText(record,"technical.environmentalRequirements");
  return paragraphs(environmental?`Prescripciones ambientales: ${environmental}`:"Se observará la normativa ambiental aplicable a los bienes y a las operaciones efectivamente comprendidas en el suministro.",
    "La comprobación de obligaciones ambientales se realizará conforme a los requisitos técnicos y condiciones especiales fijados para este suministro. El objeto de la comprobación será la prestación efectiva; no se imponen certificados o estándares no previstos expresamente.",
    labelled(record,"execution.specialExecutionConditionsVerification","Evidencias de cumplimiento"));
}

function technicalDocumentationSummary(record: UniversalEvidenceRecord): string {
  const documents=observedText(record,"technical.requiredDocumentation");
  const annexes=observedText(record,"technical.technicalAnnexes");
  return paragraphs("El catálogo técnico incluido en este pliego relaciona las referencias del suministro con sus cantidades y prescripciones mínimas. Constituye la base para la comprobación material y documental de los bienes, junto con la oferta adjudicada.",
    documents?`Documentación técnica exigida: ${documents}`:"La identificación de las referencias y las fichas o documentos de conformidad que resulten exigibles servirán para comprobar las características expresamente requeridas en este pliego.",
    annexes?`Anexos técnicos adicionales: ${annexes}`:"Antes de la aprobación deberá comprobarse si se precisan anexos técnicos adicionales a la relación de artículos, su denominación y su versión. No se presumen anexos no incorporados al expediente.","Las instrucciones de entrega, comprobaciones y documentos de conformidad se aplican sin modificar las reglas administrativas de presentación y adjudicación del PCAP.");
}

function executionSummary(record: UniversalEvidenceRecord): string {
  const special = value(record, "execution.specialExecutionConditions");
  const equalPay=supplyEqualPayDecision(record);
  return paragraphs("Conforme al artículo 202 LCSP, las condiciones especiales de ejecución deben estar vinculadas con el objeto, ser verificables y diferenciarse de las condiciones de aptitud y de los criterios de adjudicación.",sentence(stringifyControlled(special)),isYes(residualDecisions(record).personalDataTreatment)?"Obligación contractual esencial: someterse a la normativa nacional y de la Unión Europea de protección de datos, tratar únicamente para la finalidad autorizada, observar las instrucciones documentadas del responsable y comunicar los cambios de servidores o subencargos cuando proceda (arts. 122.2 y 202.1 LCSP).":"",labelled(record,"execution.specialExecutionConditionsJustification","Vinculación y justificación"),labelled(record,"execution.specialExecutionConditionsVerification","Comprobación"),labelled(record,"execution.specialExecutionConditionsConsequences","Consecuencias del incumplimiento"),...(["otherExecutionConditions","essentialConditions","seriousConditions"] as const).map((key,i)=>{const v=residualDecisions(record)[key];return typeof v==="string"&&!/^No procede/i.test(v)?["Otras condiciones","Obligaciones esenciales","Infracciones graves"][i]+": "+v:"";}),observed(record,"execution.specialExecutionConditionsApplyToSubcontractors")===true?"Las condiciones especiales son también exigibles a los subcontratistas que participen en la ejecución.":"", "La obligación, su verificación y las consecuencias establecidas en el PCAP deberán corresponder a la misma conducta, evitando duplicidades sancionadoras.", "Con independencia de las condiciones especiales de ejecución, el art. 201 LCSP, tras la reforma del Real Decreto-ley 39/2026, exige establecer previsiones que garanticen el cumplimiento de las obligaciones aplicables de igualdad y transparencia retributiva en la ejecución por contratista y subcontratistas, junto con penalidades proporcionadas y sin duplicidad por un mismo hecho. El Anexo I, apartado 10, del PCAP diferencia este régimen.",equalPayDecisionIsValidated(equalPay)?"Motivación de la graduación en este expediente: "+equalPay.graduation+" Forma de comprobar las obligaciones: "+equalPay.verification:"");
}

function modificationSummary(record: UniversalEvidenceRecord): string {
  const current = value(record, "execution.plannedModificationRegime");
  if (current && typeof current === "object" && !Array.isArray(current)) {
    const causes = current as Record<string, {applicable?: boolean; maximumPercent?: number; description?: string; limits?: string[]}>;
    const lines = [["budgetStability", "Estabilidad presupuestaria"], ["needsDa33", "Mayores necesidades"], ["other", "Otras causas"]].map(([key,label]) => {
      const cause = causes[key!];
      if (!cause || typeof cause.applicable !== "boolean") throw new Error("Régimen de modificaciones incompleto.");
      return cause.applicable ? `${label}: porcentaje máximo declarado ${cause.maximumPercent} %. ${cause.description ?? ""} ${(cause.limits ?? []).join(" ")}`.trim() : `${label}: no prevista.`;
    });
    return paragraphs("El artículo 204 LCSP permite las modificaciones previstas cuando se definen de manera clara, precisa y verificable. Los porcentajes máximos y las causas se distinguen de las variaciones de unidades que legalmente no constituyan modificación.",...lines,
      labelled(record,"execution.plannedModificationProcedure","Tramitación"),labelled(record,"execution.plannedModificationValueEstimatedTreatment","Cálculo económico"),
      needsBased(record)?"En el suministro por necesidades, la disposición adicional 33.ª obliga a tramitar la modificación correspondiente antes de agotarse el presupuesto máximo inicial cuando se acrediten necesidades reales superiores, dentro de los límites de la previsión y de la financiación.":"", "La aplicación de una causa prevista exige el acuerdo del órgano competente conforme a la LCSP; no supone autorización automática para aumentar el gasto ni introducir precios unitarios nuevos.");
  }
  return paragraphs("La modificación prevista se configura conforme al artículo 204 LCSP.",stringifyControlled(current));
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

function conclusionSummary(record:UniversalEvidenceRecord):string {
  return paragraphs(`A la vista de la necesidad expuesta, se propone la tramitación del expediente relativo a: ${text(record,"object")}`,
    `La propuesta comprende una duración inicial de ${number(record,"durationMonths")} meses, un presupuesto base de licitación de ${euro(number(record,"economic.initialPblVatIncludedCents"))}, IVA incluido, y un valor estimado de ${euro(number(record,"economic.legalEstimatedValueCents"))}, IVA excluido. El procedimiento identificado es ${documentLabel(text(record,"procedure")).toLocaleLowerCase("es-ES")}.`,
    "Se propone someter la memoria, el PCAP y el PPT a los controles técnicos, jurídicos y económicos que correspondan, incluida la acreditación de competencia y crédito. La aprobación del expediente y de los pliegos se reserva al órgano competente; la elaboración del borrador no sustituye dicha actuación.");
}
function meansSummary(record:UniversalEvidenceRecord):string {
  const variant=text(record,"technical.supplyVariant");
  return paragraphs("La empresa adjudicataria organizará los medios personales y materiales adecuados para preparar y entregar los bienes incluidos en su oferta, respetando las especificaciones, los plazos y las condiciones de entrega establecidos.",
    needsBased(record)?"La organización de los medios se adaptará a los pedidos cursados durante la vigencia, preservando la identificación por referencia y el control de las unidades efectivamente entregadas.":"La organización deberá permitir que las unidades comprendidas en el suministro lleguen en condiciones de recepción y puedan comprobarse conforme a los requisitos aquí establecidos.",
    variant==="FURNITURE_INSTALLATION"?"Cuando el alcance validado incluye el montaje o la instalación, se organizarán los medios necesarios para esa prestación en las condiciones y emplazamientos concretados en el catálogo técnico.":"",
    labelled(record,"technical.specialRequirements","Prescripciones especiales"),
    "No se establecen por esta vía exigencias de plantilla mínima, titulaciones, instalaciones comerciales o adscripción de medios distintos de los expresamente previstos en el expediente. Los medios se dispondrán bajo la responsabilidad de la contratista.");
}
function needsMemory(record:UniversalEvidenceRecord):string {
  return paragraphs("La modalidad validada corresponde a un suministro en función de necesidades, previsto en la disposición adicional 33.ª LCSP. Los precios unitarios permiten establecer el presupuesto máximo sin determinar con exactitud el consumo al formalizar el contrato.",
    `El límite inicial de gasto es ${euro(number(record,"economic.initialPblVatIncludedCents"))}, IVA incluido. Las cantidades utilizadas para su cálculo son estimativas y no obligan a agotar el crédito ni a adquirir una cantidad mínima.`,
    "Si durante la vigencia las necesidades reales fueran superiores a las estimadas, la modificación que proceda deberá tramitarse antes del agotamiento del presupuesto inicial y en los límites definidos en el epígrafe 15. Los precios unitarios adjudicados y las referencias contratadas delimitan las prestaciones.");
}
function needsCatalogue(record:UniversalEvidenceRecord):string {
  return paragraphs(`La relación técnica precedente contiene ${supplyCatalogue(record).length} referencias y sus unidades de medida. Las cantidades previstas para el periodo inicial completo tienen carácter estimativo; no se reducen por anualidades para presentar la proposición económica del Anexo V.`,
    "Cada pedido se identificará por referencias y cantidades. Las unidades realmente entregadas se comprobarán con las especificaciones técnicas de la referencia correspondiente y con la oferta adjudicada. No se garantiza el consumo íntegro de las cantidades estimadas.");
}
function needsRejectedGoods(record:UniversalEvidenceRecord):string {
  return paragraphs("La comprobación de cada pedido permite identificar separadamente bienes conformes, unidades no suministradas y bienes no conformes. Las incidencias deberán vincularse a la referencia y entrega afectadas, y se conservará la constancia de la subsanación o reposición que corresponda.",
    "El plazo y el procedimiento de corrección de los defectos se aplicarán tal como se han establecido en el epígrafe 7. El pago de las unidades no conformes quedará sujeto al régimen de recepción y abono fijado en el PCAP.");
}
function overlaysFor(record:UniversalEvidenceRecord):readonly CanonicalOverlay[] {
  return needsBased(record)?["SUCCESSIVE_NEEDS_CATALOGUE"]:[];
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
    const overlays=overlaysFor(input.record);
    const memoryBytes = prepareSupplyEditorialLayout(normalizeSupplyGeneralOdtLb105(persistedMemory.bytes, "MEMORY"),"MEMORY",overlays);
    const memory = { ...persistedMemory, bytes: memoryBytes, derivedStyleFingerprint: computeOdtStyleFingerprint(readOdtZip(memoryBytes)) };
    const document = renderSupplyGeneralEditableTemplate({
      template: memory,
      caseId: input.record.caseId,
      values: [
        { slotId: "need", value: needSummary(input.record) },
        { slotId: "backgroundAndCompetence", value: backgroundAndCompetence(input.record) },
        { slotId: "object", value: memoryObject(input.record) },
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
        { slotId: "priceRevisionSummary", value: paragraphs(text(input.record, "economic.priceRevisionRegime"),"El régimen se determina conforme a los artículos 103 a 105 LCSP. No debe confundirse la revisión del precio con la modificación del contrato, ni aplicarse índices o fórmulas distintos de los expresamente aprobados.") },
        { slotId: "managementExecutionPaymentSummary", value: managementExecutionPaymentSummary(input.record) },
        { slotId: "dataProtectionAndSecuritySummary", value: dataProtectionAndSecuritySummary(input.record) },
        {slotId:"conclusionSummary",value:conclusionSummary(input.record)},
        ...(needsBased(input.record)?[{slotId:"needsMemory",value:needsMemory(input.record)}]:[]),
      ],
    });
    assertCanonicalOdtStructure({ bytes: document.bytes, document: "MEMORY", family: "SUPPLY",overlays });
    assertCanonicalOdtVisualProfile(document.bytes,"DELIVERY");
    documents.push(document);
  } catch (error) {
    blockers.push(`MEMORIA: ${error instanceof Error ? error.message : String(error)}`);
  }

  try {
    const persistedPpt = await loadPersistedSupplyGeneralTemplate(input.templateStore, "PPT");
    const overlays=overlaysFor(input.record);
    const pptBytes = prepareSupplyEditorialLayout(normalizeSupplyGeneralOdtLb105(persistedPpt.bytes, "PPT"),"PPT",overlays);
    const ppt = { ...persistedPpt, bytes: pptBytes, derivedStyleFingerprint: computeOdtStyleFingerprint(readOdtZip(pptBytes)) };
    const document = renderSupplyGeneralEditableTemplate({
      template: ppt,
      caseId: input.record.caseId,
      values: [
        { slotId: "object", value: pptObject(input.record) },
        { slotId: "contractManagement", value: paragraphs(`Órgano de contratación: ${text(input.record,"administrative.contractingAuthority")}. Responsable del contrato: ${text(input.record,"administrative.contractManager")}`,labelled(input.record,"execution.contractManagerFunctions","Funciones e interlocución"),"Las comunicaciones técnicas relativas a la entrega, incidencias y comprobaciones se canalizarán a través del responsable del contrato. Las instrucciones no podrán alterar por sí mismas el objeto, precio, duración u otras condiciones del PCAP.") },
        { slotId: "durationSummary", value: durationSummary(input.record) },
        { slotId: "executionLocations", value: stringArray(input.record, "technical.executionLocations").map(documentaryText) },
        { slotId: "technicalRequirements", value: technicalSpecifications(input.record) },
        { slotId: "supplyDefinition", value: supplyDefinition(input.record) },
        { slotId: "catalogueTechnicalTable", value: catalogueTechnicalTable(input.record) },
        { slotId: "supplyVariantRequirements", value: supplyVariantRequirements(input.record) },
        { slotId: "performanceMonitoringRegime", value: paragraphs(text(input.record,"execution.performanceMonitoringRegime"),labelled(input.record,"technical.verificationMethods","Métodos de verificación"),"La comprobación de cada referencia permitirá distinguir las unidades conformes de las que presenten defectos, divergencias o carencias. Las incidencias se documentarán para su resolución, de modo que quede constancia de la entrega a la que se refieren.") },
        { slotId: "receiptAndAcceptanceRegime", value: paragraphs(text(input.record,"execution.receiptAndAcceptanceRegime"),residualDecisions(input.record).conformityDays?`Plazo de aprobación de la conformidad: ${residualDecisions(input.record).conformityDays} días naturales desde la entrega efectiva.`:"","La entrega material no equivale por sí sola a la conformidad. De acuerdo con el artículo 300 LCSP, si los bienes no se encuentran en condiciones de recepción se dejará constancia y se indicará al contratista la subsanación o el nuevo suministro que proceda de acuerdo con lo pactado.") },
        { slotId: "specialExecutionConditions", value: paragraphs(stringifyControlled(value(input.record,"execution.specialExecutionConditions")),"La empresa deberá respetar las características, cantidades y condiciones de entrega de cada referencia. La comprobación de las obligaciones técnicas se efectuará durante la ejecución y en la recepción, sin añadir penalidades o requisitos no establecidos en el PCAP.","Durante la ejecución se registrarán las incidencias relativas al cumplimiento de las obligaciones de igualdad y transparencia retributiva que resulten aplicables, con la documentación estrictamente necesaria y conforme al PCAP. El personal responsable del contrato recabará las evidencias pertinentes, preferentemente agregadas, y elevará las incidencias al órgano de contratación sin disponer por sí mismo penalidades.") },
        { slotId: "technicalWarrantySummary", value: technicalWarrantySummary(input.record) },
        { slotId: "pptDataProtectionSummary", value: pptDataProtectionSummary(input.record) },
        { slotId: "environmentalSummary", value: environmentalSummary(input.record) },
        { slotId: "technicalDocumentationSummary", value: technicalDocumentationSummary(input.record) },
        {slotId:"meansSummary",value:meansSummary(input.record)},
        ...(needsBased(input.record)?[{slotId:"needsCatalogue",value:needsCatalogue(input.record)},{slotId:"needsRejectedGoods",value:needsRejectedGoods(input.record)}]:[]),
      ],
    });
    assertCanonicalOdtStructure({ bytes: document.bytes, document: "PPT", family: "SUPPLY",overlays });
    assertCanonicalOdtVisualProfile(document.bytes,"DELIVERY");
    documents.push(document);
  } catch (error) {
    blockers.push(`PPT: ${error instanceof Error ? error.message : String(error)}`);
  }

  return { ready: blockers.length === 0 && documents.length === 2, documents, blockers, humanValidationRequired: true };
}
