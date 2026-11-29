import { MODULE_ID } from '../shared/constants.js';

export const NN_NAME_CLICK_SETTINGS = Object.freeze({
  Left: { Key: 'nameClickLeftAction', Default: 'clipboard', Label: 'Left' },
  Right: { Key: 'nameClickRightAction', Default: 'chat', Label: 'Right' }
});

/* Register one client dropdown per mouse button, using the old preferences as the left-click default. */
export function RegisterNameClickSettings() {
  game.settings.register(MODULE_ID, 'nameClickCopy', {
    scope: 'client', config: false, type: Boolean, default: true
  });
  game.settings.register(MODULE_ID, 'nameClickPost', {
    scope: 'client', config: false, type: Boolean, default: false
  });

  const legacyCopy = game.settings.get(MODULE_ID, 'nameClickCopy');
  const legacyPost = game.settings.get(MODULE_ID, 'nameClickPost');
  let leftDefault = NN_NAME_CLICK_SETTINGS.Left.Default;
  if (legacyCopy === false) leftDefault = 'none';
  if (legacyPost === true) {
    leftDefault = 'chat';
    if (legacyCopy === true) leftDefault = 'both';
  }

  const actionChoices = {
    clipboard: game.i18n.localize('nominaDialects.settings.nameClickAction.clipboard'),
    // clipboard: 'Clipboard',
    chat: game.i18n.localize('nominaDialects.settings.nameClickAction.chat'),
    // chat: 'Chat',
    both: game.i18n.localize('nominaDialects.settings.nameClickAction.both'),
    // both: 'Chat and Clipboard',
    none: game.i18n.localize('nominaDialects.settings.nameClickAction.none')
    // none: 'Nothing'
  };

  for (const settingDefinition of Object.values(NN_NAME_CLICK_SETTINGS)) {
    let defaultAction = settingDefinition.Default;
    if (settingDefinition === NN_NAME_CLICK_SETTINGS.Left) defaultAction = leftDefault;
    game.settings.register(MODULE_ID, settingDefinition.Key, {
      name: game.i18n.localize(`nominaDialects.settings.nameClickAction.${settingDefinition.Label}.name`),
      // name: 'Left-click action' or 'Right-click action',
      hint: game.i18n.localize(`nominaDialects.settings.nameClickAction.${settingDefinition.Label}.hint`),
      // hint: 'Choose what happens when you left-click a name.' or 'Choose what happens when you right-click a name.',
      scope: 'client', config: true, type: String, choices: { ...actionChoices }, default: defaultAction
    });
  }
}

/* Resolve copy and chat flags for a name click. isRightClick (boolean) selects right (true) or left (false). */
export function GetNameClickActions(isRightClick) {
  let settingKey = NN_NAME_CLICK_SETTINGS.Left.Key;
  if (isRightClick === true) settingKey = NN_NAME_CLICK_SETTINGS.Right.Key;
  const selectedAction = game.settings.get(MODULE_ID, settingKey);
  return {
    Copy: selectedAction === 'clipboard' || selectedAction === 'both',
    Post: selectedAction === 'chat' || selectedAction === 'both'
  };
}

/* Apply the configured chat visibility to the message data object before creating the message. */
export function ApplyNameChatPrivacy(messageData) {
  const privacyChoice = game.settings.get(MODULE_ID, 'nameClickPostWhisper');
  let messageMode;
  if (privacyChoice === 'whisper') messageMode = 'gm';
  if (privacyChoice === 'public') messageMode = 'public';
  ChatMessage.applyMode(messageData, messageMode);
}

export const NN_SOURCE_SETTINGS = Object.freeze({
  Default: { Key: 'defaultDataFolder', Type: String, Default: '.' },
  Last: { Key: 'lastDataFolder', Type: String, Default: '' },
  Catalog: { Key: 'nameDataFolders', Type: Array, Default: [] }
});

