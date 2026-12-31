import { serviceLotConditionsState, lotDeadline, lotEffect } from "./ServiceAsaLotConditions";
import { serviceLotOfferState } from "./ServiceAsaLotOffers";
import { applyEqualPayLegalOverlay, equalPayOverlayManifest, EQUAL_PAY_PENDING_TEXT, parseEqualPayPenalty, equalPayDecisionIsValidated, auditEqualPayLegalOverlayEntries } from "../lb105/EqualPayLegalOverlay";
import { assessServiceAsaOperativity } from "./ServiceAsaOperativity";
import { applyDocumentEditorialState, type DocumentReviewMark } from "../lb105/DocumentEditorialState";
import { prepareServiceEuBranding, applyServiceEuBranding, serviceEuBrandingManifest, type ServiceEuBranding } from "./ServiceAsaEuBranding";
import { isServiceAsaFunding, parseServiceAsaEuFunding, serviceAsaEuFundingLines, serviceAsaEuArbitration, type ServiceAsaFunding } from "./ServiceAsaEuFunding";
import { applyDocumentTypographyEntries, auditDocumentHyphenation, DOCUMENT_BODY_FONT_SIZE_PT } from "../lb105/DocumentTypography";
import { canonicalMemoryPptStructure, type CanonicalNonPcapDocument } from "../../../domain/documentModel/CanonicalMemoryPptStructure";
import { serviceAsaDataOperations, serviceAsaDataRows } from "./ServiceAsaAnnexData";
import { annexConfirmed } from "./ServiceAsaAnnexShared";
import { SERVICE_ANNEX_I_DESCRIPTORS, renderServiceAnnexI, readServiceDataFacts } from "./ServiceAsaAnnexI";
import { loadProjectCpvCatalog } from "../lb107/InitialProposalEngine";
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
import { assertGuidedServiceCostsMatch } from "./ServiceAsaGuidedCostBreakdown";
import { parseServicePriceComponents } from "./ServiceAsaDraftEconomics";

export const SERVICE_ASA_BASE_URL = "https://www.juntadeandalucia.es/sites/default/files/inline-files/2026/10/2026_10_16_pcap_servicios_abierto_simplificado_abreviado_autofinanciada.odt";
export const SERVICE_ASA_BASE_SHA = "46b4c7e99dd8679170e8d4a2e36d1a8f63ae0014d5379b721f4d3c3f348d8835";
export const SERVICE_ASA_EU_BASE_URL="https://www.juntadeandalucia.es/sites/default/files/inline-files/%5Bdate%3Acustom%3AY%5D/%5Bdate%3Acustom%3Am%5D/2026_10_16-pcap_servicios_abierto_simplificado_abreviado_ffee.odt";
export const SERVICE_ASA_EU_BASE_SHA="74ba187922a8fe3c542f72c40819ecfc1bb00834f77ffdace3bfeee5fd02d3a6";
const serviceSource=(funding:ServiceAsaFunding)=>funding==="EU_FUNDS"?{url:SERVICE_ASA_EU_BASE_URL,sha256:SERVICE_ASA_EU_BASE_SHA}:{url:SERVICE_ASA_BASE_URL,sha256:SERVICE_ASA_BASE_SHA};
export async function fetchServiceAsaDraftBase(funding:ServiceAsaFunding="AUTOFINANCED"): Promise<Uint8Array> {
  const source=serviceSource(funding);
  const response=await fetch(source.url,{signal:AbortSignal.timeout(15000),headers:{accept:"application/vnd.oasis.opendocument.text"}});
  if(!response.ok)throw new Error(`La Junta no entrega la plantilla oficial de servicios: HTTP ${response.status}.`);
  const bytes=new Uint8Array(await response.arrayBuffer());
  if(hash(bytes)!==source.sha256)throw new Error("La plantilla descargada no coincide con la versión acreditada.");
  return bytes;
}
const DRAFT = "BORRADOR DE REVISIÓN · NO PUBLICABLE";
const MEDIA = "application/vnd.oasis.opendocument.text";
const hash = (x:Uint8Array) => createHash("sha256").update(x).digest("hex");
const escape = (x:string) => x.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;").replaceAll("'","&apos;");
const eur = (x:number) => new Intl.NumberFormat("es-ES",{minimumFractionDigits:2,maximumFractionDigits:2,useGrouping:"always"}).format(x/100);
const cash = (x:number) => eur(x)+" €";
const rootText = "urn:oasis:names:tc:opendocument:xmlns:";
const drawNs = `xmlns:office="${rootText}office:1.0" xmlns:text="${rootText}text:1.0" xmlns:style="${rootText}style:1.0" xmlns:fo="${rootText}xsl-fo-compatible:1.0" xmlns:table="${rootText}table:1.0"`;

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
function p(line:string,style="P35"){return `<text:p text:style-name="${/^P\d+$/u.test(style)?"__ServiceInserted_"+style:style}">${xmlText(line)}</text:p>`;}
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

type DetailBlock = {heading:string; rows:readonly (readonly [string,string])[]};
type MatrixBlock = {heading:string; headers:readonly string[]; cells:readonly (readonly string[])[]};
type Block = string | DetailBlock | MatrixBlock;
const matrix=(heading:string,headers:readonly string[],cells:readonly (readonly string[])[]):MatrixBlock=>({heading,headers,cells});
function canonical(title:string,caseId:string,subject:string,sections:readonly (readonly [string,readonly Block[]])[],branding?:ServiceEuBranding,prtr=false,pagePerSection=false) {
  let tableCount=0;
  const block=(value:Block)=>{
    if(typeof value==="string")return p(value,"Body");
    if("headers" in value){
      const size=value.headers.length;
      if(size<2||size>3||!value.cells.length||value.cells.some(row=>row.length!==size))throw Error("Tabla narrativa incompleta.");
      const row=(texts:readonly string[],header=false)=>'<table:table-row>'+texts.map((text)=>'<table:table-cell table:style-name="'+(header?"MatrixHeaderCell":"MatrixCell")+'" office:value-type="string">'+p(text,header?"MatrixHeader":/^\d[\d.]*,\d{2} €$/u.test(text)?"MatrixAmount":"MatrixText")+'</table:table-cell>').join("")+'</table:table-row>';
      const columns=size===2?["MatrixColumnTwoLeft","MatrixColumnTwoRight"]:["MatrixColumnThreeFirst","MatrixColumnThreeMiddle","MatrixColumnThreeLast"];
      return p(value.heading,"Task")+'<table:table table:name="NarrativeMatrix'+(++tableCount)+'" table:style-name="MatrixTable">'+columns.map(c=>'<table:table-column table:style-name="'+c+'"/>').join("")+'<table:table-header-rows>'+row(value.headers,true)+'</table:table-header-rows>'+value.cells.map(r=>row(r)).join("")+'</table:table>';
    }
    return p(value.heading,"Task")+value.rows.map(([label,txt])=>
      `<text:p text:style-name="Detail"><text:span text:style-name="Label">${escape(label)}: </text:span>${xmlText(txt)}</text:p>`).join("");
  };
  const heading=(label:string,index:number)=>`<text:h text:style-name="${pagePerSection&&index>0?"SectionNewPage":"Section"}" text:outline-level="${/^\d+\.\d+\./u.test(label)?2:1}">${escape(label)}</text:h>`;
  const body=sections.map(([label,values],index)=>heading(label,index)+values.map(block).join("")).join("");
  const content=`<?xml version="1.0" encoding="UTF-8"?><office:document-content ${drawNs} office:version="1.2"><office:automatic-styles>
<style:style style:name="Status" style:family="paragraph"><style:paragraph-properties fo:margin-bottom="0.35cm" fo:keep-with-next="always"/><style:text-properties fo:font-size="9pt" fo:font-weight="bold" fo:color="#733E22"/></style:style>
<style:style style:name="Title" style:family="paragraph"><style:paragraph-properties fo:margin-bottom="0.21cm" fo:keep-with-next="always"/><style:text-properties fo:font-size="17pt" fo:font-weight="bold" fo:color="#154638"/></style:style>
<style:style style:name="Subject" style:family="paragraph"><style:paragraph-properties fo:margin-bottom="0.18cm" fo:keep-with-next="always"/><style:text-properties fo:font-size="12pt" fo:font-weight="bold"/></style:style>
<style:style style:name="Section" style:family="paragraph"><style:paragraph-properties fo:margin-top="0.33cm" fo:margin-bottom="0.13cm" fo:keep-with-next="always"/><style:text-properties fo:font-size="12pt" fo:font-weight="bold" fo:color="#164f3f"/></style:style>
${pagePerSection?'<style:style style:name="SectionNewPage" style:family="paragraph" style:parent-style-name="Section"><style:paragraph-properties fo:break-before="page" fo:keep-with-next="always"/><style:text-properties fo:font-size="12pt" fo:font-weight="bold"/></style:style>':""}<style:style style:name="Body" style:family="paragraph"><style:paragraph-properties fo:text-align="justify" fo:line-height="112%" fo:margin-bottom="0.14cm" fo:widows="2" fo:orphans="2"/><style:text-properties fo:font-size="${DOCUMENT_BODY_FONT_SIZE_PT}pt" fo:hyphenate="false"/></style:style>
<style:style style:name="Task" style:family="paragraph"><style:paragraph-properties fo:margin-top="0.22cm" fo:margin-bottom="0.10cm" fo:keep-with-next="always" fo:margin-left="0.32cm"/><style:text-properties fo:font-weight="bold"/></style:style>
<style:style style:name="Detail" style:family="paragraph" style:parent-style-name="Body"><style:paragraph-properties fo:margin-left="0.32cm" fo:margin-bottom="0.08cm"/></style:style>
<style:style style:name="Label" style:family="text"><style:text-properties fo:font-weight="bold"/></style:style>
<style:style style:name="MatrixTable" style:family="table"><style:table-properties style:width="17cm" table:align="margins" fo:margin-bottom="0.22cm"/></style:style>
<style:style style:name="MatrixColumnTwoLeft" style:family="table-column"><style:table-column-properties style:column-width="6cm"/></style:style>
<style:style style:name="MatrixColumnTwoRight" style:family="table-column"><style:table-column-properties style:column-width="11cm"/></style:style>
<style:style style:name="MatrixColumnThreeFirst" style:family="table-column"><style:table-column-properties style:column-width="4cm"/></style:style>
<style:style style:name="MatrixColumnThreeMiddle" style:family="table-column"><style:table-column-properties style:column-width="6cm"/></style:style>
<style:style style:name="MatrixColumnThreeLast" style:family="table-column"><style:table-column-properties style:column-width="7cm"/></style:style>
<style:style style:name="MatrixHeaderCell" style:family="table-cell"><style:table-cell-properties fo:background-color="#e6e6e6" fo:border="0.5pt solid #767676" fo:padding="0.13cm"/></style:style>
<style:style style:name="MatrixCell" style:family="table-cell"><style:table-cell-properties fo:border="0.5pt solid #767676" fo:padding="0.13cm"/></style:style>
<style:style style:name="MatrixHeader" style:family="paragraph"><style:paragraph-properties fo:margin-bottom="0cm"/><style:text-properties fo:font-weight="bold" fo:font-size="${DOCUMENT_BODY_FONT_SIZE_PT}pt" fo:hyphenate="false"/></style:style>
<style:style style:name="MatrixText" style:family="paragraph" style:parent-style-name="Body"><style:paragraph-properties fo:text-align="start" fo:margin-bottom="0cm"/><style:text-properties fo:font-size="${DOCUMENT_BODY_FONT_SIZE_PT}pt" fo:hyphenate="false"/></style:style>
<style:style style:name="MatrixAmount" style:family="paragraph" style:parent-style-name="MatrixText"><style:paragraph-properties fo:text-align="end"/></style:style>

</office:automatic-styles><office:body><office:text>${p(DRAFT,"Status")}${prtr?p("Plan de Recuperación, Transformación y Resiliencia - Financiado por la Unión Europea – NextGenerationEU","Body"):""}${p(title,"Title")}${p(subject,"Subject")}${p("Expediente: "+caseId,"Body")}${body}</office:text></office:body></office:document-content>`;
  const styles=`<?xml version="1.0" encoding="UTF-8"?><office:document-styles ${drawNs} office:version="1.2"><office:styles><style:default-style style:family="paragraph"><style:text-properties fo:font-size="${DOCUMENT_BODY_FONT_SIZE_PT}pt" fo:hyphenate="false" fo:font-family="Liberation Sans" fo:language="es" fo:country="ES"/></style:default-style><style:style style:name="Footer" style:family="paragraph"><style:paragraph-properties fo:text-align="end"/><style:text-properties fo:font-size="8pt" fo:color="#4A4A4A"/></style:style></office:styles><office:automatic-styles><style:page-layout style:name="A4"><style:page-layout-properties fo:page-width="21cm" fo:page-height="29.7cm" style:print-orientation="portrait" fo:margin="2cm"/></style:page-layout></office:automatic-styles><office:master-styles><style:master-page style:name="Standard" style:page-layout-name="A4"><style:footer><text:p text:style-name="Footer">NO PUBLICABLE · <text:page-number text:select-page="current">1</text:page-number></text:p></style:footer></style:master-page></office:master-styles></office:document-styles>`;
  const manifest=`<?xml version="1.0" encoding="UTF-8"?><manifest:manifest xmlns:manifest="${rootText}manifest:1.0" manifest:version="1.2"><manifest:file-entry manifest:full-path="/" manifest:media-type="${MEDIA}" manifest:version="1.2"/><manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/><manifest:file-entry manifest:full-path="styles.xml" manifest:media-type="text/xml"/></manifest:manifest>`;
  const entry=(name:string,value:string,method:0|8):OdtZipEntry=>({name,bytes:Buffer.from(value),method,modTime:0,modDate:33,externalAttributes:0});
  const entries=applyDocumentTypographyEntries([entry("mimetype",MEDIA,0),entry("content.xml",content,8),entry("styles.xml",styles,8),entry("META-INF/manifest.xml",manifest,8)],["Body","Detail"]);
  return writeOdtZip(branding?applyServiceEuBranding(entries,branding):entries);
}

