/**
 * Names Module - Main entry point
 * Handles initialization, settings, and Foundry VTT integration
 */

import { getGlobalDataManager } from './core/data-manager.js';
import { PrepareNameSources } from './core/name-sources.js';
import { getGlobalGenerator } from './api/generator.js';
import { getGlobalEngine } from './core/engine.js';
import { NamesAPI } from './api-system.js';
import { registerModuleSettings } from './settings/settings-registration.js';
import { registerTokenControls, registerRenderSceneControls, RegisterEmergencySceneControl, BindEmergencySceneControl } from './integrations/token-controls.js';
import { registerCharacterSheetIntegration, registerTokenHUDIntegration, registerTokenContextMenu } from './integrations/character-sheet.js';
import { registerChatCommands } from './integrations/chat-commands.js';
import { hasNamesGeneratorPermission } from './utils/permissions.js';
import { PlaceEmergencyChatButton, PlaceEmergencySidebarButton } from './integrations/emergency-button.js';
import { MODULE_ID, TEMPLATE_PATHS } from './shared/constants.js';
import { updateLogLevel, logInfoL, logDebug, logError } from './utils/logger.js';
import { EnhancedDropdown, initializeEnhancedDropdowns } from './components/enhanced-dropdown.js';
import { getHistoryManager } from './core/history-manager.js';
import { registerHandlebarsHelpers } from './utils/handlebars-helpers.js';
import { SavrasLib } from './savras-lib.js';

// ===== TELEMETRY =====

/**
 * SavrasLib telemetry instance - shared across the module.
 * Instantiated at module level so its auto-registered hooks (init/ready) fire correctly.
 */
const telemetry = new SavrasLib({
  moduleId:       MODULE_ID,
  telemetryUrl:   'https://savras.dnd-session.de/api/v1/telemetry',
  startupMessage: 'Nomina Names (nomina-dialects) loaded – anonymous telemetry active (opt-out in settings)',
});

/** @returns {SavrasLib} */
export function getTelemetry() {
  return telemetry;
}

// ===== MODULE INITIALIZATION =====

/**
 * Module initialization hook - runs once during Foundry startup
 * Sets up the data manager, registers settings, and initializes socket handlers
 */
Hooks.once('init', () => {
  logInfoL("console.module-init");

  // Register Handlebars helpers
  registerHandlebarsHelpers();
  logDebug("Handlebars helpers registered");

  // Register settings
  registerModuleSettings();

  // Register socket handler
  registerSocketHandler();
});

// ===== BACKGROUND LOADING =====

/**
 * Ready hook - runs after Foundry is fully loaded
 * Initializes data loading, emergency button, API registration, and enhanced dropdowns
 */
