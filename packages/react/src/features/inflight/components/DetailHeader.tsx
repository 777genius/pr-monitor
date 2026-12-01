import { Button } from "@heroui/react";
import {
  ArrowUpRight01Icon,
  Cancel01Icon,
  Github01Icon,
} from "@theexperiencecompany/gaia-icons/solid-rounded";
import { useOpenUrl } from "../lib/context.js";
import type { Row } from "../lib/derive.js";
import { hasText } from "../lib/values.js";
import type { Pr } from "../model.js";
import { PrStateIcon, StatusIcon } from "./icons.js";
import { PrLink, Truncate } from "./Text.js";

function StatusCallout({ status }: { status: Row["status"] }) {
  return (
    <div className={`callout tone-${status.tone}`}>
      <StatusIcon kind={status.kind} />
      <span className="callout-text">
        <span className="callout-main">
          {/* When the fact already starts with the state, it is the line. */}
          {status.fact?.toLowerCase().startsWith(status.text.toLowerCase()) === true ? (
            status.fact.charAt(0).toUpperCase() + status.fact.slice(1)
          ) : (
            <>
              {status.text}
              {hasText(status.fact) && <span className="callout-fact"> · {status.fact}</span>}
            </>
          )}
        </span>
        {hasText(status.next) && status.fact?.includes(status.next) !== true && (
          <span className="callout-next">Next: {status.next}</span>
        )}
      </span>
    </div>
  );
}

function DetailLinks({ pr }: { pr: Pr }) {
  const openUrl = useOpenUrl();
  return (
    <div className="panel-links">
      <a
        href={pr.url}
        target="_blank"
        rel="noreferrer"
        onClick={(event) => {
          event.preventDefault();
          openUrl(pr.url);
        }}
      >
        <Github01Icon size={15} /> GitHub <ArrowUpRight01Icon size={12} />
      </a>
      <span className="diffstat num">
        <span className="tone-live">+{pr.additions}</span>{" "}
        <span className="tone-danger">-{pr.deletions}</span> · {pr.changedFiles} files
      </span>
    </div>
  );
}

export function DetailHeader({ row, onClose }: { row: Row; onClose: () => void }) {
  const { pr, status } = row;
  return (
    <header className="panel-head">
      <div className="panel-meta">
        <PrStateIcon pr={pr} />
        <PrLink n={pr.number} className="panel-number" />
        <Truncate text={pr.branch} className="panel-branch" />
        <Button size="sm" variant="ghost" isIconOnly aria-label="Close" onPress={onClose}>
          <Cancel01Icon size={16} />
        </Button>
      </div>
      <h2>{pr.title}</h2>
      <StatusCallout status={status} />
      <DetailLinks pr={pr} />
    </header>
  );
}
