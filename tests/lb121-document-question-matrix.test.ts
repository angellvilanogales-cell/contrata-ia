import {describe,it,expect} from "vitest";
import {buildDocumentQuestionMatrix} from "../src/application/intake/lb121/DocumentQuestionMatrix";
import {SUPPLY_ASA_ANNEX_I_FORM_DECISIONS,supplyAsaFundingFormDecisions,supplyAsaPaymentFormDecisions} from "../src/application/intake/lb95/SupplyAsaAnnexIResidualCompletion";
import {SERVICE_ANNEX_I_DESCRIPTORS,buildServiceAnnexEvidence} from "../src/application/intake/lb96/ServiceAsaAnnexI";
import {CANONICAL_MEMORY_CORE,CANONICAL_PPT_CORE} from "../src/domain/documentModel/CanonicalMemoryPptStructure";
import type {UniversalEvidenceRecord} from "../src/application/intake/lb52/UniversalEvidenceWorkspace";
import type {EvidenceField} from "../src/domain/expediente/EvidenceField";

type Fields=UniversalEvidenceRecord["fields"];
const e=(key:string,value:unknown,status:EvidenceField<unknown>["status"]="HUMAN_VALIDATED"):EvidenceField<unknown>=>({key,value,status,sources:[],humanValidationRequired:true,humanValidated:status==="HUMAN_VALIDATED",humanValidation:{by:"simulación",at:"2026-12-27T18:00:00Z"}});
const fields=(type:"SUPPLY"|"SERVICE",values:Record<string,unknown>={}):Fields=>Object.fromEntries(Object.entries({contractType:type,procedure:"ABIERTO_SIMPLIFICADO_ABREVIADO","economic.fundingSource":"AUTOFINANCED","lots.divisionIntoLots":false,...values}).map(([k,v])=>[k,e(k,v)]));
const get=(f:Fields,id:string)=>buildDocumentQuestionMatrix(f).rows.find(r=>r.id===id)!;
const rs="administrative.pcapAnnexIResidualDecisions";
const equalPayExample="1\n3\nSe distingue una omisión puntual y subsanable de una infracción grave reiterada, según su impacto en la ejecución.\nSe comprobará información agregada y declaraciones pertinentes al inicio y tras incidencias, solicitando subsanación documentada cuando proceda.";

