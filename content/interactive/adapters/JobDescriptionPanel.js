window.LinkedInScraper = window.LinkedInScraper || {};

class JobDescriptionPanel extends window.LinkedInScraper.BaseDOMAdapter {
  constructor(selectors, rootElement) {
    super();
    this.selectors = selectors || {};
    this.rootElement = rootElement || document;
  }

  async extractDetails() {
    const panelElement = await this.waitForElement(
      this.selectors.descriptionPanel,
      {
        rootElement: this.rootElement,
        timeoutMs: 10000,
        intervalMs: 200,
      },
    );

    if (!panelElement) {
      return null;
    }

    const companyName = this.extractCompanyName(panelElement);
    const applicantsCount = this.extractApplicantsCount(panelElement);
    const url = this.extractJobUrl(panelElement);
    const repostedElement = this.safeQuery(
      this.selectors.repostedBadge,
      panelElement,
    );
    const postedTimeText = this.extractPostedTimeText(panelElement);

    return {
      companyName,
      applicantsCountText:
        applicantsCount === null ? '' : String(applicantsCount),
      applicantsCount,
      isReposted: this.safeGetText(repostedElement)
        .toLowerCase()
        .includes('reposted'),
      postedTimeText,
      url,
    };
  }

  extractPostedTimeText(panelElement) {
    const explicitSelector = this.selectors.postedTime;
    if (explicitSelector) {
      const explicitElement = this.safeQuery(explicitSelector, panelElement);
      const explicitText = this.safeGetText(explicitElement);
      if (explicitText) {
        return explicitText
          .replace(/Posted\s*/i, '')
          .replace(/\n/g, ' ')
          .trim();
      }
    }

    const timeNodes = this.safeQueryAll('strong, span', panelElement);
    const matchedNode = timeNodes.find((node) => {
      const text = this.safeGetText(node).toLowerCase();
      return (
        text.includes('ago') ||
        text.includes('just now') ||
        /\b\d+\s*(minute|min|hour|hr|day|week|month)s?\b/.test(text)
      );
    });

    if (!matchedNode) {
      return '';
    }

    return this.safeGetText(matchedNode)
      .replace(/Posted\s*/i, '')
      .replace(/\n/g, ' ')
      .trim();
  }

  extractJobUrl(panelElement) {
    const externalApplySelector =
      this.selectors.applyButton ||
      'a[href][aria-label="Apply on company website"]';

    const externalApplyElement = this.safeQuery(
      externalApplySelector,
      panelElement,
    );

    if (externalApplyElement && externalApplyElement.href) {
      return this.unwrapLinkedInSafetyUrl(externalApplyElement.href);
    }

    const easyApplySelector =
      this.selectors.easyApplyButton ||
      'button[aria-label*="Easy Apply" i], a[aria-label*="Easy Apply" i]';
    const easyApplyElement = this.safeQuery(easyApplySelector, panelElement);

    if (easyApplyElement) {
      return window.location.href;
    }

    return '';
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

  extractCompanyName(panelElement) {
    const selector =
      this.selectors.companyName || 'div[aria-label^="Company,"]';
    const companyElement = this.safeQuery(selector, panelElement);
    const ariaLabel = companyElement
      ? companyElement.getAttribute('aria-label') || ''
      : '';

    if (!ariaLabel) {
      return '';
    }

    return ariaLabel
      .replace(/^Company,\s*/i, '')
      .replace(/\.$/, '')
      .trim();
  }

  extractApplicantsCount(panelElement) {
    const scope = panelElement || document;

    // Strategy 1: Premium/Insights block with explicit heading text.
    const h3Elements = this.safeQueryAll('h3', scope);
    const targetH3 = h3Elements.find((h3) => {
      const text = this.safeGetText(h3).toLowerCase();
      return text.includes('candidates who clicked apply');
    });

    if (targetH3) {
      const statsContainer = targetH3.nextElementSibling;
      if (statsContainer) {
        const numberSpan = this.safeQuery('span', statsContainer);
        if (numberSpan) {
          const parsed = Number.parseInt(this.safeGetText(numberSpan), 10);
          if (!Number.isNaN(parsed)) {
            return parsed;
          }
        }
      }
    }

    // Strategy 2: Generic fallback for text like "Over 100 applicants".
    const allTextNodes = this.safeQueryAll('span, div, li', scope);
    const fallbackNode = allTextNodes.find((element) => {
      const text = this.safeGetText(element).toLowerCase();
      return text.includes('applicants') && /\d/.test(text);
    });

    if (fallbackNode) {
      const match = this.safeGetText(fallbackNode).match(/(\d+)/);
      if (match) {
        const parsed = Number.parseInt(match[1], 10);
        if (!Number.isNaN(parsed)) {
          return parsed;
        }
      }
    }

    return null;
  }
}

window.LinkedInScraper.JobDescriptionPanel = JobDescriptionPanel;
