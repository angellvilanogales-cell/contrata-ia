import type { EvidenceField } from "../../../domain/expediente/EvidenceField";
import type { UniversalEvidenceRecord } from "../lb52/UniversalEvidenceWorkspace";
import { CANONICAL_MEMORY_CORE, CANONICAL_PPT_CORE, CANONICAL_MEMORY_OVERLAYS, CANONICAL_PPT_OVERLAYS, type CanonicalDocumentSection } from "../../../domain/documentModel/CanonicalMemoryPptStructure";
import { SUPPLY_ASA_ANNEX_I_FORM_DECISIONS, supplyAsaFundingFormDecisions, supplyAsaPaymentFormDecisions, assertSupplyAsaAnnexIResidualDecisions, supplyAsaAnnexIAdditionalIssues } from "../lb95/SupplyAsaAnnexIResidualCompletion";
import { SUPPLY_ASA_DATA_FIELDS } from "../lb95/SupplyAsaDataProcessing";
import { SUPPLY_VARIANT_PARTS, isYes, isNotApplicable, supplyAsaConditionalIssues } from "../lb95/SupplyAsaConditionalFields";
import { SERVICE_ANNEX_I_DESCRIPTORS, SERVICE_ANNEX_I_EVIDENCE, serviceAnnexState } from "../lb96/ServiceAsaAnnexI";
import { parseEqualPayPenalty, equalPayDecisionIsValidated, EQUAL_PAY_INPUT_HELP } from "../lb105/EqualPayLegalOverlay";
import { SUPPLY_QUESTION_METADATA, type MatrixBlock } from "./SupplyQuestionMetadata";

export type { MatrixBlock };
export type MatrixStatus="VALIDATED"|"PENDING"|"NOT_APPLICABLE"|"BLOCKED";
export type MatrixEditorialState="MISSING"|"REVIEW"|"VALIDATED"|"NOT_APPLICABLE";
type Family="SUPPLY"|"SERVICE";
type Fields=UniversalEvidenceRecord["fields"];
type Datum={value:unknown;field?:EvidenceField<unknown>;validated:boolean;na:boolean};
type Condition={paths:readonly string[]; active:(values:readonly unknown[])=>boolean; why:string};
type Definition={id:string;document:"PCAP"|"MEMORIA"|"PPT";section:string;block:MatrixBlock;title:string;question:string;reason:string;legalBasis:readonly string[]; evidencePaths:readonly string[]; condition?:Condition; sourceBlock?:MatrixBlock; reuse?:readonly string[]};
export type DocumentQuestionRow=Omit<Definition,"condition"|"reuse"> & {
  dependencies:readonly string[];
  evidenceOrigins:readonly {path:string;block:MatrixBlock}[];
  /** New or revised evidence paths; duplicate paths are suppressed across epígrafes. */
  answerPaths:readonly string[];
  status:MatrixStatus;
  editorialState:MatrixEditorialState;
  stateReason:string;
  /** False means an existing answer or prior dependency must be reviewed, not re-entered. */
  requiresNewAnswer:boolean;
};
export interface DocumentQuestionMatrix {
  version:"QUESTION_MATRIX_V1";family:Family|null;supportedProfile:boolean;
  profileStatus:"SUPPORTED"|"UNSELECTED"|"UNSUPPORTED";
  profileReason:string;
  summary:{total:number;validated:number;pending:number;notApplicable:number;blocked:number};
  rows:readonly DocumentQuestionRow[];
}
const LCSP="https://www.boe.es/buscar/act.php?id=BOE-A-2017-12902";
const LEGAL_PAY="RDL 39/2026, DF 2.ª y LCSP arts. 201, 211.1.j y 212.1 · https://www.boe.es/buscar/doc.php?id=BOE-A-2026-24121";
const residual="administrative.pcapAnnexIResidualDecisions";
const R=(id:string)=>residual+"."+id;
const obj=(x:unknown):x is Record<string,unknown>=>x!==null&&typeof x==="object"&&!Array.isArray(x);
const validNull=new Set(["service.asaReviewDecisions.modification.increase"]);
const explicitEmptyArray=new Set(["service.asaReviewDecisions.award.quality","service.asaReviewDecisions.modification.needsBasedComponents"]);
const present=(v:unknown,path=""):boolean=>{
  if(v===null)return validNull.has(path);
  if(v===undefined)return false;
  if(typeof v==="string")return !!v.trim()&&!/^(?:pendiente(?: de .*?)?|por determinar|sin definir|_{3,})\.?$/iu.test(v.trim());
  if(Array.isArray(v))return (v.length>0||explicitEmptyArray.has(path))&&v.every(x=>present(x));
  if(obj(v))return Object.keys(v).length>0;
  if(typeof v==="number")return Number.isFinite(v);
  return true;
};
function nested(value:unknown,parts:readonly string[]):unknown{
  if(!parts.length)return value;
  const [part,...rest]=parts;
  const list=part!.endsWith("[]"),key=list?part!.slice(0,-2):part!;
  const child=obj(value)||Array.isArray(value)?(value as Record<string,unknown>)[key]:undefined;
  if(list)return Array.isArray(child)?child.map(v=>nested(v,rest)):undefined;
  return nested(child,rest);
}
const d20ServiceOnly=new Set(["service.documentTitle","technical.executionLocality","service.paymentType","administrative.promotingUnit","service.competenceBasis","service.technicalAnnexes","service.priceComponents","service.performanceControlRegime","service.insufficiencyOfOwnMeansJustification"]);
function editorBlock(family:Family,path:string,defaultBlock:MatrixBlock):MatrixBlock{
  if(path.startsWith("service.asaReviewDecisions.")||path.startsWith("service.asaEuFunding.")||path==="service.asaEuFunding"||path.startsWith(residual+"."))return "lb120";
  if(family==="SERVICE"&&d20ServiceOnly.has(path))return "lb120";
  if(path.startsWith("service.annexI."))return defaultBlock;
  if(["administrative.promotingUnit","administrative.competenceBasis","administrative.contractingAuthority"].includes(path))return "lb120";
  if(["need","object","contractType","cpvMain","cpvMainDescription","cpvAdditional","lots.divisionIntoLots","lots.lots","lots.cpvAssignments","lots.noDivisionJustification"].includes(path))return "lb107";
  if(path==="procedure"||path==="economic.fundingSource"||path.startsWith("processing.")||path==="administrative.reservedContractDa4"||path.startsWith("service.tenderOptions")||path==="service.urgencyResolutionDate")return "lb109";
  if(path.startsWith("economic.priceRevision" )||path==="service.priceRevisionFacts")return "lb116";
  if(path.startsWith("economic.")||path==="baseTenderBudgetCents"||path==="durationMonths"||path==="extensionMonths"||path==="lots.pblAllocations")return "lb108";
  if(path.startsWith("criteria.economicSolvency")||path.startsWith("criteria.technicalSolvency")||path.startsWith("service.professionalAuthorization"))return "lb110";
  if(path.startsWith("criteria.")||path==="service.tieBreakMode")return "lb111";
  if(path.startsWith("guarantees."))return "lb112";
  if(path.startsWith("execution.specialExecutionConditions")||path==="service.executionConsequences")return "lb113";
  if(path.startsWith("execution.subcontracting")||path.startsWith("execution.assignment"))return "lb114";
  if(path.startsWith("execution.plannedModification")||path==="modificationPercent")return "lb115";
  if(path.startsWith("execution.")||path==="technical.executionLocations"||path==="administrative.contractManager"||path==="service.invoiceDir3")return "lb117";
  if(path.startsWith("dataProtection.")||path.startsWith("security.")||path.startsWith("service.guidedData")||path==="service.guidedEnsCategory"||path==="supply.guidedDataFacts")return "lb119";
  if(path.startsWith("technical."))return "lb118";
  return defaultBlock;
}
function datum(fields:Fields,path:string,family:Family|null):Datum {
  // Dotted canonical paths are literal keys; residual/specific review decisions then
  // have nested members. Never substitute a proposed sibling for a verified one.
  let key=path;
  while(!Object.hasOwn(fields,key)&&key.includes("."))key=key.slice(0,key.lastIndexOf("."));
  const f=Object.hasOwn(fields,key)?fields[key]:undefined;
  let value:unknown=f?.value;
  if(f&&key!==path)value=nested(value,path.slice(key.length+1).split("."));
  const stamped=!!f?.humanValidation?.by&&!!f.humanValidation.at;
  return {value,field:f,validated:f?.status==="HUMAN_VALIDATED"&&f.humanValidated===true&&stamped&&present(value,path),na:f?.status==="NOT_APPLICABLE"&&f.humanValidated===true&&stamped};
}
/** Only reuses the precise upstream derivations that serviceD20State actually
 * supplies; absent accreditation or unmatched semantic fields remain pending. */
