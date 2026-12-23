/** Supplemental decisions belong to the original guided step, not a second questionnaire in D20. */
export const LB121_SERVICE_ANNEX_SCRIPT=String.raw`(function(){
"use strict";
var CASE="contrataIaAdaptiveCaseId",KEY="contrataIaAdaptiveAnswers";
var anchors={lb107:"lb107InitialBlock",lb108:"lb108EconomicBlock",lb109:"lb109ProcedureBlock",lb110:"lb110CapacityBlock",lb111:"lb111AwardBlock",lb112:"lb112GuaranteesBlock",lb113:"lb113Block",lb114:"lb114Block",lb115:"lb115Block",lb116:"lb116Block",lb117:"lb117Block",lb118:"lb118Block",lb119:"lb119Block"};
var captions={lb107:"Necesidad y objeto",lb108:"Presupuesto",lb109:"Procedimiento",lb110:"Aptitud",lb111:"Adjudicación",lb112:"Garantías",lb113:"Condiciones especiales",lb114:"Subcontratación y cesión",lb115:"Modificaciones",lb116:"Revisión de precios",lb117:"Ejecución y pago",lb118:"Requisitos técnicos",lb119:"Datos y seguridad"};
var current="", state=null, seq=0, timer=0, pendingRequest=false, repeat=false;
function el(tag,txt){var x=document.createElement(tag);if(txt)x.textContent=txt;return x;}
function cid(){return localStorage.getItem(CASE)||"";}
function answers(){try{return JSON.parse(sessionStorage.getItem(KEY)||localStorage.getItem(KEY)||"{}");}catch{return {};}}
function valid(block){return answers()["__"+block]?.status==="HUMAN_VALIDATED";}
function clear(){document.querySelectorAll(".service-annex-panel,#service-annex-summary").forEach(function(n){n.remove();});}
function endpoint(id){return "/api/adaptive/cases/"+encodeURIComponent(id)+"/service-annex-i";}
async function api(id,body){var r=await fetch(endpoint(id),body?{method:"POST",credentials:"same-origin",headers:{"content-type":"application/json"},body:JSON.stringify(body)}:{credentials:"same-origin"});var v=await r.json();if(!r.ok)throw Error(v.error||"No se pudo recuperar el Anexo I.");return v;}
function style(){if(document.getElementById("service-annex-style"))return;var e=el("style");e.id="service-annex-style";e.textContent=".service-annex-panel{border-left:4px solid #176b45;margin:1rem 0}.service-annex-panel fieldset{margin:.65rem 0;padding:.85rem;border:1px solid #c8d0d5;border-radius:6px}.service-annex-panel label{display:block;font-weight:600;margin:.55rem 0 .25rem}.service-annex-panel textarea{min-height:6rem;width:100%;margin-bottom:.5rem}.service-annex-panel select{width:100%}.service-annex-panel .annex-legal{font-size:.85rem}.service-annex-panel .annex-legal a{color:#176b45}.service-annex-panel button{margin:.6rem 0}.service-annex-panel .annex-question-status{font-size:.82rem;color:#666}";document.head.append(e);}
function button(txt){var b=el("button",txt);b.type="button";return b;}
function question(q,panel){
 var box=el("fieldset"),legend=el("legend",q.title),text=el("p",q.prompt),help=el("p",q.help),legal=el("p");
 if(q.fromD19){box.dataset.annexKey=q.key;var title=q.options.find(function(o){return o.value===q.answer.choice;})?.label||q.answer.choice;var review=button("Revisar el dato en D19");review.onclick=function(){document.dispatchEvent(new CustomEvent("contrata-ia:review-service-data",{detail:{caseId:cid()}}));};box.append(legend,el("p","Dato ya validado en Datos y seguridad: "+title),el("p",q.answer.detail||""),review);return box;}
 box.dataset.annexKey=q.key;help.className="muted";legal.className="annex-legal";
 legal.append(el("span","Fundamento: "+q.legal+" · "));
 var linked=q.legal.match(/https:\/\/[^\s]+/);var link=el("a","Consultar fuente oficial");link.href=linked?linked[0]:/RGPD/.test(q.legal)?"https://eur-lex.europa.eu/legal-content/ES/TXT/?uri=CELEX:32016R0679":/311\/2022/.test(q.legal)?"https://www.boe.es/buscar/act.php?id=BOE-A-2022-7191":"https://www.boe.es/buscar/act.php?id=BOE-A-2017-12902";link.target="_blank";link.rel="noopener noreferrer";legal.append(link);
 var select=el("select");select.id="annex-answer-"+q.key;
 var empty=el("option","Pendiente de decidir");empty.value="";select.append(empty);
 q.options.forEach(function(o){var item=el("option",o.label);item.value=o.value;select.append(item);});
 select.value=q.answer?.choice||q.proposal?.choice||"";
 var label=el("label","Decisión");label.htmlFor=select.id;
 var detail=el("textarea");detail.id="annex-detail-"+q.key;detail.maxLength=3500;detail.value=q.answer?.detail||q.proposal?.detail||"";
 var dlabel=el("label",q.detailPrompt||"Concreción o motivación");dlabel.htmlFor=detail.id;
 var detailArea=el("div");detailArea.append(dlabel,detail);
 var suggest=button("Usar propuesta editable"),suggested=el("p");suggested.className="info";detailArea.append(suggested,suggest);
 var status=el("p",q.stale?"Los datos de origen han cambiado; confirme de nuevo la decisión.":q.answer?"Decisión validada":q.proposal?"Propuesta recuperada de Datos y seguridad; compruebe y confirme.":"Pendiente de validar");status.className="annex-question-status";
 function sync(){
  var option=q.options.find(function(o){return o.value===select.value;});
  detailArea.hidden=!option?.detailRequired;
  suggested.textContent=option?.suggestion||"";
  suggested.hidden=!suggested.textContent;suggest.hidden=!suggested.textContent;
 }
 function dirty(){panel.dataset.dirty="true";panel.querySelector(".annex-confirm-check").checked=false;status.textContent="Cambio pendiente de guardar.";}
 select.onchange=function(){detail.value="";sync();dirty();};
 detail.oninput=dirty;
 suggest.onclick=function(){var o=q.options.find(function(x){return x.value===select.value;});if(o?.suggestion){detail.value=o.suggestion;dirty();}};
 box.append(legend,text,help,legal,label,select,detailArea,status);sync();return box;
}
function renderPanel(block,qs){
 var anchor=document.getElementById(anchors[block]);if(!anchor||(!valid(block)&&!(block==="lb119"&&state.dataError)))return;
 var id="service-annex-"+block,panel=document.getElementById(id);
 var sig=JSON.stringify(qs);
 if(panel?.dataset.signature===sig||panel?.dataset.dirty==="true")return;
 if(!panel){panel=el("section");panel.id=id;panel.className="card service-annex-panel";anchor.after(panel);}
 panel.dataset.signature=sig;panel.dataset.dirty="false";panel.replaceChildren();
 panel.append(el("h3","Anexo I · "+captions[block]),el("p","Elija las opciones que correspondan a este contrato. Las propuestas son orientativas y solo se trasladan al PCAP si las confirma. Si falta un hecho, déjelo pendiente; el borrador no habilita publicación."));
 if(block==="lb119"&&state.dataError){var warning=el("p",state.dataError),reopen=button("Revisar los hechos del tratamiento (D19)");warning.className="warning";reopen.onclick=function(){document.dispatchEvent(new CustomEvent("contrata-ia:review-service-data",{detail:{caseId:cid()}}));};panel.append(warning,reopen);if(!state.dataError.startsWith("Anexo I §15.B:"))return;}
 qs.forEach(function(q){panel.append(question(q,panel));});
 var check=el("input");check.type="checkbox";check.className="annex-confirm-check";check.id=id+"-confirm";
 var label=el("label"," Confirmo las decisiones de este apartado del Anexo I.");label.prepend(check);label.htmlFor=check.id;
 var save=button("Guardar decisiones del Anexo I"),msg=el("p");msg.setAttribute("role","status");save.id=id+"-save";panel.append(label,save,msg);
 save.onclick=async function(){
  try{
   if(!check.checked)throw Error("Confirme expresamente las decisiones.");
   var data={};
   qs.forEach(function(q){if(q.fromD19)return;var box=panel.querySelector('[data-annex-key="'+q.key+'"]'),value=box.querySelector("select").value,option=q.options.find(function(o){return o.value===value;});
    if(!option)return;
    var detail=box.querySelector("textarea").value.trim();
    if(option.detailRequired&&!detail)throw Error("Falta concreción: "+q.title);
    data[q.key]={choice:value};if(option.detailRequired)data[q.key].detail=detail;
   });
   save.disabled=true;var id=cid(),answer=await api(id,{revision:state.revision,block:block,answers:data,confirmData:true});
   if(cid()!==id)return;
   state=answer;panel.dataset.dirty="false";panel.dataset.signature="";render();
   document.dispatchEvent(new CustomEvent("contrata-ia:service-annex-saved",{detail:{caseId:id}}));
  }catch(e){msg.textContent=e.message;msg.className="warning";}finally{save.disabled=false;}
 };
}
function summary(){
 var target=document.getElementById("lb120ServiceReviewBlock")||document.getElementById("lb120Block");if(!target)return;
 var s=document.getElementById("service-annex-summary");if(!s){s=el("section");s.id="service-annex-summary";s.className="card";target.before(s);}
 if(!valid("lb119")&&!state.dataError){s.hidden=true;return;}s.hidden=false;
 var sig=JSON.stringify(state.pending);if(s.dataset.signature===sig)return;s.dataset.signature=sig;
 s.replaceChildren(el("h3","Anexo I · Comprobación de decisiones particulares"),el("p",state.pending.length?state.pending.length+" decisiones pendientes. Complete cada una en su paso de origen.":"Todas las decisiones particulares guiadas de este bloque están validadas. La aprobación administrativa y la revisión jurídica siguen siendo independientes."));
 var groups={};state.pending.forEach(function(q){(groups[q.block]||(groups[q.block]=[])).push(q.title);});
 Object.keys(groups).forEach(function(block){var b=button("Revisar "+captions[block]+" ("+groups[block].length+")");b.onclick=function(){if(block==="lb119"&&state.dataError){document.dispatchEvent(new CustomEvent("contrata-ia:review-service-data",{detail:{caseId:cid()}}));return;}document.getElementById("service-annex-"+block)?.scrollIntoView({behavior:"smooth",block:"start"});};s.append(el("p",groups[block].join("; ")),b);});
}
function render(){
 if(!state?.active){clear();return;}
 style();var groups={};state.questions.forEach(function(q){(groups[q.block]||(groups[q.block]=[])).push(q);});
 document.querySelectorAll(".service-annex-panel").forEach(function(panel){var block=panel.id.replace("service-annex-","");if(!groups[block]||!valid(block))panel.remove();});
 Object.keys(groups).forEach(function(k){renderPanel(k,groups[k]);});summary();
}
async function refresh(){
 var id=cid();if(!id){current="";state=null;clear();return;}if(id!==current){current=id;state=null;clear();}
 if(pendingRequest){repeat=true;return;}pendingRequest=true;var n=++seq;
 try{var v=await api(id);if(n===seq&&cid()===id){state=v;render();}}catch(e){if(cid()===id&&state)render();}
 finally{pendingRequest=false;if(repeat){repeat=false;schedule();}}
}
function schedule(){clearTimeout(timer);timer=setTimeout(refresh,100);}
 document.addEventListener("contrata-ia:adaptive-saved",schedule);document.addEventListener("DOMContentLoaded",schedule);
 document.addEventListener("click",function(e){if(e.target.closest("#newAdaptiveCase,#loadAdaptiveCase,#forgetAdaptiveCase"))schedule();});
 if(document.readyState!=="loading")schedule();
})();`;
