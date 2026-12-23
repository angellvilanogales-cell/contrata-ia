import { SUPPLY_DATA_OPERATIONS, parseSupplyDataOperations } from "../lb95/SupplyAsaDataProcessing";
import type { UniversalEvidenceRecord } from "../lb52/UniversalEvidenceWorkspace";
import type { AnnexFieldDescriptor, AnnexValidatedAnswer, AnnexRenderChange } from "./ServiceAsaAnnexShared";

type Fields=UniversalEvidenceRecord["fields"];
type Answers=Readonly<Record<string,AnnexValidatedAnswer>>;
const block="lb119" as const;
const rgpd="RGPD, art. 28.3; LCSP, DA 25.ª";
const textField=(key:string,title:string,prompt:string,help:string,detailPrompt:string,legal=rgpd):AnnexFieldDescriptor=>({
  key,block,title,prompt,help,legal,processorOnly:true,detailPrompt,
  options:[{value:"CONFIRMED",label:"Confirmar el dato del expediente",detailRequired:true}],
});
const choiceField=(key:string,title:string,prompt:string,help:string,detailPrompt:string,options:AnnexFieldDescriptor["options"],legal=rgpd):AnnexFieldDescriptor=>({
  key,block,title,prompt,help,legal,processorOnly:true,detailPrompt,options,
});
const yesNo=[
  {value:"NO",label:"No"},
  {value:"YES",label:"Sí, concretar",detailRequired:true},
] as const;

/** Only facts decided for the actual processing, never a CPV-derived automatic selection.
 *  Existing validated LB119 input may be used to prefill the editable answer. */
