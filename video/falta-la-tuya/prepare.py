"""Prepares the photos of the "Falta la tuya" video: python3 prepare.py  (needs Pillow, numpy and curl)

Reads the public albums listed in data/albums.json, downloads each cover in high resolution and five other
photos per album, and packs them into assets/ as raw texture layers for scene.js. Nothing in assets/ or
photos/ is committed.
"""
import json, os, re, subprocess
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
os.chdir(HERE)
for d in ('photos/hi', 'photos/th', 'assets'):
    os.makedirs(d, exist_ok=True)
albums = json.load(open('../../data/albums.json'))

# The first photo of the video, then the three giant portraits.
HERO = '2026-05-lausanne'
PORTRAITS = ['2025-10-barcelona-dia-de-la-hispanidad', '2019-03-carnaval-de-oruro-2019', '2026-09-paris-fete-de-la-banane']
# Large photos: they fly closest to the camera and hang around the empty frame, in this order.
LARGE = [
    '2026-05-lausanne', '2025-10-barcelona-dia-de-la-hispanidad', '2025-07-carnaval-tropical-de-paris',
    '2026-08-madrid-urkupina-29', '2026-09-paris-carnaval-de-l-outre-mer', '2026-07-paris-carnaval-tropical',
    '2026-03-london-monday-nicole', '2026-10-barcelona-dia-de-la-hispanidad', '2026-10-madrid-dia-de-la-hispanidad',
    '2025-08-madrid-urkupina-dia-1', '2026-02-madrid-sabado', '2026-03-london-saturday',
    '2026-05-bay-area-ss-cocha-park-photoshoot', '2026-05-kantuta-photoshoot', '2026-07-madrid-urkupina-22',
    '2026-07-paris-morenada', '2026-08-madrid-urkupina-23', '2026-09-paris-fete-de-la-banane',
    '2024-08-madrid', '2025-09-paris-fete-de-la-banane', '2026-07-barcelona-concurso-palera-duo',
    '2026-07-barcelona-miski-tikas', '2024-12-barcelona-concurso-caporales-tinku', '2019-03-carnaval-de-oruro-2019',
    '2025-05-san-leandro-kantuta', '2024-08-kantuta-usa-dc', '2025-06-carnaval-de-sarcelle',
    '2025-08-bicentenario-paris', '2025-08-madrid-urkupina-dia-2', '2025-09-paris-fete-de-cochabamba',
    '2026-01-ekeko-paris', '2026-03-paris-fete-du-mais', '2026-05-san-francisco-carnaval',
    '2026-09-valencia-urkupina', '2023-07-zomercarnaval-rotterdam', '2023-12-virgen-de-urkupina-paris',
    '2024-03-preshow-milena-warthon', '2025-02-paris-nouvel-an-chinois-tkss', '2025-03-oruro-carnaval',
    '2025-07-paris-shooting-tour-eiffel-sucre', '2023-05-berlin-karneval-der-kulturen', '2024-09-kantutausa-sf-palace-of-fine-art',
    '2025-02-oruro-ultimo-convite', '2025-03-cochabamba-corso-de-corso', '2025-05-paris-foire-de-paris',
    '2025-05-san-francisco-carnaval-other-groups', '2025-06-carnaval-de-outre-mer-presentation-pre-carnaval', '2025-10-la-cigale-kalamarka',
    '2025-12-navidena', '2026-04-san-simon-la-paz-studio', '2026-07-barcelona-tinkus-tiataco-usa',
    '2022-07-carnaval-tropical-2022-hors-ss', '2023-02-oruro-v2', '2023-07-carnaval-tropical-de-paris',
    '2024-03-saint-ouen',
]
# Samples left out of the mosaic: video thumbnails, objects, children, dark photos.
SKIP = {
    '2019-03-carnaval-de-oruro-2019__0', '2019-08-fiesta-national-de-bolivia-2019__4', '2021-01-san-simon-la-paz__0',
    '2021-01-san-simon-la-paz__1', '2021-01-san-simon-la-paz__2', '2021-02-san-simon-la-paz-paris-2021-02-07__1',
    '2021-02-san-simon-la-paz-paris-2021-02-07__2', '2021-07-fete-de-la-paz-2021__1', '2021-08-berlin__2',
    '2021-08-berlin__3', '2021-09-festival-tropical-de-paris__0', '2022-12-3eme-rencontre-mondiale-de-caporales-paris-france__0',
    '2023-02-oruro-v2__2', '2024-02-saya-la-paz__0', '2024-02-saya-la-paz__1',
    '2024-02-saya-la-paz__2', '2024-02-saya-la-paz__3', '2024-02-saya-la-paz__4',
    '2024-08-urkupina-bergamo__2', '2024-08-urkupina-milan__3', '2024-09-zon-proyeccion-san-francisco__3',
    '2024-12-barcelona-concurso-caporales-tinku__0', '2024-12-barcelona-concurso-caporales-tinku__3', '2025-02-cochabamba-bautismo__2',
    '2025-02-cochabamba-bautismo__3', '2025-02-cochabamba-bautismo__4', '2025-04-open-house-la-paz__4',
    '2025-05-san-francisco-carnaval-kantuta__4', '2025-05-ss-la-paz-germany__0', '2025-05-ss-la-paz-germany__1',
    '2025-05-ss-la-paz-germany__2', '2025-06-san-simon-cocha-sarcelle__0', '2025-07-paris-shooting-tour-eiffel-sucre__0',
    '2025-07-paris-shooting-tour-eiffel-sucre__1', '2025-07-paris-shooting-tour-eiffel-sucre__2', '2025-07-paris-shooting-tour-eiffel-sucre__3',
    '2025-12-christmas-in-paris-sansimon__0', '2025-12-christmas-in-paris-sansimon__1', '2025-12-christmas-in-paris-sansimon__2',
    '2025-12-christmas-in-paris-sansimon__3', '2025-12-christmas-in-paris-sansimon__4', '2026-02-paris-nouvel-an-chinois__4',
    '2026-04-san-simon-la-paz-studio__0', '2026-04-san-simon-la-paz-studio__2', '2026-07-barcelona-concurso-palera-duo__0',
    '2026-07-barcelona-concurso-palera-duo__2', '2026-08-madrid-urkupina-23__2', '2026-09-velada-cena-valencia-urkupina-2026__0',
    '2026-09-velada-cena-valencia-urkupina-2026__1', '2026-09-velada-cena-valencia-urkupina-2026__2',
}


