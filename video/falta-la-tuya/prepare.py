"""Prepares the photos of the "Falta la tuya" video: python3 prepare.py  (needs Pillow, numpy and curl)

Reads the public albums of YEAR listed in data/albums.json, downloads about 25 photos of each and packs them
into assets/ as raw texture layers for scene.js. Photos are named album__index (index in the album page) or by
the album alone for its cover. The first photo of the video is first-photo.jpg, next to this file, when it
exists. Nothing in assets/ or photos/, nor first-photo.jpg, is committed.
"""
import json, os, re, subprocess
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
os.chdir(HERE)
for d in ('photos/small', 'photos/large', 'assets'):
    os.makedirs(d, exist_ok=True)

YEAR = '2026'
PER_ALBUM = 26
FIRST = '2026-10-barcelona-dia-de-la-hispanidad'     # used when first-photo.jpg is missing
PORTRAITS = ['2026-03-london-monday-nicole', '2026-05-san-francisco-carnaval__265', '2026-09-paris-fete-de-la-banane']
# Albums without dance photos.
NO_DANCE = {'2026-02-paris-nouvel-an-chinois', '2026-09-velada-cena-valencia-urkupina-2026', '2026-01-luciel-izumi'}
# Large photos: they fly closest to the camera and hang around the empty frame, in this order.
LARGE = [
    '2026-08-madrid-urkupina-29', '2026-09-paris-carnaval-de-l-outre-mer', '2026-07-paris-carnaval-tropical',
    '2026-02-madrid-sabado', '2026-03-london-saturday', '2026-10-madrid-dia-de-la-hispanidad',
    '2026-05-bay-area-ss-cocha-park-photoshoot__011', '2026-02-madrid-sabado__057', '2026-07-paris-morenada__114',
    '2026-02-madrid-sabado__276', '2026-10-barcelona-dia-de-la-hispanidad__209', '2026-04-foire-de-paris__113',
    '2026-08-madrid-urkupina-29__034', '2026-03-london-saturday__138', '2026-10-barcelona-dia-de-la-hispanidad__034',
    '2026-07-madrid-urkupina-22__219', '2026-03-london-stpatrick-parade__243', '2026-09-paris-carnaval-de-l-outre-mer__069',
    '2026-08-madrid-urkupina-29__023', '2026-03-london-stpatrick-parade__069', '2026-05-bay-area-ss-cocha-park-photoshoot',
    '2026-07-madrid-urkupina-22', '2026-07-paris-morenada', '2026-08-madrid-urkupina-23',
    '2026-07-barcelona-concurso-palera-duo', '2026-07-barcelona-miski-tikas', '2026-01-ekeko-paris',
    '2026-05-san-francisco-carnaval', '2026-09-valencia-urkupina', '2026-03-paris-fete-du-mais',
    '2026-05-lausanne', '2026-03-london-stpatrick-parade', '2026-05-lausanne__173',
    '2026-10-barcelona-dia-de-la-hispanidad__278', '2026-09-paris-fete-de-la-banane__023', '2026-03-london-stpatrick-parade__081',
    '2026-07-madrid-urkupina-22__046', '2026-07-paris-carnaval-tropical__289', '2026-09-valencia-urkupina__185',
    '2026-08-madrid-urkupina-29__162', '2026-03-london-stpatrick-parade__011', '2026-10-madrid-dia-de-la-hispanidad__011',
    '2026-07-paris-morenada__057', '2026-04-foire-de-paris__046', '2026-09-valencia-urkupina__255',
    '2026-08-madrid-urkupina-29__231', '2026-05-san-francisco-carnaval__011', '2026-10-madrid-dia-de-la-hispanidad__092',
    '2026-03-paris-fete-du-mais__080', '2026-09-valencia-urkupina__000', '2026-03-london-stpatrick-parade__254',
    '2026-10-barcelona-dia-de-la-hispanidad__104', '2026-03-london-stpatrick-parade__150', '2026-05-lausanne__023',
    '2026-09-paris-fete-de-la-banane__046', '2026-10-barcelona-dia-de-la-hispanidad__000', '2026-10-madrid-dia-de-la-hispanidad__196',
    '2026-08-madrid-urkupina-23__232', '2026-07-barcelona-miski-tikas__161', '2026-10-madrid-dia-de-la-hispanidad__081',
    '2026-08-madrid-urkupina-29__127',
]
# Left out of the mosaic: video thumbnails, objects, children, very dark photos.
SKIP = {
    '2026-01-ekeko-paris__230', '2026-04-foire-de-paris__015', '2026-04-foire-de-paris__025',
    '2026-04-foire-de-paris__056', '2026-04-foire-de-paris__067', '2026-05-bay-area-ss-cocha-park-photoshoot__115',
    '2026-05-bay-area-ss-cocha-park-photoshoot__127', '2026-05-bay-area-ss-cocha-park-photoshoot__138', '2026-05-kantuta-photoshoot__011',
    '2026-05-san-francisco-carnaval__276', '2026-07-barcelona-tinkus-tiataco-usa__000', '2026-07-madrid-urkupina-22__000',
    '2026-07-madrid-urkupina-22__057', '2026-07-paris-llajtaymanta__018', '2026-07-paris-llajtaymanta__024',
    '2026-07-paris-llajtaymanta__030', '2026-07-paris-llajtaymanta__061', '2026-07-paris-llajtaymanta__116',
    '2026-07-paris-llajtaymanta__134', '2026-07-paris-llajtaymanta__140', '2026-07-paris-llajtaymanta__146',
    '2026-07-paris-llajtaymanta__152', '2026-09-paris-fete-de-la-banane__265', '2026-10-madrid-dia-de-la-hispanidad__069',
}


