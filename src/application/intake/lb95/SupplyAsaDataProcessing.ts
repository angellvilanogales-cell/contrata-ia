import { assertSpecialActivityTableCoverage, evaluateSpecialCategoryDataRegime } from "../lb119/SpecialCategoryDataRegime";
import type { UniversalEvidenceRecord } from "../lb52/UniversalEvidenceWorkspace";
import { evaluateDataProtectionSecurity, type DataProtectionSecurityInput } from "../lb119/DataProtectionSecurityEngine";
import { assertSupplyGuidedDataFacts } from "../lb119/SupplyGuidedDataFacts";
import { odtContentXmlToText } from "../lb35/JuntaSupplyAsaAnexoIResidualAudit";
import { isYes, isNotApplicable } from "./SupplyAsaConditionalFields";

type Row=Readonly<Record<string,unknown>>;
type Triple=readonly [string,string,string];
export const SUPPLY_ASA_DATA_FIELDS=[
 ["dataController","Responsable del tratamiento: identidad y enlace a la actividad publicada (RAT)","TEXT"],
 ["dataChain","Relación con el responsable: DIRECTO o SUBENCARGO","TEXT"],
 ["dataChainDetail","Si subencargo: identidad del encargado inicial, acto jurídico y autorización del responsable","TEXT"],
 ["dataNature","Naturaleza y objeto concretos del tratamiento","TEXT"],
 ["dataDuration","Duración del tratamiento, incluyendo devolución/supresión","TEXT"],
 ["dataCategories","Tabla: actividad | personas interesadas | datos personales (una fila por línea, conforme a D19)","TEXT"],
 ["dataOperations","Operaciones concretas ya validadas en D19","TEXT"],
 ["dataOtherOperations","Descripción de otras operaciones (si se selecciona Otros)","TEXT"],
 ["dataRisk","Análisis de riesgos: nivel, consideraciones y referencia del análisis","TEXT"],
 ["dataEipd","Evaluación de impacto: procedencia, motivación y referencia/resultado si procede","TEXT"],
 ["dataDpo","Interlocución con el delegado de protección de datos","TEXT"],
 ["dataAutomation","Modo de tratamiento: AUTOMATIZADO, MIXTO, NO_AUTOMATIZADO","TEXT"],
 ["dataNonAutomatedRisk","Nivel de riesgo del tratamiento no automatizado: BAJO, MEDIO, ALTO","TEXT"]
] as const;
export const SUPPLY_DATA_OPERATIONS:Readonly<Record<number,string>>={
 39:"Recogida (captura de datos)",20:"Registro (grabación)",21:"Estructuración",22:"Modificación",23:"Conservación (almacenamiento)",24:"Extracción (retrieval)",25:"Consulta",26:"Cesión",27:"Difusión",28:"Interconexión (cruce)",29:"Cotejo",30:"Limitación",31:"Supresión",32:"Destrucción (de copias temporales)",33:"Conservación (en sus sistemas de información)",34:"Duplicado",35:"Copia (copias temporales)",36:"Copia de seguridad",37:"Recuperación",38:"Otros (especificar)"
};
const str=(v:unknown)=>typeof v==="string"?v.trim():"";
const norm=(s:string)=>s.normalize("NFD").replace(/\p{M}/gu,"").toLowerCase().replace(/\s+/gu," ").trim().replace(/[.;]+$/u,"");
const concrete=(v:unknown)=>!!str(v)&&str(v).length<=3500&&!isNotApplicable(v)&&!/_{2,}|\bpendiente\b|\bpor (?:determinar|definir|concretar|cumplimentar)\b|^no se dispone de|^sin datos\b/iu.test(str(v));
const get=(r:UniversalEvidenceRecord,key:string)=>{const f=r.fields[key];return f?.status==="HUMAN_VALIDATED"&&f.humanValidated?f.value:undefined;};
function exact(s:string,t:string){return norm(s)===norm(t);}
const opAliases:Record<number,string[]>={39:["Recogida","Captura de datos"],20:["Registro","Grabación"],23:["Conservación","Almacenamiento"],24:["Extracción"],28:["Interconexión","Cruce"],32:["Destrucción","Destrucción de copias temporales"],33:["Conservación en sus sistemas de información","Conservación (en sus sistemas de inf.)"],35:["Copia","Copias temporales"],38:["Otros"]};
export function suggestSupplyDataOperationIds(text:unknown):number[]{
 const s=str(text);if(!s)return [];
 const items=s.split(/[,;\n]+/u).map(x=>norm(x)).filter(Boolean);
 const resolved=items.map(x=>/^(?:38|otros(?: \(especificar\))?)\s*:/iu.test(x)?"38":Object.entries(SUPPLY_DATA_OPERATIONS).find(([id,label])=>x===id||exact(x,label)||(opAliases[Number(id)]??[]).some(a=>exact(x,a)))?.[0]);
 return resolved.every(Boolean)?[...new Set(resolved.map(Number))].sort((a,b)=>a-b):[];
}
export function parseSupplyDataOperations(row:Row):number[]{
 const s=str(row.dataOperations);const parts=s.split(/[,;\n]+/u).map(x=>x.trim()).filter(Boolean);
 const result=suggestSupplyDataOperationIds(s);
 if(!parts.length||result.length!==parts.length)throw Error("Anexo I §15.C: seleccione expresamente las operaciones de tratamiento, sin duplicados ni valores ajenos al formulario.");
 if(result.includes(38)&&!concrete(row.dataOtherOperations))throw Error("Anexo I §15.C: describa las otras operaciones seleccionadas.");
 if(!result.includes(38)&&str(row.dataOtherOperations)&&!isNotApplicable(row.dataOtherOperations))throw Error("Anexo I §15.C: se han descrito otras operaciones sin seleccionar la correspondiente casilla.");
 return result;
}
export function parseSupplyDataCategories(row:Row):readonly Triple[]{
 const lines=str(row.dataCategories).split(/\r?\n/u).map(s=>s.trim()).filter(Boolean);
 if(!lines.length||lines.length>30)throw Error("Anexo I §15.B: indique entre 1 y 30 filas de actividad, interesados y datos.");
 return lines.map((line,i)=>{
  const cells=line.split("|").map(s=>s.trim());
  if(cells.length!==3||cells.some(x=>!concrete(x)||x.length>1000||/^(?:Nombre de categor[ií]a|Categor[ií]as de personas interesadas de categor[ií]a|\(Idem\))/iu.test(x)))throw Error("Anexo I §15.B: fila "+(i+1)+": indique actividad | personas interesadas | datos personales, con valores concretos.");
  return [cells[0]!,cells[1]!,cells[2]!] as const;
 });
}
function dataFacts(record:UniversalEvidenceRecord):DataProtectionSecurityInput{
 const f=get(record,"supply.guidedDataFacts");
 if(!f||typeof f!=="object")throw Error("Anexo I §15: falta evidencia estructurada validada en D19; revise el escenario de protección de datos.");
 assertSupplyGuidedDataFacts(f);
 const i=f;
 const evaluated=evaluateDataProtectionSecurity(i);
 const pairs=[["dataProtection.processingScenario",evaluated.processingScenario],["dataProtection.personalDataRegime",evaluated.personalDataRegime],["dataProtection.processorAgreementRegime",evaluated.processorAgreementRegime],["dataProtection.serverLocationAndSubprocessingRegime",evaluated.serverLocationAndSubprocessingRegime],["dataProtection.internationalTransferRegime",evaluated.internationalTransferRegime],["security.ensRegime",evaluated.ensRegime],["security.informationSecurityRegime",evaluated.informationSecurityRegime],["security.incidentContinuityRegime",evaluated.incidentContinuityRegime]] as const;
 for(const [key,value] of pairs){const prior=get(record,key);if(prior!==value)throw Error("Anexo I §15: evidencia D19 contradictoria o desactualizada ("+key+"). Revalide D19.");}
 return i;
}
const aggregate=(rows:readonly Triple[],column:1|2)=>[...new Set(rows.map(r=>str(r[column])))].join("; ");
function sameCategories(rows:readonly Triple[],col:1|2,prior:string){
 const tokens=(s:string)=>[...new Set(s.split(/[,;\n]+/u).map(norm).filter(Boolean))].sort().join("|");
 return exact(aggregate(rows,col),prior)||tokens(aggregate(rows,col))===tokens(prior);
}
export function supplySpecialRiskValues(f: NonNullable<DataProtectionSecurityInput["specialDataFacts"]>){
 return {dataRisk:(f.highRisk||f.residualHighRisk?"Riesgo alto. ":"No se declara alto riesgo. ")+f.riskEvidence,dataEipd:({REQUIRED_COMPLETED:"EIPD realizada según declaración del responsable. ",REQUIRED_BEFORE_PROCESSING:"EIPD obligatoria antes del tratamiento. ",NOT_REQUIRED:"No requerida según análisis documentado. "} as const)[f.eipdStatus]+f.eipdEvidence,dataDpo:f.dpoEvidence};
}
export function supplyDataProcessingIssues(record:UniversalEvidenceRecord,row:Row):string|undefined{
 try{
  if(!isYes(row.personalDataTreatment)){
   const scenario=get(record,"dataProtection.processingScenario");
   if(typeof scenario==="string"&&/^Tratamiento por cuenta de la Administración/iu.test(scenario))throw Error("Anexo I §15: la exclusión del encargo contradice el escenario validado en D19.");
   const current=get(record,"supply.guidedDataFacts");
   if(current&&typeof current==="object"&&(current as DataProtectionSecurityInput).dataScenario==="PROCESSOR")throw Error("Anexo I §15: no se puede descartar un encargo declarado en D19.");
   return;
  }
  const i=dataFacts(record);
  if(!isYes(row.specialSecurityMeasures))throw Error("Anexo I §15: el encargo de tratamiento exige declarar medidas especiales de seguridad en el apartado 9.");
  if(!isYes(row.subcontractServers))throw Error("Anexo I §9: debe exigirse que el contratista declare si prevé subcontratar servidores o servicios asociados (art. 122.2.e LCSP), incluso cuando no se prevea subencargo.");
  if(i.dataScenario!=="PROCESSOR"||!i.processorAgreementIncluded)throw Error("Anexo I §15: la selección Sí contradice el escenario validado en D19.");
  for(const key of ["dataController","dataNature","dataDuration","dataRisk","dataEipd","dataDpo"] as const)if(!concrete(row[key]))throw Error("Anexo I §15: "+SUPPLY_ASA_DATA_FIELDS.find(f=>f[0]===key)![1]+": falta dato concreto y validado.");
  const rat=/https?:\/\/[^\s)\]]+/iu.exec(str(row.dataController));
  if(!rat||!/[\p{L}]{3,}/u.test(str(row.dataController).replace(rat[0],"")))throw Error("Anexo I §15.A: incluya identidad del responsable y enlace a la actividad publicada (RAT).");
  try{const u=new URL(rat[0]);if(!u.hostname.includes("."))throw Error("RAT");}catch{throw Error("Anexo I §15.A: revise que el enlace del RAT sea una URL completa.");}
  if(!["DIRECTO","SUBENCARGO"].includes(str(row.dataChain)))throw Error("Anexo I §15.A: declare si se contrata por el responsable o por un encargado previo.");
  if(row.dataChain==="SUBENCARGO"&&!concrete(row.dataChainDetail))throw Error("Anexo I §15.A: concrete el encargado previo, acto de encargo y autorización.");
  if(row.dataChain==="DIRECTO"&&str(row.dataChainDetail)&&!isNotApplicable(row.dataChainDetail))throw Error("Anexo I §15.A: contratación directa incompatible con un encargo previo.");
  const categories=parseSupplyDataCategories(row);
  if(i.specialDataFacts)assertSpecialActivityTableCoverage(i.specialDataFacts,categories);
  if(!sameCategories(categories,1,i.dataSubjectCategories)||!sameCategories(categories,2,i.personalDataCategories))throw Error("Anexo I §15.B: las categorías de personas y datos deben coincidir con D19; revise allí cualquier ampliación.");
  const ops=parseSupplyDataOperations(row);const prior=suggestSupplyDataOperationIds(i.processingOperations);
  if(prior.join(",")!==ops.join(","))throw Error("Anexo I §15.C: seleccione en D19 los mismos códigos o rótulos oficiales de operaciones, separados por comas; el Anexo no puede ampliar ni reducir el encargo.");
  if(ops.includes(38)&&!i.processingOperations.split(/[,;\n]+/u).some(x=>/^(?:38|otros(?: \(especificar\))?)\s*:/iu.test(x.trim())&&exact(x.slice(x.indexOf(":")+1),str(row.dataOtherOperations))))throw Error("Anexo I §15.C: las otras operaciones requieren validación previa.");
  if(!["AUTOMATIZADO","MIXTO","NO_AUTOMATIZADO"].includes(str(row.dataAutomation)))throw Error("Anexo I §15.E: determine el modo del tratamiento.");
  if(row.dataAutomation!=="AUTOMATIZADO"&&!["BAJO","MEDIO","ALTO"].includes(str(row.dataNonAutomatedRisk)))throw Error("Anexo I §15.E: declare el nivel de riesgo no automatizado.");
  if(row.dataAutomation==="AUTOMATIZADO"&&str(row.dataNonAutomatedRisk)&&!isNotApplicable(row.dataNonAutomatedRisk))throw Error("Anexo I §15.E: no procede el riesgo no automatizado para un tratamiento exclusivamente automatizado.");
  if(/\briesgo (?:residual )?alto\b/iu.test(str(row.dataRisk))&&/^(?:no|no procede|no aplica)\b/iu.test(str(row.dataEipd)))throw Error("Anexo I §15.E: el alto riesgo declarado exige una evaluación de impacto antes del tratamiento (art. 35 RGPD).");
  if(i.specialCategoryOrCriminalData&&i.specialDataFacts){const expected=supplySpecialRiskValues(i.specialDataFacts);for(const [k,v] of Object.entries(expected))if(!exact(str(row[k]),v))throw Error("Anexo I §15.E: el análisis de riesgos, EIPD y DPD deben trasladarse desde D19 sin modificaciones ("+k+").");}
  if(i.specialCategoryOrCriminalData&&i.specialDataFacts?.eipdStatus!=="NOT_REQUIRED"&&/^(?:no|no procede|no aplica)\b/iu.test(str(row.dataEipd)))throw Error("Anexo I §15.E: la exclusión de EIPD contradice D19.");
  if(i.specialCategoryOrCriminalData&&i.specialDataFacts?.eipdStatus==="NOT_REQUIRED"&&/^(?:sí|si|procede|obligatoria)\b/iu.test(str(row.dataEipd)))throw Error("Anexo I §15.E: la exigencia de EIPD contradice D19; revalide D19.");
  if(i.specialCategoryOrCriminalData&&/^(?:no|no procede|no aplica)\.?$/iu.test(str(row.dataEipd)))throw Error("Anexo I §15.E: motive expresamente la procedencia de la EIPD al tratar categorías especiales o datos penales.");
  if(i.internationalTransfers&&/^(?:sí|si|permitidas)\.?$/iu.test(i.internationalTransferRegime))throw Error("Anexo I §15.A: identifique base y garantías del capítulo V RGPD.");
  if(!i.ensApplicable&&str(row.ensCategory)!=="NO_PROCEDE"||i.ensApplicable&&str(row.ensCategory)!==i.ensCategory)throw Error("Anexo I §15.E: la categoría ENS contradice D19.");
 }catch(e){return (e as Error).message;}
}
export function supplyDataProcessingClauses(record:UniversalEvidenceRecord,row:Row):string[]{
 if(!isYes(row.personalDataTreatment))return [];
 const issue=supplyDataProcessingIssues(record,row);if(issue)throw Error(issue);
 const i=dataFacts(record);
 const special=i.specialCategoryOrCriminalData?evaluateSpecialCategoryDataRegime(i.specialDataFacts,i.internationalTransfers):undefined;
 return [
 "Finalidad: "+i.processingPurpose+". Naturaleza y objeto: "+str(row.dataNature)+". Duración: "+str(row.dataDuration)+".",
 "Responsable: "+str(row.dataController)+". "+(row.dataChain==="SUBENCARGO"?"Encargo previo y autorización: "+str(row.dataChainDetail):"Contratación directa por el responsable")+".",
 "Operaciones: "+parseSupplyDataOperations(row).map(o=>SUPPLY_DATA_OPERATIONS[o]).join(", ")+(str(row.dataOtherOperations)&&parseSupplyDataOperations(row).includes(38)?": "+str(row.dataOtherOperations):"")+".",
 "Personas interesadas: "+i.dataSubjectCategories+". Datos: "+i.personalDataCategories+". "+(special?special.legalText:"No se declaran categorías especiales ni datos penales."),
 "Servidores: "+(i.serversOrAssociatedServices?i.serverLocationRegime:"No se prevén servidores ni servicios asociados sujetos a declaración de ubicación")+". Subencargados: "+(i.subprocessorsForeseen?i.subprocessorRegime:"No se prevén; cualquier incorporación requiere autorización y actualización")+". Transferencias internacionales: "+(i.internationalTransfers?i.internationalTransferRegime+(special?". "+special.transferText:""):"No previstas; no podrán efectuarse sin instrucciones y garantías legales")+".",
 "Fin del encargo: "+i.returnOrDeletionRegime+".",
 "Seguridad: "+i.securityMeasuresRegime+". Confidencialidad: "+i.confidentialityRegime+". Incidentes y continuidad: "+i.incidentAndContinuityRegime+". Interlocución de seguridad: "+i.securityContactRegime+". DPD: "+str(row.dataDpo)+"."+(special?" "+special.securityText:""),
 "Riesgos: "+str(row.dataRisk)+". EIPD: "+str(row.dataEipd)+". "+(special?special.riskText+" ":"")+(i.ensApplicable?"ENS "+i.ensCategory+". Evidencia: "+i.ensConformityEvidence+".":"No se activa la conformidad ENS conforme al análisis validado en D19.")
 ].map(text=>text.replace(/\.{2,}(?=\s|$)/gu,"."));
}
const escape=(s:string)=>s.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
const body=(s:string)=>odtContentXmlToText(s).replace(/\s+/gu," ").trim();
export function completeSupplyDataProcessing(annexXml:string,record:UniversalEvidenceRecord,row:Row):string{
 if(!isYes(row.personalDataTreatment))return annexXml;
 const clauses=supplyDataProcessingClauses(record,row);
 const replace=(anchor:RegExp,content:string)=>{
  let count=0;
  annexXml=annexXml.replace(/<text:p(?=[\s>])[^>]*(?<!\/)>[\s\S]*?<\/text:p>/gu,p=>{
   if(!anchor.test(body(p)))return p;count++;
   return p.slice(0,p.indexOf(">")+1)+escape(content)+"</text:p>";
  });
  if(count!==1)throw Error("Anexo I §15: anclaje oficial ausente o duplicado: "+anchor.source);
 };
 replace(/^El tratamiento consistirá en:/iu,"El tratamiento consistirá en: "+clauses[2]+" "+clauses[3]);
 replace(/^Especificar de acuerdo con el artículo 28.3/iu,"Naturaleza, finalidad, objeto y duración del tratamiento (art. 28.3 RGPD): "+clauses[0]);
 replace(/^Estas operaciones de tratamiento/iu,"Estas operaciones forman parte del tratamiento declarado por el responsable. "+clauses[1]);
 replace(/^\[Cuando aplique añadir\]/iu,"Instrucciones documentadas y obligaciones del encargo conforme al artículo 28 RGPD y a la disposición adicional 25.ª de la LCSP.");
 replace(/^y han sido encomendadas a su vez/iu,clauses[4]+" El encargado tratará los datos exclusivamente por instrucciones documentadas del responsable, asistirá a este en el ejercicio de derechos, incidentes, evaluaciones y auditorías; comunicará cualquier instrucción contraria al RGPD. La subcontratación del tratamiento requiere autorización conforme al artículo 28.2 RGPD y obligaciones equivalentes. Las declaraciones de ubicación, cambios y subcontratación de servidores o servicios asociados se exigirán en los términos del artículo 122.2 LCSP.");
 replace(/^El tratamiento de los Datos Personales comprenderá:/iu,"El tratamiento de los Datos Personales comprenderá las operaciones seleccionadas en el formulario siguiente. "+clauses[2]);
 replace(/^Una vez finalice el encargo,/iu,"Una vez finalice el encargo, la persona adjudicataria debe atender las instrucciones sobre devolución o supresión, de acuerdo con el régimen validado: "+clauses[5]+" Cuando proceda la entrega a nuevo encargado o destrucción expresamente indicada, se estará al requerimiento escrito del órgano de contratación en los términos b) o c) siguientes. Se aplicarán asimismo las reglas siguientes del modelo:");
 replace(/^Los datos deben protegerse empleando/iu,"Los datos deberán protegerse mediante medidas técnicas y organizativas acordes con los artículos 24, 28 y 32 RGPD. "+clauses[6]+" "+clauses[7]+" Se aplicarán además las medidas siguientes en cuanto procedan:");
 const i=dataFacts(record);
 if(!i.ensApplicable){
  replace(/^Las aplicables de conformidad con el Real Decreto 311\/2022/iu,"No se activa la exigencia de conformidad ENS para este expediente según la evaluación validada en D19. Se mantienen las medidas adecuadas al riesgo del RGPD y se revisará la decisión si cambia el alcance del tratamiento.");
  replace(/^Si se utilizan sistemas de información de la persona contratista,/iu,"No procede fijar categoría ENS de sistemas de la contratista para el escenario validado.");
  replace(/^En los casos en los que el objeto del contrato contemple el desarrollo o mantenimiento/iu,"Si cambia el objeto a desarrollo o mantenimiento de sistemas de información sujetos a ENS, se revisarán estos requisitos y el PPT antes del tratamiento.");
 }else{
  replace(/^Las aplicables de conformidad con el Real Decreto 311\/2022/iu,"Medidas aplicables conforme al Real Decreto 311/2022, de 3 de mayo (ENS). Categoría validada: "+({BASIC:"BÁSICA",MEDIUM:"MEDIA",HIGH:"ALTA"} as const)[i.ensCategory as "BASIC"|"MEDIUM"|"HIGH"]+". Acreditación exigida: "+i.ensConformityEvidence+".");
 }
 replace(/^Las previstas en los artículos 105 a 114/iu,row.dataAutomation==="AUTOMATIZADO"?"Medidas para tratamientos no automatizados: no proceden por tratarse exclusivamente de operaciones automatizadas.":"Medidas para tratamientos no automatizados: riesgo "+str(row.dataNonAutomatedRisk).toLowerCase()+". Se aplicarán las medidas justificadas conforme al RGPD y, únicamente en lo compatible con este, las previsiones de los artículos 105 a 114 del Real Decreto 1720/2007.");
 return annexXml;
}
