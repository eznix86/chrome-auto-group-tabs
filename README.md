# Auto Tab Groups

A WXT + React Chrome extension that groups ungrouped tabs from side panel rules.

## Install in Chrome

1. Download the Chrome zip from the [latest GitHub Release](https://github.com/eznix86/chrome-auto-group-tabs/releases/latest).
2. Unzip it somewhere permanent, for example `~/Extensions/auto-tabs-groups`.
3. Open Chrome and go to [chrome://extensions](chrome://extensions).
4. Enable **Developer mode**.
5. Click **Load unpacked**.
6. Select the unzipped extension folder.
7. Pin **Auto Tab Groups** from Chrome's extensions menu.
8. Click the extension icon to open the side panel.

Chrome loads unpacked extensions from the selected folder, so do not delete the unzipped folder after installing.

## Local Install

```sh
bun install
bun run build
```

Then load `.output/chrome-mv3` in `chrome://extensions` with **Load unpacked**.

## Development

```sh
bun install
bun run dev
```

## Build

```sh
bun run compile
bun run build
bun run zip
```
