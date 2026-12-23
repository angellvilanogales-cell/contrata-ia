import type { UniversalEvidenceRecord } from "../lb52/UniversalEvidenceWorkspace";
import { odtContentXmlToText } from "../lb35/JuntaSupplyAsaAnexoIResidualAudit";
import { isNotApplicable, isYes } from "./SupplyAsaConditionalFields";
import { parseSupplyDataCategories, supplyDataProcessingIssues } from "./SupplyAsaDataProcessing";
import { validatedAnnexValue } from "./SupplyAsaAnnexRemaining";

/** These data are not derivable from a DIR3 code or generic graded penalty.
 * The manager denomination may be proposed from the contracting authority,
 * but all applicable names must be confirmed together with their codes. */
export const SUPPLY_ASA_TABLE_FIELDS = [
  ["dir3ManagerName","Denominación oficial del órgano gestor (DIR3)","TEXT"],
  ["dir3ProcessorName","Denominación oficial de la unidad tramitadora (DIR3)","TEXT"],
  ["dir3AccountingName","Denominación oficial de la oficina contable (DIR3)","TEXT"],
  ["penaltyTableRows","Tabla de penalidades por cumplimiento defectuoso: acción | plazo o valor | penalidad (una fila por línea)","TEXT"],
] as const;
type Decisions = Readonly<Record<string,unknown>>;
type Triple = readonly [string,string,string];
export type SupplyAnnexTableClassification="REQUIRES_REVIEW"|"CONDITIONAL_NOT_APPLICABLE"|"STRUCTURAL"|"RESOLVED";
export interface SupplyAnnexTableAuditRow {
  section:string;
  text:string;
  classification:SupplyAnnexTableClassification;
  reason:string;
  table:string;
  row:number;
  column:number;
  kind:"TABLE_CELL";
}
const visible=(xml:string)=>odtContentXmlToText(xml).replace(/\s+/gu," ").trim();
const escape=(s:string)=>s.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&apos;");
const normalized=(v:unknown)=>typeof v==="string"?v.replace(/\s+/gu," ").trim():"";
const placeholder=/(?:_{2,}|^\s*[-–—]\s*$|\bs[ií]\s*\/\s*no\b|\bpendiente\b|\bpor determinar\b|\bpor cumplimentar\b|\bpor concretar\b|\bpor definir\b|^no se dispone de|^sin datos\b)/iu;
const example=/^(?:Nombre de categor[ií]a de actividad|Categor[ií]as de personas interesadas de categor[ií]a|Categor[ií]as de datos personales de categor[ií]a|\(Idem\))/iu;
const realText=(v:unknown)=>{const s=normalized(v);return Boolean(s&&!placeholder.test(s)&&!isNotApplicable(s)&&!example.test(s));};
const explicitNo=(v:unknown)=>/^no$/i.test(normalized(v));
const accountantName=(v:Decisions)=>realText(v.dir3AccountingName)?normalized(v.dir3AccountingName):
  normalized(v.dir3Accounting).toUpperCase()==="A01004456"?"Intervención General":""; // exact pair printed in the pinned official model (not a default for other codes)

