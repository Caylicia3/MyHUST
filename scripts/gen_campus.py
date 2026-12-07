# -*- coding: utf-8 -*-
"""
B 用：生成 data/campus/ 下的真实校园数据。

数据来源（合规，未使用任何境外地图）：
  1. 腾讯地图 POI 经纬度（精确锚点）——搜索"华中科技大学 XX 经纬度 腾讯地图"取得
  2. 学校官方迎新地图指南（mp.weixin.qq.com，2026-08）里的方位描述
  3. 百度百科 / 全知识里明确的坐标与层数（作为补充）

坐标来源写在每栋楼的 note 里：
  "POI精确" = 腾讯地图给出的经纬度直接投影
  "方位估算" = 有权威文字方位、但没有精确 POI，按方位关系估算，待实地核对

用法：
  python scripts/gen_campus.py
生成：
  data/campus/index.json
  data/campus/buildings/main.json / east.json
  data/campus/roads.json / greens.json / waters.json / trees.json

以后补楼：只改下面的表格，重跑即可。id 一旦发布就不再改。
"""
import json
import math
import os

# ---------- 坐标系 ----------
# 原点：校园几何中心（腾讯地图 POI 反推），GCJ-02
ORIGIN_LAT = 30.5120
ORIGIN_LNG = 114.4160
M_PER_LAT = 111320.0
M_PER_LNG = 111320.0 * math.cos(math.radians(ORIGIN_LAT))  # ≈ 95905 米/度

OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "data", "campus")


def ll2xy(lat, lng):
    """经纬度 -> 米制。X 东为正，Z 南为正（北 = -Z）。"""
    return round((lng - ORIGIN_LNG) * M_PER_LNG, 1), round(-(lat - ORIGIN_LAT) * M_PER_LAT, 1)


def rect(cx, cz, w, d, angle=0.0):
    """以 (cx,cz) 为中心生成旋转矩形轮廓 [x,z]，首尾不重复。"""
    a = math.radians(angle)
    cs, sn = math.cos(a), math.sin(a)
    pts = []
    for ox, oz in ((-w / 2, -d / 2), (w / 2, -d / 2), (w / 2, d / 2), (-w / 2, d / 2)):
        pts.append([round(cx + ox * cs - oz * sn, 1), round(cz + ox * sn + oz * cs, 1)])
    return pts


def poly(cx, cz, w, d, angle=0.0):
    return rect(cx, cz, w, d, angle)


