import {describe,it,expect} from "vitest";
import {readFileSync} from "node:fs";
import {readOdtZip} from "../src/application/intake/lb23/OdtPackageCodec";
import {odtContentXmlToText} from "../src/application/intake/lb35/JuntaSupplyAsaAnexoIResidualAudit";
import type {UniversalEvidenceRecord} from "../src/application/intake/lb52/UniversalEvidenceWorkspace";
import {evaluateDataProtectionSecurity,type DataProtectionSecurityInput} from "../src/application/intake/lb119/DataProtectionSecurityEngine";
import {supplyDataProcessingIssues,completeSupplyDataProcessing,suggestSupplyDataOperationIds} from "../src/application/intake/lb95/SupplyAsaDataProcessing";
import {completeSupplyAnnexTables,inventorySupplyAnnexTables} from "../src/application/intake/lb95/SupplyAsaAnnexTables";
import {completeSupplyCheckboxes,auditSupplyCheckboxes} from "../src/application/intake/lb95/SupplyAsaAnnexCheckboxes";
const i:DataProtectionSecurityInput={dataScenario:"PROCESSOR",scenarioJustification:"Personalización de acreditaciones de asistentes, simulación",processingPurpose:"Impresión controlada de acreditaciones nominales",personalDataCategories:"Nombre; identificador de acreditación",dataSubjectCategories:"Asistentes; personal organizador",processingOperations:"Recogida, Registro, Consulta, Supresión",specialCategoryOrCriminalData:false,processorAgreementIncluded:true,confidentialityRegime:"Compromisos escritos de confidencialidad",returnOrDeletionRegime:"Devolución al responsable y borrado certificado",serversOrAssociatedServices:false,serverLocationRegime:"",subprocessorsForeseen:false,subprocessorRegime:"",internationalTransfers:false,internationalTransferRegime:"",systemsSupportPublicService:false,ensApplicable:false,ensCategory:"",ensConformityEvidence:"",securityMeasuresRegime:"Control de acceso nominativo y cifrado",incidentAndContinuityRegime:"Comunicación inmediata de incidentes",securityContactRegime:"Canal de seguridad del responsable"};
const row={representationReview:"GENERAL",reservedEntities:"NO_PROCEDE",reservedScopeMode:"NO_PROCEDE",reservedScope:"No procede",ensCategory:"NO_PROCEDE",ensRequirements:"No procede",urgentResolutionDate:"No procede",maxOfferableLots:"No procede",maxAwardableLots:"No procede",subcontractInfringementPenalty:"0",subcontractInfringementResolution:"No",personalDataTreatment:"Sí",specialSecurityMeasures:"Sí",subcontractServers:"Sí",dataController:"Organismo ficticio de ensayo (RAT https://example.invalid/rat)",dataChain:"DIRECTO",dataChainDetail:"No procede",dataNature:"Recepción de listas autorizadas e impresión nominal",dataDuration:"Durante la ejecución, devolución y borrado a la recepción",dataCategories:"Impresión | Asistentes | Nombre\nDistribución | personal organizador | identificador de acreditación",dataOperations:"39,20,25,31",dataOtherOperations:"No procede",dataRisk:"Riesgo bajo, análisis simulado R-1",dataEipd:"No procede, análisis R-1 sin alto riesgo",dataDpo:"DPD del organismo de ensayo",dataAutomation:"MIXTO",dataNonAutomatedRisk:"BAJO",dir3Manager:"T00000001",dir3ManagerName:"Órgano gestor ficticio de ensayo",dir3Processor:"T00000002",dir3ProcessorName:"Unidad tramitadora ficticia de ensayo",dir3Accounting:"T00000003",dir3AccountingName:"Oficina contable ficticia de ensayo",defectivePerformancePenalty:"No",penaltyTableRows:"No procede"};
function record(input=i,residual=row):UniversalEvidenceRecord{
 const d=evaluateDataProtectionSecurity(input);
 const fields={"supply.guidedDataFacts":input,"administrative.pcapAnnexIResidualDecisions":residual,"lots.divisionIntoLots":false,"administrative.reservedContractDa4":false,"processing.processingType":"ORDINARIA","security.ensRegime":d.ensRegime,"dataProtection.processingScenario":d.processingScenario,"dataProtection.personalDataRegime":d.personalDataRegime,"dataProtection.processorAgreementRegime":d.processorAgreementRegime,"dataProtection.serverLocationAndSubprocessingRegime":d.serverLocationAndSubprocessingRegime,"dataProtection.internationalTransferRegime":d.internationalTransferRegime,"security.informationSecurityRegime":d.informationSecurityRegime,"security.incidentContinuityRegime":d.incidentContinuityRegime};
 return {caseId:"EXP-TEST-PROCESSOR",updatedAt:"2026-12-23",fields:Object.fromEntries(Object.entries(fields).map(([key,value])=>[key,{key,value,status:"HUMAN_VALIDATED",humanValidated:true,humanValidationRequired:true,sources:[]}]))};
}
function split(xml:string){
 const pars=[...xml.matchAll(/<text:p(?=[\s>])[^>]*>[\s\S]*?<\/text:p>/gu)];
 const from=pars.filter(p=>odtContentXmlToText(p[0]).trim()==="ANEXO I").at(-1)?.index!;
 const to=pars.find(p=>p.index!>from&&odtContentXmlToText(p[0]).trim()==="ANEXO II")?.index!;
 return {prefix:xml.slice(0,from),annex:xml.slice(from,to),suffix:xml.slice(to)};
}
describe("Encargo real de tratamiento en modelos oficiales suministro ASA",()=>{
 it("exige D19 conciliado, no amplía hechos ni inventa categorías",()=>{
  expect(supplyDataProcessingIssues(record(),row)).toBeUndefined();
  expect(supplyDataProcessingIssues({caseId:"EXP",fields:{},updatedAt:""},row)).toContain("D19");
  expect(supplyDataProcessingIssues(record(),{...row,personalDataTreatment:"No"})).toContain("D19");
  expect(supplyDataProcessingIssues(record(),{...row,dataOperations:"39,25"})).toContain("D19");
  expect(supplyDataProcessingIssues(record(),{...row,dataCategories:row.dataCategories+"\nPerfilado | Menores | Salud"})).toContain("D19");
  expect(supplyDataProcessingIssues(record(),{...row,dataController:"Organismo"})).toContain("RAT");
  expect(supplyDataProcessingIssues(record(),{...row,dataChain:"SUBENCARGO"})).toContain("encargado previo");
  expect(suggestSupplyDataOperationIds("Recogida, Consulta, Otros: Validación documental")).toEqual([25,38,39]);
  const other={...i,processingOperations:"39, 20, 25, 31, 38: Validación documental"};const choice={...row,dataOperations:"39,20,25,31,38",dataOtherOperations:"Validación documental"};
  expect(supplyDataProcessingIssues(record(other,choice),choice)).toBeUndefined();
  expect(supplyDataProcessingIssues(record(other,choice),{...choice,dataOtherOperations:"Perfilado"})).toContain("validación previa");
 });
 it.each(["AUTOFINANCED","EU_FUNDS"])("materializa 15.A-E, categorías y casillas oficiales: %s",funding=>{
  const xml=Buffer.from(readOdtZip(readFileSync("knowledge/runtime-templates/JDA-PCAP-SUPPLY-ASA-"+funding+"-2026-10-16.odt")).find(e=>e.name==="content.xml")!.bytes).toString();
  const original=split(xml),r=record();
  const a=completeSupplyDataProcessing(original.annex,r,row);
  const completed=completeSupplyCheckboxes(original.prefix+completeSupplyAnnexTables(a,r,row)+original.suffix,r,row);
  const result=split(completed);
  expect(result.suffix).toBe(original.suffix);
  const text=odtContentXmlToText(result.annex);
  for(const detail of [row.dataController,row.dataNature,row.dataDuration,row.dataRisk,row.dataDpo,"Impresión","Asistentes","identificador de acreditación","Devolución al responsable y borrado certificado"])expect(text).toContain(detail);
  expect(text).not.toContain("[Cuando aplique añadir]");
  expect(text).not.toContain("Nombre de categoría de actividad");
  const checks=auditSupplyCheckboxes(completed,r,row);
  expect(checks.requiresReview).toBe(0);
  expect(checks.rows.filter(x=>x.checked&&x.section==="15.C").map(x=>x.controlId)).toEqual(["control39","control20","control25","control31"]);
  expect(inventorySupplyAnnexTables(completed,r).rows.filter(x=>x.table==="Tabla2"&&x.classification==="REQUIRES_REVIEW")).toEqual([]);
 });
 it.each(["AUTOFINANCED","EU_FUNDS"])("encargo previo, ENS medio, subencargos y transferencias con otras operaciones: %s",funding=>{
  // All identities/facts are fictitious: exercise explicit positive switches,
  // not a legal authorization or evidence of an actual transfer mechanism.
  const input={...i,personalDataCategories:"Nombre; datos de salud",specialCategoryOrCriminalData:true,specialDataFacts:{art9Categories:["HEALTH"] as const as ["HEALTH"],art10:false,necessity:"Simulación de minimización a campos indispensables",art6Basis:"E" as const,art6Justification:"Simulación de misión sanitaria pública",art6LegalReference:"Referencia normativa de ensayo SIM-6",art9Exception:"H" as const,art9Justification:"Hipótesis simulada de gestión sanitaria bajo secreto profesional",art9LegalReference:"Referencia normativa de ensayo SIM-9",article9IdentificationPurpose:false,art10LegalReference:"",art10PublicControl:"",safeguards:"Cifrado, acceso nominativo y trazabilidad específica",largeScale:false,highRisk:true,riskEvidence:"Análisis de riesgo simulado R-2",eipdStatus:"REQUIRED_COMPLETED" as const,eipdEvidence:"EIPD simulada E-2",dpoEvidence:"Intervención ficticia del DPD",residualHighRisk:false,priorConsultationEvidence:"",internationalTransferSafeguards:"Destino y garantías simulados, comprobación previa"},processingOperations:"39, 20, 25, 31, 38: Verificación documental",serversOrAssociatedServices:true,serverLocationRegime:"Servidores en España; declaración previa a formalización",subprocessorsForeseen:true,subprocessorRegime:"Proveedor simulado, autorización escrita del responsable",internationalTransfers:true,internationalTransferRegime:"Simulación de decisión de adecuación y verificación previa de destinatario",systemsSupportPublicService:true,ensApplicable:true,ensCategory:"MEDIUM" as const,ensConformityEvidence:"Certificación de conformidad de categoría media a comprobar"};
  const decision={...row,ensCategory:"MEDIUM",ensRequirements:"Certificación de conformidad de categoría media",dataChain:"SUBENCARGO",dataChainDetail:"Encargado inicial ficticio, acto de encargo SIM-1 y autorización escrita SIM-A",dataCategories:"Impresión | Asistentes | Nombre\nDistribución | personal organizador | datos de salud",dataOperations:"39,20,25,31,38",dataOtherOperations:"Verificación documental",dataRisk:"Riesgo alto. Análisis de riesgo simulado R-2",dataEipd:"EIPD realizada según declaración del responsable. EIPD simulada E-2",dataDpo:"Intervención ficticia del DPD",dataAutomation:"NO_AUTOMATIZADO",dataNonAutomatedRisk:"ALTO"};
  const xml=Buffer.from(readOdtZip(readFileSync("knowledge/runtime-templates/JDA-PCAP-SUPPLY-ASA-"+funding+"-2026-10-16.odt")).find(e=>e.name==="content.xml")!.bytes).toString();
  const original=split(xml),r=record(input,decision);
  expect(supplyDataProcessingIssues(r,decision)).toBeUndefined();
  const complete=completeSupplyCheckboxes(original.prefix+completeSupplyAnnexTables(completeSupplyDataProcessing(original.annex,r,decision),r,decision)+original.suffix,r,decision);
  const a=split(complete);expect(a.suffix).toBe(original.suffix);
  const text=odtContentXmlToText(a.annex);
  for(const detail of [decision.dataChainDetail,decision.dataOtherOperations,decision.dataEipd,input.serverLocationRegime,input.subprocessorRegime,input.internationalTransferRegime,"Categoría validada: MEDIA","riesgo alto"])expect(text).toContain(detail);
  expect(auditSupplyCheckboxes(complete,r,decision).rows.find(x=>x.controlId==="control38")?.checked).toBe(true);
  expect(auditSupplyCheckboxes(complete,r,decision).rows.find(x=>x.controlId==="control14")?.checked).toBe(true);
  expect(supplyDataProcessingIssues(r,{...decision,ensCategory:"HIGH"})).toContain("ENS");
  expect(supplyDataProcessingIssues(r,{...decision,dataOtherOperations:"Otra actividad"})).toContain("validación previa");
 });

});
