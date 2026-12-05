const test = require('node:test');
const assert = require('node:assert/strict');

function loadBackground() {
  const listeners = {};
  const icons = [];
  const titles = [];
  const notifications = [];
  const chromeMock = {
    action: {
      setIcon: async value => icons.push(value),
      setTitle: async value => titles.push(value)
    },
    tabs: {
      query: async () => [{ id: 7, active: true }]
    },
    runtime: {
      onInstalled: { addListener: listener => { listeners.installed = listener; } },
      getURL: value => `chrome-extension://test/${value}`
    },
    commands: {
      onCommand: { addListener: listener => { listeners.command = listener; } }
    },
    notifications: {
      create: async (id, options) => notifications.push({ id, options })
    }
  };
  global.chrome = chromeMock;
  global.importScripts = () => {};
  global.CrateBitFlow = {
    readActiveTrack: async () => ({
      tab: { id: 7, active: true },
      track: { title: 'Song', artist: 'Artist' }
    }),
    saveActiveTrack: async () => ({
      title: 'Song',
      artist: 'Artist',
      album: 'Album',
      savedAt: '2026-12-05T00:00:00.000Z',
      url: 'https://artist.bandcamp.com/track/song'
    })
  };
  const backgroundPath = require.resolve('../cratebit-background.js');
  delete require.cache[backgroundPath];
  require(backgroundPath);
  return { listeners, icons, titles, notifications };
}

test('keyboard command switches the toolbar icon during detection', async () => {
  const { listeners, icons, titles } = loadBackground();
  await listeners.command('save-current-track');
  assert.match(icons[0].path[16], /cratebit-detected-16\.png$/);
  assert.equal(icons[0].tabId, 7);
  assert.match(titles[0].title, /Song — Artist/);
});

test('keyboard command saves and reports the result', async () => {
  const { listeners, notifications } = loadBackground();
  await listeners.command('save-current-track');
  assert.equal(notifications.length, 1);
  assert.match(notifications[0].options.message, /Artist — Song link saved/);
});
