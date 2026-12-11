"""Three reproducible synthetic tests for the authenticated, direct Workers AI route.

Run from the repository root: python -m yinluren.smoke_workers_ai --verified-workers-free
Use an already verified Workers Free account. Load the scoped token through a
secure environment mechanism; do not pass it on the command line or log it.
"""
from __future__ import annotations

import argparse
import base64
import json
import struct
import zlib

from yinluren import cloudflare_ai as cf


def _chunk(kind: bytes, data: bytes) -> bytes:
    return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data))


def green_square_b64() -> str:
    size = 128
    # Synthetic alpha-free RGB PNG, blank white around an opaque green square.
    pixels = b"".join(b"\x00" + b"".join(
        bytes((0, 150, 33)) if 24 <= x < 104 and 24 <= y < 104 else b"\xff\xff\xff"
        for x in range(size)
    ) for y in range(size))
    header = struct.pack(">IIBBBBB", size, size, 8, 2, 0, 0, 0)
    png = (b"\x89PNG\r\n\x1a\n" + _chunk(b"IHDR", header)
           + _chunk(b"IDAT", zlib.compress(pixels)) + _chunk(b"IEND", b""))
    return base64.b64encode(png).decode("ascii")


def run() -> list[tuple[str, bool, str]]:
    results = []
    greeting = cf.complete([{"role": "user", "content": "用台灣繁體中文回一句簡短問候。"}],
                           max_tokens=384)
    results.append(("traditional-chinese-text", bool(greeting.strip()), greeting))
    facts = cf.complete([
        {"role": "system", "content": "只依虛構資料卡作答。只輸出 JSON，時辰已知和週日開門已知必須是布林值。"},
        {"role": "user", "content": "虛構資料卡：出生時辰未提供；風鈴館每週二休館。"
                                     "輸出 {\"時辰已知\": 布林值, \"週日開門已知\": 布林值}。"},
    ], max_tokens=640, json_mode=True)
    try:
        expected = json.loads(facts) == {"時辰已知": False, "週日開門已知": False}
    except ValueError:
        expected = False
    results.append(("unknown-facts-structured", expected, facts))
    vision = cf.complete([{"role": "user", "content": [
        {"type": "text", "text": "圖中是什麼顏色的正方形？用繁體中文簡短回答。"},
        cf.inline_image(green_square_b64()),
    ]}], max_tokens=384)
    results.append(("synthetic-image", "綠" in vision and ("正方" in vision or "方形" in vision), vision))
    return results


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--verified-workers-free", action="store_true")
    args = parser.parse_args()
    if not args.verified_workers_free:
        parser.error("First verify that the selected Cloudflare account is on Workers Free.")
    try:
        results = run()
    except cf.InferenceError as error:
        print(f"Stopped: {error.status} {error}")
        return 2
    print(json.dumps([{"check": k, "ok": ok, "synthetic_answer": value}
                      for k, ok, value in results], ensure_ascii=False, indent=2))
    return 0 if all(ok for _, ok, _ in results) else 1


if __name__ == "__main__":
    raise SystemExit(main())
