# Changelog

All notable changes to the Nomina Names module will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

- The documentation is available in English, with a home page for readers and extension authors.

## [1.1.2] - 2026-11-29

- Removed text shadows from emergency name cards and enlarged the gender symbols.

## [1.1.1] - 2026-11-29

- Emergency NPC name cards use clear, light text for names, species and dialects. Gender colors appear on the card backgrounds.

## [1.1.0] - 2026-11-28

- Both emergency toolbar buttons are configurable in the Scene Controls menu.
- The default name folder setting offers the data root and discovered name folders in a dropdown.
- The local distribution ZIP includes a top-level folder named `nomina-dialects`.

## [1.0.0] - 2026-11-28

- Nomina Names now uses the independent Foundry module ID `nomina-dialects` and its own settings, localization, API, UI identifiers and chat commands.
- The generator remembers each user's last successfully selected folder in the world.
- Manage Species scrolls independently of its action footer and lists species grouped by installed name folder, plus registered extensions.
- An optional two-person shortcut opens Emergency NPC Names from the right sidebar.

## [3.12.0] - 2026-11-28

### Added

- Live search in the emergency species and folk/dialect filters. Searching retains existing selections and reveals matching folk groups.
- The emergency names button can be shown above or below the input in both expanded and compact chat. A separate setting adds a two-person icon to the left scene toolbar.

### Changed

- The generator preloads its template at startup and reuses the startup folder discovery on first open.

## [3.11.0] - 2026-11-28

### Added

- Separate left- and right-click settings for individual names in the generator, emergency names and history. Each button can copy to the clipboard, post to chat, do both or do nothing. Left-click defaults to copying and right-click defaults to posting with the configured chat privacy.

### Changed

- Existing clipboard and chat preferences provide the initial left-click setting.

## [3.10.1] - 2026-11-07

### Fixed

- Wizard folk suggestions refresh immediately after species or content-language changes without discarding entered data. Suggestions also come from the selected source index, imported packages and saved datasets when active-world packages are unavailable.
- Opening a code field shows all choices even if its current value has no match. Typing still filters the list; scrolling, keyboard selection and custom codes remain supported.
- Initial wizard language/species defaults prefer available source data, so an English UI can edit a German-only source with usable folk suggestions. Explicit custom codes remain editable.

### Changed

- Open JSON files and Open guided recipe editor are adjacent, separate actions with individual tooltips. Step 1 also shows a distinct explanation for each action.

## [3.10.0] - 2026-11-07

### Added

- The optional client setting **Show language file errors** reports missing data files, index/package language mismatches and broken catalog, recipe or collection references. Reference checks run after merging all sibling files and exclude optional references.
- Dedicated GM-only ApplicationV2 settings window for scene-control visibility, placement, tool group and position. Existing world-setting keys and values are preserved.
- Validated public `getAvailableFolks(language, species, locale)` API, retaining `GetAvailableFolks` as an alias. Name generation, catalog generation and catalog/collection discovery now consistently accept and validate a folk selection.

### Fixed

- Wizard species, folk and category code suggestions use scrollable, searchable editable lists with keyboard navigation. All suggestions remain reachable, including long folk/category lists; custom codes remain supported.
- Unknown folk IDs raise a specific `api.invalid-folk` error before generating names. Catalogs and collections unavailable for the selected folk are excluded from API discovery.

## [3.9.0] - 2026-11-07

### Added

- Guided ApplicationV2 recipe editor with catalog creation, editable entries, tags, kinds, weights and grammatical gender/article properties.
- Ordered recipe blocks for literals, filtered catalog selections, prior aliases, preposition phrases and calls to other recipes. Includes tag agreement, distinct selections, text transforms and post-processing options.
- Isolated preview, detached editing with explicit apply, multi-catalog package import/export and category-to-recipe binding for normal name generation.
- Validation rejects forward/missing aliases and recursive recipe calls; unfamiliar imported blocks remain available in the advanced JSON editor.

