import {describe,expect,it} from "vitest";
import {renderServiceAsaAnnexExecution,validateServiceAsaAnnexExecution,SERVICE_ASA_ANNEX_EXECUTION_FIELDS} from "../src/application/intake/lb96/ServiceAsaAnnexExecution";
import type {UniversalEvidenceRecord} from "../src/application/intake/lb52/UniversalEvidenceWorkspace";
type Fields=UniversalEvidenceRecord["fields"];
const evidence=(value:unknown)=>({value,status:"HUMAN_VALIDATED",humanValidated:true,humanValidation:{by:"ensayo",at:"2026-12-22T00:00:00Z"}});
const texts=(a:Parameters<typeof renderServiceAsaAnnexExecution>[0], f:Fields={})=>renderServiceAsaAnnexExecution(a,f).map(x=>x.paragraphs.join(" ")).join("\n");
describe("Anexo I de servicios ASA · subcontratación, penalidades, pago, ejecución y suspensión",()=>{
 it("no presume respuestas negativas ni características particulares",()=>{
  const text=texts({});
  expect(text).toContain("Pagos directos a subcontratistas: Pendiente");
  expect(text).toContain("Seguro específico de responsabilidad de la ejecución: Pendiente");
  expect(text).toContain("Cesión del contrato: Pendiente");
  const fields:Fields={"execution.assignmentRegime":{value:"Se admite la cesión contractual",status:"PROPOSED"} as unknown as Fields[string]};
  expect(texts({},fields)).toContain("Cesión del contrato: Pendiente");
 });
 it("distingue control de pagos, pago directo y programa de abonos preparatorios",()=>{
  const result=texts({
   subDirectPay:{choice:"YES",detail:"Por cuenta de la contratista\nMensual\nRegistro ficticio"},
   subPaymentCheck:{choice:"CHECK",detail:"Cotejo trimestral de facturas y pagos."},
   advancePayments:{choice:"YES",detail:"Acopio preparatorio\nPrograma aprobado\nInventario conformado\nDeducción en pagos sucesivos"},
   workPlan:{choice:"YES",detail:"Plan en diez días hábiles, con calendario y asignación de tareas."},
  });
  expect(result).toContain("Periodicidad del pago: Mensual");
  expect(result).toContain("Cotejo trimestral de facturas y pagos.");
  expect(result).toContain("No se establece penalidad documental específica.");
  expect(result).toContain("asegurados mediante garantía");
  expect(result).toContain("Plan de amortización: Deducción en pagos sucesivos");
 });
 it("comprueba límites y las partes requeridas antes de renderizar",()=>{
  expect(()=>validateServiceAsaAnnexExecution({subInfringement:{choice:"PENALTY",detail:"55 %: por infracción acreditada."}},{})).toThrow(/50/);
  expect(()=>validateServiceAsaAnnexExecution({protectedExecution:{choice:"YES",detail:"150 %\nControl mediante justificantes."}},{})).toThrow(/porcentaje/);
  expect(()=>validateServiceAsaAnnexExecution({subDirectPay:{choice:"YES",detail:"Mensual"}},{})).toThrow(/3 líneas/);
  expect(()=>validateServiceAsaAnnexExecution({confidentialTerm:{choice:"LONGER",detail:"4"}},{})).toThrow(/superior a cinco/);
 });
 it("respeta las decisiones validadas sobre datos y cesión",()=>{
  const f={"service.guidedDataScenario":evidence("PROCESSOR"),"execution.assignmentRegime":evidence("Se admite la cesión contractual de forma inequívoca"),"execution.assignmentRequirements":evidence("Autorización previa y expresa.")} as unknown as Fields;
  expect(texts({},f)).toMatch(/servidores[^\n]+Sí, deberá declararse/u);
  expect(texts({},f)).toContain("Medidas especiales de seguridad por disposición legal o reglamentaria: Sí.");
  expect(texts({},f)).toContain("Cesión del contrato: Sí");
  expect(()=>texts({subSecurity:{choice:"NO"}},f)).toThrow(/encargo de tratamiento/);
  expect(()=>texts({assignmentGround:{choice:"MOTIVATE",detail:"No cabe cesión por razones detalladas."}},f)).toThrow(/se admite/);
 });
 it("mantiene los destinos propios separados, sin reescribir epígrafes gestionados en otros bloques",()=>{
  expect(new Set(SERVICE_ASA_ANNEX_EXECUTION_FIELDS.map(f=>f.key)).size).toBe(SERVICE_ASA_ANNEX_EXECUTION_FIELDS.length);
  const c=renderServiceAsaAnnexExecution({},{});
  for(const [i,x] of c.entries()) expect(c.slice(i+1).some(y=>y.index>=x.index&&y.index<=(x.through??x.index))).toBe(false);
  expect(c.some(x=>x.index===895&&x.through===905)).toBe(true);
  for(const n of [855,856,858,860,866,909,918,919,921,923,931,949,973]) expect(c.some(x=>x.index<=n&&(x.through??x.index)>=n)).toBe(false);
 });
});
