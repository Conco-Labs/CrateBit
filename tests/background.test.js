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
      get: async id => ({ id, active: true }),
      sendMessage: async () => ({ ok: true, track: { title: 'Song', artist: 'Artist' } }),
      onActivated: { addListener: listener => { listeners.activated = listener; } },
      onUpdated: { addListener: listener => { listeners.updated = listener; } }
    },
    runtime: {
      onMessage: { addListener: listener => { listeners.message = listener; } },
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
    saveActiveTrack: async () => ({
      id: 'id',
      title: 'Song',
      artist: 'Artist'
    })
  };
  const backgroundPath = require.resolve('../cratebit-background.js');
  delete require.cache[backgroundPath];
  require(backgroundPath);
  return { listeners, icons, titles, notifications };
}

test('content player state switches the toolbar icon without an artist', async () => {
  const { listeners, icons, titles } = loadBackground();
  listeners.message({
    type: 'CRATEBIT_PLAYER_STATE',
    detected: true,
    track: { title: 'Lockjaw' }
  }, { tab: { id: 7 } });
  await new Promise(resolve => setImmediate(resolve));
  assert.match(icons[0].path[16], /cratebit-detected-16\.png$/);
  assert.equal(icons[0].tabId, 7);
  assert.match(titles[0].title, /Lockjaw/);
});

test('popup requests an icon refresh for its active tab', async () => {
  const { listeners, icons } = loadBackground();
  listeners.message({
    type: 'CRATEBIT_REFRESH_ACTIVE_ICON',
    tabId: 11
  }, {});
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(icons[0].tabId, 11);
  assert.match(icons[0].path[16], /cratebit-detected-16\.png$/);
});

test('keyboard command saves and reports the result', async () => {
  const { listeners, notifications } = loadBackground();
  await listeners.command('save-current-track');
  assert.equal(notifications.length, 1);
  assert.match(notifications[0].options.message, /Artist — Song saved/);
});
