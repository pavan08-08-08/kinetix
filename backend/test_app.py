import json

import httpx
import pytest
from fastapi.testclient import TestClient

import app as server

ITEM = {"id": "f1", "what": "Your knee moved inward.", "why": "It affects your form.", "fix": "Push your knee out."}
SESSION = {
    "id": "s1", "moduleId": "gymguard", "startedAt": "2026-12-14T10:00:00Z", "durationSec": 30,
    "source": "live", "repCount": 0, "reps": [], "findings": [], "summary": {},
}


@pytest.fixture
def client(tmp_path, monkeypatch):
    monkeypatch.setattr(server, "DB_PATH", str(tmp_path / "test.db"))
    for name in ("GEMINI_API_KEY", "ELEVENLABS_API_KEY", "ADMIN_TOKEN"):
        monkeypatch.delenv(name, raising=False)
    server._hits.clear()
    return TestClient(server.app)


def gemini_says(monkeypatch, items):
    monkeypatch.setenv("GEMINI_API_KEY", "test")
    body = {"candidates": [{"content": {"parts": [{"text": json.dumps({"findings": items})}]}}]}
    monkeypatch.setattr(server.httpx, "post", lambda url, **kw: httpx.Response(200, json=body, request=httpx.Request("POST", url)))


def test_health_and_android_cors(client):
    response = client.get("/health", headers={"Origin": "https://localhost"})
    assert response.json() == {"ok": True}
    assert response.headers["access-control-allow-origin"] == "https://localhost"
    assert "access-control-allow-origin" not in client.get("/health", headers={"Origin": "https://evil.example"}).headers


def test_sessions_saved_once_and_protected(client, monkeypatch):
    assert client.post("/sessions", json=SESSION).status_code == 200
    assert client.post("/sessions", json=SESSION).status_code == 200
    assert client.get("/sessions").status_code == 403
    monkeypatch.setenv("ADMIN_TOKEN", "t")
    assert [s["id"] for s in client.get("/sessions", headers={"X-Admin-Token": "t"}).json()] == ["s1"]


def test_without_keys(client):
    assert client.post("/reword", json={"findings": [ITEM]}).status_code == 503
    assert client.post("/speak", json={"text": "hi"}).status_code == 503


def test_good_rewording_is_used_and_extras_dropped(client, monkeypatch):
    new = {**ITEM, "what": "Your knee drifted inward.", "severity": "high"}
    gemini_says(monkeypatch, [new, {**ITEM, "id": "invented"}])
    result = client.post("/reword", json={"findings": [ITEM]}).json()["findings"]
    assert result == [{**ITEM, "what": "Your knee drifted inward."}]


@pytest.mark.parametrize("bad", ["Your knee moved 15 degrees inward.", "This may cause injury.", "", "long " * 60])
def test_unsafe_rewording_keeps_original(client, monkeypatch, bad):
    gemini_says(monkeypatch, [{**ITEM, "why": bad}])
    assert client.post("/reword", json={"findings": [ITEM]}).json()["findings"] == [ITEM]


def test_upstream_failure_and_rate_limit(client, monkeypatch):
    monkeypatch.setenv("ELEVENLABS_API_KEY", "test")

    def fail(url, **kw):
        raise httpx.ConnectTimeout("slow")

    monkeypatch.setattr(server.httpx, "post", fail)
    codes = [client.post("/speak", json={"text": "hi"}).status_code for _ in range(31)]
    assert codes[0] == 502 and codes[-1] == 429
