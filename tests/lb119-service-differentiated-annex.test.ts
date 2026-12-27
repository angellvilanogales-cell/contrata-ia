import {describe,it,expect} from "vitest";
import {buildServiceAnnexEvidence, serviceAnnexEligible,serviceAnnexState} from "../src/application/intake/lb96/ServiceAsaAnnexI";
import {evaluateDataProtectionSecurity,type DataProtectionSecurityInput} from "../src/application/intake/lb119/DataProtectionSecurityEngine";
import type {SpecialDataFacts,SpecialProcessingActivity} from "../src/application/intake/lb119/SpecialCategoryDataRegime";
import type {UniversalEvidenceRecord} from "../src/application/intake/lb52/UniversalEvidenceWorkspace";
const legal={necessity:"Los datos se limitan a lo imprescindible en este ensayo.",art6Basis:"E" as const,art6Justification:"Misión pública hipotética de gestión.",art6LegalReference:"Norma ficticia SIM-6.",article9IdentificationPurpose:false,art10:false,art10LegalReference:"",art10PublicControl:"",safeguards:"Control de acceso, trazabilidad y borrado certificado.",largeScale:false,highRisk:true,riskEvidence:"Análisis de riesgo simulado."};
const health:SpecialProcessingActivity={...legal,purpose:"Revisión de solicitudes de adaptación",dataSubjectCategories:"Personas solicitantes",personalDataCategories:"Informes de salud",art9Categories:["HEALTH"],art9Exception:"G",art9Justification:"Interés público esencial hipotético.",art9LegalReference:"Título de ensayo SIM-9 (no es norma real)."};
const ordinary:SpecialProcessingActivity={...legal,purpose:"Gestión de comunicaciones",dataSubjectCategories:"Personal de la sede",personalDataCategories:"Datos de contacto",art9Categories:[],art9Exception:"",art9Justification:"",art9LegalReference:"",highRisk:false,riskEvidence:"Comunicaciones simuladas con alcance acotado."};
const facts:SpecialDataFacts={...legal,art9Categories:["HEALTH"],necessity:"",art6Basis:"",art6Justification:"",art6LegalReference:"",art9Exception:"",art9Justification:"",art9LegalReference:"",processingActivities:[health,ordinary],eipdStatus:"REQUIRED_BEFORE_PROCESSING",eipdEvidence:"EIPD de ensayo a completar antes del tratamiento.",dpoEvidence:"Consulta hipotética al DPD de la simulación.",residualHighRisk:false,priorConsultationEvidence:"",internationalTransferSafeguards:""};
const input:DataProtectionSecurityInput={dataScenario:"PROCESSOR",scenarioJustification:"Ensayo sin validez administrativa de apoyo de gestión documental.",processingPurpose:"Apoyo documental y comunicaciones",personalDataCategories:"Informes de salud; Datos de contacto",dataSubjectCategories:"Personas solicitantes; Personal de la sede",processingOperations:"Recogida (captura de datos); Registro (grabación); Consulta; Supresión",specialCategoryOrCriminalData:true,specialDataFacts:facts,processorAgreementIncluded:true,confidentialityRegime:"Acceso limitado y deber de secreto.",returnOrDeletionRegime:"Devolución y borrado certificado.",serversOrAssociatedServices:true,serverLocationRegime:"Ubicación simulada en el EEE.",subprocessorsForeseen:false,subprocessorRegime:"",internationalTransfers:false,internationalTransferRegime:"",systemsSupportPublicService:true,ensApplicable:true,ensCategory:"MEDIUM",ensConformityEvidence:"Conformidad hipotética en ensayo.",securityMeasuresRegime:"Acceso nominativo y cifrado.",incidentAndContinuityRegime:"Aviso inmediato al responsable.",securityContactRegime:"Canal institucional ficticio."};
function fields(funding:string):UniversalEvidenceRecord["fields"]{
 const r=evaluateDataProtectionSecurity(input);
 const values={"contractType":"SERVICE","procedure":"ABIERTO_SIMPLIFICADO_ABREVIADO","lots.divisionIntoLots":false,"economic.fundingSource":funding,"service.guidedDataScenario":"PROCESSOR","service.guidedDataFacts":input,"service.guidedEnsCategory":"MEDIUM","dataProtection.processingScenario":r.processingScenario,"dataProtection.personalDataRegime":r.personalDataRegime,"dataProtection.processorAgreementRegime":r.processorAgreementRegime,"dataProtection.serverLocationAndSubprocessingRegime":r.serverLocationAndSubprocessingRegime,"dataProtection.internationalTransferRegime":r.internationalTransferRegime,"security.informationSecurityRegime":r.informationSecurityRegime,"security.ensRegime":r.ensRegime,"security.incidentContinuityRegime":r.incidentContinuityRegime};
 return Object.fromEntries(Object.entries(values).map(([key,value])=>[key,{key,value,status:"HUMAN_VALIDATED",humanValidated:true,humanValidationRequired:true,humanValidation:{by:"simulación",at:"2026-12-23"},sources:[{kind:"USER_INPUT",sourceId:"SIMULACION"}]}]));
}
const text=(detail:string)=>({choice:"CONFIRMED",detail});
const answers={annex15Activities:text(health.purpose+"\n"+ordinary.purpose),annex15Subjects:text(health.dataSubjectCategories+"\n"+ordinary.dataSubjectCategories),annex15Categories:text(health.personalDataCategories+"\n"+ordinary.personalDataCategories),annex15Purpose:text(input.processingPurpose+" mediante consulta documentada"),annex15Controller:text("Entidad ficticia. https://example.invalid/rat"),annex15Chain:{choice:"CONTROLLER"},annex15Duration:{choice:"CONTRACT"},annex15End:{choice:"RETURN",detail:input.returnOrDeletionRegime},ensAdditional:{choice:"NO"}};
describe("Servicio ASA — trazabilidad por finalidad en D19 y §15.B",()=>{
 for(const profile of ["AUTOFINANCED","EU_FUNDS"])it("mantiene la relación entre finalidad, interesados y datos para "+profile,()=>{
   const f=fields(profile);const initial=serviceAnnexState(f);expect(initial.active).toBe(true);expect(initial.dataError).toBeUndefined();
   expect(initial.questions.find(q=>q.key==="annex15Activities")?.answer?.detail).toBe(answers.annex15Activities.detail);
   expect(initial.questions.find(q=>q.key==="annex15Security")?.answer?.detail).not.toContain("..");
   expect(()=>buildServiceAnnexEvidence(f,"lb119",{...answers,annex15Categories:text(ordinary.personalDataCategories+"\n"+health.personalDataCategories)},"ensayo")).toThrow(/ya está validada/);
   expect(()=>buildServiceAnnexEvidence(f,"lb119",{...answers,annex15Activities:text(health.purpose+"\nOtra finalidad no validada")},"ensayo")).toThrow(/ya está validada/);
   const v=buildServiceAnnexEvidence(f,"lb119",answers,"ensayo");f[v.key]=v;
   const state=serviceAnnexState(f);expect(state.dataError).toBeUndefined();
   expect(state.questions.filter(q=>q.key.startsWith("annex15")&&!q.answer)).toEqual([]);
   expect(state.answers.annex15Sensitive?.detail).toContain(health.purpose);
   expect(state.answers.annex15Sensitive?.detail).toContain(ordinary.purpose);
 });
 it("no abre un perfil de financiación no acreditado",()=>expect(serviceAnnexEligible(fields("OTHER"))).toBe(false));
});

