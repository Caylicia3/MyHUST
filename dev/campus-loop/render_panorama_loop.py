from __future__ import annotations

import math
from pathlib import Path
import random
import subprocess
import sys

from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parents[2]
WORK = ROOT / "dev" / "campus-loop"
STICKERS = ROOT / "sticker"
OUTPUT_DIR = ROOT / "public" / "videos"
OUTPUT = OUTPUT_DIR / "myhust-campus-panorama-loop.mp4"
POSTER = OUTPUT_DIR / "myhust-campus-panorama-poster.jpg"
TILE_PREVIEW = WORK / "panorama-tile-preview.jpg"
STORYBOARD = WORK / "panorama-storyboard.jpg"
TILE_PNG = WORK / "panorama-tile.png"
VEGETATION_SOURCE = WORK / "vegetation-sprites-source.png"
VEGETATION_PREVIEW = WORK / "vegetation-sprites-preview.png"

WIDTH, HEIGHT = 1920, 540
FPS, SECONDS = 24, 264
FRAME_COUNT = FPS * SECONDS
FOLD_SECONDS = 1.4
SITE_WIDTH = 900

# Twenty-two source images are used. The duplicate low-resolution 西十二.jpg is
# deliberately omitted in favor of 西十二.png. Sites are only placement guides;
# continuous terrain and vegetation run across every boundary and the loop seam.
SITES = [
    [("南大门.png", 270, -185, 408), ("银杏林.png", 340, 170, 458)],
    [("青年园.png", 255, -185, 400), ("湖溪河.png", 235, 175, 452)],
    [("喻家湖.png", 315, -180, 398), ("醉晚亭.jpg", 285, 175, 455)],
    [("喻家山.png", 300, -175, 405), ("湖心亭.png", 220, 185, 450)],
    [("名人园.png", 240, -185, 398), ("爱因斯坦广场.png", 245, 180, 452)],
    [("东九教学楼.png", 270, -180, 400), ("武汉光电国家研究中心.png", 250, 180, 445)],
    [("西十二.png", 260, -180, 402), ("学二食堂.png", 230, 185, 455)],
    [("东华园.png", 250, -180, 400), ("化成天下人文科学墙.png", 235, 185, 448)],
    [("建校纪念碑.png", 275, -180, 405), ("集锦园.png", 230, 180, 452)],
    [("喻园餐厅.png", 245, -180, 400), ("韵苑学生食堂.png", 250, 185, 452)],
    [("新光电.jpg", 250, -180, 400), ("校史馆.jpg", 255, 180, 450)],
]
TILE_WIDTH = SITE_WIDTH * len(SITES)

PAPER = (231, 225, 189)
PAPER_LIGHT = (248, 241, 221)
INK = (33, 62, 58)
TEAL = (23, 91, 86)
SAGE = (143, 163, 123)
SAGE_LIGHT = (183, 196, 151)
MOSS = (111, 137, 103)
GOLD = (202, 166, 73)
GOLD_LIGHT = (225, 195, 104)
PATH = (231, 215, 177)


def white_background_to_alpha(image: Image.Image) -> Image.Image:
    """Turn the clean white studio background of the supplied JPGs transparent."""
    rgba = image.convert("RGBA")
    rgb = rgba.convert("RGB")
    difference = ImageChops.difference(rgb, Image.new("RGB", rgb.size, (255, 255, 255)))
    r, g, b = difference.split()
    delta = ImageChops.lighter(ImageChops.lighter(r, g), b)
    alpha = delta.point(lambda value: 0 if value < 10 else min(255, int((value - 10) * 7.5)))
    alpha = alpha.filter(ImageFilter.GaussianBlur(0.65))
    rgba.putalpha(alpha)
    return rgba


def load_sticker(filename: str, target_height: int) -> Image.Image:
    source = Image.open(STICKERS / filename)
    image = white_background_to_alpha(source) if source.format == "JPEG" else source.convert("RGBA")
    alpha_box = image.getchannel("A").getbbox()
    if alpha_box:
        image = image.crop(alpha_box)
    target_width = max(1, round(image.width * target_height / image.height))
    return image.resize((target_width, target_height), Image.Resampling.LANCZOS)


def periodic_y(x: float, base: float, a: float, b: float) -> float:
    phase = 2 * math.pi * x / TILE_WIDTH
    return base + a * math.sin(3 * phase + 0.4) + b * math.sin(7 * phase - 0.7)


