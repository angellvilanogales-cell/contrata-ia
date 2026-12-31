/* Run after npm run build; requires a pinned official source and playwright-core with Chromium. */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, mkdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";

const asset=process.env.CONTRATA_SERVICE_ASA_ODT;
if(!asset)throw new Error("Indique CONTRATA_SERVICE_ASA_ODT.");
const dir=await mkdtemp(join(tmpdir(),"contrata-service-browser-"));
const out=process.env.CONTRATA_SERVICE_D20_OUT??dir;
await mkdir(out,{recursive:true});
Object.assign(process.env,{CONTRATA_IA_AUTH_REQUIRED:"0",CONTRATA_IA_SERVICE_ASA_DRAFT:"1",CONTRATA_IA_DATA_DIR:dir});
delete process.env.CONTRATA_IA_PERSISTENCE_URL;
delete process.env.CONTRATA_IA_PERSISTENCE_TOKEN;
const {chromium}=process.env.CONTRATA_PLAYWRIGHT_MODULE
  ? createRequire(import.meta.url)(process.env.CONTRATA_PLAYWRIGHT_MODULE)
  : await import("playwright-core");
const {createLB103AuthoritativeServer}=await import(pathToFileURL(join(process.cwd(),"dist/interfaces/lb103/LB103AuthoritativeServer.js")));
const {readOdtZip}=await import(pathToFileURL(join(process.cwd(),"dist/application/intake/lb23/OdtPackageCodec.js")));
const server=createLB103AuthoritativeServer(undefined,()=>readFile(asset));
let browser;
const sha=x=>createHash("sha256").update(x).digest("hex");
try{
  await new Promise((ok,fail)=>{server.once("error",fail);server.listen(0,"127.0.0.1",ok);});
  browser=await chromium.launch({executablePath:process.env.CONTRATA_CHROMIUM??"/usr/bin/chromium",headless:true,args:["--no-sandbox"]});
  const page=await browser.newPage({acceptDownloads:true});
  page.setDefaultTimeout(12000);
  const errors=[];
  page.on("pageerror",err=>errors.push(err.message));
  const origin="http://127.0.0.1:"+server.address().port;
  await page.goto(origin+"/adaptive",{waitUntil:"domcontentloaded"});
  await page.locator("#newAdaptiveCase").click();
  await page.waitForFunction(()=>localStorage.getItem("contrataIaAdaptiveCaseId")?.startsWith("EXP-"));
  const id=await page.evaluate(()=>localStorage.getItem("contrataIaAdaptiveCaseId"));
  await page.locator("#serv-d20-open").click();
  await page.locator('#serv-d20-form [data-field="object"]').waitFor({state:"visible"});
  await page.locator('#lb121Shell button[data-step="7"]').click();
  await page.waitForFunction(()=>document.querySelector(".lb121-nav-status")?.textContent?.includes("Mostrando el borrador de servicios en D20"));
  const form=page.locator("#serv-d20-form");
  async function fill(scope,key,v){
    const l=scope.locator('[data-field="'+key+'"]');
    if(await l.evaluate(n=>n.tagName)==="SELECT")await l.selectOption(v);
    else await l.fill(String(v));
  }
  async function fillAll(scope,v){for(const [k,x] of Object.entries(v))await fill(scope,k,x);}
  async function status(pattern){
    await page.waitForFunction(p=>new RegExp(p,"iu").test(document.getElementById("serv-d20-status")?.textContent??""),pattern);
  }
  async function save(){
    await page.locator("#serv-d20-data-check").check();
    await page.locator("#serv-d20-save").click();
    await status("Datos guardados");
  }
  async function check(){await page.locator("#serv-d20-preview").click();}
  async function download(path){
    const next=page.waitForEvent("download");
    await page.locator("#serv-d20-download").click();
    const item=await next;await item.saveAs(path);
    await status("ZIP de revisión descargado");
    return readFile(path);
  }
  await fillAll(form,{
    object:"Mantenimiento preventivo y correctivo de climatización del Centro técnico Olivo",cpvMain:"50730000-1",
    need:"Mantener operativas las instalaciones de climatización.", "service.insufficiencyOfOwnMeansJustification":"No se dispone de personal ni medios técnicos propios para el alcance declarado.",
    "lots.noDivisionJustification":"Mismos equipos y registro de averías en una única sede; la separación dificultaría identificar responsabilidades.",
    "administrative.contractingAuthority":"Unidad simulada de contratación","technical.executionLocations":"Centro técnico Olivo",
    "technical.technicalRequirements":"Inspección de equipos y registro de temperaturas en el Centro técnico Olivo.",
    "service.performanceControlRegime":"Revisión mensual de partes de trabajo.","execution.receiptAndAcceptanceRegime":"Conformidad tras revisión documentada.",
    durationMonths:"12",extensionMonths:"0","economic.initialVatAmountCents":"2646",
    "budget.directCents":"10700","budget.indirectCents":"1200","budget.otherCents":"700","budget.processing":"Ordinaria",
    "budget.pricingEvidence":"Hipótesis de ensayo: 12 mensualidades y 70 horas a 30 euros.","budget.labour":"Para el ensayo se imputan 8.400 euros a personal y 2.300 a otros costes directos.",
    "award.pricePoints":"90","award.abnormal":"Presunción si el importe queda un 25 % por debajo del máximo y se ofrece el plazo mejorado. Parámetro exclusivo del ensayo.",
    "condition.text":"Entregar los residuos de cada intervención a canal autorizado.","condition.verification":"Comprobar el parte y justificante cuando proceda.",
    "technical.inventory":"Tres bombas de calor y cuatro cuadros eléctricos en el Centro técnico Olivo.",
    "modification.reductionPercent":"10","modification.extensionCents":"0",needsBased:"Sí","modification.needsBasedComponents":"Correctivo",increase:"Sí","modification.increase.component":"Correctivo",
    "modification.increase.extraUnits":"7","modification.increase.cause":"Más avisos acreditados de los previstos por los registros de incidencias.",
    "modification.increase.procedure":"Informe, crédito, audiencia y aprobación antes de ordenar horas adicionales.",
    "subrogation.required":"No","subrogation.reason":"Hipótesis de ensayo sin norma o convenio que imponga la obligación."
  });
  const row=(k,i=0)=>page.locator('[data-row="'+k+'"]').nth(i);
  await fillAll(row("components"),{label:"Preventivo",mode:"FIXED",amountCents:"10500",paymentCondition:"Abono mensual tras conformidad."});
  await page.locator("#serv-d20-add-components").click();
  await fillAll(row("components",1),{label:"Correctivo",mode:"UNIT",quantity:"70",unit:"hora",rateCents:"30",paymentCondition:"Abono por horas realmente ejecutadas y conformadas."});
  await fillAll(row("annualities"),{year:"2027",grossCents:"15245",budgetCode:"APLICACIÓN SIMULADA 227"});
  await page.locator("#serv-d20-add-quality").click();
  await fillAll(row("quality"),{name:"Reducción de plazo urgente",points:"10",method:"10 puntos si se reduce de 4 a 2 horas; 0 en otro caso.",proof:"Compromiso y registro de avisos.",link:"Reduce el tiempo de indisponibilidad."});
  await fillAll(row("tasks"),{scope:"Revisión de bombas de calor.",frequency:"Mensual.",deadline:"En los cinco primeros días hábiles.",proof:"Parte y lecturas."});
  await save();await check();await status("anualidades no suman");
  assert.equal(await page.locator("#serv-d20-download").count(),0);
  await page.locator("#serv-d20-correct").click();
  assert.equal(await page.locator('[data-row="annualities"] [data-field="year"]').evaluate(el=>el===document.activeElement),true);
  await fill(row("annualities"),"grossCents","15246");
  await fill(form,"needsBased","No");
  await save();await check();await status("confirme en la DA 33");
  assert.equal(await page.locator("#serv-d20-download").count(),0);
  await page.locator("#serv-d20-correct").click();
  assert.equal(await form.locator('[data-field="needsBased"]').evaluate(el=>el===document.activeElement),true);
  await fill(form,"needsBased","Sí");
  await fill(form,"modification.needsBasedComponents","Correctivo");
  await save();await check();await status("Vista previa preparada");
  const firstHash=(await page.locator("#serv-d20-result p").first().textContent()).split(": ").at(-1);
  assert.equal(await page.locator("#serv-d20-confirm").isDisabled(),true);
  const preDownload=await page.request.get(origin+"/api/adaptive/cases/"+id+"/lb120-service-review").then(r=>r.json());
  const withoutZip=await page.request.post(origin+"/api/adaptive/cases/"+id+"/lb120-service-review/confirm",{data:{revision:preDownload.revision,packageSha256:firstHash,confirmReview:true}});
  assert.equal(withoutZip.status(),409);assert.match((await withoutZip.json()).error,/Descargue/);
  const first=await download(join(dir,"first.zip"));
  assert.equal(sha(first),firstHash);
  await page.locator("#serv-d20-confirm-check").check();
  await page.locator("#serv-d20-confirm").click();await status("Revisión técnica registrada");
  const confirmed=await page.request.get(origin+"/api/adaptive/cases/"+id+"/lb120-service-review").then(r=>r.json());
  assert.equal(confirmed.review.packageSha256,firstHash);
  await page.reload({waitUntil:"domcontentloaded"});
  await page.locator("#serv-d20-open").click();
  await page.locator("#serv-d20-result .ok").waitFor();
  await fill(row("quality"),"points","15");
  await fill(form,"award.pricePoints","85");
  await save();assert.equal(await page.locator("#serv-d20-result .ok").count(),0);
  const old=await page.request.post(origin+"/api/adaptive/cases/"+id+"/lb120-service-review/download",{data:{revision:confirmed.revision,packageSha256:firstHash}});
  assert.equal(old.status(),409);
  await check();await status("Vista previa preparada");
  const lastHash=(await page.locator("#serv-d20-result p").first().textContent()).split(": ").at(-1);
  assert.notEqual(lastHash,firstHash);
  const file=join(out,"Contrata-IA_D20_Climatizacion_Olivo_NO_PUBLICABLE.zip");
  const final=await download(file);assert.equal(sha(final),lastHash);
  await page.locator("#serv-d20-confirm-check").check();
  await page.locator("#serv-d20-confirm").click();await status("Revisión técnica registrada");
  const backend=await page.request.get(origin+"/api/adaptive/cases/"+id+"/lb120-service-review").then(r=>r.json());
  assert.equal(backend.review.packageSha256,lastHash);
  assert.equal(backend.productionReady,false);
  const files=readOdtZip(final), manifest=JSON.parse(Buffer.from(files.find(x=>x.name==="manifest.json").bytes));
  for (const d of manifest.documents){
    const e=files.find(x=>x.name===d.name);assert.equal(sha(e.bytes),d.sha256);
    const xml=Buffer.from(readOdtZip(e.bytes).find(x=>x.name==="content.xml").bytes).toString();
    assert.match(xml,/Centro técnico Olivo/);assert.match(xml,/BORRADOR DE REVISIÓN · NO PUBLICABLE/);
    if(d.kind==="PCAP"){assert.match(xml,/85 puntos/);assert.match(xml,/7 unidades adicionales/);assert.match(xml,/Prestaciones incluidas: «Correctivo»/);}
  }
  const ordinary=await page.request.post(origin+"/api/adaptive/cases/"+id+"/lb120-consent",{data:{}});
  assert.equal(ordinary.status(),409);
  if(errors.length)throw new Error(errors.join("\n"));
  if(process.env.CONTRATA_SERVICE_D20_OUT)await page.locator("#serv-d20-result").screenshot({path:join(out,"D20_revision_tecnica.png")});
  console.log(JSON.stringify({id,firstHash,lastHash,file,documents:manifest.documents.length,technicalReviewRecorded:true,productionReady:false}));
}finally{
  await browser?.close();
  await new Promise(ok=>server.close(ok));
  await rm(dir,{recursive:true,force:true});
}
