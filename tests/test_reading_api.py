import base64, json, os
os.environ.update(LUMORA_REQUIRE_BASIC_AUTH="1", LUMORA_BASIC_AUTH_USERNAME="t", LUMORA_BASIC_AUTH_PASSWORD="p", LUMORA_LLM_PROVIDER="cloudflare", LUMORA_SKIP_DEMO_PURGE="1")
from fastapi.testclient import TestClient
from yinluren import cloudflare_ai, main, reading_api
AUTH = {"Authorization": "Basic " + base64.b64encode(b"t:p").decode()}
O = {**AUTH, "Origin": "http://testserver"}
c = TestClient(main.app)
MSG = {"messages": [{"role": "user", "content": "問題"}]}

def test_everything_new_is_behind_the_existing_login():
    for m, p in (("get", "/app/"), ("get", "/app/app.js"), ("get", "/api/v2/reading/status"), ("post", "/api/v2/reading")):
        assert getattr(c, m)(p).status_code == 401, p

def test_public_trial_unchanged():
    assert c.get("/try").status_code == 200
    assert c.get("/api/v1/try").json()["career"]["chart"]["pillars"]["day"] == "庚戌"

def test_page_and_modules():
    assert c.get("/app", headers=AUTH, follow_redirects=False).headers["location"] == "/app/"
    assert "引路人 Lumora" in c.get("/app/", headers=AUTH).text
    r = c.get("/app/engine/bazi.js", headers=AUTH); assert r.status_code == 200 and "javascript" in r.headers["content-type"]
    assert c.get("/", headers=AUTH).status_code == 200

def test_stream_and_json(monkeypatch):
    monkeypatch.setattr(cloudflare_ai, "stream_text", lambda m, max_tokens: iter(["先", "談"]))
    monkeypatch.setattr(cloudflare_ai, "complete", lambda m, **k: '{"total":"好"}')
    out = [json.loads(x) for x in c.post("/api/v2/reading", headers=O, json=MSG).text.splitlines()]
    assert out == [{"delta": "先"}, {"delta": "談"}, {"done": True}]
    assert json.loads(c.post("/api/v2/reading", headers=O, json={**MSG, "json": True}).text.splitlines()[0])["delta"] == '{"total":"好"}'

def test_rejects(monkeypatch):
    reading_api._hits.clear()
    assert c.post("/api/v2/reading", headers={**AUTH, "Origin": "https://evil.example"}, json=MSG).status_code == 403
    assert c.post("/api/v2/reading", headers=O, json={"messages": []}).status_code == 422
    assert c.post("/api/v2/reading", headers=O, json={"messages": [{"role": "system", "content": "x"}]}).status_code == 422
    assert c.post("/api/v2/reading", headers=O, json={"messages": [{"role": "user", "content": "x" * 9000}, {"role": "user", "content": "x" * 9000}]}).status_code == 422
    def boom(m, max_tokens): raise cloudflare_ai.InferenceError(429, "額度")
    monkeypatch.setattr(cloudflare_ai, "stream_text", boom)
    assert json.loads(c.post("/api/v2/reading", headers=O, json=MSG).text) == {"error": "額度"}
    for _ in range(12): last = c.post("/api/v2/reading", headers=O, json=MSG)
    assert last.status_code == 429
