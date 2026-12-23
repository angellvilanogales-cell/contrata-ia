import {describe,it,expect} from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { AddressInfo } from "node:net";
import { AdaptiveCaseStore } from "../src/infrastructure/operations/lb7/AdaptiveCaseStore";
import {createLB103AuthoritativeServer} from "../src/interfaces/lb103/LB103AuthoritativeServer";
import {assertSpecialActivityTableCoverage,evaluateSpecialCategoryDataRegime,type SpecialDataFacts,type SpecialProcessingActivity} from "../src/application/intake/lb119/SpecialCategoryDataRegime";
import {evaluateDataProtectionSecurity,type DataProtectionSecurityInput} from "../src/application/intake/lb119/DataProtectionSecurityEngine";
import {assertSupplyGuidedDataFacts} from "../src/application/intake/lb119/SupplyGuidedDataFacts";
import {supplyDataProcessingIssues,supplySpecialRiskValues,supplyDataProcessingClauses,completeSupplyDataProcessing} from "../src/application/intake/lb95/SupplyAsaDataProcessing";
import {readOdtZip} from "../src/application/intake/lb23/OdtPackageCodec";
import {odtContentXmlToText} from "../src/application/intake/lb35/JuntaSupplyAsaAnexoIResidualAudit";
import type {UniversalEvidenceRecord} from "../src/application/intake/lb52/UniversalEvidenceWorkspace";
import {LB119_DATA_PROTECTION_SECURITY_SCRIPT} from "../src/interfaces/lb103/LB119DataProtectionSecurityScript";
import {LB103_AUTHORITATIVE_GENERATION_SCRIPT} from "../src/interfaces/lb103/LB103AuthoritativeGenerationScript";

