import type { UniversalEvidenceRecord } from "../lb52/UniversalEvidenceWorkspace";

export type GuidedPcapBlock="processing"|"authorization"|"subcontracting";
export type GuidedPcapIssue={block:GuidedPcapBlock;detail:string};
type Fields=UniversalEvidenceRecord["fields"];
function validated(fields:Fields,key:string) {
  const x=fields[key];
  return x?.status==="HUMAN_VALIDATED"&&x.humanValidated&&x.humanValidation?.by&&x.humanValidation.at?x.value:undefined;
}
function text(fields:Fields,key:string){
  const v=validated(fields,key);
  return typeof v==="string"?v.trim():"";
}
function decision(fields:Fields,key:string){
  const v=validated(fields,key);
  return typeof v==="boolean"?v:undefined;
}
export function serviceUrgencyDate(value:string):string{
  if(!/^\d{4}-\d{2}-\d{2}$/u.test(value))return "";
  const d=new Date(value+"T00:00:00Z");
  return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===value?value.split("-").reverse().join("/"):"";
}
export function readServiceGuidedPcap(fields:Fields){
  const issues:GuidedPcapIssue[]=[];
  const issue=(block:GuidedPcapBlock,detail:string)=>issues.push({block,detail});
  const reading=validated(fields,"processing.processingType");
  const mode=reading==="ORDINARIA"||reading==="URGENTE"?reading:undefined;
  const urgencyDate=mode==="URGENTE"?serviceUrgencyDate(text(fields,"service.urgencyResolutionDate")):"";
  if(!mode)issue("processing","Anexo I §5: confirme la tramitación del expediente en Procedimiento.");
  else if(mode==="URGENTE"&&!urgencyDate)issue("processing","Anexo I §5: falta la fecha de la resolución de urgencia. Complete ese dato en Procedimiento, no en D20.");
  const required=decision(fields,"service.professionalAuthorizationRequired");
  const authorizationText=text(fields,"service.professionalAuthorizationText");
  if(required===undefined||!authorizationText)issue("authorization","Anexo I §6: confirme la decisión de habilitación y su texto en Aptitud.");
  const critical=decision(fields,"service.criticalTasksRequired");
  const disclosure=decision(fields,"service.subcontractingOfferDisclosureRequired");
  const rules={
    general:text(fields,"execution.subcontractingRegime"),
    critical:text(fields,"execution.subcontractingCriticalTasks"),
    disclosure:text(fields,"execution.subcontractingPriorOfferDisclosure"),
    communication:text(fields,"execution.subcontractingCommunicationRegime"),
    payments:text(fields,"execution.subcontractingPaymentControlRegime"),
  };
  if(critical===undefined||disclosure===undefined||Object.values(rules).some(t=>!t)){
    issue("subcontracting","Anexo I §9: confirme en Subcontratación las tareas críticas, la información de oferta y los textos revisados.");
  }
  return {mode,urgencyDate,authorization:required!==undefined&&authorizationText?{required,text:authorizationText}:null,
    subcontracting:{critical,disclosure,rules},issues};
}
