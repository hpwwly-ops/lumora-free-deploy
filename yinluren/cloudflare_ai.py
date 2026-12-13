"""Stateless inference, with an opt-in free text backup for daily exhaustion only."""
from __future__ import annotations

import base64
import binascii
import logging
import os
import re

import httpx

logger = logging.getLogger(__name__)

MODEL = "@cf/qwen/qwen3.8-27b"
API_ORIGIN = "https://api.cloudflare.com"
BACKUP_ORIGIN = "https://api.groq.com"
BACKUP_MODEL = "openai/gpt-oss-120b"
BACKUP_NAME = "groq/" + BACKUP_MODEL
ACCOUNT_RE = re.compile(r"[0-9a-fA-F]{32}")
LANGUAGES = {
    "zh-Hant": "繁體中文（台灣）", "zh-Hant-TW": "繁體中文（台灣）",
    "zh-Hant-HK": "書面粵語（香港）", "zh-Hans": "简体中文",
    "yue": "書面粵語（香港）", "en": "English",
}
EVIDENCE_POLICY = (
    "證據規則：回答使用者提供的資料時，只把資料明文寫出的欄位、"
    "日期或時段，以及系統已計算確認的欄位，當成已知。\n"
    "未列出的欄位一律是『未提供／無法確認』，不是相反的值。"
    "例如：活動表寫某一天取消，不代表其他日子一定照常。"
    "沒有出生時辰就不能指定或推斷時柱。JSON 的『已知』布林值同樣只反映直接證據。"
    "若題目需要，但缺這項資料，明說缺哪項；不要用直覺、常識或假設填補。"
    "看圖只描述實際可見內容，不推斷圖外的事。"
)


def _grounded_messages(messages: list[dict]) -> list[dict]:
    # Send a single first system message; don't mutate the caller's history.
    if messages and messages[0].get("role") == "system" and isinstance(messages[0].get("content"), str):
        return [{**messages[0], "content": EVIDENCE_POLICY + "\n\n" + messages[0]["content"]}, *messages[1:]]
    return [{"role": "system", "content": EVIDENCE_POLICY}, *messages]


class InferenceError(RuntimeError):
    def __init__(self, status: int, message: str):
        super().__init__(message)
        self.status = status


class InferenceText(str):
    def __new__(cls, content: str, model_id: str):
        value = super().__new__(cls, content)
        value.model_id = model_id
        return value


def backup_enabled() -> bool:
    return os.getenv("LUMORA_GROQ_FREE_BACKUP", "").strip() == "1"


def _reply(response: httpx.Response, model_name: str) -> InferenceText:
    diagnostic = "invalid_response"
    try:
        choice = response.json()["choices"][0]
        finish_reason = choice.get("finish_reason")
        if finish_reason != "stop":
            diagnostic = finish_reason if finish_reason in ("length", "content_filter", "tool_calls") else "unknown_finish"
            raise ValueError
        text = choice["message"]["content"]
        if not isinstance(text, str) or not text.strip():
            diagnostic = "empty_reply"
            raise ValueError
    except (KeyError, ValueError, IndexError, TypeError, AttributeError):
        logger.warning("incomplete inference model=%s reason=%s", model_name, diagnostic)
        raise InferenceError(502, "模型沒有給出完整回覆，已停止。") from None
    return InferenceText(text.strip(), model_name)


def _complete_free_backup(payload: dict, *, transport=None) -> InferenceText:
    token = os.getenv("GROQ_API_KEY", "").strip()
    if not backup_enabled() or not token or any(c.isspace() for c in token):
        raise InferenceError(429, "今日免費額度已用完，台灣時間上午 8 點重置。")
    if any(not isinstance(item.get("content"), str) for item in payload["messages"]):
        raise InferenceError(429, "圖片的免費額度已用完；文字備援不會接收圖片。台灣時間上午 8 點重置。")
    # Build an allowlisted payload; don't forward tools, images, CF-specific flags,
    # or provider routing options. This API key must be from Groq's verified Free plan.
    body = {
        "model": BACKUP_MODEL,
        "messages": payload["messages"],
        "stream": False,
        "reasoning_effort": "low",
        "max_completion_tokens": payload["max_completion_tokens"],
        "temperature": payload["temperature"],
    }
    if "response_format" in payload:
        body["response_format"] = payload["response_format"]
    try:
        with httpx.Client(timeout=httpx.Timeout(26, connect=5), follow_redirects=False,
                          transport=transport) as client:
            response = client.post(
                f"{BACKUP_ORIGIN}/openai/v1/chat/completions",
                headers={"Authorization": f"Bearer {token}"}, json=body,
            )
    except httpx.TimeoutException:
        raise InferenceError(504, "免費備援回覆逾時；沒有自動重送。") from None
    except httpx.HTTPError:
        raise InferenceError(503, "免費備援暫時無法連線。") from None
    if response.status_code in (402, 429):
        raise InferenceError(429, "免費備援也已受限，沒有切換付費模型。")
    if not response.is_success:
        raise InferenceError(503, "免費備援暫時無法使用，沒有切換付費模型。")
    return _reply(response, BACKUP_NAME)


