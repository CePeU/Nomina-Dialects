# JSON data wizard

GMs can create name files from **Module Settings → Create JSON data → Open JSON wizard**. The wizard uses Foundry v14 ApplicationV2 and has three steps.

The wizard uses the [[name-sources|name folder]] that was active when it opened. If you switch folders in the generator during a session, the wizard keeps editing the original folder. The ZIP includes the correct subfolder, such as `data/DSA Namen/`, with the name files and index.

## 1. Language and classification

**Open JSON files** loads existing local datasets into the name fields. You can select several files together. Additional files appear as saved datasets and can be opened with **Edit**. The wizard keeps entries you already typed. You can select the associated `index.json` to import classification and display names. Its other file references stay out of the installed index.

The wizard accepts v4 files with one language, one catalog and one folk, including files exported by the wizard. Names must fit on one line and have no surrounding whitespace. An unsupported or invalid file reports an error and leaves the current entries intact. Duplicate lines from imported files are kept because they can carry different metadata. Packages made with the guided recipe editor can have several catalogs.

Keeping the language, species, folk and category codes preserves the original filename, recipes and metadata. Unchanged names retain weights, tags, attributes and translations. If you replace a name at the same position after removing the old text, the replacement reuses that line's metadata. New names use defaults. Changing a code creates a new dataset and filename. Preview uses its own recipe and preserves saved recipes.

- Enter a two- or three-letter lowercase language code such as `de`, `en` or `fr`.
- Select a species and a folk from the suggestions, or enter custom codes and display names.
- Choose a category. `names` combines first names and optional surnames. Other options include `firstnames`, `surnames`, `titles`, `nicknames`, `settlements`, `taverns`, `ships`, `shops`, `books` and custom codes.
- Species, folk and category codes start with a lowercase letter and can contain lowercase letters, digits, hyphens and underscores. They identify files and classify data. Display names can contain accented letters and other Unicode characters.

## 2. Enter names

Enter one name per line. The wizard ignores blank lines and identical new entries within the same list. New entries receive equal weights.

The `names` and `firstnames` categories have separate lists for male, female and non-binary first names. Fill at least one of them. With `names`, you can also enter surnames. The module's non-binary name setting still applies in the generator.

Since 3.5.1, the three first-name lists and the optional surnames are side by side. The fields fill the available window height, with **Back** and **Next** beside each other below. Leave unused lists empty. The generator offers the components and genders available for the selected folk.

Since 3.5.2, the wizard layout is included in `styles/names.css` so it also works with a cached stylesheet list from an older module version. The empty `styles/json-builder.css` compatibility file prevents a cached 3.5.0 or 3.5.1 manifest from loading obsolete layout rules. When updating, install the complete module archive and reload the world.

Other categories have one list. For titles and nicknames, select a gender or **All genders**. The wizard adds tags recognized by the generator.

Start a new species or folk with a `names` dataset if you want to generate NPC first names. A settlements or titles dataset only supplies that category.

## 3. Review and download

Preview generates an example in a separate instance of the same name engine. This keeps the active world's dataset intact.

The preview lists files and their destination paths. Download individual JSON files or use **Download all JSON files as ZIP** to preserve the directory structure. An export for the default folder looks like this.

```text
data/
  de.human.north.names.json
  index.json
```

The data package includes the format version, language, species, folk, localized labels, catalog, tags and a recipe. The package ID retains the form `species-language` so existing recipes can still refer to it.

The updated index keeps existing file references, labels and metadata. The wizard reloads the installed index immediately before download and lists each exported path once. If it cannot read the index, use **Reload index** and try again before exporting.

## Several datasets

Use **Add another dataset** to save the reviewed dataset for a combined export. You can then add surnames, settlements or data for another folk. Classification stays selected and the name lists are cleared.

Saved datasets can be removed. **Review saved datasets** finishes entry when you have nothing more to add. A combined export has one index for the saved and current datasets. If two entries share the same language, species, folk and category, the wizard reports the collision before exporting.

## Install exported files

1. Extract the data ZIP into `Data/modules/nomina-dialects` to merge its `data` folder.
2. Copy the new data packages and the updated index for the destination folder. Copying a file to an existing path replaces that file.
3. Reload Foundry. The module builds its choices from the index and the loaded data.

Individual downloads go in the corresponding `data` folder. Use the combined export for related datasets so the index lists all their files. If the world limits which species are available, enable the new species under **Manage Species**.

Back up custom files in the module directory before updates. The wizard only prepares local downloads, so the world's settings and server files remain as they were. See [[folks|Folks and dialects]] for the data model.

## Categories and rules (3.8.0 and later)

Edit the category code and display name in step 1. Suggestions include custom categories already loaded or saved for export. Enter a new code and display name, add entries in step 2, then export the package with the updated index. To edit an existing category, import its JSON with **Open JSON files** and use **Back** to change the code or display name. Simple list packages can contain one catalog, one language and one folk. The guided recipe editor can create files with multiple catalogs. Reclassifying a dataset creates a new file and leaves its old file in place.

In step 2, expand **Recipes and rules (JSON)**.

