import { supplyDataProcessingIssues } from "../intake/lb95/SupplyAsaDataProcessing";
import { assertSupplyGuidedDataFacts, SUPPLY_GUIDED_DATA_FACTS } from "../intake/lb119/SupplyGuidedDataFacts";
import { supplyAnnexTableIssues } from "../intake/lb95/SupplyAsaAnnexTables";
import { supplyCheckboxIssues } from "../intake/lb95/SupplyAsaAnnexCheckboxes";
import { remainingAnnexIssues, supplyCostBreakdownIssue, supplyAbnormality } from "../intake/lb95/SupplyAsaAnnexRemaining";
import { supplyAsaConditionalIssues, hasSupplyUnitPriceRegime } from "../intake/lb95/SupplyAsaConditionalFields";
import { parseSupplyPaymentRegime, supplyVariantIssue } from "../intake/lb95/SupplyAsaDocumentConsistency";
import { supplyNeedsModificationProposal } from "../intake/lb115/SupplyNeedsModificationRecovery";
import { draftSupplyMarketNarrative, savedCataloguePriceReferences, needsSupplyMarketEvidence, supplyMarketNarrative, validatedSupplyMarketStudyNames, SUPPLY_MARKET_PENDING, SUPPLY_MARKET_PARTIAL } from "../intake/lb108/SupplyMarketEvidence";
import { buildSupplyLotJustificationProposal, completeSupplyLotJustificationProposal, hasOnlyAdministrativeLotReason, GENERIC_SUPPLY_LOT_JUSTIFICATION, SUPPLY_LOT_DRAFT_PENDING, SUPPLY_LOT_JUSTIFICATION_HELP } from "../intake/lb107/SupplyLotJustification";
import type { UniversalEvidenceRecord } from "../intake/lb52/UniversalEvidenceWorkspace";
import { evaluateSupplyUserJourney } from "../intake/lb95/SupplyUserJourneyCoordinator";
import { supplyAsaPcapRequiredFieldPaths } from "../intake/lb95/SupplyAsaGeneralPcapRenderer";
import { UNIVERSAL_V1_UI_FIELD_MANIFEST } from "../intake/lb51/UniversalV1UiFieldManifest";
import { SUPPLY_VERTICAL_FIELD_MANIFEST } from "../intake/lb93/SupplyVerticalFieldManifest";
import { SUPPLY_ASA_PCAP_FIELD_MANIFEST } from "../intake/lb95/SupplyAsaPcapFieldManifest";
import { assertSupplyAsaAnnexIResidualDecisions, supplyAsaAnnexIAdditionalIssues, supplyAsaFundingFormDecisions, supplyAsaPaymentFormDecisions } from "../intake/lb95/SupplyAsaAnnexIResidualCompletion";
import {
  auditLb106DecisionMatrix,
  lb106DecisionCardForField,
} from "../../domain/decision/lb106/VirginPilotDecisionMatrix";

export const LB103_DOCUMENT_FIELDS = [
  {
    fieldPath: "economic.priceRevisionRegime",
    label: "Revisión de precios",
    control: "SELECT" as const,
    options: ["No procede"] as const,
    help: "La plantilla física Supply ASA V1 solo está acreditada para expedientes sin revisión de precios.",
  },
  { fieldPath: "lots.noDivisionJustification", label: "Motivación de la no división en lotes", control: "TEXTAREA" as const, help: SUPPLY_LOT_JUSTIFICATION_HELP },
  { fieldPath: "execution.performanceMonitoringRegime", label: "Entregas, seguimiento y control de calidad", control: "TEXTAREA" as const, help: "Indique cómo se cursará cada entrega, el hito que activa su plazo, qué evidencias se revisarán y dónde se documentarán las incidencias. Mantenga las fechas y lugares establecidos en el expediente." },
  ...SUPPLY_VERTICAL_FIELD_MANIFEST, ...SUPPLY_ASA_PCAP_FIELD_MANIFEST, ...UNIVERSAL_V1_UI_FIELD_MANIFEST,
  { fieldPath: "lots.lots", label: "Relación y descripción de lotes", control: "TABLE" as const },
].filter((item, index, all) => all.findIndex(other => other.fieldPath === item.fieldPath) === index);

