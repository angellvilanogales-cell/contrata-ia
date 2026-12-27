import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { OdtZipEntry } from "../lb23/OdtPackageCodec";
import type { ServiceAsaEuFunding } from "./ServiceAsaEuFunding";

const MANUAL="https://www.juntadeandalucia.es/sites/default/files/inline-files/2025/11/Manual_NOV2025%20%281%29_0.pdf";
const MANUAL_SHA="e510899d829d69468124cbbc90d605d25210c09f13124a25465a357a4cfa4885";
const PRTR_GUIDE="https://www.juntadeandalucia.es/medioambiente/portal/documents/328607/0/guia-orientativa-publicidad-PRTR-Aandalucia.pdf/6412da04-46c7-ff37-1339-229e020b392b?t=1676272344539";
const PRTR_GUIDE_SHA="c35c1c61f82dbf5fd4aabaf3a7b610c55cc798749fccb73ca346c8e71e2bc563";
const NEXTGEN_URL="https://www.juntadeandalucia.es/sites/default/files/2023-05/ES_Financiado_por_la_Uni%C3%B3n_Europea_RGB_POS.png";
const NEXTGEN_SHA="5a5f75fe69032d990d20ff094796a7db401374646e67814b6fdac755c4d03761";
export type ServiceEuBrandId="FEDER"|"FSEPLUS"|"PRTR";
interface BrandAsset {file:string;sha256:string;sourceUrl:string;sourceSha256:string;derivation:string;pixels:readonly[number,number];widthCm:number;label:string}
const assets:Record<ServiceEuBrandId,readonly BrandAsset[]>={
 FEDER:[{file:"JDA-FEDER-2021-27.png",sha256:"ddd9fc457cf9e7675381cbe9fa518b28e6857fcf2bf5969109b7147927eb0f48",sourceUrl:MANUAL,sourceSha256:MANUAL_SHA,derivation:"Manual v6.03 (noviembre 2025), p.16, composición FEDER en color. Rasterización a 288 ppp del área [134,219,708,274] puntos PDF, sin redibujar ni cambiar colores.",pixels:[2296,220],widthCm:16.4,label:"FEDER: Cofinanciado por la Unión Europea, Ministerio de Hacienda, Fondos Europeos, Junta de Andalucía"}],
 FSEPLUS:[{file:"JDA-FSEPLUS-2021-27.png",sha256:"7f4ca318cbf4077ce5518716f77a78aefb14042f68d4250d3127fbecbd0b29a9",sourceUrl:MANUAL,sourceSha256:MANUAL_SHA,derivation:"Manual v6.03 (noviembre 2025), p.17, composición FSE+ en color. Rasterización a 288 ppp del área [134,219,708,274] puntos PDF, sin redibujar ni cambiar colores.",pixels:[2296,220],widthCm:16.4,label:"FSE+: Cofinanciado por la Unión Europea, Ministerio de Trabajo y Economía Social, Fondos Europeos, Junta de Andalucía"}],
 PRTR:[{file:"JDA-NEXTGEN-EU.png",sha256:NEXTGEN_SHA,sourceUrl:NEXTGEN_URL,sourceSha256:NEXTGEN_SHA,derivation:"PNG horizontal original de la Junta de Andalucía, sin modificación.",pixels:[3522,921],widthCm:6.4,label:"Financiado por la Unión Europea - NextGenerationEU"},
 {file:"JDA-PRTR-PLAN.png",sha256:"b1a5a43b9a833975c04e3bbd32f69e6225a2e157613534068f224c74fd1188c8",sourceUrl:PRTR_GUIDE,sourceSha256:PRTR_GUIDE_SHA,derivation:"Guía orientativa PRTR de Andalucía, p.4; logotipo horizontal del Plan en color, rasterización a 288 ppp del área [224.5,455,370.5,495] puntos PDF; sin redibujar ni cambiar colores.",pixels:[584,160],widthCm:5.2,label:"Plan de Recuperación, Transformación y Resiliencia"},
 {file:"JDA-GENERIC.png",sha256:"ef775dfac502ac832499e8587812b777d54ad063b9b297cc18e8324464ef49c4",sourceUrl:MANUAL,sourceSha256:MANUAL_SHA,derivation:"Manual v6.03, p.16, marca genérica horizontal de la Junta; rasterización a 288 ppp del área [590,230,696,267] puntos PDF.",pixels:[424,148],widthCm:3.3,label:"Junta de Andalucía"},
 {file:"JDA-PRTR-COMPOSITION.png",sha256:"d99987f7dd1e80d9e8a6d98167b64f09f05d1ad47b5df965161d128558832013",sourceUrl:PRTR_GUIDE,sourceSha256:PRTR_GUIDE_SHA,derivation:"Composición técnica horizontal de los tres recursos acreditados anteriores, con sus proporciones intactas y el emblema UE más prominente. Fondo blanco 1860x220 px; ubicaciones x=18,810,1468 px y anchuras 726,590,374 px; escalado proporcional Lanczos. No se asigna Ministerio específico sin acreditación.",pixels:[1860,220],widthCm:16.4,label:"Financiado por la Unión Europea - NextGenerationEU; Plan de Recuperación, Transformación y Resiliencia; Junta de Andalucía"}]
};
// Closed aliases identify the exact programmes for which these regional resources are accredited.
const normalize=(value:string)=>value.normalize("NFD").replace(/\p{M}/gu,"").toUpperCase().replace(/[–—]/gu,"-").replace(/\s+/gu," ").trim();
const aliases={FEDER:["PROGRAMA FEDER ANDALUCIA 2021-2027","PROGRAMA FEDER DE ANDALUCIA 2021-2027","FEDER ANDALUCIA 2021-2027","FEDER DE ANDALUCIA 2021-2027"],FSEPLUS:["PROGRAMA FSE+ ANDALUCIA 2021-2027","PROGRAMA FSE+ DE ANDALUCIA 2021-2027","FSE+ ANDALUCIA 2021-2027","FSE+ DE ANDALUCIA 2021-2027","PROGRAMA FSE + ANDALUCIA 2021-2027","PROGRAMA FSE + DE ANDALUCIA 2021-2027"],PRTR:["PRTR","MRR","PRTR/MRR","PRTR/MRR NEXTGENERATIONEU","PRTR/MRR NEXT GENERATION EU","PLAN DE RECUPERACION, TRANSFORMACION Y RESILIENCIA","MECANISMO DE RECUPERACION Y RESILIENCIA","NEXTGENERATIONEU","NEXT GENERATION EU"]} as const;
const genericRegionalFunds=new Set(["FEDER","FEDER 2021-2027","FONDO EUROPEO DE DESARROLLO REGIONAL","FONDO EUROPEO DE DESARROLLO REGIONAL 2021-2027","FSE+","FSE +","FSE+ 2021-2027","FSE + 2021-2027","FSE PLUS","FSE PLUS 2021-2027","FONDO SOCIAL EUROPEO PLUS","FONDO SOCIAL EUROPEO PLUS 2021-2027"]);
const directEasi=(value:string)=>/\bEASI\b/u.test(normalize(value));
export function matchServiceEuBrandName(fund:string):ServiceEuBrandId|undefined{
 const value=normalize(fund);const hits=(Object.entries(aliases) as [ServiceEuBrandId,readonly string[]][]).filter(([,names])=>names.includes(value));
 return hits.length===1?hits[0]![0]:undefined;
}
type BrandFacts=Pick<ServiceAsaEuFunding,"fund"|"prtr"|"managementMode"> & {operationReference?:string};
export function hasSpecificFundingReference(value:unknown):value is string {
 return typeof value==="string"&&!!value.trim()&&value.trim().length<=8000&&!/^(?:pendiente(?: de (?:confirmar|acreditar|determinar|completar))?|por acreditar|por determinar|no consta|no procede|fondos europeos|[_. -]+)$/iu.test(value.trim());
}
export function identifyServiceEuBrand(facts:BrandFacts):ServiceEuBrandId|undefined{
 const id=matchServiceEuBrandName(facts.fund);
 const knownNonPrtr=!!id&&id!=="PRTR"||genericRegionalFunds.has(normalize(facts.fund))||directEasi(facts.fund);
 if((id==="PRTR"&&!facts.prtr)||(knownNonPrtr&&facts.prtr))throw Error("Financiación europea: la denominación del fondo contradice la decisión PRTR. No se asignarán emblemas hasta corregirla.");
 if(!id||!hasSpecificFundingReference(facts.operationReference))return;
 if(id==="PRTR")return facts.managementMode===undefined||facts.managementMode==="PRTR_MRR"?id:undefined;
 // A shared-management choice is not interchangeable with direct EaSI or another regional programme.
 if(facts.managementMode!=="SHARED_ANDALUCIA")return;
 return id;
}
const checkAsset=(asset:BrandAsset)=>{
 const file=resolve(__dirname,"../../../../knowledge/runtime-templates/branding",asset.file);const bytes=readFileSync(file);
 if(createHash("sha256").update(bytes).digest("hex")!==asset.sha256||bytes.subarray(0,8).toString("hex")!=="89504e470d0a1a0a"||bytes.readUInt32BE(16)!==asset.pixels[0]||bytes.readUInt32BE(20)!==asset.pixels[1])throw Error("No coincide el recurso gráfico oficial acreditado: "+asset.file);
 return {asset,bytes};
};
export type ServiceEuBranding=ReturnType<typeof prepareServiceEuBranding>;
export function prepareServiceEuBranding(facts:BrandFacts){
 const id=identifyServiceEuBrand(facts);
 if(!id)return {id:null,resources:[] as ReturnType<typeof checkAsset>[],pending:[directEasi(facts.fund)||facts.managementMode==="DIRECT_EU"?"Pendiente: acreditar las insignias del acuerdo de financiación de gestión directa (por ejemplo, EaSI). Las composiciones regionales de Andalucía no son intercambiables con las de gestión directa.":!hasSpecificFundingReference(facts.operationReference)?"Pendiente: referencia de la resolución, acuerdo u operación que acredite la identidad y visibilidad de la financiación.":"Pendiente: identificar el programa exacto y el modo de gestión que acrediten las insignias oficiales específicas.", "No se insertan emblemas por analogía."]};
 try{return {id,resources:assets[id].map(checkAsset),pending:["Verificación humana: confirmar que las insignias acreditadas se corresponden con la operación, su autoridad gestora y su acto de financiación, y comprobar otros requisitos de publicidad que resulten aplicables.",...(id==="PRTR"?["Pendiente: acreditar, si procede, el logotipo ministerial o de la entidad decisora/gestora específico de esta operación PRTR. No se identifica una autoridad estatal por analogía."]:[])]};}
 catch{return {id,resources:[] as ReturnType<typeof checkAsset>[],pending:["Pendiente: los recursos gráficos oficiales esperados no están disponibles o no coinciden con la SHA-256 acreditada. No se han insertado emblemas no verificados."]};}
}
export function serviceEuBrandingManifest(branding:ServiceEuBranding){
 return {profile:branding.id,status:branding.resources.length?"OFFICIAL_GRAPHIC_ASSETS_VERIFIED":"PENDING_OFFICIAL_GRAPHIC_ASSETS",assets:branding.resources.map(r=>({...r.asset,odtPath:"Pictures/CI-EU-"+r.asset.file})),pending:branding.pending};
}
const HEADER_STYLE="CI_EU_OfficialHeader";
const FRAME_STYLE="CI_EU_OfficialFrame";
const root="urn:oasis:names:tc:opendocument:xmlns:";
const ns:Record<string,string>={draw:root+"drawing:1.0",svg:root+"svg-compatible:1.0",xlink:"http://www.w3.org/1999/xlink"};
const esc=(x:string)=>x.replace(/&/gu,"&amp;").replace(/</gu,"&lt;").replace(/>/gu,"&gt;").replace(/"/gu,"&quot;");
function installNamespace(xml:string){return xml.replace(/<office:document-styles\b[^>]*>/u,tag=>tag.slice(0,-1)+Object.entries(ns).filter(([k])=>!tag.includes(`xmlns:${k}=`)).map(([k,v])=>` xmlns:${k}="${v}"`).join("")+">");}
function headerXml(resources:ServiceEuBranding["resources"]){
 const composite=resources.find(r=>r.asset.file==="JDA-PRTR-COMPOSITION.png");
 const frames=(composite?[composite]:resources).map(({asset:a})=>{
  const h=(a.widthCm*a.pixels[1]/a.pixels[0]).toFixed(4);
  return `<draw:frame draw:style-name="${FRAME_STYLE}" draw:name="CI-EU-${esc(a.file)}" text:anchor-type="as-char" svg:width="${a.widthCm}cm" svg:height="${h}cm"><draw:image xlink:href="Pictures/CI-EU-${esc(a.file)}" xlink:type="simple" xlink:show="embed" xlink:actuate="onLoad" draw:mime-type="image/png"/><svg:title>${esc(a.label)}</svg:title></draw:frame>`;
 }).join('<text:s text:c="3"/>');
 return `<style:header><text:p text:style-name="${HEADER_STYLE}">${frames}</text:p></style:header>`;
}
/** Applied to generated copies only, after validating original model integrity. */
export function applyServiceEuBranding(entries:readonly OdtZipEntry[],branding:ServiceEuBranding):OdtZipEntry[]{
 const resources=branding.resources;
 const stylesEntry=entries.find(e=>e.name==="styles.xml"),manifestEntry=entries.find(e=>e.name==="META-INF/manifest.xml");
 if(!stylesEntry||!manifestEntry)throw Error("No se reconoce la estructura del documento ODT para los emblemas.");
 let stylesText=Buffer.from(stylesEntry.bytes).toString("utf8");
 // The official generic source contains a legacy bare EU flag on an alternate master. It is not a valid
 // EU funding declaration; remove only that known image in unsupported profiles, preserving the Junta mark.
 if(!resources.length){
  // In both pinned Junta supply and service sources the alternative master has a legacy bare EU flag.
  const oldBareFlags=["Pictures/100000000000032000000135ED779B61.png","Pictures/1000000000000320000001351435119AE728067B.png"];
  stylesText=stylesText.replace(/<draw:frame\b(?=[^>]*draw:name="Imagen5")[^>]*>[\s\S]*?<\/draw:frame>/gu,frame=>oldBareFlags.some(path=>frame.includes(path))?"":frame);
  // Their first-page header is only a generic visual example (not a declared fund/authority). Reuse the
  // ordinary Junta mark where that exact example appears, without the sample co-financing designation.
  const exampleImages=["Pictures/100000010000059E000000843BADB040.png","Pictures/100000010000059E0000008492D37745A86B737F.png"];
  stylesText=stylesText.replace(/<style:master-page\b[^>]*>[\s\S]*?<\/style:master-page>/gu,master=>{
   const standard=/<style:header(?:[\s>])[^]*?<\/style:header>/u.exec(master)?.[0];
   return standard?master.replace(/<style:header-first(?:[\s>])[^]*?<\/style:header-first>/gu,h=>exampleImages.some(path=>h.includes(path))?standard.replace(/style:header/g,"style:header-first"):h):master;
  });
  return entries.map(e=>e===stylesEntry?{...e,bytes:Buffer.from(stylesText,"utf8")}:e);
 }
 if(stylesText.includes(HEADER_STYLE)||entries.some(e=>resources.some(r=>e.name==="Pictures/CI-EU-"+r.asset.file)))throw Error("Ya existe una composición europea en el documento; se evita duplicarla.");
 stylesText=installNamespace(stylesText);
 const newStyles=`<style:style style:name="${HEADER_STYLE}" style:family="paragraph"><style:paragraph-properties fo:text-align="center" fo:margin-top="0cm" fo:margin-bottom="0cm" fo:line-height="100%"/><style:text-properties fo:font-size="10.5pt"/></style:style><style:style style:name="${FRAME_STYLE}" style:family="graphic"><style:graphic-properties style:vertical-pos="middle" style:vertical-rel="text" style:horizontal-pos="center" style:horizontal-rel="paragraph" fo:padding="0cm" fo:border="none"/></style:style>`;
 if(!stylesText.includes("</office:automatic-styles>"))throw Error("No se reconocen los estilos automáticos para el encabezamiento europeo.");
 stylesText=stylesText.replace("</office:automatic-styles>",newStyles+"</office:automatic-styles>");
 let masterCount=0;
 stylesText=stylesText.replace(/<style:master-page\b[^>]*>[\s\S]*?<\/style:master-page>/gu,master=>{
  masterCount++;
  if(/<style:header(?:[\s>])/.test(master))return master.replace(/<style:header(-first|-left)?(?:[\s>])[^]*?<\/style:header\1>/gu,(_value,suffix:string|undefined)=>suffix?headerXml(resources).replace(/style:header/g,"style:header"+suffix):headerXml(resources));
  return master.replace(/(<style:master-page\b[^>]*>)/u,"$1"+headerXml(resources));
 });
 if(!masterCount)throw Error("No se reconocen las páginas maestras del documento.");
 // The canonical generated Memoria/PPT has no header-style. Reserve enough space for the document header.
 // Pre-existing official PCAP page geometry is preserved; its dynamic header adjusts to the new graphic.
 stylesText=stylesText.replace(/<style:page-layout\b[^>]*>[\s\S]*?<\/style:page-layout>/gu,layout=>layout.includes("<style:header-style>")?layout:layout.replace("</style:page-layout>",'<style:header-style><style:header-footer-properties fo:min-height="1.7cm" fo:margin-bottom="0.35cm" style:dynamic-spacing="false"/></style:header-style></style:page-layout>'));
 let manifest=Buffer.from(manifestEntry.bytes).toString("utf8");
 if(!manifest.includes("</manifest:manifest>"))throw Error("Manifiesto ODT no reconocido.");
 manifest=manifest.replace("</manifest:manifest>",resources.map(r=>`<manifest:file-entry manifest:full-path="Pictures/CI-EU-${esc(r.asset.file)}" manifest:media-type="image/png"/>`).join("")+"</manifest:manifest>");
 return [...entries.map(e=>e===stylesEntry?{...e,bytes:Buffer.from(stylesText,"utf8")}:e===manifestEntry?{...e,bytes:Buffer.from(manifest,"utf8")}:e),...resources.map(r=>({name:"Pictures/CI-EU-"+r.asset.file,bytes:r.bytes,method:8 as const,modTime:0,modDate:33,externalAttributes:0}))];
}
