from pathlib import Path
from PIL import Image, ImageDraw, ImageChops
import numpy as np
import json, hashlib, shutil

ROOT = Path(r"C:\FuseDev\rapidinho-entrega")
OUT = ROOT / "assets-gerados/play-store/capturas"
PROD = OUT / "producao"
PROD.mkdir(parents=True, exist_ok=True)
TEMPLATES = ["C:\\Users\\fusea\\.codex\\generated_images\\01a1a819-9014-7600-a539-a0bf01df8b33\\exec-2426a55d-40f8-4773-8153-0dc57278239d.png","C:\\Users\\fusea\\.codex\\generated_images\\01a1a819-9014-7600-a539-a0bf01df8b33\\exec-c97a08a0-7e83-4649-a084-25fe3988a8d3.png","C:\\Users\\fusea\\.codex\\generated_images\\01a1a819-9014-7600-a539-a0bf01df8b33\\exec-842f9192-ea95-432d-9156-d12bb26539b8.png","C:\\Users\\fusea\\.codex\\generated_images\\01a1a819-9014-7600-a539-a0bf01df8b33\\exec-29ec14fe-3dcb-4806-abbc-8f29721ac1ca.png","C:\\Users\\fusea\\.codex\\generated_images\\01a1a819-9014-7600-a539-a0bf01df8b33\\exec-d53eab85-0ffb-4101-b0bf-03048c06c480.png","C:\\Users\\fusea\\.codex\\generated_images\\01a1a819-9014-7600-a539-a0bf01df8b33\\exec-c55d22e1-b2d7-4594-9a00-4f016c263bda.png"]
PRINTS = ["C:\\FuseDev\\rapidinho-entrega\\assets-gerados\\prints\\01-inicio.png","C:\\FuseDev\\rapidinho-entrega\\assets-gerados\\prints\\02-lojas.png","C:\\FuseDev\\rapidinho-entrega\\assets-gerados\\prints\\03-produto.png","C:\\FuseDev\\rapidinho-entrega\\assets-gerados\\prints\\04-sacola.png","C:\\FuseDev\\rapidinho-entrega\\assets-gerados\\prints\\05-lista.png","C:\\FuseDev\\rapidinho-entrega\\assets-gerados\\prints\\06-loja.png"]
records = []
for i, (template_file, print_file) in enumerate(zip(TEMPLATES, PRINTS), 1):
    source = Image.open(template_file).convert("RGB")
    # Uniformly fit all generated artwork without cropping any heading or mascot.
    factor = min(1080 / source.width, 1920 / source.height)
    size = (round(source.width * factor), round(source.height * factor))
    scaled = source.resize(size, Image.Resampling.LANCZOS)
    offset_x = (1080 - size[0]) // 2
    offset_y = (1920 - size[1]) // 2
    # Extend only the generated artwork's outermost background pixels to the
    # exact canvas edges. No drawn font, bezel, illustration or outside asset.
    canvas_array = np.pad(np.asarray(scaled),
        ((offset_y, 1920-size[1]-offset_y),
         (offset_x, 1080-size[0]-offset_x), (0,0)), mode="edge")
    canvas = Image.fromarray(canvas_array)
    pixels = np.asarray(canvas)
    white = (pixels[:,:,:3].min(axis=2) >= 245)
    flood = Image.fromarray((white*255).astype("uint8"), mode="L").copy()
    assert flood.getpixel((540,1000)) == 255
    ImageDraw.floodfill(flood, (540,1000), 128, thresh=0)
    aperture_mask = Image.fromarray((np.asarray(flood)==128).astype("uint8")*255)
    left, top, right, bottom = aperture_mask.getbbox()
    # Preserve ALL screenshot pixels, including status/navigation bars and corners.
    # Use an exact integer 9:16 output size; no stretching, masking or UI editing.
    k = int(min((right-left-4)//9, (bottom-top-4)//16))
    sw, sh = 9*k, 16*k
    app = Image.open(print_file)
    assert app.size == (1080,1920)
    assert app.getchannel("A").getextrema() == (255,255)
    app = app.convert("RGB").resize((sw,sh), Image.Resampling.LANCZOS)
    x = (left+right-sw)//2
    y = (top+bottom-sh)//2
    safe_pixels = white[y:y+sh, x:x+sw]
    assert safe_pixels.all(), (i, "screenshot would overlap bezel")
    canvas.paste(app, (x,y))
    final = OUT / f"captura-{i:02}.png"
    if final.exists():
        raise FileExistsError(final)
    canvas.save(final, format="PNG", optimize=True)
    saved = Image.open(final)
    assert saved.size == (1080,1920) and saved.mode == "RGB"
    assert ImageChops.difference(saved.crop((x,y,x+sw,y+sh)), app).getbbox() is None
    assert final.stat().st_size <= 8_000_000
    shutil.copyfile(template_file, PROD / f"template-gerado-{i:02}.png")
    records.append({
        "file": final.name, "size":[1080,1920], "mode":"RGB",
        "bytes":final.stat().st_size, "source_print":str(print_file),
        "source_print_sha256":hashlib.sha256(Path(print_file).read_bytes()).hexdigest(),
        "screen_bounds":[x,y,x+sw,y+sh], "screen_size":[sw,sh],
        "screen_scale":sw/1080, "aspect_ratio_preserved":sw*1920==sh*1080,
        "screen_pixels_equal_to_proportional_resize":True,
        "screenshot_cropped":False, "screenshot_masked":False,
        "generated_template_native_size":list(source.size),
        "generated_art_scale":factor,"generated_art_edge_extension":[offset_x,offset_y],
        "aperture":[left,top,right,bottom]
    })
    print(json.dumps(records[-1],ensure_ascii=False))
(PROD/"verificacao.json").write_text(json.dumps(records,ensure_ascii=False,indent=2),encoding="utf-8")

