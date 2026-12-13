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

## Configuration

Use the **Auto-start** switch in the popup to turn automatic startup on or off. To change the settings below, select **Stop** if a session is running, then open the folder you selected in **Load unpacked**.

| Setting | File | Find | How to change it |
| --- | --- | --- | --- |
| Daily target | [config.js](config.js) | `const DAILY_TARGET = 33` | Replace `33` with a positive whole number. |
| Search topics | [config.js](config.js) | `const SEARCH_TOPICS =` | Add or remove quoted phrases in the list. Separate entries with commas and keep at least one topic. |
| Query endings | [config.js](config.js) | `const VARIATIONS =` | Add a suffix such as `' examples'` with a leading space. Keep `''` to allow a topic on its own. The current and previous years are added automatically. |
| Typing delay | [content.js](content.js) | `randomInterval(60, 180)` | Set the minimum and maximum delay in **milliseconds per character**. |
| Pause between searches | [background.js](background.js) | `randomInterval(10, 20)` | Set the minimum and maximum pause in **seconds**. |
| Search timeout | [background.js](background.js) | `SEARCH_TIMEOUT_MS = 90000` | Set the time allowed for typing and loading results in milliseconds. The default is 90 seconds. |

For example, to run **20 searches per day** with a **15–25 second pause**, change `DAILY_TARGET` to `20` in `config.js` and replace `randomInterval(10, 20)` with `randomInterval(15, 25)` in `background.js`.

### Apply your changes

1. Save the edited files.
2. Open `edge://extensions/`, find **Bing Auto Search**, and select **Reload**.
3. Open the popup and select **Start** or **Resume**. Check the progress counter and **Activity log**.

Reloading keeps today's completed searches. If you have already completed 12 searches and change the target to 20, 8 remain. If you have already reached the new target, the extension waits until the next local day.

---

[MIT License](LICENSE)
