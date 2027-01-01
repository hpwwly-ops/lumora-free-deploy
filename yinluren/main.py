from dotenv import load_dotenv
load_dotenv(override=True)

import os
import time
import threading
from base64 import b64decode
from collections import defaultdict
from contextlib import asynccontextmanager
from starlette.routing import Route
from hmac import compare_digest

from fastapi import FastAPI, HTTPException, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse as _JSONResponse

from yinluren.api.routes import router
from yinluren import public_trial, platform_connector, reading_api, visitor_app
from yinluren.db import init_db, purge_delivery_demo_profiles


def _env_enabled(name: str) -> bool:
    return os.environ.get(name, "").strip().lower() in {"1", "true", "yes", "on"}


_basic_username = os.environ.get("LUMORA_BASIC_AUTH_USERNAME", "").encode("utf-8")
_basic_password = os.environ.get("LUMORA_BASIC_AUTH_PASSWORD", "").encode("utf-8")
_basic_auth_enabled = bool(
    _env_enabled("LUMORA_REQUIRE_BASIC_AUTH") or _basic_username or _basic_password
)
if _basic_auth_enabled and (
    not _basic_username.strip() or b":" in _basic_username or not _basic_password.strip()
):
    raise RuntimeError(
        "Basic authentication requires LUMORA_BASIC_AUTH_USERNAME (without a colon) "
        "and LUMORA_BASIC_AUTH_PASSWORD."
    )


def _valid_basic_authorization(header: str) -> bool:
    scheme, _, encoded = header.partition(" ")
    if scheme.lower() != "basic":
        return False
    try:
        username, separator, password = b64decode(encoded.strip(), validate=True).partition(b":")
    except ValueError:
        return False
    username_matches = compare_digest(username, _basic_username)
    password_matches = compare_digest(password, _basic_password)
    return bool(separator) and username_matches and password_matches


@asynccontextmanager
async def lifespan(_app):
    on_startup()
    async with platform_connector.mcp.session_manager.run():
        yield


app = FastAPI(title="Lumora", version="0.1.0", lifespan=lifespan)

# ─── CORS（修正：allow_credentials 不可與 allow_origins=["*"] 並用）───
_raw_origins = os.environ.get("ALLOWED_ORIGINS", "")
_allowed_origins: list[str] = (
    [o.strip() for o in _raw_origins.split(",") if o.strip()]
    if _raw_origins
    else ["*"]
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=_allowed_origins,
    allow_credentials=False,   # ← 修正：不使用 cookie-based auth，credentials 設 False
    allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type", "Authorization", "Accept"],
)

# ─── 資安標頭 Middleware ───
@app.middleware("http")
async def security_headers(request: Request, call_next):
    is_health_check = request.url.path == "/healthz" and request.method in {"GET", "HEAD"}
    is_public_trial = (request.method, request.url.path) in public_trial.PATHS
    is_visitor = visitor_app.is_public(request.method, request.url.path)
    is_connector = (request.method, request.url.path) in platform_connector.PATHS
    if (
        _basic_auth_enabled
        and not is_health_check
        and not is_public_trial
        and not is_visitor
        and not is_connector
        and not _valid_basic_authorization(request.headers.get("Authorization", ""))
    ):
        response = _JSONResponse(
            {"detail": "Authentication required"},
            status_code=401,
            headers={"WWW-Authenticate": 'Basic realm="Lumora", charset="UTF-8"'},
        )
    else:
        response = await call_next(request)
    if _basic_auth_enabled and not is_health_check:
        response.headers["Cache-Control"] = "private, no-store"
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["X-XSS-Protection"] = "1; mode=block"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Permissions-Policy"] = "geolocation=(), microphone=(), camera=()"
    # HSTS（僅 HTTPS 生效）
    response.headers["Strict-Transport-Security"] = "max-age=63072000; includeSubDomains"
    # CSP：只允許同源資源 + Fonts CDN（Google Fonts）
    response.headers["Content-Security-Policy"] = (
        "default-src 'self'; "
        "script-src 'self' 'unsafe-inline'; "   # SPA inline script 需要
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; "
        "font-src 'self' https://fonts.gstatic.com; "
        "img-src 'self' data: blob:; "
        "connect-src 'self' https://api.perplexity.ai https://api.openai.com "
        "https://api.anthropic.com https://generativelanguage.googleapis.com; "
        "frame-ancestors 'none';"
    )
    if is_public_trial:
        response.headers["Cache-Control"] = "no-store"
        response.headers["Referrer-Policy"] = "no-referrer"
        response.headers["X-Robots-Tag"] = "noindex, nofollow"
        response.headers["Content-Security-Policy"] = public_trial.CSP
    if is_visitor:
        visitor_app.headers_for(request.url.path, response)
    return response

# ─── 簡易 Rate Limiter（無外部依賴）───
_rate_store: dict = defaultdict(list)
_rate_lock = threading.Lock()

def _check_rate(key: str, limit: int, window_sec: int) -> bool:
    """回傳 True 表示允許，False 表示超速。"""
    now = time.time()
    with _rate_lock:
        timestamps = _rate_store[key]
        # 清掉過期記錄
        _rate_store[key] = [t for t in timestamps if now - t < window_sec]
        if len(_rate_store[key]) >= limit:
            return False
        _rate_store[key].append(now)
        return True

def rate_limit(request: Request, limit: int = 30, window_sec: int = 60):
    """
    每 IP 在 window_sec 秒內最多 limit 次請求。
    超速回 429，讓 routes.py 的 Depends 注入使用。
    """
    ip = request.client.host if request.client else "unknown"
    path = request.url.path
    key = f"{ip}:{path}"
    if not _check_rate(key, limit, window_sec):
        raise HTTPException(status_code=429, detail="請求過於頻繁，請稍後再試。")

# ─── 路由 ───
app.include_router(router)
app.include_router(visitor_app.router)   # /try 由新版接手；舊的 /api/v1/try、/try.css、/try.js 照舊
app.include_router(public_trial.router)
app.include_router(platform_connector.router)
app.include_router(reading_api.router)
app.router.routes.append(Route("/mcp", platform_connector.asgi, methods=["POST", "GET", "DELETE"]))


@app.api_route("/healthz", methods=["GET", "HEAD"], include_in_schema=False)
def healthcheck():
    return {"status": "ok"}


def on_startup():
    init_db()
    if not _env_enabled("LUMORA_SKIP_DEMO_PURGE"):
        purge_delivery_demo_profiles()


# ─── 同源直供前端（部署用）───
from pathlib import Path as _Path
from fastapi.responses import FileResponse as _FileResponse

_FRONTEND_DIR = _Path(__file__).resolve().parent.parent / "frontend"
if _FRONTEND_DIR.is_dir():

    @app.get("/", include_in_schema=False)
    def _serve_index():
        return _FileResponse(str(_FRONTEND_DIR / "index.html"))

    @app.get("/{asset_path:path}", include_in_schema=False)
    def _serve_spa(asset_path: str):
        if asset_path.startswith("api/"):
            return _JSONResponse({"detail": "Not Found"}, status_code=404)
        target = (_FRONTEND_DIR / asset_path).resolve()
        if _FRONTEND_DIR in target.parents and target.is_file():
            return _FileResponse(str(target))
        return _FileResponse(str(_FRONTEND_DIR / "index.html"))
