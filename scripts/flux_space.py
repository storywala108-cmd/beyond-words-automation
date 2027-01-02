"""The same picture model (FLUX.2 klein 4B, Apache-2.0) on its makers' free public page, without any login: used when the day's own free pictures are used up.
python flux_space.py job.json    {"prompt","out","width","height","refs":[...]}"""
import json, sys
from gradio_client import Client, handle_file
from PIL import Image
j = json.load(open(sys.argv[1], encoding='utf8')); w, h = j['width'], j['height']; k = min(1, 1024 / max(w, h)); W, H = (int(round(v * k / 16) * 16) for v in (w, h))
c = Client('black-forest-labs/FLUX.2-klein-4B', token=False, verbose=False)
r, seed = c.predict(prompt=j['prompt'], input_images=[{'image': handle_file(f), 'caption': None} for f in j.get('refs', [])], mode_choice='Distilled (4 steps)', seed=0, randomize_seed=True, width=W, height=H, num_inference_steps=4, guidance_scale=1.0, prompt_upsampling=False, api_name='/infer')
Image.open(r['path'] if isinstance(r, dict) else r).convert('RGB').resize((w, h), Image.LANCZOS).save(j['out'], quality=95); print('ok')
