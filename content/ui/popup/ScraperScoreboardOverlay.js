window.LinkedInScraper = window.LinkedInScraper || {};

class ScraperScoreboardOverlay {
  constructor(storageModule) {
    this.storageModule =
      storageModule || window.LinkedInScraper.getStorageModule();
    this.rootId = 'jhe-scraper-scoreboard';
    this.refreshIntervalId = null;
  }

  ensureRoot() {
    let root = document.getElementById(this.rootId);
    if (root) {
      return root;
    }

    root = document.createElement('div');
    root.id = this.rootId;
    root.innerHTML = this.getTemplate();
    document.body.appendChild(root);

    return root;
  }

  ensureStyles() {
    const styleId = 'jhe-scraper-scoreboard-style';
    if (document.getElementById(styleId)) {
      return;
    }

    const style = document.createElement('style');
    style.id = styleId;
    style.textContent = `
      #${this.rootId} {
        position: fixed;
        bottom: 16px;
        left: 16px;
        z-index: 2147483647;
        width: 320px;
        max-height: 85vh;
        overflow: auto;
        background: rgba(15, 23, 42, 0.95);
        color: #e2e8f0;
        border: 1px solid rgba(148, 163, 184, 0.35);
        border-radius: 12px;
        box-shadow: 0 12px 28px rgba(2, 6, 23, 0.45);
        padding: 12px;
        font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
        font-size: 13px;
      }

      #${this.rootId} h3 {
        margin: 0 0 10px;
        font-size: 14px;
        color: #f8fafc;
      }

      #${this.rootId} .jhe-row {
        display: flex;
        justify-content: space-between;
        gap: 8px;
        margin-bottom: 6px;
      }

      #${this.rootId} .jhe-row strong {
        color: #f8fafc;
      }

      #${this.rootId} .jhe-controls {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 8px;
        margin: 10px 0;
      }

      #${this.rootId} button {
        border: 1px solid rgba(148, 163, 184, 0.35);
        border-radius: 8px;
        padding: 7px 9px;
        background: #1e293b;
        color: #e2e8f0;
        cursor: pointer;
      }

      #${this.rootId} button:hover {
        background: #334155;
      }

      #${this.rootId} input {
        width: 100%;
        border: 1px solid rgba(148, 163, 184, 0.35);
        border-radius: 8px;
        padding: 7px 9px;
        background: #0f172a;
        color: #e2e8f0;
        box-sizing: border-box;
      }

      #${this.rootId} .jhe-input-row {
        display: grid;
        grid-template-columns: 1fr auto;
        gap: 8px;
        margin: 8px 0;
      }

      #${this.rootId} .jhe-company-list {
        margin: 8px 0 0;
        padding: 0;
        list-style: none;
        display: flex;
        flex-direction: column;
        gap: 6px;
      }

      #${this.rootId} .jhe-company-item {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 8px;
        background: rgba(30, 41, 59, 0.7);
        border-radius: 8px;
        padding: 6px 8px;
      }

      #${this.rootId} .jhe-company-item button {
        padding: 4px 8px;
        font-size: 12px;
      }

      #${this.rootId} .jhe-subtitle {
        margin-top: 10px;
        color: #cbd5e1;
        font-weight: 600;
      }

      #${this.rootId} .jhe-status {
        margin-top: 6px;
        color: #93c5fd;
        font-size: 12px;
      }
    `;

    document.head.appendChild(style);
  }

