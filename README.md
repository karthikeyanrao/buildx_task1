# BuildX — Real-Time Team Task Scheduler & Operations

Welcome to **BuildX**, a high-performance, real-time cooperative task scheduling dashboard. This workspace leverages a state-of-the-art, highly decoupled architecture to orchestrate a Go frontend server, a real-time FastAPI service, and a secure Django administrator portal, all working in unison.

---

## 🏛️ System Architecture

BuildX is split into three highly specialized service layers:

```mermaid
graph TD
    A[Go Frontend Server: Port 8080] -->|HTTP Template / Static Assets| B(Web Browser Dashboard)
    B -->|WebSocket: Port 8000| C[FastAPI Real-Time CRUD: Port 8000]
    B -->|REST API Auth: Port 8001| D[Django Admin & Registry: Port 8001]
    C -->|Shared SQLite / Postgres| E[(Shared Workspace Database)]
    D -->|Shared SQLite / Postgres| E
```

### 1. ⚡ FastAPI Backend Layer (Port 8000)
**Role**: Handles high-velocity, real-time database transactions (CRUD) and instant client synchronization.
* **WebSocket Server**: Hosts the `/ws/tasks` websocket connection, registering all connected web clients in an active connection pool. Whenever a task is created, updated (including drag-and-drop actions), or deleted, it instantly broadcasts the update to every connected browser in less than a millisecond.
* **Database Engine**: Uses SQLAlchemy to manage the task tables. It supports connection string auto-escaping to safely handle special database credentials (like password strings containing `@`).
* **Robust CRUD Validation**:
  * **No Empty Titles**: Rejects blank/empty titles.
  * **No Task Duplicates**: Rejects tasks created with a title that matches an existing task (case-insensitive duplicate check).
  * **No Name-Description Repetition**: Rejects tasks where the title and the description are exactly identical (case-insensitive name-description check).
* **Parity**: Operates on a shared SQLite engine (`buildx.db`) by default and automatically scales to high-capacity PostgreSQL if PostgreSQL credentials are configured.

### 2. 🔑 Django Management & Auth Layer (Port 8001)
**Role**: Secures administrative and authentication controls.
* **User Authentication**: Django REST Framework handles member creation and verification at `/api/auth/register/` and `/api/auth/login/`.
* **Team Directory**: Serves the user workspace directory endpoint `/api/auth/team/` to populate the frontend members panel.
* **Django Admin Portal**: A secure, visual portal at `/admin/` allowing administrators to manage registered users, database tables, and audit active scheduler tasks directly.
* **Environment Unification**: Configured with `django-environ` to seamlessly draw all runtime properties (secret keys, debug configurations, database settings) from our root `.env` file.

### 3. 🐹 Go Frontend Server (Port 8080)
**Role**: Compiles and serves the presentation layer with extreme speed and efficiency.
* **High Performance**: Native Golang handles routing and file serving (`http.FileServer`) with a tiny memory footprint, high concurrent request handling, and low CPU overhead.
* **Dynamic Template Injection**: On server boot, Go parses the root `.env` file and executes the HTML templates (`templates/index.html`), injecting the real-time configuration variables (`FASTAPI_URL`, `DJANGO_URL`, and `WS_URL`) dynamically. This means the client-side code automatically points to the correct backend ports without hardcoded strings!

---

## 🎨 What We Have Done (Design System & Bug Fixes)

We completed a comprehensive structural and visual overhaul of the system:

### 1. The Minimal White (Default) & Slate Dark Themes
We transitioned the interface to follow design guidelines utilized by top-tier modern product companies (e.g. Stripe, Linear, Vercel, Slack):
* **Zero Gradients**: Completely eliminated heavy gradient fills from logos, buttons, backgrounds, icons, and text tags, replacing them with crisp solid corporate colors for maximum accessibility and modern aesthetic value.
* **Clean Borders & Shadows**: Utilized solid card backgrounds (`#ffffff`), elegant light-gray borders (`#e5e7eb`), and crisp, soft shadows for premium visual organization.
* **Complementary Dark Theme**: Built a stunning high-contrast dark theme (`body.dark-theme`) utilizing solid slate-deep blue backgrounds (`#0b0f19`) and clean charcoal panels (`#111827`).
* **Premium Transitions**: Integrated smooth CSS transition curves (`transition: background 0.3s ease, border-color 0.3s ease, color 0.3s ease;`) for an exceptionally smooth visual blend when toggling themes.
* **Mobile Responsiveness**: Added complete media queries, enabling the kanban columns, header, and search bars to stack and scale fluidly on tablet and smartphone viewports.