### Fixed

- Optional selections skip absent catalogs and empty/no-match selections using structured error types.
- Composed categories remain available even when their output catalog is empty, including literal-only recipes for a declared folk.

## [3.8.0] - 2026-11-07

### Added

- JSON wizard includes loaded and saved custom categories in its suggestions. Categories can be created, relabeled, edited and imported/exported as v4 datasets.
- Collapsible recipe and rule editor for native v4 `recipes`, `langRules` and `output`, including loading current rules and opening/saving standalone rule files.
- Rule validation checks recipe IDs, pattern structures and local catalog references. The first custom recipe runs in the isolated preview engine.

### Fixed

- Category choices use the selected folk's generation view, including generic and shared fallback entries; empty and hidden catalogs are excluded.
- Switching folks refreshes categories and clears selections that are no longer available, including the Cyclopean/island category mismatch.

## [3.7.1] - 2026-11-07

### Changed

- Filters and dropdowns sort alphabetically by display name, including translated species, folk and category names.
- The emergency window groups folk filters under collapsible species headings. Each entry has its own row and the species name appears once per group.
- Click a filter entry to select it alone or use Ctrl+click to toggle additional entries. Each filter keeps at least one usable selection.
- The client remembers which species groups are expanded.

## [3.7.0] - 2026-11-06

### Added

- Added a game world/name folder selector to the generator's basic settings. The datasets under `data/DSA Namen` and `data/DnD Namen` have separate indexes.
- Added a world setting for the initial folder. Existing installations still use `data/` through the default value `.`.
- Foundry v14's FilePicker discovers folders and exposes the list to players. An optional `data/sources.json` can also supply the list.

### Changed

- Folder switching loads all enabled files before replacing the index, packages and filter cache. A load error keeps the previous data active.
- Open name windows refresh their selections. The module discards late generation results from the previous folder.
- The JSON wizard reads and exports the folder active when it opened, even if the generator later switches folders.

## [3.6.0] - 2026-11-06

### Added

- Open existing v4 JSON datasets in the wizard, individually or in batches with an optional source index, and edit saved datasets from the export basket.
- Preserve imported filenames, recipes, extension metadata, item weights and translations when editing names. Invalid or unsupported imports leave current input intact.

## [3.5.2] - 2026-11-06

### Fixed

- Bundled JSON wizard styles into the existing main stylesheet. Cached or older manifests no longer leave the wizard unstyled after an update.
- Kept Back and Next in one non-wrapping row beneath the full-height, four-column entry table.

## [3.5.1] - 2026-11-06

### Fixed

- Emergency NPC gender colors now share the generator's card palette and remain visible without a global text-color override.
- Folk/dialect selections use the same enhanced dropdown as the other generator controls, retain their selected value and refresh after data changes.
- Sparse wizard datasets no longer fail because of missing optional surnames, titles or nicknames. Gender choices follow the selected folk's actual data; successful partial results no longer trigger a false filter-error notification.

### Changed

- Emergency NPC Names reuses the generator's window, action button and name-card theme.
- The JSON wizard places male, female, nonbinary and surname entry lists in four table columns with grouped headings and full-height text areas. Back and Next sit side by side below the table.

## [3.5.0] - 2026-11-06

### Added

- GM settings menu with an ApplicationV2 JSON wizard for language, species, folk/dialect and category data.
- Guided entry of person-name components or catalog entries, validation and an isolated generation preview.
- Multiple datasets per export, JSON previews and individual JSON or combined ZIP downloads. The updated index preserves existing references and metadata and is refreshed before download.
- Regression tests for generated data, real index loading, wizard navigation, native downloads and ZIP interoperability.

## [3.4.1] - 2026-11-06

### Fixed

