import {describe,expect,it} from "vitest";
import {readFileSync, writeFileSync, mkdirSync} from "node:fs";
import {createHash} from "node:crypto";
import {NEW_SUPPLY_VALUES} from "../src/application/universal/LB103SyntheticNewCaseFixture";
import {assertSupplyAsaAnnexIResidualDecisions} from "../src/application/intake/lb95/SupplyAsaAnnexIResidualCompletion";
import {supplyAsaConditionalIssues} from "../src/application/intake/lb95/SupplyAsaConditionalFields";
import {renderSupplyAsaGeneralPcap} from "../src/application/intake/lb95/SupplyAsaGeneralPcapRenderer";
import {JDA_SUPPLY_ASA_2026} from "../src/domain/documentModel/JdaSupplyAsaOctober2026Model";
import {readOdtZip} from "../src/application/intake/lb23/OdtPackageCodec";
import {extractContractingAuthorityAnexoIText,odtContentXmlToText} from "../src/application/intake/lb35/JuntaSupplyAsaAnexoIResidualAudit";
import type {UniversalEvidenceRecord} from "../src/application/intake/lb52/UniversalEvidenceWorkspace";
import type {EvidenceField} from "../src/domain/expediente/EvidenceField";
const field="administrative.pcapAnnexIResidualDecisions";
const base=NEW_SUPPLY_VALUES[field] as Record<string,string>;
const variant={
 allowVariants:"Sí",variantElements:"Material de las carpetas ART-002",
 variantMinimum:"Formato A4 y cierre elástico, al menos 250 g/m²",
 variantModalities:"Una alternativa por referencia, con ficha comparativa separada",
 variantCharacteristics:"Cartón reciclado o material equivalente de resistencia igual o mayor",
 variantLink:"La alternativa conserva la protección y uso previsto de los documentos",
};
const criteria=[
 {nombre:"Precio",ponderacion:90,evaluableMedianteFormula:true,formulaOrMethod:"90 × menor precio admisible / precio ofertado"},
 {nombre:"Reducción del plazo de entrega",ponderacion:10,evaluableMedianteFormula:true,formulaOrMethod:"2 puntos por cada día hábil de reducción, hasta 5 días hábiles."},
];
function record(values:Record<string,unknown>):UniversalEvidenceRecord {
 const at="2026-12-23T08:00:00Z";
 return {caseId:"EXP-AGENTE-ENSAYO",updatedAt:at,fields:Object.fromEntries(Object.entries(values).map(([key,value])=>[key,{key,value,status:"HUMAN_VALIDATED",humanValidated:true,humanValidationRequired:true,humanValidation:{by:"SIMULACION NO ADMINISTRATIVA",at},sources:[{kind:"USER_INPUT",sourceId:"SIMULACION"}]} as EvidenceField<unknown>]))};
}
const store={async get(id:string){
 const model=Object.values(JDA_SUPPLY_ASA_2026).find(x=>x.templateId===id);
 if(!model)return null;const p="knowledge/runtime-templates/"+model.templateId+".odt";const bytes=readFileSync(p);
 expect(createHash("sha256").update(bytes).digest("hex")).toBe(model.sha256);
 return {templateId:id,sourceId:model.sourceId,bytes};
}};
const xml=(b:Uint8Array)=>Buffer.from(readOdtZip(b).find(e=>e.name==="content.xml")!.bytes).toString();
describe("Transferencia de guardas del Agente IA · modelos físicos y evidencia única",()=>{
 it("exige decisión sectorial y cinco condiciones positivas, sin inferir un No",()=>{
   expect(()=>assertSupplyAsaAnnexIResidualDecisions({...base,sectoralRegime:""})).toThrow(/Régimen jurídico específico/);
   expect(()=>assertSupplyAsaAnnexIResidualDecisions({...base,...variant,variantMinimum:"No procede"})).toThrow(/mínimos/);
   expect(()=>assertSupplyAsaAnnexIResidualDecisions({...base,...variant,allowVariants:"No"})).toThrow(/negativa/);
   expect(()=>assertSupplyAsaAnnexIResidualDecisions({...base,...variant})).not.toThrow();
 });
 it("impide ocultar incompatibilidad de variantes con precio único",()=>{
   const r=record(NEW_SUPPLY_VALUES);
   expect(supplyAsaConditionalIssues(r,{...base,...variant})).toContain("criterio distinto del precio");
   expect(supplyAsaConditionalIssues(r,{...base,goodsAsPayment:"Sí"})).toContain("50 %");
   expect(supplyAsaConditionalIssues(r,{...base,priceVariation:"Sí"})).toContain("102.6");
   expect(supplyAsaConditionalIssues(r,{...base,protectedEmployment:"Sí"})).toContain("porcentaje");
 });
 it.each(["AUTOFINANCED","EU_FUNDS"] as const)("genera el PCAP oficial %s con decisión sectorial y variantes activas",async funding=>{
   const decisions={...base,...variant,sectoralRegime:"Reglamento (UE) 2023/988, artículo 9.5: identificación del producto por tipo, lote o número de serie cuando proceda; supuesto simulado.",...(funding==="EU_FUNDS"?{euFundName:"FEDER 2021–2027 · supuesto ficticio",euCofinancingPercent:"60"}:{})};
   const r=record({...NEW_SUPPLY_VALUES,"economic.fundingSource":funding,"criteria.awardCriteria":criteria,"criteria.abnormallyLowTenderParameters":"Baja del precio superior al 20 % sobre la media y obtención de 8 puntos de calidad: solicitar justificación.",[field]:decisions});
   const result=await renderSupplyAsaGeneralPcap({record:r,templateStore:store});
   expect(result.blockers).toEqual([]);expect(result.ready).toBe(true);
   const body=xml(result.document!.bytes),annex=extractContractingAuthorityAnexoIText(body),all=odtContentXmlToText(body);
   expect(annex).toContain(decisions.sectoralRegime);
   expect(annex).toContain(variant.variantMinimum);
   expect(annex).toContain(variant.variantModalities);
   expect(all).toContain("sin perjuicio de las variantes autorizadas por el apartado 5 del Anexo I");
   expect(all).toContain("Identificación de la ficha (oferta base o variante autorizada): _______________________");
   expect(annex).not.toMatch(/1\.D\.[^\n]*_{3,}/i);
   expect(annex).toContain("30 días naturales desde la entrega efectiva");
   expect(annex).not.toMatch(/(?:Fórmula:|Supuestos y reglas para su determinación:|Plazo para aprobar los documentos que acrediten la conformidad[^\n]*:)\s*_{3,}/i);
   expect(annex).toContain("No procede; no se establece variación por objetivos.");
   if(process.env.CONTRATA_AGENT_PORT_OUT){mkdirSync(process.env.CONTRATA_AGENT_PORT_OUT,{recursive:true});writeFileSync(process.env.CONTRATA_AGENT_PORT_OUT+"/"+funding+"_variantes_NO_PUBLICABLE.odt",result.document!.bytes);}
 });
 it("genera la rama no aplicable sin inventar cláusula sectorial ni variante",async()=>{
   const result=await renderSupplyAsaGeneralPcap({record:record(NEW_SUPPLY_VALUES),templateStore:store});
   expect(result.blockers).toEqual([]);expect(result.ready).toBe(true);
   const annex=extractContractingAuthorityAnexoIText(xml(result.document!.bytes));
   expect(annex).toContain("No se establece régimen jurídico sectorial específico");
   expect(annex).toContain("No procede; no se admiten variantes.");
 });
});

