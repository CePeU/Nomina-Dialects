import { MODULE_ID } from '../shared/constants.js';
import { NN_SOURCE_SETTINGS } from '../settings/settings.js';
import { NN_DATA_ROOT, NormalizeSourceFolder, GetSourceDirectory, EncodeSourcePath, ResolveSourceFile } from './source-paths.js';

let Activefolder = null;
let preparedSources = null;

/* Read settings safely before init and in consumers that only use the pure data API. */
function ReadSourceSetting(settingKey, fallbackValue) {
  try { return game.settings.get(MODULE_ID, settingKey) ?? fallbackValue; }
  catch { return fallbackValue; }
}

export function GetSourceFolder() {
  if (Activefolder !== null) return Activefolder;
  const lastFolder = ReadSourceSetting(NN_SOURCE_SETTINGS.Last.Key, NN_SOURCE_SETTINGS.Last.Default);
  if (typeof lastFolder === 'string' && lastFolder.trim().length > 0) {
    try { return NormalizeSourceFolder(lastFolder); } catch { /* Use the world default for stale settings. */ }
  }
  return GetDefaultSourceFolder();
}

export function GetDefaultSourceFolder() {
  const configuredFolder = ReadSourceSetting(NN_SOURCE_SETTINGS.Default.Key, NN_SOURCE_SETTINGS.Default.Default);
  try { return NormalizeSourceFolder(configuredFolder); } catch { return '.'; }
}

export function SetSourceFolder(folderName) { Activefolder = NormalizeSourceFolder(folderName); }

/* Persist only successful selections for the current Foundry user in this world. */
export async function RememberSourceFolder(folderName) {
  await game.settings.set(MODULE_ID, NN_SOURCE_SETTINGS.Last.Key, NormalizeSourceFolder(folderName));
}

export function CreateSourceError(messageKey) {
  const messageText = game.i18n.localize('nominaDialects.sources.' + messageKey);
  // const messageText = game.i18n.localize('The name folder could not be loaded. The previous selection remains active.');
  return new Error(messageText);
}

/* Validate and resolve an index without changing the source object or its file contents. */
export function ResolveSourceIndex(indexData, folderName = '.') {
  if (indexData?.format !== '4.0.0' || Array.isArray(indexData.packages) === false ||
      indexData.species === null || typeof indexData.species !== 'object' || Array.isArray(indexData.species) === true) throw CreateSourceError('invalidIndex');
  const resolvedIndex = structuredClone(indexData);
  for (const packageEntry of resolvedIndex.packages) {
    if (typeof packageEntry.species !== 'string' || /^[a-z][a-z0-9_-]*$/i.test(packageEntry.species) === false || Array.isArray(packageEntry.files) === false) throw CreateSourceError('invalidIndex');
    for (const fileEntry of packageEntry.files) {
      if (typeof fileEntry.language !== 'string' || /^[a-z]{2,3}$/i.test(fileEntry.language) === false) throw CreateSourceError('invalidIndex');
      fileEntry.path = ResolveSourceFile(fileEntry.path, folderName);
    }
  }
  return resolvedIndex;
}

export async function ReadSourceIndex(folderName = GetSourceFolder()) {
  const indexPath = GetSourceDirectory(folderName) + '/index.json';
  const response = await fetch(EncodeSourcePath(indexPath), { cache: 'no-store' });
  if (response.ok === false) throw CreateSourceError('invalidIndex');
  return ResolveSourceIndex(await response.json(), folderName);
}

/* Read species metadata from each discovered index without switching the active dataset. */
export async function GetSourceSpeciesGroups() {
  const sourceFolders = await DiscoverNameSources();
  const folderGroups = await Promise.all(sourceFolders.map(async sourceFolder => {
    let sourceIndex;
    try { sourceIndex = await ReadSourceIndex(sourceFolder.Code); } catch { return null; }
    const speciesCodes = new Set([
      ...Object.keys(sourceIndex.species),
      ...sourceIndex.packages.map(packageEntry => packageEntry.species)
    ]);
    const speciesRows = [...speciesCodes].map(speciesCode => {
      const speciesNames = sourceIndex.species[speciesCode];
      const displayName = speciesNames?.[game.i18n.lang] ?? speciesNames?.en ?? speciesNames?.de ?? speciesCode;
      return { Code: speciesCode, Name: displayName };
    }).sort((firstSpecies, secondSpecies) => firstSpecies.Name.localeCompare(secondSpecies.Name, game.i18n.lang));
    return { Name: sourceFolder.Name, Species: speciesRows, Builtin: true };
  }));
  return folderGroups.filter(folderGroup => folderGroup !== null);
}

