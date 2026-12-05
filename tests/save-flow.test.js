const test = require('node:test');
const assert = require('node:assert/strict');

global.CrateBitCore = require('../cratebit-core.js');
const {
  parseAlbumHtml,
  resolveTrackFromAlbum,
  saveActiveTrack,
  getTracks
} = require('../cratebit-flow.js');

const albumHtml = `
  <meta property="og:image" content="https://example.com/cover.jpg">
  <meta property="og:title" content="Dognip">
  <div id="name-section">
    <h2 class="trackTitle">Dognip</h2>
    <h3>by <span><a href="https://s8jfou.bandcamp.com">s8jfou</a></span></h3>
  </div>
  <table>
    <tr>
      <td class="title">
        <a href="/track/other"><span class="track-title">Other Track</span></a>
      </td>
    </tr>
    <tr>
      <td class="title">
        <a href="/track/it-do-go-down-2"><span class="track-title">It Do Go Down</span></a>
      </td>
    </tr>
  </table>
`;

test('parses Bandcamp album metadata in a DOM-less service worker', () => {
  const parsed = parseAlbumHtml(
    albumHtml,
    'https://s8jfou.bandcamp.com/album/dognip',
    's8jfou'
  );
  assert.equal(parsed.pageArtist, 's8jfou');
  assert.equal(parsed.albumName, 'Dognip');
  assert.equal(parsed.artworkUrl, 'https://example.com/cover.jpg');
  assert.equal(parsed.entries.length, 2);
  assert.equal(parsed.entries[1].url, 'https://s8jfou.bandcamp.com/track/it-do-go-down-2');
});

test('resolves the expected track and enriches card metadata', async () => {
  const resolution = await resolveTrackFromAlbum(
    'https://s8jfou.bandcamp.com/album/dognip?from=discover_page',
    'It Do Go Down',
    's8jfou',
    async () => ({
      ok: true,
      text: async () => albumHtml
    })
  );
  assert.equal(resolution.url, 'https://s8jfou.bandcamp.com/track/it-do-go-down-2');
  assert.equal(resolution.albumName, 'Dognip');
  assert.equal(resolution.artworkUrl, 'https://example.com/cover.jpg');
});

test('rejects an ambiguous album track without saving', async () => {
  const ambiguousHtml = albumHtml.replace(
    '</table>',
    '<tr><td><a href="/track/it-do-go-down-live"><span class="track-title">It Do Go Down</span></a></td></tr></table>'
  );
  await assert.rejects(
    resolveTrackFromAlbum(
      'https://s8jfou.bandcamp.com/album/dognip',
      'It Do Go Down',
      's8jfou',
      async () => ({ ok: true, text: async () => ambiguousHtml })
    ),
    /several songs match/i
  );
});

test('selects symbolic titles independently of the published slug suffix', async () => {
  const symbolicHtml = `
    <div id="name-section"><h2 class="trackTitle">Discharger</h2>
      <h3>by <span><a href="https://kaer-uiks.bandcamp.com">Wirewound</a></span></h3>
    </div>
    <a href="/track/discharger-0000"><span class="track-title">Discharger --0000--</span></a>
    <a href="/track/discharger-0000-2"><span class="track-title">Discharger --0000-+</span></a>
    <a href="/track/discharger-0000-7"><span class="track-title">Discharger ++0000--</span></a>
  `;
  const resolution = await resolveTrackFromAlbum(
    'https://kaer-uiks.bandcamp.com/album/discharger',
    'Discharger ++0000--',
    'Wirewound',
    async () => ({ ok: true, text: async () => symbolicHtml })
  );
  assert.equal(
    resolution.url,
    'https://kaer-uiks.bandcamp.com/track/discharger-0000-7'
  );
});

