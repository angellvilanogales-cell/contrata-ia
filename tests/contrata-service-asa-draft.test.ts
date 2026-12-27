import { auditDocumentHyphenation } from "../src/application/intake/lb105/DocumentTypography";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it, vi } from "vitest";
import { readOdtZip } from "../src/application/intake/lb23/OdtPackageCodec";
import { canonicalMemoryPptStructure, auditCanonicalMemoryPptHeadings } from "../src/domain/documentModel/CanonicalMemoryPptStructure";
import { generateServiceAsaDraft } from "../src/application/intake/lb96/ServiceAsaDraftPackage";
import { parseServicePriceComponents } from "../src/application/intake/lb96/ServiceAsaDraftEconomics";
import {evaluateDataProtectionSecurity,type DataProtectionSecurityInput} from "../src/application/intake/lb119/DataProtectionSecurityEngine";
import type {SpecialDataFacts} from "../src/application/intake/lb119/SpecialCategoryDataRegime";
import type { UniversalEvidenceRecord } from "../src/application/intake/lb52/UniversalEvidenceWorkspace";

const asset=process.env.CONTRATA_SERVICE_ASA_ODT;
const sha=(bytes:Uint8Array)=>createHash("sha256").update(bytes).digest("hex");
const out=process.env.CONTRATA_SERVICE_ASA_OUT;

const common={
  contractType:"SERVICE",procedure:"ABIERTO_SIMPLIFICADO_ABREVIADO","economic.fundingSource":"AUTOFINANCED",
  "lots.divisionIntoLots":false,"administrative.contractingAuthority":"Unidad de Contratación de Ensayo",
  "service.insufficiencyOfOwnMeansJustification":"La unidad promotora no dispone de medios personales ni de equipos asignados a estas actuaciones.",
  "execution.receiptAndAcceptanceRegime":"La persona responsable comprobará el parte y las evidencias del trabajo antes de dar conformidad.",
  durationMonths:12,extensionMonths:0,
};
const testCondition={text:"Separar y entregar los residuos vinculados a la prestación a los canales autorizados.",verification:"Parte trimestral con tipos, cantidades y documentos de entrega cuando proceda."};
const quality=[{name:"Reducción del plazo de intervención urgente",points:15,method:"15 puntos si se reduce de 4 a 2 horas; 0 puntos si no se ofrece esta reducción.",proof:"Compromiso expreso en la oferta, comprobado con el registro de avisos.",link:"Reduce el tiempo de indisponibilidad de los equipos."}];
const HVAC_REVIEW={
  budget:{directCents:1_620_000,indirectCents:200_000,otherCents:100_000,processing:"Ordinaria",
    annualities:[{year:2027,grossCents:2_323_200,budgetCode:"PARTIDA SIMULADA 227"}],
    labour:"Cálculo simulado: personal técnico de climatización, 400 horas × 24 euros de coste empresarial = 9.600 euros; apoyo, 100 horas × 18 euros = 1.800 euros. Los 4.800 euros restantes de coste directo corresponden a desplazamientos y consumibles del ensayo. Los mismos costes por perfil son independientes del sexo; para un expediente real deben acreditarse con el convenio y desglose aplicables.",
    pricingEvidence:"Ensayo sin validez administrativa: 12 mensualidades preventivas de 1.200 euros y 100 horas correctivas estimadas a 48 euros."},
  award:{pricePoints:85,quality,abnormal:"En el ensayo, si concurren tres o más ofertas, presunción cuando el importe sea inferior en más de un 20 % a la media de ofertas válidas y se ofrezca la reducción de plazo. En otro caso se usa el umbral simulado del 25 % respecto del importe máximo de comparación. Se examina la oferta en su conjunto; se pide justificación antes de resolver."},
  condition:testCondition,
  technical:{inventory:"Inventario inicial simulado: dos equipos tipo bomba de calor de 12 kW, tres unidades interiores y dos cuadros de control; acceso en horario lectivo coordinado.",
    tasks:[{scope:"Limpieza de filtros y comprobación de cuadros.",frequency:"Mensual.",deadline:"En la primera semana de cada mes.",proof:"Parte por equipo con lectura y fotografía.",method:"Identificar el equipo por referencia de inventario; inspeccionar el estado de los filtros, realizar su limpieza y comprobar los cuadros de control. Registrar el estado previo y posterior y las anomalías observadas. Si se detecta una avería, identificarla separadamente en el registro correctivo.",means:"Útiles adecuados al filtro y equipo de comprobación de cuadros; medios compatibles con los equipos inventariados.",acceptance:"Cada equipo inventariado dispone de parte completo con identificación, operaciones practicadas, lectura y fotografía; las anomalías se registran sin dar por comprobado un equipo no revisado."},
      {scope:"Diagnóstico correctivo urgente.",frequency:"Tras aviso de parada completa.",deadline:"Intervención en un máximo de 4 horas.",proof:"Registro de hora de entrada, atención y cierre.",method:"Identificar el equipo afectado, registrar el aviso y efectuar el diagnóstico en la sede. Documentar la anomalía, actuación realizada y resultado de la comprobación de funcionamiento. Diferenciar el tiempo de inicio del tiempo necesario para resolver la incidencia.",means:"Equipos de diagnóstico compatibles con las instalaciones y herramientas necesarias para la intervención descrita.",acceptance:"El registro debe permitir determinar la hora de aviso y la de inicio de la intervención; el cierre incluye resultado de prueba o identificación de la incidencia no resuelta."}]},
  modification:{reductionPercent:10,extensionCents:0,needsBasedComponents:["Mantenimiento correctivo"],increase:{component:"Mantenimiento correctivo",extraUnits:10,cause:"Incidencias adicionales acreditadas mediante partes e informe de la persona responsable tras una desviación de la frecuencia de averías.",procedure:"Informe, crédito, audiencia y aprobación por el órgano competente antes de ordenar las horas adicionales."}},
  subrogation:{required:false,reason:"En la simulación no consta norma, convenio o acuerdo aplicable que imponga la subrogación.",staff:[]},
};
const CLEAN_REVIEW={
  budget:{...HVAC_REVIEW.budget,directCents:1_620_000,indirectCents:130_000,otherCents:50_000,annualities:[{year:2027,grossCents:2_178_000,budgetCode:"PARTIDA SIMULADA 227"}],pricingEvidence:"Ensayo: 12 mensualidades de 1.500 euros; contrastar con estudio de mercado.",labour:"Presupuesto ficticio: personal de limpieza, 800 horas × 18 euros de coste empresarial = 14.400 euros; 1.800 euros de suministros y útiles completan el coste directo. Los costes por perfil no distinguen por sexo; el dato real exige evidencia de convenio y el desglose que corresponda."},
  award:{pricePoints:90,quality:[{name:"Reducción del plazo de subsanación",points:10,method:"10 puntos por compromiso de 12 horas; 0 puntos si se mantiene el máximo de 24 horas.",proof:"Compromiso en la oferta y registro de incidencias.",link:"Reduce el tiempo sin disponibilidad de aseos o zonas comunes."}],abnormal:HVAC_REVIEW.award.abnormal.replace("reducción de plazo","reducción de plazo de subsanación")},
  condition:testCondition,
  technical:{inventory:"Superficies simuladas: 450 m² de oficinas, 80 m² de zonas comunes y cuatro aseos.",tasks:[{scope:"Oficinas y aseos.",frequency:"Cada día hábil.",deadline:"Antes de las 09:00; incidencias en 24 horas.",proof:"Hoja diaria por zona y muestreo semanal.",method:"Organizar la limpieza por las zonas del inventario. Limpiar diariamente aseos y zonas de trabajo, comprobar consumibles y efectuar la limpieza semanal de cristales interiores. Separar las incidencias de la actividad periódica en el registro de seguimiento.",means:"Útiles y productos de limpieza adecuados a cada superficie del inventario, sin exigir marcas concretas.",acceptance:"La hoja diaria permite identificar las zonas tratadas antes de las 09:00; el muestreo semanal comprueba la ejecución de las frecuencias y las incidencias se registran con su fecha de subsanación."}]},
  modification:{reductionPercent:10,extensionCents:0,needsBasedComponents:[],increase:null},
  subrogation:{required:true,reason:"Supuesto simulado de obligación por cláusula de subrogación del convenio aplicable.",source:"Relación ficticia facilitada por el empleador del ensayo.",informationPenalty:"Cláusula de simulación: la omisión de la información laboral requerida se sancionará con un 1 % del precio del contrato sin IVA, previa audiencia.",staff:[{code:"SIM-01",agreement:"Convenio simulado de limpieza",category:"Personal de limpieza",contract:"Indefinido",hours:"12 horas semanales",seniority:"2022-04-01",expiry:"No procede",annualGrossCents:720_000,monthlyContributionCents:62_000,terms:"No constan pactos adicionales en el ensayo."}]},
};
const HVAC={
  ...common,"service.asaReviewDecisions":HVAC_REVIEW,object:"Mantenimiento preventivo y correctivo de la climatización de la sede formativa Encinar",cpvMain:"50730000-1",
  need:"Mantener operativos los equipos de climatización de la única sede formativa, con atención documentada de averías.",
  "lots.noDivisionJustification":"El inventario, las intervenciones y el registro de averías se refieren a los mismos equipos de una sola sede. La separación dificultaría atribuir responsabilidades cuando una incidencia se detecte durante el preventivo.",
  "technical.executionLocations":["Sede formativa Encinar"],
  "technical.technicalRequirements":"En la sede formativa Encinar se revisarán filtros, baterías y elementos de regulación. Diagnóstico de averías, reposición aprobada y prueba de funcionamiento tras cada intervención.",
  "service.performanceControlRegime":"Inventario inicial y control mensual de la SÉDE FORMATIVA  ENCINAR. El parte correctivo identificará equipo, avería, actuación, horas y comprobación final.",
  baseTenderBudgetCents:1_920_000,"economic.initialVatAmountCents":403_200,"economic.initialPblVatIncludedCents":2_323_200,"economic.legalEstimatedValueCents":1_968_000,
  "economic.estimatedValueCalculationMethod":"Base inicial de 19.200,00 € más una previsión simulada de 480,00 € sobre el componente correctivo; sin prórroga. La causa y su encaje quedan pendientes de revisión.",
  "service.priceComponents":[{label:"Mantenimiento preventivo",mode:"FIXED",amountCents:1_440_000,paymentCondition:"Abono mensual tras conformidad de las tareas programadas."},
    {label:"Mantenimiento correctivo",mode:"UNIT",amountCents:480_000,rateCents:4_800,quantity:100,unit:"hora",paymentCondition:"Abono por horas realmente ejecutadas tras conformidad del parte, sin mínimo garantizado."}],
};
const CLEAN={
  ...common,"service.asaReviewDecisions":CLEAN_REVIEW,object:"Limpieza periódica de oficinas y zonas comunes de la sede administrativa Almez",cpvMain:"90911200-8",
  need:"Mantener las dependencias administrativas limpias y en condiciones de uso en días hábiles.",
  "lots.noDivisionJustification":"Oficinas y zonas comunes comparten accesos, equipamiento y un único calendario; dividir la prestación dificultaría el control de frecuencias en la sede.",
  "technical.executionLocations":["Sede administrativa Almez"],
  "technical.technicalRequirements":"Limpieza diaria de aseos y zonas de trabajo, control de consumibles y limpieza semanal de cristales interiores.",
  "service.performanceControlRegime":"Parte diario por zona y comprobación semanal de frecuencias; registrar y subsanar las incidencias.",
  baseTenderBudgetCents:1_800_000,"economic.initialVatAmountCents":378_000,"economic.initialPblVatIncludedCents":2_178_000,"economic.legalEstimatedValueCents":1_800_000,
  "economic.estimatedValueCalculationMethod":"Importe inicial sin IVA; en este supuesto no se incorporan prórrogas, opciones ni modificaciones programadas.",
  "service.priceComponents":[{label:"Limpieza programada",mode:"FIXED",amountCents:1_800_000,paymentCondition:"Abono mensual previa revisión de las frecuencias y conformidad de la factura."}],
};

