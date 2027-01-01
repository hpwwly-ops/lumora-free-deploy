"""One fictional-case engine exposed as Streamable HTTP MCP and partner demo REST."""
from __future__ import annotations

import hmac
import os
import re
from threading import Lock
from datetime import datetime, timezone
from typing import Annotated, Any, Literal

from fastapi import APIRouter, Header, Request
from fastapi.responses import HTMLResponse, JSONResponse, PlainTextResponse
from mcp.server.fastmcp import FastMCP
from mcp.server.transport_security import TransportSecuritySettings
from mcp.types import ToolAnnotations
from pydantic import BaseModel, Field

from yinluren import cloudflare_ai, public_trial as trial

HOST = "lumora-free-deploy.onrender.com"
_PUBLIC_PAGES = {
    "help": (
        "引路人試用說明與支援 | Yinluren Preview Support",
        "<h2>怎麼使用</h2><p>網頁版打開就能用，不用登入。先看虛構人物小林和阿晴的示範，也可以按「建立我的命盤」換成自己的生日。排盤、占卜和黃曆都在你的裝置上計算。</p>"
        "<p>AI 解讀每個瀏覽器每天 6 次，眾術會參和年度報告各算 2 次。次數用完會改用離線解讀，其他功能照常。</p>"
        "<p>在已接入的平台，請先請引路人列出虛構案例，再請它查盤或解讀。平台上的示範不需要姓名、真實生辰、登入、付費或安裝其他軟體。</p>"
        "<h2>如果沒有回覆</h2><p>若服務剛啟動，第一個請求會較慢。若顯示免費次數用完，可先看離線解讀，台灣時間早上 8 點後再試。"
        "使用第三方平台時，也可以從工具選單移除這個接入。</p>"
        "<p>報告問題時，只需提供出現時間及畫面上的錯誤訊息。不要提供個人資料、出生資訊、金鑰或完整聊天紀錄。</p>"
        "<h2>English</h2><p>The web version opens without an account. Start with the fictional demo profiles or add your own birth data; charts are calculated on your device. AI readings are limited to 6 per browser per day. In a connected chat app, choose a fictional case, view its chart, and ask a follow-up. "
        "If you reach the free limit, charts and offline readings still work. Remove the connection from your host app to stop using the integration.</p>",
    ),
    "privacy": (
        "試用隱私說明 | Yinluren Preview Privacy",
        "<h2>哪些資料會被處理</h2><p>這份說明只涵蓋引路人免登入試用網頁及引路人公開接入工具，不涵蓋正式會員站。"
        "網頁版可以輸入稱呼、生日、出生時間和出生地來排盤，這些資料只存在你這個瀏覽器裡，計算也在你的裝置上完成，不會上傳生日和出生地，別人也看不到。"
        "不要求聯絡資料、會員登入或付款。公開接入工具只使用預設虛構命盤，請勿在那裡寫入個資。</p>"
        "<p>網頁版按下送出時，會把你的問題、稱呼、性別、大約年齡、已算好的干支星曜，以及最近幾輪對話送往 Cloudflare Workers AI。離線解讀不會送出任何資料。"
        "公開接入工具送出的是問題及虛構命盤。"
        "文字備援如啟用，僅在主要免費額度用盡時改由 Groq 處理。"
        "只列出案例或查看命盤，不會送往推理供應商。透過 ChatGPT 或 Claude 使用時，平台會處理該對話與傳給引路人的工具輸入，依平台各自設定與政策處理。</p>"
        "<h2>留存與控制</h2><p>引路人不把試用問題或解讀寫入正式會員或命盤資料庫。網頁版的命盤、對話和紀錄留在你的瀏覽器，"
        "可在「回看」最下面按「刪除全部資料」清除，或清掉瀏覽器資料。試用使用一天期限的隨機瀏覽器識別碼；站內用量計數留在記憶體，於 UTC 日期更替後重置。"
        "Render 會處理基本網路與請求活動（例如 IP、時間、路由及回應狀態）；主機、模型供應商與聊天平台各自依其政策及帳戶設定處理技術紀錄，"
        "不等於整段服務承諾零留存。這個接入不能讀取或刪除聊天平台上的歷史；請在該平台管理對話或移除接入。</p>"
        '<p>有使用或資料處理問題，請查看<a href="/try/help">試用說明與支援</a>。</p>'
        "<h2>English</h2><p>On the web, birth data you enter stays in your browser and charts are calculated on your device. When you ask for an AI reading, your question, display name, sex, approximate age, the calculated chart and recent turns are sent for inference. The chat-app integration uses preset fictional charts; do not submit personal information there. "
        "Readings are processed by the inference providers described above; browsing a chart alone does not send a prompt to inference. "
        "Yinluren does not store preview questions in the member or chart database. Hosting logs and host-app conversations have separate handling.</p>",
    ),
    "terms": (
        "試用使用說明 | Yinluren Preview Terms",
        "<p>引路人免費試用只用於探索傳統文化與反思。公開接入工具限虛構案例。不提供可驗證的未來預測，"
        "不保證判讀正確，也不能代替醫療、法律、投資或其他專業建議。請自行就重大決定尋求適當協助。</p>"
        "<p>網頁版可以排自己的命盤，輸入別人的生日前請先問過對方。本試用不接受客戶資料、付款或訂閱，也不會替你聯絡任何人。不得用於侵害隱私、濫用服務或規避試用額度。"
        "免費試用可能有用量限制或暫時無法使用。第三方聊天平台各自的使用規則仍適用。</p>"
        "<h2>English</h2><p>This free preview is for cultural exploration and reflection. Ask before entering another person's birth data. "
        "It is not professional advice and makes no predictions or guarantees. Do not submit client data or attempt to bypass usage limits.</p>",
    ),
}
_CHALLENGE_PATH = "/.well-known/openai-apps-challenge"
PATHS = frozenset({("GET", "/mcp"), ("POST", "/mcp"), ("DELETE", "/mcp"),
                   ("POST", "/api/v1/partner/demo"), ("GET", "/try-info"),
                   *((method, "/try/" + name) for method in ("GET", "HEAD") for name in _PUBLIC_PAGES),
                   ("GET", _CHALLENGE_PATH), ("HEAD", _CHALLENGE_PATH)})
