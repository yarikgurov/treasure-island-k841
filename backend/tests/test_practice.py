from datetime import datetime, timedelta, timezone

import pytest
from sqlalchemy import select
from backend.app.models import User, Progress, SessionModel
from backend.app.security import create_token, verify_password, hash_refresh_token
from conftest import TestingSessionLocal


@pytest.mark.parametrize("size,expected", [(2, 422), (3, 201), (24, 201), (25, 422)])
def test_name_edges(client, size, expected):
    assert client.post("/api/auth/register", json={"username": "x"*size, "password": "abcdefgh"}).status_code == expected


@pytest.mark.parametrize("pwd,expected", [("a"*7, 422), ("a"*8, 201), ("b"*64, 201), ("c"*65, 422),
                                         ("я"*36, 201), ("я"*37, 422)])
def test_password_edges(client, pwd, expected):
    assert client.post("/api/auth/register", json={"username": "pirate", "password": pwd}).status_code == expected


def test_invalid_requests(client, auth_headers):
    headers, _ = auth_headers()
    for data in [{}, {"username": "abc"}, {"username": "", "password": ""}]:
        assert client.post("/api/auth/register", json=data).status_code == 422
    assert client.get("/api/auth/login").status_code == 405
    assert client.post("/api/auth/refresh", json={}).status_code == 422
    assert client.put("/api/progress", headers=headers, json={"score": 200}).status_code == 422
    for limit in [0, 1, 50, 51]:
        assert client.get(f"/api/leaderboard?limit={limit}").status_code == (200 if 1 <= limit <= 50 else 422)


def test_expired_access_and_refresh(client, auth_headers):
    headers, pair = auth_headers()
    with TestingSessionLocal() as db:
        session = db.scalar(select(SessionModel))
        expired = create_token(session.user_id, session.id, "access",
                               datetime.now(timezone.utc) - timedelta(minutes=1), "expired-fixture")
    assert client.get("/api/me", headers={"Authorization": f"Bearer {expired}"}).status_code == 401
    new = client.post("/api/auth/refresh", json={"refresh_token": pair["refresh_token"]})
    assert new.status_code == 200
    assert client.get("/api/me", headers={"Authorization": "Bearer " + new.json()["access_token"]}).status_code == 200


def test_database_records(client, auth_headers):
    headers, pair = auth_headers()
    with TestingSessionLocal() as db:
        u = db.scalar(select(User))
        s = db.scalar(select(SessionModel))
        assert u.password_hash != "correct-horse" and verify_password("correct-horse", u.password_hash)
        assert s.user_id == u.id and s.active and s.refresh_token_hash == hash_refresh_token(pair["refresh_token"])
        print("DB: bcrypt verified, refresh digest matches, active=True")
    body = {"score": 1250, "current_level": 2, "expected_version": 1, "achievements": ["first_coin"]}
    assert client.put("/api/progress", headers=headers, json=body).status_code == 200
    assert client.put("/api/progress", headers=headers, json={**body, "score": 1500}).status_code == 409
    assert client.post("/api/auth/logout", json={"refresh_token": pair["refresh_token"]}).status_code == 200
    with TestingSessionLocal() as db:
        p = db.scalars(select(Progress)).one()
        s = db.scalars(select(SessionModel)).one()
        assert p.user_id == s.user_id and not s.active
        assert (p.score, p.best_score, p.current_level, p.version, p.achievements) == (1250, 1250, 2, 2, ["first_coin"])
        print("DB after PUT, stale PUT and logout:", p.score, p.best_score, p.current_level, p.version, p.achievements, s.active)
    new, _ = auth_headers()
    assert client.delete("/api/me", headers=new).status_code == 204
    with TestingSessionLocal() as db:
        counts = [len(db.scalars(select(table)).all()) for table in (User, SessionModel, Progress)]
        assert counts == [0, 0, 0]
        print("DB after DELETE users/sessions/progress:", counts)
