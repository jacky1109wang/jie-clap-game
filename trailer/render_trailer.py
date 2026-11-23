"""Render the 60 s first-cut trailer from game stills.

No voice-over. Frames are streamed directly into ffmpeg.
"""
from __future__ import annotations

import math
import random
import subprocess
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parents[1]
REF = ROOT / "reference"
OUT = Path(__file__).resolve().parent / "JIE-tap-battle-trailer-v1.6.mp4"
CLIPS = Path(__file__).resolve().parent / "clips"
AUDIO = Path(__file__).resolve().parent / "trailer_audio_short.wav"
FFMPEG = Path(
    r"C:\Users\jacky\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\python\Lib\site-packages\imageio_ffmpeg\binaries\ffmpeg-win-x86_64-v9.0.2.exe"
)

W, H = 1280, 720
FPS = 30
DUR = 59.2
FRAMES = int(FPS * DUR)
TIMELINE_SHIFT = 0.8
SHIFT_AFTER = 10.2
SERIF = r"C:\Windows\Fonts\STZHONGS.TTF"
SONG = r"C:\Windows\Fonts\STSONG.TTF"
SANS = r"C:\Windows\Fonts\msyh.ttc"
GOLD = (230, 188, 120)
WARM = (242, 234, 220)
MUTED = (170, 165, 155)
GREEN = (155, 211, 159)
RED = (214, 109, 89)
BLACK = (4, 7, 11)

rng = random.Random(803803)
_cache: dict[str, Image.Image] = {}


def font(path: str, size: int) -> ImageFont.FreeTypeFont:
    return ImageFont.truetype(path, size)


F_TITLE = font(SERIF, 72)
F_BIG = font(SONG, 66)
F_H1 = font(SONG, 48)
F_H2 = font(SANS, 30)
F_BODY = font(SANS, 22)
F_SMALL = font(SANS, 16)
F_SMALL_SERIF = font(SONG, 18)
F_BADGE = font(SONG, 20)
F_CLAP = font(SONG, 150)
F_PHASE = font(SERIF, 54)


def clamp(x, lo=0.0, hi=1.0):
    return max(lo, min(hi, x))


def smooth(a: float, b: float, x: float) -> float:
    if b <= a:
        return 1.0 if x >= b else 0.0
    p = clamp((x - a) / (b - a))
    return p * p * (3 - 2 * p)


def fade_window(t: float, start: float, end: float, fin=0.5, fout=0.5) -> float:
    return smooth(start, start + fin, t) * (1 - smooth(end - fout, end, t))


def cover_image(path: str) -> Image.Image:
    if path in _cache:
        return _cache[path]
    img = Image.open(path).convert("RGB")
    scale = max(W / img.width, H / img.height)
    nw, nh = int(img.width * scale + 0.5), int(img.height * scale + 0.5)
    img = img.resize((nw, nh), Image.Resampling.LANCZOS)
    left = (nw - W) // 2
    top = (nh - H) // 2
    img = img.crop((left, top, left + W, top + H))
    _cache[path] = img
    return img


def clip_files(name: str):
    return sorted((CLIPS / name).glob("*.jpg"))


def clip_frame(name: str, progress: float) -> Image.Image:
    files = clip_files(name)
    if not files:
        raise FileNotFoundError(f"missing clip: {name}")
    idx = int(clamp(progress) * (len(files) - 1))
    img = Image.open(files[idx]).convert("RGB")
    if img.size != (W, H):
        img = img.resize((W, H), Image.Resampling.LANCZOS)
    return img


def clip_still_scene(name: str, t: float, start: float, end: float, frame_index: int, *, dark=0.9, zoom=0.03) -> Image.Image:
    files = clip_files(name)
    idx = max(0, min(len(files) - 1, frame_index))
    img = Image.open(files[idx]).convert("RGB")
    if img.size != (W, H):
        img = img.resize((W, H), Image.Resampling.LANCZOS)
    progress = clamp((t - start) / max(end - start, 0.01))
    z = 1.0 + zoom * (0.25 + 0.75 * progress)
    cw, ch = int(W / z), int(H / z)
    px, py = (W - cw) // 2, (H - ch) // 2
    img = img.crop((px, py, px + cw, py + ch)).resize((W, H), Image.Resampling.LANCZOS)
    img = ImageEnhance.Brightness(img).enhance(dark)
    img = ImageEnhance.Color(img).enhance(0.95)
    return img


