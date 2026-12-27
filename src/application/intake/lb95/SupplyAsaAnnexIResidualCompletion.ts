import { parseEqualPayPenalty } from "../lb105/EqualPayLegalOverlay";
import { EU_MANAGEMENT_LABELS, isEuManagementMode } from "../lb96/ServiceAsaEuFunding";
import { hasSpecificFundingReference } from "../lb96/ServiceAsaEuBranding";
import { SUPPLY_ASA_DATA_FIELDS, supplyDataProcessingIssues, completeSupplyDataProcessing } from "./SupplyAsaDataProcessing";
import { SUPPLY_ASA_TABLE_FIELDS, supplyAnnexTableIssues, completeSupplyAnnexTables } from "./SupplyAsaAnnexTables";
import { SUPPLY_CHECKBOX_FIELDS, assertSupplyCheckboxChoices, supplyCheckboxIssues, completeSupplyCheckboxes } from "./SupplyAsaAnnexCheckboxes";
import { REMAINING_ANNEX_FIELDS, assertRemainingAnnexChoices, remainingAnnexIssues, supplyAbnormality, supplyTieBreak } from "./SupplyAsaAnnexRemaining";
import { assertConditionalDetail, isYes, isNotApplicable, SUPPLY_VARIANT_PARTS, supplyVariantLines, supplyAsaConditionalIssues, hasSupplyUnitPriceRegime } from "./SupplyAsaConditionalFields";
import { parseSupplyPaymentRegime } from "./SupplyAsaDocumentConsistency";
import type { UniversalEvidenceRecord } from "../lb52/UniversalEvidenceWorkspace";
import { normalizeSupplyDocumentaryText } from "../lb94/SupplyDocumentaryText";
import { createHash } from "node:crypto";
import { readOdtZip, writeOdtZip, type OdtZipEntry } from "../lb23/OdtPackageCodec";
import { computeOdtStyleFingerprint } from "../lb23/UniversalOdtProductionRenderer";
import { auditJdaSupplyAsaRenderedOdt } from "../lb35/JuntaSupplyAsaAnexoIResidualAudit";

export type SupplyAsaResidualControl = "TEXT" | "YES_NO";
export interface SupplyAsaResidualDecisionDefinition { id:string; label:string; control:SupplyAsaResidualControl; pattern:RegExp; evidenceOnly?:boolean; }

/** Ordered exactly as the authority-owned residual fields occur in the official Annex I. */
export const SUPPLY_ASA_ANNEX_I_RESIDUAL_DECISIONS: readonly SupplyAsaResidualDecisionDefinition[] = [
  {id:"objectSpecification",label:"Especificaciones adicionales del objeto",control:"TEXT",pattern:/^Especificaciones del objeto del contrato\s*:\s*$/i},
  {id:"totalUnits",label:"Número total de unidades",control:"TEXT",pattern:/^Total:\s*_{3,}\s*unidades/i},
  {id:"totalAmount",label:"Importe total asociado a las unidades (euros)",control:"TEXT",pattern:/^Total:\s*_{3,}\s*euros/i},
  {id:"lotsDescription",label:"Descripción de los lotes o indicación de que no procede",control:"TEXT",pattern:/^Descripción de los lotes\s*:/i},
  {id:"lot1",label:"Descripción del lote 1 o No procede",control:"TEXT",pattern:/^LOTE\s+1\./i},
  {id:"lot2",label:"Descripción del lote 2 o No procede",control:"TEXT",pattern:/^LOTE\s+2\./i},
  {id:"maxOfferableLots",label:"Máximo de lotes a los que se puede ofertar",control:"TEXT",pattern:/^Número máximo de lotes para los que/i},
  {id:"maxAwardableLots",label:"Máximo de lotes adjudicables",control:"TEXT",pattern:/^Número máximo de lotes que pueden adjudicarse/i},
  {id:"integrativeOffer",label:"Oferta integradora",control:"YES_NO",pattern:/^Oferta integradora:/i},
  {id:"reservedScope",label:"Ámbito de la reserva o No procede",control:"TEXT",pattern:/^En caso afirmativo, indicar el ámbito de la reserva:/i},
  {id:"priceRevisionComponents",label:"Componentes e índices de revisión o No procede",control:"TEXT",pattern:/^En caso afirmativo, indicar el peso de cada materia prima/i},
  {id:"priceVariation",label:"Variación de precios por objetivos",control:"YES_NO",pattern:/^Variación de precios en función/i},
  {id:"partialDeadlines",label:"Plazos parciales o No procede",control:"TEXT",pattern:/^Plazos parciales \(en meses\):/i},
  {id:"contractingAuthority",label:"Órgano de contratación",control:"TEXT",pattern:/^Órgano de contratación:/i},
  {id:"bindingClarifications",label:"Respuestas vinculantes sobre aclaraciones",control:"YES_NO",pattern:/^Respuestas vinculantes sobre la aclaración/i},
  {id:"procurementBoard",label:"Constitución de mesa de contratación",control:"YES_NO",pattern:/^Constitución de mesa de contratación:/i},
  {id:"withdrawalCompensation",label:"Compensación por renuncia (euros)",control:"TEXT",pattern:/^En caso de renuncia:/i},
  {id:"desistanceCompensation",label:"Compensación por desistimiento (euros)",control:"TEXT",pattern:/^En caso de desistimiento:/i},
  {id:"article129Bodies",label:"Organismos de información del artículo 129.1 LCSP",control:"TEXT",pattern:/^Organismos de los que las personas licitadoras/i},
  {id:"professionalAuthorization",label:"Habilitación empresarial o profesional",control:"YES_NO",pattern:/^Se exige habilitación empresarial o profesional:/i},
  {id:"professionalAuthorizationDetail",label:"Detalle de habilitación o No procede",control:"TEXT",pattern:/^En caso afirmativo, especificar:/i},
  {id:"ensRequirements",label:"Requisitos adicionales ENS o No procede",control:"TEXT",pattern:/^Otros requisitos necesarios.*ENS/i},
  {id:"organizationRequirementsDetail",label:"Requisitos de organización o No procede",control:"TEXT",pattern:/^En caso afirmativo, especificar:/i},
  {id:"specialConditionPenalties",label:"Penalidades por condiciones especiales",control:"YES_NO",pattern:/^Penalidades por incumplimiento de las condiciones especiales/i},
  {id:"specialConditionPenaltiesDetail",label:"Detalle de penalidades por condiciones especiales",control:"TEXT",pattern:/^En caso afirmativo, indicar las penalidades conforme/i},
  {id:"criticalPartsDetail",label:"Tareas críticas de ejecución directa o No procede",control:"TEXT",pattern:/^En caso afirmativo, indicar dichas partes o trabajos:/i},
  {id:"subcontractDocumentationPenalty",label:"Penalidad documental de subcontratación o No procede",control:"TEXT",pattern:/^En caso afirmativo, especificar las penalidades.*217\.1/i},
  {id:"delayPenalty",label:"Penalidades especiales por demora",control:"YES_NO",pattern:/^Penalidades por demora en la ejecución/i},
  {id:"delayPenaltyDetail",label:"Detalle de penalidades por demora o No procede",control:"TEXT",pattern:/^En caso afirmativo, especificar:/i},
  {id:"defectivePerformancePenalty",label:"Penalidades por cumplimiento defectuoso",control:"YES_NO",pattern:/^Penalidades por cumplimiento defectuoso:/i},
  {id:"defectivePerformanceDetail",label:"Detalle de cumplimiento defectuoso o No procede",control:"TEXT",pattern:/^En caso afirmativo, especificar:/i},
  {id:"partialPerformancePenalty",label:"Penalidades por incumplimiento parcial",control:"YES_NO",pattern:/^Penalidades por incumplimiento parcial/i},
  {id:"partialPerformanceDetail",label:"Detalle de incumplimiento parcial o No procede",control:"TEXT",pattern:/^En caso afirmativo, especificar:/i},
  {id:"environmentalSocialPenalty",label:"Penalidades medioambientales, sociales o laborales",control:"YES_NO",pattern:/^Penalidades por incumplimiento de las obligaciones en materia/i},
  {id:"environmentalSocialDetail",label:"Detalle de penalidades medioambientales/sociales o No procede",control:"TEXT",pattern:/^En caso afirmativo, especificar:/i},
  {id:"warrantyTerm",label:"Plazo de garantía",control:"TEXT",pattern:/^Plazo de garantía:/i},
  {id:"workProgramme",label:"Programa de trabajo",control:"YES_NO",pattern:/^Programa de trabajo:/i},
  {id:"confidentialInformation",label:"Información declarada confidencial",control:"TEXT",pattern:/^Información a la que se le atribuye carácter confidencial:/i},
  {id:"confidentialityTerm",label:"Plazo del deber de confidencialidad",control:"TEXT",pattern:/^Plazo durante el que.*confidencialidad/i},
  {id:"insuranceRequired",label:"Seguro específico exigido",control:"YES_NO",pattern:/^Obligación de tener suscrito seguro/i},
  {id:"insuranceTerms",label:"Términos del seguro o No procede",control:"TEXT",pattern:/^En su caso, términos del seguro:/i},
  {id:"assignmentAllowed",label:"Cesión del contrato",control:"YES_NO",pattern:/^Cesión del contrato:/i},
  {id:"suspensionSpecialRules",label:"Reglas especiales de suspensión",control:"YES_NO",pattern:/^En el supuesto de suspensión del contrato/i},
  {id:"suspensionSpecialRulesDetail",label:"Detalle de reglas de suspensión o No procede",control:"TEXT",pattern:/^En caso afirmativo, las reglas a aplicar/i},
  {id:"personalDataTreatment",label:"Tratamiento de datos por cuenta del responsable",control:"YES_NO",pattern:/^La ejecución del contrato requiere el tratamiento/i},
] as const;