- Added explicit Standard folk metadata to every shipped data package and the package index, preserving existing names and recipes.
- The extended generator now starts with an available language, Humans (or the first available species), Standard folk and the Names category. Removed saved choices fall back to available values.
- Restoring selections now refreshes enhanced-dropdown dependencies so the category selector remains usable.

## [3.4.0] - 2026-11-06

### Added

- Folk/dialect selection between species and category in the name generator and picker, including remembered selections.
- Optional folk metadata on catalog items, data files and index entries. Existing data remains available as Standard, without migration. All generation paths, custom recipes and history support the selection.
- Independent species and folk filters in Emergency NPC Names, including Select all, Unselect all with a valid default, remembered selections and persistent expansion state.
- Configurable Nomina scene control placement, retaining token tools as the default.
- Runtime-only ZIP build script and regression tests covering folk filtering, legacy data, filter state and emergency actions.

### Changed

- Emergency NPC Names now has top actions, collapsible filters on the left and an independently scrolling name list on the right. Copy/chat actions and gender colors remain available.
- Generator, picker and emergency window now use ApplicationV2. Minimum supported Foundry version is v14.

### Added

- Configurable Nomina scene control placement: direct main action, main control with submenu, or tool in an existing group, with configurable group ID and position. Supports Foundry v12–v14 and retains token tools as the default.

## [3.3.2] - 2026-04-08

### Fixed

- Used a stable `/releases/latest/download/` URL in `module.json` so the workflow could use the same URL for each release.

## [3.3.1] - 2026-04-08

### Fixed

- The workflow created the GitHub release with `softprops/action-gh-release` before notifying Foundry VTT.
- The workflow used `jq` to set the download URL in `module.json` for the current release.
- The pre-commit hook limited JSON minification to `data/*.json` so `module.json` stayed readable.

## [3.3.0] - 2026-04-08

### Added

- **English Orc Names**: Complete English orc name data
  - Female names, surnames, titles, nicknames
  - Massively expanded procedural name generation (prefixes, suffixes, infixes)
  - Full parity with German orc name data

- **Orc Settlements**: New settlement name category for orcs
  - English and German settlement names
  - Registered in index.json as new orc category

- **Saved selections** in the emergency window, generator and picker
  - Species filters, category selections and options are restored after closing and reopening the window.
  - The module stores selections through `game.settings` with `user` scope.

### Changed

- **Foundry VTT v12–v14 compatibility**
  - Added the v14 `activateSceneControls` hook alongside `controlTool` for v13.
  - Restored v12 support with array-based token controls and jQuery fallbacks for DOM selectors.
  - `renderSceneControls` accepted jQuery in v12 and `HTMLElement` in v13 and later.
  - The emergency button used jQuery fallback selectors for the v12 DOM.
  - The manifest's verified version moved from v13 to v14, with v12 still the minimum for this release.

### Fixed

- Removed telemetry chat whispers. `send()` returns an array, so reading `.title` and `.content` produced an “undefined undefined” whisper on first open. SavrasLib already displayed a popup.

- Renamed emergency generator tracking from `usedNameCombinations` to `failedCombinations`. The generator now blocks a combination after a failed attempt.

## [3.2.0] - 2026-01-22

### Added

- **English Goblin Names**: Complete goblin name data in English
  - Surnames with procedural generation
  - Titles for goblin characters
  - Expanded name variety

- **German Orc & Goblin Names**: Orc and goblin name data in German
  - Complete name data for both species
  - First names, surnames, and titles

- **Gender Color Coding for Emergency App**: Color-coded generated names in emergency generator
  - Gender-specific colors for better visual distinction
  - Consistent display with generator app

### Changed

- **API Documentation**: Complete API documentation rewrite
  - New quickstart section for fast onboarding
  - Simplified examples and better structure
  - Shorter, more understandable explanations

- **Codebase improvements** across 20 tasks
  - Made code structure and formatting more consistent.
  - Improved error handling and logging.

- **API input validation**
  - Validates language, species, gender, components, format, catalog, tags and count.
  - Uses consistent error types and messages through `error-helper.js`.

