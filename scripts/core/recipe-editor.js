// Translate guided form fields to native v4 data while retaining unedited metadata.
import { ReassignRecipeFolk } from './folk-manager.js';
const NN_EDITOR_CODES = /^[a-z][a-z0-9_-]{0,47}$/;
const NN_EDITOR_RESERVED = ['constructor', 'prototype', '__proto__'];
export const NN_EDITOR_TRANSFORMS = ['TrimSpaces', 'CollapseSpaces', 'TitleCase', 'ConcatNoSpace', 'NormalizeUmlauts'];
export const NN_EDITOR_BLOCKS = ['literal', 'select', 'ref', 'pp', 'recipe'];

export function IsEditorCode(codeValue) {
  return NN_EDITOR_CODES.test(codeValue) === true && NN_EDITOR_RESERVED.includes(codeValue) === false;
}

export function SplitEditorTags(tagText = '') {
  return [...new Set(String(tagText).split(',').map(tagValue => tagValue.trim()).filter(tagValue => tagValue.length > 0))];
}

export function GetEditorLabel(labelData, languageCode, fallbackText = '') {
  if (typeof labelData === 'string') return labelData;
  return labelData?.[languageCode] ?? labelData?.en ?? Object.values(labelData ?? {})[0] ?? fallbackText;
}

export function UpdateEditorLabel(labelData, languageCode, labelText) {
  if (typeof labelData === 'string') return labelText;
  return { ...labelData, [languageCode]: labelText };
}

/* Create a detached editing document. The first recipe is bound to the output
 * category; auxiliary catalogs are hidden from the main generator by default.
 */
export function CreateEditorDocument(draftData, packageData = {}) {
  let outputCode = draftData.Category;
  if (['names', 'firstnames', 'surnames', 'titles', 'nicknames'].includes(outputCode) === true) outputCode = 'custom-' + outputCode;
  let ruleData = {};
  if (String(draftData.Rules ?? '').trim().length > 0) ruleData = JSON.parse(draftData.Rules);
  const editorData = structuredClone({ langRules: packageData.langRules, output: packageData.output, ...ruleData, catalogs: { ...packageData.catalogs, ...ruleData.catalogs } });
  if (editorData.catalogs[outputCode] === undefined) {
    editorData.catalogs[outputCode] = { displayName: { [draftData.Language]: draftData.Categoryname }, items: [] };
  }
  if (Array.isArray(editorData.recipes) === false || editorData.recipes.length === 0) {
    editorData.recipes = structuredClone(packageData.recipes ?? []);
  }
  if (editorData.recipes.length === 0) {
    editorData.recipes = [{ id: `wizard_${draftData.Folk}_${outputCode}`, displayName: { [draftData.Language]: draftData.Categoryname },
      pattern: [], post: ['TrimSpaces', 'CollapseSpaces'] }];
  }
  if (ruleData.catalogs === undefined) {
    for (const [catalogCode, catalogData] of Object.entries(editorData.catalogs)) {
      if (catalogCode !== outputCode) catalogData.hidden = true;
    }
  }
  return { Language: draftData.Language, Code: outputCode, Name: draftData.Categoryname, Data: editorData };
}

/* Return form values for supported blocks. Unknown blocks remain untouched and
 * visible as JSON; the user can continue editing them in the advanced editor.
 */
