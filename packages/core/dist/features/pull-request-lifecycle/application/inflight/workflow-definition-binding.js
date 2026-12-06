/** A PR head is not its merge-ref workflow revision. Keep the provider's exact execution binding. */
export function boundWorkflowDefinition(run) {
    const definition = run.definition;
    if (!definition) {
        return undefined;
    }
    const binding = definition.runBinding;
    if (!binding) {
        return run.event !== "pull_request" && definition.commitSha === run.headSha
            ? definition
            : undefined;
    }
    return binding.runId === run.id &&
        binding.runNodeId === run.nodeId &&
        binding.workflowId === run.workflowId &&
        binding.attempt === run.attempt &&
        binding.repositoryId === run.repositoryId &&
        binding.headSha === run.headSha &&
        binding.event === run.event &&
        definition.path === run.definitionPath?.split("@")[0]
        ? definition
        : undefined;
}
//# sourceMappingURL=workflow-definition-binding.js.map