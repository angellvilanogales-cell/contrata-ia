import { describe, expect, it } from "vitest";
import { buildLB103DocumentaryCoverageMatrix, evaluateLB103DocumentaryCoverage } from "../src/application/universal/LB103DocumentaryCoverage";
import { DocumentType } from "../src/domain/documentModel/DocumentType";
import { TipoProcedimiento as P } from "../src/domain/procedimiento/TipoProcedimiento";
import { LB109_PROCEDURE_PROCESSING_SCRIPT } from "../src/interfaces/lb103/LB109ProcedureAndProcessingScript";

describe("Cobertura documental del recorrido guiado", () => {
  it("distingue los modelos registrados de la financiación sin modelo", () => {
    for (const financing of ["AUTOFINANCED", "EU_FUNDS"] as const) {
      expect(evaluateLB103DocumentaryCoverage("SUPPLY", P.ABIERTO_SIMPLIFICADO_ABREVIADO, financing)).toEqual({ status: "OFFICIAL_PCAP_REGISTERED", missing: [] });
    }
    expect(evaluateLB103DocumentaryCoverage("SUPPLY", P.ABIERTO_SIMPLIFICADO_ABREVIADO, "OTHER")).toEqual({ status: "MODELS_MISSING", missing: [DocumentType.PCAP] });
  });

  it("no presenta un PCAP derivado de servicios como modelo oficial", () => {
    expect(evaluateLB103DocumentaryCoverage("SERVICE", P.ABIERTO_SIMPLIFICADO, "EU_FUNDS").status).toBe("DERIVED_PCAP");
    expect(evaluateLB103DocumentaryCoverage("SERVICE", P.ABIERTO_SIMPLIFICADO, "AUTOFINANCED")).toEqual({ status: "MODELS_MISSING", missing: [DocumentType.PCAP] });
  });

  it("deja fuera del recorrido de generación combinaciones que aún no tienen integración", () => {
    for (const type of ["WORKS", "CONCESSION", "MIXED", "OTHER"]) {
      expect(evaluateLB103DocumentaryCoverage(type, P.ABIERTO, "AUTOFINANCED").status).toBe("OUTSIDE_ROUTE");
    }
    expect(evaluateLB103DocumentaryCoverage("SUPPLY", P.ABIERTO, "AUTOFINANCED").status).toBe("OUTSIDE_ROUTE");
  });

  it("envía la matriz al navegador y explica el estado antes de validar el procedimiento", () => {
    expect(LB109_PROCEDURE_PROCESSING_SCRIPT).toContain(JSON.stringify(buildLB103DocumentaryCoverageMatrix()));
    expect(LB109_PROCEDURE_PROCESSING_SCRIPT).toContain('id="lb109DocumentCoverage"');
    expect(LB109_PROCEDURE_PROCESSING_SCRIPT).toContain("no modifica el procedimiento");
    expect(LB109_PROCEDURE_PROCESSING_SCRIPT).toContain("La vigencia y la disponibilidad física deben comprobarse");
    expect(() => new Function(LB109_PROCEDURE_PROCESSING_SCRIPT)).not.toThrow();
  });
});