### Fixed

- **Gender Color Application**: Colors now only apply to gender-relevant name parts
  - Fixes issue with surnames and titles without gender context

- Clears the gender color cache when switching species or categories so stale colors cannot carry over.

- **Too Few Names Generated**: Emergency generator now guarantees 6 names with improved retry logic
  - New retry loop with TARGET_NAME_COUNT (6) and MAX_ATTEMPTS (100) constants
  - Tracks already tried species+gender combinations to avoid duplicates
  - Weighted gender distribution (40% male, 40% female, 20% nonbinary)
  - Smart fallback chain tries alternative genders on errors
  - `_buildFallbackChain()` method implements bidirectional fallback strategy
  - `_generateNameWithFallback()` method enables gender fallback with logging
  - Better debug logging shows progress and failed attempts

- **Multi-Gender Generation Improved**: Generator app now uses retry loop for multiple genders
  - Generates one name at a time instead of batch request
  - MAX_ATTEMPTS = count * 5 enables robust generation even with limited data
  - Prevents duplicates through set-based tracking across all genders
  - Final shuffle for good gender distribution
  - Warning logging when not enough unique names could be generated
  - Comprehensive JSDoc documentation of retry logic

## [3.1.0] - 2025-01-18

### Added

- **English non-binary names** for Aasimar, Dragonborn, Dwarf, Elf, Gnome, Halfling, Human and Tiefling, matching the coverage of the German datasets.
- **Configurable gender colors** for male, female and non-binary names, including mixed-gender results. A settings dialog controls the colors and the renderer derives theme-compatible colors from the generated parts.
- **Expanded datasets** with English Aasimar nicknames and titles, more German titles, English Halfling taverns and English Tiefling titles.
- **Generate button placement** in Module Settings → Nomina Names, addressing issue #11. **Legacy** keeps the button below the options by default. **Floating** sticks it to the bottom of the options panel. **Result** places it beside the copy button for quick regeneration.
- **GENERATE blocks in JSON format 4.1** execute a recipe to produce a complete result. SELECT blocks pick individual catalog items such as prefixes, suffixes or raw entries.
  - The simplified syntax `"from": "packageName"` chooses a recipe from a specified collection or from the first available collection with recipes.
  - `"from": "recipe", "key": "recipe_id"` runs a specified recipe directly.
  - `"from": "catalog", "key": "catalog_name", "collection": "collection_id"` supports explicit catalog generation. Prefix the catalog with the package code for cross-package references, as in `"dwarf-en:settlements"`.
  - A collection can list recipes in `"recipes": ["template_0", "compound_names"]`. GENERATE picks one and assembles the full result.
  - Apply `transform` to the generated text. `Demonym` turns a place into a name for its inhabitants, as in Hamburg → Hamburger. `possessive` produces forms such as Peter's in English or Peters in German.
  - English demonyms use 26 suffix rules, such as `-ton` → `-tonian` and `-pool` → `-pudlian`. Other rules include `-land` → `-lander`, `-ia` → `-ian`, `-burg` → `-burger` and `-ford` → `-fordian`. Fallbacks cover unknown endings.
  - Existing SELECT syntax remains supported. See [[json_v_4_spec|the JSON format specification]], sections 3.2 and 3.7.
  - Examples of the four calls

    ```jsonc
    // Use the named collection to generate a complete settlement name.
    { "generate": { "from": "settlements", "collection": "procedural_settlements" }, "transform": "Demonym" }

    // Use the first settlement collection that contains recipes.
    { "generate": { "from": "settlements" }, "transform": "Demonym" }

    // Run a specific recipe.
    { "generate": { "from": "recipe", "key": "procedural_template_0" }, "transform": "Demonym" }

    // Use a collection from another package.
    { "generate": { "from": "catalog", "key": "dwarf-en:settlements", "collection": "procedural" }, "transform": "Demonym" }
    ```

