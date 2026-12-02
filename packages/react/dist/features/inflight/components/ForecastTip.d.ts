import { type Forecast } from "../lib/derive.js";
import type { Pr, Snapshot } from "../model.js";
/** The dashed part: what is running, whether it is slow, what it is waiting on, and when each step should land. */
export declare function ForecastTip({ forecast, pr, snap, now, }: {
    forecast: Forecast;
    pr: Pr;
    snap: Snapshot;
    now: number;
}): import("react").JSX.Element;
//# sourceMappingURL=ForecastTip.d.ts.map