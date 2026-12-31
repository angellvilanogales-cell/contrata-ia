export const LB120_SERVICE_REVIEW_SCRIPT = String.raw`(function(){
"use strict";
var CASE="contrataIaAdaptiveCaseId", id="", state=null, preview=null, downloaded=false;
var root, form, result, note, detail, loaded=false, opening=0, edits=0;
var common=[
 ["service.documentTitle","Título breve para los tres documentos (máx. 160 caracteres)","text"],
 ["technical.executionLocality","Localidad principal (municipio, no sede)","text"],["service.paymentType","Forma de pago","select",["Pago único","Pagos parciales"]],
 ["object","Objeto detallado del contrato","textarea"],["cpvMain","Código CPV","text"],["need","Necesidad a cubrir","textarea"],
 ["service.insufficiencyOfOwnMeansJustification","Insuficiencia de medios propios","textarea"],["lots.noDivisionJustification","Motivo de no dividir en lotes","textarea"],
 ["administrative.contractingAuthority","Órgano de contratación","text"],["administrative.promotingUnit","Unidad promotora (si consta)","text"],["service.competenceBasis","Norma de competencia y delegación aplicable (si consta)","text"],["service.technicalAnnexes","Anexos técnicos: identificación y versión, o justificar que no proceden","text"],["technical.executionLocations","Sedes de ejecución (una por línea)","textarea"],
 ["technical.technicalRequirements","Prescripciones técnicas","textarea"],["service.performanceControlRegime","Seguimiento de la prestación","textarea"],
 ["execution.receiptAndAcceptanceRegime","Recepción y conformidad","textarea"],["durationMonths","Plazo inicial (meses)","integer"],["extensionMonths","Prórrogas (meses; 0 si no hay)","integer"],
 ["economic.initialVatAmountCents","IVA inicial (€)","money"]
];
var fundingChoice=["economic.fundingSource","Fuente de financiación","select",["AUTOFINANCED","EU_FUNDS"],["Fondos propios","Fondos europeos"]];
var euFields=[
 ["fund","Fondo y programa EXACTO según acto de financiación (p. ej., Programa FSE+ de Andalucía 2021-2027; FSE+ EaSI es distinto)","text"],
 ["managementMode","Modalidad de gestión acreditada en la resolución o acuerdo","select",["SHARED_ANDALUCIA","DIRECT_EU","PRTR_MRR","OTHER","UNKNOWN"],["Gestión compartida · programa de Andalucía","Gestión directa de la Unión Europea (p. ej., EaSI)","MRR / PRTR","Otro modo de gestión","Pendiente de acreditar (sin emblemas por analogía)"]],
 ["percent","Porcentaje de cofinanciación acreditado (%)","percent"],
 ["operationReference","Referencia de la resolución de financiación y de la operación","textarea"],
 ["obligations","Obligaciones específicas de financiación: publicidad, trazabilidad, comprobación y conservación documental","textarea"],
 ["prtr","¿La actuación corresponde al PRTR / MRR?","select",["Sí","No"]],
 ["prtrMeasures","Componente, inversión, hitos y objetivos, DNSH, antifraude y controles aplicables (según expediente)","textarea"],
 ["arbitration","¿Se prevé arbitraje en los supuestos legalmente admisibles del modelo?","select",["Sí","No"]],
 ["arbitrationDetails","Fundamento, ámbito y condiciones del arbitraje","textarea"]
];
var groups=[
 ["cost","Presupuesto y anualidades",[
 ["budget.directCents","Costes directos (€)","money"],["budget.indirectCents","Costes indirectos (€)","money"],["budget.otherCents","Otros costes y margen (€)","money"],
 ["budget.processing","Tramitación del gasto (distinta de la del expediente)","select",["Ordinaria","Anticipada"]],["budget.pricingEvidence","Fuente y método del cálculo","textarea"],["budget.labour","Desglose laboral o justificación","textarea"]]],
 ["award","Reglas de oferta y condición especial",[
 ["award.pricePoints","Puntos del precio","integer"],["award.guidedPriceMethod","Fórmula de precio validada en el paso 3","textarea"],["award.singleJustification","Motivación si el precio es el único criterio","textarea"],["award.abnormal","Parámetros objetivos de baja anormal","textarea"],
 ["condition.text","Condición especial de ejecución","textarea"],["condition.verification","Cómo se comprueba la condición especial","textarea"]]],
 ["technical","Inventario, tareas y plazos",[
 ["technical.inventory","Inventario o alcance de partida","textarea"]]],
 ["changes","Modificación",[
 ["modification.reductionPercent","Reducción por estabilidad presupuestaria (%; 0 si no se prevé)","integer"],["modification.extensionCents","Valor de las prórrogas (€; 0 si no hay)","money"],["needsBased","¿Hay prestaciones por necesidades (DA 33.ª)?","select",["No","Sí"]],["modification.needsBasedComponents","Prestaciones afectadas por la DA 33.ª (nombre exacto, una por línea)","textarea"],["increase","¿Se prevé modificación al alza por necesidades?","select",["No","Sí"]],
 ["modification.increase.component","Nombre exacto de la prestación unitaria afectada","text"],["modification.increase.extraUnits","Máximo de unidades adicionales","integer"],["modification.increase.cause","Causa objetiva de mayores necesidades","textarea"],["modification.increase.procedure","Cómo se tramita","textarea"]]],
 ["staff","Subrogación",[
 ["subrogation.required","¿Existe obligación de subrogación?","select",["No","Sí"]],["subrogation.reason","Motivación o norma/convenio aplicable","textarea"],["subrogation.source","Referencia a los datos aportados por el empleador","text"],["subrogation.informationPenalty","Penalidad por incumplir el deber de informar sobre la subrogación (pendiente si no se ha concretado)","textarea"]]]
];
var tables={
 components:{title:"Prestaciones y abono",min:1,max:12,fields:[["label","Denominación","text"],["mode","Sistema de precio","select",["FIXED","UNIT"],["Tanto alzado","Precio unitario"]],["amountCents","Importe sin IVA si es a tanto alzado (€)","money"],["quantity","Unidades estimadas si es unitario","integer"],["unit","Unidad (por ejemplo, hora)","text"],["rateCents","Precio máximo por unidad (€)","money"],["paymentCondition","Condición de pago","textarea"]]},
 annualities:{title:"Anualidades con IVA",min:1,max:12,fields:[["year","Ejercicio","integer"],["grossCents","Importe con IVA (€)","money"],["budgetCode","Aplicación presupuestaria","text"]]},
 quality:{title:"Criterios automáticos de calidad",min:0,max:2,fields:[["name","Criterio","text"],["points","Puntos","integer"],["method","Fórmula o baremo objetivo","textarea"],["proof","Acreditación","textarea"],["link","Vinculación con el objeto","textarea"]]},
 tasks:{title:"Tareas técnicas verificables",min:1,max:24,fields:[["scope","Alcance de la tarea","textarea"],["frequency","Frecuencia o activación","text"],["deadline","Plazo de ejecución o respuesta","text"],["proof","Evidencia de cumplimiento","textarea"],["method","Desarrollo de la tarea: actuaciones, secuencia y límites (si corresponde)","textarea"],["means","Medios, materiales o perfiles específicos; o motivo por el que no procede fijarlos","textarea"],["acceptance","Criterio técnico de conformidad: resultados, comprobación y umbrales si proceden","textarea"]]},
 staff:{title:"Filas del Anexo XIV (sin nombres, DNI ni otros datos identificativos directos)",min:0,max:100,fields:[["code","Referencia no nominativa","text"],["agreement","Convenio","text"],["category","Categoría","text"],["contract","Tipo de contrato","text"],["hours","Jornada","text"],["seniority","Antigüedad","text"],["expiry","Vencimiento o no procede","text"],["annualGrossCents","Salario bruto anual (€)","money"],["monthlyContributionCents","Base mensual de cotización (€)","money"],["terms","Pactos aplicables","textarea"]]}
};
var serial=0;
function element(tag,value,cls){var el=document.createElement(tag);if(value)el.textContent=value;if(cls)el.className=cls;return el;}
function button(text,key){var b=element("button",text);b.type="button";b.id=key;return b;}
function get(obj,key){return key.split(".").reduce(function(o,k){return o==null?undefined:o[k];},obj);}
function set(obj,key,val){var parts=key.split("."),last=parts.pop();parts.forEach(function(k){obj=obj[k]||(obj[k]={});});obj[last]=val;}
function field(parent,entry,value){
 var tag=entry[2], wrapper=element("div"), key=entry[0], el=element(tag==="textarea"?"textarea":tag==="select"?"select":"input");
 el.id="serv-d20-input-"+(++serial);el.dataset.field=key;el.dataset.kind=tag;
 if(tag==="select"){
   var e=element("option","Seleccione…");e.value="";el.append(e);
   entry[3].forEach(function(v,i){var option=element("option",entry[4]?entry[4][i]:v);option.value=v;el.append(option);});
 }
 if(tag==="integer") {el.type="number";el.min="0";el.step="1";}
 if(tag==="money"||tag==="percent")el.inputMode="decimal";
 if(value!==undefined&&value!==null) el.value=Array.isArray(value)?value.join("\n"):typeof value==="boolean"?(value?"Sí":"No"):tag==="money"?(value/100).toFixed(2):String(value);
 var label=element("label",entry[1]);label.htmlFor=el.id;wrapper.append(label,el);parent.append(wrapper);return el;
}
function table(container,key,values){
 var def=tables[key], area=element("fieldset"), rows=element("div"), add=button("Añadir fila","serv-d20-add-"+key);
 var guided=key==="quality"&&Array.isArray(state.guidedQuality);
 area.id="serv-d20-table-"+key;area.append(element("legend",def.title),rows);
 if(!guided)area.append(add);
 function append(value){
  if(rows.children.length>=def.max)return;
  var row=element("fieldset");row.dataset.row=key;row.append(element("legend","Fila "+(rows.children.length+1)));
  def.fields.forEach(function(f){var el=field(row,f,value&&value[f[0]]);if(guided&&f[0]!=="proof")el.readOnly=true;});
  var remove=button("Quitar fila","serv-d20-remove-"+(++serial));
  remove.onclick=function(){if(rows.children.length>def.min){row.remove();syncFields();dirty();}};
  if(key==="tasks"){
   var propose=button("Proponer desarrollo técnico","serv-d20-task-propose-"+(++serial));
   var advice=element("p","","muted");
   propose.onclick=function(){
    var read=function(k){return row.querySelector('[data-field="'+k+'"]').value.trim();};
    var put=function(k,v){var el=row.querySelector('[data-field="'+k+'"]');if(!el.value.trim())el.value=v;};
    var scope=read("scope"),frequency=read("frequency"),deadline=read("deadline"),proof=read("proof");
    if(!scope||!frequency||!deadline||!proof){advice.textContent="Complete el alcance, frecuencia, plazo y evidencia para proponer el desarrollo.";return;}
    var lower=scope.toLocaleLowerCase("es-ES"), method, acceptance;
    if(/correctiv|aver[ií]a|diagn[oó]stic|reparaci[oó]n/.test(lower)){
     method="Identificar la incidencia y el elemento afectado; registrar el diagnóstico, las actuaciones comprendidas en el alcance y el resultado. Diferenciar el momento de activación, el inicio de la actuación y, cuando corresponda, su cierre, sin añadir plazos distintos de los establecidos.";
     acceptance="Contrastar la incidencia registrada, la actuación efectuada y la evidencia del resultado. Si la incidencia no queda resuelta, registrar su situación sin dar por conforme una actuación que no cumpla el alcance o plazo definidos.";
    }else if(/preventiv|equipo|climatiz|bombas? de calor|unidades? interiores?|instalaci[oó]n|filtro/.test(lower)){
     method="Identificar los equipos o elementos afectados según el inventario validado. Ejecutar las operaciones descritas para esta tarea, registrar el estado observado y documentar el resultado y las anomalías detectadas.";
     if(/filtro/.test(lower)&&/limpieza|limpiar/.test(lower))method+=" Identificar los filtros sobre los que se ha efectuado la limpieza y reflejar su estado una vez finalizada.";
     acceptance="Contrastar los elementos incluidos en el alcance con las operaciones y resultados documentados; comprobar la frecuencia y el plazo indicados. La evidencia deberá permitir distinguir las actuaciones ejecutadas de las pendientes.";
    }else if(/limpieza|aseo|superficie|zona/.test(lower)){
     method="Organizar las actuaciones por las zonas y superficies expresamente comprendidas en el alcance. Registrar las operaciones previstas y su ejecución en cada zona, con la frecuencia indicada, e identificar las incidencias o actuaciones no realizadas.";
     if(/consumible/.test(lower))method+=" Dejar constancia de la comprobación de los consumibles incluidos en la prestación.";
     acceptance="Verificar las zonas tratadas, las operaciones previstas y el cumplimiento de la frecuencia mediante la evidencia indicada. Registrar las deficiencias detectadas y distinguir su subsanación cuando corresponda.";
    }else if(/formaci[oó]n|curso|taller|sesión/.test(lower)){
     method="Identificar la actividad formativa y las actuaciones definidas para ella. Documentar la ejecución conforme al programa o alcance validado y las incidencias que afecten a su desarrollo.";
     if(/evaluaci[oó]n|evaluar/.test(lower))method+=" Registrar la evaluación prevista y su resultado conforme al método establecido en el alcance.";
     acceptance="Contrastar la actividad efectuada con el alcance, frecuencia y plazo indicados, y comprobar los resultados que se hayan exigido mediante la evidencia definida.";
    }else{
     method="Desarrollar las actuaciones descritas en el alcance de esta tarea y dejar constancia de las operaciones realizadas y su resultado mediante la evidencia prevista. En caso de incidencia, reflejarla en el régimen de seguimiento del contrato.";
     acceptance="Comprobar el resultado descrito en la tarea y su ejecución dentro del plazo establecido. La comprobación se efectuará contrastando la evidencia de cumplimiento especificada en esta tarea.";
    }
    put("method",method);put("acceptance",acceptance);
    advice.textContent="Propuesta editable, basada en los datos de esta fila. Concreta los pasos y el resultado que se debe comprobar cuando dispongas de ellos; confirma los medios o justifica por qué no se fijan. No se han añadido cantidades, marcas, titulaciones, frecuencias ni plazos."+( /preventiv/.test(lower)&&/correctiv/.test(lower)?" Si las actuaciones preventivas y correctivas tienen plazos o activaciones diferentes, sepáralas en dos tareas.":"");
    dirty();
   };
   row.append(propose,advice);
  }
  if(!guided)row.append(remove);rows.append(row);
 }
 (Array.isArray(values)?values:[]).forEach(append);
 while(rows.children.length<def.min)append();
 add.onclick=function(){append();syncFields();dirty();};
 container.append(area);
}
function input(el,optional){
 var v=el.value.trim(), label=el.previousElementSibling.textContent;
 if(!v){if(optional)return undefined;throw new Error("Complete: "+label+".");}
 if(el.dataset.kind==="percent"){
  if(!/^\d{1,3}(?:[.,]\d{1,4})?$/.test(v)||Number(v.replace(",","."))<=0||Number(v.replace(",","."))>100)throw new Error("Indique un porcentaje superior a 0 y no mayor de 100.");
  return Number(v.replace(",","."));
 }
 if(el.dataset.kind==="money"){
  if(!/^\d{1,9}(?:[.,]\d{1,2})?$/.test(v))throw new Error("Importe no válido en "+label+". No use separadores de miles.");
  var p=v.replace(",",".").split(".");return Number(p[0])*100+Number((p[1]||"").padEnd(2,"0"));
 }
 if(el.dataset.kind==="integer"){
  if(!/^\d{1,9}$/.test(v))throw new Error("Número no válido en "+label+".");return Number(v);
 }
 return v;
}
function fields(container,def,optional){var out={};def.forEach(function(f){var el=container.querySelector('[data-field="'+f[0]+'"]');out[f[0]]=input(el,optional&&optional.indexOf(f[0])>=0);});return out;}
function rowValues(key){
 var out=[];
 form.querySelectorAll('[data-row="'+key+'"]').forEach(function(r){
  if(key!=="components"){out.push(fields(r,tables[key].fields,key==="tasks"?["method","means","acceptance"]:undefined));return;}
  var mode=input(r.querySelector('[data-field="mode"]')), valid=tables[key].fields.filter(function(f){return (mode==="FIXED"?["quantity","rateCents","unit"]:["amountCents"]).indexOf(f[0])<0;});
  var x=fields(r,valid);
  if(mode==="UNIT") x.amountCents=x.quantity*x.rateCents;
  out.push(x);
 });return out;
}
function collect(){
 var optional=["service.documentTitle","technical.executionLocality","service.paymentType","administrative.promotingUnit","service.competenceBasis","service.technicalAnnexes"];
 var x=fields(form,common,optional);
 var funding=input(form.querySelector('[data-field="economic.fundingSource"]'));x["economic.fundingSource"]=funding;
 if(funding==="EU_FUNDS"){
   var eu=fields(form,euFields,["managementMode","prtrMeasures","arbitrationDetails"]);
   if(!eu.managementMode)eu.managementMode="UNKNOWN";
   eu.prtr=eu.prtr==="Sí";eu.arbitration=eu.arbitration==="Sí";
   if(eu.prtr&&!eu.prtrMeasures)throw Error("Concreta las medidas PRTR acreditadas en el expediente.");
   if(eu.arbitration&&!eu.arbitrationDetails)throw Error("Concreta el fundamento y las condiciones del arbitraje.");
   eu.prtrMeasures=eu.prtr?eu.prtrMeasures:"";eu.arbitrationDetails=eu.arbitration?eu.arbitrationDetails:"";
   x["service.asaEuFunding"]=eu;
 }
  optional.forEach(function(k){if(k==="administrative.promotingUnit"&&!x[k])delete x[k];else x[k]=x[k]||"";}); x["technical.executionLocations"]=x["technical.executionLocations"].split(/\n+/).map(function(a){return a.trim();}).filter(Boolean);
 var rows=rowValues("components"), annualities=rowValues("annualities"), quality=rowValues("quality"), tasks=rowValues("tasks");
 var review={}, choices=fields(form,[groups[3][2].find(function(f){return f[0]==="increase";}),groups[4][2][0]]);
 groups.forEach(function(g){g[2].forEach(function(f){
   var k=f[0];if(k==="increase"||k==="needsBased"||k==="modification.needsBasedComponents"||k==="subrogation.required"||k==="subrogation.informationPenalty")return;
   if(k.indexOf("modification.increase.")===0&&choices.increase!=="Sí")return;
   if(k==="subrogation.source"&&choices["subrogation.required"]!=="Sí")return;
   if(k==="award.singleJustification"&&quality.length)return;
   if(k==="award.guidedPriceMethod"&&!state.guidedPrice)return;
   set(review,k,input(form.querySelector('[data-field="'+k+'"]')));
 });});
 var needs=input(form.querySelector('[data-field="needsBased"]'),true);
 if(needs==="No")review.modification.needsBasedComponents=[];
 if(needs==="Sí")review.modification.needsBasedComponents=input(form.querySelector('[data-field="modification.needsBasedComponents"]')).split(/\n+/).map(function(x){return x.trim();}).filter(Boolean);
 if(choices.increase!=="Sí")review.modification.increase=null;
 review.subrogation.required=choices["subrogation.required"]==="Sí";
 var penalty=review.subrogation.required&&input(form.querySelector('[data-field="subrogation.informationPenalty"]'),true);if(penalty)review.subrogation.informationPenalty=penalty;
 review.subrogation.staff=review.subrogation.required?rowValues("staff"):[];
 review.award.quality=quality;review.budget.annualities=annualities;review.technical.tasks=tasks;
 x["service.priceComponents"]=rows;x["service.asaReviewDecisions"]=review;
 x.baseTenderBudgetCents=rows.reduce(function(s,r){return s+r.amountCents;},0);
 x["economic.initialPblVatIncludedCents"]=x.baseTenderBudgetCents+x["economic.initialVatAmountCents"];
 var change=review.modification.increase, row=change&&rows.find(function(r){return r.label===change.component;});
 x["economic.legalEstimatedValueCents"]=x.baseTenderBudgetCents+review.modification.extensionCents+(row&&row.mode==="UNIT"?row.rateCents*change.extraUnits:0);
 return x;
}
function status(message,kind){
 note.textContent=message;note.className=kind||"muted";
 detail.replaceChildren(element("span",message));detail.className=kind||"muted";
 if(kind!=="warning")return;
 var links=[
  [/financiaci[oó]n|cofinanciaci[oó]n|PRTR|arbitraje|fondo europeo/i,'[data-field="economic.fundingSource"]','Revisar financiación'],
  [/título breve/i,'[data-field="service.documentTitle"]','Completar título breve'],
  [/anualidades/i,'#serv-d20-table-annualities','Revisar anualidades'],
  [/costes directos/i,'[data-field="budget.directCents"]','Revisar desglose de costes'],
  [/100 puntos|anormal/i,'[data-field="award.pricePoints"]','Revisar criterios'],
  [/DA 33/i,'[data-field="needsBased"]','Revisar contratación por necesidades'],
  [/valor estimado|modificación|prestación estimada/i,'[data-field="increase"]','Revisar modificación'],
  [/subrogación|Anexo (?:XIV|XVI)/i,'[data-field="subrogation.required"]','Revisar subrogación'],
  [/inventario|sede|lugar de ejecución/i,'[data-field="technical.executionLocations"]','Revisar sedes y alcance']
 ];
 var hit=links.find(function(x){return x[0].test(message);});
 if(hit){
   var target=form.querySelector(hit[1]);if(!target)return;
   var jump=button(hit[2],"serv-d20-correct");
   jump.onclick=function(){target.scrollIntoView({block:"start"});var focus=target.matches("input,textarea,select")?target:target.querySelector("input,textarea,select");if(focus)focus.focus({preventScroll:true});};
   detail.append(jump);
 }
}
function dirty(){++edits;var check=document.getElementById("serv-d20-data-check");if(check)check.checked=false;loaded=false;preview=null;downloaded=false;result.replaceChildren();status("Hay cambios sin guardar. Confirme los datos y vuelva a comprobar el borrador.");}
function now(){return localStorage.getItem(CASE)||"";}
async function request(action,body,key){
 var current=key||id;
 var response=await fetch("/api/adaptive/cases/"+encodeURIComponent(current)+"/lb120-service-review"+(action?"/"+action:""),{
   credentials:"same-origin",method:body?"POST":"GET",headers:{"content-type":"application/json"},body:body?JSON.stringify(body):undefined});
 if(!response.ok){var err=await response.json().catch(function(){return {};});throw new Error(err.error||"No se pudo completar la revisión.");}
 if(current!==id||current!==now())throw new Error("Cambió el expediente activo. Vuelva a abrir el borrador.");
 return action==="download"||action==="lot-offer-forms"||action==="lot-download"?response:response.json();
}
function editLotOffers(container){
 var info=state.lotOffers;if(!info)return;if(!info.available){(info.missing||[]).forEach(function(t){container.append(element("p",t,"warning"));});return;}
 var area=element("fieldset");area.id="serv-d20-lot-offers";area.append(element("legend","Fichas económicas y presentación por lotes"),element("p","Se recuperan los lotes, sus CPV y sus importes validados. Complete solo sus prestaciones y reglas de oferta. La ficha no sustituye al Anexo V oficial.","info"));
 if(info.stale)area.append(element("p","El expediente cambió. Se recuperan las respuestas anteriores como propuesta; revise sus importes y alcance antes de volver a validarlas.","warning"));
 var saved=info.values||info.previousValues||{},limits=info.priorLimits||{};
 var maxOffer=field(area,["maxOfferableLots","Número máximo de lotes a los que se puede licitar (todos = "+info.lots.length+")","integer"],limits.maxOfferableLots??saved.maxOfferableLots);
 var maxAward=field(area,["maxAwardableLots","Número máximo de lotes adjudicables a una misma persona licitadora","integer"],limits.maxAwardableLots??saved.maxAwardableLots);
 if(limits.maxOfferableLots!==undefined)maxOffer.readOnly=true;
 if(limits.maxAwardableLots!==undefined)maxAward.readOnly=true;
 var why=field(area,["restrictionJustification","Justificación de los límites, si se establecen","textarea"],saved.restrictionJustification);
 var rule=field(area,["allocationRule","Regla objetiva de adjudicación si se supera el máximo adjudicable","textarea"],saved.allocationRule);
 var integrated=field(area,["integratedOffers","¿Se admiten ofertas integradoras (art. 99.5 LCSP)?","select",["Sí","No"]],saved.integratedOffers);
 var rows=[],localEdits=0;
 info.lots.forEach(function(lot){
  var box=element("fieldset");box.append(element("legend",lot.name+" · "+lot.id),element("p",lot.description),element("p","Base máxima del lote sin IVA: "+new Intl.NumberFormat("es-ES",{style:"currency",currency:"EUR"}).format(lot.economics.initialNetCents/100),"info"));
  var group=element("div"),add=button("Añadir prestación","serv-d20-lot-add-"+(++serial));box.append(group,add);area.append(box);
  function append(c){
   if(group.children.length>=12)return;
   var r=element("fieldset");r.append(element("legend","Prestación"));
   tables.components.fields.forEach(function(f){field(r,f,c&&c[f[0]]);});
   function mode(){var unit=r.querySelector('[data-field="mode"]').value==="UNIT";["quantity","rateCents","unit","amountCents"].forEach(function(k){r.querySelector('[data-field="'+k+'"]').parentNode.hidden=k==="amountCents"?unit:!unit;});}
   r.querySelector('[data-field="mode"]').addEventListener("change",mode);mode();
   var remove=button("Quitar prestación","serv-d20-lot-remove-"+(++serial));remove.onclick=function(){if(group.children.length>1){r.remove();changed();}};r.append(remove);group.append(r);
  }
  var prior=(saved.rows||[]).find(function(r){return r.lotId===lot.id;});
  (prior?prior.components:[null]).forEach(append);
  add.onclick=function(){append(null);changed();};
  rows.push({lotId:lot.id,group:group});
 });
 var check=element("input");check.type="checkbox";check.id="serv-d20-lot-confirm";
 var label=element("label"," He comprobado las prestaciones, límites y reglas de cada lote.");label.htmlFor=check.id;label.prepend(check);
 var saveLots=button("Guardar y validar fichas por lote","serv-d20-lot-save"),downloadLots=button("Descargar fichas de oferta ODT (no publicables)","serv-d20-lot-download");
 var msg=element("p",info.current?"Fichas guardadas.": "", "info");
 if(info.current&&saved.integratedOffers)msg.textContent="Ofertas integradoras admitidas: la ficha separada no cubre esta casuística y no se habilita su descarga.";
 downloadLots.disabled=!info.formsReady;
 function changed(){++localEdits;check.checked=false;downloadLots.disabled=true;var terms=container.querySelector("#serv-d20-lot-conditions");if(terms)terms.remove();msg.textContent="Hay cambios sin validar.";}
 area.addEventListener("input",function(e){if(e.target!==check)changed();});
 area.addEventListener("change",function(e){if(e.target!==check)changed();});
 area.append(label,saveLots,downloadLots,msg);
 saveLots.onclick=async function(){
  try{
   if(!check.checked)throw Error("Confirme las fichas antes de guardar.");
   var values={maxOfferableLots:input(maxOffer),maxAwardableLots:input(maxAward),restrictionJustification:input(why,true)||"",allocationRule:input(rule,true)||"",integratedOffers:input(integrated)==="Sí",rows:rows.map(function(l){return {lotId:l.lotId,components:Array.from(l.group.children).map(function(r){var unit=input(r.querySelector('[data-field="mode"]'))==="UNIT",def=tables.components.fields.filter(function(f){return (unit?["amountCents"]:["quantity","rateCents","unit"]).indexOf(f[0])<0;});var v=fields(r,def);if(unit)v.amountCents=v.quantity*v.rateCents;return v;})};})};
   saveLots.disabled=true;downloadLots.disabled=true;
   var editVersion=localEdits,response=await request("lot-offers",{revision:state.revision,confirmData:true,values:values});
   state=response;
   document.dispatchEvent(new CustomEvent("contrata-ia:document-evidence-updated",{detail:{caseId:id}}));
   msg.textContent=response.lotOffers.formsReady?"Fichas económicas validadas. Puede descargar el documento intermedio.":"Decisiones guardadas. La oferta integradora requiere su propia materialización.";
   downloadLots.disabled=!response.lotOffers.formsReady||editVersion!==localEdits;
   if(editVersion!==localEdits)msg.textContent="Se guardó una versión anterior. Hay cambios sin validar.";else editLotConditions(container);
  }catch(e){msg.textContent=e.message;}finally{saveLots.disabled=false;}
 };
 downloadLots.onclick=async function(){
  try{
   downloadLots.disabled=true;
   var editVersion=localEdits,response=await request("lot-offer-forms",{revision:state.revision});
   var href=URL.createObjectURL(await response.blob()), a=element("a");
   a.href=href;a.download="FICHAS_OFERTA_LOTES_NO_PUBLICABLE.odt";a.click();setTimeout(function(){URL.revokeObjectURL(href);},1000);
  }catch(e){msg.textContent=e.message;}finally{downloadLots.disabled=editVersion!==localEdits;}
 };
 container.append(area);
}
function editLotConditions(container){
 var previous=container.querySelector("#serv-d20-lot-conditions");if(previous)previous.remove();
 var info=state.lotConditions;if(!info||!info.available)return;
 var view=element("fieldset");view.id="serv-d20-lot-conditions";
 view.append(element("legend","Condiciones y adjudicación por lote"),element("p","Cada lote conserva sus criterios propios, tareas y obligaciones. Se reutilizan las fichas económicas; los datos anteriores son propuestas hasta que confirme.","info"));
 if(info.stale)view.append(element("p","Han cambiado datos de origen. Revise las condiciones recuperadas antes de guardar.","warning"));
 var old=info.values||info.previousValues||{},needsAllocation=state.lotOffers.values.maxAwardableLots<state.lotOffers.values.maxOfferableLots;
 var preference=field(view,["preference","¿La regla de asignación validada requiere declarar el orden de preferencia (Anexo II)?","select",["Sí","No"]],needsAllocation?old.preference:false);
 if(!needsAllocation)preference.disabled=true;
 var definitions=[
 ["durationMonths","Plazo inicial del lote (meses)","integer"],["extensionMonths","Prórroga del lote (meses; 0 si no procede)","integer"],["durationJustification","Motivación si el plazo difiere del máximo global","textarea"],["start","Hecho que inicia la ejecución","text"],["location","Lugar de ejecución de este lote","text"],
 ["annexIv","¿Servicio comprendido en el Anexo IV LCSP?","select",["Sí","No"]],["intellectual","¿Prestación de carácter intelectual? (no admitida en ASA)","select",["Sí","No"]],["pluralityRequired","¿Pluralidad obligatoria por las características del servicio (art. 145.3)?","select",["Sí","No"]],
 ["pricePoints","Puntos del precio","integer"],["priceMode","Fórmula de precio: seleccione propuesta de razón o fórmula propia","select",["RATIO","CUSTOM"],["Proporción menor importe admitido / oferta","Otra fórmula objetiva"]],["priceFormula","Fórmula propia, si se elige","textarea"],["priceJustification","Motivación de la fórmula de precio","textarea"],["singleJustification","Motivación si solo se utiliza precio","textarea"],["abnormal","Parámetros objetivos de anormalidad del lote (art. 149)","textarea"],["tieBreak","Desempate entre licitadores del mismo lote","textarea"]
 ];
 var lists={
  quality:{title:"Criterios automáticos de calidad",min:0,max:12,fields:[...tables.quality.fields,["offerInput","Dato exacto que consigna el licitador en su oferta","text"]]},
  tasks:{title:"Tareas, plazos y recepción",min:1,max:24,fields:[["name","Tarea o entregable","text"],["method","Desarrollo y requisitos mínimos","textarea"],["means","Medios o motivación de no especificarlos","textarea"],["frequency","Frecuencia o activación","text"],["deadlineValue","Plazo de ejecución o respuesta","integer"],["deadlineUnit","Unidad","select",["HOUR","DAY","BUSINESS_DAY","MONTH"],["Horas","Días naturales","Días hábiles","Meses"]],["trigger","Hecho desde el que se computa el plazo","text"],["proof","Evidencia documental de ejecución","textarea"],["acceptance","Criterio técnico de conformidad","textarea"]]},
  obligations:{title:"Condiciones especiales de ejecución (art. 202)",min:1,max:12,fields:[["name","Denominación de la obligación","text"],["kind","Tipo","select",["SOCIAL","ENVIRONMENTAL","ETHICAL","OTHER"],["Social","Medioambiental","Ética","Otra"]],["obligation","Obligación concreta","textarea"],["link","Vinculación con este lote","textarea"],["verification","Evidencia de comprobación","textarea"],["effect","Régimen de incumplimiento","select",["GENERAL","ESSENTIAL","SERIOUS","PENALTY"],["Régimen general","Obligación esencial","Infracción grave","Penalidad específica"]],["effectDetail","Motivación y graduación de la consecuencia cuando proceda","textarea"],["penaltyBps","Penalidad (centésimas de %; 100 = 1 %; máx. 1000 = 10 %)","integer"]]}
 };
 var lotBoxes=[],version=0,previewHash=null;
 var check=element("input");check.type="checkbox";check.id="serv-lot-terms-confirm";
 var label=element("label"," He contrastado y confirmo las condiciones de cada lote.");label.htmlFor=check.id;label.prepend(check);
 var saveTerms=button("Guardar y validar condiciones por lote","serv-lot-terms-save"),prepare=button("Comprobar terna de borradores por lote","serv-lot-terms-preview"),download=button("Descargar PCAP, Memoria y PPT (no publicables)","serv-lot-terms-download"),message=element("p",info.current?"Condiciones guardadas.":"");
 prepare.disabled=!info.current;download.disabled=true;
 function changed(){version++;check.checked=false;previewHash=null;prepare.disabled=true;download.disabled=true;message.textContent="Cambios por validar.";}
 function list(box,key,prior){
  var def=lists[key],group=element("div"),holder=element("fieldset"),add=button("Añadir "+(key==="quality"?"criterio":key==="tasks"?"tarea":"condición"),"serv-lot-terms-add-"+(++serial));holder.dataset.lotList=key;holder.append(element("legend",def.title),group,add);box.append(holder);
  function append(v){if(group.children.length>=def.max)return;var row=element("fieldset");row.append(element("legend",def.title));def.fields.forEach(function(f){field(row,f,v&&v[f[0]]);});
   function sync(){if(key==="obligations"){var mode=row.querySelector('[data-field="effect"]').value;row.querySelector('[data-field="effectDetail"]').parentNode.hidden=mode==="GENERAL";row.querySelector('[data-field="penaltyBps"]').parentNode.hidden=mode!=="PENALTY";}}
   row.addEventListener("change",sync);sync();var remove=button("Quitar fila","serv-lot-terms-remove-"+(++serial));remove.onclick=function(){if(group.children.length>def.min){row.remove();changed();}};row.append(remove);group.append(row);}
  (Array.isArray(prior)?prior:[]).forEach(append);while(group.children.length<def.min)append(null);add.onclick=function(){append(null);changed();};return group;
 }
 state.lotOffers.lots.forEach(function(lot){
  var prior=(old.rows||[]).find(function(r){return r.lotId===lot.id;})||{};
  var box=element("fieldset");box.dataset.lotConditionsId=lot.id;box.append(element("legend",lot.name+" · "+lot.id),element("p",lot.description,"info"));
  var top=element("div");box.append(top);
  definitions.forEach(function(f){var fallback=f[0]==="durationMonths"?state.values.durationMonths:f[0]==="extensionMonths"?state.values.extensionMonths:f[0]==="location"&&Array.isArray(state.values["technical.executionLocations"])?state.values["technical.executionLocations"].join("; "):undefined;field(top,f,prior[f[0]]??fallback);});
  function sync(){top.querySelector('[data-field="priceFormula"]').parentNode.hidden=top.querySelector('[data-field="priceMode"]').value!=="CUSTOM";}
  top.addEventListener("change",sync);sync();
  var groups={};Object.keys(lists).forEach(function(k){groups[k]=list(box,k,prior[k]);});
  lotBoxes.push({lot,top,groups});view.append(box);
 });
 view.addEventListener("input",function(e){if(e.target!==check)changed();});view.addEventListener("change",function(e){if(e.target!==check)changed();});
 view.append(label,saveTerms,prepare,download,message);
 saveTerms.onclick=async function(){try{
  if(!check.checked)throw Error("Confirme las condiciones antes de guardar.");
  var values={preference:input(preference)==="Sí",rows:lotBoxes.map(function(l){
   var v=fields(l.top,definitions,["durationJustification","priceFormula","singleJustification"]);
   ["annexIv","intellectual","pluralityRequired"].forEach(function(k){v[k]=v[k]==="Sí";});v.lotId=l.lot.id;
   Object.keys(lists).forEach(function(k){v[k]=Array.from(l.groups[k].children).map(function(r){return fields(r,lists[k].fields,k==="obligations"?["effectDetail","penaltyBps"]:undefined);});});
   return v;
  })};
  saveTerms.disabled=true;prepare.disabled=true;download.disabled=true;var ver=version,response=await request("lot-conditions",{revision:state.revision,confirmData:true,values:values});
  state=response;previewHash=null;prepare.disabled=ver!==version||!state.lotConditions.current;message.textContent=prepare.disabled?"Se guardó una versión anterior. Hay cambios por validar.":"Condiciones por lote guardadas y validadas.";
  document.dispatchEvent(new CustomEvent("contrata-ia:document-evidence-updated",{detail:{caseId:id}}));
 }catch(e){message.textContent=e.message;}finally{saveTerms.disabled=false;}};
 prepare.onclick=async function(){try{prepare.disabled=true;download.disabled=true;var ver=version,result=await request("lot-preview",{revision:state.revision});if(ver!==version)return;previewHash=result.packageSha256;message.textContent="Terna comprobada: "+result.audit.checks+" comprobaciones por lote; "+result.audit.issues.length+" discrepancias. Restan decisiones generales. NO PUBLICABLE.";download.disabled=false;}catch(e){message.textContent=e.message;}finally{prepare.disabled=!state.lotConditions.current||!check.checked&&version>0;}};
 download.onclick=async function(){try{download.disabled=true;if(!previewHash)throw Error("Prepare la vista previa vigente.");var ver=version,response=await request("lot-download",{revision:state.revision,packageSha256:previewHash});if(ver!==version)return;var href=URL.createObjectURL(await response.blob()),a=element("a");a.href=href;a.download="Contrata-IA_"+id+"_LOTES_NO_PUBLICABLE.zip";a.click();setTimeout(function(){URL.revokeObjectURL(href);},1000);}catch(e){message.textContent=e.message;}finally{download.disabled=!previewHash;}};
 container.append(view);
}
function syncFields(){
 var funding=form.querySelector('[data-field="economic.fundingSource"]'),euArea=form.querySelector("#serv-d20-eu-funding");
 if(funding&&euArea){
   euArea.hidden=funding.value!=="EU_FUNDS";
   euArea.querySelector('[data-field="prtrMeasures"]').parentNode.hidden=euArea.querySelector('[data-field="prtr"]').value!=="Sí";
   euArea.querySelector('[data-field="arbitrationDetails"]').parentNode.hidden=euArea.querySelector('[data-field="arbitration"]').value!=="Sí";
   var staffLegend=form.querySelector("#serv-d20-table-staff legend");
   if(staffLegend)staffLegend.textContent="Filas del Anexo "+(funding.value==="EU_FUNDS"?"XVI":"XIV")+" (sin nombres, DNI ni otros datos identificativos directos)";
 }

 var change=form.querySelector('[data-field="increase"]'),sub=form.querySelector('[data-field="subrogation.required"]');
 if(!change||!sub)return;
 form.querySelectorAll('[data-field^="modification.increase."]').forEach(function(e){e.parentNode.hidden=change.value!=="Sí";});
 form.querySelector('[data-field="subrogation.source"]').parentNode.hidden=sub.value!=="Sí";
 form.querySelector('[data-field="subrogation.informationPenalty"]').parentNode.hidden=sub.value!=="Sí";
 form.querySelector('[data-field="modification.needsBasedComponents"]').parentNode.hidden=form.querySelector('[data-field="needsBased"]').value!=="Sí";
 document.getElementById("serv-d20-table-staff").hidden=sub.value!=="Sí";
 form.querySelector('[data-field="award.singleJustification"]').parentNode.hidden=!!form.querySelector('[data-row="quality"]');
 form.querySelectorAll('[data-row="components"]').forEach(function(row){
   if(state.guidedPayment&&state.guidedPayment.mode==="SINGLE"){
     var payment=row.querySelector('[data-field="paymentCondition"]');payment.readOnly=true;payment.value=state.guidedPayment.statement;
   }
   var unit=row.querySelector('[data-field="mode"]').value==="UNIT";
   ["quantity","rateCents","unit","amountCents"].forEach(function(k){row.querySelector('[data-field="'+k+'"]').parentNode.hidden=k==="amountCents"?unit:!unit;});
 });
}
var pcapRoutes={
 processing:["Ir a Procedimiento","lb109ProcedureBlock","lb109Review"],
 authorization:["Ir a Aptitud","lb110CapacityBlock","lb110Review"],
 subcontracting:["Ir a Subcontratación","lb114Block","lb114Review"],
 priceRevision:["Ir a Revisión de precios","lb116Block","lb116Review"],
 guarantees:["Ir a Garantías","lb112GuaranteesBlock","lb112Review"],
 execution:["Ir a Ejecución","lb117Block","lb117Review"],
 data:["Ir a Datos y seguridad","lb119Block","lb119Review"],
 criteria:["Ir a Criterios de adjudicación","lb111AwardBlock","lb111Review"],
 conditions:["Ir a Condiciones especiales","lb113Block","lb113Review"]
};
function appendSourceNotice(container,item){
 if(item.block==="data"){var dataNotice=element("p",item.detail,"warning"),dataReview=button("Revisar Datos y seguridad (D19)");dataReview.onclick=function(){document.dispatchEvent(new CustomEvent("contrata-ia:review-service-data",{detail:{caseId:now()}}));};dataNotice.append(" ",dataReview);container.append(dataNotice);return;}
 var ref=pcapRoutes[item.block], p=element("p",item.detail,"warning");
 var origin=ref&&document.getElementById(ref[1]);if(origin&&origin.textContent.trim()){
   var link=button(ref[0],"serv-d20-origin-"+item.block);
   link.removeAttribute("id");
   link.dataset.pcapOrigin=item.block;
   link.onclick=function(){
     var target=document.getElementById(ref[2])||origin.querySelector("button");
     origin.scrollIntoView({block:"start"});if(target)target.focus({preventScroll:true});
   };
   p.append(" ",link);
 }
 container.append(p);
}
function editView(){
 form.replaceChildren();var values=state.values||{}, data=values["service.asaReviewDecisions"]||{};
 var section=element("fieldset");section.append(element("legend","Datos del expediente"));common.forEach(function(f){field(section,f,values[f[0]]);});form.append(section);
 var funds=element("fieldset");funds.append(element("legend","Financiación y selección del modelo oficial"));
 var fundingSelect=field(funds,fundingChoice,values["economic.fundingSource"]||state.funding);
 if(state.fundingValidated===true){fundingSelect.disabled=true;funds.append(element("p","Fuente recuperada de Procedimiento. Para modificarla, revise la decisión en ese paso.","info"));}
 var euArea=element("fieldset");euArea.id="serv-d20-eu-funding";euArea.append(element("legend","Datos de la financiación europea"),element("p","Compruebe estos datos en el acuerdo o resolución de financiación. No se asigna automáticamente un fondo, porcentaje ni obligaciones. Para MRR/PRTR deben revisarse las obligaciones específicas de los hitos, objetivos y controles; para otros fondos, las condiciones que correspondan a su programa.","info"));
 var eu=values["service.asaEuFunding"]||{};euFields.forEach(function(f){field(euArea,f,eu[f[0]]);});funds.append(euArea);form.append(funds);
 var paymentType=section.querySelector('[data-field="service.paymentType"]');
 if(state.guidedPayment){
   paymentType.disabled=true;
   section.append(element("p","Régimen validado en Ejecución: "+state.guidedPayment.statement+" Cambie la modalidad en ese paso.","info"));
 }
 if(state.paymentGuidanceError)section.append(element("p",state.paymentGuidanceError,"warning"));
 if(state.pcapSources){
   var sources=element("fieldset");sources.append(element("legend","Decisiones del PCAP recuperadas del recorrido"));
   var info=state.pcapSources;
   if(info.mode)sources.append(element("p","Tramitación del expediente: "+(info.mode==="URGENTE"?"urgente":"ordinaria")+(info.urgencyDate?" · Resolución: "+info.urgencyDate:"")+".","info"));
   if(info.authorization)sources.append(element("p",info.authorization.text,"info"));
   if(info.subcontracting.rules.general)sources.append(element("p",info.subcontracting.rules.general,"info"));
   var opts=state.tenderDecisions?.options;
   if(opts){
     function chosen(x){return x==="YES"?"Sí":x==="NO"?"No":"Pendiente";}
     var reserve4={NO:"No",CEE:"Centros especiales de empleo de iniciativa social",EI:"Empresas de inserción",BOTH:"Ambos tipos"};
     sources.append(element("p","Mesa: "+chosen(opts.mesa)+" · Variantes: "+chosen(opts.variants)+" · Reserva DA 4.ª: "+(reserve4[opts.reserve4]||"Pendiente")+" · DA 48.ª: "+chosen(opts.reserve48)+".","info"));
   }
   (info.issues||[]).concat(state.pcapCompletion?.issues||[],state.tenderDecisions?.issues||[]).forEach(function(issue){appendSourceNotice(sources,issue);});
   section.append(sources);
 }
 table(form,"components",values["service.priceComponents"]);
 groups.forEach(function(g){
  var area=element("fieldset");area.append(element("legend",g[1]));
  g[2].forEach(function(f){var scope=get(data,"modification.needsBasedComponents");var value=f[0]==="needsBased"?(Array.isArray(scope)?scope.length>0:undefined):f[0]==="increase"?(get(data,"modification")?!!get(data,"modification.increase"):undefined):get(data,f[0]);field(area,f,value);});
  if(g[0]==="cost")table(area,"annualities",get(data,"budget.annualities"));
  if(g[0]==="award"){
   var method=area.querySelector('[data-field="award.guidedPriceMethod"]');method.readOnly=true;
   method.parentNode.hidden=!state.guidedPrice;
   var points=area.querySelector('[data-field="award.pricePoints"]');points.readOnly=!!state.guidedPrice;
   if(state.guidedPrice)area.append(element("p","La fórmula, la modalidad de precio y sus puntos se cambian en el paso 3, no en D20.","info"));
   if(state.guidedPrice&&state.guidedPrice.units){
     area.append(element("p","Cantidades validadas en Criterios de adjudicación: "+state.guidedPrice.units.map(function(x){return x.label+": "+x.quantity+" ("+x.unit+")";}).join("; ")+". Deben coincidir con las prestaciones de D20.","info"));
   }
   if(state.priceGuidanceError)area.append(element("p",state.priceGuidanceError,"warning"));
   if(Array.isArray(state.guidedQuality))area.append(element("p","La calidad se modifica en Criterios de adjudicación. Aquí solo se completa cómo acreditar cada criterio.","info"));
   table(area,"quality",get(data,"award.quality"));
  }
  if(g[0]==="changes"&&state.guidedStability!==undefined){
   var stable=area.querySelector('[data-field="modification.reductionPercent"]');stable.readOnly=true;
   area.append(element("p","Porcentaje recuperado de Modificaciones. No modifica por sí solo el valor estimado ni implica prever una subida del precio. Revise allí si debe cambiarlo.","info"));
  }
  if(g[0]==="technical"){area.append(element("p","El PPT se redacta con lo ya validado. Para cada tarea, desarrolla qué se hace, con qué medios cuando sean relevantes y cómo se acepta el resultado. Los detalles nuevos no se inventan ni se trasladan desde otros contratos: si faltan, se indican como pendientes sin impedir descargar el borrador.","info"));table(area,"tasks",get(data,"technical.tasks"));}
  if(g[0]==="staff")table(area,"staff",get(data,"subrogation.staff"));
  form.append(area);
 });
 syncFields();
}
function displayReview(record){
 if(!record)return;
 result.append(element("p","Revisión técnica registrada. No es aprobación para publicar.","ok"));
 result.append(element("p","Huella del paquete revisado: "+record.packageSha256));
}
function prepResults(p){
 result.replaceChildren();
 result.append(element("h3","Vista previa del borrador"),element("p","Huella del ZIP: "+p.packageSha256));
 var vals=state.values, euro=new Intl.NumberFormat("es-ES",{style:"currency",currency:"EUR"});
 result.append(element("p","Presupuesto con IVA: "+euro.format(vals["economic.initialPblVatIncludedCents"]/100)+" · Valor estimado sin IVA: "+euro.format(vals["economic.legalEstimatedValueCents"]/100)));
 var list=element("ul");
 p.documents.forEach(function(d){list.append(element("li",d.kind+" · "+d.name+" · "+d.sha256));});result.append(list);
 var extra=p.supplements||[];
 if(extra.length){
   var attachments=element("ul");
   extra.forEach(function(d){attachments.append(element("li",d.name+" · "+d.sha256));});
   result.append(element("p","Complemento: texto para trasladar al anuncio oficial tras revisión. No es el anuncio completo.","info"),attachments);
 }
 if(p.legalOverlay){var legal=p.legalOverlay,overlay=element("fieldset"),confirmed=legal.status==="APPLIED_VALIDATED_PENALTIES",source=element("a","RDL 39/2026, disposición final segunda · BOE");source.href="https://www.boe.es/buscar/doc.php?id=BOE-A-2026-24121";source.target="_blank";source.rel="noopener noreferrer";
  overlay.append(element("legend","Actualización jurídica del modelo oficial"),element("p",(confirmed?"Actualización aplicada y penalidad específica validada.":"Actualización aplicada; queda pendiente la penalidad específica.")+" El modelo original se conserva y la actualización se aplica a la copia generada. No equivale a aprobación jurídica institucional.",confirmed?"info":"warning"),element("p","Versión: "+legal.id+" · Vigencia: "+legal.effective+" · LCSP, artículos "+(legal.articles||[]).join(", ")+"."),source);result.append(overlay);}
 if(p.branding){var b=p.branding,brand=element("fieldset");brand.append(element("legend","Emblemas oficiales del fondo"),element("p",b.assets?.length?"Recursos gráficos acreditados: "+b.profile+". Confirme su correspondencia con la operación.":"No se han incorporado emblemas específicos sin acreditar.",b.assets?.length?"info":"warning"));(b.assets||[]).forEach(function(x){brand.append(element("p",x.label+" · "+x.derivation));});result.append(brand);}
 if(p.operativity){var o=p.operativity,operativity=element("fieldset");operativity.append(element("legend","Simulación técnica de operatividad"),element("p","Pruebas reproducibles sobre los datos y documentos de esta versión. No son adjudicación, fiscalización ni aprobación de los pliegos.","info"));
   (o.checks||[]).forEach(function(c){var labels={COMPROBADO_TECNICAMENTE:"Comprobado técnicamente",REQUIERE_REVISION:"Requiere revisión",DISCREPANCIA:"Discrepancia",NO_APLICABLE:"No aplica"};operativity.append(element("p",(labels[c.status]||c.status)+": "+c.detail,c.status==="COMPROBADO_TECNICAMENTE"?"ok":c.status==="NO_APLICABLE"?"muted":"warning"));});
   operativity.append(element("p","Los ejemplos y las huellas individuales constan en manifest.json del ZIP.","muted"));result.append(operativity);
 }
 (p.pending||[]).forEach(function(t){result.append(element("p",t,"warning"));});displayReview(p.review);
 var download=button(extra.length?"Descargar el borrador y el texto para el anuncio":"Descargar los tres ODT para revisión","serv-d20-download"), confirm=button("Registrar revisión técnica","serv-d20-confirm");confirm.disabled=true;
 var check=element("input");check.type="checkbox";check.id="serv-d20-confirm-check";
 var label=element("label",extra.length?" He revisado los tres ODT y el texto para el anuncio de esta versión. No estoy aprobando su publicación.":" He revisado los tres ODT de esta versión. No estoy aprobando su publicación.");label.prepend(check);check.onchange=function(){confirm.disabled=!(downloaded&&check.checked);};
 result.append(download,label,confirm);
 document.dispatchEvent(new CustomEvent("contrata-ia:actual-document-preview",{detail:{caseId:id,mode:"service",packageSha256:p.packageSha256,documents:p.documents,pendingCount:(p.pending||[]).length}}));
 download.onclick=async function(){
  try{
   var r=await request("download",{revision:p.revision,packageSha256:p.packageSha256});var blob=await r.blob();
   if(window.crypto&&window.crypto.subtle){
     var hash=Array.from(new Uint8Array(await window.crypto.subtle.digest("SHA-256",await blob.arrayBuffer())),function(x){return x.toString(16).padStart(2,"0");}).join("");
     if(hash!==p.packageSha256)throw new Error("La huella del archivo descargado no coincide con la vista previa.");
   }
   if(preview!==p||now()!==id||r.headers.get("x-contrata-ia-package-sha256")!==p.packageSha256)throw new Error("El ZIP no coincide con esta revisión.");
   var a=element("a");a.href=URL.createObjectURL(blob);a.download="BORRADOR_D20_NO_PUBLICABLE_"+id+".zip";document.body.append(a);a.click();a.remove();setTimeout(function(){URL.revokeObjectURL(a.href);},1000);
   downloaded=true;confirm.disabled=!check.checked;status("ZIP de revisión descargado.","ok");
  }catch(e){status(e.message,"warning");}
 };
 confirm.onclick=async function(){
  try{
   var answer=await request("confirm",{revision:p.revision,packageSha256:p.packageSha256,confirmReview:check.checked});
   if(preview!==p)return;
   state=answer;p.review=answer.review;prepResults(p);status("Revisión técnica registrada; publicación no habilitada.","ok");
  }catch(e){status(e.message,"warning");}
 };
}
function bootstrap(){
 var marker=document.getElementById("newAdaptiveCase");if(!marker||document.getElementById("serv-d20-open"))return;
 var open=button("D20 · Revisar borrador de servicios","serv-d20-open");open.className="secondary";marker.parentNode.append(open);
 root=element("section",null,"card");root.id="lb120ServiceReviewBlock";root.hidden=true;
 var d20=document.getElementById("lb120Block")||document.getElementById("work");d20.parentNode.insertBefore(root,d20);
 root.append(element("h2","D20 · Revisión documental de servicios"),element("p","Servicios por abierto simplificado abreviado, con financiación propia o europea y sin lotes. La revisión de este borrador no sustituye el cierre final de los pasos guiados ni permite publicar.","info"));
 note=element("p");note.id="serv-d20-status";note.setAttribute("role","status");root.append(note);
 form=element("div");form.id="serv-d20-form";root.append(form);
 var dataCheck=element("input");dataCheck.id="serv-d20-data-check";dataCheck.type="checkbox";
 var label=element("label"," He contrastado y confirmo estos datos para el borrador de revisión.");label.prepend(dataCheck);
 var save=button("Guardar y validar los datos","serv-d20-save"), prepare=button("Comprobar y preparar vista previa","serv-d20-preview");
 result=element("div");result.id="serv-d20-result";detail=element("p");detail.id="serv-d20-detail";root.append(label,save,prepare,detail,result);
 form.addEventListener("input",function(){dataCheck.checked=false;dirty();});
 form.addEventListener("change",function(){syncFields();dirty();});
 open.onclick=async function(){
  var attempt=++opening; id=now();loaded=false;preview=null;downloaded=false;state=null;root.hidden=false;form.replaceChildren();result.replaceChildren();dataCheck.checked=false;
  root.scrollIntoView({block:"start"});save.disabled=true;prepare.disabled=true;
  if(!id){status("Pulse «Nuevo expediente» o abra un expediente antes de iniciar la revisión.","warning");return;}
  try{
   var opened=await request(null,null,id);if(attempt!==opening)return;
   state=opened;if(!state.compatible){
     status((state.compatibilityReason||"El expediente seleccionado no corresponde a este perfil.")+" Sus datos no se han modificado.","warning");
     if(state.lotReadiness?.active){
       var lotInfo=element("fieldset");lotInfo.append(element("legend","Comprobación de datos de los lotes"),element("p",state.lotReadiness.setupReady?"Objeto, CPV y reparto del PBL coherentes. Esto no habilita la generación física por lotes.":"Quedan datos de los lotes por comprobar en los pasos de origen.","info"));
       var euro=function(c){return new Intl.NumberFormat("es-ES",{style:"currency",currency:"EUR"}).format(c/100);};
       state.lotReadiness.lots.forEach(function(l){
         lotInfo.append(element("p",l.name+" · "+(l.cpvDetails||l.cpvs.map(function(code){return {code:code,officialDescription:""};})).map(function(c){return c.code+(c.officialDescription?" · "+c.officialDescription:"");}).join("; ")+(l.pblVatIncludedCents===undefined?"":" · PBL con IVA: "+euro(l.pblVatIncludedCents))));
         if(l.economics){var e=l.economics;lotInfo.append(element("p","Base sin IVA "+euro(e.initialNetCents)+" · IVA "+euro(e.vatCents)+" · prórrogas "+euro(e.extensionsCents)+" · modificaciones "+euro(e.modificationsCents)+" · opciones "+euro(e.optionsCents)+" · otros "+euro(e.otherCents)+" · VE "+euro(e.estimatedValueCents),"muted"));}
       });
       if(state.lotReadiness.aggregateEstimatedValueCents!==undefined)lotInfo.append(element("p","Valor estimado agregado sin IVA: "+euro(state.lotReadiness.aggregateEstimatedValueCents)+(state.lotReadiness.asaEligibleByAmount===true?" · inferior al umbral cuantitativo de ASA (restan requisitos legales).":state.lotReadiness.asaEligibleByAmount===false?" · alcanza o supera el umbral cuantitativo de ASA.":" · componentes sin conciliar; no decide procedimiento."),"info"));
       if(state.lotReadiness.economicReady)lotInfo.append(element("p","Desglose económico por lote reconciliado con las magnitudes globales. La generación física continúa sin habilitarse.","info"));
       (state.lotReadiness.economicPending||[]).forEach(function(t){lotInfo.append(element("p",t+" Revise Presupuesto si ya dispone de los datos.","warning"));});
       state.lotReadiness.issues.forEach(function(t){lotInfo.append(element("p",t,"warning"));});
       state.lotReadiness.remainingPhysicalCoverage.forEach(function(t){lotInfo.append(element("p",t,"muted"));});form.append(lotInfo);editLotOffers(form);editLotConditions(form);
     }
     return;
   }
   editView();loaded=state.selected;save.disabled=false;prepare.disabled=false;
   status("Revise los datos y confirme los que falten.");displayReview(state.review);
  }catch(e){if(attempt===opening)status(e.message,"warning");}
 };
 save.onclick=async function(){
  try{
   if(!dataCheck.checked)throw new Error("Confirme expresamente los datos antes de guardar.");
   save.disabled=true;prepare.disabled=true;
   var editVersion=edits,response=await request("save",{revision:state.revision,confirmData:true,values:collect()});
   state=response;loaded=editVersion===edits;preview=null;downloaded=false;result.replaceChildren();
   document.dispatchEvent(new CustomEvent("contrata-ia:document-evidence-updated",{detail:{caseId:id}}));
   status(loaded?"Datos guardados. Ya puede comprobar el borrador.":"Se guardó la versión anterior; todavía hay cambios sin guardar.",loaded?"ok":"warning");
  }catch(e){status(e.message,"warning");}finally{save.disabled=false;prepare.disabled=false;}
 };
 prepare.onclick=async function(){
  try{
   if(!loaded)throw new Error("Guarde y confirme los datos antes de preparar el borrador.");
   preview=null;downloaded=false;result.replaceChildren();prepare.disabled=true;
   var revision=state.revision,p=await request("preview",{revision:revision});
   if(loaded&&state.revision===revision){preview=p;prepResults(p);status("Vista previa preparada. Descargue y revise los documentos.","ok");}
  }catch(e){status(e.message,"warning");}finally{prepare.disabled=false;}
 };
 document.addEventListener("contrata-ia:service-annex-saved",function(){if(id&&now()===id&&!root.hidden){loaded=false;preview=null;downloaded=false;result.replaceChildren();status("Se ha actualizado el Anexo I. Vuelva a abrir D20 para recuperar las decisiones y preparar una nueva vista previa.","warning");}});
 document.addEventListener("contrata-ia:adaptive-saved",function(e){if(id&&now()===id&&!root.hidden&&e.detail?.kind==="lb119-human-validation"){loaded=false;preview=null;downloaded=false;result.replaceChildren();status("Se ha actualizado Datos y seguridad (D19). Vuelva a abrir D20 antes de guardar o preparar la vista previa; no se han descartado los datos que estuviera editando.","warning");}if(id&&now()!==id){++opening;id="";root.hidden=true;state=null;loaded=false;preview=null;form.replaceChildren();result.replaceChildren();}});
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",bootstrap);else bootstrap();
})();`;
