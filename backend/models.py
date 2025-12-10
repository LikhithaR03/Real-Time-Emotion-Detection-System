# backend/models.py
from datetime import datetime, timezone
from sqlalchemy import Column, Integer, String, DateTime
from sqlalchemy.orm import declarative_base

Base = declarative_base()


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, autoincrement=True)
    username = Column(String(100), unique=True, nullable=False)
    email = Column(String(150), unique=True, nullable=False)

    # Store plain text only for demo — hash in real app
    password = Column(String(255), nullable=False)

    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))

    def __repr__(self):
        return f"<User(username={self.username}, email={self.email})>"


class EmotionRecord(Base):
    __tablename__ = "emotions"

    id = Column(Integer, primary_key=True, autoincrement=True)
    username = Column(String(100), nullable=False)
    emotion = Column(String(50), nullable=False)

    # Always store in UTC → Frontend will convert to IST correctly
    timestamp = Column(DateTime, default=lambda: datetime.now(timezone.utc))

    def __repr__(self):
        return (
            f"<EmotionRecord(username={self.username}, "
            f"emotion={self.emotion}, timestamp={self.timestamp})>"
        )
