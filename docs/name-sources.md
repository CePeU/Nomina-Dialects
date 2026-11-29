# Name folders for game worlds

In the generator, choose a dataset under **Basic Settings → Game world / name folder**. The module remembers each Foundry user's last successful selection in the current world. The bundled folders are **DSA Namen** and **DnD Namen**. Files directly under `data/` are available as **Standard (data)**.

Under **Module Settings → Nomina Names → Default name folder**, choose a folder to use as the world default. **Standard (data)** stores the value `.` and uses `data/index.json`. Changing the world default reloads Foundry. It applies when a user has no saved selection or their previously selected index can no longer be read. The generator, picker, emergency window and API share the user's active folder.

## Add a custom folder

Create a direct subfolder under the module's `data/` directory. Folder names can contain spaces and accented characters.

```text
nomina-dialects/
  data/
    index.json
    sources.json
    DSA Namen/
      index.json
      de.human.garetien.names.json
      ...
    DnD Namen/
      index.json
      de.human.default.names.json
      ...
```

Each folder contains its own index in JSON format `4.0.0` and the name files listed in that index. Use relative paths such as `de.human.garetien.names.json` where possible. Legacy paths such as `modules/nomina-names/data/de.human.garetien.names.json` also resolve within the active folder. References to other modules, systems or worlds continue to point to their external resources.

GMs discover folders through Foundry's file picker. The list contains folders with a valid index and is saved for players who lack file browser permissions. You can also list folders in `data/sources.json`.

```json
{
  "folders": ["DSA Namen", "DnD Namen", "My World"]
}
```

Reopen the generator after adding a folder. Back up your custom data before updating the module.

## Switching folders

The module loads the new dataset before replacing the active index, packages and filter cache. If an enabled file is missing or invalid, or the new dataset is empty, the previous selection stays active. On success, the generator rebuilds its language, species, folk and category choices from the new index. Displayed results and pending favorites are cleared. Name history is retained.

An open JSON wizard stays associated with the folder it used when it opened. Its downloads contain the matching `data/<name folder>/` structure, including the index. Copy the ZIP contents into the module directory to install the downloaded data. See [[json-builder|JSON data wizard]].

A successful switch fires `Hooks.callAll('nomina-dialects:sourceChanged', folderName, revision)`. The switch clears packages registered at runtime through the API. Extensions can listen for the hook and register the packages needed for the new dataset.

## Folders and world settings

Separate folders suit independent datasets such as DSA and DnD. Each world can choose a default folder, and each folder's index keeps its species, dialects, categories and recipes together. **Manage Species** shows species from all discovered folders. Enabling a species code applies across the world.

A shared index with profiles would suit worlds that need different combinations of dialects and categories from the same files. It would need stable identifiers for species, dialects and categories, and would need to keep dependent catalogs and recipes available. History and extensions would use the same switching rules as they do for folders. The bundled DSA and DnD datasets use separate folders.
