import {describe,it,expect} from "vitest";
import {existsSync,readFileSync} from "node:fs";
import {readOdtZip} from "../src/application/intake/lb23/OdtPackageCodec";
import {odtContentXmlToText} from "../src/application/intake/lb35/JuntaSupplyAsaAnexoIResidualAudit";
import type {UniversalEvidenceRecord} from "../src/application/intake/lb52/UniversalEvidenceWorkspace";
import {completeSupplyAnnexTables,inventorySupplyAnnexTables,parseSupplyDefectivePenaltyTable,supplyAnnexTableIssues} from "../src/application/intake/lb95/SupplyAsaAnnexTables";
const field="administrative.pcapAnnexIResidualDecisions";
const choices={contractingAuthority:"Órgano de contratación de prueba",dir3Manager:"T00000001",dir3ManagerName:"Órgano gestor ficticio de ensayo",dir3Processor:"T00000002",dir3ProcessorName:"Unidad tramitadora ficticia de ensayo",dir3Accounting:"T00000003",dir3AccountingName:"Oficina contable ficticia de ensayo",defectivePerformancePenalty:"No",penaltyTableRows:"No procede",personalDataTreatment:"No"};
function record(v:Record<string,string>):UniversalEvidenceRecord{
  return {caseId:"EXP-UI-TABLE-TEST",updatedAt:"2026-12-23",fields:{[field]:{key:field,value:v,status:"HUMAN_VALIDATED",humanValidated:true,humanValidationRequired:true,sources:[]}}};
}
const xml=(odt:Uint8Array)=>Buffer.from(readOdtZip(odt).find(e=>e.name==="content.xml")!.bytes).toString("utf8");
const table=(body:string,name:string)=>body.match(new RegExp('<table:table(?=[\\s>])[^>]*table:name="'+name+'"[^>]*>[\\s\\S]*?<\\/table:table>','u'))?.[0]??"";
const controls=(body:string)=>[...body.matchAll(/<draw:control(?=[\s/>])[^>]+>/gu)].map(m=>m[0]);
const splitAnnex=(body:string)=>{
 const h=[...body.matchAll(/<text:p(?=[\s>])[^>]*>[\s\S]*?<\/text:p>/gu)];
 const from=h.filter(p=>odtContentXmlToText(p[0]).trim()==="ANEXO I").at(-1)?.index!;
 const to=h.find(p=>p.index!>from&&odtContentXmlToText(p[0]).trim()==="ANEXO II")?.index!;
 expect(from).toBeGreaterThan(0);expect(to).toBeGreaterThan(from);
 return {prefix:body.slice(0,from),annex:body.slice(from,to),suffix:body.slice(to)};
};
const replaceAnnex=(body:string,v:Record<string,string>)=>{
 const {prefix,annex,suffix}=splitAnnex(body);
 return prefix+completeSupplyAnnexTables(annex,record(v),v)+suffix;
};
describe("Anexo I suministro ASA: celdas, formas y límites de aplicación",()=>{
 it("exige denominaciones explícitas y no presupone la oficina del modelo",()=>{
  expect(supplyAnnexTableIssues(record(choices),choices)).toBeUndefined();
  expect(supplyAnnexTableIssues(record(choices),{...choices,dir3ManagerName:""})).toContain("órgano gestor");
  expect(supplyAnnexTableIssues(record(choices),{...choices,dir3ProcessorName:""})).toContain("unidad tramitadora");
  expect(supplyAnnexTableIssues(record(choices),{...choices,dir3AccountingName:""})).toContain("oficina contable");
  expect(supplyAnnexTableIssues(record(choices),{...choices,dir3Accounting:"A01004456",dir3AccountingName:""})).toBeUndefined();
  expect(supplyAnnexTableIssues(record(choices),{...choices,defectivePerformancePenalty:"Sí"})).toContain("filas");
  expect(supplyAnnexTableIssues(record(choices),{...choices,penaltyTableRows:"Acción | Plazo | 1 %"})).toContain("No procede");
 });
 it("valida las tres columnas de cada fila aplicable",()=>{
  expect(parseSupplyDefectivePenaltyTable("Embalaje deteriorado | Entrega | 1 % del precio sin IVA\nArtículo incompleto | Recepción | 2 % del precio sin IVA")).toHaveLength(2);
  expect(()=>parseSupplyDefectivePenaltyTable("Embalaje deteriorado | Entrega")).toThrow("tres valores");
  expect(()=>parseSupplyDefectivePenaltyTable("Embalaje deteriorado | Entrega | No procede")).toThrow("tres valores");
  expect(()=>parseSupplyDefectivePenaltyTable("Embalaje deteriorado | Entrega | La adecuada")).toThrow("cuantía");
 });
 it.each(["AUTOFINANCED","EU_FUNDS"] as const)("completa tablas en el modelo físico %s, preservando formularios y anexos de licitadores",funding=>{
  const original=xml(readFileSync(`knowledge/runtime-templates/JDA-PCAP-SUPPLY-ASA-${funding}-2026-10-16.odt`));
  const result=replaceAnnex(original,choices);
  expect(splitAnnex(result).prefix).toEqual(splitAnnex(original).prefix);
  expect(splitAnnex(result).suffix).toEqual(splitAnnex(original).suffix);
  expect(controls(table(result,"Tabla5"))).toEqual(controls(table(original,"Tabla5")));
  expect(controls(table(result,"Tabla5"))).toHaveLength(20);
  const names=odtContentXmlToText(table(result,"Tabla3"));
  expect(names).toContain(choices.dir3ManagerName);expect(names).toContain(choices.dir3ProcessorName);expect(names).toContain(choices.dir3AccountingName);
  for(const name of [choices.dir3ManagerName,choices.dir3ProcessorName,choices.dir3AccountingName])expect(table(result,"Tabla3")).toContain('text:style-name="Table_20_Contents">'+name+"</text:p>");
  expect(names).not.toContain("Intervención General");expect(names).not.toContain("A01004456");
  expect(odtContentXmlToText(table(result,"Tabla22"))).toContain("no se establecen penalidades");
  expect(odtContentXmlToText(table(result,"Tabla2"))).toContain("no se ha previsto encargo");
  expect(odtContentXmlToText(table(result,"Tabla2"))).not.toContain("por ejemplo:");
  expect(odtContentXmlToText(splitAnnex(result).annex)).toContain("no se selecciona ninguna operación");
  const audit=inventorySupplyAnnexTables(result,record(choices)).rows;
  expect(audit.filter(x=>["Tabla22","Tabla3","Tabla2","Tabla5"].includes(x.table)&&x.classification==="REQUIRES_REVIEW")).toEqual([]);
  expect(audit.filter(x=>x.table==="Tabla5"&&x.classification==="CONDITIONAL_NOT_APPLICABLE")).toHaveLength(20);
  expect(audit.some(x=>x.table==="Tabla3"&&x.classification==="STRUCTURAL")).toBe(true);
  // Raw official model still lacks article and annuality data; the auditor must not say all is ready.
  expect(audit.some(x=>x.table==="Tabla4"&&x.classification==="REQUIRES_REVIEW")).toBe(true);
  expect(audit.some(x=>x.table==="Tabla1"&&x.classification==="REQUIRES_REVIEW")).toBe(true);
  const positive={...choices,defectivePerformancePenalty:"Sí",penaltyTableRows:"Embalaje deteriorado | Entrega | 1 % del precio sin IVA\nArtículo incompleto | Recepción | 2 % del precio sin IVA"};
  const generated=replaceAnnex(original,positive);
  expect(odtContentXmlToText(table(generated,"Tabla22"))).toContain("2 % del precio sin IVA");
  expect(inventorySupplyAnnexTables(generated,record(positive)).rows.some(x=>x.table==="Tabla22"&&x.classification==="REQUIRES_REVIEW")).toBe(false);
  const data={...choices,personalDataTreatment:"Sí"};
  const active=replaceAnnex(original,data);
  expect(inventorySupplyAnnexTables(active,record(data)).rows.filter(x=>x.table==="Tabla2"&&x.classification==="REQUIRES_REVIEW")).toHaveLength(9);
 });
 const actual=process.env.CONTRATA_ANNEX_BASELINE_ZIP;
 it.skipIf(!actual||!existsSync(actual))("reclasifica el ZIP realmente descargado en Render sin perder sus anexos",()=>{
   const pcap=readOdtZip(readFileSync(actual!)).find(e=>e.name.startsWith("PCAP_"))!;
   const original=xml(pcap.bytes);
   const previo={...choices,dir3ManagerName:"",dir3ProcessorName:"",dir3AccountingName:""};
   const before=inventorySupplyAnnexTables(original,record(previo)).rows;
   expect(before.filter(r=>r.table==="Tabla3"&&r.classification==="REQUIRES_REVIEW")).toHaveLength(3);
   expect(before.filter(r=>r.table==="Tabla22"&&r.classification==="CONDITIONAL_NOT_APPLICABLE")).toHaveLength(6);
   expect(before.filter(r=>r.table==="Tabla2"&&r.classification==="CONDITIONAL_NOT_APPLICABLE")).toHaveLength(9);
   expect(before.filter(r=>r.table==="Tabla4"&&r.classification==="STRUCTURAL")).toHaveLength(2);
   const fixed=replaceAnnex(original,choices);
   const after=inventorySupplyAnnexTables(fixed,record(choices)).rows;
   expect(after.filter(r=>r.classification==="REQUIRES_REVIEW")).toEqual([]);
   expect(after.filter(r=>r.table==="Tabla3"&&r.classification==="RESOLVED")).toHaveLength(6);
   expect(splitAnnex(fixed).suffix).toEqual(splitAnnex(original).suffix);
 });
});
