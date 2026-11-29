// Folk metadata is optional so existing v4 packages retain their original behavior.
export const NN_DEFAULT_FOLK = 'default';
const NN_PERSON_TAGS = ['firstnames', 'surnames', 'titles', 'nicknames'];

// Reclassify a detached composition while keeping component entries and generated
// recipe IDs aligned. User-defined recipe IDs remain under the author's control.
export function ReassignRecipeFolk(packageData, previousFolk, selectedFolk) {
  if (typeof previousFolk !== 'string' || previousFolk === selectedFolk) return;
  for (const catalogData of Object.values(packageData.catalogs ?? {})) {
    for (const catalogItem of catalogData.items ?? []) {
      if (catalogItem.attrs?.folk === previousFolk) catalogItem.attrs.folk = selectedFolk;
      if (catalogItem.folk === previousFolk) catalogItem.folk = selectedFolk;
    }
  }
  const renamedRecipes = new Map();
  for (const recipeData of packageData.recipes ?? []) {
    if (recipeData.folk === previousFolk) recipeData.folk = selectedFolk;
    if (recipeData.id.startsWith(`wizard_${previousFolk}_`) === true) {
      const updatedId = `wizard_${selectedFolk}_` + recipeData.id.slice(`wizard_${previousFolk}_`.length);
      renamedRecipes.set(recipeData.id, updatedId);
      recipeData.id = updatedId;
    }
  }
  for (const recipeData of packageData.recipes ?? []) {
    for (const patternBlock of recipeData.pattern ?? []) {
      if (patternBlock.select?.from === 'generator' && renamedRecipes.has(patternBlock.select.key) === true) {
        patternBlock.select.key = renamedRecipes.get(patternBlock.select.key);
      }
    }
  }
}

/* Read a catalog item's folk codes. Unmarked legacy items belong to "default";
 * "*" marks a component shared by all folks. Returns an array of strings.
 */
export function GetItemFolks(catalogItem) {
  const folkValue = catalogItem.attrs?.folk ?? catalogItem.folk ?? NN_DEFAULT_FOLK;
  if (Array.isArray(folkValue) === true) return folkValue;
  return [folkValue];
}

/* Discover folks from actual catalog content in packageData (a v4 package).
 * localeCode is a language code such as "de" or "en". Returns {Code, Name}[].
 */
export function GetPackageFolks(packageData, localeCode = 'en') {
  const folkCodes = new Set();
  for (const catalogData of Object.values(packageData.catalogs ?? {})) {
    for (const catalogItem of catalogData.items ?? []) {
      for (const folkCode of GetItemFolks(catalogItem)) {
        if (folkCode !== '*') folkCodes.add(folkCode);
      }
    }
  }
  // Literal-only compositions can declare a folk without any catalog entries.
  for (const recipeData of packageData.recipes ?? []) {
    if (typeof recipeData.category === 'string' && typeof recipeData.folk === 'string') folkCodes.add(recipeData.folk);
  }
  if (folkCodes.size === 0) folkCodes.add(NN_DEFAULT_FOLK);
  const folkChoices = [];
  for (const folkCode of folkCodes) {
    const folkLabels = packageData.folks?.[folkCode] ?? {};
    let folkName = folkLabels[localeCode] ?? folkLabels.en ?? Object.values(folkLabels)[0];
    if (typeof folkLabels === 'string') folkName = folkLabels;
    if (typeof folkName !== 'string') {
      folkName = folkCode;
      if (folkCode === NN_DEFAULT_FOLK) {
        folkName = game.i18n.localize('nominaDialects.folk.default');
        // folkName = game.i18n.localize('Standard');
      }
    }
    folkChoices.push({ Code: folkCode, Name: folkName });
  }
  return folkChoices.sort((firstChoice, secondChoice) => firstChoice.Name.localeCompare(secondChoice.Name, localeCode, { sensitivity: 'base', numeric: true }));
}

/* Create a per-request catalog view without changing the loaded package.
 * folkCode is null (unfiltered), "default", or a code discovered from the data.
 * Specific entries override generic entries within each catalog. A catalog with
 * no entries for the chosen folk can use generic components, never another folk.
 * validateFolk is true for the requested package, false for cross-package components.
 */
