import hashlib
import hmac
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any

import bcrypt
import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.orm import Session

from .config import get_settings
from .database import get_db
from .models import SessionModel, User

bearer = HTTPBearer(auto_error=False)


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt(rounds=12)).decode("utf-8")


def verify_password(password: str, password_hash: str) -> bool:
    return bcrypt.checkpw(password.encode("utf-8"), password_hash.encode("utf-8"))


def hash_refresh_token(token: str) -> str:
    settings = get_settings()
    return hmac.new(settings.refresh_pepper.encode(), token.encode(), hashlib.sha256).hexdigest()


def create_token(user_id: int, session_id: str, token_type: str, expires: datetime, jti: str) -> str:
    settings = get_settings()
    now = datetime.now(timezone.utc)
    payload = {
        "sub": str(user_id),
        "sid": session_id,
        "jti": jti,
        "type": token_type,
        "iat": now,
        "exp": expires,
    }
    return jwt.encode(payload, settings.jwt_secret, algorithm=settings.jwt_algorithm)


def issue_token_pair(user_id: int, session_id: str, refresh_jti: str, refresh_expires: datetime) -> dict[str, Any]:
    settings = get_settings()
    access_jti = str(uuid.uuid4())
    access_expires = datetime.now(timezone.utc) + timedelta(minutes=settings.access_token_minutes)
    return {
        "access_token": create_token(user_id, session_id, "access", access_expires, access_jti),
        "refresh_token": create_token(user_id, session_id, "refresh", refresh_expires, refresh_jti),
        "token_type": "bearer",
        "expires_in": settings.access_token_minutes * 60,
    }


def decode_token(token: str, expected_type: str) -> dict[str, Any]:
    settings = get_settings()
    credentials_error = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Invalid or expired token",
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        payload = jwt.decode(token, settings.jwt_secret, algorithms=[settings.jwt_algorithm])
        if payload.get("type") != expected_type or not payload.get("sub") or not payload.get("sid"):
            raise credentials_error
        int(payload["sub"])
        return payload
    except (jwt.PyJWTError, ValueError, TypeError) as exc:
        raise credentials_error from exc


def as_utc(value: datetime) -> datetime:
    return value.replace(tzinfo=timezone.utc) if value.tzinfo is None else value.astimezone(timezone.utc)


def get_current_context(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer),
    db: Session = Depends(get_db),
) -> tuple[User, SessionModel]:
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise HTTPException(status_code=401, detail="Not authenticated", headers={"WWW-Authenticate": "Bearer"})
    payload = decode_token(credentials.credentials, "access")
    session = db.scalar(select(SessionModel).where(SessionModel.id == payload["sid"]))
    user = db.get(User, int(payload["sub"]))
    if session is None or user is None:
        raise HTTPException(status_code=401, detail="Session is not active")
    if not session.active or session.user_id != user.id or not user.is_active:
        raise HTTPException(status_code=401, detail="Session is not active")
    if as_utc(session.expires_at) <= datetime.now(timezone.utc):
        raise HTTPException(status_code=401, detail="Session is not active")
    return user, session
