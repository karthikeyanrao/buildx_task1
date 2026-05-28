from fastapi import FastAPI, Depends, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session
from typing import List, Optional
from datetime import datetime
import json

import models
from database import engine, get_db, Base

# Create tables in database if they don't exist yet
Base.metadata.create_all(bind=engine)

app = FastAPI(title="BuildX Real-Time Scheduler API", version="1.0.0")

# CORS middleware config to allow interactions from Go Frontend and Django
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Pydantic schemas
from pydantic import BaseModel

class TaskBase(BaseModel):
    title: str
    description: Optional[str] = ""
    assigned_to: Optional[str] = "Unassigned"
    due_date: Optional[datetime] = None
    status: Optional[str] = "Pending"
    priority: Optional[str] = "Medium"

class TaskCreate(TaskBase):
    pass

class TaskUpdate(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    assigned_to: Optional[str] = None
    due_date: Optional[datetime] = None
    status: Optional[str] = None
    priority: Optional[str] = None

class TaskResponse(TaskBase):
    id: int
    created_at: datetime

    class Config:
        from_attributes = True

# WebSocket Connection Manager for real-time task notifications
class ConnectionManager:
    def __init__(self):
        self.active_connections: List[WebSocket] = []

    async def connect(self, websocket: WebSocket):
        await websocket.accept()
        self.active_connections.append(websocket)

    def disconnect(self, websocket: WebSocket):
        if websocket in self.active_connections:
            self.active_connections.remove(websocket)

    async def broadcast(self, message: str):
        for connection in self.active_connections:
            try:
                await connection.send_text(message)
            except Exception:
                # Remove inactive/broken websocket connections
                pass

manager = ConnectionManager()

# WebSocket endpoint
@app.websocket("/ws/tasks")
async def websocket_endpoint(websocket: WebSocket):
    await manager.connect(websocket)
    try:
        while True:
            # We can listen to inbound messages from the client if needed,
            # but we mostly use this channel to broadcast server-side CRUD updates.
            data = await websocket.receive_text()
            # Echo back or keepalive
            await websocket.send_text(f"Ping received: {data}")
    except WebSocketDisconnect:
        manager.disconnect(websocket)

# REST endpoints for CRUD
@app.get("/api/tasks", response_model=List[TaskResponse])
def get_tasks(
    status: Optional[str] = None,
    priority: Optional[str] = None,
    search: Optional[str] = None,
    db: Session = Depends(get_db)
):
    query = db.query(models.Task)
    
    if status:
        query = query.filter(models.Task.status == status)
    if priority:
        query = query.filter(models.Task.priority == priority)
    if search:
        query = query.filter(
            (models.Task.title.contains(search)) | 
            (models.Task.description.contains(search))
        )
        
    return query.order_by(models.Task.created_at.desc()).all()

@app.get("/api/tasks/{task_id}", response_model=TaskResponse)
def get_task(task_id: int, db: Session = Depends(get_db)):
    task = db.query(models.Task).filter(models.Task.id == task_id).first()
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")
    return task

@app.post("/api/tasks", response_model=TaskResponse, status_code=201)
async def create_task(task_in: TaskCreate, db: Session = Depends(get_db)):
    # 1. Reject empty/blank titles
    title_clean = task_in.title.strip() if task_in.title else ""
    if not title_clean:
        raise HTTPException(status_code=400, detail="Task title cannot be empty.")
        
    # 2. Reject identical title and description
    desc_clean = task_in.description.strip() if task_in.description else ""
    if title_clean.lower() == desc_clean.lower():
        raise HTTPException(status_code=400, detail="Task title and description cannot be exactly the same.")
        
    # 3. Reject duplicate task names (titles)
    existing = db.query(models.Task).filter(models.Task.title.ilike(title_clean)).first()
    if existing:
        raise HTTPException(status_code=400, detail=f"A task with the title '{title_clean}' already exists.")

    task = models.Task(
        title=title_clean,
        description=desc_clean,
        assigned_to=task_in.assigned_to,
        due_date=task_in.due_date,
        status=task_in.status,
        priority=task_in.priority
    )
    db.add(task)
    db.commit()
    db.refresh(task)
    
    # Broadcast create notification via WebSocket
    payload = {
        "event": "task_created",
        "task": {
            "id": task.id,
            "title": task.title,
            "assigned_to": task.assigned_to,
            "status": task.status,
            "priority": task.priority
        }
    }
    await manager.broadcast(json.dumps(payload))
    return task

@app.put("/api/tasks/{task_id}", response_model=TaskResponse)
async def update_task(task_id: int, task_in: TaskUpdate, db: Session = Depends(get_db)):
    task = db.query(models.Task).filter(models.Task.id == task_id).first()
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")
        
    update_data = task_in.model_dump(exclude_unset=True)
    
    # 1. Validate title updates
    new_title = (update_data.get('title') if 'title' in update_data else task.title) or ""
    new_title = new_title.strip()
    if 'title' in update_data and not new_title:
        raise HTTPException(status_code=400, detail="Task title cannot be empty.")
        
    # 2. Validate identical title and description
    new_desc = (update_data.get('description') if 'description' in update_data else task.description) or ""
    new_desc = new_desc.strip()
    if new_title.lower() == new_desc.lower():
        raise HTTPException(status_code=400, detail="Task title and description cannot be exactly the same.")
        
    # 3. Validate duplicate task name
    if 'title' in update_data:
        existing = db.query(models.Task).filter(
            models.Task.title.ilike(new_title),
            models.Task.id != task_id
        ).first()
        if existing:
            raise HTTPException(status_code=400, detail=f"Another task with the title '{new_title}' already exists.")

    for field, value in update_data.items():
        if field == 'title':
            setattr(task, field, new_title)
        elif field == 'description':
            setattr(task, field, new_desc)
        else:
            setattr(task, field, value)
         
    db.commit()
    db.refresh(task)
    
    # Broadcast update notification via WebSocket
    payload = {
        "event": "task_updated",
        "task": {
            "id": task.id,
            "title": task.title,
            "assigned_to": task.assigned_to,
            "status": task.status,
            "priority": task.priority
        }
    }
    await manager.broadcast(json.dumps(payload))
    return task

@app.delete("/api/tasks/{task_id}")
async def delete_task(task_id: int, db: Session = Depends(get_db)):
    task = db.query(models.Task).filter(models.Task.id == task_id).first()
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")
        
    db.delete(task)
    db.commit()
    
    # Broadcast delete notification via WebSocket
    payload = {
        "event": "task_deleted",
        "task_id": task_id
    }
    await manager.broadcast(json.dumps(payload))
    return {"message": "Task deleted successfully", "id": task_id}
