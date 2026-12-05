# CrateBit Privacy Policy

Last updated: December 5, 2026

CrateBit is a Chrome extension designed exclusively for Bandcamp. It detects the track playing in the active Bandcamp tab and lets the user bookmark that track's individual Bandcamp URL with related display metadata.

**CrateBit never downloads, stores, or copies audio files. It saves links and metadata only.** Playback and purchases remain on Bandcamp.

## Data handled by the extension

CrateBit handles the following information locally:

- The URL of the active Bandcamp page.
- Track metadata exposed by Bandcamp, such as title, artist, album, artwork URL, and the individual track URL.
- The date when the user saves a track-link record.

The local record contains the Bandcamp track URL and display metadata. Artwork is referenced by URL and may be displayed by the browser, but its image bytes are not persisted in the collection. CrateBit never downloads or stores the track's audio data. Records are kept in the browser using `chrome.storage.local`. They remain associated with the user's Chrome profile and are not sent to the CrateBit developer.

## Network access

CrateBit injects its reader only into Bandcamp pages. The popup may display the current cover image through the Bandcamp-provided URL. When the active player exposes an album URL instead of an individual track URL, the extension reads that public Bandcamp album HTML page to identify the exact track permalink.

That request is made directly to Bandcamp with no credentials and no collection data. It resolves a URL and does not download audio. CrateBit does not send information to a CrateBit server or any other third-party service.

## Data export

When the user explicitly chooses an export, CrateBit creates a CSV or TXT file containing the saved track-link list and display metadata. The Chrome downloads API writes that text file locally. The extension does not upload the export or include audio files.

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

- `storage`: Saves the user's Bandcamp track-link records and display metadata locally in Chrome.
- `downloads`: Creates CSV or TXT link-list exports only after the user requests one.
- `notifications`: Shows the result of saving a track URL with the keyboard shortcut.
- Bandcamp host permissions: Reads the active Bandcamp player and, when necessary, resolves a track URL from a public Bandcamp album page.

## Contact

For privacy questions, open an issue at:

https://github.com/Conco-Labs/CrateBit/issues

