import { BuildJsonDataset, BuildJsonExport, ValidateJsonDraft, JsonBuilderError } from '../core/json-builder.js';
import { CodeCombobox } from '../components/code-combobox.js';
import { GetWizardFolks } from '../core/wizard-folks.js';
import { RecipeEditorApp } from './recipe-editor-app.js';
import { ReadJsonRules } from '../core/json-rules.js';
import { Engine } from '../core/engine.js';
import { ReadJsonImports } from '../core/json-importer.js';
import { GetSourceFolder, ReadSourceIndex } from '../core/name-sources.js';
import { getGlobalDataManager } from '../core/data-manager.js';
import { CreateJsonArchive } from '../utils/json-archive.js';
import { NN_WIZARD_SETTINGS } from '../settings/settings.js';
import { logError } from '../utils/logger.js';

const NN_CATEGORY_CODES = ['names', 'firstnames', 'surnames', 'titles', 'nicknames', 'settlements', 'taverns', 'ships', 'shops', 'books'];
const NN_FIELD_LABELS = {
  Rules: 'nominaDialects.wizard.rules', Language: 'nominaDialects.wizard.language', Species: 'nominaDialects.wizard.species', Speciesname: 'nominaDialects.wizard.speciesName',
  Folk: 'nominaDialects.wizard.folk', Folkname: 'nominaDialects.wizard.folkName', Category: 'nominaDialects.wizard.category',
  Categoryname: 'nominaDialects.wizard.categoryName', Entries: 'nominaDialects.wizard.entries', Gender: 'nominaDialects.wizard.gender', Index: 'nominaDialects.wizard.index', Import: 'nominaDialects.wizard.importFiles'
};

