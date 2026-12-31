import type { UniversalEvidenceRecord } from "../lb52/UniversalEvidenceWorkspace";

export type GuidedServiceCostBreakdown = { directCents:number; indirectCents:number; otherCents:number };
const normalize=(value:string)=>value.normalize("NFC").trim().toLocaleLowerCase("es-ES");
/** Only explicitly human-validated amounts from the original budget step are
 * transferred. The original form calls the third component Beneficio industrial;
 * older records may call it Otros gastos. A breakdown with both is supported
 * without inventing a value or accepting duplicate/unknown categories. */
export function readGuidedServiceCostBreakdown(fields:UniversalEvidenceRecord["fields"]):GuidedServiceCostBreakdown|undefined {
 const f=fields["economic.pblCostBreakdown"];
 if(f?.status!=="HUMAN_VALIDATED"||!f.humanValidated||!f.humanValidation?.by||!f.humanValidation?.at||!Array.isArray(f.value))return;
 const recognized=new Map<string,number>();
 const aliases=new Set(["costes directos","costes indirectos","otros gastos","beneficio industrial","otros costes","otros gastos y margen"]);
 for(const raw of f.value){
  if(!raw||typeof raw!=="object"||Array.isArray(raw))return;
  const r=raw as Record<string,unknown>,concept=typeof r.concept==="string"?normalize(r.concept):"";
  if(!aliases.has(concept)||recognized.has(concept)||typeof r.amountExVatCents!=="number"||!Number.isSafeInteger(r.amountExVatCents)||r.amountExVatCents<0)return;
  recognized.set(concept,r.amountExVatCents);
 }
 const direct=recognized.get("costes directos"),indirect=recognized.get("costes indirectos");
 const others=["otros gastos","beneficio industrial","otros costes","otros gastos y margen"].filter(k=>recognized.has(k));
 // Combined labels are not safely additive with other separate labels.
 if(direct===undefined||indirect===undefined||!others.length||others.includes("otros gastos y margen")&&others.length>1||others.includes("otros gastos")&&others.includes("otros costes"))return;
 const other=others.reduce((sum,k)=>sum+recognized.get(k)!,0);
 if(!Number.isSafeInteger(direct+indirect+other))return;
 const base=fields.baseTenderBudgetCents;
 if(base?.status==="HUMAN_VALIDATED"&&base.humanValidated&&typeof base.value==="number"&&direct+indirect+other!==base.value)return;
 return {directCents:direct,indirectCents:indirect,otherCents:other};
}
export function assertGuidedServiceCostsMatch(fields:UniversalEvidenceRecord["fields"],review:unknown):void {
 const expected=readGuidedServiceCostBreakdown(fields);
 if(!expected)return;
 if(!review||typeof review!=="object"||Array.isArray(review))return;
 const b=(review as Record<string,unknown>).budget;
 if(!b||typeof b!=="object"||Array.isArray(b))return;
 const budget=b as Record<string,unknown>;
 for(const [k,v] of Object.entries(expected))if(budget[k]!==v)throw Error("El desglose de costes de D20 no coincide con los importes validados en Presupuesto. Recupere el desglose del paso 2 o corríjalo allí antes de preparar la vista previa.");
}
