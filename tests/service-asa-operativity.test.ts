import {odtContentXmlToText} from "../src/application/intake/lb35/JuntaSupplyAsaAnexoIResidualAudit";
import {describe,it,expect} from "vitest";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {readOdtZip,writeOdtZip} from "../src/application/intake/lb23/OdtPackageCodec";
import { generateServiceAsaDraft } from "../src/application/intake/lb96/ServiceAsaDraftPackage";
import { assessServiceAsaOperativity,art85Flags,statutoryTieSimulation } from "../src/application/intake/lb96/ServiceAsaOperativity";
import {SERVICE_AGGREGATE_RATIO_METHOD} from "../src/application/intake/lb96/ServiceAsaGuidedPrice";
import {buildServiceAnnexEvidence} from "../src/application/intake/lb96/ServiceAsaAnnexI";
import {evaluateExecutionReceiptPayment} from "../src/application/intake/lb117/ExecutionReceiptPaymentEngine";
import type {UniversalEvidenceRecord} from "../src/application/intake/lb52/UniversalEvidenceWorkspace";
const sha=(x:Uint8Array)=>createHash("sha256").update(x).digest("hex");
const receipt=evaluateExecutionReceiptPayment({contractType:"SERVICE",contractManager:"Unidad responsable ficticia",contractManagerFunctions:"Comprobar el resultado documentado",executionLocations:["Sede Salvia"],executionMonitoringRegime:"Comprobar parte e informe",deliveryOrPerformanceRegime:"Entregar resultado en plazo",receiptAndAcceptanceRegime:"Conformidad expresa del responsable del contrato tras comprobar que el servicio se ha realizado correctamente.",receiptDeadlineDays:30,extendedReceiptDeadlineJustification:"",defectCorrectionRegime:"Los defectos deberán subsanarse antes de dar conformidad.",paymentMode:"SINGLE",invoiceSubmissionRegime:"Factura electrónica después del servicio.",paymentRegime:"Pago único tras la completa realización del servicio y la emisión de la conformidad."});
const statutory="Se aplicarán los parámetros objetivos del artículo 85 RGLCAP para identificar ofertas incursas en presunción de anormalidad, con la tramitación contradictoria y resolución motivada del artículo 149 LCSP.";
const condition={text:"Separar los residuos de ensayo y entregarlos a canal autorizado.",verification:"Parte de entrega de residuos, con justificante."};
function makeRecord(funding:string,custom=false,mixed=false):UniversalEvidenceRecord{
 const values={
  contractType:"SERVICE",procedure:"ABIERTO_SIMPLIFICADO_ABREVIADO","economic.fundingSource":funding,"lots.divisionIntoLots":false,
  object:"Mantenimiento de equipos de climatización de la sede ficticia Salvia",cpvMain:"50730000-1",need:"Mantener en condiciones de uso los equipos de la sede ficticia Salvia.",
  "service.insufficiencyOfOwnMeansJustification":"No existen medios específicos para estas operaciones en la unidad ficticia.",
  "lots.noDivisionJustification":"El inventario común y una misma sede requieren coordinación de las intervenciones.",
  "administrative.contractingAuthority":"Organismo ficticio de ensayo","technical.executionLocations":["Sede Salvia"],"technical.technicalRequirements":"Revisión técnica y entrega de informe de cada equipo.",
  "service.performanceControlRegime":"Parte técnico e informe por equipo de la sede Salvia.","execution.receiptAndAcceptanceRegime":receipt.receiptAndAcceptanceRegime,
  "service.guidedPaymentMode":"SINGLE","service.paymentType":"Pago único","execution.paymentRegime":receipt.paymentRegime,
  "execution.invoiceSubmissionRegime":receipt.invoiceSubmissionRegime,"service.invoiceDir3":[{name:"Oficina contable ficticia",code:"A00000001"},{name:"Órgano gestor ficticio",code:"A00000002"},{name:"Unidad tramitadora ficticia",code:"A00000003"}],
  durationMonths:12,extensionMonths:0,baseTenderBudgetCents:1000000,"economic.initialVatAmountCents":210000,"economic.initialPblVatIncludedCents":1210000,"economic.legalEstimatedValueCents":1000000,
  "economic.estimatedValueCalculationMethod":"Base sin IVA, sin prórrogas ni modificación al alza.",
  "service.priceComponents":[{label:"Mantenimiento equipos",mode:"FIXED",amountCents:1000000,paymentCondition:receipt.paymentRegime}],
  "service.asaReviewDecisions":{
   budget:{directCents:800000,indirectCents:100000,otherCents:100000,processing:"Ordinaria",annualities:[{year:2027,grossCents:1210000,budgetCode:"PARTIDA SIMULADA 227"}],labour:"Estimación hipotética de costes laborales por perfil.",pricingEvidence:"Cálculo simulado de coste de mantenimiento."},
   award:{pricePoints:100,quality:[],singleJustification:"El alcance está definido de forma completa en este supuesto hipotético.",abnormal:custom?"Baja según un parámetro personalizado no ejecutable automáticamente; requiere examen contradictorio.":statutory},
   condition,technical:{inventory:"Cuatro equipos ficticios identificados en el inventario de la sede Salvia.",tasks:[{scope:"Mantenimiento de equipos",frequency:"Una intervención final.",deadline:"Antes de finalizar el plazo.",proof:"Partes e informe final.",method:"Revisar el equipo según ficha de operaciones.",means:"Herramientas adecuadas a cada equipo.",acceptance:"Informe de prueba funcional y parte individual completo."}]},
   modification:{reductionPercent:0,extensionCents:0,needsBasedComponents:[],increase:null},subrogation:{required:false,reason:"No se identifica obligación de subrogación en el supuesto ficticio.",staff:[]}},
  "service.tenderOptions":[{mesa:"YES",reserve4:"NO",reserve48:"NO",variants:"NO"}],"service.tieBreakMode":"STATUTORY_ART147_2","criteria.tieBreakCriteria":"Se aplica el artículo 147.2 LCSP.",
  "service.executionConsequences":[{obligation:condition.text,verification:condition.verification,kind:"PENALTY",detail:"1 % del precio del contrato sin IVA por omitir la entrega acreditada, previa audiencia."}],
  ...(funding==="EU_FUNDS"?{"service.asaEuFunding":{fund:"FSE+ Andalucía 2021-2027 (simulación)",percent:85,operationReference:"SIM-SALVIA",obligations:"Control y conservación del expediente ficticio.",prtr:false,prtrMeasures:"",arbitration:false,arbitrationDetails:""}}:{})
 };
 if(mixed){
  const quality={name:"Horas adicionales de atención individual",points:51,method:"Puntos = puntuación máxima × horas adicionales de atención individual ofertadas / 10 horas; máximo valorable: 10 horas adicionales por grupo",proof:"Compromiso y registro de horas por grupo.",link:"Mejora la atención vinculada al objeto."};
  const baseAward=values["service.asaReviewDecisions"].award;
  Object.assign(baseAward,{pricePoints:49,quality:[quality],singleJustification:"",guidedPriceMethod:SERVICE_AGGREGATE_RATIO_METHOD,abnormal:"Parámetros objetivos de anormalidad aplicables a la oferta en su conjunto: Se presumirá anormal la oferta cuyo precio sea inferior en más de un 20 % a la media aritmética de las ofertas admitidas y que alcance al menos el 80 % de los puntos disponibles en los restantes criterios automáticos. La apreciación se realizará sobre la oferta en su conjunto y se tramitará la audiencia del artículo 149 LCSP. Se aplicará la audiencia y resolución motivada del artículo 149 LCSP."});
  Object.assign(values,{"service.priceComponents":[{label:"Mantenimiento equipos",mode:"FIXED",amountCents:600000,paymentCondition:"Abono del tanto alzado según la conformidad de los hitos pactados."},{label:"Apoyo correctivo",mode:"UNIT",amountCents:400000,quantity:100,rateCents:4000,unit:"hora",paymentCondition:"Abono por horas realmente ejecutadas tras conformidad del parte, sin mínimo garantizado."}],
    "service.guidedPaymentMode":"SUCCESSIVE","service.paymentType":"Pagos parciales","execution.paymentRegime":"Pago sucesivo: Pago de cada periodo o servicio efectivamente realizado, una vez emitida la correspondiente conformidad. De conformidad con el artículo 198.4 LCSP, el abono se tramitará dentro de los treinta días siguientes a la aprobación del documento que acredite la conformidad con la prestación.",
    "criteria.awardCriteria":[{nombre:"Precio",ponderacion:49,evaluableMedianteFormula:true,kind:"COST",formulaOrMethod:SERVICE_AGGREGATE_RATIO_METHOD,objectLinkReason:"Compara el precio de las prestaciones.",servicePriceBasis:"FIXED_AND_UNIT",servicePriceComparisonMode:"AGGREGATE_RATIO",servicePriceQuantityLines:"Apoyo correctivo | hora | 100"},{nombre:quality.name,ponderacion:quality.points,evaluableMedianteFormula:true,kind:"QUALITY",formulaOrMethod:quality.method,objectLinkReason:quality.link}]});
 }
 const at="2026-12-23T00:00:00Z",fields=Object.fromEntries(Object.entries(values).map(([key,value])=>[key,{key,value,status:"HUMAN_VALIDATED" as const,humanValidated:true,humanValidationRequired:true,humanValidation:{by:"simulación",at},sources:[{kind:"USER_INPUT" as const,sourceId:"SIMULACION"}]}]));
 const r={caseId:"EXP-SALVIA-OPERATIVITY",updatedAt:at,fields} as UniversalEvidenceRecord;
 const answer=buildServiceAnnexEvidence(r.fields,"lb117",{delayPenalties:{choice:"NO"},defectPenalties:{choice:"NO"},partialPenalties:{choice:"NO"},advancePayments:{choice:"NO"},...(funding==="EU_FUNDS"?{euConflictPenalty:{choice:"DEFINED",detail:"2\nGraduación proporcional a la interferencia y al riesgo de conflicto, acreditada mediante informe y previa audiencia."}}:{})},"simulación");
 r.fields[answer.key]=answer;
 const pay=buildServiceAnnexEvidence(r.fields,"lb113",{equalPayPenalties:{choice:"DEFINED",detail:"1\n3\nEnsayo: omisión documental puntual frente a infracción grave o reiterada acreditada, graduada según su impacto.\nEl responsable comprobará información agregada y evidencia pertinente al inicio y tras incidencias."}},"simulación");
 r.fields[pay.key]=pay;
 return r;
}
describe("Simulación técnica de la operatividad de servicios ASA",()=>{
 it("calcula el artículo 85 para uno, dos, tres y cuatro licitadores, con umbrales estrictos",()=>{
  expect(art85Flags([75],100)).toEqual([false]);
  expect(art85Flags([74],100)).toEqual([true]);
  expect(art85Flags([80,100],100)).toEqual([false,false]);
  expect(art85Flags([79,100],100)).toEqual([true,false]);
  expect(art85Flags([70,80,100],100)).toEqual([true,false,false]);
  expect(art85Flags([60,80,80,100],100)).toEqual([true,false,false,false]);
 });
 it("aplica el orden social supletorio y no simula un ganador de sorteo ni resuelve preferencias ambiguas",()=>{
  const base={disabilityOrExclusionPct:5,fixedDisability:2,inclusion:1,temporaryPct:10,womenPct:40};
  const a={id:"A",...base},b={id:"B",...base};
  expect(statutoryTieSimulation([a,{...b,disabilityOrExclusionPct:4}]).remaining).toEqual(["A"]);
  expect(statutoryTieSimulation([a,{...b,fixedDisability:1}]).stage).toBe("RECUENTOS_A");
  expect(statutoryTieSimulation([a,{...b,temporaryPct:20}]).remaining).toEqual(["A"]);
  expect(statutoryTieSimulation([a,{...b,womenPct:50}]).remaining).toEqual(["B"]);
  expect(statutoryTieSimulation([a,b]).stage).toBe("SORTEO_PENDIENTE");
  expect(statutoryTieSimulation([a,{...b,fixedDisability:1,inclusion:2}]).stage).toBe("REVISAR_PREFERENCIAS_ALTERNATIVAS");
 });
 for(const [funding,path] of [["AUTOFINANCED",process.env.CONTRATA_SERVICE_ASA_ODT],["EU_FUNDS",process.env.CONTRATA_SERVICE_ASA_EU_ODT]] as const)it.skipIf(!path)("contrasta la terna oficial, ejercicios positivos y negativos: "+funding,()=>{
  const r=makeRecord(funding),source=readFileSync(path!),pack=generateServiceAsaDraft(r,source);
  const docs=pack.manifest.documents.map(d=>({...d,bytes:readOdtZip(pack.bytes).find(e=>e.name===d.name)!.bytes}));
  const report=assessServiceAsaOperativity(r,docs,sha(source));
  const map=Object.fromEntries(report.checks.map(c=>[c.id,c]));
  expect(report).toMatchObject({syntheticOnly:true,administrativeDecision:false,humanValidationRequired:true,productionReady:false});
  expect(report.documents).toEqual(pack.manifest.documents);
  const storedManifest=JSON.parse(Buffer.from(readOdtZip(pack.bytes).find(e=>e.name==="manifest.json")!.bytes).toString());
  expect(storedManifest.operativity).toEqual(report);expect(pack.sha256).toBe(sha(pack.bytes));
  expect(generateServiceAsaDraft(r,source).sha256).toBe(pack.sha256);
  expect(report).toEqual(assessServiceAsaOperativity(r,docs,sha(source)));
  expect(report.checks.filter(c=>c.status==="DISCREPANCIA")).toEqual([]);
  for(const key of ["LIMITES_OFERTA","PUNTUACION_PRECIO","BAJA_ANORMAL","DESEMPATE","DEMORA","RECEPCION","PAGO"])expect(map[key]?.status,key).toBe("COMPROBADO_TECNICAMENTE");
  expect(map.CONDICION_0?.status).toBe("REQUIERE_REVISION");
  expect(map.IGUALDAD_RETRIBUTIVA?.status).toBe("REQUIERE_REVISION");
  expect(map.IGUALDAD_RETRIBUTIVA?.examples).toMatchObject([{grado:"Menor",porcentaje:1,precioSimuladoCentimos:800000,importeCentimos:8000},{grado:"Mayor",porcentaje:3,importeCentimos:24000}]);
  if(funding==="EU_FUNDS")expect(map.CONFLICTO_INTERES_UE?.status).toBe("REQUIERE_REVISION");
  // Editorial spans can divide a sentence in the XML. Change a distinct
  // literal term from the statutory rule, then verify the physical result.
  let tampered=0;
  const invalid=docs.map(d=>d.kind==="PCAP"?{...d,bytes:writeOdtZip(readOdtZip(d.bytes).map(e=>e.name==="content.xml"?{...e,bytes:Buffer.from(Buffer.from(e.bytes).toString().replace(/RGLCAP/gu,()=>{tampered++;return "REGLA ALTERADA DE ENSAYO";}))}:e))}:d);
  expect(tampered).toBeGreaterThan(0);
  const tamperedXml=readOdtZip(invalid.find(d=>d.kind==="PCAP")!.bytes).find(e=>e.name==="content.xml")!;
  expect(odtContentXmlToText(Buffer.from(tamperedXml.bytes).toString()).replace(/\s+/gu," ")).not.toContain(statutory);
  const altered=assessServiceAsaOperativity(r,invalid,sha(source));
  expect(altered.checks.find(c=>c.id==="BAJA_TEXTO")?.status).toBe("DISCREPANCIA");
  expect(altered.documents[0]?.sha256).not.toBe(report.documents[0]?.sha256);
  const own=makeRecord(funding,true),ownPack=generateServiceAsaDraft(own,source);
  const ownDocs=ownPack.manifest.documents.map(d=>({...d,bytes:readOdtZip(ownPack.bytes).find(e=>e.name===d.name)!.bytes}));
  const custom=assessServiceAsaOperativity(own,ownDocs,sha(source));
  expect(custom.checks.find(c=>c.id==="BAJA_ANORMAL")?.status).toBe("REQUIERE_REVISION");
  expect(ownPack.manifest.productionReady).toBe(false);
 },60000);
 it.skipIf(!process.env.CONTRATA_SERVICE_ASA_ODT)("prueba oferta mixta, calidad, baja conjunta y exceso de un componente pese a no superar el presupuesto",()=>{
  const r=makeRecord("AUTOFINANCED",false,true),source=readFileSync(process.env.CONTRATA_SERVICE_ASA_ODT!),pack=generateServiceAsaDraft(r,source);
  const docs=pack.manifest.documents.map(d=>({...d,bytes:readOdtZip(pack.bytes).find(e=>e.name===d.name)!.bytes}));
  const report=assessServiceAsaOperativity(r,docs,sha(source));
  const map=Object.fromEntries(report.checks.map(c=>[c.id,c]));
  expect(report.checks.filter(c=>c.status==="DISCREPANCIA")).toEqual([]);
  expect(map.PUNTUACION_PRECIO?.status).toBe("COMPROBADO_TECNICAMENTE");
  expect(map["CALIDAD_Horas adicionales de atención individual"]?.status).toBe("COMPROBADO_TECNICAMENTE");
  expect(map.BAJA_ANORMAL?.status).toBe("COMPROBADO_TECNICAMENTE");
  const negative=(map.LIMITES_OFERTA!.examples as {superaTope:boolean;importeReferenciaCentimos:number}[]).at(-1)!;
  expect(negative.superaTope).toBe(true);
  expect((negative as unknown as {rows:{modo:string;importeOfertadoSinIvaCentimos:number;topeCentimos:number}[]}).rows.some(row=>row.modo==="UNIT"&&row.importeOfertadoSinIvaCentimos>row.topeCentimos)).toBe(true);
  expect(negative.importeReferenciaCentimos).toBeLessThan(1000000);
  expect((map.PAGO!.examples as {unidadesConformes:number;unidadesNoConformes:number;importeSimuladoCentimos:number}[])[0]).toMatchObject({unidadesConformes:1,unidadesNoConformes:1,importeSimuladoCentimos:3200});
  expect(map.PAGO?.status).toBe("REQUIERE_REVISION");
  // Tamper only the actual Memoria matrix, leaving the correct amount in the PCAP intact.
  let altered=0;
  const inconsistent=docs.map(doc=>doc.kind==="MEMORIA"?{...doc,bytes:writeOdtZip(readOdtZip(doc.bytes).map(entry=>entry.name==="content.xml"?{...entry,bytes:Buffer.from(Buffer.from(entry.bytes).toString().replace(/<table:table\s+table:name="NarrativeMatrix\d+"[^>]*>[\s\S]*?<\/table:table>/gu,table=>table.includes("Sistema de precio y cálculo")?table.replace("4.000,00 €",()=>{altered++;return "4.001,00 €";}):table))}:entry))}:doc);
  expect(altered).toBe(1);
  expect(assessServiceAsaOperativity(r,inconsistent,sha(source)).checks.find(c=>c.id==="LIMITES_OFERTA")?.status).toBe("DISCREPANCIA");

 },60000);
});
