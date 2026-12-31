import { reviewCasePersistenceConfig } from "../ensayo/ReviewCasePersistenceConfig";
import type { AdaptiveCaseStore, AdaptiveStoredCase } from "../lb7/AdaptiveCaseStore";

export interface AdaptiveCaseRemotePort {
  hydrate(store: AdaptiveCaseStore): Promise<number>;
  persist(value: AdaptiveStoredCase): Promise<void>;
  diagnostics(): Readonly<Record<string, unknown>>;
}

export class HttpAdaptiveCaseMirror implements AdaptiveCaseRemotePort {
  private constructor(
    private readonly endpoint: string,
    private readonly credential: string,
    private readonly paginated = false
  ) {}

  public static fromEnvironment(environment: NodeJS.ProcessEnv = process.env): HttpAdaptiveCaseMirror | undefined {
    const review = reviewCasePersistenceConfig(environment);
    if (review) return new HttpAdaptiveCaseMirror(review.endpoint, review.token, true);
    const endpoint = String(environment.CONTRATA_IA_PERSISTENCE_URL ?? "").trim();
    const credential = String(environment.CONTRATA_IA_PERSISTENCE_TOKEN ?? "").trim();
    if (!endpoint && !credential) return undefined;
    if (!endpoint || !credential) throw new Error("Persistencia externa incompleta.");
    return new HttpAdaptiveCaseMirror(endpoint.replace(/\/$/, ""), credential);
  }

  public diagnostics(): Readonly<Record<string, unknown>> {
    return { configured: true, provider: "http", endpoint: this.endpoint };
  }

  public async hydrate(store: AdaptiveCaseStore): Promise<number> {
    let restored = 0;
    let cursor: string | undefined;
    do {
      const url = cursor ? `${this.endpoint}?after=${encodeURIComponent(cursor)}` : this.endpoint;
      const response = await this.request(url, { method: "GET" });
      const body = await response.json() as { cases?: readonly AdaptiveStoredCase[]; nextCursor?: string };
      if (!Array.isArray(body.cases)) throw new Error("Respuesta de expedientes inválida.");
      for (const value of body.cases) { store.restore(value); restored += 1; }
      if (body.nextCursor && (!this.paginated || typeof body.nextCursor !== "string" || body.nextCursor <= (cursor ?? ""))) throw new Error("Cursor inválido de persistencia externa.");
      cursor = this.paginated ? body.nextCursor : undefined;
    } while (cursor);
    return restored;
  }

  private readonly pending = new Map<string, Promise<void>>();
  public async persist(value: AdaptiveStoredCase): Promise<void> {
    const previous = this.pending.get(value.caseId) ?? Promise.resolve();
    const current = previous.catch(() => undefined).then(() => this.write(value));
    this.pending.set(value.caseId, current);
    try { await current; } finally { if (this.pending.get(value.caseId) === current) this.pending.delete(value.caseId); }
  }
  private async write(value: AdaptiveStoredCase): Promise<void> {
    const response = await this.request(`${this.endpoint}/${encodeURIComponent(value.caseId)}`, {
      method: "PUT",
      headers: { "content-type": "application/json; charset=utf-8" },
      body: JSON.stringify(value)
    });
    await response.arrayBuffer();
  }

  private async request(url: string, init: RequestInit): Promise<Response> {
    const headers = new Headers(init.headers);
    headers.set("x-contrata-ia-persistence-token", this.credential);
    const response = await fetch(url, { ...init, headers, signal: AbortSignal.timeout(12_000) });
    if (!response.ok) throw new Error(`Persistencia externa no disponible (${response.status}).`);
    return response;
  }
}