- **Genitive and possessive transformer** for German genitives and English possessives. `genitive` and `possessive` are case-insensitive. Patterns accept either `"transform": "genitive"` or `"transform": { "type": "genitive" }`.
  - German endings `-s`, `-ß`, `-x`, `-z` and `-tz` take an apostrophe, as in Hans → Hans'. Most other names, including those ending in `-e`, `-er`, `-el` and `-en`, take `-s`, as in Maries, Peters and Wilhelms.
  - English names ending in `-s` take an apostrophe, as in Charles → Charles'. Other names take `'s`, as in Peter → Peter's.
  - The transformer supports shop or tavern names such as `Peters Taverne` and `Annas Laden`.

### Changed

- **TitleCase** preserves lowercase letters after an apostrophe, as in `Peter's Shop`. It works with accented names such as François, Müller and José.
- **Emergency species filter** uses a compact, collapsible fieldset with inline species toggles. All species start selected. **Select all** selects every species and **Humans** selects Humans or the first species alphabetically. The display shows the selected count and keeps at least one selection. The filter animates when opened or closed and supports English and German.
- **Name click settings** control clipboard copying and chat posting independently in the generator, emergency window and history. Copy is on by default and chat is off. Chat can follow the current roll mode, whisper to the GM or post publicly. If both are disabled, a notification explains the settings. Labels are available in English and German.
- **Procedural generation beta** adds recipe-based collections in JSON format 4.0.1 alongside tag-based catalog filters. Recipe collections choose a random recipe for each result and avoid duplicates. Nine dwarf settlement templates produce names such as `Eisentor`, `Goldhalle der Steinfäuste` and `Granitburg`. The generator displays both collection types as checkboxes and allows combinations.

- **Emergency chat button** uses native DOM insertion and listens for `renderChatLog`, `closeChatLog`, `activateChatLog`, `deactivateChatLog` and `collapseSidebar`. `moveEmergencyButton()` positions it when chat pops out, the sidebar collapses or tabs change. Padding increased to `2em`.
- **Generator collections** use a random recipe per name for recipe-based collections and batch tag filtering for tag-based collections. Both types can be selected together.

### Fixed

- Corrected catalog references in recipes across species packages and deduplicated recipe IDs when loading packages from several files.
- Registered missing species title files in `data/index.json`.
- Added a dark background to empty dropdown results and corrected the picker gender localization keys.
- Changing collection checkboxes now creates a fresh dynamic recipe with the selected tags. Recipe lookup skips cached IDs with the `_dynamic_` prefix. This applies to categories such as religious books, novels, scientific treatises and humorous titles. Debug logs record recipe creation and use in `generator.js`.
- The generator shows the non-binary option when the setting is on and the current species has matching data. `hasNonbinaryNamesForSpecies()` centralizes the check. The UI reads the data manager through `window.NamesModule.getGlobalDataManager()` and refreshes the gender options after each species change.
- Refined generator layout and styling. The emergency window handles missing data and invalid species more reliably, and the data manager validates species data and logs more detail.
- Added the synchronous `getAllSpeciesCodes()` API. It returns codes for all languages in alphabetical order. The species configuration uses it to avoid a missing-method error. See [[api-documentation|Information Functions in the API reference]].
- The generator uses the default name count setting.
- The generator search uses a case-insensitive filter with a 150 ms debounce. It keeps the search after regeneration and shows a localized message when no name matches. The input uses the ID `names-search-input` for event binding.
- Recipe generation tracks unique results across all generation methods. It stops after ten attempts per requested result and warns when it cannot produce enough unique names.
- The format field handles escaped quotes and updates when component checkboxes change. It starts with a placeholder and inserts only the selected components, in the order `{title} {firstname} "{nickname}" {surname}`.

## [3.0.0] - 2025-10-09

### Major update to JSON format 4.0.0

This release reorganized the name data for more flexible generation and faster loading.

