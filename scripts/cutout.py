"""Cut a person out of a picture: python cutout.py in.jpg out.png   (rembg, isnet model, MIT/Apache; plain background works best = the cast portrait)"""
import sys
from rembg import new_session, remove
from PIL import Image
im = Image.open(sys.argv[1]).convert("RGB")
r = remove(im, session=new_session("isnet-general-use"), post_process_mask=False)
r.putalpha(r.getchannel('A').point(lambda v: max(0, min(255, int((v - 120) * 255 / 110)))))      # no grey haze around the hair
import numpy as np, cv2
m = np.array(r.getchannel("A")); c, _ = cv2.findContours((m > 60).astype(np.uint8), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
solid = cv2.erode(cv2.drawContours(np.zeros_like(m), [max(c, key=cv2.contourArea)], -1, 255, -1), np.ones((5, 5), np.uint8)); r.putalpha(Image.fromarray(np.maximum(m, solid)))   # no holes in the clothes (2027-01-02)
r = r.crop(r.getchannel("A").point(lambda v: 255 if v > 40 else 0).getbbox()); r.save(sys.argv[2]); print("cutout", r.size)
