import { EQUAL_PAY_OVERLAY, EQUAL_PAY_BLOCKER } from "../intake/lb105/EqualPayLegalOverlay";
import { createHash } from "node:crypto";
import type { EvidenceField } from "../../domain/expediente/EvidenceField";
import type { SupplyUserDocumentPackage } from "../intake/lb95/SupplyUserDocumentPackageGenerator";
import type { ServiceUserDocumentPackage } from "../intake/lb96/ServiceUserDocumentPackageGenerator";
import type { LB103ServerValidatedPreflight } from "./LB103ServerValidatedPreflight";

export const LB120_CONSENT_FIELD = "closure.finalConsentRecord";

const PRIOR_DECISION_ANCHORS = [
  ["D01", "object", "contractType", "cpvMain"], ["D02", "lots.divisionIntoLots"], ["D03", "need"],
  ["D04", "technical.executionLocations"], ["D05", "economic.priceDeterminationRegime"], ["D06", "economic.legalEstimatedValueCents"],
  ["D07", "economic.fundingSource"], ["D08", "durationMonths"], ["D09", "procedure", "processing.processingType"],
  ["D10", "criteria.economicSolvency", "criteria.technicalSolvency"], ["D11", "criteria.awardCriteria"],
  ["D12", "guarantees.definitiveGuaranteeRegime"], ["D13", "execution.specialExecutionConditions"],
  ["D14", "execution.subcontractingRegime", "execution.assignmentRegime"], ["D15", "execution.plannedModificationRegime"],
  ["D16", "economic.priceRevisionRegime"], ["D17", "administrative.contractManager", "execution.receiptAndAcceptanceRegime", "execution.paymentRegime"],
  ["D18", "technical.technicalPurpose", "technical.technicalRequirements"], ["D19", "dataProtection.processingScenario", "security.informationSecurityRegime"],
] as const;

export function auditLB120PriorDecisionEvidence(evidence: Readonly<Record<string, EvidenceField<unknown>>>): readonly string[] {
  const blockers: string[]=[];
  for(const [decisionId,...paths] of PRIOR_DECISION_ANCHORS){
    for(const path of paths){const field=evidence[path];if(!field||field.status!=="HUMAN_VALIDATED"||!field.humanValidated||!field.humanValidation?.by||!field.humanValidation.at)blockers.push(`${decisionId}: falta validación humana de ${path}.`);}
  }
  return blockers;
}

export interface LB120DocumentPreview {
  readonly schemaVersion: "LB120-PREVIEW-1";
  readonly caseId: string;
  readonly snapshotSha256: string;
  readonly documentarySelectionSha256: string;
  readonly packageSha256: string;
  readonly documents: readonly { kind: "PCAP" | "MEMORIA" | "PPT"; fileName: string; sha256: string; provenance: string }[];
  readonly finalizationBlockers: readonly string[];
  readonly branding?: NonNullable<SupplyUserDocumentPackage["manifest"]>["branding"];
  readonly legalOverlay?: NonNullable<SupplyUserDocumentPackage["manifest"]>["legalOverlay"];
  readonly editorialReview?: NonNullable<SupplyUserDocumentPackage["manifest"]>["editorialReview"];
  readonly annexIReview?: NonNullable<SupplyUserDocumentPackage["manifest"]>["annexIReview"];
  readonly crossDocumentAuditReady: true;
  readonly blockers: readonly string[];
  readonly humanConsentRequired: true;
  readonly productionReady: false;
}

export interface LB120ConsentInput {
  readonly snapshotSha256: string;
  readonly documentarySelectionSha256: string;
  readonly packageSha256: string;
  readonly factsAndDecisionsConfirmed: boolean;
  readonly legalGroundsConfirmed: boolean;
  readonly crossDocumentConsistencyConfirmed: boolean;
  readonly officialPcapIntegrityConfirmed: boolean;
  readonly memoryAndPptStructureConfirmed: boolean;
  readonly noCriticalBlockersConfirmed: boolean;
  readonly finalStatement: string;
}

export interface LB120FinalConsentRecord extends LB120ConsentInput {
  readonly schemaVersion: "LB120-FINAL-CONSENT-1";
  readonly caseId: string;
  readonly documentSha256: Readonly<Record<"PCAP" | "MEMORIA" | "PPT", string>>;
  readonly reviewerId: string;
  readonly consentedAt: string;
  readonly consentSha256: string;
  readonly humanValidated: true;
  readonly productionReady: false;
}

