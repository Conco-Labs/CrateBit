const $ = id => document.getElementById(id);
const { readTrackFromTab, activeTab, saveActiveTrack, getTracks, setTracks } =
  globalThis.CrateBitFlow;
let records = [];
let activeTrack = null;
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

document.addEventListener('DOMContentLoaded', async () => {
  $('saveBtn').onclick = saveCurrent;
  $('refreshBtn').onclick = render;
  $('searchToggleBtn').onclick = toggleSearch;
  $('searchInput').oninput = renderRecords;
  $('csvBtn').onclick = () => exportAs('csv');
  $('txtBtn').onclick = () => exportAs('txt');
  $('clearBtn').onclick = clearAll;
  const hasPlayer = await loadCurrentTrack();
  if (hasPlayer) await render();
});

async function saveCurrent() {
  setStatus('');
  const button = $('saveBtn');
  button.disabled = true;
  button.textContent = 'SAVING…';
  try {
    await saveActiveTrack(chrome, fetch);
    setStatus('TRACK LINK SAVED.');
    await render();
  } catch (error) {
    setStatus(error.message || 'Error detecting the player.', true);
  } finally {
    button.disabled = false;
    button.textContent = '+ SAVE LINK TO CRATE';
  }
}

async function loadCurrentTrack() {
  try {
    const tab = await activeTab(chrome);
    const track = await readTrackFromTab(chrome, tab);
    if (!track.title) throw new Error(
      track.diagnostic?.selectionRejection ||
      'No song was identified in the active player.'
    );
    showTrackCard(track);
    activeTrack = track;
    $('playerState').hidden = false;
    $('library').hidden = false;
    $('noPlayerState').hidden = true;
    await setPopupIcon(tab.id, true, track);
    return true;
  } catch (error) {
    $('playerState').hidden = true;
    $('library').hidden = true;
    $('noPlayerState').hidden = false;
    records = [];
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab?.id) await setPopupIcon(tab.id, false);
    return false;
  }
}

async function setPopupIcon(tabId, detected, track = null) {
  await chrome.action.setIcon({ tabId, path: detected ? DETECTED_ICON : NORMAL_ICON });
  await chrome.action.setTitle({
    tabId,
    title: detected && track?.title
      ? `CrateBit · ${track.title}${track.artist ? ` — ${track.artist}` : ''}`
      : 'CrateBit'
  });
}

function showTrackCard(track) {
  $('trackCard').hidden = false;
  $('coverImage').hidden = !track.artworkUrl;
  $('coverImage').src = track.artworkUrl || '';
  $('coverImage').alt = track.album ? `Cover art for ${track.album}` : `Cover art for ${track.title}`;
  $('coverPlaceholder').hidden = Boolean(track.artworkUrl);
  $('trackTitle').textContent = track.title || 'Unknown title';
  $('trackArtist').textContent = track.artist || 'Unknown artist';
  $('trackPlatform').textContent = track.platform || 'Bandcamp';
  $('trackLink').textContent = track.url || track.trackUrl || '';
  $('trackLink').href = track.url || track.trackUrl || '#';
  $('trackLink').hidden = !(track.url || track.trackUrl);
}

function toggleSearch() {
  const input = $('searchInput');
  input.hidden = !input.hidden;
  if (!input.hidden) input.focus();
  else {
    input.value = '';
    renderRecords();
  }
}

async function render() {
  records = await getTracks(chrome);
  const activeUrl = trackUrl(activeTrack);
  if (activeUrl) {
    const matchingIndex = records.findIndex(record => record.url === activeUrl);
    if (matchingIndex >= 0 && missingMetadata(records[matchingIndex])) {
      records[matchingIndex] = {
        url: activeUrl,
        title: activeTrack.title || '',
        artist: activeTrack.artist || '',
        album: activeTrack.album || '',
        savedAt: records[matchingIndex].savedAt || new Date().toISOString()
      };
      await setTracks(chrome, records);
    }
  }
  renderRecords();
}

function trackUrl(track) {
  return track?.url || track?.trackUrl || '';
}

function missingMetadata(record) {
  return !record.title || !record.artist || !record.album;
}

function fallbackRecordMetadata(record) {
  try {
    const url = new URL(record.url);
    const slug = decodeURIComponent(url.pathname.split('/').filter(Boolean).at(-1) || '');
    const title = titleCase(slug.replace(/-\d+$/, '').replaceAll('-', ' '));
    const artist = titleCase(url.hostname.replace(/\.bandcamp\.com$/i, '').split('.')[0].replaceAll('-', ' '));
    return { title, artist, album: record.album || '' };
  } catch {
    return { title: record.title || record.url, artist: record.artist || '', album: record.album || '' };
  }
}