/** Editable intermediate form. This is not the official PCAP or a substitute
 * for its Annex V; a multi-lot package stays blocked until all clauses align. */
export function renderServiceLotOfferForms(record:UniversalEvidenceRecord){
  const review=serviceLotOfferState(record.fields);
  if(!review.formsReady||!review.values)throw Error("Fichas por lote pendientes, desactualizadas o con ofertas integradoras aún sin materializar.");
  const v=review.values,termState=serviceLotConditionsState(record.fields);
  const sections: Array<readonly [string,readonly Block[]]>=[];
  const general=[
    "Documento de trabajo para trasladar al Anexo V del modelo oficial. No es el PCAP aprobado ni habilita la presentación de ofertas.",
    "Máximo de lotes a los que se puede licitar: "+v.maxOfferableLots+". Máximo adjudicable: "+v.maxAwardableLots+".",
    ...(v.restrictionJustification?[v.restrictionJustification]:[]),...(v.allocationRule?[v.allocationRule]:[]),
    "No se admiten ofertas integradoras. Cada lote tiene su propia ficha. Los importes se expresan sin IVA y corresponden al periodo inicial completo del lote.",
  ];
  const money=(cents:number)=>cash(cents).replace(" €","\u00a0€");
  for(const lot of review.lots){
    const row=v.rows.find(r=>r.lotId===lot.id)!;
    sections.push([lot.name+" ("+lot.id+")",[
      "Expediente: "+record.caseId+".", "Título: "+text(record,"object")+".",lot.description, "CPV: "+lot.cpvs.join(", ")+".",...general,termState.current?"Plazo inicial validado del lote: "+termState.values!.rows.find(r=>r.lotId===lot.id)!.durationMonths+" meses.":"Pendiente: confirmar plazo inicial de este lote; máximo global "+integer(record,"durationMonths",1)+" meses.",
      "Base máxima del lote sin IVA: "+money(lot.economics!.initialNetCents)+". IVA del presupuesto: "+money(lot.economics!.vatCents)+". PBL con IVA: "+money(lot.pblVatIncludedCents!)+".",
      "D./D.ª ______________________________, con DNI ____________, actuando en nombre propio o en representación de la entidad ______________________________, con NIF ____________ y en calidad de ______________________________.",
      {heading:"Oferta económica independiente (sobre electrónico único)",headers:["Prestación","Cantidad de referencia y límite máximo sin IVA","Importe ofertado sin IVA"],cells:row.components.map(c=>[c.label,c.mode==="UNIT"?"Cantidad estimada: "+c.quantity+"; unidad: "+c.unit+"; máximo: "+money(c.rateCents!)+" por unidad": "Tanto alzado: "+money(c.amountCents),c.mode==="UNIT"?"Precio por unidad: __________ €":"Importe fijo: __________ €"])},
      "Total ofertado sin IVA en cifra: __________ €; en letra: ______________________________. Sume los importes fijos y las cantidades del periodo inicial multiplicadas por los precios unitarios ofertados. No exceda el máximo de cada prestación ni la base del lote.",
      "IVA de la oferta, en partida independiente: __________ €. Total con IVA: __________ €.",
      "Lugar, fecha y firma de la persona licitadora: ______________________________.",
      termState.current?"Los criterios automáticos y sus campos de oferta constan en la terna integrada de revisión. Esta ficha es exclusivamente económica.":"Los criterios automáticos de calidad, si proceden, se incorporarán una vez validados específicamente para este lote.",
    ]]);
  }
  const bytes=applyDocumentEditorialState(canonical("FICHAS DE OFERTA ECONÓMICA POR LOTES",record.caseId,text(record,"object"),sections,undefined,false,true),"DRAFT",[{text:"Los criterios automáticos de calidad, si proceden, se incorporarán una vez validados específicamente para este lote.",state:"PENDING"},{text:"Pendiente: confirmar plazo inicial de este lote; máximo global "+integer(record,"durationMonths",1)+" meses.",state:"PENDING"}]);
  return {bytes,sha256:hash(bytes),fileName:"FICHAS_OFERTA_LOTES_NO_PUBLICABLE.odt"};
}

/** Use the same canon as the supply templates. No ad-hoc numbering or omitted common sections. */
function serviceCanonicalSections(document:CanonicalNonPcapDocument,contents:Readonly<Record<string,readonly Block[]>>) {
  const sections=canonicalMemoryPptStructure({document,family:"SERVICE"});
  if(Object.keys(contents).length!==sections.length||sections.some(section=>!contents[section.id]?.length))
    throw new Error("Cobertura incompleta de los epígrafes del "+document+".");
  return sections.map(section=>[`${section.number}. ${section.title}`,contents[section.id]!] as const);
}

/** The lot-specific draft is a distinct source-backed path. No single-lot
 * defaults or unresolved global administrative decisions are inherited by analogy. */
function serviceLotDocumentFacts(record:UniversalEvidenceRecord){
 const review=serviceLotOfferState(record.fields),conditions=serviceLotConditionsState(record.fields);
 if(!review.formsReady||!review.values||!conditions.current||!conditions.values)throw Error("Valide las fichas económicas y las condiciones específicas de todos los lotes; no se generará una terna desactualizada.");
 const offers=review.values,terms=conditions.values;
 const lots=review.lots.map(l=>{
  const t=terms.rows.find(row=>row.lotId===l.id)!,components=offers.rows.find(row=>row.lotId===l.id)!.components;
  const label="Lote ["+l.id+"]";
  const line=(name:string,value:string)=>label+" · "+name+": "+value;
  const duration=line("Plazo inicial",t.durationMonths+" meses desde "+t.start+".");
  const extension=line("Prórroga",t.extensionMonths?t.extensionMonths+" meses.":"No prevista.");
  const location=line("Lugar de ejecución",t.location);
  const scope=line("Objeto",l.description);
  const economics=line("PBL",cash(l.pblVatIncludedCents!)+" con IVA; base "+cash(l.economics!.initialNetCents)+"; IVA "+cash(l.economics!.vatCents)+".");
  const estimated=line("VE",cash(l.economics!.estimatedValueCents)+" sin IVA; inicial "+cash(l.economics!.initialNetCents)+"; prórrogas "+cash(l.economics!.extensionsCents)+"; modificaciones "+cash(l.economics!.modificationsCents)+"; opciones "+cash(l.economics!.optionsCents)+"; otros "+cash(l.economics!.otherCents)+".");
  const price=line("Precio",t.pricePoints+" puntos. "+t.priceFormula);
  const quality=t.quality.map((q,i)=>line("Criterio "+(i+1),q.name+": "+q.points+" puntos. "+q.method+" Vinculación: "+q.link+" Acreditación: "+q.proof+" Dato de oferta: "+q.offerInput+"."));
  const taskLines=t.tasks.map((task,i)=>({
    scope:line("Tarea "+(i+1)+" · alcance",task.name+". "+task.method),
    deadline:line("Tarea "+(i+1)+" · plazo",lotDeadline(task)),
    frequency:line("Tarea "+(i+1)+" · frecuencia",task.frequency),
    proof:line("Tarea "+(i+1)+" · evidencia",task.proof),
    acceptance:line("Tarea "+(i+1)+" · conformidad",task.acceptance),
    means:line("Tarea "+(i+1)+" · medios",task.means),
  }));
  const obligations=t.obligations.map((o,i)=>({
    duty:line("Obligación "+(i+1)+" · "+o.name,o.obligation),
    link:line("Obligación "+(i+1)+" · vinculación",o.link),
    proof:line("Obligación "+(i+1)+" · comprobación",o.verification),
    effect:line("Obligación "+(i+1)+" · consecuencia",lotEffect(o)),o
  }));
  const payment=components.map((c,i)=>line("Abono "+(i+1)+" · "+c.label,c.paymentCondition));
  const priceParts=components.map((c,i)=>line("Prestación "+(i+1)+" · "+c.label,c.mode==="UNIT"?"Cantidad estimada "+c.quantity+" "+c.unit+"; máximo unitario "+cash(c.rateCents!)+"; importe inicial "+cash(c.amountCents)+".":"Tanto alzado: "+cash(c.amountCents)+"."));
  return {l,t,label,line,duration,extension,location,scope,economics,estimated,price,quality,taskLines,obligations,payment,priceParts,components};
 });
 return {lots,offers,terms,preferenceText:terms.preference?"Cuando se precise aplicar la preferencia validada, se declarará una sola vez en la declaración quinta del Anexo II, indicando el orden de los lotes ofertados. No constituye un criterio de desempate entre licitadores de un mismo lote.":"No se exigirá un orden de preferencia adicional."};
}
type LotDocs=readonly {kind:string;bytes:Uint8Array}[];
const plainXml=(s:string)=>s.replace(/<text:line-break\s*\/>/gu," ").replace(/<text:s(?:\s[^>]*)?\/>/gu," ").replace(/<[^>]+>/gu,"").replace(/&(?:amp|lt|gt|quot|apos);/gu,x=>({"&amp;":"&","&lt;":"<","&gt;":">","&quot;":'"',"&apos;":"'"}[x]??x)).replace(/\s+/gu," ").trim();
/** Read actual ODT paragraphs, not renderer inputs or self-reported manifest.
 * Each lot-scoped label/value is independently verified in its intended piece. */
