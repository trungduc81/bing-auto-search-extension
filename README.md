# Bing Auto Search

Bing Auto Search is a Manifest V3 extension for Microsoft Edge and Google Chrome. It opens Bing searches in background tabs, scrolls the results, and closes each tab before moving on to the next query.

**Automatic startup is enabled by default.** Loading the extension can start a run immediately. The default daily target is 33 searches. To use manual control, click **Stop** and turn off automatic startup in the extension popup.

## Install from source

1. Download and extract the repository or clone it locally.
2. Open `edge://extensions/` or `chrome://extensions/`.
3. Enable **Developer mode** and select **Load unpacked**.
4. Choose the directory containing `manifest.json`. Pin the extension to access its controls.

After changing the source files, use **Reload** on the extension management page. No build step is required.

## Daily progress

- Set a daily target between 1 and 100. The extension counts completed searches across sessions in the same browser profile.
- **Stop** keeps your progress and prevents automatic restarts for the rest of the local day. **Resume** continues from the last completed search. Increase the target to run more searches after reaching it.
- The clock and log use the browser's date and time format. A new local calendar day starts a fresh count when you next open a browser window. There is no fixed launch time.
- The extension provides Vietnamese and English translations, with English as the fallback. Search topics are in English.

## Data and limitations

Settings, progress, and activity logs are stored locally in the browser profile. New log entries store Unix timestamps in milliseconds. Bing receives each query through a regular search URL. The interface requests the Inter font from Google Fonts.

The extension opens result URLs directly, so the typing speed control currently has no effect. Progress tracks completed tab operations and does not verify search results or rewards.

`mobile.html` is a standalone page with manual controls. It uses separate session data and may be affected by pop-up restrictions.
