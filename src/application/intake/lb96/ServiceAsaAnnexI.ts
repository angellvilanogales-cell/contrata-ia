import { createHash } from "node:crypto";
import type { EvidenceField } from "../../../domain/expediente/EvidenceField";
import type { UniversalEvidenceRecord } from "../lb52/UniversalEvidenceWorkspace";
import { annexConfirmed, type AnnexBlock, type AnnexFieldDescriptor, type AnnexValidatedAnswer } from "./ServiceAsaAnnexShared";
import { SERVICE_ASA_ANNEX_EARLY_FIELDS, renderServiceAsaAnnexEarly, validateServiceAsaAnnexEarly } from "./ServiceAsaAnnexEarly";
import { SERVICE_ASA_ANNEX_EXECUTION_FIELDS, renderServiceAsaAnnexExecution, validateServiceAsaAnnexExecution } from "./ServiceAsaAnnexExecution";
import { SERVICE_ASA_ANNEX_DATA_FIELDS, renderServiceAsaAnnexData, validateServiceAsaAnnexData, serviceAsaAnnexDataPending } from "./ServiceAsaAnnexData";

type Fields=UniversalEvidenceRecord["fields"];
type Saved=AnnexValidatedAnswer & {basis:string};
type SavedRows=Record<string,Saved>;
export const SERVICE_ANNEX_I_EVIDENCE="service.annexI";
export const SERVICE_ANNEX_I_DESCRIPTORS:readonly AnnexFieldDescriptor[]=[
  ...SERVICE_ASA_ANNEX_EARLY_FIELDS,...SERVICE_ASA_ANNEX_EXECUTION_FIELDS,...SERVICE_ASA_ANNEX_DATA_FIELDS,
  {key:"ensAdditional",block:"lb119",title:"§6 · Otros requisitos de conformidad ENS",prompt:"¿Se necesitan requisitos adicionales para asegurar la conformidad de los sistemas con el ENS?",help:"Reutilice la categoría y el medio de acreditación ya validados. Concreta únicamente requisitos adicionales proporcionados al sistema y al riesgo; no invente certificaciones ni requisitos técnicos.",legal:"Real Decreto 311/2022, arts. 2 y 38",ensOnly:true,
   options:[{value:"NO",label:"No se exigen requisitos adicionales"},{value:"YES",label:"Sí, especificarlos",detailRequired:true}],detailPrompt:"Requisitos concretos, vinculación con el riesgo y forma de comprobarlos."},
];
if(new Set(SERVICE_ANNEX_I_DESCRIPTORS.map(d=>d.key)).size!==SERVICE_ANNEX_I_DESCRIPTORS.length)throw Error("Hay preguntas duplicadas del Anexo I.");
const get=annexConfirmed;
const obj=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==="object"&&!Array.isArray(x);
const hash=(x:unknown)=>createHash("sha256").update(JSON.stringify(x)).digest("hex");
export function serviceAnnexEligible(fields:Fields){
  const type=get(fields,"contractType"),lots=get(fields,"lots.divisionIntoLots"),proc=get(fields,"procedure"),funding=get(fields,"economic.fundingSource");
  return type==="SERVICE"&&lots===false&&(proc===undefined||proc==="ABIERTO_SIMPLIFICADO_ABREVIADO")&&(funding===undefined||funding==="AUTOFINANCED");
}
const basisFields:Record<AnnexBlock,readonly string[]>={
  lb107:[], lb108:["baseTenderBudgetCents","economic.legalEstimatedValueCents","durationMonths","extensionMonths"],
  lb109:["procedure","processing.processingType","economic.fundingSource","service.tenderOptions"],
  lb110:["procedure","service.tenderOptions","service.professionalAuthorizationRequired","service.professionalAuthorizationText"],
  lb111:["criteria.awardCriteria"], lb112:["guarantees.warrantyPeriodMonths"],
  lb113:["service.executionConsequences"], lb114:["execution.assignmentRegime","execution.assignmentRequirements","execution.subcontractingRegime","service.criticalTasksRequired"],
  lb115:["execution.plannedModificationRegime"], lb116:["economic.priceRevisionRegime"],
  lb117:["durationMonths","extensionMonths","execution.receiptAndAcceptanceRegime","service.guidedPaymentMode","technical.executionLocations"],
  lb118:["technical.technicalRequirements"], lb119:["service.guidedDataScenario","dataProtection.personalDataRegime","security.ensRegime","dataProtection.serverLocationAndSubprocessingRegime","dataProtection.internationalTransferRegime","service.guidedDataFacts"],
};
function basis(d:AnnexFieldDescriptor,fields:Fields){
  return hash(["object","cpvMain","contractType","lots.divisionIntoLots",...basisFields[d.block]].map(k=>[k,get(fields,k)]));
}
function applicable(d:AnnexFieldDescriptor,fields:Fields){
  if(d.processorOnly&&get(fields,"service.guidedDataScenario")!=="PROCESSOR")return false;
  if(d.nonProcessorOnly&&get(fields,"service.guidedDataScenario")==="PROCESSOR")return false;
  if(d.ensOnly&&!["BASIC","MEDIUM","HIGH"].includes(String(get(fields,"service.guidedEnsCategory"))))return false;
  if(d.key==="assignmentGround"&&/^Se admite la cesión/iu.test(String(get(fields,"execution.assignmentRegime")??"")))return false;
  if(d.extensionOnly){const extension=get(fields,"extensionMonths"),duration=get(fields,"durationMonths");if(typeof extension!=="number"||extension<=0||typeof duration!=="number"||duration<2)return false;}
  return true;
}
function saved(fields:Fields):SavedRows {
  const value=get(fields,SERVICE_ANNEX_I_EVIDENCE);
  if(!obj(value))return {};
  return Object.fromEntries(Object.entries(value).flatMap(([k,v])=>obj(v)&&typeof v.choice==="string"&&typeof v.basis==="string"&&(!("detail" in v)||typeof v.detail==="string")?[[k,v as Saved]]:[]));
}
export function parseAnnexAnswer(d:AnnexFieldDescriptor,value:unknown):AnnexValidatedAnswer{
  if(!obj(value)||Object.keys(value).some(k=>k!=="choice"&&k!=="detail"))throw Error(d.title+": seleccione la respuesta.");
  const option=d.options.find(o=>o.value===value.choice);
  if(!option)throw Error(d.title+": seleccione una opción expresa.");
  if(value.detail!==undefined&&typeof value.detail!=="string")throw Error(d.title+": texto inválido.");
  const detail=typeof value.detail==="string"?value.detail.trim():"";
  if(detail.length>3500||/_{3,}|\bSí\s*\/\s*No\b/iu.test(detail))throw Error(d.title+": concrete el texto sin campos sin resolver.");
  if(option.detailRequired&&(!detail||/^(?:no procede|pendiente|por determinar|n\/a|\W+)\.?$/iu.test(detail)))throw Error(d.title+": concrete los datos o la justificación solicitada.");
  return {choice:option.value,...(option.detailRequired&&detail?{detail}:{})};
}
function dataProposal(key:string,fields:Fields):AnnexValidatedAnswer|undefined{
  const f=get(fields,"service.guidedDataFacts");if(!obj(f)||f.dataScenario!=="PROCESSOR")return undefined;
  const text=(k:string)=>typeof f[k]==="string"?(f[k] as string).trim():"";
  const plain:Record<string,string>={annex15Purpose:text("processingPurpose"),annex15Subjects:text("dataSubjectCategories"),annex15Categories:text("personalDataCategories"),annex15Operations:text("processingOperations"),annex15Security:[text("securityMeasuresRegime"),text("incidentAndContinuityRegime"),text("securityContactRegime")].filter(Boolean).join(" ")};
  if(plain[key])return {choice:"CONFIRMED",detail:plain[key]};
  if(key==="annex15Sensitive"&&f.specialCategoryOrCriminalData===false)return {choice:"NO"};
  for(const [q,flag,detail] of [["annex15Servers","serversOrAssociatedServices","serverLocationRegime"],["annex15Subprocessing","subprocessorsForeseen","subprocessorRegime"],["annex15Transfers","internationalTransfers","internationalTransferRegime"]] as const){
    if(q===key&&typeof f[flag]==="boolean")return f[flag]?{choice:"YES",detail:text(detail)}:{choice:"NO"};
  }
  return undefined;
}
export function serviceAnnexState(fields:Fields){
  const active=serviceAnnexEligible(fields),previous=saved(fields);
  const descriptors=active?SERVICE_ANNEX_I_DESCRIPTORS.filter(d=>applicable(d,fields)):[];
  const questions=descriptors.map(d=>{
    let answer:AnnexValidatedAnswer|undefined,stale=false;
    const prior=previous[d.key];
    if(prior){
      if(prior.basis!==basis(d,fields))stale=true;
      else try {answer=parseAnnexAnswer(d,{choice:prior.choice,...(prior.detail===undefined?{}:{detail:prior.detail})});}catch{stale=true;}
    }
    return {...d,answer,stale,proposal:answer?undefined:dataProposal(d.key,fields)};
  });
  const answers=Object.fromEntries(questions.flatMap(q=>q.answer?[[q.key,q.answer]]:[])) as Record<string,AnnexValidatedAnswer>;
  return {active,questions,answers,pending:questions.filter(q=>!q.answer).map(q=>({key:q.key,title:q.title,block:q.block,detail:"Pendiente en Anexo I: "+q.title+" (complete la decisión en su paso de origen)."}))};
}
export function buildServiceAnnexEvidence(fields:Fields,block:unknown,input:unknown,reviewer:string):EvidenceField<unknown>{
  const state=serviceAnnexState(fields);
  if(!state.active||typeof block!=="string"||!obj(input)||!reviewer.trim())throw Error("El expediente no corresponde al perfil de servicios abreviados sin lotes.");
  const questions=state.questions.filter(q=>q.block===block);
  if(!questions.length||Object.keys(input).some(k=>!questions.some(q=>q.key===k)))throw Error("Hay decisiones ajenas al paso o al escenario del contrato.");
  const rows=saved(fields);
  for(const q of questions){
    if(!(q.key in input)){delete rows[q.key];continue;}
    rows[q.key]={...parseAnnexAnswer(q,input[q.key]),basis:basis(q,fields)};
  }
  const combined={...state.answers};for(const q of questions){const row=rows[q.key];if(row)combined[q.key]={choice:row.choice,detail:row.detail};else delete combined[q.key];}
  const facts=get(fields,"service.guidedDataFacts");
  if(obj(facts)&&facts.dataScenario==="PROCESSOR"){
    for(const [key,flag] of [["annex15Servers","serversOrAssociatedServices"],["annex15Subprocessing","subprocessorsForeseen"],["annex15Transfers","internationalTransfers"]] as const){
      const choice=combined[key]?.choice;if(choice&&typeof facts[flag]==="boolean"&&(choice==="YES")!==facts[flag])throw Error("La decisión de "+key+" contradice los hechos ya validados en Datos y seguridad. Corrija allí la decisión de origen.");
    }
    if(combined.annex15Sensitive&&typeof facts.specialCategoryOrCriminalData==="boolean"&&(combined.annex15Sensitive.choice!=="NO")!==facts.specialCategoryOrCriminalData)throw Error("La decisión sobre categorías especiales contradice la validación previa de Datos y seguridad.");
  }
  validateServiceAsaAnnexEarly(combined,fields);validateServiceAsaAnnexExecution(combined,fields);validateServiceAsaAnnexData(combined,fields);
  return {key:SERVICE_ANNEX_I_EVIDENCE,value:rows,status:"HUMAN_VALIDATED",humanValidated:true,humanValidationRequired:true,humanValidation:{by:reviewer,at:new Date().toISOString()},sources:[{kind:"USER_INPUT",sourceId:"ui:"+block+":service-annex-I",note:"Decisiones particulares validadas expresamente; no implican aprobación del expediente."}]};
}
export function renderServiceAnnexI(fields:Fields){
  const state=serviceAnnexState(fields);
  const changes=[...renderServiceAsaAnnexEarly(state.answers,fields),...renderServiceAsaAnnexExecution(state.answers,fields),...renderServiceAsaAnnexData(state.answers,fields)];
  return {changes,answers:state.answers,pending:[...state.pending.map(x=>x.detail),...serviceAsaAnnexDataPending(state.answers,fields).filter(x=>!x.includes("falta validar en Datos y seguridad"))],answered:state.questions.flatMap(q=>q.answer?[
    q.title+": "+q.options.find(o=>o.value===q.answer!.choice)?.label+(q.answer.detail?". "+q.answer.detail:"")]:[])};
}
