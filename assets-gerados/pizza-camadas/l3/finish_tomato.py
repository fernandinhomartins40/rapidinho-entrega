from pathlib import Path
import json
import numpy as np
from PIL import Image

root = Path(__file__).resolve().parent
im = Image.open(root / 'tomate.png').convert('RGBA')
piece = im.crop((478, 168, 628, 328))
for center, angle in [((656, 556), 73), ((428, 656), 157)]:
    rotated = piece.rotate(angle, resample=Image.Resampling.BICUBIC, expand=True)
    im.alpha_composite(rotated, (center[0]-rotated.width//2, center[1]-rotated.height//2))
im.save(root / 'tomate.png', optimize=True)
y,x = np.indices((1024,1024))
r = np.hypot(x-512,y-512)
a = np.array(im.getchannel('A'))
assert r[a>0].max() <= 370
report = json.loads((root / 'validation.json').read_text())
for row in report:
    if row['name'] == 'tomate.png':
        row['max_content_radius'] = round(float(r[a>0].max()),3)
        row['transparent_gap_fraction'] = round(1-float((a[r<=370]/255).mean()),4)
        print(row)
(root / 'validation.json').write_text(json.dumps(report,indent=2))
sheet = Image.new('RGB',(1024,512),'#777777')
for i,row in enumerate(report):
    tile = Image.open(root / row['name']).resize((256,256),Image.Resampling.LANCZOS)
    sheet.paste(tile,((i%4)*256,(i//4)*256),tile)
sheet.save(root / 'preview.jpg')
