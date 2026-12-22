import {describe,expect,it} from "vitest";
import {
  SERVICE_ASA_ANNEX_EARLY_FIELDS,
  renderServiceAsaAnnexEarly,
  validateServiceAsaAnnexEarly,
} from "../src/application/intake/lb96/ServiceAsaAnnexEarly";
import type {UniversalEvidenceRecord} from "../src/application/intake/lb52/UniversalEvidenceWorkspace";

type Fields=UniversalEvidenceRecord["fields"];
const confirmed=(value:unknown)=>({
  status:"HUMAN_VALIDATED",humanValidated:true,
  humanValidation:{by:"ensayo",at:"2026-12-22T09:00:00Z"},value,
}) as Fields[string];
const fields=(duration:number,extensions:number):Fields=>({durationMonths:confirmed(duration),extensionMonths:confirmed(extensions)});
const rendered=(a:Parameters<typeof renderServiceAsaAnnexEarly>[0],f:Fields)=>new Map(renderServiceAsaAnnexEarly(a,f).map(x=>[x.index,x.paragraphs.join("\n")]));

describe("Anexo I inicial del PCAP de servicios ASA",()=>{
  it("sitúa decisiones en sus pasos y reemplaza los destinos físicos de la plantilla acreditada",()=>{
    expect(SERVICE_ASA_ANNEX_EARLY_FIELDS.map(x=>[x.key,x.block])).toEqual([
      ["nuts","lb117"],["sectoralRegime","lb118"],["performancePrice","lb108"],
      ["partialDeadlines","lb117"],["extensionNotice","lb117"],["bindingClarifications","lb109"],
      ["nonAwardCompensation","lb109"],["withdrawalCompensation","lb109"],["representationReview","lb110"],["article129","lb109"],
    ]);
    const result=renderServiceAsaAnnexEarly({},fields(12,0));
    expect(result.map(x=>[x.index,x.through??x.index])).toEqual([[13,13],[672,672],[717,718],[724,724],[728,728],[738,738],[760,760],[761,761],[764,765],[767,767]]);
    expect(result[0]?.append).toBe(true);
    expect(result.find(x=>x.index===728)?.paragraphs[0]).toContain("no preverse prórroga");
  });

  it("no da por negativa una elección ausente ni deduce NUTS de la localidad",()=>{
    const r=rendered({},{"technical.executionLocality":confirmed("Sevilla"),durationMonths:confirmed(12)});
    for(const n of [13,672,717,724,728,738,760,761,767]) expect(r.get(n)).toContain("Pendiente");
    expect(r.get(13)).not.toContain("ES618");
    expect(r.get(717)).not.toContain("No.");
  });

  it("diferencia la compensación legal de la exclusión, y no obliga a incluir datos de terceros",()=>{
    const r=rendered({
      nuts:{choice:"ES618"},sectoralRegime:{choice:"NO"},performancePrice:{choice:"NO"},partialDeadlines:{choice:"NO"},
      bindingClarifications:{choice:"NO"},nonAwardCompensation:{choice:"LEGAL"},withdrawalCompensation:{choice:"LEGAL"},
      representationReview:{choice:"GENERAL"},article129:{choice:"NO"},
    },fields(12,0));
    expect(r.get(13)).toContain("ES618 · Sevilla");
    expect(r.get(717)).toMatch(/: No\.$/);
    expect(r.get(760)).toContain("se compensarán");
    expect(r.get(761)).toContain("responsabilidad patrimonial");
    expect(r.get(760)).not.toMatch(/0,00/);
    expect(r.get(764)).not.toContain("asesoría jurídica de la entidad instrumental");
    expect(r.get(767)).not.toContain("manifestarán");
  });

  it("diferencia el mínimo legal del plazo particular y la excepción por contrato breve",()=>{
    expect(rendered({extensionNotice:{choice:"LEGAL"}},fields(12,6)).get(728)).toContain("dos meses");
    expect(rendered({extensionNotice:{choice:"LONGER",detail:"3"}},fields(12,6)).get(728)).toContain("3 meses");
    expect(rendered({},fields(1,1)).get(728)).toContain("exceptuado");
    expect(()=>validateServiceAsaAnnexEarly({extensionNotice:{choice:"LONGER",detail:"3"}},fields(12,0))).toThrow(/sin prórroga/);
    expect(()=>validateServiceAsaAnnexEarly({extensionNotice:{choice:"LONGER",detail:"1"}},fields(12,3))).toThrow(/superior a dos/);
    expect(()=>validateServiceAsaAnnexEarly({extensionNotice:{choice:"LONGER",detail:"12"}},fields(12,3))).toThrow(/plazo inicial/);
  });

  it("materializa régimen, cálculo, hitos y órganos solo desde respuestas contrastadas",()=>{
    const r=rendered({
      nuts:{choice:"OTHER",detail:"ES618 | Sevilla | https://ec.europa.eu/eurostat/web/nuts/legislation"},
      sectoralRegime:{choice:"YES",detail:"Régimen específico de ensayo: norma y artículo comprobados."},
      performancePrice:{choice:"YES",detail:"Objetivo: 99 % de disponibilidad mensual.\nVerificación: registro validado por responsable.\nCálculo: ajuste del 1 % de la mensualidad si se verifica el supuesto.\nLímite: 1 % de la mensualidad."},
      partialDeadlines:{choice:"YES",detail:"2 | Informe inicial comprobado\n6 | Resultado intermedio verificado"},
      bindingClarifications:{choice:"YES"},nonAwardCompensation:{choice:"LEGAL"},
      withdrawalCompensation:{choice:"FIXED",detail:"125,50\nGastos acreditados conforme a la documentación presentada."},
      representationReview:{choice:"INSTRUMENTAL",detail:"Asesoría jurídica del organismo ficticio"},
      article129:{choice:"YES",detail:"Organismo ficticio de ensayo · prevención · referencia de prueba"},
    },fields(12,6));
    expect(r.get(672)).toContain("norma y artículo comprobados");
    expect(r.get(717)).toContain("99 %");
    expect(r.get(724)).toContain("Mes 6 desde el inicio contractual");
    expect(r.get(738)).toContain("Se publicarán");
    expect(r.get(760)).not.toContain("125,50");
    expect(r.get(761)).toContain("125,50");
    expect(r.get(764)).toContain("cualquier Administración");
    expect(r.get(764)).toContain("organismo ficticio");
    expect(r.get(767)).toContain("artículo 129.2");
  });

  it("rechaza datos incompatibles, sobre el papel, en vez de otorgarles cobertura",()=>{
    expect(()=>validateServiceAsaAnnexEarly({nuts:{choice:"OTHER",detail:"ES618 | Sevilla | https://eurostat.europa.eu.example.net"}},fields(12,0))).toThrow(/referencia oficial/);
    expect(()=>validateServiceAsaAnnexEarly({partialDeadlines:{choice:"YES",detail:"12 | Hito no parcial"}},fields(12,0))).toThrow(/antes del plazo total/);
    expect(()=>validateServiceAsaAnnexEarly({performancePrice:{choice:"YES",detail:"Se decidirá después."}},fields(12,0))).toThrow(/línea para cada dato/);
    expect(()=>validateServiceAsaAnnexEarly({withdrawalCompensation:{choice:"FIXED",detail:"0\nNada."}},fields(12,0))).toThrow(/positiva/);
  });
});
