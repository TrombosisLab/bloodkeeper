# SPEC-064 — Organization narrative profile

## Purpose

Give Narrators a structured dossier for global organization resources while reusing the existing `LibraryResource` model and chronicle bindings.

## Data and privacy

- The dossier is stored under `LibraryResource.metadata.organizationDossier`; no database migration or new resource model is introduced.
- All fields are optional. The narrator-only narrative section is private by default.
- Public profile fields are also private by default. A field is shared only when its key is explicitly present in `sharedFields`.
- Players can receive only non-empty, allowlisted public fields for an organization resource already visible to them through the chronicle binding.
- Raw resource metadata and narrator-only narrative fields remain unavailable through player notebook previews and context responses.
- Existing metadata keys are preserved when saving.

## Field groups

Public profile: public objective, declared ideology/principles, known leadership, and areas of influence.

Narrator intelligence: true objective, motivations, hidden interests, long-term ambitions, current priorities, internal conflicts, resources/capabilities, ongoing operations, perceived threats, vulnerabilities, next moves, and projected consequences.

## Validation

The API accepts only allowlisted fields, text up to 5,000 characters, and unique shared-field keys from the public allowlist. Invalid shapes are rejected. Player projections are reconstructed from the allowlist rather than forwarding the stored metadata object.

## Compatibility

Existing global resources, chronicle attachment, resource visibility, and unrelated metadata remain unchanged. No migration is required.
