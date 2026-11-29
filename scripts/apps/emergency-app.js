// Quick NPC names with persistent species/folk filters, using Foundry v14 ApplicationV2.
import { getGlobalGenerator } from '../api/generator.js';
import { EmergencyFilters } from '../core/emergency-filters.js';
import { getHistoryManager } from '../core/history-manager.js';
import { copyToClipboard } from '../utils/ui-helpers.js';
import { getSupportedGenders, MODULE_ID, DEFAULT_GENDER_COLORS, GENDER_SYMBOLS } from '../shared/constants.js';
import { ApplyNameChatPrivacy, GetNameClickActions, NN_FOLK_SETTINGS } from '../settings/settings.js';
import { sanitizeHTML } from '../utils/sanitizer.js';
import { logError } from '../utils/logger.js';
import { NamesHistoryApp } from './history-app.js';
import { getTelemetry } from '../main.js';

const NN_TARGET_NAMES = 6;
const NN_MAX_ATTEMPTS = 100;

export class EmergencyNamesApp extends foundry.applications.api.HandlebarsApplicationMixin(foundry.applications.api.ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: 'nd-emergency-names', classes: ['nd-emergency-names-app'],
    window: { title: 'nominaDialects.emergency.title', resizable: true },
    position: { width: 760, height: 640 },
    actions: {
      openGenerator: EmergencyNamesApp.OpenGenerator,
      newNames: EmergencyNamesApp.NewNames,
      copyName: EmergencyNamesApp.CopyName,
      openHistory: EmergencyNamesApp.OpenHistory,
      toggleSpecies: EmergencyNamesApp.ToggleSpecies,
      toggleFolk: EmergencyNamesApp.ToggleFolk,
      speciesAll: EmergencyNamesApp.SelectSpecies,
      speciesNone: EmergencyNamesApp.ClearSpecies,
      folkAll: EmergencyNamesApp.SelectFolks,
      folkNone: EmergencyNamesApp.ClearFolks
    }
  };

  static PARTS = { content: { template: 'modules/nomina-dialects/templates/emergency-names.hbs' } };

  constructor(options = {}) {
    super(options);
    this.Generator = null;
    this.Filters = null;
    this.Names = [];
    this.Language = null;
    this.Busy = false;
    this.Expanded = { ...NN_FOLK_SETTINGS.Expanded.Default };
    this.Search = { Species: '', Folks: '' };
    this.Initialized = false;
    this.Sourcehook = globalThis.Hooks?.on?.('nomina-dialects:sourceChanged', () => this.RefreshSource());
  }

  async RefreshSource() {
    this.Filters = null;
    this.Initialized = false;
    this.Names = [];
    if (this.rendered === true) await this.render({ force: true });
  }

  /* Prepare choices once, restoring selections only when Remember selections is enabled. */
  async _prepareContext(options) {
    if (this.Filters === null) {
      this.Generator = getGlobalGenerator();
      await this.Generator.initialize();
      this.Language = game.settings.get(MODULE_ID, 'defaultContentLanguage');
      if (this.Language === 'auto') this.Language = game.i18n.lang;
      const languagesAvailable = await this.Generator.getAvailableLanguages();
      if (languagesAvailable.includes(this.Language) === false) this.Language = languagesAvailable[0] ?? 'en';
      const speciesAvailable = await this.Generator.getAvailableSpecies(this.Language, game.i18n.lang);
      const speciesChoices = [];
      for (const speciesChoice of speciesAvailable) {
        speciesChoices.push({ Code: speciesChoice.code, Name: speciesChoice.name,
          Folks: await this.Generator.GetAvailableFolks(this.Language, speciesChoice.code) });
      }
      let savedSpecies = [];
      let savedFolks = [];
      if (game.settings.get(MODULE_ID, 'rememberSelections') === true) {
        savedSpecies = game.settings.get(MODULE_ID, 'emergencyFilterSpecies');
        savedFolks = game.settings.get(MODULE_ID, NN_FOLK_SETTINGS.Emergency.Key);
      }
      this.Filters = new EmergencyFilters(speciesChoices, savedSpecies, savedFolks, game.i18n.lang);
      this.Expanded = { ...this.Expanded, ...game.settings.get(MODULE_ID, NN_FOLK_SETTINGS.Expanded.Key) };
    }
    if (this.Initialized === false) {
      this.Initialized = true;
      await this.GenerateNames();
    }
    const speciesChoices = this.Filters.Choices.map(speciesChoice => ({ ...speciesChoice, Enabled: this.Filters.Species.has(speciesChoice.Code) }));
    const folkChoices = this.Filters.GetFolks().map(folkChoice => ({ ...folkChoice, Enabled: this.Filters.Folks.has(folkChoice.Key) }));
    const folkGroups = speciesChoices.filter(speciesChoice => speciesChoice.Enabled === true).map(speciesChoice => ({
      Code: speciesChoice.Code, Name: speciesChoice.Name,
      Open: this.Expanded.Groups?.[speciesChoice.Code] !== false,
      Folks: folkChoices.filter(folkChoice => folkChoice.Species === speciesChoice.Code)
    }));
    const namesAvailable = this.Names.map(nameEntry => ({ ...nameEntry, Symbol: GENDER_SYMBOLS[nameEntry.Gender] ?? '' }));
    return { Species: speciesChoices, Folks: folkChoices, Folkgroups: folkGroups, Names: namesAvailable, Expanded: this.Expanded, Busy: this.Busy,
      Speciescount: this.Filters.Species.size, Folkcount: this.Filters.GetCandidates().length };
  }

  _onRender(context, options) {
    super._onRender(context, options);
    getTelemetry()?.send('emergency');
    // The browser opens its menu on contextmenu, before Foundry's auxclick handler runs.
    for (const nameButton of this.element.querySelectorAll('[data-action="copyName"]')) {
      nameButton.oncontextmenu = clickEvent => EmergencyNamesApp.CopyName(clickEvent, nameButton);
    }
    for (const searchInput of this.element.querySelectorAll('input[data-filter-search]')) {
      const filterName = searchInput.dataset.filterSearch;
      searchInput.value = this.Search[filterName];
      searchInput.oninput = () => {
        this.Search[filterName] = searchInput.value;
        this.ApplyFilterSearch(searchInput);
      };
      this.ApplyFilterSearch(searchInput);
    }
    // Native details elements preserve keyboard support and expose their expanded state.
    for (const detailElement of this.element.querySelectorAll('details[data-filter], details[data-folk-group]')) {
      detailElement.addEventListener('toggle', () => {
        if (detailElement.dataset.folkGroup !== undefined) {
          if (this.Search.Folks.trim().length > 0) return;
          if (detailElement.open === (this.Expanded.Groups?.[detailElement.dataset.folkGroup] !== false)) return;
          this.Expanded.Groups = { ...this.Expanded.Groups, [detailElement.dataset.folkGroup]: detailElement.open };
        } else this.Expanded[detailElement.dataset.filter] = detailElement.open;
        game.settings.set(MODULE_ID, NN_FOLK_SETTINGS.Expanded.Key, { ...this.Expanded });
      });
    }
    this.ApplyGenderColors();
  }

  /* Filter the visible choices while preserving selection and the saved state of the folk groups.
   * searchInput (HTMLInputElement) belongs to the Species or Folks filter; returns nothing.
   */
  ApplyFilterSearch(searchInput) {
    const FilterText = textValue => textValue.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
    const searchText = FilterText(searchInput.value);
    const filterPanel = searchInput.closest('details[data-filter]');
    for (const choiceButton of filterPanel.querySelectorAll('.species-pill, .folk-pill')) {
      choiceButton.hidden = FilterText(choiceButton.textContent).includes(searchText) === false;
    }
    for (const folkGroup of filterPanel.querySelectorAll('details[data-folk-group]')) {
      folkGroup.hidden = folkGroup.querySelector('.folk-pill:not([hidden])') === null;
      if (searchText.length > 0) folkGroup.open = folkGroup.hidden === false;
      else folkGroup.open = this.Expanded.Groups?.[folkGroup.dataset.folkGroup] !== false;
    }
  }

  /* Use the generator's shared card styling with the emergency-specific palette.
   * Clear stale styles as well, so turning colors off takes effect on reused cards.
   */
  ApplyGenderColors() {
    const colorsEnabled = game.settings.get(MODULE_ID, 'enableEmergencyGenderColors') === true;
    const colorChoices = game.settings.get(MODULE_ID, 'emergencyGenderColors') ?? DEFAULT_GENDER_COLORS;
    for (const nameButton of this.element.querySelectorAll('[data-gender]')) {
      const genderCode = nameButton.dataset.gender;
      const validGender = Object.hasOwn(DEFAULT_GENDER_COLORS, genderCode);
      const applyColor = colorsEnabled === true && validGender === true;
      nameButton.classList.toggle('gender-colored', applyColor);
      nameButton.classList.toggle('emergency-gender-colored', applyColor);
      if (applyColor === true) {
        let colorValue = colorChoices[genderCode];
        if (typeof colorValue !== 'string' || colorValue.trim().length === 0) colorValue = DEFAULT_GENDER_COLORS[genderCode];
        nameButton.style.setProperty('--gender-color', colorValue);
      } else nameButton.style.removeProperty('--gender-color');
    }
  }

  /* Save selections using the existing opt-in preference; expansion state is always remembered. */
  async close(options = {}) {
    if (this.Sourcehook !== undefined) globalThis.Hooks?.off?.('nomina-dialects:sourceChanged', this.Sourcehook);
    if (this.Filters !== null && game.settings.get(MODULE_ID, 'rememberSelections') === true) {
      await game.settings.set(MODULE_ID, 'emergencyFilterSpecies', [...this.Filters.Species]);
      await game.settings.set(MODULE_ID, NN_FOLK_SETTINGS.Emergency.Key, [...this.Filters.Folks]);
    }
    await game.settings.set(MODULE_ID, NN_FOLK_SETTINGS.Expanded.Key, { ...this.Expanded });
    return super.close(options);
  }

  /* Generate using the existing person-name recipe and gender fallback, restricted to selected pairs.
   * No hardcoded fallback names are inserted because those would bypass the user's filters.
   */
  async GenerateNames() {
    const sourceRevision = this.Generator.dataManager?.Revision;
    this.Busy = true;
    const newNames = [];
    const failedPairs = new Set();
    try {
      const candidatePairs = this.Filters.GetCandidates();
      const supportedGenders = getSupportedGenders();
      for (let attemptIndex = 0; attemptIndex < NN_MAX_ATTEMPTS && newNames.length < NN_TARGET_NAMES; attemptIndex++) {
        const availablePairs = candidatePairs.filter(candidatePair => failedPairs.has(candidatePair.Key) === false);
        if (availablePairs.length === 0) break;
        const candidatePair = availablePairs[Math.floor(Math.random() * availablePairs.length)];
        let preferredGender = supportedGenders[Math.floor(Math.random() * supportedGenders.length)];
        if (supportedGenders.includes('nonbinary') === true) {
          const genderRoll = Math.random();
          preferredGender = 'nonbinary';
          if (genderRoll < 0.4) preferredGender = 'male';
          else if (genderRoll < 0.8) preferredGender = 'female';
        }
        const genderChoices = [preferredGender, ...supportedGenders.filter(genderCode => genderCode !== preferredGender)];
        let generatedName = null;
        for (const genderCode of genderChoices) {
          const resultData = await this.Generator.generatePersonName(`${candidatePair.Species}-${this.Language}`, {
            locale: this.Language, folk: candidatePair.Code, gender: genderCode, n: 1,
            components: ['firstname', 'surname'], format: '{firstname} {surname}', allowDuplicates: false
          });
          if (sourceRevision !== this.Generator.dataManager?.Revision) return;
          if (resultData.suggestions.length > 0) {
            const suggestionData = resultData.suggestions[0];
            // An optional firstname can be skipped by the recipe; keep trying genders
            // instead of accepting a surname alone as a successful NPC name.
            if (suggestionData.gender === null || suggestionData.text.trim().length === 0) continue;
            generatedName = { Text: suggestionData.text, Species: candidatePair.Species,
              Speciesname: candidatePair.Speciesname, Folk: candidatePair.Code, Folkname: candidatePair.Name,
              Gender: suggestionData.gender ?? genderCode };
            break;
          }
        }
        if (generatedName === null) failedPairs.add(candidatePair.Key);
        else newNames.push(generatedName);
      }
      this.Names = newNames;
      const historyEntries = newNames.map(nameEntry => ({ name: nameEntry.Text, source: 'emergency', metadata: {
        language: this.Language, species: nameEntry.Species, folk: nameEntry.Folk,
        category: 'names', gender: nameEntry.Gender, subcategory: nameEntry.Gender, format: '{firstname} {surname}'
      } }));
      getHistoryManager().addEntries(historyEntries);
    } catch (error) {
      logError('Emergency generation failed', error);
      this.Names = newNames;
      ui.notifications.error(game.i18n.localize('nominaDialects.emergency.error'));
      // ui.notifications.error(game.i18n.localize('Error generating names'));
    } finally {
      if (sourceRevision === this.Generator.dataManager?.Revision) this.Busy = false;
    }
  }

  /* Regenerate after a filter edit and update the window once generation completes. */
  async RefreshNames() {
    const rerollButton = this.element?.querySelector('[data-action="newNames"]');
    if (rerollButton !== null && rerollButton !== undefined) rerollButton.disabled = true;
    await this.GenerateNames();
    if (this.rendered === true) await this.render({ force: true });
  }

  static async NewNames() {
    if (this.Busy === true) return;
    await this.RefreshNames();
  }

  static async ToggleSpecies(event, targetElement) {
    if (this.Busy === true) return;
    this.Filters.SelectSpecies(targetElement.dataset.species, event.ctrlKey === true);
    await this.RefreshNames();
  }

  static async ToggleFolk(event, targetElement) {
    if (this.Busy === true) return;
    this.Filters.SelectFolk(targetElement.dataset.folk, event.ctrlKey === true);
    await this.RefreshNames();
  }

  static async SelectSpecies() {
    if (this.Busy === true) return;
    this.Filters.Species = new Set(this.Filters.Choices.map(speciesChoice => speciesChoice.Code));
    this.Filters.EnsureSelection();
    await this.RefreshNames();
  }

  static async ClearSpecies() {
    if (this.Busy === true) return;
    this.Filters.ResetSpecies();
    await this.RefreshNames();
  }

  static async SelectFolks() {
    if (this.Busy === true) return;
    for (const folkChoice of this.Filters.GetFolks()) this.Filters.Folks.add(folkChoice.Key);
    await this.RefreshNames();
  }

  static async ClearFolks() {
    if (this.Busy === true) return;
    this.Filters.ResetFolks();
    await this.RefreshNames();
  }

  static async OpenGenerator() {
    const { NamesGeneratorApp } = await import('./generator-app.js');
    await new NamesGeneratorApp().render({ force: true });
    await this.close();
  }

  static OpenHistory() {
    new NamesHistoryApp().render(true);
  }

  /* Preserve copy and chat preferences while passing text through safe DOM/HTML boundaries. */
  static async CopyName(event, targetElement) {
    const nameText = targetElement.dataset.name;
    const isRightClick = event.type === 'contextmenu';
    const clickActions = GetNameClickActions(isRightClick);
    if (clickActions.Copy === false && clickActions.Post === false) return;
    if (isRightClick === true) event.preventDefault();
    if (clickActions.Copy === true) {
      await copyToClipboard(nameText);
      targetElement.classList.add('copied');
      setTimeout(() => targetElement.classList.remove('copied'), 1000);
    }
    if (clickActions.Post === true) {
      const messageData = { speaker: ChatMessage.getSpeaker(), content: sanitizeHTML(nameText) };
      ApplyNameChatPrivacy(messageData);
      await ChatMessage.create(messageData);
    }
  }
}
