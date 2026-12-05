<p align="center">
  <img src="assets/icons/cratebit-detected-128.png" alt="CrateBit logo" width="128" height="128">
</p>

# CrateBit 1.0.0

CrateBit is a Chrome Manifest V3 extension that bookmarks the Bandcamp track page detected in the active tab. The local link collection is shown as your Crate.

CrateBit is designed to support additional music platforms in the future. However, version 1.0.0 is supported exclusively on Bandcamp; other platforms are not included in this release.

> **CrateBit saves the Bandcamp track URL, title, artist, album, and saved date. It does not store cover artwork, audio, page URLs, or other track data.** Playback and purchases continue on Bandcamp.

## Preview

<p align="center">
  <img src="assets/screenshots/cratebit-popup.png" alt="CrateBit popup showing a detected Bandcamp track and locally saved track links" width="358">
</p>

## Highlights

- `Alt + Space` shortcut to save the current Bandcamp track URL without opening the popup.
- Monochrome absolute-black and violet visual system.
- Normal or detected CrateBit icon depending on whether a verifiable track is available.
- Popup card with the cover art, title, artist, platform, and link currently exposed by Bandcamp. This display data remains transient and is not saved in the collection.
- Searchable collection of Bandcamp track links with compact rows and direct deletion.
- No-player state that does not load or display link-collection controls.
- Removed the diagnostic button and visible diagnostic output.

Chrome may reject the suggested shortcut if the operating system or a corporate account reserves it. Check or reassign it in `chrome://extensions/shortcuts`.

## Icons

The PNG files used by Chrome are in `assets/icons/`:

- Normal: `cratebit-normal-16.png`, `cratebit-normal-32.png`, `cratebit-normal-48.png`, `cratebit-normal-128.png`
- Detected: `cratebit-detected-16.png`, `cratebit-detected-32.png`, `cratebit-detected-48.png`, `cratebit-detected-128.png`

The detected assets preserve the supplied pixel C and violet `#C52BFF`. The normal assets are generated from the same geometry in gray for the no-track state.

## Installation or update

1. Export a CSV backup of the saved link collection from the installed version.
2. Keep the unpacked extension folder and replace its files with the contents of this version. Do not load it from a different folder if you want to preserve the extension ID and local data.
3. In `chrome://extensions`, click **Update** on CrateBit.
4. Reload any open Bandcamp tabs once to load the declared content scripts.
5. Check the shortcut in `chrome://extensions/shortcuts`.

The extension copies the legacy `musicBookmarks` key once into `crateBitTracks` without deleting or overwriting the old key. Existing link records remain associated with the same Chrome profile and extension ID.

## How it works

- The popup uses only the active tab in its window. It does not select another tab because it is marked as audible or because of its URL.
- The DOM reader is injected only when the user opens the popup or presses the shortcut. It inspects the active Bandcamp tab and does not run persistently on Bandcamp pages.
- A paused player is supported as long as it still exposes an unambiguous track context.
- On Discover, `#floating-player` is the stable source even when pausing removes the `currently-playing` classes.
- Title, artist, and links are obtained from the same active context. Equivalent Discover duplicates are deduplicated.
- If only an album link is available, the extension queries its public tracklist and requires an exact, unique match.
- Resolution uses the `data-tralbum.trackinfo` published by Bandcamp (`title` + `title_link`) first, with the visible HTML as a fallback.
- Comparison preserves `+` and `-` as significant title symbols. Slugs are never calculated: the individual `href` published by Bandcamp is used, including arbitrary suffixes such as `-7`.
- The extension rejects album/Discover URLs, ambiguous matches, and track changes during resolution; the value saved to the collection must be an individual Bandcamp `/track/` URL.
- The card obtains a cover-art URL from the player or public album metadata. The image may be displayed from that URL, but the extension does not persist the artwork file in the collection. If no URL is available, it displays a local placeholder.
- The toolbar icon becomes colored after an explicit invocation detects a player in the active tab. Because the extension has no persistent host access, it cannot watch playback changes before the user opens the popup or uses the shortcut.
- The CrateBit popup uses black and violet only. If no active Bandcamp player is detected, only the brand and no-player state are shown.
- The Crate is a flat, text-only list with each saved track's title, artist, album, date, and Bandcamp URL. It does not display or store artwork thumbnails.
- Saving never intercepts, downloads, caches, or copies the audio stream. The persisted record is limited to URL, title, artist, album, and saved date.

