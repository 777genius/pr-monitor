import type { Pr } from "../model.js";
import type { StatusFacts, StatusValue } from "./status-context.js";
export declare function queueStatus(pr: Pr, context: StatusFacts): StatusValue;
export declare function ciStatus(pr: Pr, context: StatusFacts): StatusValue | null;
//# sourceMappingURL=status-ci.d.ts.map