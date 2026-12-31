import type { OdtZipEntry } from "../lb23/OdtPackageCodec";
import type { UniversalEvidenceRecord } from "../lb52/UniversalEvidenceWorkspace";
import { JDA_SUPPLY_ASA_2026 } from "../../../domain/documentModel/JdaSupplyAsaOctober2026Model";

/** Legislación posterior a los cuatro modelos oficiales de 16-10-2026.
 * The official source is read-only and independently hash-verified by both renderers.
 * This overlay is versioned independently and only materialized on generated copies. */
export const EQUAL_PAY_OVERLAY = {
  id: "RDL39-2026-DF2-LCSP-EQUAL-PAY-V1",
  source:"https://www.boe.es/buscar/doc.php?id=BOE-A-2026-24121",
  effective:"2026-11-19",
  articles:["201","211.1.j","212.1"],
} as const;
const sourceHashes = {
  SUPPLY:[JDA_SUPPLY_ASA_2026.AUTOFINANCED.sha256,JDA_SUPPLY_ASA_2026.EU_FUNDS.sha256],
  SERVICE:["46b4c7e99dd8679170e8d4a2e36d1a8f63ae0014d5379b721f4d3c3f348d8835","74ba187922a8fe3c542f72c40819ecfc1bb00834f77ffdace3bfeee5fd02d3a6"],
} as const;
export type EqualPayPenaltyDecision = { lesser:number;greater:number|null;graduation:string;verification:string }|{alternative:string};
export const equalPayDecisionIsValidated=(d:EqualPayPenaltyDecision|undefined):d is Exclude<EqualPayPenaltyDecision,{alternative:string}>=>!!d&&!("alternative" in d);
export const EQUAL_PAY_INPUT_HELP="Formato guiado (no es el único régimen legal): cuatro líneas. 1) porcentaje para infracciones de menor gravedad (o cuantía única motivada, > 0 y hasta 10); 2) porcentaje de mayor gravedad (superior al anterior y hasta 10), o ÚNICA si el supuesto es homogéneo; 3) supuestos objetivos, graduación y motivación de la proporcionalidad; 4) forma de comprobación y documentación proporcionada durante la ejecución, sin datos personales innecesarios. Indique cifras sin el signo %. No se propone cuantía por defecto. Si se plantea otra fórmula proporcionada, escriba REVISAR: seguido de su propuesta y motivación; quedará pendiente de valoración jurídica.";
export const EQUAL_PAY_PENDING_TEXT="Pendiente: validar las cuantías, la graduación proporcional y el control durante la ejecución de las penalidades específicas por igualdad y transparencia retributiva (art. 201 LCSP).";
export const EQUAL_PAY_BLOCKER="Anexo I §10: falta validar la penalidad obligatoria por igualdad y transparencia retributiva (arts. 192.1 y 201 LCSP; RDL 39/2026).";
export function parseEqualPayPenalty(value:unknown):EqualPayPenaltyDecision{
  const parts=typeof value==="string"?value.trim().split(/\r?\n/u).map(s=>s.trim()):[];
  const validNumber=(s:string)=>/^\d{1,2}(?:[.,]\d{1,2})?$/u.test(s);
  const number=(s:string)=>Number(s.replace(",","."));
  const adequate=(s:string)=>s.length>=30&&s.length<=1000&&!/^(?:pendiente|no procede|por determinar|no aplica|según normativa|no consta)\b/iu.test(s)&&!/_{3,}|\bSí\s*\/\s*No\b/iu.test(s);
  const manual=typeof value==="string"?/^REVISAR:\s*([\s\S]+)$/iu.exec(value.trim())?.[1]:undefined;
  if(manual&&adequate(manual))return {alternative:manual};
  const single=/^ÚNICA$/iu.test(parts[1]??"");
  if(parts.length!==4||!validNumber(parts[0]??"")||(!single&&!validNumber(parts[1]??""))||!adequate(parts[2]??"")||!adequate(parts[3]??""))throw Error("Penalidades por igualdad y transparencia retributiva: "+EQUAL_PAY_INPUT_HELP);
  const lesser=number(parts[0]!),greater=single?null:number(parts[1]!);
  if(!(lesser>0&&lesser<=10&&(greater===null||(greater>lesser&&greater<=10))))throw Error("Penalidades por igualdad y transparencia retributiva: porcentaje superior a 0 e inferior o igual a 10, y si hay dos grados, el superior debe exceder al inferior; base: precio del contrato sin IVA (art. 192.1 LCSP).");
  return {lesser,greater,graduation:parts[2]!,verification:parts[3]!};
}
export function supplyEqualPayDecision(record:UniversalEvidenceRecord):EqualPayPenaltyDecision|undefined{
  const field=record.fields["administrative.pcapAnnexIResidualDecisions"];
  if(field?.status!=="HUMAN_VALIDATED"||!field.humanValidated||!field.humanValidation?.by||!field.humanValidation.at||!field.value||typeof field.value!=="object"||Array.isArray(field.value))return undefined;
  const raw=(field.value as Record<string,unknown>).equalPayPenalties;
  if(raw===undefined||raw==="")return undefined;
  return parseEqualPayPenalty(raw);
}
export function equalPayPenaltyLines(d:EqualPayPenaltyDecision|undefined):readonly string[]{
  if(!d)return [EQUAL_PAY_PENDING_TEXT];
  if("alternative" in d)return [EQUAL_PAY_PENDING_TEXT]; // La propuesta libre conserva trazabilidad en el manifiesto, no se confunde con una cláusula aprobada.
  const percent=(x:number)=>new Intl.NumberFormat("es-ES",{maximumFractionDigits:2}).format(x)+" %";
  return [
    "Penalidades específicas por igualdad y transparencia retributiva (artículo 201 LCSP). Se tipifica el incumplimiento acreditado, durante la ejecución, de obligaciones exigibles de igualdad de retribución o de transparencia retributiva por la contratista o sus subcontratistas, que se exigirá contractualmente a la contratista.",
    (d.greater===null?"Cuantía única para el supuesto delimitado: "+percent(d.lesser)+" del precio del contrato, IVA excluido.":"Menor gravedad: "+percent(d.lesser)+" del precio del contrato, IVA excluido. Mayor gravedad: "+percent(d.greater)+" de la misma base.")+" Graduación y proporcionalidad: "+d.graduation,
    "Acreditación y verificación: "+d.verification,
    "Se ponderarán la naturaleza y gravedad de la infracción, el alcance y la persistencia, y las medidas adoptadas para su corrección. La penalidad individual no excederá del 10 % del precio contractual sin IVA ni su conjunto del 50 %, conforme al art. 192.1 LCSP. Se aplicará mediante acuerdo motivado conforme al art. 194 LCSP, sin duplicar penalidades por el mismo hecho y sin prejuzgar la eventual resolución del contrato por las causas legalmente tasadas."
  ];
}
const GENERAL_TEXT=[
  "Igualdad y transparencia retributiva durante la ejecución (art. 201 LCSP, en la redacción del Real Decreto-ley 39/2026). La contratista y las subcontratistas cumplirán, en cuanto les resulten exigibles, las obligaciones de igualdad salarial entre mujeres y hombres por un mismo trabajo o por trabajos de valor equivalente, así como las obligaciones de transparencia retributiva aplicables. La contratista acreditará el cumplimiento de las obligaciones propias y recabará la acreditación proporcionada de sus subcontratistas.",
  "La persona responsable del contrato documentará la comprobación durante la ejecución en los términos del Anexo I, apartado 10, podrá solicitar información pertinente y proporcionada y elevará las incidencias al órgano de contratación para su valoración. Se utilizarán preferentemente declaraciones y datos agregados, sin incluir nóminas, identificadores individuales o datos personales que no sean estrictamente necesarios para una comprobación legalmente justificada. Se respetarán la confidencialidad, la minimización de datos y el régimen de acceso aplicable; no se exige aportar documentación retributiva personal en la fase de licitación por esta cláusula.",
  "Los incumplimientos acreditados podrán dar lugar a las penalidades tipificadas en el Anexo I, apartado 10, proporcionadas a la naturaleza y gravedad del hecho. La resolución se regirá exclusivamente por las causas y garantías previstas legalmente."
] as const;
const RESOLUTION_TEXT=[
  "De acuerdo con el artículo 211.1.j LCSP (Real Decreto-ley 39/2026), el incumplimiento grave de las obligaciones de igualdad retributiva durante la ejecución puede constituir causa de resolución exclusivamente en alguno de estos dos supuestos:",
  "a) Que exista resolución administrativa o judicial firme que acredite discriminación retributiva por razón de sexo respecto de personas trabajadoras que participen en la ejecución del contrato.",
  "b) Que se hayan incumplido de forma reiterada obligaciones de transparencia retributiva exigibles a la contratista, que el órgano de contratación haya constatado previamente y haya requerido corregir, sin que se subsanen en el plazo concedido.",
  "La resolución no se produce automáticamente. Exigirá audiencia previa de la contratista y una valoración expresa de la gravedad y persistencia, número de personas afectadas y actuaciones correctoras. En los supuestos del artículo 211.1.j LCSP, el procedimiento puede iniciarse de oficio por el órgano de contratación o a solicitud de la representación legal de las personas trabajadoras de la contratista; se dará audiencia a dicha representación antes de resolver (art. 212.1 LCSP)."
] as const;
const annotation=" (decisión relativa a otras penalidades; no excluye el régimen específico de igualdad y transparencia retributiva que figura a continuación).";
const esc=(x:string)=>x.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&apos;");
const visible=(s:string)=>s.replace(/<text:s(?:\s+text:c="(\d+)")?\s*\/>/gu,(_,n?:string)=>" ".repeat(Number(n??1))).replace(/<text:tab\b[^>]*\/>/gu," ").replace(/<[^>]+>/gu,"").replace(/&amp;/g,"&").replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/&apos;/g,"'").replace(/&quot;/g,'"').replace(/\s+/gu," ").trim();
type Span={start:number;end:number;xml:string;text:string};
function paragraphs(xml:string):Span[]{
 const out:Span[]=[];let depth=0,start=0;
 for(const tag of xml.matchAll(/<\/?text:(?:p|h)\b[^>]*>/gu)){
  if(tag[0].endsWith("/>"))continue;
  if(tag[0].startsWith("</")){if(--depth===0){const end=tag.index!+tag[0].length,body=xml.slice(start,end);out.push({start,end,xml:body,text:visible(body)});}}
  else if(depth++===0)start=tag.index!;
  if(depth<0)throw Error("ODT: anclas de párrafo inválidas.");
 }
 if(depth!==0)throw Error("ODT: anclas de párrafo incompletas.");
 return out;
}
const p=(s:string)=>'<text:p text:style-name="Text_20_body">'+esc(s)+'</text:p>';
function findOne(rows:readonly Span[],pred:(s:Span)=>boolean,label:string){
 const hits=rows.filter(pred);
 if(hits.length!==1)throw Error("Actualización jurídica "+EQUAL_PAY_OVERLAY.id+": anclaje "+label+" ausente o ambiguo ("+hits.length+").");
 return hits[0]!;
}
export function equalPayOverlayManifest(sourceSha256:string,decision:EqualPayPenaltyDecision|undefined){
 return {...EQUAL_PAY_OVERLAY,sourceSha256,status:equalPayDecisionIsValidated(decision)?"APPLIED_VALIDATED_PENALTIES" as const:"APPLIED_PENDING_PENALTIES" as const,blockers:equalPayDecisionIsValidated(decision)?[]:[EQUAL_PAY_BLOCKER],...(decision&&"alternative" in decision?{alternativeForLegalReview:decision.alternative}:{})};
}
/** Apply exactly once to the generated PCAP, preserving the original ODT entry metadata.
 * Existing generic social penalties remain separate, not a way to waive the statute. */
