import { type CapabilitiesOf } from "@get-modular/assembly";
import type { PullRequestReaderWithBoard } from "@pr-monitor/core";
import type { GitHubReaderOptions } from "../index.js";
export declare const GitHubHost: import("@get-modular/assembly").Contract<"pr-monitor/github/host", GitHubReaderOptions, 1>;
export declare const PullRequests: import("@get-modular/assembly").Contract<"pr-monitor/github/reader", PullRequestReaderWithBoard, 1>;
export type GitHubContracts = typeof GitHubHost | typeof PullRequests;
export interface GitHubCapabilities extends CapabilitiesOf<GitHubContracts> {
}
//# sourceMappingURL=github-pull-requests.contracts.d.ts.map