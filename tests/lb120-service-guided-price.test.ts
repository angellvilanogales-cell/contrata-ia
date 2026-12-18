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
  expect(serviceD20State(state).values["service.asaReviewDecisions"]).toEqual({budget:{directCents:10000},award:{pricePoints:85,guidedPriceMethod:"Fórmula actual por componentes"}});
  expect(state.universalEvidence!["service.asaReviewDecisions"]?.value).toMatchObject({award:{guidedPriceMethod:"Fórmula anterior"}});
});

it("no presume modalidad en criterios guiados antiguos ni obliga a declarar un criterio en un borrador independiente",()=>{
  expect(readServiceGuidedPrice({})).toBeNull();
  const state=guide("Fórmula antigua");
  expect(()=>readServiceGuidedPrice(state.universalEvidence!)).toThrow(/paso 3.*fórmula y si la oferta/);
  expect(serviceD20State(state).priceGuidanceError).toMatch(/paso 3/);
});