def draw_ribbon(
    layer: Image.Image,
    base: float,
    a: float,
    b: float,
    thickness: float,
    fill: tuple[int, int, int],
    outline: tuple[int, int, int] = PAPER_LIGHT,
    outline_width: int = 5,
) -> None:
    points = []
    for x in range(-80, TILE_WIDTH + 81, 40):
        points.append((x, periodic_y(x, base, a, b)))
    polygon = points + [(TILE_WIDTH + 80, HEIGHT + 90), (-80, HEIGHT + 90)]
    draw = ImageDraw.Draw(layer)
    draw.polygon(polygon, fill=fill)
    draw.line(points, fill=outline, width=outline_width, joint="curve")


def crop_subpixel(layer: Image.Image, camera_x: float) -> Image.Image:
    """Sample the long scroll at a fractional camera position."""
    return layer.transform(
        (WIDTH, HEIGHT), Image.Transform.AFFINE,
        (1, 0, camera_x, 0, 1, 0), resample=Image.Resampling.BICUBIC,
    )


def translate_subpixel(image: Image.Image, fraction_x: float, fraction_y: float, padding: int) -> Image.Image:
    """Translate inside a padded canvas so even transparent edges stay smooth."""
    canvas = Image.new("RGBA", (image.width + padding * 2, image.height + padding * 2), (0, 0, 0, 0))
    canvas.paste(image, (padding, padding), image)
    return canvas.transform(
        canvas.size, Image.Transform.AFFINE,
        (1, 0, -fraction_x, 0, 1, -fraction_y), resample=Image.Resampling.BICUBIC,
    )


def paste_with_shadow(base: Image.Image, sticker: Image.Image, center_x: float, baseline: float, opacity: float = 1.0) -> None:
    x = center_x - sticker.width / 2
    y = baseline - sticker.height
    left, top = math.floor(x), math.floor(y)
    fraction_x, fraction_y = x - left, y - top
    if opacity < 1:
        sticker = sticker.copy()
        sticker.putalpha(sticker.getchannel("A").point(lambda value: round(value * opacity)))
    shadow_alpha = sticker.getchannel("A").filter(ImageFilter.GaussianBlur(7))
    shadow = Image.new("RGBA", sticker.size, (55, 64, 43, 0))
    shadow.putalpha(shadow_alpha.point(lambda value: round(value * 0.22)))

    # Compose sticker and shadow once, then move both by the same subpixel
    # offset. This prevents relative jitter between paper, shadow and terrain.
    padding = 16
    paper = Image.new("RGBA", (sticker.width + padding * 2, sticker.height + padding * 2), (0, 0, 0, 0))
    paper.paste(shadow, (padding + 7, padding + 9), shadow)
    paper.paste(sticker, (padding, padding), sticker)
    shifted = paper.transform(
        paper.size, Image.Transform.AFFINE,
        (1, 0, -fraction_x, 0, 1, -fraction_y), resample=Image.Resampling.BICUBIC,
    )
    base.paste(shifted, (left - padding, top - padding), shifted)


def paint_masked_paper(
    layer: Image.Image,
    mask: Image.Image,
    left: int,
    top: int,
    color: tuple[int, int, int],
    seed: int,
    outline_width: int = 4,
) -> None:
    """Fill one organic silhouette with matte color, grain and a single cut edge."""
    rng = random.Random(seed)
    outline = mask.filter(ImageFilter.MaxFilter(outline_width * 2 + 1))
    cut_edge = Image.new("RGBA", mask.size, (*PAPER_LIGHT, 0))
    cut_edge.putalpha(outline)
    layer.paste(cut_edge, (left, top), cut_edge)

    solid = Image.new("RGB", mask.size, color)
    noise = Image.effect_noise(mask.size, 32).point(lambda value: 218 + round(value * 37 / 255))
    grain = Image.merge("RGB", (noise, noise, noise))
    textured = ImageChops.multiply(solid, grain).convert("RGBA")
    textured.putalpha(mask)
    layer.paste(textured, (left, top), textured)

    # Translucent irregular patches give the canopy a watercolor rather than
    # a flat vector appearance, while remaining clipped to the same silhouette.
    patches = Image.new("RGBA", mask.size, (0, 0, 0, 0))
    pd = ImageDraw.Draw(patches)
    for index in range(7):
        cx = rng.uniform(0.12, 0.88) * mask.width
        cy = rng.uniform(0.12, 0.82) * mask.height
        rx = rng.uniform(0.10, 0.24) * mask.width
        ry = rng.uniform(0.10, 0.23) * mask.height
        patch_color = PAPER_LIGHT if index % 2 == 0 else INK
        pd.ellipse((cx - rx, cy - ry, cx + rx, cy + ry), fill=(*patch_color, 20 if index % 2 == 0 else 13))
    patches.putalpha(ImageChops.multiply(patches.getchannel("A"), mask))
    layer.paste(patches, (left, top), patches)

    inner_edge = ImageChops.subtract(mask, mask.filter(ImageFilter.MinFilter(3)))
    ink_edge = Image.new("RGBA", mask.size, (*INK, 0))
    ink_edge.putalpha(inner_edge.point(lambda value: round(value * 0.34)))
    layer.paste(ink_edge, (left, top), ink_edge)


