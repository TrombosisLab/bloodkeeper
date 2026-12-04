import type {
  CharacterAdvantageDefinition,
} from '../types/character-advantage-definition.types.ts'

import type {
  CharacterAdvantageSelectionDraft,
} from '../types/character-advantages-draft.types.ts'

import {
  getActiveCharacterAdvantageDefinitions,
} from './advantage-catalog-rules.ts'

export function getStandaloneCharacterAdvantageDefinitions(
  definitions: readonly CharacterAdvantageDefinition[],
  category?: CharacterAdvantageDefinition['category'],
): CharacterAdvantageDefinition[] {
  return getActiveCharacterAdvantageDefinitions(
    definitions,
    category,
  ).filter((definition) =>
    definition.instanceDetailsKind !== 'loresheet' &&
    definition.requiresParentSelection !== true &&
    (
      !definition.allowedParentDefinitionKeys?.length ||
      definition.allowsOptionalParentSelection === true
    ),
  )
}

export function getRequiredChildAdvantageDefinitions(
  definitions: readonly CharacterAdvantageDefinition[],
  parentDefinitionKey: string,
): CharacterAdvantageDefinition[] {
  return getActiveCharacterAdvantageDefinitions(definitions).filter(
    (definition) =>
      definition.requiresParentSelection === true &&
      definition.allowedParentDefinitionKeys?.includes(parentDefinitionKey),
  )
}

export function getAdvantageRatingsForParent(
  definition: CharacterAdvantageDefinition,
  parent: CharacterAdvantageSelectionDraft,
): readonly number[] {
  return definition.parentRatingConstraints?.find(
    (constraint) => constraint.parentRating === parent.rating,
  )?.allowedRatings ?? definition.allowedRatings
}

export function isAdvantageParentSelectionEligible(
  definition: CharacterAdvantageDefinition,
  parent: CharacterAdvantageSelectionDraft,
): boolean {
  return Boolean(
    definition.allowedParentDefinitionKeys?.includes(parent.definitionKey) &&
    (
      definition.minimumParentRating === undefined ||
      parent.rating >= definition.minimumParentRating
    ) &&
    getAdvantageRatingsForParent(definition, parent).length > 0,
  )
}

export function getOptionalAdvantageParentSelections(
  definition: CharacterAdvantageDefinition,
  selections: readonly CharacterAdvantageSelectionDraft[],
  definitions: readonly CharacterAdvantageDefinition[],
): CharacterAdvantageSelectionDraft[] {
  if (
    definition.allowsOptionalParentSelection !== true ||
    definition.requiresParentSelection === true
  ) {
    return []
  }

  return selections.filter((selection) => {
    const parentDefinition = definitions.find(
      (candidate) => candidate.key === selection.definitionKey,
    )

    return Boolean(
      parentDefinition &&
      parentDefinition.active !== false &&
      isAdvantageParentSelectionEligible(definition, selection),
    )
  })
}
