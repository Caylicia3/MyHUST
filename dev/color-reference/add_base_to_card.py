"""把图二（网页基础色系 8 色）追加到图一（相近色对照 07-11 组）色卡中。

用法：python add_base_to_card.py
输出：similar-colors-07-11-with-base.png

版式完全沿用原卡实测参数（1400 宽、色块 313x111、列距 338、行距 205、
分隔线 #C7C7C7、全部文字纯黑），原 5 行位置与色值不变，基础色系作为新分区追加在下方。
"""
import os

from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "similar-colors-07-11-with-base.png")
FONT = "C:/Windows/Fonts/msyh.ttc"
FONT_BOLD = "C:/Windows/Fonts/msyhbd.ttc"

W = 1400
X0, COL_PITCH, SW_W, SW_H = 33, 338, 313, 111
ROW_PITCH, ROW0 = 205, 125
HEX_DY, LABEL_DY, RULE_DY = 127, 157, 190
INK = "#000000"
RULE = "#C7C7C7"

TITLE = "相近色对照 | 07-11 组"
SUBTITLE = "每行第一块是已选原色，后三块是其他网站中实际存在的相近色"

ORIGINAL_ROWS = [
    [("#6F76D0", "原色", "Skyline Homes"), ("#7574C0", "相近", "Halvøy Nordic Cabin"),
     ("#7965C8", "相近", "Sky Estate"), ("#628AC8", "相近", "Cabin Tour")],
    [("#D395BE", "原色", "Skyline Homes"), ("#D190CA", "相近", "Sky Estate"),
     ("#CEA7B9", "相近", "Spatial Mapping"), ("#D5B3B1", "相近", "Safari Lodge")],
    [("#21223E", "原色", "Halvøy Nordic Cabin"), ("#242B3D", "相近", "Havana Nights"),
     ("#1A2A41", "相近", "Villa Tour"), ("#172145", "相近", "Star Atlas Shelf")],
    [("#3A5B64", "原色", "Nature Portfolio"), ("#3C5864", "相近", "Havana Nights"),
     ("#4D545F", "相近", "Luxury Real Estate"), ("#314665", "相近", "Cabin Tour")],
    [("#FFB701", "原色", "Spatial Mapping"), ("#F2A734", "相近", "Wanderful Hero"),
     ("#FFC774", "相近", "Wanderful Hero"), ("#FFBD5D", "相近", "Wanderful Hero")],
]

SECTION_TITLE = "网页基础色系 | 8 色"
SECTION_SUBTITLE = "来自图二：纸底、线稿、墙面、植被、水体、水晶、窗光、道路"
BASE_ROWS = [
    [("#EFE4CC", "基础", "纸底"), ("#4A3F35", "基础", "线稿"),
     ("#D9D2C7", "基础", "墙面"), ("#8FA39A", "基础", "植被")],
    [("#7FA3B5", "基础", "水体"), ("#6FA8DC", "基础", "水晶"),
     ("#F0C679", "基础", "窗光"), ("#B9A78C", "基础", "道路")],
]


def ink_height(text, size, bold=False):
    font = ImageFont.truetype(FONT_BOLD if bold else FONT, size)
    box = font.getbbox(text)
    return box[3] - box[1], font


def fit_size(text, target_h, bold=False, lo=10, hi=60):
    """挑一个使墨迹高度最接近目标值的字号。"""
    best = None
    for size in range(lo, hi + 1):
        h, _ = ink_height(text, size, bold)
        if best is None or abs(h - target_h) < abs(best[1] - target_h):
            best = (size, h)
    return best[0]


def draw_ink_top(d, x, y_top, text, size, bold=False, fill=INK):
    """按墨迹顶边定位绘制，使文字顶边精确落在 y_top。"""
    font = ImageFont.truetype(FONT_BOLD if bold else FONT, size)
    box = font.getbbox(text)
    d.text((x - box[0], y_top - box[1]), text, font=font, fill=fill)


def draw_row(d, y, cells):
    for i, (hexv, kind, name) in enumerate(cells):
        x = X0 + i * COL_PITCH
        d.rectangle([x, y, x + SW_W - 1, y + SW_H - 1], fill=hexv)
        draw_ink_top(d, x + 2, y + HEX_DY, hexv, SIZE_HEX)
        draw_ink_top(d, x + 2, y + LABEL_DY, f"{kind} | {name}", SIZE_LABEL)


def main():
    global SIZE_TITLE, SIZE_SUB, SIZE_HEX, SIZE_LABEL
    SIZE_TITLE = fit_size("相近色对照", 37, bold=True)
    SIZE_SUB = fit_size("每行第一块是已选原色", 19)
    SIZE_HEX = fit_size("#6F76D0", 19)
    SIZE_LABEL = fit_size("原色 | Skyline Homes", 18)

    last_row_y = ROW0 + (len(ORIGINAL_ROWS) - 1) * ROW_PITCH
    section_title_y = last_row_y + SW_H + 110
    section_sub_y = section_title_y + 46
    base_row0 = section_sub_y + 66
    base_last_y = base_row0 + (len(BASE_ROWS) - 1) * ROW_PITCH
    height = base_last_y + SW_H + 150

    img = Image.new("RGB", (W, height), "#FFFFFF")
    d = ImageDraw.Draw(img)

    draw_ink_top(d, X0, 28, TITLE, SIZE_TITLE, bold=True)
    draw_ink_top(d, X0, 69, SUBTITLE, SIZE_SUB)

    for r, cells in enumerate(ORIGINAL_ROWS):
        y = ROW0 + r * ROW_PITCH
        draw_row(d, y, cells)
        if r:
            d.line([X0, y - 15, W - 41, y - 15], fill=RULE, width=1)

    draw_ink_top(d, X0, section_title_y, SECTION_TITLE, SIZE_TITLE, bold=True)
    draw_ink_top(d, X0, section_sub_y, SECTION_SUBTITLE, SIZE_SUB)

    for r, cells in enumerate(BASE_ROWS):
        y = base_row0 + r * ROW_PITCH
        draw_row(d, y, cells)
        if r:
            d.line([X0, y - 15, W - 41, y - 15], fill=RULE, width=1)

    img.save(OUT)
    print("wrote", OUT, img.size)
    print("字号: 标题%d 副标题%d HEX%d 标签%d" % (SIZE_TITLE, SIZE_SUB, SIZE_HEX, SIZE_LABEL))
    print("基础色系首行 y =", base_row0)


if __name__ == "__main__":
    main()
