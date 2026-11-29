// Build portable v4 data packages without changing loaded packages or world settings.
import { ReadJsonRules, ApplyJsonRules } from './json-rules.js';
import { RestoreImportedDataset } from './json-source.js';
import { GetSourceExportPath } from './source-paths.js';
const NN_PERSON_CATEGORIES = ['names', 'firstnames', 'surnames', 'titles', 'nicknames'];
const NN_ENTRY_FIELDS = ['Male', 'Female', 'Nonbinary', 'Surnames', 'Entries'];
const NN_RESERVED_CODES = ['constructor', 'prototype', '__proto__'];
const NN_DATA_PREFIX = 'modules/nomina-dialects/';

export class JsonBuilderError extends Error {
  constructor(validationIssues) {
    super('Invalid JSON wizard input');
    this.Issues = validationIssues;
  }
}

/* Read newline-separated entries, trimming blanks and preserving unique text in input order. */
export function ReadEntryLines(entryText = '') {
  return [...new Set(String(entryText).split(/\r?\n/).map(entryLine => entryLine.trim()).filter(entryLine => entryLine.length > 0))];
}

/* Validate metadata and optionally content. includeEntries is false for step 1,
 * true for step 2/export. Returns the normalized Draft and localized error keys.
 */
export function ValidateJsonDraft(draftData, includeEntries = false) {
  const normalizedDraft = {};
  const validationIssues = [];
  for (const fieldName of ['Language', 'Species', 'Folk', 'Category']) {
    const fieldValue = String(draftData[fieldName] ?? '').trim().toLowerCase();
    normalizedDraft[fieldName] = fieldValue;
    let validCode = /^[a-z][a-z0-9_-]{0,47}$/.test(fieldValue);
    if (fieldName === 'Language') validCode = /^[a-z]{2,3}$/.test(fieldValue);
    if (validCode === false || NN_RESERVED_CODES.includes(fieldValue) === true) {
      validationIssues.push({ Field: fieldName, Key: 'invalidCode' });
    }
  }
  for (const fieldName of ['Speciesname', 'Folkname', 'Categoryname']) {
    normalizedDraft[fieldName] = String(draftData[fieldName] ?? '').trim();
    if (normalizedDraft[fieldName].length === 0) validationIssues.push({ Field: fieldName, Key: 'labelRequired' });
  }
  for (const fieldName of NN_ENTRY_FIELDS) normalizedDraft[fieldName] = String(draftData[fieldName] ?? '');
  normalizedDraft.Gender = draftData.Gender ?? 'any';
  normalizedDraft.Rules = String(draftData.Rules ?? '');
  if (includeEntries === true) {
    try { ReadJsonRules(normalizedDraft.Rules); }
    catch { validationIssues.push({ Field: 'Rules', Key: 'invalidRules' }); }
  }
  if (draftData.Source !== undefined) normalizedDraft.Source = draftData.Source;
  if (['any', 'male', 'female', 'nonbinary'].includes(normalizedDraft.Gender) === false) {
    validationIssues.push({ Field: 'Gender', Key: 'invalidGender' });
  }
  if (includeEntries === true) {
    let entryCount = ReadEntryLines(normalizedDraft.Entries).length;
    if (['names', 'firstnames'].includes(normalizedDraft.Category) === true) {
      entryCount = 0;
      for (const fieldName of ['Male', 'Female', 'Nonbinary']) entryCount += ReadEntryLines(normalizedDraft[fieldName]).length;
    }
    let composedCategory = false;
    try { composedCategory = ReadJsonRules(normalizedDraft.Rules)?.catalogs !== undefined; }
    catch {
      // The rule validation above already reports malformed JSON.
    }
    if (entryCount === 0 && composedCategory === false) validationIssues.push({ Field: 'Entries', Key: 'entriesRequired' });
  }
  return { Draft: normalizedDraft, Issues: validationIssues };
}

/* Create one valid package for a normalized draft, including a preview recipe.
 * Person components share the existing "names" catalog and use its established tags.
 */
