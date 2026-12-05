(() => {
  'use strict';

  function normalizeText(value) {
    return String(value || '')
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLocaleLowerCase()
      .replace(/&/g, ' and ')
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
  }

  function normalizeTitle(value) {
    return String(value || '')
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLocaleLowerCase()
      .replace(/&/g, ' and ')
      .replace(/\+/g, ' plus ')
      .replace(/-/g, ' minus ')
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
  }

  function cleanText(value) {
    return String(value || '').replace(/\s+/g, ' ').trim();
  }

  function isBandcampHost(value) {
    const hostname = cleanText(value).toLocaleLowerCase();
    return hostname === 'bandcamp.com' || hostname.endsWith('.bandcamp.com');
  }

  function bandcampUrl(value, kind) {
    try {
      const url = new URL(value);
      const pathPattern = kind === 'album'
        ? /^\/album\/[^/]+\/?$/
        : /^\/track\/[^/]+\/?$/;
      return /^https?:$/.test(url.protocol) &&
        isBandcampHost(url.hostname) &&
        pathPattern.test(url.pathname)
        ? url
        : null;
    } catch {
      return null;
    }
  }

  function isBandcampTrackUrl(value) {
    return Boolean(bandcampUrl(value, 'track'));
  }

  function cleanAlbumUrl(value) {
    const url = bandcampUrl(value, 'album');
    if (!url) return '';
    url.search = '';
    url.hash = '';
    return url.href;
  }

  function displayTitleVariants(value, album) {
    const raw = cleanText(value);
    const variants = new Set([raw]);
    const albumName = cleanText(album);
    if (albumName) {
      const suffix = ` from ${albumName}`;
      if (raw.toLocaleLowerCase().endsWith(suffix.toLocaleLowerCase())) {
        variants.add(raw.slice(0, -suffix.length).trim());
      }
    }
    const databaseSuffix = raw.match(/^(.*?)\s+from\s+DB\d+\s*$/i);
    if (databaseSuffix) variants.add(databaseSuffix[1].trim());
    return [...variants].map(normalizeTitle).filter(Boolean);
  }

  function titlesMatch(observed, candidate, album = '') {
    const observedVariants = displayTitleVariants(observed, album);
    const candidateName = normalizeTitle(candidate);
    return observedVariants.some(variant => variant === candidateName);
  }

  function artistsMatch(observed, candidate) {
    const observedName = normalizeText(observed);
    const candidateName = normalizeText(candidate);
    return !observedName || (Boolean(candidateName) && observedName === candidateName);
  }

  function splitTrackLabel(value, expectedArtist = '') {
    const label = cleanText(value);
    const wantedArtist = cleanText(expectedArtist);
    if (!wantedArtist) return { title: label, artist: '' };
    const separator = label.indexOf(' - ');
    if (separator < 0) return { title: label, artist: '' };
    const labelArtist = label.slice(0, separator).trim();
    if (normalizeText(labelArtist) !== normalizeText(wantedArtist)) {
      return { title: label, artist: '' };
    }
    return {
      title: label.slice(separator + 3).trim(),
      artist: wantedArtist
    };
  }

  function trackIdentity(track) {
    return [
      normalizeTitle(track?.title),
      normalizeText(track?.artist),
      normalizeText(track?.album),
      track?.trackUrl || ''
    ].join('\u001f');
  }

  function sameTrack(left, right) {
    if (!left || !right) return false;
    const sameMetadata =
      normalizeTitle(left.title) === normalizeTitle(right.title) &&
      normalizeText(left.artist) === normalizeText(right.artist) &&
      normalizeText(left.album) === normalizeText(right.album);
    if (!sameMetadata) return false;
    return !left.trackUrl || !right.trackUrl || left.trackUrl === right.trackUrl;
  }

  function selectTrackMatches(records, title, artist, album = '') {
    const matches = records
      .filter(record => isBandcampTrackUrl(record.url))
      .filter(record => titlesMatch(title, record.title, album))
      .filter(record => artistsMatch(artist, record.artist));
    const unique = new Map();
    for (const match of matches) {
      const url = new URL(match.url);
      url.search = '';
      url.hash = '';
      unique.set(url.href, match);
    }
    return [...unique.values()];
  }

  function deduplicateTrackCandidates(candidates) {
    const grouped = [];
    for (const candidate of candidates) {
      if (!candidate.title) continue;
      const variants = new Set(displayTitleVariants(candidate.title, candidate.album));
      const existing = grouped.find(item =>
        normalizeText(item.artist) === normalizeText(candidate.artist) &&
        (!item.album || !candidate.album || normalizeText(item.album) === normalizeText(candidate.album)) &&
        displayTitleVariants(item.title, item.album).some(variant => variants.has(variant))
      );
      if (existing) {
        existing.sources = [...new Set([...(existing.sources || []), candidate.source])].filter(Boolean);
        existing.duplicateCount += 1;
        existing.trackLinks = [
          ...new Map([
            ...(existing.trackLinks || []),
            ...(candidate.trackLinks || []),
            ...(existing.trackUrl ? [{ href: existing.trackUrl }] : []),
            ...(candidate.trackUrl ? [{ href: candidate.trackUrl }] : [])
          ].map(link => [link.href, link])).values()
        ];
        existing.albumLinks = [
          ...new Map([
            ...(existing.albumLinks || []),
            ...(candidate.albumLinks || []),
            ...(existing.albumUrl ? [{ href: existing.albumUrl }] : []),
            ...(candidate.albumUrl ? [{ href: candidate.albumUrl }] : [])
          ].map(link => [link.href, link])).values()
        ];
        existing.trackUrl = existing.trackLinks.length === 1 ? existing.trackLinks[0].href : '';
        existing.albumUrl = existing.albumLinks[0]?.href || '';
        if (existing.trackLinks.length > 1) {
          existing.rejectionReasons = [...new Set([
            ...(existing.rejectionReasons || []),
            'Equivalent player elements expose different permalinks.'
          ])];
        }
      } else {
        grouped.push({
          ...candidate,
          sources: candidate.sources || (candidate.source ? [candidate.source] : []),
          duplicateCount: 1,
          trackLinks: candidate.trackLinks || (candidate.trackUrl ? [{ href: candidate.trackUrl }] : []),
          albumLinks: candidate.albumLinks || (candidate.albumUrl ? [{ href: candidate.albumUrl }] : [])
        });
      }
    }
    return grouped;
  }

  const api = {
    normalizeText,
    normalizeTitle,
    cleanText,
    isBandcampHost,
    isBandcampTrackUrl,
    cleanAlbumUrl,
    displayTitleVariants,
    titlesMatch,
    artistsMatch,
    splitTrackLabel,
    trackIdentity,
    sameTrack,
    selectTrackMatches,
    deduplicateTrackCandidates
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  globalThis.CrateBitCore = api;
})();
