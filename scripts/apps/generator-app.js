/**
 * Names Generator App
 * Updated to use V4 API with dynamic recipe generation
 * Maintains old UI for gender and component selection
 */

import { ApplyNameChatPrivacy, GetNameClickActions, NN_FOLK_SETTINGS } from '../settings/settings.js';
import { getGlobalGenerator } from '../api/generator.js';
import { getHistoryManager } from '../core/history-manager.js';
import { getSupportedGenders, TEMPLATE_PATHS, CSS_CLASSES, MODULE_ID, DEFAULT_GENDER_COLORS } from '../shared/constants.js';
import { logDebug, logInfo, logWarn, logError } from '../utils/logger.js';
import { getUserFriendlyMessage, notifyError } from '../utils/error-helper.js';
import { NamesHistoryApp } from './history-app.js';
import { initializeEnhancedDropdowns } from '../components/enhanced-dropdown.js';
import { sanitizeHTML } from '../utils/sanitizer.js';
import { copyToClipboard } from '../utils/ui-helpers.js';
import { getTelemetry } from '../main.js';
import { GetPreparedNameSources, GetSourceFolder, RememberSourceFolder } from '../core/name-sources.js';

export class NamesGeneratorApp extends foundry.applications.api.HandlebarsApplicationMixin(foundry.applications.api.ApplicationV2) {
  constructor(options = {}) {
    super(options);
    this.generator = null;
    this.currentLanguage = null;
    this.currentSpecies = null;
    this.CurrentFolk = null;
    this.currentCategory = null; // Will use catalogs now
    this.generatedNames = [];
    this.nameGenders = new Map(); // Track gender for each name (for color coding)
    this.favoritedNames = new Set(); // Track favorited names
    this.supportedGenders = getSupportedGenders();
    this._isFirstRender = true; // Track first render to avoid infinite loop
    this.currentView = 'detailed'; // 'detailed' or 'simple'
    this.currentMode = 'components'; // 'components' or 'recipe'
    this.currentRecipe = null; // Currently selected recipe ID
    this.lastRecipeDefinition = ''; // Store last recipe definition for "selbst definieren"
    this.searchTerm = ''; // Current search filter
    this.Sourcebusy = false;
    this.Sourcehook = globalThis.Hooks?.on?.('nomina-dialects:sourceChanged', () => this.RefreshSource());
  }

  static DEFAULT_OPTIONS = {
    id: 'nd-names-generator', classes: [CSS_CLASSES.moduleApp],
    window: { title: 'nominaDialects.window-title', resizable: true },
    position: { width: 900, height: 800 }
  };

  static PARTS = { content: { template: TEMPLATE_PATHS.generator } };

  async _prepareContext(options) {
    return this.getData();
  }

  _onRender(context, options) {
    super._onRender(context, options);
    initializeEnhancedDropdowns(`#${this.id} select[data-enhanced]`);
    this.activateListeners($(this.element));
    if (this.currentSpecies !== null) this.UpdateFolkDropdown($(this.element));
  }

  async close(options) {
    if (this.Sourcehook !== undefined) globalThis.Hooks?.off?.('nomina-dialects:sourceChanged', this.Sourcehook);
    if (game.settings.get(MODULE_ID, "rememberSelections")) {
      await this._saveState();
    }
    return super.close(options);
  }

  async _saveState() {
    const html = $(this.element);
    if (!html?.length) return;

    await game.settings.set(MODULE_ID, "generatorLastLanguage", this.currentLanguage || "");
    await game.settings.set(MODULE_ID, "generatorLastSpecies", this.currentSpecies || "");
    await game.settings.set(MODULE_ID, NN_FOLK_SETTINGS.Generator.Key, this.CurrentFolk ?? "");
    await game.settings.set(MODULE_ID, "generatorLastCategory", this.currentCategory || "");

    // Save checked genders
    const genders = [];
    html.find('input[name^="nd-names-gender-"]:checked').each(function () {
      genders.push(this.name.replace('nd-names-gender-', ''));
    });
    await game.settings.set(MODULE_ID, "generatorLastGenders", genders);

    // Save checked components
    const components = [];
    for (const comp of ['firstname', 'surname', 'title', 'nickname']) {
      if (html.find(`input[name="nd-names-include-${comp}"]:checked`).length) {
        components.push(comp);
      }
    }
    await game.settings.set(MODULE_ID, "generatorLastComponents", components);

    // Save mode, count, view
    await game.settings.set(MODULE_ID, "generatorLastMode", this.currentMode || "components");
    await game.settings.set(MODULE_ID, "generatorLastCount", parseInt(html.find('#nd-names-count-input').val()) || 5);

    const activeView = html.find('.nd-names-module-toggle-btn.active').data('view');
    await game.settings.set(MODULE_ID, "generatorLastView", activeView || "detailed");

    logDebug('Generator state saved on close');
  }

  async getData() {
    if (!this.generator) {
      this.generator = getGlobalGenerator();
      await this.generator.initialize();
    }

    // Set default language if not set
    if (!this.currentLanguage) {
      this.currentLanguage = this._getFoundryLanguage();
    }

    // Get available data
    const languages = await this.generator.getAvailableLanguages();
    const species = this.currentLanguage
      ? await this.generator.getAvailableSpecies(this.currentLanguage)
      : [];

    // Get catalogs (categories) for current package
    let categories = [];
    if (this.currentLanguage && this.currentSpecies) {
      const packageCode = `${this.currentSpecies}-${this.currentLanguage}`;
      const catalogs = await this.generator.getAvailableCatalogs(packageCode, this.currentLanguage, this.CurrentFolk);

      // Catalogs already come as { code, name } objects
      // Template checks for length property, so we add it
      categories = [{
        length: catalogs.length, // Add length for template check
        groupLabel: game.i18n.localize("nominaDialects.categories") || "Categories",
        items: catalogs // Already in the right format
      }];
    }

    // Get default name count from settings
    const defaultNameCount = game.settings.get(MODULE_ID, "defaultNameCount") || 5;
    const folkChoices = await this.generator.GetAvailableFolks(this.currentLanguage, this.currentSpecies);
    const sourceChoices = await GetPreparedNameSources();

    return {
      Sources: sourceChoices, Sourcebusy: this.Sourcebusy,
      languages: languages.map(code => ({ code, name: code.toUpperCase() })),
      species, // Already contains { code, name } objects with localized names
      categories,
      folks: folkChoices.map(folkChoice => ({ ...folkChoice, Selected: folkChoice.Code === this.CurrentFolk })),
      defaultLanguage: this.currentLanguage,
      defaultSpecies: this.currentSpecies,
      defaultCategory: this.currentCategory,
      defaultNameCount: defaultNameCount,
      isLoading: false,
      isLoaded: true,
      supportedGenders: this.supportedGenders
    };
  }

  _capitalizeSpecies(species) {
    return species.charAt(0).toUpperCase() + species.slice(1);
  }

  /**
   * Apply preselection to language dropdown
   * (Placeholders are now auto-localized via placeholderI18n in data-enhanced)
   */
  _updateEnhancedDropdownOptions(html) {
    // Language dropdown - preselect default content language
    const languageDropdown = html.find('#nd-names-language-select')[0]?.nextSibling?._enhancedDropdown;
    if (languageDropdown) {
      // Set preselect to default content language if not already set
      if (!languageDropdown.selectedValues && this.currentLanguage) {
        languageDropdown.options.preselect = this.currentLanguage;
        languageDropdown.loadItems(); // Reload to apply preselect
      }

      languageDropdown.updateDisplay();
    }
  }

