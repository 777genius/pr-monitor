import type { RepositoryBoardDeployment } from "@pr-monitor/core";
import { type ReadContext, type SourceItems } from "./pagination.js";
/** Read only deployment records for the verified merge commit. No environment is assumed to be production. */
export declare function readMergeDeployments(prefix: string, commit: string, mergedAt: string, context: ReadContext): Promise<SourceItems<RepositoryBoardDeployment>>;
//# sourceMappingURL=deployment-evidence.d.ts.map