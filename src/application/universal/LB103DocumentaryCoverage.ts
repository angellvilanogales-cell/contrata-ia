import { DocumentType } from "../../domain/documentModel/DocumentType";
import type { FinancingProfile } from "../../domain/documentModel/DocumentarySourceEvidenceCatalogue";
import { selectUniversalDocumentSource } from "../../domain/documentModel/UniversalDocumentSourceSelector";
import { TipoProcedimiento } from "../../domain/procedimiento/TipoProcedimiento";

export const LB103_DOCUMENT_TYPES = [DocumentType.MEMORY, DocumentType.PCAP, DocumentType.PPT] as const;
export type LB103DocumentaryContractType = "SUPPLY" | "SERVICE";
export type LB103CoverageState = "OUTSIDE_ROUTE" | "MODELS_MISSING" | "DERIVED_PCAP" | "OFFICIAL_PCAP_REGISTERED";

export function supportsLB103DocumentaryContractType(type: string): type is LB103DocumentaryContractType {
  return type === "SUPPLY" || type === "SERVICE";
}

/** Financing selects the PCAP. Memoria and PPT use their substantive templates. */
export function selectLB103DocumentarySources(contractType: LB103DocumentaryContractType, procedure: TipoProcedimiento, financing: FinancingProfile) {
  return LB103_DOCUMENT_TYPES.map(documentType => ({
    documentType,
    selection: selectUniversalDocumentSource({
      contractType,
      documentType,
      procedure,
      financing: documentType === DocumentType.PCAP ? financing : undefined,
      technicalFamily: documentType === DocumentType.PCAP ? "GENERAL_ADMINISTRATIVE" : undefined,
    }),
  }));
}

export function evaluateLB103DocumentaryCoverage(type: string, procedure: TipoProcedimiento, financing: FinancingProfile): {
  status: LB103CoverageState;
  missing: readonly DocumentType[];
} {
  if (!supportsLB103DocumentaryContractType(type)) return { status: "OUTSIDE_ROUTE", missing: LB103_DOCUMENT_TYPES };
  if (type === "SUPPLY" && procedure !== TipoProcedimiento.ABIERTO_SIMPLIFICADO_ABREVIADO) {
    return { status: "OUTSIDE_ROUTE", missing: LB103_DOCUMENT_TYPES };
  }

  const documents = selectLB103DocumentarySources(type, procedure, financing);
  const missing = documents.filter(row => row.selection.status !== "GENERAL_EDITABLE_SELECTED").map(row => row.documentType);
  if (missing.length) return { status: "MODELS_MISSING", missing };
  const pcap = documents.find(row => row.documentType === DocumentType.PCAP)?.selection.selected;
  return { status: pcap?.officialModelClaimed === true && pcap.provenanceRole === "OFFICIAL_MODEL" ? "OFFICIAL_PCAP_REGISTERED" : "DERIVED_PCAP", missing: [] };
}

/** Advises in step 3 even when the case has not yet validated financing. */
export function buildLB103DocumentaryCoverageMatrix() {
  const sources = ["AUTOFINANCED", "EU_FUNDS", "OTHER"] as const;
  const types = ["SUPPLY", "SERVICE", "WORKS", "CONCESSION", "MIXED", "OTHER"] as const;
  return Object.fromEntries(types.map(type => [
    type, Object.fromEntries(Object.values(TipoProcedimiento).map(procedure => [
      procedure, Object.fromEntries(sources.map(financing => [financing, evaluateLB103DocumentaryCoverage(type, procedure, financing)])),
    ])),
  ]));
}
