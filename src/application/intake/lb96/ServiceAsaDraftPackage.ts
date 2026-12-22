import { hasGuidedNoPlannedModification, readServiceGuidedStability } from "./ServiceAsaGuidedStability";
import { serviceDa48Accreditation, serviceDa48Declaration, serviceTenderNoticeDraft } from "./ServiceAsaTenderPublicationDraft";
import { checkServiceDa48Scope, DA48_ORGANISATIONS, isGenericPenalty, readServiceTenderDecisions, serviceVariantLines } from "./ServiceAsaTenderDecisions";
import { readServicePcapCompletion } from "./ServiceAsaPcapCompletion";
import { readServiceGuidedPcap } from "./ServiceAsaGuidedPcap";
import { readGuidedPayment, readGuidedQuality, sameGuidedQuality } from "./ServiceAsaGuidedReview";
import { parseServiceAsaEditorialField, type ServiceAsaEditorialField } from "./ServiceAsaEditorialFields";
import { assertGuidedComparisonUnits, readServiceGuidedPrice } from "./ServiceAsaGuidedPrice";
import { createHash } from "node:crypto";
import { readOdtZip, writeOdtZip, type OdtZipEntry } from "../lb23/OdtPackageCodec";
import { computeOdtStyleFingerprint } from "../lb23/UniversalOdtProductionRenderer";
import { narrativeUsesRetiredExecutionLocation } from "../lb52/ExecutionLocationHistory";
import type { UniversalEvidenceRecord } from "../lb52/UniversalEvidenceWorkspace";
import { zipStoredFiles } from "../lb95/StoredZipPackage";
import { parseServiceAsaReview, reconcileServiceAsaReview } from "./ServiceAsaReviewDecisions";
import { parseServicePriceComponents } from "./ServiceAsaDraftEconomics";

export const SERVICE_ASA_BASE_URL = "https://www.juntadeandalucia.es/sites/default/files/inline-files/2026/10/2026_10_16_pcap_servicios_abierto_simplificado_abreviado_autofinanciada.odt";
export const SERVICE_ASA_BASE_SHA = "46b4c7e99dd8679170e8d4a2e36d1a8f63ae0014d5379b721f4d3c3f348d8835";
export async function fetchServiceAsaDraftBase(): Promise<Uint8Array> {
  const response=await fetch(SERVICE_ASA_BASE_URL,{signal:AbortSignal.timeout(15000),headers:{accept:"application/vnd.oasis.opendocument.text"}});
  if(!response.ok)throw new Error(`La Junta no entrega la plantilla oficial de servicios: HTTP ${response.status}.`);
  const bytes=new Uint8Array(await response.arrayBuffer());
  if(hash(bytes)!==SERVICE_ASA_BASE_SHA)throw new Error("La plantilla descargada no coincide con la versión acreditada.");
  return bytes;
}
const DRAFT = "BORRADOR DE REVISIÓN · NO PUBLICABLE";
const MEDIA = "application/vnd.oasis.opendocument.text";
const hash = (x:Uint8Array) => createHash("sha256").update(x).digest("hex");
const escape = (x:string) => x.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;").replaceAll("'","&apos;");
const eur = (x:number) => new Intl.NumberFormat("es-ES",{minimumFractionDigits:2,maximumFractionDigits:2,useGrouping:"always"}).format(x/100);
const cash = (x:number) => eur(x)+" €";
const rootText = "urn:oasis:names:tc:opendocument:xmlns:";
const drawNs = `xmlns:office="${rootText}office:1.0" xmlns:text="${rootText}text:1.0" xmlns:style="${rootText}style:1.0" xmlns:fo="${rootText}xsl-fo-compatible:1.0"`;

function confirmed(record:UniversalEvidenceRecord,key:string):unknown {
  const x = record.fields[key];
  if (!x || x.status !== "HUMAN_VALIDATED" || !x.humanValidated || !x.humanValidation?.by || !x.humanValidation.at) throw new Error(`Falta validar ${key}.`);
  return x.value;
}
function text(record:UniversalEvidenceRecord,key:string) {
  const x=confirmed(record,key);
  if(typeof x!=="string"||!x.trim())throw new Error(`Falta texto en ${key}.`);
  return x.trim();
}
function editorial(record:UniversalEvidenceRecord,key:ServiceAsaEditorialField){
  return record.fields[key]?parseServiceAsaEditorialField(key,confirmed(record,key)):"";
}
function integer(record:UniversalEvidenceRecord,key:string,min=0) {
  const x=confirmed(record,key);
  if(typeof x!=="number"||!Number.isSafeInteger(x)||x<min)throw new Error(`Importe o plazo no válido: ${key}.`);
  return x;
}
function lines(record:UniversalEvidenceRecord,key:string) {
  const x=confirmed(record,key);
  if(!Array.isArray(x)||!x.length||x.some(item=>typeof item!=="string"||!item.trim()))throw new Error(`Indique una lista de valores para ${key}.`);
  return x.map((item:string)=>item.trim());
}
function xmlText(value:string){return value.split(/\r\n?|\n/u).map(escape).join("<text:line-break/>");}
function p(line:string,style="P35"){return `<text:p text:style-name="${style}">${xmlText(line)}</text:p>`;}
function sentence(value:string){return /[.!?…]$/u.test(value.trim())?value.trim():value.trim()+".";}
function physicalParagraphs(xml:string): Array<{start:number;end:number}> {
  const result:Array<{start:number;end:number}>=[], stack:number[]=[];
  for(const match of xml.matchAll(/<\/?text:(?:p|h)(?=[\s/>])[^>]*>/gu)){
    if (match[0].startsWith("</")) {
      const current=stack.pop();
      if(current===undefined)throw new Error("Anclas ODT desequilibradas.");
      result[current]!.end=match.index+match[0].length;
    } else {
      const i=result.length;
      result.push({start:match.index,end:match[0].endsWith("/>")?match.index+match[0].length:-1});
      if(!match[0].endsWith("/>"))stack.push(i);
    }
  }
  if(stack.length)throw new Error("Anclas ODT incompletas.");
  return result;
}
type Change={index:number; through?:number; apply:(original:string)=>string};
function placeholder(index:number,value:string,match=/>_{3,}(?=<)/u):Change {
  return {index,apply(original){
    if(!match.test(original))throw new Error(`No se encontró el destino físico ${index}.`);
    const space=[678,679,680].includes(index)?" ":"";
    return original.replace(match,()=>">"+xmlText(value)+space);
  }};
}
function after(index:number,...items:string[]):Change {
  return {index,apply:original=>original+items.map(item=>p(item)).join("")};
}
function scoped(original:string,term:string,replace:string,index:number) {
  if(!original.includes(term))throw new Error(`Texto original no reconocido en ${index}.`);
  return original.replace(term,()=>replace);
}

