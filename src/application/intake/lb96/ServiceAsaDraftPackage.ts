import { readServiceGuidedPrice } from "./ServiceAsaGuidedPrice";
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
function p(line:string,style="P35"){return `<text:p text:style-name="${style}">${escape(line)}</text:p>`;}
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
type Change={index:number; apply:(original:string)=>string};
function placeholder(index:number,value:string,match=/>_{3,}(?=<)/u):Change {
  return {index,apply(original){
    if(!match.test(original))throw new Error(`No se encontró el destino físico ${index}.`);
    const space=[678,679,680].includes(index)?" ":"";
    return original.replace(match,()=>">"+escape(value)+space);
  }};
}
function after(index:number,...items:string[]):Change {
  return {index,apply:original=>original+items.map(item=>p(item)).join("")};
}
function scoped(original:string,term:string,replace:string,index:number) {
  if(!original.includes(term))throw new Error(`Texto original no reconocido en ${index}.`);
  return original.replace(term,()=>replace);
}

function replaceTableRows(xml:string, header:string, rows:readonly (readonly string[])[]):string {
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
    const updated=model.replace(/(<table:table-cell(?=[ >])[^>]*>).*?(<\/table:table-cell>)/gsu,(_,open,close)=>open+p(data[n++]??"","P126")+close);
    if(n!==data.length)throw new Error("Columnas oficiales incompatibles: "+header);
    return updated;
  }).join("");
  const first=matches[1]!.index, last=matches.at(-1)!;
  return xml.slice(0,start)+table.slice(0,first)+newRows+table.slice(last.index+last[0].length)+xml.slice(end+"</table:table>".length);
}

