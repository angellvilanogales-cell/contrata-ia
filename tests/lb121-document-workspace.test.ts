import { describe, expect, it } from "vitest";
import { runInNewContext, Script } from "node:vm";
import { LB121_GUIDED_JOURNEY_SHELL_SCRIPT as SHELL } from "../src/interfaces/lb103/LB121GuidedJourneyShellScript";
import { LB120_DOCUMENT_CONCLUSION_SCRIPT } from "../src/interfaces/lb103/LB120DocumentConclusionScript";
import { LB120_SERVICE_REVIEW_SCRIPT } from "../src/interfaces/lb103/LB120ServiceReviewScript";

type Row = { id:string; document:string; section:string; title:string; question:string; reason:string; legalBasis:string[]; block:string; status:string; editorialState:string; requiresNewAnswer:boolean; stateReason:string; };
const row = (patch:Partial<Row>={}):Row => ({id:"A",document:"PCAP",section:"Anexo I · §1",title:"Objeto",question:"¿Qué se necesita?",reason:"Describe la prestación.",legalBasis:["LCSP art. 99"],block:"lb107",status:"PENDING",editorialState:"MISSING",requiresNewAnswer:true,stateReason:"Falta evidencia",...patch});
function workspace() {
  let id="EXP-SIM-A", downloadVisible=false, calls:unknown[]=[];
  const replies:((response:unknown)=>void)[]=[];
  const view = {isConnected:true,closest:()=>false};
  const keyStorage = {getItem:(key:string) => key.endsWith("CaseId")?id:key.endsWith("Answers")?"{}":null};
  const ctx:{[key:string]:any} = {localStorage:keyStorage,sessionStorage:keyStorage,
    document:{getElementById:(key:string)=>downloadVisible&&["serv-d20-download","lb120DownloadReview"].includes(key)?view:null,querySelector:()=>null},
    setTimeout:()=>0,clearTimeout:()=>{},window:{},fetch:(url:string,options:unknown)=>{calls.push({url,options});return new Promise(resolve=>{replies.push(resolve)});}};
  // Expose the lexical read-only renderer functions only to this unit test;
  // the browser script runs unchanged in production and has no test globals.
  const marker='if(document.readyState==="loading")';
  const bridge=`globalThis.__test={rowClass,rowState,matrixHtml,packageHtml,refreshMatrix,currentCaseChanged,filterRow,matrixCounts,setData:function(x){matrixData=x},setPreview:function(x){actualPreview=x},setFilter:function(doc,status){selectedDocument=doc;selectedState=status},data:function(){return matrixData},error:function(){return matrixError}};return;`;
  if(!SHELL.includes(marker))throw Error("No se localizaron funciones de la interfaz");
  runInNewContext(SHELL.replace(marker,bridge+marker),ctx);
  return {api:ctx.__test as any,case:(value:string)=>{id=value;},download:(value:boolean)=>{downloadVisible=value;},calls,replies};
}
function matrix(rows:Row[]=[]) {return {supportedProfile:true,summary:{total:rows.length},rows};}