  getTemplate() {
    return `
      <h3>Scraper Scoreboard</h3>

      <div class="jhe-row"><span>Status</span><strong id="jhe-status-flag">Idle</strong></div>
      <div class="jhe-row"><span>Stored Jobs</span><strong id="jhe-job-count">0</strong></div>
      <div class="jhe-row"><span>Detail Pages Clicked</span><strong id="jhe-unique-scraped">0</strong></div>
      <div class="jhe-row"><span>Cycles Done</span><strong id="jhe-cycles-done">0</strong></div>
      <div class="jhe-row"><span>Total Pages Scraped</span><strong id="jhe-pages-total">0</strong></div>
      <div class="jhe-row"><span>Last Scrape Time</span><strong id="jhe-last-scrape">-</strong></div>

      <div class="jhe-controls">
        <button id="jhe-start-btn" type="button">Start</button>
        <button id="jhe-stop-btn" type="button">Stop</button>
      </div>

      <div class="jhe-controls">
        <button id="jhe-open-dashboard-btn" type="button">Open Jobs Page</button>
        <span></span>
      </div>

      <div class="jhe-controls">
        <button id="jhe-clear-storage-btn" type="button">Clear Storage</button>
        <button id="jhe-reset-app-btn" type="button">Reset App</button>
      </div>

      <div class="jhe-subtitle">Filter</div>
      <div class="jhe-row"><span>Posted Hour Limit</span></div>
      <input id="jhe-posted-hour-limit" type="number" min="0" step="1" value="3" />

      <div class="jhe-subtitle">Not Interested Company</div>
      <div class="jhe-input-row">
        <input id="jhe-company-input" type="text" placeholder="Enter company name" />
        <button id="jhe-company-add-btn" type="button">Add</button>
      </div>

      <ul id="jhe-company-list" class="jhe-company-list"></ul>

      <div id="jhe-status-text" class="jhe-status"></div>
    `;
  }

  formatDate(value) {
    if (!value) {
      return '-';
    }

    const date = new Date(value);
    if (Number.isNaN(date.getTime())) {
      return '-';
    }

    return date.toLocaleString();
  }

  async refresh() {
    const uiState = await this.storageModule.getUiState();
    const jobCount = await this.storageModule.getJobCount();
    const root = this.ensureRoot();

    const statusFlag = root.querySelector('#jhe-status-flag');
    const jobCountElement = root.querySelector('#jhe-job-count');
    const uniqueScrapedElement = root.querySelector('#jhe-unique-scraped');
    const cyclesDone = root.querySelector('#jhe-cycles-done');
    const pagesTotal = root.querySelector('#jhe-pages-total');
    const lastScrape = root.querySelector('#jhe-last-scrape');
    const companyList = root.querySelector('#jhe-company-list');

    statusFlag.textContent = uiState.isScraping ? 'Running' : 'Idle';
    jobCountElement.textContent = String(jobCount || 0);
    uniqueScrapedElement.textContent = String(
      Number(
        uiState.totalDetailPagesClicked || uiState.totalUniqueScrapedJobs || 0,
      ),
    );
    cyclesDone.textContent = String(uiState.cyclesCompleted || 0);
    pagesTotal.textContent = String(uiState.totalPagesScraped || 0);
    lastScrape.textContent = this.formatDate(uiState.lastPageScrapedAt);

    companyList.innerHTML = '';
    (uiState.notInterestedCompanies || []).forEach((name) => {
      const item = document.createElement('li');
      item.className = 'jhe-company-item';

      const nameSpan = document.createElement('span');
      nameSpan.textContent = name;

      const removeButton = document.createElement('button');
      removeButton.type = 'button';
      removeButton.textContent = 'Remove';
      removeButton.setAttribute('data-jhe-remove-company', name);

      item.appendChild(nameSpan);
      item.appendChild(removeButton);
      companyList.appendChild(item);
    });
  }

  setStatusText(message) {
    const root = this.ensureRoot();
    const statusText = root.querySelector('#jhe-status-text');
    statusText.textContent = message || '';
  }

  async onAddCompany() {
    const root = this.ensureRoot();
    const input = root.querySelector('#jhe-company-input');
    const value = String(input.value || '').trim();

    if (!value) {
      return;
    }

    await this.storageModule.addNotInterestedCompany(value);
    input.value = '';
    await this.refresh();
  }

  async onRemoveCompany(name) {
    await this.storageModule.removeNotInterestedCompany(name);
    await this.refresh();
  }

  async onStart() {
    const root = this.ensureRoot();
    const postedAtInput = root.querySelector('#jhe-posted-hour-limit');
    const postedAt = Number(postedAtInput.value);

    this.setStatusText('Starting scraper loop...');

    try {
      const uiState = await this.storageModule.getUiState();
      const filters = {
        postedAt: Number.isFinite(postedAt) ? postedAt : 3,
        companyNameNotIn: uiState.notInterestedCompanies || [],
      };

      const options = {
        minWaitBeforeNextClickMs: 3,
        maxWaitBeforeNextClickMs: 5,
        minWaitAfterNextClickMs: 5,
        maxWaitAfterNextClickMs: 8,
        descriptionOptions: {
          minWaitAfterClickMs: 3,
          maxWaitAfterClickMs: 5,
          persistToStore: true,
        },
      };

      await window.LinkedInScraper.runScrapeLoop(filters, options);
      this.setStatusText('Scrape loop completed.');
    } catch (error) {
      this.setStatusText(
        `Scrape failed: ${error && error.message ? error.message : 'Unknown error'}`,
      );
    }

    await this.refresh();
  }

