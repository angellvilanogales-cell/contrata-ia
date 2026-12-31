/* Run after npm run build; requires a pinned official service ODT, playwright-core and Chromium. */
import { createRequire } from "node:module";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";
const withVariants=process.env.CONTRATA_GUIDED_VARIANTS==="1";
const variantRules={elements:"Sondas de medición térmica.",minimum:"Misma precisión de las sondas.",modalities:"Ficha técnica separada con descripción de la alternativa.",characteristics:"Sin conexión exterior.",link:"Permite controlar la temperatura sin alterar la prestación."};
const asset=process.env.CONTRATA_SERVICE_ASA_ODT;
if(!asset)throw new Error("Indique CONTRATA_SERVICE_ASA_ODT.");
const dir=await mkdtemp(join(tmpdir(),"contrata-guided-service-"));
const out=process.env.CONTRATA_SERVICE_D20_OUT??dir;
await mkdir(out,{recursive:true});
Object.assign(process.env,{CONTRATA_IA_AUTH_REQUIRED:"0",CONTRATA_IA_SERVICE_ASA_DRAFT:"1",CONTRATA_IA_DATA_DIR:dir});
delete process.env.CONTRATA_IA_PERSISTENCE_URL;
delete process.env.CONTRATA_IA_PERSISTENCE_TOKEN;
const {chromium}=process.env.CONTRATA_PLAYWRIGHT_MODULE
  ? createRequire(import.meta.url)(process.env.CONTRATA_PLAYWRIGHT_MODULE)
  : await import("playwright-core");
