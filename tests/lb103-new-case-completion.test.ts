import { confirmSupplyNeedsModification } from "../src/application/intake/lb115/SupplyNeedsModificationRecovery";
import { draftSupplyMarketNarrative, supplyMarketNarrative, withSupplyMarketNarrative, SUPPLY_MARKET_PENDING, SUPPLY_MARKET_PARTIAL } from "../src/application/intake/lb108/SupplyMarketEvidence";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import vm from "node:vm";
import { describe, expect, it, vi } from "vitest";
import { AdaptiveCaseStore } from "../src/infrastructure/operations/lb7/AdaptiveCaseStore";
import { UniversalEvidenceCaseService } from "../src/application/intake/lb53/UniversalEvidenceCaseService";
import { evaluateLB103ServerValidatedPreflight } from "../src/application/universal/LB103ServerValidatedPreflight";
import { generateLB103AuthoritativeSupplyPackage } from "../src/application/universal/LB103AuthoritativeSupplyGeneration";
import { selectedLB103TemplateStore } from "../src/application/universal/LB103SelectedTemplateStore";
import { NEW_SUPPLY_VALUES } from "../src/application/universal/LB103SyntheticNewCaseFixture";
import { evaluateLB103DocumentCompletion } from "../src/application/universal/LB103DocumentCompletion";
import { LB103_AUTHORITATIVE_GENERATION_SCRIPT } from "../src/interfaces/lb103/LB103AuthoritativeGenerationScript";
import { runLB103NewCaseSelfTest } from "../src/application/universal/LB103NewCaseSelfTest";
import { assertSupplyAsaAnnexIResidualDecisions, supplyCompensationText } from "../src/application/intake/lb95/SupplyAsaAnnexIResidualCompletion";

