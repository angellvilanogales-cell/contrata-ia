import { expect, it } from "vitest";
import { buildServiceD20Evidence, serviceD20Revision, serviceD20State, SERVICE_ASA_D20_RECORD } from "../src/application/intake/lb96/ServiceAsaD20Review";
import type { AdaptiveStoredCase } from "../src/infrastructure/operations/lb7/AdaptiveCaseStore";
import { LB120_SERVICE_REVIEW_SCRIPT } from "../src/interfaces/lb103/LB120ServiceReviewScript";

const base:AdaptiveStoredCase={caseId:"EXP-D20-SERVICE-01",answers:{},createdAt:"2026-12-18",updatedAt:"2026-12-18"};

it("valida el perfil de servicios sin modificar un expediente de suministros ni aceptar campos ajenos",()=>{
  expect(new Function(LB120_SERVICE_REVIEW_SCRIPT)).toBeTypeOf("function");
  const c={...base,answers:{__lb103:{contractType:"SUPPLY"}}} as AdaptiveStoredCase;
  expect(()=>buildServiceD20Evidence(c,{object:"No debe sobreescribirse"},"test")).toThrow(/no corresponde/);
  expect(()=>buildServiceD20Evidence(base,{"closure.finalConsentRecord":{}},"test")).toThrow(/campo no admitido/);
  const fields=buildServiceD20Evidence(base,{object:"Mantenimiento", "technical.executionLocations":["Centro Olivo"]},"test");
  const s={...base,universalEvidence:fields};
  expect(serviceD20State(s)).toMatchObject({selected:true,compatible:true,productionReady:false});
  expect(fields.object?.humanValidation?.by).toBe("test");
  expect(buildServiceD20Evidence(s,{object:"Mantenimiento"},"otra persona").object).toBe(fields.object);
  const changed=buildServiceD20Evidence(s,{"technical.executionLocations":["Centro Madroño"]},"test");
  expect(changed["technical.executionLocations"]?.executionLocationHistory?.retired).toEqual(["Centro Olivo"]);
  expect(serviceD20Revision({...s,universalEvidence:changed})).not.toBe(serviceD20Revision(s));
});

it("no confunde una revisión de borrador de otra versión con la vigente",()=>{
  const fields=buildServiceD20Evidence(base,{object:"Mantenimiento"},"test");
  const active={...base,universalEvidence:fields};
  const rev=serviceD20Revision(active);
  const c={...active,universalEvidence:{...fields,[SERVICE_ASA_D20_RECORD]:{...fields.object!,key:SERVICE_ASA_D20_RECORD,value:{revision:rev,packageSha256:"test-pkg",draftOnly:true}}}};
  expect(serviceD20Revision(c)).toBe(rev);
  expect(serviceD20State(c).review).toMatchObject({packageSha256:"test-pkg",draftOnly:true});
  expect(serviceD20State({...c,universalEvidence:buildServiceD20Evidence(c,{object:"Otro mantenimiento"},"test")}).review).toBeNull();
});
