"""Render the evidence from status.ps1 -Evidence DIR with ImageMagick and ffmpeg."""

import argparse
import json
from pathlib import Path
import subprocess
import tempfile


def run(*args):
    subprocess.run(args, check=True)


def timecode(milliseconds):
    seconds, fraction = divmod(milliseconds, 1000)
    minutes, second = divmod(seconds, 60)
    hour, minute = divmod(minutes, 60)
    return f"{hour:02}:{minute:02}:{second:02},{fraction:03}"


def render(evidence, destination):
    events = [json.loads(row) for row in (evidence / "events.jsonl").read_text(encoding="utf-8-sig").splitlines()]
    # WebView2 supplies the workspace pixels even when the other fixture covers
    # Align52. Win32 supplies the pixels of the open menu from its own window.
    views = sorted((int(p.stem.split("-")[1]), p) for p in evidence.glob("view-*.png"))
    captured = sorted(evidence.glob("[0-9]*.png"))
    if not views or not any(p.stem.endswith("-menu") for p in captured):
        raise ValueError("The fixture must capture its workspace and an open native menu")
    frames = []
    for p in captured:
        _, timestamp, source = p.stem.split("-")
        at = int(timestamp)
        if source == "workspace":
            p = next((file for time, file in reversed(views) if time <= at), views[0][1])
        phase = next((e["phase"] for e in reversed(events) if e["time"] <= at), "rest")
        icon = evidence / f"icon-{phase}.png"
        if not frames or (p, icon) != frames[-1][1:]:
            frames.append((at, p, icon))
    start = frames[0][0]
    end = int(captured[-1].stem.split("-")[1]) + 600
    with tempfile.TemporaryDirectory() as tmp:
        work = Path(tmp)
        playlist = []
        for i, (at, frame, icon) in enumerate(frames):
            name = f"{i:05}.png"
            picture = ["magick", str(frame), "-resize", "960x596>", "-background", "#141418",
                       "-gravity", "center", "-extent", "960x596"]
            if icon.is_file():
                picture.extend(["(", str(icon), "-filter", "point", "-resize", "200%", ")",
                                "-gravity", "northeast", "-geometry", "+8+8", "-composite"])
            run(*picture, str(work / name))
            until = frames[i + 1][0] if i + 1 < len(frames) else end
            playlist.extend([f"file '{name}'", f"duration {(until - at) / 1000:.3f}"])
        playlist.append(f"file '{name}'")
        (work / "frames").write_text("\n".join(playlist))
        subtitles = []
        for i, event in enumerate(events):
            until = events[i + 1]["time"] if i + 1 < len(events) else end
            if until > start:
                begin = max(0, event["time"] - start)
                subtitles.append(f"{i+1}\n{timecode(begin)} --> {timecode(until-start)}\n{event['words']}\n")
        (work / "observed.srt").write_text("\n".join(subtitles), encoding="utf-8")
        run("ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-f", "concat", "-safe", "1",
            "-i", str(work / "frames"), "-i", str(work / "observed.srt"), "-map", "0:v", "-map", "1:s",
            "-vf", "fps=8", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:s", "mov_text",
            "-disposition:s:0", "default", "-movflags", "+faststart", str(destination))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("evidence", type=Path)
    parser.add_argument("destination", type=Path)
    arguments = parser.parse_args()
    render(arguments.evidence, arguments.destination)
