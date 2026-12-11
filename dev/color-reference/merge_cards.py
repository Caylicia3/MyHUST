"""把图一（相近色对照 07-11 组，20 色）与图二（网页基础色系，8 色）融合成一张色卡。

用法：python merge_cards.py
输出：color-card-merged-28.png

融合要求（用户指定）：不区分来源——不写"原色/相近/基础"，也不写来源网站，
每个色块只标 HEX；全部 28 色放在同一张等距网格里。
版式沿用图一实测参数：1400 宽、色块 313x111、列距 338、行距 205、分隔线 #C7C7C7、文字纯黑。
"""
import os

from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "color-card-merged-28.png")
FONT = "C:/Windows/Fonts/msyh.ttc"
FONT_BOLD = "C:/Windows/Fonts/msyhbd.ttc"

W = 1400
X0, COL_PITCH, SW_W, SW_H = 33, 338, 313, 111
ROW_PITCH, ROW0 = 205, 125
HEX_DY = 127
INK = "#000000"
RULE = "#C7C7C7"

TITLE = "色卡 | 28 色"
SUBTITLE = "共 28 色 · 每行 4 色 · 色块下方为 HEX 值"

# 图一：相近色对照 07-11 组（顺序与原卡一致）
CARD_COLORS = [
    "#6F76D0", "#7574C0", "#7965C8", "#628AC8",
    "#D395BE", "#D190CA", "#CEA7B9", "#D5B3B1",
    "#21223E", "#242B3D", "#1A2A41", "#172145",
    "#3A5B64", "#3C5864", "#4D545F", "#314665",
    "#FFB701", "#F2A734", "#FFC774", "#FFBD5D",
]

# 图二：网页基础色系 8 色
BASE_COLORS = [
    "#EFE4CC", "#4A3F35", "#D9D2C7", "#8FA39A",
    "#7FA3B5", "#6FA8DC", "#F0C679", "#B9A78C",
]

COLORS = CARD_COLORS + BASE_COLORS


def ink_height(text, size, bold=False):
    font = ImageFont.truetype(FONT_BOLD if bold else FONT, size)
    box = font.getbbox(text)
    return box[3] - box[1]


def fit_size(text, target_h, bold=False, lo=10, hi=60):
    best = None
    for size in range(lo, hi + 1):
        h = ink_height(text, size, bold)
        if best is None or abs(h - target_h) < abs(best[1] - target_h):
            best = (size, h)
    return best[0]


def draw_ink_top(d, x, y_top, text, size, bold=False, fill=INK):
    font = ImageFont.truetype(FONT_BOLD if bold else FONT, size)
    box = font.getbbox(text)
    d.text((x - box[0], y_top - box[1]), text, font=font, fill=fill)


def main():
    size_title = fit_size("相近色对照", 37, bold=True)
    size_sub = fit_size("每行第一块是已选原色", 19)
    size_hex = fit_size("#6F76D0", 19)

    rows = [COLORS[i:i + 4] for i in range(0, len(COLORS), 4)]
    height = ROW0 + (len(rows) - 1) * ROW_PITCH + SW_H + 150

    img = Image.new("RGB", (W, height), "#FFFFFF")
    d = ImageDraw.Draw(img)

    draw_ink_top(d, X0, 28, TITLE, size_title, bold=True)
    draw_ink_top(d, X0, 69, SUBTITLE, size_sub)

    for r, row in enumerate(rows):
        y = ROW0 + r * ROW_PITCH
        for i, hexv in enumerate(row):
            x = X0 + i * COL_PITCH
            d.rectangle([x, y, x + SW_W - 1, y + SW_H - 1], fill=hexv)
            draw_ink_top(d, x + 2, y + HEX_DY, hexv, size_hex)
        if r:
            d.line([X0, y - 15, W - 41, y - 15], fill=RULE, width=1)

    img.save(OUT)
    print("wrote", OUT, img.size, "色块数", len(COLORS), "行数", len(rows))
    print("字号: 标题%d 副标题%d HEX%d" % (size_title, size_sub, size_hex))


if __name__ == "__main__":
    main()
