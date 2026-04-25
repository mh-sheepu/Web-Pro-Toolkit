# Chrome Web Store Submission Data

## Extension Name

Web Pro Toolkit

## Developer Credit

Developed by Mahmudul Hasan Sheepu.

## Short Description

Professional web color picker, screenshots, OCR, and SEO audit tools with a 7-day trial.

## Detailed Description

Web Pro Toolkit is a professional browser productivity extension for web designers, developers, SEO specialists, and store owners.

Main features:

- Pick colors from any active web page.
- Copy selected colors in HEX, RGB, and HSL formats.
- Save recent color history.
- Capture visible-page, selected-area, and full-page screenshots.
- Mark screenshots with rectangle, circle, and line tools.
- Adjust markup color and line size.
- Run live OCR from the active site for visible area, selected area, or full page.
- Copy or save OCR text.
- Run SEO audits on the active page.
- View title, meta description, canonical, robots, language, headings, schema, social metadata, all meta tags, links, image ALT/TITLE data, and page resource counts.
- Open exact image URLs for missing ALT/TITLE issues.
- 7-day trial with paid activation flow.

The extension only runs its tools when the user clicks extension actions or toolbar controls. OCR processing is bundled locally with Tesseract.js and English language data.

## Category

Developer Tools or Productivity

## Language

English

## Single Purpose Statement

Web Pro Toolkit helps users inspect and capture active web pages by combining color picking, screenshots, OCR, and SEO auditing in one professional web workflow tool.

## Permissions Justification

### activeTab

Required so the extension can inspect or capture the active tab only when the user requests color picking, screenshots, OCR, or SEO audit actions.

### scripting

Required to inject the local content helper into the active tab for user-triggered selected-area capture and SEO analysis.

### storage

Required to save trial status, license status, color history, latest OCR text, and temporary screenshot/OCR capture data.

### tabs

Required to identify the active tab, open the screenshot editor/OCR result pages, and open exact image URLs from SEO audit results.

### host_permissions: <all_urls>

Required because the user can run SEO, screenshot, color, and OCR tools on any active website. The listing and privacy policy must clearly disclose this access.

## Remote Code Declaration

No remote executable code is used.

All extension logic is packaged locally. Tesseract.js, the OCR worker, WASM core files, and English OCR language data are bundled under `vendor/tesseract/`.

The extension sends Google Analytics event data to `https://www.google-analytics.com/g/collect`, but does not load remote JavaScript.

## Data Collection Disclosure

The extension stores the following locally in Chrome storage:

- Install date for trial calculation
- License activation status and local license key value
- Color history
- Latest OCR result text
- Temporary screenshot/OCR capture payloads

The extension sends lightweight usage analytics events to Google Analytics, such as popup opened, color picked, screenshot started, OCR completed, SEO audit completed, and license activated. Analytics events do not intentionally include page content, OCR text, screenshots, or SEO report content.

## Privacy Policy Draft

Web Pro Toolkit uses Chrome extension permissions to provide user-requested web tools including color picking, screenshots, OCR, and SEO audits.

The extension processes active page data locally in the browser when the user starts a tool. Screenshot and OCR data are processed locally. OCR uses bundled Tesseract.js files included with the extension.

The extension stores trial status, license status, color history, and latest OCR text in Chrome local storage. This data remains on the user's device unless the user copies, saves, or otherwise exports it.

The extension uses Google Analytics to collect basic usage events for product improvement. These events may include feature names and simple status values, but do not intentionally include screenshots, OCR text, full page content, or SEO report contents.

The extension does not sell user data and does not use user data for creditworthiness or lending decisions.

## Store Listing Notes

Required before submission:

- Add a real privacy policy URL in the Chrome Developer Dashboard.
- Replace `PAYMENT_URL` in `popup.js` with the real upgrade page URL.
- Replace local demo license validation with the real paid-license validation system.
- Add Chrome Web Store screenshots showing popup, screenshot editor, OCR page, and SEO audit.
- Complete privacy fields accurately, including analytics disclosure.

## Suggested Screenshots

1. Main glass popup with color picker and capture cards.
2. Screenshot editor with rectangle/circle/line markup.
3. Live OCR page with Run OCR, Copy Text, Clear, and Save TXT.
4. SEO audit showing category tabs and image ALT/TITLE details.
5. Color history and format copy controls.

## Current Known Review Risks

- Broad `<all_urls>` access must be clearly justified.
- Google Analytics must be disclosed in privacy policy and dashboard privacy fields.
- Paid/trial copy must match the real billing system before publishing.
- OCR bundle makes the extension large, but it is local and avoids remote executable code.