  onStop() {
    const stopped = window.LinkedInScraper.stopScrapeLoop();
    this.setStatusText(stopped ? 'Stop requested.' : 'No active scraper loop.');
  }

  async onClearStorage() {
    const confirmed = window.confirm(
      'Are you sure you want to clear all stored jobs? This cannot be undone.',
    );
    if (!confirmed) {
      this.setStatusText('Clear storage cancelled.');
      return;
    }

    await this.storageModule.clearJobs();
    this.setStatusText('Stored jobs cleared.');
    await this.refresh();
  }

  async onResetApp() {
    const confirmed = window.confirm(
      'Are you sure you want to reset the app? This will remove saved jobs and reset app state.',
    );
    if (!confirmed) {
      this.setStatusText('Reset app cancelled.');
      return;
    }

    window.LinkedInScraper.stopScrapeLoop();
    await this.storageModule.resetStore();

    const root = this.ensureRoot();
    const postedAtInput = root.querySelector('#jhe-posted-hour-limit');
    if (postedAtInput) {
      postedAtInput.value = '3';
    }

    this.setStatusText('App state reset.');
    await this.refresh();
  }

  onOpenDashboard() {
    chrome.runtime.sendMessage({ type: 'OPEN_JOBS_DASHBOARD' }, () => {
      const lastError = chrome.runtime && chrome.runtime.lastError;
      if (lastError) {
        this.setStatusText(`Could not open jobs page: ${lastError.message}`);
        return;
      }

      this.setStatusText('Jobs page opened.');
    });
  }

  bindEvents() {
    const root = this.ensureRoot();

    root.querySelector('#jhe-start-btn').addEventListener('click', async () => {
      await this.onStart();
    });

    root.querySelector('#jhe-stop-btn').addEventListener('click', () => {
      this.onStop();
    });

    root
      .querySelector('#jhe-open-dashboard-btn')
      .addEventListener('click', () => {
        this.onOpenDashboard();
      });

    root
      .querySelector('#jhe-clear-storage-btn')
      .addEventListener('click', async () => {
        await this.onClearStorage();
      });

    root
      .querySelector('#jhe-reset-app-btn')
      .addEventListener('click', async () => {
        await this.onResetApp();
      });

    root
      .querySelector('#jhe-company-add-btn')
      .addEventListener('click', async () => {
        await this.onAddCompany();
      });

    root
      .querySelector('#jhe-company-input')
      .addEventListener('keydown', async (event) => {
        if (event.key === 'Enter') {
          event.preventDefault();
          await this.onAddCompany();
        }
      });

    root.addEventListener('click', async (event) => {
      const target = event.target;
      if (!target || !target.getAttribute) {
        return;
      }

      const companyName = target.getAttribute('data-jhe-remove-company');
      if (!companyName) {
        return;
      }

      await this.onRemoveCompany(companyName);
    });
  }

  startAutoRefresh() {
    if (this.refreshIntervalId) {
      clearInterval(this.refreshIntervalId);
    }

    this.refreshIntervalId = setInterval(async () => {
      await this.refresh();
    }, 1500);
  }

  async init() {
    this.ensureStyles();
    this.ensureRoot();
    this.bindEvents();
    await this.refresh();
    this.startAutoRefresh();
  }
}

window.LinkedInScraper.ScraperScoreboardOverlay = ScraperScoreboardOverlay;
window.LinkedInScraper.initScraperScoreboard =
  async function initScraperScoreboard() {
    if (window.LinkedInScraper.__scoreboardOverlay) {
      return window.LinkedInScraper.__scoreboardOverlay;
    }

    const overlay = new window.LinkedInScraper.ScraperScoreboardOverlay();
    window.LinkedInScraper.__scoreboardOverlay = overlay;
    await overlay.init();
    return overlay;
  };
