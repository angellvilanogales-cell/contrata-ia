export const SERVICE_ASA_EDITORIAL_FIELDS = {
  "service.documentTitle": {label:"Título breve del contrato", max:160},
  "technical.executionLocality": {label:"Localidad principal de ejecución", max:120},
  "administrative.promotingUnit": {label:"Unidad promotora del expediente", max:200},
  "service.competenceBasis": {label:"Norma o título competencial y delegación", max:600},
  "service.technicalAnnexes": {label:"Anexos técnicos, alcance y versión o justificación de no procedencia", max:1200},
  "service.paymentType": {label:"Forma de pago", max:20},
} as const;

export type ServiceAsaEditorialField = keyof typeof SERVICE_ASA_EDITORIAL_FIELDS;

export function isServiceAsaEditorialField(key:string):key is ServiceAsaEditorialField {
  return Object.hasOwn(SERVICE_ASA_EDITORIAL_FIELDS,key);
}

/** Blank means not supplied, not a confirmed negative decision. */
export function parseServiceAsaEditorialField(key:ServiceAsaEditorialField,value:unknown) {
  const {label,max}=SERVICE_ASA_EDITORIAL_FIELDS[key];
  if(typeof value!=="string"||/[\r\n\t]/u.test(value.trim())||value.trim().length>max)
    throw new Error(`${label}: indique una sola línea, de hasta ${max} caracteres.`);
  const result=value.trim();
  if(key==="service.paymentType"&&result&&!["Pago único","Pagos parciales"].includes(result))
    throw new Error("Seleccione una forma de pago: pago único o pagos parciales.");
  return result;
}