export function ReadEditorBlock(patternBlock) {
  let blockType = 'advanced';
  for (const typeCode of ['literal', 'select', 'ref', 'pp']) {
    if (patternBlock[typeCode] !== undefined) blockType = typeCode;
  }
  if (patternBlock.pp !== undefined && typeof patternBlock.pp.ref !== 'string') blockType = 'advanced';
  if (patternBlock.select?.from === 'generator') blockType = 'recipe';
  const agreementConfig = patternBlock.ext?.agreeWith;
  if (agreementConfig !== undefined && (typeof agreementConfig.fallback === 'object' || (agreementConfig.features ?? []).length > 1 ||
      (agreementConfig.features ?? []).some(featureData => featureData.from !== 'tags') === true)) blockType = 'advanced';
  const selectionData = patternBlock.select ?? {};
  const filterData = selectionData.where ?? {};
  const agreementData = patternBlock.ext?.agreeWith;
  let transformName = patternBlock.transform ?? '';
  if (typeof transformName === 'object') transformName = transformName.type;
  if (transformName.length > 0 && ['', 'genderAdapt', 'demonym', 'genitive', 'possessive'].includes(transformName) === false) blockType = 'advanced';
  return { Type: blockType, Text: GetEditorLabel(patternBlock.literal, 'en'), Key: selectionData.key ?? '',
    Ref: patternBlock.ref ?? patternBlock.pp?.ref ?? '', Prep: patternBlock.pp?.prep ?? '', Alias: patternBlock.as ?? '',
    Tags: (filterData.tags ?? []).join(', '), Any: (filterData.anyOfTags ?? []).join(', '),
    None: (filterData.noneOfTags ?? []).join(', '), Kinds: (filterData.kinds ?? []).join(', '),
    Distinct: (patternBlock.distinctFrom ?? []).join(', '), Optional: patternBlock.ext?.optional === true,
    Hidden: patternBlock.ext?.hidden === true, With: patternBlock.ext?.optionalWith ?? '', Transform: transformName,
    Agree: agreementData?.ref ?? '', Features: (agreementData?.features?.[0]?.requireAllOf ?? []).join(', '),
    Fallback: agreementData?.fallback ?? 'skip', Json: JSON.stringify(patternBlock, null, 2),
    Literal: blockType === 'literal', Select: blockType === 'select', Reference: blockType === 'ref',
    Phrase: blockType === 'pp', Recipe: blockType === 'recipe', Advanced: blockType === 'advanced',
    Selection: ['select', 'recipe'].includes(blockType) };
}

/* Update only fields offered by the form. Existing localized literals, extension
 * metadata and unfamiliar filter properties survive an unchanged form round trip.
 */
export function BuildEditorBlock(originalBlock, formData, languageCode) {
  const oldFields = ReadEditorBlock(originalBlock);
  if (formData.Type === 'advanced') return structuredClone(originalBlock);
  let patternBlock = structuredClone(originalBlock);
  if (oldFields.Type !== formData.Type) patternBlock = {};
  if (formData.Type === 'literal') {
    if (typeof patternBlock.literal === 'object') patternBlock.literal[languageCode] = formData.Text;
    else patternBlock.literal = formData.Text;
  }
  if (formData.Type === 'ref') patternBlock.ref = formData.Ref;
  if (formData.Type === 'pp') patternBlock.pp = { ...patternBlock.pp, prep: formData.Prep, ref: formData.Ref };
  if (['select', 'recipe'].includes(formData.Type) === true) {
    let selectionFrom = 'catalog';
    if (formData.Type === 'recipe') selectionFrom = 'generator';
    const selectionData = { ...patternBlock.select, from: selectionFrom, key: formData.Key };
    const filterData = { ...selectionData.where };
    for (const [fieldName, propertyName] of [['Tags', 'tags'], ['Any', 'anyOfTags'], ['None', 'noneOfTags'], ['Kinds', 'kinds']]) {
      const fieldTags = SplitEditorTags(formData[fieldName]);
      if (fieldTags.length > 0) filterData[propertyName] = fieldTags;
      else delete filterData[propertyName];
    }
    if (Object.keys(filterData).length > 0) selectionData.where = filterData;
    else delete selectionData.where;
    patternBlock.select = selectionData;
    if (formData.Alias.length > 0) patternBlock.as = formData.Alias;
    else delete patternBlock.as;
    if (formData.Type === 'select') {
      const distinctAliases = SplitEditorTags(formData.Distinct);
      if (distinctAliases.length > 0) patternBlock.distinctFrom = distinctAliases;
      else delete patternBlock.distinctFrom;
      if (formData.Transform.length > 0) {
        if (oldFields.Transform !== formData.Transform) patternBlock.transform = formData.Transform;
      } else delete patternBlock.transform;
    }
  }
  const blockExtension = { ...patternBlock.ext };
  if (formData.Type === 'select') {
    for (const [fieldName, propertyName] of [['Optional', 'optional'], ['Hidden', 'hidden']]) {
      if (formData[fieldName] === true) blockExtension[propertyName] = true;
      else delete blockExtension[propertyName];
    }
  }
  if (formData.Type === 'literal') {
    if (formData.With.length > 0) blockExtension.optionalWith = formData.With;
    else delete blockExtension.optionalWith;
  }
  if (formData.Type === 'select' && formData.Agree.length > 0) {
    if (oldFields.Agree !== formData.Agree || oldFields.Features !== formData.Features || oldFields.Fallback !== formData.Fallback) {
      blockExtension.agreeWith = { ref: formData.Agree, features: [{ from: 'tags', requireAllOf: SplitEditorTags(formData.Features) }], fallback: formData.Fallback };
    }
  } else if (formData.Type === 'select') delete blockExtension.agreeWith;
  if (Object.keys(blockExtension).length > 0) patternBlock.ext = blockExtension;
  else delete patternBlock.ext;
  return patternBlock;
}

