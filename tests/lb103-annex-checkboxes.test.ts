import {describe,it,expect} from "vitest";
import {readFileSync} from "node:fs";
import {readOdtZip} from "../src/application/intake/lb23/OdtPackageCodec";
import {auditSupplyCheckboxes,completeSupplyCheckboxes,assertSupplyCheckboxChoices,supplyCheckboxIssues} from "../src/application/intake/lb95/SupplyAsaAnnexCheckboxes";
import type {UniversalEvidenceRecord} from "../src/application/intake/lb52/UniversalEvidenceWorkspace";
import type {EvidenceField} from "../src/domain/expediente/EvidenceField";

const FIELD="administrative.pcapAnnexIResidualDecisions";
const base={representationReview:"GENERAL",reservedEntities:"NO_PROCEDE",reservedScopeMode:"NO_PROCEDE",reservedScope:"No procede",ensCategory:"NO_PROCEDE",ensRequirements:"No procede",urgentResolutionDate:"No procede",maxOfferableLots:"No procede",maxAwardableLots:"No procede",subcontractInfringementPenalty:"0",subcontractInfringementResolution:"No",personalDataTreatment:"No"};
const record=(values:Record<string,unknown>,row:Record<string,unknown>=base):UniversalEvidenceRecord=>{
 const at="2026-12-23T09:00:00Z";
 return {caseId:"EXP-SIM-BOXES",updatedAt:at,fields:Object.fromEntries(Object.entries({[FIELD]:row,"lots.divisionIntoLots":false,"administrative.reservedContractDa4":false,"processing.processingType":"ORDINARIA","security.ensRegime":"No se activa conformidad ENS porque no se declaran sistemas del contratista que sustenten el servicio público. Motivación: simulación.",...values}).map(([key,value])=>[key,{key,value,status:"HUMAN_VALIDATED",humanValidated:true,humanValidationRequired:true,humanValidation:{by:"SIMULACION NO ADMINISTRATIVA",at},sources:[{kind:"USER_INPUT",sourceId:"SIMULACION"}]} as EvidenceField<unknown>]))};
};
const model=(mode:string)=>Buffer.from(readOdtZip(readFileSync("knowledge/runtime-templates/JDA-PCAP-SUPPLY-ASA-"+mode+"-2026-10-16.odt")).find(e=>e.name==="content.xml")!.bytes).toString();
const nonAuthority=(xml:string)=>[...xml.matchAll(/<form:checkbox\b[^>]*>/g)].map(m=>m[0]).filter(t=>/xml:id="control(?:[4-9]\d|\d{3,})"/.test(t));