  activateListeners(html) {
    html.find('#nd-names-source-select').change(event => this.ChangeSource(event.target.value, html));
    // Telemetry ping (once per session per view)
    getTelemetry()?.send('generator', {
      contentLanguage: this.currentLanguage ?? '',
    });

    // Set generate button placement from settings
    const buttonPlacement = game.settings.get(MODULE_ID, "generateButtonPlacement") || "legacy";
    // Use filter() for root element, find() for children - try both
    const form = html.hasClass('nd-names-module-form') ? html : html.find('.nd-names-module-form');
    form.attr('data-generate-btn-placement', buttonPlacement);

    // Hide view toggle initially (will be shown only when there's metadata)
    html.find('.nd-names-module-view-toggle').hide();

    // Update enhanced dropdown options after they are initialized
    setTimeout(() => {
      this._updateEnhancedDropdownOptions(html);
    }, 50);

    // Language change
    html.find('#nd-names-language-select').change(async (ev) => {
      this.currentLanguage = ev.target.value;
      this.currentSpecies = null;
      this.currentCategory = null;
      this.CurrentFolk = null;
      this.generatedNames = [];
      this.nameGenders.clear();
      await this._updateSpeciesDropdown(html);
      await this.UpdateFolkDropdown(html);
      await this._updateCategoriesDropdown(html);
    });

    // Species change
    html.find('#nd-names-species-select').change(async (ev) => {
      this.currentSpecies = ev.target.value;
      this.currentCategory = null;
      this.CurrentFolk = null;
      this.generatedNames = [];
      this.nameGenders.clear();
      await this.UpdateFolkDropdown(html);
      await this._updateCategoriesDropdown(html);
    });

    html.find('#nd-names-folk-select').change(async (event) => {
      this.CurrentFolk = event.target.value;
      this.generatedNames = [];
      this.nameGenders.clear();
      await this._updateCategoriesDropdown(html);
    });

    // Category change
    html.find('#nd-names-category-select').change(async (ev) => {
      this.currentCategory = ev.target.value;
      this.nameGenders.clear();
      await this._updateComponentsPanel(html);
    });

    // Generate buttons (all three placements)
    html.find('.nd-names-module-generate-btn').click(async (ev) => {
      ev.preventDefault();
      await this._onGenerateName(html);
    });

    // Copy all names
    html.find('#nd-names-copy-btn').click(async (ev) => {
      ev.preventDefault();
      await this._onCopyNames(html);
    });

    // Clear results
    html.find('#nd-names-clear-btn').click((ev) => {
      ev.preventDefault();
      this._onClearResult(html);
    });

    // History button
    html.find('#nd-names-history-btn').click((ev) => {
      ev.preventDefault();
      new NamesHistoryApp().render(true);
    });

    // View toggle buttons
    html.find('.nd-names-module-toggle-btn').click((ev) => {
      ev.preventDefault();
      const btn = $(ev.currentTarget);
      const view = btn.data('view');

      if (view === this.currentView) return; // Already in this view

      this.currentView = view;

      // Update button states
      html.find('.nd-names-module-toggle-btn').removeClass('active');
      btn.addClass('active');

      // Update result display
      this._updateResultDisplay(html);

      logDebug(`View switched to: ${view}`);
    });

    // Mode toggle buttons (Components vs Recipe)
    html.find('.nd-names-module-mode-btn').click((ev) => {
      ev.preventDefault();
      const btn = $(ev.currentTarget);
      const mode = btn.data('mode');

      if (mode === this.currentMode) return; // Already in this mode

      this.currentMode = mode;

      // Update button states
      html.find('.nd-names-module-mode-btn').removeClass('active');
      btn.addClass('active');

      // Toggle content visibility
      if (mode === 'recipe') {
        html.find('.nd-names-module-components-content').hide();
        html.find('.nd-names-module-recipe-content').show();
        this._updateRecipeDropdown(html);
      } else {
        html.find('.nd-names-module-recipe-content').hide();
        html.find('.nd-names-module-components-content').show();
      }

      logDebug(`Mode switched to: ${mode}`);
    });

    // Recipe dropdown change
    html.find('#nd-names-recipe-select').change(async (ev) => {
      const recipeId = ev.target.value;
      this.currentRecipe = recipeId;
      await this._onRecipeSelected(html, recipeId);
    });

    // Recipe copy button
    html.find('#nd-names-recipe-copy-btn').click(async (ev) => {
      ev.preventDefault();
      await this._onCopyRecipe(html);
    });

    // Recipe clear button
    html.find('#nd-names-recipe-clear-btn').click((ev) => {
      ev.preventDefault();
      this._onClearRecipe(html);
    });

    // Recipe seed randomize button
    html.find('#nd-names-recipe-randomize-seed').click((ev) => {
      ev.preventDefault();
      this._onRandomizeSeed(html);
    });

    // Delegate both gestures so newly generated cards work in either result view.
    html.find('#nd-names-result-display').on('click contextmenu',
      '.nd-names-module-generated-name, .nd-names-module-simple-name', async (clickEvent) => {
        if ($(clickEvent.target).closest('.favorite-toggle').length > 0) return;
        const nameElement = $(clickEvent.currentTarget);
        const nameText = clickEvent.currentTarget.dataset.name;
        if (typeof nameText !== 'string' || nameText.length === 0) return;
        await this.HandleNameClick(clickEvent, nameText, nameElement);
      });

    // Search input
    html.find('#nd-names-search-input').on('input', (ev) => {
      this._onSearchInput(ev, html);
    });

    // Toggle favorite (both views)
    html.find('#nd-names-result-display').on('click', '.favorite-toggle', (ev) => {
      ev.stopPropagation(); // Prevent copy action
      const btn = $(ev.currentTarget);
      const nameEl = btn.closest('.nd-names-module-generated-name, .nd-names-module-simple-name');
      const name = nameEl.data('name');

      if (this.favoritedNames.has(name)) {
        this.favoritedNames.delete(name);
        btn.removeClass('active');
        nameEl.removeClass('favorited');
      } else {
        this.favoritedNames.add(name);
        btn.addClass('active');
        nameEl.addClass('favorited');
      }

      logDebug(`Toggled favorite for: ${name}. Total favorites: ${this.favoritedNames.size}`);
    });

    // Component checkboxes - update format field and toggle selected class
    html.find('input[name^="nd-names-include-"]').change((ev) => {
      const checkbox = $(ev.currentTarget);
      const label = checkbox.closest('.nd-names-module-checkbox-item');

      if (checkbox.is(':checked')) {
        label.addClass('selected');
      } else {
        label.removeClass('selected');
      }

      this._updateFormatField(html);
    });

    // All checkboxes - toggle selected class on checkbox container
    html.on('change', '.nd-names-module-checkbox-item input[type="checkbox"]', (ev) => {
      const checkbox = $(ev.currentTarget);
      const label = checkbox.closest('.nd-names-module-checkbox-item');

      if (checkbox.is(':checked')) {
        label.addClass('selected');
      } else {
        label.removeClass('selected');
      }
    });

    // Restore state only on first render
    if (this._isFirstRender) {
      this._isFirstRender = false;
      setTimeout(() => {
        this._restoreState(html);
      }, 100);
    }
  }

  /* Discard generated results and revalidate saved filters after a source commit.
   * renderWindow=false lets the initiating dropdown finish its own busy state.
   */
  async RefreshSource(renderWindow = true) {
    this.currentLanguage = null;
    this.currentSpecies = null;
    this.CurrentFolk = null;
    this.currentCategory = null;
    this.currentRecipe = null;
    this.lastRecipeDefinition = '';
    this.generatedNames = [];
    this.nameGenders.clear();
    this.favoritedNames.clear();
    this._isFirstRender = true;
    if (renderWindow === true && this.rendered === true && this.Sourcebusy === false) await this.render({ force: true });
  }

  async ChangeSource(folderName, html) {
    if (this.Sourcebusy === true) return;
    this.Sourcebusy = true;
    const sourceSelect = html.find('#nd-names-source-select');
    sourceSelect.prop('disabled', true);
    html.find('.nd-names-module-generate-btn').prop('disabled', true);
    let sourceChanged = false;
    try {
      await this.generator.dataManager.SwitchSource(folderName);
      await RememberSourceFolder(folderName).catch(error => logError('Could not remember name folder', error));
      await this.RefreshSource(false);
      sourceChanged = true;
    } catch (errorValue) {
      logError('Could not switch name folder', errorValue);
      ui.notifications.error(game.i18n.localize('nominaDialects.sources.loadFailed'));
      // ui.notifications.error(game.i18n.localize('The name folder could not be loaded. The previous selection remains active.'));
    } finally {
      this.Sourcebusy = false;
      if (sourceChanged === true) await this.render({ force: true });
      else {
        sourceSelect.prop('disabled', false).val(GetSourceFolder());
        this._syncEnhancedDropdown(sourceSelect, GetSourceFolder());
        await this._updateComponentsPanel(html);
      }
    }
  }

  async _updateSpeciesDropdown(html) {
    const speciesSelect = html.find('#nd-names-species-select');
    const species = this.currentLanguage
      ? await this.generator.getAvailableSpecies(this.currentLanguage)
      : [];

    // Get the native select element
    const nativeSelect = speciesSelect[0];

    // Update native select
    speciesSelect.empty();
    speciesSelect.append('<option value=""></option>'); // Empty placeholder option

    // Species is now array of { code, name } objects with localized names
    for (const item of species) {
      speciesSelect.append(`<option value="${sanitizeHTML(item.code)}">${sanitizeHTML(item.name)}</option>`);
    }

    // If enhanced dropdown exists, reload its items
    const container = nativeSelect.nextSibling;
    if (container && container._enhancedDropdown) {
      container._enhancedDropdown.loadItems();
    }
  }

  /* Refresh the folk selector after a species/language change and discard stale choices. */
  async UpdateFolkDropdown(html, preferredFolk = this.CurrentFolk) {
    const folkSelect = html.find('#nd-names-folk-select');
    const selectedLanguage = this.currentLanguage;
    const selectedSpecies = this.currentSpecies;
    const folkChoices = await this.generator.GetAvailableFolks(selectedLanguage, selectedSpecies);
    if (this.currentLanguage !== selectedLanguage || this.currentSpecies !== selectedSpecies) return;
    folkSelect.empty();
    for (const folkChoice of folkChoices) {
      const optionElement = document.createElement('option');
      optionElement.value = folkChoice.Code;
      optionElement.textContent = folkChoice.Name;
      folkSelect.append(optionElement);
    }
    this.CurrentFolk = null;
    if (folkChoices.length > 0) this.CurrentFolk = folkChoices[0].Code;
    if (folkChoices.some(folkChoice => folkChoice.Code === preferredFolk) === true) this.CurrentFolk = preferredFolk;
    folkSelect.val(this.CurrentFolk).prop('disabled', folkChoices.length === 0);
    const enhancedDropdown = folkSelect[0]?._enhancedDropdown ?? folkSelect[0]?.nextSibling?._enhancedDropdown;
    if (enhancedDropdown !== undefined) {
      enhancedDropdown.loadItems();
      enhancedDropdown._updateDependencyState();
      if (folkChoices.length === 0) enhancedDropdown.disable();
    }
  }

  async _updateCategoriesDropdown(html) {
    const categorySelect = html.find('#nd-names-category-select');
    const nativeSelect = categorySelect[0];

    categorySelect.empty();
    categorySelect.append('<option value=""></option>'); // Empty placeholder option

    if (this.currentLanguage && this.currentSpecies) {
      const packageCode = `${this.currentSpecies}-${this.currentLanguage}`;
      const catalogs = await this.generator.getAvailableCatalogs(packageCode, this.currentLanguage, this.CurrentFolk);

      if (catalogs && catalogs.length > 0) {
        for (const catalog of catalogs) {
          // Catalog is already an object with { code, name } where name is localized
          categorySelect.append(`<option value="${sanitizeHTML(catalog.code)}" class="nd-names-category-item">${sanitizeHTML(catalog.name)}</option>`);
        }
      }
    }

    // Keep a valid category selected when switching folks; clear unavailable selections.
    const selectedOptions = Array.from(nativeSelect.options).map(optionElement => optionElement.value);
    if (selectedOptions.includes(this.currentCategory) === false) this.currentCategory = '';
    categorySelect.val(this.currentCategory);

    // If enhanced dropdown exists, reload its items
    const container = nativeSelect.nextSibling;
    if (container && container._enhancedDropdown) {
      container._enhancedDropdown.loadItems();
    }

    await this._updateComponentsPanel(html);
  }

