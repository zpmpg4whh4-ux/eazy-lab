#!/usr/bin/env python3
"""Genera los iconos PNG de la PWA desde el logo oficial.

Los PNG viven en el repo como texto base64 (`*.png.b64`) porque la vía de
subida solo acepta archivos de texto; este script los decodifica. Si no
están, dibuja el diseño anterior de barras. El workflow de GitHub Pages lo
ejecuta antes de compilar.
"""
import base64
import struct
import zlib
from pathlib import Path

BG = (10, 10, 10)
# (x, y, ancho, alto, color) en un lienzo de 512, igual que el SVG.
BARS = [
    (96, 208, 48, 96, (124, 58, 237)),
    (164, 144, 48, 224, (124, 58, 237)),
    (232, 96, 48, 320, (167, 139, 250)),
    (300, 168, 48, 176, (124, 58, 237)),
    (368, 224, 48, 64, (124, 58, 237)),
]


def inside_rounded(px, py, x, y, w, h, r):
    cx = min(max(px, x + r), x + w - r)
    cy = min(max(py, y + r), y + h - r)
    return (px - cx) ** 2 + (py - cy) ** 2 <= r * r


def render(size):
    scale = size / 512
    rows = []
    for row in range(size):
        py = (row + 0.5) / scale
        line = bytearray([0])  # filtro PNG: ninguno
        for col in range(size):
            px = (col + 0.5) / scale
            color = BG
            for x, y, w, h, bar_color in BARS:
                if inside_rounded(px, py, x, y, w, h, 24):
                    color = bar_color
                    break
            line += bytes(color)
        rows.append(bytes(line))
    return b"".join(rows)


def chunk(kind, data):
    return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data))


def write_png(path, size):
    ihdr = struct.pack(">IIBBBBB", size, size, 8, 2, 0, 0, 0)  # RGB 8 bits
    png = (
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", ihdr)
        + chunk(b"IDAT", zlib.compress(render(size), 9))
        + chunk(b"IEND", b"")
    )
    Path(path).write_bytes(png)
    print(f"{path} ({size}x{size}, {len(png)} bytes)")


if __name__ == "__main__":
    icons = Path(__file__).resolve().parent.parent / "public" / "icons"
    icons.mkdir(parents=True, exist_ok=True)
    for name, size in [("icon-180.png", 180), ("icon-192.png", 192), ("icon-512.png", 512), ("icon-maskable-512.png", 512)]:
        encoded = icons.parent.parent / "assets" / "icons" / f"{name}.b64"
        if encoded.exists():
            (icons / name).write_bytes(base64.b64decode(encoded.read_text()))
            print(f"{icons / name} (logo, desde {encoded.name})")
        else:
            write_png(icons / name, size)
    favicon = icons.parent.parent / "assets" / "icons" / "favicon.ico.b64"
    if favicon.exists():
        (icons.parent / "favicon.ico").write_bytes(base64.b64decode(favicon.read_text()))
        print(f"{icons.parent / 'favicon.ico'} (logo, desde favicon.ico.b64)")