function canonical(title:string,caseId:string,sections:readonly (readonly [string,readonly string[]])[]) {
  const body=sections.map(([heading,values],i)=>`<text:h text:style-name="Section" text:outline-level="1">${escape(`${i+1}. ${heading}`)}</text:h>`+values.map(value=>p(value,"Body")).join("")).join("");
  const content=`<?xml version="1.0" encoding="UTF-8"?><office:document-content ${drawNs} office:version="1.2"><office:automatic-styles><style:style style:name="Title" style:family="paragraph"><style:text-properties fo:font-size="16pt" fo:font-weight="bold" fo:color="#154638"/></style:style><style:style style:name="Section" style:family="paragraph"><style:paragraph-properties fo:margin-top="0.35cm" fo:keep-with-next="always"/><style:text-properties fo:font-size="12pt" fo:font-weight="bold" fo:color="#164f3f"/></style:style><style:style style:name="Body" style:family="paragraph"><style:paragraph-properties fo:line-height="115%" fo:margin-bottom="0.18cm"/><style:text-properties fo:font-size="11pt"/></style:style></office:automatic-styles><office:body><office:text>${p(DRAFT,"Title")}${p(title,"Title")}${p("Expediente: "+caseId,"Body")}${body}</office:text></office:body></office:document-content>`;
  const styles=`<?xml version="1.0" encoding="UTF-8"?><office:document-styles ${drawNs} office:version="1.2"><office:styles><style:default-style style:family="paragraph"><style:text-properties fo:font-size="11pt"/></style:default-style><style:style style:name="Footer" style:family="paragraph"><style:paragraph-properties fo:text-align="end"/><style:text-properties fo:font-size="8pt" fo:color="#4A4A4A"/></style:style></office:styles><office:automatic-styles><style:page-layout style:name="A4"><style:page-layout-properties fo:page-width="21cm" fo:page-height="29.7cm" style:print-orientation="portrait" fo:margin="2cm"/></style:page-layout></office:automatic-styles><office:master-styles><style:master-page style:name="Standard" style:page-layout-name="A4"><style:footer><text:p text:style-name="Footer">NO PUBLICABLE · <text:page-number text:select-page="current">1</text:page-number></text:p></style:footer></style:master-page></office:master-styles></office:document-styles>`;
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
  const caseId=record.caseId, title=text(record,"object"), cpv=text(record,"cpvMain");
  if(!/^\d{8}-\d$/u.test(cpv))throw new Error("Valide un código CPV principal completo.");
  const sites=lines(record,"technical.executionLocations");
  const need=text(record,"need"), ownMeans=text(record,"service.insufficiencyOfOwnMeansJustification");
  const authority=text(record,"administrative.contractingAuthority"), lots=text(record,"lots.noDivisionJustification");
  const base=integer(record,"baseTenderBudgetCents",1),vat=integer(record,"economic.initialVatAmountCents");
  const gross=integer(record,"economic.initialPblVatIncludedCents",1),ve=integer(record,"economic.legalEstimatedValueCents",1);

  if(base+vat!==gross || ve<base || ve>=6_000_000) throw new Error("La base, el IVA, el PBL o el valor estimado no concilian con el perfil abreviado.");
  const duration=integer(record,"durationMonths",1), extensions=integer(record,"extensionMonths");
  const requirements=text(record,"technical.technicalRequirements"), control=text(record,"service.performanceControlRegime");
  const conforming=text(record,"execution.receiptAndAcceptanceRegime");
  const components=parseServicePriceComponents(confirmed(record,"service.priceComponents"));
  if(components.reduce((sum,row)=>sum+row.amountCents,0)!==base)throw new Error("La suma de las prestaciones debe igualar la base sin IVA.");
  const review=parseServiceAsaReview(confirmed(record,"service.asaReviewDecisions"));
  const {increaseCents,target,comparison}=reconcileServiceAsaReview(review,base,gross,ve,extensions,components);
  const {budget,award,condition,technical,modification,subrogation}=review;
  const guidedPrice=readServiceGuidedPrice(record.fields);
  if(guidedPrice){
    const fixed=components.some(c=>c.mode==="FIXED"),unit=components.some(c=>c.mode==="UNIT");
    const actual=fixed&&unit?"FIXED_AND_UNIT":fixed?"FIXED_ONLY":"UNIT_ONLY";
    if(actual!==guidedPrice.basis)throw new Error("Las prestaciones de D20 no respetan la modalidad de precio validada en el paso 3. Revise las filas a tanto alzado y por unidades.");
    if(award.pricePoints!==guidedPrice.points||award.guidedPriceMethod!==guidedPrice.method){
      throw new Error("La fórmula de precio validada en el paso 3 cambió o no se ha incorporado. Vuelva a abrir D20, revise los datos recuperados y guárdelos de nuevo.");
    }
  }
  const veMethod=`Importe inicial sin IVA: ${cash(base)}; prórrogas: ${cash(modification.extensionCents)}; modificación al alza: ${cash(increaseCents)}.`;
  const costs=[`Costes directos: ${cash(budget.direct)}; costes indirectos: ${cash(budget.indirect)}; restantes gastos y margen: ${cash(budget.other)}.`,`Base de cálculo laboral: ${budget.labour}`,`Fuente y método de precios: ${budget.pricingEvidence}`];
  const priceFormula=guidedPrice?`Precio: ${award.pricePoints} puntos. Fórmula validada en el paso 3: ${guidedPrice.method}`:`Precio: ${award.pricePoints} puntos. Importe de comparación sin IVA = ${comparison}. Para las ofertas admitidas: puntos = ${award.pricePoints} × menor importe de comparación admitido / importe de comparación de la oferta, redondeado a dos decimales. El importe de comparación será positivo; las unidades estimadas solo sirven para comparar y no garantizan consumo.`;
  const qual=(q:typeof award.quality[number])=>`${q.name} · ${q.points} puntos: ${q.method} Vinculación: ${q.link}`;
  const special=`${condition.text} Comprobación: ${condition.verification}`;
  const more=modification.increase?`Mayores necesidades limitadas a «${target!.label}» (DA 33.ª LCSP). Causa: ${modification.increase.cause}`:"No se prevé modificación al alza por mayores necesidades.";
  const moreLimit=modification.increase?`Hasta ${modification.increase.extraUnits} unidades adicionales al precio unitario adjudicado, sin cambiarlo; máximo estimado sin IVA: ${cash(increaseCents)}. No afecta al tanto alzado ni garantiza consumo.`:"No procede.";
  const moreProcess=modification.increase?`Se tramitará antes de agotar el presupuesto máximo aplicable a esa prestación. ${modification.increase.procedure}`:"No procede.";
  const subDecision=`Subrogación: ${subrogation.required?"Sí":"No"}. ${subrogation.reason}`;
  const tasks=technical.tasks.map(t=>`${t.scope} Frecuencia o activación: ${t.frequency} Plazo: ${t.deadline} Verificación: ${t.proof}`);
  const narrativeFields = [
    ["Objeto",title],["Necesidad",need],["Insuficiencia de medios",ownMeans],["Motivación de lotes",lots],
    ["Prescripciones técnicas",requirements],["Seguimiento",control],["Recepción y conformidad",conforming],
    ["Inventario",technical.inventory],...tasks.map(task=>["Alcance técnico",task] as const),
    ["Condición especial",special],["Modificación",more],["Modificación",moreProcess],
    ["Subrogación",subDecision],["Presupuesto",budget.pricingEvidence],["Presupuesto",budget.labour],
    ["Valoración de ofertas",award.abnormal],["Fórmula de precio",guidedPrice?.method??""],...award.quality.flatMap(q=>[["Valoración de ofertas",qual(q)],["Acreditación de criterios",q.proof]] as const),
    ...components.flatMap(row=>[["Denominación de la prestación",row.label],["Unidad de precio",row.unit??""],["Condiciones de abono",row.paymentCondition]]),
  ] as const;
  const retired=record.fields["technical.executionLocations"]?.executionLocationHistory?.retired??[];
  const affected=[...new Set(narrativeFields.filter(([,description])=>narrativeUsesRetiredExecutionLocation(description,sites,retired)).map(([label])=>label))];
  if(affected.length)throw new Error(`Hay referencias a un lugar de ejecución anterior. Corrija y vuelva a validar: ${affected.join(", ")}.`);
  const economics=components.map(row=>`${row.label}: ${row.mode==="FIXED"?"a tanto alzado":`${row.quantity} unidades estimadas (unidad: ${row.unit}) × ${cash(row.rateCents!)} por unidad (precio máximo)`}; ${cash(row.amountCents)} sin IVA.`);
  const payments=components.map(row=>`${row.label}: ${row.paymentCondition}`);
  const totals=[`Base sin IVA: ${cash(base)}. IVA: ${cash(vat)}. Presupuesto base de licitación (IVA incluido): ${cash(gross)}.`,`Valor estimado: ${cash(ve)} sin IVA. ${veMethod}`];
  const pending=["PENDIENTE DE REVISIÓN: restantes decisiones y anexos aplicables, justificación del procedimiento, revisión jurídica y técnica, y aceptación humana. Este borrador no habilita publicación."];
  const annexOffer=[`Se compromete a ejecutar el contrato de acuerdo con los pliegos y a formular los siguientes precios, sin IVA:`,
    ...components.map(row=>row.mode==="FIXED"?
      `${row.label} · Importe total ofertado sin IVA (letra y cifra): _____________________ €.`:
      `${row.label} · Precio unitario ofertado sin IVA (letra y cifra, por ${row.unit}): _____________________ €.`)];
  const entries=readOdtZip(source), file=entries.find(x=>x.name==="content.xml");
  if(!file)throw new Error("No consta el contenido editable del PCAP.");
  const xml=Buffer.from(file.bytes).toString("utf8"), paragraphs=physicalParagraphs(xml);
  const changes:Change[]=[
    after(3,DRAFT,...pending),after(7,caseId),after(9,title),after(11,sites.join("; ")),after(15,cpv),
    placeholder(617,title),placeholder(618,caseId),placeholder(619,sites.join("; ")),
    placeholder(624,title),placeholder(625,cpv),
    {index:629,apply:original=>scoped(original,"Sí/No","No",629)+p(lots)},
    placeholder(631,"No procede (sin división en lotes)."),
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
    {index:769,apply:original=>scoped(original,"Sí/No",subrogation.required?"Sí":"No",769)+p(subDecision)},
    {index:770,apply:original=>subrogation.required?original:""},
    {index:795,apply:original=>scoped(original,"Sí/No",award.quality.length?"No":"Sí",795)+ (award.singleJustification?p(award.singleJustification):"")},
    after(798,priceFormula),
    ...[799,800].map((index,j)=>({index,apply:()=>award.quality[j]?p(qual(award.quality[j]!)):""})),
    ...[806,807].map((index,j)=>({index,apply:()=>award.quality[j]?p(`${award.quality[j]!.name}: ${award.quality[j]!.proof}`):""})),
    placeholder(809,award.abnormal),
    placeholder(825,special),
    placeholder(918,"Pagos parciales. Véase la condición de abono de cada prestación."),
    {index:919,apply:original=>placeholder(919,"Según la prestación:").apply(original)+payments.map(line=>p(line)).join("")},
    {index:980,apply:original=>scoped(scoped(original,">_</text:span>","></text:span>",980),">______</text:span>",`>${modification.reductionPercent}</text:span>`,980)},
    {index:982,apply:()=>p(more,"P108")},
    {index:985,apply:()=>p(moreLimit,"P179")},
    {index:986,apply:()=>p(moreProcess,"P180")},
    ...[988,990,991,992].map(index=>({index,apply:()=>""})),
    placeholder(1219,caseId),placeholder(1220,title),placeholder(1221,"No procede (sin división en lotes)."),
    {index:1229,apply:original=>{
      if(!original.includes("Se compromete,")||!original.includes("son objeto de licitación"))throw new Error("No se reconoce la fórmula original de oferta.");
      return [...annexOffer,guidedPrice?`Importe de referencia sin IVA para totalizar la oferta = ${comparison}: _____________________ €. La puntuación se obtiene aplicando la fórmula del apartado 7 del Anexo I.`:`Importe de comparación sin IVA = ${comparison}: _____________________ €.`,...award.quality.map(q=>`${q.name}: consigne la oferta o adjunte su prueba según el apartado 7 del Anexo I.`)].map(line=>p(line,"P149")).join("");
    }},
    {index:1232,apply:original=>scoped(original,'A esta cantidad le corresponde un IVA <text:span text:style-name="T1598">de</text:span>',guidedPrice?"IVA separado, calculado sobre el importe de referencia sin IVA (al tipo o tipos aplicables):":"IVA separado, calculado sobre el importe de comparación sin IVA (al tipo o tipos aplicables):",1232)},
    {index:1238,apply:()=>p("Solo se admitirá una oferta por licitador. Compruébense los límites del Anexo I: para cada prestación, importe fijo máximo o tarifa unitaria máxima, según corresponda; y límite global sin IVA del "+(guidedPrice?"importe de referencia.":"importe de comparación."),"P149")},
    {index:1482,apply:()=>subrogation.required?p(`${subDecision} Información aportada por quien emplea al personal; referencia: ${subrogation.source}.`,"P226"):p("No procede en este expediente de prueba.","P226")},
  ];
  let output=xml;
  for(const change of changes.sort((a,b)=>b.index-a.index)){
    const row=paragraphs[change.index];
    if(!row||row.end<row.start)throw new Error(`Ancla física ausente: ${change.index}.`);
    output=output.slice(0,row.start)+change.apply(xml.slice(row.start,row.end))+output.slice(row.end);
  }
  output=replaceTableRows(output,">Año</text:p>",budget.annualities.map(a=>[String(a.year),cash(a.gross),a.budgetCode]));
  output=replaceTableRows(output,"Identificador del trabajador/a",subrogation.staff.map(w=>[w.code,w.agreement,w.category,w.contract,w.hours,w.seniority,w.expiry,cash(w.salary),cash(w.contribution)]));
  if(subrogation.required){
    const header=output.indexOf("Identificador del trabajador/a");
    const tableEnd=output.indexOf("</table:table>",header)+"</table:table>".length;
    output=output.slice(0,tableEnd)+subrogation.staff.map(w=>p(`${w.code} · Pactos aplicables: ${w.terms}`)).join("")+output.slice(tableEnd);
  }
  const rendered=entries.map(x=>x.name===file.name?{...x,bytes:Buffer.from(output,"utf8")}:x);
  if(computeOdtStyleFingerprint(rendered)!==computeOdtStyleFingerprint(entries))throw new Error("El render del borrador ha alterado los estilos del modelo.");
  const docs=[
    {kind:"PCAP",name:"PCAP_BORRADOR.odt",bytes:writeOdtZip(rendered)},
    {kind:"MEMORIA",name:"MEMORIA_BORRADOR.odt",bytes:canonical("MEMORIA JUSTIFICATIVA DEL CONTRATO DE SERVICIOS",caseId,[
      ["Necesidad e insuficiencia de medios propios",[need,ownMeans]],["Objeto y lugar de ejecución",[title,`CPV: ${cpv}.`,...sites]],["División en lotes",[lots]],
      ["Presupuesto, precio y valor estimado",[...totals,...costs,...economics,...budget.annualities.map(a=>`${a.year}: ${cash(a.gross)} con IVA; aplicación ${a.budgetCode}.`)]],["Plazo y financiación",[`Plazo inicial: ${duration} meses.`,extensions?`Prórroga: ${extensions} meses.`:"Sin prórroga.","Fondos propios."]],
      ["Procedimiento y control",["Abierto simplificado abreviado. Órgano de contratación: "+authority+".","Seguimiento: "+control,...payments]],["Adjudicación y condiciones de ejecución",[priceFormula,...award.quality.map(qual),award.singleJustification||"Pluralidad de criterios.",award.abnormal,special,subDecision]],["Modificación",[more,moreLimit,moreProcess]],["Decisiones pendientes",pending],
    ])},
    {kind:"PPT",name:"PPT_BORRADOR.odt",bytes:canonical("PLIEGO DE PRESCRIPCIONES TÉCNICAS DEL CONTRATO DE SERVICIOS",caseId,[
      ["Objeto y finalidad",[title,need]],["Lugar y plazo de ejecución",[...sites,`Plazo inicial: ${duration} meses.`]],
      ["Prescripciones técnicas",[requirements,technical.inventory,...tasks]],["Seguimiento y conformidad",[control,conforming,special]],["Revisión técnica",["Contrastar y completar el alcance, los medios exigidos y los anexos técnicos antes de cualquier aprobación."]],
    ])},
  ];
  const manifest={caseId,profile:"SERVICE_ASA_OFFICIAL_BASE_DRAFT",draftOnly:true,productionReady:false,humanAcceptanceRequired:true,
    pending,source:{url:SERVICE_ASA_BASE_URL,sha256:SERVICE_ASA_BASE_SHA},documents:docs.map(d=>({kind:d.kind,name:d.name,sha256:hash(d.bytes)}))};
  const bytes=zipStoredFiles([...docs.map(d=>({name:d.name,bytes:d.bytes})),{name:"manifest.json",bytes:Buffer.from(JSON.stringify(manifest,null,2))}]);
  return {bytes,sha256:hash(bytes),manifest,fileName:`BORRADOR_SERVICIOS_NO_PUBLICABLE_${caseId}.zip`};
}