function inheritedServiceFact(fields:Fields,path:string,family:Family):boolean{
  if(family!=="SERVICE")return false;
  const get=(k:string)=>{const d=datum(fields,k,family);return d.validated?d.value:undefined;};
  const source:string|undefined=({
    "service.performanceControlRegime":"execution.performanceMonitoringRegime",
    "service.paymentType":"service.guidedPaymentMode",
    "service.asaReviewDecisions.award.abnormal":"criteria.abnormallyLowTenderParameters",
    "service.asaReviewDecisions.modification.extensionCents":"economic.extensionAmountExVatCents"
  } as Record<string,string>)[path];
  if(source)return get(source)!==undefined;
  const concept=({"service.asaReviewDecisions.budget.directCents":"Costes directos","service.asaReviewDecisions.budget.indirectCents":"Costes indirectos","service.asaReviewDecisions.budget.otherCents":"Otros gastos"} as Record<string,string>)[path];
  if(concept){const rows=get("economic.pblCostBreakdown");return Array.isArray(rows)&&rows.some(x=>obj(x)&&x.concept===concept&&Number.isSafeInteger(x.amountExVatCents));}
  if(path==="service.asaReviewDecisions.budget.pricingEvidence")return ["economic.valuationDocuments","economic.valuationPublicReferences"].some(k=>{const rows=get(k);return Array.isArray(rows)&&rows.some(x=>obj(x)&&typeof (x.fileName??x.url)==="string"&&!!(x.fileName??x.url));});
  if(path==="service.asaReviewDecisions.award.pricePoints"){const rows=get("criteria.awardCriteria");if(!Array.isArray(rows))return false;const cost=rows.filter(x=>obj(x)&&x.evaluableMedianteFormula===true&&(x.kind==="COST"||x.nombre==="Precio"));return cost.length===1&&typeof cost[0]?.ponderacion==="number";}
  return false;
}
function normalizedNo(x:unknown) {return typeof x==="string"&&/^no$/iu.test(x.trim());}
const naValue=(v:unknown)=>v==="NO_PROCEDE"||v==="NOT_APPLICABLE"||isNotApplicable(v);
const yes=(v:unknown)=>v===true||isYes(v)||v==="YES";
const equal=(path:string,value:unknown,why:string):Condition=>({paths:[path],active:([v])=>v===value,why});
const affirmative=(path:string,why:string):Condition=>({paths:[path],active:([v])=>yes(v),why});
const conditionalSupply:Record<string,Condition>={
  ...Object.fromEntries(["professionalAuthorizationDetail","specialConditionPenaltiesDetail","delayPenaltyDetail","defectivePerformanceDetail","partialPerformanceDetail","environmentalSocialDetail","insuranceTerms","suspensionSpecialRulesDetail","criticalPartsDetail","organizationRequirementsDetail","penaltyTableRows","defectiveMinor","defectiveSerious","defectiveVerySerious","advanceOperations","advanceProgramme","advanceValuation","advanceAmortization",...Object.keys(SUPPLY_VARIANT_PARTS)].map(id=>{
    const parent=({professionalAuthorizationDetail:"professionalAuthorization",specialConditionPenaltiesDetail:"specialConditionPenalties",delayPenaltyDetail:"delayPenalty",defectivePerformanceDetail:"defectivePerformancePenalty",partialPerformanceDetail:"partialPerformancePenalty",environmentalSocialDetail:"environmentalSocialPenalty",insuranceTerms:"insuranceRequired",suspensionSpecialRulesDetail:"suspensionSpecialRules",criticalPartsDetail:"criticalParts",organizationRequirementsDetail:"organizationRequirements",penaltyTableRows:"defectivePerformancePenalty",defectiveMinor:"defectivePerformancePenalty",defectiveSerious:"defectivePerformancePenalty",defectiveVerySerious:"defectivePerformancePenalty",advanceOperations:"preparatoryAdvance",advanceProgramme:"preparatoryAdvance",advanceValuation:"preparatoryAdvance",advanceAmortization:"preparatoryAdvance"} as Record<string,string>)[id]??"allowVariants";
    return [id,affirmative(R(parent),"Solo cuando la decisión principal es afirmativa.")];
  })),
  ...Object.fromEntries(["lotsDescription","lot1","maxOfferableLots","maxAwardableLots","integrativeOffer"].map(id=>[id,equal("lots.divisionIntoLots",true,"Solo en contratos divididos en lotes.")])),
  lot2:{paths:["lots.divisionIntoLots","lots.lots"],active:([d,l])=>d===true&&Array.isArray(l)&&l.length>=2,why:"Solo cuando consta un segundo lote."},
  lotAllocationRule:{paths:["lots.divisionIntoLots","lots.lots",R("maxAwardableLots")],active:([d,l,m])=>d===true&&Array.isArray(l)&&/^\d+$/.test(String(m))&&Number(m)<l.length,why:"Solo si el máximo adjudicable es inferior al número de lotes."},
  ...Object.fromEntries(["reservedScope","reservedEntities","reservedScopeMode"].map(id=>[id,equal("administrative.reservedContractDa4",true,"Solo si se acordó una reserva DA 4.ª.")])),
  priceRevisionComponents:{paths:["economic.priceRevisionRegime"],active:([v])=>typeof v==="string"&&!/^(?:No procede|No se prev[eé]|No se aplicar[aá]|No hay)/iu.test(v),why:"Solo cuando procede la revisión de precios."},
  urgentResolutionDate:equal("processing.processingType","URGENTE","Solo en tramitación urgente."),
  euFundName:equal("economic.fundingSource","EU_FUNDS","Solo en financiación europea."),
  euCofinancingPercent:equal("economic.fundingSource","EU_FUNDS","Solo en financiación europea."),
  euManagementMode:equal("economic.fundingSource","EU_FUNDS","Solo en financiación europea."),
  euOperationReference:equal("economic.fundingSource","EU_FUNDS","Solo en financiación europea."),
  ...Object.fromEntries(SUPPLY_ASA_DATA_FIELDS.map(([id])=>[id,affirmative(R("personalDataTreatment"),"Solo en encargo efectivo de tratamiento.")])),
  dataChainDetail:{paths:[R("personalDataTreatment"),R("dataChain")],active:([p,c])=>yes(p)&&c==="SUBENCARGO",why:"Solo en subencargo autorizado."},
  dataOtherOperations:{paths:[R("personalDataTreatment"),R("dataOperations")],active:([p,o])=>yes(p)&&String(o).split(/[,;\s]+/u).includes("38"),why:"Solo si se ha seleccionado la operación Otros."},
  dataNonAutomatedRisk:{paths:[R("personalDataTreatment"),R("dataAutomation")],active:([p,a])=>yes(p)&&(a==="NO_AUTOMATIZADO"||a==="MIXTO"),why:"Solo cuando hay componente no automatizado."},
  unitRateCapBinding:{paths:["economic.priceDeterminationRegime"],active:([v])=>typeof v==="string"&&/precios? unitari/iu.test(v),why:"Solo en un contrato con precios unitarios."},
};
const supplyReuse:Record<string,readonly string[]>={
  objectSpecification:["economic.unitPrices"],totalUnits:["economic.unitPrices"],totalAmount:["economic.initialPblVatIncludedCents"],
  lotsDescription:["lots.lots"],lot1:["lots.lots"],lot2:["lots.lots"],contractingAuthority:["administrative.contractingAuthority"],
  priceRevisionComponents:["economic.priceRevisionRegime"],conformityDays:["execution.receiptAndAcceptanceRegime"],warrantyTerm:["guarantees.warrantyPeriodRegime"],
  essentialConditions:["execution.specialExecutionConditions","execution.specialExecutionConditionsConsequences"],
  seriousConditions:["execution.specialExecutionConditions","execution.specialExecutionConditionsConsequences"],
  criticalParts:["execution.subcontractingCriticalTasks"],criticalPartsDetail:["execution.subcontractingCriticalTasks"],
  subcontractOffer:["execution.subcontractingPriorOfferDisclosure"],personalDataTreatment:["dataProtection.processingScenario"],
  ensCategory:["security.ensRegime"],dataOperations:["supply.guidedDataFacts"],dataOtherOperations:["supply.guidedDataFacts"],
};
const mayBeInapplicableInActiveGroup=new Set(["defectiveMinor","defectiveSerious","defectiveVerySerious"]);
function row(def:Definition,fields:Fields,family:Family,override?:Partial<Pick<DocumentQuestionRow,"status"|"editorialState"|"stateReason"|"requiresNewAnswer">>):DocumentQuestionRow{
  const {condition,reuse,...rest}=def;
  const items=def.evidencePaths.map(path=>datum(fields,path,family));
  const dependencies=condition?.paths.map(path=>datum(fields,path,family))??[];
  const needed=def.evidencePaths.filter((path,i)=>!items[i]?.validated&&!items[i]?.na&&!inheritedServiceFact(fields,path,family));
  const reused=def.evidencePaths.some((path,i)=>!items[i]?.validated&&inheritedServiceFact(fields,path,family));
  const negativeConditionResult=()=>{
    if(def.id.startsWith("supply:residual:")&&items.some(d=>d.validated&&!naValue(d.value)&&!normalizedNo(d.value)&&d.value!==false)){
      return result("BLOCKED","REVIEW","Hay una respuesta positiva o detalle guardado incompatible con el supuesto excluido. Revise la decisión.",false);
    }
    return result("NOT_APPLICABLE","NOT_APPLICABLE",condition!.why+" No se activa según la decisión validada.",false);
  };
  const result=(status:MatrixStatus,editorialState:MatrixEditorialState,stateReason:string,requiresNewAnswer:boolean):DocumentQuestionRow=>({
    ...rest,dependencies:condition?.paths??[],evidenceOrigins:def.evidencePaths.map(path=>({path,block:editorBlock(family,path,def.sourceBlock??def.block)})),answerPaths:requiresNewAnswer?needed:[],status,editorialState,stateReason,requiresNewAnswer,...override
  });
  // A validated false parent is sufficient for a multi-step condition to be
  // inapplicable (e.g. no treatment => other operations irrelevant).
  if(condition){
    const first=dependencies[0];
    const firstVal=first?.value;
    if(dependencies.length>1&&first?.validated&&(firstVal===false||normalizedNo(firstVal))){
      return negativeConditionResult();
    }
    if(dependencies.some(d=>d.field?.status==="SOURCE_CONFLICT"))return result("BLOCKED","REVIEW","Existe contradicción en una decisión de la que depende este epígrafe.",false);
    if(dependencies.some(d=>!d.validated&&!d.na))return result("PENDING","REVIEW","Primero confirme la decisión de aplicabilidad. "+condition.why,false);
    if(!condition.active(dependencies.map(d=>d.value)))return negativeConditionResult();
  }
  if(items.some(d=>d.field?.status==="SOURCE_CONFLICT"))return result("BLOCKED","REVIEW","La fuente presenta una contradicción. Debe resolverse en su paso de origen.",false);
  if(items.length&&items.every(d=>d.na))return result("NOT_APPLICABLE","NOT_APPLICABLE","Consta declaración expresa de no aplicación validada.",false);
  if(items.length&&items.every(d=>d.validated||d.na)){
    if(def.evidencePaths.some((path,i)=>/ManagementMode|managementMode/u.test(path)&&items[i]?.value==="UNKNOWN"))return result("PENDING","REVIEW","Debe acreditarse la modalidad de gestión para determinar la identidad y las obligaciones del fondo.",false);
    if(items.some(d=>naValue(d.value))&&condition&&def.id.startsWith("supply:residual:")&&!mayBeInapplicableInActiveGroup.has(def.id.split(":").at(-1)!))return result("BLOCKED","REVIEW","La decisión de no aplicación contradice el supuesto activado; revise el dato en origen.",false);
    if(items.every(d=>naValue(d.value))&&def.id.startsWith("supply:residual:"))return result("NOT_APPLICABLE","NOT_APPLICABLE","Consta una decisión expresa de no aplicación; no se necesita otra respuesta.",false);
    return result("VALIDATED","VALIDATED","Existe evidencia expresamente validada. Se reutiliza; no vuelva a introducirla.",false);
  }
  const reuseDone=!!reuse?.length&&reuse.every(path=>datum(fields,path,family).validated);
  if(reuseDone||(reused&&!needed.length))return result("PENDING","REVIEW","El dato de origen ya está validado; solo debe comprobarse su traslado al documento, sin solicitarlo otra vez.",false);
  if(reused)return result("PENDING","REVIEW","Hay datos validados en origen y otros pendientes. Complete solo los no acreditados; no vuelva a introducir los anteriores.",true);
  const review=items.some(d=>d.field&&d.field.status!=="PENDING"&&present(d.value));
  return result("PENDING",review?"REVIEW":"MISSING",review?"Existe una propuesta o declaración pendiente de revisión expresa.":"Falta evidencia validada en el paso de origen.",true);
}

