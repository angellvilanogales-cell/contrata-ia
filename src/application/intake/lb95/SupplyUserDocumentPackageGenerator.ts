import { equalPayOverlayManifest, supplyEqualPayDecision, EQUAL_PAY_PENDING_TEXT, equalPayDecisionIsValidated, auditEqualPayLegalOverlayEntries } from "../lb105/EqualPayLegalOverlay";
import { JDA_SUPPLY_ASA_2026 } from "../../../domain/documentModel/JdaSupplyAsaOctober2026Model";
import { isEuManagementMode } from "../lb96/ServiceAsaEuFunding";
import { applyServiceEuBranding, matchServiceEuBrandName, prepareServiceEuBranding, serviceEuBrandingManifest } from "../lb96/ServiceAsaEuBranding";
import { applyDocumentEditorialStateEntries, applyDocumentEditorialStateDetailedEntries, auditDocumentEditorialState, type DocumentReviewMark } from "../lb105/DocumentTypography";
import { pendingSupplyEditorialFacts } from "../lb94/SupplyEditorialReviewFacts";
import { inventorySupplyAnnexI, type StructuralAnnexSummary } from "./SupplyAsaAnnexReviewInventory";
import { isYes, isNotApplicable, supplyVariantLines } from "./SupplyAsaConditionalFields";
import { auditSupplyAsaMaterializedCatalogue } from "./SupplyAsaAnnexIResidualCompletion";
import { normalizeSupplyDocumentaryText } from "../lb94/SupplyDocumentaryText";
import { createHash } from "node:crypto";
import type { UniversalEditableTemplateBinaryStore } from "../lb23/UniversalOdtProductionRenderer";
import { readOdtZip, writeOdtZip } from "../lb23/OdtPackageCodec";
import type { UniversalEvidenceRecord } from "../lb52/UniversalEvidenceWorkspace";
import { generateSupplyGeneralEvidenceDocuments } from "../lb94/SupplyGeneralEvidenceDocumentGenerator";
import { assertAtomicDocumentPackage } from "../lb102/AtomicDocumentPackageGate";
import { renderSupplyAsaGeneralPcap, type SupplyAsaGeneralPcapResult } from "./SupplyAsaGeneralPcapRenderer";
import { zipStoredFiles } from "./StoredZipPackage";
import type { LB103PresentedGenerationSeals } from "../../universal/LB103AuthoritativeSupplyGeneration";
import { auditJdaSupplyAsaRenderedOdt, odtContentXmlToText } from "../lb35/JuntaSupplyAsaAnexoIResidualAudit";