### Added

- **JSON format 4.0.0** groups related species data in packages per language. `catalogs` organize names, settlements and other entries. Entries can have `tags` for filtering, `attrs` for metadata and `w` for weight.
- Recipes assemble complex results. Output transforms such as `TrimSpaces` and `CollapseSpaces` format the result. Language rules handle locale-specific grammar. `vocab` localizes tags and icons and collections provide preset filters. See [[json_v_4_spec|the JSON format specification]].
- **Core architecture** separates data, generation and UI. The engine coordinates generation, the composer assembles the parts and the selector applies weights and filters.
- **Package index** groups files by species and category, supports multiple languages per package, enables or disables individual files, centralizes species labels and configures locale fallbacks.
- **Name data files** split the monolithic `*.names.json` files into separate sets for female, male and non-binary names, nicknames, surnames and titles. This makes each category easier to edit. All eight species migrated in both German and English.
- **Data manager** adds 4.0.0 and 4.0.1 package loading, retains 3.x compatibility, caches packages, supports tag queries and provides catalog access.
- **Public API** adds named generation methods for other modules and `registerPackage()` and `registerPackages()` for third-party content registration at runtime.

### Changed

- Migrated name files to granular JSON 4.0.0 files. Settlements use tags and catalogs. Books, ships, shops and taverns use vocabulary and collections. Pets and weapons also moved to the new format.
- The generator uses catalog selection and tag filters, integrates the new engine, composer and selector, and has improved error handling.
- The picker uses package-based data access and improved rendering. The emergency window, history and API all use the new format.
- The English and German locales now include catalog labels and more consistent UI labels.
- Updated styles for tags, filtering, dropdowns and the emergency and history windows. Updated Handlebars templates to display and store v4 data.

### Deprecated

- JSON 3.x remains supported. Content creators should migrate legacy `*.names.json` files to the package structure.

### Fixed

- Package caching improves load time. The new structures reduce memory use and make the code easier to maintain.

### Developer notes

- The split name files replace the old `*.names.json` files. The index keeps the old entries disabled. Existing copies can be enabled in the index.
- `loadSpeciesData()` now loads packages. The data manager adds `getCatalog()`, `queryItems()`, `getPackages()` and `registerPackage()`. External modules can register packages at runtime.
- Content creators can use [[json_v_4_spec|the format specification]]. Extension authors can use [[api-documentation|the API reference]].
- The release was tested with all eight species, both languages, backward compatibility with format 3.x and large datasets.

### Technical details

The engine, composer, selector, public generator API and v4 specification were added. The data manager was rewritten with about 60% less code, the generator and initialization were updated and the index format changed. The data migration changed 67 files, removed about 78,000 lines and added about 27,000 lines, for a net reduction of about 50,000 lines.

## [2.2.0] - 2025-10-04

### Added
- **Template-based Procedural Name Generation**: Implemented a new template system for generating names dynamically using placeholders and component libraries
  - Supports simple placeholder syntax like `{metal}{building}` that gets replaced with random values from component lists
  - Added support for filter syntax `{placeholder|filter}` to prepare for future grammar features (declensions, cases, etc.)
  - Three generation modes supported: static entries only, procedural templates only, or hybrid mode (randomly picks between static and generated)
  - Fully backward compatible with all existing JSON formats (2.x, 3.0.x, 3.1.x)
- Added new template parser utility (`scripts/utils/template-parser.js`) that handles placeholder replacement and validation
- Created comprehensive documentation for the template system in Format Specification 3.2.0
- **Dwarf Settlements: Procedural Beta**: Added experimental procedural generation for dwarf settlements
  - New "Prozedural (Beta)" subcategory in German dwarf settlements with 9 different template patterns
  - Includes component libraries with 60+ building blocks: metals, stones, building types, clan names, and location suffixes
  - Generates authentic-sounding names like "Eisenschmiede", "Goldhalle der Steinklaue", "Steinburg", "Festung Mithrilgrube"
  - All existing static settlement entries remain unchanged

