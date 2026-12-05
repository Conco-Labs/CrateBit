(() => {
  'use strict';

  const {
    cleanText: clean,
    normalizeText: compact,
    isBandcampTrackUrl: validTrackUrl,
    deduplicateTrackCandidates
  } = globalThis.CrateBitCore;
  const text = element => clean(element?.textContent);
  const absolute = href => {
    try { return href ? new URL(href, location.href).href : ''; }
    catch { return ''; }
  };
  const isTrackUrl = value => {
    try { return validTrackUrl(new URL(value, location.href).href); }
    catch { return false; }
  };
  const isAlbumUrl = value => {
    try { return /\/album\/[^/]+\/?$/.test(new URL(value, location.href).pathname); }
    catch { return false; }
  };
  const meta = name =>
    document.querySelector(`meta[property="${name}"]`)?.content ||
    document.querySelector(`meta[name="${name}"]`)?.content || '';

  function nearestPlayerRoot(node) {
    return node?.closest(
      '#floating-player, .track-list-item, [data-track-id], .player, .player-bar, .player-dialog, ' +
      '.inline_player, .track-info, #trackInfo, #trackInfoInner, .discover-item, .track-row'
    ) || node?.parentElement?.parentElement || node?.parentElement || node;
  }

  function uniqueElements(elements) {
    return [...new Set(elements)].filter(Boolean);
  }

  function elementContext(node) {
    const parents = [];
    let parent = node;
    for (let depth = 0; parent && depth < 3; depth += 1) {
      parents.push({
        tag: parent.tagName?.toLowerCase() || '',
        className: clean(typeof parent.className === 'string' ? parent.className : ''),
        id: clean(parent.id),
        text: text(parent).slice(0, 320),
        data: Object.fromEntries(
          [...(parent.attributes || [])]
            .filter(attribute => attribute.name.startsWith('data-'))
            .map(attribute => [attribute.name, attribute.value])
        )
      });
      parent = parent.parentElement;
    }
    return parents;
  }

  function diagnosticElement(node) {
    return {
      html: node?.outerHTML ? node.outerHTML.slice(0, 600) : '',
      context: elementContext(node)
    };
  }

  function linksIn(root) {
    return uniqueElements([
      ...(root?.matches?.('a[href]') ? [root] : []),
      ...(root?.querySelectorAll?.('a[href]') || [])
    ]).map(link => ({
      text: text(link),
      href: absolute(link.getAttribute('href')),
      isTrack: isTrackUrl(link.href),
      isAlbum: isAlbumUrl(link.href)
    }));
  }

  function pageArtist(root, allowPageFallback = false) {
    const links = [...(root?.querySelectorAll?.('a[href]') || [])];
    const byline = links.find(link => /^by\s+/i.test(text(link)));
    if (byline) return text(byline).replace(/^by\s+/i, '').trim();
    const match = text(root).match(/\bby\s+(.+?)(?:\s+from\s+|\s+\d{1,2}:\d{2}|$)/i);
    if (match) return clean(match[1]);
    if (!allowPageFallback) return '';
    return clean(
      meta('music:musician') ||
      meta('og:audio:artist') ||
      document.querySelector('#name-section .byline a')?.textContent ||
      document.querySelector('#name-section .artist')?.textContent || ''
    ).replace(/^by\s+/i, '').trim();
  }

  function titleFromRoot(root) {
    const direct = root?.querySelector?.('.title-text strong') ||
      root?.querySelector?.(
        '.track-title.currently-playing, .track-title, .trackTitle, ' +
        '.track-info .title, .title'
      );
    return text(direct);
  }

  function albumFromRoot(root, links) {
    const explicitAlbum = text(root?.querySelector?.('.album-title'))
      .replace(/^from\s+/i, '')
      .trim();
    const rootText = text(root);
    const fromText = rootText.match(/\bfrom\s+(.+?)\s+by\s+/i)?.[1];
    return clean(explicitAlbum || fromText || '');
  }

  function evaluateRoot(root, source, titleNode = null, allowPageFallback = false) {
    const links = linksIn(root);
    const titleElement = titleNode || root?.querySelector?.('.title-text strong') ||
      root?.querySelector?.(
        '.track-title.currently-playing, .track-title, .trackTitle, ' +
        '.track-info .title, .title'
      );
    const title = text(titleElement) || titleFromRoot(root);
    const artist = pageArtist(root, allowPageFallback);
    const album = albumFromRoot(root, links);
    const trackLinks = links.filter(link => link.isTrack);
    const albumLinks = links.filter(link => link.isAlbum);
    const artwork = root?.querySelector?.('.art img, img[src*="bcbits"], #tralbumArt img');
    const artworkUrl = absolute(artwork?.getAttribute('src'));
    const rejectionReasons = [];
    if (!title) rejectionReasons.push('No title was found in the active context.');
    if (trackLinks.length > 1) {
      rejectionReasons.push('The context contains more than one track permalink.');
    }
    return {
      title,
      artist,
      album,
      trackUrl: trackLinks.length === 1 ? trackLinks[0].href : '',
      albumUrl: albumLinks.length === 1 ? albumLinks[0].href : albumLinks[0]?.href || '',
      artworkUrl,
      source,
      root,
      titleElement,
      trackLinks,
      albumLinks,
      rejectionReasons
    };
  }

  function deduplicateCandidates(candidates) {
    return deduplicateTrackCandidates(candidates);
  }

  function selectUniqueCandidate(candidates) {
    const usable = deduplicateCandidates(candidates).map(candidate => ({
      ...candidate,
      accepted: candidate.rejectionReasons.length === 0
    }));
    const accepted = usable.filter(candidate => candidate.accepted);
    const floating = accepted.find(candidate =>
      candidate.sources.includes('discover-floating-player')
    );
    return {
      selected: floating || (accepted.length === 1 ? accepted[0] : null),
      candidates: usable,
      rejection: accepted.length === 0
        ? 'There is no single identifiable playback context.'
        : 'Several different playback contexts are active at the same time.'
    };
  }

  function extractDiscoverTrack() {
    const floatingPlayer = document.querySelector('#floating-player');
    const floatingSection = floatingPlayer?.closest('.floating-player');
    const hasFloatingTrack = Boolean(floatingPlayer && (
      floatingSection?.classList.contains('has-track') ||
      text(floatingPlayer.querySelector('.title-text, .track-title'))
    ));
    const activeNodes = [
      ...(hasFloatingTrack ? [floatingPlayer] : []),
      ...document.querySelectorAll(
        '.track-list-item.currently-playing, .track-list-item .currently-playing, ' +
        '.track-title.currently-playing, .trackTitle.currently-playing, ' +
        '[data-track-id].currently-playing, [data-track-id].playing'
      )
    ];
    const roots = uniqueElements(activeNodes.map(node => nearestPlayerRoot(node)));
    const candidates = roots.map(root => evaluateRoot(
      root,
      root === floatingPlayer ? 'discover-floating-player' : 'discover-active-context'
    ));
    const selection = selectUniqueCandidate(candidates);
    return {
      ...(selection.selected || { title: '', artist: '', album: '', trackUrl: '', albumUrl: '' }),
      selectionMethod: selection.selected ? selection.selected.sources.join('+') : 'ambiguous-or-missing-active-context',
      candidates: selection.candidates.map(candidate => ({
        title: candidate.title,
        artist: candidate.artist,
        album: candidate.album,
        trackUrl: candidate.trackUrl,
        albumUrl: candidate.albumUrl,
        sources: candidate.sources,
        duplicateCount: candidate.duplicateCount,
        accepted: candidate.accepted,
        rejectionReasons: candidate.rejectionReasons,
        ...diagnosticElement(candidate.titleElement || candidate.root)
      })),
      activeRows: activeNodes.map(node => ({
        className: clean(typeof node.className === 'string' ? node.className : ''),
        text: text(node).slice(0, 240),
        root: diagnosticElement(nearestPlayerRoot(node))
      })),
      selectionRejection: selection.selected ? '' : selection.rejection
    };
  }

  function extractAlbumPageTrack() {
    const rowSelectors = [
      '.track_row_view.playing', '.track_row.playing', 'tr.track_row.playing',
      '.track_row_view.currently-playing', '.track_row.currently-playing',
      '.track_row_view.selected', '.track_row.selected', 'tr.track_row.selected',
      '[data-track-id].playing', '[data-track-id].currently-playing'
    ];
    const rows = uniqueElements(rowSelectors.flatMap(selector => [...document.querySelectorAll(selector)]));
    const playerNodes = uniqueElements([
      ...document.querySelectorAll(
        '#trackInfo .title, #trackInfo .trackTitle, #trackInfoInner .title, ' +
        '#trackInfoInner .trackTitle, .inline_player .title, .inline_player .trackTitle, ' +
        '.play_status .title, .play_status .trackTitle, .track-info .title, .track-info .trackTitle'
      )
    ]);
    const candidates = [
      ...rows.map(row => evaluateRoot(row, 'album-selected-row', null, true)),
      ...playerNodes.map(node => evaluateRoot(
        nearestPlayerRoot(node),
        `album-player:${node.className}`,
        node,
        true
      ))
    ];
    const selection = selectUniqueCandidate(candidates);
    return {
      ...(selection.selected || { title: '', artist: '', album: '', trackUrl: '', albumUrl: '' }),
      album: selection.selected?.album || clean(
        document.querySelector('#name-section h2')?.textContent ||
        document.querySelector('#name-section .trackTitle')?.textContent ||
        meta('og:title')
      ).replace(/\s*[|·]\s*Bandcamp\s*$/i, ''),
      albumUrl: selection.selected?.albumUrl || absolute(location.href),
      selectionMethod: selection.selected ? selection.selected.sources.join('+') : 'album-player-not-verifiable',
      candidates: selection.candidates.map(candidate => ({
        title: candidate.title,
        artist: candidate.artist,
        album: candidate.album,
        trackUrl: candidate.trackUrl,
        albumUrl: candidate.albumUrl,
        sources: candidate.sources,
        duplicateCount: candidate.duplicateCount,
        accepted: candidate.accepted,
        rejectionReasons: candidate.rejectionReasons,
        ...diagnosticElement(candidate.titleElement || candidate.root)
      })),
      playerCandidates: playerNodes.map(node => ({ text: text(node), ...diagnosticElement(node) })),
      selectedRows: rows.map(row => ({ text: text(row), ...diagnosticElement(row) })),
      selectionRejection: selection.selected ? '' : selection.rejection
    };
  }

  function extractTrackPage() {
    const pageUrl = absolute(location.href);
    const rawTitle = clean(
      document.querySelector('#name-section h2')?.textContent ||
      meta('og:title') ||
      document.title
    ).replace(/\s*[|·]\s*Bandcamp\s*$/i, '');
    return {
      title: rawTitle.replace(/\s*,?\s+by\s+.+$/i, '').trim(),
      artist: pageArtist(document.querySelector('#name-section') || document.body, true),
      album: '',
      trackUrl: validTrackUrl(pageUrl) ? pageUrl : '',
      albumUrl: '',
      selectionMethod: 'active-track-page-url',
      candidates: []
    };
  }

  function extractBandcamp() {
    const pageUrl = absolute(location.href);
    const path = location.pathname;
    const pageType = /\/discover(?:\/|$)/.test(path)
      ? 'discover'
      : (/\/album\/[^/]+\/?$/.test(path) ? 'album' : (/\/track\/[^/]+\/?$/.test(path) ? 'track' : 'other'));
    let result;
    if (pageType === 'discover') result = extractDiscoverTrack();
    else if (pageType === 'album') result = extractAlbumPageTrack();
    else if (pageType === 'track') result = extractTrackPage();
    else {
      result = extractDiscoverTrack();
      if (!result.title) result = extractAlbumPageTrack();
    }
    const timestamp = Date.now();
    const diagnostic = {
      pageTitle: document.title,
      pageUrl,
      pathname: path,
      pageType,
      titleFound: result.title || '',
      artistFound: result.artist || '',
      albumFound: result.album || '',
      selectionMethod: result.selectionMethod || 'none',
      selectionRejection: result.selectionRejection || '',
      trackUrlFound: result.trackUrl || '',
      albumUrlFound: result.albumUrl || '',
      candidates: result.candidates || [],
      activeRows: result.activeRows || [],
      playerCandidates: result.playerCandidates || [],
      selectedRows: result.selectedRows || [],
      html5Media: [...document.querySelectorAll('audio,video')].map(media => ({
        tag: media.tagName,
        paused: media.paused,
        ended: media.ended,
        currentTime: media.currentTime,
        src: media.currentSrc || media.src
      })),
      observationTime: timestamp
    };
    return {
      platform: 'Bandcamp',
      title: result.title || '',
      artist: result.artist || '',
      album: result.album || '',
      trackUrl: result.trackUrl || '',
      albumUrl: result.albumUrl || '',
      artworkUrl: result.artworkUrl || meta('og:image') || '',
      canonicalUrl: pageUrl,
      observationTime: timestamp,
      diagnostic
    };
  }

  function extractCurrent() {
    const host = location.hostname.toLocaleLowerCase();
    if (host !== 'bandcamp.com' && !host.endsWith('.bandcamp.com')) {
      throw new Error('Open Bandcamp in the active tab to save a song.');
    }
    return extractBandcamp();
  }

  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message?.type !== 'CRATEBIT_READ_CURRENT') return false;
    try {
      sendResponse({ ok: true, track: extractCurrent() });
    } catch (error) {
      sendResponse({ ok: false, error: error?.message || String(error) });
    }
    return false;
  });

  let stateTimer = null;
  let lastPlayerSignature = '';
  const playerSelector = [
    '#floating-player',
    '.floating-player',
    '.track-list-item',
    '[data-track-id]',
    '.inline_player',
    '#trackInfo',
    '#trackInfoInner',
    '.play_status',
    '.track-info',
    '.player',
    '.player-bar',
    '.player-dialog',
    '.discover-item',
    '.track_row',
    '.track_row_view'
  ].join(', ');

  function reportPlayerState() {
    try {
      const track = extractCurrent();
      const signature = [track.title, track.artist, track.album, track.albumUrl].join('\u001f');
      if (signature === lastPlayerSignature) return;
      lastPlayerSignature = signature;
      chrome.runtime.sendMessage({
        type: 'CRATEBIT_PLAYER_STATE',
        detected: Boolean(track.title),
        track: {
          title: track.title,
          artist: track.artist,
          album: track.album,
          artworkUrl: track.artworkUrl
        }
      }).catch(() => {});
    } catch {
      if (lastPlayerSignature === 'unavailable') return;
      lastPlayerSignature = 'unavailable';
      chrome.runtime.sendMessage({
        type: 'CRATEBIT_PLAYER_STATE',
        detected: false
      }).catch(() => {});
    }
  }

  const observer = new MutationObserver(records => {
    const affectsPlayer = records.some(record => {
      const target = record.target instanceof Element ? record.target : record.target.parentElement;
      if (target?.closest(playerSelector)) return true;
      return [...record.addedNodes, ...record.removedNodes].some(node =>
        node instanceof Element && (
          node.matches?.(playerSelector) ||
          node.querySelector?.(playerSelector)
        )
      );
    });
    if (!affectsPlayer) return;
    clearTimeout(stateTimer);
    stateTimer = setTimeout(reportPlayerState, 250);
  });
  observer.observe(document.documentElement, {
    childList: true,
    subtree: true,
    characterData: true,
    attributes: true,
    attributeFilter: ['class', 'href', 'src']
  });
  reportPlayerState();
})();
