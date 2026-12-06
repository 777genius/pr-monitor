export declare const githubGroup: import("@get-modular/assembly").ModuleGroup<import("@get-modular/assembly").ModuleEntry<import("./github-pull-requests.contracts.js").GitHubCapabilities, {
    readonly moduleId: "pr-monitor/github/reader";
    readonly implementationId: "pr-monitor/github/reader/default";
    readonly owner: {
        readonly authority: "pr-monitor";
        readonly path: readonly ["github"];
    };
    readonly provides: readonly [import("@get-modular/assembly").ProvidedEntry<"pr-monitor/github/reader", 1>];
    readonly slots: readonly [import("@get-modular/assembly").SlotEntry<"pr-monitor/github/host", 1, "host", {
        kind: "required";
    }>];
} & {
    readonly kind: "get-modular.module-declaration";
    readonly schemaVersion: 1;
}, import("@pr-monitor/core").PullRequestReaderWithBoard>, "pr-monitor/github/host" | "pr-monitor/github/reader">;
//# sourceMappingURL=github-pull-requests.group.d.ts.map