"""Puts pictures side by side for a quick look: sheet.py out.jpg a.jpg b.jpg ..."""
import sys
from PIL import Image
out, *files = sys.argv[1:]
ims = [Image.open(f).convert('RGB') for f in files]
cols = min(len(ims), 9)
w, h = ims[0].size
sheet = Image.new('RGB', (cols * w, -(-len(ims) // cols) * h))
for i, im in enumerate(ims):
    sheet.paste(im, (i % cols * w, i // cols * h))
sheet.save(out, quality=88)