function replaceTableRows(xml:string, header:string, rows:readonly (readonly string[])[],style="P126"):string {
  const marker=xml.indexOf(header);
  const start=xml.lastIndexOf("<table:table ",marker);
  const end=xml.indexOf("</table:table>",marker);
  if(marker<0||start<0||end<0)throw new Error("No se reconoce la tabla oficial: "+header);
  const table=xml.slice(start,end+"</table:table>".length);
  if(!rows.length)return xml.slice(0,start)+xml.slice(end+"</table:table>".length);
  const matches=[...table.matchAll(/<table:table-row(?=[ >])[^>]*>.*?<\/table:table-row>/gsu)];
  if(matches.length<2)throw new Error("No hay fila de modelo para "+header);
  const model=matches[1]![0];
  const newRows=rows.map(data=>{
    let n=0;
    const updated=model.replace(/(<table:table-cell(?=[ >])[^>]*>).*?(<\/table:table-cell>)/gsu,(_,open,close)=>open+p(data[n++]??"",style)+close);
    if(n!==data.length)throw new Error("Columnas oficiales incompatibles: "+header);
    return updated;
  }).join("");
  const first=matches[1]!.index, last=matches.at(-1)!;
  return xml.slice(0,start)+table.slice(0,first)+newRows+table.slice(last.index+last[0].length)+xml.slice(end+"</table:table>".length);
}

type Block = string | {heading:string; rows:readonly (readonly [string,string])[]};
function canonical(title:string,caseId:string,subject:string,sections:readonly (readonly [string,readonly Block[]])[]) {
  const block=(value:Block)=>typeof value==="string"?p(value,"Body"):
    p(value.heading,"Task")+value.rows.map(([label,txt])=>
      `<text:p text:style-name="Detail"><text:span text:style-name="Label">${escape(label)}: </text:span>${xmlText(txt)}</text:p>`).join("");
  const heading=(label:string)=>`<text:h text:style-name="Section" text:outline-level="1">${escape(label)}</text:h>`;
  const body=sections.map(([label,values],i)=>heading(`${i+1}. ${label}`)+values.map(block).join("")).join("");
  const content=`<?xml version="1.0" encoding="UTF-8"?><office:document-content ${drawNs} office:version="1.2"><office:automatic-styles>
<style:style style:name="Status" style:family="paragraph"><style:paragraph-properties fo:margin-bottom="0.35cm" fo:keep-with-next="always"/><style:text-properties fo:font-size="9pt" fo:font-weight="bold" fo:color="#733E22"/></style:style>
<style:style style:name="Title" style:family="paragraph"><style:paragraph-properties fo:margin-bottom="0.21cm" fo:keep-with-next="always"/><style:text-properties fo:font-size="17pt" fo:font-weight="bold" fo:color="#154638"/></style:style>
<style:style style:name="Subject" style:family="paragraph"><style:paragraph-properties fo:margin-bottom="0.18cm" fo:keep-with-next="always"/><style:text-properties fo:font-size="12pt" fo:font-weight="bold"/></style:style>
<style:style style:name="Section" style:family="paragraph"><style:paragraph-properties fo:margin-top="0.33cm" fo:margin-bottom="0.13cm" fo:keep-with-next="always"/><style:text-properties fo:font-size="12pt" fo:font-weight="bold" fo:color="#164f3f"/></style:style>
<style:style style:name="Body" style:family="paragraph"><style:paragraph-properties fo:line-height="112%" fo:margin-bottom="0.14cm" fo:widows="2" fo:orphans="2"/></style:style>
<style:style style:name="Task" style:family="paragraph"><style:paragraph-properties fo:margin-top="0.22cm" fo:margin-bottom="0.10cm" fo:keep-with-next="always" fo:margin-left="0.32cm"/><style:text-properties fo:font-weight="bold"/></style:style>
<style:style style:name="Detail" style:family="paragraph" style:parent-style-name="Body"><style:paragraph-properties fo:margin-left="0.32cm" fo:margin-bottom="0.08cm"/></style:style>
<style:style style:name="Label" style:family="text"><style:text-properties fo:font-weight="bold"/></style:style>
</office:automatic-styles><office:body><office:text>${p(DRAFT,"Status")}${p(title,"Title")}${p(subject,"Subject")}${p("Expediente: "+caseId,"Body")}${body}</office:text></office:body></office:document-content>`;
  const styles=`<?xml version="1.0" encoding="UTF-8"?><office:document-styles ${drawNs} office:version="1.2"><office:styles><style:default-style style:family="paragraph"><style:text-properties fo:font-size="11pt" fo:font-family="Liberation Sans" fo:language="es" fo:country="ES"/></style:default-style><style:style style:name="Footer" style:family="paragraph"><style:paragraph-properties fo:text-align="end"/><style:text-properties fo:font-size="8pt" fo:color="#4A4A4A"/></style:style></office:styles><office:automatic-styles><style:page-layout style:name="A4"><style:page-layout-properties fo:page-width="21cm" fo:page-height="29.7cm" style:print-orientation="portrait" fo:margin="2cm"/></style:page-layout></office:automatic-styles><office:master-styles><style:master-page style:name="Standard" style:page-layout-name="A4"><style:footer><text:p text:style-name="Footer">NO PUBLICABLE · <text:page-number text:select-page="current">1</text:page-number></text:p></style:footer></style:master-page></office:master-styles></office:document-styles>`;
  const manifest=`<?xml version="1.0" encoding="UTF-8"?><manifest:manifest xmlns:manifest="${rootText}manifest:1.0" manifest:version="1.2"><manifest:file-entry manifest:full-path="/" manifest:media-type="${MEDIA}" manifest:version="1.2"/><manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/><manifest:file-entry manifest:full-path="styles.xml" manifest:media-type="text/xml"/></manifest:manifest>`;
  const entry=(name:string,value:string,method:0|8):OdtZipEntry=>({name,bytes:Buffer.from(value),method,modTime:0,modDate:33,externalAttributes:0});
  return writeOdtZip([entry("mimetype",MEDIA,0),entry("content.xml",content,8),entry("styles.xml",styles,8),entry("META-INF/manifest.xml",manifest,8)]);
}

