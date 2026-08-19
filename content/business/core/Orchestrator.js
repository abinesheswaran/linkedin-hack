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
    this.storageModule = window.LinkedInScraper.getStorageModule();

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

    this.isRunning = true;
    this.currentPage = 1;

    await this.storageModule.markScrapeStarted();

    const uiState = await this.storageModule.getUiState();
    const mergedBlockedCompanies = [
      ...(Array.isArray(uiState.notInterestedCompanies)
        ? uiState.notInterestedCompanies
        : []),
      ...(Array.isArray(safeFilters.companyNameNotIn)
        ? safeFilters.companyNameNotIn
        : []),
    ];

    const effectiveFilters = {
      ...safeFilters,
      companyNameNotIn: Array.from(
        new Set(
          mergedBlockedCompanies
            .map((name) => String(name || '').trim())
            .filter(Boolean),
        ),
      ),
    };

    const allDescriptions = [];
    if (this.isRunning) {
      const targets = this.filterService.getClickTargets(effectiveFilters);

      if (settings.debug) {
        console.info(
          '[LinkedInScraper] Page',
          this.currentPage,
          'targets:',
          targets.length,
        );
      }

      const pageDescriptions =
        await this.descriptionBatchService.scrapeDescriptions(targets, {
          ...(settings.descriptionOptions || {}),
          filters: effectiveFilters,
        });

      allDescriptions.push(...pageDescriptions);
      await this.storageModule.recordPageScraped();
    }

    await this.storageModule.recordCycleCompleted();

    await this.storageModule.markScrapeStopped();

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

class PodPageWorker {
  constructor(storageModule) {
    this.storageModule =
      storageModule || window.LinkedInScraper.getStorageModule();
    this.hasStarted = false;
  }

  getPodContextFromUrl() {
    let url;
    try {
      url = new URL(window.location.href);
    } catch {
      return null;
    }

    const podId = String(url.searchParams.get('scrapePodId') || '').trim();
    const pageId = Number.parseInt(url.searchParams.get('podPageId'), 10);
    const runId = String(url.searchParams.get('podRunId') || '').trim();
    if (!podId || !Number.isFinite(pageId) || !runId) {
      return null;
    }

    return { podId, pageId, runId };
  }

  hasNoResultsHeading() {
    const headings = Array.from(document.querySelectorAll('h1, h2, h3'));
    const headingText = headings
      .map((node) =>
        String(node ? node.textContent : '')
          .trim()
          .toLowerCase(),
      )
      .filter(Boolean)
      .join(' | ');

    const hasNoResults =
      headingText.includes('no results found') ||
      headingText.includes('no matching jobs found') ||
      headingText.includes('no jobs found') ||
      headingText.includes('no results');

    const jobCards = document.querySelectorAll(
      '.jobs-search-results-list a[href*="/jobs/view/"], ul.jobs-search__results-list a[href*="/jobs/view/"], a.job-card-container__link[href*="/jobs/view/"]',
    );
    return hasNoResults && jobCards.length === 0;
  }

  async publishResult(result, context) {
    await this.setChromeLocal({
      [`podResult_${context.runId}`]: {
        podId: context.podId,
        pageId: context.pageId,
        runId: context.runId,
        result,
        at: Date.now(),
      },
    });
  }

  getChromeLocalStorageArea() {
    if (
      typeof chrome !== 'undefined' &&
      chrome.storage &&
      chrome.storage.local &&
      typeof chrome.storage.local.get === 'function' &&
      typeof chrome.storage.local.set === 'function'
    ) {
      return chrome.storage.local;
    }

    return null;
  }

  async setChromeLocal(values) {
    const storageArea = this.getChromeLocalStorageArea();
    if (!storageArea) {
      return false;
    }

    return new Promise((resolve) => {
      storageArea.set(values, () => {
        const hasError = Boolean(chrome.runtime && chrome.runtime.lastError);
        resolve(!hasError);
      });
    });
  }

  async getChromeLocal(keys) {
    const storageArea = this.getChromeLocalStorageArea();
    if (!storageArea || typeof storageArea.get !== 'function') {
      return {};
    }

    return new Promise((resolve) => {
      storageArea.get(keys, (result) => {
        if (chrome.runtime && chrome.runtime.lastError) {
          resolve({});
          return;
        }

        resolve(result || {});
      });
    });
  }

  async delay(ms) {
    return new Promise((resolve) => {
      setTimeout(resolve, ms);
    });
  }