- **Load current rules** shows the generated or imported rules.
- **Open rules file** loads a JSON object containing `recipes`, `langRules` or `output`, and keeps the existing name entries.
- **Save rules file** downloads the current rules as `nomina-rules.json`. Standard dataset and ZIP exports also include the rules.

Each supplied field replaces its corresponding section. Omitted fields or an empty editor keep the existing rules. An empty `recipes` array clears the saved recipes and preview uses automatic catalog selection. When several recipes are present, preview uses the first. Imported rules appear in the editor. Catalog keys must match the destination package. After changing a category code, update `select.key` where needed. External package references require those packages at runtime and may be unavailable in the isolated preview.

For example, this rule defines a custom `moonports` category.

```json
{
  "recipes": [
    {
      "id": "moon_port",
      "displayName": { "de": "Mondhafen", "en": "Moon port" },
      "pattern": [
        { "literal": "Port " },
        { "select": { "from": "catalog", "key": "moonports" } }
      ],
      "post": ["TrimSpaces", "CollapseSpaces"]
    }
  ],
  "output": { "transforms": ["TrimSpaces"], "uniqueWithinBatch": true }
}
```

Invalid JSON, duplicate recipe IDs, invalid patterns and missing local catalog references block export. Preview also runs the selected recipe through the engine. See the [[json_v_4_spec|v4 format]] for language rules.

## Guided catalog and recipe editor (3.9.0 and later)

Choose **Open guided recipe editor** in step 1 or 2. The editor works on a copy. **Apply to wizard** transfers the changes to the draft. Closing the editor discards its changes.

1. Set the **Output category (code)** and display name at the top, such as `taverns` and **Taverns**. The generator handles personal names separately, so the editor suggests a code such as `custom-names` when you enter `names`.
2. Enter a catalog code such as `adjectives`, `animals` or `buildings` and select **Create catalog**. Enter one item per line and select **Add entries**. The output category's catalog can stay empty when the recipe generates its names.
3. Expand entries to edit text, tags, kinds, weight and grammatical gender or articles. Helper catalogs are used by recipes and are hidden as standalone categories by default.
4. Select **Add block** and choose a type. Use **Move up**, **Move down** and **Remove** to arrange blocks. Insert spaces explicitly as fixed text between selections.
5. **Generate preview** runs the recipe in the engine. **Apply to wizard** saves the catalogs and rules in the draft. Then review and download the data ZIP in the wizard.

### Available blocks

| Type | What it does |
| --- | --- |
| Insert fixed text | Outputs text, spaces or punctuation. It can require an earlier result alias. |
| Select from catalog | Picks an entry using tag rules (all, any or none), kinds, an alias, distinctness from earlier selections, an optional selection or a text transform. |
| Repeat a previous result | Inserts the text of an entry stored under an earlier alias. |
| Build a preposition phrase | Combines a preposition such as `bei` with a previous entry and its grammar. |
| Call another recipe | Runs another recipe from the same package. Direct and indirect recursion are rejected. |

Under **Filters and properties**, you can match tags against an earlier result, such as `male, female`. This compares existing tags. **Store selection without displaying text** saves a result alias for later use.

Articles in preposition phrases require suitable item metadata and `langRules`. The editor keeps language rules from imported or loaded packages. Without those rules, it outputs the preposition and text. Edit advanced language rules and imported blocks in the wizard's JSON view. The editor displays and preserves unknown blocks.

### Example: Golden Horse Inn

- Catalog `buildings` contains `Gasthaus` and `Wirtshaus`.
- Catalog `adjectives` contains `goldenes` and `schwarzes`.
- Catalog `animals` contains `Pferd` and `Schaf`.
- The recipe selects a building, inserts a space, selects an adjective, inserts another space, and selects an animal. One result is `Gasthaus goldenes Pferd`.

The first recipe is associated with the output category and current folk. Additional recipes can be called from other recipes and previewed individually. Importing a guided editor package restores all its catalogs. `package.wizardCategory` stores the output category, and the main recipe uses `category` and `folk` to match the generator selection. The remaining structures use standard v4 catalogs and blocks.

Standalone rule files for composed categories also include `catalogs`, which keeps entries and rules together. Editing a draft leaves other packages intact.

## Scrollable code suggestions (3.10.0 and later)

Species, folk and category fields offer scrollable suggestions. Select the arrow or clear the field to see all options. Type part of a code or name to filter. Use the arrow keys to move, **Enter** to select and **Escape** to close. You can still enter a custom code. The language field uses a short native suggestion list.

### Updated folk suggestions and separate actions (3.10.1 and later)

Opening a code field shows all suggestions even when its current value does not match the data. Typing filters the list. Changing language or species refreshes folk suggestions immediately and keeps existing input. The wizard draws suggestions from the pinned folder's index, imported packages and saved datasets. On first open, it prefers a language and species with data in the pinned folder if the interface language or default species is unavailable. Custom codes remain available.

**Open JSON files** imports data for editing. **Open guided recipe editor** creates catalogs and builds recipes from text, selections and filters. The buttons appear together in steps 1 and 2. Each has its own tooltip and explanation in step 1.
