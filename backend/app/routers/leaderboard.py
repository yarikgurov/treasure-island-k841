from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import Progress, User
from ..schemas import LeaderboardEntry

router = APIRouter(prefix="/api", tags=["Лидерборд"])


@router.get("/leaderboard", response_model=list[LeaderboardEntry])
def leaderboard(
    limit: int = Query(default=10, ge=1, le=50),
    db: Session = Depends(get_db),
) -> list[LeaderboardEntry]:
    rows = db.execute(
        select(User.username, Progress.best_score, Progress.current_level, Progress.achievements, Progress.updated_at)
        .join(Progress, Progress.user_id == User.id)
        .where(User.is_active.is_(True))
        .order_by(Progress.best_score.desc(), Progress.updated_at.asc())
        .limit(limit)
    ).all()
    return [
        LeaderboardEntry(
            rank=index,
            username=row.username,
            best_score=row.best_score,
            current_level=row.current_level,
            achievements_count=len(row.achievements),
        )
        for index, row in enumerate(rows, start=1)
    ]
