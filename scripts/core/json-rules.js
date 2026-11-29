// Rules use the native v4 JSON structure so exported data works without the wizard.
import { PatternCompiler } from './pattern-compiler.js';
import { ReassignRecipeFolk } from './folk-manager.js';
const NN_RULE_FIELDS = ['recipes', 'langRules', 'output', 'catalogs'];

function IsRuleObject(ruleValue) {
  return ruleValue !== null && typeof ruleValue === 'object' && Array.isArray(ruleValue) === false;
}

/* Reject malformed blocks before compilation, including nested alternatives. */
function ValidateRulePattern(patternBlocks) {
  if (Array.isArray(patternBlocks) === false) throw new Error('Expected pattern array');
  for (const patternBlock of patternBlocks) {
    if (IsRuleObject(patternBlock) === false) throw new Error('Expected pattern block');
    const blockTypes = ['select', 'generate', 'literal', 'ref', 'pp', 'oneOf'].filter(fieldName => patternBlock[fieldName] !== undefined);
    if (blockTypes.length !== 1) throw new Error('Unknown or ambiguous block');
    if (patternBlock.select !== undefined && (IsRuleObject(patternBlock.select) === false ||
        ['catalog', 'generator'].includes(patternBlock.select.from) === false || typeof patternBlock.select.key !== 'string')) throw new Error('Invalid selection');
    if (patternBlock.select?.where !== undefined) {
      const filterData = patternBlock.select.where;
      if (IsRuleObject(filterData) === false) throw new Error('Invalid filters');
      for (const filterName of ['tags', 'anyOfTags', 'noneOfTags', 'kinds']) {
        if (filterData[filterName] !== undefined && (Array.isArray(filterData[filterName]) === false ||
            filterData[filterName].some(tagValue => typeof tagValue !== 'string') === true)) throw new Error('Invalid filter tags');
      }
    }
    if (patternBlock.generate !== undefined && IsRuleObject(patternBlock.generate) === false) throw new Error('Invalid generation');
    if (patternBlock.pp !== undefined && IsRuleObject(patternBlock.pp) === false) throw new Error('Invalid phrase');
    if (patternBlock.ref !== undefined && typeof patternBlock.ref !== 'string') throw new Error('Invalid alias');
    if (patternBlock.literal !== undefined && typeof patternBlock.literal !== 'string' &&
        IsRuleObject(patternBlock.literal) === false) throw new Error('Invalid literal');
    if (patternBlock.oneOf !== undefined) {
      if (Array.isArray(patternBlock.oneOf) === false || patternBlock.oneOf.length === 0) throw new Error('Invalid alternatives');
      for (const optionData of patternBlock.oneOf) ValidateRulePattern(optionData.pattern);
    }
  }
}

/* Parse the optional rules object. Empty text keeps the generated/imported rules.
 * A nonempty recipes array replaces recipes; langRules and output replace their sections.
 */
export function ReadJsonRules(ruleText = '') {
  if (ruleText.trim().length === 0) return null;
  const ruleData = JSON.parse(ruleText);
  if (IsRuleObject(ruleData) === false || Object.keys(ruleData).some(fieldName => NN_RULE_FIELDS.includes(fieldName) === false)) {
    throw new Error('Expected recipes, langRules or output');
  }
  if (ruleData.recipes !== undefined) {
    if (Array.isArray(ruleData.recipes) === false) throw new Error('Recipes required');
    const recipeIds = new Set();
    for (const recipeData of ruleData.recipes) {
      if (IsRuleObject(recipeData) === false || typeof recipeData.id !== 'string' || recipeData.id.trim().length === 0 ||
          recipeIds.has(recipeData.id) === true || Array.isArray(recipeData.pattern) === false || recipeData.pattern.length === 0) {
        throw new Error('Invalid recipe');
      }
      ValidateRulePattern(recipeData.pattern);
      recipeIds.add(recipeData.id);
      if (recipeData.post !== undefined && (Array.isArray(recipeData.post) === false ||
          recipeData.post.some(transformName => typeof transformName !== 'string') === true)) throw new Error('Invalid transforms');
    }
  }
  for (const fieldName of ['langRules', 'output']) {
    if (ruleData[fieldName] !== undefined && IsRuleObject(ruleData[fieldName]) === false) throw new Error('Expected rule object');
  }
  if (ruleData.output?.transforms !== undefined && (Array.isArray(ruleData.output.transforms) === false ||
      ruleData.output.transforms.some(transformName => typeof transformName !== 'string') === true)) throw new Error('Invalid transforms');
  if (ruleData.catalogs !== undefined) {
    if (IsRuleObject(ruleData.catalogs) === false) throw new Error('Expected catalogs');
    for (const [catalogCode, catalogData] of Object.entries(ruleData.catalogs)) {
      if (/^[a-z][a-z0-9_-]{0,47}$/.test(catalogCode) === false || ['constructor', 'prototype', '__proto__'].includes(catalogCode) === true ||
          IsRuleObject(catalogData) === false || Array.isArray(catalogData.items) === false) throw new Error('Invalid catalog');
      for (const catalogItem of catalogData.items) {
        if (IsRuleObject(catalogItem) === false || (typeof catalogItem.t !== 'string' && IsRuleObject(catalogItem.t) === false) ||
            Number.isFinite(catalogItem.w ?? 1) === false || (catalogItem.w ?? 1) <= 0) throw new Error('Invalid item');
        for (const propertyName of ['tags', 'kinds']) {
          if (catalogItem[propertyName] !== undefined && (Array.isArray(catalogItem[propertyName]) === false ||
              catalogItem[propertyName].some(tagValue => typeof tagValue !== 'string') === true)) throw new Error('Invalid tags');
        }
      }
    }
  }
  return ruleData;
}

/* Compile local recipe references before allowing export. Cross-package references
 * are left to the running engine because portable files may target an extension.
 */
export function ApplyJsonRules(datasetEntry, ruleData) {
  if (ruleData === null) return datasetEntry;
  for (const fieldName of NN_RULE_FIELDS) {
    if (ruleData[fieldName] !== undefined && fieldName !== 'catalogs') datasetEntry.Package[fieldName] = structuredClone(ruleData[fieldName]);
  }
  if (ruleData.catalogs !== undefined) {
    datasetEntry.Package.catalogs = { ...datasetEntry.Package.catalogs, ...structuredClone(ruleData.catalogs) };
    datasetEntry.Package.package.wizardCategory = datasetEntry.Draft.Category;
    ReassignRecipeFolk(datasetEntry.Package, datasetEntry.Package.recipes?.[0]?.folk, datasetEntry.Draft.Folk);
    datasetEntry.Count = Object.values(datasetEntry.Package.catalogs).reduce((itemCount, catalogData) => itemCount + catalogData.items.length, 0);
  }
  const recipeCompiler = new PatternCompiler(datasetEntry.Package.catalogs, datasetEntry.Package.langRules ?? {}, () => ({ items: [] }));
  for (const recipeData of datasetEntry.Package.recipes ?? []) recipeCompiler.compile(recipeData.pattern);
  if (ruleData.recipes !== undefined && ruleData.recipes.length > 0) {
    datasetEntry.Preview = datasetEntry.Package.recipes[0];
    datasetEntry.Recipe = datasetEntry.Preview.id;
  }
  return datasetEntry;
}
