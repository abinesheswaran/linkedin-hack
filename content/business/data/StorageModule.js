window.LinkedInScraper = window.LinkedInScraper || {};

class StorageModule {
  constructor(storageKey) {
    this.storageKey = storageKey || 'linkedinScraperStore';
    window.LinkedInScraper.sharedStore = window.LinkedInScraper.sharedStore || {
      jobs: [],
      uiState: this.getDefaultUiState(),
    };
  }

  getDefaultUiState() {
    return {
      notInterestedCompanies: [],
      totalNextClicks: 0,
      totalPagesScraped: 0,
      totalDetailPagesClicked: 0,
      totalUniqueScrapedJobs: 0,
      insertedTimeBatches: [],
      cyclesCompleted: 0,
      currentCyclePagesScraped: 0,
      lastPageScrapedAt: '',
      isScraping: false,
    };
  }

  formatInsertedTimeBucket(value) {
    const date = value instanceof Date ? value : new Date(value || Date.now());
    if (Number.isNaN(date.getTime())) {
      return '';
    }

    const hours = date.getHours();
    const period = hours >= 12 ? 'pm' : 'am';
    const normalizedHour = hours % 12 || 12;
    return `${normalizedHour}${period}`;
  }

  normalizeInsertedTimeBatches(batches) {
    if (!Array.isArray(batches)) {
      return [];
    }

    return batches
      .map((batch) => {
        const timeInserted = String(
          batch && batch.timeInserted ? batch.timeInserted : '',
        )
          .trim()
          .toLowerCase();
        if (!timeInserted) {
          return null;
        }

        const jobIds = Array.isArray(batch && batch.jobIds)
          ? batch.jobIds
              .map((jobId) => String(jobId || '').trim())
              .filter(Boolean)
          : [];

        return {
          timeInserted,
          jobIds: Array.from(new Set(jobIds)),
        };
      })
      .filter(Boolean);
  }

  getDefaultStore() {
    return {
      jobs: [],
      uiState: this.getDefaultUiState(),
    };
  }

  normalizeStoreShape(store) {
    const safeStore = store && typeof store === 'object' ? store : {};
    const jobs = Array.isArray(safeStore.jobs)
      ? safeStore.jobs.map((job) => ({
          ...job,
          isVisited: Boolean(job && job.isVisited),
          visitedAt: job && job.visitedAt ? job.visitedAt : '',
        }))
      : [];
    const defaultUiState = this.getDefaultUiState();
    const safeUiState =
      safeStore.uiState && typeof safeStore.uiState === 'object'
        ? safeStore.uiState
        : {};

    return {
      jobs,
      uiState: {
        ...defaultUiState,
        ...safeUiState,
        notInterestedCompanies: Array.isArray(
          safeUiState.notInterestedCompanies,
        )
          ? safeUiState.notInterestedCompanies
          : [],
        insertedTimeBatches: this.normalizeInsertedTimeBatches(
          safeUiState.insertedTimeBatches,
        ),
      },
    };
  }

  getStorageArea() {
    if (
      typeof chrome !== 'undefined' &&
      chrome.storage &&
      chrome.storage.local &&
      typeof chrome.storage.local.get === 'function'
    ) {
      return chrome.storage.local;
    }

    return null;
  }

  async readStore() {
    const storageArea = this.getStorageArea();

    if (!storageArea) {
      const fallbackRaw = window.localStorage.getItem(this.storageKey);
      if (!fallbackRaw) {
        const defaultStore = this.getDefaultStore();
        window.LinkedInScraper.sharedStore = defaultStore;
        return defaultStore;
      }

      try {
        const parsedStore = JSON.parse(fallbackRaw);
        const normalizedStore = this.normalizeStoreShape(parsedStore);
        window.LinkedInScraper.sharedStore = normalizedStore;
        return normalizedStore;
      } catch {
        const defaultStore = this.getDefaultStore();
        window.LinkedInScraper.sharedStore = defaultStore;
        return defaultStore;
      }
    }

    return new Promise((resolve) => {
      storageArea.get([this.storageKey], (result) => {
        if (chrome.runtime && chrome.runtime.lastError) {
          const defaultStore = this.getDefaultStore();
          window.LinkedInScraper.sharedStore = defaultStore;
          resolve(defaultStore);
          return;
        }

        const normalizedStore = this.normalizeStoreShape(
          result[this.storageKey],
        );
        window.LinkedInScraper.sharedStore = normalizedStore;
        resolve(normalizedStore);
      });
    });
  }

  async writeStore(store) {
    const normalizedStore = this.normalizeStoreShape(store);
    window.LinkedInScraper.sharedStore = normalizedStore;

    const storageArea = this.getStorageArea();
    if (!storageArea) {
      window.localStorage.setItem(
        this.storageKey,
        JSON.stringify(normalizedStore),
      );
      return normalizedStore;
    }

    return new Promise((resolve) => {
      storageArea.set({ [this.storageKey]: normalizedStore }, () => {
        resolve(normalizedStore);
      });
    });
  }

