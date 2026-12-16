import { createHash } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { generateServiceUserDocumentPackage } from "../src/application/intake/lb96/ServiceUserDocumentPackageGenerator";
import { writeOdtZip } from "../src/application/intake/lb23/OdtPackageCodec";
import type { UniversalEvidenceRecord } from "../src/application/intake/lb52/UniversalEvidenceWorkspace";
import { createLB120DocumentPreview, createLB120FinalConsent, validateLB120FinalConsent } from "../src/application/universal/LB120DocumentConclusion";
import type { LB103ServerValidatedPreflight } from "../src/application/universal/LB103ServerValidatedPreflight";

// Exercise the real package builder and acceptance gates with test ODTs.
// The physical templates are checked separately by the LB96 template suite.
vi.mock("../src/application/intake/lb96/ServiceGeneralEditableTemplateRenderer", () => ({
  renderServiceGeneralEditableTemplate: async ({ kind, values }: { kind: string; values: { value: string }[] }) => {
    const text = values.map(x => x.value).join(" ");
    const bytes = writeOdtZip([{ name: "content.xml", bytes: Buffer.from("<p>" + text + "</p>"), method: 0, modTime: 0, modDate: 0, externalAttributes: 0 }]);
    return { fileName: kind + ".odt", renderedSha256: createHash("sha256").update(bytes).digest("hex"), bytes };
  },
}));

describe("D20 · estabilidad del ZIP de servicios", () => {
  it("conserva el ZIP de revisión en momentos distintos y no cierra un PCAP derivado", async () => {
    vi.useFakeTimers();
    try {
      const updatedAt = "2026-12-15T10:00:00.000Z";
      const record = { caseId: "EXP-AUDIT-SERVICE", updatedAt, fields: { object: { value: "Servicio de prueba" } } } as unknown as UniversalEvidenceRecord;
      const templateStore = { get: async () => null };
      const preflight = { generationReady: true, snapshot: { caseId: record.caseId, sha256: "a".repeat(64) }, documentarySelection: { sha256: "b".repeat(64) } } as unknown as LB103ServerValidatedPreflight;
      vi.setSystemTime(new Date("2026-12-16T10:00:00Z"));
      const first = await generateServiceUserDocumentPackage({ record, templateStore });
      expect(first.ready).toBe(true);
      const review = createLB120DocumentPreview(preflight, first);
      vi.setSystemTime(new Date("2026-12-16T10:00:30Z"));
      const second = await generateServiceUserDocumentPackage({ record, templateStore });
      const rebuilt = createLB120DocumentPreview(preflight, second);
      expect(first.manifest?.generatedAt).toBe(updatedAt);
      expect(first.bytes).toEqual(second.bytes);
      const proposed = {
        snapshotSha256: review.snapshotSha256,
        documentarySelectionSha256: review.documentarySelectionSha256,
        packageSha256: review.packageSha256,
        factsAndDecisionsConfirmed: true, legalGroundsConfirmed: true, crossDocumentConsistencyConfirmed: true,
        officialPcapIntegrityConfirmed: true, memoryAndPptStructureConfirmed: true, noCriticalBlockersConfirmed: true,
        finalStatement: "Aceptación simulada para probar el cierre estable.",
      };
      expect(rebuilt.packageSha256).toBe(review.packageSha256);
      expect(rebuilt.finalizationBlockers[0]).toMatch(/plantilla derivada/);
      expect(() => createLB120FinalConsent(rebuilt, proposed, "audit-reviewer")).toThrow(/modelo oficial/);
      expect(validateLB120FinalConsent(undefined, rebuilt)).toContain(rebuilt.finalizationBlockers[0]);
      const amended = { ...record, fields: { ...record.fields, object: { ...record.fields.object, value: "Objeto revisado" } } };
      const third = await generateServiceUserDocumentPackage({ record: amended, templateStore });
      expect(third.sha256).not.toBe(first.sha256);
      expect(createLB120DocumentPreview(preflight, third).packageSha256).not.toBe(rebuilt.packageSha256);
    } finally {
      vi.useRealTimers();
    }
  });
});
