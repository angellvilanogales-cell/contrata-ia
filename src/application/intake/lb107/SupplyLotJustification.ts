export const GENERIC_SUPPLY_LOT_JUSTIFICATION = /^(?:Las prestaciones descritas conforman una unidad funcional orientada a un resultado común\. Su ejecución separada dificultaría la coordinación técnica, la correcta ejecución del (?:suministro|contrato) y la atribución unitaria de responsabilidades, por lo que no procede la división en lotes\.?|La ejecución independiente podría dificultar la correcta ejecución desde el punto de vista técnico por la coordinación necesaria entre las prestaciones descritas\.(?: Esta motivación debe concretarse y validarse con hechos del expediente\.)?)$/i;

export const SUPPLY_LOT_JUSTIFICATION_HELP = "Identifique qué prestaciones deben coordinarse, qué riesgo concreto produciría ejecutarlas por separado y por qué las medidas de coordinación viables entre lotes no lo resolverían. Si concurre otro motivo válido, describa sus hechos y su efecto.";

export const SUPPLY_LOT_DRAFT_PENDING = "[HECHO PENDIENTE DE CONTRASTAR]";

export function buildSupplyLotJustificationProposal(object: string, need = "", pendingMarker = SUPPLY_LOT_DRAFT_PENDING): string {
  const clean = (value: string) => value.trim().replace(/\s+/g, " ").replace(/[.!?]+$/, "");
  const scope = clean(object);
  const purpose = clean(need);
  const identifiedScope = scope ? `El contrato tiene por objeto «${scope}».` : "La propuesta se refiere al suministro definido en el expediente.";
  return [
    identifiedScope,
    purpose && purpose !== scope ? `La necesidad recogida en el expediente es «${purpose}».` : "",
    "Se propone valorar la adjudicación conjunta para coordinar la ejecución de las prestaciones y asegurar que se atiendan las necesidades de suministro conforme se produzcan.",
    `${pendingMarker} Indique únicamente qué circunstancia del expediente impide resolver ese riesgo con un calendario común, una recepción coordinada u otra medida viable entre lotes. Si la decisión se basa en otro motivo, sustituya este párrafo por el motivo acreditado y su efecto en la ejecución.`,
  ].filter(Boolean).join("\n\n");
}

export const SUPPLY_LOT_EARLY_QUESTION = "Antes de confirmar el lote único, ¿qué dificultad concreta causaría gestionar el suministro con varios adjudicatarios, aunque se coordinen sus pedidos y entregas?";

export function completeSupplyLotJustificationProposal(draft: string, fact: string): string {
  const clean = fact.trim();
  if (!clean || clean.includes("[HECHO PENDIENTE DE CONTRASTAR]")) return draft;
  const end = /[.!?]$/.test(clean) ? clean : `${clean}.`;
  return draft.replace(/\[HECHO PENDIENTE DE CONTRASTAR\][^\n]*/, () => end);
}
