"""新版引路人（/app）的解讀接口。排盤在瀏覽器完成，這裡只把算好的依據交給既有的免費模型。

沿用站上的 Basic Auth，不新增公開入口；不寫入資料庫，不記錄內容。
"""
from __future__ import annotations

import json
import threading
import time
from collections import defaultdict
from typing import Literal
from urllib.parse import urlsplit

from fastapi import APIRouter, Request
from fastapi.responses import FileResponse, JSONResponse, StreamingResponse
from pathlib import Path
from pydantic import BaseModel, ConfigDict, Field, ValidationError

from yinluren import cloudflare_ai

router = APIRouter(include_in_schema=False)
_APP = Path(__file__).resolve().parent.parent / "frontend" / "app" / "index.html"
_MAX_CHARS = 16_000
_PER_MINUTE = 12
_hits: dict[str, list[float]] = defaultdict(list)
_lock = threading.Lock()


class Message(BaseModel):
    model_config = ConfigDict(extra="forbid")
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=12_000)


class Reading(BaseModel):
    model_config = ConfigDict(extra="forbid")
    messages: list[Message] = Field(min_length=1, max_length=14)
    json_mode: bool = Field(default=False, alias="json")
    max_tokens: int = Field(default=700, ge=64, le=1600)


def _error(status: int, message: str) -> JSONResponse:
    return JSONResponse({"error": message}, status_code=status)


def _allow(key: str) -> bool:
    now = time.monotonic()
    with _lock:
        recent = [t for t in _hits[key] if now - t < 60]
        if len(recent) >= _PER_MINUTE:
            _hits[key] = recent
            return False
        _hits[key] = recent + [now]
        return True


@router.get("/app")
@router.get("/app/")
def app_page(request: Request):
    if not request.url.path.endswith("/"):
        from fastapi.responses import RedirectResponse
        return RedirectResponse("/app/", status_code=307)
    return FileResponse(str(_APP))


@router.get("/api/v2/reading/status")
def status():
    return {"ready": cloudflare_ai._provider() == "cloudflare"}


@router.post("/api/v2/reading")
async def reading(request: Request):
    origin = urlsplit(request.headers.get("origin", ""))
    if origin.netloc.lower() != request.url.netloc.lower() or request.headers.get("sec-fetch-site") == "cross-site":
        return _error(403, "請從引路人頁面送出問題。")
    if not _allow(request.client.host if request.client else "local"):
        return _error(429, "問得太快了，請等一分鐘再試。")
    body = await request.body()
    if len(body) > _MAX_CHARS * 4:
        return _error(413, "文字太長，請縮短後再試。")
    try:
        ask = Reading.model_validate_json(body)
    except ValidationError:
        return _error(422, "問題格式有誤，請重新試一次。")
    if sum(len(m.content) for m in ask.messages) > _MAX_CHARS or ask.messages[-1].role != "user":
        return _error(422, "文字太長，請開新對話再試。")
    messages = [m.model_dump() for m in ask.messages]

    def frames():
        line = lambda obj: json.dumps(obj, ensure_ascii=False, separators=(",", ":")) + "\n"
        try:
            if ask.json_mode:
                yield line({"delta": str(cloudflare_ai.complete(messages, max_tokens=ask.max_tokens, json_mode=True, direct_answer=True))})
            else:
                for delta in cloudflare_ai.stream_text(messages, max_tokens=ask.max_tokens):
                    yield line({"delta": delta})
            yield line({"done": True})
        except cloudflare_ai.InferenceError as exc:
            yield line({"error": str(exc)})
        except Exception:
            yield line({"error": "這次沒有完成回覆，請稍候再試。"})

    return StreamingResponse(frames(), media_type="application/x-ndjson", headers={"X-Accel-Buffering": "no"})
