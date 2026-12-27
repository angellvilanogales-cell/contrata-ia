import { expect, it } from "vitest";
import { buildServiceD20Evidence, serviceD20Revision, serviceD20State, SERVICE_ASA_D20_RECORD } from "../src/application/intake/lb96/ServiceAsaD20Review";
import type { AdaptiveStoredCase } from "../src/infrastructure/operations/lb7/AdaptiveCaseStore";
import { LB120_SERVICE_REVIEW_SCRIPT } from "../src/interfaces/lb103/LB120ServiceReviewScript";

const base:AdaptiveStoredCase={caseId:"EXP-D20-SERVICE-01",answers:{},createdAt:"2026-12-18",updatedAt:"2026-12-18"};

it("valida el perfil de servicios sin modificar un expediente de suministros ni aceptar campos ajenos",()=>{
  expect(new Function(LB120_SERVICE_REVIEW_SCRIPT)).toBeTypeOf("function");
  const c={...base,answers:{__lb103:{contractType:"SUPPLY"}}} as AdaptiveStoredCase;
  expect(()=>buildServiceD20Evidence(c,{object:"No debe sobreescribirse"},"test")).toThrow(/no corresponde/);
  expect(()=>buildServiceD20Evidence(base,{"closure.finalConsentRecord":{}},"test")).toThrow(/campo no admitido/);
  const fields=buildServiceD20Evidence(base,{"economic.fundingSource":"AUTOFINANCED",object:"Mantenimiento", "technical.executionLocations":["Centro Olivo"]},"test");
  const s={...base,universalEvidence:fields};
  expect(serviceD20State(s)).toMatchObject({selected:true,compatible:true,productionReady:false});
  expect(fields.object?.humanValidation?.by).toBe("test");
  expect(buildServiceD20Evidence(s,{object:"Mantenimiento"},"otra persona").object).toBe(fields.object);
  const changed=buildServiceD20Evidence(s,{"technical.executionLocations":["Centro Madroño"]},"test");
  expect(changed["technical.executionLocations"]?.executionLocationHistory?.retired).toEqual(["Centro Olivo"]);
  expect(serviceD20Revision({...s,universalEvidence:changed})).not.toBe(serviceD20Revision(s));
});

it("no confunde una revisión de borrador de otra versión con la vigente",()=>{
  const fields=buildServiceD20Evidence(base,{"economic.fundingSource":"AUTOFINANCED",object:"Mantenimiento"},"test");
  const active={...base,universalEvidence:fields};
  const rev=serviceD20Revision(active);
  const c={...active,universalEvidence:{...fields,[SERVICE_ASA_D20_RECORD]:{...fields.object!,key:SERVICE_ASA_D20_RECORD,value:{revision:rev,packageSha256:"test-pkg",draftOnly:true}}}};
  expect(serviceD20Revision(c)).toBe(rev);
  expect(serviceD20State(c).review).toMatchObject({packageSha256:"test-pkg",draftOnly:true});
  expect(serviceD20State({...c,universalEvidence:buildServiceD20Evidence(c,{object:"Otro mantenimiento"},"test")}).review).toBeNull();
});

it("recupera costes y criterios confirmados en el recorrido sin dar por válidos datos nuevos",()=>{
  const field=(key:string,value:unknown)=>({key,value,status:"HUMAN_VALIDATED" as const,humanValidationRequired:true,humanValidated:true,humanValidation:{by:"ensayo",at:"2026-12-18"},sources:[{kind:"USER_INPUT" as const,sourceId:"ui:lb108:economic-starting-point"}]});
  const data={
    baseTenderBudgetCents:1440000,
    "economic.pblCostBreakdown":[{concept:"Costes directos",amountExVatCents:1094400},{concept:"Costes indirectos",amountExVatCents:259200},{concept:"Otros gastos",amountExVatCents:86400}],
    "criteria.awardCriteria":[{nombre:"Precio",kind:"COST",ponderacion:85,evaluableMedianteFormula:true},{nombre:"Plazo",kind:"QUALITY",ponderacion:15,evaluableMedianteFormula:true,formulaOrMethod:"15 puntos en dos horas.",objectLinkReason:"Reduce la indisponibilidad."}],
    "execution.specialExecutionConditions":["Control laboral."],
    "execution.specialExecutionConditionsVerification":["Comprobación de partes."],
  };
  const full={...base,universalEvidence:Object.fromEntries(Object.entries(data).map(([k,v])=>[k,field(k,v)]))};
  expect(serviceD20State(full).values["service.asaReviewDecisions"]).toMatchObject({
    budget:{directCents:1094400,indirectCents:259200,otherCents:86400},
    award:{pricePoints:85,quality:[{name:"Plazo",points:15,method:"15 puntos en dos horas.",link:"Reduce la indisponibilidad."}]},
    condition:{text:"Control laboral.",verification:"Comprobación de partes."},
  });
  expect(full.universalEvidence["service.asaReviewDecisions"]).toBeUndefined();
  expect(()=>buildServiceD20Evidence(full,{"economic.fundingSource":"AUTOFINANCED",baseTenderBudgetCents:1439900},"ensayo")).toThrow(/presupuesto validado/);
});

it("exige financiación explícita y no cambia la fuente validada de otro perfil",()=>{
 expect(()=>buildServiceD20Evidence(base,{object:"Servicio"},"test")).toThrow(/Seleccione fondos/);
 const eu={fund:"Programa FSE+ de Andalucía 2021-2027",managementMode:"SHARED_ANDALUCIA",percent:85,operationReference:"SIM-UE-01",obligations:"Control mensual de evidencias simuladas.",prtr:false,prtrMeasures:"",arbitration:false,arbitrationDetails:""};
 expect(()=>buildServiceD20Evidence(base,{"economic.fundingSource":"EU_FUNDS"},"test")).toThrow(/financiación europea/);
 const fields=buildServiceD20Evidence(base,{"economic.fundingSource":"EU_FUNDS","service.asaEuFunding":eu},"test"),stored={...base,universalEvidence:fields};
 expect(serviceD20State(stored)).toMatchObject({funding:"EU_FUNDS",fundingValidated:true,selected:true});
 expect(()=>buildServiceD20Evidence(stored,{"economic.fundingSource":"AUTOFINANCED"},"test")).toThrow(/no coincide/);
 for(const x of [{...eu,fund:"fondos europeos"},{...eu,percent:0},{...eu,percent:100.1},{...eu,percent:80.12345},{...eu,fund:"MRR",prtr:false},{...eu,prtr:true},{...eu,operationReference:"pendiente"},{...eu,arbitration:true}])expect(()=>buildServiceD20Evidence(base,{"economic.fundingSource":"EU_FUNDS","service.asaEuFunding":x},"test")).toThrow();
});
