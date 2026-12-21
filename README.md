# Vincent Desmares · @BoliviaCarnaval

**Live site: https://vincentdesmares.github.io/boliviacarnaval/**

Static website showcasing Bolivian dance photography and making every album easy to find.
Plain HTML, CSS and JavaScript: no build step, hosted for free on GitHub Pages.

## Add a new album

1. Add a cover image to `img/covers/` (JPG, about 800×600, under 200 KB). Name it like the album id.
2. Add an entry at the top of `data/albums.json`:

```json
{
  "id": "2025-10-paris-example",
  "title": "Paris - Example",
  "date": "2025-10",
  "country": "France",
  "link": "https://photos.google.com/share/…",
  "photos": 1200,
  "dances": ["Caporales", "Tinku"],
  "groups": ["Caporales San Simon Cochabamba : Filial Francia"],
  "cover": "img/covers/2025-10-paris-example.jpg",
  "featured": false
}
```

- `date` is `YYYY-MM`; albums are sorted newest first.
- `photos` can be `null` when unknown.
- `dances`, `groups` and `country` feed the filters automatically.
- `featured: true` shows the cover in the photo mosaic at the top of the page (keep about 6).

## Edit texts

Spanish texts are in `index.html`; English translations are in the `EN` block at the top of `js/app.js`.

## Filtered links

Filters are kept in the URL, so you can share a link to one group's or one dance's albums, for example
`?dance=Tinku` or `?group=KantutaUSA&year=2024`.

## Run locally

```sh
python3 -m http.server 8000
```

Then open http://localhost:8000.

## Header
The home page header is a 3D tunnel of album photos (`css/hero3d.css`, `js/hero3d.js`, `js/hero-tunel.js`).
It uses small thumbnails from `img/hero/` (320×240): when you add an album, add its thumbnail there too.
Each photo links to its album. The animation stops when the header is off screen and respects "reduce motion".

## Christmas gift voucher page (`regalo/`)
**https://vincentdesmares.github.io/boliviacarnaval/regalo/**: a gift wrapped in an aguayo opens and a gift voucher for a photo session flies out;
"For:" is written by hand, smiling dancers fly by, and the other photos gather around the voucher (Three.js, loaded from jsDelivr).
- Texts are in the `TEXT` block at the top of `regalo/regalo.js` (Spanish, French and English), the voucher's texts included. The language follows the browser; `?lang=fr` forces it.
- The photos are album covers listed in `PHOTOS` in the same file, with the city written on each print. The first eight fly towards the camera, so they should be smiling faces.
- `regalo/og.jpg` is the preview shown when the link is shared.
- To record the animation as a video for Instagram, TikTok or WhatsApp, see the top of `regalo/record-video.js`
  (needs Node, Playwright and ffmpeg): `node regalo/record-video.js es 9x16` gives `regalo-es-9x16.mp4`.
- The videos' sound is `regalo/audio/soundtrack.m4a` (12.5 s, the same in every language): a Christmas and Andean instrumental
  and sound effects made with ElevenLabs, timed to the animation (the pen sounds play when "For:" is written).
- The home page links to the page until January 2, 2027 (`data-until` on `#promo` in `index.html`).

## "Falta la tuya" video (`video/falta-la-tuya/`)
A 15-second vertical video about one year of photos: one photo turns out to be a pixel of a giant portrait made of hundreds of photos of 2026, and one place in the wall is still empty.
- `python3 video/falta-la-tuya/prepare.py` downloads the photos from the public albums of `YEAR` in `data/albums.json`. To choose the first photo, put it next to the script as `first-photo.jpg`. No photo is committed.
- `python3 -m http.server 8000`, then `node video/falta-la-tuya/record.js es` (or `fr`) records `falta-la-tuya-es.mp4`.
- Texts are in the `TEXT` block of `scene.js`; the portraits and the photos around the frame are at the top of `prepare.py`.
- The figures (47,405 photos, 30 albums, 5 countries in 2026) come from `data/albums.json`; `prepare.py` prints them.
- Cuts are on the beat of `soundtrack.m4a` (103.4 BPM, music and effects made with ElevenLabs).
