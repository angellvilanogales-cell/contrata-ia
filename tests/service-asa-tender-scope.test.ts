import {describe,expect,it} from "vitest";
import {checkServiceDa48Scope,parseServiceTenderOptions,serviceVariantLines} from "../src/application/intake/lb96/ServiceAsaTenderDecisions";

describe("DA 48.ª en el piloto de servicios sin lotes",()=>{
  it.each(["80420000-4","85000000-9","85323000-9","92500000-6"])("no rechaza el CPV incluido %s",cpv=>{
    expect(checkServiceDa48Scope(cpv,24,12)).toEqual([]);
  });
  it.each(["50730000-1","90911200-8","80510000-2","85324000-6","92500000-5"])("no permite reservar todo el contrato con CPV %s",cpv=>{
    expect(checkServiceDa48Scope(cpv,12,0)).toEqual([expect.objectContaining({incompatible:true,detail:expect.stringContaining(cpv)})]);
  });
  it("suma las prórrogas al plazo; los datos pendientes no son una incompatibilidad",()=>{
    expect(checkServiceDa48Scope("80420000-4",24,13)).toEqual([expect.objectContaining({incompatible:true,detail:expect.stringContaining("37 meses")})]);
    expect(checkServiceDa48Scope(undefined,24,undefined)).toEqual([expect.objectContaining({incompatible:false}),expect.objectContaining({incompatible:false})]);
  });
});
const base={mesa:"YES",reserve4:"NO",reserve48:"NO",variants:"YES"};
const variantRules={elements:"Sonda de medición",minimum:"Misma precisión",modalities:"Ficha con alternativa",characteristics:"Sin conexión externa",link:"Mide temperatura"};
it("mantiene diferenciados el no, el pendiente, y la variante estructurada",()=>{
  expect(parseServiceTenderOptions([{...base,variants:"NO",variantRules}]).variantRules).toBeUndefined();
  expect(parseServiceTenderOptions([{...base,variants:""}]).variants).toBe("");
  const out=parseServiceTenderOptions([{...base,variantRules}]);
  expect(serviceVariantLines(out.variantRules!)).toEqual(expect.arrayContaining(["Requisitos mínimos: Misma precisión","Vinculación con el objeto: Mide temperatura"]));
  expect(()=>parseServiceTenderOptions([{...base,variantRules:{...variantRules,link:" "}}])).toThrow(/Vinculación con el objeto/);
  expect(parseServiceTenderOptions([{...base,variantDetail:"Texto anterior confirmado."}]).variantDetail).toBe("Texto anterior confirmado.");
});