def curl(url, out):
    if os.path.exists(out) and os.path.getsize(out) > 1500:
        return True
    r = subprocess.run(['curl', '-sSL', '-m', '60', '--retry', '2', '-o', out, '-w', '%{http_code}', url], capture_output=True, text=True)
    return r.stdout.strip() == '200'


def album(a):
    """The cover and the photos of an album page: {'album': url, 'album__000': url, ...}"""
    page = f"photos/{a['id']}.html"
    if not curl(a['link'], page):
        raise SystemExit(f"cannot read {a['id']}")
    html = open(page, errors='ignore').read()
    os.remove(page)
    found = {a['id']: re.search(r'og:image" content="(https://lh3[^"=]+)', html).group(1)}
    seen, k = set(), 0
    for url, w, h in re.findall(r'\["(https://lh3\.googleusercontent\.com/pw/[^"=]+)",(\d+),(\d+)', html):
        if url not in seen:
            seen.add(url)
            if int(w) > 900 and int(h) > 900:
                found[f"{a['id']}__{k:03d}"] = url
                k += 1
    return found


def first_photo():
    """4:5, sharpened after enlarging: it fills the screen at the start."""
    im = Image.open('first-photo.jpg' if os.path.exists('first-photo.jpg') else f'photos/large/{FIRST}.jpg').convert('RGB')
    w = min(im.width, im.height * 0.8) * 0.987
    x = (im.width - w) / 2 + im.width * 0.0065
    im = im.crop((int(x), 0, int(x + w), int(w / 0.8)))
    return im.resize((2132, 2664), Image.LANCZOS).filter(ImageFilter.UnsharpMask(1.6, 45, 2))


if __name__ == '__main__':
    albums = [a for a in json.load(open('../../data/albums.json')) if a['date'].startswith(YEAR)]
    with ThreadPoolExecutor(4) as pool:
        urls = {k: v for found in pool.map(album, albums) for k, v in found.items()}
    small = []
    for a in albums:
        if a['id'] in NO_DANCE:
            continue
        names = [n for n in urls if n.startswith(a['id'] + '__')]
        step = max(1, len(names) / PER_ALBUM)  # spread over the album
        small += [names[int(k * step)] for k in range(min(PER_ALBUM, len(names)))]
    small = sorted(n for n in small if n not in SKIP)
    # -p lets Google Photos crop around the faces
    jobs = [(urls[n] + '=w256-h320-p', f'photos/small/{n}.jpg') for n in small]
    jobs += [(urls[n] + '=w512-h640-p', f'photos/large/{n}-print.jpg') for n in LARGE]
    jobs += [(urls[n] + '=w1800-h1800', f'photos/large/{n}.jpg') for n in PORTRAITS + [FIRST]]
    with ThreadPoolExecutor(8) as pool:
        print(sum(pool.map(lambda j: curl(*j), jobs)), 'of', len(jobs), 'photos')

    def layers(files, size, out):
        np.stack([np.asarray(Image.open(f).convert('RGB').resize(size, Image.LANCZOS).convert('RGBA')) for f in files]).tofile(out)
    layers([f'photos/small/{n}.jpg' for n in small], (256, 320), 'assets/a.bin')
    layers([f'photos/large/{n}-print.jpg' for n in LARGE], (512, 640), 'assets/b.bin')
    first_photo().save('assets/hero.jpg', quality=94)
    for k, n in enumerate(PORTRAITS):
        Image.open(f'photos/large/{n}.jpg').convert('RGB').save(f'assets/p{k + 1}.jpg', quality=95)
    json.dump({'a': len(small), 'b': len(LARGE)}, open('assets/meta.json', 'w'))
    print(YEAR, sum(a['photos'] or 0 for a in albums), 'photos', len(albums), 'albums', len({a['country'] for a in albums}), 'countries')
