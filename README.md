# Bing Auto Search

Bing Auto Search is a Manifest V3 extension for Microsoft Edge on desktop. It automates daily Bing searches by opening a background tab, typing a query into Bing, submitting the form, scrolling through the results, and closing the tab. You can keep working in your current tab.

> **Microsoft Rewards**
>
> This project is built to earn Microsoft Rewards points. The extension only tracks completed searches locally and cannot verify points.

## Features

- **33 searches per day.** Progress carries over across browser sessions and resets at local midnight.
- **Automatic startup.** Run at midnight if the browser is open, or when you first open it that day.
- **Stop and resume.** Pause at any time and continue from the last completed search.
- **Varied queries.** The extension shuffles English topics and remembers previous queries to avoid repeats when you resume.
- **Automatic recovery.** Temporary failures get up to two retries. After three consecutive failed searches, the extension stops and records the reason.
- **Local activity log.** Review all of today's sessions in English or Vietnamese. The clock and timestamps follow your browser's local settings.

## How to use

### Install the extension

1. [Download the ZIP](https://github.com/trungduc81/bing-auto-search-extension/archive/refs/heads/main.zip) and extract it, or clone this repository.
2. Open `edge://extensions/` in Edge.
3. Enable **Developer mode** and select **Load unpacked**.
4. Choose the folder containing `manifest.json`, then pin **Bing Auto Search** to your toolbar.

No build step is required. After updating the files, select **Reload** on the extensions page.

### Run a search session

1. Open the extension and select **Start**. The automatic startup switch is on by default, but installation alone does not start a session. For manual runs only, turn the switch off before selecting **Start**.
2. Open **Activity log** to see completed queries, retries, and errors.
3. Select **Stop** to keep your progress and prevent automatic restarts for the rest of the day. Select **Resume** to continue. At **33/33**, the extension waits until the next local day.

---

[MIT License](LICENSE)
