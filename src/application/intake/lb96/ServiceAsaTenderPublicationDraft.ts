import { DA48_ORGANISATIONS } from "./ServiceAsaTenderDecisions";

/** This is a draft accreditation route, not a finding about any organisation. */
export const serviceDa48Accreditation = [
  "Misión de servicio público: estatutos o documento constitutivo vigente y, si no basta para justificar el vínculo, documentación de las actividades relacionadas con el servicio.",
  "Destino de los beneficios: reglas estatutarias o acuerdos aplicables; cuando proceda, cuentas, acuerdos de aplicación del resultado u otras evidencias equivalentes de reinversión o reparto participativo.",
  "Gobernanza participativa: estatutos, normas de funcionamiento o documentación equivalente que acredite la propiedad de las personas trabajadoras, los principios de participación o la participación activa que corresponda.",
  "Adjudicaciones previas: el órgano de contratación comprobará en sus registros si adjudicó a la entidad, para los mismos servicios y al amparo de esta reserva, en los tres años precedentes. Podrá solicitar aclaración si la comprobación no es concluyente.",
];
export const serviceDa48Declaration = [
  "Declaración adicional para la reserva de la disposición adicional 48.ª LCSP",
  "La entidad a la que represento declara responsablemente que reúne las cuatro condiciones del apartado 2 de esa disposición:",
  ...DA48_ORGANISATIONS.map((condition,index)=>`${"abcd"[index]}) ${condition}`),
  "La firma de la presente declaración cubre también este apartado. La entidad aportará la acreditación que proceda cuando se le requiera conforme al pliego.",
];
export function serviceTenderNoticeDraft(input:{
  caseId:string; title:string; authority:string; cpv:string; variantLines:readonly string[]; variants:""|"NO"|"YES";
  structuredVariants:boolean; reserve48:boolean; reserve4Caption:string;
}) {
  if(!input.structuredVariants&&!input.reserve48)return undefined;
  const lines=[
    "BORRADOR DE REVISIÓN · NO PUBLICABLE",
    "TEXTO PARA COMPLETAR EL ANUNCIO DE LICITACIÓN (NO ES EL ANUNCIO COMPLETO)",
    "",
    `Expediente: ${input.caseId}`,
    `Denominación: ${input.title}`,
    `Órgano de contratación: ${input.authority}`,
    `CPV principal: ${input.cpv}`,
    "Procedimiento abierto simplificado abreviado. Contrato de servicios sin división en lotes.",
    "",
  ];
  if(input.structuredVariants){
    lines.push("Variantes: sí. Solo se admiten las alternativas autorizadas en el apartado 5 del Anexo I del PCAP (artículo 142 LCSP).",
      ...input.variantLines,"La proposición y sus variantes, si se presentan, se documentarán conforme al Anexo V. Se aplicarán los criterios del apartado 7 del Anexo I.");
  }else if(input.variants==="NO")lines.push("Variantes: no se admiten.");
  else lines.push("Variantes: pendiente de confirmar o completar en el apartado 5 del Anexo I. No trasladar esta línea al anuncio.");
  if(input.reserve48)lines.push("", "Contrato reservado a las organizaciones que cumplan las condiciones de la disposición adicional cuadragésima octava de la Ley 9/2017, de Contratos del Sector Público. La reserva se aplica a la totalidad del contrato (sin lotes). Véanse los apartados 1.B y 6 del Anexo I del PCAP.");
  else if(input.reserve4Caption)lines.push("",`${input.reserve4Caption}. La reserva se aplica a todo el contrato.`);
  lines.push("", "Antes de publicar: revisar la concordancia con el anuncio de la plataforma, completar los restantes datos exigibles (plazo, presentación, enlaces y demás campos del perfil) y obtener la aprobación que proceda.");
  return lines.join("\n")+"\n";
}
