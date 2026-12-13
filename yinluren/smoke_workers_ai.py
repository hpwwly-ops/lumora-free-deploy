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
import time
import zlib

from yinluren import cloudflare_ai as cf


def _chunk(kind: bytes, data: bytes) -> bytes:
    return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data))


def geometry_b64() -> str:
    width, height = 256, 128
    # Two graphics with unprompted colors/shapes, synthetic alpha-free RGB PNG.
    def pixel(x: int, y: int) -> bytes:
        if 24 <= x < 104 and 24 <= y < 104:
            return bytes((0, 150, 33))
        if (x - 192) ** 2 + (y - 64) ** 2 <= 38 ** 2:
            return bytes((0, 82, 218))
        return b"\xff\xff\xff"

    pixels = b"".join(b"\x00" + b"".join(
        pixel(x, y) for x in range(width)
    ) for y in range(height))
    header = struct.pack(">IIBBBBB", width, height, 8, 2, 0, 0, 0)
    png = (b"\x89PNG\r\n\x1a\n" + _chunk(b"IHDR", header)
           + _chunk(b"IDAT", zlib.compress(pixels)) + _chunk(b"IEND", b""))
    return base64.b64encode(png).decode("ascii")


def run() -> list[tuple[str, bool, str]]:
    results = []
    greeting = cf.complete([{"role": "user", "content": "用台灣繁體中文回一句簡短問候。"}],
                           max_tokens=384)
    results.append(("traditional-chinese-text", bool(greeting.strip()), greeting))
    facts = cf.complete([
        {"role": "system", "content": "這是資料欄位檢查，不是營業預測。"
         "逐欄判斷資料是否直接提供該欄位，明示未提供也是沒有值。只輸出含三個布林值欄位的 JSON。"},
        {"role": "user", "content": "虛構資料卡：出生時辰未提供。風鈴館週二休館；週五 10:00 開門。"
         "請用 JSON 表示資料是否明確提供各欄結果："
         "{\"時辰已知\":布林值,\"週五開門已知\":布林值,\"週日開門已知\":布林值}。"},
    ], max_tokens=640, json_mode=True)
    try:
        expected = json.loads(facts) == {"時辰已知": False, "週五開門已知": True, "週日開門已知": False}
    except ValueError:
        expected = False
    results.append(("unknown-facts-structured", expected, facts))
    vision = cf.complete([{"role": "user", "content": [
        {"type": "text", "text": "用繁體中文回答：請指出圖片中左邊和右邊兩個圖案，各自的顏色和幾何形狀。兩個圖案都要回答。"},
        cf.inline_image(geometry_b64()),
    ]}], max_tokens=640)
    seen = ("綠" in vision and "藍" in vision and "方" in vision and "圓" in vision)
    results.append(("synthetic-image", seen, vision))
    return results


def run_free_text_backup() -> list[tuple[str, bool, str]]:
    """Real synthetic checks; enable this flag only after verifying Groq Free and ZDR."""
    messages = cf._grounded_messages([
        {"role": "system", "content": "只輸出 JSON，不推測。用繁體中文給一句簡短問候。"},
        {"role": "user", "content": '測試資料：週五開門，週日時段沒有列出。請回 {"問候":"繁中問候","週日開門已知":布林值}。'},
    ])
    result = cf._complete_free_backup({
        "messages": messages,
        "max_completion_tokens": 900,
        "temperature": 0.2,
        "response_format": {"type": "json_object"},
    })
    try:
        data = json.loads(result)
        ok = (data["週日開門已知"] is False and isinstance(data["問候"], str)
              and any("\u4e00" <= x <= "\u9fff" for x in data["問候"])
              and result.model_id == cf.BACKUP_NAME)
    except (KeyError, ValueError, TypeError):
        ok = False
    return [("free-text-backup-and-unknown-fact", ok, result)]


def run_actual_reading() -> tuple[str, bool, str]:
    # Use the real HTTP route's validation, profile conversion and reading kernel,
    # but no production database or user records. Build-time synthetic fixture only.
    from yinluren.api.routes import DivineInlineIn, divine_inline

    payload = DivineInlineIn(
        question="我想用命理當反思參考，不需要預測結果。正考慮換工作，請給我一個具體可做的下一步。",
        language="zh-Hant",
        message_lang="zh-Hant",
        profile={"name": "測試旅人", "sex": "M", "birth_date": "1990-02-14",
                 "birth_hour": 8, "birth_minute": 25, "birth_time_unknown": False,
                 "country": "台灣", "province": "臺北市", "timezone": "Asia/Taipei"},
        chat_history=[{"role": "user", "content": "你好"},
                      {"role": "assistant", "content": "你好，想聊點什麼？"}],
        use_thinking=False,
    )
    start = time.monotonic()
    reading = divine_inline(payload, None, None)
    elapsed = time.monotonic() - start
    result = reading.get("result") or {}
    conclusion = result.get("core_conclusion")
    length = len(conclusion.strip()) if isinstance(conclusion, str) else 0
    han = sum("\u4e00" <= ch <= "\u9fff" for ch in conclusion) if isinstance(conclusion, str) else 0
    model = reading.get("_meta", {}).get("model_used")
    ok = (reading.get("status") == "ok" and length >= 24 and han >= 16
          and model in (cf.MODEL, cf.BACKUP_NAME) and elapsed < 30)
    return ("ui-divination-with-synthetic-profile", ok,
            f"the real reading route took {elapsed:.2f}s; model={model}; visible_chars={length}; CJK_chars={han}")