const additionalChoices: readonly SupplyAsaResidualDecisionDefinition[] = [
  {id:"allowVariants",label:"Admisión de variantes",control:"YES_NO",pattern:/^Posibilidad de variantes/i},
  {id:"specialSecurityMeasures",label:"Medidas especiales de seguridad en la ejecución",control:"YES_NO",pattern:/^La ejecución del contrato debe ir acompañada de medidas de seguridad especiales/i},
  {id:"goodsAsPayment",label:"Entrega de bienes como parte del pago",control:"YES_NO",pattern:/^(?:Entrega de otros bienes|Pago mediante entrega)/i},
  {id:"increaseUnits",label:"Incremento de unidades hasta el 10 %",control:"YES_NO",pattern:/^(?:Posibilidad de incremento|Incremento).*10\s*%/i},
  {id:"organizationRequirements",label:"Requisitos específicos de organización",control:"YES_NO",pattern:/^Requisitos relativos a la organización/i},
  {id:"criticalParts",label:"Exigir ejecución directa de tareas críticas",control:"YES_NO",pattern:/^Determinadas tareas críticas/i},
  {id:"subcontractOffer",label:"Declarar en la oferta la subcontratación prevista",control:"YES_NO",pattern:/^La persona licitadora debe indicar en la oferta/i},
  {id:"subcontractServers",label:"Declarar la subcontratación de servidores o servicios asociados",control:"YES_NO",pattern:/^La persona contratista debe indicar si tiene previsto subcontratar los servidores/i},
  {id:"directSubcontractPayments",label:"Pagos directos a subcontratistas",control:"YES_NO",pattern:/^Se prevén pagos directos a subcontratistas/i},
  {id:"strictSubcontractPayments",label:"Comprobación estricta de pagos a subcontratistas y suministradores",control:"YES_NO",pattern:/^Comprobación por el órgano de contratación del estricto cumplimiento de los pagos/i},
  {id:"protectedEmployment",label:"Reserva de ejecución en programas de empleo protegido",control:"YES_NO",pattern:/^Reserva de un porcentaje mínimo de la ejecución/i},
];
const newFields: readonly SupplyAsaResidualDecisionDefinition[] = [
  {id:"sectoralRegime",label:"Régimen jurídico específico por razón del objeto (norma, precepto y alcance, o No procede)",control:"TEXT",pattern:/^1\.D\.\s*RÉGIMEN JURÍDICO ESPECÍFICO/i},
  {id:"conformityDays",label:"Plazo de aprobación de la conformidad (días naturales desde la entrega efectiva)",control:"TEXT",pattern:/^Plazo para aprobar los documentos que acrediten la conformidad/i},
  {id:"unitRateCapBinding",label:"¿Los precios unitarios del catálogo son topes vinculantes para cada oferta?",control:"YES_NO",pattern:/^$/},
  ...Object.entries(SUPPLY_VARIANT_PARTS).map(([id,label])=>({id,label,control:"TEXT" as const,pattern:/^En caso afirmativo, indicar/i})),
];
export const SUPPLY_ASA_ANNEX_I_FORM_DECISIONS = [...SUPPLY_ASA_ANNEX_I_RESIDUAL_DECISIONS,{id:"equalPayPenalties",label:"Penalidad específica por igualdad y transparencia retributiva (art. 201 LCSP)",control:"TEXT" as const,pattern:/^$/,evidenceOnly:true},...additionalChoices,...newFields,...[...REMAINING_ANNEX_FIELDS,...SUPPLY_ASA_TABLE_FIELDS,...SUPPLY_CHECKBOX_FIELDS,...SUPPLY_ASA_DATA_FIELDS].map(([id,label,control])=>({id,label,control,pattern:/^$/}))];

export const supplyAsaFundingFormDecisions: readonly SupplyAsaResidualDecisionDefinition[] = [
  { id: "euFundName", label: "Fondo y programa exacto según resolución (p. ej., Programa FEDER de Andalucía 2021-2027; FSE+ EaSI es distinto)", control: "TEXT", pattern:/^Tipo de Fondo:/i },
  { id: "euCofinancingPercent", label: "Porcentaje de cofinanciación acreditado", control: "TEXT", pattern:/^Porcentaje de Cofinanciación:/i },
  { id: "euManagementMode", label: "Modalidad de gestión acreditada en la resolución o acuerdo", control: "TEXT", pattern:/^$/, evidenceOnly:true },
  { id: "euOperationReference", label: "Referencia del acto de financiación, acuerdo u operación; o pendiente de acreditar", control: "TEXT", pattern:/^$/, evidenceOnly:true },
];
export const supplyAsaPaymentFormDecisions: readonly SupplyAsaResidualDecisionDefinition[] = [
  { id: "dir3Manager", label: "Código DIR3 del órgano gestor", control: "TEXT", pattern:/^De contratación \(Órgano Gestor\)/i },
  { id: "dir3Processor", label: "Código DIR3 de la unidad tramitadora", control: "TEXT", pattern:/^De destino \(Unidad Tramitadora\)/i },
  { id: "dir3Accounting", label: "Código DIR3 de la oficina contable", control: "TEXT", pattern:/^Centro contable \(Oficina Contable\)/i },
  { id: "spendingMode", label: "Tramitación del gasto: ordinaria o anticipada", control: "TEXT", pattern:/^Tramitación del gasto:/i },
];
export function supplyAsaAnnexIAdditionalIssues(value:unknown, europeanFunding:boolean):string|undefined {
  const row=(value??{}) as Record<string,unknown>;
  if(europeanFunding) {
    if(row.euManagementMode!==undefined&&!isEuManagementMode(row.euManagementMode))return "Seleccione el modo de gestión de los fondos o déjelo expresamente pendiente de acreditar.";
    if(row.euOperationReference!==undefined&&(typeof row.euOperationReference!=="string"||!row.euOperationReference.trim()||row.euOperationReference.length>8000))return "Indique la referencia del acto de financiación o que está pendiente de acreditar.";
    if(typeof row.euFundName!=="string"||!row.euFundName.trim()||/^(?:No procede|fondos europeos)$/i.test(row.euFundName.trim()))return "Identifique el fondo y el programa acreditados en la resolución de financiación.";
    if(!/^\d{1,3}(?:[.,]\d+)?$/.test(String(row.euCofinancingPercent??""))||
       Number(String(row.euCofinancingPercent).replace(",", "."))>100||Number(String(row.euCofinancingPercent).replace(",", "."))<=0)return "Indique el porcentaje acreditado de cofinanciación europea, sin el signo %.";
  }
  for(const field of supplyAsaPaymentFormDecisions.slice(0,3)) {
    if(!/^[A-Z0-9]{9}$/i.test(String(row[field.id]??"")))return `${field.label}: indique el código oficial de nueve caracteres.`;
  }
  if(!/^(?:ordinaria|anticipada)$/i.test(String(row.spendingMode??"")))return "Confirme si la tramitación del gasto es ordinaria o anticipada.";
  return undefined;
}

export type SupplyAsaAnnexIResidualDecisionValues = Readonly<Record<string,string>>;

export function assertSupplyAsaAnnexIResidualDecisions(value:unknown): asserts value is SupplyAsaAnnexIResidualDecisionValues {
  if(!value||typeof value!=="object"||Array.isArray(value))throw new Error("La cumplimentación residual del Anexo I debe ser una estructura de decisiones.");
  const row=value as Record<string,unknown>;const expected=new Set([...SUPPLY_ASA_ANNEX_I_FORM_DECISIONS,...supplyAsaFundingFormDecisions,...supplyAsaPaymentFormDecisions].map(item=>item.id));
  const unexpected=Object.keys(row).filter(key=>!expected.has(key));if(unexpected.length)throw new Error(`Decisiones residuales no reconocidas: ${unexpected.join(", ")}.`);
  const generic=/(?:según la relación de unidades|documentación técnica|órgano de contratación competente|plazo validado en el expediente|los indicados por el órgano de contratación|las previstas en el PCAP|penalidades proporcionales por incumplimiento)/i;
  for(const definition of SUPPLY_ASA_ANNEX_I_FORM_DECISIONS){const current=row[definition.id];if(definition.id==="equalPayPenalties"){if(current!==undefined&&current!=="")parseEqualPayPenalty(current);continue;}if(SUPPLY_ASA_DATA_FIELDS.some(f=>f[0]===definition.id)){if(!isYes(row.personalDataTreatment)){if(current!==undefined&&!isNotApplicable(current))throw new Error(definition.label+": no procede sin encargo.");continue;}if(["dataChainDetail","dataOtherOperations","dataNonAutomatedRisk"].includes(definition.id)&&current===undefined)continue;}if(Object.hasOwn(SUPPLY_VARIANT_PARTS,definition.id)&&!isYes(row.allowVariants)&&current===undefined)continue;if(definition.id==="unitRateCapBinding"&&current===undefined)continue;if(typeof current!=="string"||!current.trim())throw new Error(`${definition.label}: falta decisión.`);if(/_{3,}|Sí\s*\/\s*No/i.test(current))throw new Error(`${definition.label}: contiene un valor sin resolver.`);if(generic.test(current))throw new Error(`${definition.label}: la propuesta es genérica y debe concretarse para este expediente.`);if(definition.control==="YES_NO"&&!/^(?:Sí|Si|No)$/i.test(current.trim()))throw new Error(`${definition.label}: seleccione Sí o No.`);}
  assertRemainingAnnexChoices(row);
  assertSupplyCheckboxChoices(row);
  const dependencies: Record<string,string>={professionalAuthorizationDetail:"professionalAuthorization",specialConditionPenaltiesDetail:"specialConditionPenalties",delayPenaltyDetail:"delayPenalty",defectivePerformanceDetail:"defectivePerformancePenalty",partialPerformanceDetail:"partialPerformancePenalty",environmentalSocialDetail:"environmentalSocialPenalty",insuranceTerms:"insuranceRequired",suspensionSpecialRulesDetail:"suspensionSpecialRules",criticalPartsDetail:"criticalParts",organizationRequirementsDetail:"organizationRequirements"};
  for(const [detail,choice] of Object.entries(dependencies)){
    assertConditionalDetail(row[choice],row[detail],detail);
  }
  if(!/\d/.test(String(row.totalUnits)))throw new Error("Número total de unidades: indique una cifra o una relación cuantificada concreta.");
  if(/^s[ií]$/i.test(String(row.personalDataTreatment).trim())&&!/^s[ií]$/i.test(String(row.specialSecurityMeasures).trim()))throw new Error("Medidas especiales de seguridad: el modelo exige responder Sí cuando la ejecución requiere tratamiento de datos por cuenta del responsable.");
  if(!/^(?:[1-9]|[12]\d|30)$/.test(String(row.conformityDays)))throw new Error("Conformidad: indique entre 1 y 30 días naturales desde la entrega efectiva (art. 198.4 LCSP).");
  for(const [id,label] of Object.entries(SUPPLY_VARIANT_PARTS))assertConditionalDetail(row.allowVariants,row[id],label);
  if(!isNotApplicable(row.sectoralRegime)&&(/pendiente|por determinar|que determine|^normativa (?:general|vigente|aplicable)\.?$/iu.test(String(row.sectoralRegime))||!/(?:art[ií]culo|art\.|anexo|disposici[oó]n)\s*\w/iu.test(String(row.sectoralRegime))))throw new Error("Régimen jurídico específico: identifique norma, precepto y alcance o declare expresamente No procede.");
  if(!/\d/.test(String(row.totalAmount)))throw new Error("Importe total asociado a las unidades: indique el importe concreto con IVA.");
  if(String(row.objectSpecification).length>500)throw new Error("Especificaciones adicionales del objeto: utilice una síntesis de hasta 500 caracteres y traslade el catálogo detallado a la tabla del PPT.");
  if(String(row.totalUnits).length>120)throw new Error("Número total de unidades: indique el total numérico; el desglose por artículo debe figurar en la tabla del PPT.");
  for(const key of ["lotsDescription","lot1","lot2"]){if(String(row[key]).length>600)throw new Error("La descripción de los lotes debe ser sintética; la relación de artículos debe figurar en la tabla estructurada.");}
}

