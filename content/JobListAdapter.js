window.LinkedInScraper = window.LinkedInScraper || {};

class JobListAdapter extends window.LinkedInScraper.BaseDOMAdapter {
  constructor(selectors, rootElement) {
    super();
    this.selectors = selectors || {};
    this.rootElement = rootElement || document;
  }

  getListElement() {
    return this.safeQuery(this.selectors.list, this.rootElement);
  }

  getJobCardElements() {
    const listElement = this.getListElement();
    if (!listElement) {
      return [];
    }

    return this.safeQueryAll(this.selectors.card, listElement);
  }

  toJSON() {
    const jobCardElements = this.getJobCardElements();

    return jobCardElements.map((cardElement, index) => {
      const linkElement = this.safeQuery(this.selectors.cardLink, cardElement);
      const titleElement = this.safeQuery(
        this.selectors.cardTitle,
        cardElement,
      );
      const companyElement = this.safeQuery(
        this.selectors.cardCompany,
        cardElement,
      );
      const postedTimeElement = this.safeQuery(
        this.selectors.cardPostedTime,
        cardElement,
      );

      return {
        index,
        href: linkElement ? linkElement.href || '' : '',
        title: this.safeGetText(titleElement),
        companyName: this.safeGetText(companyElement),
        postedAgoText: this.safeGetText(postedTimeElement),
        element: cardElement,
      };
    });
  }
}

window.LinkedInScraper.JobListAdapter = JobListAdapter;
