/* Regression of an older, fully prepared supply case reopened from D20.
   Run after npm run build; requires Playwright, Chromium and pinned ODT source assets. */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { mkdtemp, mkdir, readFile, rm } from "node:fs/promises";
import { readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
const assets=process.env.CONTRATA_SUPPLY_TEST_ASSETS;
if(!assets)throw Error("Indique CONTRATA_SUPPLY_TEST_ASSETS con pcap-self.odt, pcap-eu.odt, MEMORIA.odt y PPT.odt acreditados.");
const work=await mkdtemp(join(tmpdir(),"contrata-supply-residual-browser-")),out=process.env.CONTRATA_SUPPLY_TEST_OUT??work;
await mkdir(out,{recursive:true});
Object.assign(process.env,{CONTRATA_IA_AUTH_REQUIRED:"0",CONTRATA_IA_DATA_DIR:work});
delete process.env.CONTRATA_IA_PERSISTENCE_URL;delete process.env.CONTRATA_IA_PERSISTENCE_TOKEN;
const mod=async(p)=>import(pathToFileURL(join(process.cwd(),"dist",p)));
const {NEW_SUPPLY_VALUES}=await mod("application/universal/LB103SyntheticNewCaseFixture.js");
const {AdaptiveCaseStore}=await mod("infrastructure/operations/lb7/AdaptiveCaseStore.js");
const {LB103_SUPPLY_CURRENT_RUNTIME_ASSETS}=await mod("application/intake/lb94/HttpPersistedTemplateAssetStore.js");
const {createLB103AuthoritativeServer}=await mod("interfaces/lb103/LB103AuthoritativeServer.js");
const {readOdtZip}=await mod("application/intake/lb23/OdtPackageCodec.js");
const {chromium}=process.env.CONTRATA_PLAYWRIGHT_MODULE?createRequire(import.meta.url)(process.env.CONTRATA_PLAYWRIGHT_MODULE):await import("playwright-core");
const sha=(bytes)=>createHash("sha256").update(bytes).digest("hex"), payloads=new Map();
for(const descriptor of LB103_SUPPLY_CURRENT_RUNTIME_ASSETS){
  const file=descriptor.kind==="PCAP"?(descriptor.templateId.includes("EU_FUNDS")?"pcap-eu.odt":"pcap-self.odt"):descriptor.templateId.includes("LB105-SUPPLY-CANONICAL")?descriptor.kind+".odt":null;
  if(!file)continue;
  const bytes=readFileSync(join(assets,file));assert.equal(sha(bytes),descriptor.sha256,"Activo no acreditado: "+file);
  payloads.set(descriptor.templateId,{templateId:descriptor.templateId,kind:descriptor.kind,mediaType:"application/vnd.oasis.opendocument.text",sha256:descriptor.sha256,styleFingerprint:descriptor.styleFingerprint,provenance:{role:descriptor.provenanceRole},contentBase64:bytes.toString("base64"),byteLength:bytes.length});
}
// Substitute storage transport only; the bytes, server routes, preflight,
// rendering, hashes, document rules and browser UI are the actual runtime.
process.env.CONTRATA_IA_PERSISTENCE_URL="https://fixture.invalid";process.env.CONTRATA_IA_PERSISTENCE_TOKEN="solo-prueba-local";
const originalFetch=globalThis.fetch;globalThis.fetch=(input,init)=>{
 const uri=String(input);if(!uri.startsWith("https://fixture.invalid/"))return originalFetch(input,init);
 const payload=payloads.get(decodeURIComponent(uri.split("/").at(-1)));return Promise.resolve(payload?Response.json(payload):new Response("",{status:404}));
};
const store=new AdaptiveCaseStore(join(work,"adaptive-cases")),caseId="EXP-SIM-ANTERIOR-SUMINISTRO",date="2026-12-27T12:00:00.000Z";
const old=structuredClone(NEW_SUPPLY_VALUES["administrative.pcapAnnexIResidualDecisions"]);delete old.equalPayPenalties;
const field=(key,value)=>({key,value,status:"HUMAN_VALIDATED",humanValidated:true,humanValidationRequired:true,humanValidation:{by:"REVISOR_SIMULADO",at:date},sources:[{kind:"USER_INPUT",sourceId:"PRUEBA_SIN_VALIDEZ_ADMINISTRATIVA"}]});
const values={...NEW_SUPPLY_VALUES,"administrative.pcapAnnexIResidualDecisions":old,
 "administrative.promotingUnit":"Unidad ficticia de simulación", "administrative.competenceBasis":"Norma de competencia ficticia, no aplicable a expediente real.",
 "criteria.abnormallyLowTenderParameters":"En la prueba se compara una baja superior al 20 % respecto de la media; solo presunción y audiencia, no exclusión automática.",
 "technical.verificationMethods":"Cotejar recuento y referencias con albarán y pedido; revisar integridad de cada embalaje.",
 "technical.accessibilityRegime":"Referencias legibles en el envase. No se restringe la oferta a una marca.",
 "technical.equivalenceRegime":"Se admiten referencias equivalentes si acreditan las prestaciones y dimensiones.",
 "execution.contractManagerFunctions":"Supervisar la entrega, registrar incidencias y conformar las entregas comprobadas."};
store.restore({caseId,createdAt:date,updatedAt:date,answers:{__lb103:{contractType:"SUPPLY",phase:"READY_FOR_DOCUMENT_GENERATION",decisions:{}},__lb119:{status:"HUMAN_VALIDATED"}},universalEvidence:Object.fromEntries(Object.entries(values).map(([k,v])=>[k,field(k,v)]))});
const server=createLB103AuthoritativeServer();await new Promise(r=>server.listen(0,"127.0.0.1",r));
const url="http://127.0.0.1:"+server.address().port;
let browser;
try{
 const pre=await (await originalFetch(url+"/api/adaptive/cases/"+caseId+"/lb103-preflight")).json();assert.ok(pre.generationReady,JSON.stringify(pre.completion?.fields.filter(f=>!f.ready)||pre.blockers));
 browser=await chromium.launch({executablePath:process.env.CONTRATA_CHROMIUM??"/usr/bin/chromium",headless:true,args:["--no-sandbox"]});
 const page=await browser.newPage({viewport:{width:1440,height:950},acceptDownloads:true});page.setDefaultTimeout(15000);
 const failures=[];page.on("pageerror",error=>failures.push(error.message));page.on("response",async r=>{if(r.status()>=400&&r.url().includes("/api/"))console.log("HTTP",r.status(),r.url().replace(url,""),(await r.text().catch(()=>"")).slice(0,200));});
 await page.goto(url+"/adaptive",{waitUntil:"domcontentloaded"});
 await page.locator("#adaptiveCaseId").fill(caseId);await page.locator("#loadAdaptiveCase").click();
 await page.waitForFunction(id=>localStorage.getItem("contrataIaAdaptiveCaseId")===id,caseId);
 await page.locator("#lb120Preview").waitFor({state:"visible"});
 const previewResponse=()=>page.waitForResponse(r=>r.url().endsWith("/lb120-preview")&&r.request().method()==="POST");
 const first=previewResponse();await page.locator("#lb120Preview").click();const draft=await (await first).json();assert.equal(draft.legalOverlay.status,"APPLIED_PENDING_PENALTIES");
 await page.locator("#lb120ReviewEqualPay").waitFor({state:"visible"});assert.equal(await page.locator("#lb120Consent").isVisible(),false);
 await page.locator("#lb120ReviewEqualPay").click();
 const pen=page.locator('[data-decision="equalPayPenalties"]');await pen.waitFor({state:"visible"});
 assert.equal(await pen.inputValue(),"");const prior=page.locator('[data-decision="objectSpecification"]');assert.equal(await prior.inputValue(),old.objectSpecification);
 await page.screenshot({path:join(out,"suministro_revision_retributiva.png")});
 const validated="1\n3\nSe distingue una omisión documental puntual subsanable de una infracción grave o reiterada acreditada, según su incidencia en la ejecución de esta simulación.\nLa persona responsable comprobará información agregada y declaraciones pertinentes al inicio y tras incidencias, solicitando subsanación documentada si procede.";
 await pen.fill(validated);console.log("Grupo inicial",await page.locator('[data-residual-group]:visible').getAttribute("data-residual-group"));
 for(let i=0;i<8;i++){const next=page.locator('[data-residual-next]:visible');if(await next.count()===0)break;const visibleGroup=page.locator('[data-residual-group]:visible');const group=await visibleGroup.getAttribute("data-residual-group");console.log("Avanza desde",group);await next.click();await page.waitForTimeout(100);const newGroup=await visibleGroup.getAttribute("data-residual-group");if(newGroup===group){throw Error("No avanzó el apartado "+group+": "+await visibleGroup.locator("[data-residual-step-status]").innerText()+" · Controles vacíos: "+JSON.stringify(await visibleGroup.locator("[data-decision]:visible").evaluateAll(els=>els.filter(e=>!e.value.trim()).map(e=>e.dataset.decision))));}}
 await page.locator("#lb103SaveDocument").waitFor({state:"visible"});await page.locator("#lb103SaveDocument").click();
 // The old package is invalidated on explicit save, not merely on opening the edit.
 await page.waitForFunction(()=>!document.getElementById("lb120DownloadReview")&&!!document.getElementById("lb120Preview"));
 const afterSave=store.get(caseId).universalEvidence["administrative.pcapAnnexIResidualDecisions"].value;
 assert.equal(afterSave.equalPayPenalties,validated);for(const [key,value] of Object.entries(old))assert.equal(afterSave[key],value,"Se preserva la anterior decisión validada: "+key);
 const second=previewResponse();await page.locator("#lb120Preview").click();const updated=await (await second).json();
 assert.equal(updated.legalOverlay.status,"APPLIED_VALIDATED_PENALTIES");assert.notEqual(updated.packageSha256,draft.packageSha256);
 assert.equal(updated.finalizationBlockers.some(x=>/falta validar la penalidad obligatoria por igualdad y transparencia/i.test(x)),false);
 const download=page.waitForEvent("download");await page.locator("#lb120DownloadReview").click();const file=await download;await file.saveAs(join(out,"Suministro_Revision_AnexoI_NO_PUBLICABLE.zip"));
 const bytes=await readFile(join(out,"Suministro_Revision_AnexoI_NO_PUBLICABLE.zip"));assert.equal(sha(bytes),updated.packageSha256);
 const entries=readOdtZip(bytes),manifest=JSON.parse(Buffer.from(entries.find(e=>e.name==="manifest.json").bytes).toString());
 assert.equal(manifest.legalOverlay.status,"APPLIED_VALIDATED_PENALTIES");assert.equal(entries.filter(x=>x.name.endsWith(".odt")).length,3);
 assert.ok(!store.get(caseId).universalEvidence["closure.finalConsentRecord"]);
 console.log(JSON.stringify({caseId,oldDraft:draft.packageSha256,newDraft:updated.packageSha256,legalOverlay:manifest.legalOverlay.status,remainingBlockers:updated.finalizationBlockers,pageErrors:failures},null,2));
}finally{await browser?.close();await new Promise(r=>server.close(r));globalThis.fetch=originalFetch;await rm(work,{recursive:true,force:true});}
