const $ = id => document.getElementById(id);
const { readTrackFromTab, activeTab, saveActiveTrack, getTracks, setTracks } =
  globalThis.CrateBitFlow;
let records = [];

document.addEventListener('DOMContentLoaded', async () => {
  $('saveBtn').onclick = saveCurrent;
  $('refreshBtn').onclick = render;
  $('searchToggleBtn').onclick = toggleSearch;
  $('searchInput').oninput = renderRecords;
  $('platformFilter').onchange = renderRecords;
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
    const entry = await saveActiveTrack(chrome, fetch, () => crypto.randomUUID());
    setStatus('TRACK SAVED.');
    showTrackCard(entry);
    await render();
  } catch (error) {
    setStatus(error.message || 'Error detecting the player.', true);
  } finally {
    button.disabled = false;
    button.textContent = '+ SAVE TO CRATE';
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
    $('playerState').hidden = false;
    $('library').hidden = false;
    $('noPlayerState').hidden = true;
    chrome.runtime.sendMessage({
      type: 'CRATEBIT_REFRESH_ACTIVE_ICON',
      tabId: tab.id
    }).catch(() => {});
    return true;
  } catch (error) {
    $('playerState').hidden = true;
    $('library').hidden = true;
    $('noPlayerState').hidden = false;
    records = [];
    return false;
  }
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
  updatePlatformFilter();
  renderRecords();
}

function updatePlatformFilter() {
  const current = $('platformFilter').value;
  const platforms = [...new Set(records.map(record => record.platform).filter(Boolean))].sort();
  $('platformFilter').replaceChildren(new Option('ALL', ''));
  for (const platform of platforms) {
    $('platformFilter').add(new Option(platform.toUpperCase(), platform));
  }
  $('platformFilter').value = platforms.includes(current) ? current : '';
}

function filteredRecords() {
  const query = $('searchInput').value.trim().toLocaleLowerCase();
  const platform = $('platformFilter').value;
  return records.filter(record =>
    (!platform || record.platform === platform) &&
    (!query || [record.title, record.artist, record.album].some(value =>
      String(value || '').toLocaleLowerCase().includes(query)
    ))
  );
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
    const item = document.createElement('div');
    item.className = 'record';
    const main = document.createElement('div');
    main.className = 'record-main';
    const copy = document.createElement('div');
    copy.className = 'record-copy';
    const title = document.createElement('a');
    title.className = 'record-title';
    title.textContent = record.title;
    title.href = record.url;
    title.target = '_blank';
    title.rel = 'noopener noreferrer';
    const artist = document.createElement('div');
    artist.className = 'record-artist';
    artist.textContent = record.artist || 'Unknown artist';
    const date = document.createElement('div');
    date.className = 'record-date';
    date.textContent = formatSavedDate(record.savedAt);
    copy.append(title, artist, date);
    const platform = document.createElement('div');
    platform.className = 'record-platform';
    const platformName = document.createElement('span');
    platformName.textContent = record.platform || 'LINK';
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
    remove.title = `Delete ${record.title}`;
    remove.setAttribute('aria-label', `Delete ${record.title}`);
    remove.addEventListener('click', () => deleteOne(record.id, record.title));
    main.append(copy, platform, remove);
    item.append(main);
    root.append(item);
  }
}

function formatSavedDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.valueOf()) ? '' : date.toLocaleDateString();
}

async function deleteOne(id, title) {
  if (!id) return setStatus('This bookmark cannot be identified for deletion.', true);
  if (!confirm(`Delete “${title}” from the saved songs?`)) return;
  await setTracks(chrome, records.filter(record => record.id !== id));
  await render();
  setStatus('Song deleted.');
}

async function exportAs(type) {
  if (!records.length) return setStatus('There are no tracks to export.', true);
  const quote = value => `"${String(value ?? '').replaceAll('"', '""')}"`;
  let data;
  let mime;
  let filename;
  if (type === 'csv') {
    const headers = ['saved_at', 'title', 'artist', 'album', 'platform', 'url', 'page_url'];
    data = [headers.join(','), ...records.map(record => [
      record.savedAt, record.title, record.artist, record.album,
      record.platform, record.url, record.pageUrl
    ].map(quote).join(','))].join('\r\n');
    mime = 'text/csv;charset=utf-8';
    filename = 'cratebit.csv';
  } else {
    data = records.map(record =>
      `${record.artist ? `${record.artist} — ` : ''}${record.title}\n${record.platform} · ${record.url}\n${record.savedAt}`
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
  if (!confirm(`Delete ${records.length} saved tracks?`)) return;
  await setTracks(chrome, []);
  await render();
  setStatus('Bookmarks deleted.');
}

function setStatus(message, error = false) {
  $('status').textContent = message;
  $('status').classList.toggle('error', error);
}