export function applyEqualPayLegalOverlay(entries:readonly OdtZipEntry[],family:"SUPPLY"|"SERVICE",sourceSha256:string,decision:EqualPayPenaltyDecision|undefined):OdtZipEntry[]{
 if(!(sourceHashes[family] as readonly string[]).includes(sourceSha256))throw Error("Actualización jurídica: modelo oficial no acreditado para esta revisión legislativa.");
 if(entries.filter(x=>x.name==="content.xml").length!==1)throw Error("Actualización jurídica: content.xml no es único.");
 return entries.map(entry=>{
  if(entry.name!=="content.xml")return entry;
  let xml=Buffer.from(entry.bytes).toString("utf8");
  if(xml.includes(GENERAL_TEXT[0]))throw Error("Actualización jurídica: no se admite una segunda aplicación al mismo PCAP.");
  const rows=paragraphs(xml);
  const annex=findOne(rows,s=>s.text==="ANEXO I","Anexo I"),end=findOne(rows,s=>s.text==="ANEXO II","Anexo II");
  const body=rows.filter(s=>s.start<annex.start);
  const a=findOne(body,s=>s.text.startsWith("Lo indicado en el párrafo anterior se establece sin perjuicio de la potestad del órgano de contratación")&&s.text.includes("condiciones salariales inferiores"),"cláusula 13.1");
  const code=family==="SERVICE"?"313":"306";
  const b=findOne(body,s=>s.text.startsWith("Son causas de resolución del contrato las previstas en los artículos 211 y "+code+" de la LCSP"),family==="SERVICE"?"cláusula 25.2":"cláusula 24.2");
  const ars=rows.filter(s=>s.start>annex.start&&s.start<end.start);
  const c=findOne(ars,s=>family==="SERVICE"?s.text.startsWith("Penalidades por incumplimiento de obligaciones ambientales, sociales o laborales:"):s.text.startsWith("Penalidades por incumplimiento de las obligaciones en materia medioambiental, social o laboral:"),"Anexo I §10");
  const next=ars[ars.indexOf(c)+1];
  if(!next||(family==="SERVICE"?!next.text.startsWith("Supuestos y penalidades específicas:"):!next.text.startsWith("En caso afirmativo, especificar:")))throw Error("Actualización jurídica: anclaje de detalle de penalidades de Anexo I §10 no acreditado.");
  const qualify=(span:Span,when:RegExp)=>when.test(span.text)?span.xml.replace(/<\/text:p>$/u,esc(annotation)+"</text:p>"):span.xml;
  const changes=[
    {start:a.end,end:a.end,value:GENERAL_TEXT.map(p).join("")},
    {start:b.end,end:b.end,value:RESOLUTION_TEXT.map(p).join("")},
    {start:c.start,end:c.end,value:qualify(c,/:\s*No\.?$/iu)},
    {start:next.start,end:next.end,value:qualify(next,/:\s*No procede\.?$/iu)+equalPayPenaltyLines(decision).map(p).join("")}
  ];
  for(const x of changes.sort((a,b)=>b.start-a.start))xml=xml.slice(0,x.start)+x.value+xml.slice(x.end);
  return {...entry,bytes:Buffer.from(xml,"utf8")};
 });
}

