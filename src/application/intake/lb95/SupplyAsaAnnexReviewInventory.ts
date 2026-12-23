import { auditSupplyCheckboxes } from "./SupplyAsaAnnexCheckboxes";
import {extractContractingAuthorityAnexoIText} from "../lb35/JuntaSupplyAsaAnexoIResidualAudit";
import { inventorySupplyAnnexTables } from "./SupplyAsaAnnexTables";
import type {UniversalEvidenceRecord} from "../lb52/UniversalEvidenceWorkspace";
export type StructuralClassification = "REQUIRES_REVIEW"|"CONDITIONAL_NOT_APPLICABLE"|"STRUCTURAL"|"RESOLVED";
export interface StructuralRow {section:string;text:string;classification:StructuralClassification;reason:string}
export interface StructuralCounts {examined:number;requiresReview:number;conditionalNotApplicable:number;structural:number;resolved:number}
export interface StructuralAnnexSummary {version:"ANNEX_I_STRUCTURAL_V1";tables:StructuralCounts;checkboxes:StructuralCounts;requiresReview:number}
export function summarizeStructuralRows(rows:readonly StructuralRow[]):StructuralCounts {
  return {examined:rows.length,requiresReview:rows.filter(r=>r.classification==="REQUIRES_REVIEW").length,conditionalNotApplicable:rows.filter(r=>r.classification==="CONDITIONAL_NOT_APPLICABLE").length,structural:rows.filter(r=>r.classification==="STRUCTURAL").length,resolved:rows.filter(r=>r.classification==="RESOLVED").length};
}
export function combinedStructuralAnnexReview<T extends StructuralRow,C extends StructuralRow>(tableRows:readonly T[],checkboxRows:readonly C[]){
  const tables=summarizeStructuralRows(tableRows),checkboxes=summarizeStructuralRows(checkboxRows);
  const summary:StructuralAnnexSummary={version:"ANNEX_I_STRUCTURAL_V1",tables,checkboxes,requiresReview:tables.requiresReview+checkboxes.requiresReview};
  return {...summary,tableRows,checkboxRows};
}
export interface AnnexReviewRow {
  section:string;
  line:number;
  text:string;
  classification:"CONDITIONAL_NOT_APPLICABLE"|"REQUIRES_REVIEW";
  reason:string;
}
/** Inspired by O02/O07: every visible residual is accounted for, with an
 * explicit denominator. This inventory is not a semantic certification.
 * Never presume optionality from a blank, nor inspect bidder annexes. */
export function inventorySupplyAnnexI(contentXml:string, record:UniversalEvidenceRecord){
  const annex=extractContractingAuthorityAnexoIText(contentXml);
  const residual=record.fields["administrative.pcapAnnexIResidualDecisions"]?.value as Record<string,unknown>|undefined;
  const rows:AnnexReviewRow[]=[];
  let section="Portada del Anexo I";
  annex.split(/\r?\n/u).forEach((raw,index)=>{
    const text=raw.trim();
    if(/^\d{1,2}(?:\.[A-Z])?\.\s*[A-ZÁÉÍÓÚÑ][A-ZÁÉÍÓÚÑ\s]{5,}/u.test(text))section=text.slice(0,200);
    if(!/_{3,}|Sí\s*\/\s*No/iu.test(text))return;
    const inactiveData=residual?.personalDataTreatment==="No"&&(/^15\.[A-Z]\./i.test(section)||/^15\.\s*TRATAMIENTO/i.test(section))&&
      /^(?:El tratamiento consistirá en|Especificar de acuerdo|Estas operaciones de tratamiento|y han sido encomendadas a su vez)/i.test(text);
    rows.push({section,line:index+1,text:text.slice(0,1000),classification:inactiveData?"CONDITIONAL_NOT_APPLICABLE":"REQUIRES_REVIEW",
      reason:inactiveData?"No se ha declarado tratamiento por cuenta del responsable. Contrastar el epígrafe condicional antes de la revisión jurídica.":"Candidato a campo variable pendiente de clasificación semántica. No completar por suposición."});
  });
  const structural=combinedStructuralAnnexReview(inventorySupplyAnnexTables(contentXml,record).rows,auditSupplyCheckboxes(contentXml,record).rows);
  return {scope:"Anexo I exclusivamente; no incluye campos de licitadores de otros anexos.",candidateCount:rows.length,
    requiresReview:rows.filter(r=>r.classification==="REQUIRES_REVIEW").length,conditionalNotApplicable:rows.filter(r=>r.classification==="CONDITIONAL_NOT_APPLICABLE").length,
    rows,structural,publicationReady:false as const};
}
