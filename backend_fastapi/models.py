from sqlalchemy import Column, Integer, String, Text, DateTime
from datetime import datetime
from database import Base

class Task(Base):
    __tablename__ = "scheduler_task"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String(200), nullable=False)
    description = Column(Text, default="")
    assigned_to = Column(String(150), default="Unassigned")
    due_date = Column(DateTime, nullable=True)
    status = Column(String(50), default="Pending")
    priority = Column(String(50), default="Medium")
    created_at = Column(DateTime, default=datetime.utcnow)
