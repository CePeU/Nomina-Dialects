import { CreateEditorDocument, ReadEditorBlock, BuildEditorBlock, BuildEditorRules, GetEditorLabel, UpdateEditorLabel,
  IsEditorCode, SplitEditorTags, NN_EDITOR_BLOCKS, NN_EDITOR_TRANSFORMS } from '../core/recipe-editor.js';
import { BuildJsonDataset } from '../core/json-builder.js';
import { Engine } from '../core/engine.js';

export class RecipeEditorApp extends foundry.applications.api.HandlebarsApplicationMixin(foundry.applications.api.ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: 'nd-nomina-recipe-editor', classes: ['nd-nomina-recipe-editor'],
    window: { title: 'nominaDialects.editor.title', resizable: true }, position: { width: 1000, height: 800 },
    actions: { addCatalog: RecipeEditorApp.AddCatalog, removeCatalog: RecipeEditorApp.RemoveCatalog,
      addEntries: RecipeEditorApp.AddEntries, removeEntry: RecipeEditorApp.RemoveEntry,
      addRecipe: RecipeEditorApp.AddRecipe, removeRecipe: RecipeEditorApp.RemoveRecipe,
      addBlock: RecipeEditorApp.AddBlock, removeBlock: RecipeEditorApp.RemoveBlock,
      moveBlock: RecipeEditorApp.MoveBlock, previewRule: RecipeEditorApp.PreviewRule, applyRules: RecipeEditorApp.ApplyRules }
  };
  static PARTS = { content: { template: 'modules/nomina-dialects/templates/recipe-editor.hbs' } };

  constructor(draftData, packageData, applyCallback) {
    super();
    this.Draft = structuredClone(draftData);
    this.Document = CreateEditorDocument(draftData, packageData);
    this.Document.Language = draftData.Language;
    this.Catalog = Object.keys(this.Document.Data.catalogs)[0];
    this.Recipe = 0;
    this.Apply = applyCallback;
    this.Issue = '';
    this.Example = '';
    this.Busy = false;
    this.Revision = 0;
    this.Bulk = '';
  }

  ReadField(fieldName, rootElement = this.element) {
    return rootElement?.querySelector(`[name="${fieldName}"]`)?.value ?? '';
  }

  /* Capture the current catalog, item rows and every recipe block before switching
   * panels. Retain source objects so properties absent from the forms survive.
   */
  CaptureEditor() {
    if (this.element?.querySelector('[name="Outputcode"]') === null) return;
    this.Document.Code = this.ReadField('Outputcode').trim();
    this.Document.Name = this.ReadField('Outputname').trim();
    const catalogData = this.Document.Data.catalogs[this.Catalog];
    if (catalogData !== undefined) {
      const catalogName = this.ReadField('Catalogname');
      if (catalogName !== GetEditorLabel(catalogData.displayName, this.Draft.Language)) {
        catalogData.displayName = UpdateEditorLabel(catalogData.displayName, this.Draft.Language, catalogName);
      }
      catalogData.hidden = this.element.querySelector('[name="Cataloghidden"]')?.checked === true;
      for (const rowElement of this.element.querySelectorAll('[data-entry-row]')) {
        const catalogItem = catalogData.items[Number(rowElement.dataset.entryRow)];
        const entryText = this.ReadField('Text', rowElement);
        if (entryText !== GetEditorLabel(catalogItem.t, this.Draft.Language)) {
          if (typeof catalogItem.t === 'string') catalogItem.t = entryText;
          else catalogItem.t = { ...catalogItem.t, [this.Draft.Language]: entryText };
        }
        for (const [fieldName, propertyName] of [['Tags', 'tags'], ['Kinds', 'kinds']]) {
          const tagValues = SplitEditorTags(this.ReadField(fieldName, rowElement));
          if (tagValues.length > 0 || catalogItem[propertyName] !== undefined) catalogItem[propertyName] = tagValues;
        }
        catalogItem.w = Number(this.ReadField('Weight', rowElement));
        const grammarData = { ...catalogItem.gram?.[this.Draft.Language] };
        for (const [fieldName, propertyName] of [['Gender', 'gender'], ['Article', 'article']]) {
          const grammarValue = this.ReadField(fieldName, rowElement);
          if (grammarValue.length > 0) grammarData[propertyName] = grammarValue;
          else delete grammarData[propertyName];
        }
        if (Object.keys(grammarData).length > 0 || catalogItem.gram?.[this.Draft.Language] !== undefined) {
          catalogItem.gram = { ...catalogItem.gram, [this.Draft.Language]: grammarData };
        }
      }
      this.Bulk = this.ReadField('Bulkentries');
    }
    const recipeData = this.Document.Data.recipes[this.Recipe];
    if (recipeData !== undefined && this.element.querySelector('[name="Recipeid"]') !== null) {
      recipeData.id = this.ReadField('Recipeid').trim();
      const recipeName = this.ReadField('Recipename');
      if (recipeName !== GetEditorLabel(recipeData.displayName, this.Draft.Language)) {
        recipeData.displayName = UpdateEditorLabel(recipeData.displayName, this.Draft.Language, recipeName);
      }
      const selectedTransforms = [...this.element.querySelectorAll('[data-post-transform]:checked')].map(inputElement => inputElement.value);
      const originalTransforms = recipeData.post ?? [];
      recipeData.post = [...originalTransforms.filter(transformName => selectedTransforms.includes(transformName)),
        ...selectedTransforms.filter(transformName => originalTransforms.includes(transformName) === false)];
      for (const blockElement of this.element.querySelectorAll('[data-block-row]')) {
        const blockIndex = Number(blockElement.dataset.blockRow);
        const formData = {};
        for (const fieldName of ['Type', 'Text', 'Key', 'Ref', 'Prep', 'Alias', 'Tags', 'Any', 'None', 'Kinds', 'Distinct', 'With', 'Transform', 'Agree', 'Features', 'Fallback']) {
          formData[fieldName] = this.ReadField(fieldName, blockElement);
        }
        for (const fieldName of ['Optional', 'Hidden']) formData[fieldName] = blockElement.querySelector(`[name="${fieldName}"]`)?.checked === true;
        recipeData.pattern[blockIndex] = BuildEditorBlock(recipeData.pattern[blockIndex], formData, this.Draft.Language);
      }
    }
  }

  async _prepareContext() {
    const catalogData = this.Document.Data.catalogs[this.Catalog];
    const recipeData = this.Document.Data.recipes[this.Recipe];
    const catalogChoices = Object.entries(this.Document.Data.catalogs).map(([catalogCode, entryData]) => ({
      Code: catalogCode, Name: GetEditorLabel(entryData.displayName, this.Draft.Language, catalogCode), Selected: catalogCode === this.Catalog
    }));
    const recipeChoices = this.Document.Data.recipes.map((entryData, recipeIndex) => ({
      Index: recipeIndex, Name: GetEditorLabel(entryData.displayName, this.Draft.Language, entryData.id), Selected: recipeIndex === this.Recipe
    }));
    const aliasChoices = [];
    const patternBlocks = (recipeData?.pattern ?? []).map((patternBlock, blockIndex) => {
      const blockFields = ReadEditorBlock(patternBlock);
      if (blockFields.Literal === true) blockFields.Text = GetEditorLabel(patternBlock.literal, this.Draft.Language);
      const blockChoices = [...NN_EDITOR_BLOCKS];
      if (blockFields.Advanced === true) blockChoices.push('advanced');
      const resultData = { ...blockFields, Index: blockIndex, Number: blockIndex + 1,
        Types: blockChoices.map(typeCode => ({ Code: typeCode, Label: 'nominaDialects.editor.' + typeCode, Selected: typeCode === blockFields.Type })),
        Catalogs: catalogChoices.map(choiceData => ({ ...choiceData, Selected: choiceData.Code === blockFields.Key })),
        Recipes: this.Document.Data.recipes.map(entryData => ({ Code: entryData.id, Selected: entryData.id === blockFields.Key })),
        Aliases: aliasChoices.map(aliasName => ({ Code: aliasName, Selected: aliasName === blockFields.Ref })),
        Transforms: ['', 'genderAdapt', 'demonym', 'genitive', 'possessive'].map(transformName => ({ Code: transformName, Label: 'nominaDialects.editor.' + transformName, Selected: transformName === blockFields.Transform })) };
      if (typeof patternBlock.as === 'string' && patternBlock.as.length > 0) aliasChoices.push(patternBlock.as);
      return resultData;
    });
    return { Document: this.Document, Catalogs: catalogChoices, Recipes: recipeChoices,
      Catalog: catalogData, Catalogcode: this.Catalog, Catalogname: GetEditorLabel(catalogData?.displayName, this.Draft.Language),
      Entries: (catalogData?.items ?? []).map((catalogItem, rowIndex) => ({ Index: rowIndex,
        Text: GetEditorLabel(catalogItem.t, this.Draft.Language), Tags: (catalogItem.tags ?? []).join(', '),
        Kinds: (catalogItem.kinds ?? []).join(', '), Weight: catalogItem.w ?? 1,
        Gender: catalogItem.gram?.[this.Draft.Language]?.gender ?? '', Article: catalogItem.gram?.[this.Draft.Language]?.article ?? '' })),
      Recipe: recipeData, Recipename: GetEditorLabel(recipeData?.displayName, this.Draft.Language), Blocks: patternBlocks,
      Transforms: [...new Set([...NN_EDITOR_TRANSFORMS, ...(recipeData?.post ?? [])])].map(transformName => {
        let transformLabel = transformName;
        if (NN_EDITOR_TRANSFORMS.includes(transformName) === true) transformLabel = 'nominaDialects.editor.' + transformName;
        return { Code: transformName, Label: transformLabel, Checked: recipeData?.post?.includes(transformName) === true };
      }),
      Bulk: this.Bulk, Issue: this.Issue, Example: this.Example, Busy: this.Busy,
      Json: JSON.stringify(this.Document.Data, null, 2) };
  }

  _onRender(context, options) {
    super._onRender(context, options);
    this.element.querySelector('[data-catalog-choice]')?.addEventListener('change', async event => {
      this.CaptureEditor(); this.Catalog = event.target.value; this.Bulk = ''; await this.render({ force: true });
    });
    this.element.querySelector('[data-recipe-choice]')?.addEventListener('change', async event => {
      this.CaptureEditor(); this.Recipe = Number(event.target.value); await this.render({ force: true });
    });
    for (const inputElement of this.element.querySelectorAll('[data-block-type]')) {
      inputElement.addEventListener('change', async () => { this.CaptureEditor(); await this.render({ force: true }); });
    }
    for (const inputElement of this.element.querySelectorAll('input, select, textarea')) {
      inputElement.addEventListener('input', () => {
        this.InvalidatePreview();
      });
    }
  }

  InvalidatePreview() {
    this.Revision++;
    this.Example = '';
    const previewElement = this.element?.querySelector('[data-recipe-example]');
    if (previewElement !== null && previewElement !== undefined) previewElement.textContent = '';
  }

  SetEditorIssue() {
    this.Issue = game.i18n.localize('nominaDialects.editor.invalid');
    // this.Issue = game.i18n.localize('Check category and catalog codes, entries, aliases, filters and recipe references.');
  }

  static async AddCatalog() {
    this.CaptureEditor(); this.InvalidatePreview();
    const catalogCode = this.ReadField('Newcatalog').trim();
    if (IsEditorCode(catalogCode) === false || this.Document.Data.catalogs[catalogCode] !== undefined) this.SetEditorIssue();
    else {
      this.Document.Data.catalogs[catalogCode] = { displayName: { [this.Draft.Language]: catalogCode }, hidden: true, items: [] };
      this.Catalog = catalogCode; this.Bulk = ''; this.Issue = '';
    }
    await this.render({ force: true });
  }

  static async RemoveCatalog() {
    this.CaptureEditor(); this.InvalidatePreview();
    if (this.Catalog === this.Document.Code) this.SetEditorIssue();
    else {
      delete this.Document.Data.catalogs[this.Catalog];
      this.Catalog = Object.keys(this.Document.Data.catalogs)[0]; this.Bulk = ''; this.Issue = '';
    }
    await this.render({ force: true });
  }

  static async AddEntries() {
    this.CaptureEditor(); this.InvalidatePreview();
    const catalogData = this.Document.Data.catalogs[this.Catalog];
    if (catalogData === undefined) return;
    const entryLines = this.Bulk.split(/\r?\n/).map(entryText => entryText.trim()).filter(entryText => entryText.length > 0);
    if (entryLines.length === 0) entryLines.push('');
    for (const entryText of entryLines) catalogData.items.push({ t: { [this.Draft.Language]: entryText }, w: 1, attrs: { folk: this.Draft.Folk } });
    this.Bulk = ''; await this.render({ force: true });
  }

  static async RemoveEntry(event, targetElement) {
    this.CaptureEditor(); this.InvalidatePreview();
    this.Document.Data.catalogs[this.Catalog].items.splice(Number(targetElement.dataset.index), 1);
    await this.render({ force: true });
  }

  static async AddRecipe() {
    this.CaptureEditor(); this.InvalidatePreview();
    let recipeNumber = this.Document.Data.recipes.length + 1;
    const recipePrefix = `wizard_${this.Draft.Folk}_${this.Document.Code}_part_`;
    while (this.Document.Data.recipes.some(recipeData => recipeData.id === recipePrefix + recipeNumber) === true) recipeNumber++;
    this.Document.Data.recipes.push({ id: recipePrefix + recipeNumber, pattern: [], post: ['TrimSpaces', 'CollapseSpaces'] });
    this.Recipe = this.Document.Data.recipes.length - 1;
    await this.render({ force: true });
  }

  static async RemoveRecipe() {
    this.CaptureEditor(); this.InvalidatePreview(); this.Document.Data.recipes.splice(this.Recipe, 1); this.Recipe = 0;
    await this.render({ force: true });
  }

  static async AddBlock() {
    this.CaptureEditor(); this.InvalidatePreview();
    this.Document.Data.recipes[this.Recipe]?.pattern.push({ literal: ' ' });
    await this.render({ force: true });
  }

  static async RemoveBlock(event, targetElement) {
    this.CaptureEditor(); this.InvalidatePreview(); this.Document.Data.recipes[this.Recipe].pattern.splice(Number(targetElement.dataset.index), 1);
    await this.render({ force: true });
  }

  static async MoveBlock(event, targetElement) {
    this.CaptureEditor(); this.InvalidatePreview();
    const patternBlocks = this.Document.Data.recipes[this.Recipe].pattern;
    const blockIndex = Number(targetElement.dataset.index);
    const targetIndex = blockIndex + Number(targetElement.dataset.direction);
    if (targetIndex >= 0 && targetIndex < patternBlocks.length) {
      [patternBlocks[blockIndex], patternBlocks[targetIndex]] = [patternBlocks[targetIndex], patternBlocks[blockIndex]];
    }
    await this.render({ force: true });
  }

  BuildEditorDraft() {
    const ruleData = BuildEditorRules(this.Document, this.Draft.Folk);
    return { ...this.Draft, Category: this.Document.Code, Categoryname: this.Document.Name, Rules: JSON.stringify(ruleData, null, 2) };
  }

  static async PreviewRule() {
    this.CaptureEditor(); this.Example = ''; this.Issue = ''; this.Busy = true;
    const previewRevision = this.Revision;
    try {
      const datasetEntry = BuildJsonDataset(this.BuildEditorDraft());
      const previewEngine = new Engine(); previewEngine.loadPackage(datasetEntry.Package);
      const recipeId = datasetEntry.Package.recipes[this.Recipe].id;
      const resultData = await previewEngine.generate(datasetEntry.Package.package.code, {
        locale: this.Draft.Language, folk: this.Draft.Folk, recipes: [recipeId], n: 1
      });
      if (resultData.suggestions.length === 0) throw new Error('preview');
      if (previewRevision === this.Revision) this.Example = resultData.suggestions[0].text;
    } catch { this.SetEditorIssue(); }
    finally { this.Busy = false; }
    if (previewRevision !== this.Revision) this.CaptureEditor();
    await this.render({ force: true });
  }

  static async ApplyRules() {
    this.CaptureEditor();
    try {
      const updatedDraft = this.BuildEditorDraft();
      BuildJsonDataset(updatedDraft);
      await this.Apply(updatedDraft);
      await this.close();
    } catch { this.SetEditorIssue(); await this.render({ force: true }); }
  }
}
