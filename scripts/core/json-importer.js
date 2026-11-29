import { BuildJsonDataset, BuildJsonExport, ValidateJsonDraft, JsonBuilderError } from './json-builder.js';
import { GetSourceField, ReadSourceText } from './json-source.js';
import { GetItemFolks } from './folk-manager.js';

const NN_IMPORT_PERSON_CATEGORIES = ['names', 'firstnames', 'surnames', 'titles', 'nicknames'];

function RejectImport(issueKey) {
  throw new JsonBuilderError([{ Field: 'Import', Key: issueKey }]);
}

/* Resolve a label from a supported translation object or a plain string. */
function ReadImportLabel(labelData, languageCode, fallbackLabel) {
  if (typeof labelData === 'string' && labelData.trim().length > 0) return labelData;
  return labelData?.[languageCode] ?? labelData?.en ?? Object.values(labelData ?? {})[0] ?? fallbackLabel;
}

/* Convert a single-language, single-folk v4 list or marked composition into an
 * editable draft. Unsupported structures are rejected rather than silently discarded.
 */
export function ImportJsonDataset(packageData, filename, sourceIndex) {
  if (/^[a-z0-9][a-z0-9._-]*\.json$/i.test(filename) === false || filename.toLowerCase() === 'index.json') RejectImport('invalidFilename');
  if (packageData?.format !== '4.0.0' || typeof packageData.package?.code !== 'string' ||
      Array.isArray(packageData.package.languages) === false || packageData.package.languages.length !== 1 ||
      packageData.catalogs === null || typeof packageData.catalogs !== 'object' || Array.isArray(packageData.catalogs) === true) RejectImport('unsupportedImport');
  const catalogCodes = Object.keys(packageData.catalogs);
  const composedCategory = packageData.package.wizardCategory;
  if (catalogCodes.length !== 1 && (typeof composedCategory !== 'string' || catalogCodes.includes(composedCategory) === false)) RejectImport('unsupportedImport');
  let catalogCode = catalogCodes[0];
  if (composedCategory !== undefined) catalogCode = composedCategory;
  const catalogData = packageData.catalogs[catalogCode];
  if (Array.isArray(catalogData?.items) === false || (catalogData.items.length === 0 && composedCategory === undefined)) RejectImport('unsupportedImport');
  const languageCode = packageData.package.languages[0];
  let matchingEntry;
  let matchingFile;
  for (const packageEntry of sourceIndex?.packages ?? []) {
    const indexedFile = packageEntry.files?.find(fileEntry => fileEntry.path?.split('/').at(-1) === filename);
    if (indexedFile !== undefined) { matchingEntry = packageEntry; matchingFile = indexedFile; break; }
  }
  let speciesCode = packageData.package.code.slice(0, -(String(languageCode).length + 1));
  if (packageData.package.code.endsWith('-' + languageCode) === false) RejectImport('unsupportedImport');
  if (matchingEntry !== undefined) speciesCode = matchingEntry.species;
  const declaredFolk = matchingFile?.folk ?? matchingEntry?.folk ?? packageData.package.folk ?? 'default';
  const itemFolks = new Set();
  for (const catalogItem of catalogData.items) {
    if (catalogItem === null || typeof catalogItem !== 'object' || Array.isArray(catalogItem) === true ||
        (catalogItem.tags !== undefined && Array.isArray(catalogItem.tags) === false)) RejectImport('unsupportedImport');
    let folkCodes = [declaredFolk];
    if (catalogItem.attrs?.folk !== undefined || catalogItem.folk !== undefined) folkCodes = GetItemFolks(catalogItem);
    for (const folkCode of folkCodes) itemFolks.add(folkCode);
    if (ReadSourceText(catalogItem, languageCode) === null) RejectImport('unsupportedImport');
  }
  if (itemFolks.size === 0 && composedCategory !== undefined) itemFolks.add(declaredFolk);
  if (itemFolks.size !== 1 || itemFolks.has('*') === true) RejectImport('unsupportedImport');
  const folkCode = [...itemFolks][0];
  let categoryCode = catalogCode;
  if (catalogCode === 'names') {
    const itemTags = new Set(catalogData.items.flatMap(catalogItem => catalogItem.tags ?? []));
    if (itemTags.has('firstnames') === true) {
      categoryCode = 'names';
      if (itemTags.has('surnames') === false) categoryCode = 'firstnames';
    } else {
      categoryCode = ['surnames', 'titles', 'nicknames'].find(componentTag => itemTags.has(componentTag));
      if (categoryCode === undefined) RejectImport('unsupportedImport');
    }
    const filenameCategory = filename.split('.').at(-2);
    if (NN_IMPORT_PERSON_CATEGORIES.includes(filenameCategory) === true) categoryCode = filenameCategory;
    if (NN_IMPORT_PERSON_CATEGORIES.includes(matchingEntry?.category) === true) categoryCode = matchingEntry.category;
  }
  const draftData = {
    Language: languageCode, Species: speciesCode,
    Speciesname: ReadImportLabel(sourceIndex?.species?.[speciesCode] ?? packageData.package.displayName, languageCode, speciesCode),
    Folk: folkCode, Folkname: ReadImportLabel(packageData.folks?.[folkCode], languageCode, folkCode),
    Category: categoryCode, Categoryname: ReadImportLabel(catalogData.displayName, languageCode, categoryCode),
    Male: '', Female: '', Nonbinary: '', Surnames: '', Entries: '', Gender: 'any',
    Rules: JSON.stringify({ catalogs: composedCategory === undefined ? undefined : packageData.catalogs, recipes: packageData.recipes, langRules: packageData.langRules, output: packageData.output }, null, 2)
  };
  const fieldRows = { Male: [], Female: [], Nonbinary: [], Surnames: [], Entries: [] };
  for (const catalogItem of catalogData.items) {
    const fieldCode = GetSourceField(catalogItem, categoryCode);
    if (['names', 'firstnames'].includes(categoryCode) === true && catalogItem.tags?.includes('firstnames') === true && fieldCode === null) RejectImport('unsupportedImport');
    if (fieldCode === null) continue;
    if (['Male', 'Female', 'Nonbinary'].includes(fieldCode) === true &&
        ['male', 'female', 'nonbinary'].filter(genderCode => catalogItem.tags.includes(genderCode)).length !== 1) RejectImport('unsupportedImport');
    const itemText = ReadSourceText(catalogItem, languageCode);
    if (itemText.length === 0 || itemText.trim() !== itemText || /[\r\n]/.test(itemText) === true) RejectImport('unsupportedImport');
    fieldRows[fieldCode].push(itemText);
  }
  for (const [fieldCode, entryRows] of Object.entries(fieldRows)) draftData[fieldCode] = entryRows.join('\n');
  if (['titles', 'nicknames'].includes(categoryCode) === true) {
    const genderCodes = new Set(catalogData.items.flatMap(catalogItem => (catalogItem.tags ?? []).filter(tagCode => ['male','female','nonbinary'].includes(tagCode))));
    if (genderCodes.size === 1) draftData.Gender = [...genderCodes][0];
  }
  const validationResult = ValidateJsonDraft(draftData, true);
  if (validationResult.Issues.length > 0) throw new JsonBuilderError(validationResult.Issues);
  const normalizedDraft = validationResult.Draft;
  normalizedDraft.Source = { Package: JSON.parse(JSON.stringify(packageData)), Draft: { ...normalizedDraft },
    Path: 'data/' + filename, Catalog: catalogCode };
  BuildJsonDataset(normalizedDraft);
  return normalizedDraft;
}

/* Parse all files before changing the wizard state. An optional index supplies
 * classification and labels, but its unrelated file references are not installed.
 */
export function ReadJsonImports(importFiles, currentIndex) {
  const parsedFiles = importFiles.map(importFile => {
    let packageData;
    try { packageData = JSON.parse(importFile.Content.replace(/^\uFEFF/, '')); }
    catch { RejectImport('invalidJson'); }
    return { Name: importFile.Name, Data: packageData };
  });
  const indexFiles = parsedFiles.filter(importFile => Array.isArray(importFile.Data?.packages) === true);
  if (indexFiles.length > 1) RejectImport('multipleIndexes');
  let sourceIndex = currentIndex;
  if (indexFiles.length === 1) {
    sourceIndex = indexFiles[0].Data;
    BuildJsonExport([], sourceIndex);
  }
  const dataFiles = parsedFiles.filter(importFile => indexFiles.includes(importFile) === false);
  if (dataFiles.length === 0) RejectImport('noDataFiles');
  return dataFiles.map(importFile => ImportJsonDataset(importFile.Data, importFile.Name, sourceIndex));
}
