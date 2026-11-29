import { MODULE_ID } from '../shared/constants.js';
import { NN_SCENE_SETTINGS } from '../settings/settings.js';

export class SceneControlsConfig extends foundry.applications.api.HandlebarsApplicationMixin(foundry.applications.api.ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: 'nd-nomina-scene-controls-config', classes: ['nd-nomina-scene-controls-config'],
    window: { title: 'nominaDialects.sceneConfig.title', resizable: true }, position: { width: 530, height: 'auto' },
    actions: { saveSettings: SceneControlsConfig.SaveSettings }
  };
  static PARTS = { content: { template: 'modules/nomina-dialects/templates/scene-controls-config.hbs' } };

  async _prepareContext() {
    const settingValues = {};
    for (const [fieldName, settingData] of Object.entries(NN_SCENE_SETTINGS)) {
      settingValues[fieldName] = game.settings.get(MODULE_ID, settingData.Key) ?? settingData.Default;
    }
    return { Values: settingValues, Issue: this.Issue ?? '', Busy: this.Busy === true };
  }

  /* Keep the existing world-setting keys so installed worlds retain their layout. */
  static async SaveSettings() {
    if (game.user.isGM !== true || this.Busy === true) return;
    const fieldValues = {
      Enabled: this.element.querySelector('[name="Enabled"]').checked,
      Placement: this.element.querySelector('[name="Placement"]').value,
      Parent: this.element.querySelector('[name="Parent"]').value.trim(),
      Order: Number(this.element.querySelector('[name="Order"]').value),
      Emergencyleft: this.element.querySelector('[name="Emergencyleft"]').checked,
      Emergencyright: this.element.querySelector('[name="Emergencyright"]').checked
    };
    if (['sub', 'main', 'main-sub'].includes(fieldValues.Placement) === false || Number.isSafeInteger(fieldValues.Order) === false || this.element.querySelector('[name="Order"]').value.trim().length === 0 ||
        (fieldValues.Placement === 'sub' && fieldValues.Parent.length === 0)) {
      this.Issue = game.i18n.localize('nominaDialects.sceneConfig.invalid');
      // this.Issue = game.i18n.localize('Enter a tool group and a whole-number position.');
      const issueElement = this.element.querySelector('[data-settings-issue]');
      issueElement.textContent = this.Issue;
      return;
    }
    this.Busy = true;
    try {
      for (const [fieldName, settingData] of Object.entries(NN_SCENE_SETTINGS)) {
        await game.settings.set(MODULE_ID, settingData.Key, fieldValues[fieldName]);
      }
      this.Issue = '';
      this.element.querySelector('[data-settings-issue]').textContent = '';
      const reloadMessage = game.i18n.localize('nominaDialects.sceneConfig.reload');
      // const reloadMessage = game.i18n.localize('Scene control settings saved. Reload the world to apply the changes.');
      ui.notifications.info(reloadMessage);
      await this.close();
    } catch {
      this.Issue = game.i18n.localize('nominaDialects.sceneConfig.saveFailed');
      // this.Issue = game.i18n.localize('The settings could not be saved. Please try again.');
      this.element.querySelector('[data-settings-issue]').textContent = this.Issue;
    } finally { this.Busy = false; }
  }
}
