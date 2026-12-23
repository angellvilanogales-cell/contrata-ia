import {readOdtZip,writeOdtZip,type OdtZipEntry} from "../lb23/OdtPackageCodec";

export type DocumentEditorialMode="DRAFT"|"FINAL";
export type DocumentReviewState="PENDING"|"PROPOSAL"|"VALIDATED";
export interface DocumentReviewMark {
  /** Exact visible text supplied by an evidence-backed caller, not a keyword guess. */
  text:string;
  state:Exclude<DocumentReviewState,"VALIDATED">;
  scope?:"SUPPLY_ANNEX_I"|"DOCUMENT";
  /** RESIDUAL identifies only the undecided ___ or Sí/No run within the exact audited line. */
  mark?:"TEXT"|"RESIDUAL";
  /** 1-based line from the Annex I inventory, to distinguish repeated fields. */
  line?:number;
  /** Literal must be the whole paragraph, useful for an isolated missing value. */
  wholeParagraph?:boolean;
}
const BLACK="#000000";
const PENDING="#C00000";
const PROPOSAL="#005BBB";
const STYLES={PENDING:"CI_Editorial_Pending",PROPOSAL:"CI_Editorial_Proposal",VALIDATED:"CI_Editorial_Validated",HEADING:"CI_Editorial_Heading"} as const;
const controlled=Object.values(STYLES);
const COLOR_BY_STYLE:Record<string,string>={[STYLES.PENDING]:PENDING,[STYLES.PROPOSAL]:PROPOSAL,[STYLES.VALIDATED]:BLACK};
const escAttr=(x:string)=>x.replace(/&/g,"&amp;").replace(/"/g,"&quot;").replace(/</g,"&lt;");
const normalize=(x:string)=>x.replace(/\s+/gu," ").trim();
function attr(tag:string,name:string){return new RegExp(`(?:^|\\s)${name}=(?:"([^"]*)"|'([^']*)')`,"u").exec(tag)?.slice(1).find(x=>x!==undefined);}
function setAttr(tag:string,name:string,value:string){const re=new RegExp(`(^|\\s)${name}\\s*=\\s*(?:"[^"]*"|'[^']*')`,"u");return re.test(tag)?tag.replace(re,(_,space)=>`${space}${name}="${escAttr(value)}"`):tag.replace(/\s*(\/?>)$/u,` ${name}="${escAttr(value)}"$1`);}
function removeStyleDefinition(xml:string,name:string){return xml.replace(new RegExp(`<style:style\\b(?=[^>]*\\bstyle:name="${name}")(?:[^>]*\\/>|[^>]*>[\\s\\S]*?<\\/style:style>)`,"gu"),"");}
function styleXml(name:string){const color=COLOR_BY_STYLE[name];return `<style:style style:name="${name}" style:family="text"><style:text-properties ${color?`fo:color="${color}" style:use-window-font-color="false"`:'fo:font-weight="bold" style:font-weight-asian="bold" style:font-weight-complex="bold"'}/></style:style>`;}
/** Caller must provide already XML-escaped text or inline XML, not user markup. */
export function documentReviewSpan(escapedXml:string,state:DocumentReviewState):string {
  if(!escapedXml)return escapedXml;
  return `<text:span text:style-name="${STYLES[state]}">${escapedXml}</text:span>`;
}

interface RawChar {value:string;token:number;start:number;end:number}
interface Paragraph {index:number;tag:string;style:string;header:boolean;raw:RawChar[];text:string;map:RawChar[][]}
interface Segment {start:number;end:number;style:string}
interface FieldRange {start:number;end:number;styles:Set<string>}
const paragraphTag=/^<text:(?:p|h)(?=[\s>\/])/u;
const paragraphEnd=/^<\/text:(?:p|h)>$/u;
const spanTag=/^<text:span(?=[\s>\/])/u;
const spanEnd=/^<\/text:span>$/u;
const inlineFieldTag=/^<text:(?:sequence|reference-ref|bookmark-ref|variable-get|variable-set|page-number|page-count|date|time)(?=[\s>\/])/u;
const inlineFieldEnd=/^<\/text:(?:sequence|reference-ref|bookmark-ref|variable-get|variable-set|page-number|page-count|date|time)>$/u;
const virtualSpace=/^<text:(?:s|tab|line-break)(?=[\s>\/])/u;
const entity=/&(?:amp|lt|gt|quot|apos|#(?:\d+|x[\da-fA-F]+));/gu;
function decodedEntity(token:string){if(token.startsWith("&#")){const n=token.startsWith("&#x")?parseInt(token.slice(3,-1),16):parseInt(token.slice(2,-1),10);return Number.isFinite(n)&&n<=0x10ffff?String.fromCodePoint(n):token;}return ({"&amp;":"&","&lt;":"<","&gt;":">","&quot;":'"',"&apos;":"'"} as Record<string,string>)[token]??token;}
function rawChars(value:string,token:number):RawChar[]{const result:RawChar[]=[];let cursor=0;const add=(s:string,start:number,end?:number)=>{for(let i=0;i<s.length;i++)result.push({value:s[i]!,token,start:end===undefined?start+i:start,end:end??start+i+1});};for(const match of value.matchAll(entity)){add(value.slice(cursor,match.index),cursor);add(decodedEntity(match[0]),match.index,match.index+match[0].length);cursor=match.index+match[0].length;}add(value.slice(cursor),cursor);return result;}
function flatten(p:Paragraph){const map:RawChar[][]=[];let text="",spaces:RawChar[]=[];for(const c of p.raw){if(/\s/u.test(c.value)){spaces.push(c);continue;}if(text&&spaces.length){text+=" ";map.push(spaces);}spaces=[];text+=c.value;map.push([c]);}p.text=text;p.map=map;}
function parse(xml:string){const tokens=xml.match(/<[^>]+>|[^<]+/gu)??[];const paras:Paragraph[]=[],active:Paragraph[]=[],spanStyles:string[]=[],ancestors=new Map<number,readonly string[]>();let tableHeader=0;const fields:FieldRange[]=[],activeFields:FieldRange[]=[],fieldTokens=new Map<number,FieldRange>();
  tokens.forEach((token,index)=>{
    if(token.startsWith("<")){
      if(/^<table:table-header-rows(?=[\s>])/u.test(token))tableHeader++;
      if(/^<\/table:table-header-rows>/u.test(token))tableHeader=Math.max(0,tableHeader-1);
      if(paragraphTag.test(token)){const p={index,tag:token,style:attr(token,"text:style-name")??"",header:tableHeader>0,raw:[],text:"",map:[]};paras.push(p);if(!token.endsWith("/>"))active.push(p);return;}
      if(paragraphEnd.test(token)){active.pop();return;}
      if(inlineFieldTag.test(token)&&!token.endsWith("/>")){const field={start:index,end:-1,styles:new Set<string>()};activeFields.push(field);fields.push(field);return;}
      if(inlineFieldEnd.test(token)){const field=activeFields.pop();if(field)field.end=index;return;}
      if(spanTag.test(token)&&!token.endsWith("/>")){spanStyles.push(attr(token,"text:style-name")??"");return;}
      if(spanEnd.test(token)){spanStyles.pop();return;}
      if(virtualSpace.test(token)&&active.length)active.at(-1)!.raw.push({value:" ",token:-1,start:0,end:0});
      return;
    }
    if(active.length){ancestors.set(index,[...spanStyles]);if(activeFields.length)fieldTokens.set(index,activeFields.at(-1)!);active.at(-1)!.raw.push(...rawChars(token,index));}
  });
  for(const p of paras)flatten(p);
  return {tokens,paras,ancestors,fields,fieldTokens};
}
const headingName=(s:string)=>/^(?:Heading(?:_20_\d+)?|(?:Index|Contents)_20_Heading|Title|Subtitle|Section|Subject|Task|CI_LB105_(?:Title|Heading\d+(?:_Continuation)?))$/iu.test(s);
function knownHeadingStyles(entries:readonly OdtZipEntry[]){const result=new Set<string>(),parents=new Map<string,string>();for(const entry of entries){if(entry.name!=="styles.xml"&&entry.name!=="content.xml")continue;const xml=Buffer.from(entry.bytes).toString("utf8");for(const m of xml.matchAll(/<style:style\b[^>]*>/gu)){const name=attr(m[0],"style:name");if(!name||attr(m[0],"style:family")!=="paragraph")continue;const parent=attr(m[0],"style:parent-style-name")??"";parents.set(name,parent);if(headingName(name)||attr(m[0],"style:default-outline-level"))result.add(name);}}
  for(let changed=true;changed;){changed=false;for(const [name,parent] of parents)if(!result.has(name)&&result.has(parent)){result.add(name);changed=true;}}
  return result;
}
function headingLength(p:Paragraph,headings:Set<string>){if(/^<text:h(?=[\s>])/u.test(p.tag)||headings.has(p.style)||headingName(p.style)||p.header)return p.text.length;
  // The official PCAP Annex I uses numbered uppercase paragraph rubrics, not
  // always text:h. Stop before a mixed-case qualification or inserted value.
  const numbered=/^\d{1,2}(?:\.[A-Z])?\.\s+([A-ZÁÉÍÓÚÜÑ0-9ºª][A-ZÁÉÍÓÚÜÑ0-9ºª\s.,;:()\-–—/]{4,})/u.exec(p.text);
  if(numbered)return numbered[0].trimEnd().length;
  if(/^MODELO DE PLIEGO DE CLÁUSULAS ADMINISTRATIVAS PARTICULARES/u.test(p.text))return p.text.length;
  const institutional=/^(?:ANEXO\s+[IVXLCDM]+(?:\s*[-:–]\s*)?|CARACTERÍSTICAS DEL CONTRATO|PLIEGO DE (?:CLÁUSULAS|PRESCRIPCIONES)|MEMORIA JUSTIFICATIVA|DECLARACIÓN (?:RESPONSABLE|DE CONFIDENCIALIDAD|DE COMPROMISO))\b/u.exec(p.text);
  if(institutional&&p.text.length<220&&p.text===p.text.toLocaleUpperCase("es"))return p.text.length;
  if(institutional&&/^ANEXO\s+[IVXLCDM]+\s*$/u.test(p.text))return p.text.length;
  return 0;
}
/** Replicate the Annex I inventory's line boundaries, including nested
 * footnotes and row terminators. This avoids colouring another field when a
 * short residual (e.g. ": Sí/No") occurs more than once. */
function supplyAnnexLines(tokens:readonly string[]){const lines:Paragraph[]=[];let row:RawChar[]=[];
  const flush=()=>{const p={index:lines.length,tag:"",style:"",header:false,raw:row,text:"",map:[]};flatten(p);lines.push(p);row=[];};
  for(const [index,token] of tokens.entries()){
    if(token.startsWith("<")){
      if(/^<\/text:p>|^<\/table:table-row>|^<text:line-break\s*\/>$/u.test(token)){flush();continue;}
      if(/^<text:(?:s|tab)(?=[\s/])/u.test(token)){row.push({value:" ",token:-1,start:0,end:0});continue;}
      continue;
    }
    for(const char of rawChars(token,index)){if(char.value==="\n"){flush();continue;}row.push(char);}
  }
  flush();const starts=lines.flatMap((line,index)=>/^ANEXO I$/iu.test(line.text)&&/^CARACTERÍSTICAS DEL CONTRATO/iu.test(lines.slice(index+1).find(x=>x.text)?.text??"")?[index]:[]);
  const start=starts.at(-1);if(start===undefined)throw Error("No se reconoce el formulario Anexo I para marcar datos pendientes.");
  const end=lines.findIndex((line,index)=>index>start&&/^ANEXO II\b/iu.test(line.text));if(end<0)throw Error("No se reconoce el límite Anexo II; se conservan los campos de los licitadores.");
  return lines.slice(start,end);
}
function addRange(p:Paragraph,start:number,end:number,style:string,segments:Map<number,Segment[]>,ancestors:Map<number,readonly string[]>,fieldTokens:Map<number,FieldRange>){for(const char of p.map.slice(start,end).flat()){if(char.token<0||ancestors.get(char.token)?.includes(style))continue;const field=fieldTokens.get(char.token);if(field&&field.end>=0){field.styles.add(style);continue;}const ranges=segments.get(char.token)??[];const last=ranges.at(-1);if(last?.style===style&&last.end>=char.start)last.end=Math.max(last.end,char.end);else ranges.push({start:char.start,end:char.end,style});segments.set(char.token,ranges);}}
function renderSegments(token:string,ranges:Segment[]){const bounds=[...new Set([0,token.length,...ranges.flatMap(r=>[r.start,r.end])])].sort((a,b)=>a-b);let out="";for(let i=1;i<bounds.length;i++){const start=bounds[i-1]!,end=bounds[i]!;let piece=token.slice(start,end);const styles=[...new Set(ranges.filter(r=>r.start<=start&&r.end>=end).map(r=>r.style))];if(styles.includes(STYLES.PENDING)&&styles.includes(STYLES.PROPOSAL))throw Error("Un mismo texto tiene dos estados de revisión contradictorios.");for(const name of styles)piece=`<text:span text:style-name="${name}">${piece}</text:span>`;out+=piece;}return out;}
function annotate(xml:string,headings:Set<string>,marks:readonly DocumentReviewMark[],matched:Set<number>){const {tokens,paras,ancestors,fields,fieldTokens}=parse(xml);const segments=new Map<number,Segment[]>();const scoped=marks.some(m=>m.scope==="SUPPLY_ANNEX_I")?supplyAnnexLines(tokens):[];
  for(const p of paras){const heading=headingLength(p,headings);if(heading)addRange(p,0,heading,STYLES.HEADING,segments,ancestors,fieldTokens);}
  for(const [markIndex,mark] of marks.entries()){
    const target=normalize(mark.text);if(!target)continue;
    const candidates=mark.scope==="SUPPLY_ANNEX_I"?(mark.line===undefined?scoped:scoped.slice(mark.line-1,mark.line)):paras;
    for(const p of candidates){
      // A deliberately supplied exact phrase, not keyword inference. For
      // inventory rows use exact full line equality, except a report's
      // 1000-character truncation may be the exact prefix.
      if(mark.wholeParagraph&&p.text!==target)continue;
      if(mark.mark==="RESIDUAL"&&!(p.text===target||(target.length===1000&&p.text.startsWith(target))))continue;
      for(let pos=p.text.indexOf(target);pos>=0;pos=p.text.indexOf(target,pos+target.length)){
        if(mark.mark==="RESIDUAL"){
          for(const run of target.matchAll(/_{3,}|Sí\s*\/\s*No/giu)){addRange(p,pos+run.index,pos+run.index+run[0].length,STYLES[mark.state],segments,ancestors,fieldTokens);matched.add(markIndex);}
        }else {addRange(p,pos,pos+target.length,STYLES[mark.state],segments,ancestors,fieldTokens);matched.add(markIndex);}
      }
    }
  }
  const fieldOpen=new Map<number,string>(),fieldClose=new Map<number,string>();
  for(const field of fields){if(field.end<0||!field.styles.size)continue;const names=[...field.styles];fieldOpen.set(field.start,names.map(name=>`<text:span text:style-name="${name}">`).join(""));fieldClose.set(field.end,names.map(()=>"</text:span>").join(""));}
  return tokens.map((token,index)=>(fieldOpen.get(index)??"")+(segments.has(index)?renderSegments(token,segments.get(index)!):token)+(fieldClose.get(index)??"")).join("");
}
function normalizeTextStyles(xml:string,headings:Set<string>){
  // Strip source palette and emphasis. Actual headings receive an explicit
  // role even when rendered as ordinary paragraphs with nested source spans.
  // Leave shapes, logos, tables, links' destinations, and all text untouched.
  return xml.replace(/<style:style\b(?:[^>]*\/>|[^>]*>[\s\S]*?<\/style:style>)|<style:default-style\b(?:[^>]*\/>|[^>]*>[\s\S]*?<\/style:default-style>)/gu,block=>{
    const opening=block.slice(0,block.indexOf(">")+1),name=attr(opening,"style:name")??"",family=attr(opening,"style:family");
    if(controlled.includes(name as typeof controlled[number]))return block;
    const weight=family==="paragraph"&&headings.has(name)?"bold":"normal";
    const props=(tag:string)=>setAttr(setAttr(setAttr(setAttr(setAttr(tag,"fo:color",BLACK),"style:use-window-font-color","false"),"fo:font-weight",weight),"style:font-weight-asian",weight),"style:font-weight-complex",weight);
    if(/<style:text-properties\b/u.test(block))return block.replace(/<style:text-properties\b[^>]*>/gu,props);
    if(family!=="paragraph"&&family!=="text")return block;
    if(opening.endsWith("/>")){const tag=opening.startsWith("<style:default-style")?"style:default-style":"style:style";return opening.slice(0,-2)+">"+props("<style:text-properties/>")+`</${tag}>`;}
    return block.replace(/<\/(style:style|style:default-style)>$/u,(_,tag)=>props("<style:text-properties/>")+`</${tag}>`);
  });
}
function ensureControlledStyles(xml:string){const used=controlled.filter(name=>new RegExp(`\\btext:style-name="${name}"`,"u").test(xml));
  for(const name of controlled)xml=removeStyleDefinition(xml,name);
  if(!used.length)return xml;
  const definitions=used.map(styleXml).join("");
  if(xml.includes("</office:automatic-styles>"))return xml.replace("</office:automatic-styles>",definitions+"</office:automatic-styles>");
  if(/<office:automatic-styles\s*\/>/u.test(xml))return xml.replace(/<office:automatic-styles\s*\/>/u,`<office:automatic-styles>${definitions}</office:automatic-styles>`);
  throw Error("No se reconocen los estilos automáticos para los estados de revisión.");
}
function actualStateCount(xml:string,state:Exclude<DocumentReviewState,"VALIDATED">){return [...xml.matchAll(new RegExp(`<text:span\\b[^>]*\\btext:style-name="${STYLES[state]}"`,"gu"))].length;}
export function applyDocumentEditorialStateDetailedEntries(entries:readonly OdtZipEntry[],mode:DocumentEditorialMode,marks:readonly DocumentReviewMark[]=[]){
  if(mode==="FINAL"&&marks.length)throw Error("No se puede presentar como definitivo un documento con decisiones pendientes o propuestas no validadas.");
  const headings=knownHeadingStyles(entries),matched=new Set<number>();
  const output=entries.map(entry=>{
    if(entry.name!=="content.xml"&&entry.name!=="styles.xml")return entry;
    const source=Buffer.from(entry.bytes).toString("utf8");
    if(mode==="FINAL"&&(actualStateCount(source,"PENDING")||actualStateCount(source,"PROPOSAL")))throw Error("El documento contiene decisiones pendientes o propuestas sin validar.");
    const updated=ensureControlledStyles(annotate(normalizeTextStyles(source,headings),headings,entry.name==="content.xml"?marks:[],matched));
    return {...entry,bytes:Buffer.from(updated,"utf8")};
  });
  return {entries:output,unmatched:marks.filter((_,index)=>!matched.has(index))};
}
export function applyDocumentEditorialStateEntries(entries:readonly OdtZipEntry[],mode:DocumentEditorialMode,marks:readonly DocumentReviewMark[]=[]){return applyDocumentEditorialStateDetailedEntries(entries,mode,marks).entries;}
export function applyDocumentEditorialState(bytes:Uint8Array,mode:DocumentEditorialMode,marks:readonly DocumentReviewMark[]=[]){return writeOdtZip(applyDocumentEditorialStateEntries(readOdtZip(bytes),mode,marks));}
export function auditDocumentEditorialStateEntries(entries:readonly OdtZipEntry[],mode:DocumentEditorialMode){const blockers:string[]=[];let pending=0,proposals=0;
  for(const entry of entries){if(entry.name!=="content.xml"&&entry.name!=="styles.xml")continue;const xml=Buffer.from(entry.bytes).toString("utf8");pending+=actualStateCount(xml,"PENDING");proposals+=actualStateCount(xml,"PROPOSAL");for(const m of xml.matchAll(/<style:style\b(?:[^>]*\/>|[^>]*>[\s\S]*?<\/style:style>)/gu)){const name=attr(m[0].slice(0,m[0].indexOf(">")+1),"style:name")??"";for(const prop of m[0].matchAll(/<style:text-properties\b[^>]*>/gu)){const color=attr(prop[0],"fo:color");if(color&&color.toUpperCase()!==(mode==="DRAFT"?COLOR_BY_STYLE[name]??BLACK:BLACK))blockers.push(`${entry.name}: color no autorizado en ${name}.`);}}
  }
  if(mode==="FINAL"&&(pending||proposals))blockers.push("Persisten estados pendientes o propuestas sin validar.");
  return {ready:blockers.length===0,blockers,pendingSpans:pending,proposalSpans:proposals};
}
export function auditDocumentEditorialState(bytes:Uint8Array,mode:DocumentEditorialMode){return auditDocumentEditorialStateEntries(readOdtZip(bytes),mode);}