interface ParagraphSpan{xml:string;start:number;end:number;}
function visible(xml:string){return xml.replace(/<text:tab[^>]*\/>/g,"\t").replace(/<text:s(?:\s+text:c="(\d+)")?\s*\/>/g,(_m,count:string|undefined)=>" ".repeat(Number(count??1))).replace(/<[^>]+>/g,"").replace(/&amp;/g,"&").replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/&quot;/g,'"').replace(/&apos;/g,"'");}
function xmlEscape(value:string){return value.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/\"/g,"&quot;").replace(/'/g,"&apos;");}
function topLevelParagraphs(content:string):ParagraphSpan[]{const spans:ParagraphSpan[]=[];let cursor=0;while(cursor<content.length){const start=content.indexOf("<text:p",cursor);if(start<0)break;const openEnd=content.indexOf(">",start);if(openEnd<0)break;if(/\/\s*>$/.test(content.slice(start,openEnd+1))){cursor=openEnd+1;continue;}let depth=1,scan=openEnd+1;while(depth>0){const nextOpen=content.indexOf("<text:p",scan),nextClose=content.indexOf("</text:p>",scan);if(nextClose<0)throw new Error("ODT inválido: párrafo sin cierre.");if(nextOpen>=0&&nextOpen<nextClose){const nestedEnd=content.indexOf(">",nextOpen);if(nestedEnd<0)throw new Error("ODT inválido: apertura incompleta.");if(!/\/\s*>$/.test(content.slice(nextOpen,nestedEnd+1)))depth+=1;scan=nestedEnd+1;}else{depth-=1;scan=nextClose+"</text:p>".length;}}spans.push({xml:content.slice(start,scan),start,end:scan});cursor=scan;}return spans;}
function annexStart(content:string,roman:string){const matches=topLevelParagraphs(content).filter(item=>visible(item.xml).trim()===`ANEXO ${roman}`);if(!matches.length)throw new Error(`No se localiza ANEXO ${roman}.`);return matches[matches.length-1]!.start;}
function materialize(xml:string,current:string,value:string){const escaped=xmlEscape(value.trim());if(/Sí\s*\/\s*No/i.test(current)){const direct=xml.replace(/Sí\s*\/\s*No/i,()=>escaped);if(direct!==xml)return direct;const open=xml.indexOf(">");return `${xml.slice(0,open+1)}${xmlEscape(current.replace(/Sí\s*\/\s*No/i,()=>value.trim()))}</text:p>`;}const blank=xml.match(/_{3,}/)?.[0];if(blank)return xml.replace(blank,()=>escaped);const close=xml.lastIndexOf("</text:p>");if(close<0)throw new Error("Párrafo ODF sin cierre.");return `${xml.slice(0,close)} ${escaped}${xml.slice(close)}`;}
function replaceContent(entries:readonly OdtZipEntry[],content:string){return entries.map(item=>item.name==="content.xml"?{...item,bytes:Buffer.from(content,"utf8")}:item);}

export interface SupplyAsaAnnexIIdentity { title:string; caseId:string; locality:string; cpv?:string; }

function completeAuthorityHeader(content:string,identity:SupplyAsaAnnexIIdentity){
  const start=annexStart(content,"I"),end=annexStart(content,"II");let section=content.slice(start,end);
  const replacements:{pattern:RegExp;value:string;label:string}[]=[
    {pattern:/^TÍTULO DEL CONTRATO\s*:\s*_{3,}/i,value:identity.title,label:"Título del contrato"},
    {pattern:/^EXPEDIENTE\s*:\s*_{3,}/i,value:identity.caseId,label:"Expediente"},
    {pattern:/^LOCALIDAD\s*:\s*_{3,}/i,value:identity.locality,label:"Localidad"},
  ];
  for(const replacement of replacements){
    if(!replacement.value.trim())throw new Error(`${replacement.label}: falta un valor concreto para cumplimentar el encabezado del Anexo I.`);
    const paragraph=topLevelParagraphs(section).find(item=>replacement.pattern.test(visible(item.xml).trim()));
    if(!paragraph)throw new Error(`${replacement.label}: no se localiza el campo del órgano de contratación en el encabezado del Anexo I.`);
    const next=materialize(paragraph.xml,visible(paragraph.xml).trim(),replacement.value);
    section=section.slice(0,paragraph.start)+next+section.slice(paragraph.end);
  }
  return content.slice(0,start)+section+content.slice(end);
}

function completeRepeatedAuthorityIdentity(content:string,identity:SupplyAsaAnnexIIdentity){
  const replacements:{pattern:RegExp;value:string;label:string}[]=[
    {pattern:/^T[IÍ]TULO(?: DEL CONTRATO)?\s*:\s*_{3,}/i,value:identity.title,label:"Título del contrato"},
    {pattern:/^EXPEDIENTE\s*:\s*_{3,}/i,value:identity.caseId,label:"Expediente"},
    {pattern:/^LOCALIDAD\s*:\s*_{3,}/i,value:identity.locality,label:"Localidad"},
  ];
  for(const replacement of replacements){
    if(!replacement.value.trim())throw new Error(`${replacement.label}: falta un valor concreto para cumplimentar el modelo oficial.`);
    let paragraphs=topLevelParagraphs(content).filter(item=>replacement.pattern.test(visible(item.xml).trim()));
    while(paragraphs.length){
      const paragraph=paragraphs[paragraphs.length-1]!;
      const next=materialize(paragraph.xml,visible(paragraph.xml).trim(),replacement.value);
      content=content.slice(0,paragraph.start)+next+content.slice(paragraph.end);
      paragraphs=topLevelParagraphs(content).filter(item=>replacement.pattern.test(visible(item.xml).trim()));
    }
  }
  return content;
}

const paymentFields = [
  /^Pago Único\s*\/\s*Pagos parciales:/i,
  /^En caso de pagos parciales, periodicidad:/i,
] as const;

function completePayment(section: string, regime: string): string {
  const payment = parseSupplyPaymentRegime(regime);
  if (!payment) throw new Error("Paso 5 · Ejecución: valide la modalidad de pago y su descripción antes de preparar el PCAP.");
  const single = payment.mode === "SINGLE";
  const values = [single ? "Pago único" : "Pagos parciales", single ? "No procede" : payment.description];
  for (const [index, pattern] of paymentFields.entries()) {
    const paragraph = topLevelParagraphs(section).find(item => pattern.test(visible(item.xml).trim()));
    if (!paragraph || !/_{3,}/.test(visible(paragraph.xml))) {
      throw new Error("El modelo oficial no contiene la casilla de modalidad de pago o periodicidad esperada en el Anexo I.");
    }
    const next = materialize(paragraph.xml, visible(paragraph.xml).trim(), values[index]!);
    section = section.slice(0, paragraph.start) + next + section.slice(paragraph.end);
  }
  return section;
}

/** Completa exclusivamente el campo subordinado al encabezado correcto.
 *  Se exige un único localizador y un marcador no materializado. */
function completeConditionalParagraph(section:string,parent:RegExp,child:RegExp,value:string):string {
  const paragraphs=topLevelParagraphs(section);
  const parents=paragraphs.filter(item=>parent.test(visible(item.xml).trim()));
  if(parents.length!==1)throw new Error("No se localiza un único encabezado condicional del Anexo I.");
  const found=paragraphs.filter(item=>item.start>=parents[0]!.end).slice(0,4)
    .find(item=>child.test(visible(item.xml).trim())&&/_{3,}/.test(visible(item.xml)));
  if(!found)throw new Error("No se localiza el detalle del encabezado condicional del Anexo I.");
  const next=materialize(found.xml,visible(found.xml),value);
  return section.slice(0,found.start)+next+section.slice(found.end);
}
function transferAgentConditionalFields(content:string,value:SupplyAsaAnnexIResidualDecisionValues,record?:UniversalEvidenceRecord):string {
  const issue=record&&(supplyAsaConditionalIssues(record,value)??remainingAnnexIssues(record,value)??supplyAnnexTableIssues(record,value)??supplyDataProcessingIssues(record,value)??supplyCheckboxIssues(record,value));
  if(issue)throw new Error(issue);
  const a=annexStart(content,"I"),b=annexStart(content,"II");
  let annex=content.slice(a,b);
  const sector=topLevelParagraphs(annex).filter(item=>newFields[0]!.pattern.test(visible(item.xml).trim())&&/_{3,}/.test(visible(item.xml)));
  if(sector.length!==1)throw new Error("No se localiza el epígrafe 1.D del Anexo I.");
  const field=sector[0]!;
  annex=annex.slice(0,field.start)+materialize(field.xml,visible(field.xml),isNotApplicable(value.sectoralRegime)?"No se establece régimen jurídico sectorial específico por razón del objeto, sin perjuicio de las normas generales aplicables.":value.sectoralRegime!)+annex.slice(field.end);
  const variants=supplyVariantLines(value);
  annex=completeConditionalParagraph(annex,/^Posibilidad de variantes/i,/^En caso afirmativo, indicar/i,variants.length?variants.join("; ")+". Las variantes autorizadas deberán recogerse también en el anuncio de licitación (art. 142 LCSP).":"No procede; no se admiten variantes.");
  const exactBlank=(pattern:RegExp,detail:string)=>{
    const entries=topLevelParagraphs(annex).filter(item=>pattern.test(visible(item.xml).trim())&&/_{3,}/.test(visible(item.xml)));
    if(entries.length!==1)throw new Error("El modelo ha cambiado: no se localiza el campo condicional "+pattern.source);
    const item=entries[0]!;annex=annex.slice(0,item.start)+materialize(item.xml,visible(item.xml),detail)+annex.slice(item.end);
  };
  exactBlank(newFields[1]!.pattern,value.conformityDays+" días naturales desde la entrega efectiva.");
  if(!isYes(value.integrativeOffer))exactBlank(/^En caso afirmativo, combinación o combinaciones de lotes/i,"No procede; no se admiten ofertas integradoras.");
  if(!isYes(value.priceVariation))exactBlank(/^Supuestos y reglas para su determinación/i,"No procede; no se establece variación por objetivos.");
  if(!isYes(value.protectedEmployment)){
    exactBlank(/^Porcentaje reservado:/i,"0");
    exactBlank(/^Mecanismos de control:/i,"No procede");
  }
  if(!isYes(value.directSubcontractPayments)){
    annex=completeConditionalParagraph(annex,/^Se prevén pagos directos a subcontratistas/i,/^a\) Régimen de abono del precio/i,"No procede");
    annex=completeConditionalParagraph(annex,/^Se prevén pagos directos a subcontratistas/i,/^b\) Periodicidad del pago/i,"No procede");
    annex=completeConditionalParagraph(annex,/^Se prevén pagos directos a subcontratistas/i,/^c\) Registro para presentación de facturas/i,"No procede");
  }
  if(record?.fields["processing.processingType"]?.value==="ORDINARIA")exactBlank(/^Urgente, según Resolución de fecha/i,"No procede; tramitación ordinaria.");
  if(record?.fields["administrative.reservedContractDa4"]?.value===false)exactBlank(/^Uno o varios lotes\. En este caso, indicar lotes reservados/i,"No procede; contrato no reservado.");
  if(record&&isNotApplicable(record.fields["economic.priceRevisionRegime"]?.value)){
    const formulas=topLevelParagraphs(annex).filter(item=>/^Fórmula:/i.test(visible(item.xml).trim())&&/_{3,}/.test(visible(item.xml)));
    if(formulas.length!==2)throw new Error("No se localizan ambas fórmulas condicionales de revisión del modelo oficial.");
    for(const item of formulas.reverse())annex=annex.slice(0,item.start)+materialize(item.xml,visible(item.xml),"No procede; no se prevé revisión de precios.")+annex.slice(item.end);
  }
  content=content.slice(0,a)+annex+content.slice(b);
  if(variants.length){
    const fixed="Cada persona licitadora no podrá presentar más de una proposición, ni";
    const revised="Cada persona licitadora no podrá presentar más de una proposición, sin perjuicio de las variantes autorizadas por el apartado 5 del Anexo I, de conformidad con los artículos 139.3 y 142 LCSP. Tampoco podrá";
    const paragraphs=topLevelParagraphs(content.slice(0,a)).filter(item=>visible(item.xml).includes(fixed));
    if(paragraphs.length!==1)throw new Error("No se localiza la cláusula de proposición única para armonizarla con las variantes.");
    const p=paragraphs[0]!;
    if(!p.xml.includes(fixed))throw new Error("La cláusula de proposición única ha cambiado de estructura; revise el modelo.");
    content=content.slice(0,p.start)+p.xml.replace(fixed,revised)+content.slice(p.end);
  }
  return content;
}
function replaceParagraph(section:string, pattern:RegExp, change:(xml:string)=>string):string {
  const match=topLevelParagraphs(section).find(item=>pattern.test(visible(item.xml).trim()));
  return match ? section.slice(0,match.start)+change(match.xml)+section.slice(match.end) : section;
}