/* Build synchronous Foundry select choices from the catalog populated by source discovery. */
function GetDefaultFolderChoices() {
  const rootFolder = NN_SOURCE_SETTINGS.Default.Default;
  const rootLabel = game.i18n.localize('nominaDialects.sources.root');
  // const rootLabel = 'Standard (data)';
  const catalogFolders = game.settings.get(MODULE_ID, NN_SOURCE_SETTINGS.Catalog.Key);
  const folderChoices = new Map([[rootFolder, rootLabel]]);
  if (Array.isArray(catalogFolders) === true) {
    for (const folderName of catalogFolders) {
      if (typeof folderName === 'string' && folderName.trim().length > 0 && folderChoices.has(folderName) === false) {
        folderChoices.set(folderName, folderName);
      }
    }
  }
  // Retain a previously configured folder even when it is temporarily unavailable.
  const currentFolder = game.settings.get(MODULE_ID, NN_SOURCE_SETTINGS.Default.Key);
  if (typeof currentFolder === 'string' && currentFolder.trim().length > 0 && folderChoices.has(currentFolder) === false) {
    folderChoices.set(currentFolder, currentFolder);
  }
  return Object.fromEntries(folderChoices);
}

export function RegisterSourceSettings() {
  game.settings.register(MODULE_ID, NN_SOURCE_SETTINGS.Default.Key, {
    name: 'nominaDialects.sources.defaultName',
    // name: 'Default name folder',
    hint: 'nominaDialects.sources.defaultHint',
    // hint: 'Name folder for users without a saved selection, e.g. DSA Namen or DnD Namen. A dot (.) uses the data root.',
    scope: 'world', config: true, type: NN_SOURCE_SETTINGS.Default.Type, choices: GetDefaultFolderChoices,
    default: NN_SOURCE_SETTINGS.Default.Default, requiresReload: true
  });
  game.settings.register(MODULE_ID, NN_SOURCE_SETTINGS.Catalog.Key, {
    scope: 'world', config: false, type: Array, default: []
  });
  game.settings.register(MODULE_ID, NN_SOURCE_SETTINGS.Last.Key, {
    scope: 'user', config: false, type: NN_SOURCE_SETTINGS.Last.Type, default: NN_SOURCE_SETTINGS.Last.Default
  });
}

// Persist new selections separately from the existing settings to keep upgrades safe.
export const NN_FOLK_SETTINGS = Object.freeze({
  Generator: { Key: 'generatorLastFolk', Type: String, Default: '' },
  Picker: { Key: 'pickerLastFolk', Type: String, Default: '' },
  Emergency: { Key: 'emergencyFilterFolks', Type: Array, Default: [] },
  Expanded: { Key: 'emergencyFilterExpanded', Type: Object, Default: { Species: false, Folks: false, Groups: {} } }
});

// Wizard defaults are session data; creating files never changes world settings.
export const NN_WIZARD_SETTINGS = Object.freeze({
  Menu: { Key: 'jsonBuilder', Name: 'nominaDialects.wizard.menuName', Hint: 'nominaDialects.wizard.menuHint', Label: 'nominaDialects.wizard.menuLabel' },
  Defaults: { Language: 'en', Species: 'human', Speciesname: '', Folk: 'default', Folkname: '',
    Category: 'names', Categoryname: '', Gender: 'any', Male: '', Female: '', Nonbinary: '', Surnames: '', Entries: '', Rules: '' }
});

/* Register hidden client preferences. Called once during Foundry's init hook. */
export function RegisterFolkSettings() {
  for (const settingDefinition of Object.values(NN_FOLK_SETTINGS)) {
    game.settings.register(MODULE_ID, settingDefinition.Key, {
      scope: 'client', config: false,
      type: settingDefinition.Type, default: settingDefinition.Default
    });
  }
}

