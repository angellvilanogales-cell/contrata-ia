// Deploy as contrata-ia-review-cases with verify_jwt=false: independent SHA-256 bearer digest.
// Replace this sentinel only in the deployed copy, never commit the credential or its digest.
const TOKEN_HASH = "__REVIEW_CASES_TOKEN_SHA256__";
const CASES = "contrata_ia_review_cases";
const EVIDENCE = "contrata_ia_review_evidence";
const PACKAGES = "contrata_ia_review_packages";
const CHUNKS = "contrata_ia_review_evidence_chunks";
const CHUNK = 384 * 1024;
const ID = /^EXP-[A-Za-z0-9-]{8,80}$/;
const UUID = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const SHA = /^[a-f0-9]{64}$/;
const json = (data: unknown, status=200) => new Response(JSON.stringify(data), {status, headers:{"content-type":"application/json", "cache-control":"no-store"}});
const hash = async (bytes: Uint8Array) => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))).map(v=>v.toString(16).padStart(2,"0")).join("");
function equal(a:string,b:string) { if(a.length!==b.length)return false;let n=0;for(let i=0;i<a.length;i++)n|=a.charCodeAt(i)^b.charCodeAt(i);return n===0; }
async function db(table:string, query:Record<string,string>, method="GET", body?:unknown, prefer?:string) {
  // Table names are fixed constants, never supplied by requests.
  const url = `${Deno.env.get("SUPABASE_URL")}/rest/v1/${table}?${new URLSearchParams(query)}`;
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if(!key)throw new Error("database unavailable");
  const headers:Record<string,string>={apikey:key,authorization:`Bearer ${key}`,"content-type":"application/json"};
  if(prefer)headers.Prefer=prefer;
  const r=await fetch(url,{method,headers,body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(10000)});
  if(!r.ok)throw new Error(`database HTTP ${r.status}`);
  if(r.status===204 || r.headers.get("content-length")==="0")return [];
  const t=await r.text();return t?JSON.parse(t):[];
}
async function readJson(req:Request,max:number){const s=await req.text();if(new TextEncoder().encode(s).length>max)throw new Error("body too large");return JSON.parse(s);}
function enc(bytes:Uint8Array){let out="";for(let i=0;i<bytes.length;i+=8192)out+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(out);}
function dec(value:string){return Uint8Array.from(atob(value),c=>c.charCodeAt(0));}
async function verifiedBytes(e:{session_id:string;byte_length:number;expected_chunks:number;sha256:string}){
  const bytes=new Uint8Array(e.byte_length);
  for(let offset=0;offset<e.expected_chunks;offset+=4){
    const group=await Promise.all(Array.from({length:Math.min(4,e.expected_chunks-offset)},(_,j)=>db(CHUNKS,{session_id:`eq.${e.session_id}`,chunk_index:`eq.${offset+j}`,select:"content_base64"})));
    for(let j=0;j<group.length;j++){const i=offset+j,cs=group[j];if(cs.length!==1)return null;const chunk=dec(cs[0].content_base64);if(chunk.length!==Math.min(CHUNK,e.byte_length-i*CHUNK))return null;bytes.set(chunk,i*CHUNK);}
  }
  return await hash(bytes)===e.sha256?bytes:null;
}
Deno.serve(async(req:Request)=>{
  const token=req.headers.get("x-contrata-ia-persistence-token")??"";
  if(!SHA.test(TOKEN_HASH)||!SHA.test(token)||!equal(await hash(new TextEncoder().encode(token)),TOKEN_HASH))return json({error:"Unauthorized"},401);
  const url=new URL(req.url), root="/contrata-ia-review-cases";
  const pos=url.pathname.indexOf(root);if(pos<0)return json({error:"Not found"},404);
  const parts=url.pathname.slice(pos+root.length).split("/").filter(Boolean).map(decodeURIComponent);
  try{
    if(parts.length===0&&req.method==="GET"){
      const after=url.searchParams.get("after");if(after&&!ID.test(after))return json({error:"Invalid cursor"},400);
      const rows=await db(CASES,{select:"case_id,payload",order:"case_id.asc",limit:"11",...(after?{case_id:`gt.${after}`}:{})});
      const page=rows.slice(0,10);return json({cases:page.map((r:{payload:unknown})=>r.payload),...(rows.length>10?{nextCursor:page.at(-1).case_id}:{})});
    }
    if(parts.length===1&&ID.test(parts[0])&&req.method==="PUT"){
      const c=await readJson(req,5_000_000);
      if(!c||c.caseId!==parts[0]||typeof c.answers!=="object"||Array.isArray(c.answers)||!c.answers||!c.universalEvidence||typeof c.universalEvidence!=="object"||Array.isArray(c.universalEvidence)||!Number.isFinite(Date.parse(c.createdAt))||!Number.isFinite(Date.parse(c.updatedAt)))return json({error:"Invalid case"},400);
      await db(CASES,{on_conflict:"case_id"},"POST",{case_id:c.caseId,payload:c,saved_at:new Date().toISOString()},"resolution=merge-duplicates,return=minimal");return json({caseId:c.caseId},200);
    }
    if(parts[0]==="package"&&parts.length===5&&ID.test(parts[1])&&/^[a-f0-9]{40}$/.test(parts[2])&&SHA.test(parts[3])&&SHA.test(parts[4])){
      const [_,case_id,commit_sha,snapshot_sha,selection_sha]=parts;
      if(req.method==="PUT"){
        const package_sha=req.headers.get("x-package-sha256")??"",file_name=decodeURIComponent(req.headers.get("x-file-name")??"");
        if(!SHA.test(package_sha)||!/^Contrata-IA_[A-Za-z0-9_-]+\.zip$/.test(file_name)||file_name.length>240)return json({error:"Invalid package metadata"},400);
        const bytes=new Uint8Array(await req.arrayBuffer());if(!bytes.length||bytes.length>4194304||bytes[0]!==80||bytes[1]!==75||await hash(bytes)!==package_sha)return json({error:"Invalid package bytes"},400);
        await db(PACKAGES,{on_conflict:"case_id"},"POST",{case_id,commit_sha,snapshot_sha,selection_sha,package_sha,file_name,content_base64:enc(bytes),byte_length:bytes.length,saved_at:new Date().toISOString()},"resolution=merge-duplicates,return=minimal");
        return json({sha256:package_sha,byteLength:bytes.length});
      }
      if(req.method==="GET"){
        const rows=await db(PACKAGES,{case_id:`eq.${case_id}`,commit_sha:`eq.${commit_sha}`,snapshot_sha:`eq.${snapshot_sha}`,selection_sha:`eq.${selection_sha}`,select:"package_sha,file_name,content_base64,byte_length"});
        const pack=rows[0];if(!pack)return json({error:"Not found"},404);
        const bytes=dec(pack.content_base64);if(bytes.length!==pack.byte_length||await hash(bytes)!==pack.package_sha)return json({error:"Stored ZIP integrity failure"},409);
        return new Response(bytes,{headers:{"content-type":"application/zip","content-length":String(bytes.length),"cache-control":"no-store","x-content-sha256":pack.package_sha,"x-file-name":encodeURIComponent(pack.file_name)}});
      }
    }
    if(parts[0]==="valuation"&&parts.length===3&&ID.test(parts[1])&&UUID.test(parts[2])&&req.method==="GET"){
      const rows=await db(EVIDENCE,{case_id:`eq.${parts[1]}`,template_id:`eq.valuation-evidence:${parts[1]}:${parts[2]}`,finalized:"eq.true",select:"*"});
      const e=rows[0]; if(!e)return json({error:"Not found"},404);
      const bytes=await verifiedBytes(e);if(!bytes)return json({error:"Stored evidence integrity failure"},409);
      return new Response(bytes,{headers:{"content-type":"application/octet-stream","content-length":String(bytes.length),"cache-control":"no-store","x-content-sha256":e.sha256,"x-file-name":encodeURIComponent(e.metadata.provenance.fileName)}});
    }
    if(parts[0]!=="template-ingest")return json({error:"Not found"},404);
    if(parts.length===2&&parts[1]==="start"&&req.method==="POST"){
      const m=await readJson(req,16000);const p=m.provenance??{};const id=p.caseId;
      if(typeof id!=="string"||!ID.test(id)||p.evidenceType!=="ECONOMIC_VALUATION"||p.role!=="VALIDATED_REAL_CASE_SOURCE"||typeof p.fileName!=="string"||p.fileName.length>512||typeof m.mediaType!=="string"||m.mediaType.length>255||m.kind!=="MEMORIA"||m.styleFingerprint!=="sha256:lb108-valuation-evidence"||!SHA.test(m.sha256)||!Number.isInteger(m.byteLength)||m.byteLength<1||m.byteLength>10_000_000||m.expectedChunks!==Math.ceil(m.byteLength/CHUNK)||typeof m.templateId!=="string"||!m.templateId.startsWith(`valuation-evidence:${id}:`)||!UUID.test(m.templateId.split(":").at(-1)??""))return json({error:"Invalid evidence"},400);
      const cases=await db(CASES,{case_id:`eq.${id}`,select:"case_id"});if(cases.length!==1)return json({error:"Case not found"},404);
      const sessionId=crypto.randomUUID();await db(EVIDENCE,{},"POST",{session_id:sessionId,case_id:id,template_id:m.templateId,sha256:m.sha256,byte_length:m.byteLength,expected_chunks:m.expectedChunks,metadata:m},"return=minimal");return json({sessionId},201);
    }
    const sessionId=parts[1];if(!UUID.test(sessionId??""))return json({error:"Not found"},404);
    const rows=await db(EVIDENCE,{session_id:`eq.${sessionId}`,select:"*"});const e=rows[0];if(!e)return json({error:"Session not found"},404);
    if(parts.length===4&&parts[2]==="chunks"&&req.method==="PUT"){
      if(e.finalized)return json({error:"Already finalized"},409);
      const index=Number(parts[3]);if(!/^\d+$/.test(parts[3])||!Number.isInteger(index)||index<0||index>=e.expected_chunks)return json({error:"Invalid chunk"},400);
      const bytes=new Uint8Array(await req.arrayBuffer());if(bytes.length!==Math.min(CHUNK,e.byte_length-index*CHUNK))return json({error:"Invalid length"},400);
      await db(CHUNKS,{on_conflict:"session_id,chunk_index"},"POST",{session_id:sessionId,chunk_index:index,content_base64:enc(bytes)},"resolution=ignore-duplicates,return=minimal");return json({index});
    }
    if(parts.length===3&&parts[2]==="finalize"&&req.method==="POST"){
      const bytes=await verifiedBytes(e);if(!bytes)return json({error:"Incomplete evidence or SHA mismatch"},409);
      if(!e.finalized)await db(EVIDENCE,{session_id:`eq.${sessionId}`},"PATCH",{finalized:true},"return=minimal");return json({sha256:e.sha256,byteLength:e.byte_length});
    }
    if(parts.length===2&&req.method==="DELETE"){
      if(e.finalized)return json({error:"Finalized evidence cannot be removed"},409);
      await db(EVIDENCE,{session_id:`eq.${sessionId}`,finalized:"eq.false"},"DELETE",undefined,"return=minimal");return json({cancelled:true});
    }
    return json({error:"Not found"},404);
  }catch(e){if(e instanceof SyntaxError)return json({error:"Invalid JSON"},400);return json({error:"Review persistence unavailable"},503);}
});
