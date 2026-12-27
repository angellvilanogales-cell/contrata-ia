import { expect,it } from "vitest";
import { readGuidedServiceCostBreakdown,assertGuidedServiceCostsMatch } from "../src/application/intake/lb96/ServiceAsaGuidedCostBreakdown";
import { serviceD20State,buildServiceD20Evidence } from "../src/application/intake/lb96/ServiceAsaD20Review";
import type { AdaptiveStoredCase } from "../src/infrastructure/operations/lb7/AdaptiveCaseStore";
const evidence=(key:string,value:unknown)=>({key,value,status:"HUMAN_VALIDATED" as const,humanValidationRequired:true,humanValidated:true,humanValidation:{by:"ensayo",at:"2026-12-27"},sources:[{kind:"USER_INPUT" as const,sourceId:"ui:lb108:economic-starting-point"}]});
const base={caseId:"EXP-SIM-GUIDED-COSTS",createdAt:"2026-12-27",updatedAt:"2026-12-27",answers:{}} as AdaptiveStoredCase;
const rows=[{concept:"Costes directos",amountExVatCents:1094400},{concept:"Costes indirectos",amountExVatCents:259200},{concept:"Beneficio industrial",amountExVatCents:86400}];
const fields={baseTenderBudgetCents:evidence("baseTenderBudgetCents",1440000),"economic.pblCostBreakdown":evidence("economic.pblCostBreakdown",rows)};
it("recupera exactamente el beneficio industrial del presupuesto sin solicitarlo de nuevo",()=>{
 expect(readGuidedServiceCostBreakdown(fields)).toEqual({directCents:1094400,indirectCents:259200,otherCents:86400});
 expect(serviceD20State({...base,universalEvidence:fields}).values["service.asaReviewDecisions"]).toMatchObject({budget:{directCents:1094400,indirectCents:259200,otherCents:86400}});
});
it("una corrección de presupuesto no permite reutilizar un desglose viejo de D20 aunque el PBL no cambie",()=>{
 const stale={budget:{directCents:1090000,indirectCents:260000,otherCents:90000,pricingEvidence:"Dato anterior"}};
 const c={...base,universalEvidence:{...fields,"service.asaReviewDecisions":evidence("service.asaReviewDecisions",stale)}};
 expect(serviceD20State(c).values["service.asaReviewDecisions"]).toMatchObject({budget:{directCents:1094400,indirectCents:259200,otherCents:86400,pricingEvidence:"Dato anterior"}});
 expect(()=>buildServiceD20Evidence(c,{"economic.fundingSource":"AUTOFINANCED","service.asaReviewDecisions":stale},"ensayo")).toThrow(/desglose de costes/);
 expect(()=>assertGuidedServiceCostsMatch(fields,stale)).toThrow(/desglose de costes/);
});
it("admite otros gastos y margen separados, no duplica ni adivina etiquetas",()=>{
 const both=[...rows.slice(0,2),{concept:"Otros gastos",amountExVatCents:40000},{concept:"Beneficio industrial",amountExVatCents:46400}];
 expect(readGuidedServiceCostBreakdown({...fields,"economic.pblCostBreakdown":evidence("economic.pblCostBreakdown",both)})?.otherCents).toBe(86400);
 const bad=[...rows,rows[2]];
 expect(readGuidedServiceCostBreakdown({...fields,"economic.pblCostBreakdown":evidence("economic.pblCostBreakdown",bad)})).toBeUndefined();
 expect(readGuidedServiceCostBreakdown({...fields,"economic.pblCostBreakdown":{...fields["economic.pblCostBreakdown"],status:"PROPOSED" as const}})).toBeUndefined();
});
