"""Build the owner's contact sheets from the package captures and decoded film."""
from io import BytesIO
from pathlib import Path
from subprocess import check_output

from PIL import Image, ImageDraw, ImageFont

OUT = Path(__file__).resolve().parents[1] / "output" / "rebuild"
PICS = OUT / "p31"
FONT = "/System/Library/Fonts/Supplemental/Arial.ttf"
BOLD = "/System/Library/Fonts/Supplemental/Arial Bold.ttf"
PAPER, INK, MUTED = "#202125", "#f3f3f5", "#c6c7ce"


def caption(sheet, point, words, size=20, bold=False):
    face = BOLD if bold else FONT
    font = ImageFont.truetype(face, size) if Path(face).exists() else ImageFont.load_default(size)
    ImageDraw.Draw(sheet).text(point, words, font=font, fill=INK if bold else MUTED)


def sheet(size, title):
    img = Image.new("RGB", size, PAPER)
    caption(img, (24, 16), title, 30, True)
    return img


def save(img, number):
    img.save(OUT / f"p31-sheet-{number}.jpg", quality=94, subsampling=0)


for number, (screen, title) in enumerate([
    ("vision", "Vision"), ("board", "Plan board"), ("list", "Plan list"), ("build", "Build"),
], 1):
    img = sheet((2100, 838), title)
    for col, version in enumerate(["before", "after"]):
        x = 24 + 1040 * col
        for row, width in enumerate([1280, 720, 360]):
            y = 75 + 252 * row
            caption(img, (x, y), f"{version.title()}   /   {width} px")
            picture = Image.open(PICS / version / screen / f"many-{width}.png").crop((0, 0, width, 254))
            picture = picture.resize((round(width * 0.79), 201), Image.Resampling.LANCZOS)
            img.paste(picture, (x, y + 34))
    save(img, number)

img = sheet((1376, 1005), "Signs on the board and on a card")
signs = Image.open(PICS / "signs.png")
signs.thumbnail((1328, 783), Image.Resampling.LANCZOS)
img.paste(signs, (24, 67))
caption(img, (24, 872), "Fit and its shortcut", 24, True)
fit = Image.open(PICS / "fit.png")
img.paste(fit.resize((266, 148), Image.Resampling.NEAREST), (335, 848))
save(img, 5)

img = sheet((2032, 845), "Ending a tab, a session and a workspace")
for row, (action, name) in enumerate([("tab", "Close tab"), ("stop", "Stop session"), ("project", "Close workspace")]):
    for col, (state, label) in enumerate([("start", "10 seconds"), ("undo", "After Undo")]):
        x, y = 24 + col * 1000, 69 + row * 253
        caption(img, (x, y), f"{name}   /   {label}")
        picture = Image.open(PICS / "countdowns" / f"{action}-{state}.png").crop((0, 0, 1100, 223))
        img.paste(picture.resize((968, 196), Image.Resampling.LANCZOS), (x, y + 34))
save(img, 6)

img = sheet((1658, 881), "Home and the New task popup")
for col, name in enumerate(["home", "popup"]):
    x = 24 + 820 * col
    caption(img, (x, 76), "Home" if not col else "New task over Home")
    img.paste(Image.open(PICS / f"{name}.png").resize((788, 433), Image.Resampling.LANCZOS), (x, 115))
caption(img, (24, 584), "Two running sessions with separate deadlines", 24, True)
img.paste(Image.open(PICS / "countdowns" / "both.png").crop((0, 0, 1100, 217)), (24, 632))
save(img, 7)

img = sheet((1432, 777), "Closing a running tab")
movie = OUT / "motion" / "close-countdown.webm"
# All crops use the same pane position, including the frame after expiry.
for index, seconds in enumerate([7.6, 9.6, 11.6, 13.6, 16.6, 17.6]):
    data = check_output(["ffmpeg", "-v", "error", "-ss", str(seconds), "-i", str(movie),
                         "-frames:v", "1", "-f", "image2pipe", "-vcodec", "png", "-"])
    pane = Image.open(BytesIO(data)).crop((224, 30, 663, 158))
    x, y = 24 + index % 2 * 700, 72 + index // 2 * 228
    caption(img, (x, y), f"{seconds:.1f} s")
    img.paste(pane.resize((659, 192), Image.Resampling.LANCZOS), (x, y + 28))
save(img, 8)

img = sheet((2128, 997), "The project toolbar in the Mac window")
for index, (route, title) in enumerate([("vision", "Vision"), ("board", "Plan board"),
                                       ("list", "Plan list"), ("build", "Build")]):
    x, y = 24 + index % 2 * 1052, 75 + index // 2 * 454
    caption(img, (x, y), title)
    full = Image.open(PICS / "native" / f"native-{route}.png")
    picture = full.crop((0, 0, full.width, round(full.width * 0.39)))
    img.paste(picture.resize((1028, 401), Image.Resampling.LANCZOS), (x, y + 34))
save(img, 9)