export const SERVICE_ASA_ANNEX_DATA_FIELDS: readonly AnnexFieldDescriptor[]=[
  textField("annex15Purpose","15.A · Objeto, naturaleza y finalidad","¿Para qué se tratarán los datos y qué tratamiento se encomienda?","Identifique la prestación y la finalidad lícita y concreta de cada tratamiento. Indique las operaciones en 15.C. No incluya datos identificativos de personas usuarias.","Objeto, naturaleza y finalidad concretos.","RGPD, art. 28.3; LCSP, arts. 116.1 y 122.2; DA 25.ª"),
  textField("annex15Controller","15.A · Responsable y registro","¿Qué entidad es responsable y dónde figura publicada esta actividad?","No presume que el órgano de contratación sea el responsable. Use el nombre institucional, la actividad y el enlace oficial al registro publicado; evite datos nominativos.","Entidad responsable, actividad y enlace oficial HTTPS."),
  choiceField("annex15Chain","15.A · Órgano que contrata","¿Contrata directamente la persona responsable o una entidad que ya actúa como encargada?","Si contrata una entidad ya encargada, identifique la entidad y el acto de encargo anterior y verifique su autorización. No confunda esta cadena con una subcontratación futura de la adjudicataria.","Encargada previa, acto de encargo y alcance de su autorización.",[
    {value:"CONTROLLER",label:"Contrata la persona responsable del tratamiento"},
    {value:"INTERMEDIATE",label:"Contrata una entidad ya encargada; identificar el encargo previo",detailRequired:true},
  ],"RGPD, art. 28.2–4; LCSP, DA 25.ª"),
  choiceField("annex15Duration","15.A · Duración del encargo","¿Durante cuánto tiempo se tratarán datos por cuenta del responsable?","El modelo vincula la duración a la prestación y sus prórrogas. No confunda duración del encargo, plazo de supresión y conservación legal. Si no alcanza toda la prestación, concrete el momento de acceso y cese dentro de ella.","Inicio, cese y límites del tratamiento dentro del plazo contractual.",[
    {value:"CONTRACT",label:"Mientras se ejecute la prestación, incluidas las prórrogas válidas",suggestion:"Las operaciones autorizadas solo podrán realizarse durante la ejecución de la prestación, incluidas sus prórrogas válidas."},
    {value:"SHORTER",label:"Se limita a una parte de la prestación; concretar",detailRequired:true},
  ]),
  textField("annex15Activities","15.B · Actividades de tratamiento","¿Qué actividades que sirven a la finalidad habrá?","Describa cada actividad en una línea. Distinga para qué se trata de la operación concreta (recoger, consultar, suprimir). Enumere en el mismo orden sus colectivos y categorías de datos.","Una actividad por línea, en orden."),
  textField("annex15Subjects","15.B · Personas interesadas","¿A qué colectivos corresponden los datos de cada actividad?","Use el mismo orden que en las actividades, una línea por actividad; no incluya nombres, identificadores o datos reales.","Colectivos incluidos en cada actividad."),
  textField("annex15Categories","15.B · Categorías de datos","¿Qué categorías mínimas necesita cada actividad?","Declare categorías, sin aportar datos personales. Use el mismo orden que en las actividades, una línea por actividad.","Categorías de datos de cada actividad."),
  choiceField("annex15Sensitive","15.B · Datos especialmente protegidos","¿Se tratarán categorías especiales o datos de naturaleza penal?","Un Sí no acredita una excepción del artículo 9 ni habilitación del artículo 10. Identifique categorías, base o habilitación, necesidad y salvaguardas; pida revisión del DPD.","Categorías, base jurídica y salvaguardas específicas.",[
    {value:"NO",label:"No concurren categorías especiales ni datos penales"},
    {value:"SPECIAL",label:"Categorías especiales",detailRequired:true},
    {value:"CRIMINAL",label:"Datos de naturaleza penal",detailRequired:true},
    {value:"BOTH",label:"Ambos supuestos",detailRequired:true},
  ],"RGPD, arts. 9, 10, 28 y 35; LOPDGDD, arts. 9 y 10"),
  textField("annex15Operations","15.C · Operaciones autorizadas","¿Qué operaciones realizará la empresa por instrucciones documentadas?","Seleccione los mismos códigos o rótulos oficiales de D19 separados por comas. Si elige Otros, indique 38: descripción. Una transmisión no queda autorizada por una mención genérica.","Operaciones, límite de acceso y, si procede, destinatarios autorizados.","RGPD, arts. 4.2 y 28.3.a"),
  choiceField("annex15Servers","15.C · Servidores y servicios asociados","¿Se necesitan servidores o servicios asociados para el encargo?","Precise condicionantes y requisitos de ubicación. No invente una ubicación del adjudicatario: su declaración se exige antes de formalizar cuando proceda y cualquier cambio debe comunicarse. Distinga ubicación de servidores y lugar desde donde se presta el servicio.","Requisitos de ubicación y alcance de la declaración; no anticipar datos reservados al adjudicatario.",yesNo,"LCSP, art. 122.2.c–e; DA 25.ª; RGPD, art. 28"),
  choiceField("annex15Subprocessing","15.C · Subencargo","¿Está previsto el uso de subencargados?","Identifique las operaciones que podrían subencargarse, autorización previa escrita y condiciones de identificación o sustitución. No complete las declaraciones que corresponden al licitador o adjudicatario.","Operaciones que requieren subencargo, modalidad de autorización e identificación.",yesNo,"RGPD, arts. 28.2 y 28.4; LCSP, art. 122.2.e"),
  choiceField("annex15Transfers","15.C · Transferencias internacionales","¿Se prevé acceso o transferencia fuera del EEE?","Incluya el acceso remoto y los subencargados. Un Sí exige identificar país, destinatario, operación y fundamento concreto del capítulo V del RGPD. Una posibilidad todavía no analizada no es una autorización.","País, destinatario, operación, fundamento de transferencia y salvaguardas verificadas.",yesNo,"RGPD, arts. 28.3.a y 44–49"),
  choiceField("annex15End","15.D · Destino al finalizar","¿Qué instrucción se prevé para los datos al terminar el encargo?","La devolución, entrega a otro encargado o supresión deben prever soportes, plazo, borrado de copias, acreditación y conservación legal/bloqueo cuando proceda. El modelo permite que el órgano dicte posteriormente una instrucción distinta por escrito.","Plazo, canal seguro, borrado de copias, acreditación y tratamiento de la conservación legal o bloqueo.",[
    {value:"RETURN",label:"Devolver a la entidad competente y borrar copias",detailRequired:true},
    {value:"NEW_PROCESSOR",label:"Entregar a la entidad encargada designada por escrito",detailRequired:true},
    {value:"DESTROY",label:"Suprimir y certificar la destrucción",detailRequired:true},
  ],"RGPD, art. 28.3.g; LOPDGDD, art. 33; LCSP, DA 25.ª"),
  textField("annex15Security","15.E · Seguridad e incidentes","¿Qué medidas y pruebas de cumplimiento se exigen según los riesgos?","Concretar controles de acceso, confidencialidad, integridad y disponibilidad, registro e interlocución de incidentes y evidencias. No equipare el ENS a protección de datos; use la categoría ya validada en este paso si procede.","Medidas proporcionadas, evidencias, asistencia y notificación de incidencias.","RGPD, arts. 28.3.c–f, 32, 33 y 35; RD 311/2022, art. 3"),
  choiceField("annex15Risk","15.E · Análisis de riesgos y EIPD","¿Se ha comprobado si hace falta una evaluación de impacto?","La EIPD se exige cuando resulte probable un alto riesgo; decida con el DPD y con las características efectivas. No declare que está hecha si solo se prevé.","Referencia de análisis, razón de necesidad/no necesidad y estado de la EIPD.",[
    {value:"NOT_REQUIRED",label:"No resulta necesaria, con análisis y motivación",detailRequired:true},
    {value:"REQUIRED",label:"Resulta necesaria: identificar análisis y estado",detailRequired:true},
  ],"RGPD, arts. 32 y 35; RD 311/2022, art. 3.3"),
];

