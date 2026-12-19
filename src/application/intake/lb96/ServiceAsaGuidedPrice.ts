import type { UniversalEvidenceRecord } from "../lb52/UniversalEvidenceWorkspace";

export type ServicePriceBasis = "FIXED_ONLY" | "UNIT_ONLY" | "FIXED_AND_UNIT";
export type ServiceGuidedPrice = {points:number;method:string;basis:ServicePriceBasis};

export function readServiceGuidedPrice(fields:UniversalEvidenceRecord["fields"]):ServiceGuidedPrice|null {
  const criteria=fields["criteria.awardCriteria"];
  if(!criteria)return null; // Independent pilot drafts have no guided price criterion.
  if(criteria.status!=="HUMAN_VALIDATED"||!criteria.humanValidated||!criteria.humanValidation?.by||!criteria.humanValidation.at||!Array.isArray(criteria.value)){
    throw new Error("Vuelva al paso 3 (criterios de adjudicación): falta validar la fórmula de precio guiada.");
  }
  const prices=criteria.value.filter(x=>x&&typeof x==="object"&&(x.kind==="COST"||x.nombre==="Precio"));
  const c=prices[0];
  if(prices.length!==1||!c||c.evaluableMedianteFormula!==true||!Number.isInteger(c.ponderacion)||typeof c.formulaOrMethod!=="string"||!c.formulaOrMethod.trim()
    ||!["FIXED_ONLY","UNIT_ONLY","FIXED_AND_UNIT"].includes(c.servicePriceBasis)){
    throw new Error("Vuelva al paso 3 (criterios de adjudicación): confirme un criterio automático de precio, su fórmula y si la oferta es fija, unitaria o combina ambas.");
  }
  return {points:c.ponderacion,method:c.formulaOrMethod.trim(),basis:c.servicePriceBasis};
}
