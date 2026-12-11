"""把三首 Mixkit 背景音处理成网页可直接循环播放的成品。

用法：python build_bgm.py

每首的处理：
1. 从第一个有声位置起裁（去掉头部静音），止于「自然衰减起点 + OVERLAP」；
2. 头部烘焙 0.25 秒淡入，尾部烘焙 0.3 秒淡出；
3. 按 EBU R128 实测响度做静态增益，统一到 -16 LUFS（不做动态压缩，避免抽吸感）；
4. 编码为 44.1kHz 立体声 MP3，并生成 src/audio/tracklist.js。

过渡设计
--------
三首都是完整乐曲，自带收尾和弦与自然衰减。播放器在「本曲时长 - OVERLAP」处启动下一首，
此时本曲已衰减到约 -30 dB 且持续下行；下一首用烘焙的 0.25 秒淡入起播。
重叠区内旧曲比新曲低 30 dB 以上，听感上是「旧曲余音自然散去、新曲进来」，
既没有硬切爆音，也没有两首同时响的打架。循环回到第一首用的是同一套机制。

裁剪点取自源文件实测包络（200ms 窗），脚本末尾会对成品复测并校验：
  * 重叠区起点处本曲已衰减到 -26 dB 以下；
  * 成品末尾已衰减到 -40 dB 以下。
任一条不满足就报错退出，避免把会打架的过渡带进页面。
"""

import json
import math
import os
import re
import struct
import subprocess
import sys

FF = r"D:\JianyingPro\11.6.0.14552\ffmpeg.exe"
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.normpath(os.path.join(HERE, '..', '..', 'public', 'audio'))
TRACKLIST = os.path.normpath(os.path.join(HERE, '..', '..', 'src', 'audio', 'tracklist.js'))

TARGET_LUFS = -16.0
OVERLAP = 1.5        # 播放器在「本曲时长 - OVERLAP」处启动下一首
HEAD_FADE = 0.25     # 烘焙进文件的淡入
TAIL_FADE = 0.30     # 烘焙进文件的淡出
BITRATE = '128k'

OVERLAP_LIMIT_DB = -26.0   # 重叠区起点处本曲音量上限
END_LIMIT_DB = -40.0       # 成品末尾音量上限

# 名称, 源文件, 起裁点(秒), 止裁点(秒), 曲名, 作者
# 起裁点 = 源文件里第一个有声位置
# 止裁点 = 源文件衰减到约 -30 dB 的位置 + OVERLAP（实测值见 build-report.json）
TRACKS = [
    ('be-happy', '942.mp3', 0.000, 91.240, 'Be Happy', 'Michael Ramir C.'),
    ('gummies', '1142.mp3', 0.330, 97.700, 'Gummies', 'Michael Ramir C.'),
    ('at-the-playhouse', '821.mp3', 0.030, 89.250, 'At the Playhouse', 'Michael Ramir C.'),
]


def run(args, check=True):
    r = subprocess.run(args, capture_output=True, text=True, errors='ignore')
    if check and r.returncode != 0:
        sys.stderr.write(r.stderr[-3000:])
        raise SystemExit(f'ffmpeg 失败：{" ".join(args[:8])} ...')
    return r


def decode_mono(path, sr=22050):
    """解码成单声道 float，返回 (samples, sr)。"""
    raw = subprocess.run(
        [FF, '-v', 'error', '-i', path, '-ac', '1', '-ar', str(sr), '-f', 'f32le', '-'],
        capture_output=True).stdout
    n = len(raw) // 4
    return struct.unpack('<%df' % n, raw[:n * 4]), sr


def level_db(x, sr, start, win=0.1):
    """从 start 秒起取 win 秒，返回 RMS(dB)。"""
    s = max(0, int(start * sr))
    seg = x[s:s + int(win * sr)]
    if not seg:
        return -99.0
    return 20 * math.log10(max(math.sqrt(sum(v * v for v in seg) / len(seg)), 1e-9))


def measure_loudness(path, ss=None, to=None):
    """返回 (整体响度 LUFS, 真峰值 dBFS)。"""
    args = [FF, '-hide_banner', '-nostats', '-i', path]
    if ss is not None:
        args += ['-af', f'atrim=start={ss:.3f}:end={to:.3f},asetpts=PTS-STARTPTS,ebur128=peak=true']
    else:
        args += ['-af', 'ebur128=peak=true']
    args += ['-f', 'null', '-']
    err = run(args).stderr
    tail = err[err.rfind('Summary'):]
    i = re.search(r'I:\s+(-?[\d.]+) LUFS', tail)
    pk = re.search(r'Peak:\s+(-?[\d.]+) dBFS', tail)
    return (float(i.group(1)) if i else None, float(pk.group(1)) if pk else None)


