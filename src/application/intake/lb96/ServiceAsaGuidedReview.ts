import type { UniversalEvidenceRecord } from "../lb52/UniversalEvidenceWorkspace";

type Fields=UniversalEvidenceRecord["fields"];
export type GuidedQuality={name:string;points:number;method:string;link:string};
function confirmed(fields:Fields,key:string) {
  const x=fields[key];
  return x?.status==="HUMAN_VALIDATED"&&x.humanValidated&&x.humanValidation?.by&&x.humanValidation.at?x.value:undefined;
}

export function readGuidedQuality(fields:Fields):GuidedQuality[]|null {
  const rows=confirmed(fields,"criteria.awardCriteria");
  if(!Array.isArray(rows))return null;
  const quality=rows.filter(x=>x&&x.kind==="QUALITY");
  if(quality.length>2||quality.some(x=>x.evaluableMedianteFormula!==true||!Number.isInteger(x.ponderacion)||x.ponderacion<=0||
    [x.nombre,x.formulaOrMethod,x.objectLinkReason].some(v=>typeof v!=="string"||!v.trim()))) {
    throw new Error("Vuelva a Criterios de adjudicación: D20 admite hasta dos criterios automáticos de calidad con fórmula, puntos y vinculación validados.");
  }
  return quality.map(x=>({name:x.nombre.trim(),points:x.ponderacion,method:x.formulaOrMethod.trim(),link:x.objectLinkReason.trim()}));
}

export function sameGuidedQuality(a:GuidedQuality,b:GuidedQuality) {
  return a.name===b.name&&a.points===b.points&&a.method===b.method&&a.link===b.link;
}

const paymentModeKey="service.guidedPaymentMode";
export function readGuidedPayment(fields:Fields) {
  const mode=confirmed(fields,paymentModeKey);
  const statement=confirmed(fields,"execution.paymentRegime");
  if(!fields[paymentModeKey]&&!fields["execution.paymentRegime"]?.sources.some(x=>x.sourceId.startsWith("ui:lb117:")))return null;
  if((mode!=="SINGLE"&&mode!=="SUCCESSIVE")||typeof statement!=="string"||!statement.trim()){
    throw new Error("Vuelva a Ejecución, conformidad y pago y confirme la modalidad de pago y su cláusula.");
  }
  return {mode,label:mode==="SINGLE"?"Pago único":"Pagos parciales",statement:statement.trim()} as const;
}