/** Only an editable review package: non-mapped Annex I decisions remain visibly pending. */
export function generateServiceAsaDraft(record:UniversalEvidenceRecord, source:Uint8Array) {
  if (hash(source)!==SERVICE_ASA_BASE_SHA) throw new Error("El ODT no coincide con la versión oficial de servicios de octubre de 2026.");
  if (!/^EXP-[A-Za-z0-9-]{8,80}$/.test(record.caseId)) throw new Error("Identificador de expediente no válido.");
  if (confirmed(record,"contractType")!=="SERVICE" || confirmed(record,"procedure")!=="ABIERTO_SIMPLIFICADO_ABREVIADO" || confirmed(record,"economic.fundingSource")!=="AUTOFINANCED" || confirmed(record,"lots.divisionIntoLots")!==false) {
    throw new Error("Este borrador se limita a servicios por abierto simplificado abreviado, autofinanciados y sin división en lotes.");
  }
  const caseId=record.caseId, object=text(record,"object"), cpv=text(record,"cpvMain");
  const baseTitle=editorial(record,"service.documentTitle")||
    (object.length<=160&&!/[\r\n\t]/u.test(object)?object:"");
  if(!baseTitle)throw new Error("Indique en D20 un título breve del contrato; el objeto detallado se conserva por separado.");
  const tender=readServiceTenderDecisions(record.fields), options=tender.options;
  const reserve4=options?.reserve4||"", reserve48=options?.reserve48||"";
  const reserved4=!!reserve4&&reserve4!=="NO", reserved48=reserve48==="YES";
  const reserveName=reserve4==="CEE"?"Centros Especiales de Empleo de iniciativa social":reserve4==="EI"?"empresas de inserción":"Centros Especiales de Empleo de iniciativa social y empresas de inserción";
  const reservationCaption=reserved4?(reserve4==="BOTH"?"Reservado, disposición adicional 4.ª LCSP":`Reservado a ${reserveName}, disposición adicional 4.ª LCSP`):reserved48?"Reservado, disposición adicional 48.ª LCSP":"";
  const title=reservationCaption&&!baseTitle.includes(reservationCaption)?`${baseTitle} (${reservationCaption})`:baseTitle;
  const answer=(value:string|undefined)=>value==="YES"?"Sí":value==="NO"?"No":"Pendiente de confirmar en Procedimiento.";
  const locality=editorial(record,"technical.executionLocality");
  const paymentType=editorial(record,"service.paymentType");
  if(!/^\d{8}-\d$/u.test(cpv))throw new Error("Valide un código CPV principal completo.");
  const sites=lines(record,"technical.executionLocations");
  const need=text(record,"need"), ownMeans=text(record,"service.insufficiencyOfOwnMeansJustification");
  const authority=text(record,"administrative.contractingAuthority"), lots=text(record,"lots.noDivisionJustification");
  const base=integer(record,"baseTenderBudgetCents",1),vat=integer(record,"economic.initialVatAmountCents");
  const gross=integer(record,"economic.initialPblVatIncludedCents",1),ve=integer(record,"economic.legalEstimatedValueCents",1);

  if(base+vat!==gross || ve<base || ve>=6_000_000) throw new Error("La base, el IVA, el PBL o el valor estimado no concilian con el perfil abreviado.");
  const duration=integer(record,"durationMonths",1), extensions=integer(record,"extensionMonths");
  if(reserved48){
    const conflict=checkServiceDa48Scope(cpv,duration,extensions).find(x=>x.incompatible);
    if(conflict)throw new Error(conflict.detail);
  }
  const requirements=text(record,"technical.technicalRequirements"), control=text(record,"service.performanceControlRegime");
  const conforming=text(record,"execution.receiptAndAcceptanceRegime");
  const components=parseServicePriceComponents(confirmed(record,"service.priceComponents"));
  if(components.reduce((sum,row)=>sum+row.amountCents,0)!==base)throw new Error("La suma de las prestaciones debe igualar la base sin IVA.");
  const review=parseServiceAsaReview(confirmed(record,"service.asaReviewDecisions"));
  const {increaseCents,target,comparison}=reconcileServiceAsaReview(review,base,gross,ve,extensions,components);
  const {budget,award,technical,modification,subrogation}=review;
  const guidedStability=readServiceGuidedStability(record.fields);
  if(guidedStability!==undefined&&guidedStability!==modification.reductionPercent)throw new Error("El porcentaje de estabilidad presupuestaria no coincide con la decisión validada en Modificaciones. Revise ese paso y vuelva a guardar D20.");
  const noReduction=modification.reductionPercent===0;
  if(options?.variants==="YES"&&!award.quality.length)throw new Error("No se pueden admitir variantes con un criterio único de precio. Revise las variantes en Procedimiento o los criterios en Adjudicación.");
  if(reserved48&&award.pricePoints>49)throw new Error("DA 48.ª: estos servicios del Anexo IV requieren al menos 51 puntos de calidad (art. 145.4 LCSP). Revise Criterios de adjudicación.");
  const variantLines=options?.variantRules?serviceVariantLines(options.variantRules):options?.variantDetail?[options.variantDetail]:[];
  const consequences=tender.consequences;
  const condition=consequences?{text:consequences.map(c=>c.obligation).join(" "),verification:consequences.map(c=>c.verification).join(" ")}:review.condition;
  const consequencesBy=(kind:string)=>consequences?.filter(c=>c.kind===kind).map(c=>`${c.obligation} Consecuencia: ${kind==="PENALTY"&&isGenericPenalty(c.detail)?"pendiente de concretar en Condiciones especiales.":c.detail}`)??[];
  const essential=consequencesBy("ESSENTIAL_OBLIGATION"), serious=consequencesBy("SERIOUS_INFRINGEMENT"), penalties=consequencesBy("PENALTY");
  const guidedPrice=readServiceGuidedPrice(record.fields);
  if(guidedPrice){
    const fixed=components.some(c=>c.mode==="FIXED"),unit=components.some(c=>c.mode==="UNIT");
    const actual=fixed&&unit?"FIXED_AND_UNIT":fixed?"FIXED_ONLY":"UNIT_ONLY";
    if(actual!==guidedPrice.basis)throw new Error("Las prestaciones de D20 no respetan la modalidad de precio validada en el paso 3. Revise las filas a tanto alzado y por unidades.");
    assertGuidedComparisonUnits(guidedPrice,components);
    if(award.pricePoints!==guidedPrice.points||award.guidedPriceMethod!==guidedPrice.method){
      throw new Error("La fórmula de precio validada en el paso 3 cambió o no se ha incorporado. Vuelva a abrir D20, revise los datos recuperados y guárdelos de nuevo.");
    }
  }
  const guidedQuality=readGuidedQuality(record.fields);
  if(guidedQuality&&(guidedQuality.length!==award.quality.length||guidedQuality.some((row,i)=>!sameGuidedQuality(row,award.quality[i]!)))) {
    throw new Error("La calidad validada en Criterios de adjudicación cambió o no se ha incorporado. Vuelva a abrir D20, complete la acreditación y guarde las reglas recuperadas.");
  }
  const guidedPayment=readGuidedPayment(record.fields);
  if(guidedPayment&&(paymentType!==guidedPayment.label||
    (guidedPayment.mode==="SINGLE"&&components.some(row=>row.paymentCondition!==guidedPayment.statement)))) {
    throw new Error("El abono de D20 no coincide con la modalidad o cláusula validada en Ejecución, conformidad y pago. Revise esos datos allí y guarde de nuevo D20.");
  }
  const sourcePcap=readServiceGuidedPcap(record.fields), sub=sourcePcap.subcontracting;
  const completion=readServicePcapCompletion(record.fields);
  const processingText=sourcePcap.mode==="ORDINARIA"?"Ordinaria.":
    sourcePcap.mode==="URGENTE"?`Urgente. Fecha de la resolución: ${sourcePcap.urgencyDate||"pendiente de consignar en el paso de Procedimiento"}.`:
    "Pendiente de confirmar en Procedimiento.";
  const veMethod=`Importe inicial sin IVA: ${cash(base)}; prórrogas: ${cash(modification.extensionCents)}; modificación al alza: ${cash(increaseCents)}.`;
  const costs=[`Costes directos: ${cash(budget.direct)}; costes indirectos: ${cash(budget.indirect)}; restantes gastos y margen: ${cash(budget.other)}.`,`Base de cálculo laboral: ${budget.labour}`,`Fuente y método de precios: ${budget.pricingEvidence}`];
  const priceFormula=guidedPrice?`Precio: ${award.pricePoints} puntos. Fórmula validada en el paso 3: ${guidedPrice.method}${guidedPrice.comparisonMode==="AGGREGATE_RATIO"?` Importe de referencia sin IVA = ${comparison}. Se emplean las cantidades estimadas validadas; no garantizan consumo.`:""}`:`Precio: ${award.pricePoints} puntos. Importe de comparación sin IVA = ${comparison}. Para las ofertas admitidas: puntos = ${award.pricePoints} × menor importe de comparación admitido / importe de comparación de la oferta, redondeado a dos decimales. El importe de comparación será positivo; las unidades estimadas solo sirven para comparar y no garantizan consumo.`;
  const qual=(q:typeof award.quality[number])=>`${q.name} · ${q.points} puntos: ${q.method} Vinculación: ${q.link}`;
  const special=`${condition.text} Comprobación: ${condition.verification}`;
  const more=modification.increase?`Mayores necesidades limitadas a «${target!.label}» (DA 33.ª LCSP). Causa: ${modification.increase.cause}`:"No se prevé modificación al alza por mayores necesidades.";
  const moreLimit=modification.increase?`Hasta ${modification.increase.extraUnits} unidades adicionales al precio unitario adjudicado, sin cambiarlo; máximo estimado sin IVA: ${cash(increaseCents)}. No afecta al tanto alzado ni garantiza consumo.`:"No procede.";
  const moreProcess=modification.increase?`Se tramitará antes de agotar el presupuesto máximo aplicable a esa prestación. ${modification.increase.procedure}`:"No procede.";
  const needsScope=modification.needsBasedComponents;
  const needsStatement=needsScope===undefined?"Pendiente de confirmar.":
    needsScope.length?`Sí. Prestaciones incluidas: ${needsScope.map(label=>`«${label}»`).join(", ")}. No se aplica al resto de prestaciones.`:"No.";
  const subDecision=`Subrogación: ${subrogation.required?"Sí":"No"}. ${subrogation.reason}`;
  const tasks=technical.tasks.map((t,i)=>({heading:`3.${i+1}. ${t.scope}`,rows:[
    ["Frecuencia o activación",t.frequency],["Plazo",t.deadline],["Verificación",t.proof],
  ] as const}));
  const narrativeFields = [
    ["Título",title],["Objeto",object],["Localidad",locality],["Necesidad",need],["Insuficiencia de medios",ownMeans],["Motivación de lotes",lots],
    ["Prescripciones técnicas",requirements],["Seguimiento",control],["Recepción y conformidad",conforming],
    ["Inventario",technical.inventory],...tasks.map(task=>["Alcance técnico",[task.heading,...task.rows.map(([,v])=>v)].join(" ")] as const),
    ["Condición especial",special],["Modificación",more],["Modificación",moreProcess],
    ["Subrogación",subDecision],["Reserva de participación",options?.reserve48Detail??""],["Variantes",variantLines.join(" ")],
    ...[...essential,...serious,...penalties].map(x=>["Consecuencias de ejecución",x] as const),
    ...[completion.priceRevisionText,completion.warrantyText,completion.invoicing,completion.data,completion.agreement,completion.ensText].map(description=>["Otras cláusulas confirmadas",description] as const),["Habilitación",sourcePcap.authorization?.text??""],
    ...Object.values(sub.rules).map(rule=>["Subcontratación",rule] as const),["Penalidad de información laboral",subrogation.informationPenalty],["Régimen de abono",guidedPayment?.statement??""],["Presupuesto",budget.pricingEvidence],["Presupuesto",budget.labour],
    ["Valoración de ofertas",award.abnormal],["Fórmula de precio",guidedPrice?.method??""],...award.quality.flatMap(q=>[["Valoración de ofertas",qual(q)],["Acreditación de criterios",q.proof]] as const),
    ...components.flatMap(row=>[["Denominación de la prestación",row.label],["Unidad de precio",row.unit??""],["Condiciones de abono",row.paymentCondition]]),
  ] as const;
  const retired=record.fields["technical.executionLocations"]?.executionLocationHistory?.retired??[];
  const affected=[...new Set(narrativeFields.filter(([,description])=>narrativeUsesRetiredExecutionLocation(description,sites,retired)).map(([label])=>label))];
  if(affected.length)throw new Error(`Hay referencias a un lugar de ejecución anterior. Corrija y vuelva a validar: ${affected.join(", ")}.`);
  const economics=components.map(row=>`${row.label}: ${row.mode==="FIXED"?"a tanto alzado":`${row.quantity} unidades estimadas (unidad: ${row.unit}) × ${cash(row.rateCents!)} por unidad (precio máximo)`}; ${cash(row.amountCents)} sin IVA.`);
  const payments=guidedPayment?.mode==="SINGLE"?[guidedPayment.statement]:[
    ...(guidedPayment?[guidedPayment.statement]:[]),...components.map(row=>`${row.label}: ${row.paymentCondition}`)
  ];
  const totals=[`Base sin IVA: ${cash(base)}. IVA: ${cash(vat)}. Presupuesto base de licitación (IVA incluido): ${cash(gross)}.`,`Valor estimado: ${cash(ve)} sin IVA. ${veMethod}`];
  const structuredVariants=!!options?.variantRules;
  const notice=serviceTenderNoticeDraft({caseId,title,authority,cpv,variantLines,variants:options?.variants??"",
    structuredVariants,reserve48:reserved48,reserve4,reserve4Caption:reserved4?reservationCaption:""});
  const offerLimits="Compruébense los límites del Anexo I: para cada prestación, importe fijo máximo o tarifa unitaria máxima, según corresponda; y límite global sin IVA del "+(guidedPrice?"importe de referencia.":"importe de comparación.");
  const offerInstructions="Una proposición por licitador, sin perjuicio de aportar, en esa proposición, únicamente las variantes autorizadas. Cada alternativa se identificará separadamente y se presentará en los términos del apartado 5 del Anexo I.";
  const variantOfferInputs=[
    "Identificación de esta ficha: oferta base o variante autorizada: ________________________.",
    "Si es variante, referencia y título: ________________________; elementos afectados: ________________________.",
    "Referencia a la documentación que acredita los mínimos, características y modalidad autorizada: ________________________.",
    "Utilice una ficha de precios y criterios automáticos separada para cada variante presentada. Aplique los mismos límites, unidades de comparación y criterios establecidos en los apartados 5 y 7 del Anexo I.",
  ];
  const pending=["PENDIENTE DE REVISIÓN: restantes decisiones y anexos aplicables, justificación del procedimiento, revisión jurídica y técnica, y aceptación humana. Este borrador no habilita publicación.",
    ...(!locality?["Pendiente: confirmar la localidad principal de ejecución."]:[]),
    ...(needsScope===undefined?["Pendiente: confirmar el alcance de la DA 33.ª en el apartado 1.C del Anexo I."]:[]),
    ...(subrogation.required&&!subrogation.informationPenalty?["Pendiente: concretar la penalidad por incumplimiento del deber de información de subrogación (Anexo I, apartado 10)."]:[]),
    ...sourcePcap.issues.map(x=>"Pendiente: "+x.detail),
    ...completion.issues.map(x=>"Pendiente: "+x.detail),
    ...tender.issues.map(x=>"Pendiente: "+x.detail),
    "Pendiente en el Anexo I: régimen sectorial (§1); variación por objetivos (§2.C); hitos y preaviso si aplican (§3); aclaraciones y compensación (§4–5).",
    "Pendiente en el Anexo I: otras penalidades (§10); decisiones adicionales de subcontratación (§9); abonos a cuenta, programa, seguro, cesión, propiedad intelectual y suspensión (§11–13).",

    ...(!paymentType?["Pendiente: confirmar si el contrato prevé un pago único o pagos parciales."]:[])];
  const annexOffer=[`Se compromete a ejecutar el contrato de acuerdo con los pliegos y a formular los siguientes precios, sin IVA:`,
    ...components.map(row=>row.mode==="FIXED"?
      `${row.label} · Importe total ofertado sin IVA (letra y cifra): _____________________ €.`:
      `${row.label} · Precio unitario ofertado sin IVA (letra y cifra, por ${row.unit}): _____________________ €.`)];
  const entries=readOdtZip(source), file=entries.find(x=>x.name==="content.xml");
  if(!file)throw new Error("No consta el contenido editable del PCAP.");
  const xml=Buffer.from(file.bytes).toString("utf8"), paragraphs=physicalParagraphs(xml);
  const changes:Change[]=[
    after(3,DRAFT,...pending,"Actualice el índice del PCAP en el editor de texto al terminar la revisión."),after(7,caseId),
    {index:9,apply:original=>scoped(original,"Titulo:","Título:",9)+p(title)},
    after(11,locality||"Pendiente de confirmar."),after(15,cpv),
    placeholder(617,title),placeholder(618,caseId),placeholder(619,locality||"Pendiente de confirmar."),
    {index:624,apply:original=>placeholder(624,object).apply(original)+p(`Sedes de ejecución: ${sites.join("; ")}.`)},placeholder(625,cpv),
    {index:629,apply:original=>scoped(original,"Sí/No","No",629)},
    {index:630,apply:()=>p("Descripción de los lotes: no procede.","P126")},
    placeholder(636,lots),
    {index:638,apply:()=>p("Limitación de presentación de lotes: no procede.","P126")},
    {index:642,apply:()=>p("Limitación de adjudicación de lotes: no procede.","P126")},
    {index:650,apply:original=>scoped(original,"Sí/No","No procede.",650)},
    ...[631,632,633,634,635,637,639,640,641,643,644,645,646,647,648,649,651].map(index=>({index,apply:()=>""})),
    {index:654,apply:original=>{
      const end=original.lastIndexOf("> Sí/</text:span>");
      if(end<0)throw new Error("No se reconoce la casilla de reserva del modelo.");
      return original.slice(0,end+1)+(reserved4?" Sí":reserve4==="NO"?" No":" Pendiente de confirmar en Procedimiento.")+"</text:span></text:span></text:p>";
    }},
    {index:657,through:661,apply:()=>reserved4?p(`Entidades a las que se reserva: ${reserveName}. Ámbito: totalidad del contrato (sin lotes).`,"P126"):""},
    {index:663,apply:original=>scoped(original,"Sí/No",answer(reserve48),663)},
    {index:665,through:667,apply:()=>reserved48?p("Ámbito: totalidad del contrato. Requisitos declarados: "+options?.reserve48Detail,"P126"):""},
    {index:669,apply:original=>scoped(original,"Sí/No",escape(needsStatement),669)},
    placeholder(678,eur(base)),placeholder(679,eur(vat)),placeholder(680,eur(gross)),
    {index:683,apply:()=>costs.map(x=>p(x,"P121")).join("")},
    {index:684,apply:()=>""},
    {index:698,apply:original=>scoped(original,"Ordinaria/Anticipada",budget.processing,698)},
    placeholder(702,eur(ve)),placeholder(703,veMethod),
    {index:707,apply:original=>placeholder(707,"véase el desglose de las prestaciones:").apply(original)+economics.map(line=>p(line)).join("")},
    placeholder(723,String(duration)),
    {index:726,apply:original=>scoped(original,"Sí/No",extensions?"Sí":"No",726)},
    placeholder(727,extensions?String(extensions)+" meses":"No procede."),
    placeholder(736,authority),
    {index:749,apply:()=>p(processingText,"P126")},
    {index:750,apply:()=>""},
    {index:752,apply:original=>scoped(original,"Sí/No",answer(options?.mesa),752)},
    {index:754,apply:original=>scoped(original,"Sí/No",answer(options?.variants),754)},
    ...(structuredVariants?[{index:195,apply:(original:string)=>scoped(original,"Cada persona licitadora no podrá presentar más de una proposición, ni","Cada persona licitadora no podrá presentar más de una proposición, sin perjuicio de las variantes autorizadas por el apartado 5 del Anexo I, de conformidad con los artículos 139.3 y 142 LCSP. Tampoco podrá",195)}]:[]),
    {index:756,apply:original=>options?.variants==="YES"?placeholder(756,variantLines[0]!).apply(original)+variantLines.slice(1).map(line=>p(line,"P126")).join(""):""},
    ...(reserve4==="NO"&&reserve48==="NO"?[{index:785,through:790,apply:()=>""}]:
      reserved4?[{index:786,apply:(original:string)=>reserve4==="EI"?"":original},{index:787,apply:(original:string)=>reserve4==="CEE"?"":original},{index:789,through:790,apply:()=>""}]:
      reserved48?[{index:785,through:790,apply:()=>p("Las entidades deben cumplir conjuntamente los requisitos de la DA 48.ª.2 LCSP:","P126")+DA48_ORGANISATIONS.map(line=>p(line,"P126")).join("")+p("Declaración inicial en el Anexo II. Medios de acreditación cuando proceda el requerimiento, sin excluir pruebas equivalentes admisibles:","P126")+serviceDa48Accreditation.map(line=>p(line,"P126")).join("")}]:[]),
    {index:819,through:820,apply:()=>p(!tender.tie?"Pendiente: confirme en Criterios si procede añadir un criterio específico o aplicar el orden supletorio.":
      tender.tie.mode==="STATUTORY_ART147_2"?"Si persiste el empate tras las preferencias anteriores, se aplicará el orden supletorio del artículo 147.2 LCSP.":tender.tie.text,"P126")},
    ...(consequences?[
      {index:843,through:844,apply:()=>essential.map(x=>p(x,"P126")).join("")},
      {index:847,through:848,apply:()=>serious.length?serious.map(x=>p(x,"P126")).join(""):p("No se establecen otras condiciones tipificadas como infracción grave.","P126")},
      {index:850,apply:(original:string)=>scoped(original,"Sí/No",penalties.length?"Sí":"No",850)},
      {index:851,apply:()=>penalties.map(x=>p(x,"P126")).join("")},
    ]:[]),
    ...(completion.scenario==="NO_ACCESS"||completion.scenario==="INCIDENTAL_ACCESS"?[{index:842,apply:()=>""}]:[]),
    {index:774,apply:original=>scoped(original,'S<text:span text:style-name="T1562">í</text:span>/No',sourcePcap.authorization?(sourcePcap.authorization.required?"Sí":"No"):"Pendiente de confirmar en Aptitud.",774)},
    {index:775,apply:()=>sourcePcap.authorization?p(sourcePcap.authorization.text,"P126"):""},
    ...(sub.rules.general?[after(853,sub.rules.general)]:[]),
    {index:855,apply:original=>scoped(original,"Sí/No",sub.critical===undefined?"Pendiente de confirmar en Subcontratación.":sub.critical?"Sí":"No",855)},
    {index:856,apply:()=>sub.rules.critical?p(sub.rules.critical,"P126"):""},
    {index:858,apply:original=>scoped(original,"Sí/No",sub.disclosure===undefined?"Pendiente de confirmar en Subcontratación.":sub.disclosure?"Sí":"No",858)},
    {index:860,apply:()=>sub.rules.disclosure?p(sub.rules.disclosure,"P126"):""},
    ...(sub.rules.communication?[after(866,sub.rules.communication)]:[]),
    ...(sub.rules.payments?[{index:877,apply:()=>p("Comprobación de pagos a subcontratistas y suministradoras: "+sub.rules.payments,"P126")}]:[]),

    {index:769,apply:original=>scoped(original,"Sí/No",subrogation.required?"Sí":"No",769)+p(subDecision)},
    {index:770,apply:original=>subrogation.required?original:""},
    {index:795,apply:original=>scoped(original,"Sí/No",award.quality.length?"No":"Sí",795)+ (award.singleJustification?p(award.singleJustification):"")},
    after(798,priceFormula),
    ...[799,800].map((index,j)=>({index,apply:()=>award.quality[j]?p(qual(award.quality[j]!)):""})),
    ...[806,807].map((index,j)=>({index,apply:()=>award.quality[j]?p(`${award.quality[j]!.name}: ${award.quality[j]!.proof}`):""})),
    placeholder(809,award.abnormal),
    placeholder(825,special),
    placeholder(909,subrogation.required?(subrogation.informationPenalty||"Pendiente de concretar."):"No procede en este expediente."),
    placeholder(918,paymentType||"Pendiente de confirmar."),
    {index:919,apply:original=>placeholder(919,paymentType==="Pago único"?"No procede. Condición de abono:":"Véanse las condiciones de abono por prestación:").apply(original)+payments.map(line=>p(line)).join("")},
    ...(noReduction&&!modification.increase&&hasGuidedNoPlannedModification(record.fields)?[{index:973,apply:()=>p("Posibilidad de modificación del contrato: no se prevén modificaciones al amparo del artículo 204 LCSP. Sin perjuicio de los supuestos excepcionales del artículo 205 LCSP y de la previsión de resolución por estabilidad presupuestaria.","P126")}]:[]),
    ...(noReduction?[{index:977,through:980,apply:()=>p("Estabilidad presupuestaria (DA 4.ª de la Ley 3/2012, de Andalucía): no se prevé modificación a la baja por esta causa (0 %). Se mantiene la previsión de resolución por medidas de estabilidad presupuestaria, en los términos del pliego y de la legislación aplicable.","P126")}]:[
      {index:980,apply:(original:string)=>scoped(scoped(original,">_</text:span>","></text:span>",980),">______</text:span>",`>${modification.reductionPercent}</text:span>`,980)}
    ]),
    {index:982,apply:()=>p(more,"P108")},
    {index:985,apply:()=>p(moreLimit,"P179")},
    {index:986,apply:()=>p(moreProcess,"P180")},
    ...[988,990,991,992].map(index=>({index,apply:()=>""})),
    ...[1087,1163,1190,1246,1275,1303,1326,1354,1379,1401,1426].flatMap(index=>[placeholder(index,caseId),placeholder(index+1,title)]),
    ...(!extensions?[{index:728,apply:()=>p("Plazo de preaviso de la prórroga: no procede.","P126")}]:[]),
    {index:921,apply:()=>p("Plazo y régimen de conformidad: "+(completion.acceptance||"Pendiente de confirmar en Ejecución."),"P126")},
    {index:923,apply:()=>p("Factura electrónica: "+(completion.invoicing||"Pendiente de confirmar en Ejecución."),"P126")},
    ...[931,932,934,935,937,938].map((index,j)=>({index,apply:()=>p((j%2?completion.dir3[Math.floor(j/2)]?.code:completion.dir3[Math.floor(j/2)]?.name)||"Pendiente","P126")})),
    {index:949,apply:()=>p("Plazo de garantía: "+(completion.warrantyMonths===undefined?"Pendiente de confirmar en Garantías.":completion.warrantyMonths===0?"No se establece plazo. "+completion.warrantyText:`${completion.warrantyMonths} ${completion.warrantyMonths===1?"mes":"meses"}. ${completion.warrantyText}`),"P126")},
    ...(completion.noRevision?[
      {index:710,through:715,apply:()=>p(completion.priceRevisionText,"P126")},
    ]:[]),
    ...(completion.ens?[
      {index:777,through:783,apply:()=>p((completion.ens==="NOT_APPLICABLE"?"Conformidad ENS: no procede. ":"Categoría ENS validada: "+({BASIC:"Básica",MEDIUM:"Media",HIGH:"Alta"} as const)[completion.ens! as "BASIC"|"MEDIUM"|"HIGH"]+". ")+completion.ensText,"P126")},
    ]:[]),
    {index:1000,apply:original=>scoped(original,"Sí/No",completion.scenario==="PROCESSOR"?"Sí":completion.scenario?"No":"Pendiente de confirmar en Datos y seguridad.",1000)},
    ...(completion.scenario&&completion.scenario!=="PROCESSOR"?[
      {index:1001,through:1080,apply:()=>[completion.data,completion.agreement].filter(Boolean).map(line=>p(line,"P126")).join("")},
    ]:completion.scenario==="PROCESSOR"?[
      after(1000,completion.data,...[completion.agreement,completion.servers,completion.transfers].filter(Boolean)),
    ]:[]),
    ...(reserved48?[{index:1155,apply:()=>serviceDa48Declaration.map(line=>p(line,"P126")).join("")}]:[]),
    ...(structuredVariants?[{index:1223,apply:()=>p(offerInstructions,"P149")+p("Rellene los campos con su oferta; las condiciones autorizadas constan en el apartado 5 del Anexo I.","P149")}]:[]),
    placeholder(1219,caseId),placeholder(1220,title),{index:1221,apply:()=>p("Lote: no procede (contrato sin división en lotes).","P149")},
    {index:1229,apply:original=>{
      if(!original.includes("Se compromete,")||!original.includes("son objeto de licitación"))throw new Error("No se reconoce la fórmula original de oferta.");
      return [...(structuredVariants?variantOfferInputs:[]),...annexOffer,guidedPrice?`Importe de referencia sin IVA para totalizar la oferta = ${comparison}: _____________________ €. La puntuación se obtiene aplicando la fórmula del apartado 7 del Anexo I.`:`Importe de comparación sin IVA = ${comparison}: _____________________ €.`,...award.quality.map(q=>`${q.name}: consigne la oferta o adjunte su prueba según el apartado 7 del Anexo I.`)].map(line=>p(line,"P149")).join("");
    }},
    {index:1232,apply:original=>scoped(original,'A esta cantidad le corresponde un IVA <text:span text:style-name="T1598">de</text:span>',guidedPrice?"IVA separado, calculado sobre el importe de referencia sin IVA (al tipo o tipos aplicables):":"IVA separado, calculado sobre el importe de comparación sin IVA (al tipo o tipos aplicables):",1232)},
    {index:1238,apply:()=>p((structuredVariants?"Los límites se aplican por separado a la oferta base, en su caso, y a cada variante autorizada. ":"Solo se admitirá una oferta por licitador. ")+offerLimits,"P149")},
    {index:1482,apply:()=>subrogation.required?p(`${subDecision} Información aportada por quien emplea al personal; referencia: ${sentence(subrogation.source)}`,"P226")+p("La referencia identifica la fila sin mostrar el nombre. La tabla recoge el tipo de contrato, la fecha de antigüedad (alta), el vencimiento (fin), el salario bruto anual y la base mensual de cotización.","P226"):p("No procede en este expediente de prueba.","P226")},
  ];
  if(subrogation.required){
    const headers=[[1484,"Ref."],[1485,""],[1486,"Convenio"],[1487,"Categoría"],[1488,"Tipo"],
      [1489,"Jornada\n(h/sem.)"],[1490,"Alta"],[1491,"Fin"],[1492,"Bruto anual\n(€)"],[1493,"Base mensual\n(€)"]] as const;
    changes.push(...headers.map(([index,label])=>({index,apply:()=>label?p(label,"P4"):""})));
  }
  let output=xml;
  for(const change of changes.sort((a,b)=>b.index-a.index)){
    const row=paragraphs[change.index];
    const end=change.through===undefined?row?.end:paragraphs[change.through]?.end;
    if(!row||end===undefined||end<row.start)throw new Error(`Ancla física ausente: ${change.index}.`);
    output=output.slice(0,row.start)+change.apply(xml.slice(row.start,end))+output.slice(end);
  }
  output=replaceTableRows(output,">Año</text:p>",budget.annualities.map(a=>[String(a.year),cash(a.gross),a.budgetCode]));
  const labourHeader=subrogation.required?'>Ref.</text:p>':"Identificador del trabajador/a";
  output=replaceTableRows(output,labourHeader,subrogation.staff.map(w=>[w.code,w.agreement,w.category,w.contract,w.hours,w.seniority,w.expiry,eur(w.salary),eur(w.contribution)]),"P6");
  if(subrogation.required){
    const header=output.indexOf(labourHeader);
    const tableStart=output.lastIndexOf("<table:table ",header);
    const tableEnd=output.indexOf("</table:table>",header)+"</table:table>".length;
    const table=output.slice(tableStart,tableEnd);
    // Exchange the existing widths of the short reference and the longer contract type.
    const adjusted=table.replace(/<table:table-column table:style-name="Tabla31\.([AD])"\/>/gu,
      (_,column:string)=>`<table:table-column table:style-name="Tabla31.${column==="A"?"D":"A"}"/>`);
    if(adjusted===table)throw new Error("No se reconoce la disposición oficial de la tabla de subrogación.");
    output=output.slice(0,tableStart)+adjusted+subrogation.staff.map(w=>p(`${w.code} · Pactos aplicables: ${w.terms}`)).join("")+output.slice(tableEnd);
  }
  const rendered=entries.map(x=>x.name===file.name?{...x,bytes:Buffer.from(output,"utf8")}:x);
  if(computeOdtStyleFingerprint(rendered)!==computeOdtStyleFingerprint(entries))throw new Error("El render del borrador ha alterado los estilos del modelo.");
  const docs=[
    {kind:"PCAP",name:"PCAP_BORRADOR.odt",bytes:writeOdtZip(rendered)},
    {kind:"MEMORIA",name:"MEMORIA_BORRADOR.odt",bytes:canonical("MEMORIA JUSTIFICATIVA DEL CONTRATO DE SERVICIOS",caseId,title,[
      ["Necesidad e insuficiencia de medios propios",[need,...(need===ownMeans?[]:[ownMeans])]],["Objeto y lugar de ejecución",[
        ...(object===title?[]:[object]),`CPV: ${cpv}.`,...(locality?[`Localidad principal: ${locality}.`]:[]),`Sedes de ejecución: ${sites.join("; ")}.`
      ]],["División en lotes",[lots]],
      ["Presupuesto, precio y valor estimado",[...totals,...costs,...economics,...budget.annualities.map(a=>`${a.year}: ${cash(a.gross)} con IVA; aplicación ${a.budgetCode}.`)]],["Plazo y financiación",[`Plazo inicial: ${duration} meses.`,extensions?`Prórroga: ${extensions} meses.`:"Sin prórroga.","Fondos propios."]],
      ["Procedimiento y control",["Abierto simplificado abreviado. Órgano de contratación: "+sentence(authority),
        "Tramitación del expediente: "+processingText,
        ...(reserved48?["Reserva de la DA 48.ª sobre todo el contrato. Justificación declarada: "+options?.reserve48Detail]:[]),
        ...(options?.variants==="YES"?["Se admiten variantes en las condiciones indicadas en el PCAP.",...variantLines]:[]),...(sourcePcap.authorization?[sourcePcap.authorization.text]:[]),
        ...[sub.rules.general,sub.rules.critical,sub.rules.payments].filter(Boolean),"Seguimiento: "+control,...(paymentType?[`Forma de pago: ${paymentType.toLowerCase()}.`]:[]),...payments]],["Adjudicación y condiciones de ejecución",[priceFormula,...award.quality.map(qual),award.singleJustification||"Pluralidad de criterios.",award.abnormal,special,subDecision]],["Modificación",[`Estabilidad presupuestaria: ${modification.reductionPercent} %; ${noReduction?"no se prevé modificación a la baja por esta causa.":"límite máximo confirmado de reducción."}`,`Contratación por necesidades (DA 33.ª): ${needsStatement}`,...(modification.increase?[more,moreLimit,moreProcess]:[more])]],["Decisiones pendientes",pending],
    ])},
    {kind:"PPT",name:"PPT_BORRADOR.odt",bytes:canonical("PLIEGO DE PRESCRIPCIONES TÉCNICAS DEL CONTRATO DE SERVICIOS",caseId,title,[
      ["Objeto técnico",[requirements]],["Lugar y plazo de ejecución",[
        ...(locality?[`Localidad principal: ${locality}.`]:[]),`Sedes de ejecución: ${sites.join("; ")}.`,`Plazo inicial: ${duration} meses.`
      ]],
      ["Prescripciones técnicas",[technical.inventory,...tasks]],["Seguimiento y conformidad",[control,conforming,special]],
    ])},
  ];
  const supplements=notice?[{kind:"ANNOUNCEMENT_TEXT",name:"TEXTO_PARA_ANUNCIO_NO_PUBLICABLE.txt",bytes:Buffer.from(notice,"utf8")}]:[];
  const manifest={caseId,profile:"SERVICE_ASA_OFFICIAL_BASE_DRAFT",draftOnly:true,productionReady:false,humanAcceptanceRequired:true,
    pending,source:{url:SERVICE_ASA_BASE_URL,sha256:SERVICE_ASA_BASE_SHA},documents:docs.map(d=>({kind:d.kind,name:d.name,sha256:hash(d.bytes)})),
    supplements:supplements.map(d=>({kind:d.kind,name:d.name,sha256:hash(d.bytes)}))};
  const bytes=zipStoredFiles([...docs.concat(supplements).map(d=>({name:d.name,bytes:d.bytes})),{name:"manifest.json",bytes:Buffer.from(JSON.stringify(manifest,null,2))}]);
  return {bytes,sha256:hash(bytes),manifest,fileName:`BORRADOR_SERVICIOS_NO_PUBLICABLE_${caseId}.zip`};
}
