import {describe,it,expect} from "vitest";
import {readFileSync} from "node:fs";
import {readOdtZip,writeOdtZip,type OdtZipEntry} from "../src/application/intake/lb23/OdtPackageCodec";
import {applyDocumentEditorialState,applyDocumentEditorialStateDetailedEntries,auditDocumentEditorialStateEntries,documentReviewSpan} from "../src/application/intake/lb105/DocumentTypography";
import {extractContractingAuthorityAnexoIText,odtContentXmlToText} from "../src/application/intake/lb35/JuntaSupplyAsaAnexoIResidualAudit";
const e=(name:string,bytes:string|Uint8Array,method:0|8=8):OdtZipEntry=>({name,bytes:typeof bytes==="string"?Buffer.from(bytes):bytes,method,modTime:0,modDate:0,externalAttributes:0});
const part=(entries:readonly OdtZipEntry[],name:string)=>Buffer.from(entries.find(e=>e.name===name)!.bytes).toString();
const p=(text:string,style="Body")=>`<text:p text:style-name="${style}">${text}</text:p>`;
const fixture=(extra="")=>[e("mimetype","application/vnd.oasis.opendocument.text",0),e("Pictures/Junta.png",new Uint8Array([0,5,8,2])),e("styles.xml",`<office:document-styles><office:styles><style:default-style style:family="paragraph"><style:text-properties fo:color="#555555" fo:font-weight="bold"/></style:default-style><style:style style:name="Normal" style:family="paragraph"><style:text-properties fo:color="#ffffff"/></style:style><style:style style:name="Internet_20_link" style:family="text"><style:text-properties fo:color="#00FF00" fo:font-weight="bold" style:text-underline-style="solid"/></style:style></office:styles><office:automatic-styles/></office:document-styles>`),e("content.xml",`<office:document-content><office:automatic-styles><style:style style:name="Body" style:family="paragraph"><style:paragraph-properties fo:text-align="justify"/><style:text-properties fo:font-size="10.5pt" fo:font-weight="bold" fo:color="#112233"/></style:style><style:style style:name="Inherit" style:family="text"><style:text-properties fo:font-weight="bold" fo:color="#aa0011"/></style:style><style:style style:name="Heading_20_1" style:family="paragraph"><style:text-properties fo:font-size="12pt" fo:color="#00FF00"/></style:style></office:automatic-styles><office:body><office:text>${p('ANEXO I - CARACTERÍSTICAS DEL CONTRATO')}${p('Autoridad: Sí/No')}${p('ANEXO I')}${p('CARACTERÍSTICAS DEL CONTRATO')}${p('Autoridad: <text:span text:style-name="Inherit">S</text:span>í<text:span text:style-name="Inherit">/No</text:span>')}${p('Autoridad: Sí/No')}${p('Justificación: dato <text:span text:style-name="Inherit">por</text:span><text:s/>validar.')}${p('1.A. RÉGIMEN JURÍDICO: texto confirmado.')}${p('ANEXO II')}${p('Autoridad: Sí/No')}${p('Licitador: ________')}${p('<text:a xlink:href="https://example.invalid" text:style-name="Internet_20_link">Enlace</text:a>')}${extra}<text:h text:style-name="Heading_20_1"><text:span text:style-name="Inherit">Título <text:sequence text:name="secuencia">1</text:sequence></text:span></text:h></office:text></office:body></office:document-content>` )];

