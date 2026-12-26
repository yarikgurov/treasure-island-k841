import hmac
import uuid
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from ..config import get_settings
from ..database import get_db
from ..models import Progress, SessionModel, User
from ..schemas import LoginRequest, MessageOut, RefreshRequest, RegisterRequest, TokenResponse, UserOut
from ..security import (
    as_utc,
    decode_token,
    get_current_context,
    hash_password,
    hash_refresh_token,
    issue_token_pair,
    verify_password,
)

router = APIRouter(prefix="/api/auth", tags=["Авторизация"])


def new_session(user: User, db: Session) -> TokenResponse:
    settings = get_settings()
    session_id = str(uuid.uuid4())
    refresh_jti = str(uuid.uuid4())
    expires = datetime.now(timezone.utc) + timedelta(days=settings.refresh_token_days)
    tokens = issue_token_pair(user.id, session_id, refresh_jti, expires)
    db.add(
        SessionModel(
            id=session_id,
            user_id=user.id,
            refresh_jti=refresh_jti,
            refresh_token_hash=hash_refresh_token(tokens["refresh_token"]),
            expires_at=expires,
            active=True,
        )
    )
    db.commit()
    return TokenResponse(**tokens)


@router.post("/register", response_model=UserOut, status_code=status.HTTP_201_CREATED)
def register(data: RegisterRequest, db: Session = Depends(get_db)) -> User:
    username = data.username.lower()
    if db.scalar(select(User).where(User.username == username)):
        raise HTTPException(status_code=409, detail="Username already exists")
    user = User(username=username, password_hash=hash_password(data.password))
    user.progress = Progress(current_level=1, score=0, best_score=0, achievements=[], version=1)
    db.add(user)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail="Username already exists") from exc
    db.refresh(user)
    return user


@router.post("/login", response_model=TokenResponse)
def login(data: LoginRequest, db: Session = Depends(get_db)) -> TokenResponse:
    user = db.scalar(select(User).where(User.username == data.username.lower()))
    if user is None or not user.is_active or not verify_password(data.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Invalid username or password")
    return new_session(user, db)


@router.post("/refresh", response_model=TokenResponse)
def refresh(data: RefreshRequest, db: Session = Depends(get_db)) -> TokenResponse:
    payload = decode_token(data.refresh_token, "refresh")
    session = db.scalar(select(SessionModel).where(SessionModel.id == payload["sid"]).with_for_update())
    invalid = HTTPException(status_code=401, detail="Refresh session is invalid or revoked")
    if session is None or not session.active:
        raise invalid
    if as_utc(session.expires_at) <= datetime.now(timezone.utc):
        session.active = False
        db.commit()
        raise invalid
    token_matches = hmac.compare_digest(session.refresh_token_hash, hash_refresh_token(data.refresh_token))
    if session.refresh_jti != payload.get("jti") or session.user_id != int(payload["sub"]) or not token_matches:
        session.active = False
        db.commit()
        raise invalid
    new_jti = str(uuid.uuid4())
    tokens = issue_token_pair(session.user_id, session.id, new_jti, as_utc(session.expires_at))
    session.refresh_jti = new_jti
    session.refresh_token_hash = hash_refresh_token(tokens["refresh_token"])
    session.rotated_at = datetime.now(timezone.utc)
    db.commit()
    return TokenResponse(**tokens)


@router.post("/logout", response_model=MessageOut)
def logout(data: RefreshRequest, db: Session = Depends(get_db)) -> MessageOut:
    payload = decode_token(data.refresh_token, "refresh")
    session = db.scalar(select(SessionModel).where(SessionModel.id == payload["sid"]))
    if session is None or not hmac.compare_digest(session.refresh_token_hash, hash_refresh_token(data.refresh_token)):
        raise HTTPException(status_code=401, detail="Refresh session is invalid")
    session.active = False
    db.commit()
    return MessageOut(detail="Logged out")


@router.get("/me", response_model=UserOut, include_in_schema=False)
def current_user_alias(context: tuple[User, SessionModel] = Depends(get_current_context)) -> User:
    return context[0]
