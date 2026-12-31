import {expect,it} from "vitest";
import {readFileSync,writeFileSync,mkdirSync} from "node:fs";
import {join} from "node:path";
import {buildServiceLotOfferEvidence} from "../src/application/intake/lb96/ServiceAsaLotOffers";
import {buildServiceLotConditionsEvidence,parseServiceLotConditions,serviceLotConditionsState} from "../src/application/intake/lb96/ServiceAsaLotConditions";
import {generateServiceAsaLotDraft,auditServiceLotDraft} from "../src/application/intake/lb96/ServiceAsaDraftPackage";
import {readOdtZip,writeOdtZip} from "../src/application/intake/lb23/OdtPackageCodec";
import {auditDocumentHyphenation} from "../src/application/intake/lb105/DocumentTypography";
import type {UniversalEvidenceRecord} from "../src/application/intake/lb52/UniversalEvidenceWorkspace";
const fixture=JSON.parse(readFileSync("tests/fixtures/service-lot-lentisco.json","utf8")),conditions=JSON.parse(readFileSync("tests/fixtures/service-lot-lentisco-conditions.json","utf8"));
const fields=(values:Record<string,unknown>):UniversalEvidenceRecord["fields"]=>Object.fromEntries(Object.entries(values).map(([key,value])=>[key,{key,value,status:"HUMAN_VALIDATED",humanValidated:true,humanValidationRequired:true,humanValidation:{by:"simulación",at:"2026-12-31"},sources:[{kind:"USER_INPUT",sourceId:"SIMULACION"}]}]));
const common={...fixture.facts,need:"Mantener la sede ficticia operativa y limpia.", "service.insufficiencyOfOwnMeansJustification":"No se dispone de medios personales asignados.", "administrative.contractingAuthority":"Unidad de Contratación de Ensayo", "technical.executionLocality":"Sevilla (ensayo)", "service.documentTitle":"Servicio de climatización y limpieza de Lentisco"};
function rec(facts:Record<string,unknown>=common){
 const f=fields(facts),saved={...f,...buildServiceLotOfferEvidence(f,fixture.review,"simulación")};
 return {caseId:"EXP-LENTISCO-LOTE-001",fields:{...saved,...buildServiceLotConditionsEvidence(saved,conditions,"simulación")},updatedAt:"2026-12-31"};
}
it("conserva distintos criterios, plazos y consecuencias por lote; bloquea cambios de origen",()=>{
 const r=rec(),state=serviceLotConditionsState(r.fields);
 expect(state.current).toBe(true);
 expect(state.values!.rows.map(x=>[x.lotId,x.pricePoints,x.durationMonths,x.tasks[0]!.deadlineValue])).toEqual([["A",80,12,4],["B",65,8,48]]);
 expect(serviceLotConditionsState({...r.fields,...fields({durationMonths:24})})).toMatchObject({stale:true,current:false});
 expect(serviceLotConditionsState({...r.fields,...fields({need:"Otra necesidad"})})).toMatchObject({current:true});
});
it("deniega 101 puntos y plazos, CPV de anexo IV o preferencias contradictorias",()=>{
 const r=rec(),bad=structuredClone(conditions);
 bad.rows[1].quality[0].points=36;expect(()=>parseServiceLotConditions(r.fields,bad)).toThrow(/Lote 2.*100 puntos/);
 bad.rows[1].quality[0].points=35;bad.rows[1].durationMonths=13;expect(()=>parseServiceLotConditions(r.fields,bad)).toThrow(/Lote 2.*plazo inicial/);
 bad.rows[1].durationMonths=8;bad.rows[1].annexIv=true;expect(()=>parseServiceLotConditions(r.fields,bad)).toThrow(/51 puntos/);
 bad.rows[1].annexIv=false;bad.preference=false;expect(()=>parseServiceLotConditions(r.fields,bad)).toThrow(/preferencias contradice/);
 bad.preference=true;bad.rows[0].obligations[0].penaltyBps=1001;expect(()=>parseServiceLotConditions(r.fields,bad)).toThrow(/máximo 10/);
});
const own=process.env.CONTRATA_SERVICE_ASA_ODT,eu=process.env.CONTRATA_SERVICE_ASA_EU_ODT,out=process.env.CONTRATA_LOT_DRAFT_OUT;
it.skipIf(!own)("materializa el PCAP oficial, Memoria y PPT por lotes y detecta la alteración exclusiva de B",()=>{
 const r=rec(),pack=generateServiceAsaLotDraft(r,readFileSync(own!)),docs=readOdtZip(pack.bytes).filter(x=>x.name.endsWith(".odt")).map(x=>({kind:x.name.split("_")[0]!,bytes:x.bytes,name:x.name}));
 expect(pack.manifest.audit.issues).toEqual([]);expect(pack.manifest.audit.checks).toBeGreaterThan(30);expect(pack.manifest.productionReady).toBe(false);
 expect(generateServiceAsaLotDraft(r,readFileSync(own!)).sha256).toBe(pack.sha256);
 for(const d of docs){expect(auditDocumentHyphenation(d.bytes)).toEqual([]);if(out){mkdirSync(out,{recursive:true});writeFileSync(join(out,d.name),d.bytes);}}
 const pcap=Buffer.from(readOdtZip(docs.find(d=>d.kind==="PCAP")!.bytes).find(x=>x.name==="content.xml")!.bytes).toString();
 const table=pcap.match(/<table:table table:name="Tabla6"[^>]*>[\s\S]*?<\/table:table>/u)![0];
 expect(table).toContain("Climatización");expect(table).toContain("Limpieza");expect(table.match(/<table:table-row(?=[ >])/g)).toHaveLength(3);
 expect(pcap).toContain("Indicar Sí o No al compromiso de 24 horas");
 const ppt=docs.find(d=>d.kind==="PPT")!;
 const pptXml=Buffer.from(readOdtZip(ppt.bytes).find(x=>x.name==="content.xml")!.bytes).toString();
 expect(pptXml).not.toContain("65 puntos");expect(pptXml).not.toContain("16.250,00");
 const altered=writeOdtZip(readOdtZip(ppt.bytes).map(e=>e.name==="content.xml"?{...e,bytes:Buffer.from(Buffer.from(e.bytes).toString().replace("48 horas desde comunicación registrada de la deficiencia","72 horas desde comunicación registrada de la deficiencia"))}:e));
 const audit=auditServiceLotDraft(r,docs.map(d=>d.kind==="PPT"?{...d,bytes:altered}:d));
 expect(audit.issues).toEqual([expect.stringMatching(/PPT · Lote \[B\].*plazo/)]);
 if(out)writeFileSync(join(out,pack.fileName),pack.bytes);
},30000);
it.skipIf(!eu)("utiliza las anclas propias de la plantilla europea",()=>{
 const r=rec({...common,"economic.fundingSource":"EU_FUNDS","service.asaEuFunding":{fund:"Programa FSE+ de Andalucía 2021-2027",managementMode:"SHARED_ANDALUCIA",percent:80,operationReference:"Operación ficticia",obligations:"Trazabilidad y visibilidad comprobadas antes de ejecutar.",prtr:false,prtrMeasures:"",arbitration:false,arbitrationDetails:""}});
 const pack=generateServiceAsaLotDraft(r,readFileSync(eu!));
 expect(pack.manifest.audit.issues).toEqual([]);expect(pack.manifest.source.sha256).toBe("74ba187922a8fe3c542f72c40819ecfc1bb00834f77ffdace3bfeee5fd02d3a6");
 if(out)writeFileSync(join(out,"EU_"+pack.fileName),pack.bytes);
},30000);
it.skipIf(!own)("expande de verdad la Tabla6 oficial a tres lotes y elimina la exigencia cuando no hay límite",()=>{
 const f=structuredClone(common),defs=f["lots.lots"],assign=f["lots.cpvAssignments"],alloc=f["lots.pblAllocations"];
 defs.push({...defs[1],id:"C",name:"Lote 3 · Limpieza exterior",description:"Limpieza de patios de ensayo"});
 assign.push({...assign[1],lotId:"C",lot:"Lote 3 · Limpieza exterior"});
 const old=alloc[1];old.pblVatIncludedCents=968000;old.economics={...old.economics,initialNetCents:800000,vatCents:168000,estimatedValueCents:800000};
 alloc.push({...old,lotId:"C",lot:"Lote 3 · Limpieza exterior",pblVatIncludedCents:998250,economics:{...old.economics,initialNetCents:825000,vatCents:173250,estimatedValueCents:825000}});
 const prior=structuredClone(fixture.review);prior.rows[1].components[0].amountCents=800000;prior.rows.push({lotId:"C",components:[{label:"Limpieza exterior",mode:"FIXED",amountCents:825000,paymentCondition:"Mensual tras conformidad."}]});prior.maxOfferableLots=3;
 const terms=structuredClone(conditions);const c=structuredClone(terms.rows[1]);c.lotId="C";c.location="Patios de ensayo";terms.rows.push(c);
 function run(limit:boolean){
  if(!limit){prior.maxAwardableLots=3;prior.allocationRule="";prior.restrictionJustification="";terms.preference=false;}
  const fs=fields(f),of={...fs,...buildServiceLotOfferEvidence(fs,prior,"simulación")},r={caseId:"EXP-LENTISCO-LOTE-003",fields:{...of,...buildServiceLotConditionsEvidence(of,terms,"simulación")},updatedAt:"2026-12-31"};
  const pack=generateServiceAsaLotDraft(r,readFileSync(own!)),pcap=readOdtZip(pack.bytes).find(x=>x.name==="PCAP_BORRADOR.odt")!,xml=Buffer.from(readOdtZip(pcap.bytes).find(e=>e.name==="content.xml")!.bytes).toString();
  expect(pack.manifest.audit.issues).toEqual([]);
  const table=/<table:table table:name="Tabla6"[^>]*>[\s\S]*?<\/table:table>/u.exec(xml)?.[0];
  if(limit)expect(table?.match(/<table:table-row(?=[ >])/g)).toHaveLength(4);else expect(table).toBeUndefined();
  if(out)writeFileSync(join(out,(limit?"PREFERENCIA_":"SIN_PREFERENCIA_")+pack.fileName),pack.bytes);
 }
 run(true);run(false);
},30000);