const d19:DataProtectionSecurityInput={dataScenario:"PROCESSOR",scenarioJustification:"Ensayo: gestión de los partes de incidencia nominales por instrucciones de la entidad responsable",processingPurpose:"Gestión de incidencias técnicas",personalDataCategories:"Identificación y contacto; Referencia del parte",dataSubjectCategories:"Personal de la sede; Personal técnico",processingOperations:"Recogida (captura de datos); Registro (grabación); Consulta; Supresión; Otros: notificación de incidencias a responsable",specialCategoryOrCriminalData:false,processorAgreementIncluded:true,confidentialityRegime:"Deber de secreto y acceso limitado a personal autorizado",returnOrDeletionRegime:"Devolución al responsable y borrado certificado",serversOrAssociatedServices:true,serverLocationRegime:"Requisitos de ubicación declarados antes de formalizar; acceso desde el EEE",subprocessorsForeseen:false,subprocessorRegime:"",internationalTransfers:false,internationalTransferRegime:"",systemsSupportPublicService:true,ensApplicable:true,ensCategory:"MEDIUM",ensConformityEvidence:"Certificación categoría media a acreditar, supuesto de ensayo",securityMeasuresRegime:"Control de accesos nominativos y cifrado de canales",incidentAndContinuityRegime:"Aviso inmediato y cooperación con el responsable",securityContactRegime:"Canal institucional ficticio de seguridad"};
function evidenceD19(f:DataProtectionSecurityInput){const r=evaluateDataProtectionSecurity(f);return {"service.guidedDataScenario":f.dataScenario,"service.guidedDataFacts":f,"service.guidedEnsCategory":f.ensApplicable?f.ensCategory:"NOT_APPLICABLE","dataProtection.processingScenario":r.processingScenario,"dataProtection.personalDataRegime":r.personalDataRegime,"dataProtection.processorAgreementRegime":r.processorAgreementRegime,"dataProtection.serverLocationAndSubprocessingRegime":r.serverLocationAndSubprocessingRegime,"dataProtection.internationalTransferRegime":r.internationalTransferRegime,"security.informationSecurityRegime":r.informationSecurityRegime,"security.ensRegime":r.ensRegime,"security.incidentContinuityRegime":r.incidentContinuityRegime};}
const protectedFacts:SpecialDataFacts={art9Categories:["HEALTH"],art10:false,necessity:"Simulación: tratar solo informes imprescindibles para verificar solicitudes de adaptación",art6Basis:"E",art6Justification:"Misión pública de atención y adaptación en el ensayo",art6LegalReference:"Título habilitante ficticio SIM-6 (no representa norma real)",art9Exception:"G",art9Justification:"Interés público esencial hipotético en la simulación",art9LegalReference:"Título habilitante ficticio SIM-9 (no representa norma real)",article9IdentificationPurpose:false,art10LegalReference:"",art10PublicControl:"",safeguards:"Separación de expedientes, cifrado, acceso nominativo mínimo, trazabilidad y borrado certificado",largeScale:false,highRisk:true,riskEvidence:"Análisis ficticio de alto riesgo SIM-R",eipdStatus:"REQUIRED_BEFORE_PROCESSING",eipdEvidence:"EIPD de ensayo SIM-E a completar antes de cualquier tratamiento",dpoEvidence:"Revisión hipotética del DPD SIM-D",residualHighRisk:false,priorConsultationEvidence:"",internationalTransferSafeguards:""};
function record(values:Record<string,unknown>):UniversalEvidenceRecord {
  const at="2026-12-17T08:00:00.000Z";
  return {caseId:"EXP-SERV-DRAFT-001",updatedAt:at,fields:Object.fromEntries(Object.entries(values).map(([key,value])=>[
    key,{key,value,status:"HUMAN_VALIDATED",humanValidated:true,humanValidationRequired:true,humanValidation:{by:"simulado",at},sources:[{kind:"USER_INPUT",sourceId:"SIMULACION"}]},
  ]))};
}
function content(bytes:Uint8Array) {
  return Buffer.from(readOdtZip(bytes).find(e=>e.name==="content.xml")!.bytes).toString("utf8")
    .replace(/<text:(?:s|tab)\b[^>]*\/>/g," ").replace(/<\/text:[ph]>/g,"\n").replace(/<[^>]+>/g,"").replace(/[ \t]+/g," ");
}
function inspect(pack:Uint8Array) {
  const files=readOdtZip(pack);
  const manifest=JSON.parse(Buffer.from(files.find(x=>x.name==="manifest.json")!.bytes).toString("utf8"));
  const xmls=Object.fromEntries(files.filter(x=>x.name.endsWith(".odt")).map(x=>[x.name,content(x.bytes)]));
  for (const document of [...manifest.documents,...manifest.supplements]) expect(sha(files.find(x=>x.name===document.name)!.bytes)).toBe(document.sha256);
  expect(Object.keys(xmls)).toHaveLength(3);
  expect(Object.values(xmls).every(doc=>doc.includes("BORRADOR DE REVISIÓN · NO PUBLICABLE"))).toBe(true);
  expect(manifest).toMatchObject({draftOnly:true,productionReady:false});
  return {pcap:xmls["PCAP_BORRADOR.odt"]!,memory:xmls["MEMORIA_BORRADOR.odt"]!,ppt:xmls["PPT_BORRADOR.odt"]!};
}

it("valida las prestaciones de precio y nunca rellena una tarifa estimada incompatible",()=>{
  expect(parseServicePriceComponents(HVAC["service.priceComponents"])).toHaveLength(2);
  expect(()=>parseServicePriceComponents([HVAC["service.priceComponents"][1],HVAC["service.priceComponents"][1]])).toThrow(/repetirse/);
  expect(()=>parseServicePriceComponents([{...HVAC["service.priceComponents"][1],rateCents:4900}])).toThrow(/no coincide/);
  expect(()=>generateServiceAsaDraft(record(HVAC),Buffer.from("ODT manipulado"))).toThrow(/versión oficial/);
});

it.skipIf(!asset)("genera dos ternas físicas y separa pago, oferta, sede y presupuesto",()=>{
  const base=readFileSync(asset!);
  for(const [key,fixture] of [["climatizacion",HVAC],["limpieza",CLEAN]] as const) {
    const r=record(fixture), pack=generateServiceAsaDraft(r,base);
    expect(generateServiceAsaDraft(r,base).sha256).toBe(pack.sha256);
    const docs=inspect(pack.bytes);
    for(const doc of readOdtZip(pack.bytes).filter(e=>e.name.endsWith(".odt"))){
      expect(auditDocumentHyphenation(doc.bytes)).toEqual([]);
      const entries=readOdtZip(doc.bytes);
      const xml=entries.filter(e=>e.name==="styles.xml"||e.name==="content.xml").map(e=>Buffer.from(e.bytes).toString("utf8")).join("\n");
      const styleName=doc.name==="PCAP_BORRADOR.odt"?"Text_20_body":"Body";
      const body=xml.match(new RegExp(`<style:style\\b(?=[^>]*style:name="${styleName}")[^>]*>[\\s\\S]*?<\\/style:style>`))?.[0]??"";
      expect(body).toContain('fo:font-size="10.5pt"');
      expect(body).toContain('fo:text-align="justify"');
      expect(body).toContain('fo:hyphenate="false"');
    }
    const site=fixture["technical.executionLocations"][0]!;
    expect(Object.values(docs).every(text=>text.includes(site))).toBe(true);
    expect(Object.values(docs).some(t=>/CIO Mijas|Ayamonte|Rocío|Cádiz|Sede formativa Mirador/.test(t))).toBe(false);
    const offer=docs.pcap.slice(docs.pcap.lastIndexOf("\nANEXO V\n"),docs.pcap.lastIndexOf("\nANEXO VI\n"));
    expect(offer).toContain("Importe total ofertado sin IVA (letra y cifra): _____________________");
    expect(offer).not.toContain("cuyas obras son objeto de licitación");
    if(key==="climatizacion") {
      expect(docs.pcap).toContain("23.232,00");
      expect(docs.memory).toContain("19.680,00");
      expect(docs.pcap).toContain("Abono mensual tras conformidad de las tareas programadas.");
      expect(docs.pcap).toContain("Abono por horas realmente ejecutadas");
      expect(offer).toContain("Precio unitario ofertado sin IVA (letra y cifra, por hora): _____________________");
      expect(docs.ppt).not.toMatch(/48,00|23.232|ofertad[oa]/u);
      expect(docs.pcap).toContain("10 unidades adicionales");
      expect(docs.pcap).toContain("Prestaciones incluidas: «Mantenimiento correctivo». No se aplica al resto");
      expect(docs.memory).toContain("Prestaciones incluidas: «Mantenimiento correctivo»");
      expect(docs.pcap).toContain("Precio: 85 puntos");
      expect(offer).toContain("Importe de comparación sin IVA");
      expect(offer).toContain("IVA separado");
      expect(offer).not.toContain("asciende a de");
      expect(docs.ppt).toContain("dos equipos tipo bomba de calor");
      expect(docs.memory).toContain("Costes directos");
      expect(docs.memory).toContain("480,00");
      expect(docs.pcap).toContain("Subrogación: No.");
    } else {
      expect(docs.pcap).toContain("21.780,00");
      expect(offer).not.toContain("Precio unitario ofertado");
      expect(docs.pcap).toContain("Subrogación: Sí.");
      expect(docs.pcap).toContain("la omisión de la información laboral requerida se sancionará");
      expect(docs.pcap).toContain("SIM-01 · Pactos");
      expect(docs.memory).not.toContain("SIM-01");
      expect(docs.ppt).not.toContain("SIM-01");
    }
    if(out) {
      mkdirSync(out,{recursive:true});
      writeFileSync(join(out,`${key.toUpperCase()}_BORRADOR_NO_PUBLICABLE.zip`),pack.bytes);
    }
  }
  expect(()=>generateServiceAsaDraft(record({...HVAC,"economic.initialPblVatIncludedCents":2_300_000}),base)).toThrow(/no concilian/);
  expect(()=>generateServiceAsaDraft(record({...HVAC,"lots.divisionIntoLots":true}),base)).toThrow(/sin división/);
  for(const scope of [undefined,[],["Mantenimiento preventivo"]]){
    expect(()=>generateServiceAsaDraft(record({...HVAC,"service.asaReviewDecisions":{...HVAC_REVIEW,modification:{...HVAC_REVIEW.modification,needsBasedComponents:scope}}}),base)).toThrow(/DA 33/);
  }
  expect(()=>generateServiceAsaDraft(record({...HVAC,"service.asaReviewDecisions":{...HVAC_REVIEW,modification:{...HVAC_REVIEW.modification,increase:null}}}),base)).toThrow(/DA 33.*modificación prevista/);
  const withoutPenalty=generateServiceAsaDraft(record({...CLEAN,"service.asaReviewDecisions":{...CLEAN_REVIEW,subrogation:{...CLEAN_REVIEW.subrogation,informationPenalty:undefined}}}),base);
  expect(withoutPenalty.manifest.pending.join(" ")).toContain("deber de información de subrogación");

  expect(()=>generateServiceAsaDraft(record({...HVAC,"economic.legalEstimatedValueCents":1_920_000}),base)).toThrow(/valor estimado/);
  expect(()=>generateServiceAsaDraft(record({...HVAC,"service.asaReviewDecisions":{...HVAC_REVIEW,award:{...HVAC_REVIEW.award,pricePoints:80}}}),base)).toThrow(/100 puntos/);
  expect(()=>generateServiceAsaDraft(record({...HVAC,"service.asaReviewDecisions":{...HVAC_REVIEW,budget:{...HVAC_REVIEW.budget,annualities:[{year:2027,grossCents:1,budgetCode:"ENSAYO"}]}}}),base)).toThrow(/anualidades/);
  expect(()=>generateServiceAsaDraft(record({...CLEAN,"service.asaReviewDecisions":{...CLEAN_REVIEW,subrogation:{...CLEAN_REVIEW.subrogation,staff:[]}}}),base)).toThrow(/Anexo XIV/);
  expect(()=>generateServiceAsaDraft(record({...HVAC,"service.asaReviewDecisions":{...HVAC_REVIEW,technical:{...HVAC_REVIEW.technical,inventory:""}}}),base)).toThrow(/inventario/);
});