def clip_scene(name: str, t: float, start: float, end: float, *, dark=0.8, zoom=0.01, frame_lo=0.0, frame_hi=1.0) -> Image.Image:
    progress = clamp((t - start) / max(end - start, 0.01))
    frame_progress = frame_lo + progress * (frame_hi - frame_lo)
    img = clip_frame(name, frame_progress)
    if zoom:
        z = 1.0 + zoom * (0.4 + 0.6 * progress)
        cw, ch = int(W / z), int(H / z)
        px, py = (W - cw) // 2, (H - ch) // 2
        img = img.crop((px, py, px + cw, py + ch)).resize((W, H), Image.Resampling.LANCZOS)
    img = ImageEnhance.Brightness(img).enhance(dark)
    img = ImageEnhance.Color(img).enhance(0.95)
    return img


def scene_photo(path: str, t: float, start: float, end: float, zoom=0.06, pan=(0.0, 0.0), dark=0.5) -> Image.Image:
    img = cover_image(str(path)).copy()
    p = clamp((t - start) / max(end - start, 0.01))
    z = 1.0 + zoom * (0.35 + 0.65 * p)
    if z > 1.001:
        cw, ch = int(W / z), int(H / z)
        px = int((W - cw) * (0.5 + pan[0] * (p - 0.5)))
        py = int((H - ch) * (0.5 + pan[1] * (p - 0.5)))
        img = img.crop((px, py, px + cw, py + ch)).resize((W, H), Image.Resampling.LANCZOS)
    img = ImageEnhance.Brightness(img).enhance(dark)
    img = ImageEnhance.Color(img).enhance(0.92)
    return img


def darken(img: Image.Image, amount=0.4) -> Image.Image:
    overlay = Image.new("RGBA", (W, H), (2, 5, 8, int(255 * amount)))
    return Image.alpha_composite(img.convert("RGBA"), overlay).convert("RGB")


def vignette(img: Image.Image) -> Image.Image:
    # cached radial mask
    if "vignette" not in _cache:
        mask = Image.new("L", (W, H), 0)
        d = ImageDraw.Draw(mask)
        for i in range(60):
            a = int(7 * (1 - i / 60) ** 1.8)
            d.rectangle((i * 8, i * 5, W - i * 8, H - i * 5), outline=a, width=10)
        _cache["vignette"] = mask
    black = Image.new("RGB", (W, H), (2, 4, 7))
    return Image.composite(black, img, _cache["vignette"]).convert("RGB")


def text_layer():
    return Image.new("RGBA", (W, H), (0, 0, 0, 0))


def draw_text(layer, xy, text, fnt, fill, alpha=255, anchor="mm", spacing=0, stroke=0):
    if alpha <= 1:
        return
    d = ImageDraw.Draw(layer)
    if spacing and len(text) > 1:
        widths = [d.textlength(ch, font=fnt) for ch in text]
        total = sum(widths) + spacing * (len(text) - 1)
        x = xy[0] - total / 2
        for ch, w in zip(text, widths):
            d.text((x, xy[1]), ch, font=fnt, fill=fill + (int(alpha),), anchor="lm")
            x += w + spacing
    else:
        d.text(xy, text, font=fnt, fill=fill + (int(alpha),), anchor=anchor)


def add_gradient(img: Image.Image, top=0.35, bottom=0.55) -> Image.Image:
    grad = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(grad)
    for y in range(H):
        a = int(255 * (top * (1 - y / H) ** 2 + bottom * (y / H) ** 2))
        d.line((0, y, W, y), fill=(2, 5, 8, a))
    return Image.alpha_composite(img.convert("RGBA"), grad).convert("RGB")


def letterbox(img: Image.Image) -> Image.Image:
    d = ImageDraw.Draw(img)
    d.rectangle((0, 0, W, 52), fill=(2, 4, 7))
    d.rectangle((0, H - 52, W, H), fill=(2, 4, 7))
    return img


