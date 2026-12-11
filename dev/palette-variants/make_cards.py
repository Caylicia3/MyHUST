"""按图一基准色生成 5 套风格色系卡（PNG）。

用法：python make_cards.py
输出：cards/*.png 与 palette.json（HEX / OKLCH / HSV，便于核对与后续写入 CSS 变量）

指标说明（重要）：
- 饱和度一律用 OKLCH 彩度 C 判定，不用 HSL 的 S。HSL 的 S 在浅色上会虚高
  （例如 #FDE09B 的 HSL S=96，实际彩度只有约 0.08），不能作为"高饱和"依据。
- 判定阈值：C >= 0.15 标注为"高饱和"。基准色最高仅 0.107，常见高饱和色约 0.17~0.22。
- 明度用 OKLCH 的 L（0~1），要求线稿最暗、纸底最亮，拉开阶梯。
- 每套至少两个高饱和色；五套的底色冷暖、高饱和色的组合必须互不相同。
"""
import colorsys
import json
import math
import os

from PIL import Image, ImageDraw, ImageFont

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "cards")
FONT = "C:/Windows/Fonts/msyh.ttc"
FONT_BOLD = "C:/Windows/Fonts/msyhbd.ttc"

HIGH_CHROMA = 0.15  # OKLCH 彩度达到该值即标注为高饱和

BASE = [
    ("纸底", "#EFE4CC"),
    ("线稿", "#4A3F35"),
    ("墙面", "#D9D2C7"),
    ("植被", "#8FA39A"),
    ("水体", "#7FA3B5"),
    ("水晶", "#6FA8DC"),
    ("窗光", "#F0C679"),
    ("道路", "#B9A78C"),
]

# 每套：名称、说明、8 个角色的 OKLCH(L, C, h)、4 个过渡色的 OKLCH
VARIANTS = [
    {
        "key": "01-calm-deep",
        "title": "方案 01 · 沉稳典藏",
        "subtitle": "暖棕底压暗；高饱和＝水晶蓝（C≈0.22）＋窗光琥珀（C≈0.17）；其余低彩中性",
        "roles": {
            "纸底": (0.86, 0.045, 84), "线稿": (0.26, 0.030, 62), "墙面": (0.78, 0.025, 80),
            "植被": (0.55, 0.070, 165), "水体": (0.55, 0.080, 232), "水晶": (0.60, 0.220, 258),
            "窗光": (0.80, 0.185, 80), "道路": (0.62, 0.060, 76),
        },
        "transitions": [
            ("纸底→墙面", (0.82, 0.035, 82)), ("墙面→道路", (0.70, 0.045, 78)),
            ("植被→水体", (0.55, 0.075, 198)), ("道路→线稿", (0.42, 0.045, 70)),
        ],
    },
    {
        "key": "02-clear-bright",
        "title": "方案 02 · 清透明亮",
        "subtitle": "最亮冷调底；高饱和＝植被绿（C≈0.21）＋水晶蓝（C≈0.22）；窗光只做中彩暖光",
        "roles": {
            "纸底": (0.95, 0.020, 88), "线稿": (0.38, 0.030, 66), "墙面": (0.90, 0.012, 82),
            "植被": (0.74, 0.210, 150), "水体": (0.74, 0.100, 225), "水晶": (0.62, 0.220, 256),
            "窗光": (0.86, 0.150, 84), "道路": (0.80, 0.035, 78),
        },
        "transitions": [
            ("纸底高光", (0.975, 0.012, 88)), ("植被浅色", (0.86, 0.120, 150)),
            ("水体→水晶", (0.70, 0.140, 240)), ("窗光浅色", (0.92, 0.090, 84)),
        ],
    },
    {
        "key": "03-vivid-illustration",
        "title": "方案 03 · 明快插画",
        "subtitle": "四个彩色角色全部高彩（植被、水体、水晶、窗光）；暖纸底低彩托底",
        "roles": {
            "纸底": (0.91, 0.050, 84), "线稿": (0.30, 0.045, 60), "墙面": (0.85, 0.030, 80),
            "植被": (0.75, 0.220, 148), "水体": (0.70, 0.160, 240), "水晶": (0.62, 0.230, 258),
            "窗光": (0.82, 0.190, 78), "道路": (0.70, 0.060, 76),
        },
        "transitions": [
            ("植被高光", (0.86, 0.130, 148)), ("水体高光", (0.84, 0.090, 235)),
            ("窗光高光", (0.90, 0.130, 80)), ("道路高光", (0.82, 0.045, 76)),
        ],
    },
    {
        "key": "04-misty-muted",
        "title": "方案 04 · 雾感灰调",
        "subtitle": "中性色降到近乎无彩；高饱和＝水体天蓝（C≈0.16）＋窗光琥珀（C≈0.17），对比最强",
        "roles": {
            "纸底": (0.93, 0.008, 85), "线稿": (0.28, 0.012, 66), "墙面": (0.86, 0.008, 80),
            "植被": (0.68, 0.030, 168), "水体": (0.68, 0.170, 246), "水晶": (0.68, 0.070, 245),
            "窗光": (0.82, 0.185, 80), "道路": (0.70, 0.015, 78),
        },
        "transitions": [
            ("纸底灰", (0.96, 0.005, 85)), ("墙面灰", (0.78, 0.010, 80)),
            ("植被灰", (0.76, 0.025, 168)), ("水体浅色", (0.84, 0.080, 240)),
        ],
    },
    {
        "key": "05-warm-dusk",
        "title": "方案 05 · 暖金暮色",
        "subtitle": "最深暖底；高饱和＝窗光橙金（C≈0.16）＋植被橄榄绿（C≈0.18）；水晶与水体压成暗色",
        "roles": {
            "纸底": (0.82, 0.070, 78), "线稿": (0.22, 0.040, 52), "墙面": (0.72, 0.040, 74),
            "植被": (0.66, 0.190, 130), "水体": (0.50, 0.060, 232), "水晶": (0.52, 0.120, 250),
            "窗光": (0.78, 0.190, 70), "道路": (0.58, 0.070, 70),
        },
        "transitions": [
            ("金棕", (0.48, 0.090, 66)), ("深橄榄", (0.42, 0.090, 128)),
            ("暮蓝", (0.38, 0.080, 250)), ("暖灰", (0.68, 0.030, 76)),
        ],
    },
]

