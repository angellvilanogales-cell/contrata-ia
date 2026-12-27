import {describe,expect,it} from "vitest";
import {identifyServiceEuBrand,prepareServiceEuBranding} from "../src/application/intake/lb96/ServiceAsaEuBranding";
import {parseServiceAsaEuFunding,serviceAsaEuFundingLines} from "../src/application/intake/lb96/ServiceAsaEuFunding";
const facts={fund:"Programa FSE+ de Andalucía 2021-2027",managementMode:"SHARED_ANDALUCIA" as const,percent:85,operationReference:"SIM-RES-014",obligations:"Control técnico y documentación de prueba",prtr:false,prtrMeasures:"",arbitration:false,arbitrationDetails:""};

describe("Identidad de fondos no inferida",()=>{
 it("exige programa regional exacto, modo de gestión y referencia de operación",()=>{
   expect(identifyServiceEuBrand(facts)).toBe("FSEPLUS");
   expect(prepareServiceEuBranding(facts).resources.length).toBeGreaterThan(0);
   expect(identifyServiceEuBrand({...facts,fund:"Programa FEDER de Andalucía 2021–2027"})).toBe("FEDER");
   for(const fund of ["FSE+","FSE+ 2021-2027","FEDER","FEDER 2021-2027","FSE+ EaSI","Programa FSE+ de otra comunidad 2021-2027"]){
     expect(prepareServiceEuBranding({...facts,fund}).resources).toHaveLength(0);
   }
   expect(prepareServiceEuBranding({...facts,managementMode:undefined}).id).toBeNull();
   expect(prepareServiceEuBranding({...facts,operationReference:"Pendiente de acreditar"}).id).toBeNull();
   expect(prepareServiceEuBranding({...facts,operationReference:"No consta"}).id).toBeNull();
   expect(prepareServiceEuBranding({...facts,managementMode:"UNKNOWN"}).id).toBeNull();
   expect(prepareServiceEuBranding({...facts,managementMode:"OTHER"}).id).toBeNull();
 });
 it("mantiene EaSI de gestión directa como revisión pendiente, incluso con etiqueta FSE+ genérica",()=>{
   for(const fund of ["FSE+ EaSI","FSE+","Programa FSE+ de Andalucía 2021-2027"]){
     const result=prepareServiceEuBranding({...facts,fund,managementMode:"DIRECT_EU"});
     expect(result.id).toBeNull();expect(result.resources).toHaveLength(0);expect(result.pending.join(" ")).toContain("gestión directa");
   }
   const direct=parseServiceAsaEuFunding({...facts,fund:"FSE+ EaSI",managementMode:"DIRECT_EU"});
   expect(serviceAsaEuFundingLines(direct).join(" ")).toContain("Gestión directa de la Unión Europea");
 });
 it("no presume el MRR ante denominaciones contradictorias y exige referencia para sus gráficos",()=>{
   expect(()=>parseServiceAsaEuFunding({...facts,fund:"FEDER",prtr:true,prtrMeasures:"SIM"})).toThrow(/contradice/);
   const p={...facts,fund:"PRTR",prtr:true,managementMode:"PRTR_MRR" as const};
   expect(prepareServiceEuBranding(p).id).toBe("PRTR");
   expect(prepareServiceEuBranding({...p,operationReference:undefined}).id).toBeNull();
   expect(prepareServiceEuBranding({...p,managementMode:"SHARED_ANDALUCIA"}).id).toBeNull();
   expect(()=>parseServiceAsaEuFunding({...facts,managementMode:"inventado"})).toThrow(/modo de gestión/);
 });
});
