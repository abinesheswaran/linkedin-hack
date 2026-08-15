window.LinkedInScraper = window.LinkedInScraper || {};

class JobDescriptionBatchService {
  constructor(linkedInAdapter, panelSelectors, storageModule, filterService) {
    this.linkedInAdapter =
      linkedInAdapter || new window.LinkedInScraper.LinkedInAdapter();
    this.panelSelectors = panelSelectors || {
      descriptionPanel:
        'section.jobs-search__right-rail, div.jobs-search__job-details--wrapper, main',
    };
    this.storageModule =
      storageModule || window.LinkedInScraper.getStorageModule();
    this.filterService =
      filterService ||
      new window.LinkedInScraper.JobCardFilterService(this.linkedInAdapter);
  }

  resolveTargetCard(target, cards) {
    if (!target || !Array.isArray(cards) || cards.length === 0) {
      return null;
    }

    if (target.jobId) {
      const byJobId = cards.find(
        (card) => card.extractJobId() === target.jobId,
      );
      if (byJobId) {
        return byJobId;
      }
    }

    const index = Number(target.index);
    if (Number.isInteger(index) && index >= 0 && index < cards.length) {
      return cards[index];
    }

    return null;
  }

  normalizeDelayInputToMs(value) {
    const numericValue = Number(value);
    if (!Number.isFinite(numericValue) || numericValue < 0) {
      return null;
    }

    // If a small value is provided, treat it as seconds for convenience.
    if (numericValue > 0 && numericValue <= 120) {
      return Math.round(numericValue * 1000);
    }

    return Math.round(numericValue);
  }

  resolveWaitAfterClickMs(settings) {
    const explicitWaitMs = this.normalizeDelayInputToMs(
      settings.waitAfterClickMs,
    );
    if (explicitWaitMs !== null) {
      return explicitWaitMs;
    }

    // Backward compatibility with older option name.
    const legacyDelayMs = this.normalizeDelayInputToMs(settings.clickDelayMs);
    if (legacyDelayMs !== null) {
      return legacyDelayMs;
    }

    const minWaitMs =
      this.normalizeDelayInputToMs(settings.minWaitAfterClickMs) || 3000;
    const maxWaitMs =
      this.normalizeDelayInputToMs(settings.maxWaitAfterClickMs) || 5000;

    const safeMin = Math.max(0, Math.min(minWaitMs, maxWaitMs));
    const safeMax = Math.max(safeMin, Math.max(minWaitMs, maxWaitMs));
    return Math.floor(Math.random() * (safeMax - safeMin + 1)) + safeMin;
  }

  buildDetailsSignature(details) {
    if (!details || typeof details !== 'object') {
      return '';
    }

    return [
      details.roleName || '',
      details.companyName || '',
      details.postedTimeText || '',
      details.url || '',
      details.linkedinPageUrl || '',
      details.applicantsCountText || '',
      details.isReposted ? '1' : '0',
    ].join('|');
  }

  async waitForUpdatedDetails(descriptionPanel, previousSignature, settings) {
    const timeoutMs = Number.isFinite(Number(settings.detailsRefreshTimeoutMs))
      ? Number(settings.detailsRefreshTimeoutMs)
      : 7000;
    const intervalMs = Number.isFinite(
      Number(settings.detailsRefreshIntervalMs),
    )
      ? Number(settings.detailsRefreshIntervalMs)
      : 350;

    const startedAt = Date.now();
    let lastDetails = null;

    while (Date.now() - startedAt <= timeoutMs) {
      const details = await descriptionPanel.extractDetails();
      if (details) {
        lastDetails = details;
        const currentSignature = this.buildDetailsSignature(details);
        if (!previousSignature || currentSignature !== previousSignature) {
          return details;
        }
      }

      await descriptionPanel.delay(intervalMs);
    }

    return lastDetails;
  }

  async scrapeDescriptions(targets, options) {
    const safeTargets = Array.isArray(targets) ? targets : [];
    const settings = options || {};

    const cards = this.linkedInAdapter.getJobCards();
    const descriptionPanel = new window.LinkedInScraper.JobDescriptionPanel(
      this.panelSelectors,
      document,
    );

    const results = [];
    let clickedCount = 0;

    for (const target of safeTargets) {
      const card = this.resolveTargetCard(target, cards);
      if (!card) {
        continue;
      }

      const targetInfo = card.extractInfo();
      const previousDetails = await descriptionPanel.extractDetails();
      const previousSignature = this.buildDetailsSignature(previousDetails);

      const clicked = card.click();
      if (!clicked) {
        continue;
      }
      clickedCount += 1;

      const waitAfterClickMs = this.resolveWaitAfterClickMs(settings);

      if (settings.debug) {
        console.info(
          '[LinkedInScraper] Waiting before scrape:',
          waitAfterClickMs,
          'ms for jobId',
          target.jobId || card.extractJobId(),
        );
      }

      await card.delay(waitAfterClickMs);

      const details = await this.waitForUpdatedDetails(
        descriptionPanel,
        previousSignature,
        settings,
      );
      if (!details) {
        continue;
      }

      const postedAtLimit = settings.filters
        ? settings.filters.postedAt
        : undefined;
      if (
        !this.filterService.matchesPostedAtLimit(
          targetInfo ? targetInfo.postedAt : '',
          postedAtLimit,
        )
      ) {
        if (settings.debug) {
          console.info(
            '[LinkedInScraper] Skipping over-limit description for jobId',
            target.jobId || card.extractJobId(),
            'with card posted time',
            targetInfo ? targetInfo.postedAt : '',
          );
        }
        continue;
      }

      results.push({
        index: typeof target.index === 'number' ? target.index : null,
        jobId: target.jobId || card.extractJobId(),
        ...details,
      });
    }

    if (clickedCount > 0) {
      await this.storageModule.recordDetailPageClicked(clickedCount);
    }

    if (settings.persistToStore !== false) {
      const persistResult = await this.storageModule.upsertJobsByUrl(results);
      if (settings.debug) {
        console.info(
          '[LinkedInScraper] Storage upsert complete. Inserted:',
          persistResult.insertedCount,
          'Total jobs:',
          persistResult.store.jobs.length,
        );
      }
    }

    return results;
  }
}

window.LinkedInScraper.JobDescriptionBatchService = JobDescriptionBatchService;
window.LinkedInScraper.scrapeJobDescriptionsByTargets =
  async function scrapeJobDescriptionsByTargets(targets, options) {
    const service = new window.LinkedInScraper.JobDescriptionBatchService();
    return service.scrapeDescriptions(targets, options);
  };
