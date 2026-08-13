window.LinkedInScraper = window.LinkedInScraper || {};

/**
 * Interface-style contracts for DOM adapters.
 * Implementations should extend these classes and override all methods.
 */
class IJobListAdapter {
  getListElement() {
    throw new Error('IJobListAdapter.getListElement must be implemented');
  }

  getJobCardElements() {
    throw new Error('IJobListAdapter.getJobCardElements must be implemented');
  }

  toJSON() {
    throw new Error('IJobListAdapter.toJSON must be implemented');
  }
}

class INextButtonAdapter {
  getElement() {
    throw new Error('INextButtonAdapter.getElement must be implemented');
  }

  isDisabled() {
    throw new Error('INextButtonAdapter.isDisabled must be implemented');
  }

  click() {
    throw new Error('INextButtonAdapter.click must be implemented');
  }
}

class IJobCardAdapter {
  getElement() {
    throw new Error('IJobCardAdapter.getElement must be implemented');
  }

  toJSON() {
    throw new Error('IJobCardAdapter.toJSON must be implemented');
  }

  isFresh(timeLimit) {
    throw new Error('IJobCardAdapter.isFresh must be implemented');
  }

  click() {
    throw new Error('IJobCardAdapter.click must be implemented');
  }
}

class IJobDescriptionAdapter {
  extractDetails() {
    throw new Error(
      'IJobDescriptionAdapter.extractDetails must be implemented',
    );
  }
}

class IApplyButtonAdapter {
  getDetails() {
    throw new Error('IApplyButtonAdapter.getDetails must be implemented');
  }
}

window.LinkedInScraper.IJobListAdapter = IJobListAdapter;
window.LinkedInScraper.INextButtonAdapter = INextButtonAdapter;
window.LinkedInScraper.IJobCardAdapter = IJobCardAdapter;
window.LinkedInScraper.IJobDescriptionAdapter = IJobDescriptionAdapter;
window.LinkedInScraper.IApplyButtonAdapter = IApplyButtonAdapter;