  async _updateComponentsPanel(html) {
    const componentsSection = html.find('.nd-names-module-components-section');
    const genderSection = html.find('.nd-names-module-gender-section');
    const subcategorySection = html.find('.nd-names-module-subcategory-section');
    const generateBtn = html.find('.nd-names-module-generate-btn');

    logDebug(`_updateComponentsPanel called for category: ${this.currentCategory}`);

    // Show gender and components sections for person name catalogs
    if (this.currentCategory === 'firstnames' || this.currentCategory === 'surnames' ||
        this.currentCategory === 'titles' || this.currentCategory === 'nicknames' ||
        this.currentCategory === 'names') {
      logDebug('Showing gender/components sections');
      genderSection.show();
      componentsSection.show();
      subcategorySection.hide();

      // Always refresh gender checkboxes when species changes to update nonbinary availability
      this._fillGenderCheckboxes(html);
      this.RefreshPersonComponents(html);

      // Update format field based on current component selection
      this._updateFormatField(html);

      // Enable generate button
      generateBtn.prop('disabled', false);
    } else if (this.currentCategory) {
      // For other catalogs, show collections if available
      logDebug('Checking for collections...');
      genderSection.hide();
      componentsSection.hide();

      // Check if collections are available
      const packageCode = `${this.currentSpecies}-${this.currentLanguage}`;
      logDebug(`Package code: ${packageCode}, Category: ${this.currentCategory}`);

      const collections = await this._getCollectionsForCatalog(packageCode, this.currentCategory);
      logDebug(`Found ${collections ? collections.length : 0} collections`);

      if (collections && collections.length > 0) {
        logDebug('Showing collections section with', collections);
        subcategorySection.show();
        await this._fillCollectionCheckboxes(html, collections);
      } else {
        logDebug('No collections found, hiding section');
        subcategorySection.hide();
      }

      // Enable generate button when category is selected
      generateBtn.prop('disabled', false);
    } else {
      logDebug('No category selected, hiding all sections');
      genderSection.hide();
      componentsSection.hide();
      subcategorySection.hide();

      // Disable generate button when no category selected
      generateBtn.prop('disabled', true);
    }
  }

  _fillGenderCheckboxes(html) {
    const genderContainer = html.find('#nd-gender-checkboxes-container');
    genderContainer.empty();
    const personAvailability = this.generator.GetPersonAvailability(`${this.currentSpecies}-${this.currentLanguage}`, this.CurrentFolk);

    for (const gender of this.supportedGenders) {
      // Sparse wizard packages may contain just one gender. Offer only choices
      // actually available in this folk, intersected with the module preference.
      if (personAvailability.Genders.includes(gender) === false) continue;

      const label = sanitizeHTML(game.i18n.localize(`nominaDialects.gender.${gender}`) || gender);
      const checkbox = `
        <label class="nd-names-module-checkbox-item selected">
          <input type="checkbox" name="nd-names-gender-${sanitizeHTML(gender)}" checked>
          <span class="nd-names-module-checkmark"></span>
          ${label}
        </label>
      `;
      genderContainer.append(checkbox);
    }
  }

  /* Disable missing optional components instead of requesting impossible SELECTs. */
  RefreshPersonComponents(html) {
    const personAvailability = this.generator.GetPersonAvailability(`${this.currentSpecies}-${this.currentLanguage}`, this.CurrentFolk);
    let checkedComponents = 0;
    for (const componentCode of ['firstname', 'surname', 'title', 'nickname']) {
      const componentInput = html.find(`input[name="nd-names-include-${componentCode}"]`);
      const componentAvailable = personAvailability.Components.includes(componentCode);
      componentInput.prop('disabled', componentAvailable === false);
      if (componentAvailable === false) componentInput.prop('checked', false);
      if (componentInput.is(':checked') === true) checkedComponents++;
      componentInput.closest('.nd-names-module-checkbox-item').toggleClass('selected', componentInput.is(':checked'));
    }
    if (checkedComponents === 0 && personAvailability.Components.length > 0) {
      const defaultComponent = personAvailability.Components[0];
      const defaultInput = html.find(`input[name="nd-names-include-${defaultComponent}"]`);
      defaultInput.prop('checked', true).closest('.nd-names-module-checkbox-item').addClass('selected');
    }
  }

  /**
   * Update format field based on selected components
   */
  _updateFormatField(html) {
    const formatInput = html.find('input[name="nd-names-format"]');

    // Get selected components
    const components = [];
    if (html.find('input[name="nd-names-include-firstname"]:checked').length) components.push('firstname');
    if (html.find('input[name="nd-names-include-surname"]:checked').length) components.push('surname');
    if (html.find('input[name="nd-names-include-title"]:checked').length) components.push('title');
    if (html.find('input[name="nd-names-include-nickname"]:checked').length) components.push('nickname');

    // Build format string based on selected components
    let format = '';
    if (components.length > 0) {
      // Build format with proper separators
      const parts = [];

      // Add title first if selected
      if (components.includes('title')) {
        parts.push('{title}');
      }

      // Add firstname
      if (components.includes('firstname')) {
        parts.push('{firstname}');
      }

      // Add nickname in quotes if selected
      if (components.includes('nickname')) {
        parts.push('"{nickname}"');
      }

      // Add surname
      if (components.includes('surname')) {
        parts.push('{surname}');
      }

      format = parts.join(' ');
    }

    // Update the input field
    formatInput.val(format);

    logDebug(`Updated format field to: ${format}`);
  }