function appendText(xml:string, value:string):string {
  return xml.replace(/<\/text:p>$/, () => ` ${xmlEscape(value)}</text:p>`);
}

const odtTablePattern = /<table:table\s[^>]*>[\s\S]*?<\/table:table>/g;
const odtRowPattern = /<table:table-row\b[^>]*>[\s\S]*?<\/table:table-row>/g;
const odtCellPattern = /<table:table-cell\b[^>]*>[\s\S]*?<\/table:table-cell>/g;

function rewriteCells(row: string, values: readonly string[]): string {
  let index = 0;
  const changed = row.replace(odtCellPattern, cell => {
    const value = values[index++];
    if (value === undefined) throw new Error("La tabla del modelo no tiene el número de columnas esperado.");
    const paragraph = /<text:p\b([^>]*?)(?:\s*\/>|>[\s\S]*?<\/text:p>)/.exec(cell);
    if (!paragraph) throw new Error("La tabla oficial no contiene un párrafo editable en una de sus celdas.");
    const target = paragraph.index;
    return cell.slice(0,target) + `<text:p${paragraph[1]}>${xmlEscape(value)}</text:p>` + cell.slice(target+paragraph[0].length);
  });
  if (index !== values.length) throw new Error("La tabla del modelo no tiene el número de columnas esperado.");
  return changed;
}

function completeOfficialArticleTable(section: string, title: RegExp, header: readonly string[], rows: readonly (readonly string[])[]): string {
  let hits = 0;
  const output = section.replace(odtTablePattern, table => {
    const items = [...table.matchAll(odtRowPattern)];
    const heading = items.find(row => title.test(visible(row[0])));
    if (!heading) return table;
    hits++;
    const blank = items.find(row => row.index!>heading.index! && !visible(row[0]).trim() && [...row[0].matchAll(odtCellPattern)].length===4);
    if (!blank) throw new Error("La tabla del modelo oficial no tiene una fila de artículos utilizable.");
    const expanded=(row:string)=>{
      if(header.length!==5)return row;
      const cells=[...row.matchAll(odtCellPattern)];
      if(cells.length!==4)throw new Error("La tabla de oferta unitaria del modelo no tiene cuatro celdas de origen.");
      // Clone the penultimate, inner-border cell before the last cell.
      const last=cells[3]!, inner=cells[2]!;
      return row.slice(0,last.index)+inner[0]+row.slice(last.index);
    };
    const withRows = table.slice(0,blank.index) + rows.map(row=>rewriteCells(expanded(blank[0]),row)).join("") + table.slice(blank.index!+blank[0].length);
    const changed=withRows.slice(0,heading.index) + rewriteCells(expanded(heading[0]),header) + withRows.slice(heading.index!+heading[0].length);
    // Initial structure only; exact measured widths are applied after the
    // immutable source style-fingerprint check, just as for annualities.
    return header.length===5?changed.replace('table:number-columns-repeated="3"','table:number-columns-repeated="4"'):changed;
  });
  if (hits!==1) throw new Error("No se localiza una única tabla de artículos en el anexo del PCAP.");
  return output;
}

interface SupplyPcapRow { ref: string; label: string; count: number; unit: string; lot: string; net: number; rate: number; }
function quantityLabel(row:SupplyPcapRow):string {
  const plurals:Readonly<Record<string,string>>={caja:"cajas",bolsa:"bolsas",unidad:"unidades",envase:"envases",rollo:"rollos",paquete:"paquetes",pack:"packs",juego:"juegos",par:"pares",licencia:"licencias",botella:"botellas",sobre:"sobres",kit:"kits",lata:"latas",pieza:"piezas",tubo:"tubos"};
  const unit=row.unit.trim();
  const display=row.count===1 ? unit : plurals[unit.toLocaleLowerCase("es-ES")]??unit;
  return `${new Intl.NumberFormat("es-ES",{useGrouping:"always"}).format(row.count)} ${display}`;
}
function articleRows(value: unknown): readonly SupplyPcapRow[] {
  if (!Array.isArray(value)) return [];
  return value.map((r,index)=>{
    const quantity = r?.quantity??r?.cantidad;
    const price = r?.unitPriceCents??r?.precioUnitarioCentimos;
    const ref=String(r?.reference??r?.referencia??index+1).trim();
    const label=normalizeSupplyDocumentaryText(String(r?.description??r?.denominacion??r?.concept??"").trim());
    if(!ref||!label||!Number.isSafeInteger(quantity)||quantity<=0||!Number.isSafeInteger(price)||price<0||!Number.isSafeInteger(quantity*price)){
      throw new Error("Catálogo del PCAP: revise referencia, descripción, unidades y precio de la fila "+(index+1)+".");
    }
    return {ref,label,count:quantity,unit:String(r?.unit??r?.unidad??"ud."),lot:String(r?.lot??r?.lote??"").trim(),net:quantity*price,rate:price};
  });
}

