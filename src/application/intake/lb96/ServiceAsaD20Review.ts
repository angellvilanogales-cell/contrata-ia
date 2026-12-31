import { serviceLotConditionsState } from "./ServiceAsaLotConditions";
import { serviceLotOfferState } from "./ServiceAsaLotOffers";
import { assessServiceAsaLotSetup } from "./ServiceAsaLotReadiness";
import { readGuidedServiceCostBreakdown, assertGuidedServiceCostsMatch } from "./ServiceAsaGuidedCostBreakdown";
import { isServiceAsaFunding, parseServiceAsaEuFunding } from "./ServiceAsaEuFunding";
import { readServiceGuidedStability } from "./ServiceAsaGuidedStability";
import { readServiceTenderDecisions } from "./ServiceAsaTenderDecisions";
import { readServicePcapCompletion } from "./ServiceAsaPcapCompletion";
import { readServiceGuidedPcap } from "./ServiceAsaGuidedPcap";
import { readGuidedPayment, readGuidedQuality, sameGuidedQuality, type GuidedQuality } from "./ServiceAsaGuidedReview";
import { readServiceGuidedPrice } from "./ServiceAsaGuidedPrice";
import { createHash } from "node:crypto";
import type { AdaptiveStoredCase } from "../../../infrastructure/operations/lb7/AdaptiveCaseStore";
import type { EvidenceField } from "../../../domain/expediente/EvidenceField";
import { declareUniversalUiEvidence, validateUniversalUiEvidence } from "../lb53/UniversalUiEvidenceDraft";
import { withExecutionLocationHistory } from "../lb52/ExecutionLocationHistory";
import type { generateServiceAsaDraft } from "./ServiceAsaDraftPackage";

