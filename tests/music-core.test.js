const test = require('node:test');
const assert = require('node:assert/strict');
const {
  normalizeText,
  normalizeTitle,
  isBandcampTrackUrl,
  cleanAlbumUrl,
  titlesMatch,
  artistsMatch,
  splitTrackLabel,
  sameTrack,
  selectTrackMatches,
  deduplicateTrackCandidates
} = require('../cratebit-core.js');

test('normalizes accents, case, spaces, and punctuation', () => {
  assert.equal(normalizeText('  Canción—003  '), 'cancion 003');
});

test('preserves plus and minus signs as significant title tokens', () => {
  const title = 'Discharger ++0000--';
  assert.equal(normalizeTitle(title), 'discharger plus plus 0000 minus minus');
  assert.equal(titlesMatch(title, 'Discharger ++0000--'), true);
  assert.equal(titlesMatch(title, 'Discharger --0000++'), false);
});

test('accepts only individual Bandcamp track URLs', () => {
  assert.equal(isBandcampTrackUrl('https://artist.bandcamp.com/track/song'), true);
  assert.equal(isBandcampTrackUrl('https://artist.bandcamp.com/album/record'), false);
  assert.equal(isBandcampTrackUrl('https://bandcamp.com/discover/test'), false);
  assert.equal(isBandcampTrackUrl('https://example.com/track/song'), false);
});

test('cleans album URLs without losing the album route', () => {
  assert.equal(
    cleanAlbumUrl('https://artist.bandcamp.com/album/record?from=discover#player'),
    'https://artist.bandcamp.com/album/record'
  );
  assert.equal(cleanAlbumUrl('https://artist.bandcamp.com/track/song'), '');
});

test('matches exact titles while allowing a Discover album suffix', () => {
  assert.equal(titlesMatch('Alison Pony from Kotodama', 'Alison Pony', 'Kotodama'), true);
  assert.equal(titlesMatch('Green Fortress from Something', 'Green Fortress', 'Something'), true);
  assert.equal(titlesMatch('Shapeshifter from Shapeshifter EP', 'Shapeshifter', 'Shapeshifter EP'), true);
  assert.equal(titlesMatch('Love from Mars', 'Love', ''), false);
  assert.equal(titlesMatch('003', '003', 'GREM.1.0'), true);
  assert.equal(titlesMatch('003 (live)', '003', 'GREM.1.0'), false);
});

test('requires exact artist matching when an artist is available', () => {
  assert.equal(artistsMatch('SEVVSTY', 'SEVVSTY'), true);
  assert.equal(artistsMatch('DJ Coinstar', 'SEVVSTY'), false);
  assert.equal(artistsMatch('', 'SEVVSTY'), true);
});

test('parses compilation labels only for the expected artist', () => {
  assert.deepEqual(splitTrackLabel('SEVVSTY - 003', 'SEVVSTY'), {
    title: '003',
    artist: 'SEVVSTY'
  });
  assert.deepEqual(splitTrackLabel('Another Artist - 003', 'SEVVSTY'), {
    title: 'Another Artist - 003',
    artist: ''
  });
});

test('selects one unique exact album track and rejects ambiguity', () => {
  const records = [
    { title: '003', artist: 'SEVVSTY', url: 'https://artist.bandcamp.com/track/003' },
    { title: '003 remix', artist: 'SEVVSTY', url: 'https://artist.bandcamp.com/track/003-remix' }
  ];
  assert.equal(selectTrackMatches(records, '003', 'SEVVSTY').length, 1);
  const duplicate = [
    ...records,
    { title: '003', artist: 'SEVVSTY', url: 'https://artist.bandcamp.com/track/003-alt' }
  ];
  assert.equal(selectTrackMatches(duplicate, '003', 'SEVVSTY').length, 2);
});

test('keeps the exact track when the album page exposes a standard artist heading', () => {
  const records = [{
    title: 'It Do Go Down',
    artist: 's8jfou',
    url: 'https://s8jfou.bandcamp.com/track/it-do-go-down-2'
  }];
  assert.deepEqual(
    selectTrackMatches(records, 'It Do Go Down', 's8jfou', 'Dognip').map(record => record.url),
    ['https://s8jfou.bandcamp.com/track/it-do-go-down-2']
  );
});

test('deduplicates equivalent Discover player representations', () => {
  const candidates = [
    {
      title: 'Alison Pony from Kotodama',
      artist: 'Pallette',
      album: 'Kotodama',
      trackUrl: '',
      albumUrl: 'https://pallette.bandcamp.com/album/kotodama',
      source: 'player-dialog'
    },
    {
      title: 'Alison Pony',
      artist: 'Pallette',
      album: 'Kotodama',
      trackUrl: '',
      albumUrl: 'https://pallette.bandcamp.com/album/kotodama',
      source: 'player-bar'
    }
  ];
  const deduplicated = deduplicateTrackCandidates(candidates);
  assert.equal(deduplicated.length, 1);
  assert.equal(deduplicated[0].duplicateCount, 2);
  assert.deepEqual(deduplicated[0].sources, ['player-dialog', 'player-bar']);
});

test('does not deduplicate distinct direct track links', () => {
  const candidates = [
    {
      title: '003',
      artist: 'SEVVSTY',
      album: 'GREM.1.0',
      trackUrl: 'https://artist.bandcamp.com/track/003',
      source: 'row'
    },
    {
      title: '003',
      artist: 'SEVVSTY',
      album: 'GREM.1.0',
      trackUrl: 'https://artist.bandcamp.com/track/003-alt',
      source: 'player'
    }
  ];
  const [candidate] = deduplicateTrackCandidates(candidates);
  assert.equal(candidate.trackUrl, '');
  assert.ok(candidate.rejectionReasons.some(reason => reason.includes('different permalinks')));
});

test('detects a playback change during asynchronous resolution', () => {
  const first = { title: 'First', artist: 'Artist', album: 'Album', trackUrl: '' };
  const stillSame = { ...first };
  const changed = { ...first, title: 'Second' };
  assert.equal(sameTrack(first, stillSame), true);
  assert.equal(sameTrack(first, changed), false);
});

test('treats symbolically different titles as different playback states', () => {
  const first = {
    title: 'Discharger --0000--',
    artist: 'Wirewound',
    album: 'Discharger',
    trackUrl: ''
  };
  const changed = {
    ...first,
    title: 'Discharger ++0000--'
  };
  assert.equal(sameTrack(first, changed), false);
});
