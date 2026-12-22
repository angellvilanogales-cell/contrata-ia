import type { UniversalEvidenceRecord } from "../lb52/UniversalEvidenceWorkspace";
import type { AnnexFieldDescriptor, AnnexValidatedAnswer, AnnexRenderChange } from "./ServiceAsaAnnexShared";

type Fields=UniversalEvidenceRecord["fields"];
type Answers=Readonly<Record<string,AnnexValidatedAnswer>>;
const BOE="https://www.boe.es/buscar/act.php?id=BOE-A-2017-12902";
const NUTS_URL="https://ec.europa.eu/eurostat/web/nuts/legislation";
const NUTS={
  ES611:"Almería", ES612:"Cádiz", ES613:"Córdoba", ES614:"Granada",
  ES615:"Huelva", ES616:"Jaén", ES617:"Málaga", ES618:"Sevilla",
} as const;
const NAMES=Object.entries(NUTS);
const PENDING="Pendiente de validación en el recorrido.";
const ARTICLE_152="No se fija una cantidad en el pliego. Los gastos en que hayan incurrido las personas candidatas aptas o licitadoras se compensarán conforme a los criterios de valoración de la responsabilidad patrimonial de la Administración y por los trámites del procedimiento administrativo común, de acuerdo con el artículo 152.2 LCSP.";
const compensation=(key:string,title:string,prompt:string):AnnexFieldDescriptor=>({
  key,block:"lb109",title,prompt,
  help:"La compensación legal no se suprime: si no se fija cuantía en pliego, se aplica la regla supletoria del artículo 152.2. Si fija cuantía, justifique los gastos compensables y su acreditación.",
  legal:"Artículo 152.2 LCSP · "+BOE,
  options:[
    {value:"LEGAL",label:"No fijar cuantía; aplicar el régimen legal",suggestion:ARTICLE_152},
    {value:"FIXED",label:"Fijar cuantía y reglas de acreditación",detailRequired:true},
  ],
  detailPrompt:"Primera línea: importe positivo en euros, sin separador de miles (ejemplo: 125,50). Línea siguiente: gastos que cubre, justificación y modo de acreditar su devengo.",
});