def curl(url, out):
    if os.path.exists(out) and os.path.getsize(out) > 1500:
        return True
    r = subprocess.run(['curl', '-sSL', '-m', '60', '--retry', '2', '-o', out, '-w', '%{http_code}', url], capture_output=True, text=True)
    return r.stdout.strip() == '200'


def album(a):
    page = f"photos/{a['id']}.html"
    if not curl(a['link'], page):
        return []
    html = open(page, errors='ignore').read()
    os.remove(page)
    cover = re.search(r'og:image" content="(https://lh3[^"=]+)', html)
    seen, photos = set(), []
    for url, w, h in re.findall(r'\["(https://lh3\.googleusercontent\.com/pw/[^"=]+)",(\d+),(\d+)', html):
        if url not in seen:
            seen.add(url)
            if int(w) > 1000 and int(h) > 1000:
                photos.append(url)
    jobs = [(cover.group(1) + '=w1600-h1600', f"photos/hi/{a['id']}.jpg")] if cover else []
    step = max(1, len(photos) // 5)  # spread over the album
    return jobs + [(u + '=w320-h320-p', f"photos/th/{a['id']}__{k}.jpg") for k, u in enumerate(photos[::step][:5])]


def print45(im):  # prints are 4:5
    w = im.height * 0.8
    if w > im.width:
        h = im.width / 0.8
        top = (im.height - h) / 2
        return im.crop((0, int(top), im.width, int(top + h)))
    x = (im.width - w) / 2
    return im.crop((int(x), 0, int(x + w), im.height))


def cover(name):
    return Image.open(f'photos/hi/{name}.jpg').convert('RGB')


if __name__ == '__main__':
    with ThreadPoolExecutor(4) as pool:
        jobs = [j for found in pool.map(album, albums) for j in found]
    with ThreadPoolExecutor(6) as pool:
        print(sum(pool.map(lambda j: curl(*j), jobs)), 'of', len(jobs), 'photos')
    small = []
    for f in sorted(os.listdir('photos/th')):
        if f[:-4] not in SKIP:
            im = Image.open(f'photos/th/{f}').convert('RGB').resize((320, 320), Image.LANCZOS)
            small.append(np.asarray(im.crop((32, 0, 288, 320)).convert('RGBA')))
    np.stack(small).tofile('assets/a.bin')
    large = [np.asarray(print45(cover(n)).resize((512, 640), Image.LANCZOS).convert('RGBA')) for n in LARGE]
    np.stack(large).tofile('assets/b.bin')
    print45(cover(HERO)).save('assets/hero.jpg', quality=95)
    for k, n in enumerate(PORTRAITS):
        cover(n).save(f'assets/p{k + 1}.jpg', quality=95)
    json.dump({'a': len(small), 'b': len(large)}, open('assets/meta.json', 'w'))
    print(len(small), 'small and', len(large), 'large photos packed')