/* Validate aliases and nested recipe calls before preview to avoid silent missing
 * references and recursive engine execution. Returns a detached native rules object.
 */
export function BuildEditorRules(editorDocument, folkCode) {
  if (IsEditorCode(editorDocument.Code) === false || editorDocument.Name.trim().length === 0 ||
      ['names', 'firstnames', 'surnames', 'titles', 'nicknames'].includes(editorDocument.Code) === true) throw new Error('category');
  const ruleData = structuredClone(editorDocument.Data);
  if (ruleData.recipes.length === 0) throw new Error('recipes');
  ReassignRecipeFolk(ruleData, ruleData.recipes[0].folk, folkCode);
  if (ruleData.catalogs[editorDocument.Code] === undefined) ruleData.catalogs[editorDocument.Code] = { items: [] };
  ruleData.catalogs[editorDocument.Code].hidden = false;
  const outputLabels = ruleData.catalogs[editorDocument.Code].displayName ?? {};
  ruleData.catalogs[editorDocument.Code].displayName = UpdateEditorLabel(outputLabels, editorDocument.Language, editorDocument.Name);
  for (const [catalogCode, catalogData] of Object.entries(ruleData.catalogs)) {
    if (IsEditorCode(catalogCode) === false || Array.isArray(catalogData.items) === false) throw new Error('catalog');
    for (const catalogItem of catalogData.items) {
      const itemText = GetEditorLabel(catalogItem.t, editorDocument.Language);
      if (itemText.trim().length === 0 || Number.isFinite(catalogItem.w ?? 1) === false || (catalogItem.w ?? 1) <= 0) throw new Error('entry');
    }
  }
  const recipeMap = new Map(ruleData.recipes.map(recipeData => [recipeData.id, recipeData]));
  function CheckRecipeCalls(recipeId, visitedIds) {
    if (visitedIds.includes(recipeId) === true) throw new Error('recursive');
    const recipeData = recipeMap.get(recipeId);
    if (recipeData === undefined) throw new Error('recipe');
    const availableAliases = new Set();
    for (const patternBlock of recipeData.pattern ?? []) {
      for (const aliasName of [patternBlock.ref, patternBlock.pp?.ref, patternBlock.ext?.agreeWith?.ref, patternBlock.ext?.optionalWith, ...(patternBlock.distinctFrom ?? [])]) {
        if (typeof aliasName === 'string' && (aliasName.length === 0 || availableAliases.has(aliasName) === false)) throw new Error('alias');
      }
      if (patternBlock.select?.from === 'generator') CheckRecipeCalls(patternBlock.select.key, [...visitedIds, recipeId]);
      if (typeof patternBlock.as === 'string' && patternBlock.as.length > 0) {
        if (/^[a-z][a-z0-9_-]{0,47}$/i.test(patternBlock.as) === false || NN_EDITOR_RESERVED.includes(patternBlock.as) === true ||
            availableAliases.has(patternBlock.as) === true) throw new Error('alias');
        availableAliases.add(patternBlock.as);
      }
    }
  }
  for (const recipeData of ruleData.recipes) CheckRecipeCalls(recipeData.id, []);
  ruleData.recipes[0].category = editorDocument.Code;
  ruleData.recipes[0].folk = folkCode;
  return ruleData;
}
