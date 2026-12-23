import {describe,expect,it} from "vitest";
import { readFileSync } from "node:fs";
import { readOdtZip, writeOdtZip, type OdtZipEntry } from "../src/application/intake/lb23/OdtPackageCodec";
import { applyDocumentTypography, auditDocumentHyphenation, DOCUMENT_BODY_FONT_SIZE_PT } from "../src/application/intake/lb105/DocumentTypography";
import { auditCanonicalOdtVisualProfile } from "../src/application/intake/lb105/CanonicalOdtVisualAudit";
import { normalizeSupplyGeneralOdtLb105 } from "../src/application/intake/lb105/SupplyCanonicalOdtNormalization";
import { prepareSupplyEditorialLayout } from "../src/application/intake/lb94/SupplyEditorialLayout";

const BODY="CI_LB105_Body";
function entry(name:string,value:string|Uint8Array,method:0|8=8):OdtZipEntry{return{name,bytes:typeof value==="string"?Buffer.from(value):value,method,modTime:0,modDate:0,externalAttributes:0};}
function part(bytes:Uint8Array,name:string){return Buffer.from(readOdtZip(bytes).find(e=>e.name===name)!.bytes).toString("utf8");}
function block(xml:string,name:string){return xml.match(new RegExp(`<style:style\\b(?=[^>]*style:name="${name}")[^>]*>[\\s\\S]*?<\\/style:style>`))?.[0]??"";}
const input=()=>writeOdtZip([
 entry("mimetype","application/vnd.oasis.opendocument.text",0),
 entry("META-INF/manifest.xml",'<manifest:manifest xmlns:manifest="urn:m"/>'),
 entry("Pictures/logo.png",new Uint8Array([1,2,3,4])),
 entry("content.xml",'<office:document-content xmlns:office="urn:o" xmlns:text="urn:t"><office:automatic-styles/><office:body><office:text><text:p>ANTIGUO</text:p></office:text></office:body></office:document-content>'),
 entry("styles.xml",'<office:document-styles xmlns:office="urn:o" xmlns:style="urn:s" xmlns:fo="urn:f" xmlns:text="urn:t" xmlns:draw="urn:d" xmlns:xlink="urn:x"><office:styles><style:style style:name="Existing" style:family="paragraph"/><style:style style:name="Other" style:family="paragraph"><style:text-properties fo:font-size="8pt" fo:hyphenate="true" style:font-name="Existing Family"/></style:style></office:styles><office:automatic-styles><style:page-layout style:name="pm"><style:page-layout-properties fo:page-width="20cm"/></style:page-layout></office:automatic-styles><office:master-styles><style:master-page style:name="M"><style:header><text:p><draw:frame><draw:image xlink:href="Pictures/logo.png"/></draw:frame></text:p></style:header><style:footer><text:p><text:page-number/></text:p></style:footer></style:master-page></office:master-styles></office:document-styles>'),
]);
describe("Perfil tipográfico de entrega, sin alterar los activos acreditados",()=>{
 for(const kind of ["MEMORY","PPT"] as const)it(`genera ${kind} a 10,5 puntos justificado, preserva tipografía y jerarquía`,()=>{
  const source=normalizeSupplyGeneralOdtLb105(input(),kind);
  expect(auditCanonicalOdtVisualProfile(source).ready).toBe(true);
  expect(auditCanonicalOdtVisualProfile(source,"DELIVERY").ready).toBe(false);
  const bytes=prepareSupplyEditorialLayout(source,kind,[]);
  expect(auditCanonicalOdtVisualProfile(bytes,"DELIVERY").blockers).toEqual([]);
  const styles=part(bytes,"styles.xml");
  expect(block(styles,BODY)).toContain(`fo:font-size="${DOCUMENT_BODY_FONT_SIZE_PT}pt"`);
  expect(block(styles,BODY)).toContain('fo:text-align="justify"');
  expect(block(styles,BODY)).toContain('style:font-name="Source Sans Pro"');
  expect(block(styles,BODY)).toContain('fo:hyphenate="false"');
  expect(block(styles,"CI_LB105_Title")).toEqual(block(part(source,"styles.xml"),"CI_LB105_Title"));
  expect(block(styles,"Other")).toContain('fo:font-size="8pt"');
  expect(block(styles,"Other")).toContain('style:font-name="Existing Family"');
  expect(block(styles,"Other")).toContain('fo:hyphenate="false"');
  expect(block(part(source,"styles.xml"),BODY)).toContain('fo:font-size="10pt"');
 });
 it("elimina únicamente guiones discrecionales y desactiva herencias",()=>{
  const entries=readOdtZip(input()).map(e=>e.name==="content.xml"?{...e,bytes:Buffer.from('<office:text><text:p>contra\u00adtación; pres&#173;cripción; adminis&#xAD;trativo; CPV 30190000-7.</text:p></office:text>')}:e);
  const source=writeOdtZip(entries);
  const bytes=applyDocumentTypography(source);
  expect(auditDocumentHyphenation(bytes)).toEqual([]);
  expect(part(bytes,"content.xml")).toContain("contratación; prescripción; administrativo; CPV 30190000-7.");
  expect(part(source,"content.xml")).toContain("\u00ad");
  expect(applyDocumentTypography(bytes)).toEqual(bytes);
 });
 it("conserva los estilos de fila, impide su corte y repite solo el encabezado real",()=>{
  const row=(style:string,value:string)=>`<table:table-row${style?` table:style-name="${style}"`:""}><table:table-cell><text:p>${value}</text:p></table:table-cell></table:table-row>`;
  const table=(name:string,rows:string)=>`<table:table table:name="${name}">${rows}</table:table>`;
  const sourceXml=`<office:document-content><office:automatic-styles><style:style style:name="OfficialRow" style:family="table-row"><style:table-row-properties style:min-row-height="0.5cm"/></style:style></office:automatic-styles><office:body><office:text>${table("Tabla2",row("OfficialRow","Encabezado")+row("","Actividad"))}${table("Tabla4",row("OfficialRow","Consulta"))}${table("Licitador",row("OfficialRow","Campo reservado"))}</office:text></office:body></office:document-content>`;
  const source=writeOdtZip(readOdtZip(input()).map(e=>e.name==="content.xml"?{...e,bytes:Buffer.from(sourceXml)}:e));
  const bytes=applyDocumentTypography(source,[],["Tabla2","Tabla4"],["Tabla2"]);
  const xml=part(bytes,"content.xml");
  expect(block(xml,"OfficialRow")).not.toContain("fo:keep-together");
  expect(block(xml,"CI_Keep_Row_OfficialRow")).toContain('style:min-row-height="0.5cm" fo:keep-together="always"');
  expect(block(xml,"CI_Keep_Row_Default")).toContain('fo:keep-together="always"');
  expect(xml).toContain(table("Tabla2",`<table:table-header-rows>${row("CI_Keep_Row_OfficialRow","Encabezado")}</table:table-header-rows>${row("CI_Keep_Row_Default","Actividad")}`));
  expect(xml).toContain(table("Tabla4",row("CI_Keep_Row_OfficialRow","Consulta")));
  expect(xml).toContain(table("Licitador",row("OfficialRow","Campo reservado")));
  expect(part(source,"content.xml")).toBe(sourceXml);
  expect(applyDocumentTypography(bytes,[],["Tabla2","Tabla4"],["Tabla2"])).toEqual(bytes);
 });
 for(const model of ["AUTOFINANCED","EU_FUNDS"] as const)it(`comprueba el PCAP físico ${model} de octubre 2026`,()=>{
  const source=readFileSync(`knowledge/runtime-templates/JDA-PCAP-SUPPLY-ASA-${model}-2026-10-16.odt`);
  expect(auditDocumentHyphenation(source).length).toBeGreaterThan(0);
  const bytes=applyDocumentTypography(source,["Text_20_body","Normal"]);
  expect(auditDocumentHyphenation(bytes)).toEqual([]);
  const before=part(source,"styles.xml"),after=part(bytes,"styles.xml");
  const bodyBefore=block(before,"Text_20_body"),bodyAfter=block(after,"Text_20_body");
  expect(bodyAfter).toContain('fo:font-size="10.5pt"');
  const normalAfter=block(after,"Normal"),normalBefore=block(before,"Normal");
  expect(normalAfter).toContain('fo:font-size="10.5pt"');expect(normalAfter).toContain('fo:text-align="justify"');
  expect(normalAfter.match(/style:font-name="[^"]+"/)?.[0]).toBe(normalBefore.match(/style:font-name="[^"]+"/)?.[0]);
  expect(bodyAfter).toContain('fo:text-align="justify"');
  expect(bodyAfter.match(/style:font-name="[^"]+"/)?.[0]).toBe(bodyBefore.match(/style:font-name="[^"]+"/)?.[0]);
  const body=(xml:string)=>xml.slice(xml.indexOf("<office:body>"));
  expect(body(part(bytes,"content.xml"))).toEqual(body(part(source,"content.xml")).replace(/\u00ad/g,""));
  expect(block(after,"Footnote")).toEqual(block(before,"Footnote").replace(/fo:hyphenate="true"/g,'fo:hyphenate="false"'));
  expect(readOdtZip(bytes).filter(e=>e.name.startsWith("Pictures/")).map(e=>e.bytes)).toEqual(readOdtZip(source).filter(e=>e.name.startsWith("Pictures/")).map(e=>e.bytes));
 });
});
