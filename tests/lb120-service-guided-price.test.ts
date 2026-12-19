import { expect, it } from "vitest";
import { readServiceGuidedPrice } from "../src/application/intake/lb96/ServiceAsaGuidedPrice";
import { serviceD20State } from "../src/application/intake/lb96/ServiceAsaD20Review";
import type { AdaptiveStoredCase } from "../src/infrastructure/operations/lb7/AdaptiveCaseStore";

const key="criteria.awardCriteria";
function guide(method:string,basis?:string):AdaptiveStoredCase{
  return {caseId:"EXP-PRICE-GUIDE-01",answers:{},createdAt:"2026-12-18",updatedAt:"2026-12-18",universalEvidence:{
    [key]:{key,value:[{nombre:"Precio",kind:"COST",ponderacion:85,evaluableMedianteFormula:true,formulaOrMethod:method,servicePriceBasis:basis}],
      status:"HUMAN_VALIDATED",humanValidated:true,humanValidationRequired:true,humanValidation:{by:"ensayo",at:"2026-12-18"},sources:[]},
    "service.asaReviewDecisions":{key:"service.asaReviewDecisions",value:{budget:{directCents:10000},award:{pricePoints:85,guidedPriceMethod:"Fórmula anterior"}},
      status:"HUMAN_VALIDATED",humanValidated:true,humanValidationRequired:true,humanValidation:{by:"ensayo",at:"2026-12-18"},sources:[]},
  }};
}

it("recupera la fórmula actual aunque los puntos no cambien y deja intacta la revisión anterior en disco",()=>{
  const state=guide("Fórmula actual por componentes","FIXED_AND_UNIT");
  expect(readServiceGuidedPrice(state.universalEvidence!)).toEqual({method:"Fórmula actual por componentes",points:85,basis:"FIXED_AND_UNIT"});
  expect(serviceD20State(state).values["service.asaReviewDecisions"]).toEqual({budget:{directCents:10000},award:{pricePoints:85,guidedPriceMethod:"Fórmula actual por componentes",quality:[]}});
  expect(state.universalEvidence!["service.asaReviewDecisions"]?.value).toMatchObject({award:{guidedPriceMethod:"Fórmula anterior"}});
});

it("no presume modalidad en criterios guiados antiguos ni obliga a declarar un criterio en un borrador independiente",()=>{
  expect(readServiceGuidedPrice({})).toBeNull();
  const state=guide("Fórmula antigua");
  expect(()=>readServiceGuidedPrice(state.universalEvidence!)).toThrow(/paso 3.*fórmula y si la oferta/);
  expect(serviceD20State(state).priceGuidanceError).toMatch(/paso 3/);
});

it("recupera la regla de calidad más reciente sin reutilizar la acreditación de una regla distinta",()=>{
  const state=guide("Fórmula de precio estable","FIXED_ONLY");
  const e=state.universalEvidence!;
  const previous={name:"Respuesta",points:15,method:"Compromiso de dos horas",link:"Reduce la indisponibilidad",proof:"Prueba para dos horas"};
  (e[key]!.value as unknown[]).push({nombre:previous.name,kind:"QUALITY",ponderacion:15,evaluableMedianteFormula:true,formulaOrMethod:"Compromiso de una hora",objectLinkReason:previous.link});
  (e["service.asaReviewDecisions"]!.value as {award:Record<string,unknown>}).award.quality=[previous];
  expect(serviceD20State(state).values["service.asaReviewDecisions"]).toMatchObject({award:{quality:[{...previous,method:"Compromiso de una hora",proof:""}]}});
  expect(e["service.asaReviewDecisions"]!.value).toMatchObject({award:{quality:[previous]}});
  previous.method="Compromiso de una hora";previous.proof="Prueba para una hora";
  expect(serviceD20State(state).values["service.asaReviewDecisions"]).toMatchObject({award:{quality:[previous]}});
});

it("recupera pago único y su texto sin reescribir en disco la revisión anterior ni inferir modos antiguos",()=>{
  const state=guide("Fórmula","FIXED_AND_UNIT");
  const e=state.universalEvidence!;
  const save=(key:string,value:unknown)=>{e[key]={...e["criteria.awardCriteria"]!,key,value,sources:[{kind:"USER_INPUT",sourceId:"ui:lb117:execution-receipt-payment"}]};};
  save("execution.paymentRegime","Pago único después de la conformidad final.");
  save("service.priceComponents",[{label:"Preventivo",paymentCondition:"Abono mensual"}]);
  expect(serviceD20State(state).paymentGuidanceError).toMatch(/confirme la modalidad/);
  save("service.guidedPaymentMode","SINGLE");
  expect(serviceD20State(state).values).toMatchObject({"service.paymentType":"Pago único","service.priceComponents":[{label:"Preventivo",paymentCondition:"Pago único después de la conformidad final."}]});
  expect(e["service.priceComponents"]!.value).toEqual([{label:"Preventivo",paymentCondition:"Abono mensual"}]);
  save("service.guidedPaymentMode","SUCCESSIVE");
  expect(serviceD20State(state).values).toMatchObject({"service.paymentType":"Pagos parciales","service.priceComponents":[{label:"Preventivo",paymentCondition:"Abono mensual"}]});
});
