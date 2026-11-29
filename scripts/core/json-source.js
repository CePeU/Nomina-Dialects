// Keep imported metadata separate from the editable text fields and from exported JSON.
const NN_SOURCE_FIELDS = ['Language', 'Species', 'Folk', 'Category'];

function UpdateSourceLabel(originalLabel, languageCode, displayName) {
  if (typeof originalLabel === 'string') return displayName;
  return { ...originalLabel, [languageCode]: displayName };
}

/* Read a localized catalog item as plain text, using the same common fallbacks. */
export function ReadSourceText(catalogItem, languageCode) {
  if (typeof catalogItem.t === 'string') return catalogItem.t;
  const translatedText = catalogItem.t?.[languageCode] ?? catalogItem.t?.en ?? Object.values(catalogItem.t ?? {})[0];
  if (typeof translatedText !== 'string') return null;
  return translatedText;
}

/* Map one item to a visible wizard field; null leaves that item untouched. */
export function GetSourceField(catalogItem, categoryCode) {
  const itemTags = catalogItem.tags ?? [];
  if (['names', 'firstnames'].includes(categoryCode) === true) {
    if (itemTags.includes('firstnames') === true) {
      if (itemTags.includes('male') === true) return 'Male';
      if (itemTags.includes('female') === true) return 'Female';
      if (itemTags.includes('nonbinary') === true) return 'Nonbinary';
      return null;
    }
    if (categoryCode === 'names' && itemTags.includes('surnames') === true) return 'Surnames';
    return null;
  }
  if (['surnames', 'titles', 'nicknames'].includes(categoryCode) === true && itemTags.includes(categoryCode) === false) return null;
  return 'Entries';
}

/* Reconcile edited rows against their source. Unchanged rows retain weights,
 * translations, tags and attributes. Renamed rows reuse otherwise removed rows
 * at the same position; entirely new rows receive the wizard defaults.
 */
export function RestoreImportedDataset(generatedDataset, sourceData) {
  if (sourceData === undefined || sourceData === null) return generatedDataset;
  const currentDraft = generatedDataset.Draft;
  if (NN_SOURCE_FIELDS.some(fieldName => currentDraft[fieldName] !== sourceData.Draft[fieldName]) === true) return generatedDataset;
  const restoredPackage = JSON.parse(JSON.stringify(sourceData.Package));
  const catalogCode = sourceData.Catalog;
  const originalCatalog = sourceData.Package.catalogs[catalogCode];
  const currentItems = generatedDataset.Package.catalogs[catalogCode].items;
  const fieldCodes = ['Male', 'Female', 'Nonbinary', 'Surnames', 'Entries'];
  const replacementItems = new Map();
  let contentChanged = false;
  for (const fieldCode of fieldCodes) {
    const originalRows = originalCatalog.items.filter(catalogItem => GetSourceField(catalogItem, currentDraft.Category) === fieldCode);
    const generatedRows = currentItems.filter(catalogItem => GetSourceField(catalogItem, currentDraft.Category) === fieldCode);
    const originalTexts = originalRows.map(catalogItem => ReadSourceText(catalogItem, currentDraft.Language));
    const currentTexts = generatedRows.map(catalogItem => ReadSourceText(catalogItem, currentDraft.Language));
    const genderChanged = fieldCode === 'Entries' && currentDraft.Gender !== sourceData.Draft.Gender;
    if (JSON.stringify(originalTexts) !== JSON.stringify(currentTexts) || genderChanged === true) contentChanged = true;
    const usedRows = new Set();
    const updatedRows = generatedRows.map((generatedRow, rowIndex) => {
      const currentText = currentTexts[rowIndex];
      let sourceRow = originalRows.find((catalogItem, sourceIndex) => originalTexts[sourceIndex] === currentText && usedRows.has(catalogItem) === false);
      if (sourceRow === undefined && originalRows[rowIndex] !== undefined &&
          currentTexts.includes(originalTexts[rowIndex]) === false && usedRows.has(originalRows[rowIndex]) === false) sourceRow = originalRows[rowIndex];
      if (sourceRow === undefined) return generatedRow;
      usedRows.add(sourceRow);
      const updatedRow = JSON.parse(JSON.stringify(sourceRow));
      if (ReadSourceText(updatedRow, currentDraft.Language) !== currentText) {
        if (typeof updatedRow.t === 'string') updatedRow.t = currentText;
        else updatedRow.t[currentDraft.Language] = currentText;
      }
      if (genderChanged === true) {
        const preservedTags = (updatedRow.tags ?? []).filter(tagCode => ['male', 'female', 'nonbinary'].includes(tagCode) === false);
        updatedRow.tags = [...new Set([...preservedTags, ...generatedRow.tags])];
        if (updatedRow.attrs?.gender !== undefined) {
          delete updatedRow.attrs.gender;
          if (currentDraft.Gender !== 'any') updatedRow.attrs.gender = { male: 'm', female: 'f', nonbinary: 'nb' }[currentDraft.Gender];
        }
      }
      return updatedRow;
    });
    replacementItems.set(fieldCode, updatedRows);
  }
  if (contentChanged === true) {
    const writtenFields = new Set();
    const restoredItems = [];
    for (const catalogItem of originalCatalog.items) {
      const fieldCode = GetSourceField(catalogItem, currentDraft.Category);
      if (fieldCode === null) restoredItems.push(JSON.parse(JSON.stringify(catalogItem)));
      else if (writtenFields.has(fieldCode) === false) {
        restoredItems.push(...replacementItems.get(fieldCode));
        writtenFields.add(fieldCode);
      }
    }
    for (const fieldCode of fieldCodes) {
      if (writtenFields.has(fieldCode) === false) restoredItems.push(...replacementItems.get(fieldCode));
    }
    restoredPackage.catalogs[catalogCode].items = restoredItems;
  }
  // Change labels only when the user edited them; preserve all other locales.
  if (currentDraft.Speciesname !== sourceData.Draft.Speciesname) {
    restoredPackage.package.displayName = UpdateSourceLabel(restoredPackage.package.displayName, currentDraft.Language, currentDraft.Speciesname);
  }
  if (currentDraft.Folkname !== sourceData.Draft.Folkname) {
    restoredPackage.folks = { ...restoredPackage.folks, [currentDraft.Folk]:
      UpdateSourceLabel(restoredPackage.folks?.[currentDraft.Folk], currentDraft.Language, currentDraft.Folkname) };
  }
  if (currentDraft.Categoryname !== sourceData.Draft.Categoryname) {
    restoredPackage.catalogs[catalogCode].displayName = UpdateSourceLabel(restoredPackage.catalogs[catalogCode].displayName, currentDraft.Language, currentDraft.Categoryname);
  }
  return { ...generatedDataset, Package: restoredPackage, Path: sourceData.Path,
    Count: restoredPackage.catalogs[catalogCode].items.length };
}
