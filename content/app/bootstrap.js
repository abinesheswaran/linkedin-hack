window.LinkedInScraper = window.LinkedInScraper || {};

(function initLinkedInScraperBootstrap() {
  try {
    window.LinkedInScraper.__bootstrapStartedAt = Date.now();

    if (document && document.documentElement) {
      document.documentElement.setAttribute(
        'data-jhe-bootstrap',
        'loading-started',
      );
    }

    console.info('[LinkedInScraper] Content scripts loading started...');

    const requiredKeys = [
      'BaseDOMAdapter',
      'IJobCardAdapter',
      'JobCardComponent',
      'JobDescriptionPanel',
      'ApplyButtonComponent',
      'JobListAdapter',
      'NextButtonAdapter',
      'LinkedInAdapter',
      'StorageModule',
      'JobCardFilterService',
      'JobDescriptionBatchService',
      'ScrapeOrchestrator',
      'ScraperScoreboardOverlay',
    ];

    const missingKeys = requiredKeys.filter(
      (key) => !window.LinkedInScraper[key],
    );

    if (missingKeys.length > 0) {
      if (document && document.documentElement) {
        document.documentElement.setAttribute(
          'data-jhe-bootstrap',
          'missing-modules',
        );
      }

      console.warn('[LinkedInScraper] Missing modules:', missingKeys);
      return;
    }

    window.LinkedInScraper.createAdapter = function createAdapter() {
      return new window.LinkedInScraper.LinkedInAdapter();
    };

    window.LinkedInScraper.initPodPageWorker();
    window.LinkedInScraper.initScraperScoreboard();

    if (document && document.documentElement) {
      document.documentElement.setAttribute(
        'data-jhe-bootstrap',
        'loaded-successfully',
      );
    }

    console.info('[LinkedInScraper] Content scripts loaded successfully.');
  } catch (error) {
    if (document && document.documentElement) {
      document.documentElement.setAttribute('data-jhe-bootstrap', 'failed');
    }

    console.error('[LinkedInScraper] Bootstrap failed:', error);
  }
})();
