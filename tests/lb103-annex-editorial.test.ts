import { describe, expect, it } from "vitest";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { createHash } from "node:crypto";
import { applySupplyAsaAnnexEditorialEntries, normalizeSupplyAsaAnnexEditorialXml } from "../src/application/intake/lb95/SupplyAsaAnnexEditorial";
import { readOdtZip, writeOdtZip } from "../src/application/intake/lb23/OdtPackageCodec";
import { extractContractingAuthorityAnexoIText } from "../src/application/intake/lb35/JuntaSupplyAsaAnexoIResidualAudit";
import { JDA_SUPPLY_ASA_2026 } from "../src/domain/documentModel/JdaSupplyAsaOctober2026Model";

const p = (s: string) => '<text:p text:style-name="P1">'+s+'</text:p>';
const span = (s: string) => '<text:span text:style-name="T1">'+s+'</text:span>';
const label = "En su caso, términos del seguro:";
const filled = p(span(label+" ")+span("_")+span("Póliza de seguro a concretar por la mesa."));
const header = p("ANEXO I")+p("CARACTERÍSTICAS DEL CONTRATO");
const footer = p("ANEXO II");
describe("Acabado de los rótulos del Anexo I de suministro",()=>{
  it("repara exclusivamente límites entre rótulo y valor, incluidas divisiones en varios spans",()=>{
    const source=filled+header+filled+p(span("P")+span("rograma de trabajo")+span(":")+span("No"))+
      p(span("Importe total (IVA incluido): ")+span("1.210,00")+span("euros."))+
      p(span(label)+span("_______"))+p(span("No procede: _CPV-123"))+
      p(span("https://example.org/a_b CPV 12345678-9"))+footer+filled;
    const updated=normalizeSupplyAsaAnnexEditorialXml(source);
    expect(updated).toBe(filled+header+filled.replace(span("_"),span(""))+
      p(span("P")+span("rograma de trabajo")+span(":")+span("<text:s/>No"))+
      p(span("Importe total (IVA incluido): ")+span("1.210,00")+span("<text:s/>euros."))+
      p(span(label)+span("_______"))+p(span("No procede: _CPV-123"))+
      p(span("https://example.org/a_b CPV 12345678-9"))+footer+filled);
    expect(normalizeSupplyAsaAnnexEditorialXml(updated)).toBe(updated);
  });
  it.each(Object.values(JDA_SUPPLY_ASA_2026))("deja intacta la fuente oficial $templateId, incluidos los blancos de los licitadores",model=>{
    const bytes=readFileSync("knowledge/runtime-templates/"+model.templateId+".odt");
    expect(createHash("sha256").update(bytes).digest("hex")).toBe(model.sha256);
    const source=readOdtZip(bytes);
    const result=applySupplyAsaAnnexEditorialEntries(source);
    expect(result.every((e,index)=>e===source[index])).toBe(true);
  });
  it.skipIf(!process.env.CONTRATA_ANNEX_EDITORIAL_OLD_ZIP)("repara la copia física del último caso Render",()=>{
    const archive=readOdtZip(readFileSync(process.env.CONTRATA_ANNEX_EDITORIAL_OLD_ZIP!));
    const source=archive.find(e=>e.name.startsWith("PCAP_")&&e.name.endsWith(".odt"))!;
    const original=readOdtZip(source.bytes);
    const repaired=applySupplyAsaAnnexEditorialEntries(original);
    const originalXml=Buffer.from(original.find(e=>e.name==="content.xml")!.bytes).toString();
    const repairedXml=Buffer.from(repaired.find(e=>e.name==="content.xml")!.bytes).toString();
    const annex=extractContractingAuthorityAnexoIText(repairedXml);
    expect(annex).not.toMatch(/:\s*_[^_\s]|\d+euros\.|programa de trabajo:No|operaciones preparatorias:No|abonos a cuenta:No/i);
    expect(annex).toContain("Importe total (IVA incluido): 1210,00 euros.");
    expect(annex).toContain("Información a la que se le atribuye carácter confidencial: No se declara");
    expect(repairedXml).toMatch(/style:name="ContrataEditorial_T1375"[^>]*>[\s\S]*?fo:font-size="10.5pt"/u);
    expect(repairedXml).toMatch(/style:name="ContrataEditorial_T1594"[^>]*>[\s\S]*?fo:font-size="10.5pt"/u);
    expect(normalizeSupplyAsaAnnexEditorialXml(repairedXml)).toBe(repairedXml);
    expect(repairedXml.slice(repairedXml.indexOf(">ANEXO II<"))).toBe(originalXml.slice(originalXml.indexOf(">ANEXO II<")));
    expect(repaired.every((entry,index)=>entry.name==="content.xml"||entry===original[index])).toBe(true);
    if(process.env.CONTRATA_ANNEX_EDITORIAL_OUT){
      mkdirSync(process.env.CONTRATA_ANNEX_EDITORIAL_OUT,{recursive:true});
      writeFileSync(process.env.CONTRATA_ANNEX_EDITORIAL_OUT+"/PCAP_CORREGIDO_NO_PUBLICABLE.odt",writeOdtZip(repaired));
    }
  });
});