export const SERVICE_ASA_D20_RECORD = "closure.serviceAsaDraftReviewRecord";
export const SERVICE_ASA_D20_FIELDS = [
  "object","service.documentTitle","technical.executionLocality","service.paymentType","cpvMain","need","service.insufficiencyOfOwnMeansJustification","lots.noDivisionJustification",
  "administrative.contractingAuthority","administrative.promotingUnit","service.competenceBasis","service.technicalAnnexes","technical.executionLocations","technical.technicalRequirements",
  "service.performanceControlRegime","execution.receiptAndAcceptanceRegime","durationMonths","extensionMonths",
  "baseTenderBudgetCents","economic.initialVatAmountCents","economic.initialPblVatIncludedCents","economic.legalEstimatedValueCents",
  "service.priceComponents","service.asaReviewDecisions","economic.fundingSource","service.asaEuFunding",
] as const;
const profile = {contractType:"SERVICE",procedure:"ABIERTO_SIMPLIFICADO_ABREVIADO","lots.divisionIntoLots":false} as const;
function isObject(x:unknown):x is Record<string,unknown>{return !!x&&typeof x==="object"&&!Array.isArray(x);}
function digest(x:unknown){return createHash("sha256").update(JSON.stringify(x)).digest("hex");}
export function serviceD20Revision(c:AdaptiveStoredCase) {
  return digest([c.caseId,Object.entries(c.universalEvidence??{}).filter(([k])=>!k.startsWith("closure.")).sort(([a],[b])=>a<b?-1:a>b?1:0)]);
}
/** Derive only information an upstream reviewer actually validated. Missing decisions stay blank. */
function inheritedGuidedReview(evidence:NonNullable<AdaptiveStoredCase["universalEvidence"]>){
  const read=(key:string)=>{
    const f=evidence[key];
    return f?.status==="HUMAN_VALIDATED"&&f.humanValidated&&f.humanValidation?.by&&f.humanValidation.at?f.value:undefined;
  };
  const existing=read("service.asaReviewDecisions");
  const values:Record<string,unknown>={};
  if(!read("service.performanceControlRegime")&&typeof read("execution.performanceMonitoringRegime")==="string")
    values["service.performanceControlRegime"]=read("execution.performanceMonitoringRegime");
  const budget:Record<string,unknown>={},award:Record<string,unknown>={},condition:Record<string,unknown>={},modification:Record<string,unknown>={};
  Object.assign(budget,readGuidedServiceCostBreakdown(evidence)??{});
  const docs=read("economic.valuationDocuments"),links=read("economic.valuationPublicReferences");
  const names=Array.isArray(docs)?docs.flatMap(x=>isObject(x)&&typeof x.fileName==="string"?[x.fileName]:[]):[];
  const refs=Array.isArray(links)?links.flatMap(x=>isObject(x)&&typeof x.url==="string"?[x.url]:[]):[];
  if(names.length||refs.length)budget.pricingEvidence="Fuentes validadas en el estudio de precios: "+[...names,...refs].join("; ")+".";
  const criteria=read("criteria.awardCriteria");
  if(Array.isArray(criteria)){
    const cost=criteria.filter(x=>isObject(x)&&x.evaluableMedianteFormula===true&&(x.kind==="COST"||x.nombre==="Precio"));
    if(cost.length===1&&typeof cost[0].ponderacion==="number")award.pricePoints=cost[0].ponderacion;
    const automaticQuality=criteria.filter(x=>isObject(x)&&x.evaluableMedianteFormula===true&&x.kind==="QUALITY");
    if(automaticQuality.length)award.quality=automaticQuality.map(x=>({name:x.nombre,points:x.ponderacion,method:x.formulaOrMethod,link:x.objectLinkReason}));
  }
  const abnormal=read("criteria.abnormallyLowTenderParameters");
  if(typeof abnormal==="string")award.abnormal=abnormal;
  const single=read("criteria.singleCriterionMotivation");
  if(typeof single==="string")award.singleJustification=single;
  const obligations=read("execution.specialExecutionConditions"),verification=read("execution.specialExecutionConditionsVerification");
  if(Array.isArray(obligations)&&obligations.length)condition.text=obligations.join(" ");
  if(Array.isArray(verification)&&verification.length)condition.verification=verification.join(" ");
  const extension=read("economic.extensionAmountExVatCents");
  if(Number.isSafeInteger(extension))modification.extensionCents=extension;
  const assembled={budget,award,condition,modification};
  const suggestions=Object.fromEntries(Object.entries(assembled).filter(([,v])=>Object.keys(v).length));
  if(!isObject(existing)&&Object.keys(suggestions).length)values["service.asaReviewDecisions"]=suggestions;
  return values;
}
export function serviceD20State(c:AdaptiveStoredCase){
  const evidence=c.universalEvidence??{};
  const funding=evidence["economic.fundingSource"]?.value;
  const fundingEvidence=evidence["economic.fundingSource"];
  const hasValidatedFunding=fundingEvidence?.status==="HUMAN_VALIDATED"&&fundingEvidence.humanValidated===true&&!!fundingEvidence.humanValidation?.by&&!!fundingEvidence.humanValidation?.at;
  const fundingValidated=isServiceAsaFunding(funding)&&hasValidatedFunding;
  const selected=fundingValidated&&Object.entries(profile).every(([key,v])=>evidence[key]?.value===v);
  const guided=(c.answers as unknown as {__lb103?:{contractType?:string}}).__lb103?.contractType;
  const compatible=(!hasValidatedFunding||isServiceAsaFunding(funding))&&(!guided||guided==="SERVICE")&&Object.entries(profile).every(([key,v])=>!evidence[key]||evidence[key]?.value===v);
  const lotReadiness=assessServiceAsaLotSetup(evidence);
  const compatibilityReason=compatible?undefined:lotReadiness.active?"El expediente por lotes utiliza la revisión específica de fichas y condiciones. La terna definitiva sigue bloqueada; no se cambiará la división validada.":
    guided&&guided!=="SERVICE"||evidence.contractType?.value&&evidence.contractType.value!=="SERVICE"?"Este expediente no corresponde a servicios.":
    evidence.procedure&&evidence.procedure.value!=="ABIERTO_SIMPLIFICADO_ABREVIADO"?"El procedimiento elegido no dispone de este perfil físico abreviado.":
    hasValidatedFunding&&!isServiceAsaFunding(funding)?"La fuente de financiación validada no dispone de modelo físico acreditado en este perfil.":"El expediente no corresponde a este perfil de revisión.";
  const revision=serviceD20Revision(c);
  const prior=evidence[SERVICE_ASA_D20_RECORD]?.value;
  const values={...inheritedGuidedReview(evidence),...Object.fromEntries(SERVICE_ASA_D20_FIELDS.flatMap(k=>evidence[k]?.value==null?[]:[[k,evidence[k]!.value]]))};
  // A later validated change in Budget supersedes an older D20 copy. The
  // review still has to be saved and checked again before generating.
  const guidedCosts=readGuidedServiceCostBreakdown(evidence);
  if(guidedCosts){
    const current=values["service.asaReviewDecisions"],draft=isObject(current)?current:{};
    values["service.asaReviewDecisions"]={...draft,budget:{...(isObject(draft.budget)?draft.budget:{}),...guidedCosts}};
  }
  let priceGuidanceError:string|undefined, paymentGuidanceError:string|undefined, guidedPrice, guidedQuality, guidedPayment;
  try { guidedPrice=readServiceGuidedPrice(evidence); } catch(error) { priceGuidanceError=(error as Error).message; }
  try { guidedQuality=readGuidedQuality(evidence); } catch(error) { priceGuidanceError=(error as Error).message; }
  try { guidedPayment=readGuidedPayment(evidence); } catch(error) { paymentGuidanceError=(error as Error).message; }
  if(guidedPrice){
    const current=values["service.asaReviewDecisions"];
    const draft=isObject(current)?current:{};
    const oldAward=isObject(draft.award)?draft.award:{};
    const oldQuality=Array.isArray(oldAward.quality)?oldAward.quality:[];
    const quality=guidedQuality?.map(row=>{
      const previous=oldQuality.find(x=>isObject(x)&&sameGuidedQuality(x as GuidedQuality,row));
      return {...row,proof:typeof previous?.proof==="string"?previous.proof:""};
    });
    values["service.asaReviewDecisions"]={...draft,award:{...oldAward,pricePoints:guidedPrice.points,guidedPriceMethod:guidedPrice.method,...(quality?{quality}:{})}};
  }
  if(guidedPayment){
    values["service.paymentType"]=guidedPayment.label;
    const rows=values["service.priceComponents"];
    if(guidedPayment.mode==="SINGLE"&&Array.isArray(rows))values["service.priceComponents"]=rows.map(row=>({...row,paymentCondition:guidedPayment.statement}));
  }
  const tenderDecisions=readServiceTenderDecisions(evidence);
  const guidedStability=readServiceGuidedStability(evidence);
  if(guidedStability!==undefined){
    const current=values["service.asaReviewDecisions"], draft=isObject(current)?current:{};
    values["service.asaReviewDecisions"]={...draft,modification:{...(isObject(draft.modification)?draft.modification:{}),reductionPercent:guidedStability}};
  }
  if(tenderDecisions.consequences){
    const current=values["service.asaReviewDecisions"];
    values["service.asaReviewDecisions"]={...(isObject(current)?current:{}),condition:{
      text:tenderDecisions.consequences.map(x=>x.obligation).join(" "),
      verification:tenderDecisions.consequences.map(x=>x.verification).join(" "),
    }};
  }
  return {caseId:c.caseId,selected,compatible,compatibilityReason,lotReadiness,lotOffers:serviceLotOfferState(evidence),lotConditions:serviceLotConditionsState(evidence),funding,fundingValidated,revision,tenderDecisions,review:isObject(prior)&&prior.revision===revision?prior:null,
    values,guidedPrice,guidedQuality,guidedPayment,guidedStability,priceGuidanceError,paymentGuidanceError,pcapSources:readServiceGuidedPcap(evidence),pcapCompletion:readServicePcapCompletion(evidence),
    draftOnly:true,productionReady:false};
}
export function buildServiceD20Evidence(c:AdaptiveStoredCase,input:unknown,reviewer:string){
  if(!serviceD20State(c).compatible)throw new Error("Este expediente no corresponde a servicios abreviados sin lotes con financiación acreditada. No se modificará su perfil.");
  if(!isObject(input))throw new Error("Indique los datos de revisión.");
  if(Object.keys(input).some(k=>!SERVICE_ASA_D20_FIELDS.includes(k as typeof SERVICE_ASA_D20_FIELDS[number])))throw new Error("La revisión contiene un campo no admitido.");
  const old=c.universalEvidence??{}, fields={...old};
  const priorFunding=old["economic.fundingSource"]?.value;
  const priorValidated=serviceD20State(c).fundingValidated;
  const funding=input["economic.fundingSource"]??(priorValidated?priorFunding:undefined);
  if(!isServiceAsaFunding(funding))throw Error("Seleccione fondos propios o fondos europeos en Procedimiento.");
  if(priorValidated&&priorFunding!==funding)throw Error("La financiación no coincide con la decisión guardada. Corríjala en Procedimiento.");
  if(funding==="EU_FUNDS")parseServiceAsaEuFunding(input["service.asaEuFunding"]??old["service.asaEuFunding"]?.value);
  else if(input["service.asaEuFunding"]!==undefined)throw Error("No declare datos de fondos europeos para un contrato autofinanciado.");
  for(const k of ["baseTenderBudgetCents","economic.initialVatAmountCents","economic.initialPblVatIncludedCents","economic.legalEstimatedValueCents"]){
    const prior=old[k];
    if(k in input&&prior?.status==="HUMAN_VALIDATED"&&prior.humanValidated&&prior.sources.some(s=>s.sourceId.startsWith("ui:lb108"))&&prior.value!==input[k]){
      throw new Error("Los importes no coinciden con el presupuesto validado en el paso 2. Corrija las prestaciones o vuelva a Presupuesto para revisar las cifras.");
    }
  }
  if(input["service.asaReviewDecisions"]!==undefined)assertGuidedServiceCostsMatch(old,input["service.asaReviewDecisions"]);
  const sourceId="ui:lb120:service-asa-draft";
  for(const [fieldPath,value] of Object.entries({...profile,...input,"economic.fundingSource":funding})){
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
  const value={revision:serviceD20Revision(c),packageSha256:pack.sha256,documentHashes:pack.manifest.documents,supplementHashes:pack.manifest.supplements,reviewedBy:by,reviewedAt:at,draftOnly:true,productionReady:false};
  return {key:SERVICE_ASA_D20_RECORD,value,status:"HUMAN_VALIDATED",humanValidated:true,humanValidationRequired:true,humanValidation:{by,at},sources:[{kind:"USER_INPUT",sourceId:"ui:lb120:service-draft-technical-review"}]};
}
