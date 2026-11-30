"""Assemble the comparison sheets from part-delivery-shots.cjs using ImageMagick."""
from pathlib import Path
import subprocess
import sys
import tempfile

font = "/System/Library/Fonts/Supplemental/Arial.ttf" if sys.platform == "darwin" else "DejaVu-Sans"
photos, destination = map(Path, sys.argv[1:])
destination.mkdir(parents=True, exist_ok=True)
pairs = [
    (("row", "Selected entry"), ("received", "After hand-over")),
    (("flow", "Flow step"), ("closed-section", "Closed section")),
    (("different", "Changed picture source"), ("matches", "Source matches again")),
    (("closed-files", "Files after a stop"), ("open-files", "Files and their authors")),
    (("placed", "After mapping the files"), ("question", "Plan question")),
]


def render(*args):
    subprocess.run(["magick", *map(str, args)], check=True)


with tempfile.TemporaryDirectory() as tmp:
    folder = Path(tmp)
    for index, (engine, width) in enumerate(
        (engine, width) for engine in ("chromium", "webkit") for width in (360, 720, 1180)
    ):
        rows = []
        column = min(width, 820)
        for row, pair in enumerate(pairs):
            tiles = []
            for name, label in pair:
                photo = photos / f"{engine}-{width}-{name}.png"
                tile = folder / f"{name}.png"
                render(photo, "-resize", f"{column}x>", "-background", "#19191d",
                       "-gravity", "northwest", "-splice", "0x30", "-font", font,
                       "-pointsize", "15", "-fill", "#f2f2f3", "-annotate", "+5+5", label,
                       "-extent", f"{column}x", "-bordercolor", "#19191d", "-border", "6x4", tile)
                tiles.append(tile)
            strip = folder / f"row-{row}.png"
            render(*tiles, "-gravity", "northwest", "-background", "#19191d", "+append", strip)
            rows.append(strip)
        render(*rows, "-append", "-gravity", "northwest", "-background", "#19191d",
               "-splice", "0x32", "-font", font, "-pointsize", "19", "-fill", "white",
               "-annotate", "+10+5", f"{engine.capitalize()}   {width} px", "-quality", "90",
               destination / f"pv-core-sheet-{index+1}.jpg")