/* Start the server-side discovery during startup and share its result with the first render. */
export function PrepareNameSources() {
  preparedSources ??= DiscoverNameSources().catch(() => null);
}

/* Consume the startup discovery once; later openings discover any newly installed folders. */
export async function GetPreparedNameSources() {
  const startupSources = preparedSources;
  preparedSources = null;
  const sourceChoices = await startupSources;
  if (sourceChoices === null) return DiscoverNameSources();

  const activeFolder = GetSourceFolder();
  if (sourceChoices.some(sourceChoice => sourceChoice.Code === activeFolder) === false) {
    sourceChoices.push({ Code: activeFolder, Name: activeFolder });
  }
  return sourceChoices.map(sourceChoice => ({ ...sourceChoice, Selected: sourceChoice.Code === activeFolder }));
}

/* GMs discover folders through Foundry v14 FilePicker. The published folder
 * list and a small optional manifest also let players without FILES_BROWSE use
 * the same dropdown. Only directories containing a valid index are offered.
 */
export async function DiscoverNameSources() {
  const folderNames = new Set(['.']);
  const savedFolders = ReadSourceSetting(NN_SOURCE_SETTINGS.Catalog.Key, []);
  if (Array.isArray(savedFolders) === true) {
    for (const folderName of savedFolders) {
      try { folderNames.add(NormalizeSourceFolder(folderName)); } catch { /* Ignore stale malformed entries. */ }
    }
  }
  try {
    const response = await fetch(NN_DATA_ROOT + '/sources.json', { cache: 'no-store' });
    if (response.ok === true) {
      const manifestData = await response.json();
      for (const folderName of manifestData.folders ?? []) {
        try { folderNames.add(NormalizeSourceFolder(folderName)); } catch { /* Ignore malformed manifest entries. */ }
      }
    }
  } catch { /* A manifest is optional for installations using only FilePicker. */ }
  const canBrowse = game.user?.isGM === true || game.user?.can?.('FILES_BROWSE') === true;
  const filePicker = globalThis.CONFIG?.ux?.FilePicker ?? globalThis.foundry?.applications?.apps?.FilePicker;
  if (canBrowse === true && typeof filePicker?.browse === 'function') {
    try {
      const directoryData = await filePicker.browse('data', NN_DATA_ROOT, { extensions: ['.json'] });
      for (const directoryPath of directoryData.dirs ?? []) {
        let decodedPath;
        try { decodedPath = decodeURIComponent(directoryPath).replace(/\/$/, ''); } catch { continue; }
        if (decodedPath.startsWith(NN_DATA_ROOT + '/') === false) continue;
        try { folderNames.add(NormalizeSourceFolder(decodedPath.slice(NN_DATA_ROOT.length + 1))); } catch { /* Only immediate child folders. */ }
      }
    } catch { /* Keep the published catalog when the server denies browsing. */ }
  }
  const validatedFolders = await Promise.all([...folderNames].filter(folderName => folderName !== '.').map(async folderName => {
    try { await ReadSourceIndex(folderName); return folderName; } catch { return null; }
  }));
  const availableFolders = ['.', ...validatedFolders.filter(folderName => folderName !== null).sort((firstName, secondName) => firstName.localeCompare(secondName))];
  if (game.user?.isGM === true && JSON.stringify(savedFolders) !== JSON.stringify(availableFolders)) {
    try { await game.settings.set(MODULE_ID, NN_SOURCE_SETTINGS.Catalog.Key, availableFolders); } catch { /* Discovery still works for this client. */ }
  }
  const activeFolder = GetSourceFolder();
  if (availableFolders.includes(activeFolder) === false) availableFolders.push(activeFolder);
  return availableFolders.map(folderName => {
    let folderLabel = folderName;
    if (folderName === '.') {
      folderLabel = game.i18n.localize('nominaDialects.sources.root');
      // folderLabel = game.i18n.localize('Standard (data)');
    }
    return { Code: folderName, Name: folderLabel, Selected: folderName === activeFolder };
  });
}
