# Web Pro Toolkit Chrome Extension

Developed by Mahmudul Hasan Sheepu.

A professional Manifest V3 Chrome extension for web work:

- Color picker with Chrome EyeDropper support
- HEX, RGB, and HSL copy formats
- Color history
- Visible-tab screenshots
- Screenshot shortcut: `Ctrl+Shift+S`
- Selected-area and full-page screenshots
- Screenshot markup with rectangle, circle, and line tools
- OCR workflow for screenshots
- Live-site OCR for visible page, selected area, and full page
- SEO audit for title, meta description, headings, canonical, robots/noindex, language, word count, schema, hreflang, Open Graph, Twitter cards, image alt text, lazy images, links, favicon, and page resource counts
- Google Analytics tracking with measurement ID `G-QQ8V7DN754`
- 7-day local trial gate
- Paid-version activation screen

## Load In Chrome

1. Open `chrome://extensions`.
2. Enable **Developer mode**.
3. Click **Load unpacked**.
4. Select this folder: `/Users/ecomfixrdev/Desktop/Milsc`.

## Trial And Paid Version

The extension starts a 7-day trial on install and stores the install date in `chrome.storage.local`.

After 7 days, the core tools lock until a paid license is activated. For the current local build, the activation format is:

```text
PRO-XXXX-XXXX-XXXX
```

Example:

```text
PRO-AB12-CD34-EF56
```

Before publishing, replace the local license validation in `background.js` with your real payment and license API. Also update `PAYMENT_URL` in `popup.js`.

## OCR Note

The OCR screen uses a bundled local Tesseract.js engine and local English language data. It does not depend on Chrome's experimental `TextDetector` API and does not load remote OCR scripts.

## Files

- `manifest.json` - Chrome extension manifest
- `background.js` - trial, license, screenshot capture
- `analytics.js` - local Google Analytics event sender
- `popup.html` - extension popup UI
- `popup.css` - professional popup styling
- `popup.js` - color picker, screenshot, OCR, activation logic
- `editor.html` - screenshot annotation editor
- `editor.css` - screenshot editor styling
- `editor.js` - screenshot editor drawing and saving logic
- `ocr.html` - live OCR result page
- `ocr.css` - live OCR page styling
- `ocr.js` - live OCR image processing and text extraction
- `content.js` - active page helper
