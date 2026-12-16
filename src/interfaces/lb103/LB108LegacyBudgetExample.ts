/**
 * Removes the retired example from browser drafts. Only the exact pristine
 * seed is discarded; edited or validated numbers/evidence are never rewritten.
 * Kept self-contained because the adaptive UI serializes this function.
 */
export function migrateLegacyBudgetExample(answers: Record<string, unknown>): Record<string, unknown> {
  const state = answers.__lb108;
  const hasExample = Object.hasOwn(answers, "__contrataDemo");
  const isDraft = Boolean(state && typeof state === "object" && !Array.isArray(state));
  const flow = (isDraft ? state : {}) as Record<string, unknown>;
  if (!hasExample && flow.demoAssumptions !== true) return answers;
  const result = { ...answers };
  delete result.__contrataDemo;
  const seed = {
    budgetConstraint: "FIXED_MAXIMUM",
    valuationAssistance: "OWN_DOCUMENTATION",
    priceKnowledge: "KNOWN_TOTAL",
    startingPoint: "KNOWN_CREDIT_LIMIT",
    demoAssumptions: true,
  };
  if (Object.keys(flow).length === Object.keys(seed).length && Object.entries(seed).every(([key, value]) => flow[key] === value)) {
    delete result.__lb108;
  } else if (isDraft) {
    const { demoAssumptions: discarded, ...preserved } = flow;
    void discarded;
    result.__lb108 = preserved;
    if (flow.input || flow.result || flow.status === "HUMAN_VALIDATED") result.__lb108LegacyExampleReview = true;
  }
  return result;
}
