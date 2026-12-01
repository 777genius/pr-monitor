import { Layers01Icon } from "@theexperiencecompany/gaia-icons/solid-rounded";
import type { Row } from "../lib/derive.js";
import { formatClock, formatDuration, ms } from "../lib/time.js";
import type { Marker, Pr } from "../model.js";
import { PrLink } from "./Text.js";

function StackFacts({ row }: { row: Row }) {
  const { pr, stack } = row;
  if (!stack) {
    return null;
  }
  return (
    <div className="fact-row">
      <dt>Stack</dt>
      <dd>
        <Layers01Icon size={14} /> {stack.depth + 1} of {stack.size}
        {pr.stackParent !== null && (
          <>
            , on <PrLink n={pr.stackParent} />
          </>
        )}
        {pr.stackChildren.map((c) => (
          <span key={c}>
            , under <PrLink n={c} />
          </span>
        ))}
      </dd>
    </div>
  );
}

function ShippedFacts({ pr }: { pr: Pr }) {
  if (!pr.shippedBy || pr.shippedBy.withPrs.length === 0) {
    return null;
  }
  return (
    <div className="fact-row">
      <dt>Deployed with</dt>
      <dd>
        {pr.shippedBy.withPrs.map((n, i) => (
          <span key={n}>
            {i > 0 && ", "}
            <PrLink n={n} />
          </span>
        ))}
      </dd>
    </div>
  );
}

function LocalFacts({ local }: { local: Marker[] }) {
  if (local.length === 0) {
    return null;
  }
  const commits = local.filter((m) => m.kind === "commit").length;
  const hookTime = local
    .filter((m) => m.kind === "commit")
    .reduce((a, m) => a + (m.durationMs ?? 0), 0);
  return (
    <div className="fact-row">
      <dt>Local</dt>
      <dd>
        {commits} {commits === 1 ? "commit" : "commits"}, {formatDuration(hookTime)} in hooks
        <ul className="local-list">
          {local.map((m) => (
            <li key={`${m.kind}-${m.at}`} className={m.ok ? "" : "tone-danger"}>
              <span>{m.label}</span>
              <span className="num">
                {formatClock(ms(m.at))} · {formatDuration(m.durationMs ?? 0)}
              </span>
            </li>
          ))}
        </ul>
      </dd>
    </div>
  );
}

export function DetailContext({ row }: { row: Row }) {
  const { pr, stack } = row;
  const local = pr.markers.filter((m) => m.kind === "commit" || m.kind === "gate");
  if (!stack && !(pr.shippedBy && pr.shippedBy.withPrs.length > 0) && local.length === 0) {
    return null;
  }
  return (
    <section>
      <h3>Context</h3>
      <dl className="facts">
        <StackFacts row={row} />
        <ShippedFacts pr={pr} />
        <LocalFacts local={local} />
      </dl>
    </section>
  );
}
