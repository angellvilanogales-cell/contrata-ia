export const ART9_CATEGORIES={HEALTH:"Salud",GENETIC:"Genéticos",BIOMETRIC_IDENTIFICATION:"Biométricos para identificación unívoca",RACIAL_ETHNIC:"Origen racial o étnico",POLITICAL:"Opiniones políticas",RELIGIOUS_PHILOSOPHICAL:"Convicciones religiosas o filosóficas",TRADE_UNION:"Afiliación sindical",SEX_LIFE_OR_ORIENTATION:"Vida sexual u orientación sexual"} as const;
export type Art9Category=keyof typeof ART9_CATEGORIES;
export interface SpecialActivityLegalFacts{
 art9Categories:Art9Category[];art10:boolean; necessity:string;
 art6Basis:""|"A"|"B"|"C"|"D"|"E"|"F";art6Justification:string;art6LegalReference:string;
 art9Exception:""|"A"|"B"|"C"|"D"|"E"|"F"|"G"|"H"|"I"|"J";art9Justification:string;art9LegalReference:string;article9IdentificationPurpose:boolean;
 art10LegalReference:string;art10PublicControl:string;
}
/** Distinct processing activity; the same category may occur for multiple genuinely distinct purposes. */
export interface SpecialProcessingActivity extends SpecialActivityLegalFacts{
 purpose:string;dataSubjectCategories:string;personalDataCategories:string;safeguards:string;largeScale:boolean;highRisk:boolean;riskEvidence:string;
}
export interface SpecialDataFacts extends SpecialActivityLegalFacts{
 /** Legacy single activity remains valid. When present, each activity has independently documented legal bases. */
 processingActivities?:SpecialProcessingActivity[];
 safeguards:string;
 largeScale:boolean;highRisk:boolean;riskEvidence:string;
 eipdStatus:"REQUIRED_COMPLETED"|"REQUIRED_BEFORE_PROCESSING"|"NOT_REQUIRED";eipdEvidence:string;dpoEvidence:string;
 residualHighRisk:boolean;priorConsultationEvidence:string;internationalTransferSafeguards:string;
}
const legalStrings=["necessity","art6Basis","art6Justification","art6LegalReference","art9Exception","art9Justification","art9LegalReference","art10LegalReference","art10PublicControl"] as const;
const strings=[...legalStrings,"safeguards","riskEvidence","eipdStatus","eipdEvidence","dpoEvidence","priorConsultationEvidence","internationalTransferSafeguards"] as const;
const booleans=["art10","article9IdentificationPurpose","largeScale","highRisk","residualHighRisk"] as const;
const required=(v:string,label:string)=>{const s=v.trim();if(s.length<8||/^(?:no procede|no aplica|n\/a|ningun[oa]?|sí|no|por determinar|pendiente|sin datos|según normativa vigente|rgpd|lopdgdd)\.?$/iu.test(s)||/_{3,}|\bpendiente\b|\bpor (?:determinar|definir|concretar)\b/iu.test(s))throw Error("Datos especialmente protegidos: concrete "+label+".");return s.replace(/\.+$/u,"");};
function assertShape(input:unknown,fields:readonly string[],flags:readonly string[]):Record<string,unknown>{
 if(!input||typeof input!=="object"||Array.isArray(input))throw Error("Datos especialmente protegidos: distinga categorías del artículo 9 y datos penales del artículo 10 y valide su habilitación, antes de continuar.");
 const x=input as Record<string,unknown>;
 for(const k of fields)if(typeof x[k]!=="string"||String(x[k]).length>12000)throw Error("Datos especialmente protegidos: revise "+k+".");
 for(const k of flags)if(typeof x[k]!=="boolean")throw Error("Datos especialmente protegidos: confirme "+k+".");
 if(!Array.isArray(x.art9Categories)||x.art9Categories.some(c=>typeof c!=="string"||!Object.hasOwn(ART9_CATEGORIES,c))||new Set(x.art9Categories).size!==x.art9Categories.length)throw Error("Datos especialmente protegidos: seleccione categorías artículo 9 válidas, sin duplicados.");
 return x;
}
function evaluateActivityLegal(f:SpecialActivityLegalFacts,ordinaryAllowed=false):string{
 const has9=f.art9Categories.length>0;
 if(!has9&&!f.art10&&!ordinaryAllowed)throw Error("Datos especialmente protegidos: no se ha seleccionado artículo 9 ni artículo 10.");
 if(!["A","B","C","D","E","F"].includes(f.art6Basis))throw Error("Datos especialmente protegidos: seleccione base jurídica del art. 6.1 RGPD.");
 const necessity=required(f.necessity,"necesidad y minimización"),j6=required(f.art6Justification,"justificación de la base art. 6");
 const r6= ["C","E"].includes(f.art6Basis)?required(f.art6LegalReference,"norma y precepto habilitante del art. 6.1 "+f.art6Basis.toLowerCase()):f.art6LegalReference.trim();
 if(f.art6Basis==="F"&&!/funciones?\s+(?:no públicas|privadas)|fuera del ejercicio de (?:sus )?(?:funciones|potestades) públicas/iu.test(j6))throw Error("Datos especialmente protegidos: interés legítimo no ampara el ejercicio de funciones de las autoridades públicas; concrete su escenario distinto.");
 const categoryLabels=f.art9Categories.map(c=>ART9_CATEGORIES[c]).join(", ");
 let legal9="No se declaran categorías del artículo 9 RGPD.";
 if(has9){
  if(!/^[A-J]$/.test(f.art9Exception))throw Error("Datos especialmente protegidos: seleccione excepción del artículo 9.2 RGPD, además de la base art. 6.");
  const j9=required(f.art9Justification,"justificación de la excepción artículo 9.2");
  const requiresReference=["B","G","H","I","J"].includes(f.art9Exception);
  const r9=requiresReference?required(f.art9LegalReference,"norma o título habilitante específico del artículo 9.2"):f.art9LegalReference.trim();
  if(f.art9Exception==="A"&&f.article9IdentificationPurpose&&f.art9Categories.some(c=>["RACIAL_ETHNIC","POLITICAL","RELIGIOUS_PHILOSOPHICAL","TRADE_UNION","SEX_LIFE_OR_ORIENTATION"].includes(c)))throw Error("Datos especialmente protegidos: el consentimiento por sí solo no levanta la prohibición para esa finalidad identificativa (art. 9.1 LOPDGDD).");
  legal9="Categorías especiales del artículo 9: "+categoryLabels+". Excepción declarada por el responsable: art. 9.2."+f.art9Exception.toLowerCase()+") RGPD. "+j9+(r9?". Habilitación específica: "+r9:"")+".";
 }else if(f.art9Exception||f.article9IdentificationPurpose||f.art9Justification.trim()||f.art9LegalReference.trim())throw Error("Datos especialmente protegidos: existen decisiones del art. 9 sin categorías de dicho artículo.");
 let legal10="No se declaran datos del artículo 10 RGPD.";
 if(f.art10)legal10="Datos de condenas e infracciones penales o medidas conexas (art. 10 RGPD, art. 10 LOPDGDD). Habilitación legal específica: "+required(f.art10LegalReference,"norma legal y precepto habilitante para datos penales")+". Control de la autoridad y garantías: "+required(f.art10PublicControl,"control de la autoridad pública y garantías aplicables")+".";
 else if(f.art10LegalReference.trim()||f.art10PublicControl.trim())throw Error("Datos especialmente protegidos: no se declaran datos penales pero se aportan decisiones del art. 10.");
 return "Necesidad y minimización: "+necessity+". Base declarada art. 6.1."+f.art6Basis.toLowerCase()+") RGPD: "+j6+(r6?". Referencia: "+r6:"")+". "+legal9+" "+legal10;
}
const normalized=(value:string)=>value.normalize("NFD").replace(/\p{M}/gu,"").toLocaleLowerCase("es").replace(/\s+/gu," ").replace(/[.;]+$/u,"").trim();
const tokens=(value:string)=>new Set(value.split(/[,;\n]+/u).map(normalized).filter(Boolean));
const sameTokens=(a:string,b:string)=>{const aSet=tokens(a),bSet=tokens(b);return aSet.size===bSet.size&&[...aSet].every(k=>bSet.has(k));};
function tableCell(value:string,label:string){
 const text=value.trim().replace(/\.+$/u,"");
 if(text.length<2||/^(?:no procede|no aplica|n\/a|ningun[oa]?|sí|no|por determinar|pendiente|sin datos|según normativa vigente|rgpd|lopdgdd)$/iu.test(text)||/_{3,}|\bpendiente\b|\bpor (?:determinar|definir|concretar)\b/iu.test(text))throw Error("Datos especialmente protegidos: concrete "+label+".");
 if(text.length>1000||/[|\r\n]/u.test(text))throw Error("Datos especialmente protegidos: "+label+" debe ser una línea de hasta 1000 caracteres sin barras verticales; separe categorías con punto y coma.");
 return text;
}
/** In grouped mode, global D19 categories must cover precisely every activity (including ordinary-only activities). */
export function assertSpecialActivitiesScope(facts:SpecialDataFacts,subjects:string,data:string):void{
 if(!facts.processingActivities)return;
 const a=facts.processingActivities;
 if(!sameTokens(a.map(g=>g.dataSubjectCategories).join("; "),subjects)||!sameTokens(a.map(g=>g.personalDataCategories).join("; "),data))throw Error("Datos especialmente protegidos: las personas interesadas y datos del conjunto deben coincidir con la unión de las actividades validadas.");
}
/** Exact per-purpose scope prevents introducing unvalidated purposes or assigning data to another activity in §15.B. */
export function assertSpecialActivityTableCoverage(facts:SpecialDataFacts,rows:readonly (readonly [string,string,string])[]):void{
 if(!facts.processingActivities)return;
 const a=facts.processingActivities,byPurpose=new Map(a.map(g=>[normalized(g.purpose),g]));
 for(const row of rows)if(!byPurpose.has(normalized(row[0])))throw Error("Anexo I §15.B: actividad no validada en D19: "+row[0]+".");
 for(const g of a){
  const matching=rows.filter(row=>normalized(row[0])===normalized(g.purpose));
  if(!matching.length||!sameTokens(matching.map(row=>row[1]).join("; "),g.dataSubjectCategories)||!sameTokens(matching.map(row=>row[2]).join("; "),g.personalDataCategories))throw Error("Anexo I §15.B: la actividad «"+g.purpose+"» debe conservar las personas y datos validados en D19.");
 }
}
export function evaluateSpecialCategoryDataRegime(input:unknown,internationalTransfers:boolean):{facts:SpecialDataFacts;legalText:string;securityText:string;riskText:string;transferText:string}{
 const x=assertShape(input,strings,booleans);
 const f=x as unknown as SpecialDataFacts;
 let legalText:string;
 let activitySecurity="",activityRisk="";
 if(x.processingActivities===undefined){
  legalText=evaluateActivityLegal(f);
 }else{
  if(!Array.isArray(x.processingActivities)||x.processingActivities.length<2||x.processingActivities.length>20)throw Error("Datos especialmente protegidos: declare entre 2 y 20 actividades diferenciadas, o utilice la modalidad de una actividad común.");
  if(legalStrings.some(k=>f[k].trim())||f.article9IdentificationPurpose)throw Error("Datos especialmente protegidos: no combine decisiones jurídicas globales con actividades diferenciadas.");
  const cats=new Set<Art9Category>(),seen=new Set<string>(),legal:string[]=[],security:string[]=[],risks:string[]=[];
  let art10=false;
  for(const [index,value] of x.processingActivities.entries()){
   try{
    assertShape(value,[...legalStrings,"purpose","dataSubjectCategories","personalDataCategories","safeguards","riskEvidence"],["art10","article9IdentificationPurpose","largeScale","highRisk"]);
    const activity=value as SpecialProcessingActivity;
    const purpose=tableCell(activity.purpose,"finalidad específica de la actividad"),subjects=tableCell(activity.dataSubjectCategories,"personas interesadas"),data=tableCell(activity.personalDataCategories,"datos personales");
    const signature=normalized(purpose);
    if(seen.has(signature))throw Error("No duplique el rótulo de la finalidad; diferencie las actividades por un propósito o tarea concreta.");
    seen.add(signature);
    activity.art9Categories.forEach(c=>cats.add(c));art10=art10||activity.art10;
    legal.push("Actividad "+(index+1)+": "+purpose+". Interesados: "+subjects+". Datos: "+data+". "+evaluateActivityLegal(activity,true));
    security.push("Actividad "+(index+1)+" ("+purpose+"): "+required(activity.safeguards,"salvaguardas específicas")+".");
    if((activity.largeScale&&!f.largeScale)||(activity.highRisk&&!f.highRisk))throw Error("La escala o el alto riesgo de esta actividad no pueden descartarse en la evaluación conjunta.");
    risks.push("Actividad "+(index+1)+": gran escala "+(activity.largeScale?"sí":"no")+", alto riesgo "+(activity.highRisk?"sí":"no")+". "+required(activity.riskEvidence,"análisis de riesgos específico")+".");
   }catch(error){throw Error("Datos especialmente protegidos, actividad "+(index+1)+": "+(error instanceof Error?error.message:String(error)));}
  }
  if((!cats.size&&!art10)||art10!==f.art10||cats.size!==f.art9Categories.length||f.art9Categories.some(c=>!cats.has(c)))throw Error("Datos especialmente protegidos: la cobertura de categorías y datos penales de las actividades no coincide con la declaración global.");
  legalText="Habilitaciones individualizadas por actividad y finalidad. "+legal.join(" ");
  activitySecurity=" "+security.join(" ");
  activityRisk=" "+risks.join(" ");
 }
 if(!["REQUIRED_COMPLETED","REQUIRED_BEFORE_PROCESSING","NOT_REQUIRED"].includes(f.eipdStatus))throw Error("Datos especialmente protegidos: declare decisión EIPD.");
 if((f.largeScale||f.highRisk||f.residualHighRisk)&&f.eipdStatus==="NOT_REQUIRED")throw Error("Datos especialmente protegidos: alto riesgo o tratamiento a gran escala exige EIPD previa al tratamiento (art. 35 RGPD).");
 const risk=required(f.riskEvidence,"análisis de riesgos, alcance/escala y justificación"),eipd=required(f.eipdEvidence,"referencia de EIPD o motivación documentada de su no procedencia"),dpo=required(f.dpoEvidence,"intervención o asesoramiento del DPD");
 const consultation=f.residualHighRisk?required(f.priorConsultationEvidence,"consulta previa a autoridad de control y tratamiento del riesgo residual (art. 36 RGPD)"):"No se declara alto riesgo residual.";
 if(!f.residualHighRisk&&f.priorConsultationEvidence.trim())throw Error("Datos especialmente protegidos: concilie consulta previa y riesgo residual declarado.");
 const transfer=internationalTransfers?required(f.internationalTransferSafeguards,"garantías adicionales, destino y evaluación de transferencia (capítulo V RGPD)"):"Sin transferencias internacionales previstas.";
 if(!internationalTransfers&&f.internationalTransferSafeguards.trim())throw Error("Datos especialmente protegidos: concilie las garantías de transferencia con el escenario validado.");
 return {facts:f,legalText,
 securityText:"Medidas y garantías reforzadas: "+required(f.safeguards,"medidas reforzadas de acceso, confidencialidad, minimización, trazabilidad y conservación")+"."+activitySecurity,
 riskText:"Análisis de riesgos y alcance: "+risk+"."+activityRisk+" Gran escala: "+(f.largeScale?"sí":"no")+". Alto riesgo: "+(f.highRisk?"sí":"no")+". EIPD: "+({REQUIRED_COMPLETED:"realizada según declaración del responsable",REQUIRED_BEFORE_PROCESSING:"obligatoria, no se iniciará el tratamiento hasta completarla",NOT_REQUIRED:"no requerida según motivación documentada"} as const)[f.eipdStatus]+". "+eipd+". DPD: "+dpo+". "+(f.residualHighRisk?"No iniciar tratamiento sin completar la consulta previa y revisar el riesgo residual. "+consultation:consultation),
 transferText:transfer.replace(/\.+$/u,"")+"."};
}
