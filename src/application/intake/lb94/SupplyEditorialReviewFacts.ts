import type { UniversalEvidenceRecord } from "../lb52/UniversalEvidenceWorkspace";

/** Facts which the Memoria cannot silently infer from the contracting authority.
 * They remain editable in D20, not mandatory to obtain an initial draft. */
export const SUPPLY_EDITORIAL_REVIEW_FIELDS=[
 {fieldPath:"administrative.promotingUnit",label:"Unidad promotora del expediente",help:"Identifique el servicio o unidad que promueve la contratación.",unknownText:"No consta en los datos aportados la identificación separada de la unidad promotora; deberá completarse en el expediente."},
 {fieldPath:"administrative.competenceBasis",label:"Título competencial y delegación (si procede)",help:"Identifique la norma, precepto y, en su caso, resolución de delegación aplicable. Si no hay delegación, indíquelo junto con el título competencial.",unknownText:"La competencia concreta y, en su caso, la delegación deberán acreditarse documentalmente antes de la aprobación; no se deducen de la mera denominación del órgano."},
] as const;
export type SupplyEditorialReviewField=typeof SUPPLY_EDITORIAL_REVIEW_FIELDS[number];
export function concreteSupplyEditorialFact(value:unknown):value is string {
 return typeof value==="string"&&value.trim().length>=4&&value.length<=2400&&!/^(?:pendiente(?: de .*)?|por (?:determinar|definir|concretar)|no (?:consta|se sabe|procede|aplica)|sin datos|n\/a|[_. -]+)\.?$/iu.test(value.trim());
}
export function supplyEditorialFact(record:UniversalEvidenceRecord,key:SupplyEditorialReviewField["fieldPath"]):string {
 const f=record.fields[key];
 return f?.status==="HUMAN_VALIDATED"&&f.humanValidated&&f.humanValidation?.by&&f.humanValidation.at&&concreteSupplyEditorialFact(f.value)?f.value.trim():"";
}
export function pendingSupplyEditorialFacts(record:UniversalEvidenceRecord):readonly SupplyEditorialReviewField[]{
 return SUPPLY_EDITORIAL_REVIEW_FIELDS.filter(x=>!supplyEditorialFact(record,x.fieldPath));
}