export function auditServiceLotDraft(record:UniversalEvidenceRecord,docs:LotDocs){
 const {lots}=serviceLotDocumentFacts(record),issues:string[]=[];
 const expected=lots.flatMap(l=>[
  ...[l.duration,l.extension,l.location,...l.taskLines.flatMap(t=>[t.deadline,t.proof,t.acceptance]),...l.obligations.flatMap(o=>[o.duty,o.proof])].map(line=>({line,kinds:["PCAP","MEMORIA","PPT"]})),
  ...[l.price,...l.quality,l.economics,l.estimated,...l.obligations.map(o=>o.effect),...l.payment,...l.priceParts].map(line=>({line,kinds:["PCAP","MEMORIA"]})),
  ...l.taskLines.flatMap(t=>[t.scope,t.frequency,t.means]).map(line=>({line,kinds:["PPT"]})),
 ]);
 const contents=new Map(docs.map(doc=>[doc.kind,(()=>{const raw=readOdtZip(doc.bytes).find(x=>x.name==="content.xml");if(!raw)throw Error("ODT sin content.xml: "+doc.kind);const xml=Buffer.from(raw.bytes).toString();return physicalParagraphs(xml).map(row=>plainXml(xml.slice(row.start,row.end)));})()]));
 for(const e of expected)for(const kind of e.kinds){
  const line=plainXml(escape(e.line)),prefix=line.split(": ")[0]+": ",actual=(contents.get(kind)??[]).filter(p=>p.startsWith(prefix));
  if(actual.length!==1||actual[0]!==line)issues.push(kind+" · "+prefix+"no coincide con la evidencia validada.");
 }
 for(const kind of ["PCAP","MEMORIA","PPT"])if(!contents.has(kind))issues.push("Falta "+kind+".");
 const pcap=docs.find(d=>d.kind==="PCAP"),preference=serviceLotDocumentFacts(record).terms.preference;
 let annexChecks=0;
 if(pcap){
  const ps=contents.get("PCAP")??[],ii=ps.lastIndexOf("ANEXO II"),v=ps.lastIndexOf("ANEXO V"),vi=ps.lastIndexOf("ANEXO VI");
  const section=ps.slice(ii,v),model=ps.slice(v,vi>v?vi:undefined);
  const x=Buffer.from(readOdtZip(pcap.bytes).find(e=>e.name==="content.xml")!.bytes).toString();
  const table=/<table:table table:name="Tabla6"[^>]*>[\s\S]*?<\/table:table>/u.exec(x)?.[0];
  annexChecks++;
  if(ii<0||v<=ii||(preference?(!table||!section.some(t=>t.includes("Consigne un rango distinto"))):!!table))issues.push("PCAP · Anexo II: declaración de preferencias incoherente.");
  if(preference&&table){
   const rows=[...table.matchAll(/<table:table-row(?=[ >])[^>]*>[\s\S]*?<\/table:table-row>/gu)];
   if(rows.length!==lots.length+1)issues.push("PCAP · Anexo II: número de filas de preferencia incorrecto.");
   for(let i=0;i<lots.length;i++){annexChecks++;const cells=[...(rows[i+1]?.[0]??"").matchAll(/<table:table-cell(?=[ >])[^>]*>[\s\S]*?<\/table:table-cell>/gu)].map(c=>plainXml(c[0]));if(cells[0]!==lots[i]!.l.id||cells[1]!==lots[i]!.l.name||cells[2]!=="")issues.push("PCAP · Anexo II: fila "+lots[i]!.label+" incorrecta o preferencia rellenada por la Administración.");}
  }
  for(const l of lots){
   const start=model.findIndex(s=>s===l.label+" · "+l.l.name),stop=model.findIndex((s,i)=>i>start&&lots.some(other=>s===other.label+" · "+other.l.name)),part=model.slice(start,stop<0?undefined:stop);
   annexChecks++;
   if(start<0||!part.some(s=>s.includes("Total de la oferta sin IVA"))||!part.some(s=>s.includes("periodo inicial de este lote: "+l.t.durationMonths+" meses")))issues.push("PCAP · Anexo V "+l.label+": falta ficha de oferta o plazo propio.");
   for(const q of l.t.quality){annexChecks++;if(!part.some(s=>s.includes(q.name+" · "+q.offerInput)))issues.push("PCAP · Anexo V "+l.label+": falta dato de oferta "+q.name);}
  }
 }
 return {checks:expected.reduce((n,x)=>n+x.kinds.length,0)+annexChecks,issues,productionReady:false as const};
}
export function generateServiceAsaLotDraft(record:UniversalEvidenceRecord,source:Uint8Array){
 const data=serviceLotDocumentFacts(record),{lots,offers,terms,preferenceText}=data,caseId=record.caseId;
 const funding=confirmed(record,"economic.fundingSource");if(!isServiceAsaFunding(funding))throw Error("Financiación no acreditada.");
 const official=serviceSource(funding);if(hash(source)!==official.sha256)throw Error("La plantilla no coincide con el modelo oficial acreditado.");
 if(!/^EXP-[A-Za-z0-9-]{8,80}$/.test(caseId))throw Error("Identificador de expediente inválido.");
 const eu=funding==="EU_FUNDS"?parseServiceAsaEuFunding(confirmed(record,"service.asaEuFunding")):undefined,branding=eu?prepareServiceEuBranding(eu):undefined;
 const obj=text(record,"object"),title=editorial(record,"service.documentTitle")||obj;
 const value=(key:string,label:string)=>{const x=annexConfirmed(record.fields,key);return typeof x==="string"&&x.trim()?x.trim():"Pendiente: "+label+"."};
 const authority=value("administrative.contractingAuthority","órgano de contratación"),locality=value("technical.executionLocality","localidad principal");
 const need=value("need","justificación de la necesidad"),ownMeans=value("service.insufficiencyOfOwnMeansJustification","insuficiencia de medios propios");
 const base=integer(record,"baseTenderBudgetCents",1),vat=integer(record,"economic.initialVatAmountCents"),gross=integer(record,"economic.initialPblVatIncludedCents",1),ve=integer(record,"economic.legalEstimatedValueCents",1);
 const maxOffer="Máximo de lotes a los que se puede licitar: "+offers.maxOfferableLots+".";
 const maxAward="Máximo de lotes adjudicables a una misma persona licitadora: "+offers.maxAwardableLots+".";
 const allocation=offers.allocationRule?"Regla objetiva de asignación validada: "+offers.allocationRule:"No procede una regla adicional para un exceso de adjudicaciones.";
 const limits=[maxOffer,maxAward,...(offers.restrictionJustification?[offers.restrictionJustification]:[]),allocation,preferenceText,"Ofertas integradoras: no admitidas."];
 const pending=["Pendiente: revisión de todos los restantes epígrafes del Anexo I y anexos aplicables. No reutilizar opciones de la plantilla como decisiones.",
  "Pendiente: acreditar anualidades, costes laborales, tramitación, habilitación, reservas, variantes, garantías, subrogación, modificaciones y opciones, revisión de precios, protección de datos, ENS, penalidades generales, órgano competente y restantes obligaciones aplicables en sus pasos de origen.",
  "Pendiente: comprobar los criterios de comparación entre ofertas, fórmulas, proporcionalidad de obligaciones y encaje jurídico específico por lote. No se autoriza publicación ni adjudicación.",
  ...(branding?.pending??[])];
 const entries=readOdtZip(source),file=entries.find(x=>x.name==="content.xml");if(!file)throw Error("Falta content.xml del modelo oficial.");
 const xml=Buffer.from(file.bytes).toString(),paragraphs=physicalParagraphs(xml);
 const style=eu?"Normal":"P126";
 const ps=(lines:readonly string[])=>lines.map(x=>p(x,style)).join("");
 const changes:Change[]=[];
 const map=(n:number)=>{if(!eu)return n;if(n<=15)return n-1;if(n>=617&&n<=718)return n+46;if(n>=723&&n<=750)return n+50;if(n>=752&&n<=889)return n+51;if(n>=912&&n<=944)return n+55;if(n===1104)return 1158;if(n>=1219&&n<=1239)return n+51;throw Error("Ancla europea sin acreditar: "+n);};
 function set(at:number,lines:readonly string[],through=at){changes.push({index:map(at),through:map(through),apply:()=>ps(lines)});}
 function insert(at:number,lines:readonly string[]){changes.push({index:map(at),apply:original=>original+ps(lines)});}
 insert(3,[DRAFT,...pending]);insert(7,[caseId]);insert(9,[title]);insert(11,[locality]);insert(15,[text(record,"cpvMain")]);
 set(617,["TÍTULO DEL CONTRATO: "+title]);set(618,["EXPEDIENTE: "+caseId]);set(619,["LOCALIDAD: "+locality]);
 set(624,["Objeto del contrato: "+obj]);set(625,["CPV principal: "+text(record,"cpvMain")]);
 set(629,["División en lotes: Sí.",...lots.flatMap(l=>[l.label+" · "+l.l.name,l.scope,l.line("CPV",l.l.cpvs.join(", "))]),"Justificación de la no división: no procede, el contrato se divide en lotes.",...limits],651);
 set(678,["Importe total (IVA excluido): "+cash(base)+".","Importe del IVA: "+cash(vat)+".","Importe total (IVA incluido): "+cash(gross)+".",...lots.map(l=>l.economics)],680);
 set(683,["Pendiente: acreditar desglose de costes directos, indirectos y laborales por lote."],684);
 set(702,["Valor estimado del contrato: "+cash(ve)+" sin IVA.","Método de cálculo: suma de los componentes validados por lote conforme al art. 101 LCSP.",...lots.map(l=>l.estimated)],703);
 set(707,["Sistema de determinación del precio por lote:",...lots.flatMap(l=>l.priceParts)]);
 set(723,["Plazo total: "+integer(record,"durationMonths",1)+" meses, máximo inicial del expediente. Plazos propios de los lotes:",...lots.flatMap(l=>[l.duration,l.location])],724);
 insert(725,lots.flatMap(l=>l.taskLines.map(t=>t.deadline)));
 set(726,["Prórrogas diferenciadas:",...lots.map(l=>l.extension)],727);
 set(736,["Órgano de contratación: "+authority]);
 const guided=readServiceGuidedPcap(record.fields),tender=readServiceTenderDecisions(record.fields);
 if(guided.mode)set(749,[guided.mode==="ORDINARIA"?"Tramitación ordinaria.":"Tramitación urgente. Resolución: "+(guided.urgencyDate||"pendiente de acreditar fecha.")],750);
 if(tender.options?.mesa)set(752,["Mesa de contratación: "+(tender.options.mesa==="YES"?"Sí":"No")+"."]);
 if(tender.options?.variants==="NO")set(754,["Variantes: no admitidas."]);
 if(eu)changes.push({index:766,through:768,apply:()=>ps(serviceAsaEuFundingLines(eu))});
 set(795,["Criterio único de coste: se determina por lote.",...lots.map(l=>l.line("Criterio único",l.t.quality.length?"No.":"Sí. "+l.t.singleJustification))]);
 set(798,lots.flatMap(l=>[l.price,...l.quality]),800);
 set(805,["La oferta se cumplimentará por lote conforme al Anexo V. "+preferenceText,...lots.flatMap(l=>l.t.quality.map(q=>l.line("Acreditación de "+q.name,q.proof)))],807);
 insert(811,lots.map(l=>l.line("Ofertas anormalmente bajas",l.t.abnormal)));
 set(819,lots.map(l=>l.line("Desempate en el mismo lote",l.t.tieBreak)),820);
 // Preserve the model's special data/ENS clauses, but do not assume their applicability.
 set(825,["Condiciones especiales de ejecución de carácter social, ambiental u otro orden, por lote:",...lots.flatMap(l=>l.obligations.flatMap(o=>[o.duty,o.link,o.proof]))]);
 set(838,["Otras condiciones generales de ejecución: pendiente de confirmar en el recorrido."]);
 set(843,lots.flatMap(l=>l.obligations.filter(o=>o.o.effect==="ESSENTIAL").map(o=>o.effect)).concat(["Pendiente: comprobar obligaciones esenciales de carácter general."]),844);
 set(847,lots.flatMap(l=>l.obligations.filter(o=>o.o.effect==="SERIOUS").map(o=>o.effect)).concat(["Pendiente: comprobar otras infracciones graves generales."]),848);
 set(850,["Penalidades de las condiciones especiales por lote:",...lots.flatMap(l=>l.obligations.filter(o=>o.o.effect==="PENALTY").map(o=>o.effect)),"Pendiente: comprobar penalidades generales y su acumulación."],851);
 insert(840,lots.flatMap(l=>l.obligations.filter(o=>o.o.effect==="GENERAL").map(o=>o.effect)));
 set(912,["Penalidades por incumplimiento de obligaciones ambientales, sociales o laborales: pendiente de confirmar.","Supuestos y penalidades específicas: pendiente de confirmar en Condiciones especiales."],913);
 set(918,["Régimen de abono por prestación:",...lots.flatMap(l=>l.payment)],919);
 set(921,["Pendiente: validar plazo administrativo para aprobar la conformidad.",...lots.flatMap(l=>l.taskLines.flatMap(t=>[t.proof,t.acceptance]))]);
 // The original Annex II has only two blank rows: materialize the identified lots, never their preference.
 changes.push({index:map(1104),apply:original=>{
  // The ordinal is an actual ODF sequence field. Removing it renumbers Sexto and the rest when LibreOffice opens the PCAP.
  const seq=/<text:sequence\b[^>]*text:ref-name="refLetras4"[^>]*>Quinto<\/text:sequence>/u.exec(original)?.[0];
  if(!seq)throw Error("No se reconoce la numeración oficial de la declaración quinta.");
  const wording=terms.preference?preferenceText+" Consigne un rango distinto para cada lote al que licite; deje sin rango los no ofertados.":"No procede declaración de orden de preferencia de lotes.";
  return '<text:p text:style-name="'+(terms.preference?"CI_LotPreferencePage":style)+'">'+seq+'.- '+xmlText(wording)+'</text:p>';
 }});
 const offerBody=lots.map(l=>[
  "EXPEDIENTE: "+caseId,"TÍTULO: "+title,l.label+" · "+l.l.name,"Proposición económica independiente para este lote. "+preferenceText,
  "D./D.ª ____________________, DNI __________, en nombre propio o representación de ____________________, NIF __________, en calidad de ____________________.",
  ...l.components.map(c=>c.mode==="UNIT"?c.label+" · Cantidad estimada: "+c.quantity+" "+c.unit+"; máximo "+cash(c.rateCents!)+" / "+c.unit+"; precio unitario ofertado sin IVA (letra y cifra): ____________________ €."+ "":c.label+" · máximo "+cash(c.amountCents)+"; importe fijo ofertado sin IVA (letra y cifra): ____________________ €."),
  "Total de la oferta sin IVA (letra y cifra): ____________________ €. Suma de importes fijos y cantidades estimadas multiplicadas por la tarifa ofertada; las cantidades estimadas no garantizan consumo. IVA como partida independiente: ____________________ €. Total con IVA: ____________________ €.",
  ...l.t.quality.map(q=>q.name+" · "+q.offerInput+": ____________________. Acreditación: "+q.proof+"."),
  "Las cantidades estimadas se aplican al periodo inicial de este lote: "+l.t.durationMonths+" meses. Los precios unitarios no podrán superar los máximos previstos. La valoración se realizará según el apartado 7 del Anexo I.","Lugar, fecha y firma: ____________________."
 ]);
 changes.push({index:map(1219),through:map(1239),apply:()=>offerBody.map((lines,i)=>(i?'<text:h text:style-name="CI_LotOfferPage" text:outline-level="3">ANEXO V · PROPOSICIÓN ECONÓMICA</text:h>':"")+ps(lines)).join("")});
 // Only exact official administrative headers after Annex II, excluding the range rebuilt above.
 const annexStart=eu?1137:1083;
 for(let i=annexStart;i<paragraphs.length;i++){
  if(i>=map(1219)&&i<=map(1239))continue;
  const row=paragraphs[i]!,visible=plainXml(xml.slice(row.start,row.end));
  if(/^EXPEDIENTE:\s*_{3,}$/u.test(visible))changes.push({index:i,apply:()=>ps(["EXPEDIENTE: "+caseId])});
  if(/^TÍTULO:\s*_{3,}$/u.test(visible))changes.push({index:i,apply:()=>ps(["TÍTULO: "+title])});
 }
 let output=xml;
 for(const c of changes.sort((a,b)=>b.index-a.index)){const row=paragraphs[c.index],end=paragraphs[c.through??c.index]?.end;if(!row||end===undefined)throw Error("Ancla de lotes ausente: "+c.index);output=output.slice(0,row.start)+c.apply(xml.slice(row.start,end))+output.slice(end);}
 output=replaceTableRows(output,'table:name="Tabla6"',terms.preference?lots.map(l=>[l.l.id,l.l.name,""]):[],style);
 output=output.replace(/text:style-name="__ServiceInserted_(P\d+)"/gu,(_,name)=>'text:style-name="'+name+'"');
 const rendered=entries.map(e=>e.name==="content.xml"?{...e,bytes:Buffer.from(output)}:e);
 if(computeOdtStyleFingerprint(rendered)!==computeOdtStyleFingerprint(entries))throw Error("Se alteraron estilos de la fuente oficial.");
 const paged=rendered.map(e=>e.name==="content.xml"?{...e,bytes:Buffer.from(Buffer.from(e.bytes).toString().replace("</office:automatic-styles>",'<style:style style:name="CI_LotOfferPage" style:family="paragraph" style:parent-style-name="'+style+'"><style:paragraph-properties fo:break-before="page" fo:keep-with-next="always"/><style:text-properties fo:font-weight="bold" fo:font-size="10.5pt" fo:hyphenate="false"/></style:style><style:style style:name="CI_LotPreferencePage" style:family="paragraph" style:parent-style-name="'+style+'"><style:paragraph-properties fo:break-before="page" fo:keep-with-next="always"/><style:text-properties fo:font-size="10.5pt" fo:hyphenate="false"/></style:style></office:automatic-styles>'))}:e);
 const overlay=applyEqualPayLegalOverlay(paged,"SERVICE",official.sha256,undefined);
 const pcap=writeOdtZip(applyDocumentTypographyEntries(branding?applyServiceEuBranding(overlay,branding):overlay,["Text_20_body","Normal"],["Tabla6"]));
 const common=(key:string,label:string)=>[value(key,label)];
 const m:Record<string,readonly Block[]>={
 BACKGROUND_COMPETENCE:[authority,...common("administrative.promotingUnit","unidad promotora"),...common("service.competenceBasis","competencia y delegación")],
 NEED_SUITABILITY:[need,...lots.map(l=>l.scope)],INSUFFICIENCY_OF_MEANS:[ownMeans],
 OBJECT_NATURE_CPV:[obj,...lots.flatMap(l=>[l.scope,l.line("CPV",l.l.cpvs.join(", "))])],
 LOTS:[...limits,...lots.map(l=>l.label+" · "+l.l.name)],
 BUDGET_PRICE:["PBL total: "+cash(gross)+".",...lots.flatMap(l=>[l.economics,...l.priceParts])],
 ESTIMATED_VALUE:["VE global: "+cash(ve)+".",...lots.map(l=>l.estimated)],
 FUNDING_ANNUALITIES:[funding==="AUTOFINANCED"?"Financiación propia.":serviceAsaEuFundingLines(eu!).join(" "), "Pendiente: anualidades y costes laborales desglosados."],
 DURATION_EXTENSIONS:lots.flatMap(l=>[l.duration,l.extension,l.location,...(l.t.durationJustification?[l.t.durationJustification]:[]),...l.taskLines.map(t=>t.deadline)]),
 PROCEDURE_PROCESSING:["Modalidad abreviada; VE agregado inferior a 60.000 € y criterios automáticos declarados. Pendiente comprobar demás requisitos legales.",...common("processing.processingType","tramitación del expediente"),...limits],
 CAPACITY_SOLVENCY:[...common("criteria.economicSolvency","solvencia económica"),...common("criteria.technicalSolvency","solvencia técnica"),"Pendiente: habilitación y reserva por lote."],
 AWARD_CRITERIA:lots.flatMap(l=>[l.price,l.t.priceJustification,...l.quality,...(l.t.singleJustification?[l.t.singleJustification]:[]),l.line("Anormalidad",l.t.abnormal),l.line("Desempate",l.t.tieBreak)]),
 GUARANTEES:common("guarantees.definitiveGuaranteeRegime","garantías"),
 SPECIAL_EXECUTION:lots.flatMap(l=>l.obligations.flatMap(o=>[o.duty,o.link,o.proof,o.effect])),
 SUBCONTRACTING_ASSIGNMENT:common("execution.assignmentRegime","subcontratación y cesión"),
 MODIFICATIONS:["Se refleja el desglose del VE; pendiente justificar las modificaciones y opciones concretas por lote."],
 PRICE_REVISION:common("economic.priceRevisionRegime","revisión de precios"),
 MANAGEMENT_EXECUTION_PAYMENT:[...common("administrative.contractManager","responsable del contrato"),...lots.flatMap(l=>[...l.payment,...l.taskLines.flatMap(t=>[t.proof,t.acceptance])])],
 DATA_SECURITY:common("dataProtection.processingScenario","protección de datos y ENS por lote"),
 CONCLUSION_PROPOSAL:[DRAFT,...pending]};
 const ppt:Record<string,readonly Block[]>={
 TECHNICAL_OBJECT_SCOPE:[obj,...lots.map(l=>l.scope)],
 TECHNICAL_MANAGEMENT:common("administrative.contractManager","interlocución técnica"),
 TERM_LOCATION_DELIVERY:lots.flatMap(l=>[l.duration,l.extension,l.location,...l.taskLines.map(t=>t.deadline)]),
 MINIMUM_TECHNICAL_REQUIREMENTS:lots.flatMap(l=>l.taskLines.map(t=>t.scope)),
 PERSONNEL_MATERIAL_MEANS:lots.flatMap(l=>l.taskLines.map(t=>t.means)),
 SERVICE_PERSONNEL_SUBROGATION:["Pendiente: verificar régimen de organización y subrogación por lote. No incorporar datos personales del personal por defecto."],
 COORDINATION_QUALITY:lots.flatMap(l=>l.taskLines.flatMap(t=>[t.frequency,t.proof])),
 RECEPTION_CONFORMITY:lots.flatMap(l=>l.taskLines.map(t=>t.acceptance)),
 TECHNICAL_OBLIGATIONS:lots.flatMap(l=>l.obligations.flatMap(o=>[o.duty,o.proof])),
 WARRANTY_SUPPORT:common("guarantees.warrantyPeriodRegime","garantía y soporte"),
 INFORMATION_SECURITY:common("dataProtection.processingScenario","protección de datos y seguridad"),
 ENVIRONMENT_WASTE:["Las obligaciones sociales y ambientales se verifican según el apartado 8 de este PPT y el PCAP. No se confunden con criterios de adjudicación."],
 TECHNICAL_DOCUMENTATION_ANNEXES:["Los criterios de adjudicación y puntuaciones se recogen exclusivamente en el PCAP y se motivan en la Memoria; no se incluyen como mínimos técnicos en el PPT.",...common("service.technicalAnnexes","anexos técnicos adicionales"),...pending]};
 const docs=[{kind:"PCAP",name:"PCAP_BORRADOR.odt",bytes:pcap},{kind:"MEMORIA",name:"MEMORIA_BORRADOR.odt",bytes:canonical("MEMORIA JUSTIFICATIVA DEL CONTRATO DE SERVICIOS",caseId,title,serviceCanonicalSections("MEMORY",m),branding,eu?.prtr)},{kind:"PPT",name:"PPT_BORRADOR.odt",bytes:canonical("PLIEGO DE PRESCRIPCIONES TÉCNICAS DEL CONTRATO DE SERVICIOS",caseId,title,serviceCanonicalSections("PPT",ppt),branding,eu?.prtr)}];
 // Explicit pending lines in the targeted draft (not blank bidder ranks or prices).
 const marks:DocumentReviewMark[]=[{text:EQUAL_PAY_PENDING_TEXT,state:"PENDING"},...pending.map(text=>({text,state:"PENDING" as const})),...Object.values(m).concat(Object.values(ppt)).flatMap(lines=>lines.filter((x):x is string=>typeof x==="string"&&x.startsWith("Pendiente:")).map(text=>({text,state:"PENDING" as const}))),{text:DRAFT,state:"PROPOSAL"}];
 const pcXml=Buffer.from(readOdtZip(pcap).find(e=>e.name==="content.xml")!.bytes).toString();
 const pp=physicalParagraphs(pcXml).map(row=>plainXml(pcXml.slice(row.start,row.end)));
 const ai=pp.lastIndexOf("ANEXO I"),aii=pp.lastIndexOf("ANEXO II");
 const residual:DocumentReviewMark[]=pp.slice(ai+1,aii).filter(line=>/[A-Za-zÁÉÍÓÚÑáéíóúñ]/u.test(line)&&(/_{3,}|Sí\s*\/\s*No/u.test(line))).map(text=>({text,state:"PENDING",wholeParagraph:true,mark:"RESIDUAL"}));
 for(const d of docs)d.bytes=applyDocumentEditorialState(d.bytes,"DRAFT",d.kind==="PCAP"?[...marks,...residual]:marks);
 const overlayIssues=auditEqualPayLegalOverlayEntries(readOdtZip(docs[0]!.bytes),undefined);if(overlayIssues.length)throw Error(overlayIssues.join(" | "));
 const audit=auditServiceLotDraft(record,docs);if(audit.issues.length)throw Error("Auditoría por lote: "+audit.issues.join(" | "));
 const notice=[DRAFT,caseId,title,...limits,...lots.map(l=>l.scope)].join("\n");
 const supplement={name:"ANUNCIO_BORRADOR.txt",bytes:Buffer.from(notice)};
 const manifest={caseId,profile:"SERVICE_ASA_MULTILOT_DRAFT_V1",source:official,draftOnly:true,productionReady:false,pending,audit,documents:docs.map(d=>({kind:d.kind,name:d.name,sha256:hash(d.bytes)})),supplements:[{name:supplement.name,sha256:hash(supplement.bytes)}]};
 const bytes=zipStoredFiles([...docs.map(d=>({name:d.name,bytes:d.bytes})),supplement,{name:"manifest.json",bytes:Buffer.from(JSON.stringify(manifest,null,2))}]);
 return {bytes,sha256:hash(bytes),manifest,fileName:"Contrata-IA_"+caseId+"_LOTES_NO_PUBLICABLE.zip"};
}

