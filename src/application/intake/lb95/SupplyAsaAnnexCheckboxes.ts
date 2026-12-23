import type { UniversalEvidenceRecord } from "../lb52/UniversalEvidenceWorkspace";
import { isNotApplicable, isYes } from "./SupplyAsaConditionalFields";
import { parseSupplyDataOperations,supplyDataProcessingIssues } from "./SupplyAsaDataProcessing";
import { validatedAnnexValue } from "./SupplyAsaAnnexRemaining";

/** Actual controls in Anexo I of both hash-pinned Junta ASA suministro models
 * (autofinanced and EU, 16 October 2026). IDs are not assumed across models;
 * each reference must be present in Annex I and its actual label must match. */
export const SUPPLY_CHECKBOX_FIELDS = [
  ["representationReview","Órgano competente para bastanteos y visados","TEXT"],
  ["reservedEntities","Entidades destinatarias de la reserva DA 4.ª (si procede)","TEXT"],
  ["reservedScopeMode","Ámbito de la reserva: totalidad o lotes (si procede)","TEXT"],
  ["ensCategory","Categoría ENS ya decidida por el órgano competente o No procede","TEXT"],
  ["urgentResolutionDate","Fecha de la resolución de urgencia (DD/MM/AAAA), o No procede","TEXT"],
] as const;

const CHOICES={
  representationReview:["GENERAL","INSTRUMENTAL"],
  reservedEntities:["NO_PROCEDE","CEE","EI","BOTH"],
  reservedScopeMode:["NO_PROCEDE","TOTAL","LOTS"],
  ensCategory:["NO_PROCEDE","BASIC","MEDIUM","HIGH"],
} as const;
type Value=Readonly<Record<string,unknown>>;
const str=(v:unknown)=>typeof v==="string"?v.trim():"";
const valid=(key:keyof typeof CHOICES,value:unknown)=> (CHOICES[key] as readonly string[]).includes(str(value));
function dateValid(value:unknown){
  const m=/^(\d{2})\/(\d{2})\/(\d{4})$/.exec(str(value));
  if(!m)return false;
  const day=Number(m[1]),month=Number(m[2]),year=Number(m[3]);
  if(year<1900||year>9999)return false;
  const d=new Date(Date.UTC(year,month-1,day));
  return d.getUTCFullYear()===year&&d.getUTCMonth()===month-1&&d.getUTCDate()===day;
}
export function assertSupplyCheckboxChoices(row:Value){
  for(const key of Object.keys(CHOICES) as (keyof typeof CHOICES)[]){
    if(!valid(key,row[key]))throw Error(SUPPLY_CHECKBOX_FIELDS.find(f=>f[0]===key)![1]+": seleccione una opción expresa.");
  }
  if(!isNotApplicable(row.urgentResolutionDate)&&!dateValid(row.urgentResolutionDate))throw Error("Tramitación: indique la fecha válida de la resolución de urgencia (DD/MM/AAAA), o No procede.");
}

type Expected={state:boolean|undefined;inactive?:boolean;reason:string};
type ExpectedMap=Map<number,Expected>;
const choice=(state:boolean|undefined,reason:string,inactive=false):Expected=>({state,reason,inactive});
const activeReason="Selección coherente con la decisión validada; la alternativa no elegida permanece sin marcar.";
function canonicalEns(record:UniversalEvidenceRecord):string|undefined {
  const validated=validatedAnnexValue(record,"security.ensRegime");
  if(typeof validated!=="string")return;
  if(/^No se activa conformidad ENS\b|^ENS no aplicable\b/i.test(validated))return "NO_PROCEDE";
  const m=/^ENS aplicable\. Categoría declarada por el órgano competente: (BASIC|MEDIUM|HIGH|BÁSICA|MEDIA|ALTA)\./iu.exec(validated);
  if(m)return ({BÁSICA:"BASIC",MEDIA:"MEDIUM",ALTA:"HIGH"} as Record<string,string>)[m[1]!.toUpperCase()]??m[1]!.toUpperCase();
}
function listedLots(record:UniversalEvidenceRecord,scope:unknown):string[]|undefined {
  const lots=validatedAnnexValue(record,"lots.lots");
  if(validatedAnnexValue(record,"lots.divisionIntoLots")!==true||!Array.isArray(lots)||lots.length<2)return;
  // Accept explicit identifiers and current ordinal numbers, never infer from
  // a narrative description; reserve a proper subset since TOTAL is distinct.
  const raw=str(scope).replace(/^lotes?\s*:?[\s]*/iu,"");
  if(!raw||raw.length>600)return;
  const ids=raw.split(/\s*[,;]\s*/u).map(x=>x.replace(/^lote\s+/iu,"").trim());
  const ix=new Set<number>();
  for(const id of ids){
    const hits=lots.map((row,i)=>({i,match:id.toLocaleLowerCase("es-ES")===String(row?.id??"").toLocaleLowerCase("es-ES")||id===String(i+1)})).filter(x=>x.match);
    if(hits.length!==1||ix.has(hits[0]!.i))return;
    ix.add(hits[0]!.i);
  }
  if(!ix.size||ix.size>=lots.length)return;
  return Array.from(ix).sort((a,b)=>a-b).map(i=>String(i+1));
}

