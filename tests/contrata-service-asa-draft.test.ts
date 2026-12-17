import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it, vi } from "vitest";
import { readOdtZip } from "../src/application/intake/lb23/OdtPackageCodec";
import { generateServiceAsaDraft } from "../src/application/intake/lb96/ServiceAsaDraftPackage";
import { parseServicePriceComponents } from "../src/application/intake/lb96/ServiceAsaDraftEconomics";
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
const HVAC={
  ...common,object:"Mantenimiento preventivo y correctivo de la climatización de la sede formativa Encinar",cpvMain:"50730000-1",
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
  ...common,object:"Limpieza periódica de oficinas y zonas comunes de la sede administrativa Almez",cpvMain:"90911200-8",
  need:"Mantener las dependencias administrativas limpias y en condiciones de uso en días hábiles.",
  "lots.noDivisionJustification":"Oficinas y zonas comunes comparten accesos, equipamiento y un único calendario; dividir la prestación dificultaría el control de frecuencias en la sede.",
  "technical.executionLocations":["Sede administrativa Almez"],
  "technical.technicalRequirements":"Limpieza diaria de aseos y zonas de trabajo, control de consumibles y limpieza semanal de cristales interiores.",
  "service.performanceControlRegime":"Parte diario por zona y comprobación semanal de frecuencias; registrar y subsanar las incidencias.",
  baseTenderBudgetCents:1_800_000,"economic.initialVatAmountCents":378_000,"economic.initialPblVatIncludedCents":2_178_000,"economic.legalEstimatedValueCents":1_800_000,
  "economic.estimatedValueCalculationMethod":"Importe inicial sin IVA; en este supuesto no se incorporan prórrogas, opciones ni modificaciones programadas.",
  "service.priceComponents":[{label:"Limpieza programada",mode:"FIXED",amountCents:1_800_000,paymentCondition:"Abono mensual previa revisión de las frecuencias y conformidad de la factura."}],
};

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
  for (const document of manifest.documents) expect(sha(files.find(x=>x.name===document.name)!.bytes)).toBe(document.sha256);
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
    } else {
      expect(docs.pcap).toContain("21.780,00");
      expect(offer).not.toContain("Precio unitario ofertado");
    }
    if(out) {
      mkdirSync(out,{recursive:true});
      writeFileSync(join(out,`${key.toUpperCase()}_BORRADOR_NO_PUBLICABLE.zip`),pack.bytes);
    }
  }
  expect(()=>generateServiceAsaDraft(record({...HVAC,"economic.initialPblVatIncludedCents":2_300_000}),base)).toThrow(/no concilian/);
  expect(()=>generateServiceAsaDraft(record({...HVAC,"lots.divisionIntoLots":true}),base)).toThrow(/sin división/);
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
    for (const [k,v] of Object.entries(HVAC)) await validate(k,v);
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
    const forbidden=await call(prefix+"/lb103-generate","POST",{snapshotSha256:refreshed.snapshot.sha256,documentarySelectionSha256:refreshed.documentarySelection.sha256});
    expect(forbidden.status).toBe(409);
    vi.stubEnv("CONTRATA_IA_SERVICE_ASA_DRAFT","0");
    expect((await request(refreshed.snapshot.sha256)).status).not.toBe(200);
  } finally {
    await new Promise<void>(ok=>server.close(()=>ok()));
    rmSync(dir,{recursive:true,force:true});
    vi.unstubAllEnvs();
  }
},20000);