  async _onGenerateName(html) {
    if (this.Sourcebusy === true) return;
    const sourceRevision = this.generator?.dataManager?.Revision;
    if (!this.currentLanguage || !this.currentSpecies) {
      ui.notifications.warn(game.i18n.localize("nominaDialects.select-all"));
      return;
    }

    const packageCode = `${this.currentSpecies}-${this.currentLanguage}`;

    try {
      const count = parseInt(html.find('#nd-names-count-input').val()) || 10;

      // Check if this is a person name generation (with gender/components)
      const isPersonName = this.currentCategory === 'firstnames' || this.currentCategory === 'surnames' ||
                          this.currentCategory === 'titles' || this.currentCategory === 'nicknames' ||
                          this.currentCategory === 'names';

      let result;

      if (isPersonName && this.currentMode === 'recipe') {
        // Recipe-based generation
        result = await this._generateWithRecipe(html, packageCode, count);
      } else if (isPersonName) {
        // Get selected genders
        const selectedGenders = [];
        html.find('input[name^="nd-names-gender-"]:checked').each(function() {
          const genderName = this.name.replace('nd-names-gender-', '');
          selectedGenders.push(genderName);
        });

        // Get selected components
        const components = [];
        if (html.find('input[name="nd-names-include-firstname"]:checked').length) components.push('firstname');
        if (html.find('input[name="nd-names-include-surname"]:checked').length) components.push('surname');
        if (html.find('input[name="nd-names-include-title"]:checked').length) components.push('title');
        if (html.find('input[name="nd-names-include-nickname"]:checked').length) components.push('nickname');

        // Default to firstname + surname if nothing selected
        if (components.length === 0) {
          components.push('firstname', 'surname');
        }

        // Check if any gender-relevant components are selected (for color coding)
        const GENDER_RELEVANT_COMPONENTS = ['firstname', 'title', 'nickname'];
        const hasGenderRelevantComponents = components.some(c => GENDER_RELEVANT_COMPONENTS.includes(c));

        // Get format string from input field, or build default
        let format = html.find('input[name="nd-names-format"]').val()?.trim();
        if (!format) {
          // Build default format string if field is empty
          format = components.map(c => `{${c}}`).join(' ');
        }

        // Generate person names with mixed genders if multiple selected
        if (selectedGenders.length > 1) {
          /**
           * Multi-Gender Generation with Retry Logic
           *
           * When multiple genders are selected, this retry-based approach ensures
           * the requested number of unique names is generated by:
           * - Generating one name at a time to avoid waste
           * - Randomly selecting from available genders for each attempt
           * - Tracking all generated names to prevent duplicates
           * - Continuing until target count is reached or MAX_ATTEMPTS is exhausted
           *
           * MAX_ATTEMPTS is set to count * 5 to allow for:
           * - Random gender distribution not perfectly matching desired ratios
           * - Some generations failing or returning duplicates
           * - Species with limited name data for certain genders
           *
           * This approach produces better results than requesting all names at once
           * because it can adapt to failures and continue with alternative genders.
           */
          const suggestions = [];
          const errors = [];
          const generatedNames = new Set(); // Track unique names across all genders

          /**
           * Maximum attempts before giving up (5x the requested count)
           * This multiplier allows for failed generations and duplicates while
           * preventing infinite loops when species have very limited name data
           * @constant {number}
           */
          const MAX_ATTEMPTS = count * 5;
          let attempts = 0;

          logDebug(`Multi-gender generation: trying to generate ${count} names from ${selectedGenders.length} genders`);

          while (suggestions.length < count && attempts < MAX_ATTEMPTS) {
            attempts++;

            // Pick a random gender for this attempt
            const randomGender = selectedGenders[Math.floor(Math.random() * selectedGenders.length)];

            logDebug(`Attempt ${attempts}/${MAX_ATTEMPTS}: trying gender "${randomGender}" (${suggestions.length}/${count} names generated so far)`);

            try {
              // Generate only 1 name at a time to avoid waste
              const genderResult = await this.generator.generatePersonName(packageCode, {
                folk: this.CurrentFolk,
                locale: this.currentLanguage,
                n: 1,
                gender: randomGender,
                components,
                format,
                allowDuplicates: false
              });
              if (sourceRevision !== this.generator.dataManager?.Revision) return;

              if (genderResult.suggestions && genderResult.suggestions.length > 0) {
                const newName = genderResult.suggestions[0].text;

                // Only add if it's not a duplicate
                if (!generatedNames.has(newName)) {
                  generatedNames.add(newName);

                  // Add gender info for color coding
                  // Only apply gender if we have gender-relevant components (firstname, title, nickname)
                  const suggestionWithGender = {
                    ...genderResult.suggestions[0],
                    gender: hasGenderRelevantComponents ? randomGender : null
                  };
                  suggestions.push(suggestionWithGender);

                  logDebug(`✓ Added unique name: "${newName}" (gender: ${randomGender})`);
                } else {
                  logDebug(`✗ Skipped duplicate name: "${newName}"`);
                }
              }

              if (genderResult.errors) {
                errors.push(...genderResult.errors);
              }
            } catch (error) {
              logError(`Failed to generate name for gender ${randomGender}:`, error);
              errors.push({ code: 'generation_failed', message: error.message, gender: randomGender });
            }
          }

          // Shuffle to mix genders properly
          const shuffled = suggestions.sort(() => Math.random() - 0.5);

          // Log warning if we couldn't generate enough names
          if (shuffled.length < count) {
            logWarn(`Only generated ${shuffled.length}/${count} unique names after ${attempts} attempts. ` +
              `Some genders may have limited name data available.`);
          }

          result = {
            suggestions: shuffled,
            errors
          };
        } else {
          // Single gender or no gender selected - use original logic
          const gender = selectedGenders.length > 0 ? selectedGenders[0] : null;

          result = await this.generator.generatePersonName(packageCode, {
            folk: this.CurrentFolk,
            locale: this.currentLanguage,
            n: count,
            gender,
            components,
            format,
            allowDuplicates: false
          });

          // Add gender info to each suggestion for color coding
          // Only apply gender if we have gender-relevant components (firstname, title, nickname)
          if (gender && result.suggestions && hasGenderRelevantComponents) {
            result.suggestions = result.suggestions.map(s => ({
              ...s,
              gender: gender
            }));
          }
        }
      } else {
        // Generate from catalog with collection filters
        const selectedCollections = [];
        html.find('input[name^="nd-names-collection-"]:checked').each(function() {
          selectedCollections.push(this.value);
        });

        logDebug(`=== CHECKBOX DEBUG ===`);
        logDebug(`Selected collections: ${selectedCollections.join(', ')}`);
        logDebug(`Total checkboxes: ${html.find('input[name^="nd-names-collection-"]').length}`);
        logDebug(`Checked checkboxes: ${html.find('input[name^="nd-names-collection-"]:checked').length}`);
        logDebug(`=== END CHECKBOX DEBUG ===`);

        // If collections are selected, generate from collections
        if (selectedCollections.length > 0) {
          // Separate collections by type: recipe-based vs tag-based
          const allTags = [];
          const allRecipes = [];
          const errors = [];

          for (const collectionKey of selectedCollections) {
            const collection = this.generator.dataManager.getCollection(packageCode, collectionKey);
            if (collection && collection.query) {
              // If collection has recipes, use recipe-based generation
              if (collection.query.recipes && collection.query.recipes.length > 0) {
                allRecipes.push(...collection.query.recipes);
              }
              // If collection has tags, collect them for tag-based generation
              if (collection.query.tags) {
                allTags.push(...collection.query.tags);
              }
            }
          }

          // If we have recipes, use recipe-based generation
          if (allRecipes.length > 0) {
            // Remove duplicate recipes
            const uniqueRecipes = [...new Set(allRecipes)];

            logDebug(`Generating ${count} names from ${uniqueRecipes.length} recipes (random recipe per name)`);

            try {
              // Generate names one by one, picking a random recipe for each
              const suggestions = [];
              const errors = [];
              const generatedNames = new Set(); // Track unique names across all recipes

              let attempts = 0;
              const maxAttempts = count * 10; // Prevent infinite loops

              while (suggestions.length < count && attempts < maxAttempts) {
                attempts++;

                // Pick a truly random recipe for each name
                const randomRecipe = uniqueRecipes[Math.floor(Math.random() * uniqueRecipes.length)];

                // Create a unique seed for this attempt
                const nameSeed = `${Date.now()}-${Math.random()}-${attempts}`;

                logDebug(`Generating name ${suggestions.length + 1}/${count} with recipe: ${randomRecipe} (attempt ${attempts})`);

                try {
                  const singleResult = await this.generator.generate({
                    folk: this.CurrentFolk,
                    packageCode,
                    locale: this.currentLanguage,
                    n: 1,
                    recipes: randomRecipe,
                    seed: nameSeed,
                    allowDuplicates: false
                  });

                  if (singleResult.suggestions && singleResult.suggestions.length > 0) {
                    const newName = singleResult.suggestions[0].text;

                    // Only add if it's not a duplicate
                    if (!generatedNames.has(newName)) {
                      generatedNames.add(newName);
                      suggestions.push(singleResult.suggestions[0]);
                      logDebug(`✓ Added unique name: ${newName}`);
                    } else {
                      logDebug(`✗ Skipped duplicate name: ${newName}`);
                    }
                  }
                  if (singleResult.errors && singleResult.errors.length > 0) {
                    errors.push(...singleResult.errors);
                  }
                } catch (err) {
                  logError(`Failed to generate from recipe ${randomRecipe}:`, err);
                  errors.push({ code: 'generation_failed', message: err.message, recipe: randomRecipe });
                }
              }

              if (suggestions.length < count) {
                logWarn(`Only generated ${suggestions.length}/${count} unique names after ${attempts} attempts`);
              }

              result = {
                suggestions,
                errors
              };
            } catch (err) {
              logError(`Failed to generate from recipes:`, err);
              result = {
                suggestions: [],
                errors: [err.message]
              };
            }
          } else if (allTags.length > 0) {
            // Use tag-based generation if no recipes
            const uniqueTags = [...new Set(allTags)];

            logDebug(`Generating ${count} names from catalog ${this.currentCategory} with tags: ${uniqueTags.join(', ')}`);

            try {
              result = await this.generator.generateFromCatalog(packageCode, this.currentCategory, {
                folk: this.CurrentFolk,
                locale: this.currentLanguage,
                n: count,
                tags: uniqueTags,
                anyOfTags: true, // Use OR logic to get variety from multiple collections
                allowDuplicates: false
              });
            } catch (err) {
              logError(`Failed to generate from catalog with collections:`, err);
              result = {
                suggestions: [],
                errors: [err.message]
              };
            }
          } else {
            // No tags or recipes - generate from catalog directly
            result = await this.generator.generateFromCatalog(packageCode, this.currentCategory, {
              folk: this.CurrentFolk,
              locale: this.currentLanguage,
              n: count,
              allowDuplicates: false
            });
          }
        } else {
          // Generate from catalog directly (no collections filter)
          result = await this.generator.generateFromCatalog(packageCode, this.currentCategory, {
            folk: this.CurrentFolk,
            locale: this.currentLanguage,
            n: count,
            allowDuplicates: false
          });
        }
      }

      if (sourceRevision !== this.generator.dataManager?.Revision) return;
      if (result.errors && result.errors.length > 0) {
        logError('Generation errors:', result.errors);
        const firstError = result.errors[0];
        const errorMessage = getUserFriendlyMessage(
          typeof firstError === 'string' ? new Error(firstError) : firstError
        );
        // Retry errors can coexist with valid names; show a filter error only
        // when nothing was generated. Partial counts are reported below.
        if (result.suggestions.length === 0) ui.notifications.error(errorMessage);
      }

      // Show user feedback for partial generation
      if (result.metadata && !result.metadata.complete) {
        const partialMessage = game.i18n.format('nominaDialects.partial-generation', {
          generated: result.metadata.generated,
          requested: result.metadata.requested
        }) || `Only ${result.metadata.generated} of ${result.metadata.requested} names could be generated.`;
        ui.notifications.warn(partialMessage);
        logWarn(`Partial generation: ${result.metadata.generated}/${result.metadata.requested} names generated`);
      }

      // Keep favorited names and add new ones
      const newNames = result.suggestions.map(s => s.text);
      const favoritedNamesArray = Array.from(this.favoritedNames);

      // Update gender map for new names (gender comes from engine via parts)
      for (const suggestion of result.suggestions) {
        if (suggestion.text) {
          if (suggestion.gender) {
            this.nameGenders.set(suggestion.text, suggestion.gender);
          } else {
            // Explicitly remove gender for names without gender-relevant parts
            this.nameGenders.delete(suggestion.text);
          }
        }
      }

      // Combine: favorited names first, then new names (excluding any that are already favorited)
      const combinedNames = [...favoritedNamesArray, ...newNames.filter(name => !this.favoritedNames.has(name))];

      this.generatedNames = combinedNames;

      // Debug: Log all generated names with their catalog sources
      logDebug('=== GENERATION DEBUG ===');
      logDebug(`Generated ${result.suggestions.length} names from package: ${packageCode}`);
      result.suggestions.forEach((suggestion, index) => {
        logDebug(`[${index + 1}] Name: "${suggestion.text}" | Catalog: ${suggestion.catalog || 'unknown'} | Metadata:`, suggestion.metadata);
      });
      logDebug('=== END GENERATION DEBUG ===');

      // Check if any result has meaningful metadata (for showing/hiding view toggle)
      // Metadata like just 'catalog' or 'source' isn't meaningful for detailed view
      const hasMetadata = result.suggestions.some(s => {
        if (!s.metadata || Object.keys(s.metadata).length === 0) return false;
        // Filter out metadata that's just technical info (catalog, source, seed, etc.)
        const meaningfulKeys = Object.keys(s.metadata).filter(k =>
          k !== 'catalog' && k !== 'source' && k !== 'tags' && k !== 'index' && k !== 'seed'
        );
        logDebug(`Metadata keys:`, Object.keys(s.metadata), `Meaningful:`, meaningfulKeys);
        return meaningfulKeys.length > 0;
      });

      logDebug(`Has meaningful metadata: ${hasMetadata}`);
      this._updateViewToggleVisibility(html, hasMetadata);

      // Determine if this is first generation (show animation) or regeneration (keep favorited)
      const isFirstGeneration = this.favoritedNames.size === 0 && favoritedNamesArray.length === 0;
      this._displayResults(html, isFirstGeneration);

      // Apply search filter if active
      if (this.searchTerm) {
        this._filterDisplayedNames(html);
      }

      // Add to history
      this._addToHistory();

      logInfo(`Generated ${this.generatedNames.length} names`);

    } catch (error) {
      logError('Failed to generate names:', error);
      notifyError(error);
    }
  }

