import { declareModule } from "@get-modular/assembly";
import { required } from "@get-modular/core";
import { GitHubHost, PullRequests } from "./github-pull-requests.contracts.js";
export const githubDeclaration = declareModule({
    moduleId: "pr-monitor/github/reader",
    implementationId: "pr-monitor/github/reader/default",
    owner: { authority: "pr-monitor", path: ["github"] },
    provides: [PullRequests.provide()],
    slots: [GitHubHost.slot("host", required())],
});
//# sourceMappingURL=github-pull-requests.declaration.js.map