def _provider() -> str:
    return os.getenv("LUMORA_LLM_PROVIDER", "").strip().lower()


def enabled() -> bool:
    # Only the old, explicit/default selection can use the legacy paid path.
    # A typo in a newly selected provider must never silently re-enable it.
    return _provider() not in ("", "openai")


def _error_codes(response: httpx.Response) -> set[str]:
    try:
        body = response.json()
    except ValueError:
        return set()
    if not isinstance(body, dict):
        return set()
    entries = body.get("errors")
    entries = entries[:8] if isinstance(entries, list) else []
    if isinstance(body.get("error"), dict):
        entries.append(body["error"])
    return {str(e.get("code")) for e in entries if isinstance(e, dict)
            and isinstance(e.get("code"), (str, int))}


def response_language(code: str | None = None) -> str:
    return LANGUAGES.get(code or "", LANGUAGES["zh-Hant-TW"])


_TARGET_BLOCK = re.compile(
    r"(?:^|\n)【對方命盤（合盤對象）】[\s\S]*?(?=\n【用戶上傳圖片（Vision 解析）】|\Z)"
)


def trim_pasted_profile(text: str, profile: dict | None = None) -> str:
    text = _TARGET_BLOCK.sub("", text)
    if profile:
        for key in ("name", "nickname", "label"):
            label = profile.get(key)
            if isinstance(label, str) and len(label.strip()) >= 2:
                text = text.replace(label.strip(), "旅人")
    return text.strip()


def limited_history(items, profile=None) -> list[dict[str, str]]:
    used = 0
    out = []
    for item in reversed((items or [])[-6:]):
        if not isinstance(item, dict) or item.get("role") not in ("user", "assistant"):
            continue
        content = item.get("content")
        if not isinstance(content, str) or not content.strip():
            continue
        content = trim_pasted_profile(content, profile)[:min(600, 1800 - used)]
        if not content:
            continue
        out.append({"role": item["role"], "content": content})
        used += len(content)
        if used >= 1800:
            break
    return list(reversed(out))


def inline_image(encoded: str) -> dict:
    # Only inline JPEG, PNG, or WebP sent by the user; never fetch a submitted URL.
    if len(encoded) > 3_000_000:
        raise InferenceError(422, "圖片太大，請縮小後再試。")
    try:
        image = base64.b64decode(encoded, validate=True)
    except (ValueError, binascii.Error):
        raise InferenceError(422, "圖片格式無法讀取。") from None
    if image.startswith(b"\xff\xd8\xff"):
        mime = "image/jpeg"
    elif image.startswith(b"\x89PNG\r\n\x1a\n"):
        mime = "image/png"
    elif image.startswith(b"RIFF") and image[8:12] == b"WEBP":
        mime = "image/webp"
    else:
        raise InferenceError(422, "請上傳 JPEG、PNG 或 WebP 圖片。")
    return {"type": "image_url", "image_url": {"url": f"data:{mime};base64,{encoded}"}}