  _displayResults(html, isInitialRender = true) {
    const resultDiv = html.find('#nd-names-result-display');

    if (this.generatedNames.length === 0) {
      resultDiv.html('<div class="nd-names-module-no-result">' +
        sanitizeHTML(game.i18n.localize("nominaDialects.select-options")) + '</div>');
      return;
    }

    // Check if gender colors are enabled and set CSS variables
    const genderColorsEnabled = game.settings.get(MODULE_ID, "enableGenderColors");
    if (genderColorsEnabled) {
      const genderColors = game.settings.get(MODULE_ID, "genderColors") || DEFAULT_GENDER_COLORS;
      const resultsPanel = html.find('.nd-names-module-results-panel');
      resultsPanel.css('--gender-color-male', genderColors.male || DEFAULT_GENDER_COLORS.male);
      resultsPanel.css('--gender-color-female', genderColors.female || DEFAULT_GENDER_COLORS.female);
      resultsPanel.css('--gender-color-nonbinary', genderColors.nonbinary || DEFAULT_GENDER_COLORS.nonbinary);
    }

    // Get existing favorited elements to keep them (detach preserves event handlers and prevents fade-out)
    const existingFavorited = new Map();
    if (!isInitialRender) {
      resultDiv.find('.nd-names-module-generated-name.favorited, .nd-names-module-simple-name.favorited').each((i, el) => {
        const $el = $(el);
        const name = $el.data('name');
        if (this.favoritedNames.has(name)) {
          existingFavorited.set(name, $el.detach()); // detach removes from DOM without destroying
        }
      });
    }

    resultDiv.empty();

    if (this.currentView === 'simple') {
      // Simple view: compact list with favorite button
      const container = $('<div class="nd-names-module-simple-view"></div>');

      for (const name of this.generatedNames) {
        const isFavorited = this.favoritedNames.has(name);

        // Reuse existing favorited element if available (no animation)
        if (!isInitialRender && existingFavorited.has(name)) {
          container.append(existingFavorited.get(name));
        } else {
          // New item: always animate
          const favClass = isFavorited ? 'active' : '';
          const nameClass = isFavorited ? 'favorited' : '';
          // Gender color attributes
          const gender = this.nameGenders.get(name);
          const genderAttr = genderColorsEnabled && gender ? `data-gender="${sanitizeHTML(gender)}"` : '';
          const genderClass = genderColorsEnabled && gender ? 'gender-colored' : '';
          // Use text() for name to prevent XSS - build element with jQuery
          const $item = $(`<div class="nd-names-module-simple-name ${nameClass} ${genderClass} initial-render" ${genderAttr}></div>`).attr('data-name', name);
          $item.append(`<button type="button" class="favorite-toggle ${favClass}">⭐</button>`);
          $item.append($('<span class="generator-name-display"></span>').text(name));
          container.append($item);
        }
      }

      resultDiv.append(container);
    } else {
      // Detailed view: cards with favorite button
      for (const name of this.generatedNames) {
        const isFavorited = this.favoritedNames.has(name);

        // Reuse existing favorited element if available (no animation)
        if (!isInitialRender && existingFavorited.has(name)) {
          resultDiv.append(existingFavorited.get(name));
        } else {
          // New item: always animate
          const favClass = isFavorited ? 'active' : '';
          const nameClass = isFavorited ? 'favorited' : '';
          // Gender color attributes
          const gender = this.nameGenders.get(name);
          const genderAttr = genderColorsEnabled && gender ? `data-gender="${sanitizeHTML(gender)}"` : '';
          const genderClass = genderColorsEnabled && gender ? 'gender-colored' : '';
          // Use text() for name to prevent XSS - build element with jQuery
          const $item = $(`<div class="nd-names-module-generated-name ${nameClass} ${genderClass} initial-render" ${genderAttr}></div>`).attr('data-name', name);
          const $wrapper = $('<div class="name-content-wrapper"></div>');
          $wrapper.append(`<button type="button" class="favorite-toggle ${favClass}">⭐</button>`);
          const $content = $('<div class="name-content"></div>');
          $content.append($('<div class="name-title"></div>').text(name));
          $wrapper.append($content);
          $item.append($wrapper);
          resultDiv.append($item);
        }
      }
    }

    html.find('#nd-names-copy-btn').prop('disabled', false);
    html.find('#nd-names-clear-btn').prop('disabled', false);
  }

  _updateResultDisplay(html) {
    const resultDiv = html.find('#nd-names-result-display');

    // Transform existing elements with grow/shrink animation
    const existingNames = resultDiv.find('.nd-names-module-generated-name, .nd-names-module-simple-name');

    if (existingNames.length > 0) {
      // Update existing elements with new classes
      existingNames.each((index, el) => {
        const $el = $(el);
        const name = $el.data('name');
        const isFavorited = this.favoritedNames.has(name);
        const favClass = isFavorited ? 'active' : '';

        // Remove animation class to prevent re-animation during view switch
        $el.removeClass('initial-render');

        if (this.currentView === 'simple') {
          // Transform to simple view with shrink animation
          $el.addClass('view-transition');
          $el.removeClass('nd-names-module-generated-name').addClass('nd-names-module-simple-name');
          // Use text() for name to prevent XSS
          $el.empty();
          $el.append(`<button type="button" class="favorite-toggle ${favClass}">⭐</button>`);
          $el.append($('<span class="generator-name-display"></span>').text(name));
          setTimeout(() => $el.removeClass('view-transition'), 400);
        } else {
          // Transform to detailed view with grow animation
          $el.addClass('view-transition');
          $el.removeClass('nd-names-module-simple-name').addClass('nd-names-module-generated-name');
          // Use text() for name to prevent XSS
          $el.empty();
          const $wrapper = $('<div class="name-content-wrapper"></div>');
          $wrapper.append(`<button type="button" class="favorite-toggle ${favClass}">⭐</button>`);
          const $content = $('<div class="name-content"></div>');
          $content.append($('<div class="name-title"></div>').text(name));
          $wrapper.append($content);
          $el.append($wrapper);
          setTimeout(() => $el.removeClass('view-transition'), 400);
        }
      });

      // Update container
      const container = resultDiv.find('.nd-names-module-simple-view');
      if (container.length > 0 && this.currentView !== 'simple') {
        container.contents().unwrap();
      } else if (container.length === 0 && this.currentView === 'simple') {
        resultDiv.children().wrapAll('<div class="nd-names-module-simple-view"></div>');
      }
    } else {
      // No existing elements, do full render
      this._displayResults(html);
    }
  }

  async _onCopyNames(html) {
    if (this.generatedNames.length === 0) return;

    const names = this.generatedNames.join('\n');
    await navigator.clipboard.writeText(names);
    ui.notifications.info(game.i18n.localize("nominaDialects.copied"));
  }

  _onClearResult(html) {
    this.generatedNames = [];
    this.nameGenders.clear(); // Clear gender tracking
    const resultDiv = html.find('#nd-names-result-display');
    resultDiv.html('<div class="nd-names-module-no-result">' +
      game.i18n.localize("nominaDialects.select-options") + '</div>');

    html.find('#nd-names-copy-btn').prop('disabled', true);
    html.find('#nd-names-clear-btn').prop('disabled', true);
  }

  _addToHistory() {
    const historyManager = getHistoryManager();

    const entries = this.generatedNames.map(name => ({
      name: name,
      source: 'generator',
      metadata: {
        language: this.currentLanguage,
        species: this.currentSpecies,
        folk: this.CurrentFolk,
        category: this.currentCategory,
        timestamp: Date.now()
      }
    }));

    historyManager.addEntries(entries);
    logDebug(`Added ${entries.length} names to history`);
  }

  _getFoundryLanguage() {
    try {
      const defaultContentLanguageSetting = game.settings.get("nomina-dialects", "defaultContentLanguage");

      if (defaultContentLanguageSetting === "auto") {
        const foundryLang = game.settings.get("core", "language");
        const languageMapping = {
          'en': 'en',
          'de': 'de',
          'fr': 'fr',
          'es': 'es',
          'it': 'it'
        };
        return languageMapping[foundryLang] || 'de';
      }

      return defaultContentLanguageSetting;
    } catch (error) {
      logDebug('Error getting Foundry language:', error);
      return 'de';
    }
  }

