/**
 * Chat Commands Integration
 * Handles slash commands for Names module
 */

import { hasNamesGeneratorPermission } from '../utils/permissions.js';
import { NamesGeneratorApp } from '../apps/generator-app.js';
import { NamesPickerApp } from '../apps/picker-app.js';
import { NamesHistoryApp } from '../apps/history-app.js';
import { OpenEmergencyNames } from './emergency-button.js';

/**
 * Chat Commands integration - handles slash commands for Names module
 * @param {jQuery} html - The chat message HTML
 * @param {string} content - The message content
 * @param {Object} msg - The message data
 * @returns {boolean} False to prevent message from being sent
 */
export function registerChatCommands(html, content, msg) {
  const commands = ['/dialect-names', '/dialect-picker', '/dialect-emergency', '/dialect-history'];
  if (commands.includes(content) === false) return;
  if (!hasNamesGeneratorPermission()) {
    ui.notifications.warn(game.i18n.localize("nominaDialects.no-permission"));
    // ui.notifications.warn("You do not have permission to use the name generator.");
    return false;
  }

  if (content === '/dialect-names') {
    new NamesGeneratorApp().render(true);
    return false;
  }

  if (content === '/dialect-picker') {
    const controlled = canvas.tokens.controlled;
    if (controlled.length === 1 && controlled[0].actor) {
      new NamesPickerApp({ actor: controlled[0].actor }).render(true);
    } else {
      ui.notifications.warn(game.i18n.localize("nominaDialects.select-one-token"));
    }
    return false;
  }

  if (content === '/dialect-emergency') {
    OpenEmergencyNames();
    return false;
  }

  if (content === '/dialect-history') {
    new NamesHistoryApp().render(true);
    return false;
  }
}