def finish(img: Image.Image, t: float) -> Image.Image:
    img = letterbox(vignette(img))
    # light film grain
    if "grain" not in _cache:
        g = Image.effect_noise((W, H), 10).convert("L")
        _cache["grain"] = g
    grain = _cache["grain"]
    off = (int(t * 37) % 17, int(t * 53) % 13)
    crop = grain.crop((off[0], off[1], off[0] + W, off[1] + H))
    noise = Image.merge("RGB", (crop, crop, crop))
    img = Image.blend(img, noise, 0.025)
    return img


# ---------------------------------------------------------------------------
# Scenes
# ---------------------------------------------------------------------------

def scene_open(t: float) -> Image.Image:
    img = Image.new("RGB", (W, H), BLACK)
    glow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(glow)
    for r in range(280, 20, -8):
        a = int(1.6 * (1 - r / 280))
        d.ellipse((W / 2 - r, H / 2 - r, W / 2 + r, H / 2 + r), fill=(120, 100, 70, a))
    img = Image.alpha_composite(img.convert("RGBA"), glow).convert("RGB")
    a = fade_window(t, 0.9, 5.0, 1.0, 0.624)
    layer = text_layer()
    draw_text(layer, (W / 2, H / 2), "你，还记得那个游戏吗？", F_H1, WARM, 255 * a)
    return Image.alpha_composite(img.convert("RGBA"), layer).convert("RGB")


def scene_clap(t: float) -> Image.Image:
    # 纯黑背景，不使用游戏截图；保留游戏内拍手的冲击环与粒子语言
    img = Image.new("RGB", (W, H), BLACK)
    glow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    for r in range(360, 20, -10):
        gd.ellipse((W / 2 - r, H / 2 - r, W / 2 + r, H / 2 + r), fill=(78, 57, 38, 1))
    img = Image.alpha_composite(img.convert("RGBA"), glow).convert("RGB")
    layer = text_layer()
    d = ImageDraw.Draw(layer)
    claps = [(5.15, -120, 1.0), (5.39, 120, 0.86)]
    for start, dx, strength in claps:
        age = t - start
        if age < 0 or age > 1.9:
            continue
        p = clamp(age / 1.9)
        for k in range(3):
            r = 80 + age * 270 + k * 36
            a = int(165 * (1 - p) * strength * (1 - k * 0.24))
            d.ellipse((W / 2 - r, H / 2 - r, W / 2 + r, H / 2 + r), outline=(230, 188, 120, a), width=2 if k == 0 else 1)
        for j in range(24):
            ang = (j / 24) * math.tau + start
            rr = 34 + age * 220 * (0.55 + (j % 5) * 0.1)
            px = W / 2 + math.cos(ang) * rr
            py = H / 2 + math.sin(ang) * rr * 0.6
            aa = int(140 * (1 - p) * strength)
            if 0 <= px < W and 0 <= py < H:
                d.ellipse((px - 1.5, py - 1.5, px + 1.5, py + 1.5), fill=(242, 224, 184, aa))
        ca = 255 * strength * clamp(age / 0.06) * (1 - clamp((age - 0.65) / 0.5))
        draw_text(layer, (W / 2 + dx, H / 2 + 6), "啪", F_CLAP, GOLD, ca)
    ca = fade_window(t, 5.7, 7.1, 0.25, 0.45)
    draw_text(layer, (W / 2, H - 116), "啪。啪。", F_SMALL_SERIF, MUTED, 210 * ca)
    return Image.alpha_composite(img.convert("RGBA"), layer).convert("RGB")


def scene_remember(t: float) -> Image.Image:
    img = Image.new("RGB", (W, H), BLACK)
    glow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(glow)
    d.ellipse((W / 2 - 260, H / 2 - 190, W / 2 + 260, H / 2 + 190), fill=(36, 44, 38, 255))
    img = Image.alpha_composite(img.convert("RGBA"), glow.filter(ImageFilter.GaussianBlur(60))).convert("RGB")
    a = fade_window(t, 10.8, 15.8, 0.8, 0.7)
    layer = text_layer()
    draw_text(layer, (W / 2, H / 2), "我记得。", F_H1, WARM, 255 * a, spacing=3)
    return Image.alpha_composite(img.convert("RGBA"), layer).convert("RGB")