  async upsertJobsByUrl(jobs) {
    const incomingJobs = Array.isArray(jobs) ? jobs : [];
    if (incomingJobs.length === 0) {
      return {
        store: await this.readStore(),
        insertedCount: 0,
      };
    }

    const currentStore = await this.readStore();
    const existingJobs = Array.isArray(currentStore.jobs)
      ? currentStore.jobs
      : [];
    const existingUrls = new Set(
      existingJobs
        .map((job) => String(job && job.url ? job.url : '').trim())
        .filter(Boolean),
    );
    const batchTimestamp = new Date();
    const batchLabel = this.formatInsertedTimeBucket(batchTimestamp);

    const jobsToInsert = [];

    incomingJobs.forEach((job) => {
      if (!job || typeof job !== 'object') {
        return;
      }

      const url = String(job.url || '').trim();
      if (!url || existingUrls.has(url)) {
        return;
      }

      existingUrls.add(url);
      jobsToInsert.push({
        ...job,
        isVisited: false,
        visitedAt: '',
        timestampInserted: batchTimestamp.toISOString(),
      });
    });

    const currentUiState = currentStore.uiState || this.getDefaultUiState();
    const existingBatches = this.normalizeInsertedTimeBatches(
      currentUiState.insertedTimeBatches,
    );
    const insertedJobIds = jobsToInsert
      .map((job) => String(job.jobId || job.url || '').trim())
      .filter(Boolean);

    let updatedBatches = existingBatches;
    if (batchLabel && insertedJobIds.length > 0) {
      const batchIndex = updatedBatches.findIndex(
        (batch) => batch.timeInserted === batchLabel,
      );

      if (batchIndex >= 0) {
        const existingBatch = updatedBatches[batchIndex];
        updatedBatches = updatedBatches.slice();
        updatedBatches[batchIndex] = {
          timeInserted: batchLabel,
          jobIds: Array.from(
            new Set((existingBatch.jobIds || []).concat(insertedJobIds)),
          ),
        };
      } else {
        updatedBatches = updatedBatches.concat({
          timeInserted: batchLabel,
          jobIds: Array.from(new Set(insertedJobIds)),
        });
      }
    }

    const updatedStore = {
      ...currentStore,
      jobs: existingJobs.concat(jobsToInsert),
      uiState: {
        ...currentUiState,
        insertedTimeBatches: updatedBatches,
      },
    };

    await this.writeStore(updatedStore);

    return {
      store: updatedStore,
      insertedCount: jobsToInsert.length,
    };
  }

  async getJobs() {
    const store = await this.readStore();
    return store.jobs;
  }

  async getJobCount() {
    const jobs = await this.getJobs();
    return jobs.length;
  }

  async clearJobs() {
    const currentStore = await this.readStore();
    const nextStore = {
      ...currentStore,
      jobs: [],
    };

    await this.writeStore(nextStore);
    return nextStore;
  }

  async deleteJobByUrl(url) {
    const normalizedUrl = String(url || '').trim();
    if (!normalizedUrl) {
      return this.readStore();
    }

    const currentStore = await this.readStore();
    const nextStore = {
      ...currentStore,
      jobs: (currentStore.jobs || []).filter(
        (job) => String(job && job.url ? job.url : '').trim() !== normalizedUrl,
      ),
    };

    await this.writeStore(nextStore);
    return nextStore;
  }

  async markJobVisited(url) {
    const normalizedUrl = String(url || '').trim();
    if (!normalizedUrl) {
      return this.readStore();
    }

    const currentStore = await this.readStore();
    const nextStore = {
      ...currentStore,
      jobs: (currentStore.jobs || []).map((job) => {
        const jobUrl = String(job && job.url ? job.url : '').trim();
        if (jobUrl !== normalizedUrl) {
          return job;
        }

        return {
          ...job,
          isVisited: true,
          visitedAt: job.visitedAt || new Date().toISOString(),
        };
      }),
    };

    await this.writeStore(nextStore);
    return nextStore;
  }

  async markAllJobsVisited() {
    const currentStore = await this.readStore();
    const nextStore = {
      ...currentStore,
      jobs: (currentStore.jobs || []).map((job) => {
        if (!job || typeof job !== 'object') {
          return job;
        }

        return {
          ...job,
          isVisited: true,
          visitedAt: job.visitedAt || new Date().toISOString(),
        };
      }),
    };

    await this.writeStore(nextStore);
    return nextStore;
  }

  async resetStore() {
    const defaultStore = this.getDefaultStore();
    await this.writeStore(defaultStore);
    return defaultStore;
  }

