from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import Progress, SessionModel, User
from ..schemas import ProgressOut, ProgressUpdate, UserOut
from ..security import get_current_context

router = APIRouter(prefix="/api", tags=["Профиль и прогресс"])


@router.get("/me", response_model=UserOut)
def me(context: tuple[User, SessionModel] = Depends(get_current_context)) -> User:
    return context[0]


@router.delete("/me", status_code=status.HTTP_204_NO_CONTENT)
def delete_me(
    context: tuple[User, SessionModel] = Depends(get_current_context),
    db: Session = Depends(get_db),
) -> Response:
    user = context[0]
    for session in user.sessions:
        session.active = False
    db.delete(user)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/progress", response_model=ProgressOut)
def get_progress(
    context: tuple[User, SessionModel] = Depends(get_current_context),
    db: Session = Depends(get_db),
) -> Progress:
    progress = db.scalar(select(Progress).where(Progress.user_id == context[0].id))
    if progress is None:
        raise HTTPException(status_code=404, detail="Progress not found")
    return progress


@router.put("/progress", response_model=ProgressOut)
def put_progress(
    data: ProgressUpdate,
    context: tuple[User, SessionModel] = Depends(get_current_context),
    db: Session = Depends(get_db),
) -> Progress:
    progress = db.scalar(select(Progress).where(Progress.user_id == context[0].id).with_for_update())
    if progress is None:
        raise HTTPException(status_code=404, detail="Progress not found")
    if data.expected_version != progress.version:
        raise HTTPException(status_code=409, detail="Progress changed in another session; reload and merge")
    if data.current_level > progress.current_level + 1:
        raise HTTPException(status_code=400, detail="Levels must be unlocked sequentially")
    if data.score > progress.score + 50_000:
        raise HTTPException(status_code=400, detail="Score delta exceeds the server limit")
    progress.current_level = max(progress.current_level, data.current_level)
    progress.score = max(progress.score, data.score)
    progress.best_score = max(progress.best_score, data.score)
    progress.achievements = sorted(set(progress.achievements) | set(data.achievements))
    progress.version += 1
    db.commit()
    db.refresh(progress)
    return progress


@router.get("/progress/{user_id}", response_model=ProgressOut)
def get_user_progress(
    user_id: int,
    context: tuple[User, SessionModel] = Depends(get_current_context),
    db: Session = Depends(get_db),
) -> Progress:
    target = db.get(User, user_id)
    if target is None:
        raise HTTPException(status_code=404, detail="User not found")
    if target.id != context[0].id:
        raise HTTPException(status_code=403, detail="Access to another user's progress is forbidden")
    return get_progress(context, db)
