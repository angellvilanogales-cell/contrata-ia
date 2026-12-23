import type { UniversalEvidenceRecord } from "../lb52/UniversalEvidenceWorkspace";
type Fields=UniversalEvidenceRecord["fields"];
type Value=Record<string,unknown>;
const variantFields={
  elements:"Elementos del contrato sobre los que se admiten variantes",
  minimum:"Requisitos mínimos",
  modalities:"Modalidades y condiciones de presentación",
  characteristics:"Características admisibles",
  link:"Vinculación con el objeto",
} as const;
type VariantRules=Record<keyof typeof variantFields,string>;
type Options={mesa:""|"YES"|"NO";reserve4:""|"NO"|"CEE"|"EI"|"BOTH";reserve48:""|"YES"|"NO";reserve48Detail:string;variants:""|"YES"|"NO";variantDetail:string;variantRules?:VariantRules};
const reservedCpvs=new Set(["75121000-0","75122000-7","75123000-4","79622000-0","79624000-4","79625000-1","80110000-8","80300000-7","80420000-4","80430000-7","80511000-9","80520000-5","80590000-6","92500000-6","92600000-7","98133000-4","98133110-8"]);
export function checkServiceDa48Scope(cpv:unknown,duration:unknown,extensions:unknown) {
  const issues:{detail:string;incompatible:boolean}[]=[];
  if(typeof cpv!=="string"||!/^\d{8}-\d$/.test(cpv))issues.push({detail:"DA 48.ª: falta un CPV principal validado para comprobar la reserva.",incompatible:false});
  else if(!reservedCpvs.has(cpv)&&!(Number(cpv.slice(0,8))>=85000000&&Number(cpv.slice(0,8))<=85323000)){
    issues.push({detail:`DA 48.ª: el CPV principal ${cpv} no está comprendido en esa reserva para todo el contrato. Revise la elección en Procedimiento; no cambie el CPV si describe correctamente el objeto.`,incompatible:true});
  }
  if(typeof duration!=="number"||typeof extensions!=="number"||!Number.isSafeInteger(duration)||!Number.isSafeInteger(extensions)||duration<1||extensions<0)issues.push({detail:"DA 48.ª: confirme el plazo y la duración máxima de las prórrogas.",incompatible:false});
  else if(duration+extensions>36)issues.push({detail:`DA 48.ª: el plazo total de ${duration+extensions} meses, incluidas las prórrogas, excede el máximo de 36 meses. Revise el plazo o la decisión de reserva.`,incompatible:true});
  return issues;
}
export const serviceVariantLines=(rules:VariantRules)=>Object.entries(variantFields).map(([key,label])=>`${label}: ${rules[key as keyof VariantRules]}`);
export const DA48_ORGANISATIONS=[
  "Misión de servicio público vinculada a los servicios objeto de la reserva.",
  "Reinversión de beneficios para alcanzar el objetivo de la organización o reparto con criterios de participación.",
  "Dirección o propiedad basada en los empleados o en principios de participación, o participación activa de empleados, usuarios o partes interesadas.",
  "El mismo poder adjudicador no le ha adjudicado, al amparo de esta reserva, un contrato para los servicios en cuestión en los tres años precedentes.",
];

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
  const structured=variants==="YES"&&x.variantRules!=null?item(x.variantRules,"las reglas de variantes"):undefined;
  const variantRules=structured?Object.fromEntries(Object.entries(variantFields).map(([key,label])=>[key,phrase(structured[key],label)])) as VariantRules:undefined;
  const variantDetail=variants==="YES"&&!variantRules?phrase(x.variantDetail,"los requisitos, límites y modalidades de las variantes"):"";
  return {mesa,reserve4,reserve48,reserve48Detail,variants,variantDetail,...(variantRules?{variantRules}:{})};
}
export function parseServiceConsequences(value:unknown):Consequence[]{
  if(!Array.isArray(value)||!value.length||value.length>20)throw new Error("Revise las condiciones especiales de ejecución.");
  return value.map(row=>{
    const x=item(row,"una condición especial");
    const kind=listed(x.kind,["PENALTY","ESSENTIAL_OBLIGATION","SERIOUS_INFRINGEMENT"] as const,"la consecuencia"),detail=phrase(x.detail,"la consecuencia concreta");
    if(kind!=="PENALTY"&&/\bpenalidad\b[^.]{0,100}\d+(?:[.,]\d+)?\s*%/iu.test(detail))throw Error("La consecuencia descrita contiene una penalidad porcentual. Seleccione Penalidad o corrija la calificación en Condiciones especiales.");
    return {obligation:phrase(x.obligation,"la obligación especial"),verification:phrase(x.verification,"su forma de comprobación"),kind,detail};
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
  if(options?.variants==="YES"&&!options.variantRules)issues.push({block:"processing",detail:"Anexo I §5: desglose las reglas de variantes en Procedimiento: elementos, mínimos, modalidades, características y vínculo con el objeto."});
  if(options?.variantRules)issues.push({block:"processing",detail:"Contraste en la plataforma de licitación el Anexo V y el texto preparado para el anuncio. No se ha comprobado el formulario electrónico ni publicado el anuncio."});
  if(options?.reserve4&&options.reserve4!=="NO")issues.push({block:"processing",detail:"DA 4.ª: compruebe el título y el campo específico de reserva en el anuncio final, incluido el valor si lo cumplimenta ERIS-GIRO."});
  if(options?.reserve48==="YES"){
    issues.push(...checkServiceDa48Scope(confirmed(fields,"cpvMain"),confirmed(fields,"durationMonths"),confirmed(fields,"extensionMonths")).map(x=>({block:"processing" as const,detail:x.detail})));
    issues.push({block:"processing",detail:"DA 48.ª: valide el encaje material y el régimen de acreditación propuesto; compruebe la mención de la reserva en el anuncio final. El borrador no acredita a ninguna entidad."});
  }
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