function completeDocumentDetails(content:string, record:UniversalEvidenceRecord, identity:SupplyAsaAnnexIIdentity):string {
  const value=(key:string) => {
    const field=record.fields[key];
    return field?.status==="HUMAN_VALIDATED" && field.humanValidated ? field.value : undefined;
  };
  const formatted=(cents:number) => new Intl.NumberFormat("es-ES",{style:"currency",currency:"EUR",useGrouping:"always"}).format(cents/100);
  const a=annexStart(content,"I"), b=annexStart(content,"II");
  let cover=content.slice(0,a);
  for(const [pattern,label] of [[/^Expediente:\s*$/i,identity.caseId],[/^T[ií]tulo:\s*$/i,identity.title],[/^Localidad de entrega:\s*$/i,identity.locality],[/^Código CPV:/i,identity.cpv]] as const) {
    if(label) cover=replaceParagraph(cover,pattern,xml=>appendText(xml,label));
  }
  let annex=content.slice(a,b);
  const residual=value("administrative.pcapAnnexIResidualDecisions") as SupplyAsaAnnexIResidualDecisionValues|undefined;
  const european=value("economic.fundingSource")==="EU_FUNDS";
  if(residual) {
    for(const field of supplyAsaFundingFormDecisions) {
      if(!european||!residual[field.id]||field.evidenceOnly)continue;
      const scope=field.id==="euFundName"?[
        isEuManagementMode(residual.euManagementMode)&&residual.euManagementMode!=="UNKNOWN"?"Gestión: "+EU_MANAGEMENT_LABELS[residual.euManagementMode]:undefined,
        hasSpecificFundingReference(residual.euOperationReference)?"Referencia de financiación: "+residual.euOperationReference:undefined
      ].filter(Boolean):[];
      const val=residual[field.id]!+(scope.length?" · "+scope.join("; "):"");
      annex=replaceParagraph(annex,field.pattern,xml=>materialize(xml,visible(xml),val));
    }
    const spendingMode=residual.spendingMode;
    if(spendingMode)annex=replaceParagraph(annex,/^Tramitación del gasto:/i,xml=>`${xml.slice(0,xml.indexOf(">")+1)}Tramitación del gasto: ${xmlEscape(spendingMode.toLocaleLowerCase("es-ES"))}.</text:p>`);
    annex=annex.replace(/<table:table-row\b[^>]*>[\s\S]*?<\/table:table-row>/g,xml=>{
      const field=supplyAsaPaymentFormDecisions.slice(0,3).find(entry=>entry.pattern.test(visible(xml).trim()));
      const code=field&&residual[field.id];
      return code ? xml.replace(/(<table:table-cell\b[^>]*>)(?:(?!<table:table-cell\b)[\s\S])*?<\/table:table-cell>(\s*<\/table:table-row>)$/,(_all,open,end)=>`${open}<text:p>${xmlEscape(code.toUpperCase())}</text:p></table:table-cell>${end}`) : xml;
    });
  }
  const costs=value("economic.pblCostBreakdown");
  if(Array.isArray(costs) && costs.length && costs.every(row=>typeof row?.concept==="string"&&Number.isSafeInteger(row?.amountExVatCents))) {
    annex=replaceParagraph(annex,/^Importe desglosado:/i,xml=>appendText(xml,costs.map(row=>`${row.concept} (${formatted(row.amountExVatCents)})`).join(", ")+"."));
    const costHeading=annex.search(/Importe desglosado:/i);
    const annualitiesHeading=annex.indexOf("Anualidades",costHeading);
    if(costHeading>=0 && annualitiesHeading>costHeading){
      const costSection=annex.slice(costHeading,annualitiesHeading).replace(/<text:p\b[^>]*>[\s\S]*?<\/text:p>/g, paragraph=>
        /^-\s*_+$/.test(visible(paragraph).trim()) ? "" : paragraph);
      annex=annex.slice(0,costHeading)+costSection+annex.slice(annualitiesHeading);
    }
  }
  const calculation=/^Método de cálculo:/i;
  const detailed=value("economic.estimatedValueCalculationMethod");
  if(typeof detailed==="string" && /Fuente o método de valoración declarado:/i.test(detailed)) {
    const labels=[["economic.initialEstimatedValueBaseCents","periodo inicial"],["economic.extensionAmountExVatCents","prórrogas"],["economic.modificationAmountExVatCents","modificaciones previstas"],["economic.optionsAmountExVatCents","opciones"],["economic.otherEstimatedValueComponentsCents","otros conceptos"]] as const;
    const amounts=labels.map(([key,label])=>({label,amount:value(key)}));
    if(amounts.every(item=>typeof item.amount==="number"&&Number.isSafeInteger(item.amount))) {
      annex=replaceParagraph(annex,calculation,xml=>`${xml.slice(0,xml.indexOf(">")+1)}Método de cálculo: ${xmlEscape(amounts.map(item=>`${item.label} (${formatted(item.amount as number)})`).join(", "))}, IVA excluido. El estudio económico figura en la memoria justificativa.</text:p>`);
    }
  }
  const criteria=value("criteria.awardCriteria");
  if(Array.isArray(criteria) && criteria.length && criteria.every(row=>typeof row?.formulaOrMethod==="string"&&row.formulaOrMethod.trim())) {
    const paragraphs=topLevelParagraphs(annex);
    const heading=paragraphs.find(item=>/^7\.A\.\s*CRITERIOS DE ADJUDICACIÓN/iu.test(visible(item.xml).trim()));
    const next=heading && paragraphs.filter(item=>item.start>=heading.end).slice(0,4);
    const p=next?.find(item=>/^1\.\s*Proposición económica\.\s*$/i.test(visible(item.xml).trim()));
    if(!p)throw new Error("No se localiza el epígrafe 7.A del Anexo I para incorporar las fórmulas validadas.");
    const opening=p.xml.slice(0,p.xml.indexOf(">")+1);
    const details=criteria.map(row=>`${opening}${xmlEscape(normalizeSupplyDocumentaryText(`${row.nombre} (${row.ponderacion} puntos). ${row.formulaOrMethod}`))}</text:p>`).join("");
    const abnormalityHeading=paragraphs.find(item=>item.start>=p.end&&/^7\.B\.\s*PARÁMETROS OBJETIVOS/iu.test(visible(item.xml).trim()));
    const end=abnormalityHeading?.start??p.end;
    let remaining=annex.slice(p.end,end);
    const placeholders=paragraphs.filter(item=>item.start>=p.end&&item.end<=end&&/^[23]\.\s*_{3,}$/.test(visible(item.xml).trim()));
    for (const placeholder of placeholders.reverse()) {
      remaining=remaining.slice(0,placeholder.start-p.end)+remaining.slice(placeholder.end-p.end);
    }
    annex=annex.slice(0,p.start)+details+remaining+annex.slice(end);
  }
  const abnormality=supplyAbnormality(record);
  if(typeof abnormality==="string"&&abnormality.trim()){
    annex=replaceParagraph(annex,/^7\.B\.\s*PARÁMETROS OBJETIVOS/iu,xml=>{
      const text=xmlEscape(normalizeSupplyDocumentaryText(abnormality));
      return xml.replace(/_{3,}(?![\s\S]*_{3,})/,()=>text);
    });
  }
  const rows=articleRows(value("economic.unitPrices"));
  const divided=value("lots.divisionIntoLots")===true;
  const needs=value("economic.needsBasedContractDa33")===true;
  const countingLabel=needs?"Cantidad estimada":"Cantidad firme";
  const unitary=hasSupplyUnitPriceRegime(record);
  const binding=unitary&&isYes(residual?.unitRateCapBinding);
  const offerQuantityLabel=needs?"Cantidad total estimada (periodo inicial)":"Cantidad total firme (periodo inicial)";
  const offerRateLabel=binding?"Tope unitario sin IVA (€)":"Precio unitario de referencia sin IVA (€)";
  const capPolicy=binding
    ? "Los topes unitarios del Anexo V son límites máximos vinculantes de cada referencia. La superación de cualquiera de ellos se examinará como incumplimiento del pliego, aunque la suma de la oferta sea inferior al presupuesto."
    : "Los importes unitarios de referencia del Anexo V sirven para estimar el presupuesto; no son topes máximos vinculantes por artículo. Se mantiene el límite presupuestario correspondiente y las demás condiciones de admisibilidad.";
  const money=(cents:number)=>new Intl.NumberFormat("es-ES",{minimumFractionDigits:2,maximumFractionDigits:2,useGrouping:"always"}).format(cents/100);
  if(rows.length){
    const net = rows.reduce((total,row)=>total+row.net,0);
    const vat = value("economic.initialVatAmountCents");
    const declared = value("economic.initialPblVatIncludedCents");
    if (new Set(rows.map(r=>r.ref)).size!==rows.length) throw new Error("Catálogo del PCAP: las referencias de los artículos deben ser únicas.");
    if (!Number.isSafeInteger(net) || net<=0 || typeof vat!=="number" || !Number.isSafeInteger(vat) || vat<0 || declared!==net+vat) {
      throw new Error("Catálogo del PCAP: el importe por artículos y el IVA deben coincidir con el presupuesto validado.");
    }
    if(divided && rows.some(r=>!r.lot||/^lote único$/i.test(r.lot))) throw new Error("Asigne cada artículo a su lote antes de materializar el PCAP.");
    let accumulated=0,allocated=0;
    annex=completeOfficialArticleTable(annex,/Denominación del artículo/i,
      ["Lote","Referencia y artículo",countingLabel,"Importe (€ IVA incluido)"],
      rows.map(row=>{
        accumulated+=row.net;
        const nextAssigned=Math.round(accumulated*vat/net);
        const rowGross=row.net+nextAssigned-allocated;
        allocated=nextAssigned;
        return [divided?row.lot:"Único",`${row.ref} · ${row.label}`,quantityLabel(row),formatted(rowGross)];
      }));
  }
  if(unitary&&rows.length){
    const moneyParagraph=(xml:string,text:string)=>xml+xml.slice(0,xml.indexOf(">")+1)+xmlEscape(text)+"</text:p>";
    const anchor=topLevelParagraphs(annex).filter(p=>/^Sistema de determinación del precio/iu.test(visible(p.xml).trim()));
    if(anchor.length!==1)throw new Error("No se localiza el único sistema de precio del Anexo I para trasladar los topes unitarios.");
    annex=replaceParagraph(annex,/^Sistema de determinación del precio/iu,xml=>moneyParagraph(xml,"Política de precios unitarios. "+capPolicy+" La comparación económica se efectuará sobre todas las cantidades del periodo inicial indicadas en el Anexo V."));
  }
  if(residual){
    // Materialize only locally scoped authority paragraphs in the two pinned models.
    const scope=(from:RegExp,to:RegExp,fn:(x:string)=>string)=>{
      const pars=topLevelParagraphs(annex),start=pars.find(p=>from.test(visible(p.xml).trim())),end=pars.find(p=>p.start>(start?.start??-1)&&to.test(visible(p.xml).trim()));
      if(!start||!end)throw new Error("No se localiza el intervalo del Anexo I: "+from.source);
      annex=annex.slice(0,start.start)+fn(annex.slice(start.start,end.start))+annex.slice(end.start);
    };
    const replaceBlank=(xml:string,pattern:RegExp,detail:string,expected=1,remove=false)=>{
      const matches=topLevelParagraphs(xml).filter(p=>pattern.test(visible(p.xml).trim())&&/(?:_{3,}|:\s*$)/.test(visible(p.xml)));
      if(matches.length!==expected)throw new Error("Modelo oficial: localizador residual "+pattern.source+" ("+matches.length+"/"+expected+")");
      for(const p of matches.reverse())xml=xml.slice(0,p.start)+(remove?"":materialize(p.xml,visible(p.xml),detail))+xml.slice(p.end);
      return xml;
    };
    scope(/^1\.A\.\s*INFORMACIÓN/i,/^1\.B\./i,x=>{
      const list=value("lots.lots");
      const extra=Array.isArray(list)&&value("lots.divisionIntoLots")===true?list.slice(2).map((r:any,i:number)=>{const label=String(r.description??r.name?.value??r.name??"").trim();if(!label)throw new Error("Falta descripción del lote "+(i+3));return "LOTE "+(i+3)+". "+label;}):[];
      const blanks=topLevelParagraphs(x).filter(p=>/^_{3,}$/.test(visible(p.xml).trim()));
      if(blanks.length!==2)throw new Error("No se localizan los dos renglones adicionales de lotes.");
      for(const [index,p] of [...blanks.entries()].reverse()){
        const opening=p.xml.slice(0,p.xml.indexOf(">")+1);
        x=x.slice(0,p.start)+(index===0?extra.map(t=>opening+xmlEscape(t)+"</text:p>").join(""):"")+x.slice(p.end);
      }
      const noLimit=isNotApplicable(residual.lotAllocationRule);
      x=replaceBlank(x,/^-\s*_{3,}$/u,residual.lotAllocationRule!,1,noLimit);
      if(noLimit)x=replaceParagraph(x,/^- Criterio de preferencia indicado/i,p=>p.slice(0,p.indexOf(">")+1)+"No procede; no se limita el número de lotes adjudicables.</text:p>");
      else x=replaceParagraph(x,/^- Criterio de preferencia indicado/i,()=> "");
      return x;
    });
    scope(/^7\.C\./i,/^8\.\s*CONDICIONES/i,x=>{
      x=replaceBlank(x,/^3\.\s*_{3,}$/u,supplyTieBreak(record));
      return replaceBlank(x,/^4\.\s*_{3,}$/u,"",1,true);
    });
    scope(/^8\.A\./i,/^8\.B\./i,x=>replaceBlank(x,/^Otras:/i,residual.otherExecutionConditions!));
    scope(/^8\.B\./i,/^9\.\s*SUBCONTRATACIÓN/i,x=>{
      const rows=topLevelParagraphs(x).filter(p=>/^-\s*_{3,}$/u.test(visible(p.xml).trim()));
      if(rows.length!==4)throw new Error("No se localizan las cuatro líneas de calificación de condiciones.");
      for(const [i,p] of [...rows.entries()].reverse())x=x.slice(0,p.start)+(i===0||i===2?materialize(p.xml,visible(p.xml),i===0?residual.essentialConditions!:residual.seriousConditions!):"")+x.slice(p.end);
      return x;
    });
    scope(/^9\.\s*SUBCONTRATACIÓN/i,/^10\.\s*PENALIDADES/i,x=>{
      const pct=Number(residual.subcontractInfringementPenalty!.replace(",","."));
      x=replaceBlank(x,/^Penalidad del/i,pct?String(pct).replace(".",","):"0");
      return x;
    });
    const checkbox=(pattern:RegExp,checked:boolean,index=0)=>{
      const p=topLevelParagraphs(annex).filter(p=>pattern.test(visible(p.xml).trim()))[index];
      const id=p?.xml.match(/draw:control="([^"]+)"/)?.[1];
      if(!id)throw new Error("No se localiza control del Anexo I: "+pattern.source);
      const token=new RegExp('<form:checkbox\\b[^>]*\\bxml:id="'+id+'"[^>]*>');
      // Formularios residen en content.xml antes del cuerpo; el identificador procede del rótulo.
      const m=cover.match(token);if(!m)throw new Error("No se localiza el estado del control "+id);
      cover=cover.replace(token,t=>t.replace(/\sform:current-state="[^"]*"/g,"").replace(/>$/, ' form:current-state="'+(checked?"checked":"unchecked")+'">'));
    };
    const lotCount=Array.isArray(value("lots.lots"))?(value("lots.lots") as unknown[]).length:0;
    const hasLimit=(v:string)=>value("lots.divisionIntoLots")===true&&/^\d+$/.test(v)&&Number(v)<lotCount;
    checkbox(/^No existe limitación/i,!hasLimit(residual.maxOfferableLots!),0);
    checkbox(/^Número máximo de lotes para los que/i,hasLimit(residual.maxOfferableLots!));
    checkbox(/^No existe limitación/i,!hasLimit(residual.maxAwardableLots!),1);
    checkbox(/^Número máximo de lotes que pueden adjudicarse/i,hasLimit(residual.maxAwardableLots!));
    checkbox(/^Penalidad del/i,Number(residual.subcontractInfringementPenalty!.replace(",","."))>0);
    checkbox(/^Resolución del contrato, siempre que suponga/i,isYes(residual.subcontractInfringementResolution));
    scope(/^10\.\s*PENALIDADES/i,/^11\.\s*RÉGIMEN/i,x=>{
      for(const [p,key] of [[/^a\) Incumplimientos leves/i,"defectiveMinor"],[/^b\) Incumplimientos graves/i,"defectiveSerious"]] as const)x=replaceBlank(x,p,residual[key]!);
      if(european){x=replaceBlank(x,/^2\.\s*_{3,}$/u,isNotApplicable(residual.defectiveVerySerious)?"No se establecen otras infracciones muy graves.":residual.defectiveVerySerious!);}
      else x=replaceBlank(x,/^c\) Incumplimientos muy graves/i,residual.defectiveVerySerious!);
      return x;
    });
    scope(/^11\.\s*RÉGIMEN/i,/^12\.\s*OTRAS/i,x=>{
      for(const [p,key] of [[/^Operaciones preparatorias susceptibles/i,"advanceOperations"],[/^Exigencia, en su caso, de un programa/i,"advanceProgramme"],[/^Criterios y forma de valoración/i,"advanceValuation"],[/^Plan de amortización/i,"advanceAmortization"]] as const)x=replaceBlank(x,p,residual[key]!);
      return x;
    });
    if(!isYes(residual.personalDataTreatment)){
      for(const [p,label] of [[/^El tratamiento consistirá en:/i,"Descripción del encargo"],[/^Especificar de acuerdo con el artículo 28.3/i,"Naturaleza, finalidad y objeto del tratamiento"],[/^Estas operaciones de tratamiento/i,"Identidad de la persona responsable y actividad"],[/^y han sido encomendadas a su vez/i,"Persona encargada y acto jurídico"],[/^Las previstas en los artículos 105 a 114/i,"Medidas para tratamientos no automatizados"]] as const)
        annex=replaceParagraph(annex,p,x=>x.slice(0,x.indexOf(">")+1)+xmlEscape(label+": no procede al no existir encargo de tratamiento.")+"</text:p>");
    }
  }
  content=cover+annex+content.slice(b);
  const offer=annexStart(content,"V"), next=annexStart(content,"VI");
  let section=content.slice(offer,next);
  section=replaceParagraph(section,/^T[IÍ]TULO:\s*_{3,}/i,xml=>materialize(xml,visible(xml),identity.title));
  if(!divided) section=replaceParagraph(section,/^LOTE.*_{3,}\s*$/i,xml=>materialize(xml,visible(xml),"No procede (lote único)"));
  if(divided) section=replaceParagraph(section,/^Cada persona licitadora solamente podr[aá] presentar una proposici[oó]n econ[oó]mica,/i,xml=>{
    const open=xml.slice(0,xml.indexOf(">")+1);
    return `${open}Cada persona licitadora solo podrá presentar una oferta económica por cada lote al que licite. No se admitirá una oferta que supere el presupuesto de licitación del lote correspondiente.</text:p>`;
  });
  if(residual&&isYes(residual.allowVariants)){
    const offerParagraph=topLevelParagraphs(section).filter(item=>/^Cada persona licitadora (?:solamente podrá presentar|solo podrá presentar)/i.test(visible(item.xml).trim()));
    if(offerParagraph.length!==1)throw new Error("No se localiza la regla de proposición económica del Anexo V para las variantes.");
    const p=offerParagraph[0]!;
    const start=p.xml.slice(0,p.xml.indexOf(">")+1);
    const lines=[
      "Una proposición económica por licitador"+(divided?" y por lote al que licite":"")+", sin perjuicio de que incluya las variantes expresamente autorizadas por el apartado 5 del Anexo I. Cada alternativa se documentará en ficha separada y se sujetará a los mismos criterios de adjudicación y límites presupuestarios que la oferta base.",
      "Identificación de la ficha (oferta base o variante autorizada): _______________________.",
      "Si es variante, referencia y elementos afectados: _______________________.",
      "Adjunte documentación que acredite los mínimos, modalidades y características exigidos en el apartado 5 del Anexo I."
    ].map(line=>start+xmlEscape(line)+"</text:p>").join("");
    section=section.slice(0,p.start)+lines+section.slice(p.end);
  }
  if(String(residual?.goodsAsPayment??"").trim().toLowerCase()==="no"){
    section=replaceParagraph(section,/^Valoración de los bienes entregados por la Administración/i,
      xml=>materialize(xml,visible(xml),"No procede"));
  }
  if(rows.length){
    const headers=unitary?["Referencia y artículo",offerQuantityLabel,offerRateLabel,"Precio unitario ofertado sin IVA (€)","Importe ofertado sin IVA (€)"]:
      ["Lote","Referencia y artículo",countingLabel,"Importe por artículo (no se solicita)"];
    section=completeOfficialArticleTable(section,/Denominaci[oó]n(?: del)? art[íi]culo/i,headers,
      rows.map(row=>unitary?[`${divided?row.lot+" · ":""}${row.ref} · ${row.label}`,quantityLabel(row),money(row.rate),"________","________"]:
        [divided?row.lot:"Único",`${row.ref} · ${row.label}`,quantityLabel(row),"No procede"]));
  }
  section=replaceParagraph(section,/^Se compromete,? a ejecutar el contrato/i,xml=>{
    const footnotes=[...xml.matchAll(/<text:note\s[^>]*>[\s\S]*?<\/text:note>/g)].map(note=>note[0]).join("");
    const description=unitary
      ?" El importe de cada línea resulta de multiplicar la cantidad de licitación del periodo inicial completo por el precio unitario ofertado. No modifique las cantidades indicadas por la Administración ni las divida por anualidades o remesas. Sume todos los importes de las referencias"+(divided?" del lote al que licita":"")+" para obtener el importe económico de comparación, sin IVA."
      :" La oferta se formula por el importe global del suministro o, si hay lotes, del lote al que se presenta.";
    const open=xml.slice(0,xml.indexOf(">")+1);
    const totals=new Map<string,number>();
    if(unitary)for(const row of rows){const key=divided?row.lot:"";totals.set(key,(totals.get(key)??0)+row.net);}
    const budgetLines=unitary?[...totals].map(([lot,amount])=>`Límite presupuestario del periodo inicial sin IVA${lot?" ("+lot+")":""}: ${money(amount)} €.`):[];
    const lines=unitary?[...budgetLines,capPolicy,...(needs?["Las cantidades indicadas constituyen estimaciones para comparar todas las ofertas. No son un compromiso de consumo; el abono corresponde a las unidades efectivamente solicitadas y recibidas de conformidad, a los precios adjudicados, dentro del presupuesto máximo. El importe de comparación de una oferta no sustituye ese presupuesto máximo."]:[]),"La comprobación de las cantidades, de los límites económicos y, cuando proceda, la presunción de anormalidad del apartado 7.B del Anexo I son controles distintos. Cualquier incidencia se valorará conforme a la LCSP; no se modificará de oficio el contenido de la proposición."]:[];
    return `${open}La persona licitadora se compromete a realizar el suministro conforme al PCAP y al PPT.${xmlEscape(description)} Importe total ofertado sin IVA: _______________________ euros (_______ €)${footnotes}.</text:p>`+lines.map(line=>open+xmlEscape(line)+"</text:p>").join("");
  });
  if(Array.isArray(criteria)){
    for(const criterion of criteria){
      const label=typeof criterion?.nombre==="string"?normalizeSupplyDocumentaryText(criterion.nombre).trim():"";
      if(!label||!/^reducci[oó]n del plazo de entrega(?: por pedido)?$/iu.test(label)) continue;
      const method=String(criterion.formulaOrMethod??"");
      const unit=/(?:porcentaje|puntos porcentuales|%)/i.test(method)?" (%)":/d[ií]as h[aá]biles?/i.test(method)?" (días hábiles)":/d[ií]as naturales?/i.test(method)?" (días naturales)":" (unidad del Anexo I)";
      section=replaceParagraph(section,/^La persona licitadora se compromete a realizar el suministro/i,xml=>{
        const opening=xml.slice(0,xml.indexOf(">")+1);
        return xml+opening+xmlEscape(label+unit+"; indique 0 si no ofrece mejora:")+" _______.</text:p>";
      });
    }
  }
  return content.slice(0,offer)+section+content.slice(next);
}

