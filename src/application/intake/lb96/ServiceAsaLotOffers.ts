import { createHash } from "node:crypto";
import { assessServiceAsaLotSetup } from "./ServiceAsaLotReadiness";
import { parseServicePriceComponents, type ServicePriceComponent } from "./ServiceAsaDraftEconomics";
import { isServiceAsaFunding } from "./ServiceAsaEuFunding";
import { annexConfirmed } from "./ServiceAsaAnnexShared";
import type { UniversalEvidenceRecord } from "../lb52/UniversalEvidenceWorkspace";
import type { EvidenceField } from "../../../domain/expediente/EvidenceField";

type Fields=UniversalEvidenceRecord["fields"];
const KEY="service.asaLotOfferReview";
type LotOfferRow={lotId:string;components:readonly ServicePriceComponent[]};
export type LotOfferReview={maxOfferableLots:number;maxAwardableLots:number;restrictionJustification:string;allocationRule:string;integratedOffers:boolean;rows:LotOfferRow[]};
const obj=(x:unknown):Record<string,unknown>=>{if(!x||typeof x!=="object"||Array.isArray(x))throw Error("Complete la ficha de lotes.");return x as Record<string,unknown>;};
const detail=(v:unknown,required:boolean,label:string):string=>{
 if(v===undefined||v===""){if(required)throw Error("Complete "+label+".");return "";}
 if(typeof v!=="string"||!v.trim()||v.length>1800||/^[_ .-]+$/u.test(v))throw Error("Complete "+label+".");return v.trim();
};
const limit=(v:unknown,n:number,label:string):number=>{if(typeof v!=="number"||!Number.isSafeInteger(v)||v<1||v>n)throw Error("Número de lotes no válido: "+label+".");return v;};
// Bind the review to the actual inputs it uses. Changing another unrelated
// question does not discard it; changes to object/economics/limits do.
function context(fields:Fields){
 const setup=assessServiceAsaLotSetup(fields);
 const keys=["contractType","procedure","economic.fundingSource","object","durationMonths","extensionMonths","lots.maxOfferableLots","lots.maxAwardableLots"];
 const revision=createHash("sha256").update(JSON.stringify([setup,keys.map(k=>[k,annexConfirmed(fields,k)])])).digest("hex");
 const missing:string[]=[];
 if(!setup.active||!setup.setupReady||!setup.economicReady)missing.push("Valide objeto, CPV y reparto económico en Necesidad y Presupuesto.");
 if(setup.asaEligibleByAmount!==true||annexConfirmed(fields,"procedure")!=="ABIERTO_SIMPLIFICADO_ABREVIADO")missing.push("Debe corresponder a servicios en procedimiento abreviado; revise Procedimiento.");
 if(!isServiceAsaFunding(annexConfirmed(fields,"economic.fundingSource")))missing.push("Valide financiación en Procedimiento.");
 const object=annexConfirmed(fields,"object"),duration=annexConfirmed(fields,"durationMonths");
 if(typeof object!=="string"||!object.trim())missing.push("Valide objeto en Necesidad.");
 if(typeof duration!=="number"||!Number.isSafeInteger(duration)||duration<1)missing.push("Valide el plazo inicial en Presupuesto.");
 const available=missing.length===0;
 return {setup,revision,available,missing};
}
export function parseServiceLotOffers(fields:Fields,input:unknown):LotOfferReview{
 const {setup,available}=context(fields);
 if(!available)throw Error("Valide primero objeto, CPV, desglose económico, financiación, plazo inicial y procedimiento abreviado de todos los lotes.");
 const raw=obj(input), n=setup.lots.length;
 const maxOfferableLots=limit(raw.maxOfferableLots,n,"presentación"),maxAwardableLots=limit(raw.maxAwardableLots,n,"adjudicación");
 if(maxAwardableLots>maxOfferableLots)throw Error("El límite de adjudicación no puede superar el de presentación.");
 for(const [key,value] of [["lots.maxOfferableLots",maxOfferableLots],["lots.maxAwardableLots",maxAwardableLots]] as const){
  const prior=annexConfirmed(fields,key);if(prior!==undefined&&prior!==value)throw Error("El límite contradice la decisión ya validada en "+key+". Revise su paso de origen.");
 }
 const restrictionJustification=detail(raw.restrictionJustification,maxOfferableLots<n||maxAwardableLots<n,"la justificación de los límites");
 const allocationRule=detail(raw.allocationRule,maxAwardableLots<maxOfferableLots,"la regla objetiva y no discriminatoria de adjudicación cuando se supere el máximo");
 if(typeof raw.integratedOffers!=="boolean")throw Error("Confirme si se admiten ofertas integradoras (art. 99.5 LCSP).");
 if(!Array.isArray(raw.rows)||raw.rows.length!==n)throw Error("Complete exactamente una ficha de precios por lote.");
 const seen=new Set<string>(),rows:LotOfferRow[]=[];
 for(const rawRow of raw.rows){
  const row=obj(rawRow),lot=setup.lots.find(l=>l.id===row.lotId);
  if(!lot||seen.has(lot.id))throw Error("Ficha de precios de lote ajeno o repetido.");
  seen.add(lot.id);
  try{
   const components=parseServicePriceComponents(row.components);
   const total=components.reduce((s,p)=>s+p.amountCents,0);
   if(!Number.isSafeInteger(total)||total!==lot.economics!.initialNetCents)throw Error("Las prestaciones deben sumar exactamente la base sin IVA del lote.");
   rows.push({lotId:lot.id,components});
  }catch(e){throw Error(lot.name+": "+(e as Error).message);}
 }
 return {maxOfferableLots,maxAwardableLots,restrictionJustification,allocationRule,integratedOffers:raw.integratedOffers,rows:setup.lots.map(l=>rows.find(r=>r.lotId===l.id)!)};
}
export function serviceLotOfferState(fields:Fields){
 const {setup,revision,available,missing}=context(fields);
 const stored=annexConfirmed(fields,KEY);
 let values:LotOfferReview|undefined, previousValues:Partial<LotOfferReview>|undefined, stale=false;
 if(stored&&typeof stored==="object"&&"revision" in stored&&"values" in stored){
  if(available){try{values=parseServiceLotOffers(fields,stored.values);stale=stored.revision!==revision;}catch{stale=true;}}
  else stale=true;
  // Do not lose earlier answers after budget edits. Show prior rows only as
  // unvalidated input, and only for currently existing stable lot identifiers.
  if(stale&&stored.values&&typeof stored.values==="object"&&!Array.isArray(stored.values)){
   const prior=obj(stored.values),rows:LotOfferRow[]=[];
   if(Array.isArray(prior.rows))for(const raw of prior.rows){
    try{
     const r=obj(raw),lot=setup.lots.find(l=>l.id===r.lotId);
     if(lot&&!rows.some(x=>x.lotId===lot.id))rows.push({lotId:lot.id,components:parseServicePriceComponents(r.components)});
    }catch{/* malformed historic rows do not become new proposals */}
   }
   previousValues={rows};
   for(const k of ["maxOfferableLots","maxAwardableLots"] as const)if(typeof prior[k]==="number"&&prior[k]>=1&&prior[k]<=setup.lots.length)previousValues[k]=prior[k];
   for(const k of ["restrictionJustification","allocationRule"] as const)if(typeof prior[k]==="string")previousValues[k]=prior[k];
   if(typeof prior.integratedOffers==="boolean")previousValues.integratedOffers=prior.integratedOffers;
  }
 }
 const current=!!values&&!stale;
 return {available,missing,revision,values,previousValues,stale,current,formsReady:current&&values!.integratedOffers===false,
  priorLimits:{maxOfferableLots:annexConfirmed(fields,"lots.maxOfferableLots"),maxAwardableLots:annexConfirmed(fields,"lots.maxAwardableLots")},
  lots:setup.lots,productionReady:false as const};
}
export function buildServiceLotOfferEvidence(fields:Fields,input:unknown,reviewer:string){
 const {revision}=context(fields),values=parseServiceLotOffers(fields,input);
 const at=new Date().toISOString();
 const field:EvidenceField<unknown>={key:KEY,value:{revision,values},status:"HUMAN_VALIDATED",humanValidated:true,humanValidationRequired:true,humanValidation:{by:reviewer,at},sources:[{kind:"USER_INPUT",sourceId:"ui:lb120:service-lot-offers"}]};
 return {[KEY]:field};
}
/** Read-only diagnostic for test offers, not a decision to exclude a bidder.
 * Bind every row to its lot and use the whole initial period quantities. */