export class JsonBuilderApp extends foundry.applications.api.HandlebarsApplicationMixin(foundry.applications.api.ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: 'nd-nomina-json-builder', classes: ['nd-nomina-json-builder'],
    window: { title: 'nominaDialects.wizard.title', resizable: true },
    position: { width: 780, height: 760 },
    actions: { nextStep: JsonBuilderApp.NextStep, previousStep: JsonBuilderApp.PreviousStep,
      addDataset: JsonBuilderApp.AddDataset, downloadArchive: JsonBuilderApp.DownloadArchive,
      downloadFile: JsonBuilderApp.DownloadFile, retryIndex: JsonBuilderApp.RetryIndex,
      reviewBasket: JsonBuilderApp.ReviewBasket, removeDataset: JsonBuilderApp.RemoveDataset,
      openFiles: JsonBuilderApp.OpenFiles, editDataset: JsonBuilderApp.EditDataset,
      editRecipe: JsonBuilderApp.EditRecipe, createRules: JsonBuilderApp.CreateRules, openRules: JsonBuilderApp.OpenRules, downloadRules: JsonBuilderApp.DownloadRules }
  };

  static PARTS = { content: { template: 'modules/nomina-dialects/templates/json-builder.hbs' } };

  constructor(options = {}) {
    super(options);
    this.Draft = { ...NN_WIZARD_SETTINGS.Defaults };
    this.Draft.Language = game.i18n.lang;
    if (/^[a-z]{2,3}$/.test(this.Draft.Language) === false) this.Draft.Language = 'en';
    this.Draft.Folkname = game.i18n.localize('nominaDialects.folk.default');
    // this.Draft.Folkname = game.i18n.localize('Standard');
    this.Draft.Categoryname = game.i18n.localize('nominaDialects.wizard.categories.names');
    // this.Draft.Categoryname = game.i18n.localize('Person names');
    this.Step = 1;
    this.Index = null;
    this.Basket = [];
    this.Output = null;
    this.Issues = [];
    this.Loadfailed = false;
    this.Busy = false;
    this.Example = '';
    this.Reviewbasket = false;
    this.Sourcefolder = GetSourceFolder();
    this.Initiallanguage = this.Draft.Language;
    this.Initialspecies = this.Draft.Species;
    this.Sourceinitialized = false;
  }

  /* Fetch the actual module index so exports preserve file references from other modules/data authors. */
  async ReadSourceIndex() {
    let sourceIndex;
    try { sourceIndex = await ReadSourceIndex(this.Sourcefolder); }
    catch { throw new JsonBuilderError([{ Field: 'Index', Key: 'sourceError' }]); }
    // Validate even before the first dataset has been entered.
    BuildJsonExport([], sourceIndex);
    return sourceIndex;
  }

  /* Keep field values when replacing a wizard step. Fields absent from a step remain intact. */
  CaptureDraft() {
    for (const fieldName of Object.keys(NN_WIZARD_SETTINGS.Defaults)) {
      const inputElement = this.element?.querySelector(`[name="${fieldName}"]`);
      if (inputElement !== null && inputElement !== undefined) this.Draft[fieldName] = inputElement.value;
    }
  }

  GetDraftList() {
    if (this.Reviewbasket === true) return [...this.Basket];
    return [...this.Basket, this.Draft];
  }

  SetIssues(errorValue) {
    let validationIssues = [{ Field: 'Index', Key: 'sourceError' }];
    if (errorValue instanceof JsonBuilderError) validationIssues = errorValue.Issues;
    else logError('JSON wizard failed', errorValue);
    this.Issues = validationIssues.map(issueEntry => {
      const fieldLabel = game.i18n.localize(NN_FIELD_LABELS[issueEntry.Field]);
      // const fieldLabel = game.i18n.localize('Field');
      const issueLabel = game.i18n.localize(`nominaDialects.wizard.errors.${issueEntry.Key}`);
      // const issueLabel = game.i18n.localize('Please check this field.');
      return `${fieldLabel}: ${issueLabel}`;
    });
  }

  GetFolkChoices() {
    const dataManager = getGlobalDataManager();
    const loadedFolder = dataManager.Sourcefolder ?? GetSourceFolder();
    let loadedPackage;
    if (loadedFolder === this.Sourcefolder) {
      const packageCode = `${String(this.Draft.Species).trim().toLowerCase()}-${String(this.Draft.Language).trim().toLowerCase()}`;
      loadedPackage = dataManager.getPackage(packageCode)?.data;
    }
    return GetWizardFolks(this.Index, loadedPackage, this.Draft, this.Basket, game.i18n.lang);
  }

  // Prefer actual source data when UI-language defaults would offer no folks.
  // Explicitly entered custom codes survive a retry of the source index.
  ApplySourceDefaults() {
    if (this.Sourceinitialized === true) return;
    const languageChoices = new Set();
    for (const packageEntry of this.Index.packages) {
      for (const fileEntry of packageEntry.files ?? []) {
        if (fileEntry.enabled !== false) languageChoices.add(fileEntry.language);
      }
    }
    if (this.Draft.Language === this.Initiallanguage && languageChoices.size > 0 && languageChoices.has(this.Draft.Language) === false) {
      let sourceLanguage = [...languageChoices].sort()[0];
      if (languageChoices.has(this.Index.locales?.default) === true) sourceLanguage = this.Index.locales.default;
      this.Draft.Language = sourceLanguage;
    }
    let speciesChoices = this.Index.packages.filter(packageEntry => packageEntry.files?.some(fileEntry =>
      fileEntry.enabled !== false && fileEntry.language === this.Draft.Language) === true).map(packageEntry => packageEntry.species);
    if (speciesChoices.length === 0) speciesChoices = Object.keys(this.Index.species);
    if (this.Draft.Species === this.Initialspecies && speciesChoices.includes(this.Draft.Species) === false) {
      this.Draft.Species = speciesChoices[0] ?? this.Draft.Species;
    }
    this.Sourceinitialized = true;
  }

  // Refresh only dependent choices, leaving the active fields and entered text intact.
  RefreshFolkChoices() {
    this.CaptureDraft();
    const folkChoices = this.GetFolkChoices();
    const suggestionList = this.element.querySelector('#nn-wizard-folks');
    if (suggestionList !== null && suggestionList !== undefined) {
      const optionElements = folkChoices.map(folkChoice => {
        const optionElement = suggestionList.ownerDocument.createElement('option');
        optionElement.value = folkChoice.Code;
        optionElement.label = folkChoice.Name;
        return optionElement;
      });
      suggestionList.replaceChildren(...optionElements);
    }
    this.Comboboxes?.get('Folk')?.UpdateChoices(folkChoices);
  }

  async _prepareContext(options) {
    if (this.Index === null && this.Loadfailed === false) {
      try {
        this.Index = await this.ReadSourceIndex();
        this.ApplySourceDefaults();
        const initialLabels = this.Index.species[this.Draft.Species];
        if (initialLabels !== undefined && this.Draft.Speciesname.length === 0) this.Draft.Speciesname = initialLabels[game.i18n.lang] ?? initialLabels.en ?? Object.values(initialLabels)[0] ?? this.Draft.Species;
      } catch (errorValue) {
        this.Loadfailed = true;
        this.SetIssues(errorValue);
      }
    }
    if (this.Step === 3) {
      try {
        this.Output = BuildJsonExport(this.GetDraftList(), this.Index, this.Sourcefolder);
        // Preview in an isolated engine; loading the wizard does not register packages in the world.
        const currentDataset = this.Output.Datasets.at(-1);
        const previewEngine = new Engine();
        const previewPackage = structuredClone(currentDataset.Package);
        previewPackage.recipes = (previewPackage.recipes ?? []).filter(recipeEntry => recipeEntry.id !== currentDataset.Recipe);
        previewPackage.recipes.push(currentDataset.Preview);
        previewEngine.loadPackage(previewPackage);
        const previewResult = await previewEngine.generate(currentDataset.Package.package.code, {
          locale: currentDataset.Draft.Language, folk: currentDataset.Draft.Folk, recipes: [currentDataset.Recipe], n: 1
        });
        if (previewResult.suggestions.length === 0) throw new JsonBuilderError([{ Field: 'Entries', Key: 'previewFailed' }]);
        this.Example = previewResult.suggestions[0].text;
      } catch (errorValue) {
        this.SetIssues(errorValue);
        this.Step = 2;
        this.Output = null;
      }
    }
    const speciesChoices = Object.entries(this.Index?.species ?? {}).map(([speciesCode, speciesLabels]) => ({
      Code: speciesCode, Name: speciesLabels[game.i18n.lang] ?? speciesLabels.en ?? speciesCode
    }));
    const categoryChoices = NN_CATEGORY_CODES.map(categoryCode => {
      const categoryName = game.i18n.localize(`nominaDialects.wizard.categories.${categoryCode}`);
      // const categoryName = game.i18n.localize('Category');
      return { Code: categoryCode, Name: categoryName };
    });
    // Include installed and session categories, including custom categories imported by the user.
    const knownCategories = new Set(categoryChoices.map(categoryChoice => categoryChoice.Code));
    const loadedCategories = getGlobalDataManager().getCatalogs(`${this.Draft.Species}-${this.Draft.Language}`, game.i18n.lang);
    for (const categoryEntry of [...loadedCategories.map(categoryData => ({ Category: categoryData.code, Categoryname: categoryData.name })), ...this.Basket, this.Draft]) {
      if (knownCategories.has(categoryEntry.Category) === false) {
        categoryChoices.push({ Code: categoryEntry.Category, Name: categoryEntry.Categoryname });
        knownCategories.add(categoryEntry.Category);
      }
    }
    categoryChoices.sort((firstChoice, secondChoice) => firstChoice.Name.localeCompare(secondChoice.Name, game.i18n.lang));
    const folkChoices = this.GetFolkChoices();
    const languageChoices = new Set([this.Draft.Language]);
    for (const packageEntry of this.Index?.packages ?? []) {
      for (const fileEntry of packageEntry.files ?? []) languageChoices.add(fileEntry.language);
    }
    return { Draft: this.Draft, Metadata: this.Step === 1, Content: this.Step === 2, Review: this.Step === 3,
      Step: this.Step, Basket: this.Basket, Languages: [...languageChoices].sort(),
      Species: speciesChoices, Folks: folkChoices, Categories: categoryChoices,
      Composed: this.HasComposition(), Firstnames: ['names', 'firstnames'].includes(this.Draft.Category), Surnames: this.Draft.Category === 'names',
      Gendered: ['titles', 'nicknames'].includes(this.Draft.Category),
      Files: this.Output?.Files ?? [], Example: this.Example, Issues: this.Issues, Loadfailed: this.Loadfailed,
      Sourcefolder: this.Sourcefolder, Ready: this.Index !== null, Busy: this.Busy };
  }

  _onRender(context, options) {
    super._onRender(context, options);
    this.Comboboxes = new Map();
    this.element.querySelector('[data-import-files]')?.addEventListener('change', event => this.ImportFiles([...event.target.files]));
    this.element.querySelector('[data-import-rules]')?.addEventListener('change', event => this.ImportRules(event.target.files[0]));
    for (const inputElement of this.element.querySelectorAll('[data-label-target]')) {
      inputElement.addEventListener('change', () => {
        this.CaptureDraft();
        const labelElement = this.element.querySelector(`[name="${inputElement.dataset.labelTarget}"]`);
        const normalizedCode = inputElement.value.trim().toLowerCase();
        const suggestionElement = this.element.querySelector(`datalist#${inputElement.getAttribute('list') ?? inputElement.dataset.suggestionList} option[value="${CSS.escape(normalizedCode)}"]`);
        let displayName = normalizedCode;
        if (suggestionElement !== null) displayName = suggestionElement.label;
        labelElement.value = displayName;
        this.CaptureDraft();
      });
      this.Comboboxes.set(inputElement.name, new CodeCombobox(inputElement));
    }
    for (const fieldName of ['Language', 'Species']) {
      const inputElement = this.element.querySelector(`[name="${fieldName}"]`);
      inputElement?.addEventListener('input', () => this.RefreshFolkChoices());
      inputElement?.addEventListener('change', () => this.RefreshFolkChoices());
    }
  }

  /* Read local File objects atomically. Keep an existing draft in the basket so
   * opening files never discards names already entered in the wizard.
   */
  async ImportFiles(localFiles) {
    if (localFiles.length === 0 || this.Busy === true || this.Index === null) return;
    this.CaptureDraft();
    this.Busy = true;
    try {
      let fileContents;
      try {
        fileContents = await Promise.all(localFiles.map(async localFile => ({ Name: localFile.name, Content: await localFile.text() })));
      } catch {
        throw new JsonBuilderError([{ Field: 'Import', Key: 'readError' }]);
      }
      const importedDrafts = ReadJsonImports(fileContents, this.Index);
      this.CaptureDraft();
      const savedDrafts = [...this.Basket];
      if (this.HasEntries() === true) savedDrafts.push({ ...this.Draft });
      // Detect duplicate paths and invalid current drafts before changing state.
      BuildJsonExport([...savedDrafts, ...importedDrafts], this.Index, this.Sourcefolder);
      this.Draft = importedDrafts[0];
      this.Basket = [...savedDrafts, ...importedDrafts.slice(1)];
      this.Reviewbasket = false;
      this.Output = null;
      this.Step = 2;
      this.Issues = [];
    } catch (errorValue) {
      this.SetIssues(errorValue);
    } finally {
      this.Busy = false;
      await this.render({ force: true });
    }
  }

  /* Read a standalone rules file without discarding current entries or metadata. */
  async ImportRules(localFile) {
    if (localFile === undefined || this.Busy === true) return;
    this.CaptureDraft();
    try {
      const ruleText = (await localFile.text()).replace(/^\uFEFF/, '');
      const ruleData = ReadJsonRules(ruleText);
      if (ruleData === null) throw new Error('Rules required');
      this.Draft.Rules = JSON.stringify(ruleData, null, 2);
      this.Issues = [];
    } catch {
      this.SetIssues(new JsonBuilderError([{ Field: 'Rules', Key: 'invalidRules' }]));
    }
    await this.render({ force: true });
  }

  static OpenRules() { this.element.querySelector('[data-import-rules]')?.click(); }

  /* Offer the current dataset rules as an editable starting point. */
  static async CreateRules() {
    this.CaptureDraft();
    try {
      const datasetEntry = BuildJsonDataset({ ...this.Draft, Rules: '' });
      const packageData = datasetEntry.Package;
      this.Draft.Rules = JSON.stringify({ catalogs: packageData.package.wizardCategory === undefined ? undefined : packageData.catalogs, recipes: packageData.recipes, langRules: packageData.langRules, output: packageData.output }, null, 2);
      this.Issues = [];
    } catch (errorValue) { this.SetIssues(errorValue); }
    await this.render({ force: true });
  }

  /* Export rules independently for reuse with another compatible category. */
  static async DownloadRules() {
    this.CaptureDraft();
    try {
      const datasetEntry = BuildJsonDataset(this.Draft);
      const packageData = datasetEntry.Package;
      const ruleText = JSON.stringify({ catalogs: packageData.package.wizardCategory === undefined ? undefined : packageData.catalogs, recipes: packageData.recipes, langRules: packageData.langRules, output: packageData.output }, null, 2);
      foundry.utils.saveDataToFile(ruleText + '\n', 'application/json', 'nomina-rules.json');
      this.Issues = [];
    } catch (errorValue) { this.SetIssues(errorValue); }
    await this.render({ force: true });
  }

  HasComposition() {
    try { return ReadJsonRules(this.Draft.Rules)?.catalogs !== undefined; }
    catch { return false; }
  }

  /* Open a detached guided editor. Applying only replaces the active dataset;
   * closing the editor leaves the original draft and basket unchanged.
   */
  static async EditRecipe() {
    this.CaptureDraft();
    try {
      let packageData = this.Draft.Source?.Package ?? {};
      if (this.HasEntries() === true) packageData = BuildJsonDataset(this.Draft).Package;
      const loadedRules = getGlobalDataManager().getPackage(`${this.Draft.Species}-${this.Draft.Language}`)?.data.langRules;
      if (packageData.langRules === undefined && loadedRules !== undefined) packageData = { ...packageData, langRules: loadedRules };
      const originalDraft = this.Draft;
      const originalCodes = ['Language', 'Species', 'Folk', 'Category'].map(fieldName => this.Draft[fieldName]);
      const recipeEditor = new RecipeEditorApp(this.Draft, packageData, async updatedDraft => {
        this.CaptureDraft();
        if (this.Draft !== originalDraft || ['Language', 'Species', 'Folk', 'Category'].some((fieldName, fieldIndex) =>
          this.Draft[fieldName] !== originalCodes[fieldIndex]) === true) throw new Error('Active dataset changed');
        this.Draft = { ...this.Draft, Category: updatedDraft.Category, Categoryname: updatedDraft.Categoryname, Rules: updatedDraft.Rules };
        this.Step = 2; this.Output = null; this.Issues = [];
        await this.render({ force: true });
      });
      await recipeEditor.render({ force: true });
    } catch (errorValue) { this.SetIssues(errorValue); await this.render({ force: true }); }
  }

  HasEntries() {
    if (this.HasComposition() === true) return true;
    return ['Male', 'Female', 'Nonbinary', 'Surnames', 'Entries'].some(fieldName => this.Draft[fieldName].trim().length > 0);
  }

  static OpenFiles() { this.element.querySelector('[data-import-files]')?.click(); }

  /* Swap a saved dataset with the active draft, preserving even partial edits. */
  static async EditDataset(event, targetElement) {
    const datasetIndex = Number(targetElement.dataset.index);
    if (Number.isInteger(datasetIndex) === false || datasetIndex < 0 || datasetIndex >= this.Basket.length) return;
    this.CaptureDraft();
    const selectedDraft = this.Basket[datasetIndex];
    if (this.HasEntries() === true) this.Basket[datasetIndex] = { ...this.Draft };
    else this.Basket.splice(datasetIndex, 1);
    this.Draft = selectedDraft;
    this.Step = 2;
    this.Reviewbasket = false;
    this.Output = null;
    this.Issues = [];
    await this.render({ force: true });
  }

  static async NextStep() {
    this.Reviewbasket = false;
    this.CaptureDraft();
    const validationResult = ValidateJsonDraft(this.Draft, this.Step === 2);
    this.Issues = [];
    if (validationResult.Issues.length > 0) this.SetIssues(new JsonBuilderError(validationResult.Issues));
    else {
      this.Draft = validationResult.Draft;
      this.Step = Math.min(3, this.Step + 1);
    }
    await this.render({ force: true });
  }

  static async PreviousStep() {
    this.CaptureDraft();
    this.Issues = [];
    this.Step = Math.max(1, this.Step - 1);
    if (this.Reviewbasket === true) this.Step = 1;
    this.Reviewbasket = false;
    await this.render({ force: true });
  }

  static async AddDataset() {
    if (this.Output === null) return;
    // Reviewing saved files may leave an unfinished active dataset. Resume it
    // instead of clearing names that were deliberately excluded from the review.
    if (this.Reviewbasket === true && this.HasEntries() === true) {
      this.Output = null;
      this.Step = 1;
      this.Reviewbasket = false;
      this.Issues = [];
      await this.render({ force: true });
      return;
    }
    if (this.Reviewbasket === false) this.Basket.push({ ...this.Draft });
    for (const fieldName of ['Male', 'Female', 'Nonbinary', 'Surnames', 'Entries', 'Rules']) this.Draft[fieldName] = '';
    delete this.Draft.Source;
    this.Output = null;
    this.Step = 1;
    this.Reviewbasket = false;
    this.Issues = [];
    await this.render({ force: true });
  }

  /* Refresh the index immediately before downloading; all basket datasets share one merged index. */
  async DownloadExport(filePath = null) {
    if (this.Busy === true) return;
    this.Busy = true;
    try {
      const currentIndex = await this.ReadSourceIndex();
      this.Output = BuildJsonExport(this.GetDraftList(), currentIndex, this.Sourcefolder);
      if (filePath === null) {
        const archiveBytes = CreateJsonArchive(this.Output.Files);
        foundry.utils.saveDataToFile(archiveBytes, 'application/zip', `nomina-data-${this.Draft.Language}.zip`);
      } else {
        const requestedFile = this.Output.Files.find(exportFile => exportFile.Path === filePath);
        if (requestedFile === undefined) return;
        foundry.utils.saveDataToFile(requestedFile.Content, 'application/json', requestedFile.Path.split('/').at(-1));
      }
    } catch (errorValue) {
      this.SetIssues(errorValue);
      this.Busy = false;
      await this.render({ force: true });
    } finally {
      this.Busy = false;
    }
  }

  static async DownloadArchive() { await this.DownloadExport(); }
  static async DownloadFile(event, targetElement) { await this.DownloadExport(targetElement.dataset.file); }

  static async ReviewBasket() {
    if (this.Basket.length === 0) return;
    this.CaptureDraft();
    this.Reviewbasket = true;
    this.Step = 3;
    this.Issues = [];
    await this.render({ force: true });
  }

  static async RemoveDataset(event, targetElement) {
    const datasetIndex = Number(targetElement.dataset.index);
    if (Number.isInteger(datasetIndex) === false || datasetIndex < 0 || datasetIndex >= this.Basket.length) return;
    this.CaptureDraft();
    this.Basket.splice(datasetIndex, 1);
    if (this.Basket.length === 0 && this.Reviewbasket === true) {
      this.Reviewbasket = false;
      this.Step = 1;
    }
    this.Issues = [];
    await this.render({ force: true });
  }

  static async RetryIndex() {
    this.Loadfailed = false;
    this.Issues = [];
    await this.render({ force: true });
  }
}
