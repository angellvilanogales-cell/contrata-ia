import { evaluateDataProtectionSecurity, type DataProtectionSecurityInput } from "./DataProtectionSecurityEngine";
export const SUPPLY_GUIDED_DATA_FACTS="supply.guidedDataFacts";
const textFields=["scenarioJustification","processingPurpose","personalDataCategories","dataSubjectCategories","processingOperations","confidentialityRegime","returnOrDeletionRegime","serverLocationRegime","subprocessorRegime","internationalTransferRegime","ensConformityEvidence","securityMeasuresRegime","incidentAndContinuityRegime","securityContactRegime"] as const;
const boolFields=["specialCategoryOrCriminalData","processorAgreementIncluded","serversOrAssociatedServices","subprocessorsForeseen","internationalTransfers","systemsSupportPublicService","ensApplicable"] as const;
export function assertSupplyGuidedDataFacts(value:unknown):asserts value is DataProtectionSecurityInput {
 if(!value||typeof value!=="object"||Array.isArray(value))throw Error("Datos y seguridad: se requieren los hechos estructurados del paso 7.");
 const row=value as Record<string,unknown>;
 if(!["NO_ACCESS","INCIDENTAL_ACCESS","PROCESSOR"].includes(String(row.dataScenario)))throw Error("Datos y seguridad: seleccione un escenario válido.");
 for(const key of textFields)if(typeof row[key]!=="string"||String(row[key]).length>12000)throw Error("Datos y seguridad: revise el campo "+key+".");
 for(const key of boolFields)if(typeof row[key]!=="boolean")throw Error("Datos y seguridad: confirme expresamente "+key+".");
 if(row.ensApplicable===true&&!["BASIC","MEDIUM","HIGH"].includes(String(row.ensCategory))||row.ensApplicable===false&&row.ensCategory!=="")throw Error("Datos y seguridad: la categoría ENS debe corresponder a su aplicación expresamente validada.");
 if(row.dataScenario!=="PROCESSOR"&&(row.serversOrAssociatedServices||row.subprocessorsForeseen||row.internationalTransfers||row.specialCategoryOrCriminalData))throw Error("Datos y seguridad: no deben declararse decisiones de encargo si no existe tratamiento por cuenta del responsable.");
 if(row.internationalTransfers===true&&row.dataScenario!=="PROCESSOR")throw Error("Datos y seguridad: revise la transferencia internacional.");
 evaluateDataProtectionSecurity(row as unknown as DataProtectionSecurityInput);
}
