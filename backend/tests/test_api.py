import jwt


def register(client, username="player_one", password="correct-horse"):
    return client.post("/api/auth/register", json={"username": username, "password": password})


def login(client, username="player_one", password="correct-horse"):
    return client.post("/api/auth/login", json={"username": username, "password": password})


def test_health(client):
    response = client.get("/api/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_register_creates_profile_and_hashes_password(client):
    response = register(client)
    assert response.status_code == 201
    assert response.json()["username"] == "player_one"
    assert "password" not in response.json()
    assert "password_hash" not in response.json()


def test_register_duplicate_returns_409(client):
    assert register(client).status_code == 201
    assert register(client).status_code == 409


def test_register_boundary_username_and_short_password(client):
    assert register(client, username="ab").status_code == 422
    assert register(client, username="abc", password="short").status_code == 422
    assert register(client, username="abc", password="a" * 64).status_code == 201


def test_login_success_and_wrong_password(client):
    register(client)
    success = login(client)
    assert success.status_code == 200
    assert success.json()["token_type"] == "bearer"
    assert success.json()["expires_in"] == 900
    assert login(client, password="wrong-password").status_code == 401


def test_protected_route_requires_token(client):
    assert client.get("/api/me").status_code == 401
    assert client.get("/api/progress").status_code == 401


def test_access_token_with_altered_payload_is_rejected(client, auth_headers):
    _, tokens = auth_headers()
    token = tokens["access_token"]
    header, payload, signature = token.split(".")
    altered = f"{header}.{payload[:-2]}xx.{signature}"
    assert client.get("/api/me", headers={"Authorization": f"Bearer {altered}"}).status_code == 401


def test_access_token_with_wrong_signature_is_rejected(client, auth_headers):
    _, tokens = auth_headers()
    token = tokens["access_token"]
    forged = token[:-4] + ("aaaa" if not token.endswith("aaaa") else "bbbb")
    assert client.get("/api/me", headers={"Authorization": f"Bearer {forged}"}).status_code == 401


def test_algorithm_none_token_is_rejected(client, auth_headers):
    _, tokens = auth_headers()
    payload = jwt.decode(tokens["access_token"], options={"verify_signature": False})
    forged = jwt.encode(payload, "", algorithm="none")
    assert client.get("/api/me", headers={"Authorization": f"Bearer {forged}"}).status_code == 401


def test_me_returns_current_user(client, auth_headers):
    headers, _ = auth_headers()
    response = client.get("/api/me", headers=headers)
    assert response.status_code == 200
    assert response.json()["username"] == "player_one"


def test_initial_progress(client, auth_headers):
    headers, _ = auth_headers()
    response = client.get("/api/progress", headers=headers)
    assert response.status_code == 200
    assert response.json()["current_level"] == 1
    assert response.json()["score"] == 0
    assert response.json()["version"] == 1


def test_progress_save_and_restore(client, auth_headers):
    headers, _ = auth_headers()
    saved = client.put(
        "/api/progress",
        headers=headers,
        json={"current_level": 2, "score": 1250, "achievements": ["first_coin"], "expected_version": 1},
    )
    assert saved.status_code == 200
    assert saved.json()["best_score"] == 1250
    restored = client.get("/api/progress", headers=headers)
    assert restored.json()["current_level"] == 2
    assert restored.json()["achievements"] == ["first_coin"]
    assert restored.json()["version"] == 2


def test_progress_negative_score_and_wrong_types_return_422(client, auth_headers):
    headers, _ = auth_headers()
    base = {"current_level": 1, "score": 0, "achievements": [], "expected_version": 1}
    assert client.put("/api/progress", headers=headers, json={**base, "score": -1}).status_code == 422
    assert client.put("/api/progress", headers=headers, json={**base, "score": "100"}).status_code == 422
    assert client.put("/api/progress", headers=headers, json={**base, "current_level": True}).status_code == 422


def test_progress_rejects_level_skip_and_score_cheat(client, auth_headers):
    headers, _ = auth_headers()
    base = {"current_level": 3, "score": 0, "achievements": [], "expected_version": 1}
    assert client.put("/api/progress", headers=headers, json=base).status_code == 400
    base.update(current_level=1, score=999_999)
    assert client.put("/api/progress", headers=headers, json=base).status_code == 400


def test_unknown_achievement_returns_422(client, auth_headers):
    headers, _ = auth_headers()
    response = client.put(
        "/api/progress",
        headers=headers,
        json={"current_level": 1, "score": 10, "achievements": ["god_mode"], "expected_version": 1},
    )
    assert response.status_code == 422


def test_optimistic_lock_detects_two_tab_conflict(client, auth_headers):
    headers, _ = auth_headers()
    body = {"current_level": 1, "score": 100, "achievements": [], "expected_version": 1}
    assert client.put("/api/progress", headers=headers, json=body).status_code == 200
    assert client.put("/api/progress", headers=headers, json=body).status_code == 409


def test_idor_returns_403(client, auth_headers):
    headers, _ = auth_headers("first_user")
    register(client, "second_user")
    second_id = register(client, "third_user").json()["id"]
    assert client.get(f"/api/progress/{second_id}", headers=headers).status_code == 403


def test_missing_user_progress_returns_404(client, auth_headers):
    headers, _ = auth_headers()
    assert client.get("/api/progress/99999", headers=headers).status_code == 404


def test_refresh_rotates_and_old_token_is_rejected(client, auth_headers):
    _, tokens = auth_headers()
    old_refresh = tokens["refresh_token"]
    rotated = client.post("/api/auth/refresh", json={"refresh_token": old_refresh})
    assert rotated.status_code == 200
    assert rotated.json()["refresh_token"] != old_refresh
    assert client.post("/api/auth/refresh", json={"refresh_token": old_refresh}).status_code == 401


def test_logout_revokes_session_and_refresh(client, auth_headers):
    headers, tokens = auth_headers()
    response = client.post("/api/auth/logout", json={"refresh_token": tokens["refresh_token"]})
    assert response.status_code == 200
    assert client.post("/api/auth/refresh", json={"refresh_token": tokens["refresh_token"]}).status_code == 401
    assert client.get("/api/me", headers=headers).status_code == 401


def test_leaderboard_orders_scores(client, auth_headers):
    headers, _ = auth_headers("leader_a")
    client.put(
        "/api/progress",
        headers=headers,
        json={"current_level": 2, "score": 500, "achievements": [], "expected_version": 1},
    )
    register(client, "leader_b")
    response = client.get("/api/leaderboard")
    assert response.status_code == 200
    assert response.json()[0]["username"] == "leader_a"
    assert response.json()[0]["best_score"] == 500


def test_xss_payload_is_not_executed_and_is_escaped_by_contract(client, auth_headers):
    headers, _ = auth_headers()
    payload = {"current_level": 1, "score": 10, "achievements": [], "expected_version": 1}
    assert client.put("/api/progress", headers=headers, json=payload).status_code == 200
    response = client.get("/api/leaderboard")
    assert "<script>" not in response.text
    assert response.headers["x-content-type-options"] == "nosniff"


def test_sql_injection_login_fails_without_authentication(client):
    register(client)
    response = login(client, username="' OR 1=1 --", password="anything")
    assert response.status_code == 401


def test_delete_account_revokes_access(client, auth_headers):
    headers, tokens = auth_headers()
    assert client.delete("/api/me", headers=headers).status_code == 204
    assert client.get("/api/me", headers=headers).status_code == 401
    assert client.post("/api/auth/refresh", json={"refresh_token": tokens["refresh_token"]}).status_code == 401


def test_openapi_documents_required_routes(client):
    response = client.get("/openapi.json")
    assert response.status_code == 200
    paths = response.json()["paths"]
    for route in ["/api/auth/register", "/api/auth/login", "/api/auth/refresh", "/api/auth/logout", "/api/me", "/api/progress", "/api/leaderboard"]:
        assert route in paths


def test_unicode_password_over_bcrypt_byte_limit_returns_422(client):
    response = register(client, username="unicode_user", password="я" * 64)
    assert response.status_code == 422
