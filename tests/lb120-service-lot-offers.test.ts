import { expect,it } from "vitest";
import { mkdirSync,writeFileSync,readFileSync } from "node:fs";
import { join } from "node:path";
import {buildServiceLotOfferEvidence,parseServiceLotOffers,serviceLotOfferState,checkServiceLotOffer} from "../src/application/intake/lb96/ServiceAsaLotOffers";
import {renderServiceLotOfferForms} from "../src/application/intake/lb96/ServiceAsaDraftPackage";
import {readOdtZip} from "../src/application/intake/lb23/OdtPackageCodec";
import {auditDocumentHyphenation} from "../src/application/intake/lb105/DocumentTypography";
import type {UniversalEvidenceRecord} from "../src/application/intake/lb52/UniversalEvidenceWorkspace";
const {facts:simulatedLotFacts,review:v}=JSON.parse(readFileSync("tests/fixtures/service-lot-lentisco.json","utf8"));
const fields=(values:Record<string,unknown>):UniversalEvidenceRecord["fields"]=>Object.fromEntries(Object.entries(values).map(([key,value])=>[key,{key,value,status:"HUMAN_VALIDATED",humanValidated:true,humanValidationRequired:true,humanValidation:{by:"simulación",at:"2026-12-31"},sources:[{kind:"USER_INPUT",sourceId:"SIMULACION"}]}]));
const f=fields(simulatedLotFacts);
const record=(values=f)=>({caseId:"EXP-LENTISCO-001",fields:values,updatedAt:"2026-12-31"});
it("no altera los hechos y conserva los precios separados por lote",()=>{
 const evidence=buildServiceLotOfferEvidence(f,v,"simulación");
 const saved={...f,...evidence};
 expect(serviceLotOfferState(saved)).toMatchObject({available:true,current:true,formsReady:true,productionReady:false});
 expect(saved["lots.pblAllocations"]).toEqual(f["lots.pblAllocations"]);
 expect(serviceLotOfferState({...saved,...fields({durationMonths:24})})).toMatchObject({stale:true,formsReady:false});
 expect(serviceLotOfferState({...saved,...fields({need:"Otra justificación"})})).toMatchObject({current:true,formsReady:true});
});
it("valida el límite, la regla objetiva, la integradora y el céntimo de cada lote",()=>{
 expect(()=>parseServiceLotOffers(f,{...v,allocationRule:""})).toThrow(/regla objetiva/);
 expect(()=>parseServiceLotOffers(f,{...v,maxOfferableLots:1,maxAwardableLots:2})).toThrow(/no puede superar/);
 expect(()=>parseServiceLotOffers({...f,...fields({"lots.maxAwardableLots":2})},v)).toThrow(/contradice/);
 expect(()=>parseServiceLotOffers(f,{...v,rows:[v.rows[0],v.rows[0]]})).toThrow(/ajeno o repetido/);
 const swapped=JSON.parse(JSON.stringify(v));swapped.rows[1].components[0].amountCents++;
 expect(()=>parseServiceLotOffers(f,swapped)).toThrow(/Lote 2.*base sin IVA/);
 const integrated={...f,...buildServiceLotOfferEvidence(f,{...v,integratedOffers:true},"simulación")};
 expect(serviceLotOfferState(integrated)).toMatchObject({current:true,formsReady:false});
 expect(()=>renderServiceLotOfferForms(record(integrated))).toThrow(/integradoras/);
});
it("ensaya ofertas ciegas: cantidad del periodo inicial, tarifa máxima y lote ajeno",()=>{
 const [a,b]=parseServiceLotOffers(f,v).rows;
 expect(checkServiceLotOffer(a!.components,{rows:[{label:"Preventivo anual",offeredCents:1800000},{label:"Correctivo",offeredCents:4500}],declaredComparisonCents:2250000})).toMatchObject({consistent:true,comparisonCents:2250000});
 expect(checkServiceLotOffer(a!.components,{rows:[{label:"Preventivo anual",offeredCents:1800000},{label:"Correctivo",offeredCents:4500}],declaredComparisonCents:2025000}).errors.join()).toContain("periodo inicial");
 expect(checkServiceLotOffer(a!.components,{rows:[{label:"Preventivo anual",offeredCents:1700000},{label:"Correctivo",offeredCents:5001}],declaredComparisonCents:2200100}).errors.join()).toContain("Correctivo");
 expect(()=>checkServiceLotOffer(b!.components,{rows:[{label:"Correctivo",offeredCents:4500}],declaredComparisonCents:4500})).toThrow(/ajena/);
});
it("crea una ficha ODT reproducible, con tablas, límites, pendiente en rojo y no publicable",()=>{
 const saved={...f,...buildServiceLotOfferEvidence(f,v,"simulación")},r=record(saved);
 const doc=renderServiceLotOfferForms(r);
 expect(renderServiceLotOfferForms(r).sha256).toBe(doc.sha256);
 expect(auditDocumentHyphenation(doc.bytes)).toEqual([]);
 const entries=readOdtZip(doc.bytes),xml=Buffer.from(entries.find(e=>e.name==="content.xml")!.bytes).toString();
 expect(xml).toContain("NO PUBLICABLE");expect(xml).toContain("10.5pt");expect(xml).toContain('fo:text-align="justify"');
 expect(xml).toContain("#C00000");expect(xml).toContain("#000000");
 const visible=xml.replace(/<[^>]+>/g," ");
 expect(visible).toContain("23.750,00");expect(visible).toContain("16.250,00");expect(visible).toContain("Cantidad estimada: 100; unidad: hora");
 expect(xml.match(/<table:table table:name=/g)).toHaveLength(2);
 expect(visible.indexOf("Correctivo")).toBeLessThan(visible.indexOf("Lote 2 · Limpieza"));
 expect(visible.indexOf("Limpieza anual")).toBeGreaterThan(visible.indexOf("Lote 2 · Limpieza"));
 const out=process.env.CONTRATA_LOT_FORM_OUT;if(out){mkdirSync(out,{recursive:true});writeFileSync(join(out,doc.fileName),doc.bytes);}
});
it("simula tres lotes de formación, dos con el mismo CPV, tipos de IVA distintos y límite de VE por un céntimo",()=>{
 const definitions=[{id:"F1",name:"Lote 1",description:"Formación en aplicaciones ofimáticas"},{id:"F2",name:"Lote 2",description:"Formación en competencias digitales"},{id:"F3",name:"Lote 3",description:"Apoyo logístico"}];
 const cpv=["80533100-0","80533100-0","79952000-2"];
 const economics=[{initialNetCents:1900000,vatCents:0,optionsCents:0},{initialNetCents:1900000,vatCents:0,optionsCents:0},{initialNetCents:2000000,vatCents:420000,optionsCents:199999}].map(x=>({...x,extensionsCents:0,modificationsCents:0,otherCents:0,estimatedValueCents:x.initialNetCents+x.optionsCents}));
 const facts={...simulatedLotFacts,object:"Actividades formativas y apoyo logístico de ensayo",cpvMain:cpv[0],
  baseTenderBudgetCents:5800000,"economic.initialVatAmountCents":420000,"economic.initialPblVatIncludedCents":6220000,"economic.optionsAmountExVatCents":199999,"economic.legalEstimatedValueCents":5999999,
  "lots.lots":definitions,"lots.cpvAssignments":definitions.map((l,i)=>({lotId:l.id,lot:l.name,cpvCodes:[cpv[i]],cpvs:[{code:cpv[i],officialDescription:i<2?"Servicios de formación informática":"Servicios de eventos"}]})),
  "lots.pblAllocations":definitions.map((l,i)=>({lotId:l.id,lot:l.name,pblVatIncludedCents:economics[i]!.initialNetCents+economics[i]!.vatCents,economics:economics[i]}))
 };
 const input={maxOfferableLots:3,maxAwardableLots:3,restrictionJustification:"",allocationRule:"",integratedOffers:false,rows:definitions.map((l,i)=>({lotId:l.id,components:[{label:l.description,mode:"FIXED",amountCents:economics[i]!.initialNetCents,paymentCondition:"Abono previa conformidad del servicio."}]}))};
 const factsFields=fields(facts),saved={...factsFields,...buildServiceLotOfferEvidence(factsFields,input,"simulación")};
 expect(serviceLotOfferState(saved)).toMatchObject({formsReady:true,productionReady:false});
 const doc=renderServiceLotOfferForms(record(saved));
 expect(Buffer.from(readOdtZip(doc.bytes).find(x=>x.name==="content.xml")!.bytes).toString().match(/<table:table table:name=/g)).toHaveLength(3);
 const updated=structuredClone(facts);updated["economic.optionsAmountExVatCents"]++;updated["economic.legalEstimatedValueCents"]++;updated["lots.pblAllocations"][2]!.economics.optionsCents++;updated["lots.pblAllocations"][2]!.economics.estimatedValueCents++;
 expect(serviceLotOfferState({...saved,...fields(updated)})).toMatchObject({available:false,formsReady:false,stale:true});
 expect(()=>buildServiceLotOfferEvidence(fields(updated),input,"simulación")).toThrow(/procedimiento abreviado/);
});
it("recupera respuestas anteriores tras un cambio de base, pero no emite una ficha vieja",()=>{
 const saved={...f,...buildServiceLotOfferEvidence(f,v,"simulación")};
 const changed=structuredClone(simulatedLotFacts);changed.baseTenderBudgetCents+=1;changed["economic.initialPblVatIncludedCents"]+=1;changed["economic.legalEstimatedValueCents"]+=1;
 changed["lots.pblAllocations"][1].pblVatIncludedCents+=1;changed["lots.pblAllocations"][1].economics.initialNetCents+=1;changed["lots.pblAllocations"][1].economics.estimatedValueCents+=1;
 const state=serviceLotOfferState({...saved,...fields(changed)});
 expect(state).toMatchObject({available:true,current:false,formsReady:false,stale:true,previousValues:{rows:v.rows}});
});
