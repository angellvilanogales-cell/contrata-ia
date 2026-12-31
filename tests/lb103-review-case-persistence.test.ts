import {describe,it,expect,vi} from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {createHash} from "node:crypto";
import {reviewCasePersistenceConfig} from "../src/infrastructure/operations/ensayo/ReviewCasePersistenceConfig";
import {HttpAdaptiveCaseMirror} from "../src/infrastructure/operations/lb85/ExternalAdaptiveCaseMirror";
import {AdaptiveCaseStore} from "../src/infrastructure/operations/lb7/AdaptiveCaseStore";
import {storeValuationDocument,retrieveReviewValuationDocument} from "../src/application/intake/lb108/LB108ValuationEvidenceStore";
import {createHttpPersistedUniversalTemplateAssetStoreFromEnv} from "../src/application/intake/lb96/ServicePersistedTemplateAssetStore";
import {JDA_SUPPLY_ASA_2026} from "../src/domain/documentModel/JdaSupplyAsaOctober2026Model";
const env={CONTRATA_IA_SUPPLY_REVIEW_TEMPLATES:"1",CONTRATA_IA_SERVICE_ASA_DRAFT:"1",CONTRATA_IA_AUTH_REQUIRED:"1",CONTRATA_IA_SUPPLY_REVIEW_TEMPLATES_URL:"https://example.test/only-templates",CONTRATA_IA_SUPPLY_REVIEW_TEMPLATES_TOKEN:"b".repeat(64),CONTRATA_IA_REVIEW_CASES_URL:"https://example.test/functions/v1/contrata-ia-review-cases",CONTRATA_IA_REVIEW_CASES_TOKEN:"a".repeat(64)};
const res=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status});
describe("persistencia aislada de ensayo",()=>{
 it("exige modo protegido, credencial propia y nunca permite mezclar producción",()=>{
  expect(reviewCasePersistenceConfig({})).toBeNull();
  expect(reviewCasePersistenceConfig(env)?.endpoint).toContain("review-cases");
  expect(()=>reviewCasePersistenceConfig({...env,CONTRATA_IA_AUTH_REQUIRED:"0"})).toThrow(/autenticación/);
  expect(()=>reviewCasePersistenceConfig({...env,CONTRATA_IA_PERSISTENCE_TOKEN:"prod"})).toThrow(/combinar/);
  expect(()=>reviewCasePersistenceConfig({...env,CONTRATA_IA_REVIEW_CASES_TOKEN:env.CONTRATA_IA_SUPPLY_REVIEW_TEMPLATES_TOKEN})).toThrow(/distinta/);
 });
 it("conserva el mismo ID, respuestas, evidencias y catálogo al hidratar un disco nuevo, incluso en páginas",async()=>{
  const a=fs.mkdtempSync(path.join(os.tmpdir(),"review-before-")),b=fs.mkdtempSync(path.join(os.tmpdir(),"review-after-"));
  const s=new AdaptiveCaseStore(a),fresh=new AdaptiveCaseStore(b),mirror=HttpAdaptiveCaseMirror.fromEnvironment(env)!;
  const c=s.create(), other=s.create();
  const saved=s.save(c.caseId,{needAndPurpose:"Material de prueba"},{items:[{ref:"1"}]});
  const fetcher=vi.fn().mockResolvedValueOnce(res({ok:true})).mockResolvedValueOnce(res({cases:[saved],nextCursor:saved.caseId})).mockResolvedValueOnce(res({cases:[other]}));vi.stubGlobal("fetch",fetcher);
  try {await mirror.persist(saved);expect(await mirror.hydrate(fresh)).toBe(2);expect(fresh.get(c.caseId)).toEqual(saved);expect(fresh.get(other.caseId)).toEqual(other);expect(fetcher.mock.calls[2]![0]).toContain(`after=${saved.caseId}`);const headers=fetcher.mock.calls[0]![1].headers as Headers;expect(headers.get("x-contrata-ia-persistence-token")).toBe(env.CONTRATA_IA_REVIEW_CASES_TOKEN);}finally{vi.unstubAllGlobals();fs.rmSync(a,{recursive:true,force:true});fs.rmSync(b,{recursive:true,force:true});}
 });
 it("conserva el orden de escrituras simultáneas del mismo expediente",async()=>{
  const base={caseId:"EXP-TEST-ORDER",answers:{},universalEvidence:{},createdAt:"2026-12-22T00:00:00Z",updatedAt:"2026-12-22T00:00:00Z"};
  const recorded:number[]=[];vi.stubGlobal("fetch",vi.fn(async(_url:string,init:RequestInit)=>{const n=JSON.parse(String(init.body)).answers.initialBudgetExVat;await new Promise(r=>setTimeout(r,n===1?20:0));recorded.push(n);return res({ok:true});}));
  try{const m=HttpAdaptiveCaseMirror.fromEnvironment(env)!;await Promise.all([m.persist({...base,answers:{initialBudgetExVat:1}}),m.persist({...base,answers:{initialBudgetExVat:2}})]);expect(recorded).toEqual([1,2]);}finally{vi.unstubAllGlobals();}
 });
 it("envía y recupera evidencias por el puerto de ensayo comprobando bytes y SHA",async()=>{
  const bytes=Buffer.from("justificación sintética"),sha=createHash("sha256").update(bytes).digest("hex"),id="EXP-TEST-EVIDENCE";
  const f=vi.fn().mockResolvedValueOnce(res({sessionId:"s"})).mockResolvedValueOnce(res({ok:true})).mockResolvedValueOnce(res({sha256:sha,byteLength:bytes.length})).mockResolvedValueOnce(new Response(bytes,{headers:{"x-content-sha256":sha,"x-file-name":"prueba.txt"}})).mockResolvedValueOnce(new Response(bytes,{headers:{"x-content-sha256":"0".repeat(64)}}));vi.stubGlobal("fetch",f);
  try{const stored=await storeValuationDocument(id,"prueba.txt","text/plain",bytes,env);expect(stored.storage).toBe("DURABLE_REMOTE");const read=await retrieveReviewValuationDocument(id,stored.id,env);expect(Buffer.from(read!.bytes)).toEqual(bytes);expect(read!.sha256).toBe(sha);await expect(retrieveReviewValuationDocument(id,stored.id,env)).rejects.toThrow(/integridad/);expect(f.mock.calls.every(c=>String(c[0]).startsWith(env.CONTRATA_IA_REVIEW_CASES_URL))).toBe(true);}finally{vi.unstubAllGlobals();}
 });
 it("lee los dos modelos públicos acreditados sin red ni credenciales de producción",async()=>{
  const f=vi.fn();vi.stubGlobal("fetch",f);try{const store=createHttpPersistedUniversalTemplateAssetStoreFromEnv(env)!;for(const m of Object.values(JDA_SUPPLY_ASA_2026)){const v=await store.get(m.templateId);expect(createHash("sha256").update(v!.bytes).digest("hex")).toBe(m.sha256);}expect(f).not.toHaveBeenCalled();}finally{vi.unstubAllGlobals();}
 });
});
