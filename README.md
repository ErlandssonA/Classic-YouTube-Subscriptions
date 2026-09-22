# Classic YouTube Subscriptions

A Brave (Chromium) extension that restores a clean **newest-first** subscriptions feed.

It removes the clutter YouTube added to
[youtube.com/feed/subscriptions](https://www.youtube.com/feed/subscriptions):

- **Most relevant** recommendation shelf
- **Shorts** shelves (and Shorts mixed into the grid)
- **Explore more topics** and similar noise

What’s left is the chronological uploads from channels you subscribe to.

## Install in Brave

1. Open `brave://extensions/`
2. Turn on **Developer mode** (top right)
3. Click **Load unpacked**
4. Select this folder (`test-extension` — the one that contains `manifest.json`)
5. Open [Subscriptions](https://www.youtube.com/feed/subscriptions) and refresh

Works the same in Chrome via `chrome://extensions/`.

## Settings

Click the extension icon to toggle:

| Option | Default |
| --- | --- |
| Hide “Most relevant” | On |
| Hide Shorts shelves | On |
| Hide Shorts mixed into the feed | On |
| Hide “Explore more topics” | On |

## Notes

- YouTube often changes its DOM. If a new junk shelf appears, open an issue or
  add its title to the lists in `content/content.js`.
- The extension only cleans `/feed/subscriptions`. Home, Search, and Watch are
  left alone.
- No accounts, analytics, or network calls — everything stays in your browser.
