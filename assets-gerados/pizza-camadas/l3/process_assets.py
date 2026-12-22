from pathlib import Path
import json
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent
SOURCE = Path('C:/Users/fusea/.codex/generated_images/01a2540f-3d65-7722-b951-0a2bace61fd4')
FILES = {
    'frango-desfiado.png': 'exec-088ece8c-c5b3-4714-bdf9-819c40de3202.png',
    'pepperoni.png': 'exec-ce17fd81-7dd8-4cc3-b4c7-db8b328d3617.png',
    'carne-seca.png': 'exec-0d22180e-a4b6-4702-b5fd-bf9750078540.png',
    'lombo.png': 'exec-603a91b8-98d1-40ed-8f79-75118d4bf2e3.png',
    'atum.png': 'exec-2d7e2fbb-1ad6-4df0-9b98-f66da68eb3da.png',
    'cebola.png': 'exec-5ead4eb2-bb76-4835-927f-83ff76aaa965.png',
    'tomate.png': 'exec-48b92f58-c57f-4452-ae60-f698d37b44b9.png',
    'azeitona-preta.png': 'exec-2be26f28-5016-4e12-af7a-47890cb4e102.png',
}
yy, xx = np.indices((1024, 1024))
radius = np.hypot(xx - 512, yy - 512)
report = []
for name, source in FILES.items():
    im = Image.open(SOURCE / source).convert('RGBA')
    arr = np.array(im)
    # Remove almost invisible alpha dust before calculating the food bounds.
    arr[arr[:, :, 3] < 16] = 0
    sy, sx = np.nonzero(arr[:, :, 3])
    cx = (sx.min() + sx.max()) / 2
    cy = (sy.min() + sy.max()) / 2
    source_radius = np.hypot(sx - cx, sy - cy).max()
    scale = 369.5 / source_radius
    # One uniform affine transform preserves the ingredient shapes.
    im = Image.fromarray(arr).transform(
        (1024, 1024), Image.Transform.AFFINE,
        (1 / scale, 0, cx - 512 / scale, 0, 1 / scale, cy - 512 / scale),
        Image.Resampling.BICUBIC,
    )
    arr = np.array(im)
    arr[(radius > 370) | (arr[:, :, 3] < 4)] = 0
    Image.fromarray(arr).save(ROOT / name, optimize=True)
    check = Image.open(ROOT / name)
    alpha = np.array(check.getchannel('A'))
    max_radius = float(radius[alpha > 0].max())
    assert check.size == (1024, 1024) and check.mode == 'RGBA'
    assert all(alpha[y, x] == 0 for x, y in [(0, 0), (1023, 0), (0, 1023), (1023, 1023)])
    assert 368 <= max_radius <= 370
    gaps = 1 - float((alpha[radius <= 370] / 255).mean())
    report.append({'name': name, 'size': list(check.size), 'mode': check.mode,
                   'max_content_radius': round(max_radius, 3), 'transparent_gap_fraction': round(gaps, 4)})
    print(f'{name}, 1024x1024, max content radius {max_radius:.3f} px; gaps {gaps:.1%}')
(ROOT / 'validation.json').write_text(json.dumps(report, indent=2), encoding='utf-8')

# Preview on a neutral gray background, keeping deliverable alpha untouched.
sheet = Image.new('RGB', (1024, 512), '#777777')
for i, name in enumerate(FILES):
    tile = Image.open(ROOT / name).resize((256, 256), Image.Resampling.LANCZOS)
    sheet.paste(tile, ((i % 4) * 256, (i // 4) * 256), tile)
sheet.save(ROOT / 'preview.jpg')
