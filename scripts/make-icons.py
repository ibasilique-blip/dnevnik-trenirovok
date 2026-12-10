#!/usr/bin/env python3
"""Draw the home-screen icon: an orange tile with a white dumbbell."""
import struct
import zlib
from pathlib import Path

ORANGE = (255, 90, 31, 255)
WHITE = (255, 255, 255, 255)


def rounded(x, y, w, h, r, cx, cy):
    if cx < x or cy < y or cx >= x + w or cy >= y + h:
        return False
    dx = 0
    if cx < x + r:
        dx = x + r - cx
    elif cx >= x + w - r:
        dx = cx - (x + w - r - 1)
    dy = 0
    if cy < y + r:
        dy = y + r - cy
    elif cy >= y + h - r:
        dy = cy - (y + h - r - 1)
    if dx and dy:
        return dx * dx + dy * dy <= r * r
    return True


def inside_disc(cx, cy, x, y, rx, ry):
    return ((cx - x) / rx) ** 2 + ((cy - y) / ry) ** 2 <= 1


def pixel(size, x, y):
    if not rounded(0, 0, size, size, int(size * 0.22), x, y):
        return (0, 0, 0, 0)
    s = size / 512
    cx, cy = x / s, y / s
    # plates
    plates = [
        (118, 256, 36, 92),
        (168, 256, 24, 70),
        (344, 256, 24, 70),
        (394, 256, 36, 92),
    ]
    bar = 150 <= cx <= 362 and 236 <= cy <= 276
    if bar or any(inside_disc(cx, cy, px, py, rx, ry) for px, py, rx, ry in plates):
        return WHITE
    return ORANGE


def write_png(path, size):
    raw = bytearray()
    for y in range(size):
        raw.append(0)
        for x in range(size):
            raw.extend(pixel(size, x, y))
    def chunk(tag, data):
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)
    ihdr = struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0)
    png = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", zlib.compress(bytes(raw), 9)) + chunk(b"IEND", b"")
    path.write_bytes(png)


root = Path(__file__).resolve().parents[1] / "public"
root.mkdir(exist_ok=True)
for name, size in [("icon-192.png", 192), ("icon-512.png", 512), ("apple-touch-icon.png", 180)]:
    write_png(root / name, size)
    print(name, size)