  async updateUiState(patch) {
    const currentStore = await this.readStore();
    const currentUiState = currentStore.uiState || this.getDefaultUiState();
    const patchObject = patch && typeof patch === 'object' ? patch : {};

    const nextUiState = {
      ...currentUiState,
      ...patchObject,
      notInterestedCompanies: Array.isArray(patchObject.notInterestedCompanies)
        ? patchObject.notInterestedCompanies
        : currentUiState.notInterestedCompanies,
      insertedTimeBatches: Array.isArray(patchObject.insertedTimeBatches)
        ? this.normalizeInsertedTimeBatches(patchObject.insertedTimeBatches)
        : this.normalizeInsertedTimeBatches(currentUiState.insertedTimeBatches),
    };

    const nextStore = {
      ...currentStore,
      uiState: nextUiState,
    };

    await this.writeStore(nextStore);
    return nextUiState;
  }

  async getUiState() {
    const store = await this.readStore();
    return store.uiState || this.getDefaultUiState();
  }

  async addNotInterestedCompany(companyName) {
    const normalizedName = String(companyName || '').trim();
    if (!normalizedName) {
      return this.getUiState();
    }

    const uiState = await this.getUiState();
    const exists = uiState.notInterestedCompanies.some(
      (name) => String(name).toLowerCase() === normalizedName.toLowerCase(),
    );

    if (exists) {
      return uiState;
    }

    const updatedCompanies =
      uiState.notInterestedCompanies.concat(normalizedName);
    return this.updateUiState({ notInterestedCompanies: updatedCompanies });
  }

  async removeNotInterestedCompany(companyName) {
    const normalizedName = String(companyName || '')
      .trim()
      .toLowerCase();
    const uiState = await this.getUiState();

    const updatedCompanies = uiState.notInterestedCompanies.filter(
      (name) => String(name).toLowerCase() !== normalizedName,
    );

    return this.updateUiState({ notInterestedCompanies: updatedCompanies });
  }

  async markScrapeStarted() {
    return this.updateUiState({
      isScraping: true,
      currentCyclePagesScraped: 0,
    });
  }

  async markScrapeStopped() {
    return this.updateUiState({
      isScraping: false,
    });
  }

  async recordPageScraped() {
    const uiState = await this.getUiState();
    return this.updateUiState({
      totalPagesScraped: Number(uiState.totalPagesScraped || 0) + 1,
      currentCyclePagesScraped:
        Number(uiState.currentCyclePagesScraped || 0) + 1,
      lastPageScrapedAt: new Date().toISOString(),
    });
  }

  async recordNextClick() {
    const uiState = await this.getUiState();
    return this.updateUiState({
      totalNextClicks: Number(uiState.totalNextClicks || 0) + 1,
    });
  }

  async recordDetailPageClicked(count) {
    const uiState = await this.getUiState();
    const incrementRaw = Number.parseInt(count, 10);
    const increment =
      Number.isFinite(incrementRaw) && incrementRaw > 0 ? incrementRaw : 1;

    return this.updateUiState({
      totalDetailPagesClicked:
        Number(uiState.totalDetailPagesClicked || 0) + increment,
    });
  }

  async recordCycleCompleted() {
    const uiState = await this.getUiState();
    return this.updateUiState({
      cyclesCompleted: Number(uiState.cyclesCompleted || 0) + 1,
      isScraping: false,
    });
  }
}

window.LinkedInScraper.StorageModule = StorageModule;
window.LinkedInScraper.getStorageModule = function getStorageModule() {
  if (!window.LinkedInScraper.__storageModule) {
    window.LinkedInScraper.__storageModule =
      new window.LinkedInScraper.StorageModule();
  }

  return window.LinkedInScraper.__storageModule;
};

window.LinkedInScraper.getStoredJobs = async function getStoredJobs() {
  const storageModule = window.LinkedInScraper.getStorageModule();
  return storageModule.getJobs();
};

window.LinkedInScraper.getStoredJobCount = async function getStoredJobCount() {
  const storageModule = window.LinkedInScraper.getStorageModule();
  return storageModule.getJobCount();
};

window.LinkedInScraper.clearStoredJobs = async function clearStoredJobs() {
  const storageModule = window.LinkedInScraper.getStorageModule();
  return storageModule.clearJobs();
};

window.LinkedInScraper.resetScraperStore = async function resetScraperStore() {
  const storageModule = window.LinkedInScraper.getStorageModule();
  return storageModule.resetStore();
};

window.LinkedInScraper.deleteStoredJobByUrl =
  async function deleteStoredJobByUrl(url) {
    const storageModule = window.LinkedInScraper.getStorageModule();
    return storageModule.deleteJobByUrl(url);
  };

window.LinkedInScraper.markStoredJobVisited =
  async function markStoredJobVisited(url) {
    const storageModule = window.LinkedInScraper.getStorageModule();
    return storageModule.markJobVisited(url);
  };

window.LinkedInScraper.getScraperUiState = async function getScraperUiState() {
  const storageModule = window.LinkedInScraper.getStorageModule();
  return storageModule.getUiState();
};
