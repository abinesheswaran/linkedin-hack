window.LinkedInScraper = window.LinkedInScraper || {};

class StorageModule {
  constructor(storageKey) {
    this.storageKey = storageKey || 'linkedinScraperStore';
    window.LinkedInScraper.sharedStore = window.LinkedInScraper.sharedStore || {
      jobs: [],
    };
  }

  getDefaultStore() {
    return {
      jobs: [],
    };
  }

  normalizeStoreShape(store) {
    const safeStore = store && typeof store === 'object' ? store : {};
    const jobs = Array.isArray(safeStore.jobs) ? safeStore.jobs : [];

    return {
      jobs,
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
        timestampInserted: new Date().toISOString(),
      });
    });

    const updatedStore = {
      jobs: existingJobs.concat(jobsToInsert),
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
