# SPEC-074 — Narrative assistant exports

## Purpose and privacy

The narrator export is an explicit, local-in-memory snapshot for manual use with an external assistant. BloodKeeper does not call an AI provider. Markdown and JSON are private, labeled as secret-bearing, and are generated only when the active narrator identity matches the chronicle narrator. Downloaded files are outside BloodKeeper's permission controls.

The existing shared Markdown export is unchanged. The private export adds session planning, narrator scene workspaces, structured world moves/clocks, the narrator's own private relationship map, knowledge classification on clue/document cards, and allowlisted mechanical capabilities for linked NPCs. It does not include image bytes, image URLs, maps, private notes written by other users, or player-character mechanical sheets. NPC mechanics are private even when individual dossier fields are marked player-visible.

## Markdown

Uses stable headings and human-readable local references, with persistent database identifiers for moves/sessions/scenes where needed. It separates recorded session outcomes from planned preparation and notes that a scene marked pending is not evidence of occurrence. Limits remain 2 MiB output and bounded source reads; any failed authorized source aborts generation rather than producing a partial file.

## JSON v1.1

Root keys: `schema` (`bloodkeeper.ai-narrative-context`), `schemaVersion` (`1.1.0`), `privacy` (`narrator_private`), `generatedAt`, `chronicle`, `semantics`, `sessions`, `stories`, `resources`, `narratorNpcs`, `narratorNotes`, `worldMoves`, `privateRelationships`, and `sharedContext`. Each `narratorNpcs[]` item contains a stable resource `id`, `name`, allowlisted `identity`, `capabilities`, and `narrative`. Capability maps preserve 0–5 ratings and include discipline ratings and powers. No raw image data or unvalidated metadata is copied. The importer accepts both this version and `1.0.0` exports.

IDs are persistent database IDs. References use explicit ID fields; local Markdown references are not used in JSON. Planning and workflow states remain distinct from actual session summaries and confirmed outcomes. This version is a read-only export contract, not an import endpoint.

## Selection and future import

This implementation exports the full authorized narrative context; selectable scopes remain deferred. NPC mechanics are included in the private narrator export because they inform capabilities and likely dice pools; player-character mechanical sheets remain excluded. Future import must use proposal-only staging with schema validation, duplicate/conflict reporting, field-level preview, explicit narrator approval, non-destructive operations by default, and an audit record. No API key, external integration, or write-back is introduced here.
