import vm from "node:vm";
import { describe,expect,it } from "vitest";
import { LB111_AWARD_CRITERIA_SCRIPT } from "../src/interfaces/lb103/LB111AwardCriteriaScript";
describe("LB111 · interfaz",()=>{
 it("abre una propuesta nueva desde Documentos y conserva las decisiones independientes",()=>{
  const script=LB111_AWARD_CRITERIA_SCRIPT.replace("render(panel);","globalThis.reviewShown=true;");
  const savedAnswers={
   __lb110:{status:"HUMAN_VALIDATED"},
   __lb111:{status:"HUMAN_VALIDATED",input:{abnormalityRegime:"RGLCAP_ART85_PRICE_ONLY",criteria:[{name:"Precio",weight:100}]}},
   __lb117:{status:"HUMAN_VALIDATED"},__lb120:{status:"HUMAN_VALIDATED"},
  };
  const records:Record<string,string>={contrataIaAdaptiveCaseId:"EXP-1",contrataIaAdaptiveAnswers:JSON.stringify(savedAnswers)};
  const storage={getItem:(key:string)=>records[key],setItem:(key:string,value:string)=>{records[key]=value;}};
  const events=new Map<string,(event:{detail:{caseId:string;opened:boolean}})=>void>();
  const panel={style:{},scrollIntoView:()=>{},querySelector:()=>null};
  const context={
   localStorage:storage,sessionStorage:storage,MutationObserver:class {observe(){}},CustomEvent:class {},
   document:{readyState:"loading",getElementById:(key:string)=>key==="lb111AwardBlock"?panel:null,addEventListener:events.set.bind(events),dispatchEvent:()=>{}},
  };
  vm.runInNewContext(script,context);
  const detail={caseId:"EXP-1",opened:false};
  events.get("contrata-ia:review-supply-award")!({detail});
  const after=JSON.parse(records.contrataIaAdaptiveAnswers!);
  expect(detail.opened).toBe(true);
  expect(after.__lb111).toMatchObject({status:"REVIEW",draft:{lb111Abnormal:"CUSTOM_OBJECTIVE_PARAMETERS"},criteriaDraft:[{weight:90,evaluation:"FORMULA"},{weight:10,evaluation:"FORMULA",name:"Reducción del plazo de entrega por pedido"}]});
  expect(after.__lb117).toEqual(savedAnswers.__lb117);
  expect(after.__lb120).toBeUndefined();
 });
 it("propone y autocompleta la motivación editable del criterio único",()=>{expect(LB111_AWARD_CRITERIA_SCRIPT).toContain("proposedSingleCriterionMotivation");expect(LB111_AWARD_CRITERIA_SCRIPT).toContain("fillSingleCriterionMotivation");expect(LB111_AWARD_CRITERIA_SCRIPT).toContain("quedan completamente definidos en el PPT");expect(LB111_AWARD_CRITERIA_SCRIPT).not.toContain("configuración provisional del expediente");expect(LB111_AWARD_CRITERIA_SCRIPT).toContain('querySelectorAll(".lb111Criterion").length!==1');});
 it("expone normativa y una propuesta guiada y editable",()=>{expect(LB111_AWARD_CRITERIA_SCRIPT).toContain("Las ponderaciones deben ser revisadas");expect(LB111_AWARD_CRITERIA_SCRIPT).toContain("¿Qué se valora?");expect(LB111_AWARD_CRITERIA_SCRIPT).toContain("Precio o coste");expect(LB111_AWARD_CRITERIA_SCRIPT).toContain("Calidad de la prestación");expect(LB111_AWARD_CRITERIA_SCRIPT).toContain("Artículo 85 RGLCAP");expect(LB111_AWARD_CRITERIA_SCRIPT).toContain("artículo 147.2 LCSP");expect(LB111_AWARD_CRITERIA_SCRIPT).toContain("art. 145.4 LCSP");expect(LB111_AWARD_CRITERIA_SCRIPT).toContain("annexIvService:!!pi.annexIvService");});
 it("persiste criterios y reglas complementarias tras confirmar",()=>{for(const path of ["criteria.awardCriteria","criteria.judgmentCriteriaExist","criteria.singleCriterionMotivation","criteria.formulaJustification","criteria.abnormallyLowTenderParameters","criteria.tieBreakCriteria"])expect(LB111_AWARD_CRITERIA_SCRIPT).toContain(`validate(id,"${path}"`);expect(LB111_AWARD_CRITERIA_SCRIPT).toContain("lb111-human-validation");});
 it("presenta y permite modificar las redacciones documentales antes de confirmar",()=>{for(const text of ["Redacciones propuestas para los documentos","lb111ReviewText","Restaurar propuesta del sistema","Confirmar estas redacciones y continuar","Modificar criterios, puntos o reglas"])expect(LB111_AWARD_CRITERIA_SCRIPT).toContain(text);});
});
