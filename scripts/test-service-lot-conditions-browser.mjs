/* Browser exercise of the real D20 screen with deliberately asymmetric lot facts.
 * Test fixture only; no production requests. After npm run build. */
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {mkdtemp,readFile,mkdir,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {createRequire} from "node:module";
import {pathToFileURL} from "node:url";
const fixture=JSON.parse(await readFile("tests/fixtures/service-lot-lentisco.json","utf8"));
const terms=JSON.parse(await readFile("tests/fixtures/service-lot-lentisco-conditions.json","utf8"));
const asset=process.env.CONTRATA_SERVICE_ASA_ODT;if(!asset)throw Error("Falta plantilla oficial.");
const dir=await mkdtemp(join(tmpdir(),"contrata-lot-browser-")),out=process.env.CONTRATA_LOT_FORM_OUT??dir;
await mkdir(out,{recursive:true});
Object.assign(process.env,{CONTRATA_IA_AUTH_REQUIRED:"0",CONTRATA_IA_SERVICE_ASA_DRAFT:"1",CONTRATA_IA_DATA_DIR:dir});
delete process.env.CONTRATA_IA_PERSISTENCE_URL;delete process.env.CONTRATA_IA_PERSISTENCE_TOKEN;
const {chromium}=process.env.CONTRATA_PLAYWRIGHT_MODULE?createRequire(import.meta.url)(process.env.CONTRATA_PLAYWRIGHT_MODULE):await import("playwright-core");
const {createLB103AuthoritativeServer}=await import(pathToFileURL(join(process.cwd(),"dist/interfaces/lb103/LB103AuthoritativeServer.js")));
const {readOdtZip}=await import(pathToFileURL(join(process.cwd(),"dist/application/intake/lb23/OdtPackageCodec.js")));
const server=createLB103AuthoritativeServer(undefined,()=>readFile(asset));let browser;
try{
 await new Promise((ok,fail)=>{server.once("error",fail);server.listen(0,"127.0.0.1",ok);});
 browser=await chromium.launch({executablePath:process.env.CONTRATA_CHROMIUM??"/usr/bin/chromium",headless:true,args:["--no-sandbox"]});
 const page=await browser.newPage({acceptDownloads:true});page.setDefaultTimeout(15000);
 const errors=[];page.on("pageerror",err=>errors.push(err.message));
 const origin="http://127.0.0.1:"+server.address().port;
 await page.goto(origin+"/adaptive",{waitUntil:"domcontentloaded"});
 await page.locator("#newAdaptiveCase").click();
 await page.waitForFunction(()=>localStorage.getItem("contrataIaAdaptiveCaseId")?.startsWith("EXP-"));
 const id=await page.evaluate(()=>localStorage.getItem("contrataIaAdaptiveCaseId")),prefix=origin+"/api/adaptive/cases/"+id,universal=prefix+"/universal-evidence",review=prefix+"/lb120-service-review";
 async function set(k,value){
  let r=await page.request.put(universal,{data:{fieldPath:k,value,sourceId:"SIMULACION_BROWSER"}});
  assert.equal(r.status(),200,await r.text());
  r=await page.request.post(universal+"/validate",{data:{fieldPath:k}});assert.equal(r.status(),200,await r.text());
 }
 for(const [k,v] of Object.entries(fixture.facts))await set(k,v);
 await page.locator("#serv-d20-open").click();
 const form=page.locator("#serv-d20-lot-offers");await form.waitFor();
 const original=await page.request.get(review).then(r=>r.json());
 assert.equal(original.compatible,false);assert.equal(original.lotOffers.available,true);
 const denial=await page.request.post(review+"/lot-offer-forms",{data:{revision:original.revision}});assert.equal(denial.status(),409);
 const {maxOfferableLots,maxAwardableLots,restrictionJustification,allocationRule,rows}=fixture.review;
 async function fill(scope,key,v){const el=scope.locator('[data-field="'+key+'"]');if(await el.evaluate(n=>n.tagName)==="SELECT")await el.selectOption(String(v));else await el.fill(String(v));}
 for(const [k,v] of Object.entries({maxOfferableLots,maxAwardableLots,restrictionJustification,allocationRule,integratedOffers:"No"}))await fill(form,k,v);
 const lots=form.locator(":scope > fieldset");
 for(let i=0;i<rows.length;i++){
  const lot=lots.nth(i),components=rows[i].components;
  for(let j=0;j<components.length;j++){
   if(j)await lot.getByRole("button",{name:"Añadir prestación"}).click();
   const c=components[j],row=lot.locator("fieldset").nth(j);
   await fill(row,"label",c.label);await fill(row,"mode",c.mode);await fill(row,"paymentCondition",c.paymentCondition);
   if(c.mode==="FIXED")await fill(row,"amountCents",c.amountCents/100);
   else {await fill(row,"quantity",c.quantity);await fill(row,"unit",c.unit);await fill(row,"rateCents",c.rateCents/100);}
  }
 }
 const save=page.locator("#serv-d20-lot-save"),check=page.locator("#serv-d20-lot-confirm"),download=page.locator("#serv-d20-lot-download");
 assert.equal(await download.isDisabled(),true);
 // One-cent error must identify only the affected lot.
 await fill(lots.nth(1).locator("fieldset").first(),"amountCents","16250.01");
 await check.check();await save.click();await form.getByText(/Lote 2.*base sin IVA/).waitFor();
 assert.equal(await download.isDisabled(),true);
 await fill(lots.nth(1).locator("fieldset").first(),"amountCents","16250");
 await check.check();await save.click();await form.getByText(/Fichas económicas validadas/).waitFor();
 assert.equal(await download.isDisabled(),false);
 const next=page.waitForEvent("download");await download.click();
 const item=await next,file=join(out,"Lentisco_fichas_lotes_browser_NO_PUBLICABLE.odt");await item.saveAs(file);
 const bytes=await readFile(file),xml=Buffer.from(readOdtZip(bytes).find(e=>e.name==="content.xml").bytes).toString();
 assert.match(xml,/FICHAS DE OFERTA ECONÓMICA POR LOTES/);assert.match(xml,/Lote 1 · Climatización/);assert.match(xml,/Lote 2 · Limpieza/);assert.match(xml,/NO PUBLICABLE/);
 const saved=await page.request.get(review).then(r=>r.json());assert.equal(saved.lotOffers.formsReady,true);
 assert.equal(saved.compatible,false);assert.equal(saved.productionReady,false);
 const unchanged=JSON.stringify(saved.lotReadiness.lots)===JSON.stringify(original.lotReadiness.lots);assert.equal(unchanged,true);
 const full=await page.request.post(review+"/preview",{data:{revision:saved.revision}});assert.equal(full.status(),409);
 const termForm=page.locator("#serv-d20-lot-conditions");await termForm.waitFor();
 await fill(termForm,"preference","Sí");
 for(const t of terms.rows){
  const box=termForm.locator('[data-lot-conditions-id="'+t.lotId+'"]'),top=box.locator(":scope > div").first();
  for(const [k,v] of Object.entries(t))if(!["lotId","quality","tasks","obligations","priceFormula"].includes(k)&&v!=="")await fill(top,k,typeof v==="boolean"?(v?"Sí":"No"):v);
  for(const k of ["quality","tasks","obligations"]){
   const list=box.locator('[data-lot-list="'+k+'"]');
   for(let j=0;j<t[k].length;j++){
    if(k==="quality"||j>0)await list.getByRole("button",{name:"Añadir "+(k==="quality"?"criterio":k==="tasks"?"tarea":"condición")}).click();
    const row=list.locator(":scope > div > fieldset").nth(j);
    for(const [name,v] of Object.entries(t[k][j]))if(v!=="")await fill(row,name,v);
   }
  }
 }
 const checkTerms=page.locator("#serv-lot-terms-confirm"),saveTerms=page.locator("#serv-lot-terms-save"),prepare=page.locator("#serv-lot-terms-preview"),downloadTerms=page.locator("#serv-lot-terms-download");
 assert.equal(await prepare.isDisabled(),true);
 const qualityB=termForm.locator('[data-lot-conditions-id="B"] [data-lot-list="quality"] [data-field="points"]');
 await qualityB.fill("36");await checkTerms.check();await saveTerms.click();await termForm.getByText(/Lote 2.*100 puntos/).waitFor();
 assert.equal(await prepare.isDisabled(),true);
 await qualityB.fill("35");await checkTerms.check();await saveTerms.click();await termForm.getByText(/Condiciones por lote guardadas y validadas/).waitFor();
 await prepare.click();await termForm.getByText(/Terna comprobada:.*0 discrepancias/).waitFor();
 const d=page.waitForEvent("download");await downloadTerms.click();const downloaded=await d,zip=join(out,"Lentisco_terna_browser_NO_PUBLICABLE.zip");await downloaded.saveAs(zip);
 const pack=await readFile(zip),manifest=JSON.parse(Buffer.from(readOdtZip(pack).find(e=>e.name==="manifest.json").bytes));assert.equal(manifest.audit.issues.length,0);assert.equal(manifest.productionReady,false);
 const valid=await page.request.get(review).then(r=>r.json());assert.equal(valid.lotConditions.current,true);
 await page.reload({waitUntil:"domcontentloaded"});await page.locator("#serv-d20-open").click();await page.locator("#serv-lot-terms-preview").waitFor();
 assert.equal(await page.locator("#serv-lot-terms-preview").isDisabled(),false);
 await set("durationMonths",24);
 const stale=await page.request.get(review).then(r=>r.json());assert.equal(stale.lotConditions.stale,true);assert.equal(stale.lotConditions.current,false);
 const denied=await page.request.post(review+"/lot-preview",{data:{revision:stale.revision}});assert.equal(denied.status(),409);
 console.log(JSON.stringify({id,zip,audit:manifest.audit,productionReady:false}));
 assert.deepEqual(errors,[]);

}finally{await browser?.close();server.closeAllConnections();await new Promise(ok=>server.close(ok));await rm(dir,{recursive:true,force:true});}
