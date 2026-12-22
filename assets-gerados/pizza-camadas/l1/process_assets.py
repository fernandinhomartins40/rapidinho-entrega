from pathlib import Path
import json
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi

ROOT = Path(__file__).resolve().parent
SOURCE = Path(r'C:\Users\fusea\.codex\generated_images\01a2540f-36be-7c41-a8b4-e95abda3c69a')
FILES = [
    ('massa-tradicional', 'BASE', 'fb60767d-b27f-4134-a518-11e006447297'),
    ('massa-fina', 'BASE', 'f100a67e-ee55-43f3-98d1-0e26ad8e69e6'),
    ('borda-catupiry', 'BORDA', 'de5f3220-5410-4d09-b2b9-ef7c6cc47963'),
    ('borda-cheddar', 'BORDA', '1e330592-b02f-48b5-82f0-2c757b849106'),
    ('borda-chocolate', 'BORDA', '5fc4f5b7-5748-4e31-8eca-0d4be54e936a'),
    ('molho-tomate', 'COBERTURA', '6cf6e8b6-9344-44ff-b12f-ac0704656799'),
    ('chocolate', 'COBERTURA', 'f8339c18-987d-49e1-8ae8-82bfb5d3fe23'),
    ('mussarela', 'COBERTURA', '5e3cfd21-9db9-4d54-836e-82ec28860686'),
]

yy, xx = np.mgrid[:1024, :1024]
radius = np.hypot(xx - 512, yy - 512)
angle = np.mod(np.arctan2(yy - 512, xx - 512), 2*np.pi)
theta = np.arange(4096) * (2*np.pi/4096)
reports = []

for name, kind, source_id in FILES:
    src = np.array(Image.open(SOURCE / f'exec-{source_id}.png').convert('RGBA'))
    # Ignore detached generated crumbs when identifying the food silhouette.
    labels, _ = ndi.label(src[:, :, 3] > 200)
    counts = np.bincount(labels.ravel())
    counts[0] = 0
    solid = labels == counts.argmax()
    sy, sx = np.nonzero(solid)
    cx, cy = (sx.min()+sx.max())/2, (sy.min()+sy.max())/2
    rr = np.arange(0, min(src.shape[:2])*.72, .5)
    rays = ndi.map_coordinates(solid.astype(float),
        [cy + np.sin(theta[:, None])*rr, cx + np.cos(theta[:, None])*rr],
        order=0, mode='constant') > .5
    outer = np.max(np.where(rays, rr, 0), axis=1)
    inner = np.min(np.where(rays, rr, np.inf), axis=1)
    outer = ndi.median_filter(outer, size=9, mode='wrap') - 2
    inner = ndi.median_filter(inner, size=9, mode='wrap') + 2
    tidx = angle * len(theta)/(2*np.pi)
    rout = ndi.map_coordinates(outer, [tidx], order=1, mode='grid-wrap')
    if kind == 'BORDA':
        rin = ndi.map_coordinates(inner, [tidx], order=1, mode='grid-wrap')
        source_r = rin + np.clip((radius-380)/60, 0, 1)*(rout-rin)
        alpha = np.minimum(np.clip((440-radius)/.8, 0, 1),
                           np.clip((radius-380)/.8, 0, 1))
        alpha[(radius == 440) | (radius == 380)] = 1/255
        alpha[(radius > 440) | (radius < 380)] = 0
    elif kind == 'BASE':
        source_r = radius/440*rout
        alpha = np.clip((440-radius)/.65, 0, 1)
        alpha[radius == 440] = 1/255
        alpha[radius > 440] = 0
    else:
        # Small smooth organic deviations around the shared nominal 380px radius.
        edge = 380 + 1.1*np.sin(13*angle+.6) + .8*np.sin(23*angle+1.3) + .5*np.sin(37*angle)
        source_r = radius/edge*rout
        alpha = np.clip((edge-radius)/.9, 0, 1)
        if name == 'mussarela':
            alpha *= .78 + .22*np.clip((edge-radius)/7, 0, 1)
        alpha[radius > 385] = 0
    # Extend RGB from opaque source pixels before resampling to prevent matte fringes.
    nearest = ndi.distance_transform_edt(~solid, return_distances=False, return_indices=True)
    rgb = src[:, :, :3].copy()
    rgb[~solid] = rgb[nearest[0][~solid], nearest[1][~solid]]
    coords = [cy + np.sin(angle)*source_r, cx + np.cos(angle)*source_r]
    out = np.zeros((1024, 1024, 4), dtype=np.uint8)
    for ch in range(3):
        out[:, :, ch] = np.clip(ndi.map_coordinates(rgb[:, :, ch].astype(float), coords,
                                    order=1, mode='nearest'), 0, 255).astype(np.uint8)
    out[:, :, 3] = np.rint(alpha*255).astype(np.uint8)
    out[out[:, :, 3] == 0, :3] = 0
    path = ROOT / f'{name}.png'
    Image.fromarray(out).save(path, optimize=True)
    with Image.open(path) as check:
        a = np.array(check.getchannel('A'))
        occupied = a > 0
        rmax = float(radius[occupied].max())
        rmin = float(radius[occupied].min())
        assert check.size == (1024, 1024) and check.mode == 'RGBA'
        assert all(a[y, x] == 0 for y, x in [(0,0),(0,1023),(1023,0),(1023,1023)])
        assert abs(rmax-440) < .01 if kind != 'COBERTURA' else 379 <= rmax <= 385
        if kind == 'BORDA':
            assert rmin >= 380 and np.all(a[radius < 380] == 0)
        if kind == 'BASE':
            assert np.all(a[radius <= 439] == 255)
        reports.append(dict(name=path.name, size=list(check.size), mode=check.mode,
                            kind=kind, max_content_radius=rmax, min_content_radius=rmin))
    print(f'{path.name}, 1024x1024, max content radius {rmax:.2f} px')

(ROOT/'verification.json').write_text(json.dumps(reports, indent=2), encoding='utf-8')
# Review sheet includes individual transparency and two actual layer stacks.
sheet = Image.new('RGB', (1600, 1200), '#dddddd')
draw = ImageDraw.Draw(sheet)
for idx, (name, _, _) in enumerate(FILES):
    tile = Image.new('RGBA', (400,400), '#eeeeee')
    tile.alpha_composite(Image.open(ROOT/f'{name}.png').resize((380,380), Image.Resampling.LANCZOS), (10,0))
    sheet.paste(tile.convert('RGB'), ((idx%4)*400,(idx//4)*400))
    draw.text(((idx%4)*400+12,(idx//4)*400+380), name, fill='#222222')
for idx, layers in enumerate([
    ['massa-tradicional','molho-tomate','mussarela','borda-catupiry'],
    ['massa-fina','chocolate','borda-chocolate']]):
    stack = Image.new('RGBA', (1024,1024))
    for layer in layers:
        stack = Image.alpha_composite(stack, Image.open(ROOT/f'{layer}.png'))
    sheet.paste(stack.resize((380,380),Image.Resampling.LANCZOS), (idx*400+10,800),
                stack.resize((380,380),Image.Resampling.LANCZOS))
draw.text((15,1180), 'Stack: traditional + tomato + mozzarella + catupiry', fill='#222222')
draw.text((415,1180), 'Stack: thin + chocolate + chocolate rim', fill='#222222')
sheet.save(ROOT/'preview.jpg', quality=92)