Case = Literal["career", "unknown"]
Question = Annotated[str, Field(min_length=1, max_length=320)]
READ = ToolAnnotations(readOnlyHint=True, destructiveHint=False, idempotentHint=True, openWorldHint=False)
ASK = ToolAnnotations(readOnlyHint=True, destructiveHint=False, idempotentHint=False, openWorldHint=True)
LIST_TITLE = "列出引路人虛構案例"
CHART_TITLE = "查看引路人排好的八字命盤"
READING_TITLE = "請引路人解讀虛構案例"

mcp = FastMCP(
    name="引路人｜八字示範",
    instructions="這個工具用虛構命盤展示引路人。勿轉交姓名、出生資料或其他個資。",
    website_url="https://" + HOST + "/try",
    streamable_http_path="/mcp", stateless_http=True, json_response=True,
    transport_security=TransportSecuritySettings(
        enable_dns_rebinding_protection=True,
        allowed_hosts=[HOST, HOST + ":443", "localhost:*", "127.0.0.1:*"],
        allowed_origins=["https://" + HOST, "http://localhost:*", "http://127.0.0.1:*"]
    )
)
asgi = mcp.streamable_http_app()
router = APIRouter(include_in_schema=False)
_LIMIT_LOCK = Lock()
_LIMIT_DAY = None
_USED = 0


def _listing_page(name: str) -> HTMLResponse:
    from html import escape
    title, content = _PUBLIC_PAGES[name]
    if name == "help":
        support = os.environ.get("YINLUREN_PUBLIC_SUPPORT_EMAIL", "").strip()
        if re.fullmatch(r"[\w.+-]{1,64}@[\w.-]{1,160}\.[a-zA-Z]{2,24}", support):
            link = escape(support)
            content += f'<p>支援聯絡 | Support: <a href="mailto:{link}">{link}</a></p>'
    markup = (
        '<!doctype html><html lang="zh-Hant"><head><meta charset="utf-8">'
        '<meta name="viewport" content="width=device-width,initial-scale=1">'
        f'<title>{title}</title></head><body><main><h1>{title}</h1>{content}'
        '<nav><a href="/try">免登入試用</a> · <a href="/try/help">支援</a> · '
        '<a href="/try/privacy">隱私</a> · <a href="/try/terms">使用條款</a></nav></main></body></html>'
    )
    return HTMLResponse(markup, headers={"Cache-Control": "no-store"})


@router.api_route("/try/help", methods=["GET", "HEAD"])
def listing_help():
    return _listing_page("help")


@router.api_route("/try/privacy", methods=["GET", "HEAD"])
def listing_privacy():
    return _listing_page("privacy")


@router.api_route("/try/terms", methods=["GET", "HEAD"])
def listing_terms():
    return _listing_page("terms")


@router.api_route(_CHALLENGE_PATH, methods=["GET", "HEAD"])
def domain_verification():
    token = os.environ.get("YINLUREN_OPENAI_DOMAIN_TOKEN", "").strip()
    if not re.fullmatch(r"[!-~]{4,512}", token):
        return PlainTextResponse("Not Found", status_code=404, headers={"Cache-Control": "no-store"})
    return PlainTextResponse(token, headers={"Cache-Control": "no-store"})


