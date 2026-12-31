import {describe,it,expect} from "vitest";
import {evaluateSpecialCategoryDataRegime,type SpecialDataFacts} from "../src/application/intake/lb119/SpecialCategoryDataRegime";
const base:SpecialDataFacts={art9Categories:["HEALTH"],art10:false,necessity:"Uso de información mínima indispensable en ensayo ficticio",art6Basis:"E",art6Justification:"Misión de asistencia pública declarada en ensayo",art6LegalReference:"Norma y precepto simulados SIM-6",art9Exception:"H",art9Justification:"Gestión sanitaria bajo deber de secreto, simulación",art9LegalReference:"Norma sanitaria ficticia de ensayo SIM-9",article9IdentificationPurpose:false,art10LegalReference:"",art10PublicControl:"",safeguards:"Cifrado, accesos mínimos, registro de accesos y borrado certificado",largeScale:true,highRisk:true,riskEvidence:"Análisis de alto riesgo simulado R-1",eipdStatus:"REQUIRED_COMPLETED",eipdEvidence:"Evaluación de impacto simulada E-1",dpoEvidence:"Consulta al DPD en expediente de ensayo",residualHighRisk:false,priorConsultationEvidence:"",internationalTransferSafeguards:""};
describe("Régimen reforzado arts 6, 9 y 10 RGPD",()=>{
 it("declara salud con base art6 y excepción diferenciada art9",()=>{
  const result=evaluateSpecialCategoryDataRegime(base,false);
  expect(result.legalText).toContain("art. 6.1.e)");
  expect(result.legalText).toContain("art. 9.2.h)");
  expect(result.securityText).toContain("Cifrado");
  expect(result.riskText).toContain("EIPD");
 });
 it("distingue datos penales art10 sin inventar art9",()=>{
  const f={...base,art9Categories:[],art9Exception:"",art9Justification:"",art9LegalReference:"",art10:true,art10LegalReference:"Norma legal de ensayo SIM-10",art10PublicControl:"Control de autoridad y acceso limitado simulado"};
  expect(evaluateSpecialCategoryDataRegime(f,false).legalText).toContain("art. 10 LOPDGDD");
  expect(()=>evaluateSpecialCategoryDataRegime({...f,art10LegalReference:""},false)).toThrow("habilitante");
 });
 it("impide ocultar EIPD, consulta previa, excepción o base legal",()=>{
  for(const [delta,message] of [[{eipdStatus:"NOT_REQUIRED"},"EIPD"],[{residualHighRisk:true},"consulta previa"],[{art9Exception:""},"excepción"],[{art6LegalReference:""},"habilitante"],[{art9LegalReference:""},"habilitante"],[{art9Categories:["POLITICAL"],article9IdentificationPurpose:true,art9Exception:"A"},"consentimiento"],[{art6Basis:"F"},"interés legítimo"]] as const){
   expect(()=>evaluateSpecialCategoryDataRegime({...base,...delta},false)).toThrow(message);
  }
  expect(()=>evaluateSpecialCategoryDataRegime(base,true)).toThrow("transferencia");
  expect(()=>evaluateSpecialCategoryDataRegime(undefined,false)).toThrow("distinga");
 });
 it("admite EIPD no exigible con decisión motivada y sin alto riesgo ni gran escala",()=>{
  expect(evaluateSpecialCategoryDataRegime({...base,largeScale:false,highRisk:false,eipdStatus:"NOT_REQUIRED",riskEvidence:"Análisis de escala limitada y bajo riesgo",eipdEvidence:"Análisis documentado que descarta alto riesgo"},false).riskText).toContain("no requerida");
 });
});