### Changed
- Updated `NamesDataManager.getSubcategoryData()` to return full subcategory objects when templates are present (instead of just entries array)
- Extended name generator with template support in both categorized content and subcategory selection
- Added template validation to prevent generation errors from missing components

### Fixed
- Data manager now correctly handles subcategories that use templates instead of static entries

## [2.1.1] - 2025-10-04

### Fixed
- **Module Loading**: Fixed critical loading error in published version that prevented module initialization

## [2.1.0] - 2025-10-04

### Added
- **Generation History Feature**: Track all generated names in a dedicated history window
  - Displays last 100 generated names (configurable 10-200 in settings)
  - Accessible from all three apps (Generator, Picker, Emergency) via history button
  - **Search and Filter**: Real-time search and filter by source (Generator/Picker/Emergency/All)
  - **Multi-select**: Select multiple names with checkboxes for batch operations
  - **Quick Actions**:
    - Single-click on name to copy
    - Copy selected names
    - Copy all visible names
    - Export history to JSON
    - Clear history
  - **Rich Display**: Shows name, 
  - **Gender Display**: For names category, displays gender (male/female/neutral/random) in subcategory column

### Changed
- **i18n Structure**: Refactored gender localization keys to `names.gender.*` format
  - Added support for: male, female, nonbinary, neutral, random
  - Applies to both German and English translations

### Fixed
- **History Display**: Empty search results no longer break the UI
  - Search field and filters remain functional when no results found
  - Empty state message displayed within table instead of replacing entire content area

## [2.0.3] - 2025-10-03

### Added
- **Favourite/Pin Feature**: Names can now be pinned/favourited in the generator app
  - Pin button for each generated name
  - Visual indicator for favourited names
  - Improved user experience for tracking preferred names

### Fixed
- **Log Level Settings**: Module log level setting now works correctly
- **Picker App Gender Selection**:
  - Fixed gender selection bug (const → let variable fix)
  - Smart category filtering shows only available genders based on species/language data
  - Added "All Genders (random)" option for varied name generation
  - Auto-reset category when species changes
  - Respects nonbinary setting from user preferences
- **Critical Bug Fixes**:
  - Removed duplicate _getData() method in name-generator.js that could cause unpredictable behavior
  - Fixed hook-listener memory leak in main.js (added v13HooksRegistered flag)
  - Optimized language validation with compiled regex pattern
  - Improved debug logging (DEBUG-prefixed calls now use proper logDebug())
  - Added defensive null checks for better error handling
- **Emergency App Localization**: Removed hardcoded German text, now fully supports both German and English
- **CSS Fixes**:
  - Fixed emergency button padding
  - Fixed scroll behavior in generator app categories dropdown
- **Content**: Fixed incorrect label for 'Humorous books' subcategory and extended list of humorous book titles

## [2.0.2] - 2025-10-03

### Changed
- Version bump for release

## [2.0.1] - 2025-01-30

### Fixed
- **Emergency Button UI**: Fixed oversized emergency name button in Foundry VTT v12 chat window
  - Reduced button padding from 8-12px to 4px 8px
  - Reduced font size from 12-14px to 11px
  - Added max-height constraint (24px) for consistent sizing
  - Changed to inline-flex display for better integration
  - Button now properly fits in chat window without taking excessive vertical space

## [2.0.0] - 2025-01-21

### 🎉 Major Update - Complete Redesign

This is a massive update that completely overhauls the Nomina Names module with a brand new interface, improved flexibility, and better translations!

### ✨ What's New for Users

- **🎨 Completely Redesigned Interface**
  - Modern, professional design with smooth animations
  - Better organized controls and clearer layout
  - Improved visual feedback and hover effects
  - More intuitive user experience

- **🌍 Improved Translations & Localization**
  - Better German and English translations throughout the module
  - More consistent naming across all categories
  - Cleaner language file structure

