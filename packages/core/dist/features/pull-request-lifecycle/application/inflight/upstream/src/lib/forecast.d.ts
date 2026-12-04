import type { Pr, Snapshot } from "../model.js";
import type { Forecast, Row } from "./derive-types.js";
export declare function forecast(pr: Pr, now: number, snap: Snapshot): Forecast;
export declare function applyQueueOrder(rows: Row[], now: number, snap: Snapshot): void;
//# sourceMappingURL=forecast.d.ts.map