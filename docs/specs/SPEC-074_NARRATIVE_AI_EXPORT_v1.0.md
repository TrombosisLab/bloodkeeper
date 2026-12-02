# SPEC-074 — Narrative assistant exports

## Purpose and privacy

The narrator export is an explicit, local-in-memory snapshot for manual use with an external assistant. BloodKeeper does not call an AI provider. Markdown and JSON are private, labeled as secret-bearing, and are generated only when the active narrator identity matches the chronicle narrator. Downloaded files are outside BloodKeeper's permission controls.

The existing shared Markdown export is unchanged. The narrator export dialog also offers a shareable Markdown file generated exclusively from the existing shared export DTO, shared stories, and chronicle-visible notes. This path does not receive private narrator stories, resource dossiers, maps, private relationships, or narrator-authored notes. The file is still outside BloodKeeper's permissions after download and must be reviewed before sharing.

The private export adds session planning, narrator scene workspaces, structured world moves/clocks, the narrator's own private relationship map, knowledge classification on clue/document cards, and allowlisted mechanical capabilities for linked NPCs. It excludes image bytes, image URLs, maps, and private notes written by other users. NPC mechanics are private even when individual dossier fields are marked player-visible. Since JSON v1.2, the narrator may explicitly opt in to a bounded projection of active player-character mechanics; this option is off by default, loads only after selection, never enters the shareable export, and excludes owner IDs, raw sheets, revision metadata, and advantage details.

## Markdown

Uses stable headings and human-readable local references, with persistent database identifiers for moves/sessions/scenes where needed. It separates recorded session outcomes from planned preparation and notes that a scene marked pending is not evidence of occurrence. Limits remain 2 MiB output and bounded source reads; any failed authorized source aborts generation rather than producing a partial file.

## JSON v1.2 (additive)

The root retains the v1.1 contract and may additionally contain `playerCharacters[]` only after explicit selection. `selection.playerMechanicsIncluded` is always boolean; `selection.playerCharacterCount` appears only when included. Each character projection contains `id`, `name`, `nature`, allowlisted `identity`, `attributes`, `skills`, `skillSpecialties`, `blood`, `damage`, `disciplines`, `bloodSorceryRituals`, `oblivionCeremonies`, `thinBloodAlchemy`, `thinBloodTraits`, `advantages`, and `humanity`. Advantage `details`, owner identifiers, revision/timestamp metadata, and creation-state data are excluded. The importer accepts source exports `1.0.0`, `1.1.0`, and `1.2.0`.

IDs are persistent database IDs. References use explicit ID fields; local Markdown references are not used in JSON. Planning and workflow states remain distinct from actual session summaries and confirmed outcomes. This version is a read-only export contract, not an import endpoint.

## Selection and future import

The private export dialog can include all or selected stories and sessions, include/exclude related resource dossiers, include/exclude NPC mechanics, and separately opt in to active player-character mechanics. The player-character request is lazy, narrator-authorized by the server, bounded, and fails closed rather than returning a partial set. Story/session/resource/NPC filters affect private Markdown/JSON and the shareable Markdown; the player-character mechanics toggle affects only private Markdown/JSON. The visual ZIP package is independent. The shareable export uses only its shared-data projection and cannot receive player mechanics. NPC mechanics default to included; player-character mechanics default to excluded. Knowledge cards may carry structured `knownBy[]` references to linked characters or NPCs, with separate `knows`, `suspects`, `misled`, or `unaware` states; legacy free-text `whoKnows` remains supported.

The proposal importer uses staging, validation, duplicate/conflict reporting, field-level preview, and explicit narrator approval. Selected batches are recorded server-side for the narrator, including sanitized proposal data and per-item outcome codes. A downloadable recovery file can invert eligible applied updates with complete prior values and a fresh post-write revision or server timestamp; it is a new proposal, never an automatic rollback. Creations and additive operations require manual recovery. No API key, external integration, or direct AI write-back is introduced here.
