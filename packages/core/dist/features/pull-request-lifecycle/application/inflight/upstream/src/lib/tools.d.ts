import type { LocalBranch, Session, Tool } from "../model.js";
export declare const TOOL_NAME: Record<Tool, string>;
/** The one session that best answers "who is on this": a live one, else the latest. */
export declare function leadSession(sessions: Session[], branch: string): Session | undefined;
/** A session counts as on a PR right now only while it is running on that PR's branch. */
export declare const workingOn: (s: Session, branch: string) => boolean;
/** Someone is on the branch right now: a session running on it, or a command an agent started still running in its worktree. */
export declare const agentOnBranch: (sessions: Session[], branch: string, local: LocalBranch | null) => boolean;
//# sourceMappingURL=tools.d.ts.map