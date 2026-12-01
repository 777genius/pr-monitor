import type { Pr, Session, StageKind } from "../model.js";
import type { SectionKey, Status } from "./derive.js";

/** What a section holds and why it is on the board, for the hover on its header. */
export const SECTION_MEANING: Record<SectionKey, string> = {
  shipping: "Merged into master. Master builds the merge commit, then deploys it to production.",
  queue:
    "In GitHub's merge queue: each entry is tested on top of master and the entries ahead, then merged in order.",
  ready: "Checks passed and nothing blocks them, but nobody has added them to the merge queue yet.",
  checks: "CI is running on the latest push.",
  failing:
    "A current CI run or merge-queue run failed. The agent indicator distinguishes known activity from missing evidence.",
  review: "Unresolved review threads hold these back.",
  working:
    'No CI to show, but an agent is on the branch right now. A PR with CI running sits with its CI; its agent chip says "working" there.',
  drafts: "Drafts: GitHub will not queue them until they are marked ready.",
  landed: "Merged pull requests, newest first. Production status is shown separately.",
  quiet: "Open pull requests without a confirmed active stage.",
};

/** What a section's one-line summary is counting. */
export const SUMMARY_MEANING: Partial<Record<SectionKey, string>> = {
  shipping: "When the last PR in this section should be live in production.",
  queue: "When the last PR in the queue should be live, merging in queue order.",
  ready: "The PR that has waited longest since its checks passed.",
  checks: "When the soonest of these runs should finish.",
  failing:
    "How many failing PRs are confirmed unattended; missing agent observations are not counted.",
  review: "Unresolved review threads across these PRs.",
  landed: "When the most recent deploy finished.",
};

/** Whose move it is: the thing a glance at a stuck PR needs most. */
const WAITING_ON: Partial<Record<Status["kind"], string>> = {
  deploying: "the deploy job",
  building: "master's build",
  queued: "the merge queue",
  checks: "CI",
  green: "someone to add it to the merge queue",
  threads: "review replies",
  draft: "someone to mark it ready",
  working: "the agent",
  open: "nobody is on it",
};

/** One plain sentence on what the PR's state means and what happens next. */
const STATUS_MEANING: Record<Status["kind"], (status: Status, pr: Pr) => string> = {
  live: (_status: Status, pr: Pr): string => {
    return pr.productionEvidence
      ? "The selected health source reported this exact commit as healthy. The deployment time is unknown."
      : "Live in production.";
  },
  deploying: (): string => {
    return "Merged and built; the deploy job is putting it live now.";
  },
  building: (status: Status, pr: Pr): string => {
    if (pr.evidenceCoverage && pr.evidenceCoverage.production !== "complete") {
      return "A verified default-branch CI run is active. Deployment has not been established.";
    }
    return status.text === "Merged"
      ? "Merged, but master's build for the merge commit has not started yet."
      : "Merged. Master is building the merge commit; the deploy follows.";
  },
  merged: (_status: Status, pr: Pr): string => {
    return pr.evidenceCoverage && pr.evidenceCoverage.production !== "complete"
      ? "Merged; production evidence is incomplete."
      : "Merged, but no deploy ran: nothing in it ships to production.";
  },
  queued: (_status: Status, pr: Pr): string => {
    if (pr.queue?.state === "QUEUED") {
      return "In the merge queue, not building yet: GitHub builds a few entries at a time, so it waits for a slot.";
    }
    if (pr.queue?.state === "MERGEABLE") {
      return "Its merge-queue build passed. It merges as soon as the entries ahead of it merge.";
    }
    return "Building in the merge queue: tested on top of master and every entry ahead of it.";
  },
  checks: (): string => {
    return "CI is running on the latest push.";
  },
  failed: (status: Status): string => {
    return `CI failed on the latest push (${status.fact}).`;
  },
  ejected: (status: Status): string => {
    return `The merge queue threw it out: ${status.fact} failed when tested on top of master.`;
  },
  green: (status: Status): string => {
    return status.next?.startsWith("lands with") === true
      ? "Checks passed, but it sits on a PR below it in the stack, which has to land first. Queue the stack together."
      : "Checks passed and nothing blocks it. It waits for someone to add it to the merge queue.";
  },
  threads: (): string => {
    return "Unresolved review threads hold it back.";
  },
  draft: (): string => {
    return "A draft. GitHub will not queue it until it is marked ready for review.";
  },
  working: (): string => {
    return "An agent is working on the branch; there is no CI run to show yet.";
  },
  closed: (): string => {
    return "Closed without merging.";
  },
  open: (_status: Status, pr: Pr): string => {
    return pr.evidenceCoverage &&
      (pr.evidenceCoverage.checks !== "complete" || pr.evidenceCoverage.agents !== "complete")
      ? "Open; CI or agent evidence is incomplete."
      : "Open, with no CI and no agent activity lately.";
  },
};

export function statusMeaning(status: Status, pr: Pr): string {
  return STATUS_MEANING[status.kind](status, pr);
}

export function waitingOn(status: Status, agentOn: boolean, pr?: Pr): string | null {
  const incompleteAgents =
    pr?.evidenceCoverage !== undefined && pr.evidenceCoverage.agents !== "complete";
  if (status.kind === "failed" || status.kind === "ejected") {
    return agentOn
      ? "the agent on the branch"
      : incompleteAgents
        ? "a fix; agent activity is unknown"
        : "a fix, and no agent is on it";
  }
  if (status.kind === "open" && incompleteAgents) {
    return null;
  }
  return WAITING_ON[status.kind] ?? null;
}

/** How each running stage reads in a sentence. */
export const STAGE_PHRASE: Record<StageKind, string> = {
  checks: "CI",
  queue: "The merge-queue run",
  verify: "Master's build",
  deploy: "The deploy",
  ready: "The wait",
  local: "The local check",
};

export const prStateLabel = (pr: Pr): string =>
  pr.state === "open"
    ? pr.isDraft
      ? "Draft PR"
      : "Open PR"
    : pr.state === "merged"
      ? "Merged PR"
      : "Closed PR";

/** Why nobody is fixing a failing PR, said so it never contradicts the agent chip beside it. */
export function agentAbsence(lead: Session | undefined, pr: Pr): { short: string; detail: string } {
  if (pr.evidenceCoverage && pr.evidenceCoverage.agents !== "complete") {
    return {
      short: "agent evidence incomplete",
      detail:
        "The available agent sources cannot establish whether an agent is working on this branch.",
    };
  }
  if (!lead) {
    return {
      short: "no agent on it",
      detail:
        "No Conductor, Claude Code or OpenCode session on this device has worked on this branch lately, so nothing here is fixing or watching it.",
    };
  }
  if (lead.state === "running" && lead.branch !== pr.branch) {
    return {
      short: "agent on another branch",
      detail: `"${lead.title}" worked on this branch earlier, but it is working on ${lead.branch ?? "another branch"} now, so nothing is fixing this one.`,
    };
  }
  if (lead.state === "waiting") {
    return {
      short: "agent waiting for you",
      detail: `"${lead.title}" worked on this branch and is waiting for a reply before it does anything else.`,
    };
  }
  return {
    short: "agent idle",
    detail: `"${lead.title}" worked on this branch but has finished its turn, so nothing is fixing it until someone asks.`,
  };
}