describe("LB121 · área de trabajo documental",()=>{
  it("los tres scripts que participan en la interfaz son JavaScript válido",()=>{
    for(const script of [SHELL,LB120_DOCUMENT_CONCLUSION_SCRIPT,LB120_SERVICE_REVIEW_SCRIPT])expect(()=>new Script(script)).not.toThrow();
  });
  it("marca el estado editorial de cada epígrafe sin inferir publicación",()=>{
    const {api}=workspace();
    expect(api.rowClass(row())).toBe("lb121-unknown");
    expect(api.rowClass(row({editorialState:"REVIEW"}))).toBe("lb121-review");
    expect(api.rowClass(row({status:"VALIDATED",editorialState:"VALIDATED"}))).toBe("lb121-validated");
    expect(api.rowClass(row({status:"NOT_APPLICABLE",editorialState:"NOT_APPLICABLE"}))).toBe("lb121-neutral");
    expect(api.rowClass(row({status:"BLOCKED",editorialState:"REVIEW"}))).toBe("lb121-review");
    expect(api.rowState(row({status:"BLOCKED"}))).toMatch(/Bloqueado/);
  });
  it("filtra epígrafes del documento, muestra pregunta y fundamento, no crea otro formulario ni inventa texto",()=>{
    const {api}=workspace();
    api.setData(matrix([row(),row({id:"B",document:"PPT",title:"Prescripciones"}),row({id:"C",title:"Competencia",editorialState:"REVIEW",requiresNewAnswer:false}),row({id:"D",title:"Validado de otra fase",status:"VALIDATED",editorialState:"VALIDATED"})]));
    const html=api.matrixHtml();
    expect(html).toContain("¿Qué se necesita?");expect(html).toContain("LCSP art. 99");
    expect(html).toContain("No vuelva a introducir los datos ya validados");
    expect(html).not.toContain("Prescripciones");expect(html).not.toContain("Validado de otra fase");
    expect(html).not.toContain("<textarea");expect(html).not.toContain("<input");
    api.setFilter("PPT","ALL");expect(api.matrixHtml()).toContain("Prescripciones");
  });
  it("escapa contenido de la matriz y no convierte un bloque desconocido en una navegación arbitraria",()=>{
    const {api}=workspace();api.setData(matrix([row({title:'<img src=x onerror=alert(1)>',question:'</summary><script>alert(1)</script>',block:'" onclick="alert(1)'})]));
    const html=api.matrixHtml();expect(html).toContain("&lt;img");expect(html).not.toContain("<img");expect(html).not.toContain("<script>");expect(html).not.toContain("data-epigraph-block=");
  });
  it("solo presenta la vista previa real mientras coinciden expediente y botón de descarga de la versión",()=>{
    const {api,download,case:setCase}=workspace();
    const p={caseId:"EXP-SIM-A",mode:"service",packageSha256:"f".repeat(64),documents:[{kind:"PCAP",name:"PCAP.odt",sha256:"a".repeat(64)}]};
    expect(api.packageHtml()).toContain("Todavía no hay una vista previa comprobada");
    api.setPreview(p);expect(api.packageHtml()).not.toContain("PCAP.odt");
    download(true);expect(api.packageHtml()).toContain("Vista previa real preparada");expect(api.packageHtml()).toContain("PCAP.odt");
    setCase("EXP-SIM-B");expect(api.packageHtml()).not.toContain("PCAP.odt");
  });
  it("la consulta del mapa es solo GET autenticado, descarta respuestas tardías al cambiar de expediente",async()=>{
    const {api,case:setCase,calls,replies}=workspace();
    const first=api.refreshMatrix();setCase("EXP-SIM-B");const second=api.refreshMatrix();
    replies[1]!({ok:true,json:async()=>matrix([row({title:"Expediente B"})])});await second;
    replies[0]!({ok:true,json:async()=>matrix([row({title:"Expediente A"})])});await first;
    expect(api.data().rows[0].title).toBe("Expediente B");
    expect(calls).toEqual([
      {url:"/api/adaptive/cases/EXP-SIM-A/document-question-matrix",options:{method:"GET",credentials:"same-origin",headers:{accept:"application/json"}}},
      {url:"/api/adaptive/cases/EXP-SIM-B/document-question-matrix",options:{method:"GET",credentials:"same-origin",headers:{accept:"application/json"}}},
    ]);
  });
  it("expone que la consulta no está disponible en vez de mostrar datos inventados ante errores",async()=>{
    const {api,replies}=workspace();const pending=api.refreshMatrix();replies[0]!({ok:false,status:403});await pending;
    expect(api.matrixHtml()).toContain("No se ha podido consultar la matriz en el servidor (403)");expect(api.matrixHtml()).not.toContain("data-matrix-row=");
  });
});