export const SERVICE_ASA_ANNEX_EARLY_FIELDS:readonly AnnexFieldDescriptor[]=[
  {
    key:"nuts",block:"lb117",title:"Portada · NUTS del lugar principal",
    prompt:"¿Qué código NUTS corresponde al lugar principal de ejecución ya identificado?",
    help:"Seleccione la provincia comprobada, no la sede del órgano de contratación. Confirme el código con Eurostat. No se deduce del municipio ni del texto del objeto.",
    legal:"Reglamento (CE) 1059/2003 y clasificación de Eurostat · "+NUTS_URL,
    options:[
      ...NAMES.map(([value,territory])=>({value,label:value+" · "+territory})),
      {value:"OTHER",label:"Otro código oficial contrastado",detailRequired:true},
    ],
    detailPrompt:"Código NUTS | territorio | enlace oficial de comprobación (Eurostat, EUR-Lex o INE).",
  },{
    key:"sectoralRegime",block:"lb118",title:"Anexo I §1.D · Régimen jurídico sectorial",
    prompt:"¿Es aplicable un régimen sectorial específico por razón del objeto, además de la normativa contractual general?",
    help:"No presuponga que una habilitación empresarial sea el régimen completo. Identifique la norma, precepto y parte de la prestación sujeta, sin inventar licencias ni copiar requisitos de otro expediente.",
    legal:"Anexo I §1.D del modelo oficial; artículos 65.2, 122 y 126 LCSP · "+BOE,
    options:[
      {value:"NO",label:"No se identifica un régimen sectorial específico",suggestion:"No se establece régimen jurídico sectorial específico por razón del objeto, sin perjuicio de las normas generales aplicables a la prestación."},
      {value:"YES",label:"Sí, incorporar la normativa sectorial aplicable",detailRequired:true},
    ],
    detailPrompt:"Identifique la norma y sus artículos, las prestaciones afectadas y las obligaciones concretas que resultan aplicables.",
  },{
    key:"performancePrice",block:"lb108",title:"Anexo I §2.C · Variación de precio por objetivos",
    prompt:"¿Se prevé que el precio varíe según objetivos de plazo o rendimiento?",
    help:"Es una regla del precio contractual, no revisión periódica, mejora de adjudicación ni penalidad. El precio ha de poder calcularse en todos los supuestos y la previsión debe ser coherente con el presupuesto y el valor estimado.",
    legal:"Artículos 100, 101 y 102.6 LCSP · "+BOE,
    options:[
      {value:"NO",label:"No se establece variación por objetivos",suggestion:"No se establece variación del precio por cumplimiento o incumplimiento de objetivos de plazo o rendimiento."},
      {value:"YES",label:"Sí, con objetivos medibles y una regla determinable",detailRequired:true},
    ],
    detailPrompt:"Escriba una línea por dato, comenzando por Objetivo:, Verificación:, Cálculo: y Límite:. Indique el umbral medible y los supuestos, quién mide y con qué evidencia, la fórmula y base, y el máximo impacto económico.",
  },{
    key:"partialDeadlines",block:"lb117",title:"Anexo I §3 · Plazos parciales e hitos",
    prompt:"¿Se fijan plazos parciales obligatorios además del plazo total ya validado?",
    help:"Distinga un hito contractual exigible de las frecuencias del PPT. Relacione el hito con un entregable verificable y cuente el plazo desde el inicio contractual.",
    legal:"Artículos 29 y 193.5 LCSP y cláusulas 5 y 17 del modelo · "+BOE,
    options:[
      {value:"NO",label:"No se establecen plazos parciales",suggestion:"No se establecen plazos parciales contractuales, sin perjuicio del calendario y de las frecuencias técnicas previstas en el PPT."},
      {value:"YES",label:"Sí, hay hitos o fases con plazos exigibles",detailRequired:true},
    ],
    detailPrompt:"Añada un hito por línea: mes desde el inicio | entregable o resultado comprobable. Ejemplo de formato: 2 | Resultado comprobable del hito.",
  },{
    key:"extensionNotice",block:"lb117",title:"Anexo I §3 · Preaviso de prórroga",
    prompt:"Para la prórroga ya prevista, ¿qué antelación de preaviso se exigirá?",
    help:"El artículo 29.2 exige al menos dos meses para que la prórroga acordada sea obligatoria, salvo plazo mayor del pliego o si el contrato dura menos de dos meses. No hay prórroga por consentimiento tácito.",
    legal:"Artículo 29.2 LCSP · "+BOE,
    extensionOnly:true,
    options:[
      {value:"LEGAL",label:"Aplicar la regla legal del artículo 29.2"},
      {value:"LONGER",label:"Fijar un preaviso superior a dos meses",detailRequired:true},
    ],
    detailPrompt:"Número entero de meses de antelación (mayor de dos).",
  },{
    key:"bindingClarifications",block:"lb109",title:"Anexo I §4 · Aclaraciones a los pliegos",
    prompt:"¿Las respuestas a las solicitudes de aclaración serán vinculantes?",
    help:"Si se establece que son vinculantes, se publicarán en el perfil en condiciones de igualdad y concurrencia. Una aclaración no puede modificar materialmente lo licitado. Un «No» no impide pedir información.",
    legal:"Artículos 136.2 y 138.3 LCSP · "+BOE,
    options:[
      {value:"YES",label:"Sí, con publicación en el perfil",suggestion:"Sí. Las respuestas a las aclaraciones serán vinculantes y se publicarán en el perfil de contratante para garantizar la igualdad y la concurrencia."},
      {value:"NO",label:"No se atribuye carácter vinculante",suggestion:"No se atribuye carácter vinculante a las respuestas a las solicitudes de aclaración, sin perjuicio del derecho a la información del artículo 138.3 LCSP."},
    ],
  },
  compensation("nonAwardCompensation","Anexo I §5 · Decisión de no adjudicar o celebrar","¿Qué régimen de compensación se aplicará si se acuerda no adjudicar o celebrar el contrato?"),
  compensation("withdrawalCompensation","Anexo I §5 · Desistimiento","¿Qué régimen de compensación se aplicará si el procedimiento se desiste?"),
  {
    key:"representationReview",block:"lb110",title:"Anexo I §5 · Órgano para bastanteos y visados",
    prompt:"¿La entidad contratante es instrumental y procede añadir su propia asesoría jurídica a las admitidas?",
    help:"El modelo admite los servicios jurídicos de cualquier Administración estatal, autonómica o local. Para una entidad instrumental, su propia asesoría también puede efectuar el bastanteo, sin excluir la regla general.",
    legal:"Cláusula 10 del modelo oficial; representación en procedimientos administrativos, artículo 5 de la Ley 39/2015.",
    options:[
      {value:"GENERAL",label:"Solo indicar los servicios jurídicos de las Administraciones públicas"},
      {value:"INSTRUMENTAL",label:"Añadir la asesoría jurídica de la entidad instrumental",detailRequired:true},
    ],
    detailPrompt:"Denominación oficial de la asesoría jurídica de la entidad instrumental.",
  },{
    key:"article129",block:"lb109",title:"Anexo I §5 · Organismos informantes (art. 129.1)",
    prompt:"¿Se señalarán organismos que faciliten información sobre las obligaciones aplicables al contrato?",
    help:"La designación es potestativa. Si se indica un organismo, corresponde a las licitadoras declarar que han tenido en cuenta tales obligaciones en la oferta, según el artículo 129.2. No copie contactos de otro pliego.",
    legal:"Artículos 129.1 y 129.2 LCSP · "+BOE,
    options:[
      {value:"NO",label:"No se designan organismos específicos",suggestion:"No se señalan organismos específicos conforme al artículo 129.1 LCSP, sin perjuicio del cumplimiento de las obligaciones aplicables."},
      {value:"YES",label:"Sí, con organismos y materias comprobados",detailRequired:true},
    ],
    detailPrompt:"Por cada organismo: nombre oficial, materia aplicable (por ejemplo, fiscalidad, ambiente, trabajo, igualdad o prevención) y enlace o referencia de contacto oficial.",
  },
];

