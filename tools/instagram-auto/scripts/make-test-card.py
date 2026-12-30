"""Generate a 1080x1350 (4:5) JPEG test card for the Hermes Instagram auto-poster.

Usage: python scripts/make-test-card.py <out.jpg>
Needs Pillow (already installed on this PC).
"""
import os
import sys

from PIL import Image, ImageDraw, ImageFont

out = sys.argv[1] if len(sys.argv) > 1 else os.path.join("work", "test-card.jpg")
W, H = 1080, 1350

im = Image.new("RGB", (W, H), (12, 20, 42))
d = ImageDraw.Draw(im)

# soft vertical gradient
for y in range(H):
    t = y / H
    d.line([(0, y), (W, y)], fill=(int(12 + 26 * t), int(20 + 48 * t), int(42 + 78 * t)))


def font(size):
    for name in (
        r"C:\Windows\Fonts\segoeuib.ttf",
        r"C:\Windows\Fonts\arialbd.ttf",
        r"C:\Windows\Fonts\DejaVuSans-Bold.ttf",
    ):
        try:
            return ImageFont.truetype(name, size)
        except Exception:
            continue
    return ImageFont.load_default()


d.rounded_rectangle([70, 70, W - 70, H - 70], radius=36, outline=(90, 205, 255), width=6)
d.text((120, 215), "HERMES", font=font(150), fill=(255, 255, 255))
d.text((120, 405), "Instagram", font=font(88), fill=(140, 220, 255))
d.text((120, 520), "test post", font=font(88), fill=(140, 220, 255))
d.text((120, 760), "Auto-posting via Zernio", font=font(48), fill=(214, 228, 248))
d.text((120, 830), "Free API  -  Instagram Login", font=font(48), fill=(214, 228, 248))
d.text((120, 900), "No Facebook Page needed", font=font(48), fill=(214, 228, 248))
d.ellipse([120, 1055, 190, 1125], fill=(255, 190, 60))
d.text((215, 1062), "from Hermes agent", font=font(50), fill=(255, 255, 255))

out = os.path.abspath(out)
os.makedirs(os.path.dirname(out), exist_ok=True)
im.save(out, "JPEG", quality=90, optimize=True)
print("wrote %s (%d bytes)" % (out, os.path.getsize(out)))