function supplyResidual(fields:Fields):DocumentQuestionRow[]{
  const defs=[...SUPPLY_ASA_ANNEX_I_FORM_DECISIONS,...supplyAsaFundingFormDecisions,...supplyAsaPaymentFormDecisions];
  const controls=defs.map((d):DocumentQuestionRow=>{
    const metadata=SUPPLY_QUESTION_METADATA[d.id];
    // Fail closed on a newly added control rather than silently claim complete coverage.
    if(!metadata)return row({id:"supply:residual:"+d.id,document:"PCAP",section:"Anexo I · sin clasificación",block:"lb120",title:d.label,question:"¿Qué decisión debe incorporarse?",reason:"Nuevo control pendiente de mapeo.",legalBasis:["Modelo oficial del PCAP."],evidencePaths:[R(d.id)]},fields,"SUPPLY",{status:"BLOCKED",editorialState:"REVIEW",stateReason:"El control existe, pero falta documentar su paso, condiciones y fundamento específico.",requiresNewAnswer:false});
    const special=datum(fields,"supply.guidedDataFacts.specialDataFacts","SUPPLY");
    const reuse=(["dataRisk","dataEipd","dataDpo","dataCategories"].includes(d.id)&&special.validated)?["supply.guidedDataFacts.specialDataFacts"]:supplyReuse[d.id];
    const value=row({id:"supply:residual:"+d.id,document:"PCAP",block:"lb120",title:d.label,...metadata,
      ...(d.id==="equalPayPenalties"?{legalBasis:[LEGAL_PAY],sourceBlock:"lb113" as const,reason:EQUAL_PAY_INPUT_HELP}:{}),
      evidencePaths:[R(d.id)],condition:conditionalSupply[d.id],reuse},fields,"SUPPLY");
    if(d.id==="euManagementMode"&&value.status==="VALIDATED"&&datum(fields,R(d.id),"SUPPLY").value==="UNKNOWN")return {...value,status:"PENDING",editorialState:"REVIEW",requiresNewAnswer:false,stateReason:"Debe acreditarse la modalidad de gestión para determinar la identidad visual correcta."};
    if(d.id==="equalPayPenalties"&&value.status==="NOT_APPLICABLE")return {...value,status:"BLOCKED",editorialState:"REVIEW",requiresNewAnswer:false,stateReason:"No puede excluirse de forma genérica la penalidad obligatoria de igualdad y transparencia retributiva."};
    if(d.id==="equalPayPenalties"&&value.status==="VALIDATED"){
      try{if(equalPayDecisionIsValidated(parseEqualPayPenalty(datum(fields,R(d.id),"SUPPLY").value)))return value;}catch{/* an invalid clause cannot be complete */}
      return {...value,status:"PENDING",editorialState:"REVIEW",requiresNewAnswer:false,stateReason:"La penalidad obligatoria requiere concreción proporcional y revisión jurídica antes de permitir cierre."};
    }
    return value;
  });
  const integrity:Definition={id:"supply:residual:integrity",document:"PCAP",section:"Anexo I · Comprobación de decisiones",block:"lb120",title:"Coherencia de las decisiones del Anexo I",question:"¿Se ha comprobado que todas las decisiones, dependencias y reglas del Anexo I son coherentes?",reason:"Validación del conjunto de decisiones almacenadas. No sustituye a la auditoría física ni a la aceptación general.",legalBasis:["LCSP 122 y 116.3 · "+LCSP],evidencePaths:[residual]};
  const status=row(integrity,fields,"SUPPLY");
  if(status.status==="VALIDATED"){
    try{
      const data=datum(fields,residual,"SUPPLY").value;
      assertSupplyAsaAnnexIResidualDecisions(data);
      const issue=supplyAsaAnnexIAdditionalIssues(data,datum(fields,"economic.fundingSource","SUPPLY").value==="EU_FUNDS")||supplyAsaConditionalIssues({fields,caseId:"MATRIX",updatedAt:""},data);
      if(issue)throw Error(issue);
      controls.push(status);
    }catch{controls.push({...status,status:"BLOCKED",editorialState:"REVIEW",requiresNewAnswer:false,stateReason:"El conjunto de datos no supera todas las comprobaciones del Anexo I. Revise las decisiones en sus controles de origen."});}
  }else controls.push({...status,requiresNewAnswer:false});
  return controls;
}
function serviceDescriptors(fields:Fields):DocumentQuestionRow[]{
  let snapshot:ReturnType<typeof serviceAnnexState>|undefined;
  try{snapshot=serviceAnnexState(fields);}catch{/* invalid aggregate evidence cannot be promoted */}
  return SERVICE_ANNEX_I_DESCRIPTORS.map(d=>{
    const condition:Condition|undefined=d.processorOnly||d.nonProcessorOnly?{paths:["service.guidedDataScenario"],active:([v])=>d.processorOnly?v==="PROCESSOR":v!=="PROCESSOR",why:d.processorOnly?"Solo en encargo efectivo de tratamiento.":"Solo cuando no existe encargo de tratamiento."}
      :d.ensOnly?{paths:["service.guidedEnsCategory"],active:([v])=>["BASIC","MEDIUM","HIGH"].includes(String(v)),why:"Solo cuando aplica el ENS."}
      :d.extensionOnly?{paths:["extensionMonths","durationMonths"],active:([e,p])=>typeof e==="number"&&e>0&&typeof p==="number"&&p>=2,why:"Solo si se prevé prórroga y la duración inicial es de al menos dos meses."}
      :d.key==="euConflictPenalty"?equal("economic.fundingSource","EU_FUNDS","Solo en fondos europeos.")
      :d.key==="assignmentGround"?{paths:["execution.assignmentRegime"],active:([v])=>typeof v==="string"&&!/^Se admite la cesión/iu.test(v),why:"Solo cuando no se permite la cesión."}:undefined;
    const def:Definition={id:"service:annex:"+d.key,document:"PCAP",section:d.title.includes("§")?"Anexo I "+(d.title.match(/§\d+(?:\.[A-Z])?/u)?.[0]??""):"Portada",block:d.block,title:d.title,question:d.prompt,reason:[d.help,d.detailPrompt].filter(Boolean).join(" "),legalBasis:[d.legal],evidencePaths:[SERVICE_ANNEX_I_EVIDENCE+"."+d.key],condition};
    const baseline=row(def,fields,"SERVICE");
    if(baseline.status==="NOT_APPLICABLE"||baseline.status==="BLOCKED"||baseline.stateReason.startsWith("Primero confirme"))return baseline;
    const actual=snapshot?.questions.find(q=>q.key===d.key);
    if(actual?.answer&&d.key==="equalPayPenalties"){
      try{if(!equalPayDecisionIsValidated(parseEqualPayPenalty(actual.answer.detail)))return {...baseline,status:"PENDING",editorialState:"REVIEW",requiresNewAnswer:false,stateReason:"La propuesta de penalidad obligatoria requiere revisión jurídica."};}catch{return {...baseline,status:"PENDING",editorialState:"REVIEW",requiresNewAnswer:false,stateReason:"Revise la cuantía y motivación de la penalidad obligatoria."};}
    }
    if(actual?.answer&&(!actual.fromD19||!snapshot?.dataError))return {...baseline,status:"VALIDATED",editorialState:"VALIDATED",requiresNewAnswer:false,stateReason:actual.fromD19?"Traslado desde hechos ya validados en D19, sin nueva pregunta.":"Respuesta validada sobre la base vigente del epígrafe."};
    if(actual?.answer&&actual.fromD19&&snapshot?.dataError)return {...baseline,status:"BLOCKED",editorialState:"REVIEW",requiresNewAnswer:false,stateReason:"Revise la correspondencia de los hechos de tratamiento en D19."};
    if(actual?.stale)return {...baseline,status:"PENDING",editorialState:"REVIEW",requiresNewAnswer:false,stateReason:"La base de esta decisión cambió. Confirme de nuevo su vigencia en el paso de origen."};
    if(actual?.proposal)return {...baseline,status:"PENDING",editorialState:"REVIEW",requiresNewAnswer:false,stateReason:"Hay una propuesta derivada de D19. Revise su correspondencia; no introduzca los datos de nuevo."};
    // An object member alone is insufficient: service Annex I must validate the
    // answer against current basis + options, not just the aggregate stamp.
    if(baseline.status==="VALIDATED")return {...baseline,status:"PENDING",editorialState:"REVIEW",requiresNewAnswer:false,stateReason:"La respuesta guardada requiere comprobación contra las opciones y la base actuales."};
    return baseline;
  });
}

