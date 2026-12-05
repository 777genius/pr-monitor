# Pinned Inflight source replay

The imported Inflight revision is recorded in both package source manifests. The original Git blob IDs remain provenance; adapted source hashes and the full adaptation patch are recorded separately in `source-lock.json` and `adaptations.patch`.

The replay tool reconstructs the imported Core and React source, styles, assets and asset builder in a new empty directory. It reads the exact pinned upstream Git objects, verifies their blob IDs, applies the reviewed patch with Git's index/context checks and verifies every resulting SHA-256. It never overwrites the working checkout. Its inventory includes extracted helper files, so an unrecorded addition or removal fails verification.

## Verify a source cohort

Run from this repository root, with an independently fetched upstream checkout containing the manifest's commit:

```sh
node tools/inflight-source.ts --verify ../inflight-original
node --test tools/inflight-source.test.ts
```

Without the checkout argument, `--verify` checks the local inventory, manifest mappings, target hashes and patch integrity. With the checkout argument it also reconstructs the source from the original Git blobs. CI performs both checks before publishing a qualified package cohort.

For two inspectable reconstructions, use two fresh output directories:

```sh
node tools/inflight-source.ts --sync ../inflight-original /tmp/inflight-replay-a
node tools/inflight-source.ts --sync ../inflight-original /tmp/inflight-replay-b
```

Each output is checked against the same receipt. Existing nonempty output directories are rejected.

## Record reviewed adaptations

After editing and verifying the integration against the pinned original, regenerate the receipt and patch:

```sh
node tools/inflight-source.ts --record ../inflight-original
```

Review the resulting patch and source manifest changes with the source edits. This command records the current adaptation; it does not migrate algorithms, accept a new upstream revision or establish visual parity. For a new revision, update the explicit source pin and blob mapping only after examining its changes and resolving integration conflicts. A source/blob mismatch or an unapplied patch conflict must remain a failure.

The fixture tests cover repeat recording, two reconstructions, modified adapted bytes, modified patch bytes, a changed upstream blob, an actual patch conflict and restoration of a previous receipt into a separate output. They establish source reproducibility and failure behavior. Native visual comparison, package qualification, consumer adoption and packaged rollback are separate evidence in the Desktop E2E workflow.

To inspect a previous source cohort, use that producer commit's receipt, patch and upstream pin in a separate checkout and run the same verification. For a deployed consumer rollback, restore all three packages from one previously qualified artifact manifest, refresh the consumer lock and run the native checks; never mix packages from different source commits.

## Complete original-file disposition

The [complete source disposition](source-disposition.md) accounts for every one
of the 102 tracked files in the pinned original tree, including the standalone
collectors, local/session infrastructure, deployment tools and demo/build files.
It records original Git blobs and assigns each file exactly one of the five
§15.2 dispositions, with concrete package/host replacement references or the
explicit development-only use.
The 144-file replay inventory is the adapted target closure, not that complete
original-file inventory. On 2026-12-02 the owner accepted the existing Desktop
polling path for this delivery. The disposition records that decision and the
unimplemented native event-patch/debounce/SSE path as future work. Replay does
not establish webhook or latency parity; the remaining functional, native,
visual and packaged acceptance requirements are unchanged.

## Review and adopt a later upstream revision

The update path is explicit and reviewed; `--sync` reconstructs the accepted pin
and does not automatically upgrade it. Keep the previous producer cohort and
its exact source receipt available throughout an update.

1. Fetch the candidate commit into a separate original checkout and compare its
   complete tracked tree with the accepted pin. Review new/deleted paths,
   dependencies, assets and behavior, including files excluded from the current
   package. Do not execute upstream maintenance or deployment scripts.
2. Update the explicit source pin and original blob mappings only for the reviewed
   candidate. Rebase the existing adaptations against those original bytes and
   resolve conflicts in the source; do not weaken hash or conflict checks.
3. Record the reviewed adaptations, verify with the candidate checkout and replay
   into two new empty directories. Both results must match the new receipt.
   Run the existing repeatability, tamper, conflict and rollback regressions.
4. Qualify and publish all three packages from one producer commit. Adopt that
   exact artifact manifest and its three archive hashes in Desktop, regenerate
   its normal lock, and run the installed, native, original-pair and packaged
   acceptance gates. Review any intentional UI changes before normal PR merge.
5. If qualification fails, retain the previous pin/cohort. Rollback restores the
   complete qualified cohort and lock; never combine old and new package bytes.

The latest reviewed comparison on 2026-12-02 is
[`55f9859` → `7ae8a6a`](https://github.com/theexperiencecompany/inflight/compare/55f9859add5a5e968b5af95940d7ab7524abef64...7ae8a6a32e8afa643016fd66988decf9820e6a0b):
four commits and seven files, limited to icon assets, HTML icon links and icon
generation tooling. The UI source, pure functions, collectors, deploy files,
fonts, brand assets and demo snapshot are unchanged. The accepted pin remains
`55f9859add5a5e968b5af95940d7ab7524abef64`; this review is not an executed
upgrade to `7ae8a6a` or evidence of automatic conflict-free future upgrades.
