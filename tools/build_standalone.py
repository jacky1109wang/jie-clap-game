#!/usr/bin/env python3
"""Build a fully self-contained, double-clickable HTML version of the game.

The normal game uses ES modules and fetch() for the gzip policy tables, which
requires a local HTTP server. This builder inlines CSS, JavaScript and the two
gzip tables so the result also works from file:// and can be forwarded as one
file. It intentionally has no external dependencies.
"""
from __future__ import annotations

import argparse
import base64
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
GAME = ROOT / "game"
DIST = ROOT / "dist"
MODULES = ["skills.js", "engine.js", "difficulty.js", "story.js", "ai.js", "fx.js", "audio.js", "app.js"]

IMPORT_START = re.compile(r"^\s*import\b")
EXPORT_START = re.compile(r"^export\s+", re.MULTILINE)


def strip_imports(source: str) -> str:
    lines = source.splitlines()
    out: list[str] = []
    in_import = False
    for line in lines:
        if not in_import and IMPORT_START.match(line):
            in_import = True
            if line.rstrip().endswith(";"):
                in_import = False
            continue
        if in_import:
            if line.rstrip().endswith(";"):
                in_import = False
            continue
        out.append(line)
    return "\n".join(out)


def build_bundle() -> str:
    parts: list[str] = []
    for module in MODULES:
        source = (GAME / "js" / module).read_text(encoding="utf-8")
        source = strip_imports(source)
        source = EXPORT_START.sub("", source)
        if re.search(r"^\s*(?:import|export)\b", source, re.MULTILINE):
            raise RuntimeError(f"Unstripped import/export remains in {module}")
        parts.append(f"\n/* ---- {module} ---- */\n{source}\n")
    body = "".join(parts)
    return (
        "(function () {\n"
        '"use strict";\n'
        + body
        + "\n})();\n"
    )


def main(dragon_fx: bool = False, out_name: str = "结-拍手对战.html") -> None:
    DIST.mkdir(exist_ok=True)
    html = (GAME / "index.html").read_text(encoding="utf-8")
    qr_data = base64.b64encode((GAME / "credit-qr.jpg").read_bytes()).decode("ascii")
    html = html.replace('src="credit-qr.jpg"', f'src="data:image/jpeg;base64,{qr_data}"')
    if dragon_fx:
        html = html.replace(
            '<script type="module" src="js/app.js"></script>',
            '<script>window.__JIE_DRAGON_TITLE_FX__ = true;</script>\n'
            '<script type="module" src="js/app.js"></script>',
        )

    css_parts = []
    for name in ("game.css", "battle.css", "fx.css", "story.css"):
        css = (GAME / "css" / name).read_text(encoding="utf-8")
        css_parts.append(f"\n/* ---- {name} ---- */\n{css}\n")
    css_block = "<style>\n" + "".join(css_parts) + "</style>"

    link_pattern = re.compile(
        r'\s*<link rel="stylesheet" href="css/game\.css">\s*'
        r'<link rel="stylesheet" href="css/battle\.css">\s*'
        r'<link rel="stylesheet" href="css/fx\.css">\s*'
        r'<link rel="stylesheet" href="css/story\.css">'
    )
    html, count = link_pattern.subn("\n  " + css_block, html)
    if count != 1:
        raise RuntimeError("Could not find the four stylesheet links")

    tables = {}
    for name in ("jie_V.json.gz", "jie_pi.json.gz", "jie_boss_pi.json.gz", "jie_story_pi.json.gz"):
        data = (GAME / "data" / name).read_bytes()
        tables[name] = base64.b64encode(data).decode("ascii")

    roars = {}
    for name in ("dragon-cyan.wav", "dragon-gold.wav"):
        data = (GAME / "audio" / name).read_bytes()
        roars[name.replace("dragon-", "").replace(".wav", "")] = base64.b64encode(data).decode("ascii")

    bundle = build_bundle()
    if "</script" in bundle.lower():
        raise RuntimeError("Bundle contains a literal </script>")

    table_js = (
        "window.__JIE_EMBEDDED_TABLES__ = {\n"
        + ",\n".join(f'  "{name}": "{data}"' for name, data in tables.items())
        + "\n};\n"
        "window.__JIE_ROARS__ = {\n"
        + ",\n".join(f'  "{name}": "{data}"' for name, data in roars.items())
        + "\n};\n"
    )

    script_block = (
        "<script>\n"
        + table_js
        + "</script>\n"
        + "<script>\n"
        + bundle
        + "</script>"
    )
    script_pattern = re.compile(r'<script type="module" src="js/app\.js"></script>')
    html, count = script_pattern.subn(script_block, html)
    if count != 1:
        raise RuntimeError("Could not find the app module script tag")

    html = html.replace(
        "<title>结 · 拍手对战</title>",
        "<title>结 · 拍手对战 · 单文件版</title>",
        1,
    )

    out = DIST / out_name
    out.write_text(html, encoding="utf-8")
    ascii_out = DIST / ("jie-standalone-dragon.html" if dragon_fx else "jie-standalone.html")
    ascii_out.write_bytes(out.read_bytes())
    print(f"built: {out} ({out.stat().st_size / 1024 / 1024:.2f} MB)")
    print(f"copy : {ascii_out}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--dragon-fx", action="store_true", help="enable 青龍波/金龍波 title FX")
    parser.add_argument("--out", default="结-拍手对战.html")
    args = parser.parse_args()
    main(args.dragon_fx, args.out)
