/* After npm run build; requires playwright-core and Chromium. Uses a local
 * persisted fictional service and the actual /adaptive page and matrix API. */
import {createRequire} from "node:module";
import {mkdtemp,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import assert from "node:assert/strict";
const dir=await mkdtemp(join(tmpdir(),"contrata-location-"));
Object.assign(process.env,{CONTRATA_IA_AUTH_REQUIRED:"0",CONTRATA_IA_SERVICE_ASA_DRAFT:"1",CONTRATA_IA_DATA_DIR:dir});
delete process.env.CONTRATA_IA_PERSISTENCE_URL;
delete process.env.CONTRATA_IA_PERSISTENCE_TOKEN;
const {chromium}=process.env.CONTRATA_PLAYWRIGHT_MODULE?createRequire(import.meta.url)(process.env.CONTRATA_PLAYWRIGHT_MODULE):await import("playwright-core");
const {AdaptiveCaseStore}=await import("../dist/infrastructure/operations/lb7/AdaptiveCaseStore.js");
const {createLB103AuthoritativeServer}=await import("../dist/interfaces/lb103/LB103AuthoritativeServer.js");
const store=new AdaptiveCaseStore(join(dir,"adaptive-cases"));
const server=createLB103AuthoritativeServer(store);
const at=new Date().toISOString();
const sites="technical.executionLocations",locality="technical.executionLocality";
const values={contractType:"SERVICE",procedure:"ABIERTO_SIMPLIFICADO_ABREVIADO","economic.fundingSource":"AUTOFINANCED","lots.divisionIntoLots":false,object:"Mantenimiento ficticio de climatización de centros municipales"};
const original=store.create();
function setEvidence(extra){
 const evidence=Object.fromEntries(Object.entries({...values,...extra}).map(([key,value])=>[key,{key,value,status:"HUMAN_VALIDATED",sources:[],humanValidationRequired:true,humanValidated:true,humanValidation:{by:"simulación",at}}]));
 store.restore({...original,universalEvidence:evidence});return evidence;
}
await new Promise(r=>server.listen(0,"127.0.0.1",r));
let browser;
try{
 browser=await chromium.launch({executablePath:process.env.CONTRATA_CHROMIUM??"/usr/bin/chromium",headless:true,args:["--no-sandbox"]});
 const page=await browser.newPage({viewport:{width:1440,height:950}});
 const url="http://127.0.0.1:"+server.address().port;
 await page.addInitScript(id=>localStorage.setItem("contrataIaAdaptiveCaseId",id),original.caseId);
 const expected=[
  {name:"centros y localidad pendientes",extra:{},blocks:["lb117","lb120"],paths:[sites,locality]},
  {name:"solo centros pendientes",extra:{[locality]:"Sevilla"},blocks:["lb117"],paths:[sites]},
  {name:"solo localidad pendiente",extra:{[sites]:["Centro ficticio A"]},blocks:["lb120"],paths:[locality]},
  {name:"ambos validados",extra:{[sites]:["Centro ficticio A"],[locality]:"Sevilla"},blocks:[],paths:[]},
 ];
 for(const item of expected){
  const before=setEvidence(item.extra);
  await page.goto(url+"/adaptive",{waitUntil:"domcontentloaded"});
  const row=page.locator('[data-matrix-row="pcap:locations"]');
  await page.locator("#lb121MatrixState").waitFor();
  await page.waitForTimeout(500);
  assert.equal(await page.evaluate(()=>localStorage.getItem("contrataIaAdaptiveCaseId")),original.caseId);
  await page.locator("#lb121MatrixState").selectOption("ALL");
  const all=page.locator("[data-matrix-all]");if(await all.count())await all.click();

  await row.waitFor();await row.locator("summary").click();
  const buttons=row.locator("button[data-evidence-path]");
  assert.deepEqual(await buttons.evaluateAll(xs=>xs.map(x=>x.dataset.epigraphBlock)),item.blocks,item.name);
  assert.deepEqual(await buttons.evaluateAll(xs=>xs.map(x=>x.dataset.evidencePath)),item.paths,item.name);
  if(!item.paths.length)assert.equal(await row.getByText("Validado",{exact:true}).count(),1);
  assert.deepEqual(store.get(original.caseId).universalEvidence,before,"La consulta no cambia evidencia");
  console.log("OK",item.name);
 }
}finally{await browser?.close();await new Promise(r=>server.close(r));await rm(dir,{recursive:true,force:true});}
