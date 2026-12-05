# 0007. Click-to-load facade for YouTube embeds

- Status: Accepted
- Date: 2026-12-05

## Context

The only embed (`mac-tip-1-setting-two-sound-settings`) loaded a `youtube-nocookie.com` iframe on page load: Roboto fonts, short-cache thumbnails, a cookie issue in DevTools, and Best Practices 92.

## Decision

Replace the iframe with a facade (#60): a link with a local thumbnail (`public/posts/2007-07-11/mac-tip-1-sound-thumb.jpg`) and title. `public/yt-facade.js` swaps in the `youtube-nocookie` iframe on click. Without JS the link opens the video on YouTube.

## Consequences

- No third-party requests until the reader clicks; Best Practices 92 → 96 on that page.
- Any future embed should use the same pattern and script.