## Tests

Requires Node.js, with no external dependencies:

```sh
node --check cratebit-core.js
node --check cratebit-flow.js
node --check content.js
node --check cratebit-background.js
node --check popup.js
node --test tests/*.test.js
```

Automated tests cover normalization, exact matching, Discover title variants, URL validation, duplicate links, ambiguity, and track changes during URL resolution.

## Manual tests on Bandcamp

1. Open Bandcamp Discover, start a track, click Save, and check that the saved record contains the title, artist, and individual `/track/` URL.
2. Switch to another track in the same player and save its link again; the second bookmark should point to the new track page.
3. Repeat the steps with the player paused.
4. Leave another Bandcamp tab or an audible tab open in the background; saving the link should still use the active tab.
5. Test a track such as `003`, one with accents or hyphens, and one whose Discover text ends with `from <album>`.
6. Check that the icon turns color when it detects the track and returns to its normal state on a non-Bandcamp tab.
7. Press `Alt + Space` and check the notification without opening the popup.
8. Verify an album page with a selected track and an individual `/track/` page.
9. If the link cannot be resolved or is ambiguous, confirm that no new link record appears.
10. Reload the extension and verify that the list restores each saved URL, title, artist, album, and date, and that deletion and CSV/TXT exports still work.

Version 1.1.3 was verified on Discover with the built-in browser: pausing removed all `.currently-playing` elements, and the player continued to expose `Tricklemore Sea / Calibre` from `#floating-player`; after changing tracks, `Lockjaw / Nico` was observed, and the public album metadata resolved to the individual permalink `https://mnshift.bandcamp.com/track/lockjaw-2`. Duplication between the floating bar (`Shapeshifter`) and focused card (`Shapeshifter from Shapeshifter EP`) was also fixed. For albums with a standard `#name-section h3` heading, `It Do Go Down — s8jfou` resolved to `https://s8jfou.bandcamp.com/track/it-do-go-down-2`.

Version 1.2.1 was verified with Wirewound's public `Discharger` album: `Discharger ++0000--` exclusively selected the published link `https://kaer-uiks.bandcamp.com/track/discharger-0000-7`, without colliding with the other symbolic variants of the same title.

Version 1.2.2 decouples the detected card from URL resolution. Therefore, the popup shows the observed track even if link resolution takes too long or fails, and the save-link action can report the error without clearing the card. Resolution queries Bandcamp's structured metadata to obtain the exact individual track link.

## Privacy and managed environments

See the [CrateBit Privacy Policy](PRIVACY.md) for the complete disclosure used for Chrome Web Store distribution.

There are no accounts, analytics, telemetry, remote code, or external storage. Saved Bandcamp URLs, titles, artists, albums, and dates are kept locally in Chrome. CrateBit does not download or cache audio or artwork. When resolving an album URL, the extension reads the public Bandcamp HTML using `fetch(..., { credentials: "omit" })` to find the individual track permalink; no saved records or user data are sent.

The `activeTab` permission provides temporary access to the active tab only after the user invokes the extension. The `scripting` permission is used at that moment to inject the local DOM reader with `chrome.scripting.executeScript`; the extension has no permanent `host_permissions` and no always-injected `content_scripts`.

The `notifications` permission is only used to display the shortcut result. The `chrome.downloads` API is exclusively used to export CSV/TXT files containing URL, title, artist, album, and saved date—never artwork or music files. Loading the extension from an unpacked folder does not upload anything over the network. There is no `eval` or remote code. A DLP warning during **Load unpacked** may be triggered by the corporate agent observing the local read and should not be hidden.

For managed use, the IT department can review the manifest's static permissions and distribute or authorize the extension and its stable ID through policy. If the agent requires an exception, it should be administered as an application or extension-folder authorization while keeping DLP policies active.
