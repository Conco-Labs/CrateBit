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

chrome.commands.onCommand.addListener(async command => {
  if (command !== 'save-current-track') return;
  try {
    const { tab, track } = await globalThis.CrateBitFlow.readActiveTrack(
      chrome
    );
    await setTabIcon(tab.id, hasDetectedTrack(track), track);
    const entry = await globalThis.CrateBitFlow.saveActiveTrack(
      chrome,
      fetch
    );
    await chrome.notifications.create(`saved-${Date.now()}`, {
      type: 'basic',
      iconUrl: chrome.runtime.getURL(DETECTED_ICON[128]),
      title: 'CrateBit',
      message: `${entry.artist ? `${entry.artist} — ` : ''}${entry.title} link saved.`
    });
  } catch (error) {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab?.id) await setTabIcon(tab.id, false).catch(() => {});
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
