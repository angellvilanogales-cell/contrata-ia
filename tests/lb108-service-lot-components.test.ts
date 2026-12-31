import {describe,expect,it} from "vitest";
import {evaluateEconomicStartingPoint,type KnownCreditInput} from "../src/application/intake/lb108/EconomicStartingPointEngine";
import {evaluateProcedureAndProcessing} from "../src/application/intake/lb109/ProcedureAndProcessingEngine";
import {assessServiceAsaLotSetup} from "../src/application/intake/lb96/ServiceAsaLotReadiness";
import type {UniversalEvidenceRecord} from "../src/application/intake/lb52/UniversalEvidenceWorkspace";
import {LB108_ECONOMIC_STARTING_POINT_SCRIPT} from "../src/interfaces/lb103/LB108EconomicStartingPointScript";
const input:KnownCreditInput={startingPoint:"KNOWN_CREDIT_LIMIT",contractType:"SERVICE",grossCreditLimitCents: 5_781_686,contractBudgetVatIncludedCents:5_781_686,vatRatePercent:0,creditScope:"INITIAL_PERIOD",initialDurationMonths:12,extensionMonths:0,plannedModificationPercent:0,optionsAmountExVatCents:218313,otherEstimatedValueComponentsCents:0,valuationEvidence:"Estudio de costes ficticio contrastado.",lotPblAllocations:[{lotId:"L-A",lot:"Lote A",pblVatIncludedCents:4_120_437},{lotId:"L-B",lot:"Lote B",pblVatIncludedCents:1_661_249}],serviceLotEconomicMode:"PROPORTIONAL_COMPONENTS"};
const fields=(values:Record<string,unknown>):UniversalEvidenceRecord["fields"]=>Object.fromEntries(Object.entries(values).map(([key,value])=>[key,{key,value,status:"HUMAN_VALIDATED",humanValidated:true,humanValidationRequired:true,humanValidation:{by:"simulación",at:"2026-12-27"},sources:[{kind:"USER_INPUT",sourceId:"SIMULACION"}]}]));
const values=(optionsAmount:number)=>{
 const r=evaluateEconomicStartingPoint({...input,optionsAmountExVatCents:optionsAmount}),b=r.budget!,v=r.estimatedValue!;
 return {economic:r,fields:fields({contractType:"SERVICE",procedure:"ABIERTO_SIMPLIFICADO_ABREVIADO","lots.divisionIntoLots":true,cpvMain:"90911200-8","lots.lots":[{id:"L-A",name:"Lote A",description:"Limpieza"},{id:"L-B",name:"Lote B",description:"Mantenimiento"}],"lots.cpvAssignments":[{lotId:"L-A",lot:"Lote A",cpvCodes:["90911200-8"],cpvs:[{code:"90911200-8",officialDescription:"Limpieza de edificios"}]},{lotId:"L-B",lot:"Lote B",cpvCodes:["50730000-1"],cpvs:[{code:"50730000-1",officialDescription:"Mantenimiento"}]}],"lots.pblAllocations":b.lotPblAllocations,baseTenderBudgetCents:b.baseTenderBudgetExVatCents,"economic.initialVatAmountCents":b.vatAmountCents,"economic.initialPblVatIncludedCents":b.baseTenderBudgetVatIncludedCents,"economic.extensionAmountExVatCents":v.extensionsCents,"economic.modificationAmountExVatCents":v.plannedModificationsCents,"economic.optionsAmountExVatCents":v.optionsCents,"economic.otherEstimatedValueComponentsCents":v.otherComponentsCents,"economic.legalEstimatedValueCents":v.legalEstimatedValueCents})};
};
describe("Servicios por lote: desglose exacto y procedimiento",()=>{
 it("propaga el VE global incluyendo opciones al resultado real LB109 y no confunde el PBL con el umbral",()=>{
   for(const [opt,ve,eligible] of [[218313,5999999,true],[218314,6000000,false]] as const){
     const result=values(opt);
     const b=result.economic.budget!,v=result.economic.estimatedValue!;
     expect(v.legalEstimatedValueCents).toBe(ve);
     expect(b.lotPblAllocations.reduce((s,l)=>s+l.economics!.estimatedValueCents,0)).toBe(ve);
     expect(result.economic.procedure.code).toBe(eligible?"OPEN_SIMPLIFIED_ABBREVIATED_REVIEW":"OPEN_SIMPLIFIED_REVIEW");
     expect(evaluateProcedureAndProcessing({contractType:"SERVICE",pblVatIncludedCents:b.baseTenderBudgetVatIncludedCents,legalEstimatedValueExVatCents:v.legalEstimatedValueCents,authorityProfile:"OTHER_PUBLIC_ADMINISTRATION",annexIvService:false,intellectualService:false,recurrentOrForeseeableNeed:true,artificialSplittingRisk:false,allAwardCriteriaFormulaBased:true,judgmentCriteriaPercent:0,processingPreference:"ORDINARY"}).proposedProcedure).toBe(eligible?"ABIERTO_SIMPLIFICADO_ABREVIADO":"ABIERTO_SIMPLIFICADO");
     expect(assessServiceAsaLotSetup(result.fields)).toMatchObject({aggregateEstimatedValueCents:ve,asaEligibleByAmount:eligible,economicReady:true,setupReady:eligible,productionReady:false});
   }
 });
 it("distingue reparto PBL pendiente de otros valores y permite asignaciones específicas sin inferirlas",()=>{
   const p=evaluateEconomicStartingPoint({...input,serviceLotEconomicMode:"PBL_ONLY"});
   expect(p.budget!.lotPblAllocations.every(x=>!x.economics)).toBe(true);
   const detail=[{lotId:"L-A",initialNetCents:4_120_437,vatCents:0,extensionsCents:0,modificationsCents:0,optionsCents:218313,otherCents:0},{lotId:"L-B",initialNetCents:1_661_249,vatCents:0,extensionsCents:0,modificationsCents:0,optionsCents:0,otherCents:0}];
   const r=evaluateEconomicStartingPoint({...input,serviceLotEconomicMode:"EXPLICIT_COMPONENTS",serviceLotEconomics:detail});
   expect(r.budget!.lotPblAllocations[0]!.economics!.optionsCents).toBe(218313);
   expect(r.budget!.lotPblAllocations[1]!.economics!.optionsCents).toBe(0);
   expect(()=>evaluateEconomicStartingPoint({...input,serviceLotEconomicMode:"EXPLICIT_COMPONENTS",serviceLotEconomics:[{...detail[0]!,optionsCents:218312},detail[1]!]})).toThrow(/magnitud global/);
   expect(()=>evaluateEconomicStartingPoint({...input,serviceLotEconomicMode:"EXPLICIT_COMPONENTS",serviceLotEconomics:[detail[0]!,detail[0]!]})).toThrow(/duplicado/);
 });
 it("reconcilia céntimos y no habilita generación física; detecta un VE de lote manipulado",()=>{
   const r=values(218313),allocs=r.economic.budget!.lotPblAllocations;
   const bad=[{...allocs[0]!,economics:{...allocs[0]!.economics!,estimatedValueCents:allocs[0]!.economics!.estimatedValueCents+1}},allocs[1]!];
   const updated={...r.fields,"lots.pblAllocations":{...r.fields["lots.pblAllocations"]!,value:bad}};
   expect(assessServiceAsaLotSetup(updated).issues.join(" ")).toContain("no coincide con base, prórrogas, modificaciones, opciones y otros conceptos");
   const boundary=values(218314);
   const falseVe={...boundary.fields,"economic.legalEstimatedValueCents":{...boundary.fields["economic.legalEstimatedValueCents"]!,value:5999999}};
   const contradictory=assessServiceAsaLotSetup(falseVe);
   expect(contradictory.asaEligibleByAmount).toBeUndefined();expect(contradictory.setupReady).toBe(false);
   expect(()=>evaluateEconomicStartingPoint({...input,lotPblAllocations:[{...input.lotPblAllocations![0]!,pblVatIncludedCents:4_120_438},input.lotPblAllocations![1]!]})).toThrow(/PBL total/);
   expect(()=>evaluateEconomicStartingPoint({...input,lotPblAllocations:[input.lotPblAllocations![0]!,{...input.lotPblAllocations![1]!,lotId:"L-A"}]})).toThrow(/repetir/);
 });
 it("presenta en la interfaz opciones para confirmar propuesta o introducir desglose",()=>{
   for(const item of ["lb108ServiceLotMode","PROPORTIONAL_COMPONENTS","EXPLICIT_COMPONENTS","PBL_ONLY","Valor estimado del lote","readServiceLotEconomics"])expect(LB108_ECONOMIC_STARTING_POINT_SCRIPT).toContain(item);
   expect(()=>new Function(LB108_ECONOMIC_STARTING_POINT_SCRIPT)).not.toThrow();
 });
});
