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

    const roleName = this.extractRoleName(panelElement);
    const aboutJobHtml = this.extractAboutJobHtml(panelElement);
    const companyName = this.extractCompanyName(panelElement);
    const applicantsCount = this.extractApplicantsCount(panelElement);
    const url = this.extractJobUrl(panelElement);
    const linkedinPageUrl = this.extractCurrentLinkedInPageUrl();
    const repostedElement = this.safeQuery(
      this.selectors.repostedBadge,
      panelElement,
    );
    const postedMeta = this.extractPostedMeta(panelElement);

    return {
      roleName,
      aboutJobHtml,
      companyName,
      applicantsCountText:
        applicantsCount === null ? '' : String(applicantsCount),
      applicantsCount,
      isReposted:
        postedMeta.isReposted ||
        this.safeGetText(repostedElement).toLowerCase().includes('reposted'),
      postedTimeText: postedMeta.postedTimeText,
      url,
      linkedinPageUrl,
    };
  }

  extractAboutJobHtml(panelElement) {
    const aboutSelector =
      this.selectors.aboutJobDescription ||
      'span[data-testid="expandable-text-box"]';
    const aboutElement = this.safeQuery(aboutSelector, panelElement);
    if (!aboutElement || typeof aboutElement.innerHTML !== 'string') {
      return '';
    }

    return aboutElement.innerHTML.trim();
  }

  extractRoleName(panelElement) {
    const roleLinkSelector =
      this.selectors.roleLink || 'a[href*="/jobs/view/"]';
    const roleLinkElement = this.safeQuery(roleLinkSelector, panelElement);
    return this.safeGetText(roleLinkElement).trim();
  }

  extractCurrentLinkedInPageUrl() {
    try {
      return String(window.location.href || '').trim();
    } catch {
      return '';
    }
  }

  extractPostedMeta(panelElement) {
    const explicitSelector = this.selectors.postedTime;
    if (explicitSelector) {
      const explicitElement = this.safeQuery(explicitSelector, panelElement);
      const explicitText = this.normalizePostedTimeText(
        this.safeGetText(explicitElement),
      );
      if (explicitText) {
        return {
          postedTimeText: explicitText,
          isReposted: /\breposted\b/i.test(this.safeGetText(explicitElement)),
        };
      }
    }

    const semanticDetailsRoot = this.safeQuery(
      '[data-sdui-screen="com.linkedin.sdui.flagshipnav.jobs.SemanticJobDetails"]',
      panelElement,
    );

    if (semanticDetailsRoot) {
      const semanticStrongTags = this.safeQueryAll(
        'strong',
        semanticDetailsRoot,
      );
      const semanticStrongMatch = semanticStrongTags.find((element) => {
        const text = this.safeGetText(element).toLowerCase();
        return text.includes('ago') || text.includes('just now');
      });

      const normalizedSemanticTime = this.normalizePostedTimeText(
        semanticStrongMatch ? this.safeGetText(semanticStrongMatch) : '',
      );
      if (normalizedSemanticTime) {
        return {
          postedTimeText: normalizedSemanticTime,
          isReposted: /\breposted\b/i.test(
            semanticStrongMatch ? this.safeGetText(semanticStrongMatch) : '',
          ),
        };
      }
    }

    const rawMetaText = this.extractAnchoredMetaText(panelElement);
    if (rawMetaText) {
      const parts = rawMetaText.split('·');
      const timePart = parts.find((part) => {
        const normalizedPart = part.toLowerCase();
        return (
          normalizedPart.includes('ago') || normalizedPart.includes('just now')
        );
      });

      const normalizedTime = this.normalizePostedTimeText(timePart);
      if (normalizedTime) {
        return {
          postedTimeText: normalizedTime,
          isReposted: /\breposted\b/i.test(rawMetaText),
        };
      }
    }

    const fallbackTimeElements = this.safeQueryAll(
      'strong, span',
      panelElement,
    );
    const firstTimeElement = fallbackTimeElements.find((element) => {
      const text = this.safeGetText(element).toLowerCase();
      return text.includes('ago') || text.includes('just now');
    });

    return {
      postedTimeText: this.normalizePostedTimeText(
        firstTimeElement ? this.safeGetText(firstTimeElement) : '',
      ),
      isReposted: /\breposted\b/i.test(
        firstTimeElement ? this.safeGetText(firstTimeElement) : '',
      ),
    };
  }

  extractAnchoredMetaText(panelElement) {
    const metaElements = this.safeQueryAll('p, div', panelElement);
    const headerMetaElement = metaElements.find((element) => {
      const text = this.safeGetText(element);
      const normalized = text.toLowerCase();

      return (
        text.includes('·') &&
        (normalized.includes('ago') || normalized.includes('just now')) &&
        !normalized.includes('similar jobs')
      );
    });

    return headerMetaElement ? this.safeGetText(headerMetaElement) : '';
  }

  cleanPostedText(text) {
    return String(text || '')
      .replace(/\n/g, ' ')
      .replace(/\bposted\b\s*/i, '')
      .replace(/\breposted\b\s*/i, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  normalizePostedTimeText(text) {
    const cleanedText = this.cleanPostedText(text).toLowerCase();
    if (!cleanedText) {
      return '';
    }

    if (cleanedText.includes('just now')) {
      return 'just now';
    }

    const agoMatch = cleanedText.match(
      /(\d+)\s*(minute|min|hour|hr|day|week|month)s?\s*ago\b/,
    );
    if (agoMatch) {
      const value = agoMatch[1];
      const rawUnit = agoMatch[2];
      const unitMap = {
        min: 'minute',
        minute: 'minute',
        hr: 'hour',
        hour: 'hour',
        day: 'day',
        week: 'week',
        month: 'month',
      };
      const normalizedUnit = unitMap[rawUnit] || rawUnit;
      const suffix = Number(value) === 1 ? '' : 's';
      return `${value} ${normalizedUnit}${suffix} ago`;
    }

    const bareMatch = cleanedText.match(/(\d+)\s*(minute|min|hour|hr)s?\b/);
    if (bareMatch) {
      const value = bareMatch[1];
      const rawUnit = bareMatch[2];
      const unit =
        rawUnit === 'hr' ? 'hour' : rawUnit === 'min' ? 'minute' : rawUnit;
      const suffix = Number(value) === 1 ? '' : 's';
      return `${value} ${unit}${suffix}`;
    }

    return '';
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

    const linkedInApplySelector =
      this.selectors.linkedInApplyButton ||
      'button[aria-label="LinkedIn Apply to this job"], a[aria-label="LinkedIn Apply to this job"]';
    const linkedInApplyElement = this.safeQuery(
      linkedInApplySelector,
      panelElement,
    );

    if (linkedInApplyElement) {
      return window.location.href;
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
    const rawMetaText = this.extractAnchoredMetaText(panelElement);
    if (!rawMetaText) {
      return null;
    }

    const parts = rawMetaText.split('·');
    const applicantsPart = parts.find((part) => {
      const normalizedPart = String(part || '').toLowerCase();
      return normalizedPart.includes('clicked apply');
    });

    if (!applicantsPart) {
      return null;
    }

    const match = String(applicantsPart).match(/(\d[\d,]*)/);
    if (!match) {
      return null;
    }

    const parsed = Number.parseInt(match[1].replace(/,/g, ''), 10);
    if (!Number.isNaN(parsed)) {
      return parsed;
    }

    return null;
  }
}

window.LinkedInScraper.JobDescriptionPanel = JobDescriptionPanel;
