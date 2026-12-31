import {createHash} from "node:crypto";
import {readOdtZip} from "../lb23/OdtPackageCodec";
import {odtContentXmlToText} from "../lb35/JuntaSupplyAsaAnexoIResidualAudit";
import type {UniversalEvidenceRecord} from "../lb52/UniversalEvidenceWorkspace";
import {annexConfirmed} from "./ServiceAsaAnnexShared";
import {serviceAnnexState} from "./ServiceAsaAnnexI";
import {parseServiceAsaReview} from "./ServiceAsaReviewDecisions";
import {parseServicePriceComponents,type ServicePriceComponent} from "./ServiceAsaDraftEconomics";
import {readServiceGuidedPrice,SERVICE_AGGREGATE_RATIO_METHOD} from "./ServiceAsaGuidedPrice";
import {readGuidedPayment} from "./ServiceAsaGuidedReview";
import {readServiceTenderDecisions} from "./ServiceAsaTenderDecisions";
import { auditEqualPayLegalOverlayEntries, equalPayDecisionIsValidated, parseEqualPayPenalty } from "../lb105/EqualPayLegalOverlay";

type Doc={kind:string;name:string;bytes:Uint8Array};
type Status="COMPROBADO_TECNICAMENTE"|"REQUIERE_REVISION"|"DISCREPANCIA"|"NO_APLICABLE";
type Check={id:string;status:Status;detail:string;examples?:unknown};
const norm=(s:string)=>s.normalize("NFC").replace(/[\s\u00ad]+/gu," ").trim();
const sha=(b:Uint8Array)=>createHash("sha256").update(b).digest("hex");
const lcsp="https://www.boe.es/buscar/act.php?id=BOE-A-2017-12902";
const rglcap="https://www.boe.es/buscar/act.php?id=BOE-A-2001-19995#a85";
const abnormal85="Se aplicarán los parámetros objetivos del artículo 85 RGLCAP para identificar ofertas incursas en presunción de anormalidad, con la tramitación contradictoria y resolución motivada del artículo 149 LCSP.";
const customAbnormal="Se presumirá anormal la oferta cuyo precio sea inferior en más de un 20 % a la media aritmética de las ofertas admitidas y que alcance al menos el 80 % de los puntos disponibles en los restantes criterios automáticos. La apreciación se realizará sobre la oferta en su conjunto y se tramitará la audiencia del artículo 149 LCSP.";
const customFull="Parámetros objetivos de anormalidad aplicables a la oferta en su conjunto: "+customAbnormal+" Se aplicará la audiencia y resolución motivada del artículo 149 LCSP.";
export function art85Flags(prices:readonly number[],pblNetCents:number):boolean[]{
 if(!prices.length||prices.some(p=>!Number.isSafeInteger(p)||p<=0)||!Number.isSafeInteger(pblNetCents)||pblNetCents<=0)throw Error("Importes inválidos en simulación.");
 const n=prices.length;
 if(n===1)return [prices[0]!*100<pblNetCents*75];
 if(n===2)return prices.map((p,i)=>p*100<prices[1-i]!*80);
 const sum=(xs:readonly number[])=>xs.reduce((a,b)=>a+b,0);
 const total=sum(prices);
 let reference=[...prices];
 if(n===3){const high=Math.max(...prices);if(high*100*n>total*110){reference.splice(reference.indexOf(high),1);}}
 else{const rest=prices.filter(p=>p*100*n<=total*110);if(rest.length<n)reference=rest.length<3?[...prices].sort((a,b)=>a-b).slice(0,3):rest;}
 const adjusted=sum(reference);
 return prices.map(p=>p*100*reference.length<adjusted*90||(n===3&&p*100<pblNetCents*75));
}
const fraction=(numerator:number,denominator:number)=>Math.floor((numerator*200+denominator)/(2*denominator))/100;
type TieProfile={id:string;disabilityOrExclusionPct:number;fixedDisability:number;inclusion:number;temporaryPct:number;womenPct:number};
/** Illustrative application only. If the two alternative count preferences conflict, do not choose one by assumption. */
export function statutoryTieSimulation(profiles:readonly TieProfile[]){
 if(profiles.length<2||new Set(profiles.map(x=>x.id)).size!==profiles.length)throw Error("La simulación de empate requiere dos o más perfiles ficticios distintos.");
 let remaining=[...profiles],stage="DISCAPACIDAD_O_EXCLUSION";
 const select=(key:keyof Omit<TieProfile,"id">,max:boolean)=>{const preferred=(max?Math.max:Math.min)(...remaining.map(x=>x[key]));remaining=remaining.filter(x=>x[key]===preferred);};
 select("disabilityOrExclusionPct",true);
 if(remaining.length>1){
  stage="RECUENTOS_A";
  const maxFixed=Math.max(...remaining.map(x=>x.fixedDisability)),maxInclusion=Math.max(...remaining.map(x=>x.inclusion));
  const common=remaining.filter(x=>x.fixedDisability===maxFixed&&x.inclusion===maxInclusion);
  if(!common.length)return {stage:"REVISAR_PREFERENCIAS_ALTERNATIVAS",remaining:remaining.map(x=>x.id),administrativeDecision:false};
  remaining=common;
 }
 if(remaining.length>1){stage="TEMPORALES";select("temporaryPct",false);}
 if(remaining.length>1){stage="MUJERES";select("womenPct",true);}
 if(remaining.length>1)stage="SORTEO_PENDIENTE";
 return {stage,remaining:remaining.map(x=>x.id),administrativeDecision:false};
}
function tieExamples(){
 const base={disabilityOrExclusionPct:5,fixedDisability:2,inclusion:1,temporaryPct:10,womenPct:40};
 const examples=[
  [{id:"SIM-1",...base},{id:"SIM-2",...base,disabilityOrExclusionPct:4}],
  [{id:"SIM-1",...base},{id:"SIM-2",...base,fixedDisability:1}],
  [{id:"SIM-1",...base},{id:"SIM-2",...base,temporaryPct:20}],
  [{id:"SIM-1",...base},{id:"SIM-2",...base,womenPct:50}],
  [{id:"SIM-1",...base},{id:"SIM-2",...base}],
 ];
 return examples.map(profiles=>({profiles,resultado:statutoryTieSimulation(profiles)}));
}
function stable(value:unknown):unknown{
 if(Array.isArray(value))return value.map(stable);
 if(value&&typeof value==="object")return Object.fromEntries(Object.entries(value).sort(([a],[b])=>a<b?-1:a>b?1:0).map(([k,v])=>[k,stable(v)]));
 return value;
}
function physicalText(d:Doc){const content=readOdtZip(d.bytes).find(x=>x.name==="content.xml");if(!content)throw Error("Falta content.xml en "+d.name);return norm(odtContentXmlToText(Buffer.from(content.bytes).toString()));}
/** Compare the physical economic matrix itself, not unrelated occurrences of names or amounts. */
function memoryPriceMatrixMatches(doc:Doc|undefined,components:readonly ServicePriceComponent[],cash:(cents:number)=>string):boolean{
 if(!doc)return false;
 const content=readOdtZip(doc.bytes).find(x=>x.name==="content.xml");
 if(!content)return false;
 const xml=Buffer.from(content.bytes).toString();
 const headers=["Prestación","Sistema de precio y cálculo","Importe sin IVA"];
 const rows=(table:string)=>Array.from(table.matchAll(/<table:table-row(?:\s[^>]*)?>([\s\S]*?)<\/table:table-row>/gu),m=>Array.from(m[1]!.matchAll(/<table:table-cell(?:\s[^>]*)?>([\s\S]*?)<\/table:table-cell>/gu),c=>norm(odtContentXmlToText(c[1]!))));
 const same=(a:readonly string[],b:readonly string[])=>a.length===b.length&&a.every((cell,i)=>cell===norm(b[i]!));
 const matrices=Array.from(xml.matchAll(/<table:table\s+table:name="NarrativeMatrix\d+"[^>]*>([\s\S]*?)<\/table:table>/gu),m=>rows(m[1]!)).filter(r=>r[0]&&same(r[0],headers));
 if(matrices.length!==1)return false;
 const matrix=matrices[0]!;
 if(matrix.length!==components.length+1)return false;
 return components.every((row,i)=>same(matrix[i+1]!,[row.label,row.mode==="FIXED"?"A tanto alzado":`${row.quantity} unidades estimadas (unidad: ${row.unit}) × ${cash(row.rateCents!)} por unidad (precio máximo)`,cash(row.amountCents)]));
}
function caps(c:ServicePriceComponent){return c.mode==="UNIT"?c.rateCents!:c.amountCents;}
function offer(comps:readonly ServicePriceComponent[],percent:number){
 const rows=comps.map(c=>({prestacion:c.label,modo:c.mode,importeOfertadoSinIvaCentimos:Math.max(1,Math.floor(caps(c)*percent/100)),cantidadComparacion:c.quantity??1,topeCentimos:caps(c)}));
 return {rows,importeReferenciaCentimos:rows.reduce((s,r)=>s+r.importeOfertadoSinIvaCentimos*r.cantidadComparacion,0),superaTope:rows.some(r=>r.importeOfertadoSinIvaCentimos>r.topeCentimos)};
}
function recognizedQuality(method:string,points:number){
 const m=norm(method);
 if(m==="Puntos = puntuación máxima × horas adicionales de atención individual ofertadas / 10 horas; máximo valorable: 10 horas adicionales por grupo")return {method:m,examples:[{variable:0,puntos:0},{variable:5,puntos:points/2},{variable:10,puntos:points},{variable:15,puntos:points}],max:points,min:0};
 if(new RegExp("^"+points+" puntos si se reduce de \\d+ a \\d+ horas; 0 puntos si no se ofrece esta reducción\\.$","u").test(m)||new RegExp("^"+points+" puntos por compromiso de \\d+ horas; 0 puntos si se mantiene el máximo de \\d+ horas\\.$","u").test(m)||new RegExp("^"+points+" puntos si se reduce el plazo de \\d+ a \\d+ horas; 0 en otro caso\\.$","u").test(m))
 return {method:m,examples:[{supuesto:"Compromiso exacto definido",puntos:points},{supuesto:"Ausencia del compromiso",puntos:0}],max:points,min:0};
 return undefined;
}
/** Pure deterministic QA of the exact evidence and ODTs. Never an adjudication, exclusion, penalty, conformity or payment decision. */
export function assessServiceAsaOperativity(record:UniversalEvidenceRecord,docs:readonly Doc[],sourceSha256:string){
 const checks:Check[]=[];
 const add=(id:string,status:Status,detail:string,examples?:unknown)=>checks.push({id,status,detail,...(examples===undefined?{}:{examples})});
 const hashes=docs.map(d=>({kind:d.kind,name:d.name,sha256:sha(d.bytes)}));
 const text=Object.fromEntries(docs.map(d=>[d.kind,physicalText(d)]));
 const pcap=text.PCAP??"",memory=text.MEMORIA??"",ppt=text.PPT??"";
 const evidence=(key:string)=>annexConfirmed(record.fields,key);
 const contains=(document:string,value:string)=>!!value&&document.includes(norm(value));
 const clause=(id:string,expected:string)=>contains(pcap,expected)?true:(add(id,"DISCREPANCIA","El texto validado no se localiza literalmente en el PCAP final: "+expected),false);
 const review=parseServiceAsaReview(evidence("service.asaReviewDecisions")),award=review.award;
 const comps=parseServicePriceComponents(evidence("service.priceComponents")),base=Number(evidence("baseTenderBudgetCents"));
 const guide=readServiceGuidedPrice(record.fields),tender=readServiceTenderDecisions(record.fields),annex=serviceAnnexState(record.fields).answers;
 const a=offer(comps,80),b=offer(comps,80),c=offer(comps,45),d=offer(comps,90);
 const excessive=d.rows.find(row=>row.modo==="UNIT")??d.rows[0]!;
 excessive.importeOfertadoSinIvaCentimos=excessive.topeCentimos+1;
 d.importeReferenciaCentimos=d.rows.reduce((s,r)=>s+r.importeOfertadoSinIvaCentimos*r.cantidadComparacion,0);d.superaTope=true;
 const comparisons=[a,b,c];
 const priceKnown=!guide||guide.method===SERVICE_AGGREGATE_RATIO_METHOD||guide.basis==="FIXED_ONLY"&&new RegExp("^Puntos = (?:"+award.pricePoints+"|puntuación máxima) × oferta más baja / oferta valorada$","u").test(guide.method);
 const priceExpected=guide?.method??("puntos = "+award.pricePoints+" × menor importe de comparación admitido / importe de comparación de la oferta, redondeado a dos decimales.");
 const exactPrice=clause("PRECIO_TEXTO",priceExpected);
 const cash=(cents:number)=>new Intl.NumberFormat("es-ES",{minimumFractionDigits:2,maximumFractionDigits:2,useGrouping:"always"}).format(cents/100)+" €";
 const economics=comps.map(row=>`${row.label}: ${row.mode==="FIXED"?"a tanto alzado":`${row.quantity} unidades estimadas (unidad: ${row.unit}) × ${cash(row.rateCents!)} por unidad (precio máximo)`}; ${cash(row.amountCents)} sin IVA.`);
 const limitsPrinted=contains(pcap,"importe fijo máximo o tarifa unitaria máxima")&&economics.every(line=>contains(pcap,line))&&memoryPriceMatrixMatches(docs.find(doc=>doc.kind==="MEMORIA"),comps,cash);
 if(!limitsPrinted)add("LIMITES_OFERTA","DISCREPANCIA","No coinciden todos los máximos cuantitativos por prestación en el PCAP y la Memoria, o falta la regla de los límites en el Anexo V.");
 else add("LIMITES_OFERTA","COMPROBADO_TECNICAMENTE","Escenarios ficticios: se totalizan los componentes a tanto alzado y las unidades estimadas sin IVA. Nunca se decide la exclusión automáticamente. La cuarta proposición supera al menos un tope individual.",[
  ...comparisons.map((x,i)=>({oferta:"SIM-"+(i+1),...x})),{oferta:"SIM-4",...d,resultado:"Incumplimiento del máximo individual: requiere examinar la proposición y resolución motivada."}]);
 let priceScores:number[]|undefined;
 if(exactPrice&&priceKnown){const min=Math.min(...comparisons.map(x=>x.importeReferenciaCentimos));
  priceScores=comparisons.map(x=>fraction(award.pricePoints*min,x.importeReferenciaCentimos));
  const explicitRounding=!guide||guide.method===SERVICE_AGGREGATE_RATIO_METHOD;
  add("PUNTUACION_PRECIO",explicitRounding?"COMPROBADO_TECNICAMENTE":"REQUIERE_REVISION",explicitRounding?"Se aplica la fórmula exacta del PCAP a tres ofertas ficticias admitidas a efectos del cálculo; la baja pendiente de audiencia no se elimina.":"Se puede calcular la razón, pero el texto no fija el redondeo: se muestra una aproximación de dos decimales sin darla por regla aprobada.",comparisons.map((x,i)=>({oferta:"SIM-"+(i+1),importe:x.importeReferenciaCentimos,fraccion:{numerador:award.pricePoints*min,denominador:x.importeReferenciaCentimos},puntosMostrados:priceScores![i]})));
 }else if(exactPrice)add("PUNTUACION_PRECIO","REQUIERE_REVISION","Fórmula de precio propia: no se interpreta ni sustituye por una regla distinta. Se requiere comprobación humana mediante ofertas ficticias.");
 const quality=award.quality.map(q=>{
  const printed=clause("CALIDAD_TEXTO_"+q.name,q.method)&&clause("CALIDAD_PRUEBA_"+q.name,q.proof);
  const known=recognizedQuality(q.method,q.points);
  if(printed)add("CALIDAD_"+q.name,known?"COMPROBADO_TECNICAMENTE":"REQUIERE_REVISION",known?"Ejemplos en el intervalo y condiciones expresas del baremo; sin presuponer la acreditación de una oferta real ni situaciones no descritas.":"Baremo propio no reconocible de forma determinista; no se asignan puntos arbitrarios.",known?.examples);
  return printed?known:undefined;
 });
 const qualityKnown=quality.every(q=>!!q);
 const qualityMax=award.quality.reduce((sum,q)=>sum+q.points,0);
 const prices=comparisons.map(x=>x.importeReferenciaCentimos);
 const printedAbnormal=clause("BAJA_TEXTO",award.abnormal);
 if(printedAbnormal&&norm(award.abnormal)===abnormal85&&!award.quality.length){
  add("BAJA_ANORMAL","COMPROBADO_TECNICAMENTE","Parámetros del artículo 85 RGLCAP para el caso de precio único y empresas ficticias independientes. Es una presunción, no exclusión; requiere audiencia, informe cuando proceda y resolución del artículo 149 LCSP.",[
    {n:1,importes:[c.importeReferenciaCentimos],presuncion:art85Flags([c.importeReferenciaCentimos],base)},
    {n:2,importes:[a.importeReferenciaCentimos,c.importeReferenciaCentimos],presuncion:art85Flags([a.importeReferenciaCentimos,c.importeReferenciaCentimos],base)},
    {n:3,importes:prices,presuncion:art85Flags(prices,base)},
    {n:4,importes:[...prices,offer(comps,99).importeReferenciaCentimos],presuncion:art85Flags([...prices,offer(comps,99).importeReferenciaCentimos],base)}]);
 }else if(printedAbnormal&&qualityMax>0&&qualityKnown&&[customAbnormal,customFull].includes(norm(award.abnormal))){
  const mean=prices.reduce((s,p)=>s+p,0)/prices.length,qs=[qualityMax,qualityMax,qualityMax];
  add("BAJA_ANORMAL","COMPROBADO_TECNICAMENTE","Se aplica únicamente la regla objetiva exacta de precio inferior en más del 20 % a la media y al menos el 80 % de calidad. La presunción no equivale a exclusión.",[...prices.map((p,i)=>({oferta:"SIM-"+(i+1),importe:p,mediaComparacion:mean,puntosCalidad:qs[i],presuncion:p*100<mean*80&&qs[i]!*100>=qualityMax*80})),{oferta:"SIM-3 con calidad cero (escenario alternativo)",importe:prices[2],mediaComparacion:mean,puntosCalidad:0,presuncion:false}]);
 }else if(printedAbnormal)add("BAJA_ANORMAL","REQUIERE_REVISION","Parámetros propios no ejecutables con seguridad: no se sustituyen por porcentajes estándar ni se declara que una oferta es baja.");
 if(!tender.tie)add("DESEMPATE","REQUIERE_REVISION","Falta decisión validada de desempate.");
 else if(tender.tie.mode==="STATUTORY_ART147_2"){
  if(clause("DESEMPATE_TEXTO","Si persiste el empate tras las preferencias anteriores, se aplicará el orden supletorio del artículo 147.2 LCSP."))add("DESEMPATE","COMPROBADO_TECNICAMENTE","Supuesto ficticio de empate subsistente tras las preferencias anteriores. Se simulan las etapas del orden legal; no se solicita documentación real ni se ejecuta sorteo.",tieExamples());
 }else if(clause("DESEMPATE_TEXTO",tender.tie.text))add("DESEMPATE","REQUIERE_REVISION","Criterio específico de desempate: verificar acreditación y aplicación según la cláusula particular, sin sustituirla por el orden legal supletorio.");
 if(priceScores&&qualityKnown)add("CLASIFICACION_ILUSTRATIVA","REQUIERE_REVISION","Totales ilustrativos con compromisos máximos ficticios; no identifican adjudicataria ni presuponen una baja justificada.",priceScores.map((points,i)=>({oferta:"SIM-"+(i+1),precio:points,calidad:qualityMax,total:Math.round((points+qualityMax)*100)/100})));
 const awardNet=a.importeReferenciaCentimos;
 const delay=annex.delayPenalties;
 if(delay?.choice==="NO"&&clause("DEMORA_TEXTO","No. Se mantiene el régimen legal general."))add("DEMORA","COMPROBADO_TECNICAMENTE","Art. 193.3–4: en demora imputable del plazo total, 0,60 € por cada 1.000 € del precio sin IVA por día. Cálculo ilustrativo; al alcanzar múltiplos de 5 % procede valorar continuidad o resolución por el órgano competente.",[
  {dias:3,imputable:true,precioSimuladoCentimos:awardNet,importeCentimos:Math.round(awardNet*6*3/10000)},{dias:3,imputable:false,importeCentimos:0},{dias:84,imputable:true,precioSimuladoCentimos:awardNet,importeCentimos:Math.round(awardNet*6*84/10000),accion:"Valorar art. 193.4; no se resuelve automáticamente"}]);
 else if(delay?.choice==="YES"&&clause("DEMORA_TEXTO",delay.detail??""))add("DEMORA","REQUIERE_REVISION","Régimen particular: comprobar supuesto, graduación y cálculo sin aplicar simultáneamente el estándar legal.");
 else if(!delay)add("DEMORA","REQUIERE_REVISION","Sin respuesta validada de demora.");
 for(const key of ["defectPenalties","partialPenalties","socialPenalties"] as const){
  const ans=annex[key];
  if(!ans)add("PENALIDAD_"+key,"REQUIERE_REVISION","Falta respuesta validada de la penalidad.");
  else if(ans.choice==="NO"){
   const expected=key==="defectPenalties"?(evidence("economic.fundingSource")==="EU_FUNDS"?"Penalidades por cumplimiento defectuoso: Sí. Se mantiene la tipificación específica del modelo europeo de conflictos de interés.":"Penalidades por cumplimiento defectuoso: No."):key==="partialPenalties"?"Penalidades por incumplimiento parcial imputable a la persona contratista: No.":"Penalidades por incumplimiento de obligaciones ambientales, sociales o laborales: No.";
   if(clause("PENALIDAD_TEXTO_"+key,expected))add("PENALIDAD_"+key,"NO_APLICABLE","No hay penalidad específica adicional declarada; no se excluyen otros remedios legales ni tipos específicos europeos o de condiciones especiales.");
  }
  else add("PENALIDAD_"+key,"REQUIERE_REVISION","Cláusula particular: exige contrastar los hechos, graduación, cuantía y límites aplicables; no se impone automáticamente.",{clausula:ans.detail});
 }
 // The post-model legal requirement is separate from the generic social
 // penalty toggle. Test its physical clause and hypothetical arithmetic, not
 // an automatic finding of discrimination or a decision to impose a penalty.
 const equalPay=annex.equalPayPenalties?.choice==="DEFINED"?parseEqualPayPenalty(annex.equalPayPenalties.detail):undefined;
 const pcapDoc=docs.find(doc=>doc.kind==="PCAP");
 const equalPayIssues=pcapDoc?auditEqualPayLegalOverlayEntries(readOdtZip(pcapDoc.bytes),equalPay):["Falta PCAP."];
 if(equalPayIssues.length)add("IGUALDAD_RETRIBUTIVA","DISCREPANCIA",equalPayIssues.join(" "));
 else if(!equalPayDecisionIsValidated(equalPay))add("IGUALDAD_RETRIBUTIVA","REQUIERE_REVISION","Pendiente de validar o revisar jurídicamente la graduación y las cuantías de las penalidades específicas de igualdad y transparencia retributiva (art. 201 LCSP).");
 else {
  const cases=equalPay.greater===null?[{grado:"Único",porcentaje:equalPay.lesser}]:[{grado:"Menor",porcentaje:equalPay.lesser},{grado:"Mayor",porcentaje:equalPay.greater}];
  add("IGUALDAD_RETRIBUTIVA","REQUIERE_REVISION","Se contrasta el régimen específico del PCAP y se calcula su aritmética en un precio adjudicado ficticio, sin atribuir infracciones ni decidir penalidades. La prueba, proporcionalidad, graduación y audiencia requieren valoración del órgano competente.",cases.map(c=>({...c,precioSimuladoCentimos:awardNet,importeCentimos:Math.round(awardNet*c.porcentaje/100),limiteIndividualCentimos:Math.floor(awardNet*10/100),limiteConjuntoCentimos:Math.floor(awardNet/2)})));
 }
 if(!tender.consequences)add("CONDICIONES_ESPECIALES","REQUIERE_REVISION","Sin consecuencias validadas.");
 for(const [i,condition] of (tender.consequences??[]).entries()){
  if(condition.kind!=="PENALTY")continue;
  const printed=clause("CONDICION_TEXTO_"+i,condition.detail);
  if(!printed)continue;
  const m=/^(\d+(?:[.,]\d{1,2})?)\s*% del precio(?: del contrato)? sin IVA\b/iu.exec(condition.detail);
  if(!m)add("CONDICION_"+i,"REQUIERE_REVISION","Penalidad particular no calculable con seguridad.",{clausula:condition.detail});
  else{const p=Number(m[1]!.replace(",","."));add("CONDICION_"+i,p>10||p<=0?"DISCREPANCIA":"REQUIERE_REVISION",p>10||p<=0?"Cuantía porcentual incompatible con el límite individual del art. 192.1.":"Aritmética ilustrativa del porcentaje; la tipificación, prueba, graduación, acumulación (máximo 50 %) y decisión siguen pendientes.",{precioSimuladoCentimos:awardNet,porcentaje:p,importeCentimos:Math.round(awardNet*p/100)});}
 }
 if(evidence("economic.fundingSource")==="EU_FUNDS"){
  const eu=annex.euConflictPenalty;
  if(eu?.choice!=="DEFINED")add("CONFLICTO_INTERES_UE","REQUIERE_REVISION","Pendiente de cuantificar y graduar la penalidad europea.");
  else{const rows=eu.detail?.split(/\r?\n/u)??[],p=Number(rows[0]?.replace(",","."));
   if(clause("CONFLICTO_INTERES_UE_TEXTO","Penalidad específica por el incumplimiento anterior (conflicto de interés sobrevenido): "+rows[0]+" % del precio del contrato, IVA excluido."))add("CONFLICTO_INTERES_UE",p>0&&p<=10?"REQUIERE_REVISION":"DISCREPANCIA","Aritmética ilustrativa de la penalidad europea. No se presupone que haya conflicto real o incumplimiento; se exige prueba, graduación y decisión motivada, sin duplicar hechos.",{porcentaje:p,precioSimuladoCentimos:awardNet,importeCentimos:Math.round(awardNet*p/100),limiteConjuntoCentimos:Math.floor(awardNet/2)});
  }
 }
 const receipt=String(evidence("execution.receiptAndAcceptanceRegime")??"");
 const deadline=/^La Administración formalizará la recepción o conformidad en el plazo de (\d+) días desde la realización de la prestación\./u.exec(receipt);
 const printedReceipt=clause("RECEPCION_TEXTO",receipt);
 if(printedReceipt&&(!contains(memory,receipt)||!contains(ppt,receipt)))add("RECEPCION_COHERENCIA","DISCREPANCIA","La misma cláusula de recepción no consta en los tres documentos.");
 if(printedReceipt&&deadline&&review.technical.tasks.every(t=>t.proof&&t.acceptance&&contains(ppt,t.proof)&&contains(ppt,t.acceptance)))add("RECEPCION",Number(deadline[1])<=30?"COMPROBADO_TECNICAMENTE":"REQUIERE_REVISION","Supuestos ficticios con evidencia requerida por las tareas del PPT; no se atribuye conformidad real. Plazo declarado: "+deadline[1]+" días.",[
  {evidenciasCompletas:true,resultado:"Posible conformidad expresa por la persona responsable tras comprobar todos los requisitos"},
  {evidenciaAusente:review.technical.tasks[0]!.proof,resultado:"No se presume conformidad; requerir comprobación o subsanación"}]);
 else if(printedReceipt)add("RECEPCION","REQUIERE_REVISION","Texto propio o criterio técnico sin concreción suficiente para simular la recepción de forma determinista.");
 const payment=readGuidedPayment(record.fields), paymentType=String(evidence("service.paymentType")??"");
 const advance=annex.advancePayments;
 if(payment&&clause("PAGO_TEXTO",payment.statement)&&payment.mode==="SINGLE"&&advance?.choice==="NO"&&clause("ANTICIPOS_TEXTO","Abonos a cuenta por operaciones preparatorias: No")&&comps.every(c=>c.mode==="FIXED")){
  add("PAGO","COMPROBADO_TECNICAMENTE","Pago único validado: no es una orden de pago; se simula la base sin IVA tras prestación completa, conformidad y factura. El IVA se determina aparte según el régimen acreditado.",[
   {prestacionCompleta:false,conformidad:false,importeLiquidoSimuladoCentimos:0},{prestacionCompleta:true,conformidad:true,facturaConforme:true,importeReferenciaSimuladoCentimos:awardNet,plazoLegalPago:"30 días desde aprobación de conformidad, art. 198.4"}]);
 }else{
  const examples=comps.filter(c=>c.mode==="UNIT"&&/^Abono por (?:horas|unidades) realmente ejecutadas tras conformidad del parte, sin mínimo garantizado\.?$/iu.test(c.paymentCondition)&&contains(pcap,c.paymentCondition)).map(c=>{
    const row=a.rows.find(r=>r.prestacion===c.label)!;return {prestacion:c.label,unidadesConformes:1,unidadesNoConformes:1,tarifaAdjudicadaSimuladaCentimos:row.importeOfertadoSinIvaCentimos,importeSimuladoCentimos:row.importeOfertadoSinIvaCentimos};
  });
  add("PAGO","REQUIERE_REVISION","Pago "+(paymentType||"sin modalidad confirmada")+". Verificar reglas de abono por periodo, hitos, unidades efectivas y anticipos. No se divide un precio fijo por meses si no lo establece el pliego ni se abonan unidades estimadas no ejecutadas.",examples);
 }
 return {version:"SERVICE_ASA_OPERATIVITY_V1",caseId:record.caseId,sourceSha256,validatedEvidenceSha256:sha(Buffer.from(JSON.stringify(stable(Object.fromEntries(Object.keys(record.fields).map(k=>[k,evidence(k)])))),"utf8")),documents:hashes,syntheticOnly:true,administrativeDecision:false,humanValidationRequired:true,productionReady:false,
  note:"Prueba técnica determinista con datos ficticios. No acredita ofertas, ejecución, recepción, penalidades ni pagos reales. Ningún resultado habilita publicación. Las fórmulas particulares no reconocidas se conservan y requieren revisión.",
  legal:[lcsp+"#a147",lcsp+"#a149",rglcap,lcsp+"#a192",lcsp+"#a193",lcsp+"#a194",lcsp+"#a198",lcsp+"#a210",lcsp+"#a311",lcsp+"#a201",lcsp+"#a211",lcsp+"#a212"],
  checks,summary:{verified:checks.filter(c=>c.status==="COMPROBADO_TECNICAMENTE").length,review:checks.filter(c=>c.status==="REQUIERE_REVISION").length,discrepancies:checks.filter(c=>c.status==="DISCREPANCIA").length,notApplicable:checks.filter(c=>c.status==="NO_APLICABLE").length}};
}
