window.LinkedInScraper = window.LinkedInScraper || {};

class ApplyButtonComponent extends window.LinkedInScraper.BaseDOMAdapter {
  constructor(selectors, rootElement) {
    super();
    this.selectors = selectors || {};
    this.rootElement = rootElement || document;
  }

  getApplyElement() {
    const selector =
      this.selectors.applyButton ||
      'a[href][aria-label="Apply on company website"]';

    return this.safeQuery(selector, this.rootElement);
  }

  unwrapLinkedInSafetyUrl(href) {
    if (!href) {
      return '';
    }

    try {
      const parsedUrl = new URL(href, window.location.href);
      const isLinkedInSafety =
        parsedUrl.hostname.endsWith('linkedin.com') &&
        parsedUrl.pathname.startsWith('/safety/go');

      if (!isLinkedInSafety) {
        return parsedUrl.toString();
      }

      const wrappedUrl = parsedUrl.searchParams.get('url');
      if (!wrappedUrl) {
        return parsedUrl.toString();
      }

      try {
        return new URL(
          decodeURIComponent(wrappedUrl),
          window.location.href,
        ).toString();
      } catch {
        return new URL(wrappedUrl, window.location.href).toString();
      }
    } catch {
      return href;
    }
  }

  getDetails() {
    const applyElement = this.getApplyElement();
    if (!applyElement) {
      return {
        applyType: 'missing',
        applyUrl: '',
        isEasyApply: false,
      };
    }

    const ariaLabel = (
      applyElement.getAttribute('aria-label') || ''
    ).toLowerCase();
    const text = this.safeGetText(applyElement).toLowerCase();
    const href = applyElement.href || '';
    const unwrappedUrl = this.unwrapLinkedInSafetyUrl(href);

    const isEasyApply =
      ariaLabel.includes('easy apply') || text.includes('easy apply');

    return {
      applyType: isEasyApply ? 'easy_apply' : 'external_apply',
      applyUrl: isEasyApply ? window.location.href : unwrappedUrl,
      isEasyApply,
      rawApplyUrl: href,
    };
  }
}

window.LinkedInScraper.ApplyButtonComponent = ApplyButtonComponent;
