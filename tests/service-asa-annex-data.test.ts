import {describe,expect,it} from "vitest";
import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
import {readOdtZip} from "../src/application/intake/lb23/OdtPackageCodec";
import {renderServiceAsaAnnexData as render, SERVICE_ASA_ANNEX_DATA_FIELDS as fields,
  serviceAsaAnnexDataPending as pending,validateServiceAsaAnnexData as validate} from "../src/application/intake/lb96/ServiceAsaAnnexData";
import type {UniversalEvidenceRecord} from "../src/application/intake/lb52/UniversalEvidenceWorkspace";
import type {AnnexValidatedAnswer} from "../src/application/intake/lb96/ServiceAsaAnnexShared";

const evidence=(value:string,validated=true)=>({"service.guidedDataScenario":{
  value,humanValidated:validated,status:validated?"HUMAN_VALIDATED":"DRAFT",
  humanValidation:validated?{by:"Técnica de ensayo",at:"2026-12-22T00:00:00Z"}:undefined,
}} as UniversalEvidenceRecord["fields"]);
const processor=evidence("PROCESSOR");
const text=(detail:string):AnnexValidatedAnswer=>({choice:"CONFIRMED",detail});
const decision=(choice:string,detail?:string):AnnexValidatedAnswer=>detail===undefined?{choice}:{choice,detail};
const example={
  annex15Purpose:text("Gestionar el acceso al aula virtual y emitir certificados de asistencia"),
  annex15Controller:text("Entidad pública de ensayo. Actividad: formación. https://example.test/registro"),
  annex15Chain:decision("CONTROLLER"),
  annex15Duration:decision("CONTRACT"),
  annex15Activities:text("Gestión de inscripciones\nSeguimiento de asistencia"),
  annex15Subjects:text("Personas inscritas\nParticipantes"),
  annex15Categories:text("Identificación y contacto\nRegistro de asistencia"),
  annex15Sensitive:decision("NO"),
  annex15Operations:text("Recepción, registro de asistencia y supresión según instrucciones"),
  annex15Servers:decision("YES","Ubicación según el régimen del PCAP y declaración previa a formalizar"),
  annex15Subprocessing:decision("NO"),
  annex15Transfers:decision("NO"),
  annex15End:decision("DESTROY","Destrucción certificada en 30 días; bloqueo solo cuando proceda"),
  annex15Security:text("Control individual de acceso; aviso al responsable sin dilación indebida"),
  annex15Risk:decision("NOT_REQUIRED","Análisis de riesgos RS-2026-04, alcance y motivos examinados"),
};
describe("Anexo I §15 de servicios ASA",()=>{
  it("solo activa preguntas para un supuesto de encargo y anclas no solapadas",()=>{
    expect(fields.every(f=>f.block==="lb119"&&f.processorOnly)).toBe(true);
    for(const f of [evidence("NO_ACCESS"),evidence("INCIDENTAL_ACCESS"),evidence("PROCESSOR",false),{}]){
      expect(render(example,f)).toEqual([]);
      expect(pending(example,f)).toEqual([]);
    }
    const rs=render(example,processor);
    expect(rs.map(r=>[r.index,r.through])).toEqual([[1003,1007],[1014,1032],[1035,1057],[1060,1068],[1070,1080]]);
    const txt=rs.flatMap(r=>r.paragraphs).join("\n");
    expect(txt).toContain("Actividad 2: Seguimiento de asistencia. Personas interesadas: Participantes. Datos personales: Registro de asistencia.");
    expect(txt).toContain("Supresión y certificación escrita");
    expect(txt).toContain("Anexo XII");
    expect(txt).not.toContain("NO_ACCESS");
    expect(pending(example,processor)).toHaveLength(2);
  });
  it("hace explícito lo pendiente sin heredar datos o preseleccionar respuestas",()=>{
    const ps=pending({},processor).join(" ");
    expect(ps).toContain("Responsable y registro");
    expect(ps).toContain("Actividades de tratamiento");
    expect(render({},processor).flatMap(r=>r.paragraphs).filter(p=>p.startsWith("Pendiente")).length).toBeGreaterThan(10);
  });
  it("controla coherencia de las actividades, cifras no inventadas y fundamento",()=>{
    expect(()=>validate({...example,annex15Categories:text("Registros")},processor)).toThrow(/misma|mismo orden/);
    expect(()=>validate({...example,annex15Controller:text("Sin enlace")},processor)).toThrow(/HTTPS/);
    const txt=render({...example,annex15Sensitive:decision("SPECIAL","Categorías y salvaguardas validadas"),annex15Transfers:decision("YES","País y fundamento verificados"),annex15End:decision("NEW_PROCESSOR","Designación y entrega escrita")},processor).flatMap(r=>r.paragraphs).join("\n");
    expect(txt).toContain("Categorías y salvaguardas validadas");
    expect(txt).not.toContain("No se prevén. No se iniciará ninguna transferencia");
    expect(txt).toContain("designada por escrito");
  });
  it.skipIf(!process.env.CONTRATA_SERVICE_ASA_ODT)("coteja los destinos físicos con el ODT oficial, no con el impreso del licitador",()=>{
    const odt=readFileSync(process.env.CONTRATA_SERVICE_ASA_ODT!);
    expect(createHash("sha256").update(odt).digest("hex")).toBe("46b4c7e99dd8679170e8d4a2e36d1a8f63ae0014d5379b721f4d3c3f348d8835");
    const xml=new TextDecoder().decode(readOdtZip(odt).find(e=>e.name==="content.xml")!.bytes);
    const p:{start:number;end:number}[]=[];const stack:number[]=[];
    for(const m of xml.matchAll(/<\/?text:(?:p|h)(?=[\s/>])[^>]*>/gu)){
      const start=m.index!;
      if(m[0].startsWith("</"))p[stack.pop()!]!.end=start+m[0].length;
      else{const len=p.length;p.push({start,end:start+m[0].length});if(!m[0].endsWith("/>"))stack.push(len);}
    }
    const txt=(i:number)=>xml.slice(p[i]!.start,p[i]!.end);
    expect(txt(1002)).toContain("DESCRIPCIÓN GENERAL");
    expect(txt(1010)).toContain("COLECTIVOS Y DATOS");
    expect(txt(1033)).toContain("ELEMENTOS DEL TRATAMIENTO");
    expect(txt(1058)).toContain("DISPOSICIÓN DE LOS DATOS");
    expect(txt(1069)).toContain("MEDIDAS DE SEGURIDAD");
    expect(txt(1299).replace(/<[^>]*>/gu,"")).toContain("ANEXO VIII");
    expect(txt(1300)).toContain("INCOMPATIBILIDAD");
    expect(txt(1398)).toContain("SERVIDORES");
    expect(txt(1420)).toContain("ACUERDO DE CONFIDENCIALIDAD");
    for(const r of render(example,processor)){
      const from=p[r.index]!.start,to=p[r.through!]!.end;
      const fragment=xml.slice(from,to);
      expect((fragment.match(/<table:table(?: |\>)/g)||[]).length).toBe((fragment.match(/<\/table:table>/g)||[]).length);
      expect((fragment.match(/<text:list(?: |\>)/g)||[]).length).toBe((fragment.match(/<\/text:list>/g)||[]).length);
    }
  });
});