# ---------- 建筑表 ----------
# (id, name, category, x, z, 宽, 深, 转角, 层数, 屋顶, note)
# x/z 是腾讯地图 POI 投影值或按权威方位估算值
MAIN = [
    ("b001", "图书馆", "library", -424.2, -59.3, 92, 62, 8, 5, "flat", "POI精确｜腾讯地图:30.512533,114.411577；主馆"),
    ("b002", "校史陈列馆", "admin", -239.2, 35.4, 52, 36, 0, 2, "hip", "POI精确｜腾讯地图:30.511682,114.413506；红色建筑"),
    ("b003", "西十二教学楼N楼", "teaching", -852.6, 316, 132, 46, 0, 5, "flat", "POI精确(西十二整体)｜分为N/S两区"),
    ("b004", "西十二教学楼S楼", "teaching", -852.6, 376, 132, 46, 0, 5, "flat", "POI精确(西十二整体)｜分为N/S两区"),
    ("b005", "南一教学楼", "teaching", -330, 150, 82, 36, 0, 5, "flat", "方位估算｜校史馆南侧，南一门内"),
    ("b006", "西五教学楼", "teaching", -210, -150, 78, 40, 0, 5, "flat", "方位估算｜主校区中部"),
    ("b007", "大学生活动中心", "other", -196.7, -287.0, 72, 50, 12, 3, "flat", "POI精确｜腾讯地图:30.514578,114.413949；分A/B座"),
    ("b008", "梧桐语问学中心", "other", -60, -210, 62, 42, 15, 2, "gable", "方位估算｜环境学院附近"),
    ("b009", "光谷体育馆", "sports", 208.8, 441.5, 80, 70, 0, 3, "flat", "POI精确｜腾讯地图:30.508034,114.418177；屋面标高27.5m"),
    ("b010", "游泳综合馆", "sports", 100, 430, 60, 40, 0, 2, "flat", "方位估算｜光谷体育馆西侧隔路"),
    ("b011", "醉晚亭", "scenery", 142.5, 188.2, 18, 18, 0, 1, "hip", "POI精确｜腾讯地图:30.510309,114.417486；镜湖中"),
    ("b012", "百景园餐厅", "canteen", -767.5, -486.5, 62, 42, 0, 2, "flat", "POI精确｜腾讯地图:30.516370,114.407997"),
    ("b013", "紫菘学生公寓", "dorm", -1264, 52, 200, 130, 0, 7, "flat", "POI精确｜腾讯地图:30.511537,114.402823；多栋公寓群"),
    ("b014", "西区体育馆", "sports", -746, -62, 72, 52, 0, 2, "flat", "POI精确｜腾讯地图:30.51256,114.408219；原估算位置偏西400m已修正"),
    ("b015", "校医院", "medical", -148, -581, 62, 42, 0, 3, "flat", "POI精确｜腾讯地图:30.517218,114.414453；背靠喻家山"),
    ("b016", "管理学院", "admin", -110, -500, 72, 50, 0, 5, "flat", "方位估算｜校医院南侧"),
    ("b017", "南大门", "gate", -266.1, 448.2, 30, 14, 0, 1, "gable", "POI精确｜腾讯地图南1门:30.507974,114.413225；地铁2号线"),
    ("b018", "南二门", "gate", -560.7, 446.3, 28, 14, 0, 1, "gable", "POI精确｜腾讯地图:30.507991,114.410154"),
    ("b019", "南三门", "gate", -703.3, 469.7, 30, 14, 0, 1, "gable", "POI精确｜腾讯地图:30.507781,114.408667；近珞雄路站"),
    ("b020", "紫菘门", "gate", -1392.4, 197.5, 28, 14, 0, 1, "gable", "POI精确｜腾讯地图:30.510226,114.401481"),
    ("b021", "环境科学与工程学院", "lab", -160, -380, 80, 50, 0, 5, "flat", "方位估算｜梧桐语问学中心附近"),
    ("b022", "启明门", "gate", 300, -320, 26, 12, 0, 1, "gable", "方位估算｜喻家路上，光电实验室西北"),
]

EAST = [
    ("b023", "东九楼A栋", "teaching", 440, -396.3, 68, 40, 0, 5, "flat", "POI精确(东九楼整体)｜腾讯地图:30.515560,114.421110；A/B/C/D连廊、缩小体块避免互相遮挡"),
    ("b024", "东九楼B栋", "teaching", 512, -396.3, 68, 40, 0, 5, "flat", "POI精确(东九楼整体)｜大阶梯教室区"),
    ("b025", "东九楼C栋", "teaching", 584, -396.3, 68, 40, 0, 5, "flat", "POI精确(东九楼整体)｜大阶梯教室区"),
    ("b026", "东九楼D栋", "teaching", 656, -396.3, 68, 40, 0, 5, "flat", "POI精确(东九楼整体)｜普通教室区"),
    ("b027", "武汉光电国家实验室", "lab", 490, -280, 110, 62, 0, 5, "flat", "方位精确｜东九楼南面"),
    ("b028", "东十二教学楼", "teaching", 1742, 39, 112, 50, 0, 5, "flat", "POI精确(附楼)｜腾讯地图:30.511647,114.434163；原估算偏西460m已修正"),
    ("b029", "东区图书馆", "library", 1575, 168, 72, 50, 0, 4, "flat", "POI精确｜腾讯地图:30.51049,114.432423；原估算偏西380m已修正"),
    ("b030", "韵苑学生公寓", "dorm", 1648.9, -322.7, 220, 150, 0, 7, "flat", "POI精确｜腾讯地图:30.514899,114.433193"),
    ("b031", "韵苑体育馆", "sports", 1420, -80, 82, 60, 0, 3, "flat", "方位估算｜韵苑公寓南侧、东十二楼西北"),
    ("b032", "学生二食堂", "canteen", 1540.0, 7.8, 68, 46, 0, 2, "flat", "POI精确｜腾讯地图:30.511930,114.432058"),
    ("b033", "韵苑活动中心", "other", 1540, -210, 52, 40, 0, 2, "gable", "方位估算｜韵苑学生公寓21栋旁(南侧)"),
    ("b034", "博士生公寓", "dorm", 1550, -460, 100, 60, 0, 7, "flat", "方位估算｜东区宿舍区"),
    ("b035", "先进制造工程大楼", "lab", 1100, -360, 100, 70, 0, 6, "flat", "方位估算｜东校区"),
    ("b036", "东校区工程实训中心", "lab", 1720, -200, 90, 60, 0, 4, "flat", "方位估算｜东校区"),
    ("b037", "东校区西门", "gate", 918.3, -82.9, 30, 14, 0, 1, "gable", "POI精确｜腾讯地图:30.512745,114.425575"),
    ("b038", "东北门", "gate", 1800, -400, 28, 14, 0, 1, "gable", "方位估算｜珞喻东路"),
    ("b039", "东小门", "gate", 1750, 100, 26, 12, 0, 1, "gable", "方位估算｜东区运动区东侧"),
    ("b040", "生命科学与技术学院", "lab", 1450, -560, 82, 50, 0, 5, "flat", "方位估算｜东校区"),
    ("b041", "东五楼", "teaching", 1050, -530, 82, 42, 0, 5, "flat", "方位估算｜东校区"),
    ("b042", "东十教学科研楼", "teaching", 1250, -570, 90, 50, 0, 6, "flat", "方位估算｜东校区"),
    ("b043", "国际学术交流中心", "other", 560, -1080, 80, 60, 0, 6, "flat", "方位估算｜喻家湖南岸，原位置在西校区为错位已修正"),
]


