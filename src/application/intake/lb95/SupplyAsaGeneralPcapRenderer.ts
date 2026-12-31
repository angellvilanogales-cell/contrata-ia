import { applyEqualPayLegalOverlay, supplyEqualPayDecision } from "../lb105/EqualPayLegalOverlay";
import { applySupplyAsaAnnexEditorialEntries } from "./SupplyAsaAnnexEditorial";
import { applyDocumentTypographyEntries, auditDocumentHyphenationEntries } from "../lb105/DocumentTypography";
import { JDA_SUPPLY_ASA_2026 } from "../../../domain/documentModel/JdaSupplyAsaOctober2026Model";
import { readOdtZip, writeOdtZip } from "../lb23/OdtPackageCodec";
import { bindOctober2026Pcap } from "./JdaSupplyAsaOctober2026";
import { normalizeSupplyDocumentaryText } from "../lb94/SupplyDocumentaryText";
import { createHash } from "node:crypto";
import type { UniversalSupplyAsaPlannedModificationDecision } from "../../../domain/expediente/UniversalExpedienteDomains";
import type { UniversalEvidenceRecord } from "../lb52/UniversalEvidenceWorkspace";
import { UniversalOdtProductionRenderer, computeOdtStyleFingerprint, type UniversalEditableTemplateBinaryStore, type UniversalOdtRendererConfiguration, type UniversalTemplateValueFormatter } from "../lb23/UniversalOdtProductionRenderer";
import { JDA_SUPPLY_ASA_LB34_EDITABLE_ASSET, JDA_SUPPLY_ASA_LB34_MAPPING_PROFILE, JDA_SUPPLY_ASA_LB34_RENDERER_CONFIGURATION, JDA_SUPPLY_ASA_LB34_PHYSICAL_BINDINGS, FERRETERIA_PLANNED_MODIFICATION_PROFILE_ID } from "../lb34/JuntaSupplyAsaModificationSection";
import { auditJdaSupplyAsaRenderedOdt } from "../lb35/JuntaSupplyAsaAnexoIResidualAudit";
import { completeSupplyAsaAnnexIResidualFields } from "./SupplyAsaAnnexIResidualCompletion";

export interface SupplyAsaGeneralPcapResult {
  ready: boolean;
  document: null | {
    kind: "PCAP";
    fileName: string;
    bytes: Uint8Array;
    sha256: string;
    templateId: string;
    renderedStyleFingerprint: string;
  };
  blockers: readonly string[];
  humanValidationRequired: true;
}

function xmlEscape(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\"/g, "&quot;").replace(/'/g, "&apos;");
}

