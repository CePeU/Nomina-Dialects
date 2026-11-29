import { validateLanguage, validateSpecies } from '../utils/api-input-validator.js';
import { createValidationError, ErrorType } from '../utils/error-helper.js';
import { FilterFolkPackage } from '../core/folk-manager.js';

/* Discover folks for a validated language/species pair. Return the existing
 * {Code, Name} shape so the capitalized API alias remains compatible.
 */
export async function GetApiFolks(generatorData, languageCode, speciesCode, localeCode = game.i18n.lang) {
  const languageResult = validateLanguage(languageCode);
  if (languageResult.isValid === false) throw createValidationError(ErrorType.API_INVALID_LANGUAGE, { value: languageCode, language: languageCode, error: languageResult.error });
  const speciesChoices = await generatorData.getAvailableSpecies(languageResult.normalized);
  if (speciesChoices.length === 0) throw createValidationError(ErrorType.API_INVALID_LANGUAGE, { value: languageCode, language: languageCode });
  const speciesResult = validateSpecies(speciesCode, speciesChoices.map(choiceData => choiceData.code));
  if (speciesResult.isValid === false) throw createValidationError(ErrorType.API_INVALID_SPECIES, {
    species: speciesCode, available: speciesChoices.map(choiceData => choiceData.code).join(', '), error: speciesResult.error
  });
  return generatorData.GetAvailableFolks(languageResult.normalized, speciesResult.normalized, localeCode);
}

/* Null and an empty string retain the historical unfiltered behavior. Validate
 * requested folks against actual loaded content, never against display names.
 */
export async function ResolveApiFolk(generatorData, languageCode, speciesCode, folkCode = null) {
  if (folkCode === null || folkCode === undefined || folkCode === '') return null;
  const folkChoices = await generatorData.GetAvailableFolks(languageCode, speciesCode);
  if (typeof folkCode === 'string') {
    const normalizedCode = folkCode.trim().toLowerCase();
    if (normalizedCode.length === 0) return null;
    const selectedChoice = folkChoices.find(choiceData => choiceData.Code.toLowerCase() === normalizedCode);
    if (selectedChoice !== undefined) return selectedChoice.Code;
  }
  throw createValidationError(ErrorType.API_INVALID_FOLK, {
    folk: String(folkCode), language: languageCode, species: speciesCode, available: folkChoices.map(choiceData => choiceData.Code).join(', ')
  });
}

export function GetFolkCollections(dataManager, packageCode, folkCode = null) {
  const collections = dataManager.getCollections(packageCode);
  if (folkCode === null) return collections;
  const packageView = FilterFolkPackage(dataManager.getPackage(packageCode)?.data, folkCode);
  return collections.filter(collectionData => {
    const queryData = collectionData.query ?? {};
    if (Array.isArray(queryData.recipes) === true) {
      return queryData.recipes.some(recipeId => packageView?.recipes?.some(recipeData => recipeData.id === recipeId &&
        (recipeData.folk === undefined || recipeData.folk === folkCode)) === true);
    }
    const catalogItems = packageView?.catalogs?.[queryData.category]?.items ?? [];
    return catalogItems.some(catalogItem => (queryData.tags ?? []).every(tagCode => catalogItem.tags?.includes(tagCode) === true));
  });
}
