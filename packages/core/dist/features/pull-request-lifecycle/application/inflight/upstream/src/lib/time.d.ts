export declare const MINUTE = 60000;
export declare const HOUR: number;
export declare const ms: (iso: string) => number;
export declare const formatClock: (t: number) => string;
export declare const formatDay: (t: number) => string;
/** "45s", "14m", "1h 05m": durations read at a glance, never with decimals. */
export declare function formatDuration(msValue: number): string;
export interface Scale {
    start: number;
    end: number;
    pxPerMin: number;
    x: (t: number) => number;
    width: number;
}
export declare function makeScale(start: number, end: number, pxPerMin: number): Scale;
/** Tick spacing that keeps labels at least ~64px apart at this zoom. */
export declare function tickStep(pxPerMin: number): number;
/** "in 4m", "in 1h 05m": how far away an estimate is, which a glance needs more than the clock time. */
export declare function formatIn(at: number, now: number): string;
/** Every estimate on the board reads the same way: how long from now, then the clock time. */
export declare const formatEta: (at: number, now: number) => string;
//# sourceMappingURL=time.d.ts.map