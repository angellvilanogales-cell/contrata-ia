import { NEW_SUPPLY_VALUES } from "../../src/application/universal/LB103SyntheticNewCaseFixture";
import { LB102_SERVICE_HUELVA } from "../../src/application/operations/lb102/RealServicePilotSnapshots";
import type { StrictServicePilotSnapshot } from "../../src/application/intake/lb102/StrictServicePilotPackageGenerator";

const form = NEW_SUPPLY_VALUES["administrative.pcapAnnexIResidualDecisions"] as Record<string, string>;
const modifications = NEW_SUPPLY_VALUES["execution.plannedModificationRegime"] as Record<string, unknown>;
const euros = (c: number) => new Intl.NumberFormat("es-ES", {useGrouping:"always",minimumFractionDigits:2,maximumFractionDigits:2}).format(c/100);
const criteria = [
  {nombre:"Precio",ponderacion:90,evaluableMedianteFormula:true,formulaOrMethod:"La oferta de menor precio admisible obtiene 90 puntos; las restantes, 90 veces dicho precio dividido por el precio que se valora."},
  {nombre:"Reducción del plazo de entrega",ponderacion:10,evaluableMedianteFormula:true,formulaOrMethod:"Dos puntos por día hábil de reducción del plazo máximo de entrega, hasta cinco días hábiles."},
];
const formTest = {
  ...form, contractingAuthority:"Órgano simulado. No tiene competencia administrativa.",
  dir3Manager:"T00000101",dir3Processor:"T00000102",dir3Accounting:"T00000103",
};
const simulatedMarket = "En la simulación se toman importes ficticios según el cuadro de unidades y precios. No constituye acreditación del precio de mercado.";
const baseline = {
  ...NEW_SUPPLY_VALUES,
  "administrative.contractingAuthority":formTest.contractingAuthority,
  "administrative.contractManager":"Unidad técnica simulada",
  "administrative.pcapAnnexIResidualDecisions":formTest,
  "economic.estimatedValueCalculationMethod":simulatedMarket,
  "criteria.abnormallyLowTenderParameters":"En esta simulación, baja superior al 20 % respecto de la media y obtención de al menos 8 puntos en el criterio de plazo: se solicita justificación antes de resolver.",
  "technical.executionLocations":["Centro ficticio Rivera"],
  "execution.plannedModificationRegime":modifications,
};
type Row = { reference:string; description:string; quantity:number; unit:string; unitPriceCents:number; technicalDescription:string; lot:string };
function priced(id:string, title:string, rows:Row[], changes: Record<string, unknown> = {}) {
  const net=rows.reduce((s,x)=>s+x.quantity*x.unitPriceCents,0), tax=Math.round(net*0.21), gross=net+tax;
  const values:Record<string,unknown> = {
    ...baseline, object:title, baseTenderBudgetCents:net,
    "economic.initialVatAmountCents":tax, "economic.initialPblVatIncludedCents":gross,
    "economic.legalEstimatedValueCents":net, "economic.unitPrices":rows,
    "economic.annualityBudgetRows":[{year:2027,amountCents:gross,vatIncluded:true,budgetApplication:"APLICACIÓN SIMULADA"}],
    "economic.pblCostBreakdown":[{concept:"Coste directo de bienes y entrega",amountExVatCents:Math.round(net*0.85)},{concept:"Costes indirectos de gestión",amountExVatCents:net-Math.round(net*0.85)}],
    ...changes,
    "administrative.pcapAnnexIResidualDecisions": {
      ...formTest, ...((changes["administrative.pcapAnnexIResidualDecisions"] ?? {}) as object),
      totalUnits:String(rows.reduce((s,x)=>s+x.quantity,0)), totalAmount:euros(net),
    },
  };
  return {id, title, values, net, tax, gross};
}
const ferreteriaRows:Row[] = [
  {reference:"FERR-01",description:"Caja de tacos y tornillos",quantity:360,unit:"caja",unitPriceCents:1200,technicalDescription:"Caja con 50 pares de tacos y tornillos compatibles. El control de recepción cotejará la ficha de medidas y el recuento del contenido en una muestra.",lot:"Lote único"},
  {reference:"FERR-02",description:"Bolsa de arandelas planas",quantity:180,unit:"bolsa",unitPriceCents:800,technicalDescription:"Bolsa con 100 arandelas planas para tornillo M6. La recepción comprobará el marcado de la bolsa y el diámetro interior en una muestra.",lot:"Lote único"},
];
const ferreteria = {
  cpvMain:"44316400-2", need:"En la simulación se reponen consumibles de fijación para mantenimiento ordinario.",
  "technical.technicalPurpose":"Reponer existencias de fijación y disponer de piezas compatibles en el almacén de mantenimiento.",
  "technical.technicalRequirements":"Los tacos y tornillos de FERR-01 deberán ser compatibles entre sí. Las arandelas de FERR-02 deberán ser aptas para tornillo M6. La cantidad por envase será la indicada en la tabla.",
  "technical.verificationMethods":"Por cada referencia se cotejará el albarán con el pedido y se revisará una muestra. Se anotarán la referencia, las unidades de envase, las dimensiones comprobadas y las incidencias.",
  "technical.accessibilityRegime":"Las etiquetas y fichas deberán identificar de forma legible las referencias, medidas y contenido por envase. No se condiciona la oferta a una marca concreta.",
  "technical.equivalenceRegime":"Se admiten productos de características equivalentes si acreditan las prestaciones y dimensiones exigidas.",
  "execution.contractManagerFunctions":"La unidad supervisará las entregas y dejará constancia de la conformidad o las incidencias de cada remesa.",
  "lots.noDivisionJustification":"El supuesto prevé preparar kits de reposición que requieren piezas compatibles; una referencia pendiente impide entregar los kits completos al personal de mantenimiento.",
};
export const FIRM = priced("ferreteria-cerrado","Suministro de consumibles de fijación para un centro de mantenimiento simulado",ferreteriaRows,{
  ...ferreteria,
  durationMonths:3,
  "execution.performanceMonitoringRegime":"Dos remesas de 180 cajas y 90 bolsas cada una; se registrará por separado la conformidad de cada albarán.",
  "execution.receiptAndAcceptanceRegime":"Contar cajas y bolsas y comprobar las fichas de cada referencia en cada remesa.",
  "execution.paymentRegime":"Un abono por remesa recibida de conformidad, tras la aprobación de la factura correspondiente.",
  "administrative.pcapAnnexIResidualDecisions":{objectSpecification:"540 envases de fijación. Cantidades firmes a distribuir en dos remesas.",partialDeadlines:"Primera remesa en el mes 1 y segunda en el mes 3."},
});
const needsRows = ferreteriaRows.map(r=>({...r,quantity:r.quantity/2}));
export const NEEDS = priced("ferreteria-da33","Suministro de consumibles de fijación por necesidades para dos centros simulados",needsRows,{
  ...ferreteria,
  "economic.needsBasedContractDa33":true, "economic.priceDeterminationRegime":"Precios unitarios por referencia.",
  "technical.executionLocations":["Centros ficticios Rivera y Olivar"],
  "criteria.awardCriteria":criteria, "criteria.singleCriterionMotivation":"No procede: hay dos criterios.",
  "execution.performanceMonitoringRegime":"Pedidos sucesivos por referencia según incidencias de mantenimiento. Se anotan cantidades, consumos e incidencias en cada albarán.",
  "execution.receiptAndAcceptanceRegime":"Se verificarán en cada pedido el número de envases y la referencia contra el albarán.",
  "execution.paymentRegime":"Abonos por pedidos conformados, según las unidades efectivamente entregadas a los precios adjudicados.",
  "execution.plannedModificationRegime":{...modifications,needsDa33:{applicable:true,maximumPercent:10,limits:["Solo unidades adicionales de las referencias existentes, a precios adjudicados y antes de agotar el presupuesto máximo."]}},
  "administrative.pcapAnnexIResidualDecisions":{objectSpecification:"270 envases estimados. El suministro se cursa por pedidos sucesivos.",unitRateCapBinding:"Sí"},
});
NEEDS.values["economic.modificationAmountExVatCents"]=Math.round(NEEDS.net*0.10);
NEEDS.values["economic.legalEstimatedValueCents"]=NEEDS.net+Number(NEEDS.values["economic.modificationAmountExVatCents"]);
export const NEEDS_SYNC={...NEEDS,id:"ferreteria-da33-coherente",values:{
  ...NEEDS.values,"technical.supplyVariant":"CATALOGUE_NEEDS","technical.hasSuccessiveOrders":true,
}};
export const NEEDS_EU={...NEEDS_SYNC,id:"ferreteria-da33-cofinanciado",values:{
  ...NEEDS_SYNC.values,"economic.fundingSource":"EU_FUNDS",
  "administrative.pcapAnnexIResidualDecisions":{
    ...NEEDS_SYNC.values["administrative.pcapAnnexIResidualDecisions"] as object,
    euFundName:"FEDER 2021–2027 · supuesto de prueba",euCofinancingPercent:"60",
  },
}};
export const NEEDS_NO_MOD={...NEEDS,id:"ferreteria-da33-sin-modificacion",values:{
  ...NEEDS.values,"execution.plannedModificationRegime":modifications,
  "economic.modificationAmountExVatCents":0,"economic.legalEstimatedValueCents":NEEDS.net,
}};
export const SOFTWARE = priced("software-ordinario","Renovación de 640 suscripciones de protección de puestos de un organismo simulado",[
  {reference:"LIC-01",description:"Licencia de protección de puesto",quantity:640,unit:"licencia",unitPriceCents:13000,technicalDescription:"Licencia para un equipo durante 12 meses. Se comprobarán altas activas y vigencia en la consola.",lot:"Lote único"},
],{
  cpvMain:"48760000-3", procedure:"ABIERTO_SIMPLIFICADO","technical.supplyVariant":"ICT_LICENSE_OR_SOFTWARE",
  need:"Se requiere mantener la protección de los puestos corporativos al vencer la suscripción anterior.",
  "technical.technicalPurpose":"Mantener actualizaciones de protección y disponer de un control central de activaciones.",
  "technical.technicalRequirements":"Activación de 640 puestos, actualizaciones de protección y comprobación mediante exportación de altas activas.",
  "lots.noDivisionJustification":"La consola única de este supuesto inventaría dispositivos y vincula una activación vigente a cada puesto. Se ensaya la interoperabilidad de la gestión central.",
  "administrative.pcapAnnexIResidualDecisions":{objectSpecification:"640 licencias ficticias durante 12 meses, sin prórroga."},
});
export const SERVICE_OPEN = {
  id:"limpieza-abierto",caseId:"EXP-RETO-LIMPIEZA-18M",
  title:"Servicio de limpieza y control de vectores en tres centros administrativos simulados",
  values:{...baseline,contractType:"SERVICE", object:"Servicio de limpieza y control de vectores en tres centros administrativos simulados",
    procedure:"ABIERTO","economic.fundingSource":"AUTOFINANCED",durationMonths:18,extensionMonths:6,
    cpvMain:"90911200-8","lots.divisionIntoLots":false,baseTenderBudgetCents:19238400,
    "economic.initialVatAmountCents":4040064,"economic.initialPblVatIncludedCents":23278464,
    "economic.legalEstimatedValueCents":25651200,
    "technical.executionLocations":["Centros simulados Rivera, Olivar y Estación"],
    "technical.technicalRequirements":"Inspección semanal por zonas y control de vectores trimestral, con parte de intervención.",
  },
};
export const MIXED = {
  id:"limpieza-mixto",caseId:"EXP-RETO-LIMPIEZA-MIX",
  title:"Limpieza y suministro de consumibles de aseo en una sede simulada",
  values:{...baseline,contractType:"MIXED",object:"Limpieza y suministro de consumibles de aseo en una sede simulada",
    procedure:"ABIERTO_SIMPLIFICADO","economic.fundingSource":"AUTOFINANCED",
    cpvMain:"90919200-4",durationMonths:14,extensionMonths:0,baseTenderBudgetCents:12600000,
    "economic.initialVatAmountCents":2646000,"economic.initialPblVatIncludedCents":15246000,
    "economic.legalEstimatedValueCents":12600000,
    "technical.executionLocations":["Sede ficticia Alameda"],
  },
};
export function strictCleaningVariant():StrictServicePilotSnapshot {
  const s=structuredClone(LB102_SERVICE_HUELVA);
  return {...s,caseId:SERVICE_OPEN.caseId,sourceAuthority:"ENSAYO_SINTETICO_NO_PUBLICABLE",
    values:{
      PCAP:{...s.values.PCAP,caseId:SERVICE_OPEN.caseId,title:SERVICE_OPEN.title,
        locationSummary:"Centros simulados Rivera, Olivar y Estación.",
        objectSummary:SERVICE_OPEN.title,
        economicSummary:"Base 192.384,00 €; IVA 40.400,64 €; PBL 232.784,64 €. VEC 256.512,00 € sin IVA.",
        budgetSummary:"PBL 232.784,64 € (base 192.384,00 €, IVA 40.400,64 €).",
        estimatedValueSummary:"VEC 256.512,00 € sin IVA (192.384,00 € de base y 64.128,00 € por seis meses de prórroga).",
        durationSummary:"18 meses iniciales y prórroga máxima de 6 meses.",procedureSummary:"Procedimiento abierto. Supuesto de prueba.",
        executionSummary:"Inspección semanal por zonas y control de vectores trimestral con parte."},
      MEMORY:{...s.values.MEMORY,caseId:SERVICE_OPEN.caseId,object:SERVICE_OPEN.title,
        needAndOwnMeans:"Supuesto: mantener las condiciones higiénicas en los tres centros simulados; no existe personal propio asignado a esas tareas.",
        economicSummary:"Base 192.384,00 €; IVA 40.400,64 €; PBL 232.784,64 €. VEC 256.512,00 € sin IVA.",
        durationSummary:"18 meses iniciales y prórroga máxima de 6 meses."},
      PPT:{...s.values.PPT,caseId:SERVICE_OPEN.caseId,object:SERVICE_OPEN.title,
        contractManagement:"Unidad técnica simulada.",executionLocations:"Centros simulados Rivera, Olivar y Estación.",
        technicalRequirements:"Inspección semanal por zonas, reposición conforme a consumo y control de vectores trimestral, con parte de intervención.",
        durationSummary:"18 meses iniciales y prórroga máxima de 6 meses."},
    },auditTerms:{object:SERVICE_OPEN.title,cpv:"90911200",pbl:"232.784,64",estimatedValue:"256.512,00"},
  };
}
