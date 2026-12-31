import { EQUAL_PAY_INPUT_HELP, parseEqualPayPenalty } from "../lb105/EqualPayLegalOverlay";
import type { UniversalEvidenceRecord } from "../lb52/UniversalEvidenceWorkspace";
import type { AnnexFieldDescriptor, AnnexValidatedAnswer, AnnexRenderChange } from "./ServiceAsaAnnexShared";

type Fields=UniversalEvidenceRecord["fields"];
type Answers=Readonly<Record<string,AnnexValidatedAnswer>>;
const NO={value:"NO",label:"No"};
const YES={value:"YES",label:"Sí, concretar",detailRequired:true};
const legal=(article:string)=>`LCSP, ${article}: https://www.boe.es/buscar/act.php?id=BOE-A-2017-12902`;
export const SERVICE_ASA_ANNEX_EXECUTION_FIELDS:readonly AnnexFieldDescriptor[]=[
 {key:"subSecurity",block:"lb119",nonProcessorOnly:true,title:"§9 · Medidas especiales de seguridad",prompt:"¿La ejecución está sujeta a medidas especiales de seguridad por disposición legal o reglamentaria?",
  help:"No confunda una reserva de participación con un contrato reservado o clasificado. Si existe tratamiento por cuenta de la Administración, el modelo obliga a consignar Sí.",
  legal:legal("arts. 122.2, 211.1.f y 215.2.d"), options:[NO,{...YES,suggestion:"Identifique el supuesto legal, las medidas y el trámite de autorización expresa."}],detailPrompt:"Disposición o supuesto aplicable y medidas especiales."},
 {key:"subInfringement",block:"lb114",title:"§9 · Infracciones de subcontratación",prompt:"¿Qué consecuencia se establece para las infracciones tipificadas en el artículo 215.3?",
  help:"Debe ser proporcional. La penalidad se calcula sobre el importe del subcontrato (máximo 50 %); la resolución exige incumplimiento de la obligación principal en los términos del art. 211.1.f.",
  legal:legal("arts. 215.3 y 211.1.f"),options:[{value:"NO",label:"No añadir penalidad o causa específica"},{value:"PENALTY",label:"Penalidad",detailRequired:true},{value:"RESOLUTION",label:"Resolución cuando afecte a la obligación principal",detailRequired:true},{value:"BOTH",label:"Prever ambas consecuencias según el supuesto",detailRequired:true}],detailPrompt:"Si hay penalidad, empiece por el porcentaje (ej.: 10 %). Describa supuestos, graduación y motivación; para resolución, identifique la obligación principal y cuándo se incumpliría."},
 {key:"subDirectPay",block:"lb114",title:"§9 · Pago directo a subcontratistas",prompt:"¿Se prevén pagos directos a subcontratistas?",
  help:"Es una opción del pliego, distinta del control de pagos y del abono normal al contratista. El pago es por cuenta del contratista principal.",
  legal:legal("disposición adicional 51.ª y arts. 216–217"),options:[NO,YES],detailPrompt:"Tres líneas: 1) régimen de abono, 2) periodicidad, 3) registro de presentación de facturas."},
 {key:"subPaymentCheck",block:"lb114",title:"§9 · Comprobación de pagos a terceros",prompt:"¿Prevé el pliego que el órgano compruebe el pago a subcontratistas y suministradores?",
  help:"En este perfil, la regla obligatoria del artículo 217.2 por importe no se activa. Puede preverse control conforme al 217.1; no equivale a pago directo. Distinguir la comprobación de una penalidad documental.",
  legal:legal("art. 217.1–2"),options:[{value:"NO",label:"No programarla, sin excluir la facultad legal"},{value:"CHECK",label:"Sí, comprobación sin penalidad documental específica",detailRequired:true},{value:"PENALTY",label:"Sí, comprobación con penalidad documental",detailRequired:true}],detailPrompt:"Documentación, forma y momento del control; si hay penalidad: hecho, importe o fórmula proporcional y límites."},
 {key:"protectedExecution",block:"lb114",title:"§9 · Ejecución en empleo protegido",prompt:"¿Existe porcentaje mínimo de ejecución en el marco de programas de empleo protegido?",
  help:"No es una reserva de participación. Solo confirme si existe soporte aplicable y se ha delimitado qué parte se reserva y cómo se controla.",
  legal:legal("disposición adicional 4.ª"),options:[NO,YES],detailPrompt:"Dos líneas: 1) porcentaje reservado (> 0 y hasta 100), 2) instrumento de respaldo, ámbito de la prestación, acreditación y control."},
 {key:"delayPenalties",block:"lb117",title:"§10 · Penalidades distintas por demora",prompt:"¿Se establecen penalidades por demora distintas del régimen legal general?",
  help:"Propuesta de partida: régimen legal, salvo que las características del contrato hagan necesario otro y se motive en el expediente; no excluye las consecuencias legales.",
  legal:legal("arts. 193.3–5 y 194"),options:[{value:"NO",label:"No, régimen general",suggestion:"Se aplica el régimen general del art. 193 LCSP."},YES],detailPrompt:"Identifique plazos totales o parciales aplicables, incumplimiento, cuantía o fórmula, graduación y motivo de apartarse del régimen legal."},
 {key:"defectPenalties",block:"lb117",title:"§10 · Cumplimiento defectuoso",prompt:"¿Se tipifican penalidades por cumplimiento defectuoso?",
  help:"Cada penalidad debe ser proporcionada, no superar el 10 % del precio del contrato sin IVA ni, en conjunto, el 50 %. No tipifique con fórmulas genéricas.",
  legal:legal("arts. 192.1, 194 y 311"),options:[NO,YES],detailPrompt:"Tres líneas para leves, graves y muy graves. En cada una: supuesto objetivo, umbral y cuantía o fórmula, o «No se tipifican» si no se prevé esa categoría."},
 {key:"partialPenalties",block:"lb117",title:"§10 · Incumplimiento parcial",prompt:"¿Se establecen penalidades específicas por incumplimiento parcial imputable a la contratista?",
  help:"Identifique prestaciones separables y su acreditación. No confunda incumplimiento parcial con demora. La ausencia de penalidad específica no elimina los remedios legales.",
  legal:legal("arts. 192.2 y 194"),options:[NO,YES],detailPrompt:"Prestación, hecho imputable, criterio de acreditación y cuantía o fórmula proporcionada."},
 {key:"socialPenalties",block:"lb113",title:"§10 · Incumplimientos ambientales, sociales o laborales",prompt:"¿Se establecen otras penalidades específicas por incumplimiento de obligaciones ambientales, sociales o laborales, además de las obligatorias por igualdad y transparencia retributiva?",
  help:"Distinga las obligaciones generales del art. 201 de las condiciones especiales de ejecución ya reguladas en el §8. Evite duplicar la misma penalidad por el mismo hecho; no excluya consecuencias legales preceptivas.",
  legal:legal("arts. 192, 194, 201 y 202.3"),options:[NO,YES],detailPrompt:"Obligación aplicable, hecho tipificado, documentación para acreditarlo y cuantía o fórmula y límites, sin duplicar §8."},
 {key:"equalPayPenalties",block:"lb113",title:"§10 · Igualdad y transparencia retributiva",prompt:"¿Qué cuantías y graduación proporcional se fijan para las penalidades obligatorias por infracción de las obligaciones aplicables de igualdad y transparencia retributiva?",help:EQUAL_PAY_INPUT_HELP,legal:"RDL 39/2026, DF 2.ª, arts. 192.1, 194 y 201 LCSP · https://www.boe.es/buscar/doc.php?id=BOE-A-2026-24121",options:[{value:"DEFINED",label:"Fijar y motivar la penalidad obligatoria",detailRequired:true}],detailPrompt:EQUAL_PAY_INPUT_HELP},
 {key:"advancePayments",block:"lb117",title:"§11 · Abonos a cuenta preparatorios",prompt:"¿Se admiten abonos a cuenta por operaciones preparatorias?",
  help:"No confunda con pagos parciales por trabajos ya conformados. Los abonos a cuenta para operaciones preparatorias se aseguran mediante garantía.",
  legal:legal("art. 198.3"),options:[NO,YES],detailPrompt:"Cuatro líneas: 1) operaciones admitidas, 2) programa aplicable o motivo de no exigirlo, 3) criterios y forma de valoración, 4) amortización."},
 {key:"workPlan",block:"lb117",title:"§12 · Programa de trabajo",prompt:"¿Se exige un programa de trabajo?",
  help:"Diferencie el programa que presenta y valida la unidad responsable de la programación ordinaria de tareas recogida en el PPT.",
  legal:legal("arts. 122.2, 124 y 311.1; cláusula 12 del modelo"),options:[NO,YES],detailPrompt:"Plazo de presentación, contenido, aprobación y actualización."},
 {key:"confidentialInformation",block:"lb117",title:"§12 · Información confidencial",prompt:"¿Se identifica información a la que se atribuye expresamente carácter confidencial en el PCAP?",
  help:"La ausencia de una categoría específica no elimina el deber legal sobre la información que por su naturaleza deba tratarse como confidencial; no declare confidencial todo el expediente.",
  legal:legal("art. 133.2"),options:[{value:"NO",label:"No se identifica categoría adicional"},YES],detailPrompt:"Categorías de información delimitadas, forma de acceso y razón; no incluya la información protegida en sí."},
 {key:"confidentialTerm",block:"lb117",title:"§12 · Vigencia de la confidencialidad",prompt:"¿Se mantiene el plazo legal de confidencialidad o se establece uno superior?",
  help:"Propuesta de partida: cinco años desde el conocimiento de la información. Cualquier plazo superior debe quedar definido y limitado en el tiempo.",
  legal:legal("art. 133.2"),options:[{value:"STATUTORY",label:"Cinco años (régimen general)",suggestion:"Cinco años desde el conocimiento de la información conforme al art. 133.2 LCSP."},{value:"LONGER",label:"Plazo superior y determinado",detailRequired:true}],detailPrompt:"Número entero de años (mayor que 5). El cómputo se inicia al conocer la información."},
 {key:"insurance",block:"lb117",title:"§12 · Seguro",prompt:"¿Se exige un seguro específico para la ejecución?",
  help:"No se añade como solvencia por defecto. Debe relacionarse con los riesgos del objeto y ser proporcionado; no elimina la responsabilidad de la contratista ni los seguros obligatorios por ley.",
  legal:legal("arts. 122.2, 196 y 311.2"),options:[NO,YES],detailPrompt:"Riesgos cubiertos, importe o límites, franquicia si procede, vigencia y acreditación."},
 {key:"assignmentGround",block:"lb114",title:"§12 · Cesión y motivación",prompt:"¿Se mantienen las cláusulas de cesión validadas en Subcontratación y cesión?",
  help:"No se vuelve a preguntar si se admite la cesión. Si la decisión validada la excluye, hay que motivar el hecho concreto que lo justifica.",
  legal:legal("art. 214"),options:[{value:"KEEP",label:"Reutilizar decisión validada"},{value:"MOTIVATE",label:"Concretar el motivo de la exclusión validada",detailRequired:true}],detailPrompt:"Cualidades determinantes de la adjudicación o efecto restrictivo real, y relación con el objeto. No escriba una prohibición genérica."},
 {key:"ipRights",block:"lb117",title:"§12 · Propiedad intelectual o industrial",prompt:"¿El servicio desarrolla y entrega productos protegibles? Si es así, ¿se excluye expresamente la cesión?",
  help:"Si el objeto consiste en desarrollar y poner a disposición un producto protegido, la cesión es la regla salvo previsión distinta; incluso si se excluye, puede autorizarse el uso por entidades del sector público.",
  legal:legal("art. 308.1"),options:[{value:"NOT_APPLICABLE",label:"El objeto no comprende el desarrollo y entrega de un producto protegido"},{value:"TRANSFER",label:"Se aplica la cesión, concretar derechos y entregables",detailRequired:true},{value:"EXCLUDE",label:"Se excluye la cesión, concretar derechos de uso",detailRequired:true}],detailPrompt:"Resultados afectados, alcance de cesión o licencia, derechos de terceros y, si procede, condiciones de uso o autorización por otras entidades públicas."},
 {key:"suspensionDamages",block:"lb117",title:"§13 · Suspensión y daños",prompt:"¿Se fijan reglas especiales de abono de daños efectivamente sufridos por suspensión contractual?",
  help:"Si no se fijan reglas especiales se aplica la LCSP, incluidos acta, acreditación y reglas indemnizatorias. La regla de demora de pago superior a cuatro meses no equivale a suspensión automática.",
  legal:legal("arts. 198.5 y 208"),options:[{value:"NO",label:"No, régimen legal general"},YES],detailPrompt:"Supuesto, conceptos, justificación, procedimiento y forma de determinar el daño efectivo."},
];
function validValue(fields:Fields,key:string):unknown{
 const e=fields[key];
 return e?.status==="HUMAN_VALIDATED"&&e.humanValidated&&e.humanValidation?.by&&e.humanValidation.at?e.value:undefined;
}
function validText(fields:Fields,key:string):string{
 const v=validValue(fields,key);return typeof v==="string"?v.trim():"";
}
const line=function(v:string){return v.split(/\r?\n/u).map(s=>s.trim()).filter(Boolean);};
const cap=(v:string,max:number)=>{const a=/^(\d+(?:[.,]\d{1,2})?)\s*%(?:\s*[:;.–-]?\s*)/u.exec(v);
 return a&&Number(a[1]!.replace(",","."))>0&&Number(a[1]!.replace(",","."))<=max?a:null;};
