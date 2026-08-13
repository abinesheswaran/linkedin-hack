(function initJobsDashboard() {
  const storageModule = new window.LinkedInScraper.StorageModule();
  const refreshIntervalMs = 7000;

  const state = {
    filters: {
      companySearch: '',
      postedHoursMax: '9',
      applicantsMax: '',
      visitStatus: 'all',
      insertedTodayOnly: false,
    },
    jobs: [],
  };

  const elements = {
    total: document.getElementById('stat-total'),
    notVisited: document.getElementById('stat-not-visited'),
    insertedToday: document.getElementById('stat-today'),
    statusText: document.getElementById('status-text'),
    companySearch: document.getElementById('company-search'),
    postedHoursMax: document.getElementById('posted-hours-max'),
    applicantsMax: document.getElementById('applicants-max'),
    visitStatus: document.getElementById('visit-status'),
    insertedTodayOnly: document.getElementById('inserted-today'),
    flushAll: document.getElementById('flush-all'),
    resetFilters: document.getElementById('reset-filters'),
    jobList: document.getElementById('job-list'),
  };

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

  function applyFilters(jobs) {
    const search = state.filters.companySearch.toLowerCase().trim();
    const maxHours = Number(state.filters.postedHoursMax);
    const hasMaxHours = Number.isFinite(maxHours);
    const applicantsMax = Number(state.filters.applicantsMax);
    const hasApplicantsMax =
      Number.isFinite(applicantsMax) && applicantsMax > 0;

    return jobs.filter((job) => {
      const companyName = String(job.companyName || '');
      const matchesCompany =
        !search || companyName.toLowerCase().includes(search);
      if (!matchesCompany) {
        return false;
      }

      if (
        state.filters.insertedTodayOnly &&
        !isInsertedToday(job.timestampInserted)
      ) {
        return false;
      }

      if (state.filters.visitStatus === 'visited' && !job.isVisited) {
        return false;
      }

      if (state.filters.visitStatus === 'not-visited' && job.isVisited) {
        return false;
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
        const applicantsCount = Number(
          job.applicantsCount || job.applicantsCountText || 0,
        );
        if (!Number.isFinite(applicantsCount)) {
          return false;
        }

        if (applicantsCount > applicantsMax) {
          return false;
        }
      }

      return true;
    });
  }

  function updateStats(jobs) {
    const totalJobs = jobs.length;
    const notVisitedJobs = jobs.filter((job) => !job.isVisited).length;
    const insertedTodayJobs = jobs.filter((job) =>
      isInsertedToday(job.timestampInserted),
    ).length;

    elements.total.textContent = String(totalJobs);
    elements.notVisited.textContent = String(notVisitedJobs);
    elements.insertedToday.textContent = String(insertedTodayJobs);
  }

  function createMetaRow(label, value) {
    const wrapper = document.createElement('div');
    wrapper.textContent = `${label}: ${value}`;
    return wrapper;
  }

  function renderJobs() {
    const filteredJobs = applyFilters(state.jobs);
    updateStats(state.jobs);

    elements.jobList.innerHTML = '';

    if (filteredJobs.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'empty';
      empty.textContent = 'No jobs match the current filters.';
      elements.jobList.appendChild(empty);
      return;
    }

    filteredJobs.forEach((job) => {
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

      headingWrap.appendChild(title);
      headingWrap.appendChild(company);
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

      const actions = document.createElement('div');
      actions.className = 'job-actions';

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

      const deleteButton = document.createElement('button');
      deleteButton.className = 'danger';
      deleteButton.type = 'button';
      deleteButton.textContent = 'Delete';
      deleteButton.addEventListener('click', async () => {
        await storageModule.deleteJobByUrl(job.url);
        await loadJobs('Job deleted.');
      });
      actions.appendChild(deleteButton);

      card.appendChild(top);
      card.appendChild(pillRow);
      card.appendChild(meta);
      card.appendChild(actions);
      elements.jobList.appendChild(card);
    });
  }

  function syncFiltersFromInputs() {
    state.filters.companySearch = elements.companySearch.value;
    state.filters.postedHoursMax = elements.postedHoursMax.value;
    state.filters.applicantsMax = elements.applicantsMax.value;
    state.filters.visitStatus = elements.visitStatus.value;
    state.filters.insertedTodayOnly = elements.insertedTodayOnly.checked;
  }

  function applyFilterStateToInputs() {
    elements.companySearch.value = state.filters.companySearch;
    elements.postedHoursMax.value = state.filters.postedHoursMax;
    elements.applicantsMax.value = state.filters.applicantsMax;
    elements.visitStatus.value = state.filters.visitStatus;
    elements.insertedTodayOnly.checked = state.filters.insertedTodayOnly;
  }

  async function loadJobs(statusMessage) {
    state.jobs = await storageModule.getJobs();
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

    elements.insertedTodayOnly.addEventListener('change', () => {
      syncFiltersFromInputs();
      renderJobs();
    });

    elements.resetFilters.addEventListener('click', () => {
      state.filters = {
        companySearch: '',
        postedHoursMax: '9',
        applicantsMax: '',
        visitStatus: 'all',
        insertedTodayOnly: false,
      };
      applyFilterStateToInputs();
      renderJobs();
    });

    elements.flushAll.addEventListener('click', async () => {
      await storageModule.clearJobs();
      await loadJobs('All saved jobs cleared.');
    });
  }

  async function init() {
    applyFilterStateToInputs();
    bindFilterEvents();
    await loadJobs();

    setInterval(async () => {
      await loadJobs();
    }, refreshIntervalMs);
  }

  init();
})();