function get(fields:Fields,key:string):unknown{
  const f=fields[key];
  return f?.status==="HUMAN_VALIDATED"&&f.humanValidated&&f.humanValidation?.by&&f.humanValidation?.at?f.value:undefined;
}
const detail=(a:AnnexValidatedAnswer|undefined):string=>(a?.detail??"").trim();
const lines=(text:string)=>text.split(/\r?\n/u).map(s=>s.trim()).filter(Boolean);
function fixedCompensation(a:AnnexValidatedAnswer):{amount:string;rules:readonly string[]} {
  const [amount,...rules]=lines(detail(a));
  if(!amount||!/^\d{1,8}(?:[.,]\d{1,2})?$/u.test(amount)||Number(amount.replace(",","."))<=0||!rules.join(" ").match(/\p{L}{3}/u)){
    throw new Error("Indique una cuantía de compensación positiva y, en otra línea, los gastos compensables y su justificación o acreditación. No indique cero: use el régimen legal si no se fija cuantía.");
  }
  return {amount:new Intl.NumberFormat("es-ES",{style:"currency",currency:"EUR"}).format(Number(amount.replace(",","."))),rules};
}
function verifiedOtherNuts(text:string):string {
  const [code,territory,source,...extra]=text.split("|").map(s=>s.trim());
  let url:URL|undefined;
  try {url=new URL(source??"");} catch { /* common error below */ }
  const host=url?.hostname??"";
  if(!/^[A-Z]{2}[A-Z0-9]{1,3}$/u.test(code??"")||!territory||extra.length||url?.protocol!=="https:"||!(/(^|\.)europa\.eu$/i.test(host)||/(^|\.)ine\.es$/i.test(host))||
      url.username||url.password){
    throw new Error("Complete NUTS como código, territorio y referencia oficial de Eurostat, EUR-Lex o INE, separados por |.");
  }
  return code+" · "+territory;
}
function milestones(text:string,duration:unknown):readonly string[] {
  const rows=lines(text);
  if(!rows.length||rows.length>20) throw new Error("Indique entre uno y veinte hitos parciales verificables.");
  return rows.map(row=>{
    const [monthText,...description]=row.split("|").map(s=>s.trim());
    const month=Number(monthText?.replace(",","."));
    if(!/^\d{1,3}(?:[.,]\d{1,2})?$/u.test(monthText??"")||month<=0||description.length!==1||!description[0]?.match(/\p{L}{3}/u)){
      throw new Error("Redacte cada plazo parcial como mes desde el inicio | entregable verificable.");
    }
    if(typeof duration==="number"&&month>=duration)throw new Error("Cada plazo parcial debe vencer antes del plazo total validado; el hito final ya se regula mediante el plazo total.");
    return `Mes ${new Intl.NumberFormat("es-ES").format(month)} desde el inicio contractual: ${description[0]}.`.replace(/\.\.$/u,".");
  });
}
function performanceTerms(text:string):readonly string[] {
  const items=lines(text), used=new Map<string,string>();
  for(const item of items){
    const match=item.match(/^(objetivo|verificaci[oó]n|c[aá]lculo|l[ií]mite)\s*:\s*(\S.*)$/iu);
    if(!match)throw new Error("La variación por objetivos requiere una línea para cada dato: Objetivo, Verificación, Cálculo y Límite.");
    const key=match[1]!.toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu,"");
    if(used.has(key))throw new Error("No repita los datos de la regla de variación por objetivos.");
    used.set(key,match[2]!);
  }
  if(used.size!==4||!/[0-9]/u.test(used.get("objetivo")??"")||!/[0-9]/u.test(used.get("limite")??""))
    throw new Error("Defina objetivo medible, verificación, cálculo y límite económico de la variación por objetivos.");
  return items;
}