it.skipIf(!asset)("sirve solo el borrador experimental y rehúsa una huella anterior al cambio de sede",async()=>{
  const dir=mkdtempSync(join(tmpdir(),"service-asa-draft-"));
  vi.stubEnv("CONTRATA_IA_AUTH_REQUIRED","0");
  vi.stubEnv("CONTRATA_IA_DATA_DIR",dir);
  vi.stubEnv("CONTRATA_IA_SERVICE_ASA_DRAFT","1");
  const {createLB103AuthoritativeServer}=await import("../src/interfaces/lb103/LB103AuthoritativeServer");
  const server=createLB103AuthoritativeServer(undefined,async()=>readFileSync(asset!));
  try {
    await new Promise<void>((ok,fail)=>{server.once("error",fail);server.listen(0,"127.0.0.1",()=>ok());});
    const origin="http://127.0.0.1:"+(server.address() as AddressInfo).port;
    const call=(path:string,method="GET",data?:unknown)=>fetch(origin+path,{method,headers:{"content-type":"application/json"},body:data===undefined?undefined:JSON.stringify(data)});
    const created=await (await call("/api/adaptive/cases","POST",{})).json();
    const prefix="/api/adaptive/cases/"+created.caseId;
    async function validate(fieldPath:string,value:unknown) {
      const put=await call(prefix+"/universal-evidence","PUT",{fieldPath,value,sourceId:"PRUEBA_SIN_VALOR_ADMINISTRATIVO"});
      expect(put.ok,put.ok?fieldPath:fieldPath+" "+await put.text()).toBe(true);
      expect((await call(prefix+"/universal-evidence/validate","POST",{fieldPath})).ok,fieldPath).toBe(true);
    }
    for (const [k,v] of Object.entries(HVAC)) if(k!=="service.asaReviewDecisions")await validate(k,v);
    const missingCheck=await (await call(prefix+"/lb103-preflight")).json();
    const missing=await call(prefix+"/service-asa-draft","POST",{snapshotSha256:missingCheck.snapshot.sha256});
    expect(missing.status).toBe(409);
    expect((await missing.json()).error).toMatch(/asaReviewDecisions/);
    await validate("service.asaReviewDecisions",HVAC_REVIEW);
    const before=await (await call(prefix+"/lb103-preflight")).json();
    expect(before.generationReady).toBe(false);
    const request=(snapshotSha256:string)=>call(prefix+"/service-asa-draft","POST",{snapshotSha256});
    const previous=await request(before.snapshot.sha256);
    expect(previous.status,previous.ok?undefined:await previous.clone().text()).toBe(200);
    await validate("technical.executionLocations",["Sede formativa Madroño"]);
    const after=await (await call(prefix+"/lb103-preflight")).json();
    expect((await request(before.snapshot.sha256)).status).toBe(409);
    const inconsistent=await request(after.snapshot.sha256);
    expect(inconsistent.status).toBe(409);
    expect((await inconsistent.json()).error).toMatch(/Objeto.*Prescripciones técnicas.*Seguimiento/u);
    await validate("object",HVAC.object.replace("Encinar","Madroño"));
    const partial=await (await call(prefix+"/lb103-preflight")).json();
    expect((await request(partial.snapshot.sha256)).status).toBe(409);
    for(const k of ["technical.technicalRequirements","service.performanceControlRegime"] as const) {
      await validate(k,HVAC[k].replace(/encinar/ig,"Madroño").replace("SÉDE FORMATIVA  ","sede formativa "));
    }
    await validate("technical.executionLocations",["Sede formativa Madroño"]);
    const refreshed=await (await call(prefix+"/lb103-preflight")).json();
    const good=await request(refreshed.snapshot.sha256);
    expect(good.status,good.ok?undefined:await good.clone().text()).toBe(200);
    expect(good.headers.get("x-contrata-ia-draft-only")).toBe("true");
    const updatedZip=Buffer.from(await good.arrayBuffer());
    const docs=inspect(updatedZip);
    expect(Object.values(docs).every(d=>d.includes("Madroño")&&!/encinar/iu.test(d))).toBe(true);
    if(out) {
      mkdirSync(out,{recursive:true});
      writeFileSync(join(out,"CLIMATIZACION_SEDE_CORREGIDA_NO_PUBLICABLE.zip"),updatedZip);
    }
    // The final endpoint can check its own documented selection without network.
    vi.stubEnv("CONTRATA_IA_PERSISTENCE_URL","https://fixture.invalid");
    vi.stubEnv("CONTRATA_IA_PERSISTENCE_TOKEN","token-falso-de-prueba");
    const seals={snapshotSha256:refreshed.snapshot.sha256,documentarySelectionSha256:refreshed.documentarySelection.sha256};
    for(const action of ["lb120-preview","lb120-review-package","lb120-consent","lb103-generate"]){
      expect((await call(prefix+"/"+action,"POST",seals)).status,action).toBe(409);
    }
    await validate("service.asaReviewDecisions",{...HVAC_REVIEW,award:{...HVAC_REVIEW.award,pricePoints:80,quality:[{...quality[0],points:20}]}});
    const revised=await (await call(prefix+"/lb103-preflight")).json();
    expect(revised.snapshot.sha256).not.toBe(refreshed.snapshot.sha256);
    expect((await request(refreshed.snapshot.sha256)).status).toBe(409);
    const revisedDraft=await request(revised.snapshot.sha256);
    expect(revisedDraft.status).toBe(200);
    expect(inspect(Buffer.from(await revisedDraft.arrayBuffer())).pcap).toContain("Precio: 80 puntos");
    vi.stubEnv("CONTRATA_IA_SERVICE_ASA_DRAFT","0");
    expect((await request(refreshed.snapshot.sha256)).status).not.toBe(200);
  } finally {
    await new Promise<void>(ok=>server.close(()=>ok()));
    rmSync(dir,{recursive:true,force:true});
    vi.unstubAllEnvs();
  }
},60000);

it.skipIf(!asset)("revisa redacción y separación documental en dos expedientes nuevos",()=>{
  const base=readFileSync(asset!);
  const title="Limpieza de depósitos y salas de consulta del Archivo Azahar";
  const object="Limpieza programada de depósitos, salas de consulta y aseos del Archivo Azahar. Incluye la limpieza de cristales interiores fuera del horario de atención y la verificación de consumibles.";
  const cases=[
    ["Archivo_Azahar",{
      ...CLEAN,object,"service.documentTitle":title,"technical.executionLocality":"Carmona","service.paymentType":"Pagos parciales",
      "technical.executionLocations":["Archivo Azahar"],
      need:"Mantener en condiciones de uso y limpieza las salas abiertas a consulta y reducir polvo en los depósitos de documentación.",
      "technical.technicalRequirements":"Se limpiarán los depósitos sin desplazar las cajas ni aplicar líquidos sobre el material documental.\nLas salas de consulta se limpiarán antes de la apertura.",
      "service.asaReviewDecisions":{...CLEAN_REVIEW,budget:{...CLEAN_REVIEW.budget,
        annualities:[{year:2027,grossCents:1_089_000,budgetCode:"SIMULACIÓN AZ-227"},{year:2028,grossCents:1_089_000,budgetCode:"SIMULACIÓN AZ-227"}]},
        technical:{inventory:"Archivo Azahar: 280 m² de depósitos, 160 m² de salas de consulta y dos aseos.",
          tasks:[{scope:"Limpieza de depósitos",frequency:"Dos veces por semana",deadline:"Antes de las 08:30",proof:"Registro por sala y verificación semanal"},
            {scope:"Limpieza de salas de consulta y aseos",frequency:"Cada día hábil",deadline:"Antes de las 09:00",proof:"Lista de control diaria por zona"}]}}
    }],
    ["Centro_Lentisco",{
      ...HVAC,object:"Inspección y comprobación de los equipos de climatización del Centro Lentisco. Se prevé una campaña única de inspecciones por unidad de equipo, finalizada con un informe técnico y la conformidad del receptor.",
      "service.documentTitle":"Inspección de equipos de climatización del Centro Lentisco","technical.executionLocality":"Alcalá de Guadaíra","service.paymentType":"Pago único",
      "technical.executionLocations":["Centro Lentisco"],
      need:"Disponer de un diagnóstico del estado de los equipos antes de programar su conservación.",
      durationMonths:3,
      "technical.technicalRequirements":"Inspeccionar las unidades y registrar el estado de filtros, baterías y elementos de regulación.\nPara cada equipo, documentar la lectura y las anomalías.",
      "service.performanceControlRegime":"El responsable comprobará que el informe identifica cada equipo y sus mediciones.",
      "lots.noDivisionJustification":"Se requiere un informe único y criterios homogéneos de medición para todos los equipos de la misma sede.",
      "economic.legalEstimatedValueCents":1_920_000,
      "service.priceComponents":[{label:"Inspección por equipo",mode:"UNIT",amountCents:1_920_000,rateCents:48_000,quantity:40,unit:"equipo",paymentCondition:"Pago al finalizar la campaña tras la conformidad de las inspecciones efectivamente realizadas y del informe final."}],
      "service.asaReviewDecisions":{...HVAC_REVIEW,budget:{...HVAC_REVIEW.budget,
        pricingEvidence:"Hipótesis de simulación: 40 inspecciones a un precio máximo de 480 euros por equipo; no es una referencia de mercado."},
        award:{pricePoints:85,quality:[{name:"Reducción del plazo de informe",points:15,method:"15 puntos si se entrega en dos días hábiles después de la última visita; 0 en otro caso.",proof:"Compromiso expreso en la oferta.",link:"Adelanta la programación de actuaciones de conservación."}],abnormal:"En el ensayo se presume anormal la oferta que rebaje más del 25 % el precio de comparación y reduzca el plazo del informe. Se requiere justificación antes de resolver."},
        technical:{inventory:"Centro Lentisco: 28 unidades interiores y 12 unidades exteriores, inventariadas con código independiente.",
          tasks:[{scope:"Inspección por equipo",frequency:"Una vez por equipo",deadline:"Dentro del plazo de ejecución de tres meses",proof:"Ficha individual con código y mediciones"},
            {scope:"Informe final",frequency:"Al cerrar la campaña",deadline:"En cinco días hábiles desde la última visita, o el plazo mejorado",proof:"Informe con relación de equipos, resultados y propuesta de conservación"}]},
        modification:{reductionPercent:10,extensionCents:0,needsBasedComponents:[],increase:null}}
    }]
  ] as const;
  for(const [name,fixture] of cases){
    const r={...record(fixture),caseId:name==="Archivo_Azahar"?"EXP-SIM-AZAHAR-2027":"EXP-SIM-LENTISCO-2027"};
    const pack=generateServiceAsaDraft(r,base);
    const {pcap,memory,ppt}=inspect(pack.bytes);
    const xml=(entry:string)=>Buffer.from(readOdtZip(readOdtZip(pack.bytes).find(x=>x.name===entry)!.bytes).find(x=>x.name==="content.xml")!.bytes).toString();
    for(const doc of [pcap,memory,ppt]) expect(doc).toContain(fixture["service.documentTitle"]);
    expect(pcap).toContain("LOCALIDAD: "+fixture["technical.executionLocality"]);
    expect(pcap).not.toContain("LOCALIDAD: "+fixture["technical.executionLocations"][0]);
    expect(pcap).toContain("Objeto del contrato: "+fixture.object);
    expect(pcap).toContain("Justificación de la no división del contrato en lotes: "+fixture["lots.noDivisionJustification"]);
    expect(pcap).not.toContain("LOTE 2. ______");
    expect(pcap).not.toContain("Deberá cumplimentarse una proposición económica por cada lote");
    expect(pcap).toContain("Pago Único /Pagos parciales: "+fixture["service.paymentType"]);
    expect(ppt).not.toContain(fixture.need);
    expect(ppt).not.toContain(fixture["service.insufficiencyOfOwnMeansJustification"]);
    expect(ppt).not.toContain(fixture.object);
    expect(memory).toContain(fixture.need);
    expect(xml("PPT_BORRADOR.odt")).toContain("<text:line-break/>");
    expect(ppt).toContain("Tarea 1. "+fixture["service.asaReviewDecisions"].technical.tasks[0].scope);
    expect(ppt).toContain("Tarea 2. "+fixture["service.asaReviewDecisions"].technical.tasks[1].scope);
    if(name==="Archivo_Azahar"){
      expect(pcap).toMatch(/2027\s+10\.890,00 €\s+SIMULACIÓN AZ-227\s+2028\s+10\.890,00 €/u);
      expect(pcap).toContain("SIM-01 · Pactos");
      expect(memory+ppt).not.toContain("SIM-01");
    }else{
      const offer=pcap.slice(pcap.lastIndexOf("\nANEXO V\n"),pcap.lastIndexOf("\nANEXO VI\n"));
      expect(offer).toContain("por equipo): _____________________ €.");
      expect(offer).not.toContain("Importe total ofertado sin IVA (letra y cifra)");
      expect(pcap).toContain("periodicidad: No procede.");
    }
    const withoutTitle=record({...fixture,"service.documentTitle":""});
    expect(()=>generateServiceAsaDraft(withoutTitle,base)).toThrow(/título breve/);
    const missing=inspect(generateServiceAsaDraft(record({...fixture,"technical.executionLocality":"","service.paymentType":""}),base).bytes);
    expect(missing.pcap).toContain("Pendiente: confirmar la localidad");
    expect(missing.pcap).toContain("Pendiente: confirmar si el contrato prevé un pago único");
    if(out){
      mkdirSync(out,{recursive:true});
      writeFileSync(join(out,`${name}_NO_PUBLICABLE.zip`),pack.bytes);
    }
  }
});