/** Only an editable review package: non-mapped Annex I decisions remain visibly pending. */
export function generateServiceAsaDraft(record:UniversalEvidenceRecord, source:Uint8Array) {
  const funding=confirmed(record,"economic.fundingSource");
  if(!isServiceAsaFunding(funding))throw Error("Este borrador requiere financiación propia o europea validada.");
  const officialSource=serviceSource(funding);
  if (hash(source)!==officialSource.sha256) throw new Error("El ODT no coincide con la versión oficial de servicios de octubre de 2026 para la financiación validada.");
  const eu=funding==="EU_FUNDS"?parseServiceAsaEuFunding(confirmed(record,"service.asaEuFunding")):undefined;
  const branding=eu?prepareServiceEuBranding(eu):undefined;
  const fundingLines=eu?serviceAsaEuFundingLines(eu):[];
  if (!/^EXP-[A-Za-z0-9-]{8,80}$/.test(record.caseId)) throw new Error("Identificador de expediente no válido.");
  if (confirmed(record,"contractType")!=="SERVICE" || confirmed(record,"procedure")!=="ABIERTO_SIMPLIFICADO_ABREVIADO" || confirmed(record,"lots.divisionIntoLots")!==false) {
    throw new Error("Este borrador se limita a servicios por abierto simplificado abreviado, con financiación compatible y sin división en lotes.");
  }
  const dataFacts=readServiceDataFacts(record.fields);if(dataFacts.error)throw Error(dataFacts.error);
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
  const cpvDescription=loadProjectCpvCatalog().find(entry=>entry.codigo===cpv)?.descripcion;
  const cpvDisplay=cpvDescription?`${cpv} · ${cpvDescription}`:cpv;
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
  assertGuidedServiceCostsMatch(record.fields,record.fields["service.asaReviewDecisions"]?.value);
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
  const annex=renderServiceAnnexI(record.fields);
  const equalPay=annex.answers.equalPayPenalties?.choice==="DEFINED"?parseEqualPayPenalty(annex.answers.equalPayPenalties.detail):undefined;
  const equalPayValidated=equalPayDecisionIsValidated(equalPay);
  const processorCondition=completion.scenario==="PROCESSOR"?
    "Condición especial de ejecución (art. 202.1 LCSP), con carácter de obligación contractual esencial a efectos del art. 211.1.f: someterse a la normativa nacional y de la Unión Europea de protección de datos, tratar únicamente para la finalidad e instrucciones documentadas del responsable, observar las salvaguardas del encargo y comunicar los cambios de servidores, servicios asociados o subencargados conforme al PCAP. Verificación mediante las declaraciones exigibles, evidencias de cumplimiento y controles de la persona responsable del contrato.":"";

  const processingText=sourcePcap.mode==="ORDINARIA"?"Ordinaria.":
    sourcePcap.mode==="URGENTE"?`Urgente. Fecha de la resolución: ${sourcePcap.urgencyDate||"pendiente de consignar en el paso de Procedimiento"}.`:
    "Pendiente de confirmar en Procedimiento.";
  const veMethod=`Importe inicial sin IVA: ${cash(base)}; prórrogas: ${cash(modification.extensionCents)}; modificación al alza: ${cash(increaseCents)}.`;
  const costs=[`Costes directos: ${cash(budget.direct)}; costes indirectos: ${cash(budget.indirect)}; restantes gastos y margen: ${cash(budget.other)}.`,`Base de cálculo laboral: ${budget.labour}`,`Fuente y método de precios: ${budget.pricingEvidence}`];
  const priceFormula=guidedPrice?`Precio: ${award.pricePoints} puntos. Fórmula de valoración: ${guidedPrice.method}${guidedPrice.comparisonMode==="AGGREGATE_RATIO"?` Importe de referencia sin IVA = ${comparison}.${components.some(row=>row.mode==="UNIT")?" Se emplean las cantidades estimadas validadas; no garantizan consumo.":""}`:""}`:`Precio: ${award.pricePoints} puntos. Importe de comparación sin IVA = ${comparison}. Para las ofertas admitidas: puntos = ${award.pricePoints} × menor importe de comparación admitido / importe de comparación de la oferta, redondeado a dos decimales. El importe de comparación será positivo.${components.some(row=>row.mode==="UNIT")?" Las unidades estimadas solo sirven para comparar y no garantizan consumo.":""}`;
  const qual=(q:typeof award.quality[number])=>`${q.name} · ${q.points} puntos: ${q.method} Vinculación: ${q.link}`;
  const special=consequences?consequences.map(c=>`${sentence(c.obligation)} Comprobación: ${sentence(c.verification)}`).join("\n"):`${sentence(condition.text)} Comprobación: ${sentence(condition.verification)}`;
  const more=modification.increase?`Mayores necesidades limitadas a «${target!.label}» (DA 33.ª LCSP). Causa: ${modification.increase.cause}`:"No se prevé modificación al alza por mayores necesidades.";
  const moreLimit=modification.increase?`Hasta ${modification.increase.extraUnits} unidades adicionales al precio unitario adjudicado, sin cambiarlo; máximo estimado sin IVA: ${cash(increaseCents)}. No afecta al tanto alzado ni garantiza consumo.`:"No procede.";
  const moreProcess=modification.increase?`Se tramitará antes de agotar el presupuesto máximo aplicable a esa prestación. ${modification.increase.procedure}`:"No procede.";
  const needsScope=modification.needsBasedComponents;
  const needsStatement=needsScope===undefined?"Pendiente de confirmar.":
    needsScope.length?`Sí. Prestaciones incluidas: ${needsScope.map(label=>`«${label}»`).join(", ")}. No se aplica al resto de prestaciones.`:"No.";
  const subDecision=`Subrogación: ${subrogation.required?"Sí":"No"}. ${subrogation.reason}`;
  const tasks=technical.tasks.map((t,i)=>({heading:`Tarea ${i+1}. ${t.scope}`,rows:[
    ["Alcance y método de ejecución",t.method||"Pendiente de desarrollar, o justificar que el alcance descrito es suficiente."],
    ["Medios y materiales específicos",t.means||"Pendiente de determinar si deben especificarse medios vinculados a esta tarea."],
    ["Frecuencia o activación",t.frequency],["Plazo",t.deadline],["Evidencia de cumplimiento",t.proof],
    ["Criterio técnico de conformidad",t.acceptance||"Pendiente de concretar, o confirmar que la evidencia indicada permite comprobar el resultado."],
  ] as const}));
  const narrativeFields = [
    ...["administrative.promotingUnit","administrative.competentBody","service.competenceBasis","service.technicalAnnexes","administrative.contractManager","execution.contractManagerFunctions","technical.technicalPurpose","technical.verificationMethods","technical.accessibilityRegime","technical.equivalenceRegime","technical.environmentalTechnicalRegime","technical.specialRequirements","security.informationSecurityRegime","security.incidentContinuityRegime","execution.assignmentRegime","execution.assignmentRequirements","criteria.economicSolvency","criteria.technicalSolvency"].flatMap(key=>{const value=annexConfirmed(record.fields,key);return typeof value==="string"?[[key,value] as const]:[];}),
    ["Título",title],["Objeto",object],["Localidad",locality],["Necesidad",need],["Insuficiencia de medios",ownMeans],["Motivación de lotes",lots],
    ["Prescripciones técnicas",requirements],["Seguimiento",control],["Recepción y conformidad",conforming],
    ["Inventario",technical.inventory],...tasks.map(task=>["Alcance técnico",[task.heading,...task.rows.map(([,v])=>v)].join(" ")] as const),
    ["Condición especial",special],["Modificación",more],["Modificación",moreProcess],
    ["Subrogación",subDecision],["Reserva de participación",options?.reserve48Detail??""],["Variantes",variantLines.join(" ")],
    ...[...essential,...serious,...penalties].map(x=>["Consecuencias de ejecución",x] as const),
    ...[completion.priceRevisionText,completion.warrantyText,completion.invoicing,completion.data,completion.agreement,completion.ensText].map(description=>["Otras cláusulas confirmadas",description] as const),["Habilitación",sourcePcap.authorization?.text??""],
    ...Object.values(sub.rules).map(rule=>["Subcontratación",rule] as const),["Penalidad de información laboral",subrogation.informationPenalty],["Régimen de abono",guidedPayment?.statement??""],["Presupuesto",budget.pricingEvidence],["Presupuesto",budget.labour],
    ["Valoración de ofertas",award.abnormal],["Fórmula de precio",guidedPrice?.method??""],...award.quality.flatMap(q=>[["Valoración de ofertas",qual(q)],["Acreditación de criterios",q.proof]] as const),
    ...annex.answered.map(description=>["Decisiones particulares del Anexo I",description] as const),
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
    ...(!cpvDescription?["Pendiente: comprobar la denominación oficial del CPV principal."]:[]),
    ...(!locality?["Pendiente: confirmar la localidad principal de ejecución."]:[]),
    ...(needsScope===undefined?["Pendiente: confirmar el alcance de la DA 33.ª en el apartado 1.C del Anexo I."]:[]),
    ...(subrogation.required&&!subrogation.informationPenalty?["Pendiente: concretar la penalidad por incumplimiento del deber de información de subrogación (Anexo I, apartado 10)."]:[]),
    ...sourcePcap.issues.map(x=>"Pendiente: "+x.detail),
    ...completion.issues.map(x=>"Pendiente: "+x.detail),
    ...tender.issues.map(x=>"Pendiente: "+x.detail),
    ...technical.tasks.flatMap((t,i)=>{const missing=[!t.method?"desarrollo de actuaciones":null,!t.means?"medios específicos (o motivar que no procede)":null,!t.acceptance?"criterio de conformidad":null].filter(Boolean);return missing.length?[`Pendiente en PPT, tarea ${i+1}: ${missing.join("; ")}.`]:[];}),
    ...annex.pending,
    ...(!equalPayValidated?[EQUAL_PAY_PENDING_TEXT]:[]),
    ...(eu?["Financiación europea: verificar el expediente de financiación, la elegibilidad y el porcentaje y los requisitos de visibilidad antes de aprobar.",...(branding?.pending??[]),"Financiación europea: verificar el régimen de arbitraje, DACI, conservación y controles de la operación. No se declaran realizadas las verificaciones.",...(eu.prtr?["PRTR: comprobar las medidas específicas y la referencia de operación, la aplicación de MINERVA, DNSH, hitos y demás obligaciones de la financiación."]:[])]:[]),

    ...(!paymentType?["Pendiente: confirmar si el contrato prevé un pago único o pagos parciales."]:[])];
  const annexOffer=[`Se compromete a ejecutar el contrato de acuerdo con los pliegos y a formular los siguientes precios, sin IVA:`,
    ...components.map(row=>row.mode==="FIXED"?
      `${row.label} · Importe total ofertado sin IVA (letra y cifra): _____________________ €.`:
      `${row.label} · Precio unitario ofertado sin IVA (letra y cifra, por ${row.unit}): _____________________ €.`)];
  const entries=readOdtZip(source), file=entries.find(x=>x.name==="content.xml");
  if(!file)throw new Error("No consta el contenido editable del PCAP.");
  const xml=Buffer.from(file.bytes).toString("utf8"), paragraphs=physicalParagraphs(xml);
  const changes:Change[]=[
    after(3,DRAFT,...(eu?.prtr?["Plan de Recuperación, Transformación y Resiliencia - Financiado por la Unión Europea – NextGenerationEU"]:[]),...pending,"Actualice el índice del PCAP en el editor de texto al terminar la revisión."),after(7,caseId),
    {index:9,apply:original=>scoped(original,"Titulo:","Título:",9)+p(title)},
    after(11,locality||"Pendiente de confirmar."),after(15,cpvDisplay),
    placeholder(617,title),placeholder(618,caseId),placeholder(619,locality||"Pendiente de confirmar."),
    {index:624,apply:original=>placeholder(624,object).apply(original)+p(`Sedes de ejecución: ${sites.join("; ")}.`)},placeholder(625,cpvDisplay),
    {index:629,apply:original=>scoped(original,"Sí/No","No",629)},
    {index:630,apply:()=>p("Descripción de los lotes: no procede.","P126")},
    {index:636,apply:original=>placeholder(636,lots).apply(original)+p("Esta motivación se vincula al objeto y a la organización de la ejecución descritos en el PPT. La no división deberá quedar justificada en el expediente conforme al artículo 99.3 LCSP.","P126")},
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
    ...(completion.ens==="NOT_APPLICABLE"?[{index:828,apply:()=>p("Punto de contacto de seguridad para sistemas de información: no procede la exigencia específica del ENS en el escenario validado.","P126")}]:[]),
    ...(completion.scenario==="NO_ACCESS"||completion.scenario==="INCIDENTAL_ACCESS"?[{index:831,through:837,apply:()=>p("Condiciones específicas por tratamiento de datos por cuenta de la Administración: no proceden en este escenario. Se mantiene la confidencialidad y el cumplimiento de la normativa aplicable.","P126")}]:[]),
    ...(processorCondition?[
      {index:835,apply:(original:string)=>scoped(original,"Anexo XIII","Anexo XII",835)},
      {index:842,apply:()=>p(processorCondition,"P126")},
    ]:[]),
    {index:838,apply:()=>p(consequences?"Otras condiciones especiales: no se establecen otras distintas de las expresamente enumeradas y validadas en este apartado.":"Otras condiciones especiales: pendiente de confirmar en Condiciones especiales.","P126")},
    ...(consequences?[
      {index:843,through:844,apply:()=>essential.length?essential.map(x=>p(x,"P126")).join(""):p("No se establecen otras condiciones especiales de ejecución de carácter esencial.","P126")},
      {index:847,through:848,apply:()=>serious.length?serious.map(x=>p(x,"P126")).join(""):p("No se establecen otras condiciones tipificadas como infracción grave.","P126")},
      {index:850,apply:(original:string)=>scoped(original,"Sí/No",penalties.length?"Sí":"No",850)},
      {index:851,apply:()=>penalties.length?penalties.map(x=>p(x,"P126")).join(""):p("No se fijan penalidades específicas adicionales en este apartado.","P126")},
    ]:[]),
    ...(completion.scenario==="NO_ACCESS"||completion.scenario==="INCIDENTAL_ACCESS"?[{index:842,apply:()=>""}]:[]),
    {index:774,apply:original=>scoped(original,(eu?'S<text:span text:style-name="T1133">í</text:span>/No':'S<text:span text:style-name="T1562">í</text:span>/No'),sourcePcap.authorization?(sourcePcap.authorization.required?"Sí":"No"):"Pendiente de confirmar en Aptitud.",774)},
    {index:775,apply:()=>sourcePcap.authorization?p(sourcePcap.authorization.text,"P126"):""},
    ...(sub.rules.general?[after(853,sub.rules.general)]:[]),
    {index:855,apply:original=>scoped(original,"Sí/No",sub.critical===undefined?"Pendiente de confirmar en Subcontratación.":sub.critical?"Sí":"No",855)},
    {index:856,apply:()=>sub.rules.critical?p(sub.rules.critical,"P126"):""},
    {index:858,apply:original=>scoped(original,"Sí/No",sub.disclosure===undefined?"Pendiente de confirmar en Subcontratación.":sub.disclosure?"Sí":"No",858)},
    {index:860,apply:()=>sub.rules.disclosure?p(sub.rules.disclosure,"P126"):""},
    ...(sub.rules.communication?[after(866,sub.rules.communication)]:[]),


    {index:769,apply:original=>scoped(original,"Sí/No",subrogation.required?"Sí":"No",769)+p(subDecision)},
    {index:770,apply:original=>subrogation.required?original:""},
    {index:795,apply:original=>scoped(original,"Sí/No",award.quality.length?"No":"Sí",795)+ (award.singleJustification?p(award.singleJustification):"")},
    after(798,priceFormula),
    ...[799,800].map((index,j)=>({index,apply:()=>award.quality[j]?p(qual(award.quality[j]!)):""})),
    ...[806,807].map((index,j)=>({index,apply:()=>award.quality[j]?p(`${award.quality[j]!.name}: ${award.quality[j]!.proof}`):""})),
    placeholder(809,award.abnormal),
    {index:825,apply:original=>placeholder(825,special).apply(original)+p("La comprobación se efectuará durante la ejecución a partir de las evidencias indicadas, sin perjuicio de las consecuencias que se establezcan expresamente en este pliego.","P126")},
    placeholder(909,subrogation.required?(subrogation.informationPenalty||"Pendiente de concretar."):"No procede en este expediente."),
    placeholder(918,paymentType||"Pendiente de confirmar."),
    {index:919,apply:original=>placeholder(919,paymentType==="Pago único"?"No procede. Condición de abono:":"Véanse las condiciones de abono por prestación:").apply(original)+payments.map(line=>p(line)).join("")+p("La conformidad se referirá a las prestaciones objeto de abono, conforme a las condiciones de ejecución y a los documentos justificativos previstos en el PPT.","P126")},
    ...(noReduction&&!modification.increase?[{index:973,apply:()=>p(hasGuidedNoPlannedModification(record.fields)?"Posibilidad de modificación del contrato: no se prevén modificaciones al amparo del artículo 204 LCSP. Sin perjuicio de los supuestos excepcionales del artículo 205 LCSP y de la previsión de resolución por estabilidad presupuestaria.":"Posibilidad de modificación del contrato: pendiente de confirmar el régimen de modificaciones previstas. No se deduce de los importes de este borrador.","P126")}]:[]),
    ...(noReduction?[{index:977,through:980,apply:()=>p("Estabilidad presupuestaria (DA 4.ª de la Ley 3/2012, de Andalucía): no se prevé modificación a la baja por esta causa (0 %). Se mantiene la previsión de resolución por medidas de estabilidad presupuestaria, en los términos del pliego y de la legislación aplicable.","P126")}]:[
      {index:980,apply:(original:string)=>scoped(scoped(original,">_</text:span>","></text:span>",980),">______</text:span>",`>${modification.reductionPercent}</text:span>`,980)}
    ]),
    {index:982,apply:()=>p(more,"P108")},
    {index:985,apply:()=>p(moreLimit,"P179")},
    {index:986,apply:()=>p(moreProcess,"P180")},
    ...[988,990,991,992].map(index=>({index,apply:()=>""})),
    ...[1087,1163,1190,1246,1275,1303,1326,1354,1379,1401,1426].flatMap(index=>[placeholder(index,caseId),placeholder(index+1,title)]),

    {index:921,apply:()=>p("Plazo y régimen de conformidad: "+(completion.acceptance||"Pendiente de confirmar en Ejecución."),"P126")},
    {index:923,apply:()=>p("Factura electrónica: "+(completion.invoicing||"Pendiente de confirmar en Ejecución."),"P126")},
    ...[931,932,934,935,937,938].map((index,j)=>({index,apply:()=>p((j%2?completion.dir3[Math.floor(j/2)]?.code:completion.dir3[Math.floor(j/2)]?.name)||"Pendiente","P126")})),
    {index:949,apply:()=>p("Plazo de garantía: "+(completion.warrantyMonths===undefined?"Pendiente de confirmar en Garantías.":completion.warrantyMonths===0?"No se establece plazo. "+completion.warrantyText:`${completion.warrantyMonths} ${completion.warrantyMonths===1?"mes":"meses"}. ${completion.warrantyText}`),"P126")},
    ...(completion.noRevision?[
      {index:710,through:715,apply:()=>p(completion.priceRevisionText,"P126")},
    ]:completion.affirmativeRevision?[
      {index:710,through:715,apply:()=>{
        const r=completion.affirmativeRevision!;
        return [
          "Revisión de precios en contratos con recuperación de inversión igual o superior a cinco años: "+(r.long?"Sí.":"No procede."),
          "Revisión de precios en contratos con recuperación inferior a cinco años: "+(!r.long?"Sí.":"No procede."),
          "Justificación validada: "+r.justification,"Pesos de componentes: "+r.weights,"Índices oficiales declarados: "+r.indices,
          "Fórmula de revisión: "+r.formula,r.limits,
          "La fecha de referencia se determina conforme al artículo 103.4 LCSP. Pendiente de comprobación jurídica y económica antes de aprobar el expediente."
        ].map(x=>p(x,"P126")).join("");
      }},
    ]:[{index:710,through:715,apply:()=>p("Revisión de precios: pendiente de confirmar en su paso de origen.","P126")}]),
    ...(completion.ens?[
      {index:777,through:783,apply:()=>p((completion.ens==="NOT_APPLICABLE"?"Conformidad ENS: no procede. ":"Categoría ENS validada: "+({BASIC:"Básica",MEDIUM:"Media",HIGH:"Alta"} as const)[completion.ens! as "BASIC"|"MEDIUM"|"HIGH"]+". ")+completion.ensText,"P126")+(completion.ens==="NOT_APPLICABLE"?"":p("Otros requisitos necesarios para asegurar la conformidad ENS: "+(annex.answers.ensAdditional?.choice==="NO"?"No se establecen requisitos adicionales.":annex.answers.ensAdditional?.detail||"Pendiente de confirmar en Datos y seguridad."),"P126"))},
    ]:[]),
    {index:1000,apply:original=>scoped(original,"Sí/No",completion.scenario==="PROCESSOR"?"Sí":completion.scenario?"No":"Pendiente de confirmar en Datos y seguridad.",1000)},
    ...(completion.scenario&&completion.scenario!=="PROCESSOR"?[
      {index:1001,through:1080,apply:()=>[completion.data,completion.agreement].filter(Boolean).map(line=>p(line,"P126")).join("")},
    ]:[]),
    ...(reserved48?[{index:1155,apply:()=>serviceDa48Declaration.map(line=>p(line,"P126")).join("")}]:[]),
    ...(structuredVariants?[{index:1223,apply:()=>p(offerInstructions,"P149")+p("Rellene los campos con su oferta; las condiciones autorizadas constan en el apartado 5 del Anexo I.","P149")}]:[]),
    placeholder(1219,caseId),placeholder(1220,title),{index:1221,apply:()=>p("Lote: no procede (contrato sin división en lotes).","P149")},
    {index:1229,apply:original=>{
      if(!original.includes("Se compromete,")||!(eu?original.includes("IVA excluido."):original.includes("son objeto de licitación")))throw new Error("No se reconoce la fórmula original de oferta.");
      return [...(structuredVariants?variantOfferInputs:[]),...annexOffer,guidedPrice?`Importe de referencia sin IVA para totalizar la oferta = ${comparison}: _____________________ €. La puntuación se obtiene aplicando la fórmula del apartado 7 del Anexo I.`:`Importe de comparación sin IVA = ${comparison}: _____________________ €.`,...award.quality.map(q=>`${q.name}: consigne la oferta o adjunte su prueba según el apartado 7 del Anexo I.`)].map(line=>p(line,"P149")).join("");
    }},
    {index:1232,apply:original=>scoped(original,(eu?'A esta cantidad le corresponde un IVA <text:span text:style-name="T1587">de</text:span>':'A esta cantidad le corresponde un IVA <text:span text:style-name="T1598">de</text:span>'),guidedPrice?"IVA separado, calculado sobre el importe de referencia sin IVA (al tipo o tipos aplicables):":"IVA separado, calculado sobre el importe de comparación sin IVA (al tipo o tipos aplicables):",1232)},
    {index:1238,apply:()=>p((structuredVariants?"Los límites se aplican por separado a la oferta base, en su caso, y a cada variante autorizada. ":"Solo se admitirá una oferta por licitador. ")+offerLimits,"P149")},
    {index:1482,apply:()=>subrogation.required?p(`${subDecision} Información aportada por quien emplea al personal; referencia: ${sentence(subrogation.source)}`,"P226")+p("La referencia identifica la fila sin mostrar el nombre. La tabla recoge el tipo de contrato, la fecha de antigüedad (alta), el vencimiento (fin), el salario bruto anual y la base mensual de cotización.","P226"):p("No procede en este expediente de prueba.","P226")},
  ];
  // All modifications refer to the unchanged, fingerprinted official ODT.
  for(const c of annex.changes){
    if(changes.some(x=>x.index<=(c.through??c.index)&&c.index<=(x.through??x.index)))throw Error("Destino del Anexo I duplicado: "+c.index);
    changes.push({index:c.index,through:c.through,apply:original=>{
      const text=c.paragraphs.map(line=>p(line,"P126")).join("");
      if(completion.scenario==="PROCESSOR"&&c.index===1014){
        const rows=serviceAsaDataRows(annex.answers);
        if(!rows.length)return text;
        return replaceTableRows(original,"Tabla2.A1",rows,"Table_20_Contents")+text;
      }
      if(completion.scenario==="PROCESSOR"&&c.index===1035){
        const operations=serviceAsaDataOperations(annex.answers);
        if(!operations.ids.length)return text;
        const table=/<table:table table:name="Tabla4"[^>]*>[\s\S]*?<\/table:table>/u.exec(original)?.[0];
        if(!table)throw Error("Anexo I §15.C: tabla de operaciones oficial ausente.");
        for(let id=22;id<=41;id++)if(!table.includes('draw:control="control'+id+'"'))throw Error("Anexo I §15.C: falta la casilla "+id);
        return p("Operaciones de tratamiento seleccionadas:", "P126")+table+text;
      }
      return (c.append?original:"")+text;
    }});
  }
  if(subrogation.required){
    const headers=[[1484,"Ref."],[1485,""],[1486,"Convenio"],[1487,"Categoría"],[1488,"Tipo"],
      [1489,"Jornada\n(h/sem.)"],[1490,"Alta"],[1491,"Fin"],[1492,"Bruto anual\n(€)"],[1493,"Base mensual\n(€)"]] as const;
    changes.push(...headers.map(([index,label])=>({index,apply:()=>label?p(label,"P4"):""})));
  }
  // The two pinned sources have different layouts, including inserted footnotes, sections and annexes.
  // These offsets refer only to the audited destinations in the immutable 16/10/2026 sources;
  // do not reuse them for another template. Extra EU paragraphs are addressed directly below.
  const euIndex=(i:number)=>{
    if(i===3)return 1;
    if(i<30)return i-1;
    if(i===195)return 210;
    if(i>=617&&i<=718)return i+46;
    if(i>=723&&i<=750)return i+50;
    if(i>=752&&i<=889)return i+51;
    if(i>=890&&i<=893)return i+52;
    if(i===894)return 949;
    if(i>=895&&i<=1080)return i+55;
    if(i>=1087&&i<=1155)return i+54;
    if(i>=1163&&i<=1170)return i+53;
    if(i>=1190&&i<=1191)return i+52;
    if(i>=1219&&i<=1238)return i+51;
    if(i>=1246&&i<=1247)return i+50;
    if(i>=1275&&i<=1276)return i+49;
    if(i>=1303&&i<=1304)return i+48;
    if(i>=1326&&i<=1327)return i+47;
    if(i>=1354&&i<=1355)return i+46;
    if(i>=1379&&i<=1380)return i+45;
    if(i>=1401&&i<=1402)return i+44;
    if(i>=1426&&i<=1427)return i+43;
    if(i>=1482&&i<=1493)return i+122;
    throw Error("No existe un ancla europea acreditada para "+i+".");
  };
  const mappedChanges=eu?changes.map(c=>({...c,index:euIndex(c.index),...(c.through!==undefined?{through:euIndex(c.through)}:{})})):changes;
  if(eu){
    // The conflict-of-interest infringement in the European model is mandatory and must not disappear
    // when other contractual penalties are not selected.
    const defect=mappedChanges.find(c=>c.index===942)!;
    defect.apply=()=>p("Penalidades por cumplimiento defectuoso: Sí. Se mantiene la tipificación específica del modelo europeo de conflictos de interés.","P126");
    const seriousChange=mappedChanges.find(c=>c.index===949)!;
    const prevSerious=seriousChange.apply;
    const c=annex.answers.euConflictPenalty;
    const penaltyText=c?.choice==="DEFINED"&&c.detail?(()=>{const [amount,rule]=c.detail.split(/\r?\n/u).map(x=>x.trim()).filter(Boolean);
      return "Penalidad específica por el incumplimiento anterior (conflicto de interés sobrevenido): "+amount+" % del precio del contrato, IVA excluido. "+rule+" Cada penalidad respetará el límite del 10 % y su conjunto el 50 %, conforme al artículo 192.1 LCSP. Se aplicará mediante el procedimiento del artículo 194 y no se duplicará por el mismo hecho.";
    })():"Cuantía y graduación de la penalidad específica por conflicto de interés: pendiente de confirmar en Ejecución.";
    seriousChange.apply=original=>prevSerious(original)+p(penaltyText,"P126");
    mappedChanges.push({index:766,apply:original=>scoped(original,"Sí/No","Sí",766)},placeholder(767,eu.fund),placeholder(768,new Intl.NumberFormat("es-ES",{maximumFractionDigits:4}).format(eu.percent)),after(769,...fundingLines.slice(1)),after(652,serviceAsaEuArbitration(eu)),...([1522,1552,1577].flatMap(index=>[placeholder(index,caseId),placeholder(index+1,title)])));
    if(eu.prtr===false)mappedChanges.push(after(109,"Las disposiciones específicas de ejecución del PRTR no se aplican por analogía a la operación no PRTR declarada. Debe verificarse la normativa específica del fondo seleccionado."),after(262,"Las previsiones anteriores específicas del PRTR no resultan aplicables según la financiación validada; permanecen las obligaciones generales de prevención de conflictos de interés de los fondos europeos."));
  }
  let output=xml;
  for(const change of mappedChanges.sort((a,b)=>b.index-a.index)){
    const row=paragraphs[change.index];
    const end=change.through===undefined?row?.end:paragraphs[change.through]?.end;
    if(!row||end===undefined||end<row.start)throw new Error(`Ancla física ausente: ${change.index}.`);
    output=output.slice(0,row.start)+change.apply(xml.slice(row.start,end))+output.slice(end);
  }
  if(completion.scenario==="PROCESSOR"){
    const operations=serviceAsaDataOperations(annex.answers);
    if(operations.ids.length){
      const ids=new Set(operations.ids.map(id=>id+2));
      for(let id=22;id<=41;id++){
        let count=0;
        output=output.replace(/<form:checkbox\b[^>]*>/gu,token=>{
          if(!token.includes('form:id="control'+id+'"'))return token;
          count++;
          const state=ids.has(id)?"checked":"unchecked";
          return token.replace(/\sform:(?:current-state|state)="[^"]*"/gu,"").replace(/\s*(\/?>)$/u,' form:state="'+state+'" form:current-state="'+state+'"$1');
        });
        if(count!==1)throw Error("Anexo I §15.C: definición de casilla ausente o duplicada: "+id);
      }
    }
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
  // Inserted paragraph styles are not interchangeable between the two official documents. Keep
  // the existing official styles and map only our own newly authored paragraph markers.
  const euStyles:Record<string,string>={P35:"P6",P126:"Normal",P121:"Normal",P108:"Normal",P179:"Normal",P180:"Normal",P149:"Normal",P226:"Normal",P4:"P822",P6:"P824"};
  output=output.replace(/text:style-name="__ServiceInserted_(P\d+)"/gu,(_,name:string)=>`text:style-name="${eu?euStyles[name]??"Normal":name}"`);
  const rendered=entries.map(x=>x.name===file.name?{...x,bytes:Buffer.from(output,"utf8")}:x);
  if(computeOdtStyleFingerprint(rendered)!==computeOdtStyleFingerprint(entries))throw new Error("El render del borrador ha alterado los estilos del modelo.");
  const known=(key:string):string=>{
    const v=annexConfirmed(record.fields,key);
    return typeof v==="string"?v.trim():"";
  };
  const declared=(key:string,missing:string)=>known(key)||"Pendiente: "+missing+".";
  const optional=(...keys:string[])=>keys.map(known).filter(Boolean);
  const aRows=(...keys:string[])=>SERVICE_ANNEX_I_DESCRIPTORS.filter(d=>keys.includes(d.key)).flatMap(d=>{
    const a=annex.answers[d.key];if(!a)return [];
    return [d.title+": "+d.options.find(o=>o.value===a.choice)?.label+(a.detail?". "+a.detail:"")];
  });
  const aDetail=(key:string)=>annex.answers[key]?.detail??"";
  const sector=aDetail("sectoralRegime");
  const manager=known("administrative.contractManager"), unit=known("administrative.promotingUnit"), competent=known("administrative.competentBody"), competenceBasis=editorial(record,"service.competenceBasis"), technicalAnnexes=editorial(record,"service.technicalAnnexes");
  const additionalPending=[
    ...(!unit?["Pendiente en Memoria §1: identificar la unidad promotora."]:[]),
    ...(!competenceBasis?["Pendiente en Memoria §1: acreditar la competencia y, si procede, la delegación del órgano."]:[]),
    ...(!known("technical.technicalPurpose")?["Pendiente en PPT §1: validar la finalidad técnica en Prescripciones técnicas."]:[]),
    ...(!known("technical.accessibilityRegime")?["Pendiente en PPT §4: validar accesibilidad."]:[]),
    ...(!known("technical.equivalenceRegime")?["Pendiente en PPT §4: validar marcas y equivalencias."]:[]),
    ...(!known("technical.environmentalTechnicalRegime")?["Pendiente en PPT §11: validar requisitos ambientales."]:[]),
    ...(!manager?["Pendiente en PPT §2 y Memoria §17: identificar la persona o unidad responsable."]:[]),
    ...(!known("criteria.economicSolvency")||!known("criteria.technicalSolvency")?["Pendiente en Memoria §10: validar los textos sobre acreditación de solvencia."]:[]),
    ...(!known("guarantees.definitiveGuaranteeRegime")?["Pendiente en Memoria §12: validar el régimen de garantías."]:[]),
    ...(!known("execution.assignmentRegime")?["Pendiente en Memoria §14: validar el régimen de cesión."]:[]),
    ...(!technicalAnnexes?["Pendiente en PPT §12: verificar si se requieren anexos técnicos adicionales, su identificación y versión."]:[]),
    "Pendiente de prueba de operatividad humana: revisar simulaciones técnicas y las reglas no comprobadas; no equivale a aprobación.",
  ];
  pending.push(...additionalPending);
  const memorySections:Record<string,readonly Block[]>={
    BACKGROUND_COMPETENCE:[
      "La presente memoria se formula para motivar la contratación de los servicios descritos conforme a los artículos 28 y 116 de la LCSP.",
      "Órgano de contratación: "+sentence(authority),
      unit?"Unidad promotora: "+sentence(unit):"Pendiente: identificar la unidad promotora.",
      ...(competent?["Órgano competente declarado: "+sentence(competent)]:[]),
      competenceBasis?"Norma de competencia y delegación: "+sentence(competenceBasis):"Pendiente: acreditar la competencia y, en su caso, la delegación. No se presume a partir del nombre del órgano.",
    ],
    NEED_SUITABILITY:[
      "Necesidad administrativa: "+sentence(need),
      known("technical.technicalPurpose")?"Finalidad técnica validada: "+sentence(known("technical.technicalPurpose")):"Pendiente: validar la finalidad técnica de la prestación.",
      "Para atender la necesidad descrita se propone contratar las actuaciones concretas que se relacionan a continuación. Sus frecuencias, plazos y criterios de conformidad están desarrollados en el PPT; esta relación no amplía las prestaciones validadas.",
      matrix("Correspondencia entre actuaciones previstas y comprobación del resultado",["Actuación","Evidencia de cumplimiento"],technical.tasks.map(t=>[t.scope,t.proof])),
    ],
    INSUFFICIENCY_OF_MEANS:[
      "Justificación de insuficiencia de medios propios (artículo 116.4.f de la LCSP):",sentence(ownMeans),
    ],
    OBJECT_NATURE_CPV:[
      sentence(object),`La prestación se encuadra en la categoría de servicios. El código CPV principal identificado es ${cpvDisplay}.`,
      ...(locality?[`La localidad principal de ejecución es ${locality}.`]:[]),`Las sedes comprendidas en el contrato son: ${sites.join("; ")}.`,
      ...aRows("nuts","sectoralRegime"),
      "El alcance técnico se concreta en el PPT; el PCAP regula las condiciones administrativas de licitación y ejecución.",
    ],
    LOTS:[
      "Se configura un único contrato, sin división en lotes. La motivación específica es la siguiente:",sentence(lots),
      "La decisión debe apreciarse atendiendo a los efectos que una ejecución por contratistas distintos tendría sobre la prestación, de acuerdo con el artículo 99.3 LCSP; no se fundamenta únicamente en la cuantía.",
      ...(reserved4?[`Reserva de participación conforme a la disposición adicional 4.ª de la LCSP, a favor de ${reserveName}; ámbito: totalidad del contrato.`]:[]),
      ...(reserved48?["Reserva de la DA 48.ª sobre todo el contrato. Justificación declarada: "+options?.reserve48Detail]:[]),
    ],
    BUDGET_PRICE:[
      `El presupuesto base de licitación se calcula para el periodo inicial de ${duration} meses: ${totals[0]}`,
      matrix("Desglose de costes e impuestos (artículos 100 y 102 LCSP)",["Concepto","Importe"],[
        ["Costes directos",cash(budget.direct)],["Costes indirectos",cash(budget.indirect)],["Restantes gastos y margen",cash(budget.other)],["Base sin IVA",cash(base)],["IVA",cash(vat)],["Presupuesto base con IVA",cash(gross)],
      ]),
      sentence(costs[1]!),sentence(costs[2]!),
      "La modalidad de precio determina la forma en que se cuantifica cada prestación y, junto con su condición de abono, permite comprobar el cálculo del presupuesto.",
      matrix("Prestaciones valoradas y cálculo del importe inicial",["Prestación","Sistema de precio y cálculo","Importe sin IVA"],components.map(row=>[
        row.label,row.mode==="FIXED"?"A tanto alzado":`${row.quantity} unidades estimadas (unidad: ${row.unit}) × ${cash(row.rateCents!)} por unidad (precio máximo)`,cash(row.amountCents),
      ])),
      ...(components.some(r=>r.mode==="UNIT")?["Las cantidades estimadas se utilizan para determinar el presupuesto; la retribución se ajustará a la ejecución y las condiciones de abono previstas en el PCAP."]:[]),
      ...aRows("performancePrice"),`Contratación por necesidades (DA 33.ª): ${needsStatement}`,
    ],
    ESTIMATED_VALUE:[
      totals[1]!,
      matrix("Conciliación del valor estimado, sin IVA",["Concepto","Importe"],[
        ["Importe inicial",cash(base)],["Prórrogas previstas",cash(modification.extensionCents)],["Modificaciones al alza previstas",cash(increaseCents)],["Valor estimado del contrato",cash(ve)],
      ]),
      "El valor estimado se obtiene sin IVA, incorporando los importes de prórrogas y modificaciones al alza previstos; no equivale al presupuesto base con IVA.",
    ],
    FUNDING_ANNUALITIES:[
      ...(eu?[...fundingLines,serviceAsaEuArbitration(eu)]:["La financiación se efectúa con fondos propios."]),`Tramitación del gasto: ${budget.processing}.`,
      matrix("Distribución presupuestaria del periodo inicial",["Ejercicio","Aplicación presupuestaria","Importe con IVA"],budget.annualities.map(a=>[String(a.year),a.budgetCode,cash(a.gross)])),
      `Total de las anualidades del periodo inicial: ${cash(gross)} con IVA. Esta distribución no sustituye al certificado de crédito ni a la fiscalización que corresponda.`,
    ],
    DURATION_EXTENSIONS:[
      `Se establece un plazo inicial de ejecución de ${duration} meses.`,
      extensions?`Se contempla una prórroga de ${extensions} meses en los términos del PCAP.`:"No se contempla prórroga del contrato.",
      ...aRows("partialDeadlines","extensionNotice"),
    ],
    PROCEDURE_PROCESSING:[
      `El procedimiento seleccionado es el abierto simplificado abreviado (artículo 159.6 LCSP). El valor estimado calculado (${cash(ve)}, IVA excluido) es inferior a 60.000 € y los criterios incorporados a este borrador se evalúan automáticamente. Debe constar en el expediente que la prestación no tiene carácter intelectual y concurren las restantes condiciones legales.`,
      "Tramitación del expediente: "+processingText,
      ...(options?.mesa?["Constitución de mesa de contratación: "+answer(options.mesa)+"."]:[]),
      ...aRows("bindingClarifications","nonAwardCompensation","withdrawalCompensation","article129","representationReview"),
      ...(options?.variants==="YES"?["Se admiten variantes en las condiciones indicadas en el PCAP.",...variantLines]:options?.variants==="NO"?["No se admiten variantes respecto a la prestación definida."]:[]),
    ],
    CAPACITY_SOLVENCY:[
      ...(sourcePcap.authorization?[sourcePcap.authorization.text]:["Pendiente: confirmar la habilitación específica."]),
      declared("criteria.economicSolvency","validar la acreditación de solvencia económica"),
      declared("criteria.technicalSolvency","validar la acreditación de solvencia técnica"),
      "La exención de acreditación de solvencia en el procedimiento abreviado no elimina los requisitos legales de capacidad, ausencia de prohibiciones y habilitación que correspondan.",
      sentence(subDecision),
    ],
    AWARD_CRITERIA:[
      `La valoración de las ofertas se distribuye sobre un máximo de 100 puntos: ${award.pricePoints} por precio y ${100-award.pricePoints} por calidad. La metodología y la acreditación han de coincidir con el PCAP y sus anexos.`,
      priceFormula,
      ...award.quality.map(q=>({heading:`Criterio «${q.name}» · ${q.points} puntos`,rows:[
        ["Fórmula o baremo objetivo",q.method],["Vinculación con la prestación",q.link],["Acreditación del criterio",q.proof],
      ] as const})),
      award.singleJustification||"Se emplea una pluralidad de criterios. La motivación particular de cada criterio de calidad se recoge en su vinculación con la prestación, junto con el baremo y la acreditación, de forma que pueda comprobarse su valoración.",
      "Régimen de ofertas anormalmente bajas (artículo 149 LCSP):",sentence(award.abnormal),
      ...optional("criteria.tieBreakCriteria"),
    ],
    GUARANTEES:[
      ...optional("guarantees.provisionalGuaranteeJustification"),
      declared("guarantees.definitiveGuaranteeRegime","confirmar el régimen de garantía definitiva"),
      ...optional("guarantees.complementaryGuaranteeJustification"),
      completion.warrantyText||"Pendiente: confirmar el plazo y régimen de garantía contractual.",
      ...aRows("insurance"),
    ],
    SPECIAL_EXECUTION:[
      "Condiciones vinculadas al objeto del contrato (artículo 202 LCSP):",sentence(special),
      ...optional("execution.specialExecutionConditionsJustification"),
      ...(consequences?[...essential,...serious,...penalties]:[]),...aRows("socialPenalties","protectedExecution"),
      "Igualdad y transparencia retributiva: el artículo 201 LCSP, tras la DF 2.ª del RDL 39/2026, exige que el órgano de contratación prevea las medidas de garantía y las penalidades proporcionadas para las obligaciones que resulten exigibles durante la ejecución. El régimen específico y las consecuencias jurídicas se regulan en el PCAP; esta previsión no sustituye la determinación de las obligaciones aplicables al contratista y sus subcontratistas.",
      ...(equalPayValidated?["Motivación de la graduación y proporcionalidad del régimen específico: "+sentence(equalPay.graduation)]:[]),
    ],
    SUBCONTRACTING_ASSIGNMENT:[
      ...Object.values(sub.rules).filter(Boolean),
      declared("execution.assignmentRegime","confirmar el régimen de cesión"),...optional("execution.assignmentRequirements"),
      ...aRows("assignmentGround","subInfringement","subDirectPay","subPaymentCheck","subSecurity"),
    ],
    MODIFICATIONS:[
      `Estabilidad presupuestaria: ${modification.reductionPercent} %; ${noReduction?"no se prevé modificación a la baja por esta causa.":"límite máximo confirmado de reducción."}`,
      `Contratación por necesidades (DA 33.ª): ${needsStatement}`,...(modification.increase?[more,moreLimit,moreProcess]:[more]),
      "Las modificaciones deberán tramitarse conforme al régimen del PCAP y a los artículos 203 a 207 LCSP; no se autoriza ampliar unilateralmente las prestaciones.",
      ...aRows("suspensionDamages"),
    ],
    PRICE_REVISION:[
      ...(completion.noRevision?[completion.priceRevisionText]:completion.affirmativeRevision?[completion.affirmativeRevision.justification,completion.affirmativeRevision.weights,completion.affirmativeRevision.indices,completion.affirmativeRevision.formula,completion.affirmativeRevision.limits]:["Pendiente: confirmar el régimen de revisión de precios."]),
    ],
    MANAGEMENT_EXECUTION_PAYMENT:[
      ...(manager?["Responsable: "+sentence(manager)]:["Pendiente: identificar la persona o unidad responsable del contrato."]),sentence(control),sentence(conforming),
      ...(paymentType?[`Forma de pago: ${paymentType.toLowerCase()}.`]:[]),...payments,
      ...optional("execution.invoiceSubmissionRegime"),
      ...aRows("workPlan","advancePayments","delayPenalties","defectPenalties","euConflictPenalty","partialPenalties","ipRights"),
    ],
    DATA_SECURITY:[
      ...([completion.data,completion.agreement,completion.ensText,completion.servers,completion.transfers].filter(Boolean)),
      ...optional("security.informationSecurityRegime","security.incidentContinuityRegime"),
      ...(processorCondition?[processorCondition]:[]),
      ...aRows("confidentialInformation","confidentialTerm","ensAdditional",...SERVICE_ANNEX_I_DESCRIPTORS.filter(d=>d.processorOnly).map(d=>d.key)),
      ...(!completion.scenario?["Pendiente: definir el escenario de protección de datos."]:[]),
    ],
    CONCLUSION_PROPOSAL:[
      "El documento constituye un borrador de revisión. No se propone aprobar ni licitar hasta cerrar las decisiones pendientes, comprobar la coherencia de los documentos y obtener las validaciones administrativas y jurídicas que procedan.",
      ...pending,
    ],
  };
  const pptSections:Record<string,readonly Block[]>={
    TECHNICAL_OBJECT_SCOPE:[
      known("technical.technicalPurpose")?"Finalidad técnica: "+sentence(known("technical.technicalPurpose")):"Pendiente: validar la finalidad técnica de la prestación.",
      "El alcance técnico comprende las siguientes actuaciones, desarrolladas por tarea en el apartado 4:",
      ...technical.tasks.map((t,i)=>`Tarea ${i+1}: ${sentence(t.scope)}`),
      "Las prestaciones se limitan al inventario y las tareas descritas; una referencia a un medio o técnica de ejecución no amplía por sí sola el alcance contratado.",
    ],
    TECHNICAL_MANAGEMENT:[
      ...(manager?["Interlocución con la unidad responsable: "+sentence(manager)]:["Pendiente: identificar la unidad responsable de la interlocución técnica."]),
      ...optional("execution.contractManagerFunctions"),
      "La empresa organizará sus medios y coordinará las actuaciones con la unidad responsable, conforme al alcance validado.",
    ],
    TERM_LOCATION_DELIVERY:[
      ...(locality?[`Localidad principal: ${locality}.`]:[]),`Sedes de ejecución: ${sites.join("; ")}.`,`Plazo inicial: ${duration} meses.`,
      extensions?`Prórroga prevista de ${extensions} meses conforme al PCAP.`:"No se contempla prórroga.",
      ...(aDetail("partialDeadlines")?[aDetail("partialDeadlines").split(/\n/).map(x=>x.replace(/^(\d+)\s*\|\s*/,"Mes $1 desde el inicio: ")).join("\n")]:[]),
      "Cada frecuencia o plazo particular se aplica dentro del periodo contractual y cuando se active la tarea.",
    ],
    MINIMUM_TECHNICAL_REQUIREMENTS:[
      sentence(requirements),"Inventario o ámbito material:",sentence(technical.inventory),
      ...(sector?["Normativa sectorial aplicable a la prestación: "+sentence(sector)]:[]),
      ...optional("technical.accessibilityRegime","technical.equivalenceRegime","technical.specialRequirements"),
      ...tasks,
    ],
    PERSONNEL_MATERIAL_MEANS:[
      ...technical.tasks.map(t=>`${t.scope}: ${t.means||"Pendiente: determinar si deben especificarse medios vinculados a esta tarea."}`),
    ],
    SERVICE_PERSONNEL_SUBROGATION:[
      "La organización operativa se ajustará a las frecuencias y plazos de cada tarea. Los medios se destinan al servicio sin interferir en la autonomía organizativa de la contratista.",
      subrogation.required?"La información laboral y el régimen de subrogación se recogen en el PCAP; el PPT no reproduce datos del personal.":"Según la decisión validada, no procede incorporar información de subrogación al PPT.",
    ],
    COORDINATION_QUALITY:[
      sentence(control),...optional("technical.verificationMethods"),
      ...(aDetail("workPlan")?[sentence(aDetail("workPlan"))]:[]),
      matrix("Control operativo y constancia documental",["Actuación","Frecuencia y plazo","Evidencia de cumplimiento"],technical.tasks.map(t=>[t.scope,`Frecuencia o activación: ${t.frequency}\nPlazo: ${t.deadline}`,t.proof])),
    ],
    RECEPTION_CONFORMITY:[
      "La conformidad se referirá a la prestación realmente ejecutada y a las prescripciones, plazos y criterios técnicos establecidos.",sentence(conforming),
      matrix("Comprobación de las prestaciones y del resultado",["Actuación","Criterio técnico de conformidad"],technical.tasks.map(t=>[t.scope,t.acceptance||"Pendiente: criterio técnico de conformidad."])),
      "Si no consta evidencia suficiente o el resultado no alcanza el criterio definido, se dejará constancia de la incidencia para la decisión de conformidad que corresponda según el PCAP. La mera entrega de un parte no acredita por sí sola la ejecución correcta.",
    ],
    TECHNICAL_OBLIGATIONS:[
      "La contratista ejecutará las prestaciones con los medios, frecuencias, plazos y resultados descritos en los apartados técnicos, sin añadir obligaciones de licitación ni de solvencia.",
      ...(aDetail("workPlan")?["Programa de trabajo: "+sentence(aDetail("workPlan"))]:[]),
      ...(sector?["La ejecución respetará la normativa sectorial identificada en el apartado 4."]:[]),
      "Condiciones especiales con repercusión técnica y evidencias validadas:",sentence(special),
      "En el seguimiento de las obligaciones de igualdad retributiva y transparencia que resulten exigibles se respetará el régimen administrativo del PCAP y se utilizará únicamente la información necesaria y proporcionada; no se solicitarán datos retributivos individuales en la licitación por esta prescripción.",
      ...(equalPayValidated?["Comprobación durante la ejecución: "+sentence(equalPay.verification)]:[]),
    ],
    WARRANTY_SUPPORT:[
      completion.warrantyText||"Pendiente: comprobar el plazo de garantía contractual validado en Garantías.",
      "Los requisitos de mantenimiento y atención de incidencias durante la prestación son los definidos por tarea. No se introducen nuevos plazos de soporte por analogía.",
    ],
    INFORMATION_SECURITY:[
      ...([completion.data,completion.agreement,completion.ensText,completion.servers,completion.transfers].filter(Boolean)),
      ...optional("security.informationSecurityRegime","security.incidentContinuityRegime"),
      ...(aDetail("confidentialInformation")?["Información sujeta a confidencialidad: "+sentence(aDetail("confidentialInformation"))]:[]),
      ...(processorCondition?[
        ...["annex15Purpose","annex15Activities","annex15Subjects","annex15Categories","annex15Sensitive","annex15Operations","annex15Servers","annex15Subprocessing","annex15Transfers","annex15End","annex15Security","annex15Risk"].flatMap(key=>aRows(key)),
        "Comprobación de las salvaguardas del encargo: se exigirá evidencia del cumplimiento de las medidas de seguridad, la finalidad y operaciones autorizadas, el régimen de acceso, incidentes, devolución o supresión y la asistencia al responsable del tratamiento. No se ampliará el alcance por el PPT."
      ]:[]),
      ...(!completion.scenario?["Pendiente: definir el escenario de datos y seguridad."]:[]),
    ],
    ENVIRONMENT_WASTE:[
      ...optional("technical.environmentalTechnicalRegime"),
      "Las obligaciones ambientales y de gestión de residuos comprendidas en las condiciones especiales se verificarán, cuando resulten aplicables, conforme a las evidencias del apartado 8.",
    ],
    TECHNICAL_DOCUMENTATION_ANNEXES:[
      ...(eu?[fundingLines[0]!,fundingLines[1]!,fundingLines[2]!,...(eu.prtr?["Medidas específicas de ejecución de la operación: "+eu.prtrMeasures]:[])]:[]),"Las evidencias de ejecución se identificarán por tarea:",...technical.tasks.map(t=>`${t.scope}: ${t.proof}`),
      "Inventario o ámbito técnico: consta en el apartado 4 de este borrador.",
      technicalAnnexes?sentence(technicalAnnexes):"Pendiente: comprobar si procede incorporar anexos técnicos adicionales, identificarlos y verificar sus versiones antes de aprobar el PPT.",
    ],
  };
  const typographicalPcap=applyDocumentTypographyEntries(applyEqualPayLegalOverlay(rendered,"SERVICE",officialSource.sha256,equalPay),["Text_20_body","Normal"],["Tabla2","Tabla4"],["Tabla2"]);
  const docs=[
    {kind:"PCAP",name:"PCAP_BORRADOR.odt",bytes:writeOdtZip(branding?applyServiceEuBranding(typographicalPcap,branding):typographicalPcap)},
    {kind:"MEMORIA",name:"MEMORIA_BORRADOR.odt",bytes:canonical("MEMORIA JUSTIFICATIVA DEL CONTRATO DE SERVICIOS",caseId,title,serviceCanonicalSections("MEMORY",memorySections),branding,eu?.prtr)},
    {kind:"PPT",name:"PPT_BORRADOR.odt",bytes:canonical("PLIEGO DE PRESCRIPCIONES TÉCNICAS DEL CONTRATO DE SERVICIOS",caseId,title,serviceCanonicalSections("PPT",pptSections),branding,eu?.prtr)},
  ];
  // Review marks come from the explicit unresolved or verification entries produced by this generation,
  // not from an arbitrary keyword scan of user-provided evidence.
  const reviewState=(value:string):DocumentReviewMark["state"]=>/^(?:PENDIENTE DE REVISIÓN|Verificación humana:|Financiación europea: verificar|PRTR: comprobar|Pendiente de prueba de operatividad|Anexo I §15(?:\.E)?: (?:revisar|comprobar)|Anexo XII: la declaración)/u.test(value)?"PROPOSAL":"PENDING";
  const reviewMarks:DocumentReviewMark[]=[{text:DRAFT,state:"PROPOSAL"},...pending.map((value):DocumentReviewMark=>({text:value,state:reviewState(value)}))];
  // Each exact fallback below is added only when its originating fact is absent. Mark the body location,
  // not merely the cover issue list (whose descriptions can differ from the inserted placeholder).
  const missingText=[
    ...(!unit?["Pendiente: identificar la unidad promotora."]:[]),
    ...(!competenceBasis?["Pendiente: acreditar la competencia y, en su caso, la delegación. No se presume a partir del nombre del órgano."]:[]),
    ...(!sourcePcap.authorization?["Pendiente: confirmar la habilitación específica.","Pendiente de confirmar en Aptitud."]:[]),
    ...(!sourcePcap.mode||!options?["Pendiente de confirmar en Procedimiento."]:[]),
    ...(sourcePcap.mode==="URGENTE"&&!sourcePcap.urgencyDate?["pendiente de consignar en el paso de Procedimiento"]:[]),
    ...(needsScope===undefined||!locality||!paymentType?["Pendiente de confirmar."]:[]),
    ...(!tender.tie?["Pendiente: confirme en Criterios si procede añadir un criterio específico o aplicar el orden supletorio."]:[]),
    ...(!consequences?["Otras condiciones especiales: pendiente de confirmar en Condiciones especiales."]:[]),
    ...(sub.critical===undefined||sub.disclosure===undefined?["Pendiente de confirmar en Subcontratación."]:[]),
    ...(subrogation.required&&!subrogation.informationPenalty?["Pendiente de concretar."]:[]),
    ...(!completion.acceptance||!completion.invoicing?["Pendiente de confirmar en Ejecución."]:[]),
    ...(completion.warrantyMonths===undefined?["Pendiente de confirmar en Garantías."]:[]),
    ...(!completion.warrantyText?["Pendiente: confirmar el plazo y régimen de garantía contractual."]:[]),
    ...(!completion.noRevision&&!completion.affirmativeRevision?["Pendiente: confirmar el régimen de revisión de precios.","Revisión de precios: pendiente de confirmar en su paso de origen."]:[]),
    ...(!completion.scenario?["Pendiente de confirmar en Datos y seguridad.","Pendiente: definir el escenario de protección de datos.","Pendiente: definir el escenario de datos y seguridad."]:[]),
    ...(!manager?["Pendiente: identificar la persona o unidad responsable del contrato.","Pendiente: identificar la unidad responsable de la interlocución técnica."]:[]),
    ...(!known("criteria.economicSolvency")?["Pendiente: validar la acreditación de solvencia económica."]:[]),
    ...(!known("criteria.technicalSolvency")?["Pendiente: validar la acreditación de solvencia técnica."]:[]),
    ...(!known("guarantees.definitiveGuaranteeRegime")?["Pendiente: confirmar el régimen de garantía definitiva."]:[]),
    ...(!known("execution.assignmentRegime")?["Pendiente: confirmar el régimen de cesión."]:[]),
    ...(!known("technical.technicalPurpose")?["Pendiente: validar la finalidad técnica de la prestación."]:[]),
    ...technical.tasks.flatMap(t=>[...(!t.method?["Pendiente de desarrollar, o justificar que el alcance descrito es suficiente."]:[]),...(!t.means?["Pendiente de determinar si deben especificarse medios vinculados a esta tarea.","Pendiente: determinar si deben especificarse medios vinculados a esta tarea."]:[]),...(!t.acceptance?["Pendiente de concretar, o confirmar que la evidencia indicada permite comprobar el resultado.","Pendiente: criterio técnico de conformidad."]:[])]),
  ];
  reviewMarks.push(...missingText.map((text):DocumentReviewMark=>({text,state:"PENDING"})));
  if(!completion.warrantyText)reviewMarks.push({text:"Pendiente: comprobar el plazo de garantía contractual validado en Garantías.",state:"PENDING"});
  if(!technicalAnnexes)reviewMarks.push({text:"Pendiente: comprobar si procede incorporar anexos técnicos adicionales, identificarlos y verificar sus versiones antes de aprobar el PPT.",state:"PENDING"});
  if(completion.dir3.some(x=>!x.code)||completion.dir3.length!==3)reviewMarks.push({text:"Pendiente",state:"PENDING",wholeParagraph:true});
  // Exact generated Annex I paragraphs remain visibly pending in the working copy as well as in the issue list.
  if(annex.pending.length)for(const change of annex.changes)for(const value of change.paragraphs){
    if(/\b[Pp]endiente(?: de confirmar| de concretar| de determinar|:)/u.test(value))reviewMarks.push({text:value,state:reviewState(value)});
  }
  for(const doc of docs){doc.bytes=applyDocumentEditorialState(doc.bytes,"DRAFT",reviewMarks);}
  const legalAudit=auditEqualPayLegalOverlayEntries(readOdtZip(docs[0]!.bytes),equalPay);if(legalAudit.length)throw Error(legalAudit.join(" "));
  for(const doc of docs){const typographyBlockers=auditDocumentHyphenation(doc.bytes);if(typographyBlockers.length)throw new Error(doc.kind+": "+typographyBlockers.join(" "));}
  const operativity=assessServiceAsaOperativity(record,docs,officialSource.sha256);
  pending.push(...operativity.checks.filter(c=>c.status==="DISCREPANCIA").map(c=>"Prueba de operatividad: "+c.detail));
  const supplements=notice?[{kind:"ANNOUNCEMENT_TEXT",name:"TEXTO_PARA_ANUNCIO_NO_PUBLICABLE.txt",bytes:Buffer.from(notice,"utf8")}]:[];
  const manifest={caseId,profile:eu?"SERVICE_ASA_EU_OFFICIAL_BASE_DRAFT":"SERVICE_ASA_OFFICIAL_BASE_DRAFT",draftOnly:true,productionReady:false,humanAcceptanceRequired:true,
    pending,operativity,legalOverlay:equalPayOverlayManifest(officialSource.sha256,equalPay),source:officialSource,...(branding?{branding:serviceEuBrandingManifest(branding)}:{}),documents:docs.map(d=>({kind:d.kind,name:d.name,sha256:hash(d.bytes)})),
    supplements:supplements.map(d=>({kind:d.kind,name:d.name,sha256:hash(d.bytes)}))};
  const bytes=zipStoredFiles([...docs.concat(supplements).map(d=>({name:d.name,bytes:d.bytes})),{name:"manifest.json",bytes:Buffer.from(JSON.stringify(manifest,null,2))}]);
  return {bytes,sha256:hash(bytes),manifest,fileName:`BORRADOR_SERVICIOS_NO_PUBLICABLE_${caseId}.zip`};
}
