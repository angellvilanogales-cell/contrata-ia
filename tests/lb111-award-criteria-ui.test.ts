import vm from "node:vm";
import { describe,expect,it } from "vitest";
import { LB111_AWARD_CRITERIA_SCRIPT } from "../src/interfaces/lb103/LB111AwardCriteriaScript";
describe("LB111 · interfaz",()=>{
 it("ofrece dos criterios de fórmula editables para los suministros por necesidades",()=>{
  const script=LB111_AWARD_CRITERIA_SCRIPT.replace('if(document.readyState==="loading")','globalThis.proposal=supplyAwardProposal;if(document.readyState==="loading")');
  const context:any={MutationObserver:class {observe(){}},document:{readyState:"loading",addEventListener:()=>{}}};
  vm.runInNewContext(script,context);
  expect(context.proposal()).toMatchObject([{weight:90,evaluation:"FORMULA"},{weight:10,evaluation:"FORMULA",name:"Reducción del plazo de entrega por pedido"}]);
 });
 it("propone y autocompleta la motivación editable del criterio único",()=>{expect(LB111_AWARD_CRITERIA_SCRIPT).toContain("proposedSingleCriterionMotivation");expect(LB111_AWARD_CRITERIA_SCRIPT).toContain("fillSingleCriterionMotivation");expect(LB111_AWARD_CRITERIA_SCRIPT).toContain("quedan completamente definidos en el PPT");expect(LB111_AWARD_CRITERIA_SCRIPT).not.toContain("configuración provisional del expediente");expect(LB111_AWARD_CRITERIA_SCRIPT).toContain('querySelectorAll(".lb111Criterion").length!==1');});
 it("expone normativa y una propuesta guiada y editable",()=>{expect(LB111_AWARD_CRITERIA_SCRIPT).toContain("Las ponderaciones deben ser revisadas");expect(LB111_AWARD_CRITERIA_SCRIPT).toContain("¿Qué se valora?");expect(LB111_AWARD_CRITERIA_SCRIPT).toContain("Precio o coste");expect(LB111_AWARD_CRITERIA_SCRIPT).toContain("Calidad de la prestación");expect(LB111_AWARD_CRITERIA_SCRIPT).toContain("Artículo 85 RGLCAP");expect(LB111_AWARD_CRITERIA_SCRIPT).toContain("artículo 147.2 LCSP");expect(LB111_AWARD_CRITERIA_SCRIPT).toContain("art. 145.4 LCSP");expect(LB111_AWARD_CRITERIA_SCRIPT).toContain("annexIvService:!!pi.annexIvService");});
 it("persiste criterios y reglas complementarias tras confirmar",()=>{for(const path of ["criteria.awardCriteria","criteria.judgmentCriteriaExist","criteria.singleCriterionMotivation","criteria.formulaJustification","criteria.abnormallyLowTenderParameters","criteria.tieBreakCriteria"])expect(LB111_AWARD_CRITERIA_SCRIPT).toContain(`validate(id,"${path}"`);expect(LB111_AWARD_CRITERIA_SCRIPT).toContain("lb111-human-validation");});
 it("presenta y permite modificar las redacciones documentales antes de confirmar",()=>{for(const text of ["Redacciones propuestas para los documentos","lb111ReviewText","Restaurar propuesta del sistema","Confirmar estas redacciones y continuar","Modificar criterios, puntos o reglas"])expect(LB111_AWARD_CRITERIA_SCRIPT).toContain(text);});
});
