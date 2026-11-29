/* Maintain nonempty species/folk selections independently from DOM rendering.
 * speciesChoices contains {Code, Name, Folks: [{Code, Name}]} entries.
 */
export class EmergencyFilters {
  constructor(speciesChoices, savedSpecies = [], savedFolks = [], localeCode = 'en') {
    // Copy before sorting so display order never mutates the source datasets.
    const compareNames = (firstChoice, secondChoice) => firstChoice.Name.localeCompare(secondChoice.Name, localeCode, { sensitivity: 'base', numeric: true });
    this.Choices = speciesChoices.map(speciesChoice => ({ ...speciesChoice,
      Folks: [...speciesChoice.Folks].sort(compareNames) })).sort(compareNames);
    this.Species = new Set(savedSpecies.filter(speciesCode => speciesChoices.some(speciesChoice => speciesChoice.Code === speciesCode)));
    if (this.Species.size === 0) this.Species = new Set(speciesChoices.map(speciesChoice => speciesChoice.Code));
    const allFolks = this.GetFolks(false);
    const validKeys = new Set(allFolks.map(folkChoice => folkChoice.Key));
    this.Folks = new Set(savedFolks.filter(folkKey => validKeys.has(folkKey)));
    if (this.Folks.size === 0) this.Folks = new Set(allFolks.map(folkChoice => folkChoice.Key));
    this.EnsureSelection();
  }

  /* enabledOnly is true for the visible list or false for all configured folks. */
  GetFolks(enabledOnly = true) {
    const folkChoices = [];
    for (const speciesChoice of this.Choices) {
      if (enabledOnly === true && this.Species.has(speciesChoice.Code) === false) continue;
      for (const folkChoice of speciesChoice.Folks) {
        folkChoices.push({ ...folkChoice, Species: speciesChoice.Code, Speciesname: speciesChoice.Name,
          Key: JSON.stringify([speciesChoice.Code, folkChoice.Code]) });
      }
    }
    return folkChoices;
  }

  /* Reset species to humans when present, otherwise the first available species. */
  ResetSpecies() {
    this.Species.clear();
    const defaultSpecies = this.Choices.find(speciesChoice => speciesChoice.Code === 'human') ?? this.Choices[0];
    if (defaultSpecies !== undefined) this.Species.add(defaultSpecies.Code);
    this.EnsureSelection();
  }

  /* Unselect all keeps the first visible folk so generation always has a source. */
  ResetFolks() {
    this.Folks.clear();
    this.EnsureSelection();
  }

  /* Only add a default when no currently selected species has an enabled folk. */
  EnsureSelection() {
    const visibleFolks = this.GetFolks();
    if (visibleFolks.some(folkChoice => this.Folks.has(folkChoice.Key)) === false && visibleFolks.length > 0) {
      this.Folks.add(visibleFolks[0].Key);
    }
  }

  /* Toggle one valid species ID and apply the same default as Unselect all. */
  ToggleSpecies(speciesCode) {
    if (this.Choices.some(speciesChoice => speciesChoice.Code === speciesCode) === false) return;
    if (this.Species.has(speciesCode) === true) this.Species.delete(speciesCode);
    else this.Species.add(speciesCode);
    if (this.Species.size === 0) this.ResetSpecies();
    this.EnsureSelection();
  }

  /* A plain click selects only this species; additive=true toggles membership. */
  SelectSpecies(speciesCode, additive = false) {
    if (this.Choices.some(speciesChoice => speciesChoice.Code === speciesCode) === false) return;
    if (additive === true) this.ToggleSpecies(speciesCode);
    else {
      this.Species = new Set([speciesCode]);
      this.EnsureSelection();
    }
  }

  /* Folk keys include species, so exclusive selection also clears hidden folks. */
  SelectFolk(folkKey, additive = false) {
    if (this.GetFolks().some(folkChoice => folkChoice.Key === folkKey) === false) return;
    if (additive === true) this.ToggleFolk(folkKey);
    else this.Folks = new Set([folkKey]);
  }

  /* Toggle one species-qualified folk key; identical folk IDs remain independent. */
  ToggleFolk(folkKey) {
    if (this.GetFolks().some(folkChoice => folkChoice.Key === folkKey) === false) return;
    if (this.Folks.has(folkKey) === true) this.Folks.delete(folkKey);
    else this.Folks.add(folkKey);
    this.EnsureSelection();
  }

  /* Return exactly the enabled species/folk pairs used by the generator. */
  GetCandidates() {
    return this.GetFolks().filter(folkChoice => this.Folks.has(folkChoice.Key));
  }
}
