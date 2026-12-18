import { createHash } from "node:crypto";
import type { AdaptiveStoredCase } from "../../../infrastructure/operations/lb7/AdaptiveCaseStore";
import type { EvidenceField } from "../../../domain/expediente/EvidenceField";
import { declareUniversalUiEvidence, validateUniversalUiEvidence } from "../lb53/UniversalUiEvidenceDraft";
import { withExecutionLocationHistory } from "../lb52/ExecutionLocationHistory";
import type { generateServiceAsaDraft } from "./ServiceAsaDraftPackage";

export const SERVICE_ASA_D20_RECORD = "closure.serviceAsaDraftReviewRecord";
export const SERVICE_ASA_D20_FIELDS = [
  "object","cpvMain","need","service.insufficiencyOfOwnMeansJustification","lots.noDivisionJustification",
  "administrative.contractingAuthority","technical.executionLocations","technical.technicalRequirements",
  "service.performanceControlRegime","execution.receiptAndAcceptanceRegime","durationMonths","extensionMonths",
  "baseTenderBudgetCents","economic.initialVatAmountCents","economic.initialPblVatIncludedCents","economic.legalEstimatedValueCents",
  "service.priceComponents","service.asaReviewDecisions",
] as const;
const profile = {contractType:"SERVICE",procedure:"ABIERTO_SIMPLIFICADO_ABREVIADO","economic.fundingSource":"AUTOFINANCED","lots.divisionIntoLots":false} as const;
function isObject(x:unknown):x is Record<string,unknown>{return !!x&&typeof x==="object"&&!Array.isArray(x);}
function digest(x:unknown){return createHash("sha256").update(JSON.stringify(x)).digest("hex");}
export function serviceD20Revision(c:AdaptiveStoredCase) {
  return digest([c.caseId,Object.entries(c.universalEvidence??{}).filter(([k])=>!k.startsWith("closure.")).sort(([a],[b])=>a<b?-1:a>b?1:0)]);
}
export function serviceD20State(c:AdaptiveStoredCase){
  const evidence=c.universalEvidence??{};
  const selected=Object.entries(profile).every(([key,v])=>evidence[key]?.value===v);
  const guided=(c.answers as unknown as {__lb103?:{contractType?:string}}).__lb103?.contractType;
  const compatible=(!guided||guided==="SERVICE")&&Object.entries(profile).every(([key,v])=>!evidence[key]||evidence[key]?.value===v);
  const revision=serviceD20Revision(c);
  const prior=evidence[SERVICE_ASA_D20_RECORD]?.value;
  return {caseId:c.caseId,selected,compatible,revision,review:isObject(prior)&&prior.revision===revision?prior:null,
    values:Object.fromEntries(SERVICE_ASA_D20_FIELDS.flatMap(k=>evidence[k]?.value==null?[]:[[k,evidence[k]!.value]])),
    draftOnly:true,productionReady:false};
}
export function buildServiceD20Evidence(c:AdaptiveStoredCase,input:unknown,reviewer:string){
  if(!serviceD20State(c).compatible)throw new Error("Este expediente no corresponde a servicios abreviados autofinanciados sin lotes. No se modificará su perfil.");
  if(!isObject(input))throw new Error("Indique los datos de revisión.");
  if(Object.keys(input).some(k=>!SERVICE_ASA_D20_FIELDS.includes(k as typeof SERVICE_ASA_D20_FIELDS[number])))throw new Error("La revisión contiene un campo no admitido.");
  const old=c.universalEvidence??{}, fields={...old};
  const sourceId="ui:lb120:service-asa-draft";
  for(const [fieldPath,value] of Object.entries({...profile,...input})){
    const prev=old[fieldPath];
    if(prev?.status==="HUMAN_VALIDATED"&&prev.humanValidated&&prev.humanValidation?.by&&digest(prev.value)===digest(value))continue;
    const x=declareUniversalUiEvidence({fieldPath,value,sourceId},reviewer);
    fields[fieldPath]=withExecutionLocationHistory(validateUniversalUiEvidence(x,reviewer),prev);
  }
  return fields;
}
const downloadKey=(by:string)=>"closure.serviceAsaDraftDownload."+digest(by).slice(0,32);
export function serviceD20DownloadReceipt(c:AdaptiveStoredCase,sha:string,by:string):EvidenceField<unknown>{
  return {key:downloadKey(by),value:{revision:serviceD20Revision(c),packageSha256:sha},status:"SOURCE_CONFIRMED",humanValidationRequired:false,humanValidated:false,sources:[{kind:"USER_INPUT",sourceId:"ui:lb120:service-draft-zip-download"}]};
}
export function serviceD20HasDownload(c:AdaptiveStoredCase,sha:string,by:string){
  const receipt=c.universalEvidence?.[downloadKey(by)]?.value;
  return isObject(receipt)&&receipt.revision===serviceD20Revision(c)&&receipt.packageSha256===sha;
}
export function makeServiceD20Record(c:AdaptiveStoredCase,pack:ReturnType<typeof generateServiceAsaDraft>,by:string):EvidenceField<unknown>{
  const at=new Date().toISOString();
  const value={revision:serviceD20Revision(c),packageSha256:pack.sha256,documentHashes:pack.manifest.documents,reviewedBy:by,reviewedAt:at,draftOnly:true,productionReady:false};
  return {key:SERVICE_ASA_D20_RECORD,value,status:"HUMAN_VALIDATED",humanValidated:true,humanValidationRequired:true,humanValidation:{by,at},sources:[{kind:"USER_INPUT",sourceId:"ui:lb120:service-draft-technical-review"}]};
}