def _admit() -> bool:
    global _LIMIT_DAY, _USED
    today = datetime.now(timezone.utc).date()
    with _LIMIT_LOCK:
        if _LIMIT_DAY != today:
            _LIMIT_DAY = today
            _USED = 0
        if _USED >= 12:
            return False
        _USED += 1
        return True


class CaseCard(BaseModel):
    label: str
    context: str
    ideas: list[str]
    chart: dict[str, Any]


class CaseList(BaseModel):
    cases: dict[str, CaseCard]


class ReadingResult(BaseModel):
    status: str
    sample_only: bool = True
    case: str | None = None
    chart: dict[str, Any] | None = None
    answer: str | None = None
    message: str | None = None


@mcp.tool(title=LIST_TITLE, annotations=READ.model_copy(update={"title": LIST_TITLE}), structured_output=True)
def list_yinluren_cases() -> CaseList:
    """List selectable fictional BaZi demo cases and their suggested questions."""
    return CaseList(cases=trial.trial_cases())


@mcp.tool(title=CHART_TITLE, annotations=READ.model_copy(update={"title": CHART_TITLE}), structured_output=True)
def get_yinluren_chart(case: Case) -> CaseCard:
    """Get a deterministic chart for one fictional case, without guessing missing pillars."""
    return CaseCard(**trial.trial_cases()[case])


def answer(case: Case, question: str) -> dict:
    if not question.strip() or trial._PRIVATE_PATTERN.search(question):
        return {"status": "invalid", "message": "請問虛構人物，不要輸入個資。"}
    ask = trial.Ask(case=case, question=question)
    chart = trial._chart(case)
    result = {"case": case, "chart": chart, "sample_only": True}
    if not _admit():
        return {**result, "status": "quota", "message": "今日工具試用額度已用完。"}
    error = trial._take(trial._tag("mcp:shared"), trial._tag("network:mcp"))
    if error:
        return {**result, "status": "limited", "message": error}
    try:
        value = "".join(cloudflare_ai.stream_text(trial.case_messages(ask, chart), max_tokens=380)).strip()
        if not value:
            return {**result, "status": "unavailable", "message": "暫時只有命盤，沒有完成解讀。"}
        return {**result, "status": "ok", "answer": value[:1200]}
    except cloudflare_ai.InferenceError as exc:
        return {**result, "status": "quota" if exc.status == 429 else "unavailable",
                "message": "免費模型目前未完成解讀。命盤資料仍可查看。"}
    finally:
        trial._release()


@mcp.tool(title=READING_TITLE, annotations=ASK.model_copy(update={"title": READING_TITLE}), structured_output=True)
def ask_yinluren_case(case: Case, question: Question) -> ReadingResult:
    """Interpret a fictional chart using Yinluren; external inference receives the fictional question. Do not transmit personal details."""
    return ReadingResult(**answer(case, question))


@router.get("/try-info")
def try_info():
    return {
        "product": "引路人試用",
        "data": "只問虛構人物。試用不要求帳號、生日、電話或姓名，請勿在問題中貼任何真實個人資料。",
        "processing": "固定虛構盤由引路人計算；試問和最近的對話片段會送給既有免費推理供應商處理。",
        "storage": "試用不寫入正式帳戶或命盤資料庫。匿名工作階段限額及網站基礎運行日誌仍適用。",
        "boundary": "供傳統文化與反思參考；不保證未來，不代替持牌專業服務。",
    }


@router.post("/api/v1/partner/demo")
async def partner_demo(request: Request, authorization: str = Header(default="")):
    """Optional B2B REST preview; disabled until the operator provisions an independent key."""
    key = os.getenv("YINLUREN_PARTNER_DEMO_KEY", "")
    if len(key) < 32:
        return JSONResponse({"status": "not_configured"}, status_code=503)
    scheme, _, supplied = authorization.partition(" ")
    if scheme.lower() != "bearer" or not hmac.compare_digest(supplied.encode(), key.encode()):
        return JSONResponse({"status": "authentication_required"}, status_code=401)
    body = bytearray()
    async for chunk in request.stream():
        if len(body) + len(chunk) > 5000:
            return JSONResponse({"status": "too_large"}, status_code=413)
        body.extend(chunk)
    try:
        ask = trial.Ask.model_validate_json(body)
    except ValueError:
        return JSONResponse({"status": "invalid"}, status_code=422)
    if ask.case not in trial.CASES or ask.history:
        return JSONResponse({"status": "invalid"}, status_code=422)
    from starlette.concurrency import run_in_threadpool
    return await run_in_threadpool(answer, ask.case, ask.question)