type Item={key:string;section:string;block:MatrixBlock;title:string;question:string;paths:readonly string[];articles:string;reason:string;condition?:Condition;reuse?:readonly string[]};
const item=(key:string,section:string,block:MatrixBlock,title:string,question:string,paths:readonly string[],articles:string,reason:string,condition?:Condition,reuse?:readonly string[]):Item=>({key,section,block,title,question,paths,articles,reason,condition,reuse});
const S="service.asaReviewDecisions.";
const corePcap=(family:Family):Item[]=>{
  const service=family==="SERVICE";
  return [
    ...(service?[item("title","Portada","lb120","Título breve","¿Qué título breve y preciso identifica los tres documentos del expediente?",["service.documentTitle"],"LCSP 99 y 122","Evitar títulos genéricos o que no describen la contratación.")]:[]),
    item("object","Portada / Anexo I §1.A","lb107","Objeto del contrato","¿Qué prestación concreta necesita contratar y para qué finalidad?",["object","contractType","cpvMain"],"LCSP 16–18, 99","La denominación, naturaleza y CPV deben corresponder al objeto."),
    item("locations","Portada / Anexo I §3","lb117","Localización","¿En qué centro o centros se efectuará el contrato y cuál es el lugar principal de ejecución?",service?["technical.executionLocations","technical.executionLocality"]:["technical.executionLocations"],"LCSP 29, 124","El lugar de prestación no se presume por la sede del órgano."),
    item("lots","Anexo I §1.B","lb107","División en lotes","¿Se divide la prestación en lotes?",["lots.divisionIntoLots"],"LCSP 99.3","La indivisión exige motivación específica y la división, delimitación de cada lote."),
    item("no-lots","Anexo I §1.B","lb107","Motivos de no división","¿Qué razones específicas justifican no dividir este contrato en lotes?",["lots.noDivisionJustification"],"LCSP 99.3","No es suficiente una frase genérica.",equal("lots.divisionIntoLots",false,"Solo si se acordó no dividir.")),
    item("lot-structure","Anexo I §1.B","lb107","Definición y CPV de los lotes","¿Qué identificador, nombre, objeto y CPV corresponde a cada lote?",["lots.lots","lots.cpvAssignments"],"LCSP 99.3–5","Cada lote debe estar delimitado por sus prestaciones."),
    item("lot-budget","Anexo I §2.A","lb108","Presupuesto por lote","¿Cómo se distribuye el presupuesto máximo global entre los lotes?",["lots.pblAllocations"],"LCSP 100 y 101","No duplicar el presupuesto del contrato.",equal("lots.divisionIntoLots",true,"Solo cuando hay división.")),
    item("reserve","Anexo I §1.B","lb109","Reserva de contrato","¿Se aplica reserva DA 4.ª o, cuando proceda por objeto, DA 48.ª?",service?["service.tenderOptions.0.reserve4","service.tenderOptions.0.reserve48"]:["administrative.reservedContractDa4"],"LCSP DA 4.ª y DA 48.ª","Motivar alcance y requisitos sin reasignar CPV para encajar la reserva."),
    item("pbl","Anexo I §2.A","lb108","Presupuesto base e IVA","¿Qué base, IVA y total con IVA se han contrastado con el objeto y los precios de mercado?",["baseTenderBudgetCents","economic.initialVatAmountCents","economic.initialPblVatIncludedCents"],"LCSP 100, 102 y 116.4","El IVA y los importes deben conciliarse, sin duplicar lotes."),
    item("breakdown","Anexo I §2.A","lb108","Desglose de costes","¿Qué costes directos, indirectos, salariales cuando procedan y demás gastos forman el presupuesto?",service?[S+"budget.directCents",S+"budget.indirectCents",S+"budget.otherCents",S+"budget.labour"]:["economic.pblCostBreakdown"],"LCSP 100.2 y 116.4","No asignar porcentajes o costes por analogía."),
    item("ve","Anexo I §2.B","lb108","Valor estimado","¿Cuál es el valor estimado sin IVA, incluidas las opciones, prórrogas y modificaciones aplicables?",["economic.legalEstimatedValueCents"],"LCSP 101 y 159.6","Determina el procedimiento y debe conciliarse con todos los componentes."),
    item("price","Anexo I §2.C / Anexo V","lb108","Sistema de determinación del precio","¿Cómo se determina el precio: tanto alzado, por unidades o por prestaciones diferenciadas, y cómo se comparan las ofertas?",service?["service.priceComponents",S+"award.pricePoints"]:["economic.priceDeterminationRegime","economic.unitPrices"],"LCSP 102, 145 y 146","Distinguir prestaciones ciertas de las cantidades estimadas por necesidades."),
    item("needs","Anexo I §1.A / §2","lb108","Prestaciones por necesidades","¿Existe presupuesto máximo por necesidades DA 33.ª y qué prestaciones abarca?",service?[S+"modification.needsBasedComponents"]:["economic.needsBasedContractDa33","economic.budgetCoversEntireContractLife"],"LCSP DA 33.ª","Las unidades estimadas no garantizan consumo."),
    item("maximum-budget","Anexo I §2","lb108","Presupuesto máximo aprobado","¿Qué importe máximo aprobado limita los pedidos sucesivos?",["economic.maximumApprovedBudgetCents"],"LCSP DA 33.ª","Delimitar la obligación de consumo real sin superar el crédito.",equal("economic.needsBasedContractDa33",true,"Solo cuando se contrata por necesidades.")),
    item("funding","Anexo I §2 / portada","lb109","Fuente de financiación","¿Qué perfil de financiación está acreditado para seleccionar el modelo oficial?",["economic.fundingSource"],"LCSP 116.3","No equiparar financiación regional FSE+ y EaSI ni usar emblemas por analogía."),
    ...(service?[item("eu","Anexo I §2 / portada","lb120","Financiación europea acreditada","¿Qué programa, referencia del acto, porcentaje, régimen y obligaciones de financiación se han acreditado?",["service.asaEuFunding.fund","service.asaEuFunding.managementMode","service.asaEuFunding.operationReference"],"LCSP 116.3; reglas de la operación","Los emblemas y obligaciones específicas deben corresponder a la operación real.",equal("economic.fundingSource","EU_FUNDS","Solo en fondos europeos."))]:[]),
    item("annualities","Anexo I §2","lb108","Anualidades","¿Qué ejercicios, importes con IVA y aplicaciones presupuestarias corresponden al presupuesto?",service?[S+"budget.annualities"]:["economic.annualityBudgetRows"],"LCSP 116.3","Conciliar el PBL con las anualidades y el crédito."),
    item("duration","Anexo I §3","lb117","Duración y prórrogas","¿Cuál es la duración inicial y la duración máxima de prórrogas?",["durationMonths","extensionMonths"],"LCSP 29","Evitar contradicciones entre plazo, presupuesto y valor estimado."),
    item("extension","Anexo I §3","lb117","Estructura y preaviso de prórroga","¿Qué estructura de prórrogas y preaviso exige el pliego?",["execution.extensionStructure","execution.extensionNoticeMonths"],"LCSP 29.2","La prórroga expresa no es automática.",{paths:["extensionMonths"],active:([v])=>typeof v==="number"&&v>0,why:"Solo si existe prórroga prevista."}),
    item("procedure","Anexo I §5","lb109","Procedimiento y tramitación","¿Qué procedimiento y tramitación corresponden al valor estimado y circunstancias de este expediente?",["procedure","processing.processingType"],"LCSP 116.4, 119, 131 y 159.6","No adaptar el expediente al modelo disponible si no encaja jurídicamente."),
    ...(service?[item("mesa","Anexo I §5","lb109","Mesa y variantes","¿Se constituye mesa y se admiten variantes? ¿Con qué reglas objetivas?",["service.tenderOptions.0.mesa","service.tenderOptions.0.variants"],"LCSP 142, 159.6 y 326","Confirmar la regla conforme al modelo y a los criterios."),item("urgent","Anexo I §5","lb109","Resolución de urgencia","¿Qué fecha de resolución motivada acuerda la tramitación urgente?",["service.urgencyResolutionDate"],"LCSP 119","No inferir urgencia por el plazo.",equal("processing.processingType","URGENTE","Solo en urgencia."))]:[]),
    item("solvency","Anexo I §6","lb110","Capacidad y solvencia","¿Qué requisitos de aptitud y solvencia procedentes, proporcionados y vinculados al objeto se especificarán?",["criteria.economicSolvency","criteria.technicalSolvency"],"LCSP 65, 74, 86–92 y 159.6.b","Distinguir el requisito sustantivo de su acreditación en ASA."),
    ...(service?[item("authorization","Anexo I §6","lb110","Habilitación empresarial","¿Se exige habilitación empresarial o profesional para ejecutar el servicio?",["service.professionalAuthorizationRequired"],"LCSP 65.2","No presuponer licencias por CPV."),item("authorization-detail","Anexo I §6","lb110","Detalle de habilitación","¿Qué norma, requisito y forma de comprobación justifican la habilitación?",["service.professionalAuthorizationText"],"LCSP 65.2","No exigir habilitación ajena al objeto.",equal("service.professionalAuthorizationRequired",true,"Solo si se exige habilitación."))]:[]),
    item("criteria","Anexo I §7.A / Anexo V","lb111","Criterios y ponderaciones","¿Qué criterios y ponderaciones, reglas automáticas y vinculación con el objeto se validan?",service?[S+"award.pricePoints",S+"award.quality"]:["criteria.awardCriteria","criteria.judgmentCriteriaExist"],"LCSP 145, 146 y 159.6.c","Suma de ponderaciones y funcionamiento verificable."),
    item("abnormal","Anexo I §7.B","lb111","Anormalidad de ofertas","¿Qué parámetros objetivos permiten identificar una oferta presuntamente anormal, incluyendo todos los criterios?",service?[S+"award.abnormal"]:["criteria.abnormallyLowTenderParameters"],"LCSP 149; RGLCAP 85 cuando proceda","No confundir presunción de baja con exclusión."),
    item("tie","Anexo I §7.C","lb111","Desempate","¿Qué criterios de desempate se han elegido o se aplica el régimen legal supletorio?",service?["service.tieBreakMode","criteria.tieBreakCriteria"]:["criteria.tieBreakCriteria"],"LCSP 147","No inferir un desempate técnico de una oferta."),
    item("conditions","Anexo I §8.A–B","lb113","Condiciones especiales","¿Qué condiciones especiales vinculadas al objeto se exigen, con comprobación y consecuencias?",service?["service.executionConsequences"]:["execution.specialExecutionConditions","execution.specialExecutionConditionsVerification","execution.specialExecutionConditionsConsequences"],"LCSP 202, 192, 211.1.f","No duplicar consecuencias ni convertir todas las condiciones en esenciales."),
    item("subcontract","Anexo I §9","lb114","Subcontratación","¿Qué régimen, tareas críticas, obligaciones de comunicación y control de pagos son aplicables?",["execution.subcontractingRegime","execution.subcontractingCriticalTasks","execution.subcontractingPriorOfferDisclosure"],"LCSP 215–217","Identificar exigencias aplicables sin prohibición general indebida."),
    item("payment","Anexo I §11","lb117","Recepción y pago","¿Qué recepción o conformidad y modalidad de abono verifican que la prestación se ejecutó?",service?["execution.receiptAndAcceptanceRegime","service.paymentType"]:["execution.receiptAndAcceptanceRegime","execution.paymentRegime"],"LCSP 198 y 210","Separar entrega, aceptación y pago."),
    ...(service?[item("dir3","Anexo I §11","lb117","Facturación y DIR3","¿Qué órgano gestor, unidad tramitadora y oficina contable con sus tres códigos DIR3 se han acreditado?",["service.invoiceDir3","execution.invoiceSubmissionRegime"],"LCSP 198; Ley 25/2013","Nunca reutilizar códigos del modelo.")]:[]),
    item("warranty","Anexo I §12","lb112","Plazo de garantía","¿Qué plazo de garantía se fija o cuál es el fundamento de su exclusión?",["guarantees.warrantyPeriodMonths","guarantees.warrantyPeriodRegime"],"LCSP 210, 305","No confundir garantía de ejecución y plazo de garantía de la prestación."),
    item("assignment","Anexo I §12","lb114","Cesión","¿Qué régimen y requisitos de cesión se aplican?",["execution.assignmentRegime","execution.assignmentRequirements"],"LCSP 214","No contradecir el régimen de cesión legalmente procedente."),
    item("modification","Anexo I §14","lb115","Modificación prevista","¿Qué modificaciones se prevén, con causa, alcance, límites, procedimiento y efecto económico, o no se prevén?",service?[S+"modification.reductionPercent",S+"modification.extensionCents"]:["execution.plannedModificationRegime","modificationPercent"],"LCSP 204 y DA 33.ª","Se cuantifica en el valor estimado y no cambia precios unitarios."),
    item("price-revision","Anexo I §2.C","lb116","Revisión de precios","¿Se aplica revisión de precios y qué régimen jurídicamente verificable se ha aprobado?",["economic.priceRevisionRegime"],"LCSP 103","No asimilar revisión a variación por objetivos."),
    item("data","Anexo I §15","lb119","Escenario de datos","¿Qué acceso o tratamiento de datos se prevé y qué régimen de seguridad y protección se ha validado?",service?["service.guidedDataScenario","dataProtection.personalDataRegime","service.guidedEnsCategory","security.ensRegime"]:["dataProtection.processingScenario","dataProtection.personalDataRegime","security.ensRegime"],"LCSP 122.2; RGPD 28; RD 311/2022","La protección de datos y el ENS no se deducen automáticamente del CPV."),
    ...(service?[item("subrogation","Anexo I §10 / Anexo XIV cuando proceda","lb120","Subrogación de personal","¿Existe obligación de subrogación conforme a norma, convenio o acuerdo y qué información no nominativa se acredita?",[S+"subrogation.required",S+"subrogation.reason"],"LCSP 130","No presumir obligación ni trasladar datos nominativos innecesarios.")]:[]),
  ].map(i=>i.key==="lot-structure"?{...i,condition:equal("lots.divisionIntoLots",true,"Solo si existe división en lotes.")}:i)
  .filter(i=>service?i.key!=="maximum-budget":true);
};
const pcapDefinition=(i:Item,family:Family):Definition=>({id:"pcap:"+i.key,document:"PCAP",section:i.section,block:i.paths.some(p=>editorBlock(family,p,i.block)==="lb120")?"lb120":i.block,sourceBlock:i.block,title:i.title,question:i.question,reason:i.reason,
  legalBasis:[i.articles+" · "+LCSP],evidencePaths:i.paths,condition:i.condition,reuse:i.reuse});
