window.LinkedInScraper = window.LinkedInScraper || {};

class JobCardFilterService {
  constructor(linkedInAdapter) {
    this.linkedInAdapter =
      linkedInAdapter || new window.LinkedInScraper.LinkedInAdapter();
  }

  normalizeCompanyName(value) {
    return String(value || '')
      .toLowerCase()
      .trim()
      .replace(/\s+/g, ' ');
  }

  isCompanyBlocked(companyName, blockedCompanies) {
    const normalizedCompany = this.normalizeCompanyName(companyName);
    if (!normalizedCompany) {
      return false;
    }

    return blockedCompanies.some((blockedCompany) => {
      const normalizedBlocked = this.normalizeCompanyName(blockedCompany);
      if (!normalizedBlocked) {
        return false;
      }

      return (
        normalizedCompany === normalizedBlocked ||
        normalizedCompany.includes(normalizedBlocked) ||
        normalizedBlocked.includes(normalizedCompany)
      );
    });
  }

  parsePostedAge(postedAtText) {
    const normalizedText = String(postedAtText || '')
      .toLowerCase()
      .trim();
    if (!normalizedText) {
      return null;
    }

    if (normalizedText.includes('just now')) {
      return {
        unit: 'minute',
        value: 0,
      };
    }

    const minuteMatch = normalizedText.match(/(\d+)\s*(minute|min)s?/);
    if (minuteMatch) {
      const minuteValue = Number.parseInt(minuteMatch[1], 10);
      if (!Number.isNaN(minuteValue)) {
        return {
          unit: 'minute',
          value: minuteValue,
        };
      }
    }

    const hourMatch = normalizedText.match(/(\d+)\s*(hour|hr)s?/);
    if (hourMatch) {
      const hourValue = Number.parseInt(hourMatch[1], 10);
      if (!Number.isNaN(hourValue)) {
        return {
          unit: 'hour',
          value: hourValue,
        };
      }
    }

    return null;
  }

  matchesPostedAtLimit(postedAtText, postedAtLimit) {
    const normalizedText = String(postedAtText || '')
      .toLowerCase()
      .trim();
    if (!normalizedText) {
      return false;
    }

    if (normalizedText.includes('just now') || normalizedText.includes('min')) {
      return true;
    }

    if (!normalizedText.includes('hour') && !normalizedText.includes('hr')) {
      return false;
    }

    const normalizedLimit = Number(postedAtLimit);
    if (!Number.isFinite(normalizedLimit)) {
      return true;
    }

    const hourMatch = normalizedText.match(/(\d+)\s*(hour|hr)s?/);
    if (!hourMatch) {
      return false;
    }

    const hourValue = Number.parseInt(hourMatch[1], 10);
    if (Number.isNaN(hourValue)) {
      return false;
    }

    return hourValue <= normalizedLimit;
  }

  getClickTargets(filters) {
    const safeFilters = filters || {};
    const blockedCompanies = Array.isArray(safeFilters.companyNameNotIn)
      ? safeFilters.companyNameNotIn
      : [];
    const postedAtHourLimit = Number(safeFilters.postedAt);
    const hasPostedAtHourLimit = Number.isFinite(postedAtHourLimit);

    const cards = this.linkedInAdapter.getJobCards();

    return cards
      .map((card, index) => {
        const info = card.extractInfo();

        if (!info || !info.jobId) {
          return null;
        }

        if (this.isCompanyBlocked(info.companyName, blockedCompanies)) {
          return null;
        }

        if (!this.matchesPostedAtLimit(info.postedAt, postedAtHourLimit)) {
          return null;
        }

        return {
          index,
          jobId: info.jobId,
        };
      })
      .filter(Boolean);
  }
}

window.LinkedInScraper.JobCardFilterService = JobCardFilterService;
window.LinkedInScraper.getJobCardClickTargets = function getJobCardClickTargets(
  filters,
) {
  const service = new window.LinkedInScraper.JobCardFilterService();
  return service.getClickTargets(filters);
};
