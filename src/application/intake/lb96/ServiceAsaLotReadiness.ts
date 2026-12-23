import type { UniversalEvidenceRecord } from "../lb52/UniversalEvidenceWorkspace";

type Fields=UniversalEvidenceRecord["fields"];
const confirmed=(fields:Fields,key:string):unknown=>{const f=fields[key];return f?.status==="HUMAN_VALIDATED"&&f.humanValidated&&f.humanValidation?.by&&f.humanValidation.at?f.value:undefined;};
const object=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==="object"&&!Array.isArray(x);
const text=(x:unknown)=>typeof x==="string"?x.trim():"";
const normal=(x:unknown)=>text(x).normalize("NFC").toLocaleLowerCase("es-ES");
export interface ServiceLotSetup {id:string;name:string;description:string;cpvs:string[];pblVatIncludedCents?:number}
export interface ServiceLotReadiness {active:boolean;setupReady:boolean;lots:readonly ServiceLotSetup[];issues:readonly string[];remainingPhysicalCoverage:readonly string[];productionReady:false}
/** D107/D108 already expose lot definitions, CPV by lot and the global PBL split.
 * Reconcile those exact facts only; do not generate a single-lot PCAP for a
 * multi-lot contract or infer prices, duration, criteria or award limits. */
export function assessServiceAsaLotSetup(fields:Fields):ServiceLotReadiness {
 const active=confirmed(fields,"contractType")==="SERVICE"&&confirmed(fields,"lots.divisionIntoLots")===true;
 if(!active)return {active:false,setupReady:false,lots:[],issues:[],remainingPhysicalCoverage:[],productionReady:false};
 const issues:string[]=[],lots:ServiceLotSetup[]=[];
 const definitions=confirmed(fields,"lots.lots");
 if(!Array.isArray(definitions)||definitions.length<2)issues.push("Defina y valide al menos dos lotes en Necesidad y objeto.");
 else for(const row of definitions){
   if(!object(row)||!text(row.id)||!text(row.name)||!text(row.description)){issues.push("Cada lote necesita identificador, denominación y descripción concreta validados.");continue;}
   const id=text(row.id),name=text(row.name),description=text(row.description);
   if(lots.some(x=>x.id===id||normal(x.name)===normal(name))){issues.push("Identificador o denominación de lote repetido: "+name+".");continue;}
   lots.push({id,name,description,cpvs:[]});
 }
 const assignments=confirmed(fields,"lots.cpvAssignments"),allocations=confirmed(fields,"lots.pblAllocations");
 const assignSeen=new Set<string>(),allocationSeen=new Set<string>();
 if(!Array.isArray(assignments))issues.push("Valide los CPV de cada lote en Necesidad y objeto.");
 else for(const row of assignments){
   if(!object(row)){issues.push("Asignación CPV de lote ilegible.");continue;}
   const id=text(row.lotId),lot=lots.find(x=>x.id===id);
   if(!lot||normal(row.lot)!==normal(lot.name)||assignSeen.has(id)){issues.push("Asignación CPV de lote ajeno, repetido o renombrado: "+(id||"?")+".");continue;}
   assignSeen.add(id);
   const cpvs=Array.isArray(row.cpvCodes)?row.cpvCodes:[],details=Array.isArray(row.cpvs)?row.cpvs:[];
   if(!cpvs.length||cpvs.some(x=>typeof x!=="string"||!/^\d{8}-\d$/u.test(x))||new Set(cpvs).size!==cpvs.length||details.length!==cpvs.length||details.some(x=>!object(x)||!cpvs.includes(x.code)||!text(x.officialDescription)))issues.push("Compruebe códigos CPV y denominaciones oficiales de "+lot.name+".");
   else lot.cpvs=cpvs as string[];
 }
 for(const lot of lots)if(!lot.cpvs.length)issues.push("Falta un CPV válido para "+lot.name+".");
 const cpv=confirmed(fields,"cpvMain");
 if(typeof cpv!=="string"||!lots.some(l=>l.cpvs.includes(cpv)))issues.push("El CPV principal debe figurar entre las asignaciones validadas.");
 if(!Array.isArray(allocations))issues.push("Valide el reparto del PBL total en Presupuesto.");
 else for(const row of allocations){
   if(!object(row)){issues.push("Distribución presupuestaria de lote ilegible.");continue;}
   const id=text(row.lotId),lot=lots.find(x=>x.id===id);
   if(!lot||normal(row.lot)!==normal(lot.name)||allocationSeen.has(id)){issues.push("Reparto presupuestario de lote ajeno, repetido o renombrado: "+(id||"?")+".");continue;}
   allocationSeen.add(id);
   const value=row.pblVatIncludedCents;
   if(typeof value!=="number"||!Number.isSafeInteger(value)||value<=0)issues.push("El PBL con IVA de "+lot.name+" debe ser positivo y estar expresado en céntimos.");
   else lot.pblVatIncludedCents=value;
 }
 for(const lot of lots)if(lot.pblVatIncludedCents===undefined)issues.push("Falta asignación de PBL de "+lot.name+".");
 const gross=confirmed(fields,"economic.initialPblVatIncludedCents");
 if(typeof gross!=="number"||!Number.isSafeInteger(gross)||gross<=0||lots.reduce((s,l)=>s+(l.pblVatIncludedCents??0),0)!==gross)issues.push("La suma del PBL con IVA de los lotes debe coincidir con el PBL total del contrato.");
 return {active,setupReady:issues.length===0,lots,issues:[...new Set(issues)],remainingPhysicalCoverage:[
  "Presupuesto sin IVA, impuestos y valor estimado por lote, incluidas prórrogas, opciones y modificaciones; conciliación global.",
  "Solvencia, habilitación, reservas, variantes, límites de oferta/adjudicación e integradoras con ámbito exacto por lote.",
  "Prestaciones, precio, duración, criterios de adjudicación, penalidades, condiciones de ejecución, pago, personal y datos por lote cuando difieran.",
  "Materialización de tablas y formularios oficiales por lote en PCAP, Memoria y PPT, más prueba física y de operatividad."
 ],productionReady:false};
}
