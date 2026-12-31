import {createHash} from "node:crypto";
import {serviceLotOfferState} from "./ServiceAsaLotOffers";
import {annexConfirmed} from "./ServiceAsaAnnexShared";
import type {UniversalEvidenceRecord} from "../lb52/UniversalEvidenceWorkspace";
import type {EvidenceField} from "../../../domain/expediente/EvidenceField";

type Fields=UniversalEvidenceRecord["fields"];
const KEY="service.asaLotConditionsReview";
const object=(x:unknown):Record<string,unknown>=>{if(!x||typeof x!=="object"||Array.isArray(x))throw Error("Complete la información estructurada.");return x as Record<string,unknown>;};
const text=(x:unknown,label:string,optional=false):string=>{if(optional&&(x==null||x===""))return "";if(typeof x!=="string"||!x.trim()||x.length>1800||/^[_ .-]+$/u.test(x)||/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/u.test(x))throw Error("Complete "+label+".");return x.trim();};
const number=(x:unknown,min:number,max:number,label:string):number=>{if(typeof x!=="number"||!Number.isSafeInteger(x)||x<min||x>max)throw Error("Valor no válido: "+label+".");return x;};
const bool=(x:unknown,label:string)=>{if(typeof x!=="boolean")throw Error("Confirme Sí/No: "+label+".");return x;};
const choice=<T extends string>(x:unknown,options:readonly T[],label:string):T=>{if(typeof x!=="string"||!options.includes(x as T))throw Error("Seleccione "+label+".");return x as T;};
const array=(x:unknown,min:number,max:number,label:string):unknown[]=>{if(!Array.isArray(x)||x.length<min||x.length>max)throw Error("Complete "+label+".");return x;};
const distinct=(values:string[])=>new Set(values.map(x=>x.normalize("NFC").toLocaleLowerCase("es-ES"))).size===values.length;
const consideredAnnexIv=(cpv:string)=>{const n=Number(cpv.slice(0,8));return n>=80000000&&n<=80660000||n>=85000000&&n<=85323000;};
function context(fields:Fields){
 const offers=serviceLotOfferState(fields);
 // Conditions depend on the exact saved price/quantity matrix, not its timestamp.
 const keys=["durationMonths","extensionMonths","object","economic.fundingSource","service.asaEuFunding","service.tenderOptions","criteria.awardCriteria","execution.specialExecutionConditions","execution.specialExecutionConditionsVerification","technical.executionLocations","technical.technicalRequirements"];
 const revision=createHash("sha256").update(JSON.stringify([offers.revision,offers.values,keys.map(k=>[k,annexConfirmed(fields,k)])])).digest("hex");
 return {offers,revision,available:offers.formsReady};
}
export function parseServiceLotConditions(fields:Fields,input:unknown){
 const {offers,available}=context(fields);
 if(!available||!offers.values)throw Error("Valide primero las fichas económicas por lote y revise las ofertas integradoras.");
 const r=object(input),values=offers.values, lots=offers.lots;
 const rule=values.allocationRule;
 const needsAllocation=values.maxAwardableLots<values.maxOfferableLots;
 const preference=bool(r.preference,"¿La regla de adjudicación exige preferencia de lotes?");
 if(preference&&!needsAllocation)throw Error("No se exige preferencia si no puede superarse el límite de adjudicación.");
 if(needsAllocation&&(/preferencia/i.test(rule)!==preference))throw Error("La elección sobre preferencias contradice la regla validada en las fichas económicas. Revise dicha regla.");
 const maxInitial=annexConfirmed(fields,"durationMonths"),maxExtension=annexConfirmed(fields,"extensionMonths");
 if(typeof maxInitial!=="number"||!Number.isSafeInteger(maxInitial)||maxInitial<1||typeof maxExtension!=="number"||!Number.isSafeInteger(maxExtension)||maxExtension<0)throw Error("Valide el plazo inicial y las prórrogas globales en Presupuesto.");
 const seen=new Set<string>();
 const rows=array(r.rows,lots.length,lots.length,"una ficha de condiciones por cada lote").map(raw=>{
  const x=object(raw),lot=lots.find(l=>l.id===x.lotId);if(!lot||seen.has(lot.id))throw Error("Ficha de condiciones de lote ajeno o repetido.");
  seen.add(lot.id);
  try{
   const durationMonths=number(x.durationMonths,1,maxInitial,"plazo inicial del lote (meses)"),extensionMonths=number(x.extensionMonths,0,maxExtension,"prórroga del lote (meses)");
   if((extensionMonths>0)!==(lot.economics!.extensionsCents>0))throw Error("El plazo de prórroga no concuerda con su importe validado.");
   const durationJustification=durationMonths===maxInitial&&extensionMonths===maxExtension?text(x.durationJustification,"motivación de plazo",true):text(x.durationJustification,"motivación de la duración diferenciada");
   if(durationMonths+extensionMonths>60)throw Error("La duración supera cinco años; este perfil requiere revisar la excepción legal fuera de la generación actual.");
   const start=text(x.start,"hecho que inicia la ejecución"),location=text(x.location,"lugar de ejecución");
   const annexIv=bool(x.annexIv,"servicio del Anexo IV");
   if(lot.cpvs.some(consideredAnnexIv)&&!annexIv)throw Error("Alguno de los CPV corresponde al ámbito educativo/sanitario del Anexo IV. Revise la clasificación.");
   if(bool(x.intellectual,"carácter intelectual"))throw Error("Las prestaciones intelectuales no admiten el procedimiento abreviado (art. 159.6).");
   const pluralityRequired=bool(x.pluralityRequired,"pluralidad obligatoria por características del servicio (art. 145.3)");
   const pricePoints=number(x.pricePoints,1,100,"puntos de precio");
   const priceMode=choice(x.priceMode,["RATIO","CUSTOM"] as const,"fórmula del precio");
   const priceFormula=priceMode==="RATIO"?"P = puntos máximos × menor importe de comparación admitido del lote / importe de comparación de la oferta del lote. Importes positivos; redondeo a dos decimales.":text(x.priceFormula,"fórmula objetiva del precio");
   const priceJustification=text(x.priceJustification,"motivación de la fórmula de precio");
   const quality=array(x.quality,0,12,"criterios de calidad").map(rawQ=>{
    const q=object(rawQ);return {name:text(q.name,"nombre del criterio"),points:number(q.points,1,99,"puntos de calidad"),method:text(q.method,"fórmula o baremo objetivo"),link:text(q.link,"vinculación con el objeto"),proof:text(q.proof,"medio de acreditación"),offerInput:text(q.offerInput,"dato que debe consignar la empresa")};
   });
   if(!distinct(quality.map(q=>q.name))||pricePoints+quality.reduce((s,q)=>s+q.points,0)!==100)throw Error("Los criterios del lote deben ser distintos y sumar 100 puntos.");
   if(annexIv&&pricePoints>49)throw Error("El Anexo IV exige al menos 51 puntos de calidad (art. 145.4 LCSP).");
   if(pluralityRequired&&quality.length===0)throw Error("Por las características declaradas se requiere más de un criterio.");
   const singleJustification=quality.length?"":text(x.singleJustification,"motivación específica del criterio único");
   const abnormal=text(x.abnormal,"parámetros objetivos de anormalidad del lote"),tieBreak=text(x.tieBreak,"desempate entre licitadores del mismo lote");
   const tasks=array(x.tasks,1,24,"tareas y entregables verificables").map(rawTask=>{
    const t=object(rawTask);return {name:text(t.name,"tarea"),method:text(t.method,"desarrollo y mínimos técnicos"),means:text(t.means,"medios o justificación de no especificarlos"),frequency:text(t.frequency,"frecuencia o activación"),deadlineValue:number(t.deadlineValue,1,10000,"plazo de la tarea"),deadlineUnit:choice(t.deadlineUnit,["HOUR","DAY","BUSINESS_DAY","MONTH"] as const,"unidad de plazo"),trigger:text(t.trigger,"hecho desde el que se computa el plazo"),proof:text(t.proof,"evidencia de ejecución"),acceptance:text(t.acceptance,"criterio de conformidad")};
   });
   if(!distinct(tasks.map(t=>t.name)))throw Error("No repita títulos de tareas en un lote.");
   const obligations=array(x.obligations,1,12,"condiciones especiales de ejecución").map(rawObligation=>{
    const o=object(rawObligation),kind=choice(o.kind,["SOCIAL","ENVIRONMENTAL","ETHICAL","OTHER"] as const,"tipo de condición"),effect=choice(o.effect,["GENERAL","ESSENTIAL","SERIOUS","PENALTY"] as const,"régimen de incumplimiento");
    return {name:text(o.name,"denominación de la obligación"),kind,obligation:text(o.obligation,"obligación concreta"),link:text(o.link,"vinculación con el objeto"),verification:text(o.verification,"comprobación de la obligación"),effect,effectDetail:effect==="GENERAL"?"":text(o.effectDetail,"motivación y graduación de la consecuencia"),penaltyBps:effect==="PENALTY"?number(o.penaltyBps,1,1000,"penalidad en centésimas de porcentaje (máximo 10 %)"):0};
   });
   if(!distinct(obligations.map(o=>o.name)))throw Error("No repita títulos de obligaciones en un lote.");
   if(!obligations.some(o=>o.kind==="SOCIAL"||o.kind==="ENVIRONMENTAL"))throw Error("Identifique una condición social o ambiental vinculada, conforme al art. 202 y al modelo.");
   return {lotId:lot.id,durationMonths,extensionMonths,durationJustification,start,location,annexIv,intellectual:false,pluralityRequired,pricePoints,priceMode,priceFormula,priceJustification,quality,singleJustification,abnormal,tieBreak,tasks,obligations};
  }catch(e){throw Error(lot.name+" ["+lot.id+"]: "+(e as Error).message);}
 });
 if(Math.max(...rows.map(r=>r.durationMonths))!==maxInitial||Math.max(...rows.map(r=>r.extensionMonths))!==maxExtension)throw Error("Los plazos máximos por lote deben coincidir con los plazos globales que se validaron. Revise Presupuesto si la planificación ha cambiado.");
 return {preference,rows:lots.map(l=>rows.find(r=>r.lotId===l.id)!)};
}
type Conditions=ReturnType<typeof parseServiceLotConditions>;
export function serviceLotConditionsState(fields:Fields){
 const {revision,available}=context(fields),stored=annexConfirmed(fields,KEY);
 let values:Conditions|undefined,previousValues:unknown,stale=false;
 if(stored&&typeof stored==="object"&&"revision" in stored&&"values" in stored){
  if(available){try{values=parseServiceLotConditions(fields,stored.values);stale=stored.revision!==revision;}catch{stale=true;}}
  else stale=true;
  if(stale)previousValues=stored.values;
 }
 return {available,revision,values,previousValues,stale,current:!!values&&!stale,productionReady:false as const};
}
export function buildServiceLotConditionsEvidence(fields:Fields,input:unknown,reviewer:string){
 const {revision}=context(fields),values=parseServiceLotConditions(fields,input),at=new Date().toISOString();
 const field:EvidenceField<unknown>={key:KEY,value:{revision,values},status:"HUMAN_VALIDATED",humanValidated:true,humanValidationRequired:true,humanValidation:{by:reviewer,at},sources:[{kind:"USER_INPUT",sourceId:"ui:lb120:service-lot-conditions"}]};
 return {[KEY]:field};
}
export const lotDeadline=(task:Conditions["rows"][number]["tasks"][number])=>task.deadlineValue+" "+({HOUR:"horas",DAY:"días naturales",BUSINESS_DAY:"días hábiles",MONTH:"meses"} as const)[task.deadlineUnit]+" desde "+task.trigger;
export const lotEffect=(o:Conditions["rows"][number]["obligations"][number])=>o.effect==="GENERAL"?"Régimen general del contrato; sin calificación especial adicional validada.":o.effect==="ESSENTIAL"?"Obligación esencial a efectos del art. 211.1.f; "+o.effectDetail:o.effect==="SERIOUS"?"Infracción grave a efectos del art. 71.2.c; "+o.effectDetail:"Penalidad del "+(o.penaltyBps/100).toLocaleString("es-ES")+" % del precio del lote sin IVA, por el incumplimiento definido; "+o.effectDetail+". Sujeción a los límites acumulados del art. 192.1 y al procedimiento del art. 194 LCSP.";
