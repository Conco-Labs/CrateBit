importScripts('cratebit-core.js', 'cratebit-flow.js');

const NORMAL_ICON = {
  16: 'assets/icons/cratebit-normal-16.png',
  32: 'assets/icons/cratebit-normal-32.png',
  48: 'assets/icons/cratebit-normal-48.png',
  128: 'assets/icons/cratebit-normal-128.png'
};
const DETECTED_ICON = {
  16: 'assets/icons/cratebit-detected-16.png',
  32: 'assets/icons/cratebit-detected-32.png',
  48: 'assets/icons/cratebit-detected-48.png',
  128: 'assets/icons/cratebit-detected-128.png'
};

function hasDetectedTrack(track) {
  return Boolean(track?.title);
}

async function setTabIcon(tabId, detected, track = null) {
  await chrome.action.setIcon({ tabId, path: detected ? DETECTED_ICON : NORMAL_ICON });
  await chrome.action.setTitle({
    tabId,
    title: detected && track?.title
      ? `CrateBit · ${track.title}${track.artist ? ` — ${track.artist}` : ''}`
      : 'CrateBit'
  });
}

async function refreshActiveTab(tabId) {
  try {
    const tab = await chrome.tabs.get(tabId);
    if (!tab?.active) return;
    const response = await chrome.tabs.sendMessage(tabId, {
      type: 'CRATEBIT_READ_CURRENT'
    });
    await setTabIcon(
      tabId,
      Boolean(response?.ok && hasDetectedTrack(response.track)),
      response?.track
    );
  } catch {
    await setTabIcon(tabId, false).catch(() => {});
  }
}

chrome.runtime.onMessage.addListener((message, sender) => {
  if (message?.type === 'CRATEBIT_REFRESH_ACTIVE_ICON' && message.tabId) {
    refreshActiveTab(message.tabId).catch(() => {});
    return false;
  }
  if (message?.type !== 'CRATEBIT_PLAYER_STATE' || !sender.tab?.id) return false;
  setTabIcon(sender.tab.id, hasDetectedTrack(message.track) && Boolean(message.detected), message.track)
    .catch(() => {});
  return false;
});

chrome.tabs.onActivated.addListener(({ tabId }) => {
  refreshActiveTab(tabId);
});

chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.status === 'loading' && !tab.url?.includes('bandcamp.com')) {
    setTabIcon(tabId, false).catch(() => {});
  }
  if (changeInfo.status === 'complete' && tab.active) {
    refreshActiveTab(tabId);
  }
});

chrome.commands.onCommand.addListener(async command => {
  if (command !== 'save-current-track') return;
  try {
    const entry = await globalThis.CrateBitFlow.saveActiveTrack(
      chrome,
      fetch,
      () => crypto.randomUUID()
    );
    await chrome.notifications.create(`saved-${entry.id}`, {
      type: 'basic',
      iconUrl: chrome.runtime.getURL(DETECTED_ICON[128]),
      title: 'CrateBit',
      message: `${entry.artist ? `${entry.artist} — ` : ''}${entry.title} saved.`
    });
  } catch (error) {
    await chrome.notifications.create(`error-${Date.now()}`, {
      type: 'basic',
      iconUrl: chrome.runtime.getURL(NORMAL_ICON[128]),
      title: 'CrateBit',
      message: error?.message || 'The song could not be saved.'
    });
  }
});

chrome.runtime.onInstalled.addListener(() => {
  chrome.action.setIcon({ path: NORMAL_ICON }).catch(() => {});
});