function decisions(record:UniversalEvidenceRecord,row:Value):{expected:ExpectedMap;issues:string[];reservedLots?:string[]} {
  const expected:ExpectedMap=new Map();const issues:string[]=[];
  const set=(ids:readonly number[],v:Expected)=>ids.forEach(id=>expected.set(id,v));
  const unknown=(ids:readonly number[],msg:string)=>{issues.push(msg);set(ids,choice(undefined,msg));};
  const divided=validatedAnnexValue(record,"lots.divisionIntoLots"),lots=validatedAnnexValue(record,"lots.lots");
  for(const [ids,key] of [[[1,2],"maxOfferableLots"],[[3,4],"maxAwardableLots"]] as const){
    const v=str(row[key]),count=Array.isArray(lots)?lots.length:0;
    if(divided===false&&isNotApplicable(v)) {
      expected.set(ids[0],choice(true,"Contrato no dividido: no existe limitación de presentación o adjudicación entre lotes."));
      expected.set(ids[1],choice(false,activeReason));
    } else if(divided===true&&count>0&&(/^todos los lotes$/iu.test(v)||/^\d+$/.test(v)&&Number(v)>=1&&Number(v)<=count)){
      const limit=/^\d+$/.test(v)&&Number(v)<count;
      expected.set(ids[0],choice(!limit,activeReason));expected.set(ids[1],choice(limit,activeReason));
    } else unknown(ids,"1.A: confirme el régimen de lotes y el número máximo de lotes correspondiente.");
  }
  const reserve=validatedAnnexValue(record,"administrative.reservedContractDa4");
  let reservedLots:string[]|undefined;
  const entity=str(row.reservedEntities),scope=str(row.reservedScopeMode);
  if(reserve===false){
    if((entity&&entity!=="NO_PROCEDE")||(scope&&scope!=="NO_PROCEDE")||(!isNotApplicable(row.reservedScope))){
      unknown([5,6,7,8,16,17],"1.B y 6: las decisiones de reserva contradicen la declaración de contrato no reservado.");
    } else set([5,6,7,8,16,17],choice(false,"La reserva DA 4.ª no se aplica; no se exige inscripción específica por este régimen.",true));
  } else if(reserve===true) {
    if(!["CEE","EI","BOTH"].includes(entity))unknown([5,6,16,17],"1.B y 6: seleccione los destinatarios de la reserva (CEE, EI o ambos); su aptitud debe coincidir con la reserva.");
    else {
      set([5,16],choice(entity!=="EI","Destinatario de la reserva y acreditación de aptitud: CEE de iniciativa social."));
      set([6,17],choice(entity!=="CEE","Destinatario de la reserva y acreditación de aptitud: empresa de inserción."));
    }
    if(scope==="TOTAL"&&/^(?:totalidad (?:del|de este) contrato|todo el contrato)\.?$/iu.test(str(row.reservedScope))) {
      expected.set(7,choice(true,"Reserva validada sobre la totalidad del contrato."));expected.set(8,choice(false,activeReason));
    } else if(scope==="LOTS"&&(reservedLots=listedLots(record,row.reservedScope))) {
      expected.set(7,choice(false,activeReason));expected.set(8,choice(true,"La reserva recae exclusivamente sobre los lotes identificados y validados."));
    } else unknown([7,8],"1.B: confirme el ámbito de la reserva; indique «Totalidad del contrato» o identifique los lotes concretos de la relación validada, separados por comas.");
  } else unknown([5,6,7,8,16,17],"1.B y 6: falta decisión validada sobre la reserva DA 4.ª.");
  const processing=validatedAnnexValue(record,"processing.processingType"),date=str(row.urgentResolutionDate);
  if(processing==="ORDINARIA"&&(!date||isNotApplicable(date))){
    expected.set(9,choice(true,activeReason));expected.set(10,choice(false,"Tramitación ordinaria; no se aplica declaración de urgencia."));
  } else if(processing==="URGENTE"&&dateValid(date)){
    expected.set(9,choice(false,activeReason));expected.set(10,choice(true,"Tramitación urgente y fecha de resolución expresamente declarada; debe obrar en expediente."));
  } else unknown([9,10],"5: confirme la tramitación; la urgencia requiere fecha válida de su resolución y la ordinaria no admite fecha de urgencia.");
  if(valid("representationReview",row.representationReview)) {
    expected.set(11,choice(true,"Servicios jurídicos de cualquier Administración, conforme al modelo y la decisión revisada."));
    expected.set(12,choice(row.representationReview==="INSTRUMENTAL","La asesoría jurídica propia se añade solamente cuando se ha declarado que procede."));
  } else unknown([11,12],"5: seleccione expresamente el órgano competente para bastanteos y visados. No se presume si la entidad contratante es instrumental.");
  const ensSelected=str(row.ensCategory)||canonicalEns(record)||"";
  const prior=canonicalEns(record);
  const declaredEns=validatedAnnexValue(record,"security.ensRegime");
  if(!valid("ensCategory",ensSelected)||prior&&ensSelected!==prior||!prior&&typeof declaredEns==="string"&&/^ENS aplicable\b/iu.test(declaredEns))unknown([13,14,15],"6: confirme la categoría ENS o su no aplicación; no contradiga la categoría validada en D19.");
  else if(ensSelected==="NO_PROCEDE"&&!isNotApplicable(row.ensRequirements))unknown([13,14,15],"6: si no se aplica ENS, los requisitos adicionales ENS deben declararse no aplicables.");
  else if(ensSelected!=="NO_PROCEDE"&&!prior)unknown([13,14,15],"6: la aplicación del ENS exige categoría y evidencia de conformidad validadas en D19.");
  else if(ensSelected==="NO_PROCEDE") set([13,14,15],choice(false,"No se declara sistema sujeto a conformidad ENS; las tres categorías quedan inactivas.",true));
  else for(const [id,cat] of [[13,"BASIC"],[14,"MEDIUM"],[15,"HIGH"]] as const)expected.set(id,choice(ensSelected===cat,"Categoría declarada en D19; selección exclusiva de la acreditación correspondiente (art. 38 RD 311/2022)."));
  const pct=str(row.subcontractInfringementPenalty).replace(",",".");
  if(/^\d+(?:\.\d{1,2})?$/.test(pct)&&Number(pct)<=50)expected.set(18,choice(Number(pct)>0,Number(pct)===0?"No se fija penalidad específica por infracción de subcontratación.":"Se ha validado una penalidad específica que no supera el 50 % del subcontrato."));
  else unknown([18],"9: informe un porcentaje de penalidad por infracción de subcontratación entre 0 y 50.");
  if(/^(?:sí|si|no)$/iu.test(str(row.subcontractInfringementResolution)))expected.set(19,choice(isYes(row.subcontractInfringementResolution),"La resolución por la obligación principal requiere elección expresa; no se activa por defecto."));
  else unknown([19],"9: confirme si se establece resolución por infracción de la obligación principal de subcontratación.");
  const data=Array.from({length:20},(_,i)=>20+i);
  if(/^no$/iu.test(str(row.personalDataTreatment))){const issue=supplyDataProcessingIssues(record,row);if(issue)unknown(data,"15.C: "+issue);else set(data,choice(false,"15.C inactivo: decisión validada de inexistencia de encargo por cuenta del responsable.",true));}
  else if(isYes(row.personalDataTreatment)){
    try{const issue=supplyDataProcessingIssues(record,row);if(issue)throw Error(issue);const selected=parseSupplyDataOperations(row);for(const id of data)expected.set(id,choice(selected.includes(id),"15.C: selección expresa y conciliada con D19."));}
    catch(e){unknown(data,"15.C: "+(e as Error).message);}
  }
  else unknown(data,"15.C: si hay encargo, deben completarse las operaciones de tratamiento junto a 15.A–E; no se deducen ni marcan por defecto.");
  return {expected,issues,reservedLots};
}