def make_buildings(area, rows):
    return {
        "area": area,
        "buildings": [
            {
                "id": bid,
                "name": name,
                "category": cat,
                "footprint": rect(x, z, w, d, ang),
                "levels": lv,
                "height": 27.5 if name == "光谷体育馆" else None,
                "roof": roof,
                "note": note,
            }
            for bid, name, cat, x, z, w, d, ang, lv, roof, note in rows
        ],
    }


# ---------- 路网 ----------
# (id, name, kind, width, path)
ROADS = [
    ("r001", "珞喻路", "main", 24, [[-1500, 492], [-700, 492], [0, 492], [900, 492], [1900, 492]]),
    ("r002", "南大门主干道", "main", 12, [[-266, 448], [-266, 200], [-424, -59], [-330, -180], [-150, -600]]),
    ("r003", "校园东西主干道", "main", 12, [[-703, 470], [-300, 400], [200, 340], [918, -83], [1450, -190]]),
    ("r004", "喻家路", "sub", 8, [[-800, -400], [-100, -380], [600, -330], [1100, -350]]),
    ("r005", "韵苑路", "sub", 8, [[1000, 100], [1350, 100], [1750, 100]]),
    ("r006", "图书馆—西十二路", "sub", 8, [[-424, -59], [-700, 150], [-853, 315]]),
    ("r007", "中心操场环路", "walk", 5, [[100, 250], [450, 250], [450, 450], [100, 450], [100, 250]]),
    ("r008", "东九楼—光电实验室路", "sub", 8, [[490, -450], [490, -250]]),
    ("r009", "紫菘公寓内部路", "sub", 8, [[-1400, 100], [-1200, 100], [-1000, 100]]),
    ("r010", "韵苑公寓内部路", "sub", 8, [[1500, -400], [1650, -400], [1750, -400]]),
    ("r011", "校史馆—大活步道", "walk", 5, [[-239, 35], [-200, -150], [-197, -287]]),
]

# ---------- 绿地 ----------
# (id, name, kind, polygon)
GREENS = [
    ("g001", "青年园", "park", poly(-608, -160, 130, 120, 12)),
    ("g002", "中心操场", "field", poly(271, 334, 210, 130)),
    ("g003", "西区操场", "field", poly(-1180, 250, 150, 100)),
    ("g004", "东区操场", "field", poly(1560, 250, 180, 110)),
    ("g005", "喻家山", "park", poly(22, -1073, 700, 420, 18)),
    ("g006", "爱因斯坦广场", "plaza", poly(620, -160, 110, 90)),
    ("g007", "图书馆前广场", "plaza", poly(-424, 20, 110, 90)),
    ("g008", "韵苑牡丹园", "park", poly(1600, -110, 110, 90)),
    ("g009", "半山荷园", "park", poly(-120, -720, 130, 110)),
    ("g010", "马鞍山森林公园", "park", poly(2350, -900, 480, 400, 25)),
    ("g011", "醉晚亭绿地", "lawn", poly(150, 190, 150, 120)),
]

