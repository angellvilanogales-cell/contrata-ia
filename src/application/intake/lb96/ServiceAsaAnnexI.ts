import { parseEqualPayPenalty } from "../lb105/EqualPayLegalOverlay";
import { createHash } from "node:crypto";
import { assertSupplyGuidedDataFacts } from "../lb119/SupplyGuidedDataFacts";
import { evaluateDataProtectionSecurity, type DataProtectionSecurityInput } from "../lb119/DataProtectionSecurityEngine";
import { assertSpecialActivityTableCoverage, evaluateSpecialCategoryDataRegime } from "../lb119/SpecialCategoryDataRegime";
import { suggestSupplyDataOperationIds } from "../lb95/SupplyAsaDataProcessing";
import type { EvidenceField } from "../../../domain/expediente/EvidenceField";
import type { UniversalEvidenceRecord } from "../lb52/UniversalEvidenceWorkspace";
import { annexConfirmed, type AnnexBlock, type AnnexFieldDescriptor, type AnnexValidatedAnswer } from "./ServiceAsaAnnexShared";
import { SERVICE_ASA_ANNEX_EARLY_FIELDS, renderServiceAsaAnnexEarly, validateServiceAsaAnnexEarly } from "./ServiceAsaAnnexEarly";
import { SERVICE_ASA_ANNEX_EXECUTION_FIELDS, renderServiceAsaAnnexExecution, validateServiceAsaAnnexExecution } from "./ServiceAsaAnnexExecution";
import { SERVICE_ASA_ANNEX_DATA_FIELDS, renderServiceAsaAnnexData, validateServiceAsaAnnexData, serviceAsaAnnexDataPending, serviceAsaDataRows } from "./ServiceAsaAnnexData";

