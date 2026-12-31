import type { EvidenceField } from "../../../domain/expediente/EvidenceField";

const FIELD = "technical.executionLocations";
function normalized(value:string):string {
  return value.normalize("NFD").replace(/\p{M}/gu,"").toLowerCase().replace(/[^\p{L}\p{N}]+/gu," ").trim();
}
function names(value:unknown):string[] {
  return Array.isArray(value)?value.filter((item):item is string=>typeof item==="string"&&!!normalized(item)).map(item=>item.trim()):[];
}

/** Keep the last validated place during declaration and only retire places on a validated edit. */
export function withExecutionLocationHistory(
  field:EvidenceField<unknown>, previous?:EvidenceField<unknown>,
):EvidenceField<unknown> {
  if(field.key!==FIELD)return field;
  const history=previous?.executionLocationHistory??{
    lastValidated:previous?.status==="HUMAN_VALIDATED"&&previous.humanValidated?names(previous.value):[],
    retired:[],
  };
  if(field.status!=="HUMAN_VALIDATED"||!field.humanValidated)return {...field,executionLocationHistory:history};
  const lastValidated=names(field.value);
  const stillActive=new Set(lastValidated.map(normalized));
  const retired = [...new Map([...history.retired,...history.lastValidated]
    .filter(name=>!stillActive.has(normalized(name))).map(name=>[normalized(name),name])).values()];
  return {...field,executionLocationHistory:{lastValidated,retired}};
}

/** Match a known retired place as a full phrase, not as part of a word or current place name. */
export function narrativeUsesRetiredExecutionLocation(
  narrative:string, current:readonly string[], retired:readonly string[],
):boolean {
  if(!retired.length)return false;
  const phrase=(name:string)=>new RegExp(`(?<![\\p{L}\\p{N}])${name}(?![\\p{L}\\p{N}])`,"gu");
  let value=normalized(narrative);
  const sortedCurrent=current.map(normalized).filter(Boolean).sort((a,b)=>b.length-a.length);
  for(const name of sortedCurrent)value=value.replace(phrase(name),"|");
  return retired.map(normalized).filter(Boolean).some(name=>phrase(name).test(value));
}
