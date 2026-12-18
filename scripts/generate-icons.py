"""Generate zero-dependency PNG icons for BOUNCE! PWA and Apple touch icon."""

from pathlib import Path
import math
import struct
import zlib


def write_png(path: Path, width: int, height: int, rgba_bytes: bytes) -> None:
    def chunk(tag: bytes, data: bytes) -> bytes:
        return (
            struct.pack("!I", len(data))
            + tag
            + data
            + struct.pack("!I", zlib.crc32(tag + data) & 0xFFFFFFFF)
        )

    raw = bytearray()
    stride = width * 4
    for y in range(height):
        raw.append(0)
        start = y * stride
        raw.extend(rgba_bytes[start : start + stride])

    ihdr = struct.pack("!IIBBBBB", width, height, 8, 6, 0, 0, 0)
    idat = zlib.compress(bytes(raw), level=9)
    png = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", idat) + chunk(b"IEND", b"")
    path.write_bytes(png)


def point_in_star(px: float, py: float, cx: float, cy: float, r_outer: float, r_inner: float) -> bool:
    dx = px - cx
    dy = py - cy
    dist = math.hypot(dx, dy)
    if dist > r_outer:
        return False
    if dist < r_inner * 0.7:
        return True
    angle = math.atan2(dy, dx) + math.pi / 2.0
    sector = (angle % (2.0 * math.pi / 5.0)) - (math.pi / 5.0)
    t = abs(sector) / (math.pi / 5.0)
    limit = r_outer * (1.0 - t) + r_inner * t
    return dist <= limit


def render_icon(size: int) -> bytes:
    buf = bytearray(size * size * 4)
    cx = size * 0.5
    cy = size * 0.40
    rope_y0 = size * 0.63

    for y in range(size):
        ny = y / size
        for x in range(size):
            nx = x / size
            dist_glow = math.hypot(nx - 0.5, ny - 0.35)
            t = min(1.0, dist_glow / 0.75)
            r = int(58 * (1 - t) + 11 * t)
            g = int(18 * (1 - t) + 6 * t)
            b = int(92 * (1 - t) + 20 * t)
            a = 255

            # Rounded border frame
            margin = 0.06
            if margin < nx < 1 - margin and margin < ny < 1 - margin:
                edge = min(nx - margin, 1 - margin - nx, ny - margin, 1 - margin - ny)
                if edge < 0.015:
                    r, g, b = 255, 77, 184

            # Velvet rope arc
            rope_curve_y = rope_y0 + 0.14 * (1.0 - ((nx - 0.5) / 0.36) ** 2)
            if 0.14 <= nx <= 0.86 and abs(ny - rope_curve_y) < 0.036:
                r, g, b = 255, 65, 165

            # Stanchion posts
            if (abs(nx - 0.145) < 0.038 or abs(nx - 0.855) < 0.038) and 0.44 <= ny <= 0.72:
                r, g, b = 245, 178, 36
            if math.hypot(nx - 0.145, ny - 0.43) < 0.052 or math.hypot(nx - 0.855, ny - 0.43) < 0.052:
                r, g, b = 255, 231, 135

            # VIP star
            if point_in_star(x, y, cx, cy, size * 0.25, size * 0.115):
                r, g, b = 255, 224, 92

            idx = (y * size + x) * 4
            buf[idx] = r
            buf[idx + 1] = g
            buf[idx + 2] = b
            buf[idx + 3] = a

    return bytes(buf)


def main() -> None:
    out_dir = Path(__file__).resolve().parent.parent / "public" / "icons"
    out_dir.mkdir(parents=True, exist_ok=True)
    for filename, sz in [
        ("apple-touch-icon.png", 180),
        ("icon-192.png", 192),
        ("icon-512.png", 512),
    ]:
        write_png(out_dir / filename, sz, sz, render_icon(sz))
        print(f"Generated {out_dir / filename} ({sz}x{sz})")


if __name__ == "__main__":
    main()