describe("Casillas de la autoridad del Anexo I, modelos oficiales ASA acreditados",()=>{
 for(const mode of ["AUTOFINANCED","EU_FUNDS"])it("clasifica todas las casillas de "+mode+" y resuelve solo las decisiones confirmadas",()=>{
  const src=model(mode),r=record({});
  const before=auditSupplyCheckboxes(src,r);expect(before.controlCount).toBe(39);
  expect(before.requiresReview).toBeGreaterThan(0);
  const completed=completeSupplyCheckboxes(src,r,base);
  const audit=auditSupplyCheckboxes(completed,r);
  expect(audit.rows.filter(x=>x.classification==="REQUIRES_REVIEW")).toEqual([]);
  expect(audit.controlCount).toBe(39);expect(audit.checkedCount).toBe(4);
  expect(audit.rows.filter(x=>x.classification==="CONDITIONAL_NOT_APPLICABLE")).toHaveLength(29);
  expect(audit.rows.filter(x=>x.checked).map(x=>x.controlId)).toEqual(["control1","control3","control9","control11"]);
  expect(nonAuthority(completed)).toEqual(nonAuthority(src));
  expect(completeSupplyCheckboxes(completed,r,base)).toBe(completed);
 });
 it("marca la reserva parcial y la acreditación de aptitud, los límites, la urgencia, ENS y la subcontratación concretos",()=>{
  const row={...base,representationReview:"INSTRUMENTAL",reservedEntities:"BOTH",reservedScopeMode:"LOTS",reservedScope:"1, 3",maxOfferableLots:"2",maxAwardableLots:"1",ensCategory:"MEDIUM",urgentResolutionDate:"23/12/2026",subcontractInfringementPenalty:"25",subcontractInfringementResolution:"Sí"};
  const r=record({"administrative.reservedContractDa4":true,"lots.divisionIntoLots":true,"lots.lots":[{id:"1"},{id:"2"},{id:"3"}],"processing.processingType":"URGENTE","security.ensRegime":"ENS aplicable. Categoría declarada por el órgano competente: MEDIUM. Evidencia: simulación."},row);
  for(const mode of ["AUTOFINANCED","EU_FUNDS"]){
   const completed=completeSupplyCheckboxes(model(mode),r,row),audit=auditSupplyCheckboxes(completed,r);
   expect(audit.rows.filter(x=>x.classification==="REQUIRES_REVIEW")).toEqual([]);
   expect(audit.rows.filter(x=>x.checked).map(x=>x.controlId)).toEqual(["control2","control4","control5","control6","control8","control10","control11","control12","control14","control16","control17","control18","control19"]);
   expect(audit.rows.find(x=>x.controlId==="control8")?.text).toContain("1, 3");
   expect(audit.rows.find(x=>x.controlId==="control10")?.text).toContain("23/12/2026");
  }
 });
 it.skipIf(!process.env.CONTRATA_CHECKBOX_OLD_ZIP)("contrasta el ZIP real de Render anterior a la revisión de casillas",()=>{
   const packageBytes=readFileSync(process.env.CONTRATA_CHECKBOX_OLD_ZIP!);
   const pcap=readOdtZip(packageBytes).find(e=>e.name.startsWith("PCAP_")&&e.name.endsWith(".odt"))!;
   const old=Buffer.from(readOdtZip(pcap.bytes).find(e=>e.name==="content.xml")!.bytes).toString();
   const {representationReview:_,...legacy}=base;
   const r=record({},legacy),audit=auditSupplyCheckboxes(old,r);
   expect(audit.controlCount).toBe(39);
   expect(audit.checkedCount).toBe(3);
   expect(audit.rows.filter(x=>x.classification==="REQUIRES_REVIEW").map(x=>x.controlId)).toEqual(["control11","control12"]);
   const corrected=completeSupplyCheckboxes(old,record({}),base);
   expect(auditSupplyCheckboxes(corrected,record({})).requiresReview).toBe(0);
   expect(nonAuthority(corrected)).toEqual(nonAuthority(old));
 });
 it("impide ambigüedad, contradicciones, falta de acreditación y marcas inventadas",()=>{
  expect(()=>assertSupplyCheckboxChoices({...base,representationReview:""})).toThrow(/bastanteos/);
  expect(()=>assertSupplyCheckboxChoices({...base,urgentResolutionDate:"31/02/2026"})).toThrow(/urgencia/);
  expect(supplyCheckboxIssues(record({}),{...base,reservedEntities:"CEE"})).toContain("contradicen");
  expect(supplyCheckboxIssues(record({}),{...base,ensCategory:"HIGH"})).toContain("D19");
  expect(supplyCheckboxIssues(record({"security.ensRegime":undefined}),{...base,ensCategory:"HIGH"})).toContain("D19");
  expect(supplyCheckboxIssues(record({}),{...base,personalDataTreatment:"Sí"})).toContain("15.C");
  const src=model("AUTOFINANCED"),r=record({});
  const repaired=completeSupplyCheckboxes(src,r,base);
  const wrong=repaired.replace(/(<form:checkbox\b[^>]*xml:id="control12"[^>]*form:current-state=")unchecked"/,'$1checked"');
  expect(auditSupplyCheckboxes(wrong,r).rows.find(x=>x.controlId==="control12")?.classification).toBe("REQUIRES_REVIEW");
  expect(()=>completeSupplyCheckboxes(src.replace('draw:control="control11"','draw:control="unknown"'),r,base)).toThrow(/Casillas/);
 });
});