export function supplyCheckboxIssues(record:UniversalEvidenceRecord,row:Value):string|undefined {
  return decisions(record,row).issues[0];
}

type Descriptor={section:string;label:RegExp;formLabel?:boolean};
const descriptors:Record<number,Descriptor>={
  1:{section:"1.A",label:/^No existe limitación\.?$/iu},
  2:{section:"1.A",label:/^Número máximo de lotes para los que /iu},
  3:{section:"1.A",label:/^No existe limitación\.?$/iu},
  4:{section:"1.A",label:/^Número máximo de lotes que pueden adjudicarse/iu},
  5:{section:"1.B",label:/^Centros especiales de empleo de iniciativa social\.?$/iu},
  6:{section:"1.B",label:/^Empresas de Inserción\.?$/iu},
  7:{section:"1.B",label:/^Totalidad del contrato\.?$/iu},
  8:{section:"1.B",label:/^Uno o varios lotes\. En este caso, indicar lotes reservados/iu},
  9:{section:"5",label:/^Ordinaria\.?$/iu},
  10:{section:"5",label:/^Urgente, según Resolución de fecha/iu},
  11:{section:"5",label:/^Servicios jurídicos de cualquier Administración/iu},
  12:{section:"5",label:/^Asesoría jurídica de la entidad instrumental/iu},
  13:{section:"6",label:/^Declaración o certificación de conformidad.*ENS en categoría BÁSICA/iu},
  14:{section:"6",label:/^Certificación de conformidad.*ENS en categoría MEDIA/iu},
  15:{section:"6",label:/^Certificación de conformidad.*ENS en categoría ALTA/iu},
  16:{section:"6",label:/^Centros especiales de empleo de iniciativa social inscritos/iu},
  17:{section:"6",label:/^Empresas de Inserción inscritas/iu},
  18:{section:"9",label:/^Penalidad del /iu},
  19:{section:"9",label:/^Resolución del contrato, siempre que suponga/iu},
};
const dataLabels:Record<number,RegExp>={
  39:/^Recogida \(captura de datos\)$/iu,20:/^Registro \(grabación\)$/iu,21:/^Estructuración$/iu,
  22:/^Modificación$/iu,23:/^Conservación \(almacenamiento\)$/iu,24:/^Extracción \(retrieval\)$/iu,
  25:/^Consulta$/iu,26:/^Cesión$/iu,27:/^Difusión$/iu,28:/^Interconexión \(cruce\)$/iu,
  29:/^Cotejo$/iu,30:/^Limitación$/iu,31:/^Supresión$/iu,32:/^Destrucción \(de copias temporales\)$/iu,
  33:/^Conservación \(en sus sistemas de (?:inf\.|información)\)$/iu,34:/^Duplicado$/iu,
  35:/^Copia \(copias temporales\)$/iu,36:/^Copia de seguridad$/iu,37:/^Recuperación$/iu,38:/^Otros \(especificar\):$/iu,
};
for(const [id,label] of Object.entries(dataLabels))descriptors[Number(id)]={section:"15.C",label,formLabel:true};

