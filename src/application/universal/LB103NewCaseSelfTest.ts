import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { AdaptiveCaseStore } from "../../infrastructure/operations/lb7/AdaptiveCaseStore";
import { UniversalEvidenceCaseService } from "../intake/lb53/UniversalEvidenceCaseService";
import type { UniversalEditableTemplateBinaryStore } from "../intake/lb23/UniversalOdtProductionRenderer";
import { evaluateLB103ServerValidatedPreflight } from "./LB103ServerValidatedPreflight";
import { generateLB103AuthoritativeSupplyPackage } from "./LB103AuthoritativeSupplyGeneration";
import { auditLB120PriorDecisionEvidence, createLB120DocumentPreview, createLB120FinalConsent, LB120_CONSENT_FIELD, validateLB120FinalConsent } from "./LB120DocumentConclusion";
import { readOdtZip } from "../intake/lb23/OdtPackageCodec";
import { NEW_SUPPLY_VALUES } from "./LB103SyntheticNewCaseFixture";

/** Isolated technical probe. It never registers a human UAT session or acceptance. */
export async function runLB103NewCaseSelfTest(templateStore: UniversalEditableTemplateBinaryStore, options: { includePackageBytes?: boolean } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "contrata-lb103-synthetic-"));
  const actor = "AUTOMATED_TEST_NOT_HUMAN_ACCEPTANCE";
  const sourceId = "SYNTHETIC_TECHNICAL_TEST_NOT_LEGAL_EVIDENCE";
  const result = { synthetic: true, countsAsHumanAcceptance: false, productionReady: false, humanAcceptanceRequired: true } as const;
  try {
    const store = new AdaptiveCaseStore(root);
    const created = store.create();
    const evidence = new UniversalEvidenceCaseService(store);
    function declareAndValidate(fieldPath: string, value: unknown) {
      evidence.declare(created.caseId, {fieldPath, value, sourceId}, actor);
      evidence.validate(created.caseId, fieldPath, actor);
    }
    const catalogue = NEW_SUPPLY_VALUES["economic.unitPrices"] as readonly Record<string, unknown>[];
    const blockedCatalogue = catalogue.map((row, index) => index ? row : {...row, technicalDescription: row.description});
    const genericMotivation = "Las prestaciones descritas conforman una unidad funcional orientada a un resultado común. Su ejecución separada dificultaría la coordinación técnica, la correcta ejecución del suministro y la atribución unitaria de responsabilidades, por lo que no procede la división en lotes.";
    const initial = {...NEW_SUPPLY_VALUES, "lots.noDivisionJustification": genericMotivation, "economic.unitPrices": blockedCatalogue};
    for (const [fieldPath, value] of Object.entries(initial)) declareAndValidate(fieldPath, value);
    store.save(created.caseId, {__lb103: {contractType: "SUPPLY", phase: "READY_FOR_DOCUMENT_GENERATION", decisions: {}}} as never);
    const pending = evaluateLB103ServerValidatedPreflight(store.get(created.caseId));
    const rejectedFields = pending.completion?.fields.filter(field => !field.ready).map(field => field.fieldPath) ?? [];
    const blockedFields = ["lots.noDivisionJustification", "economic.unitPrices"];
    if (pending.generationReady || blockedFields.some(field => !rejectedFields.includes(field))) {
      return {...result, ready: false, blockers: ["La comprobación inicial no detectó la motivación genérica y la prescripción técnica insuficiente."]};
    }
    for (const field of blockedFields) declareAndValidate(field, NEW_SUPPLY_VALUES[field]);
    const before = store.get(created.caseId);
    const restored = new AdaptiveCaseStore(root).get(created.caseId);
    const persisted = JSON.stringify(before) === JSON.stringify(restored);
    const preflight = evaluateLB103ServerValidatedPreflight(restored);
    if (!persisted || !preflight.generationReady || !preflight.snapshot || !preflight.documentarySelection) {
      return {...result, ready: false, persisted, blockers: [...preflight.blockers, ...(preflight.completion?.blockers ?? [])]};
    }
    const presentedSeals = {snapshotSha256: preflight.snapshot.sha256, documentarySelectionSha256: preflight.documentarySelection.sha256};
    const first = await generateLB103AuthoritativeSupplyPackage({caseValue: restored, presentedSeals, templateStore});
    if (!first.ready || !first.package?.sha256) return {...result, ready: false, persisted, blockers: first.blockers};
    const priorBlockers = auditLB120PriorDecisionEvidence(restored.universalEvidence ?? {});
    if (priorBlockers.length) return {...result, ready: false, persisted, blockers: priorBlockers};
    const preview = createLB120DocumentPreview(first.preflight, first.package);
    const preventsUnsignedDownload = validateLB120FinalConsent(undefined, preview).length > 0;
    const simulatedConsent = createLB120FinalConsent(preview, {
      ...presentedSeals, packageSha256: preview.packageSha256,
      factsAndDecisionsConfirmed: true, legalGroundsConfirmed: true, crossDocumentConsistencyConfirmed: true,
      officialPcapIntegrityConfirmed: true, memoryAndPptStructureConfirmed: true, noCriticalBlockersConfirmed: true,
      finalStatement: "Aceptación simulada para verificar el cierre documental. Sin validez administrativa.",
    }, actor);
    declareAndValidate(LB120_CONSENT_FIELD, simulatedConsent);
    const afterConsent = new AdaptiveCaseStore(root).get(created.caseId);
    const second = await generateLB103AuthoritativeSupplyPackage({caseValue: afterConsent, presentedSeals, templateStore});
    if (!second.ready || !second.package?.bytes) return {...result, ready: false, persisted, blockers: second.blockers};
    const rebuiltPreview = createLB120DocumentPreview(second.preflight, second.package);
    const consentBlockers = validateLB120FinalConsent(afterConsent.universalEvidence?.[LB120_CONSENT_FIELD], rebuiltPreview);
    const deterministic = first.package.sha256 === rebuiltPreview.packageSha256;
    const files = readOdtZip(second.package.bytes);
    const verifiesFiles = preview.documents.every(document => {
      const file = files.find(item => item.name === document.fileName);
      return file && createHash("sha256").update(file.bytes).digest("hex") === document.sha256;
    });
    const blockers = [
      ...consentBlockers,
      ...(!deterministic ? ["El mismo expediente no produjo el mismo paquete."] : []),
      ...(!preventsUnsignedDownload ? ["La descarga no se bloqueó al faltar la aceptación."] : []),
      ...(!verifiesFiles ? ["Las huellas de los archivos del ZIP no coinciden con la vista previa."] : []),
    ];
    return {...result, ready: blockers.length === 0, persisted, deterministic, packageSha256: rebuiltPreview.packageSha256,
      recoveredFields: blockedFields, previewReady: true, preventsUnsignedDownload, simulatedConsentAccepted: consentBlockers.length === 0,
      finalZipVerified: verifiesFiles, documents: rebuiltPreview.documents, authoritativeSeals: presentedSeals,
      ...(options.includePackageBytes && !blockers.length ? { packageBytes: second.package.bytes, packageFileName: second.package.fileName } : {}),
      blockers};
  } catch (error) {
    return {...result, ready: false, blockers: [error instanceof Error ? error.message : String(error)]};
  } finally { fs.rmSync(root, {recursive: true, force: true}); }
}