function titleCase(value) {
  return String(value || '')
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/\b\w/g, character => character.toLocaleUpperCase());
}

function filteredRecords() {
  const query = $('searchInput').value.trim().toLocaleLowerCase();
  return records.filter(record => {
    const display = missingMetadata(record) ? fallbackRecordMetadata(record) : record;
    return !query || [display.title, display.artist, display.album, record.url].some(value =>
      String(value || '').toLocaleLowerCase().includes(query)
    );
  });
}

function renderRecords() {
  const visible = filteredRecords();
  $('count').textContent = String(visible.length);
  $('library').classList.toggle('is-empty', !records.length);
  const root = $('records');
  root.replaceChildren();
  if (!visible.length) {
    const empty = document.createElement('p');
    empty.className = 'empty';
    empty.textContent = records.length ? 'NO MATCHES.' : 'YOUR CRATE IS EMPTY.';
    root.append(empty);
    return;
  }
  for (const record of visible) {
    const display = missingMetadata(record) ? fallbackRecordMetadata(record) : record;
    const item = document.createElement('div');
    item.className = 'record';
    const main = document.createElement('div');
    main.className = 'record-main';
    const copy = document.createElement('div');
    copy.className = 'record-copy';
    const title = document.createElement('a');
    title.className = 'record-title';
    title.textContent = display.title || record.title || record.url;
    title.href = record.url;
    title.target = '_blank';
    title.rel = 'noopener noreferrer';
    const artist = document.createElement('div');
    artist.className = 'record-artist';
    artist.textContent = [display.artist || record.artist, display.album || record.album]
      .filter(Boolean).join(' · ') || '';
    artist.hidden = !artist.textContent;
    const date = document.createElement('div');
    date.className = 'record-date';
    date.textContent = formatSavedDate(record.savedAt);
    date.hidden = !date.textContent;
    copy.append(title, artist, date);
    const platform = document.createElement('div');
    platform.className = 'record-platform';
    const platformName = document.createElement('span');
    platformName.textContent = 'Bandcamp';
    platform.append(platformName);
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'delete-button';
    const deleteIcon = document.createElement('img');
    deleteIcon.className = 'delete-icon';
    deleteIcon.src = 'assets/icons/cratebit-delete-24.png';
    deleteIcon.alt = '';
    deleteIcon.width = 24;
    deleteIcon.height = 24;
    remove.append(deleteIcon);
    remove.title = `Delete ${display.title || record.title || record.url}`;
    remove.setAttribute('aria-label', `Delete ${display.title || record.title || record.url}`);
    remove.addEventListener('click', () => deleteOne(record.url));
    main.append(copy, platform, remove);
    item.append(main);
    root.append(item);
  }
}

function formatSavedDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.valueOf()) ? '' : date.toLocaleDateString();
}

async function deleteOne(url) {
  if (!confirm(`Delete this saved track?\n\n${url}`)) return;
  await setTracks(chrome, records.filter(record => record.url !== url));
  await render();
  setStatus('Link deleted.');
}

async function exportAs(type) {
  if (!records.length) return setStatus('There are no links to export.', true);
  let data;
  let mime;
  let filename;
  if (type === 'csv') {
    const quote = value => `"${String(value ?? '').replaceAll('"', '""')}"`;
    const headers = ['saved_at', 'title', 'artist', 'album', 'url'];
    data = [headers.join(','), ...records.map(record => [
      record.savedAt, record.title, record.artist, record.album, record.url
    ].map(quote).join(','))].join('\r\n');
    mime = 'text/csv;charset=utf-8';
    filename = 'cratebit.csv';
  } else {
    data = records.map(record =>
      `${record.artist ? `${record.artist} — ` : ''}${record.title || record.url}` +
      `${record.album ? `\n${record.album}` : ''}\n${record.url}` +
      `${record.savedAt ? `\n${record.savedAt}` : ''}`
    ).join('\n\n');
    mime = 'text/plain;charset=utf-8';
    filename = 'cratebit.txt';
  }
  const objectUrl = URL.createObjectURL(new Blob(['\ufeff', data], { type: mime }));
  await chrome.downloads.download({ url: objectUrl, filename, saveAs: true });
  setStatus('Export started.');
  setTimeout(() => URL.revokeObjectURL(objectUrl), 8000);
}

async function clearAll() {
  if (!records.length) return;
  if (!confirm(`Delete ${records.length} saved links?`)) return;
  await setTracks(chrome, []);
  await render();
  setStatus('Links deleted.');
}

function setStatus(message, error = false) {
  $('status').textContent = message;
  $('status').classList.toggle('error', error);
}