describe("LB103 nuevo expediente y selección física", () => {
  it("exige una decisión explícita y cerrada para cada residual del Anexo I",()=>{
    const decisions=NEW_SUPPLY_VALUES["administrative.pcapAnnexIResidualDecisions"];
    expect(()=>assertSupplyAsaAnnexIResidualDecisions(decisions)).not.toThrow();
    expect(()=>assertSupplyAsaAnnexIResidualDecisions({...decisions as object,specialConditionPenalties:"Sí",specialConditionPenaltiesDetail:"No procede"})).toThrow(/afirmativa/);
    expect(()=>assertSupplyAsaAnnexIResidualDecisions({...decisions as object,specialConditionPenalties:"Sí",specialConditionPenaltiesDetail:"Retirada de embalajes: penalidad del 1 % del precio por incumplimiento acreditado."})).not.toThrow();
    expect(()=>assertSupplyAsaAnnexIResidualDecisions({...decisions as object,directSubcontractPayments:"Sí/No"})).toThrow(/Pagos directos/);
    expect(()=>assertSupplyAsaAnnexIResidualDecisions({...decisions as object,goodsAsPayment:undefined})).toThrow(/Entrega de bienes/);
    expect(()=>assertSupplyAsaAnnexIResidualDecisions({...decisions as object,insuranceRequired:"Pendiente"})).toThrow(/Sí o No/);
    expect(()=>assertSupplyAsaAnnexIResidualDecisions({...decisions as object,totalUnits:"Según la relación de unidades validada en la documentación técnica."})).toThrow(/genérica/);
    expect(()=>assertSupplyAsaAnnexIResidualDecisions({...decisions as object,totalUnits:"Unidades definidas"})).toThrow(/cifra o una relación cuantificada/);
    expect(()=>assertSupplyAsaAnnexIResidualDecisions({...decisions as object,contractingAuthority:"El órgano de contratación competente"})).toThrow(/genérica/);
    const missing={...decisions as Record<string,string>};delete missing.warrantyTerm;
    expect(()=>assertSupplyAsaAnnexIResidualDecisions(missing)).toThrow(/Plazo de garantía/);
  });

  it("declara, valida y recupera datos documentales; cualquier cambio técnico invalida el sello anterior", async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "lb103-completion-"));
    try {
      const store = new AdaptiveCaseStore(root); const created = store.create();
      const service = new UniversalEvidenceCaseService(store);
      for (const [fieldPath,value] of Object.entries(NEW_SUPPLY_VALUES)) {
        service.declare(created.caseId, {fieldPath,value}, "test-operator");
        service.validate(created.caseId,fieldPath,"test-reviewer");
      }
      store.save(created.caseId,{__lb103:{contractType:"SUPPLY",phase:"READY_FOR_DOCUMENT_GENERATION"}} as never);
      const restored = new AdaptiveCaseStore(root).get(created.caseId);
      expect(restored.universalEvidence?.["execution.plannedModificationRegime"].value).toEqual(NEW_SUPPLY_VALUES["execution.plannedModificationRegime"]);
      const completionRecord = {caseId:restored.caseId, fields:restored.universalEvidence??{}, updatedAt:restored.updatedAt};
      const genericLot = "Las prestaciones descritas conforman una unidad funcional orientada a un resultado común. Su ejecución separada dificultaría la coordinación técnica, la correcta ejecución del suministro y la atribución unitaria de responsabilidades, por lo que no procede la división en lotes.";
      const catalogue = NEW_SUPPLY_VALUES["economic.unitPrices"] as Record<string, unknown>[];
      const reviewed = evaluateLB103DocumentCompletion({...completionRecord, fields:{
        ...completionRecord.fields,
        "lots.noDivisionJustification": {...completionRecord.fields["lots.noDivisionJustification"]!, value:genericLot},
        "economic.unitPrices": {...completionRecord.fields["economic.unitPrices"]!, value:[{...catalogue[0], technicalDescription:catalogue[0]!.description}, catalogue[1]]},
      }});
      expect(reviewed.fields.find(field=>field.fieldPath==="lots.noDivisionJustification")).toMatchObject({ready:false, proposedText:expect.stringContaining(NEW_SUPPLY_VALUES.object)});
      expect(reviewed.fields.find(field=>field.fieldPath==="economic.unitPrices")).toMatchObject({ready:false, help:expect.stringContaining("ART-001")});
      const needsBased = evaluateLB103DocumentCompletion({...completionRecord, fields:{
        ...completionRecord.fields,
        "economic.needsBasedContractDa33": {...completionRecord.fields["economic.needsBasedContractDa33"]!, value:true},
        "execution.performanceMonitoringRegime": {...completionRecord.fields["execution.performanceMonitoringRegime"]!, value:"Los bienes se entregarán en una única entrega."},
      }});
      for (const fieldPath of ["criteria.awardCriteria", "execution.plannedModificationRegime", "execution.performanceMonitoringRegime"]) {
        expect(needsBased.fields.find(field=>field.fieldPath===fieldPath)).toMatchObject({ready:false, contentIssue:expect.any(String)});
      }
      const modificationField=needsBased.fields.find(field=>field.fieldPath==="execution.plannedModificationRegime");
      expect(modificationField?.modificationProposal).toMatchObject({base:100000,previousEstimated:100000,percent:10});
      const modificationRecord={...completionRecord,fields:{
        ...completionRecord.fields,
        "economic.needsBasedContractDa33": {...completionRecord.fields["economic.needsBasedContractDa33"]!,value:true},
      }};
      const seal=modificationField?.modificationProposal?.seal;
      const changes=confirmSupplyNeedsModification(modificationRecord,10,seal);
      expect(changes).toMatchObject({
        modificationPercent:10,
        "economic.modificationAmountExVatCents":10000,
        "economic.legalEstimatedValueCents":110000,
        "execution.plannedModificationRegime":{needsDa33:{applicable:true,maximumPercent:10}},
      });
      expect(()=>confirmSupplyNeedsModification(modificationRecord,21,seal)).toThrow(/entre el 1 % y el 20 %/);
      expect(()=>confirmSupplyNeedsModification(modificationRecord,10,"obsoleto")).toThrow(/han cambiado/);
      expect(needsBased.fields.find(field=>field.fieldPath==="criteria.awardCriteria")).toMatchObject({awardCriteriaReviewRequired:true});
      expect(needsBased.fields.find(field=>field.fieldPath==="criteria.abnormallyLowTenderParameters")).toMatchObject({awardCriteriaReviewRequired:true});
      const reviewedAward = evaluateLB103DocumentCompletion({...completionRecord,fields:{
        ...completionRecord.fields,
        "economic.needsBasedContractDa33": {...completionRecord.fields["economic.needsBasedContractDa33"]!,value:true},
        "execution.plannedModificationRegime": {...completionRecord.fields["execution.plannedModificationRegime"]!,value:{
          ...NEW_SUPPLY_VALUES["execution.plannedModificationRegime"] as object,
          needsDa33:{applicable:true,maximumPercent:10,limits:["Solo unidades adicionales de las referencias incluidas."]},
        }},
        "criteria.awardCriteria": {...completionRecord.fields["criteria.awardCriteria"]!,value:[
          {nombre:"Precio",ponderacion:90,evaluableMedianteFormula:true,formulaOrMethod:"P = 90 × menor importe admisible / importe de la oferta."},
          {nombre:"Reducción del plazo de entrega por pedido",ponderacion:10,evaluableMedianteFormula:true,formulaOrMethod:"P = 10 × mínimo (reducción ofertada, 20) / 20."},
        ]},
        "criteria.abnormallyLowTenderParameters": {...completionRecord.fields["criteria.awardCriteria"]!,value:"Baja respecto a la media superior al 20 % y al menos 8 puntos en el criterio de plazo."},
        "technical.supplyVariant": {...completionRecord.fields["technical.supplyVariant"]!, value:"CATALOGUE_NEEDS"},
        "technical.hasSuccessiveOrders": {...completionRecord.fields["technical.supplyVariant"]!, key:"technical.hasSuccessiveOrders", value:true},
        "economic.priceDeterminationRegime": {...completionRecord.fields["economic.priceDeterminationRegime"]!, value:"Precios unitarios por referencia."},
        "administrative.pcapAnnexIResidualDecisions": {...completionRecord.fields["administrative.pcapAnnexIResidualDecisions"]!,value:{...NEW_SUPPLY_VALUES["administrative.pcapAnnexIResidualDecisions"] as object,unitRateCapBinding:"Sí"}},
      }});
      expect(reviewedAward.blockers).toEqual([]);
      expect(reviewedAward.ready).toBe(true);
      const methodPath = "economic.estimatedValueCalculationMethod";
      const documentPath = "economic.valuationDocuments";
      const sufficiencyPath = "economic.valuationEvidenceSufficient";
      const fieldsWithGenericStudy = {
        ...completionRecord.fields,
        [methodPath]: {...completionRecord.fields[methodPath]!, value:"Estudio de mercado"},
      };
      const priceDecision = (fields: typeof completionRecord.fields) =>
        evaluateLB103DocumentCompletion({...completionRecord,fields}).fields.find(field=>field.fieldPath===methodPath);
      expect(priceDecision(fieldsWithGenericStudy)).toMatchObject({ready:false});
      expect(priceDecision({...fieldsWithGenericStudy,[methodPath]:{...fieldsWithGenericStudy[methodPath],value:"Importe para una referencia. "+SUPPLY_MARKET_PARTIAL}})).toMatchObject({ready:false});
      const restoredStudy = evaluateLB103ServerValidatedPreflight({
        ...restored, universalEvidence:fieldsWithGenericStudy,
        supplyCatalogue:{
          items:[{referencia:catalogue[0]!.reference,denominacion:catalogue[0]!.description}],
          priceReferences:[{reference:catalogue[0]!.reference,priceSource:"Tarifa histórica: 5 €/ud"}],
        },
      }).completion?.fields.find(field=>field.fieldPath===methodPath);
      expect(restoredStudy).toMatchObject({ready:false, proposedText:expect.stringContaining("Tarifa histórica: 5 €/ud")});
      expect(restoredStudy?.proposedText).not.toContain(SUPPLY_MARKET_PENDING);
      const attachedStudy = {
        ...completionRecord.fields[methodPath]!,
        value:[{id:"study",fileName:"Estudio económico.pdf",sha256:"a".repeat(64),size:30}],
      };
      const withStudy = {
        ...fieldsWithGenericStudy,
        [documentPath]:attachedStudy,
        [sufficiencyPath]:{...completionRecord.fields[methodPath]!,value:true},
      };
      expect(priceDecision(withStudy)).toMatchObject({ready:true});
      expect(priceDecision({...withStudy,[documentPath]:{...attachedStudy,humanValidated:false}})).toMatchObject({ready:false});
      const before = evaluateLB103ServerValidatedPreflight(restored);
      expect(before.generationReady).toBe(true);
      const priceRevision = evaluateLB103DocumentCompletion({caseId:restored.caseId,fields:restored.universalEvidence??{},updatedAt:restored.updatedAt}).fields.find(field=>field.fieldPath==="economic.priceRevisionRegime");
      expect(priceRevision).toMatchObject({control:"SELECT",options:["No procede"],value:"No procede",ready:true});
      const seals = {snapshotSha256:before.snapshot!.sha256,documentarySelectionSha256:before.documentarySelection!.sha256};
      service.declare(created.caseId,{fieldPath:"technical.technicalRequirements",value:"Requisitos técnicos distintos."},"test-operator");
      service.validate(created.caseId,"technical.technicalRequirements","test-reviewer");
      const changed = store.get(created.caseId);
      const after = evaluateLB103ServerValidatedPreflight(changed);
      expect(after.snapshot!.sha256).not.toBe(seals.snapshotSha256);
      const generator=vi.fn();
      const rejected=await generateLB103AuthoritativeSupplyPackage({caseValue:changed,presentedSeals:seals,templateStore:{get:async()=>null},generator});
      expect(rejected.ready).toBe(false); expect(generator).not.toHaveBeenCalled();
      const physical = selectedLB103TemplateStore({get:async()=>({templateId:"wrong",sourceId:"wrong",bytes:Buffer.from("wrong")})},after.documentarySelection!);
      await expect(physical.get("unselected-template")).rejects.toThrow(/ajena/);
      await expect(physical.get("JDA-PCAP-SUPPLY-ASA-AUTOFINANCED-2026-10-16")).rejects.toThrow(/no coincide/);
    } finally { fs.rmSync(root,{recursive:true,force:true}); }
  });

  it("el autodiagnóstico sintético no acepta fuentes ausentes ni registra aceptación humana",async()=>{
    const result=await runLB103NewCaseSelfTest({get:async()=>null});
    expect(result.ready).toBe(false);
    expect(result).toMatchObject({synthetic:true,countsAsHumanAcceptance:false,productionReady:false});
    expect(result.blockers.join(" ")).toContain("no disponible");
  });

  it("abre la revisión de adjudicación sin volver a guardar el criterio incompatible",()=>{
    const script=LB103_AUTHORITATIVE_GENERATION_SCRIPT.replace('document.addEventListener("DOMContentLoaded"','globalThis.show=render;document.addEventListener("DOMContentLoaded"');
    const panel={innerHTML:"",toggleAttribute:vi.fn()};
    const button={onclick:()=>{}};
    const dispatchEvent=vi.fn((event:{detail:{opened:boolean}})=>{event.detail.opened=true;});
    const context:any={
      CustomEvent:class {constructor(public type:string,public options:{detail:unknown}){} get detail(){return this.options.detail;}},
      document:{querySelector:()=>({}),getElementById:(id:string)=>id==="lb103OpenAwardProposal"?button:panel,addEventListener:()=>{},dispatchEvent},
    };
    vm.runInNewContext(script,context);
    context.show({snapshotReady:true,snapshot:{caseId:"EXP-1"},documentarySelection:{},completion:{fields:[{fieldPath:"criteria.awardCriteria",awardCriteriaReviewRequired:true,contentIssue:"Se requieren varios criterios.",ready:false}]}});
    expect(panel.innerHTML).toContain("Abrir propuesta de criterios");
    expect(panel.innerHTML).not.toContain("lb103SaveDocument");
    button.onclick();
    expect(dispatchEvent).toHaveBeenCalledWith(expect.objectContaining({type:"contrata-ia:review-supply-award",detail:{caseId:"EXP-1",opened:true}}));
  });

  it("el script documental es JavaScript ejecutable y conserva importes españoles sin redondeos",()=>{
    const script=LB103_AUTHORITATIVE_GENERATION_SCRIPT.replace('document.addEventListener("DOMContentLoaded"','globalThis.testEuros=euros;document.addEventListener("DOMContentLoaded"');
    const context:any={document:{addEventListener:()=>{}},localStorage:{getItem:()=>""}};
    vm.runInNewContext(script,context);
    expect(context.testEuros("1.234,56")).toBe(123456);
    expect(context.testEuros("0,01")).toBe(1);
    expect(()=>context.testEuros("1.234,567")).toThrow();
    expect(()=>context.testEuros("")).toThrow();
  });

  it("advierte antes de guardar una corrección genérica y reconoce el catálogo revisado", () => {
    const script = LB103_AUTHORITATIVE_GENERATION_SCRIPT.replace('document.addEventListener("DOMContentLoaded"', 'globalThis.contentIssue=recoveryContentIssue;document.addEventListener("DOMContentLoaded"');
    const context: any = {document: {addEventListener: () => {}}};
    vm.runInNewContext(script, context);
    expect(context.contentIssue("lots.noDivisionJustification", "Las prestaciones descritas conforman una unidad funcional orientada a un resultado común. Su ejecución separada dificultaría la coordinación técnica, la correcta ejecución del suministro y la atribución unitaria de responsabilidades, por lo que no procede la división en lotes.")).toContain("Sustituya el texto genérico");
    const rows = NEW_SUPPLY_VALUES["economic.unitPrices"] as Record<string, unknown>[];
    expect(context.contentIssue("economic.unitPrices", rows)).toBeUndefined();
    expect(context.contentIssue("economic.unitPrices", [...rows, {reference:"ART-012", description:"Auricular traductor electrónico", technicalDescription:"Auricular electrónico para traducción de voz."}])).toContain("ART-012");
  });

  it("presenta la propuesta del expediente directamente en el campo que se valida", () => {
    const script = LB103_AUTHORITATIVE_GENERATION_SCRIPT.replace('document.addEventListener("DOMContentLoaded"', 'globalThis.lotEditor=lotJustificationEditor;globalThis.contentIssue=recoveryContentIssue;document.addEventListener("DOMContentLoaded"');
    const context: any = {document: {addEventListener: () => {}}};
    vm.runInNewContext(script, context);
    const previous = "Las prestaciones descritas conforman una unidad funcional orientada a un resultado común. Su ejecución separada dificultaría la coordinación técnica, la correcta ejecución del suministro y la atribución unitaria de responsabilidades, por lo que no procede la división en lotes.";
    const proposal = "El contrato tiene por objeto el suministro de cartelería. [HECHO PENDIENTE DE CONTRASTAR]";
    const html = context.lotEditor({value:previous, proposedText:proposal});
    expect(html).toContain(proposal);
    expect(html).toContain("Ver la propuesta genérica anterior");
    expect(html).not.toContain("lb103LotCoordination");
    expect(context.contentIssue("lots.noDivisionJustification", proposal)).toContain("hecho pendiente");
    expect(context.contentIssue("lots.noDivisionJustification", "Motivo del expediente ya acreditado.")).toBeUndefined();
  });

  it("prepara la ficha del auricular con los idiomas aportados y una prueba de recepción", () => {
    const script = LB103_AUTHORITATIVE_GENERATION_SCRIPT.replace('document.addEventListener("DOMContentLoaded"', 'globalThis.catalogueDraft=catalogueRowProposal;globalThis.catalogueRow=function(item){return rowHtml(tableColumns["economic.unitPrices"],item);};document.addEventListener("DOMContentLoaded"');
    const context: any = {document: {addEventListener: () => {}}};
    vm.runInNewContext(script, context);
    const row = {reference:"ART-012", description:"Auricular traductor electrónico", technicalDescription:"Auricular electrónico para traducción de voz.", verification:"al menos inglés, portugués, español.", quantity:200, unitPriceCents:2500};
    const proposed = context.catalogueDraft(row);
    expect(proposed.technicalDescription).toContain("inglés, portugués y español");
    expect(proposed.verification).toContain("prueba funcional");
    expect(context.catalogueRow(row)).toContain(proposed.technicalDescription);
    const withoutLanguageNote = context.catalogueDraft({...row, verification:""});
    expect(withoutLanguageNote.technicalDescription).toContain("captar un enunciado oral");
    expect(withoutLanguageNote.technicalDescription).not.toContain("inglés");
    expect(withoutLanguageNote.verification).toContain("combinación de idiomas admitida");
    expect(context.catalogueDraft({...row, verification:"Verificar la función de traducción mediante una demostración."}).verification).toBe("Verificar la función de traducción mediante una demostración.");
  });

  it("presenta el pack de parasoles y el auricular listos para validar sin redactar", () => {
    const script = LB103_AUTHORITATIVE_GENERATION_SCRIPT.replace('document.addEventListener("DOMContentLoaded"', 'globalThis.catalogueDraft=catalogueRowProposal;globalThis.catalogueRow=function(item){return rowHtml(tableColumns["economic.unitPrices"],item);};globalThis.checkCatalogue=catalogueIssue;document.addEventListener("DOMContentLoaded"');
    const context: any = {document: {addEventListener: () => {}}};
    vm.runInNewContext(script, context);
    const rows = [
      {reference:"ART-011", description:"Pack 2 parasoles con ventosas", technicalDescription:"Pack 2 parasoles con ventosas"},
      {reference:"ART-012", description:"Auricular traductor electrónico", technicalDescription:"Auricular electrónico para traducción de voz.", verification:"al menos inglés, portugués, español."},
    ];
    expect(context.checkCatalogue(rows)).toContain("ART-011");
    expect(context.checkCatalogue(rows)).toContain("ART-012");
    const drafts = rows.map(row => ({...row, ...context.catalogueDraft(row)}));
    expect(drafts[0].technicalDescription).toContain("Juego de dos parasoles");
    expect(drafts[0].technicalDescription).toContain("ventosas incluidas");
    expect(context.catalogueRow(rows[0])).toContain(drafts[0].verification);
    expect(context.catalogueRow(rows[1])).toContain(drafts[1].technicalDescription);
    expect(context.checkCatalogue(drafts)).toBeUndefined();
  });

  it("propone la justificación con los precios del expediente y señala comparaciones sin precio", () => {
    const catalogue = [{reference:"ART-011", description:"Pack de parasoles", unit:"pack", unitPriceCents:250}];
    const draft = draftSupplyMarketNarrative(catalogue, [{reference:"ART-011", priceSource:"Catálogo X: 2–3 €/pack"}]);
    expect(draft).toContain("2,50");
    expect(draft).toContain("Catálogo X: 2–3 €/pack");
    expect(draft).not.toContain(SUPPLY_MARKET_PENDING);
    const missingStudy = draftSupplyMarketNarrative(catalogue, [{reference:"ART-011", priceSource:"Catálogo X: sin precio"}]);
    expect(missingStudy).toContain(SUPPLY_MARKET_PENDING);
    expect(missingStudy).not.toContain("Precio propuesto");
    const partial = draftSupplyMarketNarrative([...catalogue, {reference:"ART-005",description:"Mochila",unit:"ud",unitPriceCents:2000}],
      [{reference:"ART-011", priceSource:"Catálogo X: 2–3 €/pack"}]);
    expect(partial).toContain("importe para 1 de los 2 artículos");
    expect(partial).toContain("no recoge un importe de comparación individual");
    expect(partial).not.toContain(SUPPLY_MARKET_PENDING);
    expect(partial).toContain(SUPPLY_MARKET_PARTIAL);
    const original = "Base sin IVA: 250 céntimos. Fuente o método de valoración declarado: Estudio de mercado. Metodologías estructuradas: QUOTES_OR_CATALOGUES.";
    const revised = withSupplyMarketNarrative(original, draft);
    expect(revised).toContain("Base sin IVA: 250 céntimos.");
    expect(revised).toContain("Metodologías estructuradas: QUOTES_OR_CATALOGUES.");
    expect(supplyMarketNarrative(revised)).toBe(draft);
  });

  it("abre la recuperación documental aunque la combinación de modelos siga pendiente",()=>{
    expect(LB103_AUTHORITATIVE_GENERATION_SCRIPT).not.toContain("!result.packageReady){panel.innerHTML=\"\"");
    expect(LB103_AUTHORITATIVE_GENERATION_SCRIPT).toContain("Completar datos para los documentos");
    expect(LB103_AUTHORITATIVE_GENERATION_SCRIPT).toContain("proposedValue");
    expect(LB103_AUTHORITATIVE_GENERATION_SCRIPT).toContain("economic.priceDeterminationRegime");
    expect(LB103_AUTHORITATIVE_GENERATION_SCRIPT).toContain("technical.supplyVariant");
    expect(LB103_AUTHORITATIVE_GENERATION_SCRIPT).toContain("technical.executionLocations");
    expect(LB103_AUTHORITATIVE_GENERATION_SCRIPT).toContain("execution.extensionStructure");
    expect(LB103_AUTHORITATIVE_GENERATION_SCRIPT).toContain("economic.annualityBudgetRows");
    expect(LB103_AUTHORITATIVE_GENERATION_SCRIPT).toContain("Prescripción técnica mínima");
    expect(LB103_AUTHORITATIVE_GENERATION_SCRIPT).toContain("Relación estructurada de ");
    expect(LB103_AUTHORITATIVE_GENERATION_SCRIPT).toContain("data-original");
    expect(LB103_AUTHORITATIVE_GENERATION_SCRIPT).toContain("decodeURIComponent(row.dataset.original");
    expect(LB103_AUTHORITATIVE_GENERATION_SCRIPT).toContain("No se cambiará el procedimiento ni la financiación");
    expect(LB103_AUTHORITATIVE_GENERATION_SCRIPT).toContain("Borrador de revisión de servicios disponible");
    expect(LB103_AUTHORITATIVE_GENERATION_SCRIPT).toContain('d.evidenceFieldPath==="lots.divisionIntoLots"&&d.value===false');
    expect(LB103_AUTHORITATIVE_GENERATION_SCRIPT).toContain("El cierre definitivo y la publicación siguen deshabilitados");
    expect(LB103_AUTHORITATIVE_GENERATION_SCRIPT).toContain("ui:lb103:document-recovery");
  });

  it("propone la necesidad, exige comprobar los recursos disponibles y separa el órgano competente",()=>{
    expect(LB103_AUTHORITATIVE_GENERATION_SCRIPT).toContain("proposedNeedText");
    expect(LB103_AUTHORITATIVE_GENERATION_SCRIPT).toContain("Texto propuesto y editable");
    expect(LB103_AUTHORITATIVE_GENERATION_SCRIPT).toContain("Comprobación previa obligatoria");
    expect(LB103_AUTHORITATIVE_GENERATION_SCRIPT).toContain("existencias disponibles, reutilización o redistribución de materiales");
    expect(LB103_AUTHORITATIVE_GENERATION_SCRIPT).toContain("medios personales y técnicos propios");
    expect(LB103_AUTHORITATIVE_GENERATION_SCRIPT).toContain("Puede atenderse parcialmente; debo revisar o reducir el objeto");
    expect(LB103_AUTHORITATIVE_GENERATION_SCRIPT).toContain("Todavía no se ha comprobado");
    expect(LB103_AUTHORITATIVE_GENERATION_SCRIPT).toContain("Esta decisión es distinta de la necesidad");
    expect(LB103_AUTHORITATIVE_GENERATION_SCRIPT).toContain("ui:lb103:need-and-means-review");
    expect(LB103_AUTHORITATIVE_GENERATION_SCRIPT).toContain('fieldPath:"need"');
  });

  it("presenta en español las subfamilias de suministro sin alterar sus valores internos",()=>{
    expect(LB103_AUTHORITATIVE_GENERATION_SCRIPT).toContain('"ORDINARY_GLOBAL_PRICE":"Suministro ordinario con cantidades determinadas y precio global"');
    expect(LB103_AUTHORITATIVE_GENERATION_SCRIPT).toContain('"CATALOGUE_NEEDS":"Suministro mediante pedidos sucesivos según necesidades y precios unitarios"');
    expect(LB103_AUTHORITATIVE_GENERATION_SCRIPT).toContain(`value="'+esc(o)+'"`);
    expect(LB103_AUTHORITATIVE_GENERATION_SCRIPT).toContain('optionLabel(f.fieldPath,o)');
  });

  it("convierte las decisiones residuales del Anexo I en una revisión guiada y propuesta",()=>{
    expect(LB103_AUTHORITATIVE_GENERATION_SCRIPT).toContain("Cumplimentación guiada del Anexo I");
    expect(LB103_AUTHORITATIVE_GENERATION_SCRIPT).toContain("Paso "+"'+(index+1)+'"+" de ");
    expect(LB103_AUTHORITATIVE_GENERATION_SCRIPT).toContain("proposedResidualDecisions");
    expect(LB103_AUTHORITATIVE_GENERATION_SCRIPT).toContain("Objeto, unidades y lotes");
    expect(LB103_AUTHORITATIVE_GENERATION_SCRIPT).toContain("Cesión, suspensión y datos personales");
    expect(LB103_AUTHORITATIVE_GENERATION_SCRIPT).toContain("residualDependencies");
    expect(LB103_AUTHORITATIVE_GENERATION_SCRIPT).toContain("setupResidualWizard");
    expect(LB103_AUTHORITATIVE_GENERATION_SCRIPT).toContain('save.style.display=step===groups.length-1');
    expect(LB103_AUTHORITATIVE_GENERATION_SCRIPT).toContain('economic.initialPblVatIncludedCents');
    expect(LB103_AUTHORITATIVE_GENERATION_SCRIPT).not.toContain('totalUnits:"Según la relación de unidades');
    expect(LB103_AUTHORITATIVE_GENERATION_SCRIPT).toContain("residualHelp");
    expect(LB103_AUTHORITATIVE_GENERATION_SCRIPT).toContain("Indique la suma total de unidades");
    expect(LB103_AUTHORITATIVE_GENERATION_SCRIPT).toContain("residualCompactControls");
    expect(LB103_AUTHORITATIVE_GENERATION_SCRIPT).toContain('inputmode="'+"'+esc(compact)+'"+'"');
    expect(LB103_AUTHORITATIVE_GENERATION_SCRIPT).toContain("residualTextRows");
    expect(LB103_AUTHORITATIVE_GENERATION_SCRIPT).toContain("article129BodiesProposal");
    expect(LB103_AUTHORITATIVE_GENERATION_SCRIPT).toContain("Agencia Estatal de Administración Tributaria y Agencia Tributaria de Andalucía");
    expect(LB103_AUTHORITATIVE_GENERATION_SCRIPT).toContain("Instituto Andaluz de Prevención de Riesgos Laborales");
    expect(LB103_AUTHORITATIVE_GENERATION_SCRIPT).toContain("Instituto Andaluz de la Mujer");
    expect(LB103_AUTHORITATIVE_GENERATION_SCRIPT).toContain("inserción sociolaboral y obligaciones de contratación de personas con discapacidad");
    expect(LB103_AUTHORITATIVE_GENERATION_SCRIPT).toContain("complete este campo antes de validar el Anexo I");
    expect(LB103_AUTHORITATIVE_GENERATION_SCRIPT).toContain("__lb103ShowResidual");
    expect(LB103_AUTHORITATIVE_GENERATION_SCRIPT).toContain('decisions[row.id]="No procede"');
    expect(LB103_AUTHORITATIVE_GENERATION_SCRIPT).toContain("Resumen final");
    expect(LB103_AUTHORITATIVE_GENERATION_SCRIPT).toContain("Guardar este paso y continuar");
    expect(LB103_AUTHORITATIVE_GENERATION_SCRIPT).toContain("No hay campos nuevos en este paso");
    expect(LB103_AUTHORITATIVE_GENERATION_SCRIPT).toContain("Validar el resumen del Anexo I y continuar");
    expect(LB103_AUTHORITATIVE_GENERATION_SCRIPT).toContain("validateStep");
    expect(LB103_AUTHORITATIVE_GENERATION_SCRIPT).toContain("Generación documental pendiente");
    expect(LB103_AUTHORITATIVE_GENERATION_SCRIPT).toContain('closure.status!=="HUMAN_VALIDATED"');
  });
});

it("interpreta cero como régimen supletorio, no exclusión de compensación",()=>{
 expect(supplyCompensationText("0")).toContain("artículo 152.2 LCSP");
 expect(supplyCompensationText("0,00")).toContain("Sin cuantía específica");
 expect(supplyCompensationText("100,00")).toBe("100,00");
});
