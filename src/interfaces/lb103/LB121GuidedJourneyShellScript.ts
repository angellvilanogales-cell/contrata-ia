export const LB121_GUIDED_JOURNEY_SHELL_SCRIPT = String.raw`(function(){
var KEY="contrataIaAdaptiveAnswers",CASE_KEY="contrataIaAdaptiveCaseId";
var matrixCase="",matrixData=null,matrixError="",matrixLoading=false,matrixRequest=0,matrixTimer=null;
var selectedDocument="PCAP",selectedState="PENDING",selectedAll=false,actualPreview=null,lastPanelMarkup="",lastGridMarkup="",layoutObserver=null;
var DOCUMENTS={PCAP:"PCAP",MEMORIA:"Memoria justificativa",PPT:"PPT"},BLOCKS={lb107:"lb107InitialBlock",lb108:"lb108EconomicBlock",lb109:"lb109ProcedureBlock",lb110:"lb110CapacityBlock",lb111:"lb111AwardBlock",lb112:"lb112GuaranteesBlock",lb113:"lb113Block",lb114:"lb114Block",lb115:"lb115Block",lb116:"lb116Block",lb117:"lb117Block",lb118:"lb118Block",lb119:"lb119Block",lb120:"lb120Block"};
function esc(v){return String(v==null?"":v).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;").replaceAll("'","&#39;");}
function caseId(){try{return localStorage.getItem(CASE_KEY)||"";}catch(e){return "";}}
function setText(el,text){if(el&&el.textContent!==text)el.textContent=text;}
function preferredMotion(){return window.matchMedia&&window.matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth";}
function scrollToBlock(el){if(!el)return;var heading=el.querySelector("h2,h3");if(heading){if(!heading.hasAttribute("tabindex"))heading.setAttribute("tabindex","-1");if(typeof heading.focus==="function")heading.focus({preventScroll:true});}el.scrollIntoView({behavior:preferredMotion(),block:"start"});}
var STEPS=[
 {n:1,title:"Necesidad y objeto",keys:["__lb107"],blocks:["lb107InitialBlock"]},
 {n:2,title:"Presupuesto",keys:["__lb108"],blocks:["lb108EconomicBlock"]},
 {n:3,title:"Adjudicación",keys:["__lb109","__lb110","__lb111"],blocks:["lb109ProcedureBlock","lb110CapacityBlock","lb111AwardBlock"]},
 {n:4,title:"Condiciones contractuales",keys:["__lb112","__lb113","__lb114","__lb115","__lb116"],blocks:["lb112GuaranteesBlock","lb113Block","lb114Block","lb115Block","lb116Block"]},
 {n:5,title:"Ejecución",keys:["__lb117"],blocks:["lb117Block"]},
 {n:6,title:"Requisitos técnicos",keys:["__lb118"],blocks:["lb118Block"]},
 {n:7,title:"Datos y seguridad",keys:["__lb119"],blocks:["lb119Block"]},
 {n:8,title:"Documentos",keys:["__lb120"],blocks:["lb120Block"]}
];
function answers(){try{return JSON.parse(sessionStorage.getItem(KEY)||localStorage.getItem(KEY)||"{}");}catch(e){return{};}}
function validated(value){return !!value&&(value.status==="HUMAN_VALIDATED"||value.status==="FINAL_CONSENT_RECORDED");}
function complete(step,a){return step.keys.every(function(key){return validated(a[key]);});}
function visible(step){return step.blocks.some(function(id){var el=document.getElementById(id);return el&&el.textContent.trim()&&getComputedStyle(el).display!=="none";});}
var UI_TERMS={APPLIES:"Aplicable",NOT_APPLICABLE:"No aplicable",PENDING:"Pendiente",MEMORY:"Memoria justificativa",PCAP:"Pliego de cláusulas administrativas particulares",PPT:"Pliego de prescripciones técnicas",NOTICE:"Anuncio de licitación",ENVIRONMENTAL:"Medioambiental",SOCIAL_EMPLOYMENT:"Social y laboral",DATA_PROTECTION:"Protección de datos",FOOD_WASTE:"Desperdicio alimentario",PENALTY:"Penalidad",ESSENTIAL_OBLIGATION:"Obligación contractual esencial",SERIOUS_INFRINGEMENT:"Incumplimiento grave",NO_ACCESS:"Sin acceso a datos personales",INCIDENTAL_ACCESS:"Acceso meramente incidental",PROCESSOR:"Tratamiento por cuenta de la Administración",BASIC:"Básica",MEDIUM:"Media",HIGH:"Alta",GENERAL_EDITABLE_SELECTED:"Modelo compatible verificado",BLOCKED:"Modelo pendiente de verificar",MODEL_PENDING:"Modelos documentales pendientes",READY_FOR_DOCUMENT_GENERATION:"Decisiones del expediente completas"};
function translateVisibleCodes(){[113,114,115,116,117,118,119,120].forEach(function(n){var root=document.getElementById("lb"+n+"Block");if(!root)return;var walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT),nodes=[],node;while(node=walker.nextNode())nodes.push(node);nodes.forEach(function(textNode){var parent=textNode.parentElement;if(parent&&(parent.tagName==="TEXTAREA"||parent.tagName==="SCRIPT"))return;var value=textNode.nodeValue;Object.keys(UI_TERMS).sort(function(a,b){return b.length-a.length;}).forEach(function(code){value=value.replace(new RegExp("\\b"+code+"\\b","g"),UI_TERMS[code]);});if(textNode.nodeValue!==value)textNode.nodeValue=value;});});}
function currentIndex(a){for(var i=0;i<STEPS.length;i++)if(!complete(STEPS[i],a))return i;return STEPS.length-1;}
function numberBlockHeadings(){STEPS.forEach(function(step){step.blocks.forEach(function(id,index){var root=document.getElementById(id),heading=root&&root.querySelector("h2");if(!heading)return;var clean=heading.textContent.replace(/^Paso\s+\d+(?:\.\d+)?\s*·\s*/i,"");var number=step.blocks.length>1?step.n+"."+(index+1):String(step.n),wanted="Paso "+number+" · "+clean;if(heading.textContent!==wanted)heading.textContent=wanted;});});}
function stepState(step,index,active,a){var done=complete(step,a);if(done)return"Completado";if(step.n===8&&index===active){var closure=a.__lb120||{};if(closure.status==="MODEL_PENDING")return"Decisiones completas · modelos pendientes";return"Preparación documental";}return index===active?"Paso actual":"Pendiente";}
function ensurePrevious(){var shell=document.getElementById("lb121Shell");if(!shell)return;var active=currentIndex(answers()),button=document.getElementById("lb121Previous");if(!button){button=document.createElement("button");button.id="lb121Previous";button.type="button";button.className="secondary";button.textContent="← Volver al paso anterior";button.addEventListener("click",function(){var index=currentIndex(answers());if(index<=0)return;var prior=STEPS[index-1],target=prior.blocks.map(function(id){return document.getElementById(id);}).find(function(el){return el&&el.textContent.trim();});if(target)scrollToBlock(target);});shell.querySelector(".lb121-rail-inner").insertBefore(button,shell.querySelector(".lb121-nav-status"));}button.style.display=active>0?"inline-block":"none";}
function style(){if(document.getElementById("lb121Style"))return;var s=document.createElement("style");s.id="lb121Style";s.textContent=".lb121-shell{position:sticky;top:0;z-index:4;background:#f4f6f7;padding:.65rem 0 .35rem}.lb121-intro{border-left:5px solid #176b45}.lb121-steps{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:.45rem}.lb121-step{display:block;width:100%;min-height:72px;margin:0;text-align:left;color:#17202a;border:1px solid #c8d0d5;border-radius:8px;padding:.55rem;background:#fff;font-size:.86rem;cursor:pointer}.lb121-step:hover,.lb121-step:focus{outline:3px solid #b8d8c7;outline-offset:1px}.lb121-step strong,.lb121-range,.lb121-state{display:block}.lb121-range{margin:.12rem 0;font-size:.72rem;color:#626567}.lb121-step.done{background:#e8f5e9;border-color:#76a98d}.lb121-step.current{background:#eaf2f8;border:2px solid #176b45}.lb121-step.locked{cursor:not-allowed;opacity:.72}.lb121-state{font-size:.78rem;color:#626567}.lb121-step.current .lb121-state{color:#176b45;font-weight:700}.lb121-nav-status{margin:.35rem 0 0;padding:.4rem .55rem}#lb106VirginPilot.lb121-background{display:none}#lb113Block .card,#lb114Block .card,#lb115Block .card,#lb116Block .card,#lb117Block .card,#lb118Block .card,#lb119Block .card,#lb120Block .card{padding:1.6rem}#lb113Block h3,#lb114Block h3,#lb115Block h3,#lb116Block h3,#lb117Block h3,#lb118Block h3,#lb119Block h3,#lb120Block h3{margin:1.6rem 0 .65rem;padding-bottom:.4rem;border-bottom:2px solid #dbe7ed;color:#17324d}#lb113Block label,#lb114Block label,#lb115Block label,#lb116Block label,#lb117Block label,#lb118Block label,#lb119Block label,#lb120Block label{display:block;margin:1rem 0 .3rem;font-weight:600;line-height:1.35}#lb113Block label:has(input[type=checkbox]),#lb114Block label:has(input[type=checkbox]),#lb115Block label:has(input[type=checkbox]),#lb116Block label:has(input[type=checkbox]),#lb117Block label:has(input[type=checkbox]),#lb118Block label:has(input[type=checkbox]),#lb119Block label:has(input[type=checkbox]){display:flex;align-items:flex-start;gap:.55rem;padding:.7rem .8rem;margin:.55rem 0;background:#f7f9fa;border:1px solid #d9e0e4;border-radius:6px;font-weight:400}#lb113Block label input[type=checkbox],#lb114Block label input[type=checkbox],#lb115Block label input[type=checkbox],#lb116Block label input[type=checkbox],#lb117Block label input[type=checkbox],#lb118Block label input[type=checkbox],#lb119Block label input[type=checkbox]{flex:0 0 auto;margin:.15rem 0 0}#lb113Block textarea,#lb114Block textarea,#lb115Block textarea,#lb116Block textarea,#lb117Block textarea,#lb118Block textarea,#lb119Block textarea{line-height:1.45;font-family:Arial,sans-serif}#lb113Block fieldset,#lb114Block fieldset,#lb115Block fieldset,#lb116Block fieldset,#lb117Block fieldset,#lb118Block fieldset,#lb119Block fieldset{margin:1rem 0;padding:1rem;border:1px solid #cbd8df;border-radius:8px}#lb113Block button,#lb114Block button,#lb115Block button,#lb116Block button,#lb117Block button,#lb118Block button,#lb119Block button,#lb120Block button{margin-top:.75rem}#lb113Block .info,#lb114Block .info,#lb115Block .info,#lb116Block .info,#lb117Block .info,#lb118Block .info,#lb119Block .info{margin:.8rem 0}@media(max-width:760px){.lb121-shell{position:static}.lb121-steps{grid-template-columns:1fr 1fr}#lb113Block .card,#lb114Block .card,#lb115Block .card,#lb116Block .card,#lb117Block .card,#lb118Block .card,#lb119Block .card,#lb120Block .card{padding:1rem}}";document.head.appendChild(s);document.head.appendChild(dashboardStyle());}
function dashboardStyle(){var s=document.createElement("style");s.id="lb121DashboardStyle";s.textContent=[
 "main.lb121-layout{position:relative;max-width:1640px;padding:0 24px;box-sizing:border-box}",
 ".lb121-layout>.lb121-central{min-width:0;box-sizing:border-box}",
 ".lb121-layout :is(section,.card){scroll-margin-top:1.2rem}",
 ".lb121-layout .card{border-color:#dbe4e6;border-radius:12px;box-shadow:0 2px 6px #17324d0a}",
 ".lb121-intro{background:#fff;border-left:5px solid #176b45;padding:20px 24px!important}",
 ".lb121-intro h1{font-size:clamp(1.45rem,2.4vw,2rem);line-height:1.2;margin:.1rem 0 .45rem;color:#17324d}",
 ".lb121-intro p{line-height:1.5;margin:.45rem 0}",
 ".lb121-intro .lb121-eyebrow{font-size:.77rem;letter-spacing:.07em;color:#176b45;font-weight:700;text-transform:uppercase}",
 ".lb121-shell,.lb121-docs{font-size:.9rem;position:static;min-width:0;background:transparent;padding:0;margin:0 0 16px;box-sizing:border-box}",
 ".lb121-rail-inner{padding:14px;border:1px solid #d5e0e3;border-radius:12px;background:#fff;box-sizing:border-box;overflow-wrap:anywhere;box-shadow:0 2px 6px #17324d0a}",
 ".lb121-rail-inner h2{color:#17324d;font-size:1.05rem;margin:.1rem 0 .7rem}",
 ".lb121-steps{grid-template-columns:repeat(2,minmax(0,1fr));gap:.35rem}",
 ".lb121-step{min-height:54px;padding:.5rem;line-height:1.35;border-radius:7px}",
 ".lb121-step.done{border-color:#bfd2c5;background:#f4faf6;color:#111827}",
 ".lb121-step.current{border:2px solid #176b45;background:#eff8f2;color:#17324d}",
 ".lb121-step.locked{opacity:1;color:#4e5964;background:#f7f9fa;border-color:#e1e6e9}",
 ".lb121-step .lb121-state{font-size:.77rem}",
 ".lb121-step.done .lb121-state{color:#111827}.lb121-step.current .lb121-state{color:#174f82}",
 ".lb121-step.locked .lb121-state{color:#616c76}.lb121-range{color:#5d6871}",
 ".lb121-progress{width:100%;height:.5rem;accent-color:#176b45;margin:0 0 .5rem}",
 ".lb121-progress-label{font-size:.78rem;color:#4b5964;margin:0 0 .5rem}",
 ".lb121-nav-status:empty{display:none}.lb121-nav-status{font-size:.8rem;line-height:1.4}",
 ".lb121-shell #lb121Previous{width:100%;margin:.65rem 0 .15rem;min-height:40px}",
 ".lb121-docs details>summary,.lb121-matrix-row>summary{cursor:pointer;line-height:1.35;overflow-wrap:anywhere}",
 ".lb121-docs summary::marker{color:#176b45}",
 ".lb121-docs .lb121-doc-summary{font-size:1.05rem;font-weight:700;color:#17324d}",
 ".lb121-docs .lb121-notice{font-size:.78rem;line-height:1.45;color:#465764;margin:.6rem 0}",
 ".lb121-doc-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:.3rem;margin:.6rem 0}",
 ".lb121-doc-tab{background:#f5f8f9;border:1px solid #d5e0e3;color:#17324d;min-height:40px;font-size:.81rem;padding:.38rem;width:auto;margin:0}",
 ".lb121-doc-tab[aria-pressed=true]{background:#e5f1eb;border:2px solid #176b45;color:#124c32;font-weight:700}",
 ".lb121-counts{display:grid;grid-template-columns:1fr 1fr;gap:.32rem;margin:.65rem 0}",
 ".lb121-count{padding:.35rem .45rem;border:1px solid #e0e6ea;border-radius:6px;min-width:0;background:#fafbfc;line-height:1.25;font-size:.76rem}",
 ".lb121-count strong{display:block;font-size:1.15rem;font-variant-numeric:tabular-nums}",
 ".lb121-unknown{color:#a11623}.lb121-review{color:#174f82}.lb121-validated{color:#111827}.lb121-neutral{color:#57656d}",
 ".lb121-blocked{color:#8e2d17}",
 ".lb121-legend{display:grid;gap:.3rem;padding:0;list-style:none;font-size:.75rem;line-height:1.35}",
 ".lb121-matrix-toolbar{display:grid;grid-template-columns:1fr auto;align-items:end;gap:.38rem;margin:.5rem 0}",
 ".lb121-matrix-toolbar label{font-size:.75rem;color:#4c5d68;display:block}",
 ".lb121-matrix-toolbar select{font-size:.83rem;margin:.2rem 0 0;min-height:38px;padding:.35rem;width:100%}",
 ".lb121-quiet{font-size:.77rem;color:#145b3e;background:transparent;border:1px solid #bdd2c5;padding:.28rem .48rem;min-height:38px;margin:0;line-height:1.2}",
 ".lb121-matrix-row{border:1px solid #dfe7ea;border-radius:6px;padding:.52rem;margin:.38rem 0;font-size:.82rem;background:#fff;line-height:1.45}",
 ".lb121-row-title{display:inline;font-weight:700;color:#17324d}.lb121-row-state{display:block;font-size:.73rem;font-weight:600;margin:.07rem 0 .15rem}",
 ".lb121-matrix-row p{margin:.45rem 0}.lb121-matrix-row ul{margin:.3rem 0;padding-left:1rem}",
 ".lb121-matrix-row button{width:100%;margin-top:.4rem}",
 ".lb121-package{background:#eef6f1;border:1px solid #c8dfd1;padding:.58rem;border-radius:8px;margin:.6rem 0;color:#17324d;font-size:.81rem;overflow-wrap:anywhere}",
 ".lb121-package ul{padding-left:1.05rem;margin:.4rem 0;line-height:1.4}",
 ".lb121-package code{font-size:.75rem;overflow-wrap:anywhere}",
 ".lb121-layout input[type=checkbox],.lb121-layout input[type=radio]{box-sizing:border-box;width:auto!important;min-width:1.1rem;min-height:1.1rem;margin:.12rem .45rem .12rem 0!important;vertical-align:middle;accent-color:#176b45}",
 ".lb121-layout :focus-visible{outline:3px solid #195a93;outline-offset:3px}",
 ".lb121-layout button:disabled{opacity:.59;cursor:not-allowed}",
 ".lb121-layout textarea{line-height:1.5;resize:vertical}",
 ".lb121-layout input,.lb121-layout select,.lb121-layout textarea{max-width:100%;min-width:0}",
 ".lb121-layout pre{white-space:pre-wrap;overflow-wrap:anywhere}",
 ".lb121-layout .grid>*{min-width:0}",
 ".lb121-layout fieldset{min-width:0;overflow-wrap:anywhere}",
 ".lb121-layout section .card,.lb121-layout #lb120ServiceReviewBlock{overflow-wrap:anywhere}",
 ".lb121-layout .grid{grid-template-columns:minmax(0,1fr) minmax(0,2fr)}",
 ".lb121-layout #lb120ServiceReviewBlock fieldset{border:1px solid #dce5e8;border-radius:9px;padding:.85rem;margin:.7rem 0;min-width:0}",
 ".lb121-layout #lb120ServiceReviewBlock legend{background:#fff;color:#17324d;font-weight:700;padding:0 .4rem}",
 ".lb121-layout #serv-d20-form>fieldset>div>label{font-weight:600;display:block;margin:.3rem 0}",
 ".lb121-layout #serv-d20-result{scroll-margin-top:1.2rem}",
 ".lb121-layout .lb121-d20-nav{display:flex;flex-wrap:wrap;gap:.35rem;margin:.5rem 0 1rem;padding:.7rem;background:#eef5f7;border-radius:8px}",
 ".lb121-layout .lb121-d20-nav strong{width:100%;font-size:.8rem;color:#17324d}",
 ".lb121-layout .lb121-d20-nav button{min-height:34px;background:#fff;color:#17324d;border:1px solid #c4d5dc;padding:.3rem .6rem;font-size:.79rem;width:auto;margin:0}",
 "@media(min-width:1250px){main.lb121-layout{--lb121-left:218px;--lb121-right:320px;--lb121-gap:18px;min-height:var(--lb121-min-height,auto)}.lb121-layout>.lb121-central{margin-left:calc(var(--lb121-left) + var(--lb121-gap));margin-right:calc(var(--lb121-right) + var(--lb121-gap))}.lb121-shell,.lb121-docs{position:absolute;top:var(--lb121-rail-top,0px);bottom:0;margin:0}.lb121-shell{left:24px;width:var(--lb121-left)}.lb121-docs{right:24px;width:var(--lb121-right)}.lb121-rail-inner{position:sticky;top:12px;max-height:calc(100vh - 24px);overflow-y:auto;scrollbar-width:thin}.lb121-steps{grid-template-columns:1fr}.lb121-docs .lb121-doc-summary{cursor:pointer}}",
 "@media(max-width:1249px){main.lb121-layout{max-width:1000px;padding:0 16px}.lb121-layout>.lb121-central{margin-left:0;margin-right:0}.lb121-shell,.lb121-docs{position:static}.lb121-rail-inner{position:static}.lb121-steps{grid-template-columns:repeat(4,minmax(0,1fr))}}",
 "@media(max-width:760px){main.lb121-layout{padding:0 10px}.lb121-layout .grid{grid-template-columns:1fr}.lb121-steps{grid-template-columns:repeat(2,minmax(0,1fr))}.lb121-intro{padding:16px!important}.lb121-rail-inner{padding:12px}.lb121-doc-grid{gap:.3rem}.lb121-matrix-toolbar{grid-template-columns:1fr auto}.lb121-step{font-size:.82rem}.lb121-layout #serv-d20-form>fieldset{padding:.6rem}.lb121-layout #serv-d20-form button{width:auto}}"
 ].join("");return s;}
function layout(){
 var main=document.querySelector("main"),intro=document.getElementById("lb121Intro"),shell=document.getElementById("lb121Shell"),docs=document.getElementById("lb121Documents");if(!main||!intro||!shell||!docs)return;
 main.classList.add("lb121-layout");
 Array.prototype.forEach.call(main.children,function(el){var controls=el===intro||el===shell||el===docs||el.querySelector("#sessionStatus,#adaptiveCaseStatus");el.classList.toggle("lb121-central",!controls);});
 // Keep every original block and its anchors under main: legacy scripts use main.insertBefore.
 var top=intro.offsetTop+intro.offsetHeight+1,railH=Math.max(shell.firstElementChild.offsetHeight,docs.firstElementChild.offsetHeight);
 var ht=Math.max(0,top+railH+24);
 main.style.setProperty("--lb121-rail-top",top+"px");main.style.setProperty("--lb121-min-height",ht+"px");
 if(!layoutObserver&&typeof ResizeObserver!=="undefined"){layoutObserver=new ResizeObserver(function(){layout();});[intro,shell.firstElementChild,docs.firstElementChild].forEach(function(el){layoutObserver.observe(el);});}
}
function focusEvidenceField(path,root){
 var selectors={"technical.executionLocations":"#lb117Locations","technical.executionLocality":'[data-field="technical.executionLocality"]'};
 if(!root||!Object.prototype.hasOwnProperty.call(selectors,path))return;
 var field=root.querySelector(selectors[path]);
 // A validated D17 is intentionally not reopened automatically: doing so
 // invalidates later local stages. Point to its review control instead.
 if(!field&&path==="technical.executionLocations")field=root.querySelector("#lb117Review");
 if(!field||field.disabled||!field.getClientRects().length)return false;
 field.focus({preventScroll:true});field.scrollIntoView({behavior:preferredMotion(),block:"center"});return true;
}
function goToStep(index,specific,field){
 var shell=document.getElementById("lb121Shell"),a=answers(),active=currentIndex(a),step=STEPS[index],status=shell&&shell.querySelector(".lb121-nav-status");if(!step||!status)return;
 var review=document.getElementById("lb120ServiceReviewBlock");
 if(step.n===8&&review&&!review.hidden){setText(status,"Mostrando el borrador de servicios en D20. No habilita publicación.");status.className="lb121-nav-status muted";scrollToBlock(review);focusEvidenceField(field,review);return;}
 if(index>active&&!complete(step,a)){setText(status,"Complete primero el paso "+(active+1)+": "+STEPS[active].title+".");status.className="lb121-nav-status warning";return;}
 if(step.n===8&&field==="technical.executionLocality"&&review&&review.hidden){
  var opener=document.getElementById("serv-d20-open");
  if(opener&&!opener.disabled){setText(status,"Abriendo la localidad principal en D20.");status.className="lb121-nav-status muted";var expectedCase=caseId();opener.click();
   var attempts=0,waitForField=function(){if(caseId()!==expectedCase||review.hidden)return;if(!focusEvidenceField(field,review)&&++attempts<30)setTimeout(waitForField,100);};waitForField();return;}
 }

 var find=function(){var ids=specific?[specific].concat(step.blocks.filter(function(x){return x!==specific;})):step.blocks;return ids.map(function(id){return document.getElementById(id);}).find(function(el){return el&&el.textContent.trim()&&!el.hidden&&getComputedStyle(el).display!=="none";});};
 var target=find();if(!target){setText(status,"Recuperando el paso "+step.n+"…");status.className="lb121-nav-status muted";document.dispatchEvent(new CustomEvent("contrata-ia:adaptive-saved",{detail:{kind:"lb121-recover-step"}}));setTimeout(function(){var recovered=find();if(recovered){setText(status,"Mostrando el paso "+step.n+": "+step.title+".");scrollToBlock(recovered);focusEvidenceField(field,recovered);}else{setText(status,"Complete los apartados anteriores para abrir esta decisión. Si ya están validados, recargue el expediente.");status.className="lb121-nav-status warning";}},150);return;}
 setText(status,"Mostrando el paso "+step.n+": "+step.title+".");status.className="lb121-nav-status muted";scrollToBlock(target);focusEvidenceField(field,target);
}
function mount(){
 style();var main=document.querySelector("main"),anchor=document.getElementById("lb107InitialBlock")||document.getElementById("lb106VirginPilot")||document.getElementById("work");if(!main||!anchor)return;
 var intro=document.getElementById("lb121Intro");if(!intro){intro=document.createElement("section");intro.id="lb121Intro";intro.className="card lb121-intro";intro.innerHTML='<p class="lb121-eyebrow">Espacio de trabajo del expediente</p><h1>Creación guiada de los pliegos</h1><p>Responda con los datos que conoce. El sistema propondrá las decisiones jurídicas y mostrará en cada una los artículos y el texto legal aplicable para que pueda aceptarla o corregirla.</p><p class="muted">Las decisiones validadas se reutilizan en la Memoria, el PCAP y el PPT. Las decisiones nunca se aprueban automáticamente. La preparación de un documento no equivale a aprobación ni publicación.</p>';main.insertBefore(intro,anchor);}
 var shell=document.getElementById("lb121Shell");if(!shell){shell=document.createElement("nav");shell.id="lb121Shell";shell.className="lb121-shell";shell.setAttribute("aria-label","Progreso del expediente");shell.innerHTML='<div class="lb121-rail-inner"><h2>Fases del expediente</h2><p class="lb121-progress-label" id="lb121ProgressLabel"></p><progress class="lb121-progress" id="lb121Progress" max="7" value="0" aria-label="Fases de decisiones validadas"></progress><div class="lb121-steps"></div><p class="lb121-nav-status muted" role="status"></p></div>';shell.addEventListener("click",function(event){var button=event.target.closest("button[data-step]");if(button)goToStep(Number(button.getAttribute("data-step")));});intro.parentNode.insertBefore(shell,intro.nextSibling);}
 var docs=document.getElementById("lb121Documents");if(!docs){docs=document.createElement("aside");docs.id="lb121Documents";docs.className="lb121-docs";docs.setAttribute("aria-label","Documentos y epígrafes del expediente");docs.innerHTML='<div class="lb121-rail-inner"><details id="lb121DocumentDetails"><summary class="lb121-doc-summary">Documentos y epígrafes</summary><div id="lb121DocContent"></div></details></div>';shell.parentNode.insertBefore(docs,shell.nextSibling);
  docs.querySelector("details").open=window.matchMedia&&window.matchMedia("(min-width:1250px)").matches;
  docs.addEventListener("click",function(event){var tab=event.target.closest("button[data-doc]"),refresh=event.target.closest("[data-matrix-refresh]"),show=event.target.closest("[data-matrix-all]"),jump=event.target.closest("button[data-epigraph-block]"),packageButton=event.target.closest("button[data-package-review]");
   if(tab&&Object.prototype.hasOwnProperty.call(DOCUMENTS,tab.dataset.doc)){selectedDocument=tab.dataset.doc;selectedAll=false;renderDocumentPanel();return;}
   if(refresh){refreshMatrix();return;}
   if(show){selectedAll=true;renderDocumentPanel();return;}
   if(packageButton){goToStep(7);return;}
   if(jump){var key=jump.dataset.epigraphBlock,block=BLOCKS[key],idx=STEPS.findIndex(function(step){return step.blocks.includes(block);});if(jump.dataset.residualField&&currentIndex(answers())>=7){var request={caseId:caseId(),fieldId:jump.dataset.residualField,opened:false};document.dispatchEvent(new CustomEvent("contrata-ia:review-supply-residual",{detail:request}));if(request.opened)return;}if(idx>=0)goToStep(idx,block,jump.dataset.evidencePath);}
  });
  docs.addEventListener("change",function(event){if(event.target.id==="lb121MatrixState"){selectedState=event.target.value;selectedAll=false;renderDocumentPanel();}});
 }
 render();layout();
}
function rowClass(row){return row.editorialState==="VALIDATED"?"lb121-validated":row.editorialState==="NOT_APPLICABLE"?"lb121-neutral":row.editorialState==="MISSING"?"lb121-unknown":"lb121-review";}
function rowState(row){return row.status==="VALIDATED"?"Validado":row.status==="NOT_APPLICABLE"?"No aplicable":row.status==="BLOCKED"?"Bloqueado / sin cobertura":row.editorialState==="MISSING"?"Falta respuesta":"Pendiente de revisión o traslado";}
function currentCaseChanged(){var id=caseId();if(id===matrixCase)return;matrixCase=id;matrixData=null;matrixError="";matrixLoading=false;if(actualPreview&&actualPreview.caseId!==id)actualPreview=null;selectedDocument="PCAP";selectedState="PENDING";selectedAll=false;++matrixRequest;if(matrixTimer!==null){clearTimeout(matrixTimer);matrixTimer=null;}if(id)scheduleMatrixRefresh(0);}
function scheduleMatrixRefresh(delay){if(!caseId())return;if(matrixTimer!==null)clearTimeout(matrixTimer);matrixTimer=setTimeout(function(){matrixTimer=null;refreshMatrix();},delay);}
async function refreshMatrix(){
 var id=caseId();if(!id)return;
 var seq=++matrixRequest;matrixLoading=true;matrixError="";renderDocumentPanel();
 try{var response=await fetch("/api/adaptive/cases/"+encodeURIComponent(id)+"/document-question-matrix",{method:"GET",credentials:"same-origin",headers:{"accept":"application/json"}});if(!response.ok)throw Error("No se ha podido consultar la matriz en el servidor ("+response.status+").");var data=await response.json();if(!data||!Array.isArray(data.rows)||!data.summary)throw Error("La matriz no está disponible en esta versión.");if(seq!==matrixRequest||id!==caseId())return;matrixData=data;}
 catch(e){if(seq===matrixRequest&&id===caseId())matrixError=e&&e.message?e.message:"No se ha podido consultar la matriz.";}
 finally{if(seq===matrixRequest&&id===caseId()){matrixLoading=false;renderDocumentPanel();layout();}}
}
function visibleActualPackage(){
 var p=actualPreview,id=caseId();if(!p||!id||p.caseId!==id||!Array.isArray(p.documents)||!p.documents.length)return null;
 var button=document.getElementById(p.mode==="service"?"serv-d20-download":"lb120DownloadReview");
 if(!button||!button.isConnected||button.closest("[hidden]"))return null;
 return p;
}
function packageHtml(){
 var p=visibleActualPackage();if(!p){var final=answers().__lb120||{},isFinal=final.status==="HUMAN_VALIDATED"&&final.record;return '<div class="lb121-package">'+(isFinal?'<strong>Cierre registrado en esta sesión.</strong><p>Consulte su huella y validez en el paso 8 antes de cualquier descarga.</p>':'<strong>Todavía no hay una vista previa comprobada en esta pantalla.</strong><p>El mapa inferior muestra los epígrafes y su evidencia; no es una representación del archivo ODT.</p>')+'</div>';}
 var files=p.documents.map(function(d){var doc=String(d.kind||"").toUpperCase(),name=DOCUMENTS[doc==="MEMORY"?"MEMORIA":doc]||doc||"Documento";return '<li><strong>'+esc(name)+'</strong><br>'+esc(d.name||d.fileName||"")+'<br><code title="Huella SHA-256">'+esc(String(d.sha256||"").slice(0,16))+'…</code></li>';}).join("");
 return '<div class="lb121-package"><strong>Vista previa real preparada</strong><p>Archivos de esta versión, con huellas verificables. No autoriza publicación.</p><ul>'+files+'</ul>'+((p.pendingCount||0)>0?'<p>'+esc(p.pendingCount)+' cuestiones de revisión en el paquete.</p>':'')+'<button type="button" class="lb121-quiet" data-package-review>Ir a la revisión y descarga</button></div>';
}
function matrixCounts(rows){return rows.reduce(function(out,row){if(row.status==="VALIDATED")out.valid++;else if(row.status==="NOT_APPLICABLE")out.na++;else if(row.status==="BLOCKED")out.blocked++;else if(row.status==="PENDING")out.pending++;return out;},{valid:0,pending:0,na:0,blocked:0});}
function filterRow(row){return selectedState==="ALL"||selectedState==="PENDING"&&(row.status==="PENDING"||row.status==="BLOCKED")||row.status===selectedState;}
function legalReference(value){var raw=String(value||""),link=/https:\/\/(?:www\.boe\.es|www\.juntadeandalucia\.es)\/[^\s<>"']+/i.exec(raw);if(!link)return esc(raw);var href=link[0];return esc(raw.slice(0,link.index))+'<a href="'+esc(href)+'" target="_blank" rel="noopener noreferrer">Consultar fuente oficial</a>'+esc(raw.slice(link.index+href.length));}
// The server supplies the unanswered evidence and its editor; the row-level
// question is an orientation, not a second request for already validated data.
var EVIDENCE_LABELS={"technical.executionLocations":"Centros de ejecución","technical.executionLocality":"Localidad principal"};
function knownBlock(block){return Object.prototype.hasOwnProperty.call(BLOCKS,block);}
function matrixAction(block,label,residual,path){
 return knownBlock(block)?'<button type="button" class="lb121-quiet" data-epigraph-block="'+block+'"'+(residual?' data-residual-field="'+esc(residual)+'"':'')+(Object.prototype.hasOwnProperty.call(EVIDENCE_LABELS,path)?' data-evidence-path="'+esc(path)+'"':'')+'>'+esc(label)+'</button>':'';
}
function matrixRowPrompts(row,residual){
 var block=knownBlock(row.block)?row.block:null,origin=knownBlock(row.sourceBlock)&&row.sourceBlock!==row.block?row.sourceBlock:null;
 var paths=Array.isArray(row.answerPaths)?row.answerPaths:null,origins=Array.isArray(row.evidenceOrigins)?row.evidenceOrigins:[];
 if(row.requiresNewAnswer&&paths&&paths.length){
  var wanted=paths.map(function(path){var match=origins.find(function(e){return e&&e.path===path&&knownBlock(e.block);});return {path:path,block:match&&match.block,label:Object.prototype.hasOwnProperty.call(EVIDENCE_LABELS,path)?(path==="technical.executionLocations"&&matrixData&&matrixData.family==="SUPPLY"?"Lugares de entrega":EVIDENCE_LABELS[path]):null};});
  if(wanted.every(function(e){return e.label&&e.block;})){
   return {prompt:'<p><strong>'+ (wanted.length===1?"Dato pendiente:":"Datos pendientes:") +'</strong> '+wanted.map(function(e){return esc(e.label);}).join(" · ")+'</p>',actions:wanted.map(function(e){return matrixAction(e.block,"Completar "+e.label,residual,e.path);}).join("")};
  }
  var blocks=wanted.map(function(e){return e.block;}).filter(function(b,i,a){return b&&a.indexOf(b)===i;});
  // When the server knows all origins, do not offer a static route to a
  // completed field. Unknown older payloads retain the original navigation.
  if(wanted.every(function(e){return e.block;})){
   return {prompt:'<p><strong>Pregunta de referencia:</strong> '+esc(row.question)+'</p><p>Complete únicamente los datos pendientes; conserve los ya validados.</p>',actions:blocks.map(function(b){var phase=STEPS.find(function(step){return step.blocks.includes(BLOCKS[b]);});return matrixAction(b,"Completar en "+(phase?phase.title:"el paso correspondiente"),residual);}).join("")};
  }
 }
 var ask=row.requiresNewAnswer&&row.status==="PENDING";
 return {prompt:ask?'<p><strong>Pregunta:</strong> '+esc(row.question)+'</p>':'<p><strong>Epígrafe:</strong> '+esc(row.title)+'</p>',actions:(block?matrixAction(block,row.status==="VALIDATED"?"Revisar el paso":ask?"Ir al paso correspondiente":"Consultar el paso",residual):"")+(origin?matrixAction(origin,"Revisar decisión en su fase de origen",""):"")};
}
function matrixHtml(){
 var html='<p class="lb121-notice">Mapa de trazabilidad. Los estados proceden de las evidencias del expediente guardadas en el servidor, no de texto de ejemplo. No representan la aprobación del documento.</p><ul class="lb121-legend"><li class="lb121-unknown">● Rojo: falta respuesta</li><li class="lb121-review">● Azul: revisar o trasladar una decisión</li><li class="lb121-validated">● Negro: evidencia validada</li><li class="lb121-neutral">● Gris: no aplicable</li></ul>';
 if(!caseId())return html+'<p class="lb121-notice">Cree o recupere un expediente para consultar sus epígrafes.</p>';
 if(matrixLoading){html+='<p class="lb121-notice" role="status">'+(matrixData?"Actualizando la matriz; los estados visibles son de la consulta anterior.":"Consultando la matriz de evidencias…")+'</p>';if(!matrixData)return html;}
 if(matrixError)return html+'<p class="lb121-blocked" role="status">'+esc(matrixError)+'</p><button class="lb121-quiet" type="button" data-matrix-refresh>Volver a consultar</button>';
 if(!matrixData)return html+'<p class="lb121-notice">La matriz se consultará cuando se disponga del expediente.</p>';
 if(!matrixData.supportedProfile)html+='<p class="lb121-notice lb121-blocked"><strong>Cobertura documental parcial o pendiente de concretar.</strong> '+esc(matrixData.profileReason||"Esta matriz ayuda a identificar qué falta.")+' No sustituye la comprobación de modelos ni permite generar un modelo no soportado.</p>';
 html+='<div class="lb121-doc-grid" role="group" aria-label="Documento del mapa">'+Object.keys(DOCUMENTS).map(function(doc){return '<button type="button" class="lb121-doc-tab" data-doc="'+doc+'" aria-pressed="'+(doc===selectedDocument?'true':'false')+'">'+(doc==="MEMORIA"?"Memoria":doc)+'</button>';}).join("")+'</div>';
 var rows=matrixData.rows.filter(function(r){return r&&r.document===selectedDocument;}),counts=matrixCounts(rows),filtered=rows.filter(filterRow),shown=selectedAll?filtered:filtered.slice(0,8);
 html+='<div class="lb121-counts" aria-label="Estados de los epígrafes de '+esc(DOCUMENTS[selectedDocument])+'"><span class="lb121-count lb121-validated"><strong>'+counts.valid+'</strong> Validados</span><span class="lb121-count lb121-review"><strong>'+counts.pending+'</strong> Pendientes</span><span class="lb121-count lb121-neutral"><strong>'+counts.na+'</strong> No aplicables</span><span class="lb121-count lb121-blocked"><strong>'+counts.blocked+'</strong> Bloqueados</span></div>';
 html+='<p class="lb121-notice">Las ediciones aún sin validar no se consideran evidencia nueva. Si modifica decisiones anteriores, vuelva a comprobar el documento.</p><div class="lb121-matrix-toolbar"><label for="lb121MatrixState">Mostrar<select id="lb121MatrixState">'+[["PENDING","Pendientes y bloqueados"],["VALIDATED","Validados"],["NOT_APPLICABLE","No aplicables"],["ALL","Todos"]].map(function(x){return '<option value="'+x[0]+'"'+(x[0]===selectedState?' selected':'')+'>'+x[1]+'</option>';}).join("")+'</select></label><button class="lb121-quiet" data-matrix-refresh type="button">Actualizar</button></div>';
 if(!shown.length)return html+'<p class="lb121-notice">No hay epígrafes en este filtro. Esto no sustituye la auditoría documental de D20.</p>';
 html+=shown.map(function(row){var residual=String(row.id||"").indexOf("supply:residual:")===0&&/^[A-Za-z0-9]+$/.test(String(row.id).slice(16))?String(row.id).slice(16):"",reason=esc(row.reason||""),legal=Array.isArray(row.legalBasis)?row.legalBasis.map(function(x){return '<li>'+legalReference(x)+'</li>';}).join(""):"",why=row.stateReason?'<p><strong>Estado:</strong> '+esc(row.stateReason)+'</p>':"",source=row.requiresNewAnswer===false&&row.status==="PENDING"?'<p class="lb121-review">No vuelva a introducir los datos ya validados. Revise las decisiones de origen o su traslado documental según corresponda.</p>':"",prompts=matrixRowPrompts(row,residual);return '<details class="lb121-matrix-row" data-matrix-row="'+esc(row.id)+'"><summary><span class="lb121-row-title">'+esc(row.section)+' · '+esc(row.title)+'</span><span class="lb121-row-state '+rowClass(row)+'">'+rowState(row)+'</span></summary>'+prompts.prompt+(reason?'<p><strong>Por qué:</strong> '+reason+'</p>':'')+why+source+(legal?'<p><strong>Fundamento jurídico:</strong></p><ul>'+legal+'</ul>':'')+prompts.actions+'</details>';}).join("");
 if(shown.length<filtered.length)html+='<button type="button" class="lb121-quiet" data-matrix-all>Ver los '+filtered.length+' epígrafes de este filtro</button>';
 return html;
}
function renderDocumentPanel(){
 var target=document.getElementById("lb121DocContent");if(!target)return;
 var html=packageHtml()+matrixHtml();if(lastPanelMarkup===html&&target.childNodes.length)return;
 var oldFocus=document.activeElement,focusKey=oldFocus&&target.contains(oldFocus)?(oldFocus.id?{id:oldFocus.id}:oldFocus.dataset.doc?{doc:oldFocus.dataset.doc}:null):null;
 var openIds=Array.prototype.map.call(target.querySelectorAll("details[data-matrix-row][open]"),function(el){return el.dataset.matrixRow;});
 // Reuse markup when nothing changes; preserve open rows and keyboard focus across equivalent refreshes.
 lastPanelMarkup=html;target.innerHTML=html;
 target.querySelectorAll("details[data-matrix-row]").forEach(function(el){if(openIds.includes(el.dataset.matrixRow))el.open=true;});
 if(focusKey){var focus=focusKey.id?document.getElementById(focusKey.id):Array.prototype.find.call(target.querySelectorAll("button[data-doc]"),function(el){return el.dataset.doc===focusKey.doc;});if(focus)focus.focus({preventScroll:true});}
}
function serviceReviewNavigation(){
 var form=document.getElementById("serv-d20-form"),root=document.getElementById("lb120ServiceReviewBlock");if(!form||!root||root.hidden)return;
 var groups=Array.prototype.filter.call(form.children,function(el){return el.tagName==="FIELDSET";});
 var nav=document.getElementById("lb121ServiceReviewNavigation");
 if(!groups.length){if(nav)nav.remove();return;}
 if(!nav){nav=document.createElement("nav");nav.id="lb121ServiceReviewNavigation";nav.className="lb121-d20-nav";nav.setAttribute("aria-label","Apartados de revisión documental de servicios");nav.addEventListener("click",function(e){var button=e.target.closest("button[data-review-group]");if(!button)return;var fieldset=document.getElementById(button.dataset.reviewGroup);if(fieldset){var legend=fieldset.querySelector("legend");if(legend){legend.tabIndex=-1;legend.focus({preventScroll:true});}fieldset.scrollIntoView({behavior:preferredMotion(),block:"start"});}});root.insertBefore(nav,form);}
 var markup='<strong>Acceso directo a los apartados de esta revisión</strong>'+groups.map(function(el,index){if(!el.id)el.id="lb121ServiceGroup"+index;var label=el.querySelector("legend");return '<button type="button" data-review-group="'+esc(el.id)+'">'+esc(label?label.textContent:"Apartado "+(index+1))+'</button>';}).join("");if(nav.innerHTML!==markup)nav.innerHTML=markup;
}

function render(){var shell=document.getElementById("lb121Shell");if(!shell)return;var a=answers(),active=currentIndex(a),caseId=localStorage.getItem(CASE_KEY)||"",grid=shell.querySelector(".lb121-steps"),markup=STEPS.map(function(step,index){var done=complete(step,a),current=index===active&&!done,locked=index>active&&!done,state=stepState(step,index,active,a),range=step.blocks.length>1?'<span class="lb121-range">Apartados '+step.n+'.1 a '+step.n+'.'+step.blocks.length+'</span>':'';return '<button type="button" data-step="'+index+'" class="lb121-step '+(done?'done':current?'current':locked?'locked':'')+'" aria-current="'+(current?'step':'false')+'" aria-description="'+(locked?'Complete primero los pasos anteriores':'Ir a la fase')+'"><strong>'+step.n+'. '+step.title+'</strong>'+range+'<span class="lb121-state">'+state+'</span></button>';}).join("");if(grid.innerHTML!==markup){if(lastGridMarkup!==markup||!grid.children.length){lastGridMarkup=markup;grid.innerHTML=markup;}}var count=STEPS.slice(0,7).filter(function(step){return complete(step,a);}).length;var bar=document.getElementById("lb121Progress");if(bar&&bar.value!==count)bar.value=count;setText(document.getElementById("lb121ProgressLabel"),count+" de 7 fases de decisiones validadas");var matrix=document.getElementById("lb106VirginPilot");if(matrix&&matrix.classList.contains("lb121-background")!==!!caseId)matrix.classList.toggle("lb121-background",!!caseId);var legacy=document.getElementById("lb103GuidedPanel");if(legacy&&a.__lb107)legacy.style.display="none";else if(legacy&&caseId&&visible(STEPS[0]))legacy.style.display="none";numberBlockHeadings();currentCaseChanged();renderDocumentPanel();serviceReviewNavigation();}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",function(){mount();ensurePrevious();translateVisibleCodes();});else{mount();ensurePrevious();translateVisibleCodes();}
document.addEventListener("contrata-ia:adaptive-saved",function(event){setTimeout(function(){mount();render();ensurePrevious();translateVisibleCodes();},50);var kind=String(event.detail&&event.detail.kind||"");if(/human-validation|validated|correct|review$|validation|approval/.test(kind)&&kind!=="lb121-recover-step")scheduleMatrixRefresh(450);});
document.addEventListener("contrata-ia:service-annex-saved",function(){scheduleMatrixRefresh(350);});
document.addEventListener("contrata-ia:document-evidence-updated",function(){scheduleMatrixRefresh(350);});
document.addEventListener("contrata-ia:actual-document-preview",function(event){var p=event.detail;if(p&&p.caseId===caseId()&&p.documents&&p.packageSha256){actualPreview=p;setTimeout(function(){renderDocumentPanel();layout();},0);}});
var viewportQuery=window.matchMedia&&window.matchMedia("(min-width:1250px)");if(viewportQuery&&viewportQuery.addEventListener)viewportQuery.addEventListener("change",function(event){var details=document.getElementById("lb121DocumentDetails");if(details)details.open=event.matches;layout();});window.addEventListener("resize",layout);window.addEventListener("storage",function(event){if(event.key===CASE_KEY){mount();render();}});
var scheduled=false;new MutationObserver(function(){if(scheduled)return;scheduled=true;setTimeout(function(){scheduled=false;mount();render();ensurePrevious();translateVisibleCodes();},25);}).observe(document.documentElement,{childList:true,subtree:true});
})();`;
