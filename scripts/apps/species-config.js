import { MODULE_ID } from '../shared/constants.js';
import { GetSourceSpeciesGroups } from '../core/name-sources.js';

export class NamesSpeciesConfig extends foundry.applications.api.HandlebarsApplicationMixin(foundry.applications.api.ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: 'nomina-dialects-species-config', classes: ['nomina-dialects-species-config'],
    window: { title: 'nominaDialects.speciesConfig.title', resizable: true },
    position: { width: 700, height: 600 },
    actions: { enableAll: NamesSpeciesConfig.EnableAll, disableAll: NamesSpeciesConfig.DisableAll,
      resetSpecies: NamesSpeciesConfig.ResetSpecies, saveSpecies: NamesSpeciesConfig.SaveSpecies }
  };
  static PARTS = { content: { template: 'modules/nomina-dialects/templates/species-config.hbs' } };

  async _prepareContext() {
    const speciesSettings = game.settings.get(MODULE_ID, 'availableSpecies') ?? {};
    const folderGroups = await GetSourceSpeciesGroups();
    const indexedCodes = new Set(folderGroups.flatMap(folderGroup => folderGroup.Species.map(speciesRow => speciesRow.Code)));
    const moduleApi = game.modules.get(MODULE_ID)?.api;
    const extensionGroups = new Map();
    for (const [speciesCode, speciesData] of moduleApi?.dataManager?.apiSpecies ?? []) {
      const moduleId = speciesData.callingModule ?? '';
      const extensionName = game.modules.get(moduleId)?.title ?? moduleId;
      let displayName = speciesData.displayName;
      if (typeof displayName !== 'string') displayName = displayName?.[game.i18n.lang] ?? displayName?.en ?? displayName?.de ?? speciesCode;
      if (extensionGroups.has(extensionName) === false) extensionGroups.set(extensionName, []);
      extensionGroups.get(extensionName).push({ Code: speciesCode, Name: displayName });
      indexedCodes.add(speciesCode);
    }
    const otherSpecies = (moduleApi?.getAllSpeciesCodes() ?? []).filter(speciesCode => indexedCodes.has(speciesCode) === false);
    const extensionLabel = game.i18n.localize('nominaDialects.speciesConfig.extensionSpecies');
    // const extensionLabel = 'Extension Species';
    if (otherSpecies.length > 0) extensionGroups.set('', [...(extensionGroups.get('') ?? []),
      ...otherSpecies.map(speciesCode => ({ Code: speciesCode, Name: speciesCode }))]);
    for (const [extensionName, speciesRows] of extensionGroups) {
      folderGroups.push({ Name: extensionName || extensionLabel, Species: speciesRows, Builtin: false });
    }
    this.Builtin = new Set(folderGroups.filter(folderGroup => folderGroup.Builtin)
      .flatMap(folderGroup => folderGroup.Species.map(speciesRow => speciesRow.Code)));
    for (const folderGroup of folderGroups) {
      for (const speciesRow of folderGroup.Species) speciesRow.Enabled = speciesSettings[speciesRow.Code] !== false;
    }
    return { Groups: folderGroups };
  }

  _onRender(context, options) {
    super._onRender(context, options);
    const searchInput = this.element.querySelector('[data-species-search]');
    searchInput.oninput = () => {
      const searchText = searchInput.value.trim().toLocaleLowerCase(game.i18n.lang);
      for (const groupSection of this.element.querySelectorAll('[data-species-group]')) {
        for (const speciesLabel of groupSection.querySelectorAll('label')) {
          speciesLabel.hidden = speciesLabel.textContent.toLocaleLowerCase(game.i18n.lang).includes(searchText) === false;
        }
        groupSection.hidden = groupSection.querySelector('label:not([hidden])') === null;
      }
    };
    for (const speciesInput of this.element.querySelectorAll('[data-species-code]')) {
      speciesInput.onchange = () => {
        // The global world setting applies to the same species in every folder.
        for (const otherInput of this.element.querySelectorAll('[data-species-code]')) {
          if (otherInput.dataset.speciesCode === speciesInput.dataset.speciesCode) otherInput.checked = speciesInput.checked;
        }
      };
    }
  }

  static EnableAll() {
    for (const speciesInput of this.element.querySelectorAll('[data-species-code]')) speciesInput.checked = true;
  }

  static DisableAll() {
    for (const speciesInput of this.element.querySelectorAll('[data-species-code]')) speciesInput.checked = false;
  }

  static ResetSpecies() {
    for (const speciesInput of this.element.querySelectorAll('[data-species-code]')) {
      speciesInput.checked = this.Builtin.has(speciesInput.dataset.speciesCode);
    }
  }

  static async SaveSpecies() {
    if (game.user.isGM !== true || this.Busy === true) return;
    const speciesSettings = { ...game.settings.get(MODULE_ID, 'availableSpecies') };
    const visibleCodes = new Set();
    for (const speciesInput of this.element.querySelectorAll('[data-species-code]')) {
      const speciesCode = speciesInput.dataset.speciesCode;
      visibleCodes.add(speciesCode);
      Object.defineProperty(speciesSettings, speciesCode, { value: speciesInput.checked, enumerable: true, writable: true, configurable: true });
    }
    this.Busy = true;
    try {
      await game.settings.set(MODULE_ID, 'availableSpecies', speciesSettings);
      ui.notifications.info(game.i18n.format('nominaDialects.speciesConfig.saved', {
        enabled: [...visibleCodes].filter(speciesCode => speciesSettings[speciesCode]).length, total: visibleCodes.size
      }));
      // ui.notifications.info('Species configuration saved: {enabled}/{total} enabled');
      await this.close();
    } catch {
      ui.notifications.error(game.i18n.localize('nominaDialects.speciesConfig.saveFailed'));
      // ui.notifications.error('Species settings could not be saved.');
    } finally { this.Busy = false; }
  }
}
