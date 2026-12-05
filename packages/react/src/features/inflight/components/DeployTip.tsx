import type { ReactNode } from "react";
import type { Deploy } from "../lib/derive.js";
import { useSnapshot } from "../lib/context.js";
import { OUTCOME_LABEL } from "../lib/stage.js";
import { formatClock, formatDuration, ms } from "../lib/time.js";
import { hasText } from "../lib/values.js";
import { BuiltImages } from "./ImageList.js";
import { Tip } from "./Tip.js";

/** Which half of production a deploy job puts live. */
const DEPLOY_TARGET: Array<[RegExp, string]> = [
  [/^deploy-web/, "Web app on Cloudflare"],
  [/trigger-deploy/, "Backend on the Swarm host"],
];

export function DeployTip({ deploy }: { deploy: Deploy }) {
  const snap = useSnapshot();
  const builds = snap.registry.builds[deploy.sha] ?? [];
  const targets = deploy.jobs.flatMap((j): Array<[string, ReactNode]> => {
    const target = DEPLOY_TARGET.find(([re]) => re.test(j.name))?.[1];
    return hasText(target) && hasText(j.end)
      ? [[target, `${OUTCOME_LABEL[j.outcome]} in ${formatDuration(ms(j.end) - ms(j.start))}`]]
      : [];
  });
  return (
    <Tip
      wide
      mark={{ kind: "deploy" }}
      title="Deployed to production"
      tone="var(--ship)"
      state={formatClock(deploy.at)}
      facts={[
        ["Deploy took", formatDuration(deploy.at - deploy.start)],
        ["Commit", deploy.sha.slice(0, 7)],
        ...targets,
      ]}
      sections={[
        {
          title: builds.length ? "Images it built" : "Images",
          body: builds.length ? (
            <BuiltImages builds={builds} registry={snap.registry} />
          ) : (
            <div className="tip-dim">
              No backend image was rebuilt for this commit; production kept the ones it was running.
            </div>
          ),
        },
      ]}
      listTitle={`${deploy.prs.length} ${deploy.prs.length === 1 ? "PR" : "PRs"} in this deploy`}
      list={deploy.prs.map((p) => (
        <div key={p.number} className="tip-pr">
          <span className="num tip-dim">#{p.number}</span>
          <span>{p.title}</span>
        </div>
      ))}
      hint="Click to open the deploy run on GitHub"
    />
  );
}