function stable(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stable).join(",")}]`;
  const record = value as Record<string, unknown>;
  return `{${Object.keys(record).sort().map(key => `${JSON.stringify(key)}:${stable(record[key])}`).join(",")}}`;
}

function sha256(value: unknown): string {
  return createHash("sha256").update(stable(value)).digest("hex");
}

type UniversalDocumentPackage = SupplyUserDocumentPackage | ServiceUserDocumentPackage;

function requireReadyPackage(pkg: UniversalDocumentPackage): asserts pkg is UniversalDocumentPackage & { sha256: string; manifest: NonNullable<UniversalDocumentPackage["manifest"]> } {
  if (!pkg.ready || !pkg.sha256 || !pkg.manifest || !pkg.manifest.crossDocumentAuditReady) {
    throw new Error("No existe un paquete completo y coherente sobre el que prestar consentimiento.");
  }
  const kinds = new Set(pkg.manifest.documents.map(document => document.kind));
  if (!["PCAP", "MEMORIA", "PPT"].every(kind => kinds.has(kind as "PCAP" | "MEMORIA" | "PPT"))) {
    throw new Error("El paquete no contiene la terna PCAP, Memoria y PPT.");
  }
  const pcap = pkg.manifest.documents.find(document => document.kind === "PCAP");
  if (!pcap?.provenance) throw new Error("El PCAP no conserva una procedencia documental verificable.");
}

export function createLB120DocumentPreview(preflight: LB103ServerValidatedPreflight, pkg: UniversalDocumentPackage): LB120DocumentPreview {
  if (!preflight.generationReady || !preflight.snapshot || !preflight.documentarySelection) {
    throw new Error("El expediente no está preparado para la conclusión documental.");
  }
  requireReadyPackage(pkg);
  const pcap = pkg.manifest.documents.find(document => document.kind === "PCAP");
  const finalizationBlockers = pcap?.provenance.startsWith("OFFICIAL_MODEL:") ? []
    : ["El PCAP de revisión procede de una plantilla derivada. Falta integrar el modelo oficial aplicable para la aceptación final."];
  if("annexIReview" in pkg.manifest&&pkg.manifest.annexIReview){
    const inventory=pkg.manifest.annexIReview;
    if(inventory.requiresReview>0)finalizationBlockers.push("Anexo I: quedan "+inventory.requiresReview+" campos textuales que requieren revisión.");
    if(!inventory.structural)finalizationBlockers.push("Anexo I: falta la auditoría de tablas y casillas de esta versión del documento.");
    else if(inventory.structural.requiresReview>0)finalizationBlockers.push("Anexo I: quedan "+inventory.structural.requiresReview+" incidencias de tablas o casillas por resolver. Consulte el inventario del ZIP.");
  }else if(String(pkg.manifest.profile??"").startsWith("SUPPLY_ASA_"))finalizationBlockers.push("Anexo I: falta el inventario de campos de esta versión del documento.");
  if("editorialReview" in pkg.manifest&&pkg.manifest.editorialReview){
    const editorial=pkg.manifest.editorialReview;
    finalizationBlockers.push(...(editorial.blockers??[]));
    for(const f of editorial.pendingFields)finalizationBlockers.push("Memoria: falta validar "+f.label+". Complete el dato y vuelva a preparar los documentos.");
    if(editorial.mode==="DRAFT"&&!finalizationBlockers.length)finalizationBlockers.push("La revisión editorial del borrador no ha concluido.");
  }
  if(String(pkg.manifest.profile??"").startsWith("SUPPLY_ASA_")){
    const overlay="legalOverlay" in pkg.manifest?pkg.manifest.legalOverlay:undefined;
    if(!overlay||overlay.id!==EQUAL_PAY_OVERLAY.id)finalizationBlockers.push("Falta acreditar la actualización jurídica de igualdad y transparencia retributiva del RDL 39/2026. Regenere la vista previa.");
    else if(overlay.status!=="APPLIED_VALIDATED_PENALTIES"||overlay.blockers.length)finalizationBlockers.push(...(overlay.blockers.length?overlay.blockers:[EQUAL_PAY_BLOCKER]));
  }
  return {
    schemaVersion: "LB120-PREVIEW-1",
    caseId: preflight.snapshot.caseId,
    snapshotSha256: preflight.snapshot.sha256,
    documentarySelectionSha256: preflight.documentarySelection.sha256,
    packageSha256: pkg.sha256,
    documents: pkg.manifest.documents.map(document => ({ kind: document.kind, fileName: document.fileName, sha256: document.sha256, provenance: document.provenance })),
    finalizationBlockers:[...new Set(finalizationBlockers)],
    ...("legalOverlay" in pkg.manifest&&pkg.manifest.legalOverlay?{legalOverlay:pkg.manifest.legalOverlay}:{}),
    ...("branding" in pkg.manifest&&pkg.manifest.branding?{branding:pkg.manifest.branding}:{}),
    ...("editorialReview" in pkg.manifest&&pkg.manifest.editorialReview?{editorialReview:pkg.manifest.editorialReview}:{}),
    ...("annexIReview" in pkg.manifest&&pkg.manifest.annexIReview?{annexIReview:pkg.manifest.annexIReview}:{}),
    crossDocumentAuditReady: true,
    blockers: [],
    humanConsentRequired: true,
    productionReady: false,
  };
}

export function createLB120FinalConsent(preview: LB120DocumentPreview, input: LB120ConsentInput, reviewerId: string, consentedAt = new Date().toISOString()): LB120FinalConsentRecord {
  if (preview.finalizationBlockers.length) throw new Error(preview.finalizationBlockers.join(" "));
  if (!reviewerId.trim()) throw new Error("El consentimiento final exige identidad nominativa.");
  if (input.snapshotSha256 !== preview.snapshotSha256 || input.documentarySelectionSha256 !== preview.documentarySelectionSha256 || input.packageSha256 !== preview.packageSha256) {
    throw new Error("Las huellas consentidas no coinciden con la vista previa reconstruida por el servidor.");
  }
  const confirmations = [input.factsAndDecisionsConfirmed, input.legalGroundsConfirmed, input.crossDocumentConsistencyConfirmed, input.officialPcapIntegrityConfirmed, input.memoryAndPptStructureConfirmed, input.noCriticalBlockersConfirmed];
  if (!confirmations.every(Boolean)) throw new Error("Deben confirmarse expresamente todos los extremos de coherencia y control documental.");
  const finalStatement = input.finalStatement.trim();
  if (finalStatement.length < 20) throw new Error("La aceptación general debe contener una declaración expresa de al menos 20 caracteres.");
  const documentSha256 = Object.fromEntries(preview.documents.map(document => [document.kind, document.sha256])) as Record<"PCAP" | "MEMORIA" | "PPT", string>;
  const payload = { ...input, finalStatement, schemaVersion: "LB120-FINAL-CONSENT-1" as const, caseId: preview.caseId, documentSha256, reviewerId: reviewerId.trim(), consentedAt, humanValidated: true as const, productionReady: false as const };
  return { ...payload, consentSha256: sha256(payload) };
}

/** Checks the record before the universal evidence service persists it. */
export function assertLB120ConsentRecord(value: unknown, actorId: string): asserts value is LB120FinalConsentRecord {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("La aceptación general requiere el registro estructurado D20.");
  }
  const record = value as Partial<LB120FinalConsentRecord>;
  const isHash = (item: unknown) => typeof item === "string" && /^[a-f0-9]{64}$/.test(item);
  if (record.schemaVersion !== "LB120-FINAL-CONSENT-1" || typeof record.caseId !== "string" || !record.caseId.trim()
    || typeof record.consentedAt !== "string" || !Number.isFinite(Date.parse(record.consentedAt))
    || typeof record.finalStatement !== "string" || record.finalStatement.trim().length < 20
    || record.humanValidated !== true || record.productionReady !== false
    || ![record.snapshotSha256, record.documentarySelectionSha256, record.packageSha256,
      record.documentSha256?.PCAP, record.documentSha256?.MEMORIA, record.documentSha256?.PPT, record.consentSha256].every(isHash)) {
    throw new Error("El registro de aceptación D20 está incompleto o tiene un formato no válido.");
  }
  if (record.reviewerId !== actorId) throw new Error("La aceptación D20 pertenece a otra persona revisora.");
  if (![record.factsAndDecisionsConfirmed, record.legalGroundsConfirmed, record.crossDocumentConsistencyConfirmed,
    record.officialPcapIntegrityConfirmed, record.memoryAndPptStructureConfirmed, record.noCriticalBlockersConfirmed].every(item => item === true)) {
    throw new Error("La aceptación D20 debe confirmar todos los controles obligatorios.");
  }
  const { consentSha256, ...payload } = record;
  if (sha256(payload) !== consentSha256) throw new Error("La huella interna del consentimiento D20 no es válida.");
}

export function validateLB120FinalConsent(field: EvidenceField<unknown> | undefined, preview: LB120DocumentPreview): readonly string[] {
  const blockers: string[] = [...preview.finalizationBlockers];
  if (!field || field.key !== LB120_CONSENT_FIELD || field.status !== "HUMAN_VALIDATED" || !field.humanValidated || !field.humanValidation) {
    return [...blockers, "Falta el consentimiento final D20 validado humanamente."];
  }
  const record = field.value;
  try { assertLB120ConsentRecord(record, field.humanValidation.by); }
  catch (error) { return [error instanceof Error ? error.message : String(error)]; }
  if (record.caseId !== preview.caseId || record.snapshotSha256 !== preview.snapshotSha256 || record.documentarySelectionSha256 !== preview.documentarySelectionSha256 || record.packageSha256 !== preview.packageSha256) blockers.push("El consentimiento D20 pertenece a otra versión del expediente o del paquete.");
  for (const document of preview.documents) if (record.documentSha256[document.kind] !== document.sha256) blockers.push(`La huella consentida de ${document.kind} ya no coincide.`);
  return blockers;
}