def scene_memory(t: float) -> Image.Image:
    specs = [
        (15.5, 19.0, Path(__file__).with_name("old_district.jpg"), 0.07, (0.15, 0.0)),
        (19.0, 21.5, REF / "story-battle.png", 0.06, (0.0, -0.1)),
        (21.5, 23.5, REF / "story-hub.png", 0.06, (-0.2, 0.0)),
    ]
    idx = next((i for i, (a, b, *_rest) in enumerate(specs) if a <= t < b), len(specs) - 1)
    a, b, path, z, pan = specs[idx]
    img = scene_photo(str(path), t, a, b, z, pan, 0.62)
    img = ImageEnhance.Brightness(img).enhance(1.28)
    img = add_gradient(img, 0.3, 0.55)
    # cross fade
    if idx > 0 and t < a + 0.55:
        pa, pb, ppath, pz, ppan = specs[idx - 1]
        prev = scene_photo(str(ppath), min(pb - 0.01, pb), pa, pb, pz, ppan, 0.46)
        prev = add_gradient(prev, 0.35, 0.65)
        img = Image.blend(prev, img, smooth(a, a + 0.55, t))
    layer = text_layer()
    a_text = fade_window(t, 16.2, 23.0, 0.8, 0.8)
    draw_text(layer, (W / 2, H - 98), "四年，一片旧区，一群没把话说完的人。", F_BODY, WARM, 230 * a_text)
    return Image.alpha_composite(img.convert("RGBA"), layer).convert("RGB")


def card_crop(card_id: str) -> Image.Image:
    if card_id in _cache:
        return _cache[card_id]
    rows = {
        "1": (124, 326, 405, 494),
        "2": (418, 326, 700, 494),
        "3": (712, 326, 991, 494),
        "4": (1004, 326, 1293, 494),
        "9": (1004, 650, 1293, 805),
        "8": (1004, 505, 1293, 675),
    }
    guide = Image.open(REF / "guide.png").convert("RGB")
    box = rows[card_id]
    crop = guide.crop(box)
    crop = crop.resize((crop.width * 2, crop.height * 2), Image.Resampling.LANCZOS)
    _cache[card_id] = crop
    return crop


def scene_skill_card(t: float, start, end, card_id, name, desc) -> Image.Image:
    base = scene_photo(str(REF / "guide.png"), t, start, end, 0.05, (0, 0), 0.24)
    base = base.filter(ImageFilter.GaussianBlur(8))
    base = darken(base, 0.48)
    img = base.convert("RGBA")
    card = card_crop(card_id)
    scale = min((W - 300) / card.width, (H - 330) / card.height, 1.35)
    cw, ch = int(card.width * scale), int(card.height * scale)
    card = card.resize((cw, ch), Image.Resampling.LANCZOS).convert("RGBA")
    x = (W - cw) // 2
    y = 170 + (H - 170 - 90 - ch) // 2
    img.alpha_composite(card, (x, y))
    d = ImageDraw.Draw(img)
    d.rectangle((x, y, x + cw, y + ch), outline=(230, 188, 120, 120), width=1)
    layer = text_layer()
    draw_text(layer, (110, 100), name, F_H1, WARM, 245, anchor="lm", spacing=2)
    draw_text(layer, (110, 145), desc, F_SMALL, MUTED, 210, anchor="lm")
    draw_text(layer, (W - 110, 112), "SKILL", F_SMALL_SERIF, GOLD, 150, anchor="rm", spacing=2)
    return Image.alpha_composite(img, layer).convert("RGB")