  getCurrentJobCardCount(linkedInAdapter) {
    if (linkedInAdapter && typeof linkedInAdapter.getJobCards === 'function') {
      const cards = linkedInAdapter.getJobCards();
      return Array.isArray(cards) ? cards.length : 0;
    }

    const selectors =
      '.jobs-search-results-list a[href*="/jobs/view/"], ul.jobs-search__results-list a[href*="/jobs/view/"], a.job-card-container__link[href*="/jobs/view/"]';
    return document.querySelectorAll(selectors).length;
  }

  async waitUntilJobPageReady(linkedInAdapter) {
    const timeoutMs = 18000;
    const intervalMs = 500;
    const startedAt = Date.now();

    while (Date.now() - startedAt <= timeoutMs) {
      if (this.hasNoResultsHeading()) {
        return true;
      }

      if (this.getCurrentJobCardCount(linkedInAdapter) > 0) {
        return true;
      }

      await this.delay(intervalMs);
    }

    return (
      this.hasNoResultsHeading() ||
      this.getCurrentJobCardCount(linkedInAdapter) > 0
    );
  }

  async waitForTargets(filterService, filters) {
    const timeoutMs = 18000;
    const intervalMs = 700;
    const startedAt = Date.now();

    while (Date.now() - startedAt <= timeoutMs) {
      if (this.hasNoResultsHeading()) {
        return [];
      }

      const targets = filterService.getClickTargets(filters);
      if (Array.isArray(targets) && targets.length > 0) {
        return targets;
      }

      await this.delay(intervalMs);
    }

    return filterService.getClickTargets(filters);
  }

  closeCurrentPodTab() {
    if (
      typeof chrome !== 'undefined' &&
      chrome.runtime &&
      typeof chrome.runtime.sendMessage === 'function'
    ) {
      chrome.runtime.sendMessage({ action: 'CLOSE_POD_TAB' });
    }
  }

  async run() {
    const context = this.getPodContextFromUrl();
    if (!context || this.hasStarted) {
      return false;
    }

    this.hasStarted = true;
    try {
      await this.delay(5000);

      const linkedInAdapter = new window.LinkedInScraper.LinkedInAdapter();
      const filterService = new window.LinkedInScraper.JobCardFilterService(
        linkedInAdapter,
      );
      const descriptionBatchService =
        new window.LinkedInScraper.JobDescriptionBatchService(linkedInAdapter);

      const pageReady = await this.waitUntilJobPageReady(linkedInAdapter);
      if (!pageReady) {
        await this.publishResult('FAILED', context);
        return false;
      }

      // Give LinkedIn a short settle window after first paint.
      await this.delay(1500);

      const localState = await this.getChromeLocal(['podFleetState']);
      const podFleetState =
        localState.podFleetState && typeof localState.podFleetState === 'object'
          ? localState.podFleetState
          : {};
      const podPostedHoursRaw = Number.parseInt(
        podFleetState.postedHoursLimit,
        10,
      );
      const podPostedHoursLimit =
        Number.isFinite(podPostedHoursRaw) && podPostedHoursRaw >= 0
          ? podPostedHoursRaw
          : 2;

      const uiState = await this.storageModule.getUiState();
      const filters = {
        postedAt: podPostedHoursLimit,
        companyNameNotIn: Array.isArray(uiState.notInterestedCompanies)
          ? uiState.notInterestedCompanies
          : [],
      };

      if (this.hasNoResultsHeading()) {
        await this.publishResult('NO_RESULTS', context);
        return true;
      }

      const targets = await this.waitForTargets(filterService, filters);
      if (!Array.isArray(targets) || targets.length === 0) {
        // Loaded page but no matching jobs under the active filters.
        await this.publishResult('NO_RESULTS', context);
        return true;
      }

      await descriptionBatchService.scrapeDescriptions(targets, {
        minWaitAfterClickMs: 3,
        maxWaitAfterClickMs: 5,
        persistToStore: true,
        filters,
      });

      await this.publishResult('FINISHED', context);
      return true;
    } catch (error) {
      console.error('[LinkedInScraper] Pod page scrape failed', error);
      await this.publishResult('FAILED', context);
      return false;
    } finally {
      this.closeCurrentPodTab();
    }
  }
}

window.LinkedInScraper.__podPageWorker =
  window.LinkedInScraper.__podPageWorker || null;

window.LinkedInScraper.initPodPageWorker = function initPodPageWorker() {
  if (window.LinkedInScraper.__podPageWorker) {
    return window.LinkedInScraper.__podPageWorker;
  }

  const worker = new PodPageWorker();
  window.LinkedInScraper.__podPageWorker = worker;
  worker.run();
  return worker;
};
