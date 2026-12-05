# CrateBit Privacy Policy

Last updated: December 5, 2026

CrateBit is a Chrome extension designed exclusively for Bandcamp. It detects the track playing in the active Bandcamp tab and lets the user bookmark that track's individual Bandcamp URL.

**CrateBit persists only the individual Bandcamp track URL, title, artist, album, and saved date. It does not store cover artwork, audio, page URLs, or any other track data.** Playback and purchases remain on Bandcamp.

## Data handled by the extension

CrateBit reads the following information temporarily to identify the current track:

- The URL of the active Bandcamp page.
- Temporary track metadata exposed by Bandcamp, such as title, artist, album, artwork URL, and the individual track URL.

Each local record contains the individual Bandcamp track URL, title, artist, album, and saved date in `chrome.storage.local`. Artwork URLs, artwork files, page URLs, audio data, and other player metadata are not persisted. The current cover image may be displayed temporarily by the browser, but it is not saved. Stored records remain associated with the user's Chrome profile and are not sent to the CrateBit developer.

## Network access

CrateBit does not have permanent access to Bandcamp pages. It uses Chrome's `activeTab` permission to access the active tab only after the user opens the popup or activates the keyboard shortcut. At that moment, the extension injects its bundled reader with `chrome.scripting.executeScript`.

The popup may temporarily display the current cover image through the Bandcamp-provided URL. When the active player exposes an album URL instead of an individual track URL, the extension reads that public Bandcamp album HTML page to identify the exact track permalink.

That request is made directly to Bandcamp with no credentials and no collection data. It resolves a URL and does not download audio. CrateBit does not send information to a CrateBit server or any other third-party service.

## Data export

When the user explicitly chooses an export, CrateBit creates a CSV or TXT file containing the saved URL, title, artist, album, and saved date. The Chrome downloads API writes that text file locally. The extension does not upload the export or include artwork or audio files.

## Data collection, sale, and sharing

CrateBit does not:

- Create user accounts.
- Collect analytics or telemetry.
- Send user or collection data to the developer.
- Sell or transfer user data.
- Use user data for advertising, creditworthiness, profiling, or unrelated purposes.
- Load remote code or store collection data on external servers.

## Data control and deletion

Users can delete individual link records or clear the complete local collection from the extension. Uninstalling the extension removes its local extension storage according to Chrome's normal behavior.

## Permissions

- `storage`: Saves the user's Bandcamp track URL, title, artist, album, and saved date locally in Chrome.
- `downloads`: Creates CSV or TXT exports with those five fields only after the user requests one.
- `notifications`: Shows the result of saving a track URL with the keyboard shortcut.
- `activeTab`: Grants temporary access to the active tab after the user explicitly invokes CrateBit.
- `scripting`: Injects the extension's bundled reader into the active Bandcamp tab for that invocation only.

CrateBit has no `host_permissions` and no persistent `content_scripts`.

## Contact

For privacy questions, open an issue at:

https://github.com/Conco-Labs/CrateBit/issues

