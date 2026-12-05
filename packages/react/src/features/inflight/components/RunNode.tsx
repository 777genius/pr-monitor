import { hasNonZeroNumber, hasText } from "../lib/values.js";
import {
  AlertCircleIcon,
  CheckmarkCircle02Icon,
  Clock01Icon,
  Loading03Icon,
  MinusSignCircleIcon,
} from "@theexperiencecompany/gaia-icons/solid-rounded";
import { memo } from "react";
import type { FlowNode, NodeStatus } from "../lib/flow.js";
import { useOpenUrl } from "../lib/context.js";
import { formatDuration } from "../lib/time.js";
import { Hint, Truncate } from "./Text.js";
import { NodeTip } from "./Tips.js";
import { NODE_W, NODE_H, nodeDuration } from "./run-geometry.js";

function NodeIcon({ status }: { status: NodeStatus }) {
  if (status === "success") {
    return <CheckmarkCircle02Icon size={15} className="tone-live" />;
  }
  if (status === "failure") {
    return <AlertCircleIcon size={15} className="tone-danger" />;
  }
  if (status === "running") {
    return <Loading03Icon size={15} className="spin tone-queue" />;
  }
  if (status === "queued") {
    return <Clock01Icon size={15} className="tone-muted" />;
  }
  return <MinusSignCircleIcon size={15} className="tone-muted" />;
}

function nodeSubtitle(n: FlowNode, usual: number | null, upstreamFailed: string[]): string {
  // A job that failed only because a job it waits on failed says so, instead of naming itself.
  const ownFailures = n.failed.flatMap((j) => {
    const name = j.name.replace(`${n.label} / `, "").replace(`${n.label} `, "");
    return name !== n.label ? [name] : [];
  });
  const failedNames = ownFailures.length ? ownFailures : upstreamFailed;
  return n.status === "pending"
    ? "not started"
    : n.failed.length
      ? ownFailures.length || !upstreamFailed.length
        ? failedNames.length
          ? `failed: ${failedNames.join(", ")}`
          : "failed here"
        : `failed because ${upstreamFailed.join(", ")} failed`
      : n.jobs.length > 1
        ? `${n.jobs.length} jobs`
        : hasNonZeroNumber(usual)
          ? `usually ${formatDuration(usual)}`
          : "";
}

function nodePresentation(n: FlowNode, now: number, upstreamFailed: string[]) {
  const took = nodeDuration(n, now);
  const usual = n.usual !== null ? n.usual * 1000 : null;
  const scaleMax = Math.max(took ?? 0, usual ?? 0, 1);
  const slow = took !== null && usual !== null && took > usual * 1.25 && usual > 30_000;
  const sub = nodeSubtitle(n, usual, upstreamFailed);
  return { took, usual, scaleMax, slow, sub };
}

function NodeBody({ n, info }: { n: FlowNode; info: ReturnType<typeof nodePresentation> }) {
  const { took, usual, scaleMax, slow, sub } = info;
  return (
    <>
      <div className="node-top">
        <NodeIcon status={n.status} />
        <Truncate text={n.label} className="node-name" />
        {took !== null && (
          <span className={`node-time num${slow ? " tone-attention" : ""}`}>
            {formatDuration(took)}
          </span>
        )}
      </div>
      <div className="node-sub">
        <Truncate text={sub} className={n.failed.length ? "tone-danger" : ""} />
        {took !== null && slow && hasNonZeroNumber(usual) && (
          <span className="num tone-attention">{(took / usual).toFixed(1)}×</span>
        )}
      </div>
      {took !== null && (
        <span className="node-bar">
          <span className="node-fill" style={{ width: `${(took / scaleMax) * 100}%` }} />
          {hasNonZeroNumber(usual) && (
            <span className="node-usual" style={{ left: `${(usual / scaleMax) * 100}%` }} />
          )}
        </span>
      )}
    </>
  );
}

interface NodeProps {
  n: FlowNode;
  now: number;
  x: number;
  y: number;
  upstreamFailed: string[];
  dim: boolean;
  onFocus: (id: string | null) => void;
}

export const RunNode = memo(function Node({
  n,
  now,
  x,
  y,
  upstreamFailed,
  dim,
  onFocus,
}: NodeProps) {
  const openUrl = useOpenUrl();
  const info = nodePresentation(n, now, upstreamFailed);
  return (
    <Hint
      content={<NodeTip node={n} upstreamFailed={upstreamFailed} now={now} />}
      className={`node s-${n.status}${n.critical ? " critical" : ""}${dim ? " dim" : ""}${n.jobs.length ? "" : " inert"}`}
      style={{ left: x, top: y, width: NODE_W, height: NODE_H }}
      aria-label={n.label}
      onPointerEnter={() => {
        onFocus(n.id);
      }}
      onPointerLeave={() => {
        onFocus(null);
      }}
      onClick={() => {
        const job = n.failed[0] ?? n.jobs[0];
        if (hasText(job?.url)) {
          openUrl(job.url);
        }
      }}
    >
      <NodeBody n={n} info={info} />
    </Hint>
  );
});