/** Fail closed if a renderer or a later transformation drops, duplicates or changes
 * a provision. Verify each exact paragraph (not a raw keyword match) on the copy. */
export function auditEqualPayLegalOverlayEntries(entries:readonly OdtZipEntry[],decision:EqualPayPenaltyDecision|undefined):string[]{
 const entry=entries.find(x=>x.name==="content.xml");
 if(!entry)return ["Actualización jurídica: no se encuentra content.xml para comprobar la redacción."];
 const rows=paragraphs(Buffer.from(entry.bytes).toString("utf8"));
 const norm=(value:string)=>value.replace(/\s+/gu," ").trim();
 const failures:string[]=[];
 const start=rows.filter(s=>s.text==="ANEXO I"),end=rows.filter(s=>s.text==="ANEXO II");
 if(start.length!==1||end.length!==1||start[0]!.start>=end[0]!.start)return ["Actualización jurídica: no se puede acreditar el ámbito del Anexo I."];
 const body=rows.filter(row=>row.start<start[0]!.start),annex=rows.filter(row=>row.start>start[0]!.start&&row.start<end[0]!.start);
 for(const [region,lines] of [[body,[...GENERAL_TEXT,...RESOLUTION_TEXT]],[annex,equalPayPenaltyLines(decision)]] as const)for(const text of lines){
  if(region.filter(row=>row.text===norm(text)).length!==1)failures.push("Actualización jurídica: falta o se ha duplicado una previsión de "+EQUAL_PAY_OVERLAY.id+": "+text.slice(0,100));
 }
 return failures;
}
