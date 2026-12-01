import type { RepositoryKey } from "@pr-monitor/core";
export declare function isRepositoryKey(value: unknown): value is RepositoryKey;
/** Accept canonical GitHub HTTPS and Git SSH remotes; credentials and other hosts are rejected. */
export declare function parseGitHubRemote(remote: string): RepositoryKey | null;
//# sourceMappingURL=remote.d.ts.map