function decode(s:string){
  return s.replace(/&#x([\da-f]+);|&#(\d+);/gi,(_,hex:string|undefined,decimal:string|undefined)=>String.fromCodePoint(hex?parseInt(hex,16):Number(decimal)))
    .replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/&quot;/g,'"').replace(/&apos;/g,"'").replace(/&amp;/g,"&");
}
const normalize=(s:string)=>decode(s).replace(/\s+/gu," ").trim();
const visible=(s:string)=>normalize(s.replace(/<text:note\b[^>]*>[\s\S]*?<\/text:note>/g,"").replace(/<text:s\b[^>]*\/>|<text:tab\s*\/>|<text:line-break\s*\/>/g," ").replace(/<[^>]+>/g,""));
const escapeXml=(s:string)=>s.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
const attr=(tag:string,name:string)=>new RegExp('(?:^|\\s)'+name+'="([^"]*)"').exec(tag)?.[1];
type Paragraph={start:number;end:number;xml:string;text:string};
function paragraphs(content:string):Paragraph[]{
  const out:Paragraph[]=[];let depth=0,start=0;
  for(const m of content.matchAll(/<text:p\b[^>]*>|<\/text:p>/g)){
    if(m[0]==="</text:p>") {
      if(depth&&--depth===0){const end=m.index+m[0].length,xml=content.slice(start,end);out.push({start,end,xml,text:visible(xml)});}
    } else if(!m[0].endsWith("/>")){if(depth++===0)start=m.index;}
  }
  return out;
}
type Observed={id:string;number:number;section:string;label:string;current:"checked"|"unchecked"|"default_unchecked"|"invalid";paragraph?:Paragraph;token?:string;error?:string};
function inspect(content:string):{observed:Observed[];errors:string[]} {
  const pars=paragraphs(content);
  const a=pars.findLastIndex(p=>p.text==="ANEXO I"),b=pars.findIndex((p,i)=>i>a&&p.text==="ANEXO II");
  if(a<0||b<=a)return {observed:[],errors:["No se delimita el Anexo I de la autoridad antes del Anexo II."]};
  const before=content.slice(0,pars[a]!.start);
  const definitions=new Map<string,string[]>();for(const m of before.matchAll(/<form:checkbox\b[^>]*>/g)){
    const id=attr(m[0],"xml:id");if(id){const list=definitions.get(id)??[];list.push(m[0]);definitions.set(id,list);}
  }
  const observed:Observed[]=[];const counts=new Map<string,number>();let section="";
  for(const p of pars.slice(a,b)){
    const head=/^(\d{1,2}(?:\.[A-Z])?)\.(?:\s*\(?[A-ZÁÉÍÓÚÑ])/u.exec(p.text);
    if(head)section=head[1]!;
    for(const m of p.xml.matchAll(/<draw:control\b[^>]*\bdraw:control="([^"]+)"[^>]*>/g)){
      const id=m[1]!;const number=Number(id.replace(/^control/,""));counts.set(id,(counts.get(id)??0)+1);
      const known=descriptors[number];const defs=definitions.get(id)??[],token=defs.length===1?defs[0]:undefined;
      const label=known?.formLabel?normalize(token?attr(token,"form:label")??"":""):p.text;
      const initial=token&&attr(token,"form:state"),live=token&&attr(token,"form:current-state");
      const state=live??initial;
      const current=state==="checked"?"checked":state==="unchecked"?"unchecked":state===undefined&&token?"default_unchecked":"invalid";
      const error=!known||id!=="control"+number?"Control sin una correspondencia acreditada en Anexo I.":section!==known.section?"La ubicación del control no coincide con la del modelo acreditado.":!token?"Definición de formulario ausente o duplicada.":!known.label.test(label)?"El rótulo del control no coincide con el del modelo acreditado.":current==="invalid"?"Estado de casilla desconocido.":initial&&live&&initial!==live?"El estado inicial y actual de la casilla se contradicen.":undefined;
      observed.push({id,number,section,label,current,paragraph:p,token,error});
    }
  }
  for(const p of observed)if((counts.get(p.id)??0)!==1)p.error="El formulario contiene varias referencias al mismo control en Anexo I.";
  for(const [n,d] of Object.entries(descriptors))if(!counts.has("control"+n))observed.push({id:"control"+n,number:Number(n),section:d.section,label:d.label.source,current:"invalid",error:"No se localiza el control esperado en el Anexo I."});
  return {observed,errors:[]};
}
export interface SupplyCheckboxAuditRow {
  section:string;text:string;controlId:string;checked:boolean|null;actualState:Observed["current"];expected:boolean|null;
  classification:"CONDITIONAL_NOT_APPLICABLE"|"REQUIRES_REVIEW"|"STRUCTURAL"|"RESOLVED";reason:string;
}
export function auditSupplyCheckboxes(contentXml:string,record:UniversalEvidenceRecord,value?:Value){
  const f=record.fields["administrative.pcapAnnexIResidualDecisions"];
  const row=value??(f?.status==="HUMAN_VALIDATED"&&f.humanValidated&&f.value&&typeof f.value==="object"?f.value as Value:{});
  const computed=decisions(record,row),inspected=inspect(contentXml);
  const rows:SupplyCheckboxAuditRow[]=inspected.observed.map(o=>{
    const expected=computed.expected.get(o.number),checked=o.current==="invalid"?null:o.current==="checked";
    const mismatch=expected?.state!==undefined&&checked!==expected.state;
    const fieldDetail=o.number===8?computed.reservedLots?.join(", "):o.number===10&&expected?.state?str(row.urgentResolutionDate):undefined;
    const detailMissing=fieldDetail!==undefined&&!o.label.endsWith(fieldDetail);
    const reason=o.error??(expected?.state===undefined?expected?.reason??"Casilla sin decisión acreditada.":mismatch?"Estado observado distinto de la decisión validada. "+expected.reason:detailMissing?"La casilla se ha seleccionado sin el detalle validado que activa su ámbito o fecha.":expected.reason);
    return {section:o.section,text:o.label||o.id,controlId:o.id,actualState:o.current,checked,expected:expected?.state??null,classification:o.error||expected?.state===undefined||mismatch||detailMissing?"REQUIRES_REVIEW":expected.inactive?"CONDITIONAL_NOT_APPLICABLE":"RESOLVED",reason};
  });
  for(const error of inspected.errors)rows.push({section:"Anexo I",text:error,controlId:"",checked:null,actualState:"invalid",expected:null,classification:"REQUIRES_REVIEW",reason:error});
  return {rows,controlCount:inspected.observed.filter(o=>!!o.paragraph).length,checkedCount:inspected.observed.filter(o=>o.current==="checked").length,requiresReview:rows.filter(r=>r.classification==="REQUIRES_REVIEW").length};
}

