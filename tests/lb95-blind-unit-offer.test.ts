import {describe,it,expect} from "vitest";
import {createHash} from "node:crypto";
import {readFileSync,writeFileSync,mkdirSync} from "node:fs";
import {readOdtZip,writeOdtZip} from "../src/application/intake/lb23/OdtPackageCodec";
import {renderSupplyAsaGeneralPcap} from "../src/application/intake/lb95/SupplyAsaGeneralPcapRenderer";
import {generateSupplyUserDocumentPackage} from "../src/application/intake/lb95/SupplyUserDocumentPackageGenerator";
import {auditSupplyAsaMaterializedCatalogue} from "../src/application/intake/lb95/SupplyAsaAnnexIResidualCompletion";
import {supplyUnitRateCapIssue} from "../src/application/intake/lb95/SupplyAsaConditionalFields";
import {LB103_SUPPLY_CURRENT_RUNTIME_ASSETS} from "../src/application/intake/lb94/HttpPersistedTemplateAssetStore";
import {JDA_SUPPLY_ASA_2026} from "../src/domain/documentModel/JdaSupplyAsaOctober2026Model";
import type {UniversalEvidenceRecord} from "../src/application/intake/lb52/UniversalEvidenceWorkspace";
import type {EvidenceField} from "../src/domain/expediente/EvidenceField";
import {NEEDS_SYNC} from "./fixtures/contrata-reto-real-variants";
const KEY="administrative.pcapAnnexIResidualDecisions";
const model=JDA_SUPPLY_ASA_2026.AUTOFINANCED;
const hash=(b:Uint8Array)=>createHash("sha256").update(b).digest("hex");
const assets=process.env.CONTRATA_RETO_ASSETS;
const store={async get(id:string){
 const descriptor=LB103_SUPPLY_CURRENT_RUNTIME_ASSETS.find(d=>d.templateId===id);
 if(!descriptor)return null;
 const file=descriptor.kind==="PCAP"?"knowledge/runtime-templates/"+descriptor.templateId+".odt":assets+"/"+descriptor.kind+".odt";
 const bytes=readFileSync(file);
 expect(hash(bytes)).toBe(descriptor.sha256);
 return {templateId:id,sourceId:descriptor.sourceId,bytes};
}};
const at="2026-12-27T18:00:00Z";
function caseRecord(binding?:string):UniversalEvidenceRecord {
 const catalogue=[
  {reference:"SIM-A",description:"Caja de arandelas",quantity:80,unit:"caja",unitPriceCents:2500,technicalDescription:"Caja de veinte arandelas identificadas por diámetro nominal y material.",lot:"Lote único"},
  {reference:"SIM-B",description:"Bolsa de tornillos",quantity:40,unit:"bolsa",unitPriceCents:1000,technicalDescription:"Bolsa de cincuenta piezas compatibles con las dimensiones declaradas.",lot:"Lote único"},
 ];
 const residual={...NEEDS_SYNC.values[KEY] as Record<string,string>,unitRateCapBinding:binding,
  totalUnits:"120",totalAmount:"2.904,00",objectSpecification:"120 envases estimados para el periodo inicial completo: 80 cajas y 40 bolsas."};
 if(binding===undefined)delete residual.unitRateCapBinding;
 const values:Record<string,unknown>={...NEEDS_SYNC.values,
  object:"Suministro por necesidades para el centro de ensayo Alhelí",
  need:"PRUEBA SINTÉTICA sin valor administrativo: reponer envases de fijación a medida que se soliciten.",
  "administrative.promotingUnit":"Unidad promotora ficticia de ensayo",
  "administrative.competenceBasis":"SIM-COMP; título competencial ficticio de ensayo.",
  "lots.noDivisionJustification":"Ensayo: los dos tipos de envase se utilizan juntos en pedidos de mantenimiento; un suministro separado rompería la disponibilidad simultánea prevista.",
  [KEY]:residual,
  durationMonths:12,extensionMonths:0,baseTenderBudgetCents:240000,
  "economic.initialVatAmountCents":50400,"economic.initialPblVatIncludedCents":290400,
  "economic.initialEstimatedValueBaseCents":240000,"economic.legalEstimatedValueCents":264000,
  "economic.modificationAmountExVatCents":24000,"economic.extensionAmountExVatCents":0,"economic.optionsAmountExVatCents":0,"economic.otherEstimatedValueComponentsCents":0,
  "economic.pblCostBreakdown":[{concept:"Costes directos de la simulación",amountExVatCents:204000},{concept:"Costes indirectos de gestión",amountExVatCents:36000}],
  "economic.annualityBudgetRows":[{year:2027,amountCents:145200,vatIncluded:true,budgetApplication:"SIM 1"},{year:2028,amountCents:145200,vatIncluded:true,budgetApplication:"SIM 2"}],
  "economic.unitPrices":catalogue,
  "technical.technicalPurpose":"Reponer arandelas y tornillos de los equipos ficticios de mantenimiento.",
  "technical.technicalRequirements":"Las cajas SIM-A deben identificar el diámetro y el material; las bolsas SIM-B deben acreditar compatibilidad y cantidad por envase.",
  "technical.verificationMethods":"Se cotejará albarán con pedido y se revisará en cada referencia una muestra de los envases, registrando cantidad, diámetro y referencia.",
  "technical.executionLocations":["Centro ficticio Alhelí"],
  "execution.performanceMonitoringRegime":"Se registrarán por referencia los pedidos, albaranes, unidades, conformidad e incidencias.",
  "execution.receiptAndAcceptanceRegime":"Cotejo por referencia del pedido y albarán con comprobación dimensional de una muestra en cada recepción.",
  "execution.paymentRegime":"Abonos por pedidos conformados, según las unidades efectivamente entregadas a los precios adjudicados.",
 };
 return {caseId:"EXP-SIM-ALHELI",updatedAt:at,fields:Object.fromEntries(Object.entries(values).map(([key,value])=>[key,{key,value,status:"HUMAN_VALIDATED",humanValidated:true,humanValidationRequired:true,humanValidation:{by:"ENSAYO",at},sources:[{kind:"USER_INPUT",sourceId:"SIMULACION NO ADMINISTRATIVA"}]} as EvidenceField<unknown>]))};
}
// Independent reviewer: reads only XML of exported PCAP, not the evidence
// field, renderer internals, generator manifest or synthetic catalogue input.
const text=(xml:string)=>xml.replace(/<text:s(?:\s+text:c="(\d+)")?\s*\/>/g,(_m,n)=>" ".repeat(Number(n??1))).replace(/<text:(?:tab|line-break)\b[^>]*\/>/g," ").replace(/<[^>]+>/g,"").replace(/&amp;/g,"&").replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/&quot;/g,'"').replace(/&apos;/g,"'").replace(/\s+/gu," ").trim();
const amount=(raw:string):number=>{const m=/^(\d{1,3}(?:\.\d{3})*|\d+),(\d{2})$/u.exec(raw.trim());if(!m)throw Error("Importe no legible en Anexo V: "+raw);return Number(m[1]!.replaceAll(".",""))*100+Number(m[2]);};
const xml=(bytes:Uint8Array)=>Buffer.from(readOdtZip(bytes).find(e=>e.name==="content.xml")!.bytes).toString("utf8");
function tableRows(body:string,name:string):string[][] {
 const table=[...body.matchAll(/<table:table\s[^>]*>[\s\S]*?<\/table:table>/g)].find(m=>m[0].startsWith('<table:table table:name="'+name+'"'));
 if(!table)throw Error("Tabla no localizada: "+name);
 return [...table[0].matchAll(/<table:table-row\b[^>]*>[\s\S]*?<\/table:table-row>/g)].map(row=>[...row[0].matchAll(/<table:table-cell\b[^>]*>[\s\S]*?<\/table:table-cell>/g)].map(c=>text(c[0])));
}
function readOffer(bytes:Uint8Array){
 const body=xml(bytes), ps=[...body.matchAll(/<text:p\b(?![^>]*\/>)[^>]*>[\s\S]*?<\/text:p>/g)];
 const first=ps.findLast(p=>text(p[0])==="ANEXO V"),next=ps.findLast(p=>text(p[0])==="ANEXO VI");
 if(!first||!next||first.index>=next.index)throw Error("No consta Anexo V.");
 const section=body.slice(first.index,next.index), table=[...section.matchAll(/<table:table\s[^>]*>[\s\S]*?<\/table:table>/g)].find(t=>text(t[0]).includes("Precio unitario ofertado sin IVA (€)"));
 if(!table||!text(section).includes("periodo inicial completo")||!text(section).includes("No modifique las cantidades indicadas"))throw Error("No se conoce qué cantidades deben compararse.");
 const cells=[...table[0].matchAll(/<table:table-row\b[^>]*>[\s\S]*?<\/table:table-row>/g)].map(row=>[...row[0].matchAll(/<table:table-cell\b[^>]*>[\s\S]*?<\/table:table-cell>/g)].map(c=>text(c[0])));
 const header=cells.shift()!;
 if(header.length!==5||!header[1]?.includes("periodo inicial")||header[3]!=="Precio unitario ofertado sin IVA (€)"||header[4]!=="Importe ofertado sin IVA (€)")throw Error("No hay cinco columnas de oferta claras.");
 const capBinding=header[2]==="Tope unitario sin IVA (€)";
 if(!capBinding&&header[2]!=="Precio unitario de referencia sin IVA (€)")throw Error("Carácter del precio no indicado.");
 if(capBinding&&!text(section).includes("límites máximos vinculantes de cada referencia"))throw Error("Falta cláusula expresa de tope.");
 if(!capBinding&&!text(section).includes("no son topes máximos vinculantes por artículo"))throw Error("Falta cláusula expresa de referencia.");
 const ceilingMatch=/Límite presupuestario del periodo inicial sin IVA:\s*([\d.,]+)\s*€/u.exec(text(section));
 if(!ceilingMatch)throw Error("Falta el límite presupuestario de la oferta.");
 const schedule=cells.map(row=>{
  if(row.length!==5||row[3]!=="________"||row[4]!=="________")throw Error("La ficha no conserva dos celdas vacías para el oferente.");
  const ref=row[0]!.split(" · ")[0], units=/^(\d[\d.]*)\s+\S/u.exec(row[1]!);
  if(!ref||!units)throw Error("Referencia o cantidad ambiguas");
  return {ref,quantity:Number(units[1]!.replaceAll(".","")),benchmark:amount(row[2]!)};
 });
 if(new Set(schedule.map(r=>r.ref)).size!==schedule.length)throw Error("Referencias repetidas");
 return {body,section,table:table[0],header,capBinding,ceiling:amount(ceilingMatch[1]!),schedule};
}
type Offer={lines:{ref:string;quantity:number;rate:number;declared:number}[];declaredTotal:number};
function inspectOffer(schedule:ReturnType<typeof readOffer>,bid:Offer){
 const rows=schedule.schedule.map(expected=>{
  const line=bid.lines.find(r=>r.ref===expected.ref);
  if(!line)throw Error("Referencia no ofertada: "+expected.ref);
  return {ref:expected.ref,quantityMismatch:line.quantity!==expected.quantity,lineArithmeticMismatch:line.quantity*line.rate!==line.declared,
    bindingCapBreach:schedule.capBinding&&line.rate>expected.benchmark,comparableDiagnostic:line.rate*expected.quantity,declared:line.declared};
 });
 const totalMismatch=rows.reduce((s,r)=>s+r.declared,0)!==bid.declaredTotal;
 return {rows,declaredTotal:bid.declaredTotal,comparableDiagnosticTotal:rows.reduce((s,r)=>s+r.comparableDiagnostic,0),
  quantityMismatch:rows.some(r=>r.quantityMismatch),bindingCapBreach:rows.some(r=>r.bindingCapBreach),totalMismatch,
  overallCeilingBreach:bid.declaredTotal>schedule.ceiling,
  abnormality:"REQUIERE CRITERIOS Y CONJUNTO DE OFERTAS",decision:"REVISIÓN HUMANA; NO SE RECTIFICA LA OFERTA"};
}
function fillOffer(bytes:Uint8Array,view:ReturnType<typeof readOffer>,bid:Offer):Uint8Array {
 const format=(c:number)=>new Intl.NumberFormat("es-ES",{minimumFractionDigits:2,maximumFractionDigits:2,useGrouping:"always"}).format(c/100);
 let i=0;
 const filled=view.table.replace(/<table:table-row\b[^>]*>[\s\S]*?<\/table:table-row>/g,row=>{
  if(i++===0)return row;
  const line=bid.lines[i-2]!;
  let blanks=0;return row.replace(/________/g,()=>format(blanks++===0?line.rate:line.declared));
 });
 // Copia de prueba sin identidad ni firma real: cumplimenta los importes
 // y la mejora técnica, sin simular una proposición administrativa firmada.
 const content=view.body.replace(view.table,filled).replace("Importe total ofertado sin IVA: _______________________ euros (_______ €)", "Importe total ofertado sin IVA: mil novecientos veinte euros ("+format(bid.declaredTotal)+" €)")
  .replace("Reducción del plazo de entrega (días hábiles); indique 0 si no ofrece mejora: _______.","Reducción del plazo de entrega (días hábiles); indique 0 si no ofrece mejora: 0.")
  .replace(/A esta cantidad le corresponde un IVA[\s\S]*?<text:note\b/u,fragment=>fragment.replace(/_{7,}/g,(blank)=>blank.length>7?"cuatrocientos tres euros con veinte céntimos":"403,20"));
 return writeOdtZip(readOdtZip(bytes).map(e=>e.name==="content.xml"?{...e,bytes:Buffer.from(content)}:e));
}
const pcapStore={async get(id:string){
 if(id!==model.templateId)return null;
 const bytes=readFileSync("knowledge/runtime-templates/"+id+".odt");
 expect(hash(bytes)).toBe(model.sha256);
 return{templateId:id,sourceId:model.sourceId,bytes};
}};
describe("Anexo V de suministro por necesidades, verificación ciega desde el PCAP exportado",()=>{
 it("exige elegir si existen límites unitarios y no los convierte en vinculantes por defecto",async()=>{
  const r=caseRecord();
  expect(supplyUnitRateCapIssue(r,r.fields[KEY]!.value as Record<string,unknown>)).toMatch(/confirme si/i);
  const global={...r,fields:{...r.fields,"economic.priceDeterminationRegime":{...r.fields["economic.priceDeterminationRegime"]!,value:"Precio global"}}};
  expect(supplyUnitRateCapIssue(global,{unitRateCapBinding:"Sí"})).toMatch(/precio global/i);
  const missing=await renderSupplyAsaGeneralPcap({record:r,templateStore:pcapStore});
  expect(missing.ready).toBe(false);expect(missing.blockers.join(" ")).toMatch(/confirme si/i);
 });
 it.each(["Sí","No"] as const)("materializa una política explícita (%s) y permite comparar tres ofertas sin consultar la entrada",async binding=>{
  const r=caseRecord(binding);
  const pcap=await renderSupplyAsaGeneralPcap({record:r,templateStore:pcapStore});
  expect(pcap.blockers).toEqual([]);expect(pcap.ready).toBe(true);
  const bytes=pcap.document!.bytes, form=readOffer(bytes);
  expect(form.schedule).toEqual([{ref:"SIM-A",quantity:80,benchmark:2500},{ref:"SIM-B",quantity:40,benchmark:1000}]);
  expect(form.ceiling).toBe(240000);
  expect(form.capBinding).toBe(binding==="Sí");
  expect(form.table).toContain("<table:table-header-rows>");
  expect(form.table.match(/table:style-name="CIOfferUnitCol[1-5]"/g)).toHaveLength(5);
  for(const name of ["CI_Offer_Header","CI_Offer_Label","CI_Offer_Quantity","CI_Offer_Money"]){
   const style=[...form.body.matchAll(/<style:style\b[^>]*>[\s\S]*?<\/style:style>/g)].find(m=>m[0].includes('style:name="'+name+'"'));
   expect(style?.[0]).toContain('fo:font-size="10.5pt"');
   expect(style?.[0]).toContain('style:font-name="Source Sans Pro2"');
  }
  const valid:Offer={lines:[{ref:"SIM-A",quantity:80,rate:2000,declared:160000},{ref:"SIM-B",quantity:40,rate:800,declared:32000}],declaredTotal:192000};
  const half:Offer={lines:[{ref:"SIM-A",quantity:40,rate:2300,declared:92000},{ref:"SIM-B",quantity:20,rate:900,declared:18000}],declaredTotal:110000};
  const above:Offer={lines:[{ref:"SIM-A",quantity:80,rate:2600,declared:208000},{ref:"SIM-B",quantity:40,rate:400,declared:16000}],declaredTotal:224000};
  expect(inspectOffer(form,valid)).toMatchObject({declaredTotal:192000,comparableDiagnosticTotal:192000,quantityMismatch:false,totalMismatch:false,bindingCapBreach:false,overallCeilingBreach:false});
  expect(inspectOffer(form,half)).toMatchObject({declaredTotal:110000,comparableDiagnosticTotal:220000,quantityMismatch:true,totalMismatch:false,bindingCapBreach:false,abnormality:"REQUIERE CRITERIOS Y CONJUNTO DE OFERTAS",decision:"REVISIÓN HUMANA; NO SE RECTIFICA LA OFERTA"});
  expect(half.declaredTotal).toBe(110000); // el diagnóstico no muta la proposición
  expect(inspectOffer(form,above)).toMatchObject({declaredTotal:224000,comparableDiagnosticTotal:224000,quantityMismatch:false,bindingCapBreach:binding==="Sí",overallCeilingBreach:false});
  expect(auditSupplyAsaMaterializedCatalogue(bytes,r)).toEqual([]);
  const tamperedTable=form.table.replace("80 cajas","40 cajas");
  expect(tamperedTable).not.toBe(form.table);
  const tampered=writeOdtZip(readOdtZip(bytes).map(entry=>entry.name==="content.xml"?{...entry,bytes:Buffer.from(form.body.replace(form.table,tamperedTable))}:entry));
  expect(auditSupplyAsaMaterializedCatalogue(tampered,r).join(" ")).toContain("SIM-A");
  const filled=fillOffer(bytes,form,valid);
  expect(xml(filled)).toContain("mil novecientos veinte euros (1.920,00 €)");
  expect(xml(filled)).toContain("403,20");
  if(process.env.CONTRATA_BLIND_OFFER_OUT){
   const out=process.env.CONTRATA_BLIND_OFFER_OUT;mkdirSync(out,{recursive:true});
   writeFileSync(out+"/PCAP_"+(binding==="Sí"?"TOPE":"REFERENCIA")+"_NO_PUBLICABLE.odt",bytes);
   writeFileSync(out+"/PCAP_OFERTA_"+(binding==="Sí"?"TOPE":"REFERENCIA")+"_SIMULACION.odt",filled);
  }
 },30000);
 it.skipIf(!assets)("contrasta los tres ODT materiales del paquete y la revisión ciega de la oferta",async()=>{
  const r=caseRecord("Sí"), result=await generateSupplyUserDocumentPackage({record:r,templateStore:store});
  expect(result.blockers).toEqual([]);expect(result.ready).toBe(true);
  const documents=readOdtZip(result.bytes!).filter(e=>e.name.endsWith(".odt"));
  expect(documents).toHaveLength(3);
  const form=readOffer(documents.find(d=>/^PCAP/.test(d.name))!.bytes);
  for(const d of documents){
   const body=text(xml(d.bytes));
   expect(body).toContain(String(r.fields.object!.value));
   for(const expected of form.schedule)expect(body).toContain(expected.ref);
   expect(body).not.toContain("FERR-01");
   expect(body).not.toContain("Centro ficticio Rivera");
  }
  expect(form.ceiling).toBe(240000);
  const memory=documents.find(d=>/^Memoria/i.test(d.name))!,ppt=documents.find(d=>/^PPT/.test(d.name))!;
  const econ=tableRows(xml(memory.bytes),"CI_Catalogo_Economico").slice(1);
  const technical=tableRows(xml(ppt.bytes),"CI_Catalogo_Tecnico").slice(1);
  const annex=tableRows(form.body,"Tabla4").slice(1,-1);
  expect(econ).toHaveLength(form.schedule.length);
  expect(technical).toHaveLength(form.schedule.length);
  expect(annex).toHaveLength(form.schedule.length);
  for(const [i,row] of form.schedule.entries()){
   const m=econ[i]!,t=technical[i]!,a=annex[i]!;
   expect(m[0]).toBe(row.ref);expect(Number(m[2]!.split(" · ")[0])).toBe(row.quantity);
   expect(amount(m[3]!.replace(/\s*€/u,"").trim())).toBe(row.benchmark);
   expect(amount(m[4]!.replace(/\s*€/u,"").trim())).toBe(row.benchmark*row.quantity);
   expect(t[0]!.split(" · ")[0]).toBe(row.ref);expect(Number(t[1]!.split(" · ")[0])).toBe(row.quantity);
   expect(a[1]!.split(" · ")[0]).toBe(row.ref);expect(Number(a[2]!.split(" ")[0])).toBe(row.quantity);
  }
  expect(text(xml(memory.bytes))).toContain("topes máximos vinculantes para cada artículo");
  expect(text(xml(ppt.bytes))).toContain("no se reducen por anualidades");
  if(process.env.CONTRATA_BLIND_OFFER_OUT){const out=process.env.CONTRATA_BLIND_OFFER_OUT;mkdirSync(out,{recursive:true});writeFileSync(out+"/ALHELI_TERNA_NO_PUBLICABLE.zip",result.bytes!);}
 },30000);
});
