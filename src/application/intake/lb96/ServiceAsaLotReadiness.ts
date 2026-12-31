import type { ServiceLotEconomics } from "../lb108/ServiceLotEconomics";
import type { UniversalEvidenceRecord } from "../lb52/UniversalEvidenceWorkspace";

type Fields=UniversalEvidenceRecord["fields"];
const confirmed=(fields:Fields,key:string):unknown=>{const f=fields[key];return f?.status==="HUMAN_VALIDATED"&&f.humanValidated&&f.humanValidation?.by&&f.humanValidation.at?f.value:undefined;};
const object=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==="object"&&!Array.isArray(x);
const text=(x:unknown)=>typeof x==="string"?x.trim():"";
const normal=(x:unknown)=>text(x).normalize("NFC").toLocaleLowerCase("es-ES");
export interface ServiceLotSetup {id:string;name:string;description:string;cpvs:string[];cpvDetails?:readonly {code:string;officialDescription:string}[];pblVatIncludedCents?:number;economics?:ServiceLotEconomics}
export interface ServiceLotReadiness {
 active:boolean;setupReady:boolean;lots:readonly ServiceLotSetup[];issues:readonly string[];remainingPhysicalCoverage:readonly string[];productionReady:false;
 economicReady?:boolean;
 aggregateEstimatedValueCents?:number;
 asaEligibleByAmount?:boolean;
 economicPending?:readonly string[];
}
const cents=(x:unknown):x is number=>typeof x==="number"&&Number.isSafeInteger(x)&&x>=0;
const economicKeys=["initialNetCents","vatCents","extensionsCents","modificationsCents","optionsCents","otherCents","estimatedValueCents"] as const;
const globalEconomicKeys=["baseTenderBudgetCents","economic.initialVatAmountCents","economic.extensionAmountExVatCents","economic.modificationAmountExVatCents","economic.optionsAmountExVatCents","economic.otherEstimatedValueComponentsCents","economic.legalEstimatedValueCents"] as const;
const estimated=(e:ServiceLotEconomics)=>e.initialNetCents+e.extensionsCents+e.modificationsCents+e.optionsCents+e.otherCents;
/** D107/D108 already expose lot definitions, CPV by lot and the global PBL split.
 * Reconcile those exact facts only; do not generate a single-lot PCAP for a
 * multi-lot contract or infer prices, duration, criteria or award limits. */