### 2. The Dynamic Sun/Moon Toggle
* Added a circular theme toggle button (`#themeToggleBtn`) containing SVG Moon (light mode) and Sun (dark mode) icons.
* Controlled via a JavaScript core engine in `app.js` that checks for system-wide light/dark preferences automatically and persists user selections locally using `localStorage`.

### 3. Unified Environment Config (`.env`)
* Configured a centralized `.env` file at the workspace root to control variables globally across Go, Django, and FastAPI.
* Integrated `urllib.parse` inside FastAPI to safely URL-encode database passwords that contain special characters (like `@`), solving connection failures.

### 4. Codebase Bug Squashing
* Fixed a syntax error in `app.js` where a redundant synchronous boolean `await response.ok` was being evaluated during API task fetching.
* Cleaned out all inline background gradients from workspace lists and registered user cards, moving colors completely to css variables.
* **Advanced Error Handling**: Updated the frontend to parse and display precise HTTP 400 validation errors returned from the FastAPI server (e.g. duplicates, identical fields).

---

## 🚀 How to Run the Workspace

You can run the BuildX ecosystem either containerized using **Docker Compose** (recommended) or **locally** on your machine.

---

### Option A: Using Docker Compose (Recommended)

Running via Docker Compose isolates all dependencies, database configurations, and environment variables into lightweight containers. You do not need to install Go, Python, or PostgreSQL on your host system.

#### 1. Boot the Entire Platform
From the root workspace directory, run:
```bash
docker compose up --build -d
```
*(This automatically pulls PostgreSQL, builds the multi-stage Go frontend, compiles Django and FastAPI backends, executes all database migrations, and exposes ports 8080, 8000, and 8001.)*

#### 2. Create the Admin Superuser
Run the following command to create your admin login details inside the running Django container:
```bash
docker compose exec backend_django python manage.py createsuperuser
```
Follow the console prompts to establish your administrator username and password.

#### 3. Monitor Container Status & Logs
To check the health of all containers or stream real-time console outputs:
```bash
docker compose ps
docker compose logs -f
```

---

### Option B: Running Locally

If you prefer to run the services locally on your machine, follow these steps:

#### 1. Setup the Database Tables (Django Migrations)
Since you are using a PostgreSQL database, run the following commands in the Django folder to build all security, session, and scheduler tables:
```bash
cd backend_django
python manage.py migrate scheduler --fake
python manage.py migrate
python manage.py createsuperuser
```

#### 2. Launching Services
Run these commands in separate terminal windows:

* **Terminal A (FastAPI Backend)**:
  ```bash
  cd backend_fastapi
  python -m uvicorn main:app --reload --port 8000
  ```
* **Terminal B (Django Auth/Admin)**:
  ```bash
  cd backend_django
  python manage.py runserver 8001
  ```
* **Terminal C (Go Frontend)**:
  ```bash
  cd frontend
  go run main.go
  ```

*Alternatively, you can just execute `./run_all.ps1` in PowerShell to automatically spawn all three terminals on their proper ports!*

---

## 🌐 Verifying the App

1. Open your browser and go to the Go frontend URL: **[http://localhost:8080](http://localhost:8080)**.
2. Click the Sun/Moon icon at the top right to watch the smooth transition between the minimal white and slate dark themes!
3. Add a new team member using the `Add Member` button.
4. Create tasks, drag-and-drop task cards between columns, and watch the instant state updates in the Live Activity Feed!
5. To audit database tasks and team permissions visually, log in with your superuser account at **[http://localhost:8001/admin/](http://localhost:8001/admin/)**.
