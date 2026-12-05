import type { Snapshot } from "../model.js";
export declare const GITHUB_POLL_MS = 30000;
export interface StreamHealth {
    connected: boolean;
    lastHeardAt: number | null;
}
export interface Freshness {
    stale: boolean;
    problems: string[];
    sources: Array<[string, string]>;
}
export declare function freshness(snap: Pick<Snapshot, "sources">, stream: StreamHealth | null, wall: number, loadError: string | null): Freshness;
//# sourceMappingURL=freshness.d.ts.map