export type SupplyAsaPackageProfile="SUPPLY_ASA_AUTOFINANCED_LB95"|"SUPPLY_ASA_EU_FUNDS_LB95";
export interface SupplyUserDocumentPackage {ready:boolean;fileName:string|null;mediaType:"application/zip";bytes:Uint8Array|null;sha256:string|null;manifest:null|{caseId:string;profile:SupplyAsaPackageProfile;generatedAt:string;documents:readonly {kind:"PCAP"|"MEMORIA"|"PPT";fileName:string;sha256:string;provenance:string}[];crossDocumentAuditReady:boolean;blockers:readonly string[];humanAcceptanceRequired:true;legalOverlay?:ReturnType<typeof equalPayOverlayManifest>;editorialReview?:{mode:"DRAFT"|"FINAL";pendingFields:readonly {fieldPath:string;label:string;help:string}[];blockers?:readonly string[]};branding?:ReturnType<typeof serviceEuBrandingManifest>;annexIReview?:{fileName:string;sha256:string;candidateCount:number;requiresReview:number;conditionalNotApplicable:number;structural?:StructuralAnnexSummary;publicationReady:false}};blockers:readonly string[];}
export type SupplyPcapRenderer=(input:{record:UniversalEvidenceRecord;templateStore:UniversalEditableTemplateBinaryStore})=>Promise<SupplyAsaGeneralPcapResult>;
function sha256(bytes:Uint8Array):string{return createHash("sha256").update(bytes).digest("hex");}
function textOf(bytes:Uint8Array):string{const entry=readOdtZip(bytes).find(item=>item.name==="content.xml");if(!entry)return"";return Buffer.from(entry.bytes).toString("utf8").replace(/<[^>]+>/g," ").replace(/&quot;/g,"\"").replace(/&apos;/g,"'").replace(/&amp;/g,"&").replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/\s+/g," ").trim();}
function contentXml(bytes:Uint8Array):string{const entry=readOdtZip(bytes).find(item=>item.name==="content.xml");return entry?Buffer.from(entry.bytes).toString("utf8"):"";}
function visibleXml(value:string):string{return value.replace(/<[^>]+>/g," ").replace(/&quot;/g,"\"").replace(/&apos;/g,"'").replace(/&amp;/g,"&").replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/\s+/g," ").trim();}
function denseTableCells(bytes:Uint8Array,pcap=false):string[]{const characterLimit=pcap?2500:900,wordLimit=pcap?400:140;return [...contentXml(bytes).matchAll(/<table:table-cell\b[^>]*>([\s\S]*?)<\/table:table-cell>/g)].map(match=>visibleXml(match[1]??"")).filter(value=>value.length>characterLimit||value.split(/\s+/).length>wordLimit);}
function catalogueReferences(record:UniversalEvidenceRecord):string[]{const rows=record.fields["economic.unitPrices"]?.value;if(!Array.isArray(rows))return[];return rows.map((item,index)=>item&&typeof item==="object"&&!Array.isArray(item)?String((item as Record<string,unknown>).reference??(item as Record<string,unknown>).referencia??`ART-${String(index+1).padStart(3,"0")}`):"").filter(Boolean);}
function catalogueDescriptions(record:UniversalEvidenceRecord):string[]{const rows=record.fields["economic.unitPrices"]?.value;if(!Array.isArray(rows))return[];return rows.map(item=>item&&typeof item==="object"&&!Array.isArray(item)?String((item as Record<string,unknown>).description??(item as Record<string,unknown>).denominacion??"").trim():"").filter(Boolean);}
function normalized(value:unknown):string{return String(value??"").replace(/\s+/g," ").trim();}
function euroPattern(cents: unknown): string {
 if (typeof cents !== "number" || !Number.isSafeInteger(cents)) return "";
 const formatted=new Intl.NumberFormat("es-ES",{minimumFractionDigits:2,maximumFractionDigits:2,useGrouping:"always"}).format(cents/100);
 return formatted.replaceAll(".",String.raw`\.?`);
}
function crossAudit(record:UniversalEvidenceRecord,pcap:Uint8Array,memory:Uint8Array,ppt:Uint8Array,templateId:string):string[]{
 const blockers:string[]=[];const texts={PCAP:textOf(pcap),MEMORIA:textOf(memory),PPT:textOf(ppt)};const object=normalized(normalizeSupplyDocumentaryText(String(record.fields.object?.value??""))),cpv=normalized(record.fields.cpvMain?.value);
 if(!object)blockers.push("Auditoría cruzada: falta objeto validado.");else for(const [kind,text] of Object.entries(texts))if(!text.includes(object))blockers.push(`${kind}: el objeto validado no aparece materializado.`);
 if(cpv){if(!texts.PCAP.includes(cpv))blockers.push("PCAP: el CPV validado no aparece materializado.");if(!texts.MEMORIA.includes(cpv))blockers.push("MEMORIA: el CPV validado no aparece materializado.");}
 for (const [path,label] of [["baseTenderBudgetCents","PBL"],["economic.legalEstimatedValueCents","VE"]] as const) {
  const pattern=euroPattern(record.fields[path]?.value);
  if (!pattern) {blockers.push(`Auditoría cruzada: falta ${label} numérico validado.`);continue;}
  const monetaryAmount=new RegExp(String.raw`(?<![\d.])${pattern}(?!\d)`);
  for (const kind of ["PCAP","MEMORIA"] as const) {
   if (!monetaryAmount.test(texts[kind])) blockers.push(`${kind}: no contiene el importe validado del ${label}.`);
  }
 }
 const residual=record.fields["administrative.pcapAnnexIResidualDecisions"]?.value as Record<string,unknown>|undefined;
 if(residual){
  const checks=[
   {label:"Régimen sectorial",text:isNotApplicable(residual.sectoralRegime)?"No se establece régimen jurídico sectorial específico por razón del objeto":String(residual.sectoralRegime??"")},
   ...supplyVariantLines(residual).map(text=>({label:"Variante",text})),
  ];
  const canonical=(s:string)=>normalized(normalizeSupplyDocumentaryText(s));
  for(const check of checks)if(check.text)for(const [kind,text] of Object.entries(texts)){
    // El XML puede tener nodos tipográficos y espacios no separables.
    if(!canonical(text).includes(canonical(check.text)))blockers.push(`${kind}: no refleja el dato validado de ${check.label}: ${check.text}.`);
  }
 }
 const funding=String(record.fields["economic.fundingSource"]?.value??"");const expectedEu=funding==="EU_FUNDS";if(templateId.includes("EU_FUNDS")!==expectedEu)blockers.push("PCAP: el modelo oficial no coincide con la financiación validada.");
  for(const [kind,text] of Object.entries(texts)){for(const marker of ["Modo ejemplo","se presupone aportada","provisionalmente","debe comprobar y validar","sin convertir este plazo legal en una fecha de pago inventada","decisiones jurídicas validadas en el expediente","Servicio erues","mercahdaising","por la cantidad de por la cantidad de"]){if(text.toLocaleLowerCase("es-ES").includes(marker.toLocaleLowerCase("es-ES")))blockers.push(`${kind}: contiene lenguaje interno, provisional o una errata no admisible: «${marker}».`);}}
 for(const token of ["AUTOFINANCED","EU_FUNDS","QUOTES_OR_CATALOGUES","ORDINARY_GLOBAL_PRICE","ABIERTO_SIMPLIFICADO_ABREVIADO"]){if(texts.MEMORIA.includes(token)||texts.PPT.includes(token))blockers.push(`Auditoría documental: el código interno ${token} debe transformarse a una denominación en español.`);}
 const memoryGeneric=["se regirán por el PCAP","son los validados en el expediente","se ajustarán a los datos validados","sujeta a revisión y validación humana","evaluableMedianteFormula","ponderacion:"];
 for(const marker of memoryGeneric)if(texts.MEMORIA.toLocaleLowerCase("es-ES").includes(marker.toLocaleLowerCase("es-ES")))blockers.push(`MEMORIA: contiene una remisión o expresión interna que debe sustituirse por la justificación material: «${marker}».`);
 const pptGeneric=["Ejecutar "+object+", conforme al alcance","conforme al expediente validado","formarán parte de las obligaciones de ejecución"];
 for(const marker of pptGeneric)if(marker&&texts.PPT.toLocaleLowerCase("es-ES").includes(marker.toLocaleLowerCase("es-ES")))blockers.push(`PPT: contiene una prescripción genérica insuficiente: «${marker}».`);
 try{blockers.push(...auditSupplyAsaMaterializedCatalogue(pcap,record));}catch(error){blockers.push(error instanceof Error?error.message:String(error));}
 try{const residual=auditJdaSupplyAsaRenderedOdt(pcap, true);for(const finding of residual.blockers)blockers.push(`PCAP: ${finding}`);}catch(error){blockers.push(`PCAP: no ha podido auditarse materialmente el Anexo I (${error instanceof Error?error.message:String(error)}).`);}
  for(const marker of ["TÍTULO DEL CONTRATO: _______","EXPEDIENTE: _______","LOCALIDAD: _______"])if(texts.PCAP.includes(marker))blockers.push(`PCAP: permanece sin cumplimentar un dato del órgano de contratación: «${marker}».`);
 const base=euroPattern(record.fields.baseTenderBudgetCents?.value);
 const total=euroPattern(record.fields["economic.initialPblVatIncludedCents"]?.value);
 if(base&&total&&base!==total){
  const amountWithVat=new RegExp(String.raw`(?<![\d.])${base}\s*(?:(?:€|euros?)\s*)?\(?\s*IVA incluido\b|\bIVA incluido\s*\)?\s*:\s*${base}(?![\d.,])`,"i");
  if(amountWithVat.test(texts.PCAP))blockers.push(`PCAP: el PBL sin IVA figura identificado como un importe con IVA incluido.`);
 }
 for(const [kind,bytes] of [["PCAP",pcap],["MEMORIA",memory],["PPT",ppt]] as const){const dense=denseTableCells(bytes,kind==="PCAP");if(dense.length)blockers.push(`${kind}: contiene ${dense.length} celdas con texto excesivamente denso; el catálogo debe distribuirse en filas y columnas legibles.`);}
 const references=catalogueReferences(record);if(references.length>1){for(const reference of references){if(!texts.MEMORIA.includes(normalizeSupplyDocumentaryText(reference)))blockers.push(`MEMORIA: falta la referencia tabular ${reference}.`);if(!texts.PPT.includes(reference))blockers.push(`PPT: falta la referencia tabular ${reference}.`);}}
 const descriptions=catalogueDescriptions(record);if(descriptions.length>2&&descriptions.filter(description=>description.length>2&&object.toLocaleLowerCase("es-ES").includes(description.toLocaleLowerCase("es-ES"))).length>=3)blockers.push("OBJETO: reproduce una lista de artículos. Debe expresar la prestación de forma sintética y remitir el desglose al catálogo tabular de la Memoria y del PPT.");
 for(const [kind,text] of Object.entries(texts)){if(/fabricad[oa]\s+en\s+(?:eu|ue|unión europea)/i.test(text))blockers.push(`${kind}: contiene una exigencia de origen geográfico («fabricado en UE») que debe sustituirse por prestaciones, normas o acreditaciones objetivas y equivalentes.`);}
 const personalUse = /merchandising|material divulgativo|artículos promocionales|bolígrafo|mochila|botella térmica|auricular/i.test([object, ...descriptions].join(" "));
 if (/no procede[^.]{0,120}no (?:será|es|son) utilizado por personas físicas/i.test(texts.PPT)
   || (personalUse && /no está destinada directamente a ser utilizada por personas físicas/i.test(texts.PPT)))blockers.push("PPT: la exclusión de accesibilidad no es coherente con bienes destinados al uso de personas físicas y debe revisarse conforme al artículo 126.3 LCSP.");
 return [...new Set(blockers)];
}

