import { NN_EMERGENCY_SETTINGS } from '../settings/settings.js';
import { MODULE_ID } from '../shared/constants.js';
import { logError } from '../utils/logger.js';
import { hasNamesGeneratorPermission } from '../utils/permissions.js';

let emergencyWindow = null;
let openingWindow = false;

/* Shared entry point for the chat and scene-toolbar buttons. */
export async function OpenEmergencyNames() {
  if (openingWindow === true || hasNamesGeneratorPermission() === false) return;
  if (emergencyWindow?.rendered === true) {
    emergencyWindow.bringToFront();
    return;
  }
  openingWindow = true;
  try {
    const { EmergencyNamesApp } = await import('../apps/emergency-app.js');
    emergencyWindow = new EmergencyNamesApp();
    await emergencyWindow.render({ force: true });
  } catch (error) {
    emergencyWindow = null;
    logError('Failed to open emergency names', error);
    ui.notifications.error(game.i18n.localize('nominaDialects.emergency.openError'));
    // ui.notifications.error('Could not open emergency NPC names.');
  } finally {
    openingWindow = false;
  }
}

/* Attach one button to the chat input's current host, including compact chat and popout.
 * chatLog (ChatLog) provides the options; chatElements is the v14 renderChatInput element map.
 */
export function PlaceEmergencyChatButton(chatLog, chatElements) {
  if (chatLog?.options?.stream === true) return;
  let chatButton = document.getElementById('nd-emergency-names-button');
  if (game.settings.get(MODULE_ID, NN_EMERGENCY_SETTINGS.Chat.Key) !== true || hasNamesGeneratorPermission() === false) {
    chatButton?.remove();
    return;
  }
  const chatInput = chatElements?.['#chat-message'] ?? document.getElementById('chat-message');
  const chatControls = chatElements?.['#chat-controls'] ?? document.getElementById('chat-controls');
  const chatContainer = chatInput?.parentElement;
  if (chatContainer?.matches('.chat-form, #chat-notifications') !== true) return;

  if (chatButton === null) {
    chatButton = document.createElement('button');
    chatButton.id = 'nd-emergency-names-button';
    chatButton.type = 'button';
    chatButton.title = game.i18n.localize('nominaDialects.emergency.tooltip');
    // chatButton.title = 'Generate quick NPC names';
    const buttonIcon = document.createElement('i');
    buttonIcon.className = 'fa-solid fa-user-friends';
    buttonIcon.setAttribute('aria-hidden', 'true');
    chatButton.append(buttonIcon, game.i18n.localize('nominaDialects.emergency.button'));
    // chatButton.append(buttonIcon, 'Emergency NPC Names');
    chatButton.onclick = OpenEmergencyNames;
  }

  const chatPosition = game.settings.get(MODULE_ID, NN_EMERGENCY_SETTINGS.Position.Key);
  if (chatPosition === 'top') {
    chatButton.dataset.position = 'top';
    let chatAnchor = chatInput;
    if (chatContainer.matches('.chat-form') === true && chatControls?.parentElement === chatContainer) chatAnchor = chatControls;
    if (chatAnchor.previousElementSibling !== chatButton) chatAnchor.before(chatButton);
  } else {
    chatButton.dataset.position = 'bottom';
    let chatAnchor = chatInput;
    // The optional dice tray is part of the input area when it follows the editor.
    if (chatInput.nextElementSibling?.matches('.dice-tray') === true) chatAnchor = chatInput.nextElementSibling;
    if (chatAnchor.nextElementSibling !== chatButton) chatAnchor.after(chatButton);
  }
}

/* Insert a regular action before the sidebar collapse control, without registering a tab. */
export function PlaceEmergencySidebarButton() {
  const sidebarMenu = document.querySelector('#sidebar-tabs > menu');
  if (sidebarMenu === null) return;
  const existingItem = sidebarMenu.querySelector('#nomina-dialects-emergency-sidebar');
  if (game.settings.get(MODULE_ID, NN_EMERGENCY_SETTINGS.Sidebar.Key) !== true || hasNamesGeneratorPermission() === false) {
    existingItem?.remove();
    return;
  }
  if (existingItem !== null) return;
  const menuItem = document.createElement('li');
  menuItem.id = 'nomina-dialects-emergency-sidebar';
  const actionButton = document.createElement('button');
  actionButton.type = 'button';
  actionButton.className = 'ui-control plain icon fa-solid fa-user-friends';
  actionButton.setAttribute('data-tooltip', '');
  actionButton.setAttribute('aria-label', game.i18n.localize('nominaDialects.emergency.button'));
  // actionButton.setAttribute('aria-label', 'Emergency NPC Names');
  actionButton.onclick = OpenEmergencyNames;
  menuItem.append(actionButton);
  const collapseItem = sidebarMenu.querySelector('[data-action="toggleState"]')?.closest('li');
  sidebarMenu.insertBefore(menuItem, collapseItem ?? null);
}
