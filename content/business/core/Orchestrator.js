window.LinkedInScraper = window.LinkedInScraper || {};

class ScrapeOrchestrator {
  constructor(linkedInAdapter, filterService, descriptionBatchService) {
    this.linkedInAdapter =
      linkedInAdapter || new window.LinkedInScraper.LinkedInAdapter();
    this.filterService =
      filterService ||
      new window.LinkedInScraper.JobCardFilterService(this.linkedInAdapter);
    this.descriptionBatchService =
      descriptionBatchService ||
      new window.LinkedInScraper.JobDescriptionBatchService(
        this.linkedInAdapter,
      );

    this.isRunning = false;
    this.currentPage = 1;
  }

  normalizeDelayInputToMs(value) {
    const numericValue = Number(value);
    if (!Number.isFinite(numericValue) || numericValue < 0) {
      return null;
    }

    if (numericValue > 0 && numericValue <= 120) {
      return Math.round(numericValue * 1000);
    }

    return Math.round(numericValue);
  }

  randomDelayMs(minValue, maxValue, defaultMinMs, defaultMaxMs) {
    const parsedMin = this.normalizeDelayInputToMs(minValue);
    const parsedMax = this.normalizeDelayInputToMs(maxValue);

    const minMs = parsedMin === null ? defaultMinMs : parsedMin;
    const maxMs = parsedMax === null ? defaultMaxMs : parsedMax;

    const safeMin = Math.max(0, Math.min(minMs, maxMs));
    const safeMax = Math.max(safeMin, Math.max(minMs, maxMs));

    return Math.floor(Math.random() * (safeMax - safeMin + 1)) + safeMin;
  }

  async delay(ms) {
    return new Promise((resolve) => {
      setTimeout(resolve, ms);
    });
  }

  stop() {
    this.isRunning = false;
  }

  async run(filters, options) {
    const safeFilters = filters || {};
    const settings = options || {};
    const maxPages = Number.isFinite(Number(settings.maxPages))
      ? Number(settings.maxPages)
      : Infinity;

    this.isRunning = true;
    this.currentPage = 1;

    const allDescriptions = [];

    while (this.isRunning && this.currentPage <= maxPages) {
      const targets = this.filterService.getClickTargets(safeFilters);

      if (settings.debug) {
        console.info(
          '[LinkedInScraper] Page',
          this.currentPage,
          'targets:',
          targets.length,
        );
      }

      const pageDescriptions =
        await this.descriptionBatchService.scrapeDescriptions(
          targets,
          settings.descriptionOptions || {},
        );

      allDescriptions.push(...pageDescriptions);

      if (!this.isRunning) {
        break;
      }

      if (this.linkedInAdapter.isLastPage()) {
        if (settings.debug) {
          console.info(
            '[LinkedInScraper] Last page reached at page',
            this.currentPage,
          );
        }
        break;
      }

      // After persisting page data, wait 3-5s (default) before pagination click.
      const waitBeforeNextClickMs = this.randomDelayMs(
        settings.minWaitBeforeNextClickMs,
        settings.maxWaitBeforeNextClickMs,
        3000,
        5000,
      );

      if (settings.debug) {
        console.info(
          '[LinkedInScraper] Waiting before next click:',
          waitBeforeNextClickMs,
          'ms',
        );
      }

      await this.delay(waitBeforeNextClickMs);

      if (!this.isRunning) {
        break;
      }

      const moved = await this.linkedInAdapter.clickNextPage();
      if (!moved) {
        if (settings.debug) {
          console.warn(
            '[LinkedInScraper] Could not move to next page. Stopping loop.',
          );
        }
        break;
      }

      // After clicking next, wait 5-8s (default) for list and panel content to settle.
      const waitAfterNextClickMs = this.randomDelayMs(
        settings.minWaitAfterNextClickMs,
        settings.maxWaitAfterNextClickMs,
        5000,
        8000,
      );

      if (settings.debug) {
        console.info(
          '[LinkedInScraper] Waiting after next click:',
          waitAfterNextClickMs,
          'ms',
        );
      }

      await this.delay(waitAfterNextClickMs);
      this.currentPage += 1;
    }

    this.isRunning = false;
    return allDescriptions;
  }
}

window.LinkedInScraper.ScrapeOrchestrator = ScrapeOrchestrator;
window.LinkedInScraper.__activeOrchestrator =
  window.LinkedInScraper.__activeOrchestrator || null;

window.LinkedInScraper.runScrapeLoop = async function runScrapeLoop(
  filters,
  options,
) {
  const orchestrator = new window.LinkedInScraper.ScrapeOrchestrator();
  window.LinkedInScraper.__activeOrchestrator = orchestrator;

  try {
    return await orchestrator.run(filters, options);
  } finally {
    if (window.LinkedInScraper.__activeOrchestrator === orchestrator) {
      window.LinkedInScraper.__activeOrchestrator = null;
    }
  }
};

window.LinkedInScraper.stopScrapeLoop = function stopScrapeLoop() {
  const activeOrchestrator = window.LinkedInScraper.__activeOrchestrator;
  if (!activeOrchestrator) {
    return false;
  }

  activeOrchestrator.stop();
  return true;
};
