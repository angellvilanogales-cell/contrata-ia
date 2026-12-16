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

/** Inventario universal explícito: conserva identidades separadas, pero permite al servidor despachar por familia. */
export function createHttpPersistedUniversalTemplateAssetStoreFromEnv(): UniversalEditableTemplateBinaryStore | null {
  const endpoint = process.env.CONTRATA_IA_PERSISTENCE_URL?.trim();
  const token = process.env.CONTRATA_IA_PERSISTENCE_TOKEN?.trim();
  if (!endpoint || !token) return null;
  const assets = [
    ...LB103_SUPPLY_CURRENT_RUNTIME_ASSETS,
    ...LB96_SERVICE_GENERAL_RUNTIME_ASSETS,
  ];
  const persisted = new HttpPersistedTemplateAssetStore(endpoint, token, assets);
  return Object.values(JDA_SUPPLY_ASA_2026).reduce<UniversalEditableTemplateBinaryStore>((store, model) => {
    const official=assets.find(asset=>asset.templateId===model.templateId);
    if(!official)throw new Error("Falta en el inventario el PCAP oficial Junta de octubre de 2026.");
    return new JdaOfficialPcapRemoteFallbackStore(store,official,model.url,"el PCAP oficial Junta de suministro abreviado de octubre de 2026");
  }, persisted);
}
