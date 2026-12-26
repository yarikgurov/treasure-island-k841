import os
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))
os.environ["DATABASE_URL"] = os.getenv("TEST_DATABASE_URL", "sqlite:///:memory:")
os.environ["JWT_SECRET"] = "test-secret-with-enough-characters-for-jwt"
os.environ["REFRESH_PEPPER"] = "test-refresh-pepper-for-hmac-hashing"
os.environ["ACCESS_TOKEN_MINUTES"] = "15"

from sqlalchemy import create_engine  # noqa: E402
from sqlalchemy.orm import sessionmaker  # noqa: E402
from sqlalchemy.pool import StaticPool  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from backend.app.database import Base, get_db  # noqa: E402
from backend.app.main import app  # noqa: E402

database_url = os.environ["DATABASE_URL"]
engine_options = {"pool_pre_ping": True}
if database_url.startswith("sqlite"):
    engine_options.update(connect_args={"check_same_thread": False}, poolclass=StaticPool)
engine = create_engine(database_url, **engine_options)
TestingSessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


def override_get_db():
    db = TestingSessionLocal()
    try:
        yield db
    finally:
        db.close()


app.dependency_overrides[get_db] = override_get_db


@pytest.fixture(autouse=True)
def clean_database():
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    yield


@pytest.fixture
def client():
    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture
def auth_headers(client):
    def make(username="player_one", password="correct-horse"):
        client.post("/api/auth/register", json={"username": username, "password": password})
        response = client.post("/api/auth/login", json={"username": username, "password": password})
        tokens = response.json()
        return {"Authorization": f"Bearer {tokens['access_token']}"}, tokens

    return make
