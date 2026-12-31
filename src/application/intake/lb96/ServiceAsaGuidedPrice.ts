import type { UniversalEvidenceRecord } from "../lb52/UniversalEvidenceWorkspace";

export type ServicePriceBasis = "FIXED_ONLY" | "UNIT_ONLY" | "FIXED_AND_UNIT";
export type ServiceComparisonUnit={label:string;unit:string;quantity:number};
export const SERVICE_AGGREGATE_RATIO_METHOD="Para las ofertas admitidas, la puntuación del precio es el máximo de puntos del criterio multiplicado por el menor importe de referencia sin IVA admitido y dividido por el importe de referencia sin IVA de la oferta. Los importes deben ser positivos. Se redondea a dos decimales.";
export type ServiceGuidedPrice = {points:number;method:string;basis:ServicePriceBasis;comparisonMode?:"AGGREGATE_RATIO"|"COMPONENTS";units?:ServiceComparisonUnit[]};

function code(value:string){return value.trim().normalize("NFC").toLocaleLowerCase("es");}

export function parseServiceComparisonUnits(value:unknown):ServiceComparisonUnit[]{
  const message="Vuelva al paso 3 (criterios de adjudicación): confirme las unidades estimadas, una línea por prestación: nombre | unidad | cantidad entera positiva.";
  if(typeof value!=="string"||!value.trim()||value.length>4000)throw new Error(message);
  const rows=value.trim().split(/\r?\n/u);
  if(rows.length>12)throw new Error(message);
  const seen=new Set<string>();
  return rows.map(line=>{
    const [label,unit,count,...rest]=line.split("|").map(x=>x.trim());
    if(!label||!unit||rest.length||!count||!/^\d{1,9}$/u.test(count)||Number(count)<1||seen.has(code(label)))throw new Error(message);
    seen.add(code(label));
    return {label,unit,quantity:Number(count)};
  });
}

export function assertGuidedComparisonUnits(guide:ServiceGuidedPrice,components:readonly {label:string;mode:string;unit?:string;quantity?:number}[]) {
  if(!guide.units)return;
  const unitRows=components.filter(row=>row.mode==="UNIT");
  const matches=(a:ServiceComparisonUnit,b:(typeof unitRows)[number])=>code(a.label)===code(b.label)&&!!b.unit&&code(a.unit)===code(b.unit)&&a.quantity===b.quantity;
  if(unitRows.length!==guide.units.length||guide.units.some(a=>!unitRows.some(b=>matches(a,b)))){
    throw new Error("Las unidades de D20 no coinciden con las cantidades validadas en Criterios de adjudicación. Corrija las prestaciones o vuelva al paso 3 a confirmar nombres, unidades y cantidades.");
  }
}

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
  const result:ServiceGuidedPrice={points:c.ponderacion,method:c.formulaOrMethod.trim(),basis:c.servicePriceBasis};
  if(result.basis==="FIXED_ONLY")return result;
  if(c.servicePriceComparisonMode!=="AGGREGATE_RATIO"&&c.servicePriceComparisonMode!=="COMPONENTS"){
    throw new Error("Vuelva al paso 3 (criterios de adjudicación): confirme si se puntúa el importe agregado o los precios por componentes.");
  }
  if(c.servicePriceComparisonMode==="AGGREGATE_RATIO"&&result.method!==SERVICE_AGGREGATE_RATIO_METHOD){
    throw new Error("Vuelva al paso 3 (criterios de adjudicación): la regla agregada debe utilizar el importe de referencia, sin cantidades escritas por separado.");
  }
  return {...result,comparisonMode:c.servicePriceComparisonMode,units:parseServiceComparisonUnits(c.servicePriceQuantityLines)};
}
