import {describe, expect, it} from "vitest";
import {createInitialProposal} from "../src/application/intake/lb107/InitialProposalEngine";

describe("Control de la propuesta inicial con referentes nuevos de la Junta",()=>{
  // CONTR 2026 180379: limpieza de una sede en Algeciras, CPV 90911200-8.
  it.each([
    "Limpieza periódica de las dependencias, suelos, aseos y cristales de una sede administrativa ficticia. El adjudicatario aporta productos y materiales de limpieza.",
    "Necesitamos contratar la limpieza de un edificio de atención al público, incluidas zonas de tránsito, salas y aseos, con material a cargo de la empresa.",
  ])("la prestación principal es limpieza, no compra de materiales: %s",description=>{
    const proposal=createInitialProposal(description);
    expect(proposal.contractType.recommended).toBe("SERVICE");
    expect(proposal.objectDraft).toMatch(/^Servicio de limpieza/);
    expect(proposal.cpvCandidates[0]?.code).toBe("90911200-8");
    expect(proposal.cpvCandidates.every(candidate=>["90911200-8","90919200-4","90911300-9"].includes(candidate.code))).toBe(true);
    expect(proposal.humanValidationRequired).toBe(true);
  });

  // CONTR/2026/137523: material general / papelería corporativa / papel de fotocopiadora.
  it("distingue la compra de papelería sin duplicar título ni sugerir remolques",()=>{
    const proposal=createInitialProposal("Suministro de material de oficina y papelería de carácter general y corporativo en dos lotes: sobres de oficina y carpetas impresas.");
    expect(proposal.contractType.recommended).toBe("SUPPLY");
    expect(proposal.objectDraft).toMatch(/^Suministro de material/);
    expect(proposal.cpvCandidates.every(candidate=>candidate.code.startsWith("3019"))).toBe(true);
    expect(proposal.cpvCandidates.map(candidate=>candidate.code)).toContain("30192000-1");
    expect(proposal.cpvCandidates.map(candidate=>candidate.code)).toContain("30199700-7");
  });

  it("no cambia a servicio una compra de equipos para limpieza de edificios",()=>{
    const proposal=createInitialProposal("Suministro de equipos y productos de limpieza de edificios administrativos para uso del personal propio.");
    expect(proposal.contractType.recommended).toBe("SUPPLY");
    expect(proposal.cpvCandidates.some(candidate=>candidate.code.startsWith("909"))).toBe(false);
  });
});