it.skipIf(!asset)("usa datos validados de tramitación, habilitación y subcontratación, no opciones heredadas del modelo",()=>{
  const base=readFileSync(asset!);
  const input={...HVAC,"processing.processingType":"URGENTE","service.urgencyResolutionDate":"2027-01-19",
    "service.professionalAuthorizationRequired":true,"service.professionalAuthorizationText":"Habilitación A confirmada y motivada en Aptitud (simulación).",
    "service.criticalTasksRequired":true,"service.subcontractingOfferDisclosureRequired":false,
    "execution.subcontractingRegime":"Régimen general revisado.",
    "execution.subcontractingCriticalTasks":"La comprobación final es de ejecución directa.",
    "execution.subcontractingPriorOfferDisclosure":"No se exige detallar la parte subcontratada en la oferta.",
    "execution.subcontractingCommunicationRegime":"Notifíquese por escrito antes de iniciar la ejecución.",
    "execution.subcontractingPaymentControlRegime":"No concurre el control obligatorio; se conserva la facultad de comprobación."};
  const r=record(input), first=generateServiceAsaDraft(r,base);
  const {pcap,memory}=inspect(first.bytes);
  expect(pcap).toContain("Urgente. Fecha de la resolución: 19/01/2027.");
  expect(pcap).not.toContain("Urgente, según Resolución de fecha: ______");
  expect(pcap).toContain("Se exige habilitación empresarial o profesional: Sí");
  expect(pcap).toContain(input["service.professionalAuthorizationText"]);
  expect(memory).toContain(input["service.professionalAuthorizationText"]);
  for(const key of ["execution.subcontractingRegime","execution.subcontractingCriticalTasks","execution.subcontractingPriorOfferDisclosure","execution.subcontractingCommunicationRegime","execution.subcontractingPaymentControlRegime"] as const)expect(pcap).toContain(input[key]);
  expect(pcap).toContain("parte del contrato que tenga previsto subcontratar: No");
  const incomplete=generateServiceAsaDraft(record({...input,"service.urgencyResolutionDate":"2027-02-31",
    "service.professionalAuthorizationRequired":false,"service.professionalAuthorizationText":"No se exige habilitación específica (simulación)."}),base);
  expect(incomplete.manifest.pending.join(" ")).toContain("falta la fecha de la resolución de urgencia");
  expect(inspect(incomplete.bytes).pcap).toContain("Se exige habilitación empresarial o profesional: No");
  expect(incomplete.sha256).not.toBe(first.sha256);
  const noValidation=record(input);
  noValidation.fields["service.professionalAuthorizationRequired"]={...noValidation.fields["service.professionalAuthorizationRequired"]!,status:"SOURCE_DECLARED",humanValidated:false};
  const pending=generateServiceAsaDraft(noValidation,base);
  expect(pending.manifest.pending.join(" ")).toContain("confirme la decisión de habilitación");
  expect(inspect(pending.bytes).pcap).not.toContain(input["service.professionalAuthorizationText"]);
});

it.skipIf(!asset)("rellena datos del órgano y conserva formularios del licitador sin inventar aplicabilidad",()=>{
  const base=readFileSync(asset!);
  const c={...CLEAN,"economic.priceRevisionPhysicalProfileSupported":true,"economic.priceRevisionRegime":"No procede la revisión periódica de precios en este ensayo.",
    "guarantees.warrantyPeriodMonths":3,"guarantees.warrantyPeriodRegime":"Garantía confirmada para corregir defectos del servicio en la simulación.",
    "execution.invoiceSubmissionRegime":"Factura en el registro electrónico indicado por el órgano en esta simulación.",
    "service.invoiceDir3":[{name:"Órgano gestor ficticio",code:"X00000001"},{name:"Unidad tramitadora ficticia",code:"X00000002"},{name:"Oficina contable ficticia",code:"X00000003"}],
    "service.guidedDataScenario":"NO_ACCESS","dataProtection.personalDataRegime":"No se prevé acceso a datos personales en esta simulación.",
    "dataProtection.processorAgreementRegime":"No procede un encargo de tratamiento.",
    "service.guidedEnsCategory":"NOT_APPLICABLE","security.ensRegime":"No se requiere conformidad ENS en el escenario validado de simulación."};
  const no=generateServiceAsaDraft(record(c),base), doc=inspect(no.bytes).pcap;
  expect(doc).toContain(c["economic.priceRevisionRegime"]);
  expect(doc).toContain("Plazo de garantía: 3 meses.");
  expect(doc).toContain("Oficina contable ficticia");
  expect(doc).toContain("X00000003");
  expect(doc).not.toContain("A01004456");
  expect(doc).not.toContain("El tratamiento consistirá en: _______");
  expect(doc).not.toContain("conformidad de los mismos con el ENS en categoría");
  expect(doc).toContain("por cuenta de la persona responsable del tratamiento: No");
  expect(doc).toContain("Expediente:");
  expect(doc).not.toMatch(/EXPEDIENTE:\s*_______|TÍTULO:\s*_______/);
  const dru=doc.slice(doc.lastIndexOf("\nANEXO II\n"),doc.lastIndexOf("\nANEXO III\n"));
  expect(dru).toContain("EXP-SERV-DRAFT-001");
  expect(dru).toMatch(/con DNI\s+_{3,}/);
  expect(()=>generateServiceAsaDraft(record({...c,"service.guidedDataScenario":"PROCESSOR","dataProtection.personalDataRegime":"Tratamiento simulado por cuenta de la Administración."}),base)).toThrow(/revise D19/);
  const unknown=generateServiceAsaDraft(record(CLEAN),base);
  expect(unknown.manifest.pending.join(" ")).toContain("confirme el escenario de protección de datos");
  expect(inspect(unknown.bytes).pcap).not.toContain("A01004456");
});

it.skipIf(!asset)("traslada mesa, reservas, variantes, desempate y consecuencias sin falsas decisiones",()=>{
  const base=readFileSync(asset!);
  const choices={mesa:"NO",reserve4:"CEE",reserve48:"NO",reserve48Detail:"",variants:"YES",variantDetail:"Se admite en la simulación un sistema equivalente de registro, sin cambiar prestaciones, periodicidad ni presupuesto."};
  const consequences=[{obligation:"Entregar los residuos de la instalación a gestor autorizado.",verification:"Parte trimestral y justificante de entrega.",kind:"PENALTY",detail:"En el ensayo, 1 % del precio sin IVA por omitir la entrega acreditada, previa audiencia."}];
  const fixture={...HVAC,"service.tenderOptions":[choices],"service.tieBreakMode":"STATUTORY_ART147_2",
    "criteria.tieBreakCriteria":"Se aplica la regla supletoria validada.","service.executionConsequences":consequences};
  const pack=generateServiceAsaDraft(record(fixture),base), doc=inspect(pack.bytes).pcap;
  expect(doc).toContain("Constitución de mesa de contratación: No");
  expect(doc).toContain("Reservado a Centros Especiales de Empleo de iniciativa social");
  expect(doc).toContain("Ámbito: totalidad del contrato (sin lotes).");
  expect(doc).not.toContain("Uno o varios lotes. En este caso, indicar lotes reservados");
  expect(doc).toContain(choices.variantDetail);
  expect(doc).toContain("Si persiste el empate tras las preferencias anteriores");
  expect(doc).toContain(consequences[0]!.detail);
  const declined=inspect(generateServiceAsaDraft(record({...fixture,"service.tenderOptions":[{...choices,mesa:"YES",reserve4:"NO",variants:"NO"}]}),base).bytes).pcap;
  expect(declined).toContain("Constitución de mesa de contratación: Sí");
  expect(declined).not.toContain(choices.variantDetail);
  const generic=generateServiceAsaDraft(record({...fixture,"service.executionConsequences":[{...consequences[0]!,detail:"Penalidad proporcional definida en el PCAP."}]}),base);
  expect(generic.manifest.pending.join(" ")).toContain("concrete las consecuencias");
  expect(inspect(generic.bytes).pcap).toContain("pendiente de concretar en Condiciones especiales");
  const priceOnly={...HVAC_REVIEW.award,pricePoints:100,quality:[],singleJustification:"Justificación de ensayo para un caso de precio único."};
  expect(()=>generateServiceAsaDraft(record({...fixture,"service.asaReviewDecisions":{...HVAC_REVIEW,award:priceOnly}}),base)).toThrow(/variantes.*criterio único/);
  expect(()=>generateServiceAsaDraft(record({...fixture,"service.tenderOptions":[{...choices,reserve48:"YES",reserve48Detail:"Ámbito de ensayo."}]}),base)).toThrow(/dos regímenes de reserva/);
});

it.skipIf(!asset)("aplica el perímetro DA 48.ª al borrador oficial sin certificar elegibilidad",()=>{
  const base=readFileSync(asset!);
  const trainingAward={pricePoints:49,quality:[
    {name:"Respuesta a consultas",points:26,method:"26 puntos por compromiso de respuesta en un día hábil; 0 en otro caso.",proof:"Compromiso expreso y registro de tutoría.",link:"Facilita el seguimiento del itinerario."},
    {name:"Disponibilidad de la plataforma",points:25,method:"25 puntos por disponibilidad mensual ofrecida de al menos el 99,8 %; 0 en otro caso.",proof:"Compromiso expreso e informe mensual de disponibilidad.",link:"Reduce las interrupciones del servicio de formación."},
  ],abnormal:"En el ensayo se revisan conjuntamente el precio y los compromisos de calidad conforme a los parámetros que deben validarse para el expediente real."};
  const trainingReview={
    ...HVAC_REVIEW,
    budget:{directCents:1_620_000,indirectCents:130_000,otherCents:50_000,processing:"Ordinaria",
      annualities:[{year:2027,grossCents:2_178_000,budgetCode:"PARTIDA SIMULADA 227"}],
      labour:"Ensayo sin validez administrativa: 450 horas de tutoría, contenidos y soporte a 36 euros por hora de coste directo. Tipos impositivos y costes sujetos a comprobación.",pricingEvidence:"Presupuesto ficticio: seis ediciones tutorizadas a 3.000 euros sin IVA."},
    award:trainingAward,
    condition:{text:"Cada módulo se impartirá con materiales accesibles a las personas participantes.",verification:"Informe de accesibilidad y revisión por muestreo antes del inicio de cada edición."},
    technical:{inventory:"Una plataforma de formación y seis itinerarios de competencias digitales básicas.",tasks:[
      {scope:"Preparación y tutoría de las ediciones",frequency:"Seis ediciones",deadline:"Según calendario aprobado antes del inicio.",proof:"Acta de inicio, registro de tutoría e informe de cada edición."},
    ]},
    modification:{reductionPercent:10,extensionCents:0,needsBasedComponents:[],increase:null},
  };
  const scope={...common,object:"Alfabetización digital tutorizada en línea del programa ficticio Albor",cpvMain:"80420000-4",
    need:"Facilitar el acceso de la población adulta a herramientas y trámites digitales mediante tutorías y prácticas accesibles.",
    "lots.noDivisionJustification":"Las seis ediciones comparten plataforma, itinerario base y equipo de tutoría, con evaluación conjunta.",
    "technical.executionLocations":["Plataforma virtual del programa ficticio Albor"],
    "technical.technicalRequirements":"Seis ediciones de formación básica con ejercicios prácticos, tutoría y materiales accesibles. Cada edición finalizará con evaluación individual.",
    "service.performanceControlRegime":"Informe de participación, seguimiento de consultas y disponibilidad de la plataforma.",
    baseTenderBudgetCents:1_800_000,"economic.initialVatAmountCents":378_000,"economic.initialPblVatIncludedCents":2_178_000,"economic.legalEstimatedValueCents":1_800_000,
    "service.priceComponents":[{label:"Formación en línea tutorizada",mode:"FIXED",amountCents:1_800_000,paymentCondition:"Abono tras la conformidad del servicio y de los informes de las seis ediciones."}],
    "service.tenderOptions":[{mesa:"YES",reserve4:"NO",reserve48:"YES",reserve48Detail:"Ensayo de reserva para toda la prestación formativa del programa Albor, orientada a personas adultas con dificultades de acceso digital. Su encaje material requiere validación.",variants:"NO"}],
    "service.asaReviewDecisions":trainingReview};
  const pack=generateServiceAsaDraft(record(scope),base);
  const parsed=inspect(pack.bytes);
  expect(parsed.pcap).toContain("Reservado, disposición adicional 48.ª LCSP");
  expect(parsed.pcap).toContain("en los tres años precedentes");
  expect(parsed.pcap).toContain("Misión de servicio público");
  expect(pack.manifest.pending.join(" ")).toContain("el régimen de acreditación propuesto");
  expect(parsed.pcap).toContain("Declaración adicional para la reserva");
  expect(parsed.pcap).toContain("Medios de acreditación cuando proceda el requerimiento");
  expect(parsed.pcap).toContain("el órgano de contratación comprobará en sus registros");
  const notice=Buffer.from(readOdtZip(pack.bytes).find(x=>x.name==="TEXTO_PARA_ANUNCIO_NO_PUBLICABLE.txt")!.bytes).toString();
  expect(notice).toContain("disposición adicional cuadragésima octava de la Ley 9/2017");
  expect(notice).toContain("Variantes: no se admiten.");
  expect(notice).not.toContain("Criterios de participación");
  const unrestricted=generateServiceAsaDraft(record({...scope,"service.tenderOptions":[{mesa:"YES",reserve4:"NO",reserve48:"NO",variants:"NO"}]}),base);
  expect(unrestricted.manifest.supplements).toEqual([]);
  expect(inspect(unrestricted.bytes).pcap).not.toContain("Declaración adicional para la reserva");
  expect(pack.manifest.productionReady).toBe(false);
  expect(()=>generateServiceAsaDraft(record({...scope,cpvMain:"50730000-1"}),base)).toThrow(/CPV principal.*no está comprendido/);
  expect(()=>generateServiceAsaDraft(record({...scope,durationMonths:37}),base)).toThrow(/36 meses/);
  expect(()=>generateServiceAsaDraft(record({...scope,"service.asaReviewDecisions":{...trainingReview,award:{...trainingAward,pricePoints:50,
    quality:trainingAward.quality.map(q=>({...q,points:25}))}}}),base)).toThrow(/51 puntos de calidad/);
  if(out){
    mkdirSync(out,{recursive:true});
    writeFileSync(join(out,"ALBOR_RESERVA_DA48_NO_PUBLICABLE.zip"),pack.bytes);
  }
});

