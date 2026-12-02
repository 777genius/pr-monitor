import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useSnapshot } from "../lib/context.js";
import { OUTCOME_LABEL } from "../lib/stage.js";
import { formatClock, formatDuration, ms } from "../lib/time.js";
import { hasText } from "../lib/values.js";
import { BuiltImages } from "./ImageList.js";
import { Tip } from "./Tip.js";
/** Which half of production a deploy job puts live. */
const DEPLOY_TARGET = [
    [/^deploy-web/, "Web app on Cloudflare"],
    [/trigger-deploy/, "Backend on the Swarm host"],
];
export function DeployTip({ deploy }) {
    const snap = useSnapshot();
    const builds = snap.registry.builds[deploy.sha] ?? [];
    const targets = deploy.jobs.flatMap((j) => {
        const target = DEPLOY_TARGET.find(([re]) => re.test(j.name))?.[1];
        return hasText(target) && hasText(j.end)
            ? [[target, `${OUTCOME_LABEL[j.outcome]} in ${formatDuration(ms(j.end) - ms(j.start))}`]]
            : [];
    });
    return (_jsx(Tip, { wide: true, mark: { kind: "deploy" }, title: "Deployed to production", tone: "var(--ship)", state: formatClock(deploy.at), facts: [
            ["Deploy took", formatDuration(deploy.at - deploy.start)],
            ["Commit", deploy.sha.slice(0, 7)],
            ...targets,
        ], sections: [
            {
                title: builds.length ? "Images it built" : "Images",
                body: builds.length ? (_jsx(BuiltImages, { builds: builds, registry: snap.registry })) : (_jsx("div", { className: "tip-dim", children: "No backend image was rebuilt for this commit; production kept the ones it was running." })),
            },
        ], listTitle: `${deploy.prs.length} ${deploy.prs.length === 1 ? "PR" : "PRs"} in this deploy`, list: deploy.prs.map((p) => (_jsxs("div", { className: "tip-pr", children: [_jsxs("span", { className: "num tip-dim", children: ["#", p.number] }), _jsx("span", { children: p.title })] }, p.number))), hint: "Click to open the deploy run on GitHub" }));
}
//# sourceMappingURL=DeployTip.js.map