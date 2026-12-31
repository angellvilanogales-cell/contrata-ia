import {describe,it,expect,vi} from "vitest";
import {createHash} from "node:crypto";
import {getReviewPackage,saveReviewPackage} from "../src/infrastructure/operations/ensayo/ReviewPackageStore";
import type {LB120DocumentPreview} from "../src/application/universal/LB120DocumentConclusion";
const env={CONTRATA_IA_SUPPLY_REVIEW_TEMPLATES:"1",CONTRATA_IA_SERVICE_ASA_DRAFT:"1",CONTRATA_IA_AUTH_REQUIRED:"1",CONTRATA_IA_REVIEW_CASES_URL:"https://example.test/functions/v1/contrata-ia-review-cases",CONTRATA_IA_REVIEW_CASES_TOKEN:"a".repeat(64),RENDER_GIT_COMMIT:"e".repeat(40)};
const bytes=Buffer.from("PK synthetic review ZIP bytes"),sha=createHash("sha256").update(bytes).digest("hex"),name="Contrata-IA_EXP-TEST-PACKAGE_PCAP-Memoria-PPT.zip";
const preview:LB120DocumentPreview={schemaVersion:"LB120-PREVIEW-1",caseId:"EXP-TEST-PACKAGE",snapshotSha256:"b".repeat(64),documentarySelectionSha256:"c".repeat(64),packageSha256:sha,documents:[],finalizationBlockers:[],crossDocumentAuditReady:true,blockers:[],humanConsentRequired:true,productionReady:false};
describe("ZIP de revisión durable",()=>{
 it("almacena los bytes exactos y los recupera por expediente, commit y sellos",async()=>{
  const f=vi.fn().mockResolvedValueOnce(new Response(JSON.stringify({sha256:sha,byteLength:bytes.length}))).mockResolvedValueOnce(new Response(bytes,{headers:{"x-content-sha256":sha,"x-file-name":encodeURIComponent(name)}}));vi.stubGlobal("fetch",f);
  try{expect(await saveReviewPackage(preview,name,bytes,env)).toBe(true);expect(Buffer.from((await getReviewPackage(preview.caseId,preview.snapshotSha256,preview.documentarySelectionSha256,sha,env))!.bytes)).toEqual(bytes);expect(f.mock.calls[0]![0]).toBe(`${env.CONTRATA_IA_REVIEW_CASES_URL}/package/${preview.caseId}/${env.RENDER_GIT_COMMIT}/${preview.snapshotSha256}/${preview.documentarySelectionSha256}`);expect(f.mock.calls[1]![0]).toBe(f.mock.calls[0]![0]);}finally{vi.unstubAllGlobals();}
 });
 it("rechaza bytes alterados, sellos incompletos y ausencia de paquete",async()=>{
  const f=vi.fn().mockResolvedValueOnce(new Response(null,{status:404})).mockResolvedValueOnce(new Response(Buffer.from("PK tampered"),{headers:{"x-content-sha256":sha,"x-file-name":name}}));vi.stubGlobal("fetch",f);
  try{await expect(saveReviewPackage(preview,name,Buffer.from("altered"),env)).rejects.toThrow(/integridad/);await expect(getReviewPackage(preview.caseId,preview.snapshotSha256,preview.documentarySelectionSha256,"",env)).rejects.toThrow(/huella exacta/);expect(await getReviewPackage(preview.caseId,preview.snapshotSha256,preview.documentarySelectionSha256,sha,env)).toBeNull();await expect(getReviewPackage(preview.caseId,preview.snapshotSha256,preview.documentarySelectionSha256,sha,env)).rejects.toThrow(/no coincide/);}finally{vi.unstubAllGlobals();}
 });
 it("no activa el almacén en entornos sin credenciales de ensayo",async()=>{expect(await saveReviewPackage(preview,name,bytes,{})).toBe(false);expect(await getReviewPackage(preview.caseId,preview.snapshotSha256,preview.documentarySelectionSha256,sha,{})).toBeNull();});
});