function assignment(fields:Fields){
 const regime=validText(fields,"execution.assignmentRegime"), requirements=validText(fields,"execution.assignmentRequirements");
 const choice=/^Se admite la cesión/iu.test(regime)?"YES":/^No se admite la cesión/iu.test(regime)?"NO":undefined;
 return {regime,requirements,choice};
}
export function validateServiceAsaAnnexExecution(a:Answers,fields:Fields){
 if(a.equalPayPenalties?.choice==="DEFINED")parseEqualPayPenalty(a.equalPayPenalties.detail);
 if(validValue(fields,"service.guidedDataScenario")==="PROCESSOR"&&a.subSecurity?.choice==="NO")
  throw Error("Anexo I §9: un encargo de tratamiento no puede coexistir con la ausencia de medidas especiales del modelo. Revise Datos y seguridad.");
 if(a.subInfringement?.choice==="PENALTY"||a.subInfringement?.choice==="BOTH"){
  const s=a.subInfringement.detail??"",x=cap(s,50);
  if(!x||s.slice(x[0].length).trim().length<15)throw Error("Anexo I §9: indique un porcentaje de penalidad superior a 0 y no superior al 50 % del subcontrato, seguido de una motivación y los supuestos concretos.");
 }
 for(const [key,n] of [["subDirectPay",3],["protectedExecution",2],["defectPenalties",3],["advancePayments",4]] as const){
  const ans=a[key];if(ans?.choice==="YES"&&line(ans.detail??"").length!==n)
   throw Error(`Anexo I: ${SERVICE_ASA_ANNEX_EXECUTION_FIELDS.find(f=>f.key===key)?.title} requiere ${n} líneas distintas con los datos indicados.`);
 }
 if(a.protectedExecution?.choice==="YES"&&!cap(line(a.protectedExecution.detail??"")[0]??"",100))
  throw Error("Anexo I §9: indique en la primera línea un porcentaje reservado entre 0 exclusivo y 100 %, seguido en otra línea de los mecanismos de control.");
 if(a.confidentialTerm?.choice==="LONGER"&&(!/^\d{1,3}$/u.test(a.confidentialTerm.detail??"")||Number(a.confidentialTerm.detail)<=5))
  throw Error("Anexo I §12: el plazo superior de confidencialidad debe indicarse como un número entero de años superior a cinco.");
 const as=assignment(fields);
 if(a.assignmentGround?.choice==="MOTIVATE"&&as.choice==="YES")
  throw Error("Anexo I §12: no puede motivar una exclusión de la cesión si en Subcontratación se ha validado que se admite.");
 if(a.assignmentGround?.choice==="KEEP"&&as.choice==="NO")
  throw Error("Anexo I §12: concrete los motivos por los que se excluye la cesión en Subcontratación.");
}
export function renderServiceAsaAnnexExecution(a:Answers,fields:Fields):AnnexRenderChange[]{
 validateServiceAsaAnnexExecution(a,fields);
 const changes:AnnexRenderChange[]=[];
 const add=(index:number,paragraphs:readonly string[],through?:number)=>changes.push({index,paragraphs,...(through===undefined?{}:{through})});
 const detail=(k:string)=>a[k]?.detail??"";
 const yn=(k:string)=>!a[k]?"Pendiente de confirmar.":a[k]?.choice==="NO"?"No.":"Sí.";
 const labels=(k:string,labels:readonly string[],index:number)=>labels.forEach((s,i)=>add(index+i,[s+": "+(a[k]?.choice==="YES"?line(detail(k))[i]??"Pendiente de concretar.":a[k]?"No procede.":"Pendiente de confirmar.")]));
 const only=(k:string,index:number,title:string)=>add(index,[title+": "+(a[k]?.choice==="YES"?detail(k):a[k]?"No procede.":"Pendiente de confirmar.")]);
 const data=validValue(fields,"service.guidedDataScenario"), proc=data==="PROCESSOR", noAccess=data==="NO_ACCESS"||data==="INCIDENTAL_ACCESS";
 add(862,["Indicación en la oferta sobre subcontratación de servidores o servicios asociados con acceso a datos personales: "+
  (proc?"Sí, deberá declararse si se prevé y, en tal caso, el nombre o perfil empresarial de los subcontratistas, conforme al art. 122.2.e LCSP y al régimen del encargo.":noAccess?"No procede en el escenario de datos validado.":"Pendiente de confirmar en Datos y seguridad.")]);
 add(864,["Medidas especiales de seguridad por disposición legal o reglamentaria: "+(proc||a.subSecurity?.choice==="YES"?"Sí.":a.subSecurity?.choice==="NO"?"No.":"Pendiente de confirmar. En caso de encargo de tratamiento, el modelo exige consignar Sí."),
  ...(proc?["Tratamiento por cuenta de la Administración: se aplican las medidas del régimen validado de protección de datos, con el carácter esencial previsto por el modelo oficial."]:[]),
  ...(a.subSecurity?.choice==="YES"?[detail("subSecurity")]:[])]);
 const sub=a.subInfringement;
 add(868,["Consecuencias por infracción de las condiciones de subcontratación o falta de acreditación de aptitud o urgencia (art. 215.3 LCSP):",
  ...(!sub?["Pendiente de confirmar."]:sub.choice==="NO"?["No se añaden penalidades ni causa específica en este apartado, sin perjuicio de las responsabilidades legales."]:[
   ...(sub.choice==="PENALTY"||sub.choice==="BOTH"?["Penalidad sobre el importe del subcontrato: "+detail("subInfringement")]:[]),
   ...(sub.choice==="RESOLUTION"||sub.choice==="BOTH"?["Resolución únicamente cuando el incumplimiento afecte a la obligación principal en los términos del artículo 211.1.f LCSP."+ (sub.choice==="RESOLUTION"?" "+detail("subInfringement"):"")]:[])])],870);
 add(872,["Pagos directos a subcontratistas: "+yn("subDirectPay"),...(a.subDirectPay?.choice==="YES"?["Los pagos se efectuarán por cuenta de la persona contratista principal en el marco de la disposición adicional 51.ª LCSP."]:[])]);
 labels("subDirectPay",["Régimen de abono","Periodicidad del pago","Registro de presentación de facturas"],873);
 const pay=a.subPaymentCheck;
 const existingPay=validText(fields,"execution.subcontractingPaymentControlRegime");
 add(877,["Comprobación de pagos a subcontratistas y suministradoras: "+(!pay?"Pendiente de confirmar si se ejercerá la facultad del artículo 217.1.":pay.choice==="NO"?"No se programa un control específico, sin perjuicio de la facultad legal del órgano de contratación.":"Sí. "+detail("subPaymentCheck")),
  ...(!pay&&existingPay?[existingPay]:[])]);
 add(878,["Penalidades por no remitir documentación del artículo 217.1 LCSP: "+(!pay?"Pendiente de confirmar.":pay.choice==="PENALTY"?"Se aplicará la penalidad concretada en el régimen de comprobación anterior.":"No se establece penalidad documental específica.")]);
 add(880,["Reserva de un porcentaje mínimo de ejecución en el marco de programas de empleo protegido: "+yn("protectedExecution")]);
 labels("protectedExecution",["Porcentaje reservado","Mecanismos de control y ámbito"],881);
 add(888,["Penalidades por demora distintas del artículo 193.3 LCSP: "+(a.delayPenalties?.choice==="NO"?"No. Se mantiene el régimen legal general.":yn("delayPenalties"))]);
 only("delayPenalties",889,"Régimen específico y motivación");
 add(890,["Penalidades por cumplimiento defectuoso: "+yn("defectPenalties")]);
 add(891,a.defectPenalties?.choice==="YES"?["Tipificación, umbral y cuantía de la penalidad (art. 192.1 LCSP):"]:[]);
 labels("defectPenalties",["Incumplimientos leves","Incumplimientos graves","Incumplimientos muy graves"],892);
 // Range wholly encloses Tabla22 (a duplicate, empty template grid), without removing its next heading.
 add(895,[],905);
 add(906,["Penalidades por incumplimiento parcial imputable a la persona contratista: "+yn("partialPenalties")]);
 only("partialPenalties",907,"Supuestos y penalidades por incumplimiento parcial");
 add(912,["Penalidades por incumplimiento de obligaciones ambientales, sociales o laborales: "+yn("socialPenalties")]);
 only("socialPenalties",913,"Supuestos y penalidades específicas");
 add(940,["Abonos a cuenta por operaciones preparatorias: "+yn("advancePayments"),...(a.advancePayments?.choice==="YES"?["Los abonos quedarán asegurados mediante garantía conforme al artículo 198.3 LCSP."]:[])]);
 labels("advancePayments",["Operaciones preparatorias","Programa de trabajo a efectos del abono","Criterios y forma de valoración","Plan de amortización"],941);
 add(951,["Programa de trabajo: "+yn("workPlan"),...(a.workPlan?.choice==="YES"?[detail("workPlan")]:[])]);
 add(954,["Información a la que se atribuye confidencialidad: "+(!a.confidentialInformation?"Pendiente de confirmar.":a.confidentialInformation.choice==="NO"?"No se delimitan categorías adicionales. Se mantiene la confidencialidad de la información que deba tratarse como tal por su naturaleza conforme al artículo 133.2 LCSP.":detail("confidentialInformation"))]);
 add(955,["Plazo del deber de confidencialidad: "+(!a.confidentialTerm?"Pendiente de confirmar, con un mínimo legal de cinco años desde el conocimiento de la información.":(a.confidentialTerm.choice==="LONGER"?Number(detail("confidentialTerm")):5)+" años desde el conocimiento de la información.")]);
 add(957,["Seguro específico de responsabilidad de la ejecución: "+yn("insurance")]);
 only("insurance",958,"Términos del seguro");
 const as=assignment(fields);
 add(960,["Cesión del contrato: "+(as.choice==="YES"?"Sí, en los términos del artículo 214 LCSP.":as.choice==="NO"?"No.": "Pendiente de confirmar en Subcontratación y cesión."),
  ...(as.regime?[as.regime]:[]),...(as.choice==="YES"&&as.requirements?[as.requirements]:[]),
  ...(as.choice==="NO"?[detail("assignmentGround")||"Pendiente de concretar la causa de la exclusión."]:[])]);
 const ip=a.ipRights;
 add(962,["Exclusión de la cesión de derechos de propiedad intelectual o industrial: "+
  (!ip?"Pendiente de confirmar.":ip.choice==="NOT_APPLICABLE"?"No procede: el objeto no comprende desarrollo y puesta a disposición de productos protegidos.":ip.choice==="TRANSFER"?"No se excluye la cesión.":"Sí, se excluye en los términos especificados."),
  ...(ip?.detail?[ip.detail]:[])]);
 add(967,["Reglas especiales de abono de daños efectivamente sufridos por suspensión o demora de pago en los supuestos previstos legalmente: "+
  (a.suspensionDamages?.choice==="NO"?"No; se aplica el régimen legal de los artículos 198.5 y 208 LCSP.":yn("suspensionDamages"))]);
 only("suspensionDamages",968,"Reglas especiales y acreditación");
 return changes;
}
