import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync } from "node:fs";
import type { AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { readOdtZip } from "../src/application/intake/lb23/OdtPackageCodec";
import { LB103_SUPPLY_CURRENT_RUNTIME_ASSETS } from "../src/application/intake/lb94/HttpPersistedTemplateAssetStore";
import { generateStrictServicePilotPackage } from "../src/application/intake/lb102/StrictServicePilotPackageGenerator";
import { UniversalEvidenceCaseService } from "../src/application/intake/lb53/UniversalEvidenceCaseService";
import { type EvidenceField } from "../src/domain/expediente/EvidenceField";
import { AdaptiveCaseStore } from "../src/infrastructure/operations/lb7/AdaptiveCaseStore";
import { createLB103AuthoritativeServer } from "../src/interfaces/lb103/LB103AuthoritativeServer";
import { FIRM, MIXED, NEEDS, NEEDS_EU, NEEDS_NO_MOD, NEEDS_SYNC, SERVICE_OPEN, SOFTWARE, strictCleaningVariant } from "./fixtures/contrata-reto-real-variants";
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
    for(const d of LB103_SUPPLY_CURRENT_RUNTIME_ASSETS) {
      const file=d.kind==="PCAP"?(d.templateId.includes("EU_FUNDS")?"pcap-eu.odt":"pcap-self.odt"):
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

  it("no permite cerrar una DA 33.ª con la modalidad técnica de cantidades firmes",async()=>{
    const test=putTestCase(NEEDS.id,NEEDS.values);
    const control=await (await request(test.caseId,"lb103-preflight")).json();
    stats[NEEDS.id]={generationReady:control.generationReady,blockers:control.completion?.blockers};
    expect(control.generationReady).toBe(false);
    expect(control.completion.fields.find((f:{fieldPath:string})=>f.fieldPath==="technical.supplyVariant")).toMatchObject({ready:false});
  });

  it("avisa de un pago ambiguo antes de intentar renderizar el PCAP",async()=>{
    const test=putTestCase("pago-pendiente",{...FIRM.values,"execution.paymentRegime":"Se procederá al abono tras las verificaciones."});
    const control=await (await request(test.caseId,"lb103-preflight")).json();
    expect(control.generationReady).toBe(false);
    expect(control.completion.fields.find((f:{fieldPath:string})=>f.fieldPath==="execution.paymentRegime")).toMatchObject({ready:false});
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

  // Referente: CONTR/2026/137523 (Junta, papelería en tres lotes). El ensayo usa solo dos y cantidades firmes.
  // Datos, entidades y precios de esta variante son ficticios.
  it.skipIf(!assets)("papelería de dos lotes: conserva partidas y tramita el PCAP en D20", async()=>{
    const names=["Material general", "Papelería corporativa"];
    const rows=[
      {reference:"PAP-01",description:"Caja de sobres",quantity:120,unit:"caja",unitPriceCents:3000,technicalDescription:"Caja con 200 sobres C5 de papel reciclado.",lot:names[0]},
      {reference:"PAP-02",description:"Paquete de carpetas",quantity:80,unit:"paquete",unitPriceCents:6000,technicalDescription:"Paquete de 20 carpetas A4, con impresión a una tinta.",lot:names[1]},
    ];
    const lotValues=rows.map((entry,i)=>{
      const net=entry.quantity*entry.unitPriceCents;
      return {id:"LOTE-"+(i+1),name:sourceField("name",entry.lot),cpv:sourceField("cpv",i===0?"30199230-1":"30199500-5"),baseTenderBudgetCents:sourceField("baseTenderBudgetCents",net),estimatedValueCents:sourceField("estimatedValueCents",net)};
    });
    const newTest=putTestCase("papeleria-dos-lotes",{
      ...FIRM.values, object:"Suministro de papelería general y corporativa para una delegación simulada",cpvMain:"30192000-1",
      need:"Se requiere material diferenciado para operaciones ordinarias y presentación externa.",
      "lots.divisionIntoLots":true, "lots.lots":lotValues, "lots.maxOfferableLots":2,"lots.maxAwardableLots":2,
      baseTenderBudgetCents:840000,"economic.initialVatAmountCents":176400,"economic.initialPblVatIncludedCents":1016400,
      "economic.legalEstimatedValueCents":840000,"economic.unitPrices":rows,
      "economic.annualityBudgetRows":[{year:2027,amountCents:1016400,vatIncluded:true,budgetApplication:"APLICACIÓN SIMULADA"}],
      "economic.pblCostBreakdown":[{concept:"Costes directos de bienes y entrega de los lotes",amountExVatCents:790000},{concept:"Costes indirectos de gestión",amountExVatCents:50000}],
      "technical.technicalPurpose":"Reponer sobres C5 y carpetas A4.", "technical.technicalRequirements":"Se comprobarán formatos, impresión y contenido por envase.",
      "technical.verificationMethods":"Se cotejará albarán y pedido y se comprobará una muestra por referencia.",
      "execution.performanceMonitoringRegime":"Cada lote se recibe por separado; se deja constancia de las incidencias.",
      "execution.receiptAndAcceptanceRegime":"Comprobación de las cantidades, formatos y referencias.",
      "execution.paymentRegime":"Abonos por remesas recibidas de conformidad, según factura independiente por lote.",
      "administrative.pcapAnnexIResidualDecisions":{
        ...FIRM.values["administrative.pcapAnnexIResidualDecisions"] as object,
        objectSpecification:"200 envases de papelería: 120 cajas y 80 paquetes.",
        totalUnits:"200",totalAmount:"8.400,00",lotsDescription:"Dos lotes: material general y papelería corporativa.",
        lot1:names[0],lot2:names[1],maxOfferableLots:"2",maxAwardableLots:"2",
      },
    });
    const pre=await (await request(newTest.caseId,"lb103-preflight")).json();
    expect(pre.generationReady,JSON.stringify(pre.blockers)).toBe(true);
    const seals={snapshotSha256:pre.snapshot.sha256,documentarySelectionSha256:pre.documentarySelection.sha256};
    const res=await request(newTest.caseId,"lb120-review-package",seals);
    const payload=Buffer.from(await res.arrayBuffer());
    expect(res.status,res.ok?undefined:payload.toString()).toBe(200);
    const {documents}=decodeZip(payload);
    const pcap=documents.find(d=>d.name.startsWith("PCAP"))!.text;
    const annexV=pcap.slice(pcap.indexOf("ANEXO V MODELO DE PROPOSICIÓN ECONÓMICA (SOBRE"));
    for(const entry of rows){
      expect(pcap).toContain(entry.description);
      expect(annexV).toContain(entry.description);
      expect(pcap).toContain(entry.lot);
    }
    expect(annexV).toContain("por cada lote al que licite. No se admitirá una oferta que supere el presupuesto de licitación del lote correspondiente.");
    expect(annexV).not.toContain("solamente podrá presentar una proposición económica,");
    saveZip("papeleria_dos_lotes",payload);
  },30000);

  it.skipIf(!assets)("el No genérico no omite la actualización jurídica y el dato pendiente no permite consentimiento",async()=>{
    const residual={...FIRM.values["administrative.pcapAnnexIResidualDecisions"] as Record<string,unknown>};
    delete residual.equalPayPenalties;
    const test=putTestCase("igualdad-retributiva-pendiente",{...FIRM.values,
      "administrative.pcapAnnexIResidualDecisions":residual,
      "administrative.promotingUnit":"Unidad promotora ficticia de la prueba",
      "administrative.competenceBasis":"Título competencial simulado SIM-COMP, sin valor administrativo."});
    expect(residual.environmentalSocialPenalty).toBe("No");
    const pre=await (await request(test.caseId,"lb103-preflight")).json();
    expect(pre.generationReady).toBe(true);
    const seals={snapshotSha256:pre.snapshot.sha256,documentarySelectionSha256:pre.documentarySelection.sha256};
    const p=await request(test.caseId,"lb120-preview",seals);
    const preview=await p.json();expect(p.status,JSON.stringify(preview)).toBe(200);
    expect(preview.editorialReview.mode).toBe("DRAFT");
    expect(preview.finalizationBlockers.join(" ")).toContain("igualdad y transparencia retributiva");
    const review=await request(test.caseId,"lb120-review-package",seals);
    const bytes=Buffer.from(await review.arrayBuffer());
    expect(review.status,review.ok?undefined:bytes.toString()).toBe(200);
    const report=decodeZip(bytes),pcap=report.documents.find(d=>d.name.startsWith("PCAP"))!;
    expect(pcap.text).toContain("Igualdad y transparencia retributiva durante la ejecución");
    expect(pcap.text).toContain("artículo 211.1.j LCSP");
    expect(pcap.text).toContain("Pendiente: validar las cuantías");
    expect(pcap.text).not.toContain("Menor gravedad:");
    expect(report.manifest.legalOverlay.status).toBe("APPLIED_PENDING_PENALTIES");
    const reply=await request(test.caseId,"lb120-consent",{...seals,packageSha256:preview.packageSha256,
      factsAndDecisionsConfirmed:true,legalGroundsConfirmed:true,crossDocumentConsistencyConfirmed:true,
      officialPcapIntegrityConfirmed:true,memoryAndPptStructureConfirmed:true,noCriticalBlockersConfirmed:true,
      finalStatement:"Prueba negativa: no procede la aceptación."});
    expect(reply.status).toBe(409);
    saveZip("igualdad-retributiva-pendiente",bytes);
  },30000);

  it.skipIf(!assets).each([FIRM,NEEDS_SYNC, NEEDS_EU])("materializa y comprueba la variante física $id",async c=>{
    // The test simulates explicitly validated facts; the final editorial gate must
    // not be bypassed simply because the older fixtures omitted these values.
    const values:Record<string,unknown>={...c.values,"administrative.promotingUnit":"Unidad promotora de ensayo, sin valor administrativo","administrative.competenceBasis":"Título competencial simulado SIM-COMP, sin valor administrativo."};
    if(values["economic.fundingSource"]==="EU_FUNDS")values["administrative.pcapAnnexIResidualDecisions"]={...values["administrative.pcapAnnexIResidualDecisions"] as object,euFundName:"Programa FEDER de Andalucía 2021-2027",euManagementMode:"SHARED_ANDALUCIA",euOperationReference:"SIM-RES-FEDER-002"};
    const test=putTestCase(c.id,values);
    const pre=await (await request(test.caseId,"lb103-preflight")).json();
    stats[c.id]={...stats[c.id] as object,preflight:pre};
    expect(pre.generationReady,JSON.stringify(pre.completion?.fields.filter((f:{ready:boolean})=>!f.ready))).toBe(true);
    const seals={snapshotSha256:pre.snapshot.sha256,documentarySelectionSha256:pre.documentarySelection.sha256};
    const reply=await request(test.caseId,"lb120-preview",seals);
    const preview=await reply.json();
    stats[c.id]={...stats[c.id] as object,previewStatus:reply.status,preview};
    expect(reply.status,JSON.stringify(preview)).toBe(200);
    expect(preview.editorialReview).toMatchObject({mode:"FINAL",pendingFields:[]});
    expect(preview.finalizationBlockers.join(" ")).not.toContain("igualdad y transparencia retributiva");
    const beforeConsent=await request(test.caseId,"lb103-generate",seals);
    expect(beforeConsent.status).toBe(409);
    const review=await request(test.caseId,"lb120-review-package",seals);
    expect(review.status,review.ok?undefined:await review.clone().text()).toBe(200);
    const bytes=Buffer.from(await review.arrayBuffer());
    const report=decodeZip(bytes);
    expect(report.manifest.legalOverlay.status).toBe("APPLIED_VALIDATED_PENALTIES");
    expect(report.documents.find(d=>d.name.startsWith("PCAP"))!.text).toContain("artículo 211.1.j LCSP");
    expect(report.documents.find(d=>d.name.startsWith("PCAP"))!.text).toContain("Menor gravedad: 1 %");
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
    expect(pptText).toMatch(/Comprobación de esta referencia: aplicar el método común de verificación|Comprobación específica:/u);
    if(values["economic.fundingSource"]==="EU_FUNDS"){
      const memoryText=report.documents.find(d=>d.name.startsWith("Memoria"))!.text;
      expect(memoryText).toContain("Programa FEDER de Andalucía 2021-2027");
      expect(memoryText).toContain("Gestión compartida");
      expect(memoryText).toContain("SIM-RES-FEDER-002");
    }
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
      budget:{net:c.net,vat:c.tax,gross:c.gross,ve:c.values["economic.legalEstimatedValueCents"]},previewStatus:200,reviewStatus:200,
      finalStatus:200,sameBytes:bytes.equals(finalBytes),sha256:hash(bytes),documentChecks,originalResidue,editorialChecks,
    };
    expect(report.documents).toHaveLength(3);
    expect(preview.documents.find((d:{kind:string})=>d.kind==="PCAP").provenance).toContain("2026-10-16");
    expect(report.documents.every(d=>d.text.includes(c.title))).toBe(true);
    expect(hash(bytes)).toBe(preview.packageSha256);
    expect(finalBytes.equals(bytes)).toBe(true);
    expect(editorialChecks).toEqual({annexIItemRows:true,annexVItemRows:true,annexVTitleFilled:true,annexVWorksResidue:false,annexVDuplicateText:false,contradictorySupplyMode:false});
    for(const document of preview.documents)expect(report.documents.find(item=>item.name===document.fileName)?.sha256).toBe(document.sha256);
  },60000);
});
