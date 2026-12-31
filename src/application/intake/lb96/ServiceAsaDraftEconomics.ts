export type ServicePriceComponent = {
  label: string;
  mode: "FIXED" | "UNIT";
  // Positive integer cents. For UNIT the component amount must equal quantity × rate.
  amountCents: number;
  paymentCondition: string;
  quantity?: number;
  rateCents?: number;
  unit?: string;
};
const positive = (v: unknown): v is number => typeof v === "number" && Number.isSafeInteger(v) && v > 0;
const string = (v: unknown): v is string => typeof v === "string" && !!v.trim() && v.length <= 1800;

export function parseServicePriceComponents(value: unknown): readonly ServicePriceComponent[] {
  if (!Array.isArray(value) || !value.length || value.length > 12) throw new Error("Indique entre una y doce prestaciones con su sistema de precio y condición de pago.");
  const found = new Set<string>();
  return value.map((raw: unknown) => {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new Error("Cada prestación debe ser una fila estructurada.");
    const row = raw as Record<string, unknown>;
    if (!string(row.label) || row.label.length > 180 || !string(row.paymentCondition) || !positive(row.amountCents)) {
      throw new Error("Cada prestación exige denominación, importe positivo en céntimos y condición de pago.");
    }
    const label=row.label.trim();
    const key=label.toLocaleLowerCase("es-ES");
    if (found.has(key)) throw new Error("Las prestaciones no pueden repetirse.");
    found.add(key);
    const base={label,amountCents:row.amountCents,paymentCondition:row.paymentCondition.trim()};
    if (row.mode === "FIXED" && row.quantity === undefined && row.rateCents === undefined && row.unit === undefined) return {...base,mode:"FIXED"};
    if (row.mode !== "UNIT" || !positive(row.quantity) || !positive(row.rateCents) || !string(row.unit) || row.unit.length > 60 || row.quantity * row.rateCents !== row.amountCents) {
      throw new Error(`La estimación × tarifa unitaria de «${label}» no coincide con su importe o falta la unidad.`);
    }
    return {...base,mode:"UNIT",quantity:row.quantity,rateCents:row.rateCents,unit:row.unit.trim()};
  });
}