it.skipIf(!asset)("alinea PCAP, Memoria, modelo de oferta y texto para anuncio sin habilitar publicación",()=>{
  const variantRules={elements:"Sondas de medición.",minimum:"Misma precisión.",modalities:"Ficha separada.",characteristics:"Sin enlace exterior.",link:"Permite controlar la temperatura."};
  const pack=generateServiceAsaDraft(record({...HVAC,"service.tenderOptions":[{mesa:"YES",reserve4:"NO",reserve48:"NO",variants:"YES",variantRules}]}),readFileSync(asset!));
  const parsed=inspect(pack.bytes);
  expect(parsed.pcap).toContain("Requisitos mínimos: Misma precisión.");
  expect(parsed.pcap).toContain("Vinculación con el objeto: Permite controlar la temperatura.");
  expect(parsed.memory).toContain("Requisitos mínimos: Misma precisión.");
  expect(parsed.pcap).toContain("sin perjuicio de las variantes autorizadas por el apartado 5 del Anexo I");
  expect(parsed.pcap).toContain("Identificación de esta ficha: oferta base o variante autorizada:");
  expect(parsed.pcap).toContain("Los límites se aplican por separado");
  expect(parsed.pcap).not.toContain("Solo se admitirá una oferta por licitador.");
  const notice=Buffer.from(readOdtZip(pack.bytes).find(x=>x.name==="TEXTO_PARA_ANUNCIO_NO_PUBLICABLE.txt")!.bytes).toString();
  expect(notice).toContain("Variantes: sí.");
  expect(notice).toContain("Requisitos mínimos: Misma precisión.");
  expect(notice).toContain("Modalidades y condiciones de presentación: Ficha separada.");
  expect(notice).not.toContain("Contrato reservado a las organizaciones");
  expect(pack.manifest.pending.join(" ")).toContain("No se ha comprobado el formulario electrónico");
});

it.skipIf(!asset)("incluye la reserva DA 4.ª en el anuncio aunque no se admitan variantes",()=>{
  const base=readFileSync(asset!);
  const notices=[
    ["CEE","Reservado a Centros Especiales de Empleo de iniciativa social, disposición adicional 4.ª LCSP"],
    ["EI","Reservado a empresas de inserción, disposición adicional 4.ª LCSP"],
    ["BOTH","Reservado, disposición adicional 4.ª LCSP"],
  ];
  for(const [reserve4,caption] of notices) {
    const pack=generateServiceAsaDraft(record({...HVAC,"service.tenderOptions":[{mesa:"YES",reserve4,reserve48:"NO",variants:"NO"}]}),base);
    const parsed=inspect(pack.bytes);
    expect(parsed.pcap).toContain(caption);
    expect(pack.manifest.supplements).toHaveLength(1);
    const notice=Buffer.from(readOdtZip(pack.bytes).find(x=>x.name===pack.manifest.supplements[0]!.name)!.bytes).toString();
    expect(notice).toContain(caption);
    expect(notice).toContain("Variantes: no se admiten.");
    expect(notice).toContain("Plataforma de Contratación de la Junta de Andalucía: Sí");
    expect(notice).toContain("desde ERIS-GIRO, verifique el valor");
    expect(notice).not.toContain("disposición adicional cuadragésima octava");
    if(reserve4==="BOTH")expect(notice).toContain("indistintamente centros especiales de empleo de iniciativa social y empresas de inserción");
    expect(pack.manifest.pending.join(" ")).toContain("campo específico de reserva");
  }
  for(const reserve4 of ["","NO"]){
    const fixture={...HVAC,"service.tenderOptions":[{mesa:"YES",reserve4,reserve48:"NO",variants:"NO"}]};
    expect(generateServiceAsaDraft(record(fixture),base).manifest.supplements).toEqual([]);
    const pack=generateServiceAsaDraft(record({...fixture,"service.tenderOptions":[{mesa:"YES",reserve4,reserve48:"NO",variants:"YES",variantRules:{
      elements:"Sondas de medición.",minimum:"Misma precisión.",modalities:"Ficha separada.",characteristics:"Sin enlace exterior.",link:"Permite controlar la temperatura."},
    }]}),base);
    const notice=Buffer.from(readOdtZip(pack.bytes).find(x=>x.name===pack.manifest.supplements[0]!.name)!.bytes).toString();
    expect(notice).toContain("Plataforma de Contratación de la Junta de Andalucía: "+(reserve4==="NO"?"No":"Pendiente"));
    expect(notice).not.toContain("La reserva se aplica a todo el contrato");
  }
});

it.skipIf(!asset)("reutiliza el 0 % por estabilidad validado sin inventar una modificación",()=>{
  const base=readFileSync(asset!);
  const noPlanned={budgetStability:{applicable:false,maximumPercent:0},needsDa33:{applicable:false,maximumPercent:0,limits:[]},other:{applicable:false,maximumPercent:0,description:"No procede",limits:[]}};
  const review={...CLEAN_REVIEW,modification:{...CLEAN_REVIEW.modification,reductionPercent:0}};
  const fields={...CLEAN,"execution.plannedModificationRegime":noPlanned,"service.asaReviewDecisions":review};
  const pack=generateServiceAsaDraft(record(fields),base);
  const parsed=inspect(pack.bytes);
  expect(parsed.pcap).toContain("no se prevé modificación a la baja por esta causa (0 %)");
  expect(parsed.pcap).toContain("Se mantiene la previsión de resolución por medidas de estabilidad presupuestaria");
  expect(parsed.pcap).toContain("no se prevén modificaciones al amparo del artículo 204 LCSP");
  expect(parsed.memory).toContain("Estabilidad presupuestaria: 0 %");
  expect(()=>generateServiceAsaDraft(record({...fields,"service.asaReviewDecisions":CLEAN_REVIEW}),base)).toThrow(/no coincide con la decisión validada en Modificaciones/);
});

it.skipIf(!asset)("desarrolla la redacción sin completar hechos desconocidos ni mezclar modalidades de precio",()=>{
  const base=readFileSync(asset!);
  const hvac=inspect(generateServiceAsaDraft(record(HVAC),base).bytes);
  const clean=inspect(generateServiceAsaDraft(record(CLEAN),base).bytes);
  expect(hvac.ppt).toContain("Identificar el equipo por referencia de inventario");
  expect(hvac.ppt).toContain("Diferenciar el tiempo de inicio del tiempo necesario para resolver la incidencia.");
  expect(hvac.ppt).toContain("Útiles adecuados al filtro");
  expect(hvac.ppt).not.toContain("Organizar la limpieza por las zonas del inventario");
  expect(clean.ppt).toContain("Organizar la limpieza por las zonas del inventario");
  expect(clean.ppt).not.toContain("Identificar el equipo por referencia de inventario");
  expect(clean.memory).not.toContain("Las unidades estimadas solo sirven para comparar");
  expect(hvac.memory).toContain("Las unidades estimadas solo sirven para comparar");
  expect(hvac.memory).toContain("artículo 159.6");
  expect(hvac.memory).toContain("Acreditación del criterio");
  expect(hvac.ppt).not.toContain("Pendiente de desarrollar");
  const task=HVAC_REVIEW.technical.tasks[0]!;
  const incomplete={...HVAC_REVIEW,technical:{...HVAC_REVIEW.technical,tasks:[{scope:task.scope,frequency:task.frequency,deadline:task.deadline,proof:task.proof}]}};
  const pack=generateServiceAsaDraft(record({...HVAC,"service.asaReviewDecisions":incomplete}),base);
  expect(pack.manifest.pending.join(" ")).toContain("Pendiente en PPT, tarea 1");
  const absent=inspect(pack.bytes);
  expect(absent.ppt).not.toContain("Identificar el equipo por referencia de inventario");
  expect(absent.ppt).toContain("Pendiente de desarrollar");
  const invalid=record({...HVAC,"service.asaReviewDecisions":{...HVAC_REVIEW,technical:{...HVAC_REVIEW.technical,tasks:[{...task,method:"__"}]}}});
  expect(()=>generateServiceAsaDraft(invalid,base)).toThrow(/desarrollo y método/);
});

