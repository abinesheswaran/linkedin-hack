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
    const timeElements = this.safeQueryAll('strong, span', this.cardElement);
    const timeElement = timeElements.find((element) => {
      const text = this.safeGetText(element).toLowerCase();
      return (
        text.includes('ago') ||
        text.includes('minute') ||
        text.includes('hour') ||
        text.includes('just now')
      );
    });

    if (!timeElement) {
      return '';
    }

    return this.safeGetText(timeElement)
      .replace(/Posted\s*/i, '')
      .replace(/\n/g, ' ')
      .trim();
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