export function BuildJsonDataset(draftData) {
  const validationResult = ValidateJsonDraft(draftData, true);
  if (validationResult.Issues.length > 0) throw new JsonBuilderError(validationResult.Issues);
  const normalizedDraft = validationResult.Draft;
  let catalogCode = normalizedDraft.Category;
  if (NN_PERSON_CATEGORIES.includes(catalogCode) === true) catalogCode = 'names';
  const catalogItems = [];
  function AppendEntries(entryText, entryTags, genderCode = null) {
    let entryLines = ReadEntryLines(entryText);
    // Imported repeated rows may carry different weights or metadata.
    if (normalizedDraft.Source !== undefined && ['Language', 'Species', 'Folk', 'Category'].every(fieldName =>
      normalizedDraft[fieldName] === normalizedDraft.Source.Draft[fieldName]) === true) {
      entryLines = String(entryText).split(/\r?\n/).map(entryLine => entryLine.trim()).filter(entryLine => entryLine.length > 0);
    }
    for (const entryLine of entryLines) {
      const itemAttributes = { folk: normalizedDraft.Folk };
      if (genderCode !== null) itemAttributes.gender = genderCode;
      catalogItems.push({ t: { [normalizedDraft.Language]: entryLine }, tags: [...entryTags], w: 1, attrs: itemAttributes });
    }
  }
  if (['names', 'firstnames'].includes(normalizedDraft.Category) === true) {
    AppendEntries(normalizedDraft.Male, ['firstnames', 'male'], 'm');
    AppendEntries(normalizedDraft.Female, ['firstnames', 'female'], 'f');
    AppendEntries(normalizedDraft.Nonbinary, ['firstnames', 'nonbinary'], 'nb');
    if (normalizedDraft.Category === 'names') AppendEntries(normalizedDraft.Surnames, ['surnames']);
  } else {
    const entryTags = [normalizedDraft.Category];
    if (['titles', 'nicknames'].includes(normalizedDraft.Category) === true) {
      if (normalizedDraft.Gender === 'any') entryTags.push('male', 'female', 'nonbinary');
      else entryTags.push(normalizedDraft.Gender);
    }
    AppendEntries(normalizedDraft.Entries, entryTags);
  }
  let selectionTags = [normalizedDraft.Category];
  if (['names', 'firstnames'].includes(normalizedDraft.Category) === true) selectionTags = ['firstnames'];
  const recipePattern = [{ select: { from: 'catalog', key: catalogCode, where: { tags: selectionTags } } }];
  if (normalizedDraft.Category === 'names' && ReadEntryLines(normalizedDraft.Surnames).length > 0) {
    recipePattern.push({ literal: ' ' }, { select: { from: 'catalog', key: 'names', where: { tags: ['surnames'] } } });
  }
  const speciesLabels = { en: normalizedDraft.Speciesname, [normalizedDraft.Language]: normalizedDraft.Speciesname };
  const folkLabels = { en: normalizedDraft.Folkname, [normalizedDraft.Language]: normalizedDraft.Folkname };
  const categoryLabels = { en: normalizedDraft.Categoryname, [normalizedDraft.Language]: normalizedDraft.Categoryname };
  const previewRecipe = `wizard_${normalizedDraft.Folk}_${normalizedDraft.Category}`;
  const packageData = {
    format: '4.0.0', fileVersion: '1.0.0',
    package: { code: `${normalizedDraft.Species}-${normalizedDraft.Language}`, languages: [normalizedDraft.Language],
      phoneticLanguage: normalizedDraft.Language, displayName: speciesLabels, folk: normalizedDraft.Folk },
    folks: { [normalizedDraft.Folk]: folkLabels },
    catalogs: { [catalogCode]: { displayName: categoryLabels, items: catalogItems } },
    recipes: [{ id: previewRecipe, displayName: categoryLabels, pattern: recipePattern, post: ['TrimSpaces', 'CollapseSpaces'] }],
    output: { transforms: ['TrimSpaces', 'CollapseSpaces'], uniqueWithinBatch: true }
  };
  const filenameParts = [normalizedDraft.Language, normalizedDraft.Species, normalizedDraft.Folk, normalizedDraft.Category];
  const generatedDataset = { Draft: normalizedDraft, Package: packageData, Recipe: previewRecipe, Preview: packageData.recipes[0],
    Path: `data/${filenameParts.join('.')}.json`, Count: catalogItems.length };
  const restoredDataset = RestoreImportedDataset(generatedDataset, normalizedDraft.Source);
  try { return ApplyJsonRules(restoredDataset, ReadJsonRules(normalizedDraft.Rules)); }
  catch { throw new JsonBuilderError([{ Field: 'Rules', Key: 'invalidRules' }]); }
}