def scene_skills(t: float) -> Image.Image:
    specs = [
        (23.5, 24.7, "skill_gun", "24 式", "一招一招，想起来。", True, 0.55),
        (24.7, 25.9, "skill_jie", "结", "结 +1 费 · 运营", False, 0.55),
        (25.9, 27.1, "skill_gun", "枪", "1 点 · 攻击", False, 0.48),
        (27.1, 28.3, "skill_gun2", "两枪", "枪 ×2 · 叠加", False, 0.48),
        (28.3, 29.5, "skill_lightning", "电波", "2 点 · 攻击", False, 0.52),
        (29.5, 30.7, "fatal_still", "致命", "3 点 · 攻击", False, 0.0),
        (30.7, 31.9, "skill_quake", "地波", "4 点 · 攻击", False, 0.50),
    ]
    idx = next((i for i, (a, b, *_r) in enumerate(specs) if a <= t < b), len(specs) - 1)
    a, b, cid, name, desc, intro, frame_hi = specs[idx]
    if cid == "fatal_still":
        img = scene_photo(str(REF / "v4-slash.png"), t, a, b, 0.07, (0.15, 0), 0.58)
    else:
        img = clip_scene(cid, t, a, b, dark=0.9, zoom=0.02, frame_hi=frame_hi)
    img = add_gradient(img, 0.35, 0.55)
    if intro:
        layer = text_layer()
        draw_text(layer, (W / 2, H / 2 - 30), "24 式", F_H1, GOLD, 245, spacing=5)
        draw_text(layer, (W / 2, H / 2 + 30), desc, F_BODY, WARM, 220)
        return Image.alpha_composite(img.convert("RGBA"), layer).convert("RGB")
    img = img.convert("RGBA")
    panel = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    pd = ImageDraw.Draw(panel)
    pd.rounded_rectangle((W / 2 - 280, H - 158, W / 2 + 310, H - 42), radius=10, fill=(4, 7, 10, 218), outline=(230, 188, 120, 70), width=1)
    img = Image.alpha_composite(img, panel)
    layer = text_layer()
    draw_text(layer, (W / 2, H - 118), name, F_H1, WARM, 245, spacing=2)
    draw_text(layer, (W / 2, H - 78), desc, F_SMALL, MUTED, 210)
    return Image.alpha_composite(img, layer).convert("RGB")


def scene_story(t: float) -> Image.Image:
    specs = [
        (31.9, 34.3, REF / "story-hub.png", 0.06, (0.15, 0)),
        (34.3, 37.0, REF / "story-dialogue.png", 0.07, (-0.1, 0.1)),
        (37.0, 39.9, REF / "story-battle.png", 0.07, (0.0, -0.1)),
    ]
    idx = next((i for i, (a, b, *_r) in enumerate(specs) if a <= t < b), len(specs) - 1)
    a, b, path, z, pan = specs[idx]
    img = scene_photo(str(path), t, a, b, z, pan, 0.64)
    img = add_gradient(img, 0.3, 0.55)
    if idx > 0 and t < a + 0.55:
        pa, pb, ppath, pz, ppan = specs[idx - 1]
        prev = scene_photo(str(ppath), pb - 0.01, pa, pb, pz, ppan, 0.48)
        prev = add_gradient(prev, 0.35, 0.6)
        img = Image.blend(prev, img, smooth(a, a + 0.55, t))
    layer = text_layer()
    a_text = fade_window(t, 33.2, 39.2, 0.8, 0.8)
    draw_text(layer, (W / 2, H - 100), "他们把名字藏在账本里。", F_BODY, WARM, 230 * a_text)
    draw_text(layer, (W / 2, H - 65), "你只能一招一招拍回来。", F_BODY, GOLD, 220 * a_text)
    return Image.alpha_composite(img.convert("RGBA"), layer).convert("RGB")


