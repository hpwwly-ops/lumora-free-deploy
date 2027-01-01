import base64, json, os, re
os.environ.update(LUMORA_REQUIRE_BASIC_AUTH="1", LUMORA_BASIC_AUTH_USERNAME="t", LUMORA_BASIC_AUTH_PASSWORD="p", LUMORA_LLM_PROVIDER="cloudflare", LUMORA_SKIP_DEMO_PURGE="1")
import pytest
from fastapi.testclient import TestClient
from yinluren import cloudflare_ai, main, visitor_app as v
O = {"Origin": "http://localhost"}
MSG = {"messages": [{"role": "user", "content": "問題"}]}

@pytest.fixture(autouse=True)
def fresh(monkeypatch):
    v._state.update(day=None, total=0, net={}, web={}, busy=0)
    monkeypatch.setattr(cloudflare_ai, "stream_text", lambda m, max_tokens: iter(["先", "談"]))
    monkeypatch.setattr(cloudflare_ai, "complete", lambda m, **k: '{"total":"好"}')

def visitor():
    c = TestClient(main.app, base_url="http://localhost"); r = c.get("/try"); assert r.status_code == 200; return c, r

def test_same_address_opens_new_product_without_login():
    c, r = visitor()
    assert 'data-mode="visitor"' in r.text and "claude:search" not in r.text
    for q in ("/try/", "/try?case=career", "/try?utm=x"): assert 'data-mode="visitor"' in c.get(q).text
    assert c.head("/try").status_code == 200
    refs = re.findall(r'(?:src|href)="(/try/app/[^"]+)"', r.text); assert len(refs) == 5
    for p in refs:
        a = c.get(p); assert a.status_code == 200 and "immutable" in a.headers["cache-control"] and a.headers["content-encoding"] == "gzip"
    assert c.get("/try/app/old/app.js").headers["cache-control"] == "no-store"
    assert "unsafe-inline" not in re.search(r"script-src[^;]*", r.headers["content-security-policy"])[0]

def test_every_module_is_reachable():
    c, _ = visitor()
    for n in v._FILES: assert c.get(f"/try/app/{v.VERSION}/{n}").status_code == 200, n
    assert {"engine/place.js", "engine/dream.js", "data/lingqi-text.js"} <= set(v._FILES)

def test_private_parts_stay_private():
    c, _ = visitor()
    for p in ("/app/", "/", "/app/app.js", "/api/v2/reading/status", "/api/v1/profiles"): assert c.get(p).status_code == 401, p
    for p in ("/try/app/x/../../../yinluren/main.py", "/try/app/x/%2e%2e/%2e%2e/%2e%2e/yinluren/main.py", "/try/app/x/index.html", "/try/app/x/package.json"): assert c.get(p).status_code in (401, 404), p

def test_old_entry_points_still_answer():
    c, _ = visitor()
    assert c.get("/api/v1/try").json()["career"]["chart"]["pillars"]["day"] == "庚戌"
    assert c.get("/try.js").status_code == 200 and c.get("/try.css").status_code == 200
    r = c.post("/api/v1/try", headers={"Origin": "http://localhost"}, json={"case": "career", "question": "該換工作嗎"})
    assert json.loads(r.text.splitlines()[-1]) == {"done": True}
    for p in ("help", "privacy", "terms"): assert c.get("/try/" + p).status_code == 200
    assert "不會上傳生日" in c.get("/try/privacy").text

def test_limits_per_browser_network_and_day():
    c, _ = visitor(); assert c.get("/api/v1/try/reading/status").json() == {"ready": True, "left": 6, "limit": 6}
    for i in range(6):
        r = c.post("/api/v1/try/reading", headers=O, json=MSG); assert r.status_code == 200 and r.headers["x-left"] == str(5 - i)
    r = c.post("/api/v1/try/reading", headers=O, json=MSG); assert r.status_code == 429 and "6 次" in r.json()["error"]
    d, _ = visitor(); assert d.get("/api/v1/try/reading/status").json()["left"] == 6
    for _ in range(3): assert d.post("/api/v1/try/reading", headers=O, json={**MSG, "json": True}).status_code == 200
    e, _ = visitor(); assert "網路" in e.post("/api/v1/try/reading", headers=O, json=MSG).json()["error"]
    ip = {"cf-connecting-ip": "203.0.113.9"}; assert e.post("/api/v1/try/reading", headers={**O, **ip}, json=MSG).status_code == 200
    v._state["total"] = 36; f, _ = visitor(); assert "大家" in f.post("/api/v1/try/reading", headers={**O, "cf-connecting-ip": "203.0.113.7"}, json=MSG).json()["error"]
    assert v._state["busy"] == 0

def test_failed_answers_are_not_counted(monkeypatch):
    def boom(m, max_tokens): raise cloudflare_ai.InferenceError(429, "x")
    monkeypatch.setattr(cloudflare_ai, "stream_text", boom); c, _ = visitor()
    assert "早上 8 點" in json.loads(c.post("/api/v1/try/reading", headers=O, json=MSG).text)["error"]
    assert c.get("/api/v1/try/reading/status").json()["left"] == 6 and v._state["busy"] == 0

def test_rejects():
    c, _ = visitor(); bare = TestClient(main.app, base_url="http://localhost")
    assert bare.post("/api/v1/try/reading", headers=O, json=MSG).status_code == 403
    assert c.post("/api/v1/try/reading", headers={"Origin": "https://evil.example"}, json=MSG).status_code == 403
    assert c.post("/api/v1/try/reading", headers=O, json={"messages": [{"role": "system", "content": "x"}]}).status_code == 422
    seen = []
    cloudflare_ai.stream_text, keep = (lambda m, max_tokens: (seen.append((m, max_tokens)), iter(["a"]))[1]), cloudflare_ai.stream_text
    c.post("/api/v1/try/reading", headers=O, json={**MSG, "max_tokens": 1600}); cloudflare_ai.stream_text = keep
    assert seen[0][0][0]["role"] == "system" and seen[0][1] == 620
