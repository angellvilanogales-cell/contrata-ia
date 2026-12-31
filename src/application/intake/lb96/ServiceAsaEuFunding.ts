import { identifyServiceEuBrand } from "./ServiceAsaEuBranding";
/** Decisions supplied and confirmed by the contracting authority, never inferred from the source model. */
export const SERVICE_ASA_EU_FUNDING_FIELD="service.asaEuFunding";
export type ServiceAsaFunding="AUTOFINANCED"|"EU_FUNDS";
export const EU_MANAGEMENT_MODES=["SHARED_ANDALUCIA","DIRECT_EU","PRTR_MRR","OTHER","UNKNOWN"] as const;
export type EuManagementMode=typeof EU_MANAGEMENT_MODES[number];
export function isEuManagementMode(value:unknown):value is EuManagementMode{return typeof value==="string"&&(EU_MANAGEMENT_MODES as readonly string[]).includes(value);}
export const EU_MANAGEMENT_LABELS:Record<EuManagementMode,string>={SHARED_ANDALUCIA:"Gestión compartida · programa de Andalucía",DIRECT_EU:"Gestión directa de la Unión Europea (p. ej., EaSI)",PRTR_MRR:"MRR / PRTR",OTHER:"Otro régimen acreditado",UNKNOWN:"Pendiente de acreditar"};
export type ServiceAsaEuFunding={fund:string;managementMode?:EuManagementMode;percent:number;operationReference:string;obligations:string;prtr:boolean;prtrMeasures:string;arbitration:boolean;arbitrationDetails:string};
export function isServiceAsaFunding(value:unknown):value is ServiceAsaFunding{return value==="AUTOFINANCED"||value==="EU_FUNDS";}
export function parseServiceAsaEuFunding(input:unknown):ServiceAsaEuFunding{
 if(!input||typeof input!=="object"||Array.isArray(input))throw Error("Confirme los datos de financiación europea antes de generar el borrador.");
 const d=input as Record<string,unknown>;
 const required=(key:string,label:string)=>{const v=d[key];if(typeof v!=="string"||!v.trim()||v.length>8000||/^(?:pendiente(?: de confirmar)?|no consta|no procede|por determinar|fondos europeos|[_. -]+)$/iu.test(v.trim()))throw Error("Financiación europea: indique "+label+".");return v.trim();};
 if(typeof d.percent!=="number"||!Number.isFinite(d.percent)||d.percent<=0||d.percent>100||Math.abs(d.percent*10000-Math.round(d.percent*10000))>1e-7)throw Error("Financiación europea: porcentaje de cofinanciación acreditado entre 0 y 100 (mayor que 0).");
 if(typeof d.prtr!=="boolean"||typeof d.arbitration!=="boolean")throw Error("Financiación europea: confirme expresamente PRTR y la propuesta relativa al arbitraje.");
 const fund=required("fund","el tipo de fondo o programa");
 if(/\b(PRTR|MRR|NEXT[ -]?GENERATION(?:EU)?)\b/iu.test(fund)&&!d.prtr)throw Error("El fondo declarado es PRTR/MRR: revise la decisión sobre PRTR.");
 const mode=d.managementMode;
 if(mode!==undefined&&!isEuManagementMode(mode))throw Error("Financiación europea: indique un modo de gestión reconocido o pendiente de acreditar.");
 const result:ServiceAsaEuFunding={fund,...(isEuManagementMode(mode)?{managementMode:mode}:{}),percent:d.percent,operationReference:required("operationReference","la referencia de la operación o resolución de financiación"),obligations:required("obligations","las obligaciones concretas de financiación y su verificación"),prtr:d.prtr,prtrMeasures:d.prtr?required("prtrMeasures","las medidas específicas PRTR (hitos, objetivos, DNSH, antifraude y controles aplicables)"):"",arbitration:d.arbitration,arbitrationDetails:d.arbitration?required("arbitrationDetails","la propuesta de arbitraje y sus límites"):""};
 identifyServiceEuBrand(result);return result;
}
export function serviceAsaEuFundingLines(d:ServiceAsaEuFunding):string[]{
 return [`Financiación con fondos europeos: Sí. Fondo/programa: ${d.fund}. Porcentaje acreditado: ${new Intl.NumberFormat("es-ES",{maximumFractionDigits:4}).format(d.percent)} %.`,"Referencia de operación o resolución de financiación: "+d.operationReference+". Régimen de gestión: "+(d.managementMode?EU_MANAGEMENT_LABELS[d.managementMode]:"Pendiente de acreditar (no se presume la gestión compartida de Andalucía).")+".","Obligaciones específicas y evidencias: "+d.obligations,
 "Se aplicarán las medidas de comunicación y visibilidad del fondo conforme al modelo, la conservación de documentación, la prevención del fraude y de conflictos de interés, y las declaraciones DACI de los anexos XV-A y XV-B cuando procedan.",
 d.prtr?"PRTR/MRR: Sí. Medidas específicas declaradas: "+d.prtrMeasures+". El órgano de contratación deberá verificar, cuando proceda, el análisis ex ante de conflictos mediante MINERVA y las obligaciones de la operación.":"PRTR/MRR: No, según la decisión validada. No se extenderán por analogía sus obligaciones específicas a otros fondos."];
}
export function serviceAsaEuArbitration(d:ServiceAsaEuFunding):string{
 return d.arbitration?"Propuesta de arbitraje sujeta a revisión jurídica: "+d.arbitrationDetails+". La eventual adhesión de las personas licitadoras es voluntaria conforme a la cláusula 27 y el Anexo XIV; no supone renuncia a prerrogativas administrativas.":"No se propone una sumisión adicional al arbitraje. Se mantiene la previsión de adhesión voluntaria del modelo oficial (cláusula 27 y Anexo XIV), sujeta a revisión jurídica; no se presume la aceptación de nadie.";
}
