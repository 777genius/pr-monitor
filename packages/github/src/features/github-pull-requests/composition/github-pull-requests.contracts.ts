import { defineContract, type CapabilitiesOf } from "@get-modular/assembly";
import type { PullRequestReaderWithBoard } from "@pr-monitor/core";
import type { GitHubReaderOptions } from "../index.js";

export const GitHubHost = defineContract<GitHubReaderOptions>()({
  id: "pr-monitor/github/host",
  revision: 1,
});
export const PullRequests = defineContract<PullRequestReaderWithBoard>()({
  id: "pr-monitor/github/reader",
  revision: 1,
});
export type GitHubContracts = typeof GitHubHost | typeof PullRequests;
export interface GitHubCapabilities extends CapabilitiesOf<GitHubContracts> {}