type CanonicalItem={paths:readonly string[];block:MatrixBlock;question:string;reason?:string;condition?:Condition};
const canon=(family:Family):Record<string,CanonicalItem>=>{
  const service=family==="SERVICE", competence=service?"service.competenceBasis":"administrative.competenceBasis", tasks=S+"technical.tasks";
  return {
    BACKGROUND_COMPETENCE:{block:"lb107",question:"¿Qué antecedentes, unidad promotora, órgano y título competencial o delegación justifican el expediente?",paths:["administrative.promotingUnit","administrative.contractingAuthority",competence]},
    NEED_SUITABILITY:{block:"lb107",question:"¿Qué necesidad pública concreta debe atenderse y por qué es idónea la prestación propuesta?",paths:["need"]},
    OBJECT_NATURE_CPV:{block:"lb107",question:"¿Qué objeto, naturaleza contractual y código CPV se han delimitado y comprobado?",paths:["object","contractType","cpvMain"]},
    LOTS:{block:"lb107",question:"¿La división o no división ya decidida tiene una motivación específica y coherente con el objeto?",paths:["lots.divisionIntoLots"]},
    BUDGET_PRICE:{block:"lb108",question:"¿Cómo se acreditan el cálculo del presupuesto, sus costes, IVA y forma de fijar el precio?",paths:service?["baseTenderBudgetCents","economic.initialVatAmountCents",S+"budget.pricingEvidence",S+"budget.directCents","service.priceComponents"]:["baseTenderBudgetCents","economic.initialVatAmountCents","economic.pblCostBreakdown","economic.priceDeterminationRegime","economic.valuationMethodology","economic.valuationEvidenceSufficient"]},
    ESTIMATED_VALUE:{block:"lb108",question:"¿Cómo se acredita el valor estimado global y sus componentes económicos?",paths:service?["economic.legalEstimatedValueCents",S+"modification.extensionCents"]:["economic.legalEstimatedValueCents","economic.estimatedValueCalculationMethod"]},
    FUNDING_ANNUALITIES:{block:"lb108",question:"¿En qué ejercicios y aplicaciones presupuestarias se financia el expediente?",paths:service?["economic.fundingSource",S+"budget.annualities"]:["economic.fundingSource","economic.annualityBudgetRows"]},
    DURATION_EXTENSIONS:{block:"lb117",question:"¿Por qué son adecuados el plazo inicial, hitos y prórrogas ya definidos?",paths:["durationMonths","extensionMonths"]},
    PROCEDURE_PROCESSING:{block:"lb109",question:"¿Por qué el procedimiento y tipo de tramitación elegidos son adecuados al expediente?",paths:["procedure","processing.processingType"]},
    CAPACITY_SOLVENCY:{block:"lb110",question:"¿Cómo se justifica la proporcionalidad de los requisitos de capacidad y solvencia aplicables?",paths:["criteria.economicSolvency","criteria.technicalSolvency"]},
    AWARD_CRITERIA:{block:"lb111",question:"¿Qué criterios, ponderaciones y fórmula o baremo justifican la adjudicación?",paths:service?[S+"award.pricePoints",S+"award.quality"]:["criteria.awardCriteria","criteria.formulaJustification"]},
    GUARANTEES:{block:"lb112",question:"¿Qué régimen de garantías y plazo se justifican conforme al procedimiento?",paths:["guarantees.warrantyPeriodRegime","guarantees.warrantyPeriodMonths"]},
    SPECIAL_EXECUTION:{block:"lb113",question:"¿Cómo se vinculan las condiciones especiales a la ejecución y cómo se acredita su cumplimiento?",paths:service?["service.executionConsequences"]:["execution.specialExecutionConditions","execution.specialExecutionConditionsJustification","execution.specialExecutionConditionsVerification","execution.specialExecutionConditionsConsequences"]},
    SUBCONTRACTING_ASSIGNMENT:{block:"lb114",question:"¿Qué régimen de subcontratación y cesión se justifica y qué controles se establecen?",paths:["execution.subcontractingRegime","execution.assignmentRegime"]},
    MODIFICATIONS:{block:"lb115",question:"¿Qué modificaciones se justifican, con causa, alcance y efecto en el valor estimado, o se excluyen?",paths:service?[S+"modification.reductionPercent",S+"modification.extensionCents"]:["execution.plannedModificationRegime","modificationPercent"]},
    PRICE_REVISION:{block:"lb116",question:"¿Cuál es el motivo y régimen de revisión de precios, o de su no aplicación?",paths:["economic.priceRevisionRegime","economic.priceRevisionJustification"]},
    MANAGEMENT_EXECUTION_PAYMENT:{block:"lb117",question:"¿Quién supervisa la ejecución, cómo se acredita la conformidad y cuándo corresponde el pago?",paths:service?["administrative.contractManager","service.performanceControlRegime","execution.receiptAndAcceptanceRegime","service.paymentType"]:["administrative.contractManager","execution.contractManagerFunctions","execution.performanceMonitoringRegime","execution.receiptAndAcceptanceRegime","execution.paymentRegime"]},
    DATA_SECURITY:{block:"lb119",question:"¿Qué régimen de protección de datos, ENS y seguridad aplicable al contrato se ha validado?",paths:["dataProtection.personalDataRegime","security.ensRegime","security.informationSecurityRegime"]},
    CONCLUSION_PROPOSAL:{block:"lb120",question:"¿Se ha realizado la revisión documental y de coherencia de los tres documentos de este expediente?",paths:["closure."+ (service?"serviceAsaDraftReviewRecord":"finalConsentRecord")],reason:"El estado de revisión no equivale por sí solo a aprobación administrativa ni a ausencia de carencias jurídicas."},
    TECHNICAL_OBJECT_SCOPE:{block:"lb118",question:"¿Qué resultado y alcance técnico concreto debe conseguirse, con qué prestaciones?",paths:["object","technical.technicalPurpose"]},
    TECHNICAL_MANAGEMENT:{block:"lb117",question:"¿Qué persona o unidad dirige el seguimiento técnico y con qué funciones?",paths:["administrative.contractManager","execution.contractManagerFunctions"]},
    TERM_LOCATION_DELIVERY:{block:"lb117",question:"¿En qué lugares, plazos, hitos y condiciones se realiza la entrega o ejecución?",paths:["technical.executionLocations","durationMonths","execution.receiptAndAcceptanceRegime"]},
    MINIMUM_TECHNICAL_REQUIREMENTS:{block:"lb118",question:"¿Qué requisitos mínimos mensurables, equivalencias y condiciones de accesibilidad debe cumplir cada prestación?",paths:service?["technical.technicalRequirements",tasks+"[].scope",tasks+"[].method","technical.equivalenceRegime","technical.accessibilityRegime"]:["technical.technicalRequirements","economic.unitPrices","technical.equivalenceRegime","technical.accessibilityRegime"]},
    PERSONNEL_MATERIAL_MEANS:{block:"lb118",question:"¿Qué medios personales, materiales o de instalación necesita realmente la prestación y cómo se comprueban?",paths:service?[tasks+"[].means"]:["technical.technicalRequirements"]},
    COORDINATION_QUALITY:{block:"lb118",question:"¿Cómo se coordinan y verifican los requisitos técnicos y el nivel de calidad exigido?",paths:service?[tasks+"[].frequency",tasks+"[].deadline",tasks+"[].proof","service.performanceControlRegime"]:["technical.verificationMethods","execution.performanceMonitoringRegime"]},
    RECEPTION_CONFORMITY:{block:"lb117",question:"¿Qué pruebas, entregables, actas y correcciones determinan la conformidad efectiva?",paths:service?["execution.receiptAndAcceptanceRegime",tasks+"[].acceptance"]:["execution.receiptAndAcceptanceRegime"]},
    TECHNICAL_OBLIGATIONS:{block:"lb118",question:"¿Qué obligaciones técnicas, método, frecuencia, plazos y evidencia se exigen a cada prestación?",paths:service?["technical.technicalRequirements",tasks+"[].scope",tasks+"[].method",tasks+"[].frequency",tasks+"[].deadline",tasks+"[].proof"]:["technical.technicalRequirements","technical.verificationMethods"]},
    WARRANTY_SUPPORT:{block:"lb112",question:"¿Qué garantía técnica, reposición, mantenimiento y soporte se exigen en el caso concreto?",paths:["guarantees.warrantyPeriodRegime"]},
    INFORMATION_SECURITY:{block:"lb119",question:"¿Qué medidas técnicas de confidencialidad, seguridad y continuidad se aplican, sin ampliar el encargo?",paths:["dataProtection.personalDataRegime","security.informationSecurityRegime","security.incidentContinuityRegime"]},
    ENVIRONMENT_WASTE:{block:"lb118",question:"¿Qué obligaciones técnicas ambientales, sostenibilidad y gestión de residuos son comprobables?",paths:["technical.environmentalTechnicalRegime"]},
    TECHNICAL_DOCUMENTATION_ANNEXES:{block:service?"lb120":"lb118",question:"¿Qué inventario o anexos técnicos acreditados completan las prescripciones y recepción, o se justifica que no proceden?",paths:service?[S+"technical.inventory","service.technicalAnnexes"]:["economic.unitPrices","technical.technicalRequirements"]},
    INSUFFICIENCY_OF_MEANS:{block:"lb107",question:"¿Por qué los medios propios son insuficientes para prestar el servicio?",paths:["service.insufficiencyOfOwnMeansJustification"]},
    EUROPEAN_FUNDS:{block:"lb109",question:"¿Qué obligaciones, programa y cofinanciación acreditados se trasladan a la Memoria?",paths:service?["service.asaEuFunding"]:[R("euFundName"),R("euCofinancingPercent")],condition:equal("economic.fundingSource","EU_FUNDS","Solo en financiación europea.")},
    SUCCESSIVE_NEEDS_DA33:{block:"lb108",question:"¿Qué presupuesto máximo y alcance por necesidades justifican el régimen DA 33.ª?",paths:["economic.maximumApprovedBudgetCents","economic.budgetCoversEntireContractLife"],condition:equal("economic.needsBasedContractDa33",true,"Solo en suministro por necesidades.")},
    ESTIMATED_CONSUMPTION:{block:"lb108",question:"¿Qué catálogo de unidades estimadas y precios unitarios cubre la vigencia inicial completa?",paths:["economic.unitPrices"],condition:equal("economic.needsBasedContractDa33",true,"Solo en suministro por necesidades.")},
    DEFECTIVE_GOODS:{block:"lb117",question:"¿Cómo se acredita un bien defectuoso y qué plazos y forma de reposición se prevén?",paths:["execution.receiptAndAcceptanceRegime",R("defectivePerformancePenalty")],condition:equal("economic.needsBasedContractDa33",true,"Solo en suministro por necesidades.")},
    SOFTWARE_LICENSING:{block:"lb118",question:"¿Qué licencias, derechos de uso, niveles de soporte y actualizaciones se necesitan?",paths:["technical.licenseRequirements","technical.supportRequirements"],condition:equal("technical.supplyVariant","ICT_LICENSE_OR_SOFTWARE","Solo en licencias o software.")},
    DIGITAL_COMPATIBILITY:{block:"lb118",question:"¿Qué condiciones de compatibilidad, puesta en marcha e interoperabilidad se verifican?",paths:["technical.technicalRequirements","technical.verificationMethods"],condition:equal("technical.supplyVariant","DIGITAL_EQUIPMENT","Solo en equipamiento digital.")},
    PLATFORM_LEVELS:{block:"lb118",question:"¿Qué plataforma, niveles de servicio, integración y ubicación de datos corresponden al componente de servicio?",paths:["technical.hasServicePlatformComponent","technical.technicalRequirements","dataProtection.serverLocationAndSubprocessingRegime"],condition:equal("technical.supplyVariant","SUPPLY_WITH_SERVICE_COMPONENT","Solo en suministro con componente de servicio.")},
    HEALTH_TRACEABILITY:{block:"lb118",question:"¿Qué prescripciones sanitarias, trazabilidad y logística hospitalaria constan acreditadas?",paths:["technical.technicalRequirements","technical.verificationMethods"],condition:equal("technical.supplyVariant","MEDICAL_FRAMEWORK","Solo en el supuesto sanitario.")},
    FURNITURE_INSTALLATION:{block:"lb118",question:"¿Qué mediciones, transporte, montaje y comprobación de funcionamiento se exigen?",paths:["technical.hasInstallationOrAssembly","technical.technicalRequirements","technical.verificationMethods"],condition:equal("technical.supplyVariant","FURNITURE_INSTALLATION","Solo en mobiliario e instalación.")},
    SERVICE_PERSONNEL_SUBROGATION:{block:"lb118",question:"¿Qué medios personales, horarios, organización y obligación o no de subrogación se han acreditado?",paths:[tasks,S+"subrogation.required",S+"subrogation.reason"]},
  };
};
function canonicalRows(fields:Fields,family:Family):DocumentQuestionRow[]{
  const map=canon(family);
  const optional=family==="SERVICE"?["INSUFFICIENCY_OF_MEANS","EUROPEAN_FUNDS","SERVICE_PERSONNEL_SUBROGATION"]:["EUROPEAN_FUNDS","SUCCESSIVE_NEEDS_DA33","ESTIMATED_CONSUMPTION","DEFECTIVE_GOODS","SOFTWARE_LICENSING","DIGITAL_COMPATIBILITY","PLATFORM_LEVELS","HEALTH_TRACEABILITY","FURNITURE_INSTALLATION"];
  const sections=[...CANONICAL_MEMORY_CORE,...CANONICAL_PPT_CORE,...CANONICAL_MEMORY_OVERLAYS.filter(s=>optional.includes(s.id)),...CANONICAL_PPT_OVERLAYS.filter(s=>optional.includes(s.id))];
  return sections.map((s:CanonicalDocumentSection)=>{
    const d=map[s.id];
    if(!d)throw Error("Epígrafe canónico sin matriz: "+s.id);
    return row({id:"canonical:"+s.document+":"+s.id,document:s.document==="MEMORY"?"MEMORIA":"PPT",section:s.number+" · "+s.title,block:d.paths.some(p=>editorBlock(family,p,d.block)==="lb120")?"lb120":d.block,sourceBlock:d.block,title:s.title,question:d.question,
      reason:d.reason??"Reutilizar exclusivamente la evidencia de los pasos de origen. Epígrafe del canon interno de Memoria y PPT basado en el corpus real; no equivale a una plantilla oficial transversal.",
      legalBasis:s.legalArticles.map(a=>a+" · "+LCSP),evidencePaths:d.paths,condition:d.condition},fields,family);
  });
}