  // Restore only available choices and provide a complete default selection on first use.
  async _restoreState(html) {
    const rememberSelections = game.settings.get(MODULE_ID, 'rememberSelections');
    let preferredLanguage = this._getFoundryLanguage();
    let preferredSpecies = 'human';
    let preferredCategory = 'names';
    let preferredFolk = 'default';
    if (rememberSelections === true) {
      preferredLanguage = game.settings.get(MODULE_ID, 'generatorLastLanguage') || preferredLanguage;
      preferredSpecies = game.settings.get(MODULE_ID, 'generatorLastSpecies') || preferredSpecies;
      preferredCategory = game.settings.get(MODULE_ID, 'generatorLastCategory') || preferredCategory;
      preferredFolk = game.settings.get(MODULE_ID, NN_FOLK_SETTINGS.Generator.Key) || preferredFolk;
    }

    const languageSelect = html.find('#nd-names-language-select');
    if (languageSelect.length === 0) return;
    const languageChoices = Array.from(languageSelect[0].options).map(optionElement => optionElement.value).filter(optionValue => optionValue !== '');
    if (languageChoices.includes(preferredLanguage) === false) preferredLanguage = languageChoices[0] ?? '';
    this.currentLanguage = preferredLanguage;
    languageSelect.val(preferredLanguage);
    this._syncEnhancedDropdown(languageSelect, preferredLanguage);

    await this._updateSpeciesDropdown(html);
    const speciesSelect = html.find('#nd-names-species-select');
    const speciesChoices = Array.from(speciesSelect[0].options).map(optionElement => optionElement.value).filter(optionValue => optionValue !== '');
    if (speciesChoices.includes(preferredSpecies) === false) preferredSpecies = speciesChoices[0] ?? '';
    this.currentSpecies = preferredSpecies;
    speciesSelect.val(preferredSpecies);
    this._syncEnhancedDropdown(speciesSelect, preferredSpecies);

    await this.UpdateFolkDropdown(html, preferredFolk);
    await this._updateCategoriesDropdown(html);
    const categorySelect = html.find('#nd-names-category-select');
    const categoryChoices = Array.from(categorySelect[0].options).map(optionElement => optionElement.value).filter(optionValue => optionValue !== '');
    if (categoryChoices.includes(preferredCategory) === false) preferredCategory = categoryChoices[0] ?? '';
    this.currentCategory = preferredCategory;
    categorySelect.val(preferredCategory);
    this._syncEnhancedDropdown(categorySelect, preferredCategory);
    await this._updateComponentsPanel(html);

    if (rememberSelections === true) this._restoreExtendedState(html);
  }

  /**
   * Restore extended state: genders, components, mode, count, view
   */
  _restoreExtendedState(html) {
    // Restore gender checkboxes
    const savedGenders = game.settings.get(MODULE_ID, "generatorLastGenders");
    if (savedGenders?.length > 0) {
      html.find('input[name^="nd-names-gender-"]').each(function () {
        const gender = this.name.replace('nd-names-gender-', '');
        const shouldCheck = savedGenders.includes(gender);
        this.checked = shouldCheck;
        const label = $(this).closest('.nd-names-module-checkbox-item');
        label.toggleClass('selected', shouldCheck);
      });
    }

    // Restore component checkboxes
    const savedComponents = game.settings.get(MODULE_ID, "generatorLastComponents");
    if (savedComponents?.length > 0) {
      for (const comp of ['firstname', 'surname', 'title', 'nickname']) {
        const checkbox = html.find(`input[name="nd-names-include-${comp}"]`);
        if (checkbox.length) {
          const shouldCheck = savedComponents.includes(comp);
          checkbox.prop('checked', shouldCheck);
          checkbox.closest('.nd-names-module-checkbox-item').toggleClass('selected', shouldCheck);
        }
      }
      // Saved selections can refer to components removed from a new folk package.
      this.RefreshPersonComponents(html);
      this._updateFormatField(html);
    }

    // Restore mode (components vs recipe)
    const savedMode = game.settings.get(MODULE_ID, "generatorLastMode");
    if (savedMode && savedMode !== this.currentMode) {
      this.currentMode = savedMode;
      html.find('.nd-names-module-mode-btn').removeClass('active');
      html.find(`.nd-names-module-mode-btn[data-mode="${savedMode}"]`).addClass('active');
      if (savedMode === 'recipe') {
        html.find('.nd-names-module-components-content').hide();
        html.find('.nd-names-module-recipe-content').show();
        this._updateRecipeDropdown(html);
      } else {
        html.find('.nd-names-module-recipe-content').hide();
        html.find('.nd-names-module-components-content').show();
      }
    }

    // Restore name count
    const savedCount = game.settings.get(MODULE_ID, "generatorLastCount");
    if (savedCount > 0) {
      html.find('#nd-names-count-input').val(savedCount);
    }

    // Restore view (detailed vs simple)
    const savedView = game.settings.get(MODULE_ID, "generatorLastView");
    if (savedView && savedView !== this.currentView) {
      this.currentView = savedView;
      html.find('.nd-names-module-toggle-btn').removeClass('active');
      html.find(`.nd-names-module-toggle-btn[data-view="${savedView}"]`).addClass('active');
    }
  }

  /**
   * Sync an enhanced dropdown's selectedValues with a native select value
   */
  _syncEnhancedDropdown(selectEl, value) {
    const container = selectEl[0]?.nextSibling;
    if (container?._enhancedDropdown) {
      container._enhancedDropdown.selectedValues = value;
      container._enhancedDropdown.updateDisplay();
      // Programmatic restoration does not emit change events; refresh the dependency
      // state explicitly so restored category controls are actually usable.
      container._enhancedDropdown._updateDependencyState();
    }
  }

  // ============================================================
  // V4.0.1 Collections Support
  // ============================================================

  /**
   * Get collections for a specific catalog
   */
  async _getCollectionsForCatalog(packageCode, catalogKey) {
    try {
      const dataManager = this.generator.dataManager;
      logDebug('DataManager exists:', !!dataManager);

      if (!dataManager) {
        logError('No dataManager available');
        return [];
      }

      const hasSupport = dataManager.hasCollectionsSupport(packageCode);
      logDebug(`Package ${packageCode} has collections support:`, hasSupport);

      if (!hasSupport) {
        logDebug('Package does not have collections support');
        return [];
      }

      const collections = dataManager.getCollectionsForCatalog(packageCode, catalogKey);
      logDebug(`getCollectionsForCatalog returned:`, collections);

      return collections;
    } catch (error) {
      logError('Failed to get collections:', error);
      return [];
    }
  }

  /**
   * Fill collection checkboxes
   */
  async _fillCollectionCheckboxes(html, collections) {
    const container = html.find('#nd-subcategory-checkboxes-container');
    container.empty();

    const dataManager = this.generator.dataManager;
    const packageCode = `${this.currentSpecies}-${this.currentLanguage}`;

    for (const collection of collections) {
      // Get translated label
      const label = sanitizeHTML(collection.labels?.[this.currentLanguage] ||
                   collection.labels?.en ||
                   collection.key);

      // Get icon for the first tag if available
      let icon = '';
      if (collection.query?.tags && collection.query.tags.length > 0) {
        const tagIcon = dataManager.getVocabIcon(packageCode, collection.query.tags[0]);
        if (tagIcon) {
          icon = sanitizeHTML(tagIcon) + ' ';
        }
      }

      const checkbox = `
        <label class="nd-names-module-checkbox-item selected">
          <input type="checkbox" name="nd-names-collection-${sanitizeHTML(collection.key)}" value="${sanitizeHTML(collection.key)}" checked>
          <span class="nd-names-module-checkmark"></span>
          ${icon}${label}
        </label>
      `;
      container.append(checkbox);
    }
  }

  // ============================================================
  // Recipe Mode Support
  // ============================================================

  /**
   * Update recipe dropdown with available recipes
   */
  async _updateRecipeDropdown(html) {
    const recipeSelect = html.find('#nd-names-recipe-select');
    const packageCode = `${this.currentSpecies}-${this.currentLanguage}`;

    // Get available recipes
    const recipes = this.generator.dataManager.getRecipes(packageCode, this.currentLanguage);

    // Clear and repopulate
    recipeSelect.empty();
    recipeSelect.append('<option value=""></option>');

    // Add custom option first
    const customLabel = game.i18n.localize('nominaDialects.custom-recipe');
    recipeSelect.append(`<option value="custom">${customLabel}</option>`);

    // Generate example names for each recipe and add to dropdown
    for (const recipe of recipes) {
      // Get display name (already localized by engine)
      const displayName = recipe.displayName || recipe.id;

      // Try to generate example name
      let exampleName = displayName; // Fallback to display name
      try {
        const exampleResult = await this._generateExampleForRecipe(packageCode, recipe.id);
        if (exampleResult) {
          exampleName = exampleResult;
        }
      } catch (error) {
        // Silently fail - use display name as fallback
        logDebug(`Could not generate example for recipe ${recipe.id}, using display name`);
      }

      // Create option with display name as main text and example as subtitle
      const examplePrefix = game.i18n.localize('nominaDialects.example-prefix') || 'z.B.:';
      const subtitle = `${examplePrefix} ${sanitizeHTML(exampleName)}`;
      recipeSelect.append(`<option value="${sanitizeHTML(recipe.id)}" data-subtitle="${subtitle}">${sanitizeHTML(displayName)}</option>`);
    }

    // Initialize or reload enhanced dropdown
    const nativeSelect = recipeSelect[0];
    const container = nativeSelect?.nextSibling;

    if (container && container._enhancedDropdown) {
      // Enhanced dropdown already exists - reload items
      container._enhancedDropdown.loadItems();
    } else {
      // Initialize enhanced dropdown for the first time
      initializeEnhancedDropdowns('#nd-names-recipe-select');
    }
  }

