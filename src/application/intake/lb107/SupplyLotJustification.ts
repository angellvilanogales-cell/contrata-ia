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

export function hasOnlyAdministrativeLotReason(value: string): boolean {
  const clean = value.trim().replace(/[.!?]+$/, "");
  const generic = /^(?:por\s+)?(?:(?:mera|mayor)\s+)?(?:agilidad|simplificaci[oó]n|eficiencia|comodidad|facilidad)\s+(?:administrativa|en la gesti[oó]n|de gesti[oó]n)(?:\s+(?:de los pedidos|de las entregas|del contrato))?$/i;
  if (generic.test(clean)) return true;
  const paragraphs = clean.split(/\n\s*\n/);
  const last = paragraphs.pop() ?? "";
  return paragraphs.some(paragraph => paragraph.startsWith("Se propone valorar la adjudicación conjunta para coordinar la ejecución de las prestaciones"))
    && generic.test(last.trim());
}

export function completeSupplyLotJustificationProposal(draft: string, fact: string, administrativeOnly = false): string {
  const clean = fact.trim();
  if (!clean || clean.includes("[HECHO PENDIENTE DE CONTRASTAR]")) return draft;
  const pending = /\[HECHO PENDIENTE DE CONTRASTAR\][^\n]*/;
  if (administrativeOnly) {
    return draft.replace(pending, () =>
      "La adjudicación a una sola empresa facilitaría la gestión administrativa de los pedidos y de las entregas." +
      "\n\n[HECHO PENDIENTE DE CONTRASTAR] Explique qué problema concreto de ejecución subsistiría con varios adjudicatarios, aunque se coordinen sus pedidos y entregas.");
  }
  const items = clean.split(/\r?\n|;/).map(item =>
    item.trim().replace(/^(?:[-*•]\s+|\d+[.)]\s+)/, "").trim(),
  ).filter(Boolean);
  if (!items.length) return draft;
  const sentence = (item: string) => /[.!?]$/.test(item) ? item : `${item}.`;
  const capitalize = (item: string) => item[0]!.toLocaleUpperCase("es-ES") + item.slice(1);
  const fragments = items.every(item => /^[a-záéíóúñ]/.test(item) && !/[.!?]/.test(item));
  const detail = fragments
    ? `En la valoración de la división en lotes se ha tenido en cuenta lo relativo a ${sentence(items.length === 1 ? items[0]! : `${items.slice(0, -1).join(", ")} y ${items.at(-1)}`)}`
    : `Para valorar la división en lotes se atiende a las condiciones de ejecución del suministro. ${items.map(item => sentence(capitalize(item))).join(" ")}`;
  return draft.replace(pending, () => detail);
}
