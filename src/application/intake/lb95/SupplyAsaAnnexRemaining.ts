import type { UniversalEvidenceRecord } from "../lb52/UniversalEvidenceWorkspace";
import { isYes, isNotApplicable, assertConditionalDetail } from "./SupplyAsaConditionalFields";

export const REMAINING_ANNEX_FIELDS = [
  ["lotAllocationRule","Regla objetiva de adjudicación cuando se limite el número de lotes","TEXT"],
  ["otherExecutionConditions","Otras condiciones especiales adicionales a las ya validadas","TEXT"],
  ["essentialConditions","Condiciones calificadas como obligaciones esenciales (art. 211.1.f)","TEXT"],
  ["seriousConditions","Condiciones calificadas como infracción grave (art. 71.2.c)","TEXT"],
  ["subcontractInfringementPenalty","Penalidad por infracción de subcontratación (% del subcontrato, 0 si no se establece)","TEXT"],
  ["subcontractInfringementResolution","Resolución por incumplimiento de la obligación principal en la subcontratación","YES_NO"],
  ["defectiveMinor","Penalidad por incumplimientos leves","TEXT"],
  ["defectiveSerious","Penalidad por incumplimientos graves","TEXT"],
  ["defectiveVerySerious","Penalidad por incumplimientos muy graves","TEXT"],
  ["preparatoryAdvance","Abonos a cuenta por operaciones preparatorias (art. 198.3 LCSP)","YES_NO"],
  ["advanceOperations","Operaciones preparatorias y garantía que asegura los abonos","TEXT"],
  ["advanceProgramme","Programa de trabajo exigido para el abono","TEXT"],
  ["advanceValuation","Criterios y forma de valoración de las operaciones","TEXT"],
  ["advanceAmortization","Plan de amortización de los abonos","TEXT"],
] as const;
export const validatedAnnexValue=(record:UniversalEvidenceRecord,key:string)=> {
  const f=record.fields[key];return f?.status==="HUMAN_VALIDATED"&&f.humanValidated?f.value:undefined;
};
export function supplyCostBreakdownIssue(record:UniversalEvidenceRecord):string|undefined {
  const rows=validatedAnnexValue(record,"economic.pblCostBreakdown"),base=validatedAnnexValue(record,"baseTenderBudgetCents");
  if(!Array.isArray(rows)||!rows.length||rows.some(r=>typeof r?.concept!=="string"||!r.concept.trim()||!Number.isSafeInteger(r?.amountExVatCents)||r.amountExVatCents<0))
    return "Valide el desglose de costes directos, indirectos y otros gastos acreditado; no se deducen porcentajes del catálogo.";
  if(!rows.some(r=>/\bdirectos?\b/i.test(r.concept))||!rows.some(r=>/\bindirectos?\b/i.test(r.concept)))return "Identifique por separado los costes directos e indirectos, consignando cero de forma expresa cuando esté justificado.";
  if(typeof base!=="number"||rows.reduce((s,r)=>s+r.amountExVatCents,0)!==base)
    return "El desglose de costes sin IVA debe sumar exactamente el presupuesto sin IVA.";
}
export function supplyAbnormality(record:UniversalEvidenceRecord):string|undefined {
  const current=validatedAnnexValue(record,"criteria.abnormallyLowTenderParameters");
  const c=validatedAnnexValue(record,"criteria.awardCriteria");
  if(typeof current==="string"&&current.trim()){if(Array.isArray(c)&&c.length>1&&/art[ií]culo 85 RGLCAP/i.test(current))return undefined;return current.trim();}
  if(Array.isArray(c)&&c.length===1&&/^(?:precio|proposici[oó]n econ[oó]mica|oferta econ[oó]mica)$/iu.test(String(c[0]?.nombre).trim()))
    return "Se aplicarán los parámetros objetivos del artículo 85 RGLCAP, sin perjuicio de la audiencia y resolución motivada del artículo 149 LCSP.";
}
export function supplyTieBreak(record:UniversalEvidenceRecord):string {
  const value=validatedAnnexValue(record,"criteria.tieBreakCriteria");
  return typeof value==="string"&&value.trim()?value.trim():"En lo no previsto por los criterios anteriores, se aplicará el régimen supletorio del artículo 147.2 LCSP, incluido en último término el sorteo.";
}
export function remainingAnnexIssues(record:UniversalEvidenceRecord,value:Readonly<Record<string,unknown>>):string|undefined {
  const cost=supplyCostBreakdownIssue(record);if(cost)return cost;
  if(!supplyAbnormality(record))return "Adjudicación: valide los parámetros objetivos de anormalidad aplicables a todos los criterios.";
  const rows=validatedAnnexValue(record,"lots.lots"),divided=validatedAnnexValue(record,"lots.divisionIntoLots")===true;
  const count=Array.isArray(rows)?rows.length:0;
  const max=String(value.maxAwardableLots??"").trim();
  const offer=String(value.maxOfferableLots??"").trim();
  const limit=(v:string)=>/^\d+$/.test(v)&&Number(v)>0&&Number(v)<count;
  if(divided&&(!count||![max,offer].every(v=>/^todos los lotes$/i.test(v)||/^\d+$/.test(v)&&Number(v)>=1&&Number(v)<=count)))return "Lotes: el máximo debe ser todos los lotes o un entero comprendido entre uno y el número de lotes.";
  if(divided&&limit(max)&&isNotApplicable(value.lotAllocationRule))return "Lotes: indique el sistema objetivo para asignar los lotes si se supera el máximo adjudicable (art. 99.4 LCSP).";
  if((!divided||!limit(max))&&!isNotApplicable(value.lotAllocationRule))return "Lotes: no existe limitación de adjudicación que active una regla de reparto.";
  const obligations=validatedAnnexValue(record,"execution.specialExecutionConditions"),consequences=validatedAnnexValue(record,"execution.specialExecutionConditionsConsequences");
  if(Array.isArray(obligations)&&Array.isArray(consequences)&&obligations.length===consequences.length){
    for(const [key,pattern] of [["essentialConditions",/^Obligación contractual esencial:/i],["seriousConditions",/^Incumplimiento grave:/i]] as const){
      const chosen=obligations.filter((_,i)=>pattern.test(String(consequences[i])));
      if(chosen.length&&chosen.some(c=>!String(value[key]).includes(String(c))))return "Condiciones especiales: debe trasladarse la obligación ya validada en D13 a la calificación correspondiente, sin contradicciones.";
      if(!chosen.length&&!isNotApplicable(value[key]))return "Condiciones especiales: la calificación debe validarse primero en D13.";
    }
  }
  if(isYes(value.personalDataTreatment))return "Datos personales: la generación con encargo de tratamiento requiere completar y verificar los apartados 15.A–E (operaciones, colectivos, categorías, disposición y riesgos). No se presume el nivel de riesgo.";
}
export function assertRemainingAnnexChoices(row:Readonly<Record<string,unknown>>) {
  const n=String(row.subcontractInfringementPenalty??"").trim().replace(",",".");
  if(!/^\d+(?:\.\d{1,2})?$/.test(n)||Number(n)>50)throw Error("Subcontratación: indique un porcentaje entre 0 y 50 del importe del subcontrato (art. 215.3 LCSP).");
  const defects=["defectiveMinor","defectiveSerious","defectiveVerySerious"];
  if(!isYes(row.defectivePerformancePenalty)&&defects.some(k=>!isNotApplicable(row[k])))throw Error("Cumplimiento defectuoso: no procede establecer grados si no se prevén penalidades específicas.");
  if(isYes(row.defectivePerformancePenalty)&&defects.every(k=>isNotApplicable(row[k])))throw Error("Cumplimiento defectuoso: concrete al menos un grado de incumplimiento o corrija la decisión.");
  for(const key of ["advanceOperations","advanceProgramme","advanceValuation","advanceAmortization"])assertConditionalDetail(row.preparatoryAdvance,row[key],key);
  if(isYes(row.preparatoryAdvance)&&!/(?:garant[ií]a|aval|cauci[oó]n)/iu.test(String(row.advanceOperations)))throw Error("Abonos a cuenta: indique la garantía que asegura los pagos preparatorios (art. 198.3 LCSP).");
}
