import type { UniversalEvidenceRecord } from "../lb52/UniversalEvidenceWorkspace";

/** Guardas explícitas inspiradas en el RME / O06 del Agente IA.
 *  Una respuesta negativa expresa no equivale a un campo ausente.
 */
export const SUPPLY_VARIANT_PARTS = {
  variantElements: "Elementos del suministro sobre los que se admiten variantes",
  variantMinimum: "Requisitos mínimos de las variantes",
  variantModalities: "Modalidades, límites y condiciones para presentar variantes",
  variantCharacteristics: "Características admisibles de las variantes",
  variantLink: "Vinculación de las variantes con el objeto",
} as const;
export type SupplyVariantPart = keyof typeof SUPPLY_VARIANT_PARTS;
export const isYes = (value:unknown) => typeof value==="string" && /^s[ií]$/iu.test(value.trim());
const isNo = (value:unknown) => typeof value==="string" && /^no$/iu.test(value.trim());
export const isNotApplicable = (value:unknown) => typeof value==="string" && /^(?:no procede|no aplica|n\/a)(?:\s*[:.]\s*[\s\S]*)?$/iu.test(value.trim());
const unresolved = /_{3,}|\bpendiente\b|\bpor determinar\b|^no procede\.?$|^no aplica\.?$|^n\/a\.?$/iu;
export function assertConditionalDetail(choice:unknown, detail:unknown,label:string):void {
  if(isYes(choice)){
    if(typeof detail!=="string"||!detail.trim()||isNotApplicable(detail)||unresolved.test(detail)||detail.length>1500)throw new Error(label+": la respuesta afirmativa exige condiciones concretas (hasta 1.500 caracteres).");
  } else if(isNo(choice) && detail!==undefined && !isNotApplicable(detail)){
    throw new Error(label+": una respuesta negativa requiere «No procede», no una cláusula contradictoria.");
  }
}
export function supplyVariantLines(residual:Readonly<Record<string,unknown>>):string[]{
  if(!isYes(residual.allowVariants))return [];
  return Object.entries(SUPPLY_VARIANT_PARTS).map(([key,label])=>label+": "+String(residual[key]).trim());
}
function confirmed(record:UniversalEvidenceRecord,key:string):unknown{
  const f=record.fields[key];return f?.status==="HUMAN_VALIDATED"&&f.humanValidated?f.value:undefined;
}
/** La estimación económica del catálogo no es, por sí sola, un tope de
 * admisibilidad. El carácter vinculante debe constar expresamente en pliego. */
export function hasSupplyUnitPriceRegime(record:UniversalEvidenceRecord):boolean {
  const regime=confirmed(record,"economic.priceDeterminationRegime");
  return typeof regime==="string"&&/precios? unitari/iu.test(regime);
}
export function supplyUnitRateCapIssue(record:UniversalEvidenceRecord,residual:Readonly<Record<string,unknown>>):string|undefined {
  const unitary=hasSupplyUnitPriceRegime(record);
  const choice=residual.unitRateCapBinding;
  if(unitary&&!isYes(choice)&&!isNo(choice))return "Precios unitarios: confirme si los importes del catálogo son topes máximos vinculantes para cada oferta o únicamente referencias para estimar el presupuesto.";
  if(!unitary&&isYes(choice))return "El precio global no puede incorporar una regla de exclusión por importes unitarios no solicitados. Revise el sistema de precio o el carácter vinculante de los topes.";
  return undefined;
}
/** Límite material del artículo 142 LCSP y de ASA: las variantes se valoran
 * con los criterios automáticos ya decididos; no se presume una nueva fórmula. */
export function supplyAsaConditionalIssues(record:UniversalEvidenceRecord,residual:Readonly<Record<string,unknown>>):string|undefined {
  if(isYes(residual.allowVariants)){
    const criteria=confirmed(record,"criteria.awardCriteria");
    if(!Array.isArray(criteria)||criteria.length<2||!criteria.some(c=>c&&typeof c.nombre==="string"&&c.nombre.trim()&&!/^(?:precio|proposici[oó]n econ[oó]mica|oferta econ[oó]mica)\b/iu.test(c.nombre.trim())&&Number(c.ponderacion)>0))
      return "Variantes (art. 142 LCSP): se exige al menos un criterio distinto del precio. Revise Adjudicación o la decisión sobre variantes.";
    if(criteria.some(c=>c?.evaluableMedianteFormula!==true||typeof c.formulaOrMethod!=="string"||!c.formulaOrMethod.trim()))
      return "Variantes: el procedimiento abreviado requiere criterios automáticos con fórmula o regla objetiva validada.";
  }
  const receipt=confirmed(record,"execution.receiptAndAcceptanceRegime");
  const prior=typeof receipt==="string"?/^La Administración formalizará la recepción o conformidad en el plazo de (\d+) días desde la entrega de los bienes/iu.exec(receipt):null;
  if(prior&&Number(prior[1])<=30&&Number(prior[1])!==Number(residual.conformityDays))return "El plazo de conformidad del Anexo I debe coincidir con los días ya validados en Ejecución. Revise el dato de ese bloque.";
  if(isYes(residual.goodsAsPayment))return "Pago mediante entrega de bienes: todavía falta integrar su valoración, el límite del 50 %, el compromiso neto y el Anexo V conforme al artículo 302 LCSP.";
  if(isYes(residual.priceVariation))return "Variación por objetivos: falta acreditar e integrar la regla determinable y su repercusión económica (art. 102.6 LCSP).";
  if(isYes(residual.protectedEmployment))return "Reserva de ejecución en empleo protegido: concrete y valide porcentaje, mecanismo de control y su traslado documental; este perfil aún no lo integra.";
  return supplyUnitRateCapIssue(record,residual);
}