// Datos ficticios: prueban estructura y controles, no constituyen una habilitación jurídica real.
const ordinary:SpecialProcessingActivity={
 purpose:"Gestión administrativa de citas",dataSubjectCategories:"Personas usuarias",personalDataCategories:"Nombre; datos de contacto",
 art9Categories:[],art10:false,necessity:"Solo identificación y contacto para gestionar las citas",
 art6Basis:"E",art6Justification:"Misión de servicio público de ensayo SIM-E",art6LegalReference:"Norma y precepto ficticio SIM-E",
 art9Exception:"",art9Justification:"",art9LegalReference:"",article9IdentificationPurpose:false,art10LegalReference:"",art10PublicControl:"",
 safeguards:"Permisos nominativos y revisión de la conservación",largeScale:false,highRisk:false,riskEvidence:"Análisis de riesgos específico SIM-R0"
};
const health:SpecialProcessingActivity={
 ...ordinary,purpose:"Gestión sanitaria de seguimiento",dataSubjectCategories:"Personas atendidas",personalDataCategories:"Datos de salud",art9Categories:["HEALTH"],
 art9Exception:"H",art9Justification:"Gestión sanitaria simulada bajo deber de secreto profesional",art9LegalReference:"Norma sanitaria ficticia SIM-H",
 safeguards:"Cifrado y separación de historias sanitarias",largeScale:true,highRisk:true,riskEvidence:"Evaluación de riesgos específica SIM-R1"
};
const union:SpecialProcessingActivity={
 ...ordinary,purpose:"Gestión de derechos de representación",dataSubjectCategories:"Personal laboral",personalDataCategories:"Afiliación sindical",art9Categories:["TRADE_UNION"],
 art6Basis:"C",art6LegalReference:"Norma de obligación laboral ficticia SIM-C",art6Justification:"Cumplimiento de obligaciones de ensayo SIM-C",
 art9Exception:"B",art9LegalReference:"Título de habilitación laboral ficticio SIM-B",art9Justification:"Ejercicio de derechos laborales de ensayo",
 safeguards:"Separación de expedientes de representación",riskEvidence:"Análisis de riesgos específico SIM-R2"
};
const penal:SpecialProcessingActivity={
 ...ordinary,purpose:"Verificación de requisitos habilitantes",dataSubjectCategories:"Personal adscrito",personalDataCategories:"Datos de condenas",art10:true,art6Basis:"C",
 art6Justification:"Obligación legal de ensayo SIM-P",art6LegalReference:"Norma de obligación ficticia SIM-P",art10LegalReference:"Precepto penal ficticio SIM-10",art10PublicControl:"Acceso limitado y control público en ensayo",
 safeguards:"Acceso independiente y sin copia de certificados",riskEvidence:"Análisis de riesgos específico SIM-R3"
};
const facts:SpecialDataFacts={
 art9Categories:["HEALTH","TRADE_UNION"],art10:true,necessity:"",art6Basis:"",art6Justification:"",art6LegalReference:"",art9Exception:"",art9Justification:"",art9LegalReference:"",article9IdentificationPurpose:false,art10LegalReference:"",art10PublicControl:"",
 processingActivities:[health,union,penal,ordinary],safeguards:"Segregación de datos por finalidad y perfiles de acceso",
 largeScale:true,highRisk:true,riskEvidence:"Evaluación conjunta de las cuatro actividades SIM-R",
 eipdStatus:"REQUIRED_BEFORE_PROCESSING",eipdEvidence:"Evaluación de impacto simulada prevista EIPD-1",dpoEvidence:"Intervención del delegado en expediente de ensayo",
 residualHighRisk:false,priorConsultationEvidence:"",internationalTransferSafeguards:""
};
const rows=facts.processingActivities!.map(a=>[a.purpose,a.dataSubjectCategories,a.personalDataCategories] as const);
const input:DataProtectionSecurityInput={
 dataScenario:"PROCESSOR",scenarioJustification:"Simulación de un encargo con gestión documental y sanitaria diferenciada",processingPurpose:"Gestionar las actividades descritas y delimitadas por el responsable",
 personalDataCategories:rows.map(r=>r[2]).join("; "),dataSubjectCategories:rows.map(r=>r[1]).join("; "),processingOperations:"Recogida; Registro; Consulta; Supresión",
 specialCategoryOrCriminalData:true,specialDataFacts:facts,processorAgreementIncluded:true,confidentialityRegime:"deber de secreto",returnOrDeletionRegime:"devolución y borrado certificado",serversOrAssociatedServices:false,serverLocationRegime:"",subprocessorsForeseen:false,subprocessorRegime:"",internationalTransfers:false,internationalTransferRegime:"",systemsSupportPublicService:false,ensApplicable:false,ensCategory:"",ensConformityEvidence:"",securityMeasuresRegime:"segregación y trazabilidad",incidentAndContinuityRegime:"notificación inmediata",securityContactRegime:"interlocución aprobada"
};
const decision={
 personalDataTreatment:"Sí",specialSecurityMeasures:"Sí",subcontractServers:"Sí",dataController:"Organismo ficticio (RAT https://example.invalid/rat)",dataChain:"DIRECTO",dataChainDetail:"No procede",
 dataNature:"Gestión de actividades diferenciadas bajo instrucciones",dataDuration:"Durante la ejecución y hasta el borrado certificado",
 dataCategories:rows.map(r=>r.join(" | ")).join("\n"),dataOperations:"39,20,25,31",dataOtherOperations:"No procede",
 ...supplySpecialRiskValues(facts),dataAutomation:"MIXTO",dataNonAutomatedRisk:"ALTO",ensCategory:"NO_PROCEDE"
};
function record():UniversalEvidenceRecord{
 const d=evaluateDataProtectionSecurity(input);
 const values={"supply.guidedDataFacts":input,"dataProtection.processingScenario":d.processingScenario,"dataProtection.personalDataRegime":d.personalDataRegime,"dataProtection.processorAgreementRegime":d.processorAgreementRegime,"dataProtection.serverLocationAndSubprocessingRegime":d.serverLocationAndSubprocessingRegime,"dataProtection.internationalTransferRegime":d.internationalTransferRegime,"security.ensRegime":d.ensRegime,"security.informationSecurityRegime":d.informationSecurityRegime,"security.incidentContinuityRegime":d.incidentContinuityRegime};
 return {caseId:"EXP-SIM-GROUPED",updatedAt:"2026-12-23",fields:Object.fromEntries(Object.entries(values).map(([key,value])=>[key,{key,value,status:"HUMAN_VALIDATED",humanValidated:true,humanValidationRequired:true,sources:[]}]))};
}
function alter(index:number,delta:Partial<SpecialProcessingActivity>):SpecialDataFacts{
 return {...facts,processingActivities:facts.processingActivities!.map((a,i)=>i===index?{...a,...delta}:a)};
}
describe("D19: actividades diferenciadas de tratamiento",()=>{
 it("individualiza salud, afiliación sindical, datos penales y datos ordinarios sin aplicar una sola habilitación a todos",()=>{
  const result=evaluateSpecialCategoryDataRegime(facts,false);
  for(const s of ["Actividad 1",health.purpose,"art. 6.1.e)","art. 9.2.h)","Actividad 2",union.purpose,"art. 6.1.c)","art. 9.2.b)","Actividad 3",penal.purpose,"SIM-10","Actividad 4",ordinary.purpose,"No se declaran categorías del artículo 9 RGPD."])expect(result.legalText).toContain(s);
  for(const s of ["Cifrado y separación","Separación de expedientes","sin copia de certificados"])expect(result.securityText).toContain(s);
  expect(result.riskText).toContain("SIM-R1");
  expect(result.riskText).toContain("SIM-R3");
  expect(result.riskText).toContain("no se iniciará el tratamiento");
  expect(()=>assertSupplyGuidedDataFacts(input)).not.toThrow();
 });
 it("rechaza actividades sin cobertura de categorías, habilitación específica, riesgos o salvaguardas",()=>{
  expect(()=>evaluateSpecialCategoryDataRegime({...facts,art9Categories:["HEALTH"]},false)).toThrow(/cobertura/);
  expect(()=>evaluateSpecialCategoryDataRegime({...facts,art6Basis:"E"},false)).toThrow(/globales/);
  expect(()=>evaluateSpecialCategoryDataRegime(alter(1,{art9LegalReference:""}),false)).toThrow(/actividad 2.+habilitante/);
  expect(()=>evaluateSpecialCategoryDataRegime(alter(2,{art10LegalReference:""}),false)).toThrow(/actividad 3.+habilitante/);
  expect(()=>evaluateSpecialCategoryDataRegime(alter(1,{art9Exception:"A",article9IdentificationPurpose:true}),false)).toThrow(/consentimiento/);
  expect(()=>evaluateSpecialCategoryDataRegime(alter(3,{purpose:health.purpose}),false)).toThrow(/duplique/);
  expect(()=>evaluateSpecialCategoryDataRegime(alter(3,{personalDataCategories:"Nombre | dato"}),false)).toThrow(/barras verticales/);
  expect(()=>evaluateSpecialCategoryDataRegime(alter(3,{dataSubjectCategories:"Niños",personalDataCategories:"Nombre"}),false)).not.toThrow();
  expect(()=>evaluateSpecialCategoryDataRegime({...facts,highRisk:false},false)).toThrow(/evaluación conjunta/);
  expect(()=>evaluateSpecialCategoryDataRegime({...facts,eipdStatus:"NOT_REQUIRED"},false)).toThrow(/EIPD/);
  expect(()=>evaluateDataProtectionSecurity({...input,personalDataCategories:"Datos de salud"})).toThrow(/unión de las actividades/);
 });
 it("no invalida antiguas decisiones unitarias",()=>{
  const {purpose,dataSubjectCategories,personalDataCategories,...legal}=health;
  const legacy:SpecialDataFacts={...facts,...legal,processingActivities:undefined};
  const result=evaluateSpecialCategoryDataRegime(legacy,false);
  expect(result.legalText).toMatch(/^Necesidad y minimización/);
  expect(result.legalText).not.toContain("Actividad 1:");
 });
 it("bloquea nuevas finalidades, intercambio de categorías y omisión de una actividad en §15.B de suministro",()=>{
  expect(supplyDataProcessingIssues(record(),decision)).toBeUndefined();
  expect(()=>assertSpecialActivityTableCoverage(facts,rows)).not.toThrow();
  expect(supplyDataProcessingIssues(record(),{...decision,dataCategories:decision.dataCategories.replace(health.purpose,"Otro uso no validado")})).toContain("actividad no validada");
  const swapped=rows.map((r,j)=>j===0?[r[0],r[1],rows[1][2]]:j===1?[r[0],r[1],rows[0][2]]:r);
  expect(supplyDataProcessingIssues(record(),{...decision,dataCategories:swapped.map(r=>r.join(" | ")).join("\n")})).toContain("debe conservar");
  expect(supplyDataProcessingIssues(record(),{...decision,dataCategories:rows.slice(0,3).map(r=>r.join(" | ")).join("\n")})).toContain("debe conservar");
  const clauses=supplyDataProcessingClauses(record(),decision).join(" ");
  for(const s of ["SIM-H","SIM-B","SIM-10","SIM-R1","SIM-R2","SIM-R3"])expect(clauses).toContain(s);
 });
 it.each(["AUTOFINANCED","EU_FUNDS"])("aplica las cláusulas jurídicas diferenciadas en el ODT oficial de suministro: %s",funding=>{
  const xml=Buffer.from(readOdtZip(fs.readFileSync("knowledge/runtime-templates/JDA-PCAP-SUPPLY-ASA-"+funding+"-2026-10-16.odt")).find(e=>e.name==="content.xml")!.bytes).toString();
  const pars=[...xml.matchAll(/<text:p(?=[\s>])[^>]*>[\s\S]*?<\/text:p>/gu)];
  const from=pars.filter(p=>odtContentXmlToText(p[0]).trim()==="ANEXO I").at(-1)?.index!;
  const to=pars.find(p=>p.index!>from&&odtContentXmlToText(p[0]).trim()==="ANEXO II")?.index!;
  const annex=odtContentXmlToText(completeSupplyDataProcessing(xml.slice(from,to),record(),decision));
  for(const s of ["SIM-H","SIM-B","SIM-10","SIM-R1","SIM-R2","SIM-R3"])expect(annex).toContain(s);
 });
 it("sirve D19 en la ruta HTTP real y rechaza una habilitación incompleta",async()=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),"contrata-grouped-test-"));
  const server=createLB103AuthoritativeServer(new AdaptiveCaseStore(path.join(root,"cases")));
  try{
   await new Promise<void>((resolve,reject)=>{server.once("error",reject);server.listen(0,"127.0.0.1",()=>resolve());});
   const base="http://127.0.0.1:"+(server.address() as AddressInfo).port;
   const page=await fetch(base+"/adaptive");
   expect(page.status).toBe(200);
   const html=await page.text();expect(html).toContain("lb119-data-protection-security.js");
   const script=await fetch(base+"/lb119-data-protection-security.js");
   expect(script.status).toBe(200);expect(await script.text()).toContain("Añadir actividad");
   const post=(body:unknown)=>fetch(base+"/api/lb119/data-protection-security",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(body)});
   const ok=await post(input);expect(ok.status).toBe(200);expect((await ok.json()).personalDataRegime).toContain("SIM-10");
   const bad=await post({...input,specialDataFacts:alter(1,{art9LegalReference:""})});expect(bad.status).not.toBe(200);expect((await bad.json()).error).toMatch(/actividad 2.+habilitante/);
  }finally{await new Promise<void>((resolve,reject)=>server.close(e=>e?reject(e):resolve()));fs.rmSync(root,{recursive:true,force:true});}
 },30000);
 it("entrega scripts válidos y hereda las actividades del Anexo I sin volver a pedirlas",()=>{
  expect(()=>new Function(LB119_DATA_PROTECTION_SECURITY_SCRIPT)).not.toThrow();
  expect(()=>new Function(LB103_AUTHORITATIVE_GENERATION_SCRIPT)).not.toThrow();
  for(const value of ["lb119SpecialMode","data-special-activity","syncActivityScope","processingActivities","Añadir actividad"])expect(LB119_DATA_PROTECTION_SECURITY_SCRIPT).toContain(value);
  expect(LB103_AUTHORITATIVE_GENERATION_SCRIPT).toContain('d19.specialDataFacts.processingActivities.map');
 });
});
