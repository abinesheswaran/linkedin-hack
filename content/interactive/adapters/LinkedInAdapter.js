window.LinkedInScraper = window.LinkedInScraper || {};

class LinkedInAdapter extends window.LinkedInScraper.BaseDOMAdapter {
  constructor() {
    super();
  }

  getJobCards() {
    const cardElements = this.safeQueryAll(
      'div[componentkey^="job-card-component-ref-"]',
      document,
    );

    const uniqueCards = [];
    const seenJobIds = new Set();

    cardElements.forEach((cardElement) => {
      const jobCard = new window.LinkedInScraper.JobCardComponent(cardElement);
      const jobId = jobCard.extractJobId();

      if (!jobId) {
        uniqueCards.push(jobCard);
        return;
      }

      if (seenJobIds.has(jobId)) {
        return;
      }

      seenJobIds.add(jobId);
      uniqueCards.push(jobCard);
    });

    return uniqueCards;
  }

  getUniqueJobInfos() {
    return this.getJobCards().map((card) => card.extractInfo());
  }

  isLastPage() {
    const nextButton = this.safeQuery(
      'button[data-testid="pagination-controls-next-button-visible"]',
      document,
    );

    return nextButton === null;
  }

  async clickNextPage() {
    const nextButton = this.safeQuery(
      'button[data-testid="pagination-controls-next-button-visible"]',
      document,
    );

    if (!nextButton) {
      console.log('No next button found. Cannot navigate.');
      return false;
    }

    const clicked = this.safeClick(nextButton);
    if (!clicked) {
      return false;
    }

    await this.waitForElement('div[componentkey^="job-card-component-ref-"]', {
      timeoutMs: 10000,
      intervalMs: 200,
    });

    await this.delay(1500);
    return true;
  }
}

window.LinkedInScraper.LinkedInAdapter = LinkedInAdapter;
