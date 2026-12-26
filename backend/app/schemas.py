from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field, field_validator

ALLOWED_ACHIEVEMENTS = {"first_coin", "enemy_hopper", "level_one", "treasure_hunter", "flawless"}


def validate_password_bytes(value: str) -> str:
    if len(value.encode("utf-8")) > 72:
        raise ValueError("Password must not exceed 72 UTF-8 bytes")
    return value


class RegisterRequest(BaseModel):
    username: str = Field(min_length=3, max_length=24, pattern=r"^[A-Za-z0-9_-]+$")
    password: str = Field(min_length=8, max_length=64)

    @field_validator("password")
    @classmethod
    def check_password_bytes(cls, value: str) -> str:
        return validate_password_bytes(value)


class LoginRequest(BaseModel):
    username: str = Field(min_length=1, max_length=64)
    password: str = Field(min_length=1, max_length=64)

    @field_validator("password")
    @classmethod
    def check_password_bytes(cls, value: str) -> str:
        return validate_password_bytes(value)


class RefreshRequest(BaseModel):
    refresh_token: str = Field(min_length=20)


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    username: str
    created_at: datetime


class TokenResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    expires_in: int


class ProgressOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    current_level: int
    score: int
    best_score: int
    achievements: list[str]
    version: int
    updated_at: datetime


class ProgressUpdate(BaseModel):
    current_level: int = Field(ge=1, le=3, strict=True)
    score: int = Field(ge=0, le=1_000_000, strict=True)
    achievements: list[str] = Field(default_factory=list, max_length=20)
    expected_version: int = Field(ge=1, strict=True)

    @field_validator("achievements")
    @classmethod
    def validate_achievements(cls, value: list[str]) -> list[str]:
        unknown = set(value) - ALLOWED_ACHIEVEMENTS
        if unknown:
            raise ValueError(f"Unknown achievements: {', '.join(sorted(unknown))}")
        if len(value) != len(set(value)):
            raise ValueError("Achievements must be unique")
        return value


class LeaderboardEntry(BaseModel):
    rank: int
    username: str
    best_score: int
    current_level: int
    achievements_count: int


class MessageOut(BaseModel):
    detail: str
