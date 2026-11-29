# Folks and dialects

Since Nomina Names 3.4.0, you can select the name language, species, folk or dialect, and category. The language controls the sound of the names in a package. Folk or dialect is a separate choice within that language and species. Recipes, weights, genders and name components continue to apply.

## Existing data

Existing files work as they are. Entries without a folk assignment belong to `default`, shown as **Standard**. Since 3.4.1, bundled packages explicitly set `package.folk` to `"default"` and supply German and English labels under `folks.default`. Other folks appear as soon as their data is loaded.

## Add a dataset for a folk

GMs can create these files from **Module Settings → Create JSON data** with the [[json-builder|JSON data wizard]] and download them with an updated index.

This example belongs in `data/de.human.north.json`.

```json
{
  "format": "4.0.0",
  "package": {
    "code": "human-de",
    "languages": ["de"],
    "displayName": { "de": "Menschen", "en": "Humans" },
    "folk": "north"
  },
  "folks": {
    "north": { "de": "Nordvolk", "en": "Northern folk" }
  },
  "catalogs": {
    "names": {
      "displayName": { "de": "Namen", "en": "Names" },
      "items": [
        { "t": { "de": "Arne" }, "tags": ["firstnames", "male"], "w": 1 },
        { "t": { "de": "Freya" }, "tags": ["firstnames", "female"], "w": 1 },
        { "t": { "de": "Nordwind" }, "tags": ["surnames"], "w": 1 }
      ]
    }
  }
}
```

Add an entry to the active folder's `index.json` to load the file.

```json
{
  "species": "human",
  "category": "names",
  "files": [
    {
      "path": "modules/nomina-dialects/data/de.human.north.json",
      "language": "de",
      "enabled": true
    }
  ]
}
```

You can specify `folk` on the file entry, the package entry in the index, or in `package.folk` in the package file. The file entry takes precedence, followed by the index package entry, then `package.folk`. Package IDs keep the form `species-language` so existing recipes and extensions continue to work. You can add folk data for any species and existing category.

## Mixed files and shared components

Use an item-level assignment when a single file contains multiple folks.

```json
{
  "t": { "de": "Arne" },
  "tags": ["firstnames", "male"],
  "attrs": { "folk": "north" }
}
```

`attrs.folk` accepts one ID or a list such as `["north", "coastal"]`. Use `"*"` for entries shared by all folks. Explicit item assignments take precedence over file-wide assignments. The module discovers folk IDs from the items it loads and takes their localized display names from `folks`.

Generation favors entries from the selected folk. If a name component has no suitable entry, it can fall back to that component from **Standard**. In a shared `names` catalog this happens separately for first names, surnames, titles and nicknames. A folk's first names can therefore be combined with standard surnames. Fallbacks come from the standard and shared entries. Weights, tags and gender filters continue to apply.

## Emergency NPC Names

Since 3.7.1, filters and dropdowns sort alphabetically by display name. Every filter entry has its own row and the folk filter groups entries under collapsible species headings. The client remembers which groups are expanded. Click to select just that entry in the filter. Use **Ctrl+click** to toggle additional entries. Each filter keeps at least one selection.

- The top row contains the generator, regeneration and history controls.
- The left pane contains independently collapsible species and folk filters. Their expanded state is saved per client.
- The right pane lists names with species, folk and gender. It scrolls independently of the filters.
- Both filters offer **Select all** and **Unselect all**. Clearing species keeps Humans or the first available species. Clearing folks keeps the first available folk.
- All species and folks are selected by default. **Remember Selections** saves the filters when the window closes and restores them when it opens. Missing IDs are discarded.
- Folk IDs are stored with their species. **Standard** for elves and **Standard** for humans are independent choices. Results come from the selected species and folk pairs.
- Clicking a name uses the configured clipboard and chat actions. Name history also records the folk ID.

## API

```js
const api = game.modules.get('nomina-dialects').api;
await api.ready();

// Returns [{ Code: 'default', Name: 'Standard' }, ...].
const folks = await api.GetAvailableFolks('de', 'human');

const name = await api.generateName({
  language: 'de', species: 'human', folk: 'north', count: 1
});

const places = await api.generateFromCatalog({
  language: 'de', species: 'human', folk: 'north', catalog: 'settlements', count: 3
});
```

The internal generator functions `generate`, `generatePersonName`, `generateFromCatalog` and `generateFromCollection` also accept `folk`. Omitting it or passing `null` retains the unfiltered API behavior. An unknown ID produces an error. See [[api-documentation|API reference]] for other folk methods.

## Foundry compatibility

This module targets Foundry VTT v14. The generator, name picker and emergency window use ApplicationV2.
