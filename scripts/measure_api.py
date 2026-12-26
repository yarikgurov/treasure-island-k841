import json
import statistics
import time
from datetime import datetime, timezone
from pathlib import Path

import httpx

BASE = "http://127.0.0.1:8000"
username = f"perf_{int(time.time())}"
password = "performance-password"
results: dict[str, list[float]] = {}


def timed(client: httpx.Client, name: str, method: str, path: str, **kwargs):
    started = time.perf_counter()
    response = client.request(method, path, **kwargs)
    elapsed = (time.perf_counter() - started) * 1000
    response.raise_for_status()
    results.setdefault(name, []).append(round(elapsed, 2))
    return response


with httpx.Client(base_url=BASE, timeout=10) as client:
    for i in range(11):
        data = {"username": username + "_" + str(i), "password": password}
        timed(client, "POST /api/auth/register", "POST", "/api/auth/register", json=data)
        tokens = timed(client, "POST /api/auth/login", "POST", "/api/auth/login", json=data).json()
        headers = {"Authorization": f"Bearer {tokens['access_token']}"}
        timed(client, "GET /api/me", "GET", "/api/me", headers=headers)
        progress = timed(client, "GET /api/progress", "GET", "/api/progress", headers=headers).json()
        timed(client, "PUT /api/progress", "PUT", "/api/progress", headers=headers, json={"current_level": 2, "score": 100, "achievements": ["first_coin"], "expected_version": progress["version"]})
        timed(client, "GET /api/leaderboard", "GET", "/api/leaderboard")
        tokens = timed(client, "POST /api/auth/refresh", "POST", "/api/auth/refresh", json={"refresh_token": tokens["refresh_token"]}).json()
        timed(client, "POST /api/auth/logout", "POST", "/api/auth/logout", json={"refresh_token": tokens["refresh_token"]})

summary = {
    "measured_at": datetime.now(timezone.utc).isoformat(),
    "database": "SQLite local preview",
    "results": {
        name: {
            "single_ms": values[0], "samples_ms": values[1:],
            "mean_ms": round(statistics.mean(values[1:]), 2),
            "p95_ms": round(sorted(values[1:])[9], 2),
            "max_ms": max(values[1:]),
        }
        for name, values in results.items()
    },
}
output = Path("docs/evidence/api-timings.json")
output.parent.mkdir(parents=True, exist_ok=True)
output.write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf-8")
print(json.dumps(summary, ensure_ascii=False, indent=2))
