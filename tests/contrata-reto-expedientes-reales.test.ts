import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync } from "node:fs";
import type { AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { readOdtZip } from "../src/application/intake/lb23/OdtPackageCodec";
import { LB94_SUPPLY_GENERAL_RUNTIME_ASSETS } from "../src/application/intake/lb94/HttpPersistedTemplateAssetStore";
import { generateStrictServicePilotPackage } from "../src/application/intake/lb102/StrictServicePilotPackageGenerator";
import { UniversalEvidenceCaseService } from "../src/application/intake/lb53/UniversalEvidenceCaseService";
import { type EvidenceField } from "../src/domain/expediente/EvidenceField";
import { AdaptiveCaseStore } from "../src/infrastructure/operations/lb7/AdaptiveCaseStore";
import { createLB103AuthoritativeServer } from "../src/interfaces/lb103/LB103AuthoritativeServer";
import { FIRM, MIXED, NEEDS, NEEDS_NO_MOD, NEEDS_SYNC, SERVICE_OPEN, SOFTWARE, strictCleaningVariant } from "./fixtures/contrata-reto-real-variants";
import { SERVICE_STRICT_ASSETS } from "./fixtures/lb102-service-strict-assets";

const assets = process.env.CONTRATA_RETO_ASSETS;
const evidenceFolder = process.env.CONTRATA_RETO_OUT;
const date = "2026-12-16T11:00:00.000Z";
const hash = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");
const realFetch = globalThis.fetch;
const stats: Record<string, unknown> = {};
let root: string, store: AdaptiveCaseStore, server: ReturnType<typeof createLB103AuthoritativeServer>, url: string;

function sourceField(key: string,value:unknown):EvidenceField<unknown>{
  return {key,value,status:"HUMAN_VALIDATED",sources:[{kind:"USER_INPUT",sourceId:"SIMULACION_NO_EVIDENCIA_ADMINISTRATIVA"}],
    humanValidated:true,humanValidationRequired:true,humanValidation:{by:"OPERADOR_SIMULADO",at:date}};
}
function putTestCase(key:string,values: Record<string,unknown>) {
  const caseId="EXP-RETO-"+key.toUpperCase();
  return store.restore({caseId,createdAt:date,updatedAt:date,answers:{__lb103:{contractType:values.contractType,phase:"READY_FOR_DOCUMENT_GENERATION",decisions:{}}} as never,
    universalEvidence:Object.fromEntries(Object.entries(values).map(([field,value])=>[field,sourceField(field,value)]))});
}
async function request(caseId:string,route:string,data?:unknown) {
  return realFetch(`${url}/api/adaptive/cases/${caseId}/${route}`,data?{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(data)}:undefined);
}
function decodeZip(bytes:Uint8Array) {
  const entries = readOdtZip(bytes);
  const documents = entries.filter(row=>row.name.endsWith(".odt")).map(row=>{
    const data=readOdtZip(row.bytes);
    const xml=data.find(x=>x.name==="content.xml");
    if(!xml) throw new Error("ODT sin content.xml: "+row.name);
    const raw=Buffer.from(xml.bytes).toString("utf8");
    const text=raw.replace(/<[^>]+>/g," ").replace(/&amp;/g,"&").replace(/\s+/gu," ").trim();
    return {name:row.name,sha256:hash(row.bytes),bytes:row.bytes,text};
  });
  const manifest=JSON.parse(Buffer.from(entries.find(e=>e.name==="manifest.json")!.bytes).toString("utf8"));
  return { documents,manifest };
}
function saveZip(key:string,bytes:Uint8Array) {
  if(!evidenceFolder)return;
  mkdirSync(evidenceFolder,{recursive:true});
  writeFileSync(path.join(evidenceFolder,key+"_NO_PUBLICABLE.zip"),bytes);
}

beforeAll(async()=>{
  root=mkdtempSync(path.join(os.tmpdir(),"contrata-reto-prueba-"));
  vi.stubEnv("CONTRATA_IA_AUTH_REQUIRED","0");
  if(assets) {
    const payloads=new Map<string,object>();
    for(const d of LB94_SUPPLY_GENERAL_RUNTIME_ASSETS) {
      const file=d.kind==="PCAP"?(d.templateId.includes("EU_FUNDS")?"pcap-eu-old.odt":"pcap-self-old.odt"):
        d.templateId.includes("LB105-SUPPLY-CANONICAL")?d.kind+".odt":null;
      if(!file) continue;
      const bytes=readFileSync(path.join(assets,file));
      if(hash(bytes)!==d.sha256)throw Error("El activo no coincide con lo registrado en el runtime: "+file);
      payloads.set(d.templateId,{templateId:d.templateId,kind:d.kind,mediaType:"application/vnd.oasis.opendocument.text",sha256:d.sha256,styleFingerprint:d.styleFingerprint,provenance:{role:d.provenanceRole},contentBase64:bytes.toString("base64"),byteLength:bytes.length});
    }
    vi.stubEnv("CONTRATA_IA_PERSISTENCE_URL","https://fixture.invalid");
    vi.stubEnv("CONTRATA_IA_PERSISTENCE_TOKEN","token-falso-de-prueba");
    // Only the storage transport is substituted. The bytes are the pinned templates;
    // all actual selection, rendering, audits and D20 routes are left intact.
    vi.stubGlobal("fetch",(input: RequestInfo|URL,init?:RequestInit)=>{
      const uri=String(input);
      if(!uri.startsWith("https://fixture.invalid/")) return realFetch(input,init);
      const templateId=decodeURIComponent(uri.split("/").at(-1)!);
      const payload=payloads.get(templateId);
      return Promise.resolve(payload?Response.json(payload):new Response("",{status:404}));
    });
  }
  store=new AdaptiveCaseStore(path.join(root,"cases"));
  server=createLB103AuthoritativeServer(store);
  await new Promise<void>((resolve,reject)=>{server.once("error",reject);server.listen(0,"127.0.0.1",()=>resolve());});
  url="http://127.0.0.1:"+(server.address() as AddressInfo).port;
},15000);

afterAll(async()=>{
  if(evidenceFolder){
    mkdirSync(evidenceFolder,{recursive:true});
    writeFileSync(path.join(evidenceFolder,"resultados.json"),JSON.stringify(stats,null,2)+"\n");
  }
  if(server) await new Promise<void>((resolve)=>server.close(()=>resolve()));
  if(root) rmSync(root,{recursive:true,force:true});
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("Reto · casos de la Biblioteca con hechos cambiados",()=>{
  it("consulta el mismo front y runtime utilizados por el piloto",async()=>{
    expect((await realFetch(url+"/adaptive")).status).toBe(200);
    expect(await (await realFetch(url+"/api/runtime-version")).json()).toMatchObject({lb103Authoritative:true,productionReady:false});
  });

  it.each([
    [SOFTWARE.id,SOFTWARE.values,/PCAP:/],
    [SERVICE_OPEN.id,SERVICE_OPEN.values,/PCAP:/],
    [MIXED.id,MIXED.values,/Tipo contractual LB103 no soportado: MIXED/],
  ] as const)("identifica el bloqueo real del recorrido para %s",async(key,values,reason)=>{
    const test=putTestCase(key,values);
    const response=await request(test.caseId,"lb103-preflight");
    const result=await response.json();
    stats[key]={type:values.contractType,generationReady:result.generationReady,documents:result.documents,blockers:result.blockers};
    expect(response.status).toBe(200);
    expect(result.generationReady).toBe(false);
    expect(result.blockers.join(" ")).toMatch(reason);
  });

  it("mide si se puede tramitar suministro por necesidades sin modificación prevista",async()=>{
    const test=putTestCase(NEEDS_NO_MOD.id,NEEDS_NO_MOD.values);
    const result=await (await request(test.caseId,"lb103-preflight")).json();
    stats[NEEDS_NO_MOD.id]={generationReady:result.generationReady,blockers:result.completion?.fields.filter((f:{ready:boolean})=>!f.ready)};
    expect(result.generationReady).toBe(false);
    expect(result.completion.fields.find((f:{fieldPath:string})=>f.fieldPath==="execution.plannedModificationRegime")).toMatchObject({ready:false});
  });

  it("genera la variante de limpieza en el motor protegido separado y audita la fidelidad",async()=>{
    const sources=Object.values(SERVICE_STRICT_ASSETS);
    const out=await generateStrictServicePilotPackage({snapshot:strictCleaningVariant(),templateStore:{async get(templateId){const x=sources.find(row=>row.templateId===templateId);return x?{templateId,sourceId:x.sourceId,bytes:Buffer.from(x.base64,"base64")}:null;}}});
    stats["limpieza-motor-protegido"]={ready:out.ready,blockers:out.blockers};
    expect(out.ready,out.blockers.join(" | ")).toBe(true);
    const {documents,manifest}=decodeZip(out.bytes!);
    saveZip("limpieza_motor_protegido",out.bytes!);
    const foundOriginals=documents.flatMap(d=>["Ayamonte","Puebla de Guzmán","174.582,58","296.790,39"].filter(needle=>d.text.includes(needle)).map(needle=>({file:d.name,needle})));
    stats["limpieza-motor-protegido"]={...stats["limpieza-motor-protegido"] as object,foundOriginals,sha256:out.sha256,officialModel:manifest.documents.every((x:{officialModel:boolean})=>x.officialModel)};
    expect(documents).toHaveLength(3);
    expect(documents.every(d=>d.text.includes("18 meses"))).toBe(true);
    expect(manifest.productionReady).toBe(false);
    expect(foundOriginals.some(x=>x.file.startsWith("Memoria")&&x.needle==="Ayamonte")).toBe(true);
    expect(documents.some(d=>d.text.includes("control de vectores trimestral"))).toBe(true);
  });

  it.skipIf(!assets).each([FIRM,NEEDS,NEEDS_SYNC])("materializa y comprueba la variante física $id",async c=>{
    const test=putTestCase(c.id,c.values);
    const raw=await (await request(test.caseId,"lb103-preflight")).json();
    expect(raw.generationReady).toBe(true);
    const rawPreview=await request(test.caseId,"lb120-preview",{snapshotSha256:raw.snapshot.sha256,documentarySelectionSha256:raw.documentarySelection.sha256});
    const rawError=await rawPreview.json();
    stats[c.id]={initialPreflightReady:raw.generationReady,initialPreviewStatus:rawPreview.status,initialBlockers:rawError.blockers};
    expect(rawPreview.status).toBe(409);
    expect(rawError.blockers.join(" ")).toMatch(/modalidad de pago y su descripción/);
    const evidence = new UniversalEvidenceCaseService(store);
    const fieldPath="execution.paymentRegime";
    evidence.declare(test.caseId,{fieldPath,value:"Pagos parciales: "+String(c.values[fieldPath]),sourceId:"REGIMEN_NORMALIZADO_PRUEBA"},"OPERADOR_SIMULADO");
    evidence.validate(test.caseId,fieldPath,"OPERADOR_SIMULADO");
    const pre=await (await request(test.caseId,"lb103-preflight")).json();
    stats[c.id]={...stats[c.id] as object,preflight:pre};
    expect(pre.generationReady,JSON.stringify(pre.completion?.fields.filter((f:{ready:boolean})=>!f.ready))).toBe(true);
    const seals={snapshotSha256:pre.snapshot.sha256,documentarySelectionSha256:pre.documentarySelection.sha256};
    const reply=await request(test.caseId,"lb120-preview",seals);
    const preview=await reply.json();
    stats[c.id]={...stats[c.id] as object,previewStatus:reply.status,preview};
    expect(reply.status,JSON.stringify(preview)).toBe(200);
    const beforeConsent=await request(test.caseId,"lb103-generate",seals);
    expect(beforeConsent.status).toBe(409);
    const review=await request(test.caseId,"lb120-review-package",seals);
    expect(review.status,review.ok?undefined:await review.clone().text()).toBe(200);
    const bytes=Buffer.from(await review.arrayBuffer());
    const report=decodeZip(bytes);
    saveZip(c.id,bytes);
    const consentResponse=await request(test.caseId,"lb120-consent",{
      ...seals,packageSha256:preview.packageSha256,factsAndDecisionsConfirmed:true,legalGroundsConfirmed:true,crossDocumentConsistencyConfirmed:true,
      officialPcapIntegrityConfirmed:true,memoryAndPptStructureConfirmed:true,noCriticalBlockersConfirmed:true,
      finalStatement:"Aceptación ficticia de un caso de prueba. No tiene valor administrativo ni permite su publicación.",
    });
    const consent=await consentResponse.json();
    expect(consentResponse.status,JSON.stringify(consent)).toBe(200);
    const svc=new UniversalEvidenceCaseService(store);
    svc.declare(test.caseId,{fieldPath:"closure.finalConsentRecord",value:consent.record,sourceId:"CIERRE_SIMULADO"},consent.record.reviewerId);
    svc.validate(test.caseId,"closure.finalConsentRecord",consent.record.reviewerId);
    const final=await request(test.caseId,"lb103-generate",seals);
    expect(final.status,final.ok?undefined:await final.clone().text()).toBe(200);
    const finalBytes=Buffer.from(await final.arrayBuffer());
    const originalResidue=report.documents.flatMap(d=>["Bloc de notas","CONTR/2026/240267","Servicio Andaluz de Empleo","entrega única","una única entrega"].filter(needle=>d.text.toLowerCase().includes(needle.toLowerCase())).map(needle=>({file:d.name,needle})));
    const documentChecks=report.documents.map(d=>({file:d.name,sha256:d.sha256,object:d.text.includes(c.title),newReferences:["FERR-01","FERR-02"].filter(x=>d.text.includes(x)),deliveryTexts:[
      "Dos remesas","Pedidos sucesivos","Segunda remesa","pedidos conformados",
    ].filter(x=>d.text.toLowerCase().includes(x.toLowerCase()))}));
    const pcapText=report.documents.find(d=>d.name.startsWith("PCAP"))!.text;
    const pptText=report.documents.find(d=>d.name.startsWith("PPT"))!.text;
    const annexI=pcapText.slice(pcapText.indexOf("Especificaciones del objeto del contrato:"),pcapText.indexOf("Lugar de entrega del suministro:"));
    const offerStart=pcapText.indexOf("ANEXO V MODELO DE PROPOSICIÓN ECONÓMICA (SOBRE");
    const offerEnd=pcapText.indexOf("ANEXO VI",offerStart+10);
    expect(offerStart).toBeGreaterThan(0);
    const annexV=pcapText.slice(offerStart,offerEnd);
    const editorialChecks={
      annexIItemRows: annexI.includes("Caja de tacos y tornillos"),
      annexVItemRows: annexV.includes("Caja de tacos y tornillos"),
      annexVTitleFilled: !/TÍTULO:\s*_+/i.test(annexV),
      annexVWorksResidue: /proyecto cuyas obras/i.test(annexV),
      annexVDuplicateText: /por la cantidad de p\s*or la cantidad de/i.test(annexV),
      contradictorySupplyMode: c.values["economic.needsBasedContractDa33"]===true &&
        pptText.includes("Suministro ordinario con cantidades determinadas y precio global"),
    };
    stats[c.id]={
      initialPreflightReady:raw.generationReady,initialPreviewStatus:rawPreview.status,initialBlockers:rawError.blockers,
      budget:{net:c.net,vat:c.tax,gross:c.gross,ve:c.values["economic.legalEstimatedValueCents"]},previewStatus:200,reviewStatus:200,
      finalStatus:200,sameBytes:bytes.equals(finalBytes),sha256:hash(bytes),documentChecks,originalResidue,editorialChecks,
    };
    expect(report.documents).toHaveLength(3);
    expect(report.documents.every(d=>d.text.includes(c.title))).toBe(true);
    expect(hash(bytes)).toBe(preview.packageSha256);
    expect(finalBytes.equals(bytes)).toBe(true);
    if(c.id===FIRM.id) expect(editorialChecks).toMatchObject({annexIItemRows:false,annexVItemRows:false,annexVTitleFilled:false,annexVWorksResidue:true,annexVDuplicateText:true});
    if(c.id===NEEDS.id) expect(editorialChecks).toMatchObject({annexVItemRows:true,contradictorySupplyMode:true});
    if(c.id===NEEDS_SYNC.id) expect(editorialChecks).toMatchObject({annexVItemRows:true,contradictorySupplyMode:false});
    for(const document of preview.documents)expect(report.documents.find(item=>item.name===document.fileName)?.sha256).toBe(document.sha256);
  },30000);
});