describe("Matriz de epígrafes y preguntas — proyección de solo lectura",()=>{
  it("cubre todos los controles del Anexo I de suministro y todos los descriptores de servicio; ninguna pregunta genérica sin mapeo",()=>{
    const supply=buildDocumentQuestionMatrix(fields("SUPPLY")),service=buildDocumentQuestionMatrix(fields("SERVICE"));
    for(const d of [...SUPPLY_ASA_ANNEX_I_FORM_DECISIONS,...supplyAsaFundingFormDecisions,...supplyAsaPaymentFormDecisions]){
      expect(supply.rows.find(r=>r.id==="supply:residual:"+d.id),d.id).toBeDefined();
    }
    for(const d of SERVICE_ANNEX_I_DESCRIPTORS){
      const r=service.rows.find(r=>r.id==="service:annex:"+d.key);
      expect(r?.question,d.key).toBe(d.prompt);expect(r?.block,d.key).toBe(d.block);
    }
    for(const matrix of [supply,service]){
      expect(new Set(matrix.rows.map(r=>r.id)).size).toBe(matrix.rows.length);
      expect(matrix.rows.filter(r=>r.section.includes("sin clasificación"))).toEqual([]);
      expect(matrix.rows.every(r=>r.question.length>12&&r.legalBasis.length>0&&r.evidencePaths.length>0)).toBe(true);
      for(const s of [...CANONICAL_MEMORY_CORE,...CANONICAL_PPT_CORE])expect(matrix.rows.some(r=>r.id==="canonical:"+s.document+":"+s.id)).toBe(true);
      expect(matrix.summary.total).toBe(matrix.summary.validated+matrix.summary.pending+matrix.summary.notApplicable+matrix.summary.blocked);
    }
  });
  it("no presenta los supuestos no aplicables como preguntas ni confunde ausencia con decisión negativa",()=>{
    const f=fields("SUPPLY",{[rs]:{personalDataTreatment:"No",allowVariants:"No",defectivePerformancePenalty:"No"}});
    for(const id of ["dataController","dataOtherOperations","dataChainDetail","variantLink","penaltyTableRows","lot2","euFundName"]){
      const r=get(f,"supply:residual:"+id);
      expect(r.status,id).toBe("NOT_APPLICABLE");
      expect(r.requiresNewAnswer,id).toBe(false);
    }
    expect(get(fields("SUPPLY"),"supply:residual:variantLink").status).toBe("PENDING");
    const unknown=fields("SERVICE");
    expect(get(unknown,"service:annex:annex15Purpose").status).toBe("PENDING");
    expect(get(unknown,"service:annex:annex15Purpose").requiresNewAnswer).toBe(false);
  });
  it("recupera las decisiones ya validadas sin pedirlas otra vez ni exponer sus valores",()=>{
    const f=fields("SUPPLY",{"economic.initialPblVatIncludedCents":123456789,"administrative.contractingAuthority":"DATO PRIVADO XZZ"});
    const m=buildDocumentQuestionMatrix(f);
    expect(get(f,"supply:residual:contractingAuthority")).toMatchObject({status:"PENDING",editorialState:"REVIEW",requiresNewAnswer:false});
    expect(get(f,"supply:residual:totalAmount")).toMatchObject({requiresNewAnswer:false});
    expect(JSON.stringify(m)).not.toContain("DATO PRIVADO XZZ");
    expect(JSON.stringify(m)).not.toContain("123456789");
    const shared=buildDocumentQuestionMatrix(fields("SUPPLY")).rows.filter(r=>r.evidencePaths.includes("need")&&r.requiresNewAnswer);
    expect(shared.length).toBe(1);
  });
  it("distingue hechos declarados, contradicciones, importes cero y perfiles sin soporte documental",()=>{
    const f=fields("SERVICE",{extensionMonths:0,"economic.initialVatAmountCents":0,durationMonths:12});
    const f2={...f,need:e("need","propuesta","SYSTEM_PROPOSAL"),object:e("object",null,"SOURCE_CONFLICT")};
    expect(get(f2,"canonical:MEMORY:NEED_SUITABILITY")).toMatchObject({status:"PENDING",editorialState:"REVIEW"});
    expect(get(f2,"pcap:object").status).toBe("BLOCKED");
    expect(get(f2,"pcap:duration").status).toBe("VALIDATED");
    expect(get(f2,"pcap:extension").status).toBe("NOT_APPLICABLE");
    const unsupported=buildDocumentQuestionMatrix(fields("SERVICE",{"lots.divisionIntoLots":true}));
    expect(unsupported.profileStatus).toBe("UNSUPPORTED");
    expect(unsupported.rows.filter(r=>r.document==="PCAP"&&r.status==="VALIDATED").length).toBe(0);
    const missing=buildDocumentQuestionMatrix({});
    expect(missing.profileStatus).toBe("UNSELECTED");expect(missing.rows).toHaveLength(0);
  });
  it("invalida las respuestas de servicio cuando cambia su base jurídica/documental",()=>{
    const f=fields("SERVICE",{"object":"Servicio de limpieza inicial","cpvMain":"90911200-8","service.guidedDataScenario":"NO_ACCESS"});
    const answer=buildServiceAnnexEvidence(f,"lb109",{bindingClarifications:{choice:"YES"}},"prueba");
    const saved={...f,"service.annexI":answer};
    expect(get(saved,"service:annex:bindingClarifications").status).toBe("VALIDATED");
    const changed={...saved,object:e("object","Servicio diferente")};
    expect(get(changed,"service:annex:bindingClarifications")).toMatchObject({status:"PENDING",editorialState:"REVIEW",requiresNewAnswer:false});
    expect(get(saved,"service:annex:annex15Purpose").status).toBe("NOT_APPLICABLE");
  });
  it("no da por validada la penalidad obligatoria si contiene propuesta jurídica pendiente",()=>{
    const f=fields("SUPPLY",{[rs]:{equalPayPenalties:"REVISAR: Se propone una fórmula proporcional por diferentes incidencias de la ejecución que se debe revisar."}});
    expect(get(f,"supply:residual:equalPayPenalties")).toMatchObject({status:"PENDING",requiresNewAnswer:false});
    expect(get(fields("SUPPLY",{[rs]:{equalPayPenalties:equalPayExample}}),"supply:residual:equalPayPenalties").status).toBe("VALIDATED");
    const sf=fields("SERVICE",{"object":"Limpieza","cpvMain":"90911200-8",durationMonths:12,extensionMonths:0,baseTenderBudgetCents:10000,"economic.legalEstimatedValueCents":10000});
    const annexReview=buildServiceAnnexEvidence(sf,"lb113",{equalPayPenalties:{choice:"DEFINED",detail:"REVISAR: Se propone una fórmula proporcional por diferentes incidencias de la ejecución que se debe revisar."}},"simulación");
    expect(get({...sf,"service.annexI":annexReview},"service:annex:equalPayPenalties").status).toBe("PENDING");
  });
  it("distingue datos de cada tarea, dirige los detalles al editor D20 y no repregunta importes derivados",()=>{
    const f=fields("SERVICE",{
      "economic.pblCostBreakdown":[{concept:"Costes directos",amountExVatCents:10000},{concept:"Costes indirectos",amountExVatCents:0},{concept:"Otros gastos",amountExVatCents:0}],
      "service.asaReviewDecisions":{technical:{tasks:[{scope:"Tarea ficticia",method:"Método comprobable",means:"",frequency:"Mensual",deadline:"Un día",proof:"Parte firmado",acceptance:""}]}}
    });
    const m=buildDocumentQuestionMatrix(f);
    const costs=m.rows.find(r=>r.id==="pcap:breakdown")!;
    expect(costs.answerPaths).toEqual(["service.asaReviewDecisions.budget.labour"]);
    expect(costs.block).toBe("lb120");expect(costs.sourceBlock).toBe("lb108");
    const means=m.rows.find(r=>r.id==="canonical:PPT:PERSONNEL_MATERIAL_MEANS")!;
    expect(means.status).toBe("PENDING");expect(means.evidenceOrigins).toEqual([{path:"service.asaReviewDecisions.technical.tasks[].means",block:"lb120"}]);
    const acceptance=m.rows.find(r=>r.id==="canonical:PPT:RECEPTION_CONFORMITY")!;
    expect(acceptance.status).toBe("PENDING");
    const activeNewPaths=m.rows.flatMap(r=>r.answerPaths);
    expect(new Set(activeNewPaths).size).toBe(activeNewPaths.length);
    expect(get(fields("SUPPLY",{[rs]:{equalPayPenalties:"No procede"}}),"supply:residual:equalPayPenalties").status).toBe("BLOCKED");
  });
  it("identifica topes unitarios contradictorios e identifica las modalidades de financiación no acreditadas",()=>{
    const f=fields("SUPPLY",{"economic.priceDeterminationRegime":"Precio global por la totalidad del suministro",[rs]:{unitRateCapBinding:"Sí"}});
    expect(get(f,"supply:residual:unitRateCapBinding").status).toBe("BLOCKED");
    const unit=fields("SUPPLY",{"economic.priceDeterminationRegime":"Precios unitarios",[rs]:{unitRateCapBinding:"No"}});
    expect(get(unit,"supply:residual:unitRateCapBinding").status).toBe("VALIDATED");
    const eu=fields("SERVICE",{"economic.fundingSource":"EU_FUNDS","service.asaEuFunding":{fund:"FSE+",managementMode:"UNKNOWN",operationReference:"SIM"}});
    expect(get(eu,"pcap:eu").status).toBe("PENDING");
  });
});
