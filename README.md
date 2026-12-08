# وِرد — Wird

أذكار الصباح والمساء والنوم في صفحة واحدة تشتغل زي التطبيق على الموبايل،
بعداد بيحفظ مكانك، ومصدر مكتوب تحت كل ذكر، وتشتغل بدون إنترنت.

## What it does

- Three sessions: أذكار الصباح (24), أذكار المساء (22), أذكار النوم (15).
- Every dhikr has its repeat count and its source line from حصن المسلم.
- Tap a card to count. The count is saved per day in `localStorage`, so
  closing the app and coming back resumes where you stopped, and a new day
  starts clean.
- The list opens at the first dhikr you have not finished.
- Dark by default, light option in Settings.
- Installable (web app manifest + icons) and fully offline (service worker
  precaches every file, including the fonts).
- One daily reminder at a time you choose.

## Files

    index.html               shell
    app.css                  styling and the two themes
    app.js                   routing, counters, settings, reminder
    data.js                  the adhkar (generated from HisnElMuslim)
    *.woff2, noto-naskh.ttf  bundled fonts
    icon-*.png               app icons
    manifest.webmanifest     install metadata
    sw.js                    offline cache

## Run locally

    python3 -m http.server 8123

Then open http://localhost:8123/ — a service worker needs `localhost` or HTTPS.

## Deploy

It is a static site with no build step. Any static host works: GitHub Pages
(put the folder in a repo, Settings → Pages → deploy from branch), Vercel,
Netlify, Cloudflare Pages. All paths are relative, so it also works from a
sub-path such as `https://<user>.github.io/<repo>/`.

## Known limits in this version

- The daily reminder fires while the app is open or in the background. A
  reminder that fires with the app fully closed needs push notifications,
  which need a server; not in this version.
- No Quran reader, no floating overlay, no accounts, no ads. Those are later
  stages.
