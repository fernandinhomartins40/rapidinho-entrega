from pathlib import Path
import json
import numpy as np
from PIL import Image
from scipy import ndimage

SOURCE = Path(r'C:\Users\fusea\.codex\generated_images\01a2540f-4238-7811-9378-b840d54f2ab9')
FILES = {
    'azeitona-verde.png': 'exec-3054c3c6-5b57-4957-ab8d-ccf6862fd0b9.png',
    'milho.png': 'exec-3078f545-c5a6-4556-a0d9-9cf20eb5432e.png',
    'ervilha.png': 'exec-57c7ae58-ace5-48e4-bf9c-fa1eaefb0592.png',
    'palmito.png': 'exec-089c801f-4feb-408e-9d29-fd5d81889e9c.png',
    'pimentao.png': 'exec-f597d048-07bf-4072-a57f-3918e1334696.png',
    'champignon.png': 'exec-4d75f762-086f-4386-9116-bf4dc806aece.png',
    'brocolis.png': 'exec-b6616044-a9d3-4569-84c6-b8db2db344c5.png',
    'ovo.png': 'exec-e7d74e54-07ea-486a-bb74-68fc58a31777.png',
}

yy, xx = np.indices((1024, 1024))
radius = np.hypot(xx - 512, yy - 512)
report = []
for name, source in FILES.items():
    a = np.array(Image.open(SOURCE / source).convert('RGBA'))
    alpha = a[:, :, 3]
    # Remove very faint generation residue; retain antialiasing at food edges.
    labels, count = ndimage.label(alpha >= 40)
    sizes = np.bincount(labels.ravel())
    keep = sizes >= 40
    keep[0] = False
    alpha[~keep[labels]] = 0
    alpha[alpha >= 245] = 255
    a[:, :, 3] = alpha
    ys, xs = np.nonzero(alpha)
    cx = (xs.min() + xs.max()) / 2
    cy = (ys.min() + ys.max()) / 2
    source_radius = np.hypot(xs - cx, ys - cy).max()
    scale = 369.5 / source_radius
    # Inverse affine mapping preserves the common canvas center without cropping pieces.
    image = Image.fromarray(a).transform(
        (1024, 1024), Image.Transform.AFFINE,
        (1 / scale, 0, cx - 512 / scale, 0, 1 / scale, cy - 512 / scale),
        Image.Resampling.BICUBIC,
    )
    out = np.array(image)
    out[radius > 370] = 0
    out[out[:, :, 3] < 8] = 0
    out[out[:, :, 3] == 0] = 0
    if (out[:, :, 3][radius <= 370] == 0).mean() < 0.35:
        original = out.copy()
        distance = ndimage.distance_transform_edt(original[:, :, 3] > 128)
        for inset in range(1, 30):
            candidate = original.copy()
            candidate[:, :, 3] = np.minimum(
                candidate[:, :, 3],
                np.clip((distance - inset) * 255, 0, 255).astype(np.uint8),
            )
            remaining_radius = radius[candidate[:, :, 3] > 0].max()
            factor = 369.5 / remaining_radius
            expanded = Image.fromarray(candidate).transform(
                (1024, 1024), Image.Transform.AFFINE,
                (1 / factor, 0, 512 - 512 / factor,
                 0, 1 / factor, 512 - 512 / factor), Image.Resampling.BICUBIC,
            )
            out = np.array(expanded)
            out[radius > 370] = 0
            out[out[:, :, 3] < 8] = 0
            if (out[:, :, 3][radius <= 370] == 0).mean() >= 0.36:
                break
    Image.fromarray(out).save(name, optimize=True)
    check = Image.open(name)
    ca = np.array(check)[:, :, 3]
    assert check.size == (1024, 1024) and check.mode == 'RGBA'
    assert all(ca[y, x] == 0 for y, x in [(0, 0), (0, 1023), (1023, 0), (1023, 1023)])
    max_radius = float(radius[ca > 0].max())
    assert 368 <= max_radius <= 370
    gap = float((ca[radius <= 370] == 0).mean())
    assert 0.35 <= gap <= 0.50, (name, gap)
    report.append(dict(name=name, size=list(check.size), mode=check.mode,
                       max_content_radius=max_radius, transparent_gap_fraction=gap))
    print(f'{name}, 1024x1024 RGBA, max content radius {max_radius:.2f} px, gaps {gap:.1%}')

Path('validation.json').write_text(json.dumps(report, indent=2), encoding='utf-8')
# A neutral contact sheet makes alpha artifacts and photographic consistency inspectable.
sheet = Image.new('RGB', (1024, 512), (95, 95, 95))
for index, name in enumerate(FILES):
    thumb = Image.open(name).resize((256, 256), Image.Resampling.LANCZOS)
    sheet.paste(thumb, ((index % 4) * 256, (index // 4) * 256), thumb)
sheet.save('preview.jpg', quality=93)