function confirmed(fields:Fields,key:string):unknown{
  const v=fields[key];
  return v?.status==="HUMAN_VALIDATED"&&v.humanValidated&&v.humanValidation?.by&&v.humanValidation.at?v.value:undefined;
}
const split=(s:string)=>s.split(/\r?\n/u).map(x=>x.trim()).filter(Boolean);
const readable=(s:string)=>s.trim().replace(/\s+/gu," ");
const done=(s:string)=>/[.?!…]$/u.test(s)?s:s+".";
const pending=(field:string)=>"Pendiente de confirmar en Datos y seguridad: "+field+".";
const field=(answers:Answers,key:string)=>answers[key]?.detail?.trim()||"";

/** Same operation catalogue as supply, with a different physical ID offset in
 * the accredited service template. A code is not an authorization by itself. */
export function serviceAsaDataOperations(answers:Answers) {
  const value=field(answers,"annex15Operations");
  if(!value)return {ids:[] as number[],other:"",labels:[] as string[]};
  // D19 serializes Otro at the end; its validated description can itself
  // contain punctuation, so do not treat commas inside it as operation IDs.
  const other=/(?:^|[,;\n])\s*(?:38|otros(?: \(especificar\))?)\s*:\s*([\s\S]+)$/iu.exec(value);
  const items=(other?value.slice(0,other.index):value).split(/[,;\n]+/u).map(x=>x.trim()).filter(Boolean);
  const otherDetail=other?.[1]?.trim()??"";
  if(other)items.push("38");
  const ids=parseSupplyDataOperations({dataOperations:items.join(","),dataOtherOperations:otherDetail});
  return {ids,other:otherDetail,labels:ids.map(x=>SUPPLY_DATA_OPERATIONS[x]!+(x===38?": "+otherDetail:""))};
}
export function serviceAsaDataRows(answers:Answers):readonly (readonly string[])[] {
  const columns=["annex15Activities","annex15Subjects","annex15Categories"].map(key=>split(field(answers,key)));
  const count=columns[0]!.length;
  return count&&count<=30&&columns.every(rows=>rows.length===count)
    ?columns[0]!.map((_,i)=>columns.map(rows=>rows[i]!))
    :[];
}

