window.LinkedInScraper = window.LinkedInScraper || {};

class JobCardComponent extends window.LinkedInScraper.BaseDOMAdapter {
  constructor(cardElement) {
    super();
    this.cardElement = cardElement || null;
  }

  getElement() {
    return this.cardElement;
  }

  getAnchorElement() {
    return this.safeQuery('a[href]', this.cardElement) || this.cardElement;
  }

  getPostedAtText() {
    const candidates = this.safeQueryAll('strong, span, p', this.cardElement)
      .map((element, order) => {
        const rawText = this.safeGetText(element);
        const normalized = rawText.toLowerCase();

        const cleanTimeText = this.normalizePostedTimeText(rawText);
        if (!cleanTimeText) {
          return null;
        }

        let score = 0;
        if (/\breposted\b/i.test(normalized)) {
          score += 10;
        }
        if (/\b\d+\s*(minute|min|hour|hr)s?\s*ago\b/.test(normalized)) {
          score += 8;
        }
        if (normalized.includes('just now')) {
          score += 8;
        }
        if (/\bposted\b/i.test(normalized)) {
          score += 3;
        }
        if (normalized.includes('applicants')) {
          score -= 8;
        }
        if (normalized.includes('clicked apply')) {
          score -= 8;
        }

        return {
          order,
          score,
          cleanTimeText,
        };
      })
      .filter(Boolean)
      .sort((a, b) => {
        if (b.score !== a.score) {
          return b.score - a.score;
        }

        return a.order - b.order;
      });

    return candidates[0] ? candidates[0].cleanTimeText : '';
  }

  normalizePostedTimeText(text) {
    const cleanedText = String(text || '')
      .replace(/\n/g, ' ')
      .replace(/\bposted\b\s*/i, '')
      .replace(/\breposted\b\s*/i, '')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();

    if (!cleanedText) {
      return '';
    }

    if (cleanedText.includes('just now')) {
      return 'just now';
    }

    const agoMatch = cleanedText.match(
      /(\d+)\s*(minute|min|hour|hr)s?\s*ago\b/,
    );
    if (agoMatch) {
      const value = agoMatch[1];
      const rawUnit = agoMatch[2];
      const unit =
        rawUnit === 'min' ? 'minute' : rawUnit === 'hr' ? 'hour' : rawUnit;
      const suffix = Number(value) === 1 ? '' : 's';
      return `${value} ${unit}${suffix} ago`;
    }

    const bareMatch = cleanedText.match(/(\d+)\s*(minute|min|hour|hr)s?\b/);
    if (bareMatch) {
      const value = bareMatch[1];
      const rawUnit = bareMatch[2];
      const unit =
        rawUnit === 'min' ? 'minute' : rawUnit === 'hr' ? 'hour' : rawUnit;
      const suffix = Number(value) === 1 ? '' : 's';
      return `${value} ${unit}${suffix}`;
    }

    return '';
  }

  extractJobId() {
    const componentKey = this.cardElement
      ? this.cardElement.getAttribute('componentkey') || ''
      : '';

    return componentKey.replace('job-card-component-ref-', '').trim();
  }

  extractRoleName() {
    const roleElement = this.safeQuery(
      'span[aria-hidden="true"]',
      this.cardElement,
    );
    if (!roleElement) {
      return '';
    }

    return (roleElement.innerText || '').split('\n')[0].trim();
  }

  extractCompanyName() {
    const pTags = this.safeQueryAll('p', this.cardElement);
    if (pTags.length > 1) {
      return (pTags[1].innerText || '').trim();
    }

    return 'Unknown Company';
  }

  isPromoted() {
    return this.cardElement
      ? this.safeGetText(this.cardElement).toLowerCase().includes('promoted')
      : false;
  }

  parsePostedMinutes(postedText) {
    const postedAgoText = (postedText || this.getPostedAtText()).toLowerCase();

    const minuteMatch = postedAgoText.match(/(\d+)\s*(minute|min)s?\s*ago/);
    if (minuteMatch) {
      return Number(minuteMatch[1]);
    }

    const hourMatch = postedAgoText.match(/(\d+)\s*(hour|hr)s?\s*ago/);
    if (hourMatch) {
      return Number(hourMatch[1]) * 60;
    }

    const dayMatch = postedAgoText.match(/(\d+)\s*day(s)?\s*ago/);
    if (dayMatch) {
      return Number(dayMatch[1]) * 24 * 60;
    }

    if (postedAgoText.includes('just now')) {
      return 0;
    }

    return null;
  }

  checkFreshness(postedText) {
    if (!postedText) {
      return false;
    }

    const normalizedText = postedText.toLowerCase();
    return (
      normalizedText.includes('minute') || normalizedText.includes('just now')
    );
  }

  isFresh(timeLimit) {
    if (this.isPromoted()) {
      return false;
    }

    const postedAt = this.getPostedAtText();
    const postedMinutes = this.parsePostedMinutes(postedAt);
    if (postedMinutes === null) {
      return this.checkFreshness(postedAt);
    }

    if (!timeLimit || typeof timeLimit.value !== 'number') {
      return true;
    }

    const normalizedUnit = (timeLimit.unit || 'minutes').toLowerCase();
    const limitMinutes =
      normalizedUnit === 'hours' ? timeLimit.value * 60 : timeLimit.value;

    return postedMinutes <= limitMinutes;
  }

  click() {
    if (!this.cardElement) {
      return false;
    }

    return this.safeClick(this.cardElement);
  }

  extractInfo() {
    const postedAt = this.getPostedAtText();

    return {
      jobId: this.extractJobId(),
      companyName: this.extractCompanyName(),
      roleName: this.extractRoleName(),
      postedAt,
      isFresh: this.checkFreshness(postedAt),
      isPromoted: this.isPromoted(),
    };
  }

  toJSON() {
    const anchorElement = this.getAnchorElement();
    const info = this.extractInfo();

    return {
      href: anchorElement ? anchorElement.href || '' : '',
      jobId: info.jobId,
      title: info.roleName,
      roleName: info.roleName,
      companyName: info.companyName,
      postedAgoText: info.postedAt,
      postedAt: info.postedAt,
      isPromoted: info.isPromoted,
      isFresh: info.isFresh,
    };
  }
}

window.LinkedInScraper.JobCardComponent = JobCardComponent;