  /**
   * Generate example name for a recipe
   * Uses a consistent seed based on recipe ID for reproducible examples
   */
  async _generateExampleForRecipe(packageCode, recipeId) {
    try {
      // Create a simple hash-based seed from recipeId for consistency
      const seed = `examples`;

      const result = await this.generator.generate({
        folk: this.CurrentFolk,
        packageCode,
        locale: this.currentLanguage,
        n: 1,
        recipes: recipeId,
        seed: seed,
        allowDuplicates: false
      });

      if (result.suggestions && result.suggestions.length > 0) {
        return result.suggestions[0].text;
      }
    } catch (error) {
      // Silently ignore - recipe might be incompatible with current data structure
      logDebug(`Skipping example generation for recipe ${recipeId} (incompatible)`);
    }
    return null;
  }

  /**
   * Handle recipe selection
   */
  async _onRecipeSelected(html, recipeId) {
    const recipeTextarea = html.find('#nd-names-recipe-definition');
    const copyBtn = html.find('#nd-names-recipe-copy-btn');
    const clearBtn = html.find('#nd-names-recipe-clear-btn');

    if (!recipeId) {
      // No recipe selected
      recipeTextarea.val('');
      recipeTextarea.prop('disabled', true).prop('readonly', true);
      copyBtn.prop('disabled', true);
      clearBtn.prop('disabled', true);
      return;
    }

    if (recipeId === 'custom') {
      // Custom mode - enable textarea
      recipeTextarea.val(this.lastRecipeDefinition);
      recipeTextarea.prop('disabled', false).prop('readonly', false);
      copyBtn.prop('disabled', false);
      clearBtn.prop('disabled', false);
      return;
    }

    // Regular recipe - show full recipe definition
    const packageCode = `${this.currentSpecies}-${this.currentLanguage}`;
    const pkg = this.generator.dataManager.getPackage(packageCode);

    if (pkg && pkg.data.recipes) {
      const recipe = pkg.data.recipes.find(r => r.id === recipeId);

      if (recipe) {
        // Format complete recipe as JSON (not just id and displayName)
        const recipeJson = JSON.stringify(recipe, null, 2);
        recipeTextarea.val(recipeJson);
        recipeTextarea.prop('disabled', true).prop('readonly', true);

        // Store for custom mode
        this.lastRecipeDefinition = recipeJson;

        copyBtn.prop('disabled', false);
        clearBtn.prop('disabled', false);
      }
    }
  }

  /**
   * Copy recipe to clipboard
   */
  async _onCopyRecipe(html) {
    const recipeTextarea = html.find('#nd-names-recipe-definition');
    const recipeText = recipeTextarea.val();

    if (recipeText) {
      await navigator.clipboard.writeText(recipeText);
      ui.notifications.info(game.i18n.localize('nominaDialects.copied'));
    }
  }

  /**
   * Clear recipe definition
   */
  _onClearRecipe(html) {
    const recipeTextarea = html.find('#nd-names-recipe-definition');
    recipeTextarea.val('');
    this.lastRecipeDefinition = '';
  }

