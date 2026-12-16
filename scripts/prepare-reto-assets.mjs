import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

const output = process.argv[2];
if (!output) throw new Error("Uso: node scripts/prepare-reto-assets.mjs DIRECTORIO");
const hash = (bytes) => createHash("sha256").update(bytes).digest("hex");
const junta = "https://www.juntadeandalucia.es/sites/default/files/inline-files/2026/02/";
const filenames = {
  "pcap-self-old.odt": ["2025_12_17_pcap_suministro_abierto_simplificado_abreviado_autofinanciada.odt", "45e1e6b16ec41d77206d3ef385c70f87c9120bb0ccce4e43d9a24d245812cadc"],
  "pcap-eu-old.odt": ["2025_12_17_pcap_suministro_abierto_simplificado_abreviado_ffee.odt", "0b6ec38663e874ef54e2182951cee48cf18a6d5945e0405930b513c4d52969f7"],
};
const candidateHashes = {
  MEMORIA: "66742bee04da4703832bc41d36d107035c4acd47122a35e2ccb75f0896aa01e2",
  PPT: "37fd7c3cb2f5cf010ffe9982c8d19d2b9b88372a53bd1ad5ba5405f1a11d84c5",
};

async function retrieve(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(60000) });
  if (!response.ok) throw new Error("No se pudo leer " + url + ": HTTP " + response.status);
  return response;
}
async function verified(file, bytes, expected) {
  if (hash(bytes) !== expected) throw new Error("El activo cambió respecto al commit ensayado: " + file);
  await writeFile(path.join(output, file), bytes, { mode: 0o600 });
  console.log(file, expected);
}
await mkdir(output, {recursive:true,mode:0o700});
for(const [file,[target,digest]] of Object.entries(filenames)) {
  const response=await retrieve(junta+target);
  await verified(file,Buffer.from(await response.arrayBuffer()),digest);
}
const response = await retrieve("https://contrata-ia.onrender.com/api/lb105/normalized-template-candidates");
const data = await response.json();
for (const [kind, expected] of Object.entries(candidateHashes)) {
  const candidate = data.candidates?.find((item) => item.kind === kind);
  if (!candidate || candidate.sha256 !== expected || typeof candidate.contentBase64 !== "string") {
    throw new Error("Candidato público diferente del modelo acreditado: " + kind);
  }
  await verified(kind + ".odt", Buffer.from(candidate.contentBase64,"base64"), expected);
}
