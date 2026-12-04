export declare const githubDeclaration: import("@get-modular/assembly").Declared<{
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
}>;
//# sourceMappingURL=github-pull-requests.declaration.d.ts.map