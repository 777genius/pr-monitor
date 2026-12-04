import type { Pr, Span } from "../model.js";
import type { Forecast, Status } from "./derive-types.js";
export interface StatusContext {
    forecast: Forecast;
    now: number;
    parent: Pr | undefined;
    ahead: number | null;
}
export interface StatusFacts extends StatusContext {
    live: Span | undefined;
    eta: string | null;
    agentOn: boolean;
}
export type StatusValue = Omit<Status, "brief">;
//# sourceMappingURL=status-context.d.ts.map