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
  const normalize = (value: string) => value.toLocaleLowerCase("es-ES").replace(/[.!?]+$/, "");
  const needsSpecification = !specification || normalize(specification) === normalize(name);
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
    const technicalDescription = !needsSpecification && !/^auricular(?: electrónico)? para traducción de voz[.!]?$/i.test(specification)
      ? `${sentence(specification)} Deberá permitir la traducción de voz en ${languages}, como mínimo.`
      : `Auricular electrónico que permita la traducción de voz en ${languages}, como mínimo.`;
    return {
      technicalDescription,
      verification: "En la recepción, comprobar mediante una prueba funcional que el auricular traduce un enunciado de voz en cada idioma exigido en la prescripción. Dejar constancia del resultado y de las incidencias detectadas.",
      movedLanguages: true,
    };
  }
  if (translator && (needsSpecification || /^auricular(?: electrónico)? para traducción de voz[.!]?$/i.test(specification))) {
    return {
      technicalDescription: "Auricular electrónico que permita captar un enunciado oral y reproducir su traducción de voz. La ficha del equipo identificará los idiomas y las condiciones de uso de la función de traducción.",
      verification: verification || "En la recepción, verificar los idiomas y condiciones de uso declarados y comprobar que el equipo capta un enunciado de voz y reproduce su traducción en una combinación de idiomas admitida.",
      movedLanguages: false,
    };
  }
  const parasolPack = /\bpack (?:de )?(?:2|dos) parasoles?\b/i.test(name);
  if (parasolPack && needsSpecification) {
    const mounting = /ventosas/i.test(name)
      ? " mediante las ventosas incluidas"
      : " mediante un sistema de sujeción apto para la ventanilla";
    return {
      technicalDescription: `Juego de dos parasoles para ventanillas de vehículo. Cada pieza deberá poder colocarse y mantenerse sujeta a la ventanilla${mounting}.`,
      verification: verification || "En la recepción, comprobar que el juego contiene dos parasoles y verificar la colocación y sujeción de ambas piezas.",
      movedLanguages: false,
    };
  }
  const technicalDescription = needsSpecification && name
    ? `Se suministrará el artículo «${name.replace(/[.!?]+$/, "")}» en condiciones de uso, con todos los componentes indicados en su denominación y sin daños visibles.`
    : sentence(specification);
  return {
    technicalDescription,
    verification: verification || (technicalDescription
      ? "En la recepción, comprobar la correspondencia con el artículo y la unidad de suministro, así como las características exigidas y el estado del material entregado."
      : ""),
    movedLanguages: false,
  };
}
