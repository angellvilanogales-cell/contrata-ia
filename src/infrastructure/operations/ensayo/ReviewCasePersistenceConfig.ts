/** Explicitly separate trial-case credentials from the canonical/production asset store. */
export function reviewCasePersistenceConfig(env: NodeJS.ProcessEnv = process.env): { endpoint: string; token: string } | null {
  const endpoint = env.CONTRATA_IA_REVIEW_CASES_URL?.trim();
  const token = env.CONTRATA_IA_REVIEW_CASES_TOKEN?.trim();
  if (!endpoint && !token) return null;
  if (env.CONTRATA_IA_SUPPLY_REVIEW_TEMPLATES !== "1" || env.CONTRATA_IA_SERVICE_ASA_DRAFT !== "1" || env.CONTRATA_IA_AUTH_REQUIRED !== "1") throw new Error("La persistencia de ensayo exige modo aislado y autenticación.");
  if (env.CONTRATA_IA_PERSISTENCE_URL || env.CONTRATA_IA_PERSISTENCE_TOKEN) throw new Error("No se pueden combinar persistencias de ensayo y general.");
  if (!endpoint || !/^https:\/\/[^/]+\/functions\/v1\/contrata-ia-review-cases\/?$/.test(endpoint) || !token || !/^[a-f0-9]{64}$/.test(token)) throw new Error("Persistencia de expedientes de ensayo incompleta o inválida.");
  if (token === env.CONTRATA_IA_SUPPLY_REVIEW_TEMPLATES_TOKEN) throw new Error("La persistencia de ensayo exige una credencial distinta de la de plantillas.");
  return {endpoint:endpoint.replace(/\/$/, ""),token};
}
