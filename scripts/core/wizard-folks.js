import { GetPackageFolks } from './folk-manager.js';

/* Build suggestions from the wizard's fixed source index even if its packages
 * have not been loaded into the active world. Loaded and imported labels enrich
 * those codes; session datasets also make newly created folks discoverable.
 */
export function GetWizardFolks(sourceIndex, loadedPackage, currentDraft, savedDrafts = [], localeCode = 'en') {
  const languageCode = String(currentDraft.Language ?? '').trim().toLowerCase();
  const speciesCode = String(currentDraft.Species ?? '').trim().toLowerCase();
  const folkChoices = new Map();
  for (const packageEntry of sourceIndex?.packages ?? []) {
    if (packageEntry.species !== speciesCode) continue;
    for (const fileEntry of packageEntry.files ?? []) {
      if (fileEntry.enabled === false || fileEntry.language !== languageCode) continue;
      let folkCodes = fileEntry.folk ?? packageEntry.folk ?? 'default';
      if (Array.isArray(folkCodes) === false) folkCodes = [folkCodes];
      for (const folkCode of folkCodes) {
        if (typeof folkCode !== 'string' || folkCode.length === 0 || folkCode === '*') continue;
        const labelData = sourceIndex.folks?.[folkCode];
        let displayName = labelData?.[localeCode] ?? labelData?.en ?? folkCode;
        if (typeof labelData === 'string') displayName = labelData;
        if (labelData === undefined && folkCode === 'default') {
          displayName = game.i18n.localize('nominaDialects.folk.default');
          // displayName = game.i18n.localize('Standard');
        }
        folkChoices.set(folkCode, { Code: folkCode, Name: displayName });
      }
    }
  }
  if (loadedPackage !== undefined) {
    for (const folkChoice of GetPackageFolks(loadedPackage, localeCode)) folkChoices.set(folkChoice.Code, folkChoice);
  }
  const importedSource = currentDraft.Source;
  if (importedSource?.Draft.Language === languageCode && importedSource.Draft.Species === speciesCode) {
    for (const folkChoice of GetPackageFolks(importedSource.Package, localeCode)) folkChoices.set(folkChoice.Code, folkChoice);
  }
  for (const savedDraft of savedDrafts) {
    if (savedDraft.Language === languageCode && savedDraft.Species === speciesCode) {
      folkChoices.set(savedDraft.Folk, { Code: savedDraft.Folk, Name: savedDraft.Folkname });
    }
  }
  return [...folkChoices.values()].sort((firstChoice, secondChoice) => firstChoice.Name.localeCompare(secondChoice.Name, localeCode));
}
