import type { Pr } from "./upstream/src/model.js";
import { type projectStageHistory } from "./stage-history-projection.js";
export declare function applyHistory(prs: Pr[], stage: ReturnType<typeof projectStageHistory>, at: string): {
    etaFactor: {
        checks: number;
        queue: number;
    };
    etaBand: {
        checks: number;
        queue: number;
    };
};
//# sourceMappingURL=calibration-projection.d.ts.map