export function parseSupplyDefectivePenaltyTable(value:unknown):readonly Triple[] {
  if(typeof value!=="string"||!value.trim()||isNotApplicable(value))throw new Error("Anexo I §10: concrete las filas de la tabla de penalidades por cumplimiento defectuoso.");
  const rows=value.trim().split(/\r?\n/u).filter(Boolean);
  if(rows.length>30)throw new Error("Anexo I §10: la tabla admite hasta 30 filas de penalidades.");
  return rows.map((line,i)=>{
    const columns=line.split("|").map(x=>x.trim());
    if(columns.length!==3||columns.some(x=>!realText(x)))throw new Error(`Anexo I §10: fila ${i+1}: indique «acción | plazo o valor | penalidad» con tres valores concretos.`);
    if(columns.some(x=>x.length>500))throw new Error(`Anexo I §10: fila ${i+1}: sintetice cada celda de penalidad en un máximo de 500 caracteres.`);
    if(!/\d/u.test(columns[2]!))throw new Error(`Anexo I §10: fila ${i+1}: concrete la cuantía o fórmula cuantificable de la penalidad.`);
    return [columns[0]!,columns[1]!,columns[2]!] as const;
  });
}
function expectedDir3(_record:UniversalEvidenceRecord,residual:Decisions):readonly Triple[] {
  return [
    ["De contratación (Órgano Gestor):",normalized(residual.dir3ManagerName),normalized(residual.dir3Manager).toUpperCase()],
    ["De destino (Unidad Tramitadora):",normalized(residual.dir3ProcessorName),normalized(residual.dir3Processor).toUpperCase()],
    ["Centro contable (Oficina Contable):",accountantName(residual),normalized(residual.dir3Accounting).toUpperCase()],
  ];
}
export function supplyAnnexTableIssues(record:UniversalEvidenceRecord,residual:Decisions):string|undefined {
  const [manager,processor,accountant]=expectedDir3(record,residual);
  const dataIssue=supplyDataProcessingIssues(record,residual);if(dataIssue)return dataIssue;
  if(!realText(manager![1]))return "Anexo I §11: falta la denominación validada del órgano gestor/órgano de contratación.";
  if(!realText(processor![1]))return "Anexo I §11: confirme la denominación oficial de la unidad tramitadora asociada al DIR3.";
  if(!realText(accountant![1]))return "Anexo I §11: confirme la denominación oficial de la oficina contable asociada al DIR3. No se presupone la oficina impresa en el modelo.";
  if([manager,processor,accountant].some(x=>!/^[A-Z0-9]{9}$/u.test(x![2])))return "Anexo I §11: confirme los tres códigos DIR3 con nueve caracteres y sus denominaciones.";
  if(isYes(residual.defectivePerformancePenalty)){
    try{parseSupplyDefectivePenaltyTable(residual.penaltyTableRows);}catch(e){return (e as Error).message;}
  }else if(!explicitNo(residual.defectivePerformancePenalty))return "Anexo I §10: confirme si existe penalidad por cumplimiento defectuoso.";
  else if(!isNotApplicable(residual.penaltyTableRows))return "Anexo I §10: si no hay penalidades por cumplimiento defectuoso, la tabla debe declararse «No procede».";
}
interface Slice {xml:string;start:number;end:number;}
interface Table extends Slice {name:string;role:Role;rows:Row[];}
interface Row extends Slice {cells:Cell[];}
interface Cell extends Slice {covered:boolean;control:boolean;content:string;}
type Role="CATALOGUE"|"ANNUITIES"|"PENALTIES"|"DIR3"|"DATA_CATEGORIES"|"DATA_OPERATIONS"|"UNKNOWN";
const roleOf=(name:string,first:readonly Cell[]):Role=>{
  const headers=first.map(c=>c.content).join(" ");
  if(name==="Tabla4"&&/(?:Denominaci[oó]n del art[ií]culo|Referencia y art[ií]culo)/iu.test(headers)&&/unidades|cantidad/iu.test(headers))return "CATALOGUE";
  if(name==="Tabla1"&&/Año.*Importe.*Partida Presupuestaria/iu.test(headers))return "ANNUITIES";
  if(name==="Tabla22"&&/Acci[oó]n o elemento comprometido.*Penalizaci[oó]n/iu.test(headers))return "PENALTIES";
  if(name==="Tabla3"&&/[ÓO]rgano.*C[oó]digo DIR3/iu.test(headers))return "DIR3";
  if(name==="Tabla2"&&/Categor[ií]as de actividad.*personas interesadas.*datos personales/iu.test(headers))return "DATA_CATEGORIES";
  if(name==="Tabla5"&&first.length===3&&first.every(c=>c.control))return "DATA_OPERATIONS";
  return "UNKNOWN";
};
const section:Record<Role,string>={
  CATALOGUE:"Anexo I · 1. Objeto (relación de artículos)",ANNUITIES:"Anexo I · 2.A. Anualidades",
  PENALTIES:"Anexo I · 10. Penalidades",DIR3:"Anexo I · 11. Datos de facturación y DIR3",
  DATA_CATEGORIES:"Anexo I · 15.B. Colectivos y datos",DATA_OPERATIONS:"Anexo I · 15.C. Operaciones de tratamiento",
  UNKNOWN:"Anexo I · Tabla no reconocida"
};
function matches(source:string,re:RegExp):Slice[]{
  return [...source.matchAll(re)].map(m=>({xml:m[0],start:m.index!,end:m.index!+m[0].length}));
}
function rowsOf(xml:string):Row[]{
  return matches(xml,/<table:table-row(?=[\s>])[^>]*>[\s\S]*?<\/table:table-row>/gu).map(row=>({...row,cells:matches(row.xml,/<table:(table-cell|covered-table-cell)(?=[\s/>])(?:[^>]*\/>|[^>]*>[\s\S]*?<\/table:\1>)/gu).map(c=>({...c,covered:/^<table:covered-table-cell(?=[\s/>])/u.test(c.xml),control:/<draw:control(?=[\s/>])/u.test(c.xml),content:visible(c.xml)}))}));
}
function tablesOf(annex:string):Table[]{
  return matches(annex,/<table:table(?=[\s>])[^>]*>[\s\S]*?<\/table:table>/gu).map(tbl=>{
    const name=/<table:table(?=[\s>])[^>]*\btable:name="([^"]+)"/u.exec(tbl.xml)?.[1]??"(sin nombre)";
    const rows=rowsOf(tbl.xml);
    return {...tbl,name,rows,role:roleOf(name,rows[0]?.cells??[])};
  });
}
function updateParts(xml:string,parts:readonly Slice[],values:readonly string[]):string{
  for(let i=parts.length-1;i>=0;i--)xml=xml.slice(0,parts[i]!.start)+values[i]!+xml.slice(parts[i]!.end);
  return xml;
}
function fillCell(cell:Cell,value:string):string{
  if(cell.covered||cell.control)throw Error("No se altera la estructura combinada de una celda ni un control de formulario.");
  const start=/^<table:table-cell(?=[\s>])[^>]*>/u.exec(cell.xml)?.[0];
  let para=/<text:p(?=[\s/>])[^>]*>/u.exec(cell.xml)?.[0]?.replace(/\s*\/>$/u,">")??'<text:p text:style-name="Table_20_Contents">';
  // Newly inserted values no longer inherit the original placeholder's
  // inline font. Use the existing official table body style (10.5 pt,
  // Source Sans Pro) rather than a placeholder paragraph with 12pt serif.
  // Cell borders, dimensions and headers remain unchanged.
  if(/\btext:style-name="/u.test(para))para=para.replace(/\btext:style-name="[^"]*"/u,'text:style-name="Table_20_Contents"');
  else para=para.replace(/>$/u,' text:style-name="Table_20_Contents">');
  if(!start)throw new Error("Celda ODF sin anclaje en el modelo oficial.");
  return start+para+escape(value)+"</text:p></table:table-cell>";
}
function fillRow(row:Row,values:Triple):string{
  if(row.cells.length!==3||row.cells.some(c=>c.covered||c.control))throw new Error("La tabla del modelo oficial ha cambiado de estructura.");
  return updateParts(row.xml,row.cells,row.cells.map((c,i)=>fillCell(c,values[i]!)));
}
function replaceBody(table:Table,values:readonly Triple[]):string{
  if(table.rows.length<2||table.rows[0]!.cells.length!==3||!values.length)throw Error(`Estructura inesperada de ${table.name} en el modelo oficial.`);
  const body=table.rows.slice(1),first=body[0]!,last=body[body.length-1]!;
  // Clone the original body row; the style/columns/header and table identity do not change.
  return table.xml.slice(0,first.start)+values.map(v=>fillRow(first,v)).join("")+table.xml.slice(last.end);
}
const inactivePenalty:Triple=["No procede: no se establecen penalidades por cumplimiento defectuoso.","No procede.","No procede."];
const inactiveCategories:Triple=["No procede: no se ha previsto encargo de tratamiento de datos personales.","No procede.","No procede."];
const inactiveOperations="No procede: al no existir encargo de tratamiento, no se selecciona ninguna operación.";
/** This receives only the authority Annex I slice. No bidder annex is touched.
 * Never remove form controls: the controls-only table in §15.C remains as in
 * the model, with the explicit reason for its inactive state. */
export function completeSupplyAnnexTables(annexXml:string,record:UniversalEvidenceRecord,residual:Decisions):string{
  const issue=supplyAnnexTableIssues(record,residual);if(issue)throw new Error(issue);
  const tables=tablesOf(annexXml);
  if((["CATALOGUE","ANNUITIES","PENALTIES","DIR3","DATA_CATEGORIES","DATA_OPERATIONS"] as const).some(role=>tables.filter(t=>t.role===role).length!==1))
    throw new Error("Anexo I: han cambiado las tablas del modelo acreditado; revisión de anclajes necesaria.");
  const substitutions=tables.map(t=>{
    if(t.role==="DIR3"){
      const expected=expectedDir3(record,residual);
      if(t.rows.length!==4)throw Error("Anexo I §11: no se localizaron exactamente tres filas DIR3.");
      return updateParts(t.xml,t.rows,t.rows.map((r,i)=>{
        if(i===0)return r.xml;
        const e=expected[i-1]!;
        if(r.cells.length!==3||!r.cells[0]!.content.startsWith(e[0]))throw Error("Anexo I §11: cambió el rótulo de la fila DIR3.");
        return updateParts(r.xml,r.cells,[r.cells[0]!.xml,fillCell(r.cells[1]!,e[1]),fillCell(r.cells[2]!,e[2])]);
      }));
    }
    if(t.role==="PENALTIES")return replaceBody(t,explicitNo(residual.defectivePerformancePenalty)?[inactivePenalty]:parseSupplyDefectivePenaltyTable(residual.penaltyTableRows));
    if(t.role==="DATA_CATEGORIES"&&explicitNo(residual.personalDataTreatment))return replaceBody(t,[inactiveCategories]);
    if(t.role==="DATA_CATEGORIES"&&isYes(residual.personalDataTreatment)){const issue=supplyDataProcessingIssues(record,residual);if(issue)throw Error(issue);return replaceBody(t,parseSupplyDataCategories(residual));}
    if(t.role==="DATA_OPERATIONS"&&explicitNo(residual.personalDataTreatment)){
      const preceding=annexXml.slice(Math.max(0,t.start-1500),t.start);
      return visible(preceding).includes(inactiveOperations)?t.xml:'<text:p text:style-name="Text_20_body">'+escape(inactiveOperations)+'</text:p>'+t.xml;
    }
    return t.xml;
  });
  return updateParts(annexXml,tables,substitutions);
}
function authorityAnnexSlice(xml:string):string{
  // Restrict to actual Annex I headings, not references or titles in the index.
  const headings=matches(xml,/<text:p(?=[\s>])[^>]*>[\s\S]*?<\/text:p>/gu);
  const start=headings.filter(p=>visible(p.xml)==="ANEXO I").at(-1)?.start;
  const end=headings.find(p=>start!==undefined&&p.start>start&&visible(p.xml)==="ANEXO II")?.start;
  if(start===undefined||end===undefined)throw new Error("No se delimitó el Anexo I de la autoridad para auditar sus tablas.");
  return xml.slice(start,end);
}
/** The inventory records actual empty cells, template examples, explicit N/A,
 * covered cells and controls; it never classifies a bidder-form blank. */
export function inventorySupplyAnnexTables(contentXml:string,record:UniversalEvidenceRecord):{rows:SupplyAnnexTableAuditRow[]}{
  const annex=authorityAnnexSlice(contentXml);
  const residual=(validatedAnnexValue(record,"administrative.pcapAnnexIResidualDecisions")??{}) as Decisions;
  const result:SupplyAnnexTableAuditRow[]=[];
  const expected=expectedDir3(record,residual);
  const tables=tablesOf(annex);
  for(const role of ["CATALOGUE","ANNUITIES","PENALTIES","DIR3","DATA_CATEGORIES","DATA_OPERATIONS"] as const){
    const found=tables.filter(t=>t.role===role);
    if(found.length!==1)result.push({section:section[role],table:found[0]?.name??"(no localizada)",row:0,column:0,kind:"TABLE_CELL",text:"Tabla no localizada de forma inequívoca",classification:"REQUIRES_REVIEW",reason:"Debe existir una sola tabla del modelo acreditado; no se pueden clasificar sus datos."});
  }
  for(const tbl of tables){
    const sectionLabel=section[tbl.role];
    if(tbl.role==="UNKNOWN")result.push({section:sectionLabel,table:tbl.name,row:0,column:0,kind:"TABLE_CELL",text:"Tabla no reconocida",classification:"REQUIRES_REVIEW",reason:"Estructura no acreditada; clasifique las celdas antes de aceptar el documento."});
    const add=(cell:Cell,r:number,c:number,classification:SupplyAnnexTableClassification,reason:string)=>result.push({
      section:sectionLabel,table:tbl.name,row:r+1,column:c+1,kind:"TABLE_CELL",
      text:cell.content|| (cell.covered?"(celda cubierta por combinación)":cell.control?"(celda con control de formulario)":"(celda vacía)"),classification,reason
    });
    if(tbl.role==="PENALTIES"&&isYes(residual.defectivePerformancePenalty)){
      let rows:readonly Triple[]=[];
      try{rows=parseSupplyDefectivePenaltyTable(residual.penaltyTableRows);}catch{/* row-level audit below also captures invalid data */}
      if(rows.length!==tbl.rows.length-1||!rows.length)result.push({section:sectionLabel,table:tbl.name,row:0,column:0,kind:"TABLE_CELL",text:"Número de filas de penalidades no conciliado",classification:"REQUIRES_REVIEW",reason:"La tabla debe contener exactamente las penalidades previamente validadas."});
    }
    if(tbl.role==="DATA_CATEGORIES"&&isYes(residual.personalDataTreatment)){
      try{const expected=parseSupplyDataCategories(residual);if(expected.length!==tbl.rows.length-1)throw Error("Número de filas de categorías no conciliado");}catch(e){result.push({section:sectionLabel,table:tbl.name,row:0,column:0,kind:"TABLE_CELL",text:"Tabla de categorías",classification:"REQUIRES_REVIEW",reason:(e as Error).message});}
    }
    for(const [r,row] of tbl.rows.entries())for(const [c,cell] of row.cells.entries()){
      const text=cell.content;
      if(cell.covered){add(cell,r,c,"STRUCTURAL","Celda cubierta por una combinación de columnas/filas: no es un campo de datos.");continue;}
      if(cell.control){add(cell,r,c,tbl.role==="DATA_OPERATIONS"&&explicitNo(residual.personalDataTreatment)?"CONDITIONAL_NOT_APPLICABLE":"STRUCTURAL",tbl.role==="DATA_OPERATIONS"&&explicitNo(residual.personalDataTreatment)?"Control de operación que no procede al no existir encargo de tratamiento; se mantiene en el formulario.":"Aloja un control de formulario; su selección se verifica en la auditoría de casillas, no mediante texto de celda.");continue;}
      if(tbl.role==="CATALOGUE"&&r===tbl.rows.length-1&&c<2&&!text&&row.cells.slice(2).every(c=>/^Total:/i.test(c.content))){add(cell,r,c,"STRUCTURAL","Celda de presentación de la fila Total, sin dato independiente.");continue;}
      if(tbl.role==="DIR3"&&r>=1&&r<=3&&c>=1){
        const value=expected[r-1]![c]!;
        if(!realText(text)||!value||text!==value|| (c===2&&!/^[A-Z0-9]{9}$/u.test(text)))add(cell,r,c,"REQUIRES_REVIEW",c===1?"Falta o no coincide la denominación validada que corresponde al DIR3. No se presume la del modelo.":"Falta o no coincide el código DIR3 validado.");
        else add(cell,r,c,"RESOLVED",c===1?"Denominación trasladada de la decisión validada.":"Código DIR3 trasladado de la decisión validada.");
        continue;
      }
      if(tbl.role==="PENALTIES"&&r>0&&isYes(residual.defectivePerformancePenalty)){
        let wanted:readonly Triple[]=[];
        try{wanted=parseSupplyDefectivePenaltyTable(residual.penaltyTableRows);}catch{/* an unvalidated or malformed source cannot prove completion */}
        const value=wanted[r-1]?.[c];
        if(!value||normalized(value)!==text)add(cell,r,c,"REQUIRES_REVIEW","La celda no coincide con la fila de penalidades expresamente validada.");
        else add(cell,r,c,"RESOLVED","Dato de la tabla de penalidades trasladado de la decisión validada.");
        continue;
      }
      if(tbl.role==="DATA_CATEGORIES"&&r>0&&isYes(residual.personalDataTreatment)){
        let expected:readonly Triple[]=[];try{expected=parseSupplyDataCategories(residual);}catch{/* invalid data */}
        if(!expected[r-1]?.[c]||normalized(expected[r-1]![c]!)!==text)add(cell,r,c,"REQUIRES_REVIEW","La celda no coincide con las categorías previamente validadas.");
        else add(cell,r,c,"RESOLVED","Categorías trasladadas de la decisión validada.");
        continue;
      }
      const conditional=(tbl.role==="PENALTIES"&&r>0&&explicitNo(residual.defectivePerformancePenalty))||(tbl.role==="DATA_CATEGORIES"&&r>0&&explicitNo(residual.personalDataTreatment));
      if(conditional&&(!text||isNotApplicable(text)||example.test(text))){add(cell,r,c,"CONDITIONAL_NOT_APPLICABLE",text&&isNotApplicable(text)?"Se expresa la no aplicación por decisión validada.":"Plantilla condicional sin aplicación al expediente; debe expresarse «No procede» en el documento.");continue;}
      if(conditional&&text){add(cell,r,c,"REQUIRES_REVIEW","Contenido no coherente con la decisión validada de no aplicación de la tabla.");continue;}
      if(!text||placeholder.test(text)||example.test(text)||isNotApplicable(text))add(cell,r,c,"REQUIRES_REVIEW","Dato vacío, ejemplo del modelo o valor no aplicable sin una decisión que lo justifique. Revisar la tabla.");
    }
  }
  return {rows:result};
}
