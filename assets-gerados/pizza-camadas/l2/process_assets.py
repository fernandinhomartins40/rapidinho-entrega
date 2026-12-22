import json, math
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter, ImageDraw
from scipy import ndimage

ROOT = Path(__file__).resolve().parent
manifest = json.loads((ROOT / 'generation_manifest.json').read_text())
yy, xx = np.indices((1024, 1024))
radius = np.hypot(xx - 512, yy - 512)
disc = radius <= 370
report = []
previews = []
for name, spec in manifest.items():
    image = Image.open(spec['source']).convert('RGBA')
    arr = np.array(image)
    alpha = arr[:, :, 3]
    # The built-in cutout has near-zero alpha noise in its empty areas.
    # Parmesan uses only the clearly isolated shreds, not translucent dust.
    threshold = 180 if name == 'parmesao' else 100
    alpha[alpha < threshold] = 0
    arr[:, :, 3] = alpha
    image = Image.fromarray(arr)
    bbox = image.getbbox()
    cx, cy = (bbox[0] + bbox[2] - 1) / 2, (bbox[1] + bbox[3] - 1) / 2
    sy, sx = np.nonzero(alpha)
    maxr = np.hypot(sx - cx, sy - cy).max()
    scale = 369.5 / maxr
    # Similarity transform preserves every food piece and all spacing.
    result = image.transform((1024, 1024), Image.Transform.AFFINE,
        (1 / scale, 0, cx - 512 / scale, 0, 1 / scale, cy - 512 / scale),
        resample=Image.Resampling.BICUBIC)
    # Adjust whole isolated portions, preserving their photographic surfaces.
    if name != 'parmesao':
        for attempt in range(5):
            a = np.array(result.getchannel('A'))
            coverage = np.count_nonzero(a >= 100) / np.count_nonzero(disc)
            if 0.51 <= coverage <= 0.645:
                break
            factor = math.sqrt(0.60 / coverage)
            labels, count = ndimage.label(a >= 100)
            objects = ndimage.find_objects(labels)
            adjusted = Image.new('RGBA', (1024,1024))
            src = np.array(result)
            for label, slices in enumerate(objects, 1):
                if slices is None:
                    continue
                ys, xs = slices
                patch = src[ys, xs].copy()
                mask = labels[ys,xs] == label
                if np.count_nonzero(mask) < 8:
                    continue
                patch[:,:,3][~mask] = 0
                piece = Image.fromarray(patch)
                w, h = max(1, round(piece.width * factor)), max(1, round(piece.height * factor))
                piece = piece.resize((w,h), Image.Resampling.LANCZOS)
                px, py = round((xs.start+xs.stop-w)/2), round((ys.start+ys.stop-h)/2)
                adjusted.alpha_composite(piece, (px,py))
            ad = np.array(adjusted)
            ad[:,:,3][ad[:,:,3]<8]=0
            ay, ax = np.nonzero(ad[:,:,3])
            extent = np.hypot(ax-512,ay-512).max()
            fit = extent/369.5
            result = Image.fromarray(ad).transform((1024,1024), Image.Transform.AFFINE,
                (fit,0,512-512*fit,0,fit,512-512*fit), resample=Image.Resampling.BICUBIC)
    out = np.array(result)
    out[:, :, 3][~disc] = 0
    out[:, :, 3][out[:, :, 3] < 8] = 0
    out[out[:, :, 3] == 0, :3] = 0
    result = Image.fromarray(out, 'RGBA')
    result.save(ROOT / (name + '.png'))
    a = np.array(result.getchannel('A'))
    max_radius = float(radius[a > 0].max())
    coverage = float(np.count_nonzero(a) / np.count_nonzero(disc))
    assert result.size == (1024, 1024) and result.mode == 'RGBA'
    assert all(result.getpixel(p)[3] == 0 for p in [(0,0),(1023,0),(0,1023),(1023,1023)])
    assert 368 <= max_radius <= 370
    report.append({'file': name + '.png', 'size': [1024,1024], 'max_content_radius': max_radius, 'coverage': coverage})
    print(f'{name}.png | 1024x1024 | radius={max_radius:.3f}px | coverage={coverage:.1%}')
    bg = Image.new('RGBA', result.size, (73,91,109,255))
    bg.alpha_composite(result)
    tile = bg.convert('RGB').resize((320,320))
    ImageDraw.Draw(tile).text((8,8), name, fill='white')
    previews.append(tile)
sheet = Image.new('RGB', (1280,640), 'white')
for i, tile in enumerate(previews):
    sheet.paste(tile, ((i % 4)*320, (i // 4)*320))
sheet.save(ROOT / 'preview.jpg')
(ROOT / 'validation.json').write_text(json.dumps(report, indent=2))