  /**
   * Randomize seed
   */
  _onRandomizeSeed(html) {
    const seedInput = html.find('#nd-names-recipe-seed');
    // Generate a random seed using timestamp and random number
    const randomSeed = `seed-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    seedInput.val(randomSeed);
  }

  /**
   * Generate names using selected recipe
   */
  async _generateWithRecipe(html, packageCode, count) {
    const sourceRevision = this.generator.dataManager?.Revision;
    const recipeId = this.currentRecipe;

    if (!recipeId) {
      ui.notifications.warn(game.i18n.localize('nominaDialects.select-all'));
      return { suggestions: [], errors: ['No recipe selected'] };
    }

    // Get seed from input field
    const seedInput = html.find('#nd-names-recipe-seed');
    const userSeed = seedInput.val()?.trim() || null;

    // Get selected genders from checkboxes
    const selectedGenders = [];
    html.find('input[name^="nd-names-gender-"]:checked').each(function() {
      const genderName = this.name.replace('nd-names-gender-', '');
      selectedGenders.push(genderName);
    });

    logDebug(`Selected genders from checkboxes:`, selectedGenders);

    if (recipeId === 'custom') {
      // Custom recipe mode
      const recipeTextarea = html.find('#nd-names-recipe-definition');
      const recipeText = recipeTextarea.val();

      if (!recipeText) {
        ui.notifications.warn('Please define a custom recipe');
        return { suggestions: [], errors: ['No custom recipe defined'] };
      }

      try {
        const customRecipe = JSON.parse(recipeText);

        // Add custom recipe temporarily to package
        const pkg = this.generator.dataManager.getPackage(packageCode);
        const engine = this.generator.dataManager.getEngine();

        if (!pkg) {
          throw new Error(`Package not found: ${packageCode}`);
        }

        // Replace or add custom recipe
        if (!pkg.data.recipes) {
          pkg.data.recipes = [];
        }

        // If multiple genders selected, generate for each separately
        if (selectedGenders.length > 1) {
          const suggestions = [];
          const errors = [];
          const namesPerGender = Math.ceil(count / selectedGenders.length);

          for (const gender of selectedGenders) {
            const genderedRecipe = JSON.parse(JSON.stringify(customRecipe));
            genderedRecipe.id = `_custom_user_recipe_${gender}`;

            this._injectGenderTagsIntoRecipe(genderedRecipe, [gender]);

            const existingIndex = pkg.data.recipes.findIndex(r => r.id === genderedRecipe.id);
            if (existingIndex >= 0) {
              pkg.data.recipes[existingIndex] = genderedRecipe;
            } else {
              pkg.data.recipes.push(genderedRecipe);
            }

            if (sourceRevision !== this.generator.dataManager?.Revision) return { suggestions: [], errors: [] };
            engine.loadPackage(pkg.data);

            const genderResult = await this.generator.generate({
              folk: this.CurrentFolk,
              packageCode,
              locale: this.currentLanguage,
              n: namesPerGender,
              recipes: genderedRecipe.id,
              seed: userSeed ? `${userSeed}-${gender}` : null,
              allowDuplicates: false
            });

            // Only apply gender if recipe has gender-relevant parts
            const hasGenderRelevant = this._recipeHasGenderRelevantParts(genderedRecipe);
            const suggestionsWithGender = genderResult.suggestions.map(s => ({
              ...s,
              gender: hasGenderRelevant ? gender : null
            }));
            suggestions.push(...suggestionsWithGender);

            if (genderResult.errors) {
              errors.push(...genderResult.errors);
            }
          }

          const shuffled = suggestions.sort(() => Math.random() - 0.5).slice(0, count);
          return { suggestions: shuffled, errors };
        }

        // Single gender or no gender
        const customRecipeId = '_custom_user_recipe';
        const hasGenderRelevantParts = this._recipeHasGenderRelevantParts(customRecipe);
        customRecipe.id = customRecipeId;

        if (selectedGenders.length === 1) {
          this._injectGenderTagsIntoRecipe(customRecipe, selectedGenders);
        }

        const existingIndex = pkg.data.recipes.findIndex(r => r.id === customRecipeId);
        if (existingIndex >= 0) {
          pkg.data.recipes[existingIndex] = customRecipe;
        } else {
          pkg.data.recipes.push(customRecipe);
        }

        // Reload package in engine
        if (sourceRevision !== this.generator.dataManager?.Revision) return { suggestions: [], errors: [] };
        engine.loadPackage(pkg.data);

        // Generate with custom recipe
        const result = await this.generator.generate({
          folk: this.CurrentFolk,
          packageCode,
          locale: this.currentLanguage,
          n: count,
          recipes: customRecipeId,
          seed: userSeed,
          allowDuplicates: false
        });

        // If exactly one gender was selected, add gender info (only if recipe has gender-relevant parts)
        if (selectedGenders.length === 1 && result.suggestions && hasGenderRelevantParts) {
          result.suggestions = result.suggestions.map(s => ({
            ...s,
            gender: selectedGenders[0]
          }));
        }

        return result;
      } catch (error) {
        notifyError(error);
        return { suggestions: [], errors: ['Invalid recipe JSON'] };
      }
    }

    // Generate with existing recipe
    // If multiple genders are selected, generate separately for each gender to track colors
    if (selectedGenders.length > 1) {
      const pkg = this.generator.dataManager.getPackage(packageCode);
      const engine = this.generator.dataManager.getEngine();

      if (!pkg) {
        throw new Error(`Package not found: ${packageCode}`);
      }

      // Find the original recipe
      const originalRecipe = pkg.data.recipes?.find(r => r.id === recipeId);
      if (!originalRecipe) {
        ui.notifications.error('Recipe not found');
        return { suggestions: [], errors: ['Recipe not found'] };
      }

      // Check if recipe has gender-relevant parts
      const recipeHasGenderParts = this._recipeHasGenderRelevantParts(originalRecipe);

      // Generate names for each gender separately (like component mode)
      const suggestions = [];
      const errors = [];
      const namesPerGender = Math.ceil(count / selectedGenders.length);

      for (const gender of selectedGenders) {
        try {
          // Create a gender-specific modified recipe
          const modifiedRecipe = JSON.parse(JSON.stringify(originalRecipe));
          modifiedRecipe.id = `_temp_${recipeId}_${gender}`;

          // Inject only this gender tag
          this._injectGenderTagsIntoRecipe(modifiedRecipe, [gender]);

          // Add or replace the temporary recipe
          const existingIndex = pkg.data.recipes.findIndex(r => r.id === modifiedRecipe.id);
          if (existingIndex >= 0) {
            pkg.data.recipes[existingIndex] = modifiedRecipe;
          } else {
            pkg.data.recipes.push(modifiedRecipe);
          }

          // Reload package in engine
          if (sourceRevision !== this.generator.dataManager?.Revision) return { suggestions: [], errors: [] };
          engine.loadPackage(pkg.data);

          // Generate for this gender
          const genderResult = await this.generator.generate({
            folk: this.CurrentFolk,
            packageCode,
            locale: this.currentLanguage,
            n: namesPerGender,
            recipes: modifiedRecipe.id,
            seed: userSeed ? `${userSeed}-${gender}` : null,
            allowDuplicates: false
          });

          // Add gender info to each suggestion (only if recipe has gender-relevant parts)
          const suggestionsWithGender = genderResult.suggestions.map(s => ({
            ...s,
            gender: recipeHasGenderParts ? gender : null
          }));
          suggestions.push(...suggestionsWithGender);

          if (genderResult.errors) {
            errors.push(...genderResult.errors);
          }
        } catch (error) {
          logError(`Failed to generate recipe names for gender ${gender}:`, error);
          errors.push({ code: 'generation_failed', message: error.message, gender });
        }
      }

      // Shuffle to mix genders and trim to requested count
      const shuffled = suggestions.sort(() => Math.random() - 0.5).slice(0, count);
      return {
        suggestions: shuffled,
        errors
      };
    }

    // Single gender selected - modify recipe for that gender
    if (selectedGenders.length === 1) {
      const pkg = this.generator.dataManager.getPackage(packageCode);
      const engine = this.generator.dataManager.getEngine();

      if (!pkg) {
        throw new Error(`Package not found: ${packageCode}`);
      }

      const originalRecipe = pkg.data.recipes?.find(r => r.id === recipeId);
      if (!originalRecipe) {
        ui.notifications.error('Recipe not found');
        return { suggestions: [], errors: ['Recipe not found'] };
      }

      // Check if recipe has gender-relevant parts
      const recipeHasGenderParts = this._recipeHasGenderRelevantParts(originalRecipe);

      const modifiedRecipe = JSON.parse(JSON.stringify(originalRecipe));
      modifiedRecipe.id = `_temp_${recipeId}_gendered`;

      this._injectGenderTagsIntoRecipe(modifiedRecipe, selectedGenders);

      const existingIndex = pkg.data.recipes.findIndex(r => r.id === modifiedRecipe.id);
      if (existingIndex >= 0) {
        pkg.data.recipes[existingIndex] = modifiedRecipe;
      } else {
        pkg.data.recipes.push(modifiedRecipe);
      }

      if (sourceRevision !== this.generator.dataManager?.Revision) return { suggestions: [], errors: [] };
      engine.loadPackage(pkg.data);

      const result = await this.generator.generate({
        folk: this.CurrentFolk,
        packageCode,
        locale: this.currentLanguage,
        n: count,
        recipes: modifiedRecipe.id,
        seed: userSeed,
        allowDuplicates: false
      });

      // Add gender info (only if recipe has gender-relevant parts)
      if (result.suggestions && recipeHasGenderParts) {
        result.suggestions = result.suggestions.map(s => ({
          ...s,
          gender: selectedGenders[0]
        }));
      }

      return result;
    }

    // No gender filter - use original recipe without gender tracking
    return await this.generator.generate({
      folk: this.CurrentFolk,
      packageCode,
      locale: this.currentLanguage,
      n: count,
      recipes: recipeId,
      seed: userSeed,
      allowDuplicates: false
    });
  }

  /**
   * Check if a recipe has gender-relevant parts (firstnames, titles, nicknames)
   * Used to determine if gender colors should be applied
   */
  _recipeHasGenderRelevantParts(recipe) {
    const GENDER_RELEVANT_TAGS = ['firstnames', 'titles', 'nicknames'];

    if (!recipe || !recipe.pattern || !Array.isArray(recipe.pattern)) {
      return false;
    }

    for (const block of recipe.pattern) {
      // Check select blocks
      if (block.select && block.select.where && block.select.where.tags) {
        if (block.select.where.tags.some(tag => GENDER_RELEVANT_TAGS.includes(tag))) {
          return true;
        }
      }

      // Also check nested blocks (e.g., in pp.ref)
      if (block.pp && block.pp.ref && block.pp.ref.select) {
        const nestedSelect = block.pp.ref.select;
        if (nestedSelect.where && nestedSelect.where.tags) {
          if (nestedSelect.where.tags.some(tag => GENDER_RELEVANT_TAGS.includes(tag))) {
            return true;
          }
        }
      }
    }

    return false;
  }

  /**
   * Inject gender tags into recipe pattern
   * Modifies select blocks that have "firstnames" in their where.tags
   * Uses anyOfTags so at least ONE gender tag must match (not ALL)
   */
  _injectGenderTagsIntoRecipe(recipe, genderTags) {
    if (!recipe.pattern || !Array.isArray(recipe.pattern)) {
      return;
    }

    for (const block of recipe.pattern) {
      // Check if this is a select block for firstnames
      if (block.select && block.select.where && block.select.where.tags) {
        if (block.select.where.tags.includes('firstnames')) {
          // Add gender tags as anyOfTags (at least one must match)
          if (!block.select.where.anyOfTags) {
            block.select.where.anyOfTags = [];
          }
          block.select.where.anyOfTags = [...block.select.where.anyOfTags, ...genderTags];
        }
      }

      // Also check nested blocks (e.g., in pp.ref)
      if (block.pp && block.pp.ref && block.pp.ref.select) {
        const nestedSelect = block.pp.ref.select;
        if (nestedSelect.where && nestedSelect.where.tags && nestedSelect.where.tags.includes('firstnames')) {
          // Add gender tags as anyOfTags
          if (!nestedSelect.where.anyOfTags) {
            nestedSelect.where.anyOfTags = [];
          }
          nestedSelect.where.anyOfTags = [...nestedSelect.where.anyOfTags, ...genderTags];
        }
      }
    }
  }

  /**
   * Show or hide the view toggle based on whether results have metadata
   */
  _updateViewToggleVisibility(html, hasMetadata) {
    const viewToggle = html.find('.nd-names-module-view-toggle');
    if (hasMetadata) {
      viewToggle.css('display', 'flex'); // Show as flex container
      // Keep current view preference when metadata is present
    } else {
      viewToggle.hide();
      // Force simple/compact view when no metadata (no need for detailed view)
      if (this.currentView !== 'simple') {
        this.currentView = 'simple';
        // Update button states to reflect forced simple view
        html.find('.nd-names-module-toggle-btn').removeClass('active');
        html.find('.nd-names-module-toggle-btn[data-view="simple"]').addClass('active');
      }
    }
  }

  /**
   * Handle name click - copy and/or post to chat based on settings
   */
  async HandleNameClick(clickEvent, nameText, nameElement) {
    const isRightClick = clickEvent.type === 'contextmenu';
    const clickActions = GetNameClickActions(isRightClick);
    if (clickActions.Copy === false && clickActions.Post === false) return;
    if (isRightClick === true) clickEvent.preventDefault();

    // Start the clipboard operation during the click so browser activation is still available.
    if (clickActions.Copy === true) {
      await copyToClipboard(nameText, `"${nameText}" ${game.i18n.localize('nominaDialects.copied-to-clipboard')}`);
      // await copyToClipboard(nameText, `"${nameText}" copied to clipboard`);

      nameElement.addClass('copied');
      setTimeout(() => {
        nameElement.removeClass('copied');
      }, 600);
    }

    if (clickActions.Post === true) await this._postNameToChat(nameText);
  }

  /**
   * Post a name to chat with configured privacy settings
   */
  async _postNameToChat(name) {
    const messageData = {
      user: game.user.id,
      speaker: ChatMessage.getSpeaker(),
      content: `<div class="nomina-dialects-chat-post">
        <strong>${game.i18n.localize('nominaDialects.generated-name') || 'Generated Name'}:</strong> ${sanitizeHTML(name)}
      </div>`
    };

    ApplyNameChatPrivacy(messageData);
    await ChatMessage.create(messageData);
  }

  /**
   * Handle search input
   * Filters displayed names based on search term
   */
  _onSearchInput(event, html) {
    const searchTerm = event.target.value.trim().toLowerCase();
    this.searchTerm = searchTerm;

    // Debounce search to avoid losing focus
    clearTimeout(this._searchTimeout);
    this._searchTimeout = setTimeout(() => {
      this._filterDisplayedNames(html);
    }, 150);

    logDebug(`Search term: "${searchTerm}"`);
  }

  /**
   * Filter displayed names based on search term
   */
  _filterDisplayedNames(html) {
    const resultDiv = html.find('#nd-names-result-display');
    const nameElements = resultDiv.find('.nd-names-module-generated-name, .nd-names-module-simple-name');

    if (!this.searchTerm) {
      // Show all names if search is empty
      nameElements.show();
      return;
    }

    let visibleCount = 0;

    // Filter names
    nameElements.each((_index, element) => {
      const $el = $(element);
      const name = $el.data('name');

      if (name && name.toLowerCase().includes(this.searchTerm)) {
        $el.show();
        visibleCount++;
      } else {
        $el.hide();
      }
    });

    logDebug(`Filtered names: ${visibleCount} visible out of ${nameElements.length}`);

    // Show "no results" message if no names match
    if (visibleCount === 0 && nameElements.length > 0) {
      // Check if message already exists
      if (resultDiv.find('.nd-names-module-no-search-results').length === 0) {
        resultDiv.prepend(`
          <div class="nd-names-module-no-search-results">
            ${game.i18n.localize('nominaDialects.no-search-results') || 'Keine Namen gefunden'}
          </div>
        `);
      }
    } else {
      // Remove "no results" message
      resultDiv.find('.nd-names-module-no-search-results').remove();
    }
  }
}