type Fields=UniversalEvidenceRecord["fields"];
type Saved=AnnexValidatedAnswer & {basis:string};
type SavedRows=Record<string,Saved>;
export const SERVICE_ANNEX_I_EVIDENCE="service.annexI";
export const SERVICE_ANNEX_I_DESCRIPTORS:readonly AnnexFieldDescriptor[]=[
  ...SERVICE_ASA_ANNEX_EARLY_FIELDS,...SERVICE_ASA_ANNEX_EXECUTION_FIELDS,...SERVICE_ASA_ANNEX_DATA_FIELDS,
  {key:"euConflictPenalty",block:"lb117",title:"§10 · Penalidad específica por conflicto de interés (fondos europeos)",
   prompt:"El modelo europeo tipifica como muy grave no comunicar de inmediato un conflicto de interés sobrevenido y no actuar para impedir su interferencia. ¿Qué cuantía y graduación proporcional se establecen?",
   help:"Solo para contratos con financiación europea. No se repite en otras penalidades. Artículo 192.1 LCSP: cada penalidad no supera el 10 % del precio del contrato sin IVA y el conjunto no supera el 50 %. El órgano debe motivar la proporcionalidad.",
   legal:"Modelo oficial de servicios con fondos europeos, Anexo I §10; artículos 192 y 194 LCSP · https://www.boe.es/buscar/act.php?id=BOE-A-2017-12902#a192",
   options:[{value:"DEFINED",label:"Fijar la cuantía y motivación",detailRequired:true}],
   detailPrompt:"Primera línea: porcentaje (mayor que 0, hasta 10). Segunda línea: graduación, circunstancias, forma de acreditar el incumplimiento y motivación proporcional."},

  {key:"ensAdditional",block:"lb119",title:"§6 · Otros requisitos de conformidad ENS",prompt:"¿Se necesitan requisitos adicionales para asegurar la conformidad de los sistemas con el ENS?",help:"Reutilice la categoría y el medio de acreditación ya validados. Concreta únicamente requisitos adicionales proporcionados al sistema y al riesgo; no invente certificaciones ni requisitos técnicos.",legal:"Real Decreto 311/2022, arts. 2 y 38",ensOnly:true,
   options:[{value:"NO",label:"No se exigen requisitos adicionales"},{value:"YES",label:"Sí, especificarlos",detailRequired:true}],detailPrompt:"Requisitos concretos, vinculación con el riesgo y forma de comprobarlos."},
];
if(new Set(SERVICE_ANNEX_I_DESCRIPTORS.map(d=>d.key)).size!==SERVICE_ANNEX_I_DESCRIPTORS.length)throw Error("Hay preguntas duplicadas del Anexo I.");
const get=annexConfirmed;
const obj=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==="object"&&!Array.isArray(x);
const hash=(x:unknown)=>createHash("sha256").update(JSON.stringify(x)).digest("hex");
export function serviceAnnexEligible(fields:Fields){
  const type=get(fields,"contractType"),lots=get(fields,"lots.divisionIntoLots"),proc=get(fields,"procedure"),funding=get(fields,"economic.fundingSource");
  return type==="SERVICE"&&lots===false&&(proc===undefined||proc==="ABIERTO_SIMPLIFICADO_ABREVIADO")&&(funding===undefined||funding==="AUTOFINANCED"||funding==="EU_FUNDS");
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
  return hash(["object","cpvMain","contractType","lots.divisionIntoLots",...basisFields[d.block],...(d.key==="euConflictPenalty"?["economic.fundingSource"]:[]),...(d.key==="equalPayPenalties"?["baseTenderBudgetCents","durationMonths","extensionMonths","economic.legalEstimatedValueCents"]:[])].map(k=>[k,get(fields,k)]));
}
function applicable(d:AnnexFieldDescriptor,fields:Fields){
  if(d.key==="euConflictPenalty"&&get(fields,"economic.fundingSource")!=="EU_FUNDS")return false;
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
  if(d.key==="equalPayPenalties")parseEqualPayPenalty(detail);
  if(d.key==="euConflictPenalty"){
    const rows=detail.split(/\r?\n/u).map(x=>x.trim()).filter(Boolean),number=rows[0]?.replace(",",".");
    if(rows.length!==2||!/^\d{1,2}(?:\.\d{1,2})?$/u.test(number||"")||Number(number)<=0||Number(number)>10||rows[1]!.length<30)throw Error(d.title+": indique un porcentaje superior a 0 y no superior a 10, y motive la graduación en la segunda línea.");
  }
  return {choice:option.value,...(option.detailRequired&&detail?{detail}:{})};
}
/** D19 is the authoritative source: never ask again for already validated facts. */
export function readServiceDataFacts(fields:Fields):{input?:DataProtectionSecurityInput;error?:string}{
  const scenario=get(fields,"service.guidedDataScenario"),facts=get(fields,"service.guidedDataFacts"),description=get(fields,"dataProtection.processingScenario");
  if(scenario!=="PROCESSOR"){if(obj(facts)&&facts.dataScenario==="PROCESSOR"||typeof description==="string"&&/^Tratamiento por cuenta de la Administración/iu.test(description))return {error:"Anexo I §15: el escenario de exclusión contradice D19. Revise Datos y seguridad."};return {};}
  try{
    const input=get(fields,"service.guidedDataFacts");assertSupplyGuidedDataFacts(input);
    if(input.dataScenario!=="PROCESSOR")throw Error("El escenario no coincide con los hechos validados.");
    const r=evaluateDataProtectionSecurity(input);
    const pairs=[["dataProtection.processingScenario",r.processingScenario],["dataProtection.personalDataRegime",r.personalDataRegime],["dataProtection.processorAgreementRegime",r.processorAgreementRegime],["dataProtection.serverLocationAndSubprocessingRegime",r.serverLocationAndSubprocessingRegime],["dataProtection.internationalTransferRegime",r.internationalTransferRegime],["security.informationSecurityRegime",r.informationSecurityRegime],["security.ensRegime",r.ensRegime],["security.incidentContinuityRegime",r.incidentContinuityRegime]] as const;
    if(pairs.some(([k,v])=>get(fields,k)!==v))throw Error("Las cláusulas no coinciden con la evidencia estructurada.");
    if(!suggestSupplyDataOperationIds(input.processingOperations).length)throw Error("Seleccione operaciones oficiales en el paso de Datos y seguridad.");
    const category=input.ensApplicable?input.ensCategory:"NOT_APPLICABLE";
    if(get(fields,"service.guidedEnsCategory")!==category)throw Error("La categoría ENS no coincide con los hechos validados.");
    return {input};
  }catch(e){return {error:"Anexo I §15: revise D19 y confirme los hechos de tratamiento. "+(e as Error).message};}
}
const joinSentences=(...values:string[])=>values.map(v=>v.trim()).filter(Boolean).map(v=>/[.!?…]$/u.test(v)?v:v+".").join(" ");
function inheritedData(key:string,fields:Fields):AnnexValidatedAnswer|undefined{
  const {input:f}=readServiceDataFacts(fields);if(!f)return undefined;
  const text=(detail:string):AnnexValidatedAnswer=>({choice:"CONFIRMED",detail});
  const groups=f.specialDataFacts?.processingActivities;
  const col=({annex15Activities:"purpose",annex15Subjects:"dataSubjectCategories",annex15Categories:"personalDataCategories"} as const)[key as "annex15Activities"|"annex15Subjects"|"annex15Categories"];
  if(groups&&col)return text(groups.map(a=>a[col]).join("\n"));
  if(key==="annex15Operations")return text(f.processingOperations);
  if(key==="annex15Security")return text(joinSentences(f.securityMeasuresRegime,f.incidentAndContinuityRegime,f.securityContactRegime));
  if(key==="annex15Sensitive"){
    if(!f.specialCategoryOrCriminalData)return {choice:"NO"};
    const s=evaluateSpecialCategoryDataRegime(f.specialDataFacts,f.internationalTransfers);
    const choice=s.facts.art9Categories.length?(s.facts.art10?"BOTH":"SPECIAL"):"CRIMINAL";
    return {choice,detail:[s.legalText,s.securityText].join(" ")};
  }
  if(key==="annex15Risk"&&f.specialCategoryOrCriminalData){const s=evaluateSpecialCategoryDataRegime(f.specialDataFacts,f.internationalTransfers);return {choice:s.facts.eipdStatus==="NOT_REQUIRED"?"NOT_REQUIRED":"REQUIRED",detail:s.riskText};}
  for(const [q,flag,detail] of [["annex15Servers","serversOrAssociatedServices","serverLocationRegime"],["annex15Subprocessing","subprocessorsForeseen","subprocessorRegime"],["annex15Transfers","internationalTransfers","internationalTransferRegime"]] as const){
    if(q===key)return f[flag]?{choice:"YES",detail:joinSentences(f[detail],q==="annex15Transfers"&&f.specialCategoryOrCriminalData?evaluateSpecialCategoryDataRegime(f.specialDataFacts,true).transferText:"")}:{choice:"NO"};
  }
  return undefined;
}
function dataProposal(key:string,fields:Fields):AnnexValidatedAnswer|undefined{
  const f=get(fields,"service.guidedDataFacts");if(!obj(f)||f.dataScenario!=="PROCESSOR")return undefined;
  const text=(k:string)=>typeof f[k]==="string"?(f[k] as string).trim():"";
  const plain:Record<string,string>={annex15Purpose:text("processingPurpose"),annex15Activities:text("processingPurpose"),annex15Subjects:text("dataSubjectCategories"),annex15Categories:text("personalDataCategories"),annex15Operations:text("processingOperations"),annex15Security:joinSentences(text("securityMeasuresRegime"),text("incidentAndContinuityRegime"),text("securityContactRegime"))};
  if(obj(f.specialDataFacts)&&Array.isArray(f.specialDataFacts.processingActivities)){
    const col=({annex15Activities:"purpose",annex15Subjects:"dataSubjectCategories",annex15Categories:"personalDataCategories"} as Record<string,string>)[key];
    if(col){const values=f.specialDataFacts.processingActivities.map((a:unknown)=>obj(a)&&typeof a[col]==="string"?a[col]:"");
      if(values.every(Boolean))return {choice:"CONFIRMED",detail:values.join("\n")};
    }
  }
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
    const inherited=inheritedData(d.key,fields);if(inherited)return {...d,answer:inherited,stale:false,fromD19:true,proposal:undefined};
    const prior=previous[d.key];
    if(prior){
      if(prior.basis!==basis(d,fields))stale=true;
      else try {answer=parseAnnexAnswer(d,{choice:prior.choice,...(prior.detail===undefined?{}:{detail:prior.detail})});}catch{stale=true;}
    }
    const extra=d.key==="defectPenalties"&&get(fields,"economic.fundingSource")==="EU_FUNDS"
      ?{prompt:"¿Se tipifican otras penalidades por cumplimiento defectuoso, además de la específica por conflicto de interés del modelo europeo?",help:d.help+" No duplique aquí el supuesto de conflicto de interés: se concreta en una pregunta separada."}:{};
    return {...d,...extra,answer,stale,fromD19:false,proposal:answer?undefined:dataProposal(d.key,fields)};
  });
  const answers=Object.fromEntries(questions.flatMap(q=>q.answer?[[q.key,q.answer]]:[])) as Record<string,AnnexValidatedAnswer>;
  let dataError=active?readServiceDataFacts(fields).error:undefined;
  const facts=active?readServiceDataFacts(fields).input?.specialDataFacts:undefined,rows=serviceAsaDataRows(answers);
  if(!dataError&&facts&&rows.length)try{assertSpecialActivityTableCoverage(facts,rows.map(r=>[r[0]!,r[1]!,r[2]!] as const));}catch(e){dataError=(e as Error).message.startsWith("Anexo I §15.B:")?(e as Error).message:"Anexo I §15.B: "+(e as Error).message;}

  return {active,questions,answers,dataError,pending:[...questions.filter(q=>!q.answer).map(q=>({key:q.key,title:q.title,block:q.block,detail:"Pendiente en Anexo I: "+q.title+" (complete la decisión en su paso de origen)."})),...(dataError?[{key:dataError.startsWith("Anexo I §15.B:")?"annex15Activities":"guidedDataFacts",title:dataError.startsWith("Anexo I §15.B:")?"Revisar la correspondencia de actividades y categorías":"Revalidar los hechos de tratamiento de D19",block:"lb119" as const,detail:dataError}]:[])]};
}
export function buildServiceAnnexEvidence(fields:Fields,block:unknown,input:unknown,reviewer:string):EvidenceField<unknown>{
  const state=serviceAnnexState(fields);
  if(!state.active||typeof block!=="string"||!obj(input)||!reviewer.trim())throw Error("El expediente no corresponde al perfil de servicios abreviados sin lotes.");
  const questions=state.questions.filter(q=>q.block===block);
  if(!questions.length||Object.keys(input).some(k=>!questions.some(q=>q.key===k)))throw Error("Hay decisiones ajenas al paso o al escenario del contrato.");
  if(block==="lb119"&&state.dataError&&!state.dataError.startsWith("Anexo I §15.B:"))throw Error(state.dataError);
  const rows=saved(fields);
  for(const q of questions){
    if(q.fromD19){if(q.key in input&&hash(parseAnnexAnswer(q,input[q.key]))!==hash(q.answer))throw Error("La decisión "+q.title+" ya está validada en D19; modifíquela allí.");delete rows[q.key];continue;}
    if(!(q.key in input)){delete rows[q.key];continue;}
    rows[q.key]={...parseAnnexAnswer(q,input[q.key]),basis:basis(q,fields)};
  }
  const combined={...state.answers};for(const q of questions){if(q.fromD19)continue;const row=rows[q.key];if(row)combined[q.key]={choice:row.choice,detail:row.detail};else delete combined[q.key];}
  const facts=get(fields,"service.guidedDataFacts");
  if(obj(facts)&&facts.dataScenario==="PROCESSOR"){
    const canonical=readServiceDataFacts(fields).input;
    if(canonical){
      const normalize=(v:string)=>v.trim().normalize("NFD").replace(/\p{M}/gu,"").toLowerCase().replace(/\s+/gu," ");
      const tokens=(v:string)=>[...new Set(v.split(/[;,\n]+/u).map(normalize).filter(Boolean))].sort().join("|");
      for(const [key,original] of [["annex15Subjects",canonical.dataSubjectCategories],["annex15Categories",canonical.personalDataCategories]] as const){
        const detail=combined[key]?.detail;if(detail&&tokens(detail)!==tokens(original))throw Error("La tabla debe conservar las categorías validadas en D19; revise allí cualquier ampliación o reducción ("+key+").");
      }
      const dataRows=serviceAsaDataRows(combined);
      if(canonical.specialDataFacts&&dataRows.length)assertSpecialActivityTableCoverage(canonical.specialDataFacts,dataRows.map(r=>[r[0]!,r[1]!,r[2]!] as const));
      const purpose=combined.annex15Purpose?.detail;if(purpose&&!normalize(purpose).includes(normalize(canonical.processingPurpose)))throw Error("Conserve la finalidad exacta validada en D19 y añada la naturaleza del encargo, sin modificarla.");
    }
    for(const [key,flag] of [["annex15Servers","serversOrAssociatedServices"],["annex15Subprocessing","subprocessorsForeseen"],["annex15Transfers","internationalTransfers"]] as const){
      const choice=combined[key]?.choice;if(choice&&typeof facts[flag]==="boolean"&&(choice==="YES")!==facts[flag])throw Error("La decisión de "+key+" contradice los hechos ya validados en Datos y seguridad. Corrija allí la decisión de origen.");
    }
    if(combined.annex15Sensitive&&typeof facts.specialCategoryOrCriminalData==="boolean"&&(combined.annex15Sensitive.choice!=="NO")!==facts.specialCategoryOrCriminalData)throw Error("La decisión sobre categorías especiales contradice la validación previa de Datos y seguridad.");
  }
  if(get(fields,"economic.fundingSource")==="EU_FUNDS"&&combined.defectPenalties?.choice==="YES"&&/conflicto(?:s)? de inter[eé]s/iu.test(combined.defectPenalties.detail??""))throw Error("Anexo I §10: concrete la penalidad por conflicto de interés en su pregunta específica, sin duplicarla entre las demás penalidades.");
  validateServiceAsaAnnexEarly(combined,fields);validateServiceAsaAnnexExecution(combined,fields);validateServiceAsaAnnexData(combined,fields);
  return {key:SERVICE_ANNEX_I_EVIDENCE,value:rows,status:"HUMAN_VALIDATED",humanValidated:true,humanValidationRequired:true,humanValidation:{by:reviewer,at:new Date().toISOString()},sources:[{kind:"USER_INPUT",sourceId:"ui:"+block+":service-annex-I",note:"Decisiones particulares validadas expresamente; no implican aprobación del expediente."}]};
}
export function renderServiceAnnexI(fields:Fields){
  const state=serviceAnnexState(fields);
  if(state.dataError&&state.dataError.startsWith("Anexo I §15.B:"))throw Error(state.dataError);
  const changes=[...renderServiceAsaAnnexEarly(state.answers,fields),...renderServiceAsaAnnexExecution(state.answers,fields),...renderServiceAsaAnnexData(state.answers,fields)];
  return {changes,answers:state.answers,pending:[...state.pending.map(x=>x.detail),...serviceAsaAnnexDataPending(state.answers,fields).filter(x=>!x.includes("falta validar en Datos y seguridad"))],answered:state.questions.flatMap(q=>q.answer?[
    q.title+": "+q.options.find(o=>o.value===q.answer!.choice)?.label+(q.answer.detail?". "+q.answer.detail:"")]:[])};
}