function profile(fields:Fields,family:Family|null):{supportedProfile:boolean;profileStatus:DocumentQuestionMatrix["profileStatus"];profileReason:string}{
  if(!family)return {supportedProfile:false,profileStatus:"UNSELECTED",profileReason:"Confirme el tipo de contrato para seleccionar la matriz física acreditada."};
  const get=(p:string)=>datum(fields,p,family);
  const [procedure,funding,lots]=["procedure","economic.fundingSource","lots.divisionIntoLots"].map(get);
  if(procedure?.validated&&procedure.value!=="ABIERTO_SIMPLIFICADO_ABREVIADO")return {supportedProfile:false,profileStatus:"UNSUPPORTED",profileReason:"Solo consta acreditada la cobertura física del PCAP abreviado. No se cambiará el procedimiento validado."};
  if(funding?.validated&&!(family==="SUPPLY"?["AUTOFINANCED","AUTOFINANCIADA","EU_FUNDS"]:["AUTOFINANCED","EU_FUNDS"]).includes(String(funding.value)))return {supportedProfile:false,profileStatus:"UNSUPPORTED",profileReason:"La financiación validada no dispone de perfil físico acreditado."};
  if(family==="SERVICE"&&lots?.validated&&lots.value!==false)return {supportedProfile:false,profileStatus:"UNSUPPORTED",profileReason:"El servicio está dividido en lotes; no se presupone la cobertura del modelo sin lotes."};
  if(!procedure?.validated||!funding?.validated||!lots?.validated)return {supportedProfile:false,profileStatus:"UNSELECTED",profileReason:"Falta confirmar procedimiento, financiación o división en lotes."};
  return {supportedProfile:true,profileStatus:"SUPPORTED",profileReason:"Perfil ASA reconocido. La matriz orienta la revisión de evidencias; no certifica calidad jurídica, operatividad, adecuación de fuente ni publicación."};
}
/** Proyección de solo lectura y sin incluir textos de expediente, nombres, importes,
 * documentos ni datos personales de respuestas. Reusa descriptores y estados del
 * Anexo I y el canon Memoria/PPT; no modifica ni sustituye las puertas legales. */
