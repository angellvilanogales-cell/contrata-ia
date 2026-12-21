import type { UniversalEvidenceRecord } from "../lb52/UniversalEvidenceWorkspace";
type Fields=UniversalEvidenceRecord["fields"];
type Value=Record<string,unknown>;
type Options={mesa:""|"YES"|"NO";reserve4:""|"NO"|"CEE"|"EI"|"BOTH";reserve48:""|"YES"|"NO";reserve48Detail:string;variants:""|"YES"|"NO";variantDetail:string};
export type Consequence={obligation:string;verification:string;kind:"PENALTY"|"ESSENTIAL_OBLIGATION"|"SERIOUS_INFRINGEMENT";detail:string};
function confirmed(fields:Fields,key:string) {
  const x=fields[key];
  return x?.status==="HUMAN_VALIDATED"&&x.humanValidated&&x.humanValidation?.by&&x.humanValidation.at?x.value:undefined;
}
function item(value:unknown,label:string):Value {
  if(!value||typeof value!=="object"||Array.isArray(value))throw new Error("Complete "+label+".");
  return value as Value;
}
function listed<T extends string>(value:unknown,choices:readonly T[],label:string):T{
  if(typeof value!=="string"||!choices.includes(value as T))throw new Error("Confirme "+label+".");
  return value as T;
}
function phrase(value:unknown,label:string,empty=false):string{
  if(typeof value!=="string"||value.length>2400||(!empty&&!value.trim()))throw new Error("Complete "+label+".");
  return value.trim();
}
export function parseServiceTenderOptions(value:unknown):Options{
  if(!Array.isArray(value)||value.length!==1)throw new Error("Revise en Procedimiento la mesa, reservas y variantes.");
  const x=item(value[0],"las opciones de licitación");
  const mesa=listed(x.mesa,["","YES","NO"] as const,"la mesa");
  const reserve4=listed(x.reserve4,["","NO","CEE","EI","BOTH"] as const,"la reserva de la DA 4.ª");
  const reserve48=listed(x.reserve48,["","YES","NO"] as const,"la reserva de la DA 48.ª");
  const variants=listed(x.variants,["","YES","NO"] as const,"las variantes");
  if(reserve4&&reserve4!=="NO"&&reserve48==="YES")throw new Error("El perfil sin lotes no admite declarar a la vez dos regímenes de reserva para todo el contrato.");
  const reserve48Detail=reserve48==="YES"?phrase(x.reserve48Detail,"el ámbito y requisitos de la reserva de la DA 48.ª"):"";
  const variantDetail=variants==="YES"?phrase(x.variantDetail,"los requisitos, límites y modalidades de las variantes"):"";
  return {mesa,reserve4,reserve48,reserve48Detail,variants,variantDetail};
}
export function parseServiceConsequences(value:unknown):Consequence[]{
  if(!Array.isArray(value)||!value.length||value.length>20)throw new Error("Revise las condiciones especiales de ejecución.");
  return value.map(row=>{
    const x=item(row,"una condición especial");
    return {obligation:phrase(x.obligation,"la obligación especial"),verification:phrase(x.verification,"su forma de comprobación"),
      kind:listed(x.kind,["PENALTY","ESSENTIAL_OBLIGATION","SERIOUS_INFRINGEMENT"] as const,"la consecuencia"),
      detail:phrase(x.detail,"la consecuencia concreta")};
  });
}
export function isGenericPenalty(detail:string) {
  return /^penalidad proporcional\b/i.test(detail)||/pendiente de (?:fijar|concretar)|definida en el PCAP/i.test(detail);
}
export function readServiceTenderDecisions(fields:Fields){
  const issues:{block:"processing"|"criteria"|"conditions";detail:string}[]=[];
  const raw=confirmed(fields,"service.tenderOptions"), options=raw===undefined?undefined:parseServiceTenderOptions(raw);
  if(!options?.mesa||!options.variants)issues.push({block:"processing",detail:"Anexo I §5: confirme mesa y variantes en Procedimiento."});
  if(!options?.reserve4||!options.reserve48)issues.push({block:"processing",detail:"Anexo I §1.B: confirme la reserva aplicable o su no aplicación en Procedimiento."});
  if(options?.variants==="YES")issues.push({block:"processing",detail:"Anexo V: si se admiten variantes, falta verificar el modelo de oferta y su reflejo en el anuncio; indicar variantes en el Anexo I no completa ese supuesto."});
  if(options?.reserve48==="YES")issues.push({block:"processing",detail:"Anexo I §1.B: la reserva DA 48.ª exige contrastar la elegibilidad y los requisitos de las entidades antes de cerrar el expediente."});
  const tieMode=confirmed(fields,"service.tieBreakMode"), tieValue=confirmed(fields,"criteria.tieBreakCriteria");
  const tie=typeof tieValue==="string"&&tieValue.trim()&&(tieMode==="STATUTORY_ART147_2"||tieMode==="SPECIFIC_OBJECT_LINKED")?
    {mode:tieMode,text:tieValue.trim()}:null;
  if(!tie)issues.push({block:"criteria",detail:"Anexo I §7.C: confirme el régimen de desempate en Criterios de adjudicación."});
  const clauses=confirmed(fields,"service.executionConsequences"), consequences=clauses===undefined?undefined:parseServiceConsequences(clauses);
  if(!consequences||consequences.some(x=>x.kind==="PENALTY"&&isGenericPenalty(x.detail))){
    issues.push({block:"conditions",detail:"Anexo I §8.B: revise y concrete las consecuencias de incumplir cada condición especial en Condiciones especiales."});
  }
  return {options,tie,consequences,issues};
}
