window.LinkedInScraper = window.LinkedInScraper || {};

class NextButtonAdapter extends window.LinkedInScraper.BaseDOMAdapter {
  constructor(selectors, rootElement) {
    super();
    this.selectors = selectors || {};
    this.rootElement = rootElement || document;
  }

  getElement() {
    return this.safeQuery(this.selectors.nextButton, this.rootElement);
  }

  isDisabled() {
    const nextButton = this.getElement();
    if (!nextButton) {
      return true;
    }

    const ariaDisabled = (
      nextButton.getAttribute('aria-disabled') || ''
    ).toLowerCase();
    return Boolean(nextButton.disabled) || ariaDisabled === 'true';
  }

  click() {
    const nextButton = this.getElement();
    if (!nextButton || this.isDisabled()) {
      return false;
    }

    return this.safeClick(nextButton);
  }
}

window.LinkedInScraper.NextButtonAdapter = NextButtonAdapter;
