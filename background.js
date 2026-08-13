chrome.runtime.onInstalled.addListener(() => {
  console.info('[JobHuntEngine] Service worker installed.');
});

chrome.runtime.onStartup.addListener(() => {
  console.info('[JobHuntEngine] Service worker started.');
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || typeof message !== 'object') {
    return;
  }

  if (message.type === 'PING') {
    sendResponse({ ok: true, source: 'background' });
    return;
  }

  if (message.type === 'OPEN_JOBS_DASHBOARD') {
    chrome.tabs.create({ url: chrome.runtime.getURL('dashboard/jobs.html') });
    sendResponse({ ok: true, source: 'background' });
  }
});
