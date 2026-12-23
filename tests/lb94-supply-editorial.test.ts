import {applyDocumentTypography,auditDocumentHyphenation,auditDocumentEditorialState} from "../src/application/intake/lb105/DocumentTypography";
import {auditCanonicalOdtVisualProfile} from "../src/application/intake/lb105/CanonicalOdtVisualAudit";
import {describe,expect,it} from "vitest";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {readOdtZip,writeOdtZip,type OdtZipEntry} from "../src/application/intake/lb23/OdtPackageCodec";
import {prepareSupplyEditorialLayout} from "../src/application/intake/lb94/SupplyEditorialLayout";
import {normalizeSupplyGeneralOdtLb105} from "../src/application/intake/lb105/SupplyCanonicalOdtNormalization";
import {renderSupplyGeneralEditableTemplate} from "../src/application/intake/lb94/SupplyGeneralEditableTemplateRenderer";
import {computeOdtStyleFingerprint} from "../src/application/intake/lb23/UniversalOdtProductionRenderer";
import {auditCanonicalOdtStructure,visibleOdtParagraphs} from "../src/application/intake/lb104/CanonicalOdtStructureAudit";
import {generateSupplyGeneralEvidenceDocuments} from "../src/application/intake/lb94/SupplyGeneralEvidenceDocumentGenerator";
import {generateSupplyUserDocumentPackage} from "../src/application/intake/lb95/SupplyUserDocumentPackageGenerator";
import {LB103_SUPPLY_CURRENT_RUNTIME_ASSETS} from "../src/application/intake/lb94/HttpPersistedTemplateAssetStore";
import {NEW_SUPPLY_VALUES} from "../src/application/universal/LB103SyntheticNewCaseFixture";
import type {EvidenceField} from "../src/domain/expediente/EvidenceField";
import type {UniversalEvidenceRecord} from "../src/application/intake/lb52/UniversalEvidenceWorkspace";
const xml=(b:Uint8Array)=>Buffer.from(readOdtZip(b).find(x=>x.name==="content.xml")!.bytes).toString();
function entry(name:string, value:string|Uint8Array, method:0|8=8):OdtZipEntry{return {name,bytes:typeof value==="string"?Buffer.from(value):value,method,modTime:0,modDate:0,externalAttributes:0};}
const fixture=()=>writeOdtZip([
 entry("mimetype","application/vnd.oasis.opendocument.text",0),entry("META-INF/manifest.xml",'<manifest:manifest xmlns:manifest="urn:m"/>'),entry("Pictures/logo.png",new Uint8Array([1,2,3])),
 entry("content.xml",'<office:document-content xmlns:office="urn:o" xmlns:text="urn:t"><office:automatic-styles/><office:body><office:text><text:p>ANTIGUO</text:p></office:text></office:body></office:document-content>'),
 entry("styles.xml",'<office:document-styles xmlns:office="urn:o" xmlns:style="urn:s" xmlns:fo="urn:f" xmlns:text="urn:t" xmlns:draw="urn:d" xmlns:xlink="urn:x"><office:styles/><office:automatic-styles><style:page-layout style:name="pm"><style:page-layout-properties fo:page-width="20cm"/><style:footer-style/></style:page-layout></office:automatic-styles><office:master-styles><style:master-page style:name="M"><style:header><text:p><draw:frame><draw:image xlink:href="Pictures/logo.png"/></draw:frame></text:p></style:header><style:footer><text:p><text:page-number/></text:p></style:footer></style:master-page></office:master-styles></office:document-styles>'),
]);
function record(vals:Record<string,unknown>):UniversalEvidenceRecord{
 const at="2026-12-22T12:00:00.000Z";return {caseId:"EXP-SIM-EDITORIAL",updatedAt:at,fields:Object.fromEntries(Object.entries(vals).map(([key,value])=>[key,{key,value,status:"HUMAN_VALIDATED",humanValidated:true,humanValidationRequired:true,humanValidation:{by:"SIMULACION TÉCNICA",at},sources:[{kind:"USER_INPUT",sourceId:"SIMULACION"}]} as EvidenceField<unknown>]))};
}
const physicalPaths={MEMORIA:process.env.CONTRATA_SUPPLY_MEMORY_ODT,PPT:process.env.CONTRATA_SUPPLY_PPT_ODT,PCAP:process.env.CONTRATA_SUPPLY_PCAP_ODT};
const physicalStore={async get(id:string){const d=LB103_SUPPLY_CURRENT_RUNTIME_ASSETS.find(x=>x.templateId===id);if(!d||d.kind==="VIABILITY")return null;const p=physicalPaths[d.kind];if(!p)return null;const bytes=readFileSync(p);if(createHash("sha256").update(bytes).digest("hex")!==d.sha256)throw Error("Activo físico incorrecto");return {templateId:id,sourceId:d.sourceId,bytes};}};