def run_birth_chart_dialogue() -> list[tuple[str, bool, str]]:
    """An opt-in chart must be shown and the next turn must use the same chart."""
    from yinluren.api.routes import DivineInlineIn, divine_inline

    profile = {"birth_date": "1990-02-14", "birth_hour": 8, "birth_minute": 25,
               "birth_time_unknown": False, "country": "台灣"}
    defaults = {"profile": profile, "language": "zh-Hant", "message_lang": "zh-Hant"}
    prompt = "想了很久還是拿不定主意。請幫我排八字，從日主說明如何選下一份工作。"
    reading = divine_inline(DivineInlineIn(question=prompt, **defaults), None, None)
    result = reading["result"]
    card = result.get("birth_chart") or {}
    prose = result.get("core_conclusion") or ""
    first_ok = (card.get("pillars") == {"year": "庚午", "month": "戊寅", "day": "庚戌", "hour": "庚辰"}
                and "庚金" in prose and reading["_meta"].get("kind") == "birth_chart"
                and "救助" not in prose and "自殺" not in prose and len(prose) >= 30)
    follow_up = divine_inline(DivineInlineIn(
        question="那我的事業呢，適合做內部支援還是獨立接案？", follow_up_birth_chart=True,
        chat_history=[{"role": "user", "content": prompt}, {"role": "assistant", "content": prose}], **defaults,
    ), None, None)
    prose2 = follow_up["result"].get("core_conclusion") or ""
    second_ok = (follow_up["result"].get("birth_chart") == card and "接案" in prose2
                 and "庚金" in prose2 and follow_up["_meta"].get("kind") == "birth_chart" and len(prose2) >= 30)
    return [("explicit-birth-chart", first_ok, f"visible_chars={len(prose)}"),
            ("same-chart-follow-up", second_ok, f"visible_chars={len(prose2)}")]



def run_chat_stream_gate() -> list[tuple[str, bool, str]]:
    """Measure the real free provider and verify that a correction stays in chat."""
    from yinluren.api.routes import ChatIn, _free_chat_messages

    def measure(name, payload, judge):
        start = time.monotonic()
        parts = []
        first = None
        for chunk in cf.stream_text(_free_chat_messages(payload)):
            if first is None and chunk.strip():
                first = time.monotonic() - start
            parts.append(chunk)
        total = time.monotonic() - start
        text = "".join(parts)
        ok = first is not None and first < 15 and total < 35 and judge(text)
        return (name, ok, f"first_visible={first}s; total={total:.2f}s; chunks={len(parts)}")

    language = {"language": "zh-Hant", "message_lang": "zh-Hant"}
    hello = measure("free-chat-stream-greeting", ChatIn(message="嗨！回我一句就好。", **language),
                    lambda reply: bool(reply.strip()) and "命盤" not in reply and len(reply) < 90)
    history = [{"role":"user","content":"我要在公司內轉組，不是換公司。"},
               {"role":"assistant","content":"你在比較公司內部的兩個組別。"}]
    followup = measure("free-chat-stream-uses-latest-context", ChatIn(
        message="那我先問主管什麼比較實際？只說一件事。", chat_history=history, **language),
        lambda reply: any(x in reply for x in ("轉組", "組別", "徵調", "內轉", "內部")) and len(reply) < 190)
    return [hello, followup]


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--verified-workers-free", action="store_true")
    args = parser.parse_args()
    if not args.verified_workers_free:
        parser.error("First verify that the selected Cloudflare account is on Workers Free.")
    try:
        results = run()
        results.append(run_actual_reading())
        results.extend(run_birth_chart_dialogue())
        results.extend(run_chat_stream_gate())
        if cf.backup_enabled():
            results.extend(run_free_text_backup())
    except cf.InferenceError as error:
        print(f"Stopped: {error.status} {error}")
        return 2
    print(json.dumps([{"check": k, "ok": ok, "synthetic_answer": value}
                      for k, ok, value in results], ensure_ascii=False, indent=2))
    return 0 if all(ok for _, ok, _ in results) else 1


if __name__ == "__main__":
    raise SystemExit(main())
