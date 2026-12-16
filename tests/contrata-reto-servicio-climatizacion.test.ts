import { mkdtempSync, rmSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it, vi } from "vitest";
import { projectValidatedServiceExecution } from "../src/application/intake/lb96/ServiceUserDocumentPackageGenerator";
import { createInitialProposal } from "../src/application/intake/lb107/InitialProposalEngine";

const description = "Necesitamos contratar el mantenimiento preventivo y correctivo del sistema de climatización de la sede de formación Mirador por 12 meses. El preventivo se paga mensualmente y el correctivo por hora ejecutada con un tope presupuestario.";

it("no atribuye a un servicio de climatización códigos de motores o informática ni lo trata como suministro", () => {
  const proposal = createInitialProposal(description);
  expect(proposal.contractType.recommended).toBe("SERVICE");
  expect(proposal.objectDraft).toMatch(/^Servicio de mantenimiento preventivo y correctivo/);
  expect(proposal.lots.noDivisionJustificationDraft).not.toContain("ejecución del suministro");
  expect(proposal.cpvCandidates[0]).toMatchObject({code:"50730000-1",suggestedRole:"PRIMARY"});
  expect(proposal.cpvCandidates.every(candidate => ["50730000-1","50700000-2"].includes(candidate.code))).toBe(true);
  expect(proposal.humanValidationRequired).toBe(true);
  const purchase = createInitialProposal("Suministro y adquisición de equipos de aire acondicionado para renovar la climatización de la sede formativa.");
  expect(purchase.contractType.recommended).toBe("SUPPLY");
  expect(purchase.cpvCandidates.some(candidate=>candidate.code.startsWith("507"))).toBe(false);
  expect(createInitialProposal("Servicio anual de mantenimiento de climatización con sustitución de componentes y reparación de averías.").objectDraft).toMatch(/^Servicio anual/);
});

const pricing = "Preventivo: a tanto alzado, 14.400 € sin IVA en 12 cuotas mensuales. Correctivo: máximo de 4.800 € sin IVA; 100 horas estimadas a un precio unitario máximo de 48 € sin IVA.";
const payment = "Preventivo: abono mensual tras conformidad de las tareas programadas. Correctivo: abono por horas realmente ejecutadas tras conformidad del parte, sin mínimo garantizado.";

it("desde un caso virgen, propone abreviado sin cambiarlo para ocultar que falta modelo", async () => {
  const dir=mkdtempSync(join(tmpdir(),"contrata-hvac-"));
  vi.stubEnv("CONTRATA_IA_AUTH_REQUIRED","0");
  vi.stubEnv("CONTRATA_IA_DATA_DIR",dir);
  const {createLB103AuthoritativeServer}=await import("../src/interfaces/lb103/LB103AuthoritativeServer");
  const server=createLB103AuthoritativeServer();
  try {
    await new Promise<void>((resolve,reject)=>{server.once("error",reject);server.listen(0,"127.0.0.1",()=>resolve());});
    const origin="http://127.0.0.1:"+(server.address() as AddressInfo).port;
    async function json(route:string, method="GET", body?:unknown) {
      const result=await fetch(origin+route,{method,headers:{"content-type":"application/json"},body:body===undefined?undefined:JSON.stringify(body)});
      const value=await result.json();
      expect(result.ok, JSON.stringify({route,body,value})).toBe(true);
      return value;
    }
    const created=await json("/api/adaptive/cases","POST",{});
    const caseRoute="/api/adaptive/cases/"+encodeURIComponent(created.caseId);
    expect((await json(caseRoute)).answers).toEqual({});
    const proposal=await json("/api/lb107/initial-proposal","POST",{description});
    expect(proposal.cpvCandidates[0].code).toBe("50730000-1");
    const plan=await json("/api/lb109/procedure-processing","POST",{
      contractType:"SERVICE",pblVatIncludedCents:2_323_200,legalEstimatedValueExVatCents:1_920_000,
      authorityProfile:"OTHER_PUBLIC_ADMINISTRATION",recurrentOrForeseeableNeed:true,artificialSplittingRisk:false,
      allAwardCriteriaFormulaBased:true,judgmentCriteriaPercent:0,processingPreference:"ORDINARY",
    });
    expect(plan.proposedProcedure).toBe("ABIERTO_SIMPLIFICADO_ABREVIADO");
    async function confirm(fieldPath:string,value:unknown) {
      await json(caseRoute+"/universal-evidence","PUT",{fieldPath,value,sourceId:"SIMULACION_HVAC"});
      await json(caseRoute+"/universal-evidence/validate","POST",{fieldPath});
    }
    for (const [fieldPath,value] of Object.entries({
      contractType:"SERVICE",object:proposal.objectDraft,cpvMain:proposal.cpvCandidates[0].code,
      procedure:plan.proposedProcedure,"economic.fundingSource":"AUTOFINANCED",
      "lots.divisionIntoLots":false,
      "lots.noDivisionJustification":"Hipótesis de ensayo: los dos trabajos comparten equipos, registro de incidencias y coordinación en un único centro.",
      baseTenderBudgetCents:1_920_000,"economic.legalEstimatedValueCents":1_920_000,
      "technical.executionLocations":["Sede formativa Mirador (único centro)"],
      "economic.priceDeterminationRegime":pricing,"execution.paymentRegime":payment,
    })) await confirm(fieldPath,value);
    const pre=await json(caseRoute+"/lb103-preflight");
    expect(pre.generationReady).toBe(false);
    expect(pre.blockers.join(" ")).toMatch(/PCAP:/);
    expect(pre.snapshot?.procedure).toBe(plan.proposedProcedure);
    const revised=await json("/api/lb107/initial-proposal","POST",{description:description.replace("Mirador","Encinar")});
    await confirm("object",revised.objectDraft);
    await confirm("technical.executionLocations",["Sede formativa Encinar (único centro)"]);
    const stored=await json(caseRoute+"/universal-evidence");
    expect(stored.evidence["technical.executionLocations"].value).toEqual(["Sede formativa Encinar (único centro)"]);
    expect(stored.evidence["economic.priceDeterminationRegime"].value).toBe(pricing);
    expect(projectValidatedServiceExecution({caseId:created.caseId,updatedAt:created.updatedAt,fields:stored.evidence})).toEqual({
      site:"Sede formativa Encinar (único centro)",payment,
    });
    const paymentField = stored.evidence["execution.paymentRegime"];
    expect(projectValidatedServiceExecution({
      caseId:created.caseId,updatedAt:created.updatedAt,fields:{
        ...stored.evidence,"execution.paymentRegime":{...paymentField,status:"SOURCE_DECLARED",humanValidated:false},
      },
    }).payment).toBe("");
    const changed=await json(caseRoute+"/lb103-preflight");
    expect(changed.snapshot.sha256).not.toBe(pre.snapshot.sha256);
    expect(changed.generationReady).toBe(false);
  } finally {
    await new Promise<void>(resolve=>server.close(()=>resolve()));
    vi.unstubAllEnvs();
    rmSync(dir,{recursive:true,force:true});
  }
});