export const NN_DIAGNOSTIC_SETTINGS = Object.freeze({ Key: 'showLanguageFileErrors', Default: false });
export const NN_EMERGENCY_SETTINGS = Object.freeze({
  Chat: { Key: 'showEmergencyButton', Type: Boolean, Default: true },
  Position: { Key: 'emergencyChatPosition', Type: String, Default: 'bottom' },
  Scene: { Key: 'showEmergencySceneButton', Type: Boolean, Default: false },
  Sidebar: { Key: 'showEmergencySidebarButton', Type: Boolean, Default: false }
});

/* Register chat visibility and placement, independently of the toolbar settings. */
export function RegisterEmergencySettings() {
  const chatSetting = NN_EMERGENCY_SETTINGS.Chat;
  game.settings.register(MODULE_ID, chatSetting.Key, {
    name: game.i18n.localize('nominaDialects.settings.showEmergencyButton.name'),
    // name: 'Show emergency names in chat',
    hint: game.i18n.localize('nominaDialects.settings.showEmergencyButton.hint'),
    // hint: 'Show the emergency NPC names button in both the expanded and compact chat.',
    scope: 'world', config: true, type: chatSetting.Type, default: chatSetting.Default, requiresReload: true
  });

  const positionSetting = NN_EMERGENCY_SETTINGS.Position;
  game.settings.register(MODULE_ID, positionSetting.Key, {
    name: game.i18n.localize('nominaDialects.settings.emergencyChatPosition.name'),
    // name: 'Emergency names button position',
    hint: game.i18n.localize('nominaDialects.settings.emergencyChatPosition.hint'),
    // hint: 'Place the button above or below the chat input area.',
    choices: {
      top: game.i18n.localize('nominaDialects.settings.emergencyChatPosition.top'),
      // top: 'Above',
      bottom: game.i18n.localize('nominaDialects.settings.emergencyChatPosition.bottom')
      // bottom: 'Below'
    },
    scope: 'world', config: true, type: positionSetting.Type, default: positionSetting.Default, requiresReload: true
  });
}

export const NN_SCENE_SETTINGS = Object.freeze({
  Enabled: { Key: 'showInTokenControls', Type: Boolean, Default: true },
  Placement: { Key: 'sceneControlPlacement', Type: String, Default: 'sub' },
  Parent: { Key: 'sceneControlParent', Type: String, Default: 'tokens' },
  Order: { Key: 'sceneControlOrder', Type: Number, Default: -1 },
  Emergencyleft: NN_EMERGENCY_SETTINGS.Scene,
  Emergencyright: NN_EMERGENCY_SETTINGS.Sidebar
});

export function RegisterDiagnosticSettings() {
  game.settings.register(MODULE_ID, NN_DIAGNOSTIC_SETTINGS.Key, {
    name: 'nominaDialects.diagnostics.name',
    // name: 'Show language file errors',
    hint: 'nominaDialects.diagnostics.hint',
    // hint: 'Show missing files, language mismatches and broken catalog or recipe references as notifications after loading data.',
    scope: 'client', config: true, type: Boolean, default: NN_DIAGNOSTIC_SETTINGS.Default, requiresReload: true
  });
}

export function RegisterSceneSettings(sceneConfigClass) {
  for (const settingData of Object.values(NN_SCENE_SETTINGS)) {
    game.settings.register(MODULE_ID, settingData.Key, {
      scope: 'world', config: false, type: settingData.Type, default: settingData.Default, requiresReload: true
    });
  }
  game.settings.registerMenu(MODULE_ID, 'sceneControlsConfig', {
    name: 'nominaDialects.sceneConfig.title',
    // name: 'Scene controls',
    hint: 'nominaDialects.sceneConfig.hint',
    // hint: 'Configure the generator and emergency name buttons in the toolbars.',
    label: 'nominaDialects.sceneConfig.open',
    // label: 'Configure scene controls',
    icon: 'fas fa-toolbox', type: sceneConfigClass, restricted: true
  });
}