/* Merge all generated datasets into a copy of the module index. Existing file
 * references, translations, locale rules and extension metadata are preserved.
 */
export function BuildJsonExport(draftList, sourceIndex, sourceFolder = '.') {
  if (sourceIndex?.format !== '4.0.0' || Array.isArray(sourceIndex.packages) === false ||
      sourceIndex.species === null || typeof sourceIndex.species !== 'object' || Array.isArray(sourceIndex.species) === true) {
    throw new JsonBuilderError([{ Field: 'Index', Key: 'invalidIndex' }]);
  }
  const mergedIndex = JSON.parse(JSON.stringify(sourceIndex));
  const exportDatasets = draftList.map(draftData => BuildJsonDataset(draftData));
  for (const datasetEntry of exportDatasets) datasetEntry.Path = GetSourceExportPath(datasetEntry.Path, sourceFolder);
  const exportedPaths = new Set();
  for (const datasetEntry of exportDatasets) {
    if (exportedPaths.has(datasetEntry.Path) === true) throw new JsonBuilderError([{ Field: 'Category', Key: 'duplicateDataset' }]);
    exportedPaths.add(datasetEntry.Path);
    const draftData = datasetEntry.Draft;
    // Preserve other translations when adding the requested display name.
    const existingLabels = mergedIndex.species[draftData.Species] ?? {};
    mergedIndex.species[draftData.Species] = { en: draftData.Speciesname, ...existingLabels,
      [draftData.Language]: draftData.Speciesname };
    let indexEntry = mergedIndex.packages.find(packageEntry => packageEntry.species === draftData.Species &&
      packageEntry.category === draftData.Category && (packageEntry.folk ?? 'default') === draftData.Folk);
    if (indexEntry === undefined) {
      indexEntry = { species: draftData.Species, category: draftData.Category, folk: draftData.Folk, files: [] };
      mergedIndex.packages.push(indexEntry);
    }
    const indexedPath = NN_DATA_PREFIX + datasetEntry.Path;
    const originalReference = mergedIndex.packages.flatMap(packageEntry => packageEntry.files).find(fileEntry => fileEntry.path === indexedPath);
    const fileReference = { ...originalReference, path: indexedPath, language: draftData.Language, folk: draftData.Folk, enabled: true };
    // Reclassifying an imported file must not load the same path twice.
    for (const packageEntry of mergedIndex.packages) {
      if (packageEntry !== indexEntry) packageEntry.files = packageEntry.files.filter(fileEntry => fileEntry.path !== fileReference.path);
    }
    const existingFile = indexEntry.files.findIndex(fileEntry => fileEntry.path === fileReference.path);
    if (existingFile === -1) indexEntry.files.push(fileReference);
    else indexEntry.files[existingFile] = { ...indexEntry.files[existingFile], ...fileReference };
  }
  const exportFiles = exportDatasets.map(datasetEntry => ({ Path: datasetEntry.Path, Content: JSON.stringify(datasetEntry.Package, null, 2) + '\n' }));
  exportFiles.push({ Path: GetSourceExportPath('data/index.json', sourceFolder), Content: JSON.stringify(mergedIndex, null, 2) + '\n' });
  return { Files: exportFiles, Datasets: exportDatasets, Index: mergedIndex };
}