def draw_tree(layer: Image.Image, x: int, baseline: int, height: int, seed: int, autumn: bool = False) -> None:
    rng = random.Random(seed)
    shadow = Image.new("RGBA", layer.size, (0, 0, 0, 0))
    sd = ImageDraw.Draw(shadow)
    sd.ellipse((x - height * 0.20 + 8, baseline - 5, x + height * 0.23 + 12, baseline + 12), fill=(48, 61, 42, 40))
    shadow = shadow.filter(ImageFilter.GaussianBlur(6))
    layer.alpha_composite(shadow)

    draw = ImageDraw.Draw(layer)
    trunk_width = max(6, height // 22)
    trunk_top = (x - height * 0.025, baseline - height * 0.70)
    draw.line((x, baseline, *trunk_top), fill=(*PAPER_LIGHT, 255), width=trunk_width + 5)
    draw.line((x, baseline, *trunk_top), fill=(107, 91, 65, 255), width=trunk_width)
    draw.line((x, baseline - height * 0.38, x - height * 0.17, baseline - height * 0.58), fill=(107, 91, 65, 220), width=max(3, trunk_width // 2))

    canopy_w = round(height * 0.80)
    canopy_h = round(height * 0.66)
    left = round(x - canopy_w / 2)
    top = round(baseline - height)
    mask = Image.new("L", (canopy_w, canopy_h), 0)
    md = ImageDraw.Draw(mask)
    centers = [(0.22, 0.47), (0.34, 0.26), (0.53, 0.22), (0.72, 0.35), (0.76, 0.59), (0.55, 0.65), (0.34, 0.67), (0.48, 0.46)]
    for index, (cx, cy) in enumerate(centers):
        cx += rng.uniform(-0.055, 0.055)
        cy += rng.uniform(-0.05, 0.05)
        rx = canopy_w * rng.uniform(0.17, 0.25)
        ry = canopy_h * rng.uniform(0.18, 0.28)
        md.ellipse((cx * canopy_w - rx, cy * canopy_h - ry, cx * canopy_w + rx, cy * canopy_h + ry), fill=255)
    palette = [(197, 158, 64), (215, 179, 77), (181, 148, 72)] if autumn else [(126, 151, 111), (151, 170, 126), (112, 141, 104)]
    paint_masked_paper(layer, mask, left, top, palette[seed % len(palette)], seed + 101, 4)


def draw_bush(layer: Image.Image, x: int, baseline: int, width: int, height: int, seed: int, foreground: bool) -> None:
    rng = random.Random(seed)
    local_w = round(width * 1.35)
    local_h = round(height * 1.18)
    left = round(x - local_w / 2)
    top = round(baseline - local_h)
    mask = Image.new("L", (local_w, local_h), 0)
    md = ImageDraw.Draw(mask)
    for index in range(6):
        cx = local_w * (0.12 + index * 0.15) + rng.uniform(-0.04, 0.04) * local_w
        cy = local_h * rng.uniform(0.52, 0.72)
        rx = local_w * rng.uniform(0.15, 0.24)
        ry = local_h * rng.uniform(0.34, 0.54)
        md.ellipse((cx - rx, cy - ry, cx + rx, cy + ry), fill=255)
    palette = [MOSS, SAGE, SAGE_LIGHT] if not foreground else [(102, 132, 101), (126, 151, 113), (148, 167, 123), TEAL]
    paint_masked_paper(layer, mask, left, top, palette[seed % len(palette)], seed + 211, 3 if foreground else 2)


def extract_paper_sprite(
    source: Image.Image,
    box: tuple[int, int, int],
    polygon: list[tuple[int, int]],
    paper: tuple[int, int, int] = (233, 218, 190),
) -> Image.Image:
    """Cut real hand-drawn foliage from the first artwork, not vector circles."""
    crop = source.crop(box).convert("RGBA")
    difference = ImageChops.difference(crop.convert("RGB"), Image.new("RGB", crop.size, paper))
    channels = difference.split()
    delta = ImageChops.lighter(ImageChops.lighter(channels[0], channels[1]), channels[2])
    alpha = delta.point(lambda value: 0 if value < 19 else min(255, round((value - 19) * 6.2)))
    silhouette = Image.new("L", crop.size, 0)
    local_polygon = [(x - box[0], y - box[1]) for x, y in polygon]
    ImageDraw.Draw(silhouette).polygon(local_polygon, fill=255)
    alpha = ImageChops.multiply(alpha, silhouette).filter(ImageFilter.GaussianBlur(0.45))

    # Restore a single clean scissor-cut edge after removing the old paper.
    cut_mask = alpha.filter(ImageFilter.MaxFilter(9))
    result = Image.new("RGBA", crop.size, (*PAPER_LIGHT, 0))
    result.putalpha(cut_mask)
    foliage = crop.copy()
    foliage.putalpha(alpha)
    result.alpha_composite(foliage)
    bounds = result.getchannel("A").getbbox()
    return result.crop(bounds) if bounds else result


def build_vegetation_bank() -> list[dict]:
    source = Image.open(VEGETATION_SOURCE).convert("RGB")
    original = Image.open(WORK / "campus-loop-frame.png").convert("RGB")
    specs = [
        (
            "golden-tree", original, (530, 10, 1010, 460),
            [(650, 438), (635, 360), (635, 255), (620, 190), (580, 180),
             (545, 150), (545, 110), (565, 65), (610, 35),
             (670, 20), (750, 22), (820, 40), (900, 35), (960, 60),
             (995, 95), (1000, 150), (970, 185), (940, 205), (915, 250),
             (900, 330), (870, 395), (820, 412), (760, 405), (700, 440),
             (630, 445)],
        ),
        (
            "left-leaf-cluster", source, (60, 55, 335, 272),
            [(72, 238), (68, 192), (75, 148), (89, 103), (106, 73),
             (124, 63), (144, 69), (157, 90), (164, 114), (177, 98),
             (190, 83), (207, 88), (219, 112), (224, 139), (237, 143),
             (246, 132), (262, 132), (275, 145), (280, 164), (292, 161),
             (306, 175), (315, 199), (325, 213), (326, 252), (280, 263), (120, 252)],
        ),
        (
            "right-full-cluster", source, (375, 38, 800, 282),
            [(382, 264), (382, 137), (397, 105), (420, 91), (443, 91),
             (459, 107), (478, 93), (493, 77), (515, 68), (538, 72),
             (556, 92), (568, 111), (582, 99), (600, 105), (613, 91),
             (626, 72), (641, 53), (656, 48), (672, 61), (678, 85),
             (692, 91), (710, 104), (727, 114), (740, 100), (754, 110),
             (766, 135), (772, 167), (784, 190), (789, 226), (778, 248),
             (740, 263), (670, 273), (590, 275), (500, 273), (420, 272)],
        ),
        (
            "rounded-bushes", source, (375, 65, 625, 282),
            [(382, 264), (382, 137), (397, 105), (420, 91), (443, 91),
             (459, 107), (478, 93), (493, 77), (515, 68), (538, 72),
             (556, 92), (568, 111), (582, 99), (600, 105), (615, 128),
             (615, 250), (580, 272), (500, 273), (420, 272)],
        ),
        (
            "tall-leaf-cluster", source, (500, 40, 800, 282),
            [(505, 268), (510, 190), (525, 153), (548, 132), (570, 126),
             (590, 113), (613, 91), (626, 72), (641, 53), (656, 48),
             (672, 61), (678, 85), (692, 91), (710, 104), (727, 114),
             (740, 100), (754, 110), (766, 135), (772, 167), (784, 190),
             (789, 226), (778, 248), (740, 263), (670, 273), (590, 275)],
        ),
    ]
    bank = []
    for name, sprite_source, box, polygon in specs:
        bank.append({"name": name, "image": extract_paper_sprite(sprite_source, box, polygon)})

    # This contact sheet is deliberately on paper so residual background or
    # accidentally rectangular crops are easy to spot before video rendering.
    preview = Image.new("RGB", (1800, 390), PAPER)
    draw = ImageDraw.Draw(preview)
    font = ImageFont.truetype(r"C:/Windows/Fonts/msyh.ttc", 19)
    x = 25
    for item in bank:
        image = item["image"]
        scale = min(300 / image.width, 285 / image.height)
        thumb = image.resize((round(image.width * scale), round(image.height * scale)), Image.Resampling.LANCZOS)
        px = x + (300 - thumb.width) // 2
        preview.paste(thumb, (px, 300 - thumb.height), thumb)
        draw.text((x + 8, 325), item["name"], font=font, fill=INK)
        x += 350
    preview.save(VEGETATION_PREVIEW)
    return bank


def place_vegetation(
    layer: Image.Image,
    sprite: Image.Image,
    center_x: float,
    baseline: float,
    height: int,
    flip: bool = False,
    opacity: float = 1.0,
    shadow: bool = True,
) -> None:
    width = max(1, round(sprite.width * height / sprite.height))
    image = sprite.resize((width, height), Image.Resampling.LANCZOS)
    if flip:
        image = image.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    angle = 2.4 * math.sin(center_x * 0.017 + height * 0.03)
    image = image.rotate(angle, resample=Image.Resampling.BICUBIC, expand=True)
    if opacity < 1:
        image = image.copy()
        image.putalpha(image.getchannel("A").point(lambda value: round(value * opacity)))
    for x in (center_x - TILE_WIDTH, center_x, center_x + TILE_WIDTH):
        px, py = round(x - image.width / 2), round(baseline - image.height)
        if px + image.width < -20 or px > TILE_WIDTH + 20:
            continue
        if shadow:
            shadow_alpha = image.getchannel("A").filter(ImageFilter.GaussianBlur(5))
            shadow_layer = Image.new("RGBA", image.size, (49, 61, 42, 0))
            shadow_layer.putalpha(shadow_alpha.point(lambda value: round(value * 0.14)))
            layer.paste(shadow_layer, (px + 5, py + 7), shadow_layer)
        layer.paste(image, (px, py), image)


def build_panorama() -> tuple[Image.Image, Image.Image, list[dict]]:
    base = Image.new("RGBA", (TILE_WIDTH, HEIGHT), (*PAPER, 255))
    bank = build_vegetation_bank()
    golden_tree = bank[0]["image"]
    shrubs = [item["image"] for item in bank[1:]]

    # Distant mountains and hills share periodic geometry at the two ends.
    mountains = Image.new("RGBA", base.size, (0, 0, 0, 0))
    md = ImageDraw.Draw(mountains)
    ridge = []
    for x in range(-80, TILE_WIDTH + 81, 35):
        phase = 2 * math.pi * x / TILE_WIDTH
        y = 238 + 30 * math.sin(2 * phase + 0.3) + 18 * math.sin(5 * phase - 0.5)
        ridge.append((x, y))
    md.polygon(ridge + [(TILE_WIDTH + 80, 390), (-80, 390)], fill=(151, 181, 162, 150))
    md.line(ridge, fill=(*PAPER_LIGHT, 210), width=4)
    base.alpha_composite(mountains)

    # Real foliage from the approved first artwork forms an overlapping,
    # continuous tree line. Exact periodic spacing keeps the loop seam clean.
    distant = Image.new("RGBA", base.size, (0, 0, 0, 0))
    distant_count = round(TILE_WIDTH / 165)
    distant_spacing = TILE_WIDTH / distant_count
    for index in range(distant_count):
        height = 95 + (index * 29) % 65
        place_vegetation(
            distant, shrubs[(index * 3) % len(shrubs)], index * distant_spacing,
            359 + (index % 3) * 7, height, flip=index % 2 == 1,
            opacity=0.48, shadow=False,
        )
    base.alpha_composite(distant)

    ground = Image.new("RGBA", base.size, (0, 0, 0, 0))
    draw_ribbon(ground, 370, 22, 10, 200, (201, 210, 166), outline_width=7)
    base.alpha_composite(ground)

    # The same campus walking path continues through all sites and over the seam.
    path_layer = Image.new("RGBA", base.size, (0, 0, 0, 0))
    path_draw = ImageDraw.Draw(path_layer)
    upper, lower = [], []
    for x in range(-80, TILE_WIDTH + 81, 35):
        center = periodic_y(x, 447, 18, 8)
        upper.append((x, center - 35))
        lower.append((x, center + 35))
    path_draw.polygon(upper + list(reversed(lower)), fill=(*PATH, 255))
    path_draw.line(upper, fill=(*PAPER_LIGHT, 255), width=5)
    path_draw.line(lower, fill=(185, 173, 137, 180), width=3)
    for x in range(0, TILE_WIDTH, 72):
        y = periodic_y(x, 447, 18, 8)
        path_draw.line((x - 17, y, x + 17, y + 1), fill=(171, 157, 124, 90), width=2)
    base.alpha_composite(path_layer)

    # Midground leaves overlap one another and the path, visually stitching
    # neighboring landmarks into one landscape instead of separate cards.
    mid_bushes = Image.new("RGBA", base.size, (0, 0, 0, 0))
    mid_count = round(TILE_WIDTH / 210)
    mid_spacing = TILE_WIDTH / mid_count
    for index in range(mid_count):
        height = 105 + (index * 47) % 85
        place_vegetation(
            mid_bushes, shrubs[(index * 5 + 1) % len(shrubs)],
            index * mid_spacing + 35 * math.sin(index * 1.9),
            457 + (index % 4) * 5, height, flip=(index // 2) % 2 == 0,
            opacity=0.92, shadow=False,
        )
    # A second, sparser row sits farther back and fills gaps above the first.
    for index in range(len(SITES)):
        place_vegetation(
            mid_bushes, shrubs[(index + 1) % len(shrubs)],
            index * SITE_WIDTH + 120, 423, 155 + (index * 31) % 70,
            flip=index % 2 == 0, opacity=0.78, shadow=False,
        )
    base.alpha_composite(mid_bushes)

    # Keep the actual C-provided stickers as independent animated paper layers.
    # Their world positions remain fixed; their folding angle is derived from
    # their screen position on every frame.
    landmarks = []
    for index, site in enumerate(SITES):
        center = index * SITE_WIDTH + SITE_WIDTH // 2
        for filename, target_height, offset_x, baseline in site:
            landmarks.append({
                "filename": filename,
                "image": load_sticker(filename, target_height),
                "world_x": center + offset_x,
                "baseline": baseline,
            })

    # Foreground vegetation crosses scene boundaries and gently occludes bases.
    # Tall golden trees and broadleaf groups alternate at the joins; the lower
    # row uses different crop, scale and reflection combinations throughout.
    foreground = Image.new("RGBA", base.size, (0, 0, 0, 0))
    transition_trees = Image.new("RGBA", base.size, (0, 0, 0, 0))
    for index in range(len(SITES)):
        if index % 2 == 0:
            sprite = golden_tree
            height = 245 + (index * 23) % 75
        else:
            sprite = shrubs[3]
            height = 185 + (index * 29) % 65
        place_vegetation(
            transition_trees, sprite, index * SITE_WIDTH + 30,
            493, height, flip=index % 4 in (1, 2), opacity=0.98,
        )
    foreground.alpha_composite(transition_trees)
    foreground_draw = ImageDraw.Draw(foreground)
    front_edge = [(x, periodic_y(x, 512, 9, 5)) for x in range(-80, TILE_WIDTH + 81, 40)]
    foreground_draw.polygon(front_edge + [(TILE_WIDTH + 80, HEIGHT + 40), (-80, HEIGHT + 40)], fill=(119, 145, 110, 255))
    foreground_draw.line(front_edge, fill=(*PAPER_LIGHT, 255), width=5)
    foreground_count = round(TILE_WIDTH / 142)
    foreground_spacing = TILE_WIDTH / foreground_count
    for index in range(foreground_count):
        height = 72 + (index * 43) % 78
        place_vegetation(
            foreground, shrubs[(index * 7) % len(shrubs)],
            index * foreground_spacing + 24 * math.sin(index * 2.3),
            548 + (index % 3) * 4, height, flip=index % 3 == 1,
            opacity=1.0, shadow=False,
        )

    # A shared matte grain unifies the continuous background paper layers.
    rgb = base.convert("RGB")
    noise = Image.effect_noise(rgb.size, 24).point(lambda value: 231 + round(value * 24 / 255))
    texture = Image.merge("RGB", (noise, noise, noise))
    rgb = ImageChops.multiply(rgb, texture)
    fibers = Image.new("RGBA", rgb.size, (0, 0, 0, 0))
    fd = ImageDraw.Draw(fibers)
    rng = random.Random(20261211)
    for _ in range(2100):
        x = rng.randrange(TILE_WIDTH)
        y = rng.randrange(HEIGHT)
        length = rng.randrange(3, 18)
        fd.line((x, y, x + length, y + rng.choice((-1, 0, 1))), fill=(80, 74, 54, rng.randrange(4, 13)), width=1)
    rgb = Image.alpha_composite(rgb.convert("RGBA"), fibers).convert("RGB")
    return rgb, foreground, landmarks


def build_ginkgo_leaf_sprites() -> list[Image.Image]:
    """Small hand-inked fan leaves with a notch, grain and visible veins."""
    palettes = [(218, 177, 67), (202, 157, 56), (231, 195, 91), (190, 153, 67), (224, 185, 88)]
    sprites = []
    for variant, color in enumerate(palettes):
        size = 96
        mask = Image.new("L", (size, size), 0)
        md = ImageDraw.Draw(mask)
        shift = (variant - 2) * 1.2
        points = [
            (48, 84), (45, 61), (31, 62), (19, 55), (10, 44),
            (8, 31), (14, 19), (26, 13), (38, 16), (46, 26),
            (49 + shift, 18), (54, 26), (63, 15), (76, 13), (87, 23),
            (90, 36), (84, 49), (72, 58), (55, 61), (52, 84),
        ]
        md.polygon(points, fill=255)
        mask = mask.filter(ImageFilter.GaussianBlur(0.45))
        layer = Image.new("RGBA", (size, size), (0, 0, 0, 0))
        paint_masked_paper(layer, mask, 0, 0, color, 920 + variant, 2)
        draw = ImageDraw.Draw(layer)
        vein_targets = [(17, 30), (25, 21), (37, 23), (45, 34), (55, 33), (65, 23), (77, 23), (84, 35), (72, 49), (59, 55), (35, 54), (21, 45)]
        for target in vein_targets:
            draw.line((49, 61, *target), fill=(*INK, 78), width=1)
        draw.line((49, 59, 50, 86), fill=(116, 100, 56, 190), width=2)
        sprites.append(layer)
    return sprites


GINKGO_LEAVES: list[Image.Image] = []


def add_falling_ginkgo(frame: Image.Image, phase: float) -> None:
    """Screen-space, fully periodic falling leaves for every camera region."""
    if not GINKGO_LEAVES:
        GINKGO_LEAVES.extend(build_ginkgo_leaf_sprites())
    rng = random.Random(20261212)
    for index in range(44):
        base_x = rng.uniform(-55, WIDTH + 55)
        offset_y = rng.random()
        offset_phase = rng.random()
        size = rng.uniform(13, 27) * (1.15 if index % 7 == 0 else 1.0)
        # 15 * 660 == TILE_WIDTH, so the average downward leaf speed exactly
        # matches the horizontal camera speed while remaining loop-periodic.
        cycles = 15
        y = ((offset_y + phase * cycles) % 1.0) * 660 - 60
        sway = 24 * math.sin(2 * math.pi * (phase + offset_phase))
        sway += 9 * math.sin(2 * math.pi * (phase * 2 + offset_y))
        x = base_x + sway
        angle = rng.uniform(-35, 35) + 19 * math.sin(2 * math.pi * (phase * 2 + offset_phase))
        if index % 6 == 0:
            angle += 360 * phase * (1 if index % 12 == 0 else -1)
        sprite = GINKGO_LEAVES[index % len(GINKGO_LEAVES)]
        scale = size / sprite.width * (0.92 + 0.10 * math.sin(2 * math.pi * (phase + offset_y)))
        resized = sprite.resize((max(3, round(sprite.width * scale)), max(3, round(sprite.height * scale))), Image.Resampling.LANCZOS)
        rotated = resized.rotate(angle, resample=Image.Resampling.BICUBIC, expand=True)
        if index % 4 == 0:
            rotated.putalpha(rotated.getchannel("A").point(lambda value: round(value * 0.72)))
        leaf_x = x - rotated.width / 2
        leaf_y = y - rotated.height / 2
        left, top = math.floor(leaf_x), math.floor(leaf_y)
        padding = 3
        shifted = translate_subpixel(
            rotated, leaf_x - left, leaf_y - top, padding,
        )
        frame.alpha_composite(shifted, (left - padding, top - padding))

def fold_sticker(image: Image.Image, progress: float) -> Image.Image:
    """Rise around a fixed bottom hinge without lateral tilt or width pulsing."""
    if progress >= 0.999:
        return image
    return image.resize((
        image.width,
        max(2, round(image.height * (0.08 + 0.92 * progress))),
    ), Image.Resampling.BICUBIC)


def repeat_layer(layer: Image.Image) -> Image.Image:
    repeated = Image.new(layer.mode, (TILE_WIDTH + WIDTH, HEIGHT))
    repeated.paste(layer, (0, 0))
    repeated.paste(layer.crop((0, 0, WIDTH, HEIGHT)), (TILE_WIDTH, 0))
    return repeated


def render_view(
    camera_x: float,
    repeated_background: Image.Image,
    repeated_foreground: Image.Image,
    landmarks: list[dict],
) -> Image.Image:
    camera_x %= TILE_WIDTH
    frame = crop_subpixel(repeated_background, camera_x).convert("RGBA")
    visible = []
    for landmark in landmarks:
        screen_x = (landmark["world_x"] - camera_x) % TILE_WIDTH
        if screen_x > TILE_WIDTH / 2:
            screen_x -= TILE_WIDTH
        image = landmark["image"]
        if screen_x + image.width * 0.65 < -80 or screen_x - image.width * 0.65 > WIDTH + 80:
            continue
        visible.append((landmark["baseline"], landmark, screen_x))

    for _, landmark, screen_x in sorted(visible, key=lambda item: item[0]):
        # Folding has its own 1.4 s clock, independent of the deliberately
        # slow panorama. Before the hinge reaches the entry line it stays flat;
        # afterwards it quickly stands up and remains upright until it exits.
        if screen_x > WIDTH * 0.97:
            rise = 0.0
        else:
            entry_camera_x = landmark["world_x"] - WIDTH * 0.97
            elapsed_world = (camera_x - entry_camera_x) % TILE_WIDTH
            elapsed_seconds = elapsed_world * SECONDS / TILE_WIDTH
            rise = max(0.0, min(1.0, elapsed_seconds / FOLD_SECONDS))
        progress = rise * rise * (3 - 2 * rise)
        image = fold_sticker(landmark["image"], progress)
        paste_with_shadow(frame, image, screen_x, landmark["baseline"])

    foreground = crop_subpixel(repeated_foreground, camera_x)
    frame.alpha_composite(foreground)
    add_falling_ginkgo(frame, camera_x / TILE_WIDTH)
    return frame.convert("RGB")


def save_storyboard(
    repeated_background: Image.Image,
    repeated_foreground: Image.Image,
    landmarks: list[dict],
) -> None:
    thumb_w, thumb_h = 576, 162
    label_h = 34
    columns = 3
    sample_times = [round(index * SECONDS / 18) for index in range(18)]
    rows = math.ceil(len(sample_times) / columns)
    sheet = Image.new("RGB", (columns * thumb_w + (columns + 1) * 12, rows * (thumb_h + label_h) + 12), PAPER_LIGHT)
    draw = ImageDraw.Draw(sheet)
    font = ImageFont.truetype(r"C:/Windows/Fonts/msyh.ttc", 18)
    for sample_index, second in enumerate(sample_times):
        frame_index = second * FPS
        x = TILE_WIDTH * frame_index / FRAME_COUNT
        view = render_view(x, repeated_background, repeated_foreground, landmarks)
        view = view.resize((thumb_w, thumb_h), Image.Resampling.LANCZOS)
        px = 12 + (sample_index % columns) * (thumb_w + 12)
        py = 12 + (sample_index // columns) * (thumb_h + label_h)
        sheet.paste(view, (px, py))
        draw.text((px + 4, py + thumb_h + 5), f"{second:02d}s  ·  right pan + pop-up paper", font=font, fill=INK)
    sheet.save(STORYBOARD, quality=92)
    first = render_view(0, repeated_background, repeated_foreground, landmarks)
    first.save(POSTER, quality=92, subsampling=0, optimize=True)


def render_video(
    repeated_background: Image.Image,
    repeated_foreground: Image.Image,
    landmarks: list[dict],
) -> None:
    sys.path.insert(0, str(ROOT / ".local" / "video-tools"))
    import imageio_ffmpeg

    ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
    command = [
        ffmpeg, "-y",
        "-f", "rawvideo", "-vcodec", "rawvideo", "-pix_fmt", "rgb24",
        "-s", f"{WIDTH}x{HEIGHT}", "-r", str(FPS), "-i", "-",
        "-an", "-c:v", "libx264", "-preset", "slow", "-crf", "16",
        "-tune", "animation", "-pix_fmt", "yuv420p", "-movflags", "+faststart",
        "-metadata", "title=MyHUST Continuous Campus Pop-up Panorama Loop",
        str(OUTPUT),
    ]
    process = subprocess.Popen(command, stdin=subprocess.PIPE)
    assert process.stdin is not None
    try:
        for index in range(FRAME_COUNT):
            x = TILE_WIDTH * index / FRAME_COUNT
            frame = render_view(x, repeated_background, repeated_foreground, landmarks)
            process.stdin.write(frame.tobytes())
            if index % (FPS * 30) == 0:
                print(f"Rendered {index // FPS}/{SECONDS} seconds", flush=True)
    finally:
        process.stdin.close()
    result = process.wait()
    if result:
        raise RuntimeError(f"ffmpeg exited with code {result}")


def main() -> None:
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    background, foreground, landmarks = build_panorama()
    repeated_background = repeat_layer(background)
    repeated_foreground = repeat_layer(foreground)

    # Save a fully raised overview for inspecting the continuous landscape art.
    tile = background.convert("RGBA")
    for landmark in landmarks:
        paste_with_shadow(tile, landmark["image"], landmark["world_x"], landmark["baseline"])
    tile.alpha_composite(foreground)
    tile = tile.convert("RGB")
    tile.save(TILE_PNG, optimize=True)
    preview = tile.resize((3300, round(HEIGHT * 3300 / TILE_WIDTH)), Image.Resampling.LANCZOS)
    preview.save(TILE_PREVIEW, quality=92)

    save_storyboard(repeated_background, repeated_foreground, landmarks)
    print(f"Panorama uses {len(landmarks)} source images across {len(SITES)} connected regions", flush=True)
    print(f"Wrote {STORYBOARD}", flush=True)
    if "--preview-only" in sys.argv:
        return
    render_video(repeated_background, repeated_foreground, landmarks)
    print(f"Wrote {OUTPUT}", flush=True)
    print(f"Wrote {POSTER}", flush=True)


if __name__ == "__main__":
    main()
