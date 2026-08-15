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
    return;
  }

  if (message.action === 'CLOSE_POD_TAB') {
    const senderTabId = sender && sender.tab ? sender.tab.id : null;
    if (typeof senderTabId === 'number') {
      chrome.tabs.remove(senderTabId, () => {
        sendResponse({ ok: true, source: 'background' });
      });
      return true;
    }

    sendResponse({ ok: false, source: 'background' });
  }
});
