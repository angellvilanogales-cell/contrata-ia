import type { EvidenceField } from "../../../domain/expediente/EvidenceField";

function numberValue(value: unknown): number {
  if (typeof value === "number") return value;
  if (typeof value !== "string" || !value.trim()) return NaN;
  return Number(value.trim().replaceAll(".", "").replace(",", "."));
}

export function sumSupplyCatalogueCents(value: unknown): number | undefined {
  if (!Array.isArray(value) || !value.length) return undefined;
  let total = 0;
  for (const row of value) {
    const quantity = numberValue(row?.quantity ?? row?.cantidad);
    const price = numberValue(row?.unitPriceCents);
    const amount = quantity * price;
    if (quantity <= 0 || price <= 0 || !Number.isSafeInteger(price) || !Number.isSafeInteger(amount)) return undefined;
    total += amount;
  }
  return Number.isSafeInteger(total) ? total : undefined;
}

export function supplyCatalogueBudget(fields: Readonly<Record<string, EvidenceField<unknown>>>) {
  const validated = (key: string) => {
    const field = fields[key];
    return field?.status === "HUMAN_VALIDATED" && field.humanValidated ? field.value : undefined;
  };
  if (validated("contractType") !== "SUPPLY") return undefined;
  const rows = fields["economic.unitPrices"];
  if (rows?.status === "SOURCE_CONFLICT") return undefined;
  const net = sumSupplyCatalogueCents(rows?.value);
  if (net === undefined) return undefined;
  const vatRate = validated("economic.vatPercent");
  const previousNet = validated("baseTenderBudgetCents");
  const previousGross = validated("economic.initialPblVatIncludedCents");
  const explicitRates = (rows!.value as {vatPercent?: number | string | null}[])
    .filter(row => row?.vatPercent != null && row.vatPercent !== "")
    .map(row => numberValue(row.vatPercent));
  const usableVat = typeof vatRate === "number" && Number.isInteger(vatRate) && vatRate >= 0 && vatRate <= 100;
  const incompatibleVat = usableVat && explicitRates.some(rate => rate !== vatRate);
  const gross = usableVat && !incompatibleVat ? net + Math.round(net * vatRate / 100) : undefined;
  const differs = typeof previousNet === "number" && (previousNet !== net ||
    (gross !== undefined && typeof previousGross === "number" && previousGross !== gross));
  return { net, gross, previousNet: typeof previousNet === "number" ? previousNet : undefined,
    previousGross: typeof previousGross === "number" ? previousGross : undefined,
    vatRate: usableVat ? vatRate : undefined, vatRates: [...new Set(explicitRates)], rowsValidated: Boolean(validated("economic.unitPrices")),
    differs, incompatibleVat, valuationMethod: validated("economic.estimatedValueCalculationMethod") };
}
