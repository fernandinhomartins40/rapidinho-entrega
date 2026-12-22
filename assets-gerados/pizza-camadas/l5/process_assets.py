from pathlib import Path
import json
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

SOURCE = Path(r'C:\Users\fusea\.codex\generated_images\01a2540f-4581-7c52-8848-19ae9df05abf')
FILES = {
    'rucula.png': '7fba5641-4bad-4434-bca8-97407b43e5ef',
    'manjericao.png': '6f7d6378-5f3f-4e5d-9251-d066154504ea',
    'oregano.png': '16a1a222-53c9-4b4e-a4e5-a2e41f0f6c22',
    'tomate-seco.png': '4166f7e3-62a7-454c-99e2-575ef2b8e51e',
    'morango.png': '7fc0025e-4260-464d-b25b-58ba908dec9a',
    'banana-canela.png': '57f655a5-ac93-4d33-a8cc-74b04e12d9d9',
    'leite-condensado.png': '9affebe9-bf8d-4eee-9042-de6f93721c58',
    'confeti.png': 'f8d0ce3a-1c36-495c-87d6-bf37e1ab8380',
}

yy, xx = np.indices((1024, 1024))
radius = np.hypot(xx - 512, yy - 512)
reports = []
preview = Image.new('RGB', (1024, 512), '#c7c2b8')
for index, (name, source_id) in enumerate(FILES.items()):
    original = Image.open(SOURCE / f'exec-{source_id}.png').convert('RGBA')
    data = np.array(original)
    # Remove near-transparent generation residue, preserving real edge alpha.
    data[data[:, :, 3] < 32] = 0
    sy, sx = np.nonzero(data[:, :, 3])
    cx = (sx.min() + sx.max()) / 2
    cy = (sy.min() + sy.max()) / 2
    source_radius = np.hypot(sx - cx, sy - cy).max()
    cleaned = Image.fromarray(data)
    scale = 369.0 / source_radius
    result = cleaned.transform(
        (1024, 1024), Image.Transform.AFFINE,
        (1 / scale, 0, cx - 512 / scale, 0, 1 / scale, cy - 512 / scale),
        resample=Image.Resampling.BICUBIC,
    )
    final = np.array(result)
    final[(final[:, :, 3] < 8) | (radius > 370)] = 0
    result = Image.fromarray(final, 'RGBA')
    if name in ('morango.png', 'banana-canela.png'):
        labels, count = ndimage.label(final[:, :, 3] > 0)
        pieces = []
        for label_id, bounds in enumerate(ndimage.find_objects(labels), 1):
            if bounds is None:
                continue
            selected = labels[bounds] == label_id
            if selected.sum() < 100:
                continue
            crop = final[bounds].copy()
            crop[~selected] = 0
            by, bx = bounds
            pieces.append((Image.fromarray(crop), (bx.start+bx.stop-1)/2, (by.start+by.stop-1)/2))

        def arrange(factor):
            canvas = Image.new('RGBA', (1024,1024))
            for piece, px, py in pieces:
                w, h = (max(1,round(d*factor)) for d in piece.size)
                piece = piece.resize((w,h), Image.Resampling.LANCZOS)
                pa = np.array(piece)[:,:,3]
                py2, px2 = np.nonzero(pa >= 8)
                dx, dy = px2-(w-1)/2, py2-(h-1)/2
                # Move boundary pieces inward without cutting any fruit.
                for _ in range(20):
                    far = np.hypot(dx+px-512, dy+py-512).max()
                    if far <= 368:
                        break
                    distance = np.hypot(px-512,py-512)
                    reduction = max(0, 1-(far-367)/max(distance,1))
                    px,py = 512+(px-512)*reduction,512+(py-512)*reduction
                canvas.alpha_composite(piece,(round(px-(w-1)/2),round(py-(h-1)/2)))
            ar = np.array(canvas)
            ar[(ar[:,:,3]<8)|(radius>370)] = 0
            ay,ax = np.nonzero(ar[:,:,3])
            extent = radius[ar[:,:,3]>0].max()
            ratio = 369/extent
            canvas = Image.fromarray(ar).transform((1024,1024),Image.Transform.AFFINE,
                (1/ratio,0,512-512/ratio,0,1/ratio,512-512/ratio),resample=Image.Resampling.BICUBIC)
            ar=np.array(canvas)
            ar[(ar[:,:,3]<8)|(radius>370)]=0
            return Image.fromarray(ar), (ar[:,:,3][radius<=370]/255).mean()

        low, high = 1.0, 1.8
        for _ in range(10):
            factor = (low+high)/2
            result, area = arrange(factor)
            if area < .57:
                low=factor
            else:
                high=factor
        assert .50 <= area <= .65, (name, area)
    result.save(name, optimize=True)
    check = Image.open(name)
    a = np.array(check)[:, :, 3]
    maximum = float(radius[a > 0].max())
    assert check.size == (1024, 1024) and check.mode == 'RGBA'
    assert all(a[y, x] == 0 for x, y in [(0,0),(1023,0),(0,1023),(1023,1023)])
    assert 367 <= maximum <= 370, (name, maximum)
    coverage = float((a[radius <= 370] / 255).mean())
    reports.append(dict(name=name, size=list(check.size), mode=check.mode,
                        max_content_radius=round(maximum, 3), coverage=round(coverage, 4)))
    tile = Image.new('RGBA', (1024,1024), '#c7c2b8')
    tile.alpha_composite(result)
    tile = tile.convert('RGB').resize((256,256), Image.Resampling.LANCZOS)
    ImageDraw.Draw(tile).text((6,6), name, fill='black')
    preview.paste(tile, ((index % 4)*256, (index // 4)*256))
    print(f'{name}, 1024x1024, max content radius {maximum:.3f} px; coverage {coverage:.1%}')
preview.save('verification-preview.jpg', quality=93)
Path('verification.json').write_text(json.dumps(reports, indent=2), encoding='utf-8')