export function assessServiceAsaLotSetup(fields:Fields):ServiceLotReadiness {
 const active=confirmed(fields,"contractType")==="SERVICE"&&confirmed(fields,"lots.divisionIntoLots")===true;
 if(!active)return {active:false,setupReady:false,lots:[],issues:[],remainingPhysicalCoverage:[],productionReady:false};
 const issues:string[]=[],lots:ServiceLotSetup[]=[],economicPending:string[]=[];
 const definitions=confirmed(fields,"lots.lots");
 if(!Array.isArray(definitions)||definitions.length<2)issues.push("Defina y valide al menos dos lotes en Necesidad y objeto.");
 else for(const row of definitions){
   if(!object(row)||!text(row.id)||!text(row.name)||!text(row.description)){issues.push("Cada lote necesita identificador, denominación y descripción concreta validados.");continue;}
   const id=text(row.id),name=text(row.name),description=text(row.description);
   if(lots.some(x=>x.id===id||normal(x.name)===normal(name))){issues.push("Identificador o denominación de lote repetido: "+name+".");continue;}
   lots.push({id,name,description,cpvs:[]});
 }
 const assignments=confirmed(fields,"lots.cpvAssignments"),allocations=confirmed(fields,"lots.pblAllocations");
 const assignSeen=new Set<string>(),allocationSeen=new Set<string>(),descriptions=new Map<string,string>();
 if(!Array.isArray(assignments))issues.push("Valide los CPV de cada lote en Necesidad y objeto.");
 else for(const row of assignments){
   if(!object(row)){issues.push("Asignación CPV de lote ilegible.");continue;}
   const id=text(row.lotId),lot=lots.find(x=>x.id===id);
   if(!lot||normal(row.lot)!==normal(lot.name)||assignSeen.has(id)){issues.push("Asignación CPV de lote ajeno, repetido o renombrado: "+(id||"?")+".");continue;}
   assignSeen.add(id);
   const cpvs=Array.isArray(row.cpvCodes)?row.cpvCodes:[],details=Array.isArray(row.cpvs)?row.cpvs:[];
   // A list of A,B cannot be fulfilled with two descriptions of A. Same CPV across
   // different lots is valid, but descriptions must remain consistent.
   const descriptorCodes=details.map(x=>object(x)?x.code:undefined);
   if(!cpvs.length||cpvs.some(x=>typeof x!=="string"||!/^\d{8}-\d$/u.test(x))||new Set(cpvs).size!==cpvs.length||details.length!==cpvs.length||new Set(descriptorCodes).size!==cpvs.length||details.some(x=>!object(x)||!cpvs.includes(x.code)||!text(x.officialDescription)))issues.push("Compruebe códigos CPV y denominaciones oficiales de "+lot.name+": cada código requiere una sola denominación correspondiente.");
   else{
     const typedDetails=details.map(x=>({code:String(x.code),officialDescription:text(x.officialDescription)}));
     for(const d of typedDetails){
       const prior=descriptions.get(d.code);
       if(prior!==undefined&&prior!==normal(d.officialDescription))issues.push("Denominaciones CPV contradictorias entre lotes: "+d.code+".");
       descriptions.set(d.code,normal(d.officialDescription));
     }
     lot.cpvs=cpvs as string[];lot.cpvDetails=typedDetails;
   }
 }
 for(const lot of lots)if(!lot.cpvs.length)issues.push("Falta un CPV válido para "+lot.name+".");
 const cpv=confirmed(fields,"cpvMain");
 if(typeof cpv!=="string"||!lots.some(l=>l.cpvs.includes(cpv)))issues.push("El CPV principal debe figurar entre las asignaciones validadas.");
 else {const primaryDescription=confirmed(fields,"cpvMainDescription");if(text(primaryDescription)&&descriptions.get(cpv)!==normal(primaryDescription))issues.push("La denominación del CPV principal contradice su asignación validada por lotes.");}
 if(!Array.isArray(allocations))issues.push("Valide el reparto del PBL total en Presupuesto.");
 else for(const row of allocations){
   if(!object(row)){issues.push("Distribución presupuestaria de lote ilegible.");continue;}
   const id=text(row.lotId),lot=lots.find(x=>x.id===id);
   if(!lot||normal(row.lot)!==normal(lot.name)||allocationSeen.has(id)){issues.push("Reparto presupuestario de lote ajeno, repetido o renombrado: "+(id||"?")+".");continue;}
   allocationSeen.add(id);
   const value=row.pblVatIncludedCents;
   if(typeof value!=="number"||!Number.isSafeInteger(value)||value<=0)issues.push("El PBL con IVA de "+lot.name+" debe ser positivo y estar expresado en céntimos.");
   else lot.pblVatIncludedCents=value;
   // Optional separately validated detailed breakdown. The percentage allocation
   // alone is insufficient to infer taxes, extensions or options per lot.
   const economics=row.economics;
   if(economics===undefined){economicPending.push("Falta desglose de base, IVA y componentes del VE de "+lot.name+".");continue;}
   if(!object(economics)||economicKeys.some(k=>!cents(economics[k]))){issues.push("Desglose económico de "+lot.name+" incompleto o no expresado en céntimos enteros no negativos.");continue;}
   const e=Object.fromEntries(economicKeys.map(k=>[k,economics[k]])) as unknown as ServiceLotEconomics;
   if(!Number.isSafeInteger(e.initialNetCents+e.vatCents)||e.initialNetCents<=0||e.initialNetCents+e.vatCents!==value)issues.push("La base más IVA del lote "+lot.name+" no coincide con su PBL con IVA.");
   const ev=estimated(e);
   if(!Number.isSafeInteger(ev)||ev!==e.estimatedValueCents)issues.push("El valor estimado del lote "+lot.name+" no coincide con base, prórrogas, modificaciones, opciones y otros conceptos.");
   lot.economics=e;
 }
 for(const lot of lots)if(lot.pblVatIncludedCents===undefined)issues.push("Falta asignación de PBL de "+lot.name+".");
 const gross=confirmed(fields,"economic.initialPblVatIncludedCents");
 if(typeof gross!=="number"||!Number.isSafeInteger(gross)||gross<=0||lots.reduce((s,l)=>s+(l.pblVatIncludedCents??0),0)!==gross)issues.push("La suma del PBL con IVA de los lotes debe coincidir con el PBL total del contrato.");
 // The procedural threshold uses only the aggregate legal estimated value,
 // not the PBL with VAT or each lot separately (LCSP arts. 101.1, 101.2 and 159.6).
 const aggregate=confirmed(fields,"economic.legalEstimatedValueCents");
 const global=globalEconomicKeys.map(k=>confirmed(fields,k));
 const completeGlobal=global.every(cents);
 let aggregateEstimatedValueCents:number|undefined, aggregateContradiction=false;
 if(cents(aggregate)&&aggregate>0)aggregateEstimatedValueCents=aggregate;
 else economicPending.push("Falta valor estimado jurídico global validado en Presupuesto.");
 if(completeGlobal){
   const [base,vat,extensions,modifications,options,other,ve]=global as number[];
   const ev=base!+extensions!+modifications!+options!+other!;
   if(!Number.isSafeInteger(ev)||ev!==ve||ve!<=0){aggregateContradiction=true;issues.push("El VE agregado sin IVA debe sumar base, prórrogas, modificaciones previstas, opciones y otros conceptos.");}
   if(!Number.isSafeInteger(base!+vat!)||base!<=0||(base!+vat!)!==gross)issues.push("La base global más IVA no coincide con el PBL total.");
 }else economicPending.push("Falta desglose global validado de base, IVA y componentes del VE.");
 if(lots.length&&lots.every(l=>l.economics!==undefined)&&completeGlobal){
   for(const [index,key] of economicKeys.entries()){
     const total=lots.reduce((sum,l)=>sum+l.economics![key],0);
     if(!Number.isSafeInteger(total)||total!==global[index])issues.push("La suma por lotes del componente económico "+key+" no coincide con el total validado del contrato.");
   }
 }
 const economicReady=completeGlobal&&lots.length>1&&lots.every(l=>l.economics!==undefined)&&economicPending.length===0&&issues.length===0;
 const asaEligibleByAmount=aggregateEstimatedValueCents===undefined||aggregateContradiction?undefined:aggregateEstimatedValueCents<6_000_000;
 if(asaEligibleByAmount===false&&confirmed(fields,"procedure")==="ABIERTO_SIMPLIFICADO_ABREVIADO")issues.push("El VE agregado sin IVA alcanza o supera 60.000 €: no es aplicable la modalidad abreviada a este contrato de servicios (art. 159.6 LCSP). Revise Procedimiento.");
 return {active,setupReady:issues.length===0,lots,issues:[...new Set(issues)],economicReady,economicPending:[...new Set(economicPending)],...(aggregateEstimatedValueCents===undefined?{}:{aggregateEstimatedValueCents,asaEligibleByAmount}),remainingPhysicalCoverage:[
  ...(!economicReady?["Presupuesto sin IVA, impuestos y valor estimado por lote, incluidas prórrogas, opciones y modificaciones; conciliación global."]:[]),
  "Solvencia, habilitación, reservas, variantes, límites de oferta/adjudicación e integradoras con ámbito exacto por lote.",
  "Prestaciones, precio, duración, criterios de adjudicación, penalidades, condiciones de ejecución, pago, personal y datos por lote cuando difieran.",
  "Materialización de tablas y formularios oficiales por lote en PCAP, Memoria y PPT, más prueba física y de operatividad."
 ],productionReady:false};
}