# ---------- 水体 ----------
WATERS = [
    ("w001", "镜湖", poly(150, 190, 120, 78, 10)),
    ("w002", "东九湖", poly(840, -380, 130, 76, -8)),
    ("w003", "喻家湖", poly(430, -1290, 380, 190, 15)),
    ("w004", "湖溪河", poly(760, -920, 320, 55, -22)),
]

# ---------- 树规则 ----------
TREE_RULES = [
    {"along": "r001", "spacing": 22, "offset": 9, "kind": "tall"},
    {"along": "r002", "spacing": 16, "offset": 7, "kind": "round"},
    {"along": "r003", "spacing": 16, "offset": 7, "kind": "round"},
    {"along": "r004", "spacing": 20, "offset": 7, "kind": "tall"},
    {"along": "r005", "spacing": 17, "offset": 6, "kind": "round"},
    {"along": "r006", "spacing": 20, "offset": 7, "kind": "round"},
    {"in": "g001", "density": 0.014, "kind": "mix"},
    {"in": "g005", "density": 0.008, "kind": "conifer"},
    {"in": "g008", "density": 0.012, "kind": "mix"},
    {"in": "g009", "density": 0.012, "kind": "mix"},
    {"in": "g010", "density": 0.006, "kind": "conifer"},
    {"in": "g011", "density": 0.010, "kind": "round"},
]


def write_json(path, data):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8", newline="\n") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
        f.write("\n")
    print("  写出", os.path.relpath(path, os.path.dirname(OUT)))


def main():
    print("原点 lat/lng:", ORIGIN_LAT, ORIGIN_LNG, "| 每经度米:", round(M_PER_LNG, 1))

    # index.json：只改 origin / bounds，其余保留
    idx_path = os.path.join(OUT, "index.json")
    with open(idx_path, encoding="utf-8") as f:
        index = json.load(f)
    index["origin"] = {
        "lat": ORIGIN_LAT,
        "lng": ORIGIN_LNG,
        "note": "校园几何中心，由腾讯地图 POI 反推（GCJ-02）。仅数据生产阶段使用，业务代码不读。",
    }
    index["bounds"] = {"minX": -1550, "maxX": 1950, "minZ": -1350, "maxZ": 620}
    index["_source"] = "腾讯地图 POI 经纬度 + 学校官方迎新地图方位描述；每栋楼 note 标注精确/估算"
    write_json(idx_path, index)

    write_json(os.path.join(OUT, "buildings", "main.json"), make_buildings("main", MAIN))
    write_json(os.path.join(OUT, "buildings", "east.json"), make_buildings("east", EAST))

    write_json(os.path.join(OUT, "roads.json"), {
        "roads": [
            {"id": rid, "name": name, "kind": kind, "width": width, "path": path}
            for rid, name, kind, width, path in ROADS
        ]
    })

    write_json(os.path.join(OUT, "greens.json"), {
        "greens": [
            {"id": gid, "name": name, "kind": kind, "polygon": polygon}
            for gid, name, kind, polygon in GREENS
        ]
    })

    write_json(os.path.join(OUT, "waters.json"), {
        "waters": [{"id": wid, "name": name, "polygon": polygon} for wid, name, polygon in WATERS]
    })

    write_json(os.path.join(OUT, "trees.json"), {"rules": TREE_RULES, "trees": []})

    # 自检
    ids = [r[0] for r in MAIN + EAST]
    assert len(ids) == len(set(ids)), "id 重复！"
    assert all(i.startswith("b") and len(i) == 4 for i in ids), "id 格式错！"
    print("完成：%d 栋楼（主校区 %d + 东区 %d），%d 条路，%d 块绿地，%d 处水体" %
          (len(ids), len(MAIN), len(EAST), len(ROADS), len(GREENS), len(WATERS)))


if __name__ == "__main__":
    main()