test('uses structured tralbum trackinfo as the primary permalink source', () => {
  const structuredHtml = `
    <div data-tralbum="${[
      '{&quot;current&quot;:{&quot;title&quot;:&quot;Discharger&quot;,&quot;artist&quot;:&quot;Wirewound&quot;},',
      '&quot;trackinfo&quot;:[{&quot;title&quot;:&quot;Discharger ++0000--&quot;,',
      '&quot;artist&quot;:null,&quot;title_link&quot;:&quot;/track/discharger-0000-7&quot;}]}'
    ].join('')}"></div>
    <a href="/track/wrong-visible-link"><span class="track-title">Wrong Visible Link</span></a>
  `;
  const parsed = parseAlbumHtml(
    structuredHtml,
    'https://kaer-uiks.bandcamp.com/album/discharger',
    'Wirewound'
  );
  assert.equal(parsed.pageArtist, 'Wirewound');
  assert.equal(parsed.albumName, 'Discharger');
  assert.equal(parsed.entries.length, 2);
  assert.deepEqual(parsed.entries[0], {
    title: 'Discharger ++0000--',
    artist: 'Wirewound',
    url: 'https://kaer-uiks.bandcamp.com/track/discharger-0000-7',
    sourceText: 'Discharger ++0000--'
  });
});

test('the shared command flow stores URL and display metadata without artwork', async () => {
  const track = {
    platform: 'Bandcamp',
    title: 'It Do Go Down',
    artist: 's8jfou',
    album: '',
    trackUrl: '',
    albumUrl: 'https://s8jfou.bandcamp.com/album/dognip'
  };
  const storage = { musicBookmarks: [] };
  const chromeApi = {
    tabs: {
      query: async () => [{
        id: 42,
        active: true,
        url: 'https://bandcamp.com/discover/electronic',
        title: 'Bandcamp Discover'
      }]
    },
    scripting: {
      executeScript: async options => options.files
        ? []
        : [{ result: track }]
    },
    storage: {
      local: {
        get: async () => ({
          crateBitTracks: storage.crateBitTracks,
          musicBookmarks: [...storage.musicBookmarks]
        }),
        set: async value => Object.assign(storage, value)
      }
    }
  };
  const entry = await saveActiveTrack(
    chromeApi,
    async () => ({ ok: true, text: async () => albumHtml })
  );
  assert.equal(entry.url, 'https://s8jfou.bandcamp.com/track/it-do-go-down-2');
  assert.equal(entry.title, 'It Do Go Down');
  assert.equal(storage.crateBitTracks.length, 1);
  assert.deepEqual(Object.keys(storage.crateBitTracks[0]).sort(), [
    'album', 'artist', 'savedAt', 'title', 'url'
  ]);
  assert.equal(storage.crateBitTracks[0].url, 'https://s8jfou.bandcamp.com/track/it-do-go-down-2');
  assert.equal(storage.crateBitTracks[0].title, 'It Do Go Down');
  assert.equal(storage.crateBitTracks[0].artist, 's8jfou');
  assert.equal(storage.crateBitTracks[0].album, 'Dognip');
  assert.equal(storage.crateBitTracks[0].artworkUrl, undefined);
});

test('migrates legacy tracks once without deleting them', async () => {
  const legacyUrl = 'https://artist.bandcamp.com/track/legacy';
  const legacy = [{ id: 'legacy-1', title: 'Legacy Track', url: legacyUrl }];
  const writes = [];
  const storage = { musicBookmarks: legacy };
  const chromeApi = {
    storage: {
      local: {
        get: async () => ({
          crateBitTracks: storage.crateBitTracks,
          musicBookmarks: storage.musicBookmarks
        }),
        set: async value => {
          writes.push(value);
          Object.assign(storage, value);
        }
      }
    }
  };
  assert.deepEqual(await getTracks(chromeApi), [{
    url: legacyUrl,
    title: 'Legacy Track',
    artist: '',
    album: '',
    savedAt: ''
  }]);
  assert.deepEqual(await getTracks(chromeApi), [{
    url: legacyUrl,
    title: 'Legacy Track',
    artist: '',
    album: '',
    savedAt: ''
  }]);
  assert.equal(writes.length, 1);
  assert.deepEqual(storage.musicBookmarks, legacy);
  assert.notStrictEqual(storage.crateBitTracks, storage.musicBookmarks);
});
