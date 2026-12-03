# SPEC-075 — Narrative context on relationship edges

## Scope

Extend the existing per-owner relationship map. Do not add a second relationship graph or merge different owners' perceptions. Direction remains asymmetric: each private map can describe its owner's interpretation of A→B independently from B→A.

## Optional private fields

The selected relationship editor contains a folded “Contexto narrativo privado” section. Its optional edge `narrative` object accepts `origin`, `reason`, `currentState`, `sharedInterests`, `conflictingInterests`, `debtsAndFavors`, `commitments`, `dependencies`, `sharedSecrets`, `pendingConflicts`, `privateNotes` (text up to 2,000 chars each), and `trustLevel` (nullable integer 0–5).

This is stored in the existing JSON relationship map. There is no database migration. Existing edges remain valid; blank metadata is omitted. The API rejects narrative metadata on a shared map, and publishing a person card continues to omit connections and all narrative metadata. Other owners' private maps are never queried for the narrator's export.

## Export

The narrator's own private relation map is explicitly loaded through `/relationships/me`, and its `ownerId` must equal the authenticated narrator before export. Markdown labels it as that narrator's interpretation. JSON uses persistent edge and endpoint IDs. Shared maps in the shared context remain their existing public projections.

## Verification

See `apps/api/tests/chronicle-world-move-contract.test.mjs` and `apps/web/tests/chronicle-ai-narrative-export.test.mjs`. Full API build and endpoint integration tests remain required before deployment.
