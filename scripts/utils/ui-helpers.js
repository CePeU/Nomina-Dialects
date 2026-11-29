/**
 * UI helper utilities for the Names module
 */

import { CSS_CLASSES } from '../shared/constants.js';
import { logWarn, logError } from './logger.js';

/**
 * Shows loading state in a container
 * @param {jQuery} html - Container element
 * @param {string} message - Loading message
 */
export function showLoadingState(html, message = null) {
  const loadingMessage = message || game.i18n.localize("nominaDialects.loading-data") || "Lade Namen-Daten...";
  
  html.find('.nd-names-module-form, .nd-names-picker-content, .emergency-content').hide();
  
  if (!html.find('.nd-names-loading-indicator, .nd-names-picker-loading, .emergency-loading').length) {
    html.find('.window-content').prepend(`
      <div class="${CSS_CLASSES.loadingIndicator}" style="text-align: center; padding: 50px;">
        <i class="fas fa-spinner fa-spin" style="font-size: 2em; color: #ff6400;"></i>
        <p style="margin-top: 15px;">${loadingMessage}</p>
      </div>
    `);
  }
}

/**
 * Hides loading state and shows content
 * @param {jQuery} html - Container element
 */
export function hideLoadingState(html) {
  html.find('.nd-names-loading-indicator, .nd-names-picker-loading, .emergency-loading').hide();
  html.find('.nd-names-module-form, .nd-names-picker-content, .emergency-content').show();
}

/**
 * Copies text to clipboard with fallback
 * @param {string} text - Text to copy
 * @param {string} successMessage - Success notification message
 */
export async function copyToClipboard(text, successMessage = null) {
  const message = successMessage || game.i18n.localize("nominaDialects.copied");
  
  try {
    await navigator.clipboard.writeText(text);
    ui.notifications.info(message);
  } catch (error) {
    logWarn("Clipboard API failed, using fallback", error);
    fallbackCopyToClipboard(text, message);
  }
}

/**
 * Fallback clipboard method for older browsers
 * @param {string} text - Text to copy
 * @param {string} successMessage - Success notification message
 */
export function fallbackCopyToClipboard(text, successMessage = null) {
  const message = successMessage || game.i18n.localize("nominaDialects.copied");
  const errorMessage = game.i18n.localize("nominaDialects.copy-error") || "Kopieren fehlgeschlagen";
  
  const textArea = document.createElement("textarea");
  textArea.value = text;
  textArea.style.position = "fixed";
  textArea.style.top = "-9999px";
  document.body.appendChild(textArea);
  textArea.focus();
  textArea.select();

  try {
    document.execCommand('copy');
    ui.notifications.info(message);
  } catch (error) {
    logError("Fallback copy failed", error);
    ui.notifications.error(errorMessage);
  }

  document.body.removeChild(textArea);
}

/**
 * Gets actor species for names generation
 * @param {Actor} actor - The actor to analyze
 * @param {Object} speciesConfig - Species configuration
 * @returns {string} Detected species
 */
export function getActorSpecies(actor, speciesConfig = null) {
  if (!actor) return null;

  const actorData = actor.system || actor.data?.data || {};
  
  if (speciesConfig) {
    const searchFields = speciesConfig.searchFields;
    
    for (const field of searchFields) {
      const value = foundry.utils.getProperty(actorData, field);
      if (value) {
        const normalized = value.toString().toLowerCase();
        
        for (const [species, config] of Object.entries(speciesConfig.speciesMappings)) {
          for (const keyword of config.keywords) {
            if (normalized.includes(keyword.toLowerCase())) {
              return species;
            }
          }
        }
      }
    }
    
    return speciesConfig.defaultSpecies;
  } else {
    // Fallback mapping
    const raceFields = ['race', 'species', 'ancestry', 'details.race', 'details.species'];
    
    for (const field of raceFields) {
      const value = foundry.utils.getProperty(actorData, field);
      if (value) {
        const normalized = value.toString().toLowerCase();
        const raceMapping = {
          'human': 'human',
          'mensch': 'human',
          'elf': 'elf',
          'elfe': 'elf',
          'dwarf': 'dwarf',
          'zwerg': 'dwarf',
          'halfling': 'halfling',
          'halbling': 'halfling'
        };

        for (const [key, mapped] of Object.entries(raceMapping)) {
          if (normalized.includes(key)) {
            return mapped;
          }
        }
      }
    }
    
    return 'human';
  }
}

/**
 * Updates actor name and associated tokens
 * @param {Actor} actor - Actor to update
 * @param {string} name - New name
 */
export async function updateActorName(actor, name) {
  if (!actor) return;

  await actor.update({ name: name });

  const tokens = canvas.tokens.placeables.filter(t => t.actor?.id === actor.id);
  for (const token of tokens) {
    await token.document.update({ name: name });
  }

  if (actor.prototypeToken) {
    await actor.update({
      "prototypeToken.name": name
    });
  }
}

/**
 * Check if nonbinary names are available for a specific species
 * @param {string} language - Language code (e.g., 'de')
 * @param {string} species - Species code (e.g., 'human')
 * @returns {boolean} True if nonbinary names exist for this species
 */
export function hasNonbinaryNamesForSpecies(language, species) {
  if (!language || !species) {
    return false;
  }

  // Get dataManager directly from global module
  const dataManager = window.NominaDialects?.getGlobalDataManager();
  if (!dataManager) {
    return false;
  }

  const packageCode = `${species}-${language}`;
  const pkg = dataManager.getPackage(packageCode);

  if (!pkg || !pkg.data.catalogs || !pkg.data.catalogs.names) {
    return false;
  }

  // Check if the 'names' catalog has any entries with the 'nonbinary' tag
  const namesCatalog = pkg.data.catalogs.names;

  // V4 format supports both 'entries' and 'items' arrays
  const itemsArray = namesCatalog.entries || namesCatalog.items;

  if (!itemsArray || !Array.isArray(itemsArray)) {
    return false;
  }

  // Check if any entry/item has BOTH the 'nonbinary' AND 'firstnames' tags
  // This ensures we're checking for actual nonbinary first names, not just any nonbinary item
  return itemsArray.some(item =>
    item.tags && Array.isArray(item.tags) &&
    item.tags.includes('nonbinary') &&
    item.tags.includes('firstnames')
  );
}