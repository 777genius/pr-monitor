import type { ReactNode } from "react";
import type { KeyMark } from "../lib/key.js";
import { hasText } from "../lib/values.js";
import { KeyRow } from "./Key.js";

interface TipProps {
  mark?: KeyMark | undefined;
  title: ReactNode;
  /** One plain sentence on what this means, before any numbers. */
  lead?: ReactNode;
  state?: string | undefined;
  tone?: string | undefined;
  facts?: Array<[string, ReactNode]> | undefined;
  list?: ReactNode[] | undefined;
  listTitle?: string | undefined;
  /** Further titled blocks after the list, for a tip that has more than one kind of thing to list. */
  sections?: Array<{ title: string; body: ReactNode }> | undefined;
  hint?: string | undefined;
  /** A tip that is mostly a table (images, jobs, PR lists) gets more room; prose wraps at the normal width. */
  wide?: boolean;
}

/** Every tooltip has the same skeleton: a title with its state, label/value facts, one list, and what a click does. */
export function Tip({
  title,
  state,
  tone,
  lead,
  facts,
  list,
  listTitle,
  sections,
  hint,
  mark,
  wide = false,
}: TipProps) {
  return (
    <div className={`tip${wide ? " tip-wide" : ""}`}>
      {mark && <KeyRow mark={mark} />}
      <div className="tip-head">
        <span className="tip-title" style={hasText(tone) ? { color: tone } : undefined}>
          {title}
        </span>
        {hasText(state) && <span className="tip-state">{state}</span>}
      </div>
      {Boolean(lead) && <p className="tip-lead">{lead}</p>}
      {facts && facts.length > 0 && (
        <dl className="tip-facts">
          {facts.map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd className="num">{v}</dd>
            </div>
          ))}
        </dl>
      )}
      {list && list.length > 0 && (
        <div className="tip-section">
          {hasText(listTitle) && <div className="tip-section-title">{listTitle}</div>}
          <div className="tip-list">{list}</div>
        </div>
      )}
      {sections?.map((s) => (
        <div key={s.title} className="tip-section">
          <div className="tip-section-title">{s.title}</div>
          {s.body}
        </div>
      ))}
      {hasText(hint) && <div className="tip-hint">{hint}</div>}
    </div>
  );
}

export function TextTip({ text }: { text: string }) {
  return <div className="tip tip-text">{text}</div>;
}