it.skipIf(!process.env.CONTRATA_SERVICE_ASA_EU_ODT)("genera la terna europea con todas las preguntas aplicables resueltas y conserva revisión humana",async()=>{
 const {generateServiceAsaDraft}=await import("../src/application/intake/lb96/ServiceAsaDraftPackage");
 const {readOdtZip}=await import("../src/application/intake/lb23/OdtPackageCodec");
 const {readFileSync,writeFileSync,mkdirSync}=await import("node:fs");
 const {createHash}=await import("node:crypto");
 const {join}=await import("node:path");
 const f=fields("EU_FUNDS");
 const add=(key:string,value:unknown)=>{f[key]={key,value,status:"HUMAN_VALIDATED",humanValidated:true,humanValidationRequired:true,humanValidation:{by:"simulación",at:"2026-12-23"},sources:[{kind:"USER_INPUT",sourceId:"SIMULACION"}]};};
 const condition={text:"Minimizar las impresiones y utilizar procedimientos digitales en el entorno autorizado.",verification:"Informe mensual de impresiones evitadas y trazabilidad documental."};
 const extra={
 object:"Servicio de apoyo documental para solicitudes de adaptación y comunicaciones en la sede administrativa ficticia Azahar",
 "service.documentTitle":"Apoyo documental y comunicaciones de la sede Azahar",
 "technical.executionLocality":"Sevilla","service.paymentType":"Pagos parciales","cpvMain":"72310000-1",
 need:"Comprobar la completitud documental de solicitudes y canalizar las comunicaciones sin asumir decisiones administrativas.",
 "service.insufficiencyOfOwnMeansJustification":"El personal asignado no puede absorber el volumen de revisión documental y de comunicaciones estimado para este ensayo.",
 "lots.noDivisionJustification":"El expediente tiene un registro y un responsable comunes; separar las actuaciones dificultaría la coordinación y la trazabilidad de datos.",
 "administrative.contractingAuthority":"Órgano de contratación ficticio Azahar","administrative.promotingUnit":"Unidad promotora de ensayo",
 "administrative.competentBody":"Órgano competente del supuesto de ensayo","service.competenceBasis":"Simulación de título competencial; no representa una delegación real.",
 "administrative.contractManager":"Responsable institucional ficticio del contrato","execution.contractManagerFunctions":"Comprobar entregables y partes, supervisar la seguridad y proponer la conformidad.",
 "service.technicalAnnexes":"No se requieren anexos externos en esta prueba; el inventario figura en el PPT.",
 "technical.executionLocations":["Sede administrativa Azahar"],"technical.technicalPurpose":"Apoyo documental y comunicaciones sin ejercicio de potestades.",
 "technical.technicalRequirements":"Revisión de completitud en el entorno autorizado, registro de incidencias y comunicaciones por canal seguro; no realizar valoraciones administrativas.",
 "technical.verificationMethods":"Muestreo de partes y comprobación de registros de acceso y de comunicaciones.",
 "technical.accessibilityRegime":"Documentos de trabajo accesibles según las instrucciones del sistema institucional.",
 "technical.equivalenceRegime":"No se prescriben marcas ni herramientas propietarias.","technical.environmentalTechnicalRegime":"Priorizar soportes digitales.",
 "technical.specialRequirements":"Accesos individualizados conforme al régimen validado de protección de datos.",
 "service.performanceControlRegime":"Parte mensual por actividad y comprobación de trazabilidad y tiempos de respuesta.",
 "execution.receiptAndAcceptanceRegime":"La persona responsable comprobará mensualmente el parte y las evidencias antes de dar conformidad.",
 "durationMonths":12,"extensionMonths":0,"baseTenderBudgetCents":1800000,"economic.initialVatAmountCents":378000,"economic.initialPblVatIncludedCents":2178000,"economic.legalEstimatedValueCents":1800000,
 "economic.estimatedValueCalculationMethod":"Base inicial sin IVA, sin prórrogas ni modificación al alza.",
 "service.priceComponents":[{label:"Apoyo documental y comunicaciones",mode:"FIXED",amountCents:1800000,paymentCondition:"Abono mensual tras conformidad de la factura."}],
 "service.asaReviewDecisions":{
  budget:{directCents:1620000,indirectCents:130000,otherCents:50000,processing:"Ordinaria",annualities:[{year:2027,grossCents:2178000,budgetCode:"PARTIDA SIMULADA 227"}],labour:"600 horas de perfil de gestión documental × 27 euros de coste empresarial. Cálculo hipotético sin diferencias por sexo.",pricingEvidence:"Estimación simulada: doce mensualidades de 1.500 euros; contrastar con mercado antes de aprobar."},
  award:{pricePoints:80,quality:[{name:"Reducción del plazo de comunicación",points:20,method:"20 puntos si se reduce el plazo de 24 a 12 horas; 0 en otro caso.",proof:"Compromiso expreso y partes de actuación.",link:"Reduce el tiempo de comunicación de incidencias."}],abnormal:"En el ensayo se presume anormal la oferta que reduzca el importe más de un 25 % respecto del máximo de comparación y ofrezca la reducción de plazo; se requiere justificación antes de resolver."},
  condition,technical:{inventory:"Una sede administrativa ficticia con registro de solicitudes, canal institucional de comunicaciones y usuarios de acceso autorizados.",tasks:[{scope:health.purpose,frequency:"Diaria",deadline:"24 horas",proof:"Parte de revisión y trazabilidad",method:"Consultar únicamente la documentación de la solicitud, comprobar la completitud y registrar las omisiones por instrucción documentada.",means:"Entorno de acceso autorizado, cifrado y acceso nominativo.",acceptance:"Parte que permite comprobar la revisión y las incidencias sin adoptar decisión administrativa."},{scope:ordinary.purpose,frequency:"Diaria",deadline:"24 horas",proof:"Registro de comunicaciones",method:"Canalizar las comunicaciones y anotar su entrega por los canales autorizados.",means:"Canal institucional ficticio con acceso limitado.",acceptance:"Registro que acredita envío y documentación del estado sin divulgar datos a terceros."}]},
  modification:{reductionPercent:0,extensionCents:0,needsBasedComponents:[],increase:null},subrogation:{required:false,reason:"No se identifica obligación de subrogación en el marco hipotético del ensayo.",staff:[]}},
 "service.asaEuFunding":{fund:"FSE+ Andalucía 2021-2027 (simulación)",percent:85,operationReference:"SIM-UE-AZAHAR",obligations:"Control del expediente de financiación ficticio, identidad visual del programa, conservación y trazabilidad mensual de los partes.",prtr:false,prtrMeasures:"",arbitration:false,arbitrationDetails:""},
 "processing.processingType":"ORDINARIA","service.professionalAuthorizationRequired":false,"service.professionalAuthorizationText":"No se exige habilitación profesional específica en este supuesto de apoyo documental.",
 "service.criticalTasksRequired":false,"service.subcontractingOfferDisclosureRequired":true,
 "execution.subcontractingRegime":"Se admite subcontratar en los términos del art. 215 LCSP y el régimen de protección de datos.","execution.subcontractingCriticalTasks":"No se identifican tareas críticas reservadas.","execution.subcontractingPriorOfferDisclosure":"Indicar si se prevé subcontratar servidores o servicios asociados.","execution.subcontractingCommunicationRegime":"Comunicar datos exigibles antes del subcontrato y obtener autorización en el supuesto de subencargo.","execution.subcontractingPaymentControlRegime":"El órgano conserva facultad de comprobación del art. 217 LCSP.",
 "execution.assignmentRegime":"Se admite la cesión contractual de forma inequívoca, condicionada al art. 214 LCSP.","execution.assignmentRequirements":"Autorización previa y requisitos del art. 214.",
 "economic.priceRevisionPhysicalProfileSupported":true,"economic.priceRevisionRegime":"No procede revisión periódica de precios en este supuesto de ensayo.",
 "guarantees.definitiveGuaranteeRegime":"No se exige garantía definitiva conforme a la modalidad abreviada del art. 159.6.f LCSP.","guarantees.warrantyPeriodMonths":0,"guarantees.warrantyPeriodRegime":"No se establece plazo de garantía específico, por la recepción y conformidad de cada prestación.",
 "execution.invoiceSubmissionRegime":"Factura mensual electrónica con referencia al expediente ficticio.","service.invoiceDir3":[{name:"Oficina contable ficticia",code:"A00000001"},{name:"Órgano gestor ficticio",code:"A00000002"},{name:"Unidad tramitadora ficticia",code:"A00000003"}],
 "service.tenderOptions":[{mesa:"YES",reserve4:"NO",reserve48:"NO",variants:"NO"}],
 "service.tieBreakMode":"STATUTORY_ART147_2","criteria.tieBreakCriteria":"Reglas de desempate del art. 147.2 LCSP, aplicadas al finalizar el plazo de ofertas.",
 "service.executionConsequences":[{obligation:condition.text,verification:condition.verification,kind:"PENALTY",detail:"1 % del precio sin IVA por omisión acreditada del informe mensual tras requerimiento y audiencia, dentro de los límites del artículo 192."}],
 "criteria.economicSolvency":"Exención de acreditación de solvencia económica en abierto simplificado abreviado.","criteria.technicalSolvency":"Exención de acreditación de solvencia técnica en abierto simplificado abreviado."
 };
 for(const [key,value] of Object.entries(extra))add(key,value);
 const choices:Record<string,{choice:string;detail?:string}>={...answers,nuts:{choice:"ES618"},sectoralRegime:{choice:"NO"},performancePrice:{choice:"NO"},partialDeadlines:{choice:"NO"},bindingClarifications:{choice:"YES"},nonAwardCompensation:{choice:"LEGAL"},withdrawalCompensation:{choice:"LEGAL"},representationReview:{choice:"GENERAL"},article129:{choice:"NO"},subInfringement:{choice:"NO"},subDirectPay:{choice:"NO"},subPaymentCheck:{choice:"NO"},protectedExecution:{choice:"NO"},delayPenalties:{choice:"NO"},defectPenalties:{choice:"NO"},euConflictPenalty:{choice:"DEFINED",detail:"2\nIncumplimiento acreditado por informe motivado y registros de comunicación; proporcional al riesgo de interferencia con la correcta ejecución, previa audiencia."},partialPenalties:{choice:"NO"},socialPenalties:{choice:"NO"},equalPayPenalties:{choice:"DEFINED",detail:"1\n3\nEnsayo: una omisión documental puntual subsanable se distingue de una infracción grave o reiterada acreditada; los importes se gradúan según su impacto en la ejecución.\nEl responsable comprobará información agregada y declaraciones pertinentes al inicio y tras incidencias, solicitando subsanación documentada si procede."},advancePayments:{choice:"NO"},workPlan:{choice:"NO"},confidentialInformation:{choice:"YES",detail:"Documentación de solicitudes de adaptación y comunicaciones protegidas, acceso por instrucciones y confidencialidad conforme al RGPD."},confidentialTerm:{choice:"STATUTORY"},insurance:{choice:"NO"},ipRights:{choice:"NOT_APPLICABLE"},suspensionDamages:{choice:"NO"}};
 const state=serviceAnnexState(f);
 for(const block of new Set(state.questions.map(q=>q.block))){
  const qs=state.questions.filter(q=>q.block===block&&!q.fromD19);
  for(const q of qs)expect(choices[q.key],q.key).toBeDefined();
  if(qs.length){const v=buildServiceAnnexEvidence(f,block,Object.fromEntries(qs.map(q=>[q.key,choices[q.key]])),"simulación");f[v.key]=v;}
 }
 expect(serviceAnnexState(f).pending).toEqual([]);
 expect(()=>buildServiceAnnexEvidence(f,"lb117",{euConflictPenalty:{choice:"DEFINED",detail:"11\nCuantía simulada desproporcionada, no debe aceptarse."}},"simulación")).toThrow(/no superior a 10/);
 const pack=generateServiceAsaDraft({caseId:"EXP-AZAHAR-UE-SIM-2026",updatedAt:"2026-12-23T00:00:00Z",fields:f},readFileSync(process.env.CONTRATA_SERVICE_ASA_EU_ODT!));
 expect(pack.manifest.productionReady).toBe(false);expect(pack.manifest.pending.join(" ")).not.toContain("complete la decisión en su paso de origen");
 const entries=readOdtZip(pack.bytes);for(const d of pack.manifest.documents){const b=entries.find(x=>x.name===d.name)!.bytes;expect(createHash("sha256").update(b).digest("hex")).toBe(d.sha256);const text=Buffer.from(readOdtZip(b).find(x=>x.name==="content.xml")!.bytes).toString();expect(text).toContain("SIM-UE-AZAHAR");expect(text).toContain("SIM-9");}
 const out=process.env.CONTRATA_SERVICE_ASA_OUT;if(out){mkdirSync(out,{recursive:true});writeFileSync(join(out,"AZAHAR_UE_DATOS_DIFERENCIADOS_NO_PUBLICABLE.zip"),pack.bytes);writeFileSync(join(out,"AZAHAR_UE_PENDIENTES.json"),JSON.stringify(pack.manifest.pending,null,2));}
},60000);
