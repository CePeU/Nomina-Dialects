// Editable code fields need their own scrollable list: native datalist popups
// cannot reliably scroll inside Foundry's application windows.
let comboSequence = 0;

export class CodeCombobox {
  constructor(inputElement) {
    const suggestionList = inputElement.ownerDocument.getElementById(inputElement.getAttribute('list'));
    if (suggestionList === null) return;
    this.Input = inputElement;
    const fieldLabel = inputElement.closest('label')?.firstChild?.textContent.trim();
    if (typeof fieldLabel === 'string' && fieldLabel.length > 0) inputElement.setAttribute('aria-label', fieldLabel);
    inputElement.autocomplete = 'off';
    this.Choices = [...suggestionList.options].map(optionElement => ({ Code: optionElement.value, Name: optionElement.label }));
    this.Visible = [];
    this.Index = -1;
    this.Document = inputElement.ownerDocument;
    this.Wrapper = this.Document.createElement('div');
    this.Wrapper.className = 'nn-code-combobox';
    inputElement.before(this.Wrapper);
    this.Wrapper.append(inputElement);
    inputElement.dataset.suggestionList = inputElement.getAttribute('list');
    inputElement.removeAttribute('list');
    inputElement.setAttribute('role', 'combobox');
    inputElement.setAttribute('aria-autocomplete', 'list');
    inputElement.setAttribute('aria-expanded', 'false');
    this.Toggle = this.Document.createElement('button');
    this.Toggle.type = 'button';
    this.Toggle.className = 'nn-code-toggle';
    this.Toggle.textContent = '▾';
    this.Toggle.setAttribute('aria-label', game.i18n.localize('nominaDialects.wizard.chooseCode'));
    // this.Toggle.setAttribute('aria-label', game.i18n.localize('Show all available codes'));
    this.List = this.Document.createElement('div');
    this.List.className = 'nn-code-choices';
    this.List.tabIndex = -1;
    this.List.id = `nn-code-list-${++comboSequence}`;
    this.List.setAttribute('role', 'listbox');
    this.List.hidden = true;
    inputElement.setAttribute('aria-controls', this.List.id);
    this.Wrapper.append(this.Toggle, this.List);
    inputElement.addEventListener('focus', () => this.ShowChoices(true));
    inputElement.addEventListener('click', () => this.ShowChoices(true));
    inputElement.addEventListener('input', () => this.ShowChoices());
    inputElement.addEventListener('keydown', event => this.HandleKey(event));
    this.Toggle.addEventListener('click', () => {
      const wasOpen = this.List.hidden === false;
      inputElement.focus();
      if (wasOpen === true) this.CloseChoices();
      else this.ShowChoices(true);
    });
    this.Wrapper.addEventListener('focusout', event => {
      if (this.Wrapper.contains(event.relatedTarget) === false) this.CloseChoices();
    });
  }

  UpdateChoices(choiceList) {
    this.Choices = choiceList.map(choiceData => ({ ...choiceData }));
    if (this.List.hidden === false) this.ShowChoices(true);
  }

  ShowChoices(showAll = false) {
    let searchText = this.Input.value.trim().toLocaleLowerCase();
    if (showAll === true) searchText = '';
    this.Visible = this.Choices.filter(choiceData => `${choiceData.Code} ${choiceData.Name}`.toLocaleLowerCase().includes(searchText));
    this.Index = -1;
    this.List.replaceChildren();
    this.Input.removeAttribute('aria-activedescendant');
    for (const [choiceIndex, choiceData] of this.Visible.entries()) {
      const optionElement = this.Document.createElement('button');
      optionElement.type = 'button';
      optionElement.tabIndex = -1;
      optionElement.setAttribute('role', 'option');
      optionElement.setAttribute('aria-selected', 'false');
      optionElement.id = this.List.id + '-' + choiceIndex;
      optionElement.textContent = `${choiceData.Name} (${choiceData.Code})`;
      optionElement.addEventListener('mousedown', event => event.preventDefault());
      optionElement.addEventListener('click', () => this.SelectChoice(choiceIndex));
      this.List.append(optionElement);
    }
    this.List.hidden = this.Visible.length === 0;
    this.List.scrollTop = 0;
    this.Input.setAttribute('aria-expanded', String(this.List.hidden === false));
  }

  CloseChoices() {
    this.List.hidden = true;
    this.Input.setAttribute('aria-expanded', 'false');
    this.Input.removeAttribute('aria-activedescendant');
  }

  SelectChoice(choiceIndex) {
    const selectedChoice = this.Visible[choiceIndex];
    if (selectedChoice === undefined) return;
    this.Input.value = selectedChoice.Code;
    this.Input.dispatchEvent(new Event('input', { bubbles: true }));
    this.Input.dispatchEvent(new Event('change', { bubbles: true }));
    this.Input.focus();
    this.CloseChoices();
  }

  HandleKey(keyEvent) {
    if (keyEvent.key === 'Escape') {
      if (this.List.hidden === false) {
        keyEvent.preventDefault(); keyEvent.stopPropagation(); this.CloseChoices();
      }
      return;
    }
    if (keyEvent.key === 'Enter' && this.List.hidden === false && this.Index >= 0) {
      keyEvent.preventDefault(); this.SelectChoice(this.Index); return;
    }
    if (['ArrowDown', 'ArrowUp'].includes(keyEvent.key) === false) return;
    keyEvent.preventDefault();
    if (this.List.hidden === true) this.ShowChoices(true);
    if (this.Visible.length === 0) return;
    let indexChange = 1;
    if (keyEvent.key === 'ArrowUp') indexChange = -1;
    if (this.Index === -1 && indexChange === -1) this.Index = 0;
    this.Index = (this.Index + indexChange + this.Visible.length) % this.Visible.length;
    for (const [choiceIndex, optionElement] of [...this.List.children].entries()) {
      optionElement.setAttribute('aria-selected', String(choiceIndex === this.Index));
    }
    const activeOption = this.List.children[this.Index];
    this.Input.setAttribute('aria-activedescendant', activeOption.id);
    activeOption.scrollIntoView({ block: 'nearest' });
  }
}