describe("Estado editorial de los tres documentos, separado de su autorización jurídica",()=>{
 it("marca solo el campo exacto de la Administración y la frase aportada; deja intactos formularios, enlaces y logotipo",()=>{
  const source=fixture();const annex=extractContractingAuthorityAnexoIText(part(source,"content.xml")).split(/\r?\n/u);const line=annex.findIndex(x=>x==="Autoridad: Sí/No")+1;expect(line).toBeGreaterThan(0);
  const marks=[{text:"Autoridad: Sí/No",state:"PENDING",scope:"SUPPLY_ANNEX_I",mark:"RESIDUAL",line},{text:"dato por validar",state:"PROPOSAL"},{text:"texto inexistente",state:"PENDING"}] as const;
  const r=applyDocumentEditorialStateDetailedEntries(source,"DRAFT",marks);
  expect(r.unmatched).toEqual([marks[2]]);
  const content=part(r.entries,"content.xml"),styles=part(r.entries,"styles.xml");
  expect(odtContentXmlToText(content)).toBe(odtContentXmlToText(part(source,"content.xml")));
  expect(content.match(/text:style-name="CI_Editorial_Pending"/gu)?.length).toBe(3);
  expect(content).toContain('Autoridad: Sí/No</text:p>');
  expect(content).toContain('Licitador: ________</text:p>');
  expect(content).toContain('text:style-name="CI_Editorial_Proposal">dato ');
  expect(content).toContain('text:style-name="CI_Editorial_Proposal">por');
  expect(content).toContain('text:style-name="CI_Editorial_Proposal">validar');
  expect(styles).toContain('style:text-underline-style="solid"');
  expect(content).toContain('xlink:href="https://example.invalid"');
  expect(r.entries.find(x=>x.name==="Pictures/Junta.png")?.bytes).toEqual(source.find(x=>x.name==="Pictures/Junta.png")?.bytes);
  expect(auditDocumentEditorialStateEntries(r.entries,"DRAFT").ready).toBe(true);
  expect(part(source,"styles.xml")).toContain("#555555");
 });
 it("impide que una propuesta explícita se haga pasar por definitiva y conserva los campos dinámicos",()=>{
  const source=fixture(p(documentReviewSpan("Propuesta de resolución","PROPOSAL")));
  const d=applyDocumentEditorialStateDetailedEntries(source,"DRAFT");
  const c=part(d.entries,"content.xml");
  expect(c).toContain('fo:color="#005BBB"');expect(c).toContain('<text:span text:style-name="CI_Editorial_Heading"><text:sequence text:name="secuencia">1</text:sequence></text:span>');
  expect(auditDocumentEditorialStateEntries(d.entries,"FINAL").ready).toBe(false);
  expect(()=>applyDocumentEditorialStateDetailedEntries(d.entries,"FINAL")).toThrow(/sin validar/);
  expect(()=>applyDocumentEditorialStateDetailedEntries(source,"FINAL",[{text:"x",state:"PENDING"}])).toThrow(/pendientes/);
  expect(applyDocumentEditorialState(writeOdtZip(d.entries),"DRAFT")).toEqual(writeOdtZip(d.entries));
 });
 it("deja los títulos en negrita, el contenido ordinario normal y el definitivo sin colores",()=>{
  const r=applyDocumentEditorialStateDetailedEntries(fixture(),"FINAL");const c=part(r.entries,"content.xml"),s=part(r.entries,"styles.xml");
  expect(c).not.toContain('#112233');expect(s).not.toContain('#00FF00');
  expect(c).toMatch(/style:name="Body"[\s\S]*?fo:font-weight="normal"[\s\S]*?<\/style:style>/u);
  expect(c).toMatch(/style:name="Heading_20_1"[\s\S]*?fo:font-weight="bold"[\s\S]*?<\/style:style>/u);
  expect(c).toContain('text:style-name="CI_Editorial_Heading">1.A. RÉGIMEN JURÍDICO:</text:span> texto confirmado.');
  expect(auditDocumentEditorialStateEntries(r.entries,"FINAL").ready).toBe(true);
 });
 for(const fund of ["AUTOFINANCED","EU_FUNDS"])it(`localiza cada candidato físico en el modelo real de suministros ${fund} sin tocar los anexos del licitador`,()=>{
  const source=readOdtZip(readFileSync(`knowledge/runtime-templates/JDA-PCAP-SUPPLY-ASA-${fund}-2026-10-16.odt`));const old=part(source,"content.xml");const lines=extractContractingAuthorityAnexoIText(old).split(/\r?\n/u).map((text,index)=>({text:text.trim().slice(0,1000),line:index+1,state:"PENDING" as const,scope:"SUPPLY_ANNEX_I" as const,mark:"RESIDUAL" as const})).filter(x=>/_{3,}|Sí\s*\/\s*No/iu.test(x.text));
  const r=applyDocumentEditorialStateDetailedEntries(source,"DRAFT",lines);expect(r.unmatched).toEqual([]);expect(lines.length).toBeGreaterThan(100);expect(auditDocumentEditorialStateEntries(r.entries,"DRAFT").ready).toBe(true);
  expect(odtContentXmlToText(part(r.entries,"content.xml"))).toBe(odtContentXmlToText(old));
  expect(source.filter(x=>x.name.startsWith("Pictures/")).map(x=>x.bytes)).toEqual(r.entries.filter(x=>x.name.startsWith("Pictures/")).map(x=>x.bytes));
 });
});
