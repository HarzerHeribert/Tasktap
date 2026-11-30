"""Arrange fresh delivery and part-view fixture captures in one sheet per browser and width."""
from pathlib import Path
import subprocess
import sys
import tempfile

delivery, surface, destination = map(Path, sys.argv[1:])
destination.mkdir(parents=True, exist_ok=True)
font = "/System/Library/Fonts/Supplemental/Arial.ttf" if sys.platform == "darwin" else "DejaVu-Sans"
ground, text = "#121317", "#f2f2f3"


def render(*args):
    subprocess.run(["magick", *map(str, args)], check=True)


def sheet(engine, width, index, folder):
    column = min(width, 880)
    prefix = f"{engine}-{width}-"

    def photo(name):
        return (delivery if (delivery / (prefix + name + ".png")).exists() else surface) / (prefix + name + ".png")

    def stack(name, *files, horizontal=False):
        image = folder / (name + ".png")
        render(*files, "-background", ground, "-gravity", "northwest", "+append" if horizontal else "-append", image)
        return image

    def tile(label, file):
        image = folder / (label + ".png")
        render(file, "-resize", f"{column}x>", "-background", ground, "-gravity", "northwest",
               "-extent", f"{column}x", "-splice", "0x26", "-font", font, "-pointsize", "15",
               "-fill", text, "-annotate", "+0+4", label, "-bordercolor", ground, "-border", "10x6", image)
        return image

    def fields(where):
        rows = [stack(where + a + b, photo(f"{where}-{a}"), photo(f"{where}-{b}"), horizontal=True)
                for a, b in [("diamond", "box"), ("ellipse", "text")]]
        return stack(where, *rows)

    left = [
        ("Flow continues on the next row" if width == 720 else "Flow", photo("flow")),
        ("Selected step", photo("selected")),
        ("Same step after hand-over", photo("received")),
        ("Add between steps", photo("arrow-section")),
        ("New step and description", photo("insert-step-section")),
        ("Folded section with two recipients", photo("closed-section")),
        ("Decisions", photo("decisions")),
        ("Add between decisions", photo("divider-section")),
        ("New decision", photo("insert-row-section")),
    ]
    right = [
        ("No part yet", photo("closed-files")),
        ("Files and writers", photo("open-files")),
        ("After placing the files", photo("placed")),
        ("The result differs", photo("different")),
        ("The source matches again", photo("matches")),
        ("Plan question", photo("question")),
        ("Vision", photo("vision-ring")),
        ("Package", photo("package-ring")),
        ("Record at rest", photo("record-rest")),
        ("Record on hover", photo("record-ring")),
        ("Drawing fields", fields("pad")),
        ("Board fields", fields("board")),
        ("Board dots under the pointer", photo("ink-0")),
    ]
    if width == 360:
        right = left[5:] + right
        left = left[:5]
    strips = [stack("col" + str(i), *(tile(label, file) for label, file in cells)) for i, cells in enumerate([left, right])]
    body = stack("sheet", *strips, horizontal=True)
    dest = destination / f"pv-join-sheet-{index}.jpg"
    for quality in [90, 85, 78, 72, 66, 60]:
        render(body, "-background", ground, "-gravity", "northwest", "-splice", "0x38", "-font", font, "-pointsize", "22",
               "-fill", text, "-annotate", "+10+6", f"{'WebKit' if engine == 'webkit' else 'Chromium'}   {width} px",
               "-strip", "-quality", quality, dest)
        if dest.stat().st_size < 300000:
            return
    raise ValueError(f"{dest} exceeds 300 kB")


with tempfile.TemporaryDirectory() as tmp:
    for i, (browser, size) in enumerate((e, w) for e in ("chromium", "webkit") for w in (360, 720, 1180)):
        sheet(browser, size, i + 1, Path(tmp))