export function checkServiceLotOffer(components:readonly ServicePriceComponent[],input:unknown,requirePositiveComparison=false){
 const offer=obj(input),errors:string[]=[];
 if(!Array.isArray(offer.rows)||offer.rows.length!==components.length)throw Error("Presente un importe por cada prestación del lote.");
 const seen=new Set<string>();let comparison=0;
 for(const raw of offer.rows){
  const row=obj(raw), component=components.find(c=>c.label===row.label);
  if(!component||seen.has(component.label))throw Error("Prestación ajena o repetida en la oferta.");
  seen.add(component.label);
  const v=row.offeredCents;if(typeof v!=="number"||!Number.isSafeInteger(v)||v<0)throw Error("Importe ofertado no válido.");
  const max=component.mode==="UNIT"?component.rateCents!:component.amountCents;
  if(v>max)errors.push("Supera el máximo de «"+component.label+"».");
  comparison += component.mode==="UNIT"?v*component.quantity!:v;
 }
 const ceiling=components.reduce((s,c)=>s+c.amountCents,0);
 if(!Number.isSafeInteger(comparison)||comparison>ceiling)errors.push("Supera la base máxima del lote.");
 if(requirePositiveComparison&&comparison<=0)errors.push("El importe de comparación debe ser positivo para la fórmula de razón.");
 if(!Number.isSafeInteger(offer.declaredComparisonCents)||offer.declaredComparisonCents!==comparison)errors.push("El total declarado no coincide con las cantidades del periodo inicial completo.");
 return {comparisonCents:comparison,ceilingCents:ceiling,errors,consistent:errors.length===0};
}
