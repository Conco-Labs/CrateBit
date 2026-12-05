# CrateBit Privacy Policy

Last updated: December 5, 2026

CrateBit is a Chrome extension designed exclusively for Bandcamp. It detects the track playing in the active Bandcamp tab and lets the user save that track's URL and related information to a local collection.

## Data handled by the extension

CrateBit handles the following information locally:

- The URL of the active Bandcamp page.
- Track metadata exposed by Bandcamp, such as title, artist, album, artwork URL, and track URL.
- The date when the user saves a track.

Saved information is stored in the browser using `chrome.storage.local`. It remains associated with the user's Chrome profile and is not sent to the CrateBit developer.

## Network access

CrateBit injects its reader only into Bandcamp pages. When the active player exposes an album URL instead of an individual track URL, the extension reads that public Bandcamp album page to identify the exact track permalink.

That request is made directly to Bandcamp with no credentials and no user collection data. CrateBit does not send information to a CrateBit server or any other third-party service.

## Data export

When the user explicitly chooses an export, CrateBit creates a CSV or TXT file locally using the Chrome downloads API. The extension does not upload exported files.

## Data collection, sale, and sharing

CrateBit does not:

- Create user accounts.
- Collect analytics or telemetry.
- Send user or collection data to the developer.
- Sell or transfer user data.
- Use user data for advertising, creditworthiness, profiling, or unrelated purposes.
- Load remote code or store collection data on external servers.

## Data control and deletion

Users can delete individual tracks or clear the complete collection from the extension. Uninstalling the extension removes its local extension storage according to Chrome's normal behavior.

## Permissions

- `storage`: Saves the user's track collection locally in Chrome.
- `downloads`: Creates CSV or TXT exports only after the user requests one.
- `notifications`: Shows the result of saving a track with the keyboard shortcut.
- Bandcamp host permissions: Reads the active Bandcamp player and, when necessary, resolves a track URL from a public Bandcamp album page.

## Contact

For privacy questions, open an issue at:

https://github.com/Conco-Labs/CrateBit/issues

