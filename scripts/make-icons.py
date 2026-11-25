"""Draws the extension icon (public/icon/*.png). Run: python3 scripts/make-icons.py

Small sizes are a bold check mark; larger ones show a ranked checklist with the
first course ticked. Drawn at 8x and scaled down so the edges are smooth.
"""
from PIL import Image, ImageDraw

BLUE_TOP, BLUE_BOTTOM = (58, 107, 230), (29, 70, 176)
PAPER, INK, GREY, TEAL = (244, 243, 239), (22, 23, 26), (201, 200, 192), (11, 107, 93)
S = 8  # supersampling


def gradient(size):
    img = Image.new("RGB", (size, size))
    px = img.load()
    for y in range(size):
        t = y / (size - 1)
        row = tuple(round(a + (b - a) * t) for a, b in zip(BLUE_TOP, BLUE_BOTTOM))
        for x in range(size):
            px[x, y] = row
    return img


def thick_line(d, points, width, fill):
    d.line(points, fill=fill, width=width, joint="curve")
    r = width // 2
    for x, y in (points[0], points[-1]):
        d.ellipse((x - r, y - r, x + r, y + r), fill=fill)


def draw(size, detailed):
    big = size * S
    k = big / 128  # design is on a 128 grid
    base = gradient(big).convert("RGBA")
    mask = Image.new("L", (big, big), 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, big - 1, big - 1), radius=int(28 * k), fill=255)
    img = Image.new("RGBA", (big, big), (0, 0, 0, 0))
    img.paste(base, (0, 0), mask)
    d = ImageDraw.Draw(img)
    P = lambda *v: tuple(int(x * k) for x in v)

    if not detailed:
        thick_line(d, [P(30, 66), P(54, 90), P(98, 40)], int(17 * k), (255, 255, 255))
    else:
        d.rounded_rectangle(P(26, 18, 102, 110), radius=int(10 * k), fill=PAPER)
        rows = [(44, True), (66, False), (88, False)]
        for cy, done in rows:
            cx, r = 45, 8
            if done:
                d.ellipse(P(cx - r, cy - r, cx + r, cy + r), fill=TEAL)
                thick_line(d, [P(41, cy), P(44, cy + 3), P(50, cy - 4)], int(3.2 * k), (255, 255, 255))
            else:
                d.ellipse(P(cx - r, cy - r, cx + r, cy + r), outline=GREY, width=int(3 * k))
            d.rounded_rectangle(P(60, cy - 4, 90, cy + 4), radius=int(4 * k), fill=INK if done else GREY)
    return img.resize((size, size), Image.LANCZOS)


for size in (16, 32, 48, 96, 128):
    draw(size, detailed=size >= 48).save(f"public/icon/{size}.png")
print("ok")
