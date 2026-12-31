import {describe,expect,it,vi} from "vitest";
import {createHttpPersistedUniversalTemplateAssetStoreFromEnv, supplyReviewTemplateIsolationEnabled} from "../src/application/intake/lb96/ServicePersistedTemplateAssetStore";
import {getSupplyGeneralDerivedAsset} from "../src/application/intake/lb94/SupplyGeneralDerivedAssetManifest";
const env={CONTRATA_IA_SUPPLY_REVIEW_TEMPLATES:"1",CONTRATA_IA_AUTH_REQUIRED:"1",CONTRATA_IA_SERVICE_ASA_DRAFT:"1",CONTRATA_IA_SUPPLY_REVIEW_TEMPLATES_URL:"https://example.test/only-templates",CONTRATA_IA_SUPPLY_REVIEW_TEMPLATES_TOKEN:"a".repeat(64)};
describe("almacén aislado de revisión Supply",()=>{
 it("no activa el almacén por defecto y exige configuración de ensayo exclusiva",()=>{
  expect(supplyReviewTemplateIsolationEnabled({})).toBe(false);
  expect(createHttpPersistedUniversalTemplateAssetStoreFromEnv({...env,CONTRATA_IA_SUPPLY_REVIEW_TEMPLATES:"0"})).toBeNull();
  expect(()=>createHttpPersistedUniversalTemplateAssetStoreFromEnv({...env,CONTRATA_IA_PERSISTENCE_TOKEN:"shared"})).toThrow(/no admite/);
  expect(()=>createHttpPersistedUniversalTemplateAssetStoreFromEnv({...env,CONTRATA_IA_AUTH_REQUIRED:"0"})).toThrow(/autenticación/);
 });
 it("consulta solo IDs acreditados y no admite binarios o metadatos falsos",async()=>{
  const store=createHttpPersistedUniversalTemplateAssetStoreFromEnv(env)!;
  const spy=vi.spyOn(globalThis,"fetch").mockResolvedValue(new Response(JSON.stringify({templateId:"fake"}),{status:200}));
  try{
   expect(await store.get("otro-expediente-privado")).toBeNull();expect(spy).not.toHaveBeenCalled();
   await expect(store.get(getSupplyGeneralDerivedAsset("MEMORIA")!.templateId)).rejects.toThrow(/Identidad remota incorrecta/);
   expect(spy).toHaveBeenCalledWith(expect.stringContaining("https://example.test/only-templates/templates/"),expect.objectContaining({method:"GET"}));
  }finally{spy.mockRestore();}
 });
});
