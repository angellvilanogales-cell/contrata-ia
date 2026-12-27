import {describe,it,expect} from "vitest";
import {readFileSync,writeFileSync,mkdirSync} from "node:fs";
import {createHash} from "node:crypto";
import {NEW_SUPPLY_VALUES} from "../src/application/universal/LB103SyntheticNewCaseFixture";
import {evaluateDataProtectionSecurity,type DataProtectionSecurityInput} from "../src/application/intake/lb119/DataProtectionSecurityEngine";
import {declareUniversalUiEvidence,validateUniversalUiEvidence} from "../src/application/intake/lb53/UniversalUiEvidenceDraft";
import {generateSupplyUserDocumentPackage} from "../src/application/intake/lb95/SupplyUserDocumentPackageGenerator";
import {LB103_SUPPLY_CURRENT_RUNTIME_ASSETS} from "../src/application/intake/lb94/HttpPersistedTemplateAssetStore";
import {JDA_SUPPLY_ASA_2026} from "../src/domain/documentModel/JdaSupplyAsaOctober2026Model";
import {readOdtZip} from "../src/application/intake/lb23/OdtPackageCodec";
import {odtContentXmlToText,extractContractingAuthorityAnexoIText} from "../src/application/intake/lb35/JuntaSupplyAsaAnexoIResidualAudit";
import type {UniversalEvidenceRecord} from "../src/application/intake/lb52/UniversalEvidenceWorkspace";
import type {EvidenceField} from "../src/domain/expediente/EvidenceField";
import {evaluateLB103DocumentCompletion} from "../src/application/universal/LB103DocumentCompletion";
import {LB103_AUTHORITATIVE_GENERATION_SCRIPT} from "../src/interfaces/lb103/LB103AuthoritativeGenerationScript";
const folder=process.env.CONTRATA_RETO_ASSETS;
const field="administrative.pcapAnnexIResidualDecisions";
const d0:DataProtectionSecurityInput={dataScenario:"PROCESSOR",scenarioJustification:"Simulación: los kits de material se entregan nominalmente siguiendo las instrucciones de la entidad responsable.",processingPurpose:"Gestionar la entrega nominal de kits de material de oficina",personalDataCategories:"Nombre; identificador de entrega",dataSubjectCategories:"Participantes; personal organizador",processingOperations:"Recogida (captura de datos); Registro (grabación); Consulta; Supresión",specialCategoryOrCriminalData:false,processorAgreementIncluded:true,confidentialityRegime:"Compromisos de confidencialidad y prohibición de fines propios",returnOrDeletionRegime:"Devolución al responsable y borrado certificado",serversOrAssociatedServices:false,serverLocationRegime:"",subprocessorsForeseen:false,subprocessorRegime:"",internationalTransfers:false,internationalTransferRegime:"",systemsSupportPublicService:false,ensApplicable:false,ensCategory:"",ensConformityEvidence:"",securityMeasuresRegime:"Control de acceso nominativo y custodia cerrada de listados",incidentAndContinuityRegime:"Comunicación inmediata de incidentes al responsable",securityContactRegime:"Canal de seguridad institucional"};
const base={...(NEW_SUPPLY_VALUES[field] as Record<string,string>),personalDataTreatment:"Sí",specialSecurityMeasures:"Sí",subcontractServers:"Sí",dataController:"Organismo ficticio de ensayo (RAT https://example.invalid/rat)",dataChain:"DIRECTO",dataNature:"Recepción y registro de listados autorizados de entrega",dataDuration:"Durante la ejecución, devolución y borrado a la recepción",dataCategories:"Entrega nominal | Participantes | Nombre\nControl de entrega | personal organizador | identificador de entrega",dataOperations:"39,20,25,31",dataRisk:"Riesgo bajo, análisis simulado R-1, acceso limitado al personal autorizado",dataEipd:"No requerida: análisis R-1 sin alto riesgo, con revisión del DPD",dataDpo:"Canal institucional ficticio del delegado de protección de datos",dataAutomation:"MIXTO",dataNonAutomatedRisk:"BAJO"};
function record(input:DataProtectionSecurityInput,decisions:Record<string,string>,funding:string):UniversalEvidenceRecord{
 const r=evaluateDataProtectionSecurity(input);
 const values={...NEW_SUPPLY_VALUES,[field]:decisions,"economic.fundingSource":funding,"supply.guidedDataFacts":input,"dataProtection.processingScenario":r.processingScenario,"dataProtection.personalDataRegime":r.personalDataRegime,"dataProtection.processorAgreementRegime":r.processorAgreementRegime,"dataProtection.serverLocationAndSubprocessingRegime":r.serverLocationAndSubprocessingRegime,"dataProtection.internationalTransferRegime":r.internationalTransferRegime,"security.informationSecurityRegime":r.informationSecurityRegime,"security.ensRegime":r.ensRegime,"security.incidentContinuityRegime":r.incidentContinuityRegime};
 const at="2026-12-23T12:00:00Z";return {caseId:"EXP-PROCESSOR-SIMULADO",updatedAt:at,fields:Object.fromEntries(Object.entries(values).map(([key,value])=>[key,{key,value,status:"HUMAN_VALIDATED",humanValidated:true,humanValidationRequired:true,humanValidation:{by:"SIMULACION NO ADMINISTRATIVA",at},sources:[{kind:"USER_INPUT",sourceId:"SIMULACION"}]} as EvidenceField<unknown>]))};
}
const store={async get(id:string){
 const d=LB103_SUPPLY_CURRENT_RUNTIME_ASSETS.find(x=>x.templateId===id);
 const model=Object.values(JDA_SUPPLY_ASA_2026).find(x=>x.templateId===id);
 if(model){const bytes=readFileSync("knowledge/runtime-templates/"+model.templateId+".odt");return {templateId:id,sourceId:model.sourceId,bytes};}
 if(!d||!folder||!["MEMORIA","PPT"].includes(d.kind))return null;
 const bytes=readFileSync(folder+"/"+d.kind+".odt");expect(createHash("sha256").update(bytes).digest("hex")).toBe(d.sha256);return {templateId:id,sourceId:d.sourceId,bytes};
}};
const xml=(b:Uint8Array)=>Buffer.from(readOdtZip(b).find(e=>e.name==="content.xml")!.bytes).toString();
// Valida el anidamiento de etiquetas de la copia física ODT; una extracción de texto no detecta XML roto.
function assertXmlNesting(content:string){
 const stack:string[]=[];
 for(const match of content.matchAll(/<!--[^]*?-->|<\?[^]*?\?>|<(?:(?:[^>"'])|"[^"]*"|'[^']*')+>/gu)){
   const token=match[0];if(/^<\?|^<!--|^<!/u.test(token)||/\/\s*>$/u.test(token))continue;
   const name=/^<\/?([^\s/>]+)/u.exec(token)?.[1];if(!name)continue;
   if(token.startsWith("</")){if(stack.pop()!==name)throw Error("ODT XML: cierre no concordante "+name+" en "+match.index);}else stack.push(name);
 }
 expect(stack).toEqual([]);
}
describe("Terna real de suministros con encargo efectivo: D19 + Anexo I",()=>{
 it("admite solo hechos estructurados válidos y exige revisión si faltan",()=>{
   expect(()=>new Function(LB103_AUTHORITATIVE_GENERATION_SCRIPT)).not.toThrow();
   expect(()=>declareUniversalUiEvidence({fieldPath:"supply.guidedDataFacts",value:{...d0,dataScenario:"UNKNOWN"}},"ensayo")).toThrow();
   const field=validateUniversalUiEvidence(declareUniversalUiEvidence({fieldPath:"supply.guidedDataFacts",value:d0},"ensayo"),"ensayo");
   expect(field.humanValidated).toBe(true);
   const r=record(d0,base,"AUTOFINANCED");
   const incomplete={...r,fields:{...r.fields,"supply.guidedDataFacts":undefined as any}};
   expect(evaluateLB103DocumentCompletion(incomplete).fields.find(f=>f.fieldPath==="supply.guidedDataFacts")?.dataReviewRequired).toBe(true);
 });
 it.skipIf(!folder).each(["AUTOFINANCED","EU_FUNDS"] as const)("genera la terna completa %s y concilia Anexo I, Memoria y PPT",async funding=>{
   const decisions={...base,...(funding==="EU_FUNDS"?{euFundName:"Programa FEDER de Andalucía 2021-2027",euManagementMode:"SHARED_ANDALUCIA",euOperationReference:"SIM-RES-FEDER-001",euCofinancingPercent:"60"}:{})};
   const input=funding==="EU_FUNDS"?{...d0,serversOrAssociatedServices:true,serverLocationRegime:"Ubicación en España, declaración previa a formalización",subprocessorsForeseen:true,subprocessorRegime:"Proveedor simulado, autorización previa escrita",systemsSupportPublicService:true,ensApplicable:true,ensCategory:"MEDIUM" as const,ensConformityEvidence:"Certificación de conformidad de categoría media a acreditar"}:d0;
   if(funding==="EU_FUNDS"){decisions.ensCategory="MEDIUM";decisions.ensRequirements="Certificación de conformidad de categoría media";}
   const r=record(input,decisions,funding);
   const result=await generateSupplyUserDocumentPackage({record:r,templateStore:store});
   expect(result.blockers).toEqual([]);expect(result.ready).toBe(true);
   const entries=readOdtZip(result.bytes!);
   const docs=entries.filter(e=>e.name.endsWith(".odt"));expect(docs.length).toBe(3);
   if(funding==="EU_FUNDS"){
     expect(result.manifest?.branding?.profile).toBe("FEDER");expect(result.manifest?.branding?.assets.length).toBeGreaterThan(0);
     for(const e of docs){const odt=readOdtZip(e.bytes);expect(odt.some(x=>x.name.startsWith("Pictures/CI-EU-JDA-FEDER"))).toBe(true);expect(Buffer.from(odt.find(x=>x.name==="styles.xml")!.bytes).toString()).toContain("Pictures/CI-EU-JDA-FEDER");}
     const pcapText=odtContentXmlToText(xml(docs.find(e=>e.name.startsWith("PCAP"))!.bytes));
     expect(pcapText).toContain("SIM-RES-FEDER-001");expect(pcapText).toContain("Gestión compartida");
     const direct=await generateSupplyUserDocumentPackage({record:record(input,{...decisions,euFundName:"FSE+ EaSI",euManagementMode:"DIRECT_EU",euOperationReference:"SIM-GRANT-DIRECT-77"},"EU_FUNDS"),templateStore:store});
     expect(direct.ready).toBe(true);expect(direct.manifest?.branding).toMatchObject({profile:null,status:"PENDING_OFFICIAL_GRAPHIC_ASSETS",assets:[]});
     expect(direct.manifest?.editorialReview?.mode).toBe("DRAFT");expect(direct.manifest?.editorialReview?.blockers?.join(" ")).toContain("gestión directa");
     for(const d of readOdtZip(direct.bytes!).filter(e=>e.name.endsWith(".odt"))){const o=readOdtZip(d.bytes);expect(o.some(x=>x.name.startsWith("Pictures/CI-EU-"))).toBe(false);}
     const directText=odtContentXmlToText(xml(readOdtZip(direct.bytes!).find(e=>e.name.startsWith("PCAP"))!.bytes));expect(directText).toContain("FSE+ EaSI");expect(directText).toContain("SIM-GRANT-DIRECT-77");
   }else expect(result.manifest?.branding).toBeUndefined();
   for(const e of docs){assertXmlNesting(xml(e.bytes));const text=odtContentXmlToText(xml(e.bytes));expect(text).toContain(decisions.dataController);expect(text).toContain(decisions.dataRisk);expect(text).toContain(input.processingPurpose);}
   const pcap=docs.find(e=>e.name.startsWith("PCAP"))!;const annex=extractContractingAuthorityAnexoIText(xml(pcap.bytes));expect(annex).toContain("Entrega nominal");expect(annex).not.toContain("Nombre de categoría de actividad");
   const inventory=JSON.parse(Buffer.from(entries.find(e=>e.name==="REVISION_ANEXO_I_NO_PUBLICAR.json")!.bytes).toString());
   expect(inventory.requiresReview).toBe(0);expect(inventory.structural.requiresReview).toBe(0);
   expect(inventory.structural.checkboxRows.filter((c:any)=>c.section==="15.C"&&c.checked).map((c:any)=>c.controlId)).toEqual(["control39","control20","control25","control31"]);
   if(process.env.CONTRATA_PROCESSOR_OUT){mkdirSync(process.env.CONTRATA_PROCESSOR_OUT,{recursive:true});writeFileSync(process.env.CONTRATA_PROCESSOR_OUT+"/"+funding+"_ENCARGO_SIMULADO_NO_PUBLICABLE.zip",result.bytes!);}
 },30000);
});
