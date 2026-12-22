import type { UniversalEvidenceRecord } from "../lb52/UniversalEvidenceWorkspace";
function isObject(x:unknown):x is Record<string,unknown>{return !!x&&typeof x==="object"&&!Array.isArray(x);}
/** Independent of upward DA 33 or any other planned modification. */
function confirmedRegime(evidence:UniversalEvidenceRecord["fields"]){
  const field=evidence["execution.plannedModificationRegime"];
  if(!field||field.status!=="HUMAN_VALIDATED"||!field.humanValidated||!field.humanValidation?.by||!field.humanValidation.at||!isObject(field.value))return undefined;
  return field.value;
}
export function readServiceGuidedStability(evidence:UniversalEvidenceRecord["fields"]){
  const stability=confirmedRegime(evidence)?.budgetStability;
  if(!isObject(stability)||typeof stability.applicable!=="boolean")return undefined;
  const percent=stability.maximumPercent;
  if(typeof percent!=="number"||!Number.isInteger(percent)||percent<0||percent>20||(stability.applicable?percent===0:percent!==0))
    throw new Error("Revise en Modificaciones el porcentaje de estabilidad presupuestaria y si se prevé esa causa.");
  return percent;
}

export function hasGuidedNoPlannedModification(evidence:UniversalEvidenceRecord["fields"]){
  const data=confirmedRegime(evidence);
  return !!data&&["budgetStability","needsDa33","other"].every(k=>{
    const row=data[k];return isObject(row)&&row.applicable===false&&row.maximumPercent===0;
  });
}
