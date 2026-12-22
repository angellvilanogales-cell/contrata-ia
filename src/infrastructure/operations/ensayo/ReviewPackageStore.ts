import {createHash} from "node:crypto";
import {reviewCasePersistenceConfig} from "./ReviewCasePersistenceConfig";
import type {LB120DocumentPreview} from "../../../application/universal/LB120DocumentConclusion";
const SHA=/^[a-f0-9]{64}$/;
const MAX=4*1024*1024;
function route(caseId:string,snapshot:string,selection:string,env:NodeJS.ProcessEnv){
  const config=reviewCasePersistenceConfig(env);if(!config)return null;
  const commit=env.RENDER_GIT_COMMIT??env.GITHUB_SHA??"";
  if(!/^[a-f0-9]{40}$/.test(commit)||!/^EXP-[A-Za-z0-9-]{8,80}$/.test(caseId)||!SHA.test(snapshot)||!SHA.test(selection))throw new Error("Identidad de paquete de ensayo inválida.");
  return {url:`${config.endpoint}/package/${caseId}/${commit}/${snapshot}/${selection}`,headers:{"x-contrata-ia-persistence-token":config.token}};
}
function hash(bytes:Uint8Array){return createHash("sha256").update(bytes).digest("hex");}
function validFileName(name:string){return /^Contrata-IA_[A-Za-z0-9_-]+\.zip$/.test(name)&&name.length<=240;}
/** Persist only a package that has already passed the authoritative preview gate. */
export async function saveReviewPackage(preview:LB120DocumentPreview,fileName:string,bytes:Uint8Array,env:NodeJS.ProcessEnv=process.env){
  const target=route(preview.caseId,preview.snapshotSha256,preview.documentarySelectionSha256,env);if(!target)return false;
  if(!validFileName(fileName)||!bytes.length||bytes.length>MAX||hash(bytes)!==preview.packageSha256||!preview.crossDocumentAuditReady||preview.productionReady!==false)throw new Error("No se puede conservar un paquete de revisión sin integridad acreditada.");
  const r=await fetch(target.url,{method:"PUT",headers:{...target.headers,"content-type":"application/zip","x-package-sha256":preview.packageSha256,"x-file-name":encodeURIComponent(fileName)},body:Buffer.from(bytes),signal:AbortSignal.timeout(20000)});
  if(!r.ok)throw new Error(`No se pudo conservar el ZIP de revisión (HTTP ${r.status}).`);
  const body=await r.json() as {sha256?:string;byteLength?:number};if(body.sha256!==preview.packageSha256||body.byteLength!==bytes.length)throw new Error("El almacén no confirmó el ZIP exacto de la vista previa.");return true;
}
/** Read the exact previewed package only, never regenerate on a download request in ensayo. */
export async function getReviewPackage(caseId:string,snapshot:string,selection:string,expectedSha:string,env:NodeJS.ProcessEnv=process.env):Promise<{bytes:Uint8Array;fileName:string}|null>{
  const target=route(caseId,snapshot,selection,env);if(!target)return null;
  if(!SHA.test(expectedSha))throw new Error("Falta la huella exacta del ZIP. Rehaga la vista previa.");
  const r=await fetch(target.url,{headers:target.headers,signal:AbortSignal.timeout(20000)});if(r.status===404)return null;if(!r.ok)throw new Error(`No se pudo recuperar el ZIP de revisión (HTTP ${r.status}).`);
  const bytes=new Uint8Array(await r.arrayBuffer()),fileName=decodeURIComponent(r.headers.get("x-file-name")??"");
  if(!bytes.length||bytes.length>MAX||!validFileName(fileName)||hash(bytes)!==expectedSha||r.headers.get("x-content-sha256")!==expectedSha)throw new Error("La copia recuperada no coincide con la huella de la vista previa. Rehaga la vista previa.");return{bytes,fileName};
}