const {createLB103AuthoritativeServer}=await import(pathToFileURL(join(process.cwd(),"dist/interfaces/lb103/LB103AuthoritativeServer.js")));
const server=createLB103AuthoritativeServer(undefined,async()=>readFileSync(asset));
await new Promise(r=>server.listen(0,"127.0.0.1",r));
let b;
try {
b=await chromium.launch({executablePath:process.env.CONTRATA_CHROMIUM??"/usr/bin/chromium",headless:true,args:["--no-sandbox"]});
const p=await b.newPage({viewport:{width:1440,height:950}});p.setDefaultTimeout(12000);
const url="http://127.0.0.1:"+server.address().port;
p.on("pageerror", e=>console.log("JS",e.message));
p.on("response", async r=>{if(r.status()>=400&&r.url().includes("/api/")) console.log("HTTP",r.status(),r.url().replace(url,""),(await r.text().catch(()=>"")).slice(0,600));});
const field=(x)=>p.locator("#"+x);
const fill=(x,v)=>field(x).fill(String(v));
const click=(x)=>field(x).click();
const select=(x,v)=>field(x).selectOption(v);
const wait=(x)=>field(x).waitFor();
const val=(x)=>field(x).inputValue();
async function status(x){if(await field(x).count())console.log(x,await field(x).innerText());}
const completeAnnex=process.env.CONTRATA_GUIDED_ANNEX==="1";
const annexChoices={
  performancePrice:"NO",bindingClarifications:"YES",nonAwardCompensation:"LEGAL",withdrawalCompensation:"LEGAL",article129:"NO",representationReview:"GENERAL",
  subInfringement:"NO",subDirectPay:"NO",subPaymentCheck:"NO",protectedExecution:"NO",socialPenalties:"NO",equalPayPenalties:"DEFINED",
  nuts:"ES618",partialDeadlines:"NO",delayPenalties:"NO",defectPenalties:"NO",partialPenalties:"NO",advancePayments:"NO",workPlan:"NO",confidentialInformation:"NO",confidentialTerm:"STATUTORY",insurance:"NO",ipRights:"NOT_APPLICABLE",suspensionDamages:"NO",subSecurity:"NO",sectoralRegime:"YES"
};
async function fillAnnex(block){
 if(!completeAnnex)return;
 const panel=p.locator("#service-annex-"+block);await panel.waitFor({state:"visible"});
 const qs=panel.locator("[data-annex-key]");
 for(const row of await qs.all()){
   const key=await row.getAttribute("data-annex-key");const choice=annexChoices[key];
   assert.ok(choice,"Sin hipótesis de ensayo para "+key);
   await row.locator("select").selectOption(choice);
   if(key==="equalPayPenalties")await row.locator("textarea").fill("1\n3\nEnsayo: una omisión documental puntual subsanable se distingue de una infracción grave o reiterada acreditada; los importes se gradúan según su impacto en la ejecución.\nEl responsable comprobará información agregada y declaraciones pertinentes al inicio y tras incidencias, solicitando subsanación documentada si procede.");
   if(key==="sectoralRegime")await row.locator("textarea").fill("Ensayo: se considera el RITE (Real Decreto 1027/2007) en las instalaciones térmicas inventariadas; el alcance normativo debe comprobarse en un expediente real.");
 }
 await panel.locator(".annex-confirm-check").check();await panel.locator("button[id$='-save']").click();
 await p.waitForFunction(id=>{const panel=document.getElementById("service-annex-"+id);return panel&&Array.from(panel.querySelectorAll(".annex-question-status")).every(x=>x.textContent==="Decisión validada");},block);
 console.log("Anexo I validado en",block);
}
const stage=121;
const mixed=process.env.CONTRATA_GUIDED_MIXED_PRICE==="1";
const urgent=process.env.CONTRATA_GUIDED_URGENT==="1";
const {SERVICE_AGGREGATE_RATIO_METHOD}=await import(pathToFileURL(join(process.cwd(),"dist/application/intake/lb96/ServiceAsaGuidedPrice.js")));
const initialMethod=mixed?SERVICE_AGGREGATE_RATIO_METHOD:"Puntos = 85 × menor importe total sin IVA / importe total ofertado sin IVA; redondeo a dos decimales.";
const revisedMethod="Valoración separada: preventivo, 17 puntos × menor importe fijo admitido / importe fijo ofertado; correctivo, 68 puntos × menor tarifa por hora admitida / tarifa por hora ofertada. Sume las dos puntuaciones y redondee a dos decimales.";
 await p.goto(url+"/adaptive",{waitUntil:"domcontentloaded"});
 await p.waitForTimeout(3300);

 const previousCase=await p.evaluate(()=>localStorage.getItem("contrataIaAdaptiveCaseId"));
 await click("newAdaptiveCase");
 await p.waitForFunction(old=>{const current=localStorage.getItem("contrataIaAdaptiveCaseId");return current?.startsWith("EXP-")&&current!==old;},previousCase);
 await wait("lb107Description");
 await fill("lb107Description","Servicio de mantenimiento preventivo y correctivo de los equipos de climatización y aire acondicionado del Centro Cívico Arrayán. Un único centro, con seis unidades interiores y dos bombas de calor. Revisiones trimestrales y registro de incidencias. "+(mixed?"Preventivo a tanto alzado y 100 horas programadas de correctivo a precio unitario.":"Abono a tanto alzado del servicio integral programado.")+" Duración inicial de doce meses. La unidad promotora no dispone de técnicos ni equipos propios para las revisiones.");
 await p.evaluate(()=>document.dispatchEvent(new CustomEvent("contrata-ia:adaptive-saved",{detail:{kind:"late-init-retry"}})));
 await p.waitForTimeout(100);
 assert.match(await val("lb107Description"),/Centro Cívico Arrayán/);
 await click("lb107Analyze");await wait("lb107Object");
 console.log("107 propuestas",await val("lb107Type"),await val("lb107Lots"),await p.locator(".lb107CpvChoice").evaluateAll(a=>a.map(x=>x.dataset.code)));
 assert.equal(await val("lb107Type"),"SERVICE");
 assert.equal(await val("lb107Lots"),"false");
 await fill("lb107NoLots","Las revisiones y las reparaciones se realizan sobre los mismos equipos del Centro Cívico Arrayán y comparten registro de incidencias. Separar prestaciones dificultaría atribuir responsabilidades por averías detectadas durante las revisiones.");
 const cpv=p.locator('.lb107CpvChoice[data-code="50730000-1"]');await cpv.check();
 await p.locator('input[name="lb107CpvMain"][value="WHOLE::50730000-1"]').check();
 await click("lb107Validate");await wait("lb107ReviewLotsCpvs");
 console.log("107 validado");
 // The new three-zone UI must expose the same persisted evidence, without
 // asking for a second answer or pretending the matrix is an ODT preview.
 const matrix=p.locator("#lb121Documents");
 await matrix.waitFor({state:"visible"});
 await p.locator("#lb121MatrixState").waitFor({state:"visible"});
 assert.equal(await p.locator("main.lb121-layout").count(),1);
 assert.equal(await p.getByRole("navigation",{name:"Progreso del expediente"}).count(),1);
 assert.match(await matrix.innerText(),/Todavía no hay una vista previa comprobada/i);
 assert.ok(await matrix.locator('[data-doc="PCAP"]').count());
 await matrix.locator('[data-doc="MEMORIA"]').click();
 assert.equal(await matrix.locator('[data-doc="MEMORIA"]').getAttribute("aria-pressed"),"true");
 await matrix.locator('#lb121MatrixState').selectOption("ALL");
 await matrix.locator(".lb121-matrix-row").first().waitFor({state:"visible"});
 await matrix.locator(".lb121-matrix-row").first().locator("summary").click();
 assert.match(await matrix.locator(".lb121-matrix-row").first().innerText(),/Pregunta:.*|Fundamento jurídico:/s);
 await p.screenshot({path:join(out,"Interfaz_contrata_desktop.png")});
 await p.setViewportSize({width:390,height:844});
 const noOverflow=await p.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+2);
 assert.equal(noOverflow,true,"La interfaz móvil no debe desbordar horizontalmente");
 await p.screenshot({path:join(out,"Interfaz_contrata_mobile.png")});
 await p.setViewportSize({width:1440,height:950});
 await matrix.locator('[data-doc="PCAP"]').click();
 await matrix.locator('#lb121MatrixState').selectOption("PENDING");
 console.log("LB121: matriz auténtica, filtros y diseño móvil comprobados.");
 await p.waitForTimeout(500);
 if(stage>=109){
 await click("lb108NotPreset");await click("lb108OwnDocs");await wait("lb108Calculate");
 await fill("lb108ContractBudget","17424"); await fill("lb108Duration","12");
 await p.locator('.lb108Method[value="COST_STUDY"]').check();
 await p.locator('.lb108Support[value="TECHNICAL_SCOPE"]').check();
 await p.locator('.lb108Support[value="UNIT_COSTS"]').check();
 await p.locator('input[name="lb108Successive"][value="NO"]').check();
 await p.locator("#lb108Documents").setInputFiles({name:"Estudio_simulado_Arrayan.txt",mimeType:"text/plain",buffer:Buffer.from("Ensayo ficticio. 12 meses de preventivo más reparaciones. Base estimada 14400 euros. Desglose de costes y horas de prueba sin validez administrativa.")});
 // The periodic initialization event used to reset the in-progress budget form.
 await p.evaluate(()=>document.dispatchEvent(new CustomEvent("contrata-ia:adaptive-saved",{detail:{kind:"late-init-retry"}})));
 await p.waitForTimeout(100);
 assert.equal(await val("lb108ContractBudget"),"17424");
 assert.equal(await p.locator('.lb108Method[value="COST_STUDY"]').isChecked(),true);
 assert.equal(await p.locator("#lb108Documents").evaluate(el=>el.files.length),1);
 await click("lb108Calculate");await p.waitForTimeout(1000);await status("lb108Status");await wait("lb108Confirm");await click("lb108Confirm");await wait("lb108Review");console.log("108 validado");await fillAnnex("lb108");
 }
 if(stage>=110){
 for(const key of ["Annex","Intellectual","Split"])await select("lb109"+key,"no");
 await select("lb109Recurrent","yes");
 if(urgent){await select("lb109Processing","URGENT");await fill("lb109Urgency","Motivación ficticia de interés público: avería general de la climatización de las salas de consulta antes de iniciar las actividades programadas.");}
 await click("lb109Analyze");await wait("lb109Confirm");
 await click("lb109Confirm");
 await p.waitForFunction(()=>document.getElementById("lb109Status").textContent.includes("fuente de financiación")).catch(async err=>{await status("lb109Status");throw err;});
 console.log("109 proposals",await field("lb109ProcedureBlock").locator("input:checked").evaluateAll(xs=>xs.map(x=>[x.name,x.value])));
 await select("lb109Funding","AUTOFINANCED");
 await p.evaluate(()=>document.dispatchEvent(new CustomEvent("contrata-ia:adaptive-saved",{detail:{kind:"late-init-retry"}})));
 await p.waitForTimeout(100);
 assert.equal(await val("lb109Funding"),"AUTOFINANCED");
 for(const [fieldName,value] of [["mesa","YES"],["reserve4","NO"],["reserve48","NO"],["variants",withVariants?"YES":"NO"]]){
   await select("lb109Tender-"+fieldName,value);
 }

 if(withVariants){
   await click("lb109Confirm");
   await p.waitForFunction(()=>document.getElementById("lb109Status").textContent.includes("Complete la información de variantes"));
   for(const [name,value] of Object.entries(variantRules))await fill("lb109Tender-variant-"+name,value);
 }

 if(urgent)await field("lb109UrgencyResolutionDate").waitFor();
 await click("lb109Confirm");await wait("lb109Review");console.log("109 validado");await fillAnnex("lb109");
 }
 if(stage>=111){
 await select("lb110Auth0",mixed?"yes":"no");
 if(mixed)await fill("lb110AuthDetail0","Requisito ficticio de habilitación sectorial para el Centro Cívico Arrayán; ensayo, no exigencia real.");
 await click("lb110Analyze");await wait("lb110Confirm");
 await p.locator('.lb110ReviewText[data-element="PROFESSIONAL_AUTHORIZATION"]').fill(mixed?"Ensayo Arrayán: habilitación sectorial ficticia, texto confirmado en Aptitud.":"Ensayo Arrayán: no se exige habilitación sectorial. Texto confirmado en Aptitud.");
 await click("lb110Confirm");await wait("lb110Review");console.log("110 validado");await fillAnnex("lb110");
 }
 if(stage>=112){
 await p.locator(".lb111Weight").first().fill("85");
 await select("lb111ServicePriceBasis",mixed?"FIXED_AND_UNIT":"FIXED_ONLY");
 if(mixed){
   await select("lb111ServicePriceComparisonMode","AGGREGATE_RATIO");
   await fill("lb111ServicePriceQuantityLines","Correctivo | hora | 100");
 }
 await p.locator(".lb111Method").first().fill(initialMethod);
 await click("lb111AddCriterion");const q=p.locator(".lb111Name").nth(1); await q.fill("Reducción del plazo de intervención urgente");
 await p.locator(".lb111Weight").nth(1).fill("15");
 await p.locator(".lb111Method").nth(1).fill("15 puntos si la intervención urgente se inicia en dos horas; 0 puntos si se mantiene el plazo de cuatro horas.");
 await p.locator(".lb111Link").nth(1).fill("Reduce la indisponibilidad de la climatización durante la apertura del centro.");
 await select("lb111Abnormal","CUSTOM_OBJECTIVE_PARAMETERS");
 await click("lb111Analyze");await wait("lb111Confirm");await click("lb111Confirm");await wait("lb111Review");console.log("111 validado");
 }
 async function finishGuided(from=113,paymentMode=""){
 if(stage>=113&&from<=113){
 await fill("lb112WarrantyWhy","Doce meses para detectar defectos de las reparaciones en condiciones estacionales de funcionamiento.");
 await click("lb112Analyze");await wait("lb112Confirm");await click("lb112Confirm");await wait("lb112Review");console.log("112 validado");
 }
 if(stage>=114&&from<=114){await p.locator(".lb113Consequence").first().selectOption("PENALTY");await p.locator(".lb113ConsequenceDetail").first().fill("Penalidad ficticia de 1 % del precio sin IVA por incumplimiento acreditado, previa audiencia.");await click("lb113Analyze");await wait("lb113Confirm");await click("lb113Confirm");await wait("lb113Review");console.log("113 validado");await fillAnnex("lb113"); }
 if(stage>=115&&from<=115){
   assert.equal(await val("lb114Ve"),"14400.00");
   await select("lb114Disclosure",mixed?"YES":"NO");
   if(mixed){
     await click("lb114Add");
     await p.locator(".lb114TaskName").fill("Verificación final de funcionamiento");
     await p.locator(".lb114TaskReason").fill("La persona contratista principal debe responder de la validación del resultado.");
   }
   await click("lb114Analyze");await wait("lb114Confirm");
   await p.locator('.lb114Text[data-index="3"]').fill("La persona contratista notificará cada subcontrato por escrito antes de iniciar la intervención. Texto confirmado en Subcontratación.");
   await click("lb114Confirm");await wait("lb114Review");console.log("114 validado");await fillAnnex("lb114");
 }
 if(stage>=116&&from<=116){await click("lb115Analyze");await wait("lb115Confirm");await click("lb115Confirm");await wait("lb115Review");console.log("115 validado"); }
 if(stage>=117&&from<=117){await click("lb116Analyze");await wait("lb116Confirm");await click("lb116Confirm");await wait("lb116Review");console.log("116 validado"); }
 if(stage>=118&&from<=118){
 // Both locations are missing before the execution phase. The matrix must
 // take us to the actual D17 editor rather than to the D20 form.
 await matrix.locator('#lb121MatrixState').selectOption("ALL");
 await matrix.locator("[data-matrix-refresh]").click();
 const locationsRow=matrix.locator('[data-matrix-row="pcap:locations"]');
 await locationsRow.waitFor();if(await locationsRow.getAttribute("open")===null)await locationsRow.locator("summary").click();
 await locationsRow.getByRole("button",{name:"Completar Centros de ejecución"}).click();
 assert.equal(await p.evaluate(()=>document.activeElement?.id),"lb117Locations");
 console.log("LB121: acceso a centros de ejecución en D17 comprobado.");
 await fill("lb117Manager","Responsable técnico del Centro Cívico Arrayán (prueba)");
 await fill("lb117Locations","Centro Cívico Arrayán");
 for(const [i,name] of ["Órgano gestor de ensayo","Unidad tramitadora de ensayo","Oficina contable de ensayo"].entries()){
   await fill("lb117Dir3Name"+i,name);await fill("lb117Dir3Code"+i,"X0000000"+(i+1));
 }
 if(paymentMode)await select("lb117PaymentMode",paymentMode);
 await p.locator("#lb117Advanced > summary").click();
 await fill("lb117Monitoring","Revisión de los partes trimestrales, comprobación del registro de averías y verificación de las reparaciones.");
 await click("lb117Analyze");await wait("lb117Confirm");await click("lb117Confirm");await wait("lb117Review");console.log("117 validado");await fillAnnex("lb117"); }
 if(stage>=119&&from<=119){
 await fill("lb118Requirements","Revisión trimestral de los filtros y del funcionamiento de dos bombas de calor y seis unidades interiores del Centro Cívico Arrayán.");
 await click("lb118Analyze");await wait("lb118Confirm");await click("lb118Confirm");await wait("lb118Review");console.log("118 validado");await fillAnnex("lb118"); }
 if(stage>=120&&from<=120){
 await click("lb119Analyze");await wait("lb119Confirm");await click("lb119Confirm");await wait("lb119Review");console.log("119 validado");await fillAnnex("lb119"); }
 if(await field("lb120Preview").count()){await click("lb120Preview");await p.waitForTimeout(500);await status("lb120Status");}else{await wait("lb120OpenServiceFromGuided");await status("lb120Status");}
 }
 await finishGuided();
 if(stage>=121){
  await wait("lb120OpenServiceFromGuided");
  await matrix.locator('#lb121MatrixState').selectOption("ALL");
  await matrix.locator("[data-matrix-refresh]").click();
  const localityRow=matrix.locator('[data-matrix-row="pcap:locations"]');
  await localityRow.waitFor();
  if(await localityRow.getAttribute("open")===null)await localityRow.locator("summary").click();
  await localityRow.getByRole("button",{name:"Completar Localidad principal"}).waitFor();
  assert.equal(await localityRow.getByRole("button",{name:"Completar Centros de ejecución"}).count(),0);
  await localityRow.getByRole("button",{name:"Completar Localidad principal"}).click();
  await p.waitForFunction(()=>document.activeElement?.dataset.field==="technical.executionLocality");
  console.log("LB121: acceso directo a la localidad pendiente en D20 comprobado.");
  const form=p.locator("#serv-d20-form");
  async function set(scope,k,v){const el=scope.locator('[data-field="'+k+'"]');if(await el.evaluate(x=>x.tagName)==="SELECT")await el.selectOption(v);else await el.fill(String(v));}
  const nested=k=>form.locator('[data-field="'+k+'"]');
  await form.locator('[data-field="object"]').waitFor();
  assert.match(await form.innerText(),new RegExp("Tramitación del expediente: "+(urgent?"urgente":"ordinaria"),"i"));
  if(urgent){
    await form.locator('[data-pcap-origin="processing"]').click();
    assert.equal(await field("lb109Review").evaluate(el=>el===document.activeElement),true);
  }
  assert.match(await form.innerText(),/texto confirmado en Aptitud/i);
  assert.equal(await nested("service.professionalAuthorizationRequired").count(),0);
  assert.equal(await nested("service.subcontractingOfferDisclosureRequired").count(),0);
  for(const [k,v] of Object.entries({"technical.executionLocations":"Centro Cívico Arrayán","budget.directCents":"10944.00","budget.indirectCents":"2592.00","budget.otherCents":"864.00","award.pricePoints":"85","economic.initialVatAmountCents":"3024.00","durationMonths":"12"}))
    assert.equal(await nested(k).inputValue(),v,k);
  assert.match(await nested("technical.technicalRequirements").inputValue(),/dos bombas/);
  assert.equal(await nested("award.guidedPriceMethod").inputValue(),initialMethod);
  assert.match(await nested("condition.text").inputValue(),/salariales/);
  assert.match(await nested("budget.pricingEvidence").inputValue(),/Estudio_simulado_Arrayan/);
  const qr=form.locator('[data-row="quality"]').first();assert.match(await qr.locator('[data-field="method"]').inputValue(),/15 puntos/);
  console.log("D20: sede, precio, costes, oferta, condición y requisitos recuperados");
  for(const [k,v] of Object.entries({
   "service.insufficiencyOfOwnMeansJustification":"Ensayo ficticio: la unidad promotora no dispone de técnicos ni equipos propios para las revisiones.",
   "administrative.contractingAuthority":"Órgano de contratación simulado del Centro Arrayán",
   "administrative.promotingUnit":"Unidad promotora ficticia de instalaciones Arrayán",
   "service.competenceBasis":"Título competencial simulado; comprobar norma y delegación reales antes de aprobar.",
   "service.technicalAnnexes":"No se requieren anexos externos en este ensayo; el inventario figura en el PPT.",
   "budget.processing":"Ordinaria",
   "budget.labour":"Hipótesis del ensayo: 8.400 € de personal técnico y 2.544 € de otros costes directos. No son salarios ni precios acreditados.",
   "technical.inventory":"Inventario inicial simulado: dos bombas de calor y seis unidades interiores del Centro Cívico Arrayán.",
   needsBased:"No",increase:"No","subrogation.required":"No",
   "subrogation.reason":"Hipótesis del ensayo: no consta obligación por norma, convenio o acuerdo aplicable.",
  }))await set(form,k,v);
  assert.equal(await nested("modification.reductionPercent").inputValue(),"0");
  assert.equal(await nested("modification.reductionPercent").evaluate(el=>el.readOnly),true);
  const row=(k,i=0)=>form.locator('[data-row="'+k+'"]').nth(i);
  for(const [k,v] of Object.entries({label:"Mantenimiento integral",mode:"FIXED",amountCents:"14399",paymentCondition:"Abonos sucesivos previa conformidad; ensayo a tanto alzado."}))await set(row("components"),k,v);
  for(const [k,v] of Object.entries({year:"2027",grossCents:"17423",budgetCode:"APLICACIÓN SIMULADA 227"}))await set(row("annualities"),k,v);
  await set(qr,"proof","Compromiso de la oferta y cotejo de los registros durante la ejecución.");
  for(const [k,v] of Object.entries({scope:"Revisión de bombas de calor y unidades interiores.",frequency:"Trimestral.",deadline:"En los cinco primeros días hábiles de cada trimestre.",proof:"Parte de intervención con comprobación de funcionamiento.",method:"Identificar cada equipo del inventario y documentar las comprobaciones realizadas.",means:"Instrumentos compatibles con las unidades inventariadas.",acceptance:"Cada equipo debe disponer de parte y resultado de la comprobación."}))await set(row("tasks"),k,v);
  const taskRow=row("tasks");
  await set(taskRow,"method","");
  await set(taskRow,"acceptance","");
  await taskRow.getByRole("button",{name:"Proponer desarrollo técnico"}).click();
  assert.match(await taskRow.locator('[data-field="method"]').inputValue(),/Identificar los equipos/);
  assert.match(await taskRow.locator('[data-field="acceptance"]').inputValue(),/Contrastar los elementos/);
  await set(taskRow,"method","Identificar cada equipo del inventario y documentar las comprobaciones realizadas.");
  await set(taskRow,"acceptance","Cada equipo debe disponer de parte y resultado de la comprobación.");
  await taskRow.getByRole("button",{name:"Proponer desarrollo técnico"}).click();
  assert.match(await taskRow.locator('[data-field="method"]').inputValue(),/Identificar cada equipo/);
  async function see(re){await p.waitForFunction(text=>new RegExp(text,"i").test(document.querySelector("#serv-d20-status").textContent),re);}
  async function saveReview(){await field("serv-d20-data-check").check();await click("serv-d20-save");}
  await saveReview();await see("no coinciden con el presupuesto validado");console.log("D20: rechazado un cambio de 1 euro respecto al presupuesto guiado");
  await set(row("components"),"amountCents","14400");
  await set(row("annualities"),"grossCents","17424");
  await saveReview();await see("Datos guardados");
  await click("serv-d20-preview");await see("título breve");
  assert.equal(await field("serv-d20-download").count(),0);
  await click("serv-d20-correct");
  assert.ok(await nested("service.documentTitle").evaluate(el=>el===document.activeElement));
  await set(form,"service.documentTitle","Mantenimiento de la climatización del Centro Cívico Arrayán");
  await set(form,"technical.executionLocality","Santiponce");
  assert.equal(await nested("service.paymentType").inputValue(),"Pagos parciales");
  assert.equal(await nested("service.paymentType").isDisabled(),true);
  await saveReview();await see("Datos guardados");
  if(mixed){
    await click("serv-d20-preview");await see("no respetan la modalidad de precio");
    assert.equal(await field("serv-d20-download").count(),0);
    for(const [k,v] of Object.entries({label:"Preventivo",amountCents:"9600",paymentCondition:"Abono mensual del preventivo: 800 € sin IVA tras conformidad."}))await set(row("components"),k,v);
    await click("serv-d20-add-components");
    for(const [k,v] of Object.entries({label:"Correctivo",mode:"UNIT",quantity:"100",rateCents:"48",unit:"hora",paymentCondition:"Abono de horas correctivas efectivamente ejecutadas y conformadas."}))await set(row("components",1),k,v);
    await click("serv-d20-add-tasks");
    for(const [k,v] of Object.entries({scope:"Intervención correctiva urgente.",frequency:"Al registrarse una avería.",deadline:"Inicio dentro de cuatro horas salvo mejora ofertada.",proof:"Registro de aviso, hora de intervención y horas conformadas.",method:"Identificar la avería comunicada y registrar el resultado del diagnóstico.",means:"Herramientas compatibles con los equipos.",acceptance:"Registro de aviso e intervención con resultado del diagnóstico."}))await set(row("tasks",1),k,v);
    await saveReview();await see("Datos guardados");
  }
  await click("serv-d20-preview");await see("Vista previa preparada");
  if(completeAnnex){const result=await p.locator("#serv-d20-result").innerText();assert.doesNotMatch(result,/Pendiente en Anexo I:/);console.log("ANEXO I: todas las preguntas adicionales aplicables resueltas.");}
  const first=(await p.locator("#serv-d20-result p").first().innerText()).split(": ").at(-1);
  await p.getByText("Vista previa real preparada",{exact:true}).waitFor({state:"visible"});
  const realPanel=p.locator("#lb121Documents .lb121-package");
  for(const name of ["PCAP_BORRADOR.odt","MEMORIA_BORRADOR.odt","PPT_BORRADOR.odt"])assert.match(await realPanel.innerText(),new RegExp(name.replace(".","\\.")));
  await p.screenshot({path:join(out,"Interfaz_D20_documentos_verificados.png")});

  const download=p.waitForEvent("download");await click("serv-d20-download");
  const zipPath=join(out,mixed?"Contrata-IA_Arrayan_Horas_NO_PUBLICABLE.zip":"Contrata-IA_D20_Centro_Civico_Arrayan_NO_PUBLICABLE.zip");
  await (await download).saveAs(zipPath);await see("ZIP de revisión descargado");
  const {createHash}=await import("node:crypto");
  assert.equal(createHash("sha256").update(readFileSync(zipPath)).digest("hex"),first);
  await field("serv-d20-confirm-check").check();await click("serv-d20-confirm");await see("Revisión técnica registrada");
  const id=await p.evaluate(()=>localStorage.getItem("contrataIaAdaptiveCaseId"));
  const approved=await p.request.get(url+"/api/adaptive/cases/"+id+"/lb120-service-review").then(r=>r.json());
  assert.equal(approved.review.packageSha256,first);
  assert.equal(approved.productionReady,false);
  const final=await p.request.post(url+"/api/adaptive/cases/"+id+"/lb120-consent",{data:{}});
  assert.equal(final.status(),409);
  const {readOdtZip}=await import(pathToFileURL(join(process.cwd(),"dist/application/intake/lb23/OdtPackageCodec.js")));
  const odtXml=(zip,doc)=>Buffer.from(readOdtZip(readOdtZip(readFileSync(zip)).find(x=>x.name===doc).bytes).find(x=>x.name==="content.xml").bytes).toString();
  const pcap="PCAP_BORRADOR.odt", memory="MEMORIA_BORRADOR.odt";
  for(const name of [pcap,memory])assert.ok(odtXml(zipPath,name).includes(initialMethod));
  assert.match(odtXml(zipPath,memory),/Unidad promotora ficticia de instalaciones Arrayán/);
  assert.match(odtXml(zipPath,memory),/Título competencial simulado/);
  assert.match(odtXml(zipPath,"PPT_BORRADOR.odt"),/No se requieren anexos externos/);
  for(const [doc,count] of [[memory,19],["PPT_BORRADOR.odt",12]]){
    const xml=odtXml(zipPath,doc);
    // Editorial styling wraps headings in spans. Count the visible main
    // headings, distinguishing 2.1 / 5.1 optional subheadings.
    const headings=[...xml.matchAll(/<text:h\b[^>]*>([\s\S]*?)<\/text:h>/g)].map(m=>m[1].replace(/<[^>]+>/g,"").trim());
    assert.equal(headings.filter(h=>/^\d+\.\s/.test(h)).length,count);
  }
  const rendered=odtXml(zipPath,pcap), literal=rendered.replace(/<[^>]*>/g," ").replace(/\s+/g," ");
  const legalManifest=JSON.parse(Buffer.from(readOdtZip(readFileSync(zipPath)).find(x=>x.name==="manifest.json").bytes).toString());
  assert.equal(legalManifest.legalOverlay.status,completeAnnex?"APPLIED_VALIDATED_PENALTIES":"APPLIED_PENDING_PENALTIES");
  assert.match(literal,/Igualdad y transparencia retributiva durante la ejecución/);
  assert.match(literal,/artículo 211.1.j LCSP/);
  if(completeAnnex){assert.match(literal,/Menor gravedad: 1 %/);assert.match(literal,/Mayor gravedad: 3 %/);}else{assert.match(literal,/Pendiente: validar las cuantías/);assert.ok(legalManifest.legalOverlay.blockers.length>0);}
  if(completeAnnex){
    const from=literal.lastIndexOf("CARACTERÍSTICAS DEL CONTRATO"),to=literal.indexOf("DECLARACIÓN RESPONSABLE UNIFICADA",from);
    assert.ok(from>=0&&to>from,"No se pudo localizar el Anexo I físico");
    const annex=literal.slice(from,to);
    assert.doesNotMatch(annex,/_{3,}|Sí\s*\/\s*No|Pendiente de confirmar/i);
    assert.match(annex,/Otras condiciones especiales: no se establecen otras/);
    assert.match(literal,/ES618 · Sevilla/);
  }
  if(urgent)assert.match(literal,/Urgente\. Fecha de la resolución: pendiente de consignar en el paso de Procedimiento/);
  else assert.match(literal,/Tramitación del expediente *: Ordinaria\./);
  assert.doesNotMatch(literal,/Urgente, según Resolución de fecha:/);
  assert.match(literal,new RegExp("Se exige habilitación empresarial o profesional: "+(mixed?"Sí":"No")));
  assert.match(literal,/texto confirmado en Aptitud/i);
  assert.match(literal,new RegExp("la parte del contrato que tenga previsto subcontratar: "+(mixed?"Sí":"No")));
  assert.match(literal,/Texto confirmado en Subcontratación/);
  assert.match(literal,/Constitución de mesa de contratación: Sí/);
  if(withVariants){
    for(const detail of Object.values(variantRules)){
      assert.ok(literal.includes(detail),detail);
      assert.ok(odtXml(zipPath,memory).includes(detail),detail);
    }
    const manifest=JSON.parse(Buffer.from(readOdtZip(readFileSync(zipPath)).find(x=>x.name==="manifest.json").bytes).toString());
    assert.ok(manifest.pending.some(x=>x.includes("No se ha comprobado el formulario electrónico")));
    assert.match(literal,/sin perjuicio de las variantes autorizadas por el apartado 5 del Anexo I/);
    assert.match(literal,/Identificación de esta ficha: oferta base o variante autorizada/);
    const supplement=manifest.supplements[0];
    assert.equal(supplement.name,"TEXTO_PARA_ANUNCIO_NO_PUBLICABLE.txt");
    assert.equal(approved.review.supplementHashes[0].sha256,supplement.sha256);
    const notice=Buffer.from(readOdtZip(readFileSync(zipPath)).find(x=>x.name===supplement.name).bytes);
    assert.equal(createHash("sha256").update(notice).digest("hex"),supplement.sha256);
    assert.match(notice.toString(),/Variantes: sí/);
    for(const detail of Object.values(variantRules))assert.ok(notice.toString().includes(detail),detail);
  }

  assert.match(literal,/Si persiste el empate tras las preferencias anteriores/);
  assert.match(literal,/Penalidad ficticia de 1 %/);
  assert.doesNotMatch(literal,/Uno o varios lotes. En este caso, indicar lotes reservados/);

  assert.match(literal,/Plazo de garantía: 12 meses/);
  assert.match(literal,/X00000003/);assert.doesNotMatch(literal,/A01004456/);
  assert.match(literal,/No procede la revisión de precios/);
  assert.doesNotMatch(literal,/El tratamiento consistirá en: _{3,}/);
  assert.doesNotMatch(literal,/EXPEDIENTE:\s*_+|TÍTULO:\s*_+/);

  if(mixed)assert.match(literal,/Verificación final de funcionamiento/);
  if(mixed){
    assert.match(odtXml(zipPath,pcap),/Precio unitario ofertado sin IVA/);
    for(const doc of [pcap,memory])assert.match(odtXml(zipPath,doc),/Importe de referencia sin IVA = importe ofertado de «Preventivo» \+ 100 × precio ofertado por hora/);
    const scores=(hours)=>[8200+39*hours,9150+30*hours];
    assert.deepEqual(scores(100),[12100,12150]);assert.deepEqual(scores(120),[12880,12750]);
    await set(row("components",1),"quantity","120");await set(row("components",1),"rateCents","40");
    await saveReview();await see("Datos guardados");
    await click("serv-d20-preview");await see("unidades de D20 no coinciden con las cantidades validadas");
    assert.equal(await field("serv-d20-download").count(),0);
    await set(row("components",1),"quantity","100");await set(row("components",1),"rateCents","48");
    await saveReview();await see("Datos guardados");
    await click("serv-d20-preview");await see("Vista previa preparada");
    console.log("D20: bloqueadas 120 horas a 40 euros aunque mantienen el mismo presupuesto");

    const qualityMethod="15 puntos si la intervención urgente se inicia en una hora; 0 puntos si se mantiene el plazo de cuatro horas.";
    const qualityProof="Compromiso expreso de una hora y cotejo del registro de avisos e intervenciones.";
    await click("lb111Review");await click("lb111Correct");await p.locator(".lb111Method").nth(1).fill(qualityMethod);
    await click("lb111Analyze");await wait("lb111Confirm");await click("lb111Confirm");await wait("lb111Review");
    await finishGuided();
    await click("lb120OpenServiceFromGuided");
    assert.equal(await nested("award.guidedPriceMethod").inputValue(),initialMethod);
    assert.equal(await qr.locator('[data-field="method"]').inputValue(),qualityMethod);
    assert.equal(await qr.locator('[data-field="method"]').evaluate(el=>el.readOnly),true);
    assert.equal(await qr.locator('[data-field="proof"]').inputValue(),"");
    await click("serv-d20-preview");await see("calidad validada.*cambió");
    assert.equal(await field("serv-d20-download").count(),0);
    await set(qr,"proof",qualityProof);await saveReview();await see("Datos guardados");
    await click("serv-d20-preview");await see("Vista previa preparada");
    const qualityDownload=p.waitForEvent("download");await click("serv-d20-download");await (await qualityDownload).saveAs(zipPath);await see("ZIP de revisión descargado");
    for(const name of [pcap,memory]){
      const x=odtXml(zipPath,name);assert.ok(x.includes(initialMethod));assert.ok(x.includes(qualityMethod));assert.ok(!x.includes("se inicia en dos horas"));
    }
    await field("serv-d20-confirm-check").check();await click("serv-d20-confirm");await see("Revisión técnica registrada");
    console.log("D20: recuperado el nuevo umbral de calidad, 15 puntos a una hora sin cambios de precio");
    await click("lb111Review");await click("lb111Correct");await select("lb111ServicePriceComparisonMode","COMPONENTS");await p.locator(".lb111Method").first().fill(revisedMethod);
    assert.equal(await p.locator(".lb111Weight").first().inputValue(),"85");
    await click("lb111Analyze");await wait("lb111Confirm");await click("lb111Confirm");await wait("lb111Review");
    await finishGuided();
    await click("lb120OpenServiceFromGuided");
    assert.equal(await nested("award.guidedPriceMethod").inputValue(),revisedMethod);
    await click("serv-d20-preview");await see("fórmula de precio validada en el paso 3 cambió");
    assert.equal(await field("serv-d20-download").count(),0);
    await saveReview();await see("Datos guardados");
    await click("serv-d20-preview");await see("Vista previa preparada");
    const second=(await p.locator("#serv-d20-result p").first().innerText()).split(": ").at(-1);assert.notEqual(first,second);
    const latest=await p.request.get(url+"/api/adaptive/cases/"+id+"/lb120-service-review").then(r=>r.json());
    const stale=await p.request.post(url+"/api/adaptive/cases/"+id+"/lb120-service-review/download",{data:{revision:latest.revision,packageSha256:first}});assert.equal(stale.status(),409);
    const again=p.waitForEvent("download");await click("serv-d20-download");await (await again).saveAs(zipPath);await see("ZIP de revisión descargado");
    assert.equal(createHash("sha256").update(readFileSync(zipPath)).digest("hex"),second);
    for(const name of [pcap,memory]){
      const x=odtXml(zipPath,name);assert.ok(x.includes(revisedMethod));assert.ok(!x.includes(initialMethod));
      assert.doesNotMatch(x,/Fórmula validada en el paso 3: Para las ofertas admitidas/);
      assert.match(x,/Abono mensual del preventivo/);assert.match(x,/Abono de horas correctivas efectivamente ejecutadas/);
    }
    assert.match(odtXml(zipPath,"PPT_BORRADOR.odt"),/Inicio dentro de cuatro horas/);
    assert.match(odtXml(zipPath,"PPT_BORRADOR.odt"),/Identificar la avería comunicada/);
    assert.match(odtXml(zipPath,"PPT_BORRADOR.odt"),/Registro de aviso e intervención con resultado del diagnóstico/);
    await field("serv-d20-confirm-check").check();await click("serv-d20-confirm");await see("Revisión técnica registrada");
    console.log("D20_GUIADO_PRECIO_MIXTO",id,first,second,zipPath);
    await click("lb117Review");await click("lb117Correct");await finishGuided(118,"SINGLE");
    await click("lb120OpenServiceFromGuided");
    assert.equal(await nested("service.paymentType").inputValue(),"Pago único");
    assert.equal(await nested("service.paymentType").isDisabled(),true);
    for(const entry of [row("components"),row("components",1)]){
      const f=entry.locator('[data-field="paymentCondition"]');
      assert.match(await f.inputValue(),/Pago único tras la completa realización/);
      assert.equal(await f.evaluate(el=>el.readOnly),true);
    }
    await click("serv-d20-preview");await see("El abono de D20 no coincide");
    assert.equal(await field("serv-d20-download").count(),0);
    await saveReview();await see("Datos guardados");
    await click("serv-d20-preview");await see("Vista previa preparada");
    const last=p.waitForEvent("download");await click("serv-d20-download");
    const singlePath=join(out,"Contrata-IA_Arrayan_Pago_unico_NO_PUBLICABLE.zip");
    await (await last).saveAs(singlePath);await see("ZIP de revisión descargado");
    for(const name of [pcap,memory]){
      const x=odtXml(singlePath,name);assert.ok(x.includes(qualityMethod));assert.match(x,/Pago único tras la completa realización/);
      assert.doesNotMatch(x,/Abono mensual del preventivo|Abono de horas correctivas efectivamente ejecutadas/);
    }
    await field("serv-d20-confirm-check").check();await click("serv-d20-confirm");await see("Revisión técnica registrada");
    console.log("D20_GUIADO_PAGO_UNICO",id,singlePath);
  }else console.log("D20_GUIADO_COMPLETO",id,first,zipPath);
 }
 }finally{
 await b?.close();
 await new Promise(r=>server.close(r));
 await rm(dir,{recursive:true,force:true});
}
