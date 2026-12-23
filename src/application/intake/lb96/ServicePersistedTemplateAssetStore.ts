import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { readOdtZip } from "../lb23/OdtPackageCodec";
import { computeOdtStyleFingerprint } from "../lb23/UniversalOdtProductionRenderer";
import { JDA_SUPPLY_ASA_2026 } from "../../../domain/documentModel/JdaSupplyAsaOctober2026Model";
import { HttpPersistedTemplateAssetStore, LB103_SUPPLY_CURRENT_RUNTIME_ASSETS, type PersistedTemplateAssetDescriptor } from "../lb94/HttpPersistedTemplateAssetStore";
import type { UniversalEditableTemplateBinaryStore } from "../lb23/UniversalOdtProductionRenderer";
import { JdaOfficialPcapRemoteFallbackStore } from "../lb102/JdaOfficialPcapRemoteFallbackStore";
import { SERVICE_GENERAL_TEMPLATE_MANIFEST } from "./ServiceGeneralTemplateManifest";

export const JDA_SUPPLY_ASA_EU_FUNDS_PCAP_TEMPLATE_ID = "JDA-PCAP-SUPPLY-ASA-EU_FUNDS-2025-12-17" as const;
export const JDA_SUPPLY_ASA_EU_FUNDS_PCAP_SOURCE_URL = "https://www.juntadeandalucia.es/sites/default/files/inline-files/2026/02/2025_12_17_pcap_suministro_abierto_simplificado_abreviado_ffee.odt" as const;

export const LB96_SERVICE_GENERAL_RUNTIME_ASSETS: readonly PersistedTemplateAssetDescriptor[] = SERVICE_GENERAL_TEMPLATE_MANIFEST.map(item => ({
  kind: item.kind === "MEMORY" ? "MEMORIA" : item.kind === "PCAP" ? "PCAP" : "PPT",
  templateId: item.templateId,
  sourceId: item.templateId,
  sha256: item.expectedSha256,
  styleFingerprint: item.expectedStyleFingerprint,
  provenanceRole: "CONTRATA_IA_DERIVED_GENERAL_TEMPLATE",
})) as readonly PersistedTemplateAssetDescriptor[];

/**
 * LB96 reutiliza el almacén HTTP ya endurecido en LB94, pero con un manifiesto
 * Service independiente de tres piezas. No mezcla inventarios Supply/Service ni
 * admite activos que no estén expresamente registrados y verificados en LB96.
 */
export function createHttpPersistedServiceTemplateAssetStore(
  endpoint: string,
  token: string,
): HttpPersistedTemplateAssetStore {
  return new HttpPersistedTemplateAssetStore(endpoint, token, LB96_SERVICE_GENERAL_RUNTIME_ASSETS);
}

export function createHttpPersistedServiceTemplateAssetStoreFromEnv(): HttpPersistedTemplateAssetStore | null {
  const endpoint = process.env.CONTRATA_IA_PERSISTENCE_URL?.trim();
  const token = process.env.CONTRATA_IA_PERSISTENCE_TOKEN?.trim();
  if (!endpoint || !token) return null;
  return createHttpPersistedServiceTemplateAssetStore(endpoint, token);
}

/** Modo aislado de ensayo: las plantillas están en un almacén exclusivamente de lectura;
 * no comparte el token de producción; los expedientes disponen de su propio puerto aislado. */
export function supplyReviewTemplateIsolationEnabled(environment:NodeJS.ProcessEnv=process.env):boolean {
  return environment.CONTRATA_IA_SUPPLY_REVIEW_TEMPLATES === "1";
}

/** Inventario universal explícito: conserva identidades separadas, pero permite al servidor despachar por familia. */
export function createHttpPersistedUniversalTemplateAssetStoreFromEnv(environment:NodeJS.ProcessEnv=process.env): UniversalEditableTemplateBinaryStore | null {
  const isolated = supplyReviewTemplateIsolationEnabled(environment);
  const endpoint = (isolated ? environment.CONTRATA_IA_SUPPLY_REVIEW_TEMPLATES_URL : environment.CONTRATA_IA_PERSISTENCE_URL)?.trim();
  const token = (isolated ? environment.CONTRATA_IA_SUPPLY_REVIEW_TEMPLATES_TOKEN : environment.CONTRATA_IA_PERSISTENCE_TOKEN)?.trim();
  if (isolated && (environment.CONTRATA_IA_PERSISTENCE_URL || environment.CONTRATA_IA_PERSISTENCE_TOKEN)) {
    throw new Error("El entorno aislado no admite credenciales de persistencia general.");
  }
  if (!endpoint || !token) return null;
  if (isolated && (environment.CONTRATA_IA_AUTH_REQUIRED !== "1" || environment.CONTRATA_IA_SERVICE_ASA_DRAFT !== "1" || !/^[a-f0-9]{64}$/.test(token))) {
    throw new Error("La revisión aislada exige autenticación y credenciales exclusivas de ensayo.");
  }
  const assets = isolated ? LB103_SUPPLY_CURRENT_RUNTIME_ASSETS : [
    ...LB103_SUPPLY_CURRENT_RUNTIME_ASSETS,
    ...LB96_SERVICE_GENERAL_RUNTIME_ASSETS,
  ];
  const persisted = new HttpPersistedTemplateAssetStore(endpoint, token, assets);
  const fallback = Object.values(JDA_SUPPLY_ASA_2026).reduce<UniversalEditableTemplateBinaryStore>((store, model) => {
    const official=assets.find(asset=>asset.templateId===model.templateId);
    if(!official)throw new Error("Falta en el inventario el PCAP oficial Junta de octubre de 2026.");
    return new JdaOfficialPcapRemoteFallbackStore(store,official,model.url,"el PCAP oficial Junta de suministro abreviado de octubre de 2026");
  }, persisted);
  if (!isolated) return fallback;
  // Only public official models are bundled; private derived assets remain on the read-only server.
  // The exact SHA and style gate are applied before the template is used.
  return {async get(templateId:string) {
    const official=assets.find(asset=>asset.templateId===templateId&&asset.provenanceRole==="OFFICIAL_MODEL");
    if (official) {
      const file=path.resolve("knowledge", "runtime-templates", `${official.templateId}.odt`);
      if(fs.existsSync(file)){
        const bytes=fs.readFileSync(file);
        if(createHash("sha256").update(bytes).digest("hex")!==official.sha256 || computeOdtStyleFingerprint(readOdtZip(bytes))!==official.styleFingerprint) throw new Error("El PCAP oficial incluido no coincide con el manifiesto acreditado. Generación bloqueada.");
        return {templateId:official.templateId,sourceId:official.sourceId,bytes};
      }
    }
    return fallback.get(templateId);
  }};
}