export function catalogueContentHelp(value: unknown): string | undefined {
  if (!Array.isArray(value)) return undefined;
  const normalized = (item: unknown) => String(item ?? "").trim().toLocaleLowerCase("es-ES").replace(/[.!?]+$/, "");
  const missing: string[] = [];
  const voice: string[] = [];
  for (const [index, item] of value.entries()) {
    const reference = String(item?.reference || item?.referencia || `fila ${index + 1}`);
    const name = normalized(item?.description ?? item?.denominacion ?? item?.concept);
    const specification = normalized(item?.technicalDescription ?? item?.descripcion ?? item?.specification);
    if (!name || !specification || specification === name) missing.push(reference);
    if (/auricular.*traduct/.test(name) && /^auricular(?: electrónico)? para traducción de voz$/.test(specification)) voice.push(reference);
  }
  return [
    missing.length ? `Queda pendiente validar la propuesta de prescripción técnica de ${missing.join(", ")}.` : "",
    voice.length ? `Queda pendiente validar la propuesta de traducción de voz y su comprobación para ${voice.join(", ")}.` : "",
  ].filter(Boolean).join(" ") || undefined;
}

/** Completion is distinct from compatible template selection. No missing decision is inferred. */
export function evaluateLB103DocumentCompletion(record: UniversalEvidenceRecord, savedCatalogue?: unknown) {
  const journey = evaluateSupplyUserJourney(record);
  const divided = record.fields["lots.divisionIntoLots"]?.value === true;
  const needsBasedSupply = record.fields["economic.needsBasedContractDa33"]?.value === true;
  const residual=record.fields["administrative.pcapAnnexIResidualDecisions"]?.value as Record<string,unknown>|undefined;
  const guidedData=record.fields[SUPPLY_GUIDED_DATA_FACTS];
  const positive=/^Tratamiento por cuenta de la Administración/i.test(String(record.fields["dataProtection.processingScenario"]?.value??""))||/^s[ií]$/iu.test(String(residual?.personalDataTreatment??""));
  const paths = [...new Set([
    ...journey.stages.filter(stage => stage.id !== "DOCUMENTS" && stage.id !== "FINAL_REVIEW").flatMap(stage => stage.applicablePaths),
    ...supplyAsaPcapRequiredFieldPaths().filter(path=>path!=="administrative.pcapAnnexIResidualDecisions"),
    "execution.performanceMonitoringRegime",
    "execution.paymentRegime",
    "economic.unitPrices",
    "economic.pblCostBreakdown",
    ...(!supplyAbnormality(record) ? ["criteria.abnormallyLowTenderParameters"] : []),
    ...(needsBasedSupply ? ["criteria.abnormallyLowTenderParameters"] : []),
    ...(positive||guidedData?.value!==undefined?[SUPPLY_GUIDED_DATA_FACTS]:[]),
    "administrative.pcapAnnexIResidualDecisions",
  ])].filter(path => path !== "lots.noDivisionJustification" || !divided);
  const fields = paths.map(fieldPath => {
    const definition = LB103_DOCUMENT_FIELDS.find(item => item.fieldPath === fieldPath);
    const field = record.fields[fieldPath];
    let semanticReady = true;
    let contentHelp: string | undefined;
    let proposedText: string | undefined;
    let awardCriteriaReviewRequired = false;
    let dataReviewRequired = false;
    const fundingEu = record.fields["economic.fundingSource"]?.value === "EU_FUNDS";
    const additionalAnnexRows = fieldPath === "administrative.pcapAnnexIResidualDecisions" ? [...supplyAsaPaymentFormDecisions, ...(fundingEu ? supplyAsaFundingFormDecisions : [])] : [];
    let marketCatalogue: Parameters<typeof draftSupplyMarketNarrative>[0] | undefined;
    if (fieldPath === "economic.estimatedValueCalculationMethod" && typeof field?.value === "string") {
      const reason = supplyMarketNarrative(field.value);
      const references = record.fields["economic.valuationPublicReferences"];
      const hasReferences = references?.status === "HUMAN_VALIDATED" && references.humanValidated &&
        Array.isArray(references.value) && references.value.length > 0;
      const hasStudy = validatedSupplyMarketStudyNames(record).length > 0;
      semanticReady = !reason.includes(SUPPLY_MARKET_PENDING) && !reason.includes(SUPPLY_MARKET_PARTIAL) && (hasStudy || hasReferences || !needsSupplyMarketEvidence(reason));
      if (!semanticReady) {
        const catalogue = record.fields["economic.unitPrices"];
        marketCatalogue = Array.isArray(catalogue?.value) ? catalogue.value.filter(row => row?.reference && row?.description && row?.unit && Number.isSafeInteger(row?.unitPriceCents)) : [];
        proposedText = needsSupplyMarketEvidence(reason) ? draftSupplyMarketNarrative(marketCatalogue, savedCataloguePriceReferences(savedCatalogue, marketCatalogue)) : reason;
        contentHelp = proposedText.includes(SUPPLY_MARKET_PARTIAL)
          ? "El estudio recuperado es parcial. Complete las referencias sin importe comparable o identifique el estudio acreditado y sustituya el texto de carencia por la motivación real antes de validar."
          : proposedText.includes(SUPPLY_MARKET_PENDING)
          ? "El expediente conserva los importes del catálogo. Seleccione el Excel original del estudio para incorporar sus referencias a la justificación y continuar."
          : "Se han recuperado los datos de comparación guardados en el expediente. Revise la propuesta y valide la justificación.";
      }
    }
    if (fieldPath === "administrative.pcapAnnexIResidualDecisions" && field?.value !== undefined) {
      try { assertSupplyAsaAnnexIResidualDecisions(field.value); contentHelp = supplyAsaAnnexIAdditionalIssues(field.value,fundingEu) ?? supplyAsaConditionalIssues(record,field.value) ?? remainingAnnexIssues(record,field.value) ?? supplyAnnexTableIssues(record,field.value) ?? supplyDataProcessingIssues(record,field.value) ?? supplyCheckboxIssues(record,field.value); semanticReady = !contentHelp; } catch (error) { semanticReady = false; contentHelp = error instanceof Error ? error.message : String(error); }
    }
    if(fieldPath===SUPPLY_GUIDED_DATA_FACTS){
      try{assertSupplyGuidedDataFacts(field?.value);if(field?.status!=="HUMAN_VALIDATED"||!field.humanValidated)throw Error("Falta confirmación humana.");}
      catch{semanticReady=false;dataReviewRequired=true;contentHelp="Recupere y confirme los hechos del paso 7, Datos y seguridad (D19), antes de generar el Anexo I. No se presume el encargo ni la categoría ENS.";}
      if(semanticReady&&/^Tratamiento por cuenta de la Administración/i.test(String(record.fields["dataProtection.processingScenario"]?.value??""))&&(field?.value as {dataScenario:string}).dataScenario!=="PROCESSOR"){semanticReady=false;dataReviewRequired=true;contentHelp="El escenario de tratamiento previo y los hechos de D19 no coinciden. Revise Datos y seguridad."; }
    }
    if (fieldPath === "economic.pblCostBreakdown") { contentHelp=supplyCostBreakdownIssue(record);semanticReady=!contentHelp; }
    if (fieldPath === "execution.paymentRegime" && !parseSupplyPaymentRegime(field?.value)) {
      semanticReady = false;
      contentHelp = "Confirme la modalidad (pago único o abonos parciales) y describa cuándo se paga cada entrega.";
    }
    if (fieldPath === "technical.supplyVariant") {
      const issue = supplyVariantIssue(record);
      if (issue) { semanticReady = false; contentHelp = issue; }
    }
    if (fieldPath === "lots.noDivisionJustification") {
      const current = typeof field?.value === "string" ? field.value.trim() : "";
      const administrativeOnly = hasOnlyAdministrativeLotReason(current);
      const generic = GENERIC_SUPPLY_LOT_JUSTIFICATION.test(current) || administrativeOnly;
      const needsFact = current.includes(SUPPLY_LOT_DRAFT_PENDING);
      semanticReady = Boolean(current) && !generic && !needsFact;
      if (!current || generic) {
        const validatedText = (key: string) => {
          const item = record.fields[key];
          return item?.status === "HUMAN_VALIDATED" && item.humanValidated && typeof item.value === "string" ? item.value : "";
        };
        proposedText = buildSupplyLotJustificationProposal(validatedText("object"), validatedText("need"));
        if (administrativeOnly) proposedText = completeSupplyLotJustificationProposal(proposedText, current, true);
      }
      if (!semanticReady) contentHelp = "Revise la propuesta. Si aparece un hecho pendiente de contrastar, sustituya ese apartado por el dato acreditado del expediente.";
    }
    if (fieldPath === "economic.annualityBudgetRows" && Array.isArray(field?.value) && field.value.length > 0) {
      const rows = field.value as { amountCents: number; vatIncluded: boolean }[];
      const sameBasis = rows.every(row => row?.vatIncluded === rows[0]?.vatIncluded && Number.isSafeInteger(row?.amountCents));
      const budget = record.fields[rows[0]?.vatIncluded ? "economic.initialPblVatIncludedCents" : "baseTenderBudgetCents"];
      if (sameBasis && typeof budget?.value === "number" && rows.reduce((total, row) => total + row.amountCents, 0) !== budget.value) {
        semanticReady = false;
        contentHelp = "Revise el reparto: las anualidades deben sumar el presupuesto validado.";
      }
    }
    if (fieldPath === "criteria.awardCriteria" && Array.isArray(field?.value) &&
        Array.isArray(record.fields["economic.unitPrices"]?.value) &&
        (record.fields["economic.unitPrices"]!.value as unknown[]).length > 1 &&
        field.value.some(row => typeof row?.formulaOrMethod !== "string" || !row.formulaOrMethod.trim())) {
      semanticReady = false;
      contentHelp = "Recupere o indique la fórmula o método de cada criterio. Debe figurar en el Anexo I del PCAP.";
    }
    if (needsBasedSupply && fieldPath === "criteria.awardCriteria" && Array.isArray(field?.value) &&
        field.value.length === 1) {
      semanticReady = false;
      awardCriteriaReviewRequired = true;
      contentHelp = "Este suministro por necesidades prevé una modificación y requiere varios criterios de adjudicación. Abra la propuesta para revisar los criterios, sus fórmulas y los parámetros de ofertas anormalmente bajas.";
    }
    if (needsBasedSupply && fieldPath === "criteria.abnormallyLowTenderParameters" &&
        (typeof field?.value !== "string" || !field.value.trim() || /art[íi]culo 85 RGLCAP/i.test(field.value))) {
      semanticReady = false;
      awardCriteriaReviewRequired = true;
      contentHelp = "Revise los parámetros de ofertas anormalmente bajas para la oferta en su conjunto. Abra la propuesta de adjudicación para validarlos con los criterios.";
    }
    const modification = fieldPath === "execution.plannedModificationRegime" && needsBasedSupply
      ? field?.value as { needsDa33?: { applicable?: boolean; maximumPercent?: number } } | string | undefined
      : undefined;
    let modificationProposal: ReturnType<typeof supplyNeedsModificationProposal>;
    const modificationBase = record.fields["baseTenderBudgetCents"]?.value;
    const modificationAmount = record.fields["economic.modificationAmountExVatCents"]?.value;
    const modificationPercent = typeof modification === "object" ? modification?.needsDa33?.maximumPercent : undefined;
    const modificationMismatch = typeof modification === "object" &&
      typeof modificationBase === "number" && typeof modificationAmount === "number" && typeof modificationPercent === "number" &&
      Math.round(modificationBase * modificationPercent / 100) !== modificationAmount;

    if (fieldPath === "execution.plannedModificationRegime" && needsBasedSupply && typeof modification !== "string" &&
        (modification?.needsDa33?.applicable !== true || !(Number(modification.needsDa33.maximumPercent) > 0) || modificationMismatch)) {
      semanticReady = false;
      modificationProposal = supplyNeedsModificationProposal(record);
      contentHelp = modificationProposal
        ? "El suministro por necesidades requiere prever cómo se tramitarán los incrementos de unidades. Revise la propuesta y su efecto en el valor estimado."
        : "Revise en Condiciones contractuales la modificación por mayores necesidades o compruebe en Presupuesto la modalidad y los importes validados.";
    }
    if (fieldPath === "execution.performanceMonitoringRegime" && needsBasedSupply &&
        /(?:una|en) [úu]nica entrega|entrega [úu]nica/i.test(String(field?.value ?? ""))) {
      semanticReady = false;
      contentHelp = "El presupuesto establece suministro por necesidades. Corrija la entrega única por un régimen de pedidos sucesivos o revise la modalidad en el paso 2.";
    }
    if (fieldPath === "economic.unitPrices") {
      contentHelp = catalogueContentHelp(field?.value);
      semanticReady = !contentHelp;
    }
    const ready = semanticReady && field?.status === "HUMAN_VALIDATED" && field.humanValidated === true &&
      Boolean(field.humanValidation?.by && field.humanValidation.at) && field.value !== undefined && field.value !== null &&
      (typeof field.value !== "string" || Boolean(field.value.trim())) && (!Array.isArray(field.value) || field.value.length > 0);
    return { fieldPath, label: marketCatalogue ? "Justificación del precio a partir de las referencias de mercado" : definition?.label ?? fieldPath, control: definition?.control ?? "TEXTAREA",
      options: definition && "options" in definition ? definition.options : undefined,
      contentIssue: contentHelp, awardCriteriaReviewRequired, dataReviewRequired, modificationProposal,
      proposedText, marketCatalogue,
      help: contentHelp ?? (definition && "help" in definition ? definition.help : undefined),
      rows: definition && "rows" in definition ? [...definition.rows, ...additionalAnnexRows].filter(row=>row.id!=="unitRateCapBinding"||hasSupplyUnitPriceRegime(record)) : undefined,
      legalDecision: lb106DecisionCardForField(fieldPath),
      value: field?.value, status: field?.status ?? "PENDING", ready };
  });
  const matrixAudit = auditLb106DecisionMatrix(paths);
  const blockers = [
    ...fields.filter(field => !field.ready).map(field => `${field.label}: ${field.contentIssue ?? "pendiente de completar o validar."}`),
    ...matrixAudit.blockers,
  ];
  return { ready: blockers.length === 0, fields, matrixAudit, blockers };
}
