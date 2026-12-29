# Draftpick

Compare two drafts and keep the wording you want from each. Select an edit to switch versions, then copy the merged text or download it as a UTF-8 file.

**[Try the lantern walk example](https://insolencedev.github.io/draftpick/)** · [Mobile preview](docs/mobile.png) · [How the comparison works](src/core.js)

[![Draftpick shows six changes to a lantern walk invitation beside the merged draft.](docs/preview.png)](https://insolencedev.github.io/draftpick/)

## Keep the new route and the old meeting time

The example starts with all six revisions selected. Choose **6:30 → 7:15** to restore the earlier time. The invitation now says **Saturday**, **west gate** and **6:30 pm**. The new two-mile route stays in place.

1. Choose **New comparison** to paste your own drafts or open two text files. Pick **Word** for prose or **Line** for lists and code.
2. Choose **Compare**. Crossed-out text stays out of the result. **Show spaces** reveals tabs, line breaks and invisible characters without adding marks to your file.
3. Review **Merged draft**. Choose **Copy** or select LF or CRLF and choose **Save .txt** to download `merged.txt`.

With an edit focused, use **←** and **→** to move, then **Space** or **Enter** to switch versions. Undo with **Ctrl/Cmd + Z** and redo with **Ctrl/Cmd + Shift + Z**. A bulk choice counts as one step in the 100-step history.

## What happens to your text

Draftpick compares text in a browser worker. Drafts stay in memory and reload resets the review. The app loads its own scripts and fonts and makes no requests to upload your drafts. Save a copy before starting another comparison.

- Each input accepts up to **128 KiB** of UTF-8 plain text. Copy text out of Word or PDF files first. Formatting and tracked changes are outside the plain-text format.
- Input line endings are normalized to LF. A UTF-8 file’s leading byte order mark is removed. The download uses your selected line endings and no byte order mark.
- Reviews support up to **600 edit groups**. Very different texts can exceed the comparison budget earlier. In that case, switch to lines or compare one section at a time.

## Run locally

Use Node.js 22.12 or newer and npm.

```sh
npm ci --ignore-scripts
npm run dev
```

Open [localhost on port 4196](http://127.0.0.1:4196/). For a clean verification run, use `npm test`, `npm run build`, then `npm run test:browser`. The browser suite uses installed Edge on Windows or Chrome elsewhere. Set `BROWSER_CHANNEL` to `chrome` or `msedge` to override it.

[Unit tests](test/core.test.js) reconstruct both source texts across Unicode and whitespace cases. [Browser checks](scripts/browser.js) exercise keyboard navigation, file import, narrow layouts, accessibility and byte-for-byte downloads.

## Built with

[jsdiff](https://github.com/kpdecker/jsdiff) compares token arrays. Draftpick uses the browser’s word segmenter, groups times like **6:30** into a single choice and combines adjacent removals and insertions into one reversible edit. [Lucide](https://github.com/lucide-icons/lucide) supplies the icons. [Commissioner](https://github.com/kosbarts/Commissioner) and [Source Serif 4](https://github.com/adobe-fonts/source-serif) are bundled through Fontsource.

[MIT license](LICENSE) · [Bundled third-party notices](https://insolencedev.github.io/draftpick/licenses.txt)
