import type { UniversalOdtPhysicalSlotBinding, UniversalTemplateValueFormatter } from "../lb23/UniversalOdtProductionRenderer";

const regexpEscape = (s:string) => s.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");
const xmlEscape = (s:string) => s.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&apos;");
const STYLES = /text:style-name="([^"]*)"/g;
const CONTEXT:Record<string,string> = {
  "pcap.anexoI.8.condicionesEspeciales":"las condiciones especiales de ejecución de entre las que enumera",
  "pcap.anexoI.1C.da33":"importe máximo de las nuevas necesidades.",
  "pcap.anexoI.2C.sistemaPrecio":"El precio del contrato podrá formularse",
};

function exactOctoberMatch(binding:UniversalOdtPhysicalSlotBinding, xml:string) {
  const ordinary=binding.slotId.endsWith(".ordinariaControl");
  const urgent=binding.slotId.endsWith(".urgenteControl");
  const da33=binding.slotId.endsWith(".da33.causa");
  const other=binding.slotId.endsWith(".otras.causa");
  let tokens: string[];
  if(ordinary||urgent){
    tokens=[...xml.matchAll(/<form:checkbox\b[^>]*>[\s\S]*?<\/form:checkbox>/g)]
      .map(m=>m[0]).filter(t=>t.includes(`xml:id="control${ordinary?9:10}"`));
  } else if(da33||other){
    tokens=[...xml.matchAll(/<text:p\s[^>]*>[\s\S]*?<\/text:p>/g)]
      .map(m=>m[0]).filter(t=>t.includes(`text:ref-name="refmodif${da33?1:2}"`) && t.includes("(Indicar causa de modificación)."));
  } else {
    const pattern=new RegExp(binding.xmlToken.split(/ text:style-name="[^"]*"/).map(regexpEscape).join(' text:style-name="[^"]*"'),"g");
    const context=CONTEXT[binding.slotId]??binding.anchorContextBefore;
    tokens=[...xml.matchAll(pattern)].filter(m=>!context||xml.slice(Math.max(0,m.index-(binding.anchorContextWindow??2000)),m.index).includes(context)).map(m=>m[0]);
  }
  if(tokens.length!==1)throw new Error(`PCAP Junta octubre 2026: ${binding.slotId} tiene ${tokens.length} anclajes; se esperaba uno.`);
  return tokens[0]!;
}

type Modification = {budgetStability:{applicable:boolean;maximumPercent:number};needsDa33:{applicable:boolean;maximumPercent:number;limits:readonly string[]};other:{applicable:boolean;maximumPercent:number;description:string;limits:readonly string[]}};

function makeFormatter(slot:string, token:string, oldToken:string, fallback:UniversalTemplateValueFormatter):UniversalTemplateValueFormatter {
  if(slot.endsWith(".ordinariaControl")||slot.endsWith(".urgenteControl")) return (value,key)=>{
    fallback(value,key); // conserva la validación del dominio
    const ordinary=/^(ORDINARY|ORDINARIA)$/i.test(String(value).trim());
    const checked=slot.endsWith(".ordinariaControl")===ordinary;
    return token.replace(/\sform:current-state="[^"]*"/g,"").replace(" form:control-implementation=",` form:current-state="${checked?"checked":"unchecked"}" form:control-implementation=`);
  };
  if(slot.includes("pcap.anexoI.14.")) return (value,key)=>{
    fallback(value,key); // conserva límites y validación del régimen
    const d=value as Modification;
    if(slot.endsWith(".estabilidad.porcentaje"))return token.replace(">_</text:span>",`>${d.budgetStability.applicable?d.budgetStability.maximumPercent:0}</text:span>`).replace(">______</text:span>","></text:span>");
    if(slot.endsWith(".causa")){
      const cause=slot.includes(".da33.")?
        (d.needsDa33.applicable?"Mayores necesidades reales de las referencias incluidas, según la disposición adicional 33.ª LCSP.":"No procede modificación por mayores necesidades."):
        (d.other.applicable?d.other.description:"Otras modificaciones previstas: no procede.");
      return token.replace(/_{7}(?:\s*\(Indicar causa de modificación\)\.)?/,()=>xmlEscape(cause)).replace("(Indicar causa de modificación).","");
    }
    const regime=slot.includes(".da33.")?d.needsDa33:d.other;
    const lines=regime.applicable?[...regime.limits,`Porcentaje máximo: ${regime.maximumPercent} %.`]:["No procede."];
    const paragraph=token.slice(0,token.indexOf("</text:p>")+"</text:p>".length);
    return lines.map(line=>paragraph.replace(/_{7,}/,()=>xmlEscape(line))).join("");
  };
  const names=[...oldToken.matchAll(STYLES)].map(m=>m[1]!);
  const observed=[...token.matchAll(STYLES)].map(m=>m[1]!);
  if(names.length!==observed.length)throw new Error(`PCAP Junta octubre 2026: no se conservan las posiciones de estilo de ${slot}.`);
  const mapping = new Map(names.map((name,i)=>[name,observed[i]!]));
  return (value,key)=>fallback(value,key).replace(STYLES,(_text,name:string)=>`text:style-name="${mapping.get(name)??name}"`);
}

/** Called only with the separately hash-verified binary of the 16 October edition. */
export function bindOctober2026Pcap(xml:string, old:readonly UniversalOdtPhysicalSlotBinding[], formatters:Readonly<Record<string,UniversalTemplateValueFormatter>>) {
  const bySlot:Record<string,UniversalTemplateValueFormatter> = {};
  const bindings=old.map(binding=>{
    if(binding.part!=="content.xml")throw new Error("Parte XML inesperada en el PCAP de suministro.");
    const xmlToken=exactOctoberMatch(binding,xml);
    const formatter=formatters[binding.slotId];
    if(binding.escapeMode==="RAW_XML"){
      if(!formatter)throw new Error("Falta formateador del campo "+binding.slotId);
      bySlot[binding.slotId]=makeFormatter(binding.slotId,xmlToken,binding.xmlToken,formatter);
    }
    return {...binding,xmlToken,anchorMode:"EXACT" as const,anchorContextBefore:undefined};
  });
  return {bindings,bySlot};
}