describe("Contraste material de la terna con los mismos datos, no solo el PCAP",()=>{
 it.skipIf(!process.env.CONTRATA_RETO_ASSETS)("incluye las cinco condiciones en los tres documentos y un borrador de anuncio verificable",async()=>{
   const folder=process.env.CONTRATA_RETO_ASSETS!;
   const {LB103_SUPPLY_CURRENT_RUNTIME_ASSETS}=await import("../src/application/intake/lb94/HttpPersistedTemplateAssetStore");
   const {generateSupplyUserDocumentPackage}=await import("../src/application/intake/lb95/SupplyUserDocumentPackageGenerator");
   const values={...NEW_SUPPLY_VALUES,[field]:{...base,...variant,sectoralRegime:"Reglamento (UE) 2023/988, artículo 9.5: identificación del producto por tipo, lote o número de serie cuando proceda."},"criteria.awardCriteria":criteria,"criteria.abnormallyLowTenderParameters":"Baja del precio superior al 20 % sobre la media y obtención de 8 puntos de calidad: solicitar justificación."};
   const result=await generateSupplyUserDocumentPackage({record:record(values),templateStore:{async get(id){
    const d=LB103_SUPPLY_CURRENT_RUNTIME_ASSETS.find(x=>x.templateId===id);
    if(!d)return null;if(d.kind==="PCAP")return store.get(id);
    if(d.kind!=="MEMORIA"&&d.kind!=="PPT")return null;
    const bytes=readFileSync(folder+"/"+d.kind+".odt");expect(createHash("sha256").update(bytes).digest("hex")).toBe(d.sha256);
    return {templateId:id,sourceId:d.sourceId,bytes};
   }}});
   expect(result.blockers).toEqual([]);expect(result.ready).toBe(true);
   const entries=readOdtZip(result.bytes!);
   for(const e of entries.filter(x=>x.name.endsWith(".odt"))){
    const text=odtContentXmlToText(xml(e.bytes));
    expect(text).toContain(variant.variantMinimum);
    expect(text).toContain(variant.variantLink);
   }
   expect(entries.filter(x=>x.name.endsWith(".odt"))).toHaveLength(3);
   const notice=entries.find(x=>x.name==="BORRADOR_ANUNCIO_VARIANTES_NO_PUBLICAR.txt")!;
   expect(Buffer.from(notice.bytes).toString()).toContain(variant.variantModalities);
   const manifest=JSON.parse(Buffer.from(entries.find(x=>x.name==="manifest.json")!.bytes).toString());
   expect(manifest.supplementalReviewFiles[0].sha256).toBe(createHash("sha256").update(notice.bytes).digest("hex"));
   const review=entries.find(x=>x.name==="REVISION_ANEXO_I_NO_PUBLICAR.json")!;
   expect(manifest.annexIReview.sha256).toBe(createHash("sha256").update(review.bytes).digest("hex"));
   const inventory=JSON.parse(Buffer.from(review.bytes).toString());
   expect(inventory.publicationReady).toBe(false);expect(inventory.rows.length).toBe(inventory.candidateCount);
   expect(inventory.requiresReview+inventory.conditionalNotApplicable).toBe(inventory.candidateCount);
   expect(inventory.rows.some((row:{text:string})=>row.text.includes("Operaciones preparatorias"))).toBe(true);
   expect(inventory.rows.some((row:{text:string})=>row.text.includes("1.D. RÉGIMEN"))).toBe(false);
   if(process.env.CONTRATA_AGENT_PORT_OUT)writeFileSync(process.env.CONTRATA_AGENT_PORT_OUT+"/TERNA_VARIANTES_NO_PUBLICABLE.zip",result.bytes!);
 },15000);
});