Hooks.once('ready', () => {
  // Initialize log level FIRST before any logging
  updateLogLevel();

  logDebug("Ready hook - initializing V4 data");

  // Initialize V4 DataManager and Generator
  const generator = getGlobalGenerator();
  generator.initialize().then(() => {
    // Setup NamesAPI after DataManager is ready
    try {
      NamesAPI.setup();
      logDebug("V4 DataManager and NamesAPI initialization completed");

      // Fire API ready event for external modules
      Hooks.callAll('nomina-dialects.api.ready', NamesAPI);
      logDebug("Fired nomina-dialects.api.ready event");
    } catch (error) {
      logError("Failed to setup NamesAPI", error);

      // Fire error event for external modules even when NamesAPI setup fails
      Hooks.callAll('nomina-dialects.api.error', {
        error: error,
        message: "Failed to setup NamesAPI",
        phase: "api-setup"
      });

      // Still fire ready event with null to notify waiting modules
      Hooks.callAll('nomina-dialects.api.ready', null);
      logDebug("Fired nomina-dialects.api.error and nomina-dialects.api.ready (null) events after NamesAPI setup failure");
    }
  }).catch(error => {
    logError("Failed to initialize V4 DataManager", error);

    // Fire error event for external modules when DataManager initialization fails
    Hooks.callAll('nomina-dialects.api.error', {
      error: error,
      message: "Failed to initialize V4 DataManager",
      phase: "data-manager-initialization"
    });

    // Still fire ready event with null to notify waiting modules
    Hooks.callAll('nomina-dialects.api.ready', null);
    logDebug("Fired nomina-dialects.api.error and nomina-dialects.api.ready (null) events after DataManager initialization failure");
  });

  PrepareNameSources();
  if (hasNamesGeneratorPermission() === true) {
    foundry.applications.handlebars.getTemplate(TEMPLATE_PATHS.generator)
      .catch(error => logError('Failed to preload the name generator template', error));
  }

  // Initialize History Manager and apply setting
  const historyManager = getHistoryManager();
  const maxEntries = game.settings.get(MODULE_ID, "historyMaxEntries");
  historyManager.setMaxEntries(maxEntries);
  logDebug(`History Manager initialized with max entries: ${maxEntries}`);

  PlaceEmergencyChatButton(ui.chat);
  PlaceEmergencySidebarButton();

  // Register the API with Foundry's module system
  if (game.modules.get(MODULE_ID)) {
    game.modules.get(MODULE_ID).api = NamesAPI;
    logDebug("API registered with Foundry module system");
  }

  // Register simplified global API access point
  game.NominaDialectsAPI = NamesAPI;
  logDebug("Global API access point registered: game.NominaDialectsAPI");

  // Initialize Enhanced Dropdowns after a short delay to ensure DOM is ready
  setTimeout(() => {
    initializeEnhancedDropdownsForModule();
  }, 200);

  // Fire legacy event for backwards compatibility
  Hooks.callAll('namesModuleReady', NamesAPI);

});

// ===== EVENT SYSTEM FOR API EXTENSIONS =====

/**
 * Hook for external modules to register species data
 * This hook is fired by the DataManager after core species are loaded
 */
Hooks.on('nomina-dialects:coreLoaded', (dataManager) => {
  logDebug("Core species loaded - external modules can now register species");

  // Example for external modules:
  // Hooks.on('nomina-dialects:coreLoaded', (dataManager) => {
  //   dataManager.addApiSpecies({
  //     code: 'genasi',
  //     displayName: 'Genasi',
  //     languages: ['de', 'en'],
  //     categories: ['male', 'female', 'surnames'],
  //     data: {
  //       'de.male': ['Aqualius', 'Brenn', 'Hydro'],
  //       'de.female': ['Aquila', 'Flamina', 'Terra'],
  //       'de.surnames': ['Wasserlauf', 'Glutwind', 'Steinfels']
  //     }
  //   });
  // });
});

// ===== ENHANCED DROPDOWNS INITIALIZATION =====

/**
 * Initializes enhanced dropdowns for the Names module
 * Wraps the general enhanced dropdown initialization with error handling
 */
function initializeEnhancedDropdownsForModule() {
  try {
    // Initialize any existing enhanced dropdowns
    initializeEnhancedDropdowns('select[data-enhanced]');
    logDebug("Enhanced dropdowns initialized");
  } catch (error) {
    logError("Failed to initialize enhanced dropdowns", error);
  }
}

/**
 * Hook into application rendering to replace dropdowns with enhanced versions
 * Only processes Names module applications
 * @param {Application} app - The rendered application
 * @param {jQuery} html - The application's HTML
 * @param {Object} data - The application's data
 */
Hooks.on('renderApplication', (app, html, data) => {
  // Only process Names module apps
  if (!app.constructor.name.includes('Names')) return;

  setTimeout(() => {
    replaceDropdownsInElement(html[0]);
  }, 50);
});

/**
 * Replaces standard dropdowns with enhanced dropdowns in a given element
 * @param {HTMLElement} element - The DOM element to process
 */