export function buildDocumentQuestionMatrix(fields:Fields):DocumentQuestionMatrix{
  const f=fields.contractType;
  const family=f?.status==="HUMAN_VALIDATED"&&f.humanValidated&&(f.value==="SUPPLY"||f.value==="SERVICE")?f.value:null;
  const p=profile(fields,family);
  let rows:DocumentQuestionRow[]=family?[...corePcap(family).map(i=>row(pcapDefinition(i,family),fields,family)),...(family==="SUPPLY"?supplyResidual(fields):serviceDescriptors(fields)),...canonicalRows(fields,family)]:[];
  // A requested answer may feed multiple document epígrafes; show it once as
  // a question at the original step, with subsequent rows as dependent review.
  const askOnce=new Set<string>();
  rows=rows.map(r=>{
    if(r.status!=="PENDING"||!r.requiresNewAnswer||!family)return {...r,answerPaths:[]};
    const pending=r.answerPaths.filter(k=>!askOnce.has(k));
    if(!pending.length)return {...r,answerPaths:[],requiresNewAnswer:false,stateReason:"Este dato también alimenta otro epígrafe. Complete la pregunta en el paso de origen una sola vez."};
    pending.forEach(k=>askOnce.add(k));return {...r,answerPaths:pending};
  });
  // Uncovered physical profile must never be scored as fully validated.
  if(p.profileStatus==="UNSUPPORTED")rows=rows.map(r=>r.document==="PCAP"&&r.status!=="NOT_APPLICABLE"?{...r,status:"BLOCKED",editorialState:"REVIEW",requiresNewAnswer:false,answerPaths:[],stateReason:p.profileReason}:r);
  const summary={total:rows.length,validated:0,pending:0,notApplicable:0,blocked:0};
  for(const r of rows)summary[r.status==="NOT_APPLICABLE"?"notApplicable":r.status.toLowerCase() as "validated"|"pending"|"blocked"]++;
  return {version:"QUESTION_MATRIX_V1",family,...p,summary,rows};
}