/** Preserve old drafts without silently generating facts. Fail only when two
 * positively supplied structured values cannot describe the same treatment. */
export function validateServiceAsaAnnexData(answers:Answers,fields:Fields):void{
  if(confirmed(fields,"service.guidedDataScenario")!=="PROCESSOR")return;
  const controller=field(answers,"annex15Controller");
  if(controller&&!/https:\/\/[^\s]+/iu.test(controller))throw new Error("Anexo I §15.A: incluya el enlace HTTPS a la actividad publicada del responsable.");
  const parts=["annex15Activities","annex15Subjects","annex15Categories"].map(key=>field(answers,key)).filter(Boolean).map(split);
  if(parts.some(rows=>rows.length>30)||parts.length===3&&new Set(parts.map(rows=>rows.length)).size!==1)throw new Error("Anexo I §15.B: rellene actividades, interesados y categorías en el mismo orden, una línea por actividad en los tres campos (máximo 30).");
  serviceAsaDataOperations(answers);
}

export function renderServiceAsaAnnexData(answers:Answers,fields:Fields):AnnexRenderChange[]{
  if(confirmed(fields,"service.guidedDataScenario")!=="PROCESSOR")return [];
  validateServiceAsaAnnexData(answers,fields);
  const a=(key:string)=>answers[key];
  const d=(key:string)=>field(answers,key);
  const labelled=(label:string,key:string)=>d(key)?label+": "+done(readable(d(key))):pending(label.toLocaleLowerCase("es"));
  const yn=(label:string,key:string,no:string)=>a(key)?.choice==="NO"?label+": "+no:labelled(label,key);
  const rows=["annex15Activities","annex15Subjects","annex15Categories"].map(key=>split(d(key)));
  const [activities=[],subjects=[],data=[]]=rows;
  const risk=a("annex15Risk")?.choice;
  const ens=confirmed(fields,"service.guidedEnsCategory");
  const ensText=confirmed(fields,"security.ensRegime");
  const ensured=ens==="BASIC"||ens==="MEDIUM"||ens==="HIGH"||ens==="NOT_APPLICABLE";
  const end=a("annex15End")?.choice;
  const disposition=end==="RETURN"?"Devolución a la persona responsable o, en su caso, a la encargada que licita":end==="NEW_PROCESSOR"?"Entrega a la persona encargada designada por escrito":end==="DESTROY"?"Supresión y certificación escrita":null;
  return [
    {index:1003,through:1007,paragraphs:[
      labelled("Objeto, naturaleza y finalidad del encargo","annex15Purpose"),
      labelled("Entidad responsable y actividad publicada","annex15Controller"),
      ...(a("annex15Chain")?.choice==="CONTROLLER"?["Contrata directamente la entidad responsable del tratamiento."]:a("annex15Chain")?.choice==="INTERMEDIATE"?[labelled("Encargo previo y autorización","annex15Chain")]:[pending("la posición del órgano en la cadena de tratamiento")]),
      a("annex15Duration")?.choice==="CONTRACT"?"Las operaciones autorizadas solo podrán realizarse durante la ejecución de la prestación, incluidas sus prórrogas válidas. Las obligaciones posteriores a la finalización se rigen por este pliego y la normativa aplicable.":labelled("Duración y límites del encargo","annex15Duration"),
      "Las instrucciones documentadas y los derechos y obligaciones de las partes se regirán por la cláusula de protección de datos y el presente apartado, que conjuntamente integran el encargo del artículo 28 del RGPD.",
    ]},
    // Both ends are standalone body paragraphs, immediately outside Tabla2.
    {index:1014,through:1032,paragraphs:[
      ...(activities.length&&rows.every(r=>r.length===activities.length)?activities.map((activity,i)=>"Actividad "+(i+1)+": "+done(activity)+" Personas interesadas: "+done(subjects[i]!)+" Datos personales: "+done(data[i]!)):[pending("la relación entre actividades, colectivos y categorías de datos")]),
      yn("Categorías especiales o datos penales","annex15Sensitive","No se prevé su tratamiento."),
    ]},
    // Replace both table controls and the template's instruction to mark them
    // with an explicit text list, within the original §15.C heading.
    {index:1035,through:1057,paragraphs:[
      serviceAsaDataOperations(answers).ids.length?"Operaciones previstas conforme a instrucciones documentadas: "+done(serviceAsaDataOperations(answers).labels.join(", ")):pending("las operaciones autorizadas"),
      yn("Servidores y servicios asociados","annex15Servers","No se prevén servidores ni servicios asociados para este encargo."),
      ...(a("annex15Servers")?.choice==="YES"?["Antes de formalizar se aportará, cuando proceda, la declaración sobre ubicación de los servidores y lugar de prestación de los servicios asociados (Anexo XII). Los cambios se comunicarán al órgano de contratación."]:[]),
      yn("Subencargo","annex15Subprocessing","No se prevé. Solo podrá incorporarse con la autorización previa escrita que resulte exigible y con las obligaciones del artículo 28 del RGPD."),
      yn("Transferencias internacionales","annex15Transfers","No se prevén. No se iniciará ninguna transferencia no instruida y amparada por el capítulo V del RGPD, sin perjuicio de una obligación legal aplicable."),
    ]},
    {index:1060,through:1068,paragraphs:[
      disposition?labelled(disposition,"annex15End"):pending("la instrucción de devolución, entrega o supresión"),
      "Se cumplirá la instrucción escrita de la entidad competente. En todo caso se suprimirán las copias cuya conservación no exija la normativa. La conservación exigida por ley y el bloqueo, cuando proceda, se limitarán a su finalidad y plazo.",
    ]},
    // Start/end are body paragraphs outside all nested lists in §15.E.
    {index:1070,through:1080,paragraphs:[
      labelled("Medidas específicas, evidencias y gestión de incidentes","annex15Security"),
      ensured&&typeof ensText==="string"&&ensText.trim()?"ENS: "+done(readable(ensText)):pending("la aplicabilidad o categoría del ENS"),
      labelled(risk==="REQUIRED"?"Evaluación de impacto exigida: referencia y estado":risk==="NOT_REQUIRED"?"Justificación documentada de la no exigencia de evaluación de impacto":"Análisis de riesgos y evaluación de impacto","annex15Risk"),
      "No se reducirán las medidas de seguridad del pliego sin la instrucción escrita de la entidad competente. La persona encargada asistirá a la responsable según el artículo 28.3 del RGPD.",
    ]},
  ];
}

/** Text-only completion of §15 does not replace required review of safeguards
 * or adjudicatario documents. The caller should keep these pending explicitly. */
export function serviceAsaAnnexDataPending(answers:Answers,fields:Fields):string[]{
  if(confirmed(fields,"service.guidedDataScenario")!=="PROCESSOR")return [];
  const omissions=SERVICE_ASA_ANNEX_DATA_FIELDS.filter(f=>!answers[f.key]).map(f=>f.title);
  return [
    ...omissions.map(title=>"Anexo I "+title+": falta validar en Datos y seguridad."),
    ...(answers.annex15Risk?.choice==="REQUIRED"?["Anexo I §15.E: comprobar antes de iniciar el tratamiento que la evaluación de impacto está concluida y que se adoptaron las medidas que procedan."]:[]),
    ...(answers.annex15Servers?.choice==="YES"?["Anexo XII: la declaración de la adjudicataria sobre servidores y servicios asociados se completa antes de formalizar; no la rellena el aplicativo."]:[]),
    "Anexo I §15: revisar el encargo y salvaguardas con el responsable del tratamiento antes de aprobar el expediente.",
  ];
}