/** Adjust only the authority controls whose IDs, labels, location and decision
 * are known. Any missing control or unknown answer throws. Definitions in
 * Anexos II–XIII remain byte-for-byte unchanged. */
export function completeSupplyCheckboxes(contentXml:string,record:UniversalEvidenceRecord,value:Value):string {
  assertSupplyCheckboxChoices(value);
  const computed=decisions(record,value);
  if(computed.issues.length)throw Error(computed.issues[0]);
  const inspected=inspect(contentXml);
  if(inspected.errors.length)throw Error(inspected.errors[0]);
  const errors=inspected.observed.filter(o=>o.error);if(errors.length)throw Error("Casillas de Anexo I: "+errors.map(x=>x.id+" "+x.error).join("; "));
  let content=contentXml;
  // Fill the two control-owned placeholders in the same paragraph while
  // retaining the native labels and footnotes of both official models.
  const detail=(id:number,text:string)=>{
    const p=inspect(content).observed.find(o=>o.number===id)?.paragraph;
    if(!p)throw Error("No se localiza el detalle de control"+id);
    const marks=[...p.xml.matchAll(/_{3,}/g)];
    if(marks.length===0){
      if(p.text.endsWith(text)||isNotApplicable(text)&&/No procede/i.test(p.text))return;
      throw Error("El detalle de control"+id+" ya contiene un valor distinto del validado.");
    }
    if(marks.length!==1)throw Error("Marcador ambiguo en el detalle de control"+id);
    const replacement=p.xml.replace(/_{3,}/,()=>escapeXml(text));
    content=content.slice(0,p.start)+replacement+content.slice(p.end);
  };
  detail(8,computed.reservedLots?.join(", ")??(validatedAnnexValue(record,"administrative.reservedContractDa4")===true?"No procede; se reserva la totalidad del contrato.":"No procede; contrato no reservado."));
  detail(10,validatedAnnexValue(record,"processing.processingType")==="URGENTE"?str(value.urgentResolutionDate):"No procede; tramitación ordinaria.");
  // Set both the initial and current state so opening/resetting the editable
  // form cannot revert to the unselected default of the model.
  for(const o of inspected.observed) {
    const expected=computed.expected.get(o.number)?.state;
    if(expected===undefined||!o.token)throw Error("No se puede materializar "+o.id);
    const state=expected?"checked":"unchecked";
    const token=o.token.replace(/\sform:(?:current-state|state)="[^"]*"/g,"").replace(/>$/, ' form:state="'+state+'" form:current-state="'+state+'">');
    if(content.indexOf(o.token)===-1)throw Error("Definición no localizada: "+o.id);
    content=content.replace(o.token,()=>token);
  }
  // An unchecked category is not a blank; make the inactive ENS branch clear
  // in the printed document as well, even if checkboxes appear unmarked.
  if(str(value.ensCategory)==="NO_PROCEDE"&&!content.includes("No se exige conformidad ENS por no resultar aplicable al contrato.")){
    const p=inspect(content).observed.find(o=>o.number===15)?.paragraph;
    if(!p)throw Error("No se localiza la última categoría ENS.");
    content=content.slice(0,p.end)+'<text:p text:style-name="Text_20_body">No se exige conformidad ENS por no resultar aplicable al contrato.</text:p>'+content.slice(p.end);
  }
  const audit=auditSupplyCheckboxes(content,record,value);
  if(audit.requiresReview)throw Error("Casillas Anexo I no resueltas: "+audit.rows.filter(r=>r.classification==="REQUIRES_REVIEW").map(r=>r.controlId+" "+r.reason).join("; "));
  return content;
}
