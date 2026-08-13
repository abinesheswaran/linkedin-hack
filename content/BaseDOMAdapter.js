window.LinkedInScraper = window.LinkedInScraper || {};

class BaseDOMAdapter {
  safeQuery(selector, rootElement) {
    if (!selector || typeof selector !== 'string') {
      return null;
    }

    const root =
      rootElement && rootElement.querySelector ? rootElement : document;

    try {
      return root.querySelector(selector);
    } catch {
      return null;
    }
  }

  safeQueryAll(selector, rootElement) {
    if (!selector || typeof selector !== 'string') {
      return [];
    }

    const root =
      rootElement && rootElement.querySelectorAll ? rootElement : document;

    try {
      return Array.from(root.querySelectorAll(selector));
    } catch {
      return [];
    }
  }

  safeGetText(target, fallbackValue) {
    if (!target) {
      return typeof fallbackValue === 'undefined' ? '' : fallbackValue;
    }

    const text = target.textContent;
    if (typeof text !== 'string') {
      return typeof fallbackValue === 'undefined' ? '' : fallbackValue;
    }

    const cleanedText = text.trim();
    if (!cleanedText) {
      return typeof fallbackValue === 'undefined' ? '' : fallbackValue;
    }

    return cleanedText;
  }

  waitForElement(selector, options) {
    const settings = options || {};
    const root =
      settings.rootElement && settings.rootElement.querySelector
        ? settings.rootElement
        : document;
    const timeoutMs =
      typeof settings.timeoutMs === 'number' ? settings.timeoutMs : 10000;
    const intervalMs =
      typeof settings.intervalMs === 'number' ? settings.intervalMs : 200;

    return new Promise((resolve) => {
      const existingElement = this.safeQuery(selector, root);
      if (existingElement) {
        resolve(existingElement);
        return;
      }

      let timedOut = false;
      let intervalId = null;
      let observer = null;

      const finish = (elementOrNull) => {
        if (intervalId) {
          clearInterval(intervalId);
        }
        if (observer) {
          observer.disconnect();
        }
        resolve(elementOrNull || null);
      };

      const timeoutId = setTimeout(() => {
        timedOut = true;
        finish(null);
      }, timeoutMs);

      intervalId = setInterval(() => {
        if (timedOut) {
          return;
        }

        const intervalElement = this.safeQuery(selector, root);
        if (intervalElement) {
          clearTimeout(timeoutId);
          finish(intervalElement);
        }
      }, intervalMs);

      observer = new MutationObserver(() => {
        if (timedOut) {
          return;
        }

        const observedElement = this.safeQuery(selector, root);
        if (observedElement) {
          clearTimeout(timeoutId);
          finish(observedElement);
        }
      });

      observer.observe(root === document ? document.documentElement : root, {
        childList: true,
        subtree: true,
      });
    });
  }

  delay(ms) {
    return new Promise((resolve) => {
      setTimeout(resolve, ms);
    });
  }

  safeClick(element) {
    if (!element || typeof element.click !== 'function') {
      return false;
    }

    try {
      element.click();
      return true;
    } catch {
      return false;
    }
  }
}

window.LinkedInScraper.BaseDOMAdapter = BaseDOMAdapter;