def scene_boss(t: float) -> Image.Image:
    img = clip_scene("boss", t, 39.9, 48.4, dark=0.9, zoom=0.015)
    img = add_gradient(img, 0.4, 0.65)
    panel_phase = 3 if t >= 43.2 else 2 if t >= 41.8 else 1
    boss_hp = "3.0" if panel_phase == 3 else "2.0"
    boss_boxes = "4" if panel_phase == 3 else "8" if panel_phase == 2 else "12"
    # moving stripes
    overlay = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(overlay)
    phase = (t * 12) % 90
    for x in range(-H, W + H, 90):
        d.line((x + phase, 0, x + phase - H * 0.3, H), fill=(150, 200, 155, 12), width=2)
    # quick green flash on each phase beat
    for start in (40.4, 41.8, 43.2):
        flash = max(0.0, 1 - (t - start) / 0.18) if t >= start else 0.0
        if flash > 0:
            d.rectangle((0, 0, W, H), fill=(120, 205, 122, int(55 * flash)))
    img = Image.alpha_composite(img.convert("RGBA"), overlay).convert("RGB")
    # 覆盖右侧截图面板，完全按当前阶段重绘血量/留样盒
    patch = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    pd = ImageDraw.Draw(patch)
    pd.rounded_rectangle((810, 302, 1210, 478), radius=8, fill=(6, 12, 8, 255), outline=(126, 196, 128, 80), width=1)
    img = Image.alpha_composite(img.convert("RGBA"), patch).convert("RGB")
    # bright boss name with glow
    boss_green = (188, 238, 184)
    glow_layer = text_layer()
    draw_text(glow_layer, (W / 2, 94), "绿色怪捷", F_H1, boss_green, 230, spacing=4)
    img = Image.alpha_composite(
        img.convert("RGBA"),
        glow_layer.filter(ImageFilter.GaussianBlur(15)),
    ).convert("RGB")
    layer = text_layer()
    d = ImageDraw.Draw(layer)
    # dust
    for i in range(34):
        r = random.Random(i * 977)
        x = r.randrange(80, W - 80)
        y = (r.randrange(0, H) + t * r.randrange(15, 45)) % (H - 100)
        a = int(40 + 48 * (0.5 + 0.5 * math.sin(t * 1.7 + i)))
        d.ellipse((x, y, x + 2, y + 2), fill=(225, 216, 177, a))
    draw_text(layer, (W / 2, 94), "绿色怪捷", F_H1, boss_green, 250, spacing=4)
    draw_text(layer, (W / 2, 140), f"留样盒 {boss_boxes} · 第 {panel_phase} 阶段", F_SMALL_SERIF, MUTED, 190, spacing=2)
    # 右侧状态面板：随阶段同步血量、留样盒与阶段
    draw_text(layer, (900, 324), "绿色怪捷", F_SMALL_SERIF, boss_green, 230, anchor="lm", spacing=1)
    draw_text(layer, (900, 356), "生命", F_SMALL, MUTED, 205, anchor="lm")
    draw_text(layer, (1180, 362), boss_hp, F_H2, WARM, 235, anchor="rm")
    draw_text(layer, (900, 390), "点数 2 · 免单 1", F_SMALL, MUTED, 180, anchor="lm")
    draw_text(layer, (900, 426), f"留样盒 {boss_boxes}", F_SMALL_SERIF, GOLD, 225, anchor="lm", spacing=1)
    draw_text(layer, (1160, 458), f"第 {panel_phase} 阶段", F_SMALL_SERIF, GOLD, 220, anchor="rm", spacing=1)
    # tighter phase beats
    phases = [(40.4, "第 1 阶段"), (41.8, "第 2 阶段"), (43.2, "第 3 阶段")]
    for start, label in phases:
        aa = fade_window(t, start, start + 1.65, 0.25, 0.28)
        draw_text(layer, (W / 2, 205), label, F_PHASE, boss_green if "3" in label else GOLD, 238 * aa, spacing=5)
    # 阶段字出现时压暗底图，避免静态 UI 的阶段文字与大字打架
    veil = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    vd = ImageDraw.Draw(veil)
    for start, _label in phases:
        aa = fade_window(t, start, start + 1.65, 0.25, 0.28)
        if aa > 0:
            vd.rectangle((0, 0, W, H), fill=(3, 7, 5, int(105 * aa)))
    img = Image.alpha_composite(img.convert("RGBA"), veil).convert("RGB")
    return Image.alpha_composite(img.convert("RGBA"), layer).convert("RGB")


