/** Scene control integration for Foundry VTT v12–v14. */
import { hasNamesGeneratorPermission } from '../utils/permissions.js';
import { logDebug, logError } from '../utils/logger.js';
import { NamesGeneratorApp } from '../apps/generator-app.js';
import { MODULE_ID } from '../shared/constants.js';
import { NN_EMERGENCY_SETTINGS } from '../settings/settings.js';
import { OpenEmergencyNames } from './emergency-button.js';

const CONTROL_NAME = 'nomina-dialects';
const TOOL_NAME = 'nd-names-generator';
const NN_EMERGENCY_CONTROL = 'nomina-dialects-emergency';
let isGeneratorOpening = false;

export function openNamesGenerator() {
  if (isGeneratorOpening || !hasNamesGeneratorPermission()) return;
  isGeneratorOpening = true;
  try {
    new NamesGeneratorApp().render(true);
  } catch (error) {
    logError('Error opening Names Generator:', error);
  } finally {
    setTimeout(() => { isGeneratorOpening = false; }, 500);
  }
}

/** Insert into v12 arrays or v13+ records, respecting existing order values. */
function insertControl(collection, key, value, position) {
  const entries = (Array.isArray(collection) ? collection : Object.values(collection))
    .filter(entry => entry.name !== value.name)
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  const index = position < 0 ? entries.length : Math.min(position, entries.length);
  entries.splice(index, 0, value);
  entries.forEach((entry, order) => { entry.order = order; });
  if (Array.isArray(collection)) collection.splice(0, collection.length, ...entries);
  else collection[key] = value;
}

export function registerTokenControls(controls) {
  if (!game.settings.get(MODULE_ID, 'showInTokenControls') || !hasNamesGeneratorPermission()) return;

  const legacy = Array.isArray(controls);
  const placement = game.settings.get(MODULE_ID, 'sceneControlPlacement');
  const parentName = game.settings.get(MODULE_ID, 'sceneControlParent').trim();
  const configuredOrder = game.settings.get(MODULE_ID, 'sceneControlOrder');
  const order = Number.isInteger(configuredOrder) ? Math.max(-1, configuredOrder) : -1;
  const tool = {
    name: TOOL_NAME,
    title: game.i18n.localize('nominaDialects.title'),
    icon: 'fas fa-user-tag',
    button: true,
    visible: true,
    [legacy ? 'onClick' : 'onChange']: () => openNamesGenerator()
  };

  if (placement === 'sub') {
    // Foundry v12 calls its token control "token", v13+ calls it "tokens".
    const names = ['token', 'tokens'].includes(parentName) ? ['tokens', 'token'] : [parentName];
    const parent = Object.values(controls).find(control => names.includes(control.name));
    if (parent) {
      parent.tools ??= legacy ? [] : {};
      insertControl(parent.tools, TOOL_NAME, tool, order);
      return;
    }
    logDebug('Configured scene control unavailable; adding Nomina to main controls', parentName);
  }

  const control = {
    name: CONTROL_NAME,
    title: tool.title,
    icon: tool.icon,
    visible: true,
    tools: legacy ? [] : {}
  };
  if (legacy) control.layer = 'tokens';
  // v12/v13 discard controls without tools. Direct main clicks are intercepted below.
  if (placement === 'main-sub' || Number(game.release.generation) < 14) {
    insertControl(control.tools, TOOL_NAME, { ...tool }, 0);
  }
  if (placement !== 'main-sub' && !legacy) {
    control.onChange = (event, active) => { if (active) openNamesGenerator(); };
  }
  insertControl(controls, CONTROL_NAME, control, order);
}

/** Bind direct main actions before Foundry's delegated control-selection handler. */
export function registerRenderSceneControls(sceneControls, html) {
  if (!game.settings.get(MODULE_ID, 'showInTokenControls') || !hasNamesGeneratorPermission()) return;
  if (game.settings.get(MODULE_ID, 'sceneControlPlacement') === 'main-sub') return;
  const root = html?.querySelectorAll ? html : (html?.[0] ?? sceneControls?.element);
  if (!root?.querySelectorAll) return;
  for (const button of root.querySelectorAll('[data-control="nomina-dialects"]')) {
    button.onclick = event => {
      event.preventDefault();
      event.stopImmediatePropagation();
      openNamesGenerator();
    };
  }
}

/* Add a standalone v14 toolbar button independently of the generator's scene controls. */
export function RegisterEmergencySceneControl(controls) {
  if (Array.isArray(controls) === true || hasNamesGeneratorPermission() === false ||
      game.settings.get(MODULE_ID, NN_EMERGENCY_SETTINGS.Scene.Key) !== true) return;
  insertControl(controls, NN_EMERGENCY_CONTROL, {
    name: NN_EMERGENCY_CONTROL,
    title: game.i18n.localize('nominaDialects.emergency.title'),
    // title: 'Emergency NPC Names',
    icon: 'fa-solid fa-user-friends',
    visible: true,
    tools: {}
  }, -1);
}

/* Intercept the v14 control button so opening the window keeps the current canvas tool active. */
export function BindEmergencySceneControl(sceneControls, html) {
  if (game.settings.get(MODULE_ID, NN_EMERGENCY_SETTINGS.Scene.Key) !== true) return;
  const renderRoot = html ?? sceneControls.element;
  const sceneButton = renderRoot?.querySelector(`[data-control="${NN_EMERGENCY_CONTROL}"]`);
  if (sceneButton === null || sceneButton === undefined) return;
  sceneButton.onclick = clickEvent => {
    clickEvent.preventDefault();
    clickEvent.stopImmediatePropagation();
    return OpenEmergencyNames();
  };
}
