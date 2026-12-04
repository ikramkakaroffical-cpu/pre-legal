"""My documents: saving, listing, reopening and deleting drafts, each user seeing only their own."""

from fastapi.testclient import TestClient

from tests.conftest import sign_up

STATE = {"phase": "document", "documentId": "pilot-agreement", "messages": [], "fields": {"values": {}}}


def draft(title="Pilot Agreement", state=None):
    return {"documentType": "pilot-agreement", "title": title, "state": state or STATE}


def test_drafts_need_a_signed_in_user(client):
    assert client.get("/api/drafts").status_code == 401
    assert client.post("/api/drafts", json=draft()).status_code == 401


def test_save_list_reopen_update_and_delete(signed_in):
    assert signed_in.get("/api/drafts").json() == []

    created = signed_in.post("/api/drafts", json=draft()).json()
    assert created["title"] == "Pilot Agreement" and created["documentType"] == "pilot-agreement"

    opened = signed_in.get(f"/api/drafts/{created['id']}").json()
    assert opened["state"] == STATE

    new_state = {**STATE, "fields": {"values": {"pilotPeriod": "30 days"}}}
    updated = signed_in.put(f"/api/drafts/{created['id']}", json=draft("Pilot · Acme", new_state)).json()
    assert updated["title"] == "Pilot · Acme"
    assert updated["updatedAt"] > created["updatedAt"]
    assert signed_in.get(f"/api/drafts/{created['id']}").json()["state"] == new_state

    assert signed_in.delete(f"/api/drafts/{created['id']}").status_code == 204
    assert signed_in.get("/api/drafts").json() == []
    assert signed_in.get(f"/api/drafts/{created['id']}").status_code == 404


def test_the_list_is_newest_first(signed_in):
    first = signed_in.post("/api/drafts", json=draft("First")).json()
    signed_in.post("/api/drafts", json=draft("Second"))
    signed_in.put(f"/api/drafts/{first['id']}", json=draft("First, edited"))
    assert [d["title"] for d in signed_in.get("/api/drafts").json()] == ["First, edited", "Second"]


def test_users_only_ever_see_their_own_drafts(client):
    sign_up(client, "jane@acme.com")
    janes = client.post("/api/drafts", json=draft("Jane's NDA")).json()
    jane_cookies = dict(client.cookies)

    client.cookies.clear()
    sign_up(client, "john@globex.com")  # the same server, now signed in as John
    assert client.get("/api/drafts").json() == []
    assert client.get(f"/api/drafts/{janes['id']}").status_code == 404
    assert client.put(f"/api/drafts/{janes['id']}", json=draft("Hacked")).status_code == 404
    assert client.delete(f"/api/drafts/{janes['id']}").status_code == 404

    client.cookies.clear()
    client.cookies.update(jane_cookies)
    assert client.get(f"/api/drafts/{janes['id']}").json()["title"] == "Jane's NDA"


def test_drafts_are_checked(signed_in):
    assert signed_in.post("/api/drafts", json={**draft(), "title": ""}).status_code == 422
    huge = {"messages": ["x" * 600_000]}
    assert signed_in.post("/api/drafts", json=draft(state=huge)).status_code == 422


def test_a_restart_wipes_all_accounts_and_drafts(settings):
    from app.main import create_app

    with TestClient(create_app(settings)) as before:
        sign_up(before)
        before.post("/api/drafts", json=draft())
    with TestClient(create_app(settings)) as after:
        assert after.post("/api/auth/signin", json={"email": "jane@acme.com", "password": "correct horse"}).status_code == 401
