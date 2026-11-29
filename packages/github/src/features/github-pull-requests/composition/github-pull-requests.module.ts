import { implement } from "@get-modular/assembly";
import { createGitHubReader } from "../adapters/reader.js";
import type { GitHubCapabilities } from "./github-pull-requests.contracts.js";
import { githubDeclaration } from "./github-pull-requests.declaration.js";

export const githubModule = implement<GitHubCapabilities>()(
  githubDeclaration,
  async (dependencies) => {
    const reader = createGitHubReader(dependencies.host);
    return { instance: reader, capabilities: { "pr-monitor/github/reader": reader } };
  },
);
