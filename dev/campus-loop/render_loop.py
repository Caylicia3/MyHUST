from __future__ import annotations

import math
from pathlib import Path
import subprocess
import sys

from PIL import Image, ImageDraw, ImageEnhance, ImageFilter

ROOT = Path(__file__).resolve().parents[2]
WORK = ROOT / "dev" / "campus-loop"
SOURCE = WORK / "Create_an_ultra_wide_1920_540__2026-12-11T11-20-05.png"
CLEAN_FRAME = WORK / "campus-loop-frame.png"
OUTPUT_DIR = ROOT / "public" / "videos"
OUTPUT = OUTPUT_DIR / "myhust-campus-loop.mp4"
POSTER = OUTPUT_DIR / "myhust-campus-loop-poster.jpg"

WIDTH, HEIGHT = 1920, 540
FPS, SECONDS = 24, 6
FRAME_COUNT = FPS * SECONDS


def prepare_frame() -> Image.Image:
    """Clean the small generated corner mark and make an exact 1920x540 frame."""
    image = Image.open(SOURCE).convert("RGB")
    if image.size != (1920, 528):
        raise ValueError(f"Unexpected source size: {image.size}")

    # The mark sits on blank paper. Clone a neighboring paper-texture patch and
    # feather only its boundary; no illustrated part of the scene is changed.
    patch = image.crop((1700, 482, 1820, 528))
    mask = Image.new("L", patch.size, 0)
    draw = ImageDraw.Draw(mask)
    draw.rounded_rectangle((3, 3, patch.width - 4, patch.height - 4), radius=8, fill=255)
    mask = mask.filter(ImageFilter.GaussianBlur(2.2))
    image.paste(patch, (1800, 482), mask)

    paper = image.crop((0, 0, 180, 70)).resize((1, 1), Image.Resampling.BOX).getpixel((0, 0))
    canvas = Image.new("RGB", (WIDTH, HEIGHT), paper)
    canvas.paste(image, (0, 6))
    canvas.save(CLEAN_FRAME, optimize=True)
    canvas.save(POSTER, quality=92, subsampling=0, optimize=True)
    return canvas


def displacement(x: float, y: float, phase: float) -> tuple[float, float]:
    """Tiny, periodic local motion in foliage and water; pavilion stays stable."""
    leaf = math.exp(-(((x - 860) / 430) ** 2 + ((y - 125) / 125) ** 2))
    lake = math.exp(-(((x - 340) / 330) ** 2 + ((y - 305) / 115) ** 2))
    foreground = math.exp(-(((x - 960) / 700) ** 2 + ((y - 520) / 100) ** 2))
    pavilion_exclusion = 1 - 0.98 * math.exp(-(((x - 1260) / 250) ** 2 + ((y - 250) / 215) ** 2))

    dx = (1.35 * math.sin(2 * phase) * leaf + 0.85 * math.sin(phase) * lake) * pavilion_exclusion
    dx += 1.15 * math.sin(phase) * foreground
    dy = 0.55 * math.sin(2 * phase) * leaf * pavilion_exclusion
    dy += 0.45 * math.sin(phase) * lake
    return dx, dy


def animate_mesh(image: Image.Image, phase: float) -> Image.Image:
    xs = list(range(0, WIDTH, 160)) + [WIDTH]
    ys = list(range(0, HEIGHT, 108)) + [HEIGHT]
    nodes = {(x, y): (x + displacement(x, y, phase)[0], y + displacement(x, y, phase)[1]) for x in xs for y in ys}
    mesh = []
    for left, right in zip(xs, xs[1:]):
        for top, bottom in zip(ys, ys[1:]):
            nw = nodes[(left, top)]
            sw = nodes[(left, bottom)]
            se = nodes[(right, bottom)]
            ne = nodes[(right, top)]
            mesh.append(((left, top, right, bottom), (*nw, *sw, *se, *ne)))
    return image.transform((WIDTH, HEIGHT), Image.Transform.MESH, mesh, resample=Image.Resampling.BICUBIC)


def render() -> None:
    sys.path.insert(0, str(ROOT / ".local" / "video-tools"))
    import imageio_ffmpeg

    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    canvas = prepare_frame()
    source = canvas.resize((2112, 594), Image.Resampling.LANCZOS)
    ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
    command = [
        ffmpeg, "-y",
        "-f", "rawvideo", "-vcodec", "rawvideo", "-pix_fmt", "rgb24",
        "-s", f"{WIDTH}x{HEIGHT}", "-r", str(FPS), "-i", "-",
        "-an", "-c:v", "libx264", "-preset", "slow", "-crf", "19",
        "-pix_fmt", "yuv420p", "-movflags", "+faststart",
        "-metadata", "title=MyHUST Campus Paper Walk Loop",
        str(OUTPUT),
    ]
    process = subprocess.Popen(command, stdin=subprocess.PIPE)
    assert process.stdin is not None

    try:
        for index in range(FRAME_COUNT):
            phase = 2 * math.pi * index / FRAME_COUNT
            push = (1 - math.cos(phase)) / 2
            crop_width = 2000 - 80 * push
            crop_height = crop_width * HEIGHT / WIDTH
            center_x = source.width / 2 + 4 * math.sin(phase)
            center_y = source.height / 2 - 6 * push
            left = center_x - crop_width / 2
            top = center_y - crop_height / 2
            frame = source.transform(
                (WIDTH, HEIGHT), Image.Transform.AFFINE,
                (crop_width / WIDTH, 0, left, 0, crop_height / HEIGHT, top),
                resample=Image.Resampling.BICUBIC,
            )
            frame = animate_mesh(frame, phase)
            frame = ImageEnhance.Brightness(frame).enhance(1 + 0.003 * push)
            process.stdin.write(frame.tobytes())
            if index % FPS == 0:
                print(f"Rendered {index // FPS + 1}/{SECONDS} second", flush=True)
    finally:
        process.stdin.close()
    result = process.wait()
    if result:
        raise RuntimeError(f"ffmpeg exited with code {result}")
    print(f"Wrote {OUTPUT}", flush=True)
    print(f"Wrote {POSTER}", flush=True)


if __name__ == "__main__":
    render()
