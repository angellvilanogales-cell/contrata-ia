import { createHash } from "node:crypto";
import type { UniversalEvidenceRecord } from "../lb52/UniversalEvidenceWorkspace";
import type { UniversalSupplyAsaPlannedModificationDecision } from "../../../domain/expediente/UniversalExpedienteDomains";
import { evaluatePlannedModification } from "./PlannedModificationEngine";

const regimePath = "execution.plannedModificationRegime";
const amountPath = "economic.modificationAmountExVatCents";
const estimatedPath = "economic.legalEstimatedValueCents";
const methodPath = "economic.estimatedValueCalculationMethod";
const validated = (record: UniversalEvidenceRecord, key: string) => {
  const field = record.fields[key];
  return field?.status === "HUMAN_VALIDATED" && field.humanValidated ? field.value : undefined;
};
const needsCause = {
  kind: "DA33_NEEDS_UP" as const,
  description: "Ampliación del suministro cuando las necesidades reales superen las estimadas durante la vigencia del contrato.",
  scope: "Solo se incrementarán unidades de las referencias incluidas en el catálogo, a los precios unitarios adjudicados",
  objectiveTrigger: "La unidad responsable acreditará las necesidades adicionales mediante la previsión de pedidos y el saldo disponible del presupuesto máximo",
  limits: [
    "No se incorporarán nuevas referencias ni se alterará la naturaleza global del contrato",
    "El expediente de modificación deberá tramitarse antes de agotar el presupuesto máximo inicialmente aprobado y se reservará el crédito necesario",
  ],
};
const procedure = "Informe motivado de la persona responsable del contrato, reserva de crédito y fiscalización cuando proceda, audiencia de la contratista y acuerdo del órgano de contratación antes de agotar el presupuesto máximo. La modificación se formalizará y publicará conforme a la LCSP.";

export function supplyNeedsModificationProposal(record: UniversalEvidenceRecord) {
  const current = record.fields[regimePath]?.value as UniversalSupplyAsaPlannedModificationDecision | undefined;
  if (validated(record, "contractType") !== "SUPPLY" || validated(record, "economic.needsBasedContractDa33") !== true ||
      typeof current === "string" || current?.other?.applicable ||
      Object.values(record.fields).some(field => field.status === "SOURCE_CONFLICT" &&
        [regimePath, amountPath, estimatedPath, methodPath, "modificationPercent"].includes(field.key))) return undefined;

  const base = validated(record, "baseTenderBudgetCents");
  const previousEstimated = validated(record, estimatedPath);
  const previousAmount = validated(record, amountPath) ?? 0;
  if (typeof base !== "number" || !Number.isSafeInteger(base) || base <= 0 ||
      typeof previousEstimated !== "number" || !Number.isSafeInteger(previousEstimated) ||
      typeof previousAmount !== "number" || !Number.isSafeInteger(previousAmount) || previousAmount < 0 ||
      previousEstimated - previousAmount < base) return undefined;

  const components = ["economic.initialEstimatedValueBaseCents", "economic.extensionAmountExVatCents",
    "economic.optionsAmountExVatCents", "economic.otherEstimatedValueComponentsCents"].map(key => validated(record, key));
  if (components.every((value): value is number => typeof value === "number") &&
      components.reduce((total, value) => total + value, 0) + previousAmount !== previousEstimated) return undefined;
  const previousPercent = previousAmount / base * 100;
  const percent = previousPercent > 0 && previousPercent <= 20 ? Math.max(1, Math.round(previousPercent)) : 10;
  const limit = validated(record, "procedure") === "ABIERTO_SIMPLIFICADO_ABREVIADO" ? 6_000_000 : null;
  const limits = [needsCause.scope, needsCause.objectiveTrigger, ...needsCause.limits];
  const terms = { base, previousEstimated, previousAmount, limit, current, method: validated(record, methodPath) };
  const seal = createHash("sha256").update(JSON.stringify(terms)).digest("hex");
  return { base, previousEstimated, previousAmount, limit, percent, limits, procedure, seal };
}

export function confirmSupplyNeedsModification(record: UniversalEvidenceRecord, percent: unknown, seal: unknown) {
  const proposal = supplyNeedsModificationProposal(record);
  if (!proposal || seal !== proposal.seal) throw new Error("Los datos del expediente han cambiado. Recargue la propuesta antes de confirmarla.");
  if (typeof percent !== "number" || !Number.isInteger(percent) || percent <= 0 || percent > 20) {
    throw new Error("Indique un porcentaje entero entre el 1 % y el 20 %.");
  }
  const amount = Math.round(proposal.base * percent / 100);
  if (amount <= 0) throw new Error("El porcentaje debe dar un importe positivo.");
  const estimated = proposal.previousEstimated - proposal.previousAmount + amount;
  if (proposal.limit !== null && estimated >= proposal.limit) {
    throw new Error("El nuevo valor estimado alcanza o supera 60.000 € sin IVA. Reduzca el porcentaje si es suficiente para la necesidad o revise el procedimiento de adjudicación.");
  }

  const decision = evaluatePlannedModification({
    contractType: "SUPPLY", needsBasedContractDa33: true, planned: true,
    planningBaseExVatCents: proposal.base, maximumAggregatePercent: percent,
    declaredEstimatedValueExVatCents: estimated, causes: [needsCause], procedure,
    altersGlobalNature: false, introducesNewUnitPrices: false,
  });
  const current = record.fields[regimePath]?.value as UniversalSupplyAsaPlannedModificationDecision | undefined;
  const method = validated(record, methodPath);
  return {
    modificationPercent: decision.modificationPercent,
    [amountPath]: amount,
    [estimatedPath]: estimated,
    [regimePath]: { ...decision.structuredRegime,
      needsDa33: { ...decision.structuredRegime.needsDa33,
        limits: [...decision.structuredRegime.needsDa33.limits, procedure],
      },
      ...(current?.budgetStability?.applicable ? { budgetStability: current.budgetStability } : {}),
    },
    "execution.plannedModificationJustification": decision.justification,
    "execution.plannedModificationProcedure": decision.procedure,
    "execution.plannedModificationNoNewUnitPrices": decision.noNewUnitPrices,
    "execution.plannedModificationValueEstimatedTreatment": decision.estimatedValueTreatment,
    ...(typeof method === "string" && /modificaciones previstas:\s*\d+(?=;)/i.test(method)
      ? { [methodPath]: method.replace(/(modificaciones previstas:\s*)\d+(?=;)/i, (_, prefix: string) => prefix + amount) } : {}),
  };
}