function decision(value: unknown, fieldKey: string): UniversalSupplyAsaPlannedModificationDecision {
  if (value === FERRETERIA_PLANNED_MODIFICATION_PROFILE_ID) {
    return {
      budgetStability: { applicable: true, maximumPercent: 20 },
      needsDa33: { applicable: true, maximumPercent: 20, limits: [
        "Aumento exclusivamente de unidades de referencias ya incluidas, manteniendo objeto y precios unitarios adjudicados; no podrán incorporarse nuevos artículos ni nuevos precios unitarios.",
        "La modificación debe tramitarse antes de agotarse el presupuesto máximo y exige reservar el crédito necesario.",
      ] },
      other: { applicable: false, description: "No procede.", maximumPercent: 0, limits: [] },
    };
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error(`${fieldKey}: se requiere una decisión estructurada de modificaciones previstas.`);
  const raw = value as Record<string, unknown>;
  const stability = raw.budgetStability as Record<string, unknown> | undefined;
  const da33 = raw.needsDa33 as Record<string, unknown> | undefined;
  const other = raw.other as Record<string, unknown> | undefined;
  const boolean = (v: unknown, label: string) => { if (typeof v !== "boolean") throw new Error(`${fieldKey}: ${label} debe ser booleano.`); return v; };
  const percent = (v: unknown, label: string) => { if (!Number.isFinite(v) || Number(v) < 0 || Number(v) > 20) throw new Error(`${fieldKey}: ${label} debe estar entre 0 y 20 %.`); return Number(v); };
  const limits = (v: unknown, label: string) => { if (!Array.isArray(v) || !v.every(item => typeof item === "string" && item.trim())) throw new Error(`${fieldKey}: ${label} debe ser una lista textual.`); return (v as string[]).map(item => item.trim()); };
  if (!stability || !da33 || !other) throw new Error(`${fieldKey}: faltan budgetStability, needsDa33 u other.`);
  const result: UniversalSupplyAsaPlannedModificationDecision = {
    budgetStability: { applicable: boolean(stability.applicable, "budgetStability.applicable"), maximumPercent: percent(stability.maximumPercent, "budgetStability.maximumPercent") },
    needsDa33: { applicable: boolean(da33.applicable, "needsDa33.applicable"), maximumPercent: percent(da33.maximumPercent, "needsDa33.maximumPercent"), limits: limits(da33.limits ?? [], "needsDa33.limits") },
    other: { applicable: boolean(other.applicable, "other.applicable"), description: typeof other.description === "string" ? other.description.trim() : "", maximumPercent: percent(other.maximumPercent, "other.maximumPercent"), limits: limits(other.limits ?? [], "other.limits") },
  };
  for (const [name, item] of Object.entries({ budgetStability: result.budgetStability, needsDa33: result.needsDa33, other: result.other })) {
    if (!item.applicable && item.maximumPercent !== 0) throw new Error(`${fieldKey}: ${name}.maximumPercent debe ser 0 cuando la causa no sea aplicable.`);
  }
  if (result.needsDa33.applicable && result.needsDa33.limits.length === 0) throw new Error(`${fieldKey}: DA 33.ª aplicable exige límites expresos.`);
  if (result.other.applicable && (!result.other.description || result.other.limits.length === 0)) throw new Error(`${fieldKey}: otra modificación aplicable exige descripción y límites.`);
  return result;
}

const stabilityPercent: UniversalTemplateValueFormatter = (value, fieldKey) => {
  const d = decision(value, fieldKey);
  return `<text:p text:style-name="P55">-<text:tab/>Porcentaje máximo del precio del contrato al que pueda afectar: <text:span text:style-name="Fuente_20_de_20_párrafo_20_predeter."><text:span text:style-name="T1371">${d.budgetStability.applicable ? d.budgetStability.maximumPercent : 0}</text:span></text:span><text:span text:style-name="Fuente_20_de_20_párrafo_20_predeter."><text:span text:style-name="T1376"></text:span></text:span> %</text:p>`;
};
const da33Cause: UniversalTemplateValueFormatter = (value, fieldKey) => {
  const d = decision(value, fieldKey);
  const text = d.needsDa33.applicable ? "Mayores necesidades reales respecto de las estimadas inicialmente, en contrato de suministro en función de las necesidades conforme a la disposición adicional 33.ª LCSP." : "No procede modificación por mayores necesidades conforme a la disposición adicional 33.ª LCSP.";
  return `<text:p text:style-name="P41"><text:span text:style-name="T1599"><text:sequence text:ref-name="refmodif1" text:name="modif" text:formula="ooow:modif+1" style:num-format="1">2</text:sequence></text:span><text:span text:style-name="T1599">. </text:span><text:span text:style-name="T1600">${xmlEscape(text)}</text:span><text:span text:style-name="T1601"></text:span></text:p>`;
};
const da33Limits: UniversalTemplateValueFormatter = (value, fieldKey) => {
  const d = decision(value, fieldKey);
  const lines = d.needsDa33.applicable ? [...d.needsDa33.limits, `Porcentaje máximo de incremento: ${d.needsDa33.maximumPercent} %.`] : ["No procede."];
  return lines.map((line, index) => `<text:p text:style-name="${index === 0 ? "P176" : "P177"}"><text:span text:style-name="${index === 0 ? "T875" : "T896"}">-<text:tab/></text:span><text:span text:style-name="Fuente_20_de_20_párrafo_20_predeter."><text:span text:style-name="T1377">${xmlEscape(line)}</text:span></text:span></text:p>`).join("");
};
const otherCause: UniversalTemplateValueFormatter = (value, fieldKey) => {
  const d = decision(value, fieldKey);
  const text = d.other.applicable ? d.other.description : "Otras causas de modificación previstas: No procede.";
  return `<text:p text:style-name="P229"><text:span text:style-name="Fuente_20_de_20_párrafo_20_predeter."><text:span text:style-name="T1526"><text:sequence text:ref-name="refmodif2" text:name="modif" text:formula="ooow:modif+1" style:num-format="1">3</text:sequence></text:span></text:span><text:span text:style-name="Fuente_20_de_20_párrafo_20_predeter."><text:span text:style-name="T1526">. </text:span></text:span><text:span text:style-name="Fuente_20_de_20_párrafo_20_predeter."><text:span text:style-name="T1530">${xmlEscape(text)}</text:span></text:span></text:p>`;
};
const otherLimits: UniversalTemplateValueFormatter = (value, fieldKey) => {
  const d = decision(value, fieldKey);
  const lines = d.other.applicable ? [...d.other.limits, `Porcentaje máximo: ${d.other.maximumPercent} %.`] : ["No procede."];
  return lines.map((line, index) => `<text:p text:style-name="${index === 0 ? "P176" : "P177"}"><text:span text:style-name="${index === 0 ? "T875" : "T896"}">-<text:tab/></text:span><text:span text:style-name="Fuente_20_de_20_párrafo_20_predeter."><text:span text:style-name="T1377">${xmlEscape(line)}</text:span></text:span></text:p>`).join("");
};

const EU_FUNDS_TEMPLATE_ID = "JDA-PCAP-SUPPLY-ASA-EU_FUNDS-2025-12-17";
const EU_STABILITY_ORIGINAL = '<text:p text:style-name="P62">-<text:tab/>Porcentaje máximo del precio del contrato al que pueda afectar: <text:span text:style-name="Fuente_20_de_20_párrafo_20_predeter."><text:span text:style-name="T1822">_</text:span></text:span><text:span text:style-name="Fuente_20_de_20_párrafo_20_predeter."><text:span text:style-name="T1827">______</text:span></text:span> %</text:p>';
const EU_DA33_CAUSE_ORIGINAL = '<text:p text:style-name="P48"><text:span text:style-name="T1995"><text:sequence text:ref-name="refmodif2" text:name="modif" text:formula="ooow:modif+1" style:num-format="1">3</text:sequence></text:span><text:span text:style-name="T1995">. </text:span><text:span text:style-name="T1996">_______</text:span><text:span text:style-name="T1997">(Indicar causa de modificación).</text:span></text:p>';
const EU_DA33_LIMITS_ORIGINAL = '<text:p text:style-name="P202"><text:span text:style-name="T1159">-<text:tab/></text:span><text:span text:style-name="Fuente_20_de_20_párrafo_20_predeter."><text:span text:style-name="T1828">_________</text:span></text:span></text:p><text:p text:style-name="P203"><text:span text:style-name="T1183">-<text:tab/></text:span><text:span text:style-name="Fuente_20_de_20_párrafo_20_predeter."><text:span text:style-name="T1828">_________</text:span></text:span></text:p>';
const EU_OTHER_CAUSE_ORIGINAL = '<text:p text:style-name="P266"><text:span text:style-name="Fuente_20_de_20_párrafo_20_predeter."><text:span text:style-name="T1907"><text:sequence text:ref-name="refmodif3" text:name="modif" text:formula="ooow:modif+1" style:num-format="1">4</text:sequence></text:span></text:span><text:span text:style-name="Fuente_20_de_20_párrafo_20_predeter."><text:span text:style-name="T1907">. </text:span></text:span><text:span text:style-name="Fuente_20_de_20_párrafo_20_predeter."><text:span text:style-name="T1913">_______ (Indicar causa de modificación).</text:span></text:span></text:p>';
const EU_OTHER_LIMITS_ORIGINAL = '<text:p text:style-name="P202"><text:span text:style-name="T1159">-<text:tab/></text:span><text:span text:style-name="Fuente_20_de_20_párrafo_20_predeter."><text:span text:style-name="T1828">_________</text:span></text:span></text:p><text:p text:style-name="P203"><text:span text:style-name="Fuente_20_de_20_párrafo_20_predeter."><text:span text:style-name="T1915">-<text:tab/></text:span></text:span><text:span text:style-name="Fuente_20_de_20_párrafo_20_predeter."><text:span text:style-name="T1314">_________</text:span></text:span></text:p>';

const euBindings: readonly import("../lb23/UniversalOdtProductionRenderer").UniversalOdtPhysicalSlotBinding[] = JDA_SUPPLY_ASA_LB34_PHYSICAL_BINDINGS.map(binding => {
  const base = { ...binding, anchorMode: "STYLE_NAME_AGNOSTIC" as const };
  if (binding.slotId === "pcap.anexoI.8.condicionesEspeciales") return { ...base, anchorContextBefore: "las condiciones especiales de ejecución de entre las que enumera" };
  if (binding.slotId === "pcap.anexoI.1C.da33") return { ...base, anchorContextBefore: "importe máximo de las nuevas necesidades." };
  if (binding.slotId === "pcap.anexoI.2C.sistemaPrecio") return { ...base, anchorContextBefore: "El precio del contrato podrá formularse" };
  const exact = {
    "pcap.anexoI.14.estabilidad.porcentaje": EU_STABILITY_ORIGINAL,
    "pcap.anexoI.14.da33.causa": EU_DA33_CAUSE_ORIGINAL,
    "pcap.anexoI.14.da33.limites": EU_DA33_LIMITS_ORIGINAL,
    "pcap.anexoI.14.otras.causa": EU_OTHER_CAUSE_ORIGINAL,
    "pcap.anexoI.14.otras.limites": EU_OTHER_LIMITS_ORIGINAL,
  }[binding.slotId];
  return exact ? { ...binding, xmlToken: exact, anchorMode: "EXACT" as const } : base;
});

const euStabilityPercent: UniversalTemplateValueFormatter = (value, fieldKey) => {
  const d = decision(value, fieldKey);
  return EU_STABILITY_ORIGINAL.replace('<text:span text:style-name="T1822">_</text:span>', `<text:span text:style-name="T1822">${d.budgetStability.applicable ? d.budgetStability.maximumPercent : 0}</text:span>`).replace('<text:span text:style-name="T1827">______</text:span>', '<text:span text:style-name="T1827"></text:span>');
};
const euDa33Cause: UniversalTemplateValueFormatter = (value, fieldKey) => {
  const d = decision(value, fieldKey);
  const text = d.needsDa33.applicable ? "Mayores necesidades reales respecto de las estimadas inicialmente, en contrato de suministro en función de las necesidades conforme a la disposición adicional 33.ª LCSP." : "No procede modificación por mayores necesidades conforme a la disposición adicional 33.ª LCSP.";
  return `<text:p text:style-name="P48"><text:span text:style-name="T1995"><text:sequence text:ref-name="refmodif2" text:name="modif" text:formula="ooow:modif+1" style:num-format="1">3</text:sequence></text:span><text:span text:style-name="T1995">. </text:span><text:span text:style-name="T1996">${xmlEscape(text)}</text:span><text:span text:style-name="T1997"></text:span></text:p>`;
};
const euDa33Limits: UniversalTemplateValueFormatter = (value, fieldKey) => {
  const d = decision(value, fieldKey);
  const lines = d.needsDa33.applicable ? [...d.needsDa33.limits, `Porcentaje máximo de incremento: ${d.needsDa33.maximumPercent} %.`] : ["No procede."];
  return lines.map((line, index) => `<text:p text:style-name="${index === 0 ? "P202" : "P203"}"><text:span text:style-name="${index === 0 ? "T1159" : "T1183"}">-<text:tab/></text:span><text:span text:style-name="Fuente_20_de_20_párrafo_20_predeter."><text:span text:style-name="T1828">${xmlEscape(line)}</text:span></text:span></text:p>`).join("");
};
const euOtherCause: UniversalTemplateValueFormatter = (value, fieldKey) => {
  const d = decision(value, fieldKey);
  const text = d.other.applicable ? d.other.description : "Otras causas de modificación previstas: No procede.";
  return `<text:p text:style-name="P266"><text:span text:style-name="Fuente_20_de_20_párrafo_20_predeter."><text:span text:style-name="T1907"><text:sequence text:ref-name="refmodif3" text:name="modif" text:formula="ooow:modif+1" style:num-format="1">4</text:sequence></text:span></text:span><text:span text:style-name="Fuente_20_de_20_párrafo_20_predeter."><text:span text:style-name="T1907">. </text:span></text:span><text:span text:style-name="Fuente_20_de_20_párrafo_20_predeter."><text:span text:style-name="T1913">${xmlEscape(text)}</text:span></text:span></text:p>`;
};
const euOtherLimits: UniversalTemplateValueFormatter = (value, fieldKey) => {
  const d = decision(value, fieldKey);
  const lines = d.other.applicable ? [...d.other.limits, `Porcentaje máximo: ${d.other.maximumPercent} %.`] : ["No procede."];
  return lines.map((line, index) => index === 0
    ? `<text:p text:style-name="P202"><text:span text:style-name="T1159">-<text:tab/></text:span><text:span text:style-name="Fuente_20_de_20_párrafo_20_predeter."><text:span text:style-name="T1828">${xmlEscape(line)}</text:span></text:span></text:p>`
    : `<text:p text:style-name="P203"><text:span text:style-name="Fuente_20_de_20_párrafo_20_predeter."><text:span text:style-name="T1915">-<text:tab/></text:span></text:span><text:span text:style-name="Fuente_20_de_20_párrafo_20_predeter."><text:span text:style-name="T1314">${xmlEscape(line)}</text:span></text:span></text:p>`).join("");
};

const singleCostCriterion: UniversalTemplateValueFormatter = (value, fieldKey) => {
  if (!Array.isArray(value) || value.length <= 1) {
    return JDA_SUPPLY_ASA_LB34_RENDERER_CONFIGURATION.formattersBySlotId!["pcap.anexoI.7.criterios"]!(value, fieldKey);
  }
  if (value.some(row => typeof row?.nombre !== "string" || !row.nombre.trim() ||
    !Number.isInteger(row.ponderacion) || row.ponderacion <= 0 ||
    row.evaluableMedianteFormula !== true || typeof row.formulaOrMethod !== "string" || !row.formulaOrMethod.trim()) ||
    value.reduce((sum, row) => sum + row.ponderacion, 0) !== 100) {
    throw new Error(`${fieldKey}: los criterios deben sumar 100 puntos y disponer de una fórmula validada para el procedimiento abreviado.`);
  }
  return "No";
};

export const JDA_SUPPLY_ASA_LB95_RENDERER_CONFIGURATION: UniversalOdtRendererConfiguration = {
  bindingsByTemplateId: {
    ...JDA_SUPPLY_ASA_LB34_RENDERER_CONFIGURATION.bindingsByTemplateId,
    [EU_FUNDS_TEMPLATE_ID]: euBindings,
  },
  formattersBySlotId: {
    ...JDA_SUPPLY_ASA_LB34_RENDERER_CONFIGURATION.formattersBySlotId,
    "pcap.anexoI.7.criterios": singleCostCriterion,
    "pcap.anexoI.14.estabilidad.porcentaje": stabilityPercent,
    "pcap.anexoI.14.da33.causa": da33Cause,
    "pcap.anexoI.14.da33.limites": da33Limits,
    "pcap.anexoI.14.otras.causa": otherCause,
    "pcap.anexoI.14.otras.limites": otherLimits,
  },
  formattersByTemplateId: {
    [EU_FUNDS_TEMPLATE_ID]: {
      "pcap.anexoI.14.estabilidad.porcentaje": euStabilityPercent,
      "pcap.anexoI.14.da33.causa": euDa33Cause,
      "pcap.anexoI.14.da33.limites": euDa33Limits,
      "pcap.anexoI.14.otras.causa": euOtherCause,
      "pcap.anexoI.14.otras.limites": euOtherLimits,
    },
  },
};

function validated(record: UniversalEvidenceRecord, fieldKey: string): unknown {
  if (fieldKey === "lots.noDivisionJustification" && record.fields["lots.divisionIntoLots"]?.value === true) return "No procede: el contrato se divide en lotes.";
  const field = record.fields[fieldKey];
  if (!field) throw new Error(`Falta evidencia PCAP para ${fieldKey}.`);
  if (field.status === "SOURCE_CONFLICT" || field.status === "PENDING") throw new Error(`${fieldKey} está ${field.status}.`);
  if (field.status !== "NOT_APPLICABLE" && (field.status !== "HUMAN_VALIDATED" || field.humanValidated !== true)) throw new Error(`${fieldKey} requiere validación humana expresa.`);
  if (field.status === "NOT_APPLICABLE") throw new Error(`${fieldKey} es obligatorio para el modelo oficial ASA y no admite NOT_APPLICABLE.`);
  return field.value;
}

export function supplyAsaPcapRequiredFieldPaths(): readonly string[] {
  return [...new Set(JDA_SUPPLY_ASA_LB34_MAPPING_PROFILE.slots.filter(slot => slot.required).map(slot => slot.fieldKey))];
}

export async function renderSupplyAsaGeneralPcap(input: { record: UniversalEvidenceRecord; templateStore: UniversalEditableTemplateBinaryStore }): Promise<SupplyAsaGeneralPcapResult> {
  const blockers: string[] = [];
  try {
    const values = JDA_SUPPLY_ASA_LB34_MAPPING_PROFILE.slots.map(slot => {
      const current = validated(input.record, slot.fieldKey);
      return { slotId: slot.slotId,
        value: typeof current === "string" ? normalizeSupplyDocumentaryText(current) : current,
        sourceFieldKey: slot.fieldKey };
    });
    const funding = String(validated(input.record, "economic.fundingSource"));
    const model=funding==="EU_FUNDS"?JDA_SUPPLY_ASA_2026.EU_FUNDS:funding==="AUTOFINANCED"?JDA_SUPPLY_ASA_2026.AUTOFINANCED:undefined;
    if(!model)throw new Error("Confirme la financiación antes de seleccionar el modelo oficial de suministro.");
    const source=await input.templateStore.get(model.templateId);
    if(!source || createHash("sha256").update(source.bytes).digest("hex")!==model.sha256)throw new Error("El ODT oficial de octubre de 2026 no está disponible con la huella registrada.");
    const part=readOdtZip(source.bytes).find(x=>x.name==="content.xml");
    if(!part)throw new Error("El ODT oficial no contiene content.xml.");
    const old = funding==="EU_FUNDS"?euBindings:JDA_SUPPLY_ASA_LB34_PHYSICAL_BINDINGS;
    const available={...JDA_SUPPLY_ASA_LB95_RENDERER_CONFIGURATION.formattersBySlotId, ...(funding==="EU_FUNDS"?JDA_SUPPLY_ASA_LB95_RENDERER_CONFIGURATION.formattersByTemplateId?.[EU_FUNDS_TEMPLATE_ID]:{})};
    const october=bindOctober2026Pcap(Buffer.from(part.bytes).toString("utf8"),old,available);
    const asset={...JDA_SUPPLY_ASA_LB34_EDITABLE_ASSET,templateId:model.templateId,sourceId:model.sourceId,contentHash:`sha256:${model.sha256}`,styleFingerprint:model.styleFingerprint};
    const renderer=new UniversalOdtProductionRenderer({async get(id){return id===model.templateId?source:null;}},{
      bindingsByTemplateId:{[model.templateId]:october.bindings},formattersBySlotId:{...available,...october.bySlot},
    });
    const rendered = await renderer.render({ asset, values });
    const locations=validated(input.record,"technical.executionLocations");
    if(!Array.isArray(locations)||!locations.length||typeof locations[0]!=="string"||!locations[0].trim())throw new Error("technical.executionLocations: falta una localidad o lugar concreto para el encabezado del Anexo I.");
    const decisions = validated(input.record, "administrative.pcapAnnexIResidualDecisions");
    const payment = input.record.fields["execution.paymentRegime"];
    if (!payment?.humanValidated || payment.status !== "HUMAN_VALIDATED" || typeof payment.value !== "string") {
      throw new Error("Paso 5 · Ejecución: valide la modalidad de pago antes de preparar el PCAP.");
    }
    const warranty = input.record.fields["guarantees.warrantyPeriodRegime"];
    const budget = input.record.fields["economic.initialPblVatIncludedCents"];
    const annex = {
      ...(decisions as Record<string, unknown>),
      ...(warranty?.humanValidated && warranty.status === "HUMAN_VALIDATED" && typeof warranty.value === "string" && warranty.value.trim()
        ? { warrantyTerm: warranty.value.trim() } : {}),
      ...(budget?.humanValidated && budget.status === "HUMAN_VALIDATED" && typeof budget.value === "number" && Number.isSafeInteger(budget.value)
        ? { totalAmount: new Intl.NumberFormat("es-ES", { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping:"always" }).format(budget.value / 100) } : {}),
    };
    const completed = completeSupplyAsaAnnexIResidualFields(rendered.bytes, annex, {
      title:normalizeSupplyDocumentaryText(String(validated(input.record,"object"))),caseId:input.record.caseId,locality:normalizeSupplyDocumentaryText(locations[0].trim()),
      cpv:String(validated(input.record,"cpvMain")),
    }, funding === "EU_FUNDS" ? true : funding === "AUTOFINANCED" ? false : undefined,
      payment.value, input.record);
    const residual = auditJdaSupplyAsaRenderedOdt(completed.bytes, true);
    if (!residual.ready) throw new Error(`Auditoría residual PCAP: ${residual.blockers.join(" ")}`);
    // Source and legal materialization have already passed the official-model
    // guards. Disable hyphenation only on the final editable copy.
    const finalEntries = applyDocumentTypographyEntries(applySupplyAsaAnnexEditorialEntries(applyEqualPayLegalOverlay(readOdtZip(completed.bytes),"SUPPLY",model.sha256,supplyEqualPayDecision(input.record))), ["Text_20_body","Normal"]);
    const typographyBlockers=auditDocumentHyphenationEntries(finalEntries);
    if(typographyBlockers.length)throw new Error(typographyBlockers.join(" "));
    const bytes=writeOdtZip(finalEntries);
    return {
      ready: true,
      document: {
        kind: "PCAP",
        fileName: `PCAP_${input.record.caseId.replaceAll("/", "-")}.odt`,
        bytes,
        sha256: createHash("sha256").update(bytes).digest("hex"),
        templateId: asset.templateId,
        renderedStyleFingerprint: computeOdtStyleFingerprint(finalEntries),
      },
      blockers: [],
      humanValidationRequired: true,
    };
  } catch (error) {
    blockers.push(error instanceof Error ? error.message : String(error));
    return { ready: false, document: null, blockers, humanValidationRequired: true };
  }
}