W, PAD, GAP = 1080, 25, 20
SW_W = (W - 2 * PAD - 3 * GAP) // 4
SW_H = 88
ROW_H = 178
ROWS_TOP = 236
CANVAS_H = 782


def srgb_to_linear(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def linear_to_srgb(c):
    return 12.92 * c if c <= 0.0031308 else 1.055 * c ** (1 / 2.4) - 0.055


def oklch_to_linear_rgb(L, C, h):
    a, b = C * math.cos(math.radians(h)), C * math.sin(math.radians(h))
    l_ = L + 0.3963377774 * a + 0.2158037573 * b
    m_ = L - 0.1055613458 * a - 0.0638541728 * b
    s_ = L - 0.0894841775 * a - 1.2914855480 * b
    l, m, s = l_ ** 3, m_ ** 3, s_ ** 3
    return (
        4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
        -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
        -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s,
    )


def in_gamut(rgb):
    return all(-1e-4 <= v <= 1 + 1e-4 for v in rgb)


def oklch_to_hex(L, C, h):
    """超出 sRGB 色域时逐步降低彩度，返回 (hex, 实际彩度)。"""
    lo, hi = 0.0, C
    if in_gamut(oklch_to_linear_rgb(L, C, h)):
        lo = C
    else:
        for _ in range(24):
            mid = (lo + hi) / 2
            if in_gamut(oklch_to_linear_rgb(L, mid, h)):
                lo = mid
            else:
                hi = mid
    r, g, b = (min(1.0, max(0.0, v)) for v in oklch_to_linear_rgb(L, lo, h))
    rgb = tuple(round(linear_to_srgb(v) * 255) for v in (r, g, b))
    return "#%02X%02X%02X" % rgb, round(lo, 3)


def hex_to_oklch(hexv):
    r, g, b = (srgb_to_linear(int(hexv[i:i + 2], 16) / 255) for i in (1, 3, 5))
    l = 0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b
    m = 0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b
    s = 0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b
    l, m, s = l ** (1 / 3), m ** (1 / 3), s ** (1 / 3)
    L = 0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s
    A = 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s
    B = 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s
    return round(L, 3), round(math.hypot(A, B), 3), round(math.degrees(math.atan2(B, A)) % 360, 1)


def hex_to_hsv(hexv):
    r, g, b = (int(hexv[i:i + 2], 16) / 255 for i in (1, 3, 5))
    _, s, v = colorsys.rgb_to_hsv(r, g, b)
    return round(s * 100), round(v * 100)


def font(size, bold=False):
    return ImageFont.truetype(FONT_BOLD if bold else FONT, size)


def build_rows(variant):
    roles = []
    for name, _ in BASE:
        L, C, h = variant["roles"][name]
        hexv, real_c = oklch_to_hex(L, C, h)
        roles.append((name, hexv, "调整", (L, real_c, h)))
    trans = []
    for name, (L, C, h) in variant["transitions"]:
        hexv, real_c = oklch_to_hex(L, C, h)
        trans.append((name, hexv, "过渡", (L, real_c, h)))
    return [roles[:4], roles[4:], trans]


def render(variant, base_info):
    img = Image.new("RGB", (W, CANVAS_H), "#FFFFFF")
    d = ImageDraw.Draw(img)
    ink, sub, line = "#161616", "#6B6B6B", "#E4E4E4"

    d.text((PAD, 30), variant["title"], font=font(26, True), fill=ink)
    d.text((PAD, 70), variant["subtitle"], font=font(13), fill=sub)
    d.text((PAD, 100), "基准原色 · 来自图一（括号内为彩度 C）", font=font(12), fill=sub)

    chip_gap = 8
    chip_w = (W - 2 * PAD - 7 * chip_gap) // 8
    for i, (name, hexv) in enumerate(BASE):
        x = PAD + i * (chip_w + chip_gap)
        d.rounded_rectangle([x, 122, x + chip_w, 158], radius=6, fill=hexv)
        d.text((x, 164), f"{name} {hexv}", font=font(11), fill=sub)
        d.text((x, 182), f"C{base_info[name][1]:.3f}", font=font(11), fill="#9A9A9A")

    rows = build_rows(variant)
    for r, row in enumerate(rows):
        y = ROWS_TOP + r * ROW_H
        if r:
            d.line([PAD, y - 16, W - PAD, y - 16], fill=line, width=1)
        for c, (name, hexv, kind, (L, C, h)) in enumerate(row):
            x = PAD + c * (SW_W + GAP)
            d.rounded_rectangle([x, y, x + SW_W, y + SW_H], radius=4, fill=hexv)
            d.text((x, y + SW_H + 10), hexv, font=font(17), fill=ink)
            tag = " · 高饱和" if C >= HIGH_CHROMA else ""
            d.text((x, y + SW_H + 36), f"{kind} | {name}{tag}", font=font(12), fill=sub)
            d.text((x, y + SW_H + 58), f"彩度 C{C:.3f} · 明度 L{L:.2f}", font=font(11), fill="#9A9A9A")

    return img, rows


def main():
    os.makedirs(OUT, exist_ok=True)
    base_info = {name: hex_to_oklch(hexv) for name, hexv in BASE}
    report = {
        "metric": "OKLCH chroma C; high saturation threshold C >= %.2f" % HIGH_CHROMA,
        "base": {n: {"hex": h, "oklch": list(base_info[n]), "hsv": list(hex_to_hsv(h))} for n, h in BASE},
        "variants": [],
    }
    for variant in VARIANTS:
        img, rows = render(variant, base_info)
        path = os.path.join(OUT, f"{variant['key']}.png")
        img.save(path)
        entries = {}
        for row in rows:
            for name, hexv, kind, (L, C, h) in row:
                entries[name] = {
                    "kind": kind,
                    "hex": hexv,
                    "oklch": [L, C, h],
                    "hsv": list(hex_to_hsv(hexv)),
                    "highSaturation": C >= HIGH_CHROMA,
                }
        report["variants"].append({
            "key": variant["key"],
            "title": variant["title"],
            "colors": entries,
            "swatches": [[hexv for _, hexv, _, _ in row] for row in rows],
        })
        print("wrote", path)
    with open(os.path.join(os.path.dirname(OUT), "palette.json"), "w", encoding="utf-8") as fh:
        json.dump(report, fh, ensure_ascii=False, indent=2)


if __name__ == "__main__":
    main()