def complete(messages: list[dict], *, max_tokens: int = 512, json_mode: bool = False,
             direct_answer: bool = False, transport=None) -> str:
    if _provider() != "cloudflare":
        raise InferenceError(503, "模型設定有誤；沒有切換其他模型。")
    account = os.getenv("CLOUDFLARE_ACCOUNT_ID", "").strip()
    token = os.getenv("CLOUDFLARE_WORKERS_AI_TOKEN", "").strip()
    if not ACCOUNT_RE.fullmatch(account) or not token or any(c.isspace() for c in token):
        raise InferenceError(503, "模型尚未設定完成。")
    payload = {
        "model": MODEL,
        "messages": _grounded_messages(messages),
        "stream": False,
        "store": False,
        "reasoning_effort": "low",
        "max_completion_tokens": min(max(64, max_tokens), 1600),
        "temperature": 0.2,
    }
    if json_mode:
        payload["response_format"] = {"type": "json_object"}
    if direct_answer:
        # Qwen's instruct mode avoids spending the response window on a hidden draft.
        # This is CF-only; the backup request puts together its own allowlisted body.
        payload.pop("reasoning_effort")
        payload["chat_template_kwargs"] = {"enable_thinking": False}
    try:
        with httpx.Client(timeout=httpx.Timeout(30, connect=5), follow_redirects=False,
                          transport=transport) as client:
            r = client.post(
                f"{API_ORIGIN}/client/v4/accounts/{account}/ai/v1/chat/completions",
                headers={"Authorization": f"Bearer {token}"},
                json=payload,
            )
    except httpx.TimeoutException:
        raise InferenceError(504, "模型回覆逾時；沒有自動重送。") from None
    except httpx.HTTPError:
        raise InferenceError(503, "模型暫時無法連線。") from None

    if not r.is_success:
        codes = _error_codes(r)
        if r.status_code == 429 and "3036" in codes:
            if backup_enabled():
                return _complete_free_backup(payload, transport=transport)
            raise InferenceError(429, "今日免費額度已用完，台灣時間上午 8 點重置。")
        if r.status_code == 429 and "3040" in codes:
            raise InferenceError(503, "模型服務目前忙碌，請稍後再試。")
        if r.status_code == 403 and "5035" in codes:
            raise InferenceError(503, "這個模型目前無法在免費方案使用，已停止請求。")
        if r.status_code in (402, 429):
            raise InferenceError(429, "免費模型目前受限，沒有切換付費模型。")
        if r.status_code == 408:
            raise InferenceError(504, "模型回覆逾時；沒有自動重送。")
        raise InferenceError(503, "模型暫時無法使用。")
    return _reply(r, MODEL)


def stream_text(messages: list[dict], *, max_tokens: int = 512, transport=None):
    """Yield visible text only. On a partial stream never retry or switch providers."""
    import json

    if _provider() != "cloudflare":
        raise InferenceError(503, "沒有啟用免費文字模型。")
    account = os.getenv("CLOUDFLARE_ACCOUNT_ID", "").strip()
    token = os.getenv("CLOUDFLARE_WORKERS_AI_TOKEN", "").strip()
    if not ACCOUNT_RE.fullmatch(account) or not token or any(c.isspace() for c in token):
        raise InferenceError(503, "免費模型尚未設定完成。")

    payload = {
        "model": MODEL,
        "messages": _grounded_messages(messages),
        "stream": True,
        "store": False,
        "chat_template_kwargs": {"enable_thinking": False},
        "max_completion_tokens": min(max(64, max_tokens), 768),
        "temperature": 0.42,
    }
    daily_limit = False
    received_text = False
    finished = False
    try:
        with httpx.Client(timeout=httpx.Timeout(30, connect=5), follow_redirects=False,
                          transport=transport) as client:
            with client.stream(
                "POST", f"{API_ORIGIN}/client/v4/accounts/{account}/ai/v1/chat/completions",
                headers={"Authorization": f"Bearer {token}", "Accept": "text/event-stream"},
                json=payload,
            ) as response:
                if not response.is_success:
                    response.read()
                    codes = _error_codes(response)
                    daily_limit = response.status_code == 429 and "3036" in codes
                    if not daily_limit:
                        if response.status_code == 408:
                            raise InferenceError(504, "模型回覆逾時；沒有自動重送。")
                        if response.status_code == 429 and "3040" not in codes or response.status_code == 402:
                            raise InferenceError(429, "免費模型目前受限。")
                        raise InferenceError(503, "免費模型暫時無法使用。")
                else:
                    if "text/event-stream" not in response.headers.get("content-type", "").lower():
                        raise InferenceError(502, "模型未回傳對話串流。")
                    for line in response.iter_lines():
                        if not line.startswith("data:"):
                            continue
                        raw = line[5:].lstrip()
                        if raw == "[DONE]":
                            break
                        try:
                            event = json.loads(raw)
                            if not isinstance(event, dict) or event.get("error"):
                                raise ValueError
                            choices = event.get("choices") or []
                            if not choices:
                                continue
                            first = choices[0]
                            delta = first.get("delta") or {}
                            reason = first.get("finish_reason")
                            if reason not in (None, "stop"):
                                raise ValueError
                            text = delta.get("content")
                            if isinstance(text, str) and text:
                                received_text |= bool(text.strip())
                                yield text
                            if reason == "stop":
                                finished = True
                                break
                        except (ValueError, IndexError, KeyError, TypeError, AttributeError):
                            raise InferenceError(502, "模型未完成回覆。") from None
    except httpx.TimeoutException:
        raise InferenceError(504, "模型回覆逾時；沒有自動重送。") from None
    except httpx.HTTPError:
        raise InferenceError(503, "免費模型暫時無法連線；沒有自動重送。") from None
    if daily_limit:
        # Before any model output; the existing verified Free backup is text-only.
        yield _complete_free_backup(payload, transport=transport)
        return
    if not received_text or not finished:
        raise InferenceError(502, "模型未完成回覆。")
