import { defineContract } from "@get-modular/assembly";
export const GitHubHost = defineContract()({
    id: "pr-monitor/github/host",
    revision: 1,
});
export const PullRequests = defineContract()({
    id: "pr-monitor/github/reader",
    revision: 1,
});
//# sourceMappingURL=github-pull-requests.contracts.js.map