function improveAnnualityWidth(content:string):string {
  const table=[...content.matchAll(/<table:table\s[^>]*>[\s\S]*?<\/table:table>/g)]
    .find(item=>/Año\s*Importe\s*Partida Presupuestaria/i.test(visible(item[0])));
  if(!table)return content;
  const cols=[...table[0].matchAll(/<table:table-column\b[^>]*table:style-name="([^"]+)"[^>]*\/>/g)];
  const year=cols[0]?.[1], amount=cols[1]?.[1];
  if(!year||!amount||year===amount)return content;
  const style=(name:string)=>[...content.matchAll(/<style:style\b[^>]*>[\s\S]*?<\/style:style>/g)].find(match=>match[0].includes(`style:name="${name}"`)&&match[0].includes('style:family="table-column"'));
  const yearStyle=style(year),amountStyle=style(amount);
  const oldYear=Number(/style:column-width="([\d.]+)cm"/.exec(yearStyle?.[0]??"")?.[1]);
  const oldAmount=Number(/style:column-width="([\d.]+)cm"/.exec(amountStyle?.[0]??"")?.[1]);
  const delta=2.2-oldYear;
  if(!yearStyle||!amountStyle||!(delta>0)||!(oldAmount-delta>=3))return content;
  const clones=[[yearStyle[0],year,"CIAnnualityYear",2.2],[amountStyle[0],amount,"CIAnnualityAmount",oldAmount-delta]] as const;
  const updated=clones.reduce((xml,[,old,name])=>xml.replace(`table:style-name="${old}"`,`table:style-name="${name}"`),table[0]);
  const scoped=content.slice(0,table.index)+updated+content.slice(table.index+table[0].length);
  return scoped.replace("</office:automatic-styles>",()=>clones.map(([xml,old,name,width])=>xml
    .replace(`style:name="${old}"`,`style:name="${name}"`)
    .replace(/style:column-width="[\d.]+cm"/,`style:column-width="${width.toFixed(3)}cm"`)
    .replace(/\sstyle:rel-column-width="[^"]+"/g,"")).join("")+"</office:automatic-styles>");
}

/** Widen the reference column and balance the four amount/count columns,
 * maintaining the original table's total 17 cm width. Clone styles rather
 * than altering any style shared by another official table. */
function improveUnitOfferWidth(content:string):string {
  const start=annexStart(content,"V"),end=annexStart(content,"VI");
  const section=content.slice(start,end);
  const hits=[...section.matchAll(odtTablePattern)].filter(table=>visible(table[0]).includes("Precio unitario ofertado sin IVA (€)"));
  if(!hits.length)return content;
  if(hits.length!==1)throw new Error("No se localiza una única tabla de oferta unitaria para ajustar la anchura.");
  const match=hits[0]!, t=match[0];
  const cols=[...t.matchAll(/<table:table-column\b[^>]*table:style-name="([^"]+)"[^>]*\/>/g)];
  const source=cols[0]?.[1];
  if(cols.length!==2||!source||!cols[0]![0].includes('table:number-columns-repeated="4"'))throw new Error("Estructura de columnas de oferta unitaria desconocida.");
  const style=[...content.matchAll(/<style:style\b[^>]*>[\s\S]*?<\/style:style>/g)].find(m=>m[0].includes(`style:name="${source}"`)&&m[0].includes('style:family="table-column"'));
  if(!style)throw new Error("No consta el estilo de columnas de la oferta unitaria.");
  const first=cols[0]!.index!,last=cols[1]!.index!+cols[1]![0].length;
  const widths=[5,3,3,3,2.998], names=widths.map((_,i)=>"CIOfferUnitCol"+(i+1));
  if(names.some(name=>content.includes(`style:name="${name}"`)))throw new Error("Estilo de oferta unitaria repetido.");
  const defined=widths.map((width,i)=>style[0].replace(`style:name="${source}"`,`style:name="${names[i]}"`).replace(/style:column-width="[\d.]+cm"/,`style:column-width="${width.toFixed(3)}cm"`).replace(/\sstyle:rel-column-width="[^"]+"/g,"")).join("");
  let table=t.slice(0,first)+names.map(name=>`<table:table-column table:style-name="${name}"/>`).join("")+t.slice(last);
  // The official Annex V sample used inherited Liberation Serif 12pt in
  // its four cells, unlike the dossier's Source Sans Pro 10.5pt. Use local
  // styles for our generated table (also keep long multi-page rows together).
  const pstyle=(name:string,align:string,bold:boolean)=>`<style:style style:name="${name}" style:family="paragraph" style:parent-style-name="Table_20_Contents"><style:paragraph-properties fo:margin-top="0cm" fo:margin-bottom="0cm" fo:text-align="${align}"/><style:text-properties style:font-name="Source Sans Pro2" fo:font-size="10.5pt" style:font-size-asian="10.5pt" style:font-size-complex="10.5pt" fo:font-weight="${bold?"bold":"normal"}" style:font-weight-asian="${bold?"bold":"normal"}" style:font-weight-complex="${bold?"bold":"normal"}" fo:color="#000000" fo:hyphenate="false"/></style:style>`;
  const paragraphStyles=[pstyle("CI_Offer_Header","start",true),pstyle("CI_Offer_Label","start",false),pstyle("CI_Offer_Quantity","center",false),pstyle("CI_Offer_Money","end",false)].join("");
  const rowStyle='<style:style style:name="CI_Offer_Row" style:family="table-row"><style:table-row-properties fo:keep-together="always"/></style:style>';
  let rowIndex=0;
  table=table.replace(odtRowPattern,row=>{
    const isHeader=rowIndex++===0;
    let column=0;
    const updated=row.replace(/<table:table-row\b[^>]*>/,tag=>tag.replace(/\s+table:style-name="[^"]+"/g,"").replace(/>$/,' table:style-name="CI_Offer_Row">'))
      .replace(odtCellPattern,cell=>{
        const name=isHeader?"CI_Offer_Header":column===0?"CI_Offer_Label":column===1?"CI_Offer_Quantity":"CI_Offer_Money";
        column++;
        return cell.replace(/<text:p\b[^>]*>/,tag=>tag.replace(/\s+text:style-name="[^"]+"/g,"").replace(/>$/,` text:style-name="${name}">`));
      });
    return isHeader?`<table:table-header-rows>${updated}</table:table-header-rows>`:updated;
  });
  const result=content.slice(0,start+match.index!)+table+content.slice(start+match.index!+t.length);
  return result.replace("</office:automatic-styles>",defined+paragraphStyles+rowStyle+"</office:automatic-styles>");
}

/** Audit only authority-controlled catalogue rows and the supply offer, not the bidder blanks. */
export function auditSupplyAsaMaterializedCatalogue(bytes: Uint8Array, record: UniversalEvidenceRecord): readonly string[] {
  const rows = articleRows(record.fields["economic.unitPrices"]?.value);
  if (!rows.length) return [];
  const file=readOdtZip(bytes).find(e=>e.name==="content.xml");
  if(!file) return ["PCAP: no puede auditarse el catálogo sin content.xml."];
  const xml=Buffer.from(file.bytes).toString("utf8");
  const annex=visible(xml.slice(annexStart(xml,"I"),annexStart(xml,"II")));
  const offerSection=xml.slice(annexStart(xml,"V"),annexStart(xml,"VI"));
  const offer=visible(offerSection);
  const issues:string[]=[];
  if(hasSupplyUnitPriceRegime(record)){
    const expectedBinding=isYes((record.fields["administrative.pcapAnnexIResidualDecisions"]?.value as SupplyAsaAnnexIResidualDecisionValues|undefined)?.unitRateCapBinding);
    const money=(cents:number)=>new Intl.NumberFormat("es-ES",{minimumFractionDigits:2,maximumFractionDigits:2,useGrouping:"always"}).format(cents/100);
    const tables=[...offerSection.matchAll(odtTablePattern)].filter(t=>visible(t[0]).includes("Precio unitario ofertado sin IVA (€)"));
    const heading=expectedBinding?"Tope unitario sin IVA (€)":"Precio unitario de referencia sin IVA (€)";
    if(tables.length!==1||!visible(tables[0]?.[0]??"").includes(heading)||!offer.includes("periodo inicial completo")||!offer.includes("Límite presupuestario del periodo inicial sin IVA")){
      issues.push("PCAP: Anexo V debe identificar inequívocamente las unidades completas, los topes o las referencias y el límite presupuestario.");
    } else {
      const rowCells=[...tables[0]![0].matchAll(odtRowPattern)].slice(1).map(r=>[...r[0].matchAll(odtCellPattern)].map(c=>visible(c[0]).trim()));
      const divided=record.fields["lots.divisionIntoLots"]?.value===true;
      if(rowCells.length!==rows.length)issues.push("PCAP: el Anexo V contiene un número incorrecto o duplicado de líneas de oferta.");
      rows.forEach((row,i)=>{
        const exact=[`${divided?row.lot+" · ":""}${row.ref} · ${row.label}`,quantityLabel(row),money(row.rate),"________","________"];
        if(JSON.stringify(rowCells[i])!==JSON.stringify(exact))issues.push("PCAP: el Anexo V no reproduce los datos de licitación y celdas del licitador de "+row.ref+".");
      });
      if(record.fields["economic.needsBasedContractDa33"]?.value===true&&!offer.includes("no sustituye ese presupuesto máximo"))issues.push("PCAP: el Anexo V debe separar importe de comparación y presupuesto máximo del suministro por necesidades.");
    }
  }
  for(const row of rows){
    if(!annex.includes(`${row.ref} · ${row.label}`)) issues.push(`PCAP: falta la referencia ${row.ref} en el Anexo I.`);
    if(!offer.includes(`${row.ref} · ${row.label}`)) issues.push(`PCAP: falta la referencia ${row.ref} en el Anexo V.`);
  }
  if(/T[IÍ]TULO:\s*_{3,}|proyecto cuyas obras|por la cantidad de por la cantidad de/i.test(offer)) {
    issues.push("PCAP: el Anexo V conserva el título sin completar o texto residual de otra prestación.");
  }
  if(record.fields["lots.divisionIntoLots"]?.value===true &&
      !offer.includes("por cada lote al que licite. No se admitirá una oferta que supere el presupuesto de licitación del lote correspondiente.")){
    issues.push("PCAP: el Anexo V debe indicar una oferta por cada lote y el límite presupuestario correspondiente.");
  }
  const bidderIdentity=topLevelParagraphs(xml.slice(annexStart(xml,"V"),annexStart(xml,"VI")))
    .find(p=>/^D\.\s*\/D/i.test(visible(p.xml).trim()));
  if(!bidderIdentity||!/_{3,}/.test(visible(bidderIdentity.xml))) issues.push("PCAP: el Anexo V no conserva el campo de identificación en blanco para la persona licitadora.");
  return issues;
}

/** Zero in the editor means no fixed amount, never elimination of compensation. */
export function supplyCompensationText(value:string){return /^0(?:[.,]0+)?$/u.test(value.trim())?"Sin cuantía específica en pliego; se compensarán los gastos procedentes aplicando el régimen supletorio de responsabilidad patrimonial y el procedimiento administrativo común, conforme al artículo 152.2 LCSP.":value;}
export function completeSupplyAsaAnnexIResidualFields(bytes:Uint8Array,value:unknown,identity:SupplyAsaAnnexIIdentity, europeanFunding?: boolean, paymentRegime?: string, record?:UniversalEvidenceRecord){
  assertSupplyAsaAnnexIResidualDecisions(value);let entries=readOdtZip(bytes);const style=computeOdtStyleFingerprint(entries);const contentEntry=entries.find(item=>item.name==="content.xml");if(!contentEntry)throw new Error("ODT inválido: falta content.xml.");let content=Buffer.from(contentEntry.bytes).toString("utf8");let cursor=annexStart(content,"I");
  for(const definition of SUPPLY_ASA_ANNEX_I_RESIDUAL_DECISIONS){const end=annexStart(content,"II");const section=content.slice(cursor,end);const found=topLevelParagraphs(section).find(item=>definition.pattern.test(visible(item.xml).trim())&&/(?:Sí\s*\/\s*No|_{3,}|:\s*$)/i.test(visible(item.xml).trim()));if(!found)throw new Error(`No se localiza de forma ordenada el campo residual ${definition.id}.`);const start=cursor+found.start;const next=materialize(found.xml,visible(found.xml).trim(),["withdrawalCompensation","desistanceCompensation"].includes(definition.id)?supplyCompensationText(value[definition.id]!):value[definition.id]!);content=content.slice(0,start)+next+content.slice(start+found.xml.length);cursor=start+next.length;}
  for(const choice of additionalChoices){
    const start=annexStart(content,"I"),end=annexStart(content,"II");
    const paragraphs=topLevelParagraphs(content.slice(start,end)).filter(item=>{
      const label=visible(item.xml).trim();
      return choice.pattern.test(label)&&/Sí\s*\/\s*No/i.test(label);
    });
    for(const paragraph of paragraphs.reverse()){
      const position=start+paragraph.start;
      const next=materialize(paragraph.xml,visible(paragraph.xml).trim(),value[choice.id]!);
      content=content.slice(0,position)+next+content.slice(position+paragraph.xml.length);
    }
  }
  content=transferAgentConditionalFields(content,value,record);
  if(europeanFunding!==undefined){
    const start=annexStart(content,"I"),end=annexStart(content,"II");
    const paragraph=topLevelParagraphs(content.slice(start,end)).find(item=>/^Financiación con Fondos Europeos\s*:\s*Sí\s*\/\s*No/i.test(visible(item.xml).trim()));
    if(paragraph){
      const position=start+paragraph.start;
      const next=materialize(paragraph.xml,visible(paragraph.xml).trim(),europeanFunding?"Sí":"No");
      content=content.slice(0,position)+next+content.slice(position+paragraph.xml.length);
    }
  }
  if (paymentRegime !== undefined) {
    const start = annexStart(content, "I"), end = annexStart(content, "II");
    content = content.slice(0, start) + completePayment(content.slice(start, end), paymentRegime) + content.slice(end);
  }
  content=completeAuthorityHeader(content,identity);content=completeRepeatedAuthorityIdentity(content,identity);if(record){content=completeDocumentDetails(content,record,identity);const a=annexStart(content,"I"),b=annexStart(content,"II");content=content.slice(0,a)+completeSupplyAnnexTables(completeSupplyDataProcessing(content.slice(a,b),record,value),record,value)+content.slice(b);content=completeSupplyCheckboxes(content,record,value);}entries=replaceContent(entries,content);if(computeOdtStyleFingerprint(entries)!==style)throw new Error("La cumplimentación residual alteró la huella de estilos.");if(record)entries=replaceContent(entries,improveUnitOfferWidth(improveAnnualityWidth(content)));const completed=writeOdtZip(entries);const audit=auditJdaSupplyAsaRenderedOdt(completed, true);return{bytes:completed,sha256:createHash("sha256").update(completed).digest("hex"),auditReady:audit.ready,blockers:audit.blockers};
}
