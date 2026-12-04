import { implement } from "@get-modular/assembly";
import { createGitHubReader } from "../adapters/reader.js";
import { githubDeclaration } from "./github-pull-requests.declaration.js";
export const githubModule = implement()(githubDeclaration, async (dependencies) => {
    const reader = createGitHubReader(dependencies.host);
    return { instance: reader, capabilities: { "pr-monitor/github/reader": reader } };
});
//# sourceMappingURL=github-pull-requests.module.js.map