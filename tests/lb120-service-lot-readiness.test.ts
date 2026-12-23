import {expect,it} from "vitest";
import {assessServiceAsaLotSetup} from "../src/application/intake/lb96/ServiceAsaLotReadiness";
import {buildServiceD20Evidence,serviceD20State} from "../src/application/intake/lb96/ServiceAsaD20Review";
import type {UniversalEvidenceRecord} from "../src/application/intake/lb52/UniversalEvidenceWorkspace";
import type {AdaptiveStoredCase} from "../src/infrastructure/operations/lb7/AdaptiveCaseStore";
const base={contractType:"SERVICE",procedure:"ABIERTO_SIMPLIFICADO_ABREVIADO","economic.fundingSource":"EU_FUNDS","lots.divisionIntoLots":true,cpvMain:"90911200-8","economic.initialPblVatIncludedCents":3630000,
 "lots.lots":[{id:"LOT-1",name:"Lote 1",description:"Limpieza de oficinas"},{id:"LOT-2",name:"Lote 2",description:"Mantenimiento de equipos"}],
 "lots.cpvAssignments":[{lotId:"LOT-1",lot:"Lote 1",cpvCodes:["90911200-8"],cpvs:[{code:"90911200-8",officialDescription:"Servicios de limpieza de edificios"}]},{lotId:"LOT-2",lot:"Lote 2",cpvCodes:["50730000-1"],cpvs:[{code:"50730000-1",officialDescription:"Servicios de reparación y mantenimiento de grupos refrigeradores"}]}],
 "lots.pblAllocations":[{lotId:"LOT-1",lot:"Lote 1",percentage:60,pblVatIncludedCents:2178000},{lotId:"LOT-2",lot:"Lote 2",percentage:40,pblVatIncludedCents:1452000}]};
const fields=(values:Record<string,unknown>):UniversalEvidenceRecord["fields"]=>Object.fromEntries(Object.entries(values).map(([key,value])=>[key,{key,value,status:"HUMAN_VALIDATED",humanValidated:true,humanValidationRequired:true,humanValidation:{by:"simulación",at:"2026-12-23"},sources:[{kind:"USER_INPUT",sourceId:"SIMULACION"}]}]));
it("reconcilia lotes, CPV y PBL de D107/D108 sin habilitar el perfil ni modificar un lote real",()=>{
 const f=fields(base),r=assessServiceAsaLotSetup(f),c:AdaptiveStoredCase={caseId:"EXP-SIM-LOTS",answers:{},createdAt:"2026-12-23",updatedAt:"2026-12-23",universalEvidence:f};
 expect(r.setupReady).toBe(true);expect(r.lots).toHaveLength(2);expect(r.productionReady).toBe(false);expect(r.remainingPhysicalCoverage.length).toBeGreaterThan(0);
 expect(serviceD20State(c)).toMatchObject({compatible:false,selected:false,lotReadiness:{setupReady:true}});
 expect(()=>buildServiceD20Evidence(c,{"economic.fundingSource":"EU_FUNDS"},"simulación")).toThrow(/sin lotes/);
 expect(c.universalEvidence?.["lots.divisionIntoLots"]?.value).toBe(true);
});
it("detecta repartos incompatibles, lotes ajenos y CPV no validados",()=>{
 const missing=assessServiceAsaLotSetup(fields({...base,"lots.pblAllocations":[{...base["lots.pblAllocations"][0],pblVatIncludedCents:2000000},...base["lots.pblAllocations"].slice(1)]}));
 expect(missing.setupReady).toBe(false);expect(missing.issues.join(" ")).toContain("PBL total");
 const alien=assessServiceAsaLotSetup(fields({...base,"lots.cpvAssignments":[{...base["lots.cpvAssignments"][0],lotId:"LOT-X"},...base["lots.cpvAssignments"].slice(1)]}));
 expect(alien.issues.join(" ")).toContain("lote ajeno");expect(alien.issues.join(" ")).toContain("CPV válido");
 expect(assessServiceAsaLotSetup(fields({...base,"lots.divisionIntoLots":false})).active).toBe(false);
});