function replaceDropdownsInElement(element) {
  try {
    const selectors = [
      '#nd-names-language-select',
      '#nd-names-species-select',
      '#nd-names-category-select',
      '#nd-picker-language',
      '#nd-picker-species',
      '#nd-picker-category'
    ];

    selectors.forEach(selector => {
      const selectElement = element.querySelector(selector);
      if (selectElement && !selectElement.dataset.enhancedInitialized) {
        // Mark as initialized to prevent double-initialization
        selectElement.dataset.enhancedInitialized = 'true';

        // Add enhanced attributes if not present
        if (!selectElement.dataset.enhanced) {
          selectElement.dataset.enhanced = JSON.stringify({
            theme: 'nd-names-orange',
            searchPlaceholder: 'Suchen...',
            virtualScroll: true,
            clearable: false,
            maxVisible: 8
          });
        }

        // Initialize enhanced dropdown
        new EnhancedDropdown(selectElement);
        logDebug(`Enhanced dropdown initialized for ${selector}`);
      }
    });
  } catch (error) {
    logError("Failed to replace dropdowns in element", error);
  }
}

// ===== UI INTEGRATIONS =====

// Foundry moves the same chat input between expanded, compact and popped-out chat.
Hooks.on('renderChatInput', PlaceEmergencyChatButton);
Hooks.on('renderSidebar', PlaceEmergencySidebarButton);

/**
 * Scene Controls integration - adds Names Generator at the configured position
 */
Hooks.on('getSceneControlButtons', (controls) => {
  registerTokenControls(controls);
  RegisterEmergencySceneControl(controls);
});

/**
 * Bind direct main-control actions after scene controls render
 */
Hooks.on('renderSceneControls', (sceneControls, html, data) => {
  registerRenderSceneControls(sceneControls, html, data);
  BindEmergencySceneControl(sceneControls, html);
});

/**
 * Character Sheet Integration - adds Names Picker button next to name field
 */
Hooks.on('renderActorSheet', (app, html, data) => {
  registerCharacterSheetIntegration(app, html, data);
});

/**
 * Token Context Menu integration - adds Names option to token right-click menu
 */
Hooks.on('getTokenContextOptions', (html, options) => {
  registerTokenContextMenu(html, options);
});

/**
 * Token HUD integration - adds Names button to token HUD
 */
Hooks.on('renderTokenHUD', (app, html, data) => {
  registerTokenHUDIntegration(app, html, data);
});

/**
 * Chat Commands integration - handles slash commands for Names module
 */
Hooks.on('chatMessage', (html, content, msg) => {
  registerChatCommands(html, content, msg);
});

// ===== SOCKET HANDLING =====

/**
 * Registers socket handler for inter-client communication
 * Handles permission change notifications between clients
 */
function registerSocketHandler() {
  game.socket.on(`module.${MODULE_ID}`, (data) => {
    if (data.type === "permissionChanged" && data.affectedUsers.includes(game.user.id)) {
      // Import the dialog function dynamically to avoid circular dependencies
      import('./utils/permissions.js').then(module => {
        module.showPermissionChangeDialog();
      });
    }
  });

  logDebug("Socket handler registered");
}

// ===== GLOBAL ACCESS (for backwards compatibility) =====
// Make apps available globally for chat commands and other integrations
window.NominaDialects = {
  NamesGeneratorApp: () => import('./apps/generator-app.js').then(m => m.NamesGeneratorApp),
  NamesPickerApp: () => import('./apps/picker-app.js').then(m => m.NamesPickerApp),
  EmergencyNamesApp: () => import('./apps/emergency-app.js').then(m => m.EmergencyNamesApp),
  NamesHistoryApp: () => import('./apps/history-app.js').then(m => m.NamesHistoryApp),
  NamesRoleConfig: () => import('./apps/role-config.js').then(m => m.NamesRoleConfig),
  hasNamesGeneratorPermission,
  getGlobalDataManager: () => getGlobalDataManager(),
  getGlobalGenerator: () => getGlobalGenerator(),
  getGlobalEngine: () => getGlobalEngine(),
  getHistoryManager: () => getHistoryManager(),
  // Expose API for other modules
  api: NamesAPI,
  // Expose Enhanced Dropdown for external use
  EnhancedDropdown
};
