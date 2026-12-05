(() => {
  'use strict';

  const {
    cleanText,
    isBandcampHost,
    isBandcampTrackUrl,
    cleanAlbumUrl,
    splitTrackLabel,
    sameTrack,
    selectTrackMatches
  } = globalThis.CrateBitCore;

  function decodeEntities(value) {
    return String(value || '')
      .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
      .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(parseInt(code, 16)))
      .replace(/&quot;/gi, '"')
      .replace(/&#39;|&apos;/gi, "'")
      .replace(/&nbsp;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/&lt;/gi, '<')
      .replace(/&gt;/gi, '>');
  }

  function visibleText(value) {
    return cleanText(decodeEntities(String(value || '').replace(/<[^>]+>/g, ' ')));
  }

  function attributeFromTag(tag, attribute) {
    const match = tag.match(new RegExp(`\\b${attribute}\\s*=\\s*(["'])(.*?)\\1`, 'i'));
    return match ? decodeEntities(match[2]) : '';
  }

  function firstText(html, selectors) {
    for (const pattern of selectors) {
      const match = html.match(pattern);
      if (match) {
        const value = visibleText(match[1] || '');
        if (value) return value;
      }
    }
    return '';
  }

  function absoluteUrl(value, baseUrl) {
    try {
      return new URL(value, baseUrl).href;
    } catch {
      return '';
    }
  }

  function structuredAlbumEntries(html, baseUrl) {
    const match = html.match(/\bdata-tralbum\s*=\s*(["'])([\s\S]*?)\1/i);
    if (!match) return null;
    let albumData;
    try {
      albumData = JSON.parse(decodeEntities(match[2]));
    } catch {
      return null;
    }
    const albumArtist = cleanText(albumData.current?.artist || '');
    const tracks = Array.isArray(albumData.trackinfo) ? albumData.trackinfo : [];
    const entries = tracks.map(track => {
      const url = absoluteUrl(track.title_link || '', baseUrl);
      if (!isBandcampTrackUrl(url)) return null;
      const title = cleanText(track.title || '');
      if (!title) return null;
      return {
        title,
        artist: cleanText(track.artist || albumArtist),
        url,
        sourceText: title
      };
    }).filter(Boolean);
    return {
      pageArtist: albumArtist,
      albumName: cleanText(albumData.current?.title || ''),
      entries
    };
  }

  function parseAlbumHtml(html, baseUrl, expectedArtist) {
    const structured = structuredAlbumEntries(html, baseUrl);
    const pageArtist = structured?.pageArtist || firstText(html, [
      /<h3\b[^>]*>\s*by\s*<span\b[^>]*>\s*<a\b[^>]*>([\s\S]*?)<\/a>/i,
      /<[^>]+class=["'][^"']*\bbyline\b[^"']*["'][^>]*>\s*<a\b[^>]*>([\s\S]*?)<\/a>/i,
      /<meta\b[^>]*(?:property|name)=["'](?:music:musician|og:audio:artist)["'][^>]*content=["']([^"']*)["']/i
    ]).replace(/^by\s+/i, '').trim();
    const albumName = structured?.albumName || firstText(html, [
      /<h2\b[^>]*class=["'][^"']*(?:trackTitle|albumTitle)[^"']*["'][^>]*>([\s\S]*?)<\/h2>/i,
      /<meta\b[^>]*property=["']og:title["'][^>]*content=["']([^"']*)["']/i
    ]).replace(/\s*[|·]\s*Bandcamp\s*$/i, '');
    const artworkUrl = firstText(html, [
      /<meta\b[^>]*property=["']og:image["'][^>]*content=["']([^"']*)["']/i
    ]);
    const entries = structured?.entries || [];
    const anchors = html.matchAll(/<a\b[^>]*>[\s\S]*?<\/a>/gi);
    for (const match of anchors) {
      const tag = match[0];
      const openTag = tag.match(/^<a\b[^>]*>/i)?.[0] || '';
      const url = absoluteUrl(attributeFromTag(openTag, 'href'), baseUrl);
      if (!isBandcampTrackUrl(url)) continue;
      const titleMatch = tag.match(
        /<(?:span|div)\b[^>]*class=["'][^"']*\b(?:track-title|trackTitle|title)\b[^"']*["'][^>]*>([\s\S]*?)<\/(?:span|div)>/i
      );
      const rawLabel = visibleText(titleMatch?.[1] || tag);
      if (!rawLabel || /^(?:buy track|download)$/i.test(rawLabel)) continue;
      const labelParts = splitTrackLabel(rawLabel, expectedArtist);
      entries.push({
        title: labelParts.title.replace(/^\d+\s*[.\-)]?\s*/, '').trim(),
        artist: labelParts.artist || pageArtist,
        url,
        sourceText: rawLabel
      });
    }
    const uniqueEntries = [...new Map(entries.map(entry => [entry.url, entry])).values()];
    return { pageArtist, albumName, artworkUrl, entries: uniqueEntries };
  }

  async function activeTab(chromeApi) {
    const [tab] = await chromeApi.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id) throw new Error('The active tab in this window could not be found.');
    let hostname = '';
    try {
      hostname = new URL(tab.url || '').hostname;
    } catch {
      hostname = '';
    }
    if (!isBandcampHost(hostname)) {
      throw new Error('The active tab is not on Bandcamp. Open the page containing the player and try again.');
    }
    return tab;
  }

  async function readTrackFromTab(chromeApi, tab) {
    try {
      await chromeApi.scripting.executeScript({
        target: { tabId: tab.id },
        files: ['cratebit-core.js', 'content.js']
      });
      const [result] = await chromeApi.scripting.executeScript({
        target: { tabId: tab.id },
        func: () => globalThis.__CrateBitReadCurrent()
      });
      if (!result?.result) throw new Error('The reader script did not return any information.');
      return result.result;
    } catch (error) {
      const detail = error?.message || String(error);
      throw new Error(
        `The player in the active tab could not be read. Reload the tab after installing or updating the extension. (${detail})`
      );
    }
  }

  async function readActiveTrack(chromeApi) {
    const tab = await activeTab(chromeApi);
    return { tab, track: await readTrackFromTab(chromeApi, tab) };
  }

  async function resolveTrackFromAlbum(albumUrl, title, artist, fetchFn) {
    const url = cleanAlbumUrl(albumUrl);
    if (!url) throw new Error('No valid album URL was found to resolve the track.');
    if (!title) throw new Error('The title is required to find the track in the album.');
    const response = await fetchFn(url, { credentials: 'omit', redirect: 'follow' });
    if (!response.ok) {
      throw new Error(`Bandcamp did not allow the album to be read (HTTP ${response.status}).`);
    }
    const { pageArtist, albumName, artworkUrl, entries } =
      parseAlbumHtml(await response.text(), url, artist);
    const matches = selectTrackMatches(entries, title, artist, albumName);
    if (!matches.length) {
      throw new Error(`No exact match was found for “${title}”${artist ? ` by ${artist}` : ''} in the album.`);
    }
    if (matches.length > 1) {
      const urls = matches.map(match => match.url).join(', ');
      throw new Error(`Several songs match “${title}” (${urls}). An ambiguous result will not be saved.`);
    }
    return {
      url: matches[0].url,
      method: 'album-track-list',
      matchedTitle: matches[0].title,
      matchedArtist: matches[0].artist,
      albumName,
      albumArtist: pageArtist,
      artworkUrl,
      searchedEntries: entries.length
    };
  }

  async function resolveTrackIfNeeded(track, fetchFn) {
    if (track.platform !== 'Bandcamp') {
      throw new Error('This version of CrateBit only saves Bandcamp tracks.');
    }
    if (!track.title) {
      throw new Error('No song title was identified in the active player. The album name will not be used as the track.');
    }
    if (isBandcampTrackUrl(track.trackUrl || '')) {
      return { ...track, trackUrlSource: 'player-direct' };
    }
    if (!track.albumUrl) {
      throw new Error('The title was detected, but the player does not provide a verifiable track or album link.');
    }
    const resolution = await resolveTrackFromAlbum(
      track.albumUrl,
      track.title,
      track.artist,
      fetchFn
    );
    return {
      ...track,
      album: track.album || resolution.albumName || '',
      artworkUrl: track.artworkUrl || resolution.artworkUrl || '',
      trackUrl: resolution.url,
      trackUrlSource: resolution.method,
      permalinkResolution: resolution
    };
  }

  async function ensureTrackStillActive(chromeApi, tabId, originalTrack) {
    const latestTab = await activeTab(chromeApi);
    if (latestTab.id !== tabId) {
      throw new Error('The active tab changed while the link was being resolved. No song was saved.');
    }
    const latestTrack = await readTrackFromTab(chromeApi, latestTab);
    if (!sameTrack(originalTrack, latestTrack)) {
      throw new Error('The player song changed while the link was being resolved. Press save again for the new track.');
    }
    return latestTab;
  }

  async function prepareActiveTrack(chromeApi, fetchFn) {
    const { tab, track: observed } = await readActiveTrack(chromeApi);
    const track = await resolveTrackIfNeeded(observed, fetchFn);
    if (!isBandcampTrackUrl(track.trackUrl || '')) {
      throw new Error('A valid /track/ permalink could not be obtained. A Discover or album URL will not be saved.');
    }
    return { tab, observed, track };
  }

  function normalizeStoredRecord(value) {
    const source = typeof value === 'string'
      ? { url: value }
      : value;
    if (!isBandcampTrackUrl(source?.url || '')) return null;
    const url = new URL(source.url);
    url.search = '';
    url.hash = '';
    return {
      url: url.href,
      title: cleanText(source.title),
      artist: cleanText(source.artist),
      album: cleanText(source.album),
      savedAt: cleanText(source.savedAt)
    };
  }

  function trackRecords(value) {
    if (!Array.isArray(value)) return [];
    const records = new Map();
    for (const valueRecord of value) {
      const record = normalizeStoredRecord(valueRecord);
      if (record && !records.has(record.url)) records.set(record.url, record);
    }
    return [...records.values()];
  }

  async function saveActiveTrack(chromeApi, fetchFn) {
    const { tab, observed, track } = await prepareActiveTrack(chromeApi, fetchFn);
    await ensureTrackStillActive(chromeApi, tab.id, observed);
    const record = {
      url: track.trackUrl,
      title: track.title,
      artist: track.artist || '',
      album: track.album || resolutionAlbum(track),
      savedAt: new Date().toISOString()
    };
    const tracks = trackRecords(await getTracks(chromeApi));
    await setTracks(chromeApi, [record, ...tracks.filter(item => item.url !== record.url)]);
    return record;
  }

  function resolutionAlbum(track) {
    return track.permalinkResolution?.albumName || '';
  }

  async function getTracks(chromeApi) {
    const { crateBitTracks, musicBookmarks } = await chromeApi.storage.local.get([
      'crateBitTracks',
      'musicBookmarks'
    ]);
    if (Array.isArray(crateBitTracks)) {
      const records = trackRecords(crateBitTracks);
      const hasExtraData = crateBitTracks.some(record => {
        if (typeof record !== 'object' || record === null) return true;
        const keys = Object.keys(record).sort().join(',');
        return keys !== 'album,artist,savedAt,title,url';
      });
      if (hasExtraData) {
        await chromeApi.storage.local.set({ crateBitTracks: records });
      }
      return records;
    }
    const records = trackRecords(musicBookmarks);
    if (records.length) await chromeApi.storage.local.set({ crateBitTracks: records });
    return records;
  }

  async function setTracks(chromeApi, tracks) {
    await chromeApi.storage.local.set({ crateBitTracks: trackRecords(tracks) });
  }

  const api = {
    parseAlbumHtml,
    activeTab,
    readTrackFromTab,
    readActiveTrack,
    resolveTrackFromAlbum,
    resolveTrackIfNeeded,
    prepareActiveTrack,
    saveActiveTrack,
    normalizeStoredRecord,
    trackRecords,
    getTracks,
    setTracks
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  globalThis.CrateBitFlow = api;
})();
