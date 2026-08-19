(function initPodsDashboard() {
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

  const elements = {
    podLinkedInUrl: document.getElementById('pod-linked-in-url'),
    podPostedHoursLimit: document.getElementById('pod-posted-hours-limit'),
    podScrapeAll: document.getElementById('pod-scrape-all'),
    podKillAllPods: document.getElementById('pod-kill-all-pods'),
    podResetAllPods: document.getElementById('pod-reset-all-pods'),
    podResetAllState: document.getElementById('pod-reset-all-state'),
    podGrid: document.getElementById('pod-grid'),
    podStatusText: document.getElementById('pod-status-text'),
  };

  let scrapeAllRunning = false;
  let scrapeAllCancelled = false;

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

  async function clearChromeLocalAll() {
    const storageArea = getChromeLocalStorageArea();
    if (!storageArea || typeof storageArea.clear !== 'function') {
      return false;
    }

    return new Promise((resolve) => {
      storageArea.clear(() => {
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
      postedHoursLimit: 2,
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

    const postedHoursRaw = Number.parseInt(safeRaw.postedHoursLimit, 10);
    const postedHoursLimit =
      Number.isFinite(postedHoursRaw) && postedHoursRaw >= 0
        ? postedHoursRaw
        : 2;

    return {
      linkedInUrl: String(
        safeRaw.linkedInUrl || fallback.linkedInUrl || '',
      ).trim(),
      postedHoursLimit,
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
    return `${safePodId}-${safePage}-${Date.now()}-${Math.random()
      .toString(36)
      .slice(2, 8)}`;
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
    if (typeof chrome === 'undefined') {
      return false;
    }

    if (chrome.windows && typeof chrome.windows.create === 'function') {
      return new Promise((resolve) => {
        chrome.windows.create({ url }, () => {
          const hasError = Boolean(chrome.runtime && chrome.runtime.lastError);
          resolve(!hasError);
        });
      });
    }

    if (!chrome.tabs || typeof chrome.tabs.create !== 'function') {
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
      const range = document.getElementById(`pod-range-${podIndex}`);
      const status = document.getElementById(`pod-status-${podIndex}`);
      const pagesWrap = document.getElementById(`pod-pages-${podIndex}`);
      const pod = podFleetState.pods[podId];

      if (!range || !status || !pagesWrap || !pod) {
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

    return nextState;
  }

  async function savePodPostedHoursLimit() {
    if (!elements.podPostedHoursLimit) {
      return;
    }

    const parsed = Number.parseInt(elements.podPostedHoursLimit.value, 10);
    const nextValue = Number.isFinite(parsed) && parsed >= 0 ? parsed : 2;
    elements.podPostedHoursLimit.value = String(nextValue);

    const podFleetState = await loadPodFleetState();
    podFleetState.postedHoursLimit = nextValue;
    await savePodFleetState(podFleetState);
    setPodStatusText(`Posted hours filter saved: <= ${nextValue}h`);
  }

  async function savePodLinkedInUrl() {
    if (!elements.podLinkedInUrl) {
      return;
    }

    const nextUrl = String(elements.podLinkedInUrl.value || '').trim();
    const podFleetState = await loadPodFleetState();
    podFleetState.linkedInUrl = nextUrl;
    await savePodFleetState(podFleetState);

    if (nextUrl) {
      setPodStatusText('LinkedIn URL saved.');
      return;
    }

    setPodStatusText('LinkedIn URL cleared.');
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
    await refreshPodFleetState();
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

  function isPodFullyDone(podFleetState, podId) {
    const pod = podFleetState.pods[podId];
    if (!pod) {
      return true;
    }

    return pod.assignedPages.every((pageId) => {
      const status = normalizePodPageStatus(pod.pageStates[String(pageId)]);
      return status === 'FINISHED' || status === 'NO_RESULTS';
    });
  }

  async function waitForPodToFinish(podId) {
    return new Promise((resolve) => {
      async function check() {
        if (scrapeAllCancelled) {
          resolve(false);
          return;
        }

        const podFleetState = await loadPodFleetState();
        if (isPodFullyDone(podFleetState, podId)) {
          resolve(true);
        } else {
          setTimeout(check, 2000);
        }
      }

      check();
    });
  }

  async function scrapeAllPods() {
    if (scrapeAllRunning) {
      setPodStatusText('Scrape All is already running.');
      return;
    }

    const podOrder = ['pod_1', 'pod_2', 'pod_3', 'pod_4', 'pod_5'];
    scrapeAllRunning = true;
    scrapeAllCancelled = false;

    if (elements.podScrapeAll) {
      elements.podScrapeAll.disabled = true;
    }

    for (const podId of podOrder) {
      if (scrapeAllCancelled) {
        break;
      }

      const podNum = podId.split('_')[1];
      setPodStatusText(`Scrape All: starting Pod ${podNum}...`);
      await startAllPagesForPod(podId);

      if (scrapeAllCancelled) {
        break;
      }

      setPodStatusText(`Scrape All: waiting for Pod ${podNum} to finish...`);
      const completed = await waitForPodToFinish(podId);

      if (!completed) {
        break;
      }

      setPodStatusText(`Scrape All: Pod ${podNum} done.`);
    }

    scrapeAllRunning = false;
    if (elements.podScrapeAll) {
      elements.podScrapeAll.disabled = false;
    }

    if (!scrapeAllCancelled) {
      setPodStatusText('Scrape All: all pods completed!');
    } else {
      setPodStatusText('Scrape All: cancelled.');
    }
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
    scrapeAllCancelled = true;
    const podFleetState = await loadPodFleetState();
    await closeChromeTabsByPodFilter(() => true);

    Object.keys(podAssignments).forEach((podId) => {
      podFleetState.pods[podId].currentRunIdsByPage = {};
    });

    await savePodFleetState(podFleetState);
    await refreshPodFleetState();
    setPodStatusText('Killed all running pod tabs.');
  }

  async function resetAllPodsState() {
    await closeChromeTabsByPodFilter(() => true);

    const podFleetState = await loadPodFleetState();
    Object.keys(podAssignments).forEach((podId) => {
      const pod = podFleetState.pods[podId];
      if (!pod) {
        return;
      }

      pod.assignedPages.forEach((pageId) => {
        pod.pageStates[String(pageId)] = 'YET_TO_START';
      });
      pod.currentRunIdsByPage = {};
    });

    await savePodFleetState(podFleetState);
    await refreshPodFleetState();
    setPodStatusText('All pod pages reset to not scraped.');
  }

  async function resetAllLocalState() {
    const confirmed = window.confirm(
      'This will clear all local storage (jobs, pod states, and settings). Continue?',
    );
    if (!confirmed) {
      return;
    }

    await closeChromeTabsByPodFilter(() => true);
    const cleared = await clearChromeLocalAll();
    if (!cleared) {
      setPodStatusText('Could not clear local storage.');
      return;
    }

    if (elements.podLinkedInUrl) {
      elements.podLinkedInUrl.value = '';
    }
    if (elements.podPostedHoursLimit) {
      elements.podPostedHoursLimit.value = '2';
    }

    const defaultState = createDefaultPodFleetState('');
    await savePodFleetState(defaultState);
    await refreshPodFleetState();
    setPodStatusText('All local storage was reset successfully.');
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

  function bindPodEvents() {
    if (elements.podLinkedInUrl) {
      elements.podLinkedInUrl.addEventListener('change', async () => {
        await savePodLinkedInUrl();
      });

      elements.podLinkedInUrl.addEventListener('paste', async () => {
        window.setTimeout(async () => {
          await savePodLinkedInUrl();
        }, 0);
      });
    }

    if (elements.podPostedHoursLimit) {
      elements.podPostedHoursLimit.addEventListener('change', async () => {
        await savePodPostedHoursLimit();
      });
    }

    if (elements.podScrapeAll) {
      elements.podScrapeAll.addEventListener('click', async () => {
        await scrapeAllPods();
      });
    }

    if (elements.podKillAllPods) {
      elements.podKillAllPods.addEventListener('click', async () => {
        await killAllPodTabs();
      });
    }

    if (elements.podResetAllPods) {
      elements.podResetAllPods.addEventListener('click', async () => {
        await resetAllPodsState();
      });
    }

    if (elements.podResetAllState) {
      elements.podResetAllState.addEventListener('click', async () => {
        await resetAllLocalState();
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
    const initialPodState = await loadPodFleetState();
    const normalizedLinkedInUrl = String(
      initialPodState.linkedInUrl || '',
    ).trim();
    if (elements.podLinkedInUrl && normalizedLinkedInUrl) {
      elements.podLinkedInUrl.value = normalizedLinkedInUrl;
    }
    if (elements.podPostedHoursLimit) {
      elements.podPostedHoursLimit.value = String(
        Number.isFinite(Number(initialPodState.postedHoursLimit))
          ? Number(initialPodState.postedHoursLimit)
          : 2,
      );
    }

    await savePodFleetState(initialPodState);
    bindPodEvents();
    await refreshPodFleetState();

    setInterval(async () => {
      await refreshPodFleetState();
    }, 1000);
  }

  init();
})();
