import type { Lane, Pr, Session, StageKind } from "../model.js";
import type { Progress } from "./flow.js";
export type Tone = "neutral" | "attention" | "ready" | "danger" | "live" | "queue" | "ship" | "muted";
export type StatusKind = "live" | "deploying" | "building" | "merged" | "queued" | "checks" | "failed" | "ejected" | "green" | "threads" | "draft" | "working" | "open" | "closed";
export interface Status {
    kind: StatusKind;
    /** Where the PR is, said once. */
    text: string;
    /** The one number that matters for this state: how long, which place, which lane. */
    fact: string | null;
    /** What happens next, drawn where the rail ends. */
    next: string | null;
    /** The row's right column in the pipeline view, where the section already names the state: never a repeat of next. */
    brief: string | null;
    tone: Tone;
}
export interface ForecastSegment {
    kind: StageKind;
    start: number;
    end: number;
    overdue: boolean;
}
export interface Forecast {
    segments: ForecastSegment[];
    /** When the PR is expected live in production, if the path there is all machines. */
    landsAt: number | null;
    overdueBy: number;
    /** Jobs already past their typical time; worth naming, but not on their own a slow run. */
    overrunning: string[];
}
export interface StackInfo {
    /** Bottom PR of the stack; every member shares it, so it keys the stack's colour. */
    root: number;
    /** Stack 1, Stack 2…: tells two stacks apart in words as well as colour. */
    index: number;
    hue: number;
    depth: number;
    size: number;
}
export interface Row {
    pr: Pr;
    sessions: Session[];
    lead: Session | undefined;
    status: Status;
    forecast: Forecast;
    stack: StackInfo | null;
    /** Times the merge queue threw this PR out, and the failed CI runs it has had. */
    ejections: number;
    failedRuns: number;
    /** Groups done, running and left in the run this PR is waiting on right now. */
    progress: Progress | null;
    /** The queue entry directly ahead of this one, which has to merge first. */
    queueAhead: number | null;
}
export type SectionKey = "shipping" | "queue" | "ready" | "checks" | "failing" | "review" | "working" | "drafts" | "landed" | "quiet";
export interface Group {
    key: string;
    title: string;
    /** One line under the title: the fact that makes the section worth reading. */
    summary: string | null;
    /** What the section holds, and what its summary counts, for the hover on its header. */
    explain: string | null;
    summaryExplain: string | null;
    tone: Tone;
    icon: StatusKind;
    rows: Row[];
    /** Finished work: one compact line per PR, folded by default. */
    history: boolean;
    session?: Session;
}
export type GroupBy = "stage" | "conversation" | "none";
export type OrderBy = "merge" | "activity" | "created" | "number";
export interface SummaryPr {
    pr: number;
    title: string;
    /** Why it is in this list, in a few words. */
    why: string;
}
export interface Summary {
    needYou: {
        ready: number;
        failing: number;
        review: number;
        prs: SummaryPr[];
    };
    next: Array<{
        pr: number;
        at: number;
        title: string;
        stage: string;
    }>;
    landed: number;
    landedPrs: SummaryPr[];
    lastDeploy: number | null;
}
export interface Deploy {
    at: number;
    start: number;
    url: string;
    /** The master commit it deployed, which names the images it shipped. */
    sha: string;
    /** The deploy jobs: web on Cloudflare, backend on the Swarm host. */
    jobs: Lane[];
    prs: Array<{
        number: number;
        title: string;
    }>;
}
//# sourceMappingURL=derive-types.d.ts.map