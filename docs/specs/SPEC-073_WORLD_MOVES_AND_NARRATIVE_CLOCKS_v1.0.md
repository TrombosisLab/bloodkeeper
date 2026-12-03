# SPEC-073 — World moves and narrative clocks

## Purpose

Extend the narrator-only Chronicle Backdrop rather than create another campaign-planning store. A backdrop note can optionally become a structured move between sessions. Existing notes and stored backdrops remain valid and unchanged when the optional object is absent.

## Fields

`BackdropNote.worldMove` is optional and narrator-private. Its `actor` reuses a validated existing resource reference; the note keeps the stable database IDs and visual references already used by the backdrop.

| Internal field | UI label | Type / allowed values | Bound |
|---|---|---|---|
| `actor` | Actor | `library` or `resource` reference, or `null` | Existing owner/chronicle validation |
| `objective` | Objetivo | text | 2,000 chars |
| `motivation` | Motivación | text | 2,000 chars |
| `plannedAction` | Acción prevista | text | 2,000 chars |
| `activationCondition` | Condición de activación | text | 2,000 chars |
| `trigger` | Plazo o desencadenante | text | 2,000 chars |
| `potentialConsequences` | Consecuencias potenciales | text | 2,000 chars |
| `status` | Estado | `proposed`, `planned`, `realized`, `cancelled` | required when object exists |
| `clock` | Reloj narrativo | `{label,current,total}` or `null` | 120-char label; integers 0–12; current ≤ total |

No clock movement is automatic. Status is a workflow assertion by the narrator, not an event-generation mechanism. The current backdrop remains the editable source of truth; an additive `chronicle_world_move_transitions` table now records creation, removal, status, clock, and detail changes in the same transaction as the optimistic backdrop save. Entries capture the before/after move, actor, note UUID, and resulting backdrop revision. Narrators can read the latest 100 transitions, optionally filtered by note. History is private and does not synthesize session events. Backend authorization remains active-narrator-only and actor IDs are checked against narrator-owned library or chronicle resources.

## Compatibility and limits

Old backdrop notes without `worldMove` parse and round-trip without gaining fabricated fields. Existing 80 kB backdrop size limit applies to the complete state. The UI is folded and all fields are optional.

## Verification

See `apps/api/tests/chronicle-world-move-contract.test.mjs`, `apps/api/tests/chronicle-world-move-history.test.mjs`, and `apps/web/tests/chronicle-ai-narrative-export.test.mjs`. These tests do not replace an API build or an isolated database integration test.