describe("Redacción material de suministros",()=>{
 it("incorpora subepígrafes DA 33.ª con la sola superposición tipográfica autorizada, sin alterar el canon ni el activo original",()=>{
  const overlays=["SUCCESSIVE_NEEDS_CATALOGUE"] as const;
  for(const kind of ["MEMORY","PPT"] as const){
   const src=normalizeSupplyGeneralOdtLb105(fixture(),kind);const before=computeOdtStyleFingerprint(readOdtZip(src));
   const rich=prepareSupplyEditorialLayout(src,kind,overlays);
   expect(computeOdtStyleFingerprint(readOdtZip(rich))).toBe(computeOdtStyleFingerprint(readOdtZip(applyDocumentTypography(src,["CI_LB105_Body"]))));
   expect(computeOdtStyleFingerprint(readOdtZip(src))).toBe(before);
   expect(auditCanonicalOdtStructure({bytes:rich,document:kind,family:"SUPPLY",overlays}).ready).toBe(true);
   expect(auditCanonicalOdtStructure({bytes:src,document:kind,family:"SUPPLY"}).ready).toBe(true);
   expect(xml(src)).not.toContain("{{needsMemory}}");expect(xml(rich)).toContain(kind==="MEMORY"?"{{needsMemory}}":"{{needsCatalogue}}");
   expect(xml(rich)).toContain(kind==="MEMORY"?"{{conclusionSummary}}":"{{meansSummary}}");
  }
 });
 it("materializa párrafos separados y escapa texto no confiable sin perder trazabilidad",()=>{
  const entries=[entry("mimetype","application/vnd.oasis.opendocument.text",0),entry("content.xml",'<office:document-content><office:body><office:text><text:p text:style-name="Cuerpo">{{body}}</text:p></office:text></office:body></office:document-content>'),entry("styles.xml","<style:style/>"),entry("META-INF/manifest.xml","<manifest:manifest/>"),entry("meta.xml","<meta:template>archivo privado</meta:template>"),entry("Thumbnails/thumbnail.png",new Uint8Array([1,2,3]))];
  const bytes=writeOdtZip(entries),fingerprint=computeOdtStyleFingerprint(entries);
  const rendered=renderSupplyGeneralEditableTemplate({caseId:"EXP-SIM-EDITORIAL",template:{kind:"MEMORY",templateId:"test",sourceAssetId:"test",sourceSha256:"a".repeat(64),sourceStyleFingerprint:fingerprint,sourceStructuralStyleFingerprint:fingerprint,derivedSha256:createHash("sha256").update(bytes).digest("hex"),derivedStyleFingerprint:fingerprint,derivedStructuralStyleFingerprint:fingerprint,corpusSourceIds:[],transformationVersion:"LB94-SUPPLY-GENERAL-ODT-V2",contaminationHits:[],bytes,ready:true,blockers:[]},values:[{slotId:"body",value:"Párrafo uno.\n\nPárrafo dos <script> & control."}]});
  const body=xml(rendered.bytes);expect(body).toContain('<text:p text:style-name="Cuerpo">Párrafo uno.</text:p><text:p text:style-name="Cuerpo">Párrafo dos &lt;script&gt; &amp; control.</text:p>');
  expect(rendered.styleFingerprint).toBe(fingerprint);expect(readOdtZip(rendered.bytes).some(e=>e.name.startsWith("Thumbnails/"))).toBe(false);expect(Buffer.from(readOdtZip(rendered.bytes).find(e=>e.name==="meta.xml")!.bytes).toString()).not.toContain("archivo privado");
 });
 it.skipIf(!physicalPaths.MEMORIA||!physicalPaths.PPT||!physicalPaths.PCAP)("genera un paquete real ordinario, no declara medios ni competencia no acreditados",async()=>{
  const result=await generateSupplyUserDocumentPackage({record:record(NEW_SUPPLY_VALUES),templateStore:physicalStore});expect(result.blockers).toEqual([]);expect(result.ready).toBe(true);
  const files=readOdtZip(result.bytes!);const mem=files.find(e=>e.name.startsWith("Memoria_"))!,ppt=files.find(e=>e.name.startsWith("PPT_"))!;
  expect(visibleOdtParagraphs(mem.bytes).join(" ")).toContain("deberán acreditarse documentalmente antes de la aprobación");
  expect(visibleOdtParagraphs(mem.bytes).join(" ").split(/\s+/).length).toBeGreaterThan(1500);
  expect(visibleOdtParagraphs(ppt.bytes).join(" ").split(/\s+/).length).toBeGreaterThan(750);
  expect(xml(mem.bytes)).not.toContain("{{");expect(xml(ppt.bytes)).not.toContain("{{");
  expect(auditCanonicalOdtStructure({bytes:mem.bytes,document:"MEMORY",family:"SUPPLY"}).ready).toBe(true);
  for(const doc of [mem,ppt])expect(auditCanonicalOdtVisualProfile(doc.bytes,"EDITORIAL").blockers).toEqual([]);
  const pcap=files.find(e=>e.name.startsWith("PCAP_"))!;
  expect(auditDocumentHyphenation(pcap.bytes)).toEqual([]);
  expect(result.manifest?.editorialReview?.mode).toBe("DRAFT");
  expect(result.manifest?.editorialReview?.pendingFields.map(f=>f.fieldPath)).toEqual(["administrative.promotingUnit","administrative.competenceBasis"]);
  expect(auditDocumentEditorialState(mem.bytes,"DRAFT").blockers).toEqual([]);
  const confirmedValues={...NEW_SUPPLY_VALUES,"administrative.promotingUnit":"Unidad promotora ficticia de simulación","administrative.competenceBasis":"Simulación: referencia de competencia ficticia SIM-COMP, sin valor administrativo."};
  const definitive=await generateSupplyUserDocumentPackage({record:record(confirmedValues),templateStore:physicalStore});expect(definitive.ready,definitive.blockers.join(" ")).toBe(true);
  expect(definitive.manifest?.editorialReview?.pendingFields).toEqual([]);
  const finalDocs=readOdtZip(definitive.bytes!).filter(e=>e.name.endsWith(".odt"));
  for(const d of finalDocs)expect(auditDocumentEditorialState(d.bytes,definitive.manifest!.editorialReview!.mode).blockers).toEqual([]);
  const out=process.env.CONTRATA_EDITORIAL_STATE_OUT;if(out){const {mkdirSync,writeFileSync}=await import("node:fs");mkdirSync(out,{recursive:true});writeFileSync(out+"/SUPPLY_EDITORIAL_DRAFT_NO_PUBLICABLE.zip",result.bytes!);writeFileSync(out+"/SUPPLY_EDITORIAL_VALIDATED_NO_PUBLICABLE.zip",definitive.bytes!);}

 });
 it.skipIf(!physicalPaths.MEMORIA||!physicalPaths.PPT)("redacta el suministro por necesidades con sus subepígrafes y sin consumo mínimo",async()=>{
  const vals={...NEW_SUPPLY_VALUES,"economic.needsBasedContractDa33":true,"technical.supplyVariant":"CATALOGUE_NEEDS","technical.hasSuccessiveOrders":true,"economic.priceDeterminationRegime":"Precios unitarios de los pedidos efectivamente recibidos", "execution.paymentRegime":"Pago sucesivo: Abono de unidades efectivamente recibidas de conformidad.","execution.plannedModificationRegime":{budgetStability:{applicable:false,maximumPercent:0},needsDa33:{applicable:true,maximumPercent:10,limits:["Incremento acreditado antes del agotamiento del presupuesto."]},other:{applicable:false,maximumPercent:0,limits:[]}}};
  const r=await generateSupplyGeneralEvidenceDocuments({record:record(vals),templateStore:physicalStore});expect(r.blockers).toEqual([]);expect(r.ready).toBe(true);
  const mem=r.documents.find(d=>d.kind==="MEMORY")!,ppt=r.documents.find(d=>d.kind==="PPT")!,overlays=["SUCCESSIVE_NEEDS_CATALOGUE"] as const;
  expect(auditCanonicalOdtStructure({bytes:mem.bytes,document:"MEMORY",family:"SUPPLY",overlays}).ready).toBe(true);
  expect(auditCanonicalOdtStructure({bytes:ppt.bytes,document:"PPT",family:"SUPPLY",overlays}).ready).toBe(true);
  expect(visibleOdtParagraphs(mem.bytes).join(" ")).toContain("no obligan a agotar el crédito ni a adquirir una cantidad mínima");expect(visibleOdtParagraphs(ppt.bytes).join(" ")).toContain("No se garantiza el consumo íntegro");
 });
});
