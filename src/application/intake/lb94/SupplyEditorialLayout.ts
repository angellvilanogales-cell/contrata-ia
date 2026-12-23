import { applyDocumentTypographyEntries } from "../lb105/DocumentTypography";
import { readOdtZip, writeOdtZip } from "../lb23/OdtPackageCodec";
import { CANONICAL_MEMORY_PPT_VISUAL_PROFILE as profile } from "../../../domain/documentModel/CanonicalDocumentVisualProfile";
import { canonicalMemoryPptStructure, type CanonicalNonPcapDocument, type CanonicalOverlay } from "../../../domain/documentModel/CanonicalMemoryPptStructure";

/** Adapts the body of the verified canonical template only after its identity
 * has been checked. The registered input binary stays unchanged; only the
 * generated copy receives the editorial typography profile and content. */
export function prepareSupplyEditorialLayout(bytes: Uint8Array, document: CanonicalNonPcapDocument, overlays: readonly CanonicalOverlay[]): Uint8Array {
  const entries = readOdtZip(bytes);
  const entry = entries.find(item=>item.name==="content.xml");
  if(!entry)throw new Error("Falta content.xml para la redacción ampliada.");
  let content=Buffer.from(entry.bytes).toString("utf8");
  const exact=(from:string,to:string)=>{
    if(content.split(from).length!==2)throw new Error("Anclaje editorial no localizado de forma unívoca.");
    content=content.replace(from,()=>to);
  };
  const paragraphBreak=`</text:p><text:p text:style-name="${profile.styles.body.styleName}">`;
  if(document==="MEMORY"){
    exact("A la vista de la necesidad acreditada y de las decisiones motivadas en esta Memoria, se propone aprobar el expediente y continuar su tramitación conforme al procedimiento indicado, previa realización de los controles que correspondan al órgano competente.","{{conclusionSummary}}");
    exact("{{object}} CPV principal: {{cpvMain}}.",`{{object}}${paragraphBreak}CPV principal: {{cpvMain}}`);
    // La antigua continuación forzada dejaba páginas casi vacías al ampliar los textos.
    exact('text:style-name="CI_LB105_Heading1_Continuation">12. Garantías',`text:style-name="${profile.styles.heading1.styleName}">12. Garantías`);
  } else {
    exact("La empresa contratista organizará los medios necesarios para preparar, identificar, transportar y entregar los artículos en las condiciones establecidas en este pliego.","{{meansSummary}}");
    exact("{{durationSummary}} Lugares de ejecución o entrega: {{executionLocations}}.",`{{durationSummary}}${paragraphBreak}Lugares de ejecución o entrega: {{executionLocations}}.`);
    exact("{{supplyDefinition}} {{technicalRequirements}} {{supplyVariantRequirements}}",`{{supplyDefinition}}${paragraphBreak}{{technicalRequirements}}${paragraphBreak}{{supplyVariantRequirements}}`);
  }
  const selected=canonicalMemoryPptStructure({document,family:"SUPPLY",overlays});
  const slots:Record<string,string>={SUCCESSIVE_NEEDS_DA33:"needsMemory",ESTIMATED_CONSUMPTION:"needsCatalogue",DEFECTIVE_GOODS:"needsRejectedGoods"};
  for(const item of selected.filter(x=>x.scope==="OVERLAY")){
    const idx=selected.indexOf(item);
    const next=selected.slice(idx+1).find(x=>x.scope==="CORE");
    const slot=slots[item.id];
    if(!next||!slot)throw new Error(`Subepígrafe sin destino editorial acreditado: ${item.id}.`);
    const heading=`<text:h text:outline-level="2" text:style-name="${profile.styles.heading2.styleName}">${item.number}. ${item.title}</text:h><text:p text:style-name="${profile.styles.body.styleName}">{{${slot}}}</text:p>`;
    const literal=`${next.number}. ${next.title}</text:h>`;
    const nextIndex=content.indexOf(literal);
    if(nextIndex<0||content.lastIndexOf(literal)!==nextIndex)throw new Error("No se localiza el epígrafe siguiente.");
    const start=content.lastIndexOf("<text:h ",nextIndex);
    if(start<0)throw new Error("No se localiza el inicio del epígrafe.");
    content=content.slice(0,start)+heading+content.slice(start);
  }
  return writeOdtZip(applyDocumentTypographyEntries(entries.map(item=>item.name==="content.xml"?{...item,bytes:Buffer.from(content,"utf8")}:item),[profile.styles.body.styleName]));
}
