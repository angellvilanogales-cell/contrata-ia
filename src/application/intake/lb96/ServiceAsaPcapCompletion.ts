import { readServiceDataFacts } from "./ServiceAsaAnnexI";
import { evaluatePriceRevisionDecision, type PriceRevisionDecisionInput } from "../lb116/PriceRevisionDecisionEngine";
import type { UniversalEvidenceRecord } from "../lb52/UniversalEvidenceWorkspace";

type Fields=UniversalEvidenceRecord["fields"];
export type InvoiceDir3Unit={name:string;code:string};
export type PcapCompletionBlock="priceRevision"|"guarantees"|"execution"|"data";
function read(fields:Fields,key:string) {
  const x=fields[key];
  return x?.status==="HUMAN_VALIDATED"&&x.humanValidated&&x.humanValidation?.by&&x.humanValidation.at?x.value:undefined;
}
function text(fields:Fields,key:string){
  const v=read(fields,key);
  return typeof v==="string"?v.trim():"";
}
export function parseServiceInvoiceDir3(value:unknown):InvoiceDir3Unit[] {
  if(!Array.isArray(value)||![0,3].includes(value.length))throw new Error("Complete en Ejecución los tres órganos de facturación y sus códigos DIR3.");
  return value.map(v=>{
    if(v&&typeof v==="object"&&v.name===""&&v.code==="")return {name:"",code:""};
    if(!v||typeof v!=="object"||typeof v.name!=="string"||!v.name.trim()||v.name.length>160||
      typeof v.code!=="string"||!/^[A-Z0-9]{9}$/u.test(v.code)) {
      throw new Error("Indique en Ejecución los nombres de facturación y códigos DIR3 válidos de nueve caracteres.");
    }
    return {name:v.name.trim(),code:v.code};
  });
}
export function readServicePcapCompletion(fields:Fields){
  const issues:{block:PcapCompletionBlock;detail:string}[]=[];
  const issue=(block:PcapCompletionBlock,detail:string)=>issues.push({block,detail});
  const priceRevisionSupported=read(fields,"economic.priceRevisionPhysicalProfileSupported");
  const priceRevisionText=text(fields,"economic.priceRevisionRegime");
  const noRevision=priceRevisionSupported===true&&!!priceRevisionText;
  let affirmativeRevision:{long:boolean;formula:string;justification:string;weights:string;indices:string;limits:string}|undefined;
  const facts=read(fields,"service.priceRevisionFacts") as PriceRevisionDecisionInput|undefined;
  if(!noRevision&&facts?.contractType==="SERVICE"&&facts.selectedRegime==="PERIODIC_PREDETERMINED"&&typeof facts.investmentRecoveryPeriodYears==="number"){
    try{
      const r=evaluatePriceRevisionDecision(facts);
      const comparable=[[r.priceRevisionRegime,"economic.priceRevisionRegime"],[r.formula,"economic.priceRevisionFormula"],[r.justification,"economic.priceRevisionJustification"],[r.costStructure,"economic.priceRevisionCostStructure"],[r.indices,"economic.priceRevisionIndices"],[r.accrualLimits,"economic.priceRevisionAccrualLimits"]] as const;
      if(comparable.every(([value,key])=>text(fields,key)===value))affirmativeRevision={long:facts.investmentRecoveryPeriodYears>=5,formula:r.formula,justification:r.justification,weights:r.costStructure,indices:r.indices,limits:r.accrualLimits};
    }catch{/* no inference from a contradictory/incomplete source */}
  }
  if(!noRevision&&!affirmativeRevision)issue("priceRevision",priceRevisionSupported===false?
    "Anexo I §2.C: vuelva a confirmar en Revisión de precios los hechos, tramo de recuperación, fórmula y los índices correspondientes.":
    "Anexo I §2.C: confirme el régimen en Revisión de precios.");
  if(affirmativeRevision)issue("priceRevision","Anexo I §2.C: verificar jurídicamente la procedencia de la revisión, fórmula, pesos, índices oficiales y soporte económico antes de aprobar el expediente.");

  const warranty=read(fields,"guarantees.warrantyPeriodMonths"), warrantyText=text(fields,"guarantees.warrantyPeriodRegime");
  const warrantyMonths=typeof warranty==="number"&&Number.isInteger(warranty)&&warranty>=0&&warrantyText?warranty:undefined;
  if(warrantyMonths===undefined)issue("guarantees","Anexo I §12: confirme el plazo de garantía y su motivación en Garantías.");
  const acceptance=text(fields,"execution.receiptAndAcceptanceRegime");
  const invoicing=text(fields,"execution.invoiceSubmissionRegime");
  let dir3:InvoiceDir3Unit[]=[];
  const rows=read(fields,"service.invoiceDir3");
  if(rows!==undefined)try{dir3=parseServiceInvoiceDir3(rows);}catch{/* unresolved data cannot be printed as DIR3 */}
  if(!acceptance)issue("execution","Anexo I §11: confirme plazo y régimen de conformidad en Ejecución.");
  if(!invoicing||dir3.length!==3||dir3.some(row=>!row.code))issue("execution","Anexo I §11: confirme la facturación y los tres órganos y códigos DIR3 en Ejecución. No se reutiliza el código del modelo.");
  const scenarioKey=read(fields,"service.guidedDataScenario");
  const scenario=scenarioKey==="NO_ACCESS"||scenarioKey==="INCIDENTAL_ACCESS"||scenarioKey==="PROCESSOR"?scenarioKey:undefined;
  const data=text(fields,"dataProtection.personalDataRegime"), agreement=text(fields,"dataProtection.processorAgreementRegime");
  const servers=text(fields,"dataProtection.serverLocationAndSubprocessingRegime"), transfers=text(fields,"dataProtection.internationalTransferRegime");
  const ensKey=read(fields,"service.guidedEnsCategory");
  const ens=ensKey==="NOT_APPLICABLE"||ensKey==="BASIC"||ensKey==="MEDIUM"||ensKey==="HIGH"?ensKey:undefined;
  const ensText=text(fields,"security.ensRegime");
  if(!ens||!ensText)issue("data","Anexo I §6: confirme si aplica el ENS y, en su caso, la categoría en Datos y seguridad.");
  if(!scenario||!data)issue("data","Anexo I §15: confirme el escenario de protección de datos en Datos y seguridad.");
  const dataError=readServiceDataFacts(fields).error;if(dataError)issue("data",dataError);

  return {noRevision,priceRevisionText,affirmativeRevision,warrantyMonths,warrantyText,acceptance,invoicing,dir3,
    scenario:scenario&&data?scenario:undefined,data,agreement,servers,transfers,ens:ens&&ensText?ens:undefined,ensText,issues};
}
