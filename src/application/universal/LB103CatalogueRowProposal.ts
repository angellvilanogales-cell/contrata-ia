export interface SupplyCatalogueDraft {
  description?: string;
  technicalDescription?: string;
  verification?: string;
}

/** Builds editable wording using the requirements in the row. */
export function proposeCatalogueRow(row: SupplyCatalogueDraft): {technicalDescription: string; verification: string; movedLanguages: boolean} {
  const name = String(row.description ?? "").trim();
  const specification = String(row.technicalDescription ?? "").trim();
  const verification = String(row.verification ?? "").trim();
  const sentence = (value: string) => value && !/[.!?]$/.test(value) ? `${value}.` : value;
  const translator = /auricular.*traduct/i.test(name);
  const items = verification
    .replace(/^(?:idiomas?\s*:?\s*)?(?:al menos\s+)?/i, "")
    .replace(/[.!?]+$/, "")
    .split(/\s*(?:[,;]|\by\b)\s*/).filter(Boolean);
  const languageList = translator && items.length > 0 && items.every(item =>
    /^(?:español|castellano|ingl[eé]s|portugu[eé]s|franc[eé]s|alem[aá]n|italiano|catal[aá]n|gallego|euskera|[aá]rabe|rumano|ucraniano|polaco|chino|japon[eé]s|ruso|neerland[eé]s)$/i.test(item),
  );
  if (languageList) {
    const languages = new Intl.ListFormat("es", {type: "conjunction"}).format([...new Set(items.map(item => item.toLocaleLowerCase("es-ES")))]);
    const technicalDescription = specification && !/^auricular(?: electrónico)? para traducción de voz[.!]?$/i.test(specification)
      ? `${sentence(specification)} Deberá permitir la traducción de voz en ${languages}, como mínimo.`
      : `Auricular electrónico que permita la traducción de voz en ${languages}, como mínimo.`;
    return {
      technicalDescription,
      verification: "En la recepción, comprobar mediante una prueba funcional que el auricular traduce un enunciado de voz en cada idioma exigido en la prescripción. Dejar constancia del resultado y de las incidencias detectadas.",
      movedLanguages: true,
    };
  }
  return {
    technicalDescription: sentence(specification),
    verification: verification || (specification && name && specification.toLocaleLowerCase("es-ES") !== name.toLocaleLowerCase("es-ES")
      ? "En la recepción, comprobar las características exigidas en la prescripción técnica y registrar las discrepancias detectadas."
      : ""),
    movedLanguages: false,
  };
}