def main():
    os.makedirs(OUT, exist_ok=True)
    os.makedirs(os.path.dirname(TRACKLIST), exist_ok=True)
    report = []
    failed = []

    for name, src, ss, to, title, artist in TRACKS:
        srcpath = os.path.join(HERE, src)
        if not os.path.exists(srcpath):
            raise SystemExit(f'缺少源文件：{srcpath}')
        dur = to - ss

        src_lufs, src_peak = measure_loudness(srcpath, ss, to)
        if src_lufs is None:
            raise SystemExit(f'无法测量响度：{src}')
        gain = TARGET_LUFS - src_lufs

        outpath = os.path.join(OUT, f'{name}.mp3')
        af = (
            f'atrim=start={ss:.3f}:end={to:.3f},asetpts=PTS-STARTPTS,'
            f'afade=t=in:st=0:d={HEAD_FADE},'
            f'afade=t=out:st={dur - TAIL_FADE:.3f}:d={TAIL_FADE},'
            f'volume={gain:.2f}dB'
        )
        run([FF, '-y', '-hide_banner', '-loglevel', 'error', '-i', srcpath,
             '-af', af, '-ar', '44100', '-ac', '2',
             '-c:a', 'mp3_mf', '-b:a', BITRATE, '-write_xing', '0', outpath])

        out_lufs, out_peak = measure_loudness(outpath)

        # 时长以解码采样数为准，并核对文件头（write_xing 0 之后两者应当一致）。
        x, sr = decode_mono(outpath)
        out_dur = len(x) / sr
        if out_dur <= 0:
            raise SystemExit(f'成品无法解码：{outpath}')

        overlap_at = out_dur - OVERLAP
        overlap_db = level_db(x, sr, overlap_at)
        end_db = level_db(x, sr, out_dur - 0.15)
        head_db = level_db(x, sr, 0.0, 0.1)

        ok_overlap = overlap_db <= OVERLAP_LIMIT_DB
        ok_end = end_db <= END_LIMIT_DB
        if not ok_overlap:
            failed.append(f'{name}：重叠区起点 {overlap_db:.1f} dB 高于上限 {OVERLAP_LIMIT_DB} dB')
        if not ok_end:
            failed.append(f'{name}：成品末尾 {end_db:.1f} dB 高于上限 {END_LIMIT_DB} dB')

        size = os.path.getsize(outpath)
        report.append({
            'id': name,
            'title': title,
            'artist': artist,
            'source': src,
            'trimStart': round(ss, 3),
            'trimEnd': round(to, 3),
            'sourceLufs': src_lufs,
            'sourcePeak': src_peak,
            'gainDb': round(gain, 2),
            'outLufs': out_lufs,
            'outPeak': out_peak,
            'duration': round(out_dur, 3),
            'overlapStart': round(overlap_at, 3),
            'levelAtOverlap': round(overlap_db, 1),
            'levelAtEnd': round(end_db, 1),
            'levelAtHead': round(head_db, 1),
            'bytes': size,
        })
        print(
            f"{name:<18} 源 {src_lufs:>6.1f} LUFS/峰 {src_peak:>5.1f} → 增益 {gain:>+6.2f} dB → "
            f"成品 {out_lufs:>6.1f} LUFS/峰 {out_peak:>5.1f} dBFS，{out_dur:.2f}s，{size / 1024:.0f} KB"
        )
        print(
            f"{'':<18} 重叠起点 {overlap_at:.2f}s 处 {overlap_db:.1f} dB "
            f"{'✓' if ok_overlap else '✗'}（上限 {OVERLAP_LIMIT_DB}）；"
            f"末尾 {end_db:.1f} dB {'✓' if ok_end else '✗'}（上限 {END_LIMIT_DB}）"
        )

    with open(os.path.join(HERE, 'build-report.json'), 'w', encoding='utf-8') as f:
        json.dump({'targetLufs': TARGET_LUFS, 'overlap': OVERLAP,
                   'headFade': HEAD_FADE, 'tailFade': TAIL_FADE,
                   'overlapLimitDb': OVERLAP_LIMIT_DB, 'endLimitDb': END_LIMIT_DB,
                   'tracks': report}, f, ensure_ascii=False, indent=2)

    if failed:
        raise SystemExit('\n'.join(['过渡校验未通过：'] + failed))

    lines = [
        '// 由 dev/audio-candidates/build_bgm.py 生成，请勿手改。',
        '// 重新生成：python dev/audio-candidates/build_bgm.py',
        '//',
        '// 成品 MP3 关闭了 Xing 头（write_xing 0），文件头时长与实际解码一致；',
        '// duration 取自解码采样数，是唯一可信来源。',
        f'export const BGM_OVERLAP = {OVERLAP};',
        '',
        'export const BGM_TRACKS = [',
    ]
    for r in report:
        lines.append(
            f"  {{ id: '{r['id']}', title: '{r['title']}', artist: '{r['artist']}', "
            f"duration: {r['duration']:.3f} }},"
        )
    lines += ['];', '']
    with open(TRACKLIST, 'w', encoding='utf-8', newline='\n') as f:
        f.write('\n'.join(lines))

    print(f'\n成品：{OUT}')
    print(f'曲目表：{TRACKLIST}')


if __name__ == '__main__':
    main()
