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
original-file inventory. The disposition also records the outstanding S114
event-patch/debounce gap and the current polling behavior; replay does not
establish webhook or latency parity or waive the plan's remaining requirements.
