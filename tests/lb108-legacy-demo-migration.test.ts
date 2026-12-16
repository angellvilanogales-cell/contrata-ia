import { describe, expect, it } from "vitest";
import { migrateLegacyBudgetExample } from "../src/interfaces/lb103/LB108LegacyBudgetExample";

const seed = {
  budgetConstraint: "FIXED_MAXIMUM",
  valuationAssistance: "OWN_DOCUMENTATION",
  priceKnowledge: "KNOWN_TOTAL",
  startingPoint: "KNOWN_CREDIT_LIMIT",
  demoAssumptions: true,
};

describe("Migración del presupuesto de ejemplo", () => {
  it("deja intactos los expedientes nuevos, sin añadir cantidades ni supuestos", () => {
    const answers = { __lb107: { status: "HUMAN_VALIDATED" } };
    expect(migrateLegacyBudgetExample(answers)).toBe(answers);
  });

  it("restaura la pregunta de límites cuando solo estaba el ejemplo sin editar", () => {
    const initial = { status: "HUMAN_VALIDATED" };
    const migrated = migrateLegacyBudgetExample({ __contrataDemo: { active: true }, __lb107: initial, __lb108: seed });
    expect(migrated).toEqual({ __lb107: initial });
    expect(migrateLegacyBudgetExample(migrated)).toBe(migrated);
  });

  it("conserva los datos de presupuesto y catálogo de un expediente ya trabajado", () => {
    const input = { creditLimitVatIncludedCents: 5500000, funding: "AUTOFINANCED" };
    const result = { budget: { baseTenderBudgetVatIncludedCents: 3829650 } };
    const catalogue = [{ quantity: 1500, unitPriceExVatCents: 2 }];
    const before = { __contrataDemo: { active: true }, __lb108: { ...seed, input, result, status: "HUMAN_VALIDATED" }, catalogue, __lb109: { status: "HUMAN_VALIDATED" } };
    const after = migrateLegacyBudgetExample(before);
    expect(after).toEqual({ __lb108: { ...Object.fromEntries(Object.entries(seed).filter(([k]) => k !== "demoAssumptions")), input, result, status: "HUMAN_VALIDATED" }, catalogue, __lb109: before.__lb109, __lb108LegacyExampleReview: true });
    expect(before.__lb108.demoAssumptions).toBe(true);
  });

  it("preserva una elección posterior aunque todavía no se haya calculado el precio", () => {
    expect(migrateLegacyBudgetExample({ __contrataDemo: {}, __lb108: { ...seed, budgetConstraint: "NOT_PRESET" } })).toMatchObject({ __lb108: { budgetConstraint: "NOT_PRESET" } });
  });
});
