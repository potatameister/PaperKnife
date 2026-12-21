<p align="center">
  <img src="public/icons/logo-github.svg" width="120" alt="PaperKnife Logo">
</p>

# PaperKnife

A privacy-first PDF utility: merge, compress, sign, and protect. Works 100% offline — no servers, no trackers.

[![PaperKnife+ for Android](https://img.shields.io/badge/android-PaperKnife%2B-green)](https://github.com/potatameister/PaperKnifePlus)
[![Web App](https://img.shields.io/badge/web-live-emerald)](https://potatameister.github.io/PaperKnife/)
[![License](https://img.shields.io/badge/license-AGPL--3.0-rose)](LICENSE)

---

## Screenshots

<p align="center">
  <img src="assets/preview/screenshot1.jpg" width="45%" alt="Web View">
  <img src="assets/preview/screenshot2.jpg" width="45%" alt="Android View">
</p>

---

## Features

- Merge & split PDFs
- N-up PDF: choose a grid (e.g. 1 × 3 or 5 × 5), A4 orientation, and input rotation. Shrink only when needed and choose a destination with Save As on Android or a supported browser.
- Compress with quality presets
- Password protect and unlock PDFs
- Convert PDF pages to images (JPG/PNG, 72–300 DPI)
- Draw, upload, and reuse signatures
- Watermarks, page numbers, metadata cleaning
- Deep OCR text extraction (full version only)
- And more!

All processing happens on your device. Your files never leave your phone.

---

## Download

**On Android, use [PaperKnife+](https://github.com/potatameister/PaperKnifePlus)** — the better Android version of PaperKnife. It's native, faster, has no `INTERNET` permission, and is still 100% free and open source (GPL-3.0+).

Prefer the original PaperKnife Android build (Capacitor, includes offline OCR)? Download it from the [latest release](https://github.com/potatameister/PaperKnife/releases/latest).

Or use the [live site](https://potatameister.github.io/PaperKnife/) — installable as a PWA for offline access.

---

## Run the web version locally

Requirements: **Node.js 22+** and `git`. Everything below runs on your own machine.

```bash
git clone https://github.com/potatameister/PaperKnife.git
cd PaperKnife
npm ci                  # install dependencies (also used by CI)
npm run vendor:ocr      # optional, only needed for Deep OCR (one-time)
npm run dev             # start the local server (http://localhost:3000)
```

Notes:
*   `npm run vendor:ocr` is **optional** — skip it and everything works except Deep OCR. The engine files (~30 MB) are never committed to git, so a fresh clone cannot do OCR until you run it. Re-running later is safe — it skips what is already there.
*   `npm run build` produces a static `dist/` folder you can serve with any static host (`npm run preview` to check it locally). No server component exists — it is plain files.
*   `npm test` runs the N-up PDF tests.
*   To build the Android APK yourself, you additionally need JDK 21 + Android SDK, then `npx cap sync android` after `npm run build`. The OCR files (if vendored) are bundled into the full APK automatically.

---

## Support

[![Sponsor](https://img.shields.io/badge/Sponsor-potatameister-red?style=for-the-badge&logo=github-sponsors)](https://potatameister.github.io/support)

PaperKnife is a solo project — open-source, ad-free, and tracker-free. All support options live on the [support page](https://potatameister.github.io/support). If it saved you time or kept your data safe: chip in, star the repo, or share it with anyone who handles sensitive documents.

---

## License

GNU AGPL v3 — free forever, auditable by anyone.

---

*Made with care by [potatameister](https://github.com/potatameister)*