export function FilterFolkPackage(packageData, folkCode = null, validateFolk = true) {
  if (packageData === undefined || folkCode === null || folkCode === '') return packageData;
  const folkChoices = GetPackageFolks(packageData);
  if (validateFolk === true && folkChoices.some(folkChoice => folkChoice.Code === folkCode) === false) {
    throw new Error(`Unknown folk: ${folkCode}`);
  }
  const filteredCatalogs = {};
  for (const [catalogKey, catalogData] of Object.entries(packageData.catalogs ?? {})) {
    const catalogItems = catalogData.items ?? [];
    // The existing "names" catalog combines firstnames, surnames, titles and nicknames.
    // Fall back per component so dialect firstnames can still use generic surnames.
    const componentGroups = new Map();
    for (const catalogItem of catalogItems) {
      let componentKey = NN_PERSON_TAGS.find(componentTag => catalogItem.tags?.includes(componentTag) === true);
      if (componentKey === undefined) componentKey = catalogKey;
      if (componentGroups.has(componentKey) === false) componentGroups.set(componentKey, []);
      componentGroups.get(componentKey).push(catalogItem);
    }
    const selectedItems = [];
    for (const componentItems of componentGroups.values()) {
      const matchingItems = componentItems.filter(catalogItem => GetItemFolks(catalogItem).includes(folkCode));
      let componentChoices = matchingItems;
      if (matchingItems.length === 0) {
        componentChoices = componentItems.filter(catalogItem => GetItemFolks(catalogItem).includes(NN_DEFAULT_FOLK));
      }
      selectedItems.push(...componentChoices, ...componentItems.filter(catalogItem => GetItemFolks(catalogItem).includes('*')));
    }
    filteredCatalogs[catalogKey] = { ...catalogData, items: [...new Set(selectedItems)] };
  }
  return { ...packageData, catalogs: filteredCatalogs, Folk: folkCode };
}

/* Describe only the person-name data usable for the selected folk. A null folk
 * means all data; other IDs use the same component fallback as generation.
 */
export function GetPersonAvailability(packageData, folkCode = null) {
  const packageView = FilterFolkPackage(packageData, folkCode);
  const nameItems = packageView?.catalogs?.names?.items ?? [];
  const componentTags = { firstname: 'firstnames', surname: 'surnames', title: 'titles', nickname: 'nicknames' };
  const availableComponents = Object.keys(componentTags).filter(componentCode =>
    nameItems.some(nameItem => nameItem.tags?.includes(componentTags[componentCode]) === true));
  let genderTags = ['firstnames'];
  if (availableComponents.includes('firstname') === false) genderTags = ['titles', 'nicknames'];
  const availableGenders = ['male', 'female', 'nonbinary'].filter(genderCode =>
    nameItems.some(nameItem => nameItem.tags?.includes(genderCode) === true &&
      genderTags.some(componentTag => nameItem.tags.includes(componentTag))));
  return { Components: availableComponents, Genders: availableGenders };
}

/* Apply optional file-level folk metadata before normal catalog merging.
 * folkCode is null (keep item metadata) or a folk ID applying to unmarked items.
 * Returns a new package view so fetched data and explicitly tagged items stay intact.
 */
export function PrepareFolkData(packageData, folkCode = null) {
  const assignedFolk = folkCode ?? packageData.package?.folk ?? null;
  if (assignedFolk === null) return packageData;
  const preparedCatalogs = {};
  for (const [catalogKey, catalogData] of Object.entries(packageData.catalogs ?? {})) {
    preparedCatalogs[catalogKey] = {
      ...catalogData,
      items: (catalogData.items ?? []).map(catalogItem => {
        if (catalogItem.attrs?.folk !== undefined || catalogItem.folk !== undefined) return catalogItem;
        return { ...catalogItem, attrs: { ...catalogItem.attrs, folk: assignedFolk } };
      })
    };
  }
  return { ...packageData, catalogs: preparedCatalogs };
}