- **📦 New Content Categories**
  - Added new category types: Pets & Companions, Weapons
  - More diverse name generation options
  - Expanded settlement and location names

- **🎯 Enhanced Name Generation**
  - More flexible name combinations
  - Better quality and variety of generated names
  - Improved formatting options

- **🔌 New API for Module Integration**
  - Third-party modules can now easily add their own name lists and categories
  - External content integration without modifying core files
  - Simplified workflow for content creators and module developers
  - Better interoperability with other Foundry VTT modules

- **🐛 Bug Fixes & Stability**
  - Fixed various UI glitches and display issues
  - Improved compatibility with Foundry VTT v12 and v13
  - Better error handling and performance
  - Fixed design inconsistencies

### 🔧 Technical Improvements (for Developers)

- **JSON Format 3.1.0**: Revolutionary self-contained translation system
  - Category-level `displayName` objects for integrated translations
  - Self-contained JSON files that don't require language file modifications
  - Dynamic category registration without code changes
  - Backwards compatible with existing 3.0.0 and 3.0.1 formats

- **Enhanced Localization System**
  - Priority-based translation resolution (JSON displayName → i18n → fallback)
  - Support for mixed environments (some categories with JSON translations, others with traditional i18n)
  - Language fallback chain: current language → English → German → any available → capitalized key

- **Dynamic Content System**
  - Categories can now be added by simply creating JSON files and updating index.json
  - No code modifications required for new categories like "pets", "weapons", "vehicles", etc.
  - Automatic category type detection and UI integration

- **Code Architecture**
  - New modular structure with `name-generator.js` and `species-manager.js`
  - Enhanced data manager with improved caching
  - New validation system for data files
  - Better API integration and extensibility

### 📚 Documentation
- **JSON Format Specification**: Complete 3.1.0 format documentation with examples
- **Developer Guide**: New section on creating self-contained categories
- **Migration Guide**: Step-by-step instructions for upgrading from 3.0.1 to 3.1.0
- **API Documentation**: Updated with new 3.1.0 features and capabilities

## [1.2.11] - Previous Release

### Features
- Basic 3.0.0/3.0.1 format support
- Traditional i18n localization system
- Manual category configuration in index.json
- Core name generation functionality

---

## Migration Guide for 3.1.0

### For Content Creators

#### Upgrading Existing Files
1. Change `format` field from "3.0.1" to "3.1.0"
2. Add category-level `displayName`:
   ```json
   "data": {
     "pets": {
       "displayName": {
         "de": "Haustiere & Begleiter",
         "en": "Pets & Companions"
       },
       "subcategories": [...]
     }
   }
   ```
3. Test in your setup
4. Optionally remove corresponding entries from language files

#### Creating New Categories
1. Create your JSON file with format 3.1.0
2. Include category-level displayName
3. Add entry to index.json files array
4. No code changes needed - category appears automatically!

### For Module Developers

#### Benefits
- **Simplified Integration**: No need to modify language files
- **Self-Contained Modules**: Everything in one JSON file
- **Dynamic Categories**: Add new content types without code changes
- **Backwards Compatibility**: Existing integrations continue working

#### API Enhancements
- Enhanced `getLocalizedCategoryName()` with context support
- New `getCategoryDisplayName()` method for cached lookups
- Improved category detection and UI integration

### Compatibility
- ✅ **3.0.0 Format**: Full backwards compatibility
- ✅ **3.0.1 Format**: Full backwards compatibility
- ✅ **Legacy Formats**: Continued support with fallbacks
- ✅ **Mixed Environments**: 3.1.0 files can coexist with older formats
- ✅ **Existing APIs**: All existing module integrations continue working

---

*This changelog documents the evolution of the Nomina Names module. For detailed technical specifications, see the [[json_v_4_spec|JSON format specification]] and [[api-documentation|API reference]].*
