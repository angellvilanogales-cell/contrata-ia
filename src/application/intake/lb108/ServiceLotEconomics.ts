/** A budget allocation shares one global PBL. No estimate component is silently
 * inferred for a different lot; the proportional mode is a reviewable proposal
 * only when the person explicitly selects it. Amounts are integer cents. */
export interface ServiceLotEconomics {
 initialNetCents:number;vatCents:number;extensionsCents:number;modificationsCents:number;optionsCents:number;otherCents:number;estimatedValueCents:number;
}
export type ServiceLotEconomicMode="PBL_ONLY"|"PROPORTIONAL_COMPONENTS"|"EXPLICIT_COMPONENTS";
type Components=Omit<ServiceLotEconomics,"estimatedValueCents">;
export type ServiceLotEconomicInput=Components&{lotId:string};
export type LotAllocation={lotId:string;lot:string;percentage:number;pblVatIncludedCents:number;economics?:ServiceLotEconomics};
const keys=["initialNetCents","vatCents","extensionsCents","modificationsCents","optionsCents","otherCents"] as const;
const isCents=(v:unknown):v is number=>typeof v==="number"&&Number.isSafeInteger(v)&&v>=0;
const sum=(values:readonly number[])=>{const out=values.reduce((s,n)=>s+n,0);if(!Number.isSafeInteger(out))throw Error("La suma económica excede la precisión de céntimos admitida.");return out;};
export const aggregateServiceLotValue=(e:Components)=>sum([e.initialNetCents,e.extensionsCents,e.modificationsCents,e.optionsCents,e.otherCents]);
/** Apportion using exact integer arithmetic with residual cents assigned by
 * largest fractional remainder, deterministic tie break in validated order. */
function apportion(amount:number,weights:readonly number[]):number[]{
 const total=BigInt(sum(weights));if(total<=0n)throw Error("No hay PBL positivo para repartir.");
 const rows=weights.map((w,index)=>{const n=BigInt(amount)*BigInt(w);return {index,amount:Number(n/total),fraction:n%total};});
 let remainder=amount-sum(rows.map(r=>r.amount));
 for(const r of [...rows].sort((a,b)=>a.fraction===b.fraction?a.index-b.index:a.fraction>b.fraction?-1:1)){
   if(remainder===0)break;r.amount++;remainder--;
 }
 if(remainder!==0)throw Error("No se pudo conciliar el céntimo residual.");
 return rows.map(r=>r.amount);
}
export function attachServiceLotEconomics(
 allocations:readonly LotAllocation[], total:Components, mode:ServiceLotEconomicMode|undefined, details:readonly ServiceLotEconomicInput[]|undefined
):readonly LotAllocation[]{
 if(mode!==undefined&&!["PBL_ONLY","PROPORTIONAL_COMPONENTS","EXPLICIT_COMPONENTS"].includes(mode))throw Error("Modo de desglose por lotes no reconocido.");
 if(mode===undefined||mode==="PBL_ONLY"){
   if(details!==undefined)throw Error("No incluya un desglose por lote sin seleccionar la modalidad de revisión.");
   return allocations;
 }
 if(allocations.length<2)throw Error("El desglose económico por lotes necesita al menos dos lotes.");
 if(keys.some(k=>!isCents(total[k])))throw Error("Las magnitudes económicas globales deben declararse en céntimos.");
 let rows:Components[];
 if(mode==="PROPORTIONAL_COMPONENTS"){
  if(details!==undefined)throw Error("No mezcle un desglose explícito con el reparto proporcional.");
  const weights=allocations.map(x=>x.pblVatIncludedCents);
  const net=apportion(total.initialNetCents,weights),ext=apportion(total.extensionsCents,weights),mod=apportion(total.modificationsCents,weights),opt=apportion(total.optionsCents,weights),other=apportion(total.otherCents,weights);
  rows=allocations.map((lot,i)=>({initialNetCents:net[i]!,vatCents:lot.pblVatIncludedCents-net[i]!,extensionsCents:ext[i]!,modificationsCents:mod[i]!,optionsCents:opt[i]!,otherCents:other[i]!}));
 }else{
  if(!Array.isArray(details)||details.length!==allocations.length)throw Error("Indique una sola fila de desglose por cada lote validado.");
  const map=new Map<string,Components>();
  for(const row of details){
   if(!row||typeof row.lotId!=="string"||map.has(row.lotId)||!allocations.some(x=>x.lotId===row.lotId)||keys.some(k=>!isCents(row[k])))throw Error("Desglose por lote ajeno, duplicado o con importes incompletos/no válidos.");
   map.set(row.lotId,{initialNetCents:row.initialNetCents,vatCents:row.vatCents,extensionsCents:row.extensionsCents,modificationsCents:row.modificationsCents,optionsCents:row.optionsCents,otherCents:row.otherCents});
  }
  rows=allocations.map(lot=>map.get(lot.lotId)!);
 }
 for(const [i,row] of rows.entries()){
   if(row.initialNetCents<=0||row.vatCents<0||sum([row.initialNetCents,row.vatCents])!==allocations[i]!.pblVatIncludedCents)throw Error("Base e IVA de "+allocations[i]!.lot+" no concilian con su PBL con IVA. Revise porcentajes y desglose.");
 }
 for(const key of keys)if(sum(rows.map(row=>row[key]))!==total[key])throw Error("Los importes por lote de "+key+" no concilian con la magnitud global del contrato.");
 return allocations.map((lot,i)=>({...lot,economics:{...rows[i]!,estimatedValueCents:aggregateServiceLotValue(rows[i]!)}}));
}
