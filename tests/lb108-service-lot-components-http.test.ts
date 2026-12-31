import {expect,it,vi} from "vitest";
import {mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import type {AddressInfo} from "node:net";
it("reconcilia en LB108/LB109 HTTP y muestra en D20 los importes por lote sin habilitar una terna falsa",async()=>{
 const folder=mkdtempSync(join(tmpdir(),"contrata-http-lots-"));
 vi.stubEnv("CONTRATA_IA_AUTH_REQUIRED","0");
 vi.stubEnv("CONTRATA_IA_SERVICE_ASA_DRAFT","1");
 vi.stubEnv("CONTRATA_IA_DATA_DIR",folder);vi.resetModules();
 const {createLB103AuthoritativeServer}=await import("../src/interfaces/lb103/LB103AuthoritativeServer");
 const server=createLB103AuthoritativeServer();
 try{
  await new Promise<void>((ok,fail)=>{server.once("error",fail);server.listen(0,"127.0.0.1",()=>ok());});
  const base="http://127.0.0.1:"+(server.address() as AddressInfo).port;
  const call=(path:string,data?:unknown,method="POST")=>fetch(base+path,data===undefined?undefined:{method,headers:{"content-type":"application/json"},body:JSON.stringify(data)});
  const d=await call("/api/lb108/economic-starting-point",{startingPoint:"KNOWN_CREDIT_LIMIT",contractType:"SERVICE",grossCreditLimitCents:5781686,contractBudgetVatIncludedCents:5781686,vatRatePercent:0,creditScope:"INITIAL_PERIOD",initialDurationMonths:12,extensionMonths:0,plannedModificationPercent:0,optionsAmountExVatCents:218314,otherEstimatedValueComponentsCents:0,valuationEvidence:"Estudio de costes ficticio.",lotPblAllocations:[{lotId:"L-A",lot:"Lote A",pblVatIncludedCents:4120437},{lotId:"L-B",lot:"Lote B",pblVatIncludedCents:1661249}],serviceLotEconomicMode:"PROPORTIONAL_COMPONENTS"});
  expect(d.status).toBe(200);const r=await d.json(),b=r.budget,v=r.estimatedValue;
  expect(v.legalEstimatedValueCents).toBe(6000000);
  expect(b.lotPblAllocations.reduce((s:number,l:any)=>s+l.economics.estimatedValueCents,0)).toBe(6000000);
  const p=await call("/api/lb109/procedure-processing",{contractType:"SERVICE",legalEstimatedValueExVatCents:v.legalEstimatedValueCents,pblVatIncludedCents:b.baseTenderBudgetVatIncludedCents,authorityProfile:"OTHER_PUBLIC_ADMINISTRATION",annexIvService:false,intellectualService:false,recurrentOrForeseeableNeed:true,artificialSplittingRisk:false,allAwardCriteriaFormulaBased:true,judgmentCriteriaPercent:0,processingPreference:"ORDINARY"});
  expect(p.status).toBe(200);expect((await p.json()).proposedProcedure).toBe("ABIERTO_SIMPLIFICADO");
  const created=await call("/api/adaptive/cases",{});expect(created.ok).toBe(true);const {caseId}=await created.json(),prefix="/api/adaptive/cases/"+caseId,root=prefix+"/universal-evidence";
  const evidence:Record<string,unknown>={contractType:"SERVICE",procedure:"ABIERTO_SIMPLIFICADO_ABREVIADO","lots.divisionIntoLots":true,cpvMain:"90911200-8","lots.lots":[{id:"L-A",name:"Lote A",description:"Limpieza"},{id:"L-B",name:"Lote B",description:"Mantenimiento"}],"lots.cpvAssignments":[{lotId:"L-A",lot:"Lote A",cpvCodes:["90911200-8"],cpvs:[{code:"90911200-8",officialDescription:"Limpieza de edificios"}]},{lotId:"L-B",lot:"Lote B",cpvCodes:["50730000-1"],cpvs:[{code:"50730000-1",officialDescription:"Mantenimiento"}]}],"lots.pblAllocations":b.lotPblAllocations,baseTenderBudgetCents:b.baseTenderBudgetExVatCents,"economic.initialVatAmountCents":b.vatAmountCents,"economic.initialPblVatIncludedCents":b.baseTenderBudgetVatIncludedCents,"economic.extensionAmountExVatCents":v.extensionsCents,"economic.modificationAmountExVatCents":v.plannedModificationsCents,"economic.optionsAmountExVatCents":v.optionsCents,"economic.otherEstimatedValueComponentsCents":v.otherComponentsCents,"economic.legalEstimatedValueCents":v.legalEstimatedValueCents};
  for(const [fieldPath,value] of Object.entries(evidence)){
    const declare=await call(root,{fieldPath,value,sourceId:"SIMULACION_HTTP"},"PUT");
    expect(declare.status,await declare.clone().text()).toBe(200);
    const validate=await call(root+"/validate",{fieldPath});
    expect(validate.status,await validate.clone().text()).toBe(200);
  }
  const stateResponse=await call(prefix+"/lb120-service-review");expect(stateResponse.ok,await stateResponse.clone().text()).toBe(true);
  const state=await stateResponse.json();expect(state).toMatchObject({compatible:false,productionReady:false,lotReadiness:{active:true,economicReady:true,setupReady:false,aggregateEstimatedValueCents:6000000,asaEligibleByAmount:false,productionReady:false}});
  expect(state.lotReadiness.lots[0].economics.estimatedValueCents).toBeGreaterThan(0);
  expect(state.lotReadiness.issues.join(" ")).toContain("no es aplicable la modalidad abreviada");
 } finally {server.closeAllConnections();await new Promise<void>(ok=>server.close(()=>ok()));rmSync(folder,{recursive:true,force:true});vi.unstubAllEnvs();}
},30000);
