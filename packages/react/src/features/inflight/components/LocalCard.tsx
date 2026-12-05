import {
  AlertCircleIcon,
  CheckmarkCircle02Icon,
  CloudUploadIcon,
  GitBranchIcon,
  PencilEdit02Icon,
} from "@theexperiencecompany/gaia-icons/solid-rounded";
import type { ReactNode } from "react";
import { formatDuration, ms } from "../lib/time.js";
import type { LocalBranch } from "../model.js";

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

function Fact({
  icon,
  tone,
  children,
  sub,
}: {
  icon: ReactNode;
  tone: string;
  children: ReactNode;
  sub?: ReactNode;
}) {
  return (
    <div className={`local-fact tone-${tone}`}>
      <span className="local-fact-icon">{icon}</span>
      <span className="local-fact-body">
        <span className="local-fact-main">{children}</span>
        {Boolean(sub) && <span className="local-fact-sub">{sub}</span>}
      </span>
    </div>
  );
}

function CommandFacts({ local, now }: { local: LocalBranch; now: number }) {
  return local.agentCommands.slice(0, 5).map((command, index) => (
    <Fact
      key={`${command.startedAt}-${index}`}
      icon={<AlertCircleIcon size={16} />}
      tone="attention"
      sub={`Started ${formatDuration(Math.max(0, now - ms(command.startedAt)))} ago`}
    >
      {command.command} running
    </Fact>
  ));
}

function PushFact({ local }: { local: LocalBranch }) {
  return local.unpushed === null ? (
    <Fact icon={<CloudUploadIcon size={16} />} tone="attention">
      {local.trackingVerified === false ? "Upstream not verified" : "Never pushed"}
    </Fact>
  ) : local.unpushed > 0 ? (
    <Fact
      icon={<CloudUploadIcon size={16} />}
      tone="attention"
      sub="Commits ahead of the verified upstream reference"
    >
      {plural(local.unpushed, "commit")} not pushed
    </Fact>
  ) : (
    <Fact icon={<CheckmarkCircle02Icon size={16} />} tone="muted">
      Everything committed is pushed
    </Fact>
  );
}

function WorktreeFact({ local }: { local: LocalBranch }) {
  return local.uncommitted > 0 ? (
    <Fact
      icon={<PencilEdit02Icon size={16} />}
      tone="attention"
      sub={
        local.submodulesExcluded === true
          ? "Excludes nested submodule contents"
          : "Changes in the worktree that no commit holds yet"
      }
    >
      {plural(local.uncommitted, "file")} changed, not committed
    </Fact>
  ) : (
    <Fact icon={<CheckmarkCircle02Icon size={16} />} tone="muted">
      {local.submodulesExcluded === true
        ? "No changed files observed (submodules excluded)"
        : "Worktree clean"}
    </Fact>
  );
}

function BehindFact({ local }: { local: LocalBranch }) {
  return (
    local.behindMaster !== null &&
    !local.mergeChecked && (
      <Fact
        icon={<GitBranchIcon size={16} />}
        tone={local.behindMaster > 0 ? "attention" : "muted"}
      >
        {local.behindMaster > 0
          ? `${plural(local.behindMaster, "commit")} behind verified default branch`
          : "No commits behind verified default branch"}
      </Fact>
    )
  );
}

function MergeFact({ local }: { local: LocalBranch }) {
  return !local.mergeChecked ? (
    <Fact icon={<GitBranchIcon size={16} />} tone="muted">
      Conflict preview unavailable
    </Fact>
  ) : local.conflicts.length > 0 ? (
    <Fact
      icon={<AlertCircleIcon size={16} />}
      tone="danger"
      sub={
        <span className="conflicts">
          {local.conflicts.map((f) => (
            <span key={f}>{f}</span>
          ))}
        </span>
      }
    >
      Committed-tree conflicts with default branch in {plural(local.conflicts.length, "file")}
    </Fact>
  ) : (
    <Fact
      icon={<GitBranchIcon size={16} />}
      tone="ready"
      sub={
        local.behindMaster === null
          ? "Base distance unknown"
          : local.behindMaster
            ? `${plural(local.behindMaster, "commit")} behind base`
            : "Up to date with base"
      }
    >
      Committed-tree preview: no conflicts
    </Fact>
  );
}
/** The branch on this machine against what CI and master have seen: the things that make a green check stale. */
export function LocalCard({ local, now }: { local: LocalBranch; now: number }) {
  const name = local.worktree.split("/").at(-1) ?? "";
  // Claude Code's isolated subagent worktrees are named agent-<id>; the id means nothing to a person.
  const folder = name.startsWith("agent-") ? "subagent worktree" : name;
  return (
    <div className="card">
      <div className="card-head">
        <span className="card-title">On this device</span>
        <span className="pill tone-muted">{folder}</span>
      </div>
      <div className="local-facts">
        <CommandFacts local={local} now={now} />
        <PushFact local={local} />
        <WorktreeFact local={local} />
        <BehindFact local={local} />
        <MergeFact local={local} />
      </div>
    </div>
  );
}
