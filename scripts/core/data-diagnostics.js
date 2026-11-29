import { MODULE_ID } from '../shared/constants.js';
import { NN_DIAGNOSTIC_SETTINGS } from '../settings/settings.js';

function ReadDiagnosticList(listValue) {
  if (Array.isArray(listValue) === true) return listValue;
  return [];
}

export function IsDataDiagnosticsEnabled() {
  try { return game.settings.get(MODULE_ID, NN_DIAGNOSTIC_SETTINGS.Key) === true; }
  catch { return false; }
}

// Reference checks run after merging all files, since recipes commonly use
// catalogs and recipes defined in another file of the same package.
export function InspectDataReferences(sourceData, packageData, loadedPackages) {
  const missingReferences = new Set();
  const recipeIds = new Set((packageData.recipes ?? []).map(recipeData => recipeData.id));
  const collectionIds = new Set((packageData.collections ?? []).map(collectionData => collectionData.key));
  function InspectPattern(patternData, optionalBlock = false) {
    if (Array.isArray(patternData) === true) {
      for (const patternBlock of patternData) InspectPattern(patternBlock, optionalBlock);
      return;
    }
    if (patternData === null || typeof patternData !== 'object') return;
    const isOptional = optionalBlock === true || patternData.optional === true || patternData.ext?.optional === true ||
      typeof patternData.ext?.optionalWith === 'string';
    const selectedData = patternData.select ?? patternData.generate;
    if (selectedData !== undefined && isOptional === false) {
      if (selectedData.from === 'catalog' && typeof selectedData.key === 'string') {
        const keyParts = selectedData.key.split(':');
        let targetCatalogs = packageData.catalogs ?? {};
        let catalogCode = keyParts[0];
        if (keyParts.length === 2) {
          targetCatalogs = loadedPackages.get(keyParts[0])?.data.catalogs ?? {};
          catalogCode = keyParts[1];
        }
        if (Object.hasOwn(targetCatalogs, catalogCode) === false) missingReferences.add(selectedData.key);
      }
      if (['generator', 'recipe'].includes(selectedData.from) === true && recipeIds.has(selectedData.key) === false) missingReferences.add(selectedData.key);
      if (typeof selectedData.collection === 'string' && collectionIds.has(selectedData.collection) === false) missingReferences.add(selectedData.collection);
    }
    if (patternData.pp?.ref !== undefined) InspectPattern(patternData.pp.ref, isOptional);
    if (patternData.pattern !== undefined) InspectPattern(patternData.pattern, isOptional);
    if (patternData.oneOf !== undefined) {
      for (const choiceData of ReadDiagnosticList(patternData.oneOf)) {
        if (typeof choiceData.ref === 'string' && recipeIds.has(choiceData.ref) === false) missingReferences.add(choiceData.ref);
        InspectPattern(choiceData, isOptional);
      }
    }
  }
  for (const recipeData of ReadDiagnosticList(sourceData.recipes)) InspectPattern(recipeData);
  for (const collectionData of ReadDiagnosticList(sourceData.collections)) {
    const queryData = collectionData.query ?? {};
    if (typeof queryData.category === 'string' && Object.hasOwn(packageData.catalogs ?? {}, queryData.category) === false) missingReferences.add(queryData.category);
    for (const recipeId of ReadDiagnosticList(queryData.recipes)) {
      if (recipeIds.has(recipeId) === false) missingReferences.add(recipeId);
    }
  }
  return [...missingReferences];
}

/* Show one safely escaped notification per distinct file issue during a load.
 * reportedIssues is owned by the DataManager, so reloads can report again.
 */
export function ReportDataIssue(filePath, issueDetail, reportedIssues) {
  if (IsDataDiagnosticsEnabled() === false) return;
  const issueCode = filePath + '\n' + issueDetail;
  if (reportedIssues.has(issueCode) === true) return;
  reportedIssues.add(issueCode);
  const messageText = game.i18n.localize('nominaDialects.diagnostics.message');
  // const messageText = game.i18n.localize('Name data file {path}: {detail}');
  const combinedMessage = messageText.replace('{path}', filePath).replace('{detail}', issueDetail);
  const escapedMessage = combinedMessage.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
  globalThis.ui?.notifications?.error(escapedMessage);
}