def scene_endings(t: float) -> Image.Image:
    img = Image.new("RGB", (W, H), (6, 8, 12))
    # subtle green glow
    glow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(glow)
    d.ellipse((W / 2 - 330, H / 2 - 220, W / 2 + 330, H / 2 + 220), fill=(44, 67, 48, 255))
    img = Image.alpha_composite(img.convert("RGBA"), glow.filter(ImageFilter.GaussianBlur(70))).convert("RGB")
    layer = text_layer()
    d = ImageDraw.Draw(layer)
    a = fade_window(t, 48.4, 54.5, 0.65, 0.6)
    draw_text(layer, (W / 2, 312), "绿厅的灯一排排熄灭。", F_H1, WARM, 235 * a, spacing=2)
    ha = fade_window(t, 51.2, 54.0, 0.5, 0.5)
    draw_text(layer, (W / 2, 398), "绿色怪捷在暗处等待。", F_H1, GREEN, 238 * ha, spacing=2)
    return Image.alpha_composite(img.convert("RGBA"), layer).convert("RGB")


def scene_title(t: float) -> Image.Image:
    img = Image.new("RGB", (W, H), (3, 5, 8))
    glow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(glow)
    d.ellipse((W / 2 - 360, H / 2 - 250, W / 2 + 360, H / 2 + 250), fill=(52, 44, 30, 255))
    img = Image.alpha_composite(img.convert("RGBA"), glow.filter(ImageFilter.GaussianBlur(80))).convert("RGB")
    layer = text_layer()
    d = ImageDraw.Draw(layer)
    a = fade_window(t, 54.6, 60.0, 0.7, 0.4)
    draw_text(layer, (W / 2, 310), "结 · 拍手对战", F_TITLE, WARM, 250 * a, spacing=6)
    draw_text(layer, (W / 2, 390), "一条旧区的回声道，等你拍响。", F_H2, MUTED, 220 * a, spacing=1)
    draw_text(layer, (W / 2, 490), "全八章 · 24 式 · 12 个留样盒", F_SMALL_SERIF, GOLD, 210 * a, spacing=2)
    draw_text(layer, (W / 2, 540), "即将推出", F_SMALL, MUTED, 190 * a, spacing=4)
    return Image.alpha_composite(img.convert("RGBA"), layer).convert("RGB")


segments = [
    (0.0, 5.0, scene_open),
    (5.0, 11.0, scene_clap),
    (11.0, 15.5, scene_remember),
    (15.5, 23.5, scene_memory),
    (23.5, 31.9, scene_skills),
    (31.9, 39.9, scene_story),
    (39.9, 48.4, scene_boss),
    (48.4, 54.5, scene_endings),
    (54.5, 60.0, scene_title),
]


def render(t: float) -> Image.Image:
    ot = t if t <= SHIFT_AFTER else t + TIMELINE_SHIFT
    idx = next((i for i, (a, b, _f) in enumerate(segments) if a <= ot < b), len(segments) - 1)
    a, b, f = segments[idx]
    img = f(ot)
    # cross fade from previous segment
    if idx > 0 and ot < a + 0.45:
        pa, pb, pf = segments[idx - 1]
        prev = pf(min(pb - 0.02, pb))
        img = Image.blend(prev, img, smooth(a, a + 0.45, ot))
    # fade in/out at very start/end
    if t < 0.8:
        img = Image.blend(Image.new("RGB", (W, H), BLACK), img, smooth(0, 0.8, t))
    if t > DUR - 0.8:
        img = Image.blend(img, Image.new("RGB", (W, H), BLACK), smooth(DUR - 0.8, DUR, t))
    return finish(img, t)


def main():
    if not AUDIO.exists():
        raise SystemExit("missing trailer_audio.wav")
    cmd = [
        str(FFMPEG), "-y", "-hide_banner", "-loglevel", "error",
        "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
        "-i", str(AUDIO),
        "-c:v", "libx264", "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p",
        "-c:a", "aac", "-b:a", "192k", "-shortest", "-movflags", "+faststart",
        str(OUT),
    ]
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    assert proc.stdin is not None
    for i in range(FRAMES):
        t = i / FPS
        frame = render(t)
        proc.stdin.write(frame.tobytes())
        if i % 150 == 0:
            print(f"{i}/{FRAMES}  {t:5.1f}s", flush=True)
    proc.stdin.close()
    code = proc.wait()
    if code != 0:
        raise SystemExit(f"ffmpeg failed: {code}")
    print("OUT", OUT, f"{OUT.stat().st_size / 1e6:.1f} MB")


if __name__ == "__main__":
    main()