it.skipIf(!asset)("materializa matrices editables de costes, anualidades y cumplimiento técnico sin mezclar naturaleza documental",async()=>{
  const base=readFileSync(asset!);
  const hvac=generateServiceAsaDraft(record({...HVAC,"technical.technicalPurpose":"Mantener disponibilidad de climatización de la sede mediante inspecciones y registro de incidencias."}),base);
  const entries=readOdtZip(hvac.bytes);
  const xml=(name:string)=>Buffer.from(readOdtZip(entries.find(e=>e.name===name)!.bytes).find(e=>e.name==="content.xml")!.bytes).toString("utf8");
  const docs=inspect(hvac.bytes);
  const memoryXml=xml("MEMORIA_BORRADOR.odt"),pptXml=xml("PPT_BORRADOR.odt");
  expect(memoryXml.match(/<table:table table:name="NarrativeMatrix/g)).toHaveLength(5);
  expect(pptXml.match(/<table:table table:name="NarrativeMatrix/g)).toHaveLength(2);
  expect(memoryXml.match(/<table:table-header-rows>/g)).toHaveLength(5);
  expect(pptXml.match(/<table:table-header-rows>/g)).toHaveLength(2);
  expect(docs.memory).toContain("Desglose de costes e impuestos");
  expect(docs.memory).toContain("Conciliación del valor estimado, sin IVA");
  expect(docs.memory).toMatch(/Costes directos\s+16[.]200,00 €/u);
  expect(docs.memory).toMatch(/Presupuesto base con IVA\s+23[.]232,00 €/u);
  expect(docs.memory).toContain("100 unidades estimadas (unidad: hora)");
  expect(docs.memory).toContain("Criterio «Reducción del plazo de intervención urgente»");
  expect(docs.ppt).toContain("Control operativo y constancia documental");
  expect(docs.ppt).toContain("Comprobación de las prestaciones y del resultado");
  expect(docs.ppt).toContain(HVAC_REVIEW.technical.tasks[1]!.proof);
  expect(docs.ppt).toContain(HVAC_REVIEW.technical.tasks[1]!.acceptance);
  expect(docs.ppt).not.toContain("23.232,00");
  expect(docs.ppt).not.toContain("SIM-01");
  expect(docs.memory).toContain("DF 2.ª del RDL 39/2026");
  expect(docs.ppt).toContain("no se solicitarán datos retributivos individuales en la licitación");
  expect(docs.ppt).not.toContain("Pendiente: validar la finalidad técnica de la prestación.");
  const {buildServiceAnnexEvidence}=await import("../src/application/intake/lb96/ServiceAsaAnnexI");
  const payCase=record(HVAC);
  const payGraduation="En esta simulación se distinguen omisiones puntuales de infracciones graves o reiteradas acreditadas; se valora su incidencia sobre la ejecución.";
  const payCheck="El responsable contrastará declaraciones pertinentes e información agregada, dejando constancia de las incidencias y de la subsanación.";
  const payEvidence=buildServiceAnnexEvidence(payCase.fields,"lb113",{equalPayPenalties:{choice:"DEFINED",detail:`1\n3\n${payGraduation}\n${payCheck}`}},"revisor-ensayo");
  const payDocs=inspect(generateServiceAsaDraft({...payCase,fields:{...payCase.fields,[payEvidence.key]:payEvidence}},base).bytes);
  expect(payDocs.memory).toContain(payGraduation);
  expect(payDocs.ppt).toContain(payCheck);
  expect(payDocs.ppt).not.toContain("Menor gravedad: 1 % del precio");
  const clean=generateServiceAsaDraft(record(CLEAN),base);
  const cleanPpt=Buffer.from(readOdtZip(readOdtZip(clean.bytes).find(e=>e.name==="PPT_BORRADOR.odt")!.bytes).find(e=>e.name==="content.xml")!.bytes).toString("utf8");
  expect(cleanPpt).toContain('text:style-name="CI_Editorial_Pending">Pendiente: validar la finalidad técnica de la prestación.');
  expect(inspect(clean.bytes).ppt).not.toContain(HVAC_REVIEW.technical.tasks[1]!.scope);
  expect(inspect(clean.bytes).memory).not.toContain("100 unidades estimadas");
});

it.skipIf(!asset)("reutiliza las preguntas del Anexo I, invalida decisiones obsoletas, y completa casos ordinarios sin simular aprobación",async()=>{
  const {serviceAnnexState,buildServiceAnnexEvidence}=await import("../src/application/intake/lb96/ServiceAsaAnnexI");
  const source=readFileSync(asset!);
  const rec=record({...HVAC,"execution.assignmentRegime":"Se admite la cesión contractual de forma inequívoca, condicionada al artículo 214 LCSP.",
     "execution.assignmentRequirements":"Autorización previa y expresa y demás requisitos del artículo 214.",
     "service.guidedDataScenario":"NO_ACCESS","service.guidedEnsCategory":"NOT_APPLICABLE"});
  const choices:Record<string,{choice:string;detail?:string}>={
    nuts:{choice:"ES618"},sectoralRegime:{choice:"YES",detail:"Ensayo RITE (Real Decreto 1027/2007) para las instalaciones térmicas inventariadas."},
    performancePrice:{choice:"NO"},partialDeadlines:{choice:"YES",detail:"3 | Informe verificable de comprobación trimestral"},
    bindingClarifications:{choice:"YES"},nonAwardCompensation:{choice:"LEGAL"},withdrawalCompensation:{choice:"LEGAL"},representationReview:{choice:"GENERAL"},article129:{choice:"NO"},
    subInfringement:{choice:"NO"},subDirectPay:{choice:"NO"},subPaymentCheck:{choice:"NO"},protectedExecution:{choice:"NO"},delayPenalties:{choice:"NO"},defectPenalties:{choice:"NO"},partialPenalties:{choice:"NO"},socialPenalties:{choice:"NO"},equalPayPenalties:{choice:"DEFINED",detail:"1\n3\nEnsayo: una omisión documental puntual subsanable se distingue de una infracción grave o reiterada acreditada; los importes se gradúan según su impacto en la ejecución.\nEl responsable comprobará información agregada y declaraciones pertinentes al inicio y tras incidencias, solicitando subsanación documentada si procede."},advancePayments:{choice:"NO"},workPlan:{choice:"NO"},confidentialInformation:{choice:"NO"},confidentialTerm:{choice:"STATUTORY"},insurance:{choice:"NO"},ipRights:{choice:"NOT_APPLICABLE"},suspensionDamages:{choice:"NO"},subSecurity:{choice:"NO"}
  };
  const initial=serviceAnnexState(rec.fields);
  expect(initial.questions.length).toBeGreaterThan(20);
  expect(initial.questions.some(q=>q.processorOnly||q.extensionOnly||q.ensOnly||q.key==="assignmentGround")).toBe(false);
  expect(initial.pending).toHaveLength(initial.questions.length);
  for(const block of new Set(initial.questions.map(q=>q.block))){
    const rows=Object.fromEntries(initial.questions.filter(q=>q.block===block).map(q=>[q.key,choices[q.key]]));
    const evidence=buildServiceAnnexEvidence(rec.fields,block,rows,"revisor-ensayo");
    rec.fields[evidence.key]=evidence;
  }
  expect(serviceAnnexState(rec.fields).pending).toHaveLength(0);
  const result=generateServiceAsaDraft(rec,source),{pcap}=inspect(result.bytes);
  expect(pcap).toContain("ES618 · Sevilla");
  expect(pcap).toContain("Mes 3 desde el inicio contractual: Informe verificable de comprobación trimestral");
  expect(pcap).toContain("No se fija una cantidad en el pliego");
  expect(pcap).toContain("5 años desde el conocimiento");
  expect(pcap).toContain("No se programa un control específico");
  expect(result.manifest.pending.join(" ")).not.toContain("complete la decisión en su paso de origen");
  expect(result.manifest.productionReady).toBe(false);
  expect(result.manifest.legalOverlay.status).toBe("APPLIED_VALIDATED_PENALTIES");
  expect(pcap).toContain("Menor gravedad: 1 % del precio del contrato, IVA excluido. Mayor gravedad: 3 %");
  expect(pcap).toContain("representación legal de las personas trabajadoras");
  const invalid=buildServiceAnnexEvidence(rec.fields,"lb113",{socialPenalties:{choice:"NO"}},"revisor-ensayo");
  const pending=generateServiceAsaDraft({...rec,fields:{...rec.fields,[invalid.key]:invalid}},source);
  expect(pending.manifest.legalOverlay.status).toBe("APPLIED_PENDING_PENALTIES");
  expect(pending.manifest.pending.join(" ")).toContain("Igualdad y transparencia retributiva");
  expect(inspect(pending.bytes).pcap).toContain("Pendiente: validar las cuantías");
  const revised=record({...HVAC,object:"Mantenimiento de una sede diferente"});
  const revisedFields={...rec.fields,object:revised.fields.object!};
  expect(serviceAnnexState(revisedFields).pending.length).toBe(initial.pending.length);
  expect(()=>buildServiceAnnexEvidence(rec.fields,"lb109",{nuts:{choice:"ES618"}},"revisor")).toThrow(/ajenas/);
});

it.skipIf(!asset)("materializa ambas ramas de revisión afirmativa desde la decisión validada y nunca desde un texto aislado",async()=>{
  const {evaluatePriceRevisionDecision}=await import("../src/application/intake/lb116/PriceRevisionDecisionEngine");
  for(const long of [false,true]){
    const facts={contractType:"SERVICE" as const,provisionalPrice:false,manufacturingArmamentOrPublicEquipmentSupply:false,energySupply:false,investmentRecoveryPeriodYears:long?5:3,rawMaterialsIntermediateGoodsAndEnergySharePercent:long?15:30,selectedRegime:"PERIODIC_PREDETERMINED" as const,justification:"Estudio de costes ficticio con participación acreditada solo para la prueba técnica.",formula:"Kt = 0,85 + 0,15 · Et/E0",officialIndices:[{component:"Energía",weightPercent:15,officialIndex:"Índice hipotético E del ensayo; no acredita fuente oficial real"}]};
    const r=evaluatePriceRevisionDecision(facts);
    const rec=record({...CLEAN,"service.priceRevisionFacts":facts,"economic.priceRevisionPhysicalProfileSupported":false,"economic.priceRevisionRegime":r.priceRevisionRegime,"economic.priceRevisionFormula":r.formula,"economic.priceRevisionJustification":r.justification,"economic.priceRevisionCostStructure":r.costStructure,"economic.priceRevisionIndices":r.indices,"economic.priceRevisionAccrualLimits":r.accrualLimits});
    const result=generateServiceAsaDraft(rec,readFileSync(asset!));
    const {pcap,memory}=inspect(result.bytes);
    expect(pcap).toContain(long?"igual o superior a cinco años: Sí.":"inferior a cinco años: Sí.");
    expect(pcap).toContain(facts.formula);expect(memory).toContain(facts.formula);
    expect(result.manifest.pending.join(" ")).toContain("verificar jurídicamente la procedencia");
    const incompatible=generateServiceAsaDraft(record({...CLEAN,"economic.priceRevisionPhysicalProfileSupported":false,"economic.priceRevisionRegime":r.priceRevisionRegime}),readFileSync(asset!));
    expect(inspect(incompatible.bytes).pcap).toContain("Revisión de precios: pendiente de confirmar");
  }
});

it.skipIf(!asset)("aplica físicamente todos los epígrafes del Manual V03 y no inventa la competencia o anexos",()=>{
  const base=readFileSync(asset!);
  const vars={...HVAC,"administrative.promotingUnit":"Unidad promotora ficticia de instalaciones",
    "service.competenceBasis":"Simulación de título competencial: revisar la norma real antes de aprobar.",
    "service.technicalAnnexes":"No se requieren anexos externos en este ensayo; el inventario figura en el apartado 4.",
    "technical.technicalPurpose":"Disponibilidad de la climatización durante las actividades.",
    "technical.accessibilityRegime":"Accesibilidad: no se fija requisito adicional en el ensayo, sin perjuicio de la normativa aplicable.",
    "technical.equivalenceRegime":"No se imponen marcas.",
    "technical.environmentalTechnicalRegime":"Gestión separada de residuos del mantenimiento.",
    "criteria.economicSolvency":"No se exige acreditar solvencia económica en el procedimiento abreviado.",
    "criteria.technicalSolvency":"No se exige acreditar solvencia técnica en el procedimiento abreviado."};
  const pack=generateServiceAsaDraft(record(vars),base), files=readOdtZip(pack.bytes);
  for(const [document,name] of [["MEMORY","MEMORIA_BORRADOR.odt"],["PPT","PPT_BORRADOR.odt"]] as const){
    const xml=Buffer.from(readOdtZip(files.find(f=>f.name===name)!.bytes).find(e=>e.name==="content.xml")!.bytes).toString("utf8");
    const headings=[...xml.matchAll(/<text:h [^>]+>([\s\S]*?)<\/text:h>/gu)].map(m=>m[1]!.replace(/<[^>]+>/gu,"").match(/^([0-9.]+)\. (.+)$/u)).filter((m):m is RegExpMatchArray=>!!m).map(m=>({number:m[1]!,title:m[2]!}));
    expect(auditCanonicalMemoryPptHeadings({document,family:"SERVICE",headings}).blockers).toEqual([]);
    expect(headings.filter(h=>!h.number.includes("."))).toHaveLength(document==="MEMORY"?19:12);
    expect(headings).toHaveLength(canonicalMemoryPptStructure({document,family:"SERVICE"}).length);
  }
  const doc=inspect(pack.bytes);
  expect(doc.memory).toContain("Unidad promotora ficticia de instalaciones");
  expect(doc.memory).toContain("Simulación de título competencial");
  expect(doc.memory).toMatch(/6\. Valor estimado del contrato y método de cálculo/);
  expect(doc.ppt).toContain("Gestión separada de residuos del mantenimiento.");
  expect(doc.ppt).toContain("No se imponen marcas.");
  expect(doc.ppt).toContain("No se requieren anexos externos");
  expect(doc.ppt).not.toContain("19.680,00");
  expect(pack.manifest.pending.join(" ")).not.toContain("acreditar la competencia");
  const missing=generateServiceAsaDraft(record(HVAC),base);
  expect(missing.manifest.pending.join(" ")).toContain("acreditar la competencia");
  expect(missing.manifest.pending.join(" ")).toContain("anexos técnicos adicionales");
  expect(missing.manifest.pending.join(" ")).toContain("prueba de operatividad");
});

it.skipIf(!asset)("conserva las tablas oficiales y materializa las veinte casillas del encargo de servicios",async()=>{
  const base=readFileSync(asset!);
  const {buildServiceAnnexEvidence}=await import("../src/application/intake/lb96/ServiceAsaAnnexI");
  const fields={...HVAC,...evidenceD19(d19)};
  const r=record(fields);
  const choices={
    annex15Activities:{choice:"CONFIRMED",detail:"Gestión de incidencias\nComprobación de parte"},
    annex15Subjects:{choice:"CONFIRMED",detail:"Personal de la sede\nPersonal técnico"},
    annex15Categories:{choice:"CONFIRMED",detail:"Identificación y contacto\nReferencia del parte"},
    annex15Purpose:{choice:"CONFIRMED",detail:d19.processingPurpose+" mediante consulta y registro autorizado"},
    annex15Controller:{choice:"CONFIRMED",detail:"Entidad simulada (RAT https://example.invalid/rat)"},
    annex15Chain:{choice:"CONTROLLER"},annex15Duration:{choice:"CONTRACT"},
    annex15End:{choice:"RETURN",detail:d19.returnOrDeletionRegime},
    annex15Risk:{choice:"NOT_REQUIRED",detail:"Análisis simulado de escala reducida, sin alto riesgo, con revisión del DPD"},

  };
  const ev=buildServiceAnnexEvidence(r.fields,"lb119",choices,"revisor-ensayo");
  r.fields[ev.key]=ev;
  const result=generateServiceAsaDraft(r,base);
  const zip=readOdtZip(result.bytes);
  const pcap=zip.find(e=>e.name==="PCAP_BORRADOR.odt")!.bytes;
  const xml=Buffer.from(readOdtZip(pcap).find(e=>e.name==="content.xml")!.bytes).toString();
  const data=/<table:table table:name="Tabla2"[^>]*>[\s\S]*?<\/table:table>/u.exec(xml)![0];
  expect(data).toContain("Gestión de incidencias");
  expect(data).toContain("Referencia del parte");
  expect(data).not.toContain("Nombre de categoría de actividad");
  expect(data.match(/<table:table-row(?=[ >])/gu)).toHaveLength(3);
  const ops=/<table:table table:name="Tabla4"[^>]*>[\s\S]*?<\/table:table>/u.exec(xml)![0];
  for(let id=22;id<=41;id++){
    expect(ops).toContain('draw:control="control'+id+'"');
    const token=[...xml.matchAll(/<form:checkbox\b[^>]*>/gu)].find(m=>m[0].includes('form:id="control'+id+'"'))![0];
    const state=[41,22,27,33,40].includes(id)?"checked":"unchecked";
    expect(token).toContain('form:state="'+state+'"');
    expect(token).toContain('form:current-state="'+state+'"');
  }
  expect(content(pcap)).toContain("notificación de incidencias a responsable");
  expect(result.manifest.productionReady).toBe(false);
  expect(()=>buildServiceAnnexEvidence(r.fields,"lb119",{...choices,annex15Operations:{choice:"CONFIRMED",detail:"99"}},"revisor")).toThrow(/ya está validada en D19/);
  const ne=generateServiceAsaDraft(record({...HVAC,"service.guidedDataScenario":"NO_ACCESS","dataProtection.personalDataRegime":"No existe acceso a datos personales en el ensayo.","dataProtection.processorAgreementRegime":"No procede un encargo.","service.guidedEnsCategory":"NOT_APPLICABLE","security.ensRegime":"No procede ENS en el escenario validado."}),base);
  const noPcap=readOdtZip(ne.bytes).find(e=>e.name==="PCAP_BORRADOR.odt")!.bytes;
  const noXml=Buffer.from(readOdtZip(noPcap).find(e=>e.name==="content.xml")!.bytes).toString();
  expect(noXml).not.toContain('table:name="Tabla2"');
  expect(noXml).not.toContain('draw:control="control41"');
  expect(content(noPcap)).toMatch(/con DNI\s+_{3,}/);
  if(out){mkdirSync(out,{recursive:true});writeFileSync(join(out,"PCAP_SERVICIO_ENCARGO_NO_PUBLICABLE.odt"),pcap);writeFileSync(join(out,"SERVICIO_ENCARGO_ORDINARIO_NO_PUBLICABLE.zip"),result.bytes);}
});


it.skipIf(!asset)("genera un servicio de gestión de solicitudes con datos de salud y detiene escenarios sin habilitación o EIPD",async()=>{
 const source=readFileSync(asset!);
 const {buildServiceAnnexEvidence,serviceAnnexState}=await import("../src/application/intake/lb96/ServiceAsaAnnexI");
 const input:DataProtectionSecurityInput={...d19,scenarioJustification:"Ensayo ficticio: apoyo documental de solicitudes de adaptación con datos sanitarios",processingPurpose:"Gestión documental de solicitudes de adaptación",personalDataCategories:"Identificación; informes de salud",dataSubjectCategories:"Personas solicitantes",processingOperations:"Recogida (captura de datos); Registro (grabación); Consulta; Supresión",specialCategoryOrCriminalData:true,specialDataFacts:protectedFacts};
 const review={...CLEAN_REVIEW,budget:{...CLEAN_REVIEW.budget,labour:"Simulación: 600 horas de personal cualificado a 27 euros; costes directos de 16.200 euros, sin diferencias retributivas por sexo.",pricingEvidence:"Simulación: doce mensualidades de 1.500 euros; contrastar con estudio de mercado acreditado."},award:{...CLEAN_REVIEW.award,quality:[{name:"Reducción del plazo de revisión documental",points:10,method:"Diez puntos por compromiso de 12 horas; cero puntos para el máximo de 24 horas.",proof:"Compromiso y registro de tiempos.",link:"Reduce el plazo de revisión de solicitudes."}]},condition:{text:"Emplear soportes reutilizables y evitar impresiones innecesarias.",verification:"Informe mensual de consumo de papel."},technical:{inventory:"Simulación: aplicación de registro de solicitudes, acceso autorizado y un procedimiento de devolución de los soportes.",tasks:[{scope:"Revisión documental de solicitudes",frequency:"Diaria",deadline:"En 24 horas",proof:"Registro de actividad autorizado",method:"Consultas de expedientes por instrucción documentada y registro de incidencias, sin decidir sobre la solicitud.",means:"Entorno autorizado de acceso restringido y cifrado",acceptance:"Comprobación de parte de actividad y cumplimiento de la seguridad."}]},subrogation:HVAC_REVIEW.subrogation};
 const service={...common,object:"Servicio de apoyo documental para solicitudes de adaptación en la sede administrativa Mimbre",cpvMain:"72310000-1",need:"Revisar documentación recibida y registrar su tramitación, sin sustituir el criterio de la Administración.","lots.noDivisionJustification":"La misma actividad presenta una única secuencia de gestión documental y control de seguridad.","technical.executionLocations":["Sede administrativa Mimbre"],"technical.technicalRequirements":"Apoyo documental mediante entorno autorizado, revisión de completitud y registro de incidencias en sede administrativa Mimbre.","service.performanceControlRegime":"Registro de actividad en sede administrativa Mimbre, comprobación mensual y revisión de incidencias.",baseTenderBudgetCents:1_800_000,"economic.initialVatAmountCents":378_000,"economic.initialPblVatIncludedCents":2_178_000,"economic.legalEstimatedValueCents":1_800_000,"economic.estimatedValueCalculationMethod":"Importe inicial sin IVA, sin prórroga ni modificación prevista.","service.priceComponents":[{label:"Apoyo documental programado",mode:"FIXED",amountCents:1_800_000,paymentCondition:"Abono mensual tras conformidad de la factura."}],"service.asaReviewDecisions":review,...evidenceD19(input)};
 const rec=record(service);const state=serviceAnnexState(rec.fields);expect(state.dataError).toBeUndefined();
 expect(state.questions.find(q=>q.key==="annex15Sensitive")?.answer?.choice).toBe("SPECIAL");expect(state.questions.find(q=>q.key==="annex15Risk")?.fromD19).toBe(true);
 const ev=buildServiceAnnexEvidence(rec.fields,"lb119",{annex15Purpose:{choice:"CONFIRMED",detail:input.processingPurpose+" mediante revisión de completitud"},annex15Controller:{choice:"CONFIRMED",detail:"Organismo de ensayo (RAT https://example.invalid/rat)"},annex15Chain:{choice:"CONTROLLER"},annex15Duration:{choice:"CONTRACT"},annex15Activities:{choice:"CONFIRMED",detail:input.processingPurpose},annex15Subjects:{choice:"CONFIRMED",detail:input.dataSubjectCategories},annex15Categories:{choice:"CONFIRMED",detail:input.personalDataCategories},annex15End:{choice:"RETURN",detail:input.returnOrDeletionRegime},ensAdditional:{choice:"NO"}},"Simulación");rec.fields[ev.key]=ev;
 const pack=generateServiceAsaDraft(rec,source);const docs=inspect(pack.bytes);
 for(const doc of Object.values(docs)){expect(doc).toContain("SIM-6");expect(doc).toContain("SIM-9");expect(doc).toContain("SIM-E");expect(doc).toContain("SIM-D");expect(doc).toContain("Separación de expedientes");}
 expect(pack.manifest.pending.join(" ")).toContain("evaluación de impacto");expect(pack.manifest.productionReady).toBe(false);
 expect(()=>buildServiceAnnexEvidence(rec.fields,"lb119",{annex15Sensitive:{choice:"NO"}},"Simulación")).toThrow(/ya está validada/);
 expect(()=>buildServiceAnnexEvidence(rec.fields,"lb119",{annex15Categories:{choice:"CONFIRMED",detail:"Datos biométricos"}},"Simulación")).toThrow(/categorías validadas/);
 for(const invalid of [{...input,specialDataFacts:undefined},{...input,specialDataFacts:{...protectedFacts,eipdStatus:"NOT_REQUIRED"}},{...input,specialDataFacts:{...protectedFacts,art9LegalReference:""}}]){
  const bad=record({...service,"service.guidedDataFacts":invalid});expect(()=>generateServiceAsaDraft(bad,source)).toThrow(/revise D19/);
 }
 if(out){mkdirSync(out,{recursive:true});writeFileSync(join(out,"SERVICIO_DATOS_SALUD_NO_PUBLICABLE.zip"),pack.bytes);}
},30000);

const euAsset=process.env.CONTRATA_SERVICE_ASA_EU_ODT;
const euFacts={fund:"Programa FEDER de Andalucía 2021-2027",managementMode:"SHARED_ANDALUCIA",percent:85,operationReference:"SIM-UE-2026-99",obligations:"Control mensual de evidencias SIM-U, identificación de operación y comunicación conforme al programa declarado.",prtr:false,prtrMeasures:"",arbitration:false,arbitrationDetails:""};
it.skipIf(!euAsset)("genera dos ternas físicas del modelo europeo sin alterar su origen ni sus formularios",()=>{
 const base=readFileSync(euAsset!);
 for(const [key,fixture] of [["climatizacion",HVAC],["limpieza",CLEAN]] as const){
  const r=record({...fixture,"economic.fundingSource":"EU_FUNDS","service.asaEuFunding":euFacts,"service.guidedDataScenario":"NO_ACCESS","dataProtection.personalDataRegime":"No existe acceso a datos personales en el ensayo.","dataProtection.processorAgreementRegime":"No procede un encargo.","service.guidedEnsCategory":"NOT_APPLICABLE","security.ensRegime":"No procede ENS en el escenario validado."}),pack=generateServiceAsaDraft(r,base);
  expect(pack.manifest.source.sha256).toBe(sha(base));expect(pack.manifest.profile).toBe("SERVICE_ASA_EU_OFFICIAL_BASE_DRAFT");
  expect(pack.manifest.branding).toMatchObject({profile:"FEDER",status:"OFFICIAL_GRAPHIC_ASSETS_VERIFIED"});
  for(const doc of readOdtZip(pack.bytes).filter(e=>e.name.endsWith(".odt"))){const image=readOdtZip(doc.bytes).find(x=>x.name===pack.manifest.branding!.assets[0]!.odtPath);expect(image).toBeDefined();expect(sha(image!.bytes)).toBe(pack.manifest.branding!.assets[0]!.sha256);}
  const docs=inspect(pack.bytes); expect(docs.pcap).toContain("Programa FEDER de Andalucía 2021-2027"); expect(docs.pcap).toContain("SIM-UE-2026-99"); expect(docs.pcap).toContain("conflicto de interés"); expect(docs.pcap).toContain("ANEXO XV-A"); expect(docs.pcap).toContain("ANEXO XV-B"); expect(docs.pcap).toContain("ANEXO XVI"); expect(docs.memory).toContain("SIM-UE-2026-99"); expect(docs.ppt).toContain("SIM-UE-2026-99"); expect(docs.memory).not.toContain("La financiación se efectúa con fondos propios.");
  const pcapBytes=readOdtZip(pack.bytes).find(x=>x.name==="PCAP_BORRADOR.odt")!.bytes;
  const xml=Buffer.from(readOdtZip(pcapBytes).find(x=>x.name==="content.xml")!.bytes).toString();
  expect(xml).not.toContain('table:name="Tabla2"');expect(xml).not.toContain('draw:control="control41"');
  if(key==="limpieza"){expect(docs.pcap).toContain("SIM-01 · Pactos");expect(xml).toContain('table:name="Tabla31"');expect(xml).toMatch(/table:style-name="Tabla31.D"/u);}else expect(xml).not.toContain('table:name="Tabla31"');
  expect(pack.manifest.pending.join(" ")).toContain("Penalidad específica por conflicto de interés (fondos europeos)");
  if(out){mkdirSync(out,{recursive:true});writeFileSync(join(out,`servicio-eu-${key}.zip`),pack.bytes);}
 }
 expect(()=>generateServiceAsaDraft(record({...HVAC,"economic.fundingSource":"EU_FUNDS"}),base)).toThrow(/asaEuFunding/);
 expect(()=>generateServiceAsaDraft(record(HVAC),base)).toThrow(/versión oficial/);
});

it.skipIf(!euAsset)("integra encargo de tratamiento especial en servicios PRTR y conserva las casillas oficiales",async()=>{
 const source=readFileSync(euAsset!);const {buildServiceAnnexEvidence}=await import("../src/application/intake/lb96/ServiceAsaAnnexI");
 const input:DataProtectionSecurityInput={...d19,processingPurpose:"Gestión documental de solicitudes de adaptación",personalDataCategories:"Identificación; informes de salud",dataSubjectCategories:"Personas solicitantes",processingOperations:"Recogida (captura de datos); Registro (grabación); Consulta; Supresión",specialCategoryOrCriminalData:true,specialDataFacts:protectedFacts};
 const facts={...euFacts,fund:"PRTR/MRR NextGenerationEU",managementMode:"PRTR_MRR",percent:100,prtr:true,prtrMeasures:"SIM-PRTR: comprobar hito de operación, DNSH, registro y trazabilidad del ensayo."};
 const review={...CLEAN_REVIEW,budget:{...CLEAN_REVIEW.budget,labour:"Simulación: 600 horas de personal cualificado a 27 euros; costes directos de 16.200 euros, sin diferencias retributivas por sexo.",pricingEvidence:"Simulación: doce mensualidades de 1.500 euros; contrastar con estudio de mercado acreditado."},award:{...CLEAN_REVIEW.award,quality:[{name:"Reducción del plazo de revisión documental",points:10,method:"Diez puntos por compromiso de 12 horas; cero puntos para el máximo de 24 horas.",proof:"Compromiso y registro de tiempos.",link:"Reduce el plazo de revisión de solicitudes."}]},condition:{text:"Emplear soportes reutilizables y evitar impresiones innecesarias.",verification:"Informe mensual de consumo de papel."},technical:{inventory:"Simulación: aplicación de registro de solicitudes, acceso autorizado y un procedimiento de devolución de los soportes.",tasks:[{scope:"Revisión documental de solicitudes",frequency:"Diaria",deadline:"En 24 horas",proof:"Registro de actividad autorizado",method:"Consultas de expedientes por instrucción documentada y registro de incidencias, sin decidir sobre la solicitud.",means:"Entorno autorizado de acceso restringido y cifrado",acceptance:"Comprobación de parte de actividad y cumplimiento de la seguridad."}]},subrogation:HVAC_REVIEW.subrogation};
 const service={...common,object:"Servicio de apoyo documental para solicitudes de adaptación en la sede administrativa Mimbre",cpvMain:"72310000-1",need:"Revisar documentación recibida y registrar su tramitación, sin sustituir el criterio de la Administración.","lots.noDivisionJustification":"La misma actividad presenta una única secuencia de gestión documental y control de seguridad.","technical.executionLocations":["Sede administrativa Mimbre"],"technical.technicalRequirements":"Apoyo documental mediante entorno autorizado, revisión de completitud y registro de incidencias en sede administrativa Mimbre.","service.performanceControlRegime":"Registro de actividad en sede administrativa Mimbre, comprobación mensual y revisión de incidencias.",baseTenderBudgetCents:1_800_000,"economic.initialVatAmountCents":378_000,"economic.initialPblVatIncludedCents":2_178_000,"economic.legalEstimatedValueCents":1_800_000,"economic.estimatedValueCalculationMethod":"Importe inicial sin IVA, sin prórroga ni modificación prevista.","service.priceComponents":[{label:"Apoyo documental programado",mode:"FIXED",amountCents:1_800_000,paymentCondition:"Abono mensual tras conformidad de la factura."}],"service.asaReviewDecisions":review,...evidenceD19(input)};
 const r=record({...service,"economic.fundingSource":"EU_FUNDS","service.asaEuFunding":facts});
 const ev=buildServiceAnnexEvidence(r.fields,"lb119",{annex15Purpose:{choice:"CONFIRMED",detail:input.processingPurpose},annex15Controller:{choice:"CONFIRMED",detail:"Organismo de ensayo (RAT https://example.invalid/rat)"},annex15Chain:{choice:"CONTROLLER"},annex15Duration:{choice:"CONTRACT"},annex15Activities:{choice:"CONFIRMED",detail:input.processingPurpose},annex15Subjects:{choice:"CONFIRMED",detail:input.dataSubjectCategories},annex15Categories:{choice:"CONFIRMED",detail:input.personalDataCategories},annex15End:{choice:"RETURN",detail:input.returnOrDeletionRegime},ensAdditional:{choice:"NO"}},"Simulación");r.fields[ev.key]=ev;
 const result=generateServiceAsaDraft(r,source),docs=inspect(result.bytes),zip=readOdtZip(result.bytes),pcap=zip.find(e=>e.name==="PCAP_BORRADOR.odt")!.bytes;
 expect(result.manifest.branding).toMatchObject({profile:"PRTR",status:"OFFICIAL_GRAPHIC_ASSETS_VERIFIED"});expect(result.manifest.branding!.assets).toHaveLength(4);for(const doc of zip.filter(e=>e.name.endsWith(".odt"))){for(const a of result.manifest.branding!.assets){const img=readOdtZip(doc.bytes).find(x=>x.name===a.odtPath);expect(img).toBeDefined();expect(sha(img!.bytes)).toBe(a.sha256);}}
 for(const doc of Object.values(docs))expect(doc).toContain("Plan de Recuperación, Transformación y Resiliencia - Financiado por la Unión Europea – NextGenerationEU");
 for(const doc of Object.values(docs)){expect(doc).toContain("SIM-PRTR");expect(doc).toContain("SIM-9");expect(doc).toContain("SIM-E");}
 const xml=Buffer.from(readOdtZip(pcap).find(e=>e.name==="content.xml")!.bytes).toString();
 const ops=/<table:table table:name="Tabla4"[^>]*>[\s\S]*?<\/table:table>/u.exec(xml)![0];
 for(let id=22;id<=41;id++){expect(ops).toContain('draw:control="control'+id+'"');const token=[...xml.matchAll(/<form:checkbox\b[^>]*>/gu)].find(m=>m[0].includes('form:id="control'+id+'"'))![0];expect(token).toContain('form:current-state="'+([41,22,27,33].includes(id)?"checked":"unchecked")+'"');}
 if(out){mkdirSync(out,{recursive:true});writeFileSync(join(out,"servicio-eu-prtr-datos-salud.zip"),result.bytes);}
});
it.skipIf(!euAsset)("D20 guarda, selecciona el ODT UE, previsualiza y descarga una terna íntegra sin publicar",async()=>{
 const dir=mkdtempSync(join(tmpdir(),"service-asa-eu-d20-"));
 vi.resetModules(); // Fresh module-level store after the earlier HTTP fixture removed its directory.
 vi.stubEnv("CONTRATA_IA_AUTH_REQUIRED","0");vi.stubEnv("CONTRATA_IA_DATA_DIR",dir);vi.stubEnv("CONTRATA_IA_SERVICE_ASA_DRAFT","1");
 const {createLB103AuthoritativeServer}=await import("../src/interfaces/lb103/LB103AuthoritativeServer");
 const {SERVICE_ASA_D20_FIELDS}=await import("../src/application/intake/lb96/ServiceAsaD20Review");
 const selected:unknown[]=[];
 const server=createLB103AuthoritativeServer(undefined,async funding=>{selected.push(funding);if(funding!=="EU_FUNDS")throw Error("Perfil inesperado");return readFileSync(euAsset!);});
 try{
  await new Promise<void>((ok,fail)=>{server.once("error",fail);server.listen(0,"127.0.0.1",()=>ok());});
  const origin="http://127.0.0.1:"+(server.address() as AddressInfo).port;
  const call=(path:string,method="GET",data?:unknown)=>fetch(origin+path,{method,headers:{"content-type":"application/json"},body:data===undefined?undefined:JSON.stringify(data)});
  const createdResponse=await call("/api/adaptive/cases","POST",{});expect(createdResponse.ok,createdResponse.ok?undefined:await createdResponse.clone().text()).toBe(true);const created=await createdResponse.json(),prefix="/api/adaptive/cases/"+created.caseId+"/lb120-service-review";
  const initialResponse=await call(prefix);expect(initialResponse.ok,initialResponse.ok?undefined:await initialResponse.clone().text()).toBe(true);const initial=await initialResponse.json();expect(initial.selected).toBe(false);
  const values=Object.fromEntries(Object.entries({...CLEAN,"economic.fundingSource":"EU_FUNDS","service.asaEuFunding":euFacts}).filter(([k])=>SERVICE_ASA_D20_FIELDS.includes(k as any)));
  const bad=await call(prefix+"/save","POST",{revision:initial.revision,confirmData:true,values:{...values,"service.asaEuFunding":{...euFacts,percent:0}}});expect(bad.status).toBe(409);
  const save=await call(prefix+"/save","POST",{revision:initial.revision,confirmData:true,values});expect(save.ok,save.ok?undefined:await save.clone().text()).toBe(true);
  const state=await save.json();expect(state).toMatchObject({funding:"EU_FUNDS",fundingValidated:true,selected:true});
  const preview=await call(prefix+"/preview","POST",{revision:state.revision});expect(preview.ok,preview.ok?undefined:await preview.clone().text()).toBe(true);
  const information=await preview.json();expect(information.productionReady).toBe(false);expect(information.documents).toHaveLength(3);
  const invalidDownload=await call(prefix+"/download","POST",{revision:state.revision,packageSha256:"hash-de-prueba"});expect(invalidDownload.status).toBe(409);
  const download=await call(prefix+"/download","POST",{revision:state.revision,packageSha256:information.packageSha256});expect(download.ok).toBe(true);
  const bytes=Buffer.from(await download.arrayBuffer());expect(sha(bytes)).toBe(information.packageSha256);expect(inspect(bytes).pcap).toContain("Programa FEDER de Andalucía 2021-2027");expect(selected.every(f=>f==="EU_FUNDS")).toBe(true);
  if(out){mkdirSync(out,{recursive:true});writeFileSync(join(out,"servicio-eu-d20-feder.zip"),bytes);}
 }finally{await new Promise<void>(ok=>server.close(()=>ok()));rmSync(dir,{recursive:true,force:true});vi.unstubAllEnvs();}
},60000);

it.skipIf(!euAsset)("inserta las insignias oficiales FSE+ en las tres piezas y no adivina otros fondos europeos",()=>{
 const source=readFileSync(euAsset!);
 const fixture={...HVAC,"economic.fundingSource":"EU_FUNDS","service.asaEuFunding":{...euFacts,fund:"Programa FSE+ de Andalucía 2021-2027",operationReference:"SIM-FSE-2026-02"},"service.guidedDataScenario":"NO_ACCESS","dataProtection.personalDataRegime":"No existe acceso a datos personales en el ensayo.","dataProtection.processorAgreementRegime":"No procede un encargo.","service.guidedEnsCategory":"NOT_APPLICABLE","security.ensRegime":"No procede ENS en el escenario validado."};
 const result=generateServiceAsaDraft(record(fixture),source),docs=inspect(result.bytes),zip=readOdtZip(result.bytes);
 expect(result.manifest.branding).toMatchObject({profile:"FSEPLUS",status:"OFFICIAL_GRAPHIC_ASSETS_VERIFIED"});
 const asset=result.manifest.branding!.assets[0]!;expect(asset.sourceSha256).toMatch(/^[a-f0-9]{64}$/);expect(asset.derivation).toContain("p.17");
 for(const doc of zip.filter(e=>e.name.endsWith(".odt"))){const entries=readOdtZip(doc.bytes),img=entries.find(x=>x.name===asset.odtPath);expect(img).toBeDefined();expect(sha(img!.bytes)).toBe(asset.sha256);const stylesXML=Buffer.from(entries.find(x=>x.name==="styles.xml")!.bytes).toString();expect(stylesXML).toContain(asset.odtPath);expect(stylesXML).not.toContain('xlink:href="Pictures/100000000000032000000135ED779B61.png"');expect(stylesXML).not.toContain('xlink:href="Pictures/100000010000059E000000843BADB040.png"');expect(stylesXML).not.toContain("Pictures/CI-EU-JDA-FEDER");expect(stylesXML).not.toContain("Pictures/CI-EU-JDA-PRTR");expect(Buffer.from(entries.find(x=>x.name==="META-INF/manifest.xml")!.bytes).toString()).toContain(asset.odtPath);}
 expect(docs.pcap).toContain("SIM-FSE-2026-02");expect(docs.pcap).toContain("PRTR/MRR: No");expect(docs.pcap).not.toContain("Operaciones de tratamiento seleccionadas:");
 for(const fund of ["FEADER 2021-2027","FEDER y FSE+","FEDER-FEMPA","FSE+","FSE+ 2021-2027","FEDER","FEDER 2021-2027","FSE+ EaSI"]){const other=generateServiceAsaDraft(record({...fixture,"service.asaEuFunding":{...euFacts,fund}}),source);expect(other.manifest.branding).toMatchObject({profile:null,status:"PENDING_OFFICIAL_GRAPHIC_ASSETS",assets:[]});expect(other.manifest.pending.join(" ")).toContain("No se insertan emblemas por analogía");for(const doc of readOdtZip(other.bytes).filter(e=>e.name.endsWith(".odt")))expect(readOdtZip(doc.bytes).some(x=>x.name.startsWith("Pictures/CI-EU-"))).toBe(false);}
 const direct=generateServiceAsaDraft(record({...fixture,"service.asaEuFunding":{...euFacts,fund:"FSE+ EaSI",managementMode:"DIRECT_EU",operationReference:"SIM-DIRECT-AGREEMENT-001"}}),source);
 expect(direct.manifest.branding).toMatchObject({profile:null,status:"PENDING_OFFICIAL_GRAPHIC_ASSETS",assets:[]});
 expect(direct.manifest.pending.join(" ")).toContain("gestión directa");
 for(const doc of Object.values(inspect(direct.bytes))){expect(doc).toContain("FSE+ EaSI");expect(doc).toContain("Gestión directa de la Unión Europea");expect(doc).toContain("SIM-DIRECT-AGREEMENT-001");}
 for(const doc of readOdtZip(direct.bytes).filter(e=>e.name.endsWith(".odt"))){const odt=readOdtZip(doc.bytes);expect(odt.some(x=>x.name.startsWith("Pictures/CI-EU-"))).toBe(false);const st=Buffer.from(odt.find(x=>x.name==="styles.xml")!.bytes).toString();expect(st).not.toContain('xlink:href="Pictures/100000000000032000000135ED779B61.png"');expect(st).not.toContain('xlink:href="Pictures/100000010000059E000000843BADB040.png"');}
 expect(()=>generateServiceAsaDraft(record({...fixture,"service.asaEuFunding":{...euFacts,fund:"FEDER",prtr:true,prtrMeasures:"Ensayo"}}),source)).toThrow(/contradice/);
 if(out){mkdirSync(out,{recursive:true});writeFileSync(join(out,"servicio-eu-fseplus-insignias.zip"),result.bytes);}
},60000);