export function validateServiceAsaAnnexEarly(answers:Answers,fields:Fields):void {
  const duration=get(fields,"durationMonths"),extensions=get(fields,"extensionMonths");
  if(answers.nuts?.choice==="OTHER")verifiedOtherNuts(detail(answers.nuts));
  if(answers.performancePrice?.choice==="YES")performanceTerms(detail(answers.performancePrice));
  if(answers.partialDeadlines?.choice==="YES")milestones(detail(answers.partialDeadlines),duration);
  if(answers.extensionNotice?.choice==="LONGER"){
    const input=detail(answers.extensionNotice);
    if(typeof extensions==="number"&&extensions===0)throw new Error("No se puede fijar un preaviso especial sin prórroga validada.");
    if(!/^\d{1,3}$/u.test(input)||Number(input)<=2)throw new Error("Indique un plazo especial de preaviso entero superior a dos meses, o acepte la regla legal.");
    if(typeof duration==="number"&&Number(input)>=duration)throw new Error("El preaviso especial debe poder practicarse durante el plazo inicial validado.");
  }
  for(const key of ["nonAwardCompensation","withdrawalCompensation"] as const){
    const a=answers[key];
    if(a?.choice==="FIXED")fixedCompensation(a);
  }
}

export function renderServiceAsaAnnexEarly(answers:Answers,fields:Fields):AnnexRenderChange[] {
  validateServiceAsaAnnexEarly(answers,fields);
  const a=(key:string)=>answers[key];
  const yes=(key:string)=>a(key)?.choice==="YES";
  const no=(key:string)=>a(key)?.choice==="NO";
  const selection=(key:string)=>yes(key)?"Sí.":no(key)?"No.":PENDING;
  const choose=(key:string)=>SERVICE_ASA_ANNEX_EARLY_FIELDS.find(field=>field.key===key)?.options.find(option=>option.value===a(key)?.choice)?.suggestion??PENDING;
  const nuts=answers.nuts?.choice==="OTHER"?verifiedOtherNuts(detail(answers.nuts)):NAMES.find(([code])=>code===answers.nuts?.choice)?.join(" · ")??PENDING;
  const duration=get(fields,"durationMonths"),extensions=get(fields,"extensionMonths");
  const earlyPreNotice=(extensions===0)?"No procede, al no preverse prórroga.":
    (typeof extensions!=="number")?PENDING:
    (a("extensionNotice")?.choice==="LONGER")?`${detail(answers.extensionNotice)} meses de antelación a la finalización del plazo contractual.`:
    (typeof duration==="number"&&duration<2)?"El contrato dura menos de dos meses y queda exceptuado de la obligación legal de preaviso. La prórroga, en su caso, exigirá acuerdo expreso del órgano de contratación.":
    (a("extensionNotice")?.choice==="LEGAL")?"Al menos dos meses antes de la finalización del plazo contractual, conforme al artículo 29.2 LCSP. La prórroga requiere acuerdo expreso del órgano de contratación.":PENDING;
  const compensate=(key:string,heading:string):readonly string[]=>{
    const x=a(key);
    if(x?.choice==="LEGAL")return [heading+" "+ARTICLE_152];
    if(x?.choice!=="FIXED")return [heading+" "+PENDING];
    const value=fixedCompensation(x);
    return [heading+" "+value.amount+".",...value.rules];
  };
  const reps=a("representationReview");
  return [
    {index:13,append:true,paragraphs:[nuts]},
    {index:672,paragraphs:["1.D. RÉGIMEN JURÍDICO ESPECÍFICO POR RAZÓN DEL OBJETO DEL CONTRATO: "+(yes("sectoralRegime")?detail(a("sectoralRegime")):choose("sectoralRegime"))]},
    {index:717,through:718,paragraphs:[
      "Variación de precios en función del cumplimiento o incumplimiento de objetivos de plazos o rendimiento: "+selection("performancePrice"),
      ...(yes("performancePrice")?performanceTerms(detail(a("performancePrice"))):[]),
    ]},
    {index:724,paragraphs:yes("partialDeadlines")?["Plazos parciales (en meses):",...milestones(detail(a("partialDeadlines")),duration)]:["Plazos parciales (en meses): "+choose("partialDeadlines")]},
    {index:728,paragraphs:["Plazo de preaviso de la prórroga: "+earlyPreNotice]},
    {index:738,paragraphs:["Respuestas vinculantes sobre la aclaración de los pliegos: "+selection("bindingClarifications"),...(yes("bindingClarifications")?["Se publicarán en el perfil de contratante en condiciones que garanticen la igualdad y la concurrencia, conforme al artículo 138.3 LCSP."]:[])]},
    {index:760,paragraphs:compensate("nonAwardCompensation","En caso de decisión de no adjudicar o celebrar el contrato:")},
    {index:761,paragraphs:compensate("withdrawalCompensation","En caso de desistimiento:")},
    {index:764,through:765,paragraphs:[
      "Servicios jurídicos de cualquier Administración a nivel estatal, autonómico o local.",
      ...(reps?.choice==="INSTRUMENTAL"?["Asimismo, la asesoría jurídica de la entidad instrumental: "+detail(reps)+"."]:reps?.choice==="GENERAL"?[]:["Asesoría jurídica de la entidad instrumental: "+PENDING]),
    ]},
    {index:767,paragraphs:[
      "Organismos de los que las personas licitadoras pueden obtener la información pertinente sobre las obligaciones previstas en el artículo 129.1 de la LCSP:",
      ...(yes("article129")?lines(detail(a("article129"))):[choose("article129")]),
      ...(yes("article129")?["Las personas licitadoras manifestarán que han tenido en cuenta las obligaciones indicadas al elaborar su oferta, de conformidad con el artículo 129.2 LCSP."]:[]),
    ]},
  ];
}
