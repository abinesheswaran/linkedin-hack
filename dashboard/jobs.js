(function initJobsDashboard() {
  const storageModule = new window.LinkedInScraper.StorageModule();
  const refreshIntervalMs = 7000;
  const pageSize = 5;
  const podPageSize = 25;
  const podFleetStorageKey = 'podFleetState';
  const podResultPrefix = 'podResult_';
  const podAssignments = {
    pod_1: [1, 6, 11, 16, 21, 26],
    pod_2: [2, 7, 12, 17, 22, 27],
    pod_3: [3, 8, 13, 18, 23, 28],
    pod_4: [4, 9, 14, 19, 24, 29],
    pod_5: [5, 10, 15, 20, 25, 30],
  };

  const state = {
    filters: {
      companySearch: '',
      postedHoursMax: '9',
      applicantsMax: '',
      visitStatus: 'all',
      insertedTimeBatch: 'all',
      jobIdsOrderInput: '',
    },
    sort: {
      mode: 'applicants-then-posted',
    },
    uniqueScrapedJobs: 0,
    notInterestedCompanies: [],
    insertedTimeBatches: [],
    jobs: [],
    pagination: {
      currentPage: 1,
    },
    descriptionExpandedByJobKey: {},
    podFleetState: null,
  };

  const elements = {
    total: document.getElementById('stat-total'),
    uniqueScraped: document.getElementById('stat-unique-scraped'),
    notVisited: document.getElementById('stat-not-visited'),
    insertedToday: document.getElementById('stat-today'),
    statusText: document.getElementById('status-text'),
    companySearch: document.getElementById('company-search'),
    postedHoursMax: document.getElementById('posted-hours-max'),
    applicantsMax: document.getElementById('applicants-max'),
    visitStatus: document.getElementById('visit-status'),
    sortMode: document.getElementById('sort-mode'),
    insertedTimeBatch: document.getElementById('inserted-time-batch'),
    jobIdsOrderInput: document.getElementById('job-ids-order-input'),
    notInterestedCompanyInput: document.getElementById(
      'not-interested-company-input',
    ),
    notInterestedCompanyAdd: document.getElementById(
      'not-interested-company-add',
    ),
    notInterestedCompanyList: document.getElementById(
      'not-interested-company-list',
    ),
    markAllVisited: document.getElementById('mark-all-visited'),
    downloadAllJobs: document.getElementById('download-all-jobs'),
    downloadNotVisitedJobs: document.getElementById(
      'download-not-visited-jobs',
    ),
    jobsPagePrev: document.getElementById('jobs-page-prev'),
    jobsPageNext: document.getElementById('jobs-page-next'),
    jobsPageStatus: document.getElementById('jobs-page-status'),
    openCurrentPageJobs: document.getElementById('open-current-page-jobs'),
    flushAll: document.getElementById('flush-all'),
    resetFilters: document.getElementById('reset-filters'),
    jobList: document.getElementById('job-list'),
    podLinkedInUrl: document.getElementById('pod-linked-in-url'),
    podKillAllPods: document.getElementById('pod-kill-all-pods'),
    podGrid: document.getElementById('pod-grid'),
    podStatusText: document.getElementById('pod-status-text'),
  };

  function getChromeLocalStorageArea() {
    if (
      typeof chrome !== 'undefined' &&
      chrome.storage &&
      chrome.storage.local &&
      typeof chrome.storage.local.set === 'function'
    ) {
      return chrome.storage.local;
    }

    return null;
  }

  async function setChromeLocal(values) {
    const storageArea = getChromeLocalStorageArea();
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

  async function getChromeLocal(keys) {
    const storageArea = getChromeLocalStorageArea();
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

  async function removeChromeLocal(keys) {
    const storageArea = getChromeLocalStorageArea();
    if (!storageArea || typeof storageArea.remove !== 'function') {
      return false;
    }

    const keyList = (Array.isArray(keys) ? keys : [keys]).filter(Boolean);
    if (keyList.length === 0) {
      return true;
    }

    return new Promise((resolve) => {
      storageArea.remove(keyList, () => {
        const hasError = Boolean(chrome.runtime && chrome.runtime.lastError);
        resolve(!hasError);
      });
    });
  }

  function setPodStatusText(message) {
    if (!elements.podStatusText) {
      return;
    }

    elements.podStatusText.textContent = String(message || '').trim() || '-';
  }

  function normalizePodPageStatus(value) {
    const normalized = String(value || '')
      .trim()
      .toUpperCase();
    if (normalized === 'FINISHED') {
      return 'FINISHED';
    }

    if (normalized === 'NO_RESULTS') {
      return 'NO_RESULTS';
    }

    return 'YET_TO_START';
  }

  function createDefaultPodFleetState(linkedInUrl) {
    const pods = {};

    Object.keys(podAssignments).forEach((podId) => {
      const assignedPages = podAssignments[podId];
      const pageStates = {};
      assignedPages.forEach((pageId) => {
        pageStates[String(pageId)] = 'YET_TO_START';
      });

      pods[podId] = {
        assignedPages: assignedPages.slice(),
        pageStates,
        currentRunIdsByPage: {},
      };
    });

    return {
      linkedInUrl: String(linkedInUrl || '').trim(),
      pods,
      lastUpdatedAt: Date.now(),
    };
  }

  function normalizePodFleetState(rawState) {
    const safeRaw = rawState && typeof rawState === 'object' ? rawState : {};
    const fallback = createDefaultPodFleetState(safeRaw.linkedInUrl);
    const safePods =
      safeRaw.pods && typeof safeRaw.pods === 'object' ? safeRaw.pods : {};
    const nextPods = {};

    Object.keys(podAssignments).forEach((podId) => {
      const sourcePod =
        safePods[podId] && typeof safePods[podId] === 'object'
          ? safePods[podId]
          : {};
      const assignedPages = podAssignments[podId].slice();
      const sourceStates =
        sourcePod.pageStates && typeof sourcePod.pageStates === 'object'
          ? sourcePod.pageStates
          : {};
      const pageStates = {};
      assignedPages.forEach((pageId) => {
        pageStates[String(pageId)] = normalizePodPageStatus(
          sourceStates[String(pageId)],
        );
      });

      const sourceRunIds =
        sourcePod.currentRunIdsByPage &&
        typeof sourcePod.currentRunIdsByPage === 'object'
          ? sourcePod.currentRunIdsByPage
          : {};
      const currentRunIdsByPage = {};
      assignedPages.forEach((pageId) => {
        const runId = String(sourceRunIds[String(pageId)] || '').trim();
        if (runId) {
          currentRunIdsByPage[String(pageId)] = runId;
        }
      });

      nextPods[podId] = {
        assignedPages,
        pageStates,
        currentRunIdsByPage,
      };
    });

    return {
      linkedInUrl: String(
        safeRaw.linkedInUrl || fallback.linkedInUrl || '',
      ).trim(),
      pods: nextPods,
      lastUpdatedAt: Number.isFinite(Number(safeRaw.lastUpdatedAt))
        ? Number(safeRaw.lastUpdatedAt)
        : Date.now(),
    };
  }

  function getStartOffsetForPage(pageId) {
    const safePage = Math.max(1, Number(pageId) || 1);
    return (safePage - 1) * podPageSize;
  }

  function createRunId(podId, pageId) {
    const safePodId = String(podId || 'pod').trim();
    const safePage = Number.isFinite(Number(pageId)) ? Number(pageId) : 0;
    return `${safePodId}-${safePage}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  }

  function withDefaultStartParam(baseUrl) {
    const url = new URL(baseUrl);
    if (!url.searchParams.has('start')) {
      url.searchParams.set('start', '0');
    }

    return url.toString();
  }

  function buildPodPageUrl(baseUrl, podId, pageId, runId) {
    const url = new URL(baseUrl);
    url.searchParams.set('scrapePodId', String(podId));
    url.searchParams.set('podPageId', String(pageId));
    url.searchParams.set('podRunId', String(runId));
    url.searchParams.set('start', String(getStartOffsetForPage(pageId)));
    return url.toString();
  }

  async function openChromeTab(url) {
    if (
      typeof chrome === 'undefined' ||
      !chrome.tabs ||
      typeof chrome.tabs.create !== 'function'
    ) {
      return false;
    }

    return new Promise((resolve) => {
      chrome.tabs.create({ url }, () => {
        const hasError = Boolean(chrome.runtime && chrome.runtime.lastError);
        resolve(!hasError);
      });
    });
  }

  async function getOpenPodTabs() {
    if (
      typeof chrome === 'undefined' ||
      !chrome.tabs ||
      typeof chrome.tabs.query !== 'function'
    ) {
      return [];
    }

    const tabs = await new Promise((resolve) => {
      chrome.tabs.query({}, (result) => {
        if (chrome.runtime && chrome.runtime.lastError) {
          resolve([]);
          return;
        }

        resolve(Array.isArray(result) ? result : []);
      });
    });

    return tabs
      .map((tab) => {
        const url = String(tab && tab.url ? tab.url : '').trim();
        if (!url) {
          return null;
        }

        try {
          const parsed = new URL(url);
          const podId = String(
            parsed.searchParams.get('scrapePodId') || '',
          ).trim();
          const pageId = Number.parseInt(
            parsed.searchParams.get('podPageId'),
            10,
          );
          const runId = String(
            parsed.searchParams.get('podRunId') || '',
          ).trim();
          if (!podId || !Number.isFinite(pageId) || !runId) {
            return null;
          }

          return {
            tabId: typeof tab.id === 'number' ? tab.id : null,
            podId,
            pageId,
            runId,
          };
        } catch {
          return null;
        }
      })
      .filter(Boolean);
  }

  async function closeChromeTabsByPodFilter(filterFn) {
    if (
      typeof chrome === 'undefined' ||
      !chrome.tabs ||
      typeof chrome.tabs.query !== 'function' ||
      typeof chrome.tabs.remove !== 'function'
    ) {
      return false;
    }

    const tabs = await new Promise((resolve) => {
      chrome.tabs.query({}, (result) => {
        if (chrome.runtime && chrome.runtime.lastError) {
          resolve([]);
          return;
        }

        resolve(Array.isArray(result) ? result : []);
      });
    });

    const tabIds = tabs
      .filter((tab) => {
        const url = String(tab && tab.url ? tab.url : '').trim();
        if (!url) {
          return false;
        }

        try {
          const parsed = new URL(url);
          const podId = String(
            parsed.searchParams.get('scrapePodId') || '',
          ).trim();
          const pageId = Number.parseInt(
            parsed.searchParams.get('podPageId'),
            10,
          );
          const runId = String(
            parsed.searchParams.get('podRunId') || '',
          ).trim();
          if (!podId || !Number.isFinite(pageId) || !runId) {
            return false;
          }

          return Boolean(filterFn({ podId, pageId, runId }));
        } catch {
          return false;
        }
      })
      .map((tab) => tab.id)
      .filter((tabId) => typeof tabId === 'number');

    if (tabIds.length === 0) {
      return true;
    }

    return new Promise((resolve) => {
      chrome.tabs.remove(tabIds, () => {
        const hasError = Boolean(chrome.runtime && chrome.runtime.lastError);
        resolve(!hasError);
      });
    });
  }

  function renderPodFleetState(rawPodFleetState, openTabs) {
    const podFleetState = normalizePodFleetState(rawPodFleetState);
    state.podFleetState = podFleetState;
    const activeByPod = new Map();
    (Array.isArray(openTabs) ? openTabs : []).forEach((tabInfo) => {
      const podKey = String(tabInfo.podId || '').trim();
      if (!podKey) {
        return;
      }

      if (!activeByPod.has(podKey)) {
        activeByPod.set(podKey, new Set());
      }
      activeByPod.get(podKey).add(String(tabInfo.pageId));
    });

    Object.keys(podAssignments).forEach((podId, index) => {
      const podIndex = index + 1;
      const card = document.getElementById(`pod-card-${podIndex}`);
      const range = document.getElementById(`pod-range-${podIndex}`);
      const status = document.getElementById(`pod-status-${podIndex}`);
      const pagesWrap = document.getElementById(`pod-pages-${podIndex}`);
      const pod = podFleetState.pods[podId];

      if (!card || !range || !status || !pagesWrap || !pod) {
        return;
      }

      range.textContent = `Pages: ${pod.assignedPages.join(', ')}`;
      const activePages = activeByPod.has(podId)
        ? Array.from(activeByPod.get(podId)).join(', ')
        : '';
      status.textContent = activePages
        ? `Status: RUNNING pages ${activePages}`
        : 'Status: IDLE';

      pagesWrap.innerHTML = '';
      pod.assignedPages.forEach((pageId) => {
        const row = document.createElement('div');
        row.className = 'pod-page-row';

        const dot = document.createElement('span');
        dot.className = 'pod-page-dot';
        dot.textContent = String(pageId);
        dot.setAttribute(
          'data-page-status',
          normalizePodPageStatus(pod.pageStates[String(pageId)]),
        );

        const startButton = document.createElement('button');
        startButton.type = 'button';
        startButton.className = 'pod-page-action';
        startButton.textContent = 'Start';
        startButton.setAttribute('data-pod-page-start', podId);
        startButton.setAttribute('data-page-id', String(pageId));

        const resetButton = document.createElement('button');
        resetButton.type = 'button';
        resetButton.className = 'pod-page-action';
        resetButton.textContent = 'Reset';
        resetButton.setAttribute('data-pod-page-reset', podId);
        resetButton.setAttribute('data-page-id', String(pageId));

        row.appendChild(dot);
        row.appendChild(startButton);
        row.appendChild(resetButton);
        pagesWrap.appendChild(row);
      });
    });
  }

  function normalizeCompanyName(value) {
    return String(value || '')
      .trim()
      .toLowerCase();
  }

  function isCompanyNotInterested(companyName) {
    const target = normalizeCompanyName(companyName);
    if (!target) {
      return false;
    }

    return state.notInterestedCompanies.some(
      (name) => normalizeCompanyName(name) === target,
    );
  }

  function formatDate(value) {
    if (!value) {
      return '-';
    }

    const date = new Date(value);
    if (Number.isNaN(date.getTime())) {
      return '-';
    }

    return date.toLocaleString();
  }

  function isInsertedToday(value) {
    if (!value) {
      return false;
    }

    const date = new Date(value);
    if (Number.isNaN(date.getTime())) {
      return false;
    }

    const now = new Date();
    return date.toDateString() === now.toDateString();
  }

  function getInsertedTimeBatchLabel(value) {
    const referenceDate = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(referenceDate.getTime())) {
      return '';
    }

    const hours = referenceDate.getHours();
    const period = hours >= 12 ? 'pm' : 'am';
    const normalizedHour = hours % 12 || 12;
    return `${normalizedHour}${period}`;
  }

  function normalizeInsertedTimeBatches(batches) {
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

  function deriveInsertedTimeBatches(jobs) {
    const batchMap = new Map();

    (Array.isArray(jobs) ? jobs : []).forEach((job) => {
      if (!job || !job.timestampInserted) {
        return;
      }

      const batchLabel = getInsertedTimeBatchLabel(job.timestampInserted);
      if (!batchLabel) {
        return;
      }

      const existingBatch = batchMap.get(batchLabel) || {
        timeInserted: batchLabel,
        jobIds: [],
      };
      const jobId = String(job.jobId || job.url || '').trim();
      if (jobId) {
        existingBatch.jobIds.push(jobId);
      }
      batchMap.set(batchLabel, existingBatch);
    });

    return Array.from(batchMap.values()).map((batch) => ({
      timeInserted: batch.timeInserted,
      jobIds: Array.from(new Set(batch.jobIds)),
    }));
  }

  function extractPostedHours(postedTimeText) {
    const normalized = String(postedTimeText || '').toLowerCase();
    if (!normalized) {
      return null;
    }

    if (normalized.includes('just now') || normalized.includes('min')) {
      return 0;
    }

    const match = normalized.match(/(\d+)\s*(hour|hr)s?/);
    if (!match) {
      return null;
    }

    const value = Number.parseInt(match[1], 10);
    return Number.isNaN(value) ? null : value;
  }

  function extractApplicantsCount(job) {
    const directValue = Number(job.applicantsCount);
    if (Number.isFinite(directValue)) {
      return directValue;
    }

    const text = String(job.applicantsCountText || '')
      .trim()
      .toLowerCase();
    if (!text) {
      return null;
    }

    const match = text.match(/(\d[\d,]*)/);
    if (!match) {
      return null;
    }

    const parsed = Number.parseInt(match[1].replace(/,/g, ''), 10);
    return Number.isNaN(parsed) ? null : parsed;
  }

  function compareNullableNumberAsc(a, b) {
    const aIsValid = Number.isFinite(a);
    const bIsValid = Number.isFinite(b);

    if (aIsValid && bIsValid) {
      return a - b;
    }

    if (aIsValid && !bIsValid) {
      return -1;
    }

    if (!aIsValid && bIsValid) {
      return 1;
    }

    return 0;
  }

  function getTotalPages(totalItems) {
    return Math.max(1, Math.ceil(Number(totalItems || 0) / pageSize));
  }

  function clampCurrentPage(totalItems) {
    const totalPages = getTotalPages(totalItems);

    if (state.pagination.currentPage > totalPages) {
      state.pagination.currentPage = totalPages;
    }

    if (state.pagination.currentPage < 1) {
      state.pagination.currentPage = 1;
    }

    return totalPages;
  }

  function getCurrentPageSlice(items) {
    const totalPages = clampCurrentPage(items.length);
    const startIndex = (state.pagination.currentPage - 1) * pageSize;
    const endIndex = startIndex + pageSize;

    return {
      pageItems: items.slice(startIndex, endIndex),
      totalPages,
      startIndex,
      endIndex: Math.min(endIndex, items.length),
    };
  }

  function parseJobIdsInput(value) {
    return String(value || '')
      .split(',')
      .map((part) => part.trim())
      .filter(Boolean);
  }

  function getJobsByIdsInSameOrder(jobs, orderedJobIds) {
    if (!Array.isArray(orderedJobIds) || orderedJobIds.length === 0) {
      return [];
    }

    const jobMap = new Map();
    (Array.isArray(jobs) ? jobs : []).forEach((job) => {
      const jobId = String(job && job.jobId ? job.jobId : '').trim();
      if (!jobId || jobMap.has(jobId)) {
        return;
      }

      jobMap.set(jobId, job);
    });

    const selected = [];
    orderedJobIds.forEach((jobId) => {
      const matched = jobMap.get(jobId);
      if (matched) {
        selected.push(matched);
      }
    });

    return selected;
  }

  function buildDisplayJobs() {
    const selectedJobIds = parseJobIdsInput(state.filters.jobIdsOrderInput);
    if (selectedJobIds.length > 0) {
      return getJobsByIdsInSameOrder(state.jobs, selectedJobIds);
    }

    const filteredJobs = applyFilters(state.jobs);
    return applySorting(filteredJobs);
  }

  function getJobKey(job) {
    const jobId = String(job && job.jobId ? job.jobId : '').trim();
    if (jobId) {
      return `id:${jobId}`;
    }

    const url = String(job && job.url ? job.url : '').trim();
    if (url) {
      return `url:${url}`;
    }

    return '';
  }

  function getCurrentPageJobs() {
    const orderedJobs = buildDisplayJobs();
    const { pageItems } = getCurrentPageSlice(orderedJobs);
    return pageItems;
  }

  function stripHtml(value) {
    if (typeof value !== 'string') return value;
    return value
      .replace(/<[^>]*>/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function normalizeJobForExport(job) {
    if (!job || typeof job !== 'object') return job;
    const result = {};
    for (const key of Object.keys(job)) {
      result[key] = stripHtml(job[key]);
    }
    return result;
  }

  function downloadJobsAsJson(fileNamePrefix, jobs) {
    const safeJobs = (Array.isArray(jobs) ? jobs : []).map(
      normalizeJobForExport,
    );
    const payload = JSON.stringify(safeJobs, null, 2);
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');

    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${fileNamePrefix}-${timestamp}.json`;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);

    URL.revokeObjectURL(url);
  }

  function applyFilters(jobs) {
    const search = state.filters.companySearch.toLowerCase().trim();
    const maxHours = Number(state.filters.postedHoursMax);
    const hasMaxHours = Number.isFinite(maxHours);
    const applicantsMax = Number(state.filters.applicantsMax);
    const hasApplicantsMax =
      Number.isFinite(applicantsMax) && applicantsMax > 0;
    const selectedBatch = String(state.filters.insertedTimeBatch || 'all')
      .trim()
      .toLowerCase();

    return jobs.filter((job) => {
      const companyName = String(job.companyName || '');
      const matchesCompany =
        !search || companyName.toLowerCase().includes(search);
      if (!matchesCompany) {
        return false;
      }

      if (state.filters.visitStatus === 'visited' && !job.isVisited) {
        return false;
      }

      if (state.filters.visitStatus === 'not-visited' && job.isVisited) {
        return false;
      }

      if (selectedBatch !== 'all') {
        const jobBatchLabel = getInsertedTimeBatchLabel(job.timestampInserted);
        if (jobBatchLabel !== selectedBatch) {
          return false;
        }
      }

      if (hasMaxHours) {
        const postedHours = extractPostedHours(job.postedTimeText);
        if (postedHours === null) {
          return false;
        }

        if (postedHours > maxHours) {
          return false;
        }
      }

      if (hasApplicantsMax) {
        const applicantsCount = extractApplicantsCount(job);
        if (!Number.isFinite(applicantsCount)) {
          // Treat "-" as high/unknown volume: allow only for broad caps (100+).
          return applicantsMax >= 100;
        }

        if (applicantsCount > applicantsMax) {
          return false;
        }
      }

      return true;
    });
  }

  function applySorting(jobs) {
    const withIndex = jobs.map((job, index) => ({ job, index }));

    withIndex.sort((left, right) => {
      const leftJob = left.job;
      const rightJob = right.job;

      const sortSteps = [];
      if (state.sort.mode === 'not-visited') {
        sortSteps.push('notVisited');
      }
      if (state.sort.mode === 'applicants') {
        sortSteps.push('applicants');
      }
      if (state.sort.mode === 'posted-hours') {
        sortSteps.push('postedHours');
      }
      if (state.sort.mode === 'applicants-then-posted') {
        sortSteps.push('applicants', 'postedHours');
      }
      if (state.sort.mode === 'posted-then-applicants') {
        sortSteps.push('postedHours', 'applicants');
      }

      for (const step of sortSteps) {
        if (step === 'notVisited') {
          if (leftJob.isVisited !== rightJob.isVisited) {
            return leftJob.isVisited ? 1 : -1;
          }
        }

        if (step === 'applicants') {
          const leftApplicants = extractApplicantsCount(leftJob);
          const rightApplicants = extractApplicantsCount(rightJob);
          const applicantsDiff = compareNullableNumberAsc(
            leftApplicants,
            rightApplicants,
          );
          if (applicantsDiff !== 0) {
            return applicantsDiff;
          }
        }

        if (step === 'postedHours') {
          const leftPostedHours = extractPostedHours(leftJob.postedTimeText);
          const rightPostedHours = extractPostedHours(rightJob.postedTimeText);
          const postedHoursDiff = compareNullableNumberAsc(
            leftPostedHours,
            rightPostedHours,
          );
          if (postedHoursDiff !== 0) {
            return postedHoursDiff;
          }
        }
      }

      return left.index - right.index;
    });

    return withIndex.map((entry) => entry.job);
  }

  function updateStats(jobs) {
    const totalJobs = jobs.length;
    const notVisitedJobs = jobs.filter((job) => !job.isVisited).length;
    const insertedTodayJobs = jobs.filter((job) =>
      isInsertedToday(job.timestampInserted),
    ).length;

    elements.total.textContent = String(totalJobs);
    elements.uniqueScraped.textContent = String(state.uniqueScrapedJobs || 0);
    elements.notVisited.textContent = String(notVisitedJobs);
    elements.insertedToday.textContent = String(insertedTodayJobs);
  }

  function renderPagination(totalItems) {
    const totalPages = clampCurrentPage(totalItems);
    const currentPage = state.pagination.currentPage;
    const hasItems = totalItems > 0;
    const startItem = hasItems ? (currentPage - 1) * pageSize + 1 : 0;
    const endItem = hasItems ? Math.min(currentPage * pageSize, totalItems) : 0;

    if (elements.jobsPageStatus) {
      elements.jobsPageStatus.textContent = hasItems
        ? `Page ${currentPage} of ${totalPages} | Showing ${startItem}-${endItem} of ${totalItems}`
        : 'No jobs to show';
    }

    if (elements.jobsPagePrev) {
      elements.jobsPagePrev.disabled = !hasItems || currentPage <= 1;
    }

    if (elements.jobsPageNext) {
      elements.jobsPageNext.disabled = !hasItems || currentPage >= totalPages;
    }
  }

  function createMetaRow(label, value) {
    const wrapper = document.createElement('div');
    wrapper.textContent = `${label}: ${value}`;
    return wrapper;
  }

  function renderJobs() {
    const sortedJobs = buildDisplayJobs();
    updateStats(state.jobs);
    renderNotInterestedCompanies();
    const { pageItems } = getCurrentPageSlice(sortedJobs);
    renderPagination(sortedJobs.length);

    elements.jobList.innerHTML = '';

    if (pageItems.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'empty';
      empty.textContent =
        sortedJobs.length === 0
          ? 'No jobs match the current filters.'
          : 'No jobs on this page.';
      elements.jobList.appendChild(empty);
      return;
    }

    pageItems.forEach((job) => {
      const card = document.createElement('article');
      card.className = `job-card${job.isVisited ? ' visited' : ''}`;

      const top = document.createElement('div');
      top.className = 'job-top';

      const headingWrap = document.createElement('div');
      const title = document.createElement('h3');
      title.className = 'job-title';
      title.textContent = job.roleName || job.companyName || 'Saved job';

      const company = document.createElement('p');
      company.className = 'job-company';
      company.textContent = job.companyName || '-';

      headingWrap.appendChild(company);
      headingWrap.appendChild(title);
      top.appendChild(headingWrap);

      const pillRow = document.createElement('div');
      pillRow.className = 'pill-row';

      const visitedPill = document.createElement('span');
      visitedPill.className = `pill ${job.isVisited ? 'visited' : 'not-visited'}`;
      visitedPill.textContent = job.isVisited ? 'Visited' : 'Not visited';
      pillRow.appendChild(visitedPill);

      if (job.isReposted) {
        const repostedPill = document.createElement('span');
        repostedPill.className = 'pill';
        repostedPill.textContent = 'Reposted';
        pillRow.appendChild(repostedPill);
      }

      const meta = document.createElement('div');
      meta.className = 'job-meta';
      meta.appendChild(createMetaRow('Posted', job.postedTimeText || '-'));
      meta.appendChild(
        createMetaRow('Inserted', formatDate(job.timestampInserted)),
      );
      meta.appendChild(
        createMetaRow('Applicants', job.applicantsCountText || '-'),
      );
      meta.appendChild(createMetaRow('Job ID', job.jobId || '-'));

      const descriptionHtml = String(job.aboutJobHtml || '').trim();
      let descriptionContainer = null;
      if (descriptionHtml) {
        const jobKey = getJobKey(job);
        const isExpanded =
          Boolean(jobKey) && Boolean(state.descriptionExpandedByJobKey[jobKey]);

        const descriptionToggle = document.createElement('button');
        descriptionToggle.className = 'job-description-toggle';
        descriptionToggle.type = 'button';
        descriptionToggle.textContent = isExpanded
          ? '▼ About Role'
          : '▶ About Role';

        descriptionContainer = document.createElement('div');
        descriptionContainer.className = 'job-description-content';
        descriptionContainer.hidden = !isExpanded;
        descriptionContainer.innerHTML = descriptionHtml;

        descriptionToggle.addEventListener('click', () => {
          const nextHidden = !descriptionContainer.hidden;
          descriptionContainer.hidden = nextHidden;
          if (jobKey) {
            state.descriptionExpandedByJobKey[jobKey] = !nextHidden;
          }
          descriptionToggle.textContent = nextHidden
            ? '▶ About Role'
            : '▼ About Role';
        });

        card.appendChild(descriptionToggle);
      }

      const actions = document.createElement('div');
      actions.className = 'job-actions';

      const companyName = String(job.companyName || '').trim();
      const companyBlocked = isCompanyNotInterested(companyName);

      if (companyBlocked) {
        const blockedPill = document.createElement('span');
        blockedPill.className = 'pill';
        blockedPill.textContent = 'Not interested company';
        pillRow.appendChild(blockedPill);
      }

      const openButton = document.createElement('button');
      openButton.className = 'primary';
      openButton.type = 'button';
      openButton.textContent = job.isVisited ? 'Open Again' : 'Open Job';
      openButton.addEventListener('click', async () => {
        await storageModule.markJobVisited(job.url);
        window.open(job.url, '_blank', 'noopener');
        await loadJobs('Job opened and marked visited.');
      });
      actions.appendChild(openButton);

      const openLinkedInPageButton = document.createElement('button');
      openLinkedInPageButton.className = 'secondary';
      openLinkedInPageButton.type = 'button';
      openLinkedInPageButton.textContent = 'Open LinkedIn Page';
      openLinkedInPageButton.disabled = !job.linkedinPageUrl;
      openLinkedInPageButton.addEventListener('click', async () => {
        if (!job.linkedinPageUrl) {
          return;
        }

        await storageModule.markJobVisited(job.url);
        window.open(job.linkedinPageUrl, '_blank', 'noopener');
        await loadJobs('LinkedIn page opened.');
      });
      actions.appendChild(openLinkedInPageButton);

      const deleteButton = document.createElement('button');
      deleteButton.className = 'danger';
      deleteButton.type = 'button';
      deleteButton.textContent = 'Delete';
      deleteButton.addEventListener('click', async () => {
        await storageModule.deleteJobByUrl(job.url);
        await loadJobs('Job deleted.');
      });
      actions.appendChild(deleteButton);

      const toggleNotInterestedButton = document.createElement('button');
      toggleNotInterestedButton.className = 'secondary';
      toggleNotInterestedButton.type = 'button';
      toggleNotInterestedButton.textContent = companyBlocked
        ? 'Remove Not Interested'
        : 'Add Not Interested';
      toggleNotInterestedButton.disabled = !companyName;
      toggleNotInterestedButton.addEventListener('click', async () => {
        await toggleNotInterestedCompany(companyName);
      });
      actions.appendChild(toggleNotInterestedButton);

      card.appendChild(top);
      card.appendChild(pillRow);
      card.appendChild(meta);
      if (descriptionContainer) {
        card.appendChild(descriptionContainer);
      }
      card.appendChild(actions);
      elements.jobList.appendChild(card);
    });
  }

  function renderNotInterestedCompanies() {
    const list = elements.notInterestedCompanyList;
    if (!list) {
      return;
    }

    list.innerHTML = '';

    state.notInterestedCompanies.forEach((companyName) => {
      const item = document.createElement('li');
      item.className = 'company-item';

      const name = document.createElement('span');
      name.textContent = companyName;

      const removeButton = document.createElement('button');
      removeButton.type = 'button';
      removeButton.className = 'danger';
      removeButton.textContent = 'Remove';
      removeButton.setAttribute('data-remove-company', companyName);

      item.appendChild(name);
      item.appendChild(removeButton);
      list.appendChild(item);
    });
  }

  function renderInsertedTimeBatchOptions() {
    const select = elements.insertedTimeBatch;
    if (!select) {
      return;
    }

    const currentValue = state.filters.insertedTimeBatch || 'all';
    const batches = state.insertedTimeBatches;

    select.innerHTML = '';

    const allOption = document.createElement('option');
    allOption.value = 'all';
    allOption.textContent = 'All Batches';
    select.appendChild(allOption);

    batches.forEach((batch) => {
      const option = document.createElement('option');
      option.value = batch.timeInserted;
      option.textContent = batch.jobIds.length
        ? `${batch.timeInserted} (${batch.jobIds.length})`
        : batch.timeInserted;
      select.appendChild(option);
    });

    const availableValues = new Set([
      'all',
      ...batches.map((batch) => batch.timeInserted),
    ]);
    select.value = availableValues.has(currentValue) ? currentValue : 'all';
    state.filters.insertedTimeBatch = select.value;
  }

  async function addNotInterestedCompanyFromInput() {
    const value = String(elements.notInterestedCompanyInput.value || '').trim();
    if (!value) {
      return;
    }

    await storageModule.addNotInterestedCompany(value);
    elements.notInterestedCompanyInput.value = '';
    await loadJobs('Not interested company added.');
  }

  async function removeNotInterestedCompany(companyName) {
    const value = String(companyName || '').trim();
    if (!value) {
      return;
    }

    await storageModule.removeNotInterestedCompany(value);
    await loadJobs('Not interested company removed.');
  }

  async function toggleNotInterestedCompany(companyName) {
    const value = String(companyName || '').trim();
    if (!value) {
      return;
    }

    if (isCompanyNotInterested(value)) {
      await removeNotInterestedCompany(value);
      return;
    }

    await storageModule.addNotInterestedCompany(value);
    await loadJobs();
  }

  function syncFiltersFromInputs() {
    state.filters.companySearch = elements.companySearch.value;
    state.filters.postedHoursMax = elements.postedHoursMax.value;
    state.filters.applicantsMax = elements.applicantsMax.value;
    state.filters.visitStatus = elements.visitStatus.value;
    state.filters.insertedTimeBatch = elements.insertedTimeBatch.value;
    state.filters.jobIdsOrderInput = elements.jobIdsOrderInput.value;
    state.pagination.currentPage = 1;
  }

  function syncSortFromInputs() {
    state.sort.mode = elements.sortMode.value;
    state.pagination.currentPage = 1;
  }

  function applyFilterStateToInputs() {
    elements.companySearch.value = state.filters.companySearch;
    elements.postedHoursMax.value = state.filters.postedHoursMax;
    elements.applicantsMax.value = state.filters.applicantsMax;
    elements.visitStatus.value = state.filters.visitStatus;
    elements.insertedTimeBatch.value = state.filters.insertedTimeBatch;
    elements.jobIdsOrderInput.value = state.filters.jobIdsOrderInput;
  }

  function applySortStateToInputs() {
    elements.sortMode.value = state.sort.mode;
  }

  async function loadPodFleetState() {
    const localState = await getChromeLocal([podFleetStorageKey]);
    return normalizePodFleetState(localState[podFleetStorageKey]);
  }

  async function savePodFleetState(podFleetState) {
    const nextState = normalizePodFleetState(podFleetState);
    nextState.lastUpdatedAt = Date.now();
    const setOk = await setChromeLocal({ [podFleetStorageKey]: nextState });
    if (!setOk) {
      return null;
    }

    state.podFleetState = nextState;
    return nextState;
  }

  function resolveLinkedInUrlOrNull(podFleetState) {
    const rawInputUrl = String(elements.podLinkedInUrl.value || '').trim();
    const fallbackUrl = String(
      (podFleetState && podFleetState.linkedInUrl) || '',
    ).trim();
    const candidate = rawInputUrl || fallbackUrl;
    if (!candidate) {
      return null;
    }

    try {
      const normalized = withDefaultStartParam(candidate);
      new URL(normalized);
      return normalized;
    } catch {
      return null;
    }
  }

  async function launchPodPage(podId, pageId) {
    const parsedPage = Number.parseInt(pageId, 10);
    if (!Number.isFinite(parsedPage)) {
      return false;
    }

    const podFleetState = await loadPodFleetState();
    const linkedInUrl = resolveLinkedInUrlOrNull(podFleetState);
    if (!linkedInUrl) {
      setPodStatusText('Enter a valid LinkedIn URL before starting pages.');
      return false;
    }

    const pod = podFleetState.pods[podId];
    if (!pod || !pod.assignedPages.includes(parsedPage)) {
      setPodStatusText(`${podId} page ${parsedPage} is not assigned.`);
      return false;
    }

    const openTabs = await getOpenPodTabs();
    const existing = openTabs.find(
      (tab) => tab.podId === podId && Number(tab.pageId) === parsedPage,
    );
    if (existing) {
      setPodStatusText(`${podId} page ${parsedPage} is already running.`);
      return false;
    }

    const runId = createRunId(podId, parsedPage);
    const launchUrl = buildPodPageUrl(linkedInUrl, podId, parsedPage, runId);
    const opened = await openChromeTab(launchUrl);
    if (!opened) {
      setPodStatusText(`Could not open ${podId} page ${parsedPage}.`);
      return false;
    }

    podFleetState.linkedInUrl = linkedInUrl;
    if (
      !pod.currentRunIdsByPage ||
      typeof pod.currentRunIdsByPage !== 'object'
    ) {
      pod.currentRunIdsByPage = {};
    }
    pod.currentRunIdsByPage[String(parsedPage)] = runId;

    const saved = await savePodFleetState(podFleetState);
    if (saved) {
      renderPodFleetState(saved, openTabs);
    }
    setPodStatusText(`${podId} page ${parsedPage} started.`);
    return true;
  }

  async function startAllPagesForPod(podId) {
    const podFleetState = await loadPodFleetState();
    const pod = podFleetState.pods[podId];
    if (!pod) {
      setPodStatusText(`Could not find ${podId}.`);
      return;
    }

    let startedCount = 0;
    for (const pageId of pod.assignedPages) {
      const pageStatus = normalizePodPageStatus(pod.pageStates[String(pageId)]);
      if (pageStatus === 'FINISHED' || pageStatus === 'NO_RESULTS') {
        continue;
      }

      const started = await launchPodPage(podId, pageId);
      if (started) {
        startedCount += 1;
      }
    }

    if (startedCount === 0) {
      setPodStatusText(`${podId}: no pending pages to start.`);
      return;
    }

    setPodStatusText(`${podId}: started ${startedCount} page tabs.`);
  }

  async function resetPodPage(podId, pageId) {
    const parsedPage = Number.parseInt(pageId, 10);
    if (!Number.isFinite(parsedPage)) {
      return;
    }

    const podFleetState = await loadPodFleetState();
    const pod = podFleetState.pods[podId];
    if (!pod || !pod.assignedPages.includes(parsedPage)) {
      setPodStatusText(`${podId} page ${parsedPage} is not assigned.`);
      return;
    }

    pod.pageStates[String(parsedPage)] = 'YET_TO_START';
    if (
      pod.currentRunIdsByPage &&
      pod.currentRunIdsByPage[String(parsedPage)]
    ) {
      delete pod.currentRunIdsByPage[String(parsedPage)];
    }

    await savePodFleetState(podFleetState);
    await refreshPodFleetState();
    setPodStatusText(`${podId} page ${parsedPage} reset to not scraped.`);
  }

  async function killAllPodTabs() {
    const podFleetState = await loadPodFleetState();
    await closeChromeTabsByPodFilter(() => true);

    Object.keys(podAssignments).forEach((podId) => {
      podFleetState.pods[podId].currentRunIdsByPage = {};
    });

    await savePodFleetState(podFleetState);
    await refreshPodFleetState();
    setPodStatusText('Killed all running pod tabs.');
  }

  async function applyPodRunResults(podFleetState) {
    const localState = await getChromeLocal(null);
    const resultKeys = Object.keys(localState).filter((key) =>
      key.startsWith(podResultPrefix),
    );
    if (resultKeys.length === 0) {
      return false;
    }

    let changed = false;
    resultKeys.forEach((key) => {
      const result = localState[key];
      if (!result || typeof result !== 'object') {
        return;
      }

      const podId = String(result.podId || '').trim();
      const pageId = Number.parseInt(result.pageId, 10);
      const runId = String(result.runId || '').trim();
      const outcome = String(result.result || '')
        .trim()
        .toUpperCase();
      const pod = podFleetState.pods[podId];
      if (
        !pod ||
        !Number.isFinite(pageId) ||
        !pod.assignedPages.includes(pageId)
      ) {
        return;
      }

      if (
        !pod.currentRunIdsByPage ||
        typeof pod.currentRunIdsByPage !== 'object'
      ) {
        pod.currentRunIdsByPage = {};
      }
      const currentRunId = String(
        pod.currentRunIdsByPage[String(pageId)] || '',
      ).trim();
      if (currentRunId && runId && currentRunId !== runId) {
        return;
      }

      if (outcome === 'FINISHED') {
        pod.pageStates[String(pageId)] = 'FINISHED';
      } else if (outcome === 'NO_RESULTS') {
        pod.pageStates[String(pageId)] = 'NO_RESULTS';
      } else {
        pod.pageStates[String(pageId)] = 'YET_TO_START';
      }

      if (pod.currentRunIdsByPage[String(pageId)]) {
        delete pod.currentRunIdsByPage[String(pageId)];
      }
      changed = true;
    });

    if (resultKeys.length > 0) {
      await removeChromeLocal(resultKeys);
    }

    return changed;
  }

  async function refreshPodFleetState() {
    const podFleetState = await loadPodFleetState();
    const changedFromResults = await applyPodRunResults(podFleetState);
    if (changedFromResults) {
      await savePodFleetState(podFleetState);
    }

    const openTabs = await getOpenPodTabs();
    renderPodFleetState(podFleetState, openTabs);
  }

  async function loadJobs(statusMessage) {
    const [jobs, uiState] = await Promise.all([
      storageModule.getJobs(),
      storageModule.getUiState(),
    ]);
    state.jobs = jobs;
    state.uniqueScrapedJobs = Number(
      uiState.totalDetailPagesClicked || uiState.totalUniqueScrapedJobs || 0,
    );
    state.notInterestedCompanies = Array.isArray(uiState.notInterestedCompanies)
      ? uiState.notInterestedCompanies
      : [];
    state.insertedTimeBatches = normalizeInsertedTimeBatches(
      uiState.insertedTimeBatches,
    );

    if (state.insertedTimeBatches.length === 0) {
      state.insertedTimeBatches = deriveInsertedTimeBatches(state.jobs);
    }

    if (elements.podGrid) {
      await refreshPodFleetState();
    }

    renderInsertedTimeBatchOptions();
    renderJobs();

    if (statusMessage) {
      elements.statusText.textContent = statusMessage;
      return;
    }

    elements.statusText.textContent = `Auto-refresh every ${Math.round(refreshIntervalMs / 1000)} seconds. Last refresh ${new Date().toLocaleTimeString()}.`;
  }

  function bindFilterEvents() {
    [
      elements.companySearch,
      elements.postedHoursMax,
      elements.applicantsMax,
    ].forEach((input) => {
      input.addEventListener('input', () => {
        syncFiltersFromInputs();
        renderJobs();
      });
    });

    elements.visitStatus.addEventListener('change', () => {
      syncFiltersFromInputs();
      renderJobs();
    });

    elements.insertedTimeBatch.addEventListener('change', () => {
      syncFiltersFromInputs();
      renderJobs();
    });

    elements.jobIdsOrderInput.addEventListener('input', () => {
      syncFiltersFromInputs();
      renderJobs();
    });

    elements.sortMode.addEventListener('change', () => {
      syncSortFromInputs();
      renderJobs();
    });

    elements.jobsPagePrev.addEventListener('click', () => {
      state.pagination.currentPage = Math.max(
        1,
        state.pagination.currentPage - 1,
      );
      renderJobs();
    });

    elements.jobsPageNext.addEventListener('click', () => {
      const totalPages = getTotalPages(
        applySorting(applyFilters(state.jobs)).length,
      );
      state.pagination.currentPage = Math.min(
        totalPages,
        state.pagination.currentPage + 1,
      );
      renderJobs();
    });

    elements.markAllVisited.addEventListener('click', async () => {
      await storageModule.markAllJobsVisited();
      await loadJobs('All jobs marked visited.');
    });

    elements.openCurrentPageJobs.addEventListener('click', async () => {
      const pageJobs = getCurrentPageJobs();
      let openedCount = 0;

      for (const job of pageJobs) {
        const url = String(job && job.url ? job.url : '').trim();
        if (!url) {
          continue;
        }

        await storageModule.markJobVisited(url);
        window.open(url, '_blank', 'noopener');
        openedCount += 1;
      }

      await loadJobs(
        openedCount > 0
          ? `${openedCount} jobs opened from current page and marked visited.`
          : 'No valid job links found on current page.',
      );
    });

    elements.downloadAllJobs.addEventListener('click', () => {
      downloadJobsAsJson('all-jobs', state.jobs);
      elements.statusText.textContent = 'All jobs JSON download started.';
    });

    elements.downloadNotVisitedJobs.addEventListener('click', () => {
      const notVisitedJobs = state.jobs.filter((job) => !job.isVisited);
      downloadJobsAsJson('not-visited-jobs', notVisitedJobs);
      elements.statusText.textContent =
        'Not visited jobs JSON download started.';
    });

    elements.notInterestedCompanyAdd.addEventListener('click', async () => {
      await addNotInterestedCompanyFromInput();
    });

    elements.notInterestedCompanyInput.addEventListener(
      'keydown',
      async (event) => {
        if (event.key !== 'Enter') {
          return;
        }

        event.preventDefault();
        await addNotInterestedCompanyFromInput();
      },
    );

    elements.notInterestedCompanyList.addEventListener(
      'click',
      async (event) => {
        const target = event.target;
        if (!target || !target.getAttribute) {
          return;
        }

        const companyName = target.getAttribute('data-remove-company');
        if (!companyName) {
          return;
        }

        await removeNotInterestedCompany(companyName);
      },
    );

    elements.resetFilters.addEventListener('click', () => {
      state.filters = {
        companySearch: '',
        postedHoursMax: '9',
        applicantsMax: '',
        visitStatus: 'all',
        insertedTimeBatch: 'all',
        jobIdsOrderInput: '',
      };
      state.sort = {
        mode: 'applicants-then-posted',
      };
      state.pagination.currentPage = 1;
      applyFilterStateToInputs();
      applySortStateToInputs();
      renderInsertedTimeBatchOptions();
      renderJobs();
    });

    elements.flushAll.addEventListener('click', async () => {
      const confirmed = window.confirm(
        'Are you sure you want to flush all saved jobs? This cannot be undone.',
      );
      if (!confirmed) {
        return;
      }

      await storageModule.clearJobs();
      await loadJobs('All saved jobs cleared.');
    });

    if (elements.podKillAllPods) {
      elements.podKillAllPods.addEventListener('click', async () => {
        await killAllPodTabs();
      });
    }

    if (elements.podGrid) {
      elements.podGrid.addEventListener('click', async (event) => {
        const target = event.target;
        if (!target || !target.getAttribute) {
          return;
        }

        const podStartAllId = target.getAttribute('data-pod-start-all');
        if (podStartAllId) {
          await startAllPagesForPod(podStartAllId);
          return;
        }

        const podPageStartId = target.getAttribute('data-pod-page-start');
        if (podPageStartId) {
          await launchPodPage(
            podPageStartId,
            target.getAttribute('data-page-id'),
          );
          return;
        }

        const podPageResetId = target.getAttribute('data-pod-page-reset');
        if (podPageResetId) {
          await resetPodPage(
            podPageResetId,
            target.getAttribute('data-page-id'),
          );
        }
      });
    }
  }

  async function init() {
    if (elements.podGrid) {
      const initialPodState = await loadPodFleetState();
      const normalizedLinkedInUrl = String(
        initialPodState.linkedInUrl || '',
      ).trim();
      if (elements.podLinkedInUrl && normalizedLinkedInUrl) {
        elements.podLinkedInUrl.value = normalizedLinkedInUrl;
      }
      if (!initialPodState || !initialPodState.pods) {
        await savePodFleetState(createDefaultPodFleetState(''));
      } else {
        await savePodFleetState(initialPodState);
      }
    }

    applyFilterStateToInputs();
    applySortStateToInputs();
    bindFilterEvents();
    await loadJobs();

    setInterval(async () => {
      await loadJobs();
    }, refreshIntervalMs);

    if (elements.podGrid) {
      setInterval(async () => {
        await refreshPodFleetState();
      }, 1000);
    }
  }

  init();
})();
