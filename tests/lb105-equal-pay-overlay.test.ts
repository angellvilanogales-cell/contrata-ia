import {describe,it,expect} from "vitest";
import {applyEqualPayLegalOverlay,EQUAL_PAY_PENDING_TEXT,parseEqualPayPenalty,equalPayOverlayManifest,supplyEqualPayDecision} from "../src/application/intake/lb105/EqualPayLegalOverlay";
import {JDA_SUPPLY_ASA_2026} from "../src/domain/documentModel/JdaSupplyAsaOctober2026Model";
import type {UniversalEvidenceRecord} from "../src/application/intake/lb52/UniversalEvidenceWorkspace";
import type {OdtZipEntry} from "../src/application/intake/lb23/OdtPackageCodec";
const decision="1,25\n4\nUna omisión subsanable y aislada es de menor gravedad; se distingue de la infracción persistente acreditada de mayor gravedad según su impacto.\nLa persona responsable recabará declaración y datos agregados estrictamente pertinentes, con requerimiento documentado cuando proceda.";
const sample=(kind:"SUPPLY"|"SERVICE"):OdtZipEntry[]=>{
 const body=["13. Obligaciones laborales","Lo indicado en el párrafo anterior se establece sin perjuicio de la potestad del órgano de contratación y las condiciones salariales inferiores.","Son causas de resolución del contrato las previstas en los artículos 211 y "+(kind==="SUPPLY"?"306":"313")+" de la LCSP.","ANEXO I",kind==="SUPPLY"?"Penalidades por incumplimiento de las obligaciones en materia medioambiental, social o laboral: No":"Penalidades por incumplimiento de obligaciones ambientales, sociales o laborales: No.",kind==="SUPPLY"?"En caso afirmativo, especificar: No procede":"Supuestos y penalidades específicas: No procede.","ANEXO II"];
 const xml="<office:text>"+body.map(s=>'<text:p text:style-name="Text_20_body">'+s+'</text:p>').join("")+"</office:text>";
 return [{name:"content.xml",bytes:Buffer.from(xml),method:0,modTime:0,modDate:0,externalAttributes:0}];
};
describe("Actualización jurídica versionada (RDL 39/2026)",()=>{
 it("exige porcentajes y graduación expresos, no infiere ni duplica",()=>{
  expect(parseEqualPayPenalty(decision)).toMatchObject({lesser:1.25,greater:4});
  const single=parseEqualPayPenalty(decision.replace("\n4\n","\nÚNICA\n"));
  expect(single).toMatchObject({lesser:1.25,greater:null});
  const alternative=parseEqualPayPenalty("REVISAR: Se propone otra escala razonada según la gravedad y el alcance, pendiente de revisar por el órgano competente.");
  expect(equalPayOverlayManifest(JDA_SUPPLY_ASA_2026.AUTOFINANCED.sha256,alternative)).toMatchObject({status:"APPLIED_PENDING_PENALTIES",alternativeForLegalReview:expect.stringContaining("otra escala")});
  for(const s of ["No procede","1\n1\n"+decision.split("\n").slice(2).join("\n"),decision.replace("1,25","0"),decision.replace("\n4\n","\n11\n")])expect(()=>parseEqualPayPenalty(s)).toThrow(/Penalidades/);
 });
 it("no presume validación humana ni admite un No genérico",()=>{
  const record={fields:{"administrative.pcapAnnexIResidualDecisions":{status:"HUMAN_VALIDATED",humanValidated:true,value:{environmentalSocialPenalty:"No",equalPayPenalties:decision}}}} as unknown as UniversalEvidenceRecord;
  expect(supplyEqualPayDecision(record)).toBeUndefined();
  Object.assign(record.fields["administrative.pcapAnnexIResidualDecisions"]!,{humanValidation:{by:"ensayo",at:"2026-12-27"}});
  expect(supplyEqualPayDecision(record)).toMatchObject({greater:4});
 });
 for(const [kind,hash] of [["SUPPLY",JDA_SUPPLY_ASA_2026.AUTOFINANCED.sha256],["SERVICE","46b4c7e99dd8679170e8d4a2e36d1a8f63ae0014d5379b721f4d3c3f348d8835"]] as const){
  it(kind+": aplica condición de ejecución, penalidad separada y vías de eventual resolución",()=>{
    const orig=sample(kind),copied=applyEqualPayLegalOverlay(orig,kind,hash,parseEqualPayPenalty(decision));
    const text=Buffer.from(copied[0]!.bytes).toString("utf8");
    expect(Buffer.from(orig[0]!.bytes).toString()).not.toContain("transparencia retributiva");
    expect(text).toContain("contratista y las subcontratistas");
    expect(text).toContain("resolución administrativa o judicial firme");
    expect(text).toContain("constatado previamente");
    expect(text).toContain("no se produce automáticamente");
    expect(text).toContain("audiencia previa de la contratista");
    expect(text).toContain("audiencia a dicha representación");
    expect(text).toContain("Menor gravedad: 1,25 %");
    expect(text).toContain("Mayor gravedad: 4 %");
    expect(text).toContain("no excederá del 10 %");
    expect(text).toContain("su conjunto del 50 %");
    expect(text).toContain("no excluye el régimen específico");
    expect(()=>applyEqualPayLegalOverlay(copied,kind,hash,parseEqualPayPenalty(decision))).toThrow(/segunda aplicación/);
    const pending=Buffer.from(applyEqualPayLegalOverlay(orig,kind,hash,undefined)[0]!.bytes).toString();
    expect(pending).toContain(EQUAL_PAY_PENDING_TEXT);
    expect(pending).not.toContain("Menor gravedad:");
    expect(equalPayOverlayManifest(hash,undefined).blockers).toHaveLength(1);
    expect(()=>applyEqualPayLegalOverlay(orig,kind,"modelo desconocido",undefined)).toThrow(/no acreditado/);
  });
 }
});