export async function generateSupplyUserDocumentPackage(input:{record:UniversalEvidenceRecord;templateStore:UniversalEditableTemplateBinaryStore;pcapRenderer?:SupplyPcapRenderer;authoritativeSeals?:LB103PresentedGenerationSeals;}):Promise<SupplyUserDocumentPackage>{
 const blockers:string[]=[];const renderer=input.pcapRenderer??renderSupplyAsaGeneralPcap;const pcap=await renderer({record:input.record,templateStore:input.templateStore});if(!pcap.ready||!pcap.document)blockers.push(...pcap.blockers.map(item=>`PCAP: ${item}`));const general=await generateSupplyGeneralEvidenceDocuments({record:input.record,templateStore:input.templateStore});if(!general.ready)blockers.push(...general.blockers);if(blockers.length||!pcap.document||general.documents.length!==2)return{ready:false,fileName:null,mediaType:"application/zip",bytes:null,sha256:null,manifest:null,blockers};
 const memory=general.documents.find(item=>item.kind==="MEMORY"),ppt=general.documents.find(item=>item.kind==="PPT");if(!memory||!ppt)return{ready:false,fileName:null,mediaType:"application/zip",bytes:null,sha256:null,manifest:null,blockers:["No se han producido Memoria y PPT generales."]};
 const funding=String(input.record.fields["economic.fundingSource"]?.value??"");const profile:SupplyAsaPackageProfile=funding==="EU_FUNDS"?"SUPPLY_ASA_EU_FUNDS_LB95":"SUPPLY_ASA_AUTOFINANCED_LB95";const packageVersion=`${profile}_ATOMIC_V1`;const crossBlockers=crossAudit(input.record,pcap.document.bytes,memory.bytes,ppt.bytes,pcap.document.templateId);const safeId=input.record.caseId.replaceAll("/","-");
 const annexReview=inventorySupplyAnnexI(contentXml(pcap.document.bytes),input.record);
 const pendingFacts=pendingSupplyEditorialFacts(input.record);
 const equalPay=supplyEqualPayDecision(input.record);
 const legalOverlay=equalPayOverlayManifest(profile==="SUPPLY_ASA_EU_FUNDS_LB95"?JDA_SUPPLY_ASA_2026.EU_FUNDS.sha256:JDA_SUPPLY_ASA_2026.AUTOFINANCED.sha256,equalPay);
 const residualField=input.record.fields["administrative.pcapAnnexIResidualDecisions"];
 const fundingFacts=residualField?.status==="HUMAN_VALIDATED"&&residualField.humanValidated&&residualField.humanValidation?.by&&residualField.humanValidation.at&&residualField.value&&typeof residualField.value==="object"&&!Array.isArray(residualField.value)?residualField.value as Record<string,unknown>:undefined;
 const fund=typeof fundingFacts?.euFundName==="string"?fundingFacts.euFundName:"";
 const brandId=matchServiceEuBrandName(fund);
 const branding=funding==="EU_FUNDS"?prepareServiceEuBranding({fund,prtr:brandId==="PRTR",...(isEuManagementMode(fundingFacts?.euManagementMode)?{managementMode:fundingFacts.euManagementMode}:{}),...(typeof fundingFacts?.euOperationReference==="string"?{operationReference:fundingFacts.euOperationReference}:{})}):undefined;
 const brandingBlockers=branding?(!branding.resources.length?["Financiación europea: faltan emblemas oficiales acreditados del programa declarado. "+branding.pending.join(" ")]:branding.id==="PRTR"?["Financiación PRTR: comprobar y acreditar los emblemas de la autoridad específica de la operación."]:[]):[];

 // The editable review package and the final consent use identical ODT bytes.
 // Never erase outstanding marks to make a review-ready document look definitive.
 const mode=annexReview.requiresReview>0||annexReview.structural.requiresReview>0||pendingFacts.length||brandingBlockers.length||legalOverlay.blockers.length?"DRAFT" as const:"FINAL" as const;
 const editorialReview={mode,pendingFields:pendingFacts.map(({fieldPath,label,help})=>({fieldPath,label,help})),...((brandingBlockers.length||legalOverlay.blockers.length)?{blockers:[...brandingBlockers,...legalOverlay.blockers]}:{})};
 const brandEntries=(bytes:Uint8Array)=>branding?applyServiceEuBranding(readOdtZip(bytes),branding):readOdtZip(bytes);
 let documents:{kind:"PCAP"|"MEMORIA"|"PPT";fileName:string;bytes:Uint8Array;sha256:string;provenance:string}[];
 try{
  const pcapMarks:DocumentReviewMark[]=annexReview.rows.filter(x=>x.classification==="REQUIRES_REVIEW").map(x=>({text:x.text,line:x.line,state:"PENDING" as const,scope:"SUPPLY_ANNEX_I" as const,mark:"RESIDUAL" as const}));
  if(!equalPayDecisionIsValidated(equalPay)&&!pcapMarks.some(mark=>mark.text===EQUAL_PAY_PENDING_TEXT)&&contentXml(pcap.document.bytes).includes(EQUAL_PAY_PENDING_TEXT))pcapMarks.push({text:EQUAL_PAY_PENDING_TEXT,state:"PENDING",scope:"SUPPLY_ANNEX_I",mark:"TEXT"});
  const memoryMarks=pendingFacts.map(x=>({text:x.unknownText,state:"PENDING" as const}));
  const pcapEditorial=applyDocumentEditorialStateDetailedEntries(brandEntries(pcap.document.bytes),mode,pcapMarks);
  const memoryEditorial=applyDocumentEditorialStateDetailedEntries(brandEntries(memory.bytes),mode,memoryMarks);
  if(pcapEditorial.unmatched.length||memoryEditorial.unmatched.length)throw Error("No se localizaron de forma unívoca todas las marcas de datos pendientes.");
  const legalAudit=auditEqualPayLegalOverlayEntries(pcapEditorial.entries,equalPay);if(legalAudit.length)throw Error(legalAudit.join(" "));
  const pcapBytes=writeOdtZip(pcapEditorial.entries);
  const memoryBytes=writeOdtZip(memoryEditorial.entries);
  const pptBytes=writeOdtZip(applyDocumentEditorialStateEntries(brandEntries(ppt.bytes),mode));
  documents=[{kind:"PCAP" as const,fileName:pcap.document.fileName,bytes:pcapBytes,sha256:sha256(pcapBytes),provenance:`OFFICIAL_MODEL:${pcap.document.templateId}`},{kind:"MEMORIA" as const,fileName:`Memoria_${safeId}.odt`,bytes:memoryBytes,sha256:sha256(memoryBytes),provenance:"CONTRATA_IA_DERIVED_GENERAL_TEMPLATE"},{kind:"PPT" as const,fileName:`PPT_${safeId}.odt`,bytes:pptBytes,sha256:sha256(pptBytes),provenance:"CONTRATA_IA_DERIVED_GENERAL_TEMPLATE"}];
  for(const [d,original] of documents.map((d,i)=>[d,[pcap.document!.bytes,memory.bytes,ppt.bytes][i]!] as const)){
   const audit=auditDocumentEditorialState(d.bytes,mode);if(audit.blockers.length)throw Error(d.kind+": "+audit.blockers.join(" "));
   if(odtContentXmlToText(contentXml(d.bytes))!==odtContentXmlToText(contentXml(original)))throw Error(d.kind+": la transformación tipográfica alteró el texto materializado.");
  }
 }catch(error){return{ready:false,fileName:null,mediaType:"application/zip",bytes:null,sha256:null,manifest:null,blockers:["Revisión tipográfica: "+(error instanceof Error?error.message:String(error))]};}

 let atomic;try{atomic=assertAtomicDocumentPackage({caseId:input.record.caseId,packageVersion,canonicalSnapshot:input.record,documents,crossDocumentBlockers:crossBlockers});}catch(error){return{ready:false,fileName:null,mediaType:"application/zip",bytes:null,sha256:null,manifest:null,blockers:[error instanceof Error?error.message:String(error)]};}
 const residual=input.record.fields["administrative.pcapAnnexIResidualDecisions"]?.value as Record<string,unknown>|undefined;
 const noticeText=residual&&isYes(residual.allowVariants)?[
  "BORRADOR DE TEXTO PARA ANUNCIO. NO PUBLICAR SIN REVISIÓN ADMINISTRATIVA.",
  "Expediente: "+input.record.caseId,
  "Objeto: "+String(input.record.fields.object?.value??""),
  "Admisibilidad de variantes: Sí, conforme al artículo 142 LCSP y al apartado 5 del Anexo I.",
  ...supplyVariantLines(residual),
  "Presentación: utilice una ficha separada por alternativa autorizada de acuerdo con el Anexo V. Se aplicarán los criterios objetivos del apartado 7 del Anexo I.",
  "Compruebe el campo de variantes y sus condiciones en la plataforma de licitación antes de publicar; este borrador no acredita dicha comprobación."
 ].join("\n\n"):undefined;
 const reviewFile={name:"REVISION_ANEXO_I_NO_PUBLICAR.json",bytes:Buffer.from(JSON.stringify(annexReview,null,2),"utf8")};
 const notice=noticeText?{name:"BORRADOR_ANUNCIO_VARIANTES_NO_PUBLICAR.txt",bytes:Buffer.from(noticeText,"utf8")}:undefined;
 const generatedAt=input.record.updatedAt;const manifest={caseId:input.record.caseId,profile,generatedAt,...atomic,...(input.authoritativeSeals?{authoritativeSeals:{...input.authoritativeSeals}}:{}),documents:documents.map(({kind,fileName,sha256:hash,provenance})=>({kind,fileName,sha256:hash,provenance,snapshotHash:atomic.snapshotHash,generationId:atomic.generationId})),crossDocumentAuditReady:true,blockers:[] as string[],humanAcceptanceRequired:true as const,editorialReview,legalOverlay,...(branding?{branding:serviceEuBrandingManifest(branding)}:{}),annexIReview:{fileName:reviewFile.name,sha256:sha256(reviewFile.bytes),candidateCount:annexReview.candidateCount,requiresReview:annexReview.requiresReview,conditionalNotApplicable:annexReview.conditionalNotApplicable,structural:{version:annexReview.structural.version,tables:annexReview.structural.tables,checkboxes:annexReview.structural.checkboxes,requiresReview:annexReview.structural.requiresReview},publicationReady:false as const},...(notice?{supplementalReviewFiles:[{fileName:notice.name,sha256:sha256(notice.bytes),status:"BORRADOR_NO_PUBLICABLE",pending:"Comprobar el campo y las condiciones de variantes en el anuncio de licitación."}]}:{})};const zip=zipStoredFiles([...documents.map(item=>({name:item.fileName,bytes:item.bytes})),reviewFile,...(notice?[notice]:[]),{name:"manifest.json",bytes:Buffer.from(JSON.stringify(manifest,null,2),"utf8")}]);return{ready:true,fileName:`Contrata-IA_${safeId}_PCAP-Memoria-PPT.zip`,mediaType:"application/zip",bytes:zip,sha256:sha256(zip),manifest,blockers:[]};
}
