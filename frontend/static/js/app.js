// BuildX Core Browser Engine
const FASTAPI_URL = window.FASTAPI_URL || "http://localhost:8000";
const DJANGO_URL = window.DJANGO_URL || "http://localhost:8001";
const WS_URL = window.WS_URL || "ws://localhost:8000/ws/tasks";

let wsConn;
let currentTasks = [];
let selectedPriorityFilter = "";
let searchKeyword = "";

// Lifecycle hooks
document.addEventListener("DOMContentLoaded", () => {
    initTheme();
    initApp();
    setupWebSocket();
    setupEventListeners();
});

// App Initializations
async function initApp() {
    await fetchTeamMembers();
    await fetchTasks();
}

// Theme management (Minimal White / Dark)
function initTheme() {
    const savedTheme = localStorage.getItem("theme");
    const themeToggleBtn = document.getElementById("themeToggleBtn");
    
    if (savedTheme === "dark" || (!savedTheme && window.matchMedia("(prefers-color-scheme: dark)").matches)) {
        document.body.classList.add("dark-theme");
    } else {
        document.body.classList.remove("dark-theme");
    }
    
    if (themeToggleBtn) {
        themeToggleBtn.addEventListener("click", () => {
            document.body.classList.toggle("dark-theme");
            const activeTheme = document.body.classList.contains("dark-theme") ? "dark" : "light";
            localStorage.setItem("theme", activeTheme);
        });
    }
}

// Fetch all scheduled tasks
async function fetchTasks() {
    try {
        let url = `${FASTAPI_URL}/api/tasks`;
        const params = [];
        if (selectedPriorityFilter) {
            params.push(`priority=${selectedPriorityFilter}`);
        }
        if (searchKeyword) {
            params.push(`search=${encodeURIComponent(searchKeyword)}`);
        }
        if (params.length > 0) {
            url += `?${params.join("&")}`;
        }

        const response = await fetch(url);
        if (!response.ok) throw new Error("Failed to fetch tasks");
        currentTasks = await response.json();
        renderKanban();
    } catch (err) {
        console.error("Error fetching tasks:", err);
        logActivity("System error retrieving scheduled tasks", "delete");
    }
}

// Fetch Django Users (Team Directory)
async function fetchTeamMembers() {
    try {
        const response = await fetch(`${DJANGO_URL}/api/auth/team/`);
        if (!response.ok) throw new Error("Failed to retrieve team members");
        const members = await response.json();
        
        populateAssigneeDropdown(members);
        renderWorkspaceDirectory(members);
    } catch (err) {
        console.error("Error fetching team members:", err);
        logActivity("Unable to retrieve team directory from Django auth service", "delete");
    }
}

// Render dynamic task boards
function renderKanban() {
    const lists = {
        "Pending": document.getElementById("list-Pending"),
        "InProgress": document.getElementById("list-InProgress"),
        "Blocked": document.getElementById("list-Blocked"),
        "Completed": document.getElementById("list-Completed")
    };

    const counts = {
        "Pending": document.getElementById("count-Pending"),
        "InProgress": document.getElementById("count-InProgress"),
        "Blocked": document.getElementById("count-Blocked"),
        "Completed": document.getElementById("count-Completed")
    };

    // Clear column contents
    Object.keys(lists).forEach(k => {
        lists[k].innerHTML = "";
    });

    const statusMap = {
        "Pending": "Pending",
        "In Progress": "InProgress",
        "Blocked": "Blocked",
        "Completed": "Completed"
    };

    const mappedCounts = { "Pending": 0, "InProgress": 0, "Blocked": 0, "Completed": 0 };

    if (currentTasks.length === 0) {
        Object.keys(lists).forEach(k => {
            lists[k].innerHTML = `
                <div class="empty-state">
                    <span class="empty-state-icon">📂</span>
                    <span class="empty-state-title">No Tasks Found</span>
                </div>
            `;
        });
    }

    currentTasks.forEach(task => {
        const mappedStatus = statusMap[task.status] || "Pending";
        mappedCounts[mappedStatus]++;

        const card = document.createElement("div");
        card.className = `task-card priority-${task.priority.toLowerCase()}`;
        card.draggable = true;
        card.id = `task-${task.id}`;
        card.setAttribute("ondragstart", `handleDragStart(event, ${task.id})`);
        card.setAttribute("ondragend", "handleDragEnd(event)");

        // Format dates
        let dueDisplay = "No due date";
        let isOverdue = false;
        if (task.due_date) {
            const date = new Date(task.due_date);
            dueDisplay = date.toLocaleDateString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
            if (date < new Date() && task.status !== "Completed") {
                isOverdue = true;
            }
        }

        const initial = task.assigned_to ? task.assigned_to.substring(0, 2) : "UN";

        card.innerHTML = `
            <div class="task-priority-ribbon"></div>
            <div class="task-card-header">
                <span class="priority-tag">${task.priority}</span>
                <div class="card-actions">
                    <button class="card-action-btn" onclick="openEditTaskModal(${task.id})" title="Edit Task">✏️</button>
                    <button class="card-action-btn btn-delete" onclick="deleteTask(${task.id})" title="Delete Task">🗑️</button>
                </div>
            </div>
            <h4 class="task-card-title">${escapeHTML(task.title)}</h4>
            <p class="task-card-body">${escapeHTML(task.description || 'No descriptions provided.')}</p>
            <div class="task-card-footer">
                <div class="assignee-info">
                    <div class="assignee-avatar" title="Assigned to ${escapeHTML(task.assigned_to)}">${escapeHTML(initial)}</div>
                    <span>${escapeHTML(task.assigned_to)}</span>
                </div>
                <div class="due-date-info ${isOverdue ? 'overdue' : ''}" title="${isOverdue ? 'Task is overdue!' : 'Due Target'}">
                    ⏱️ <span>${dueDisplay}</span>
                </div>
            </div>
        `;

        const columnList = lists[mappedStatus];
        if (columnList) {
            // Remove empty states if inserting actual cards
            const empty = columnList.querySelector(".empty-state");
            if (empty) empty.remove();
            columnList.appendChild(card);
        }
    });

    // Update headers task counters
    counts["Pending"].textContent = mappedCounts["Pending"];
    counts["InProgress"].textContent = mappedCounts["InProgress"];
    counts["Blocked"].textContent = mappedCounts["Blocked"];
    counts["Completed"].textContent = mappedCounts["Completed"];
}

// Drag and drop mechanics
function handleDragStart(ev, id) {
    ev.dataTransfer.setData("text/plain", id);
    const card = document.getElementById(`task-${id}`);
    if (card) {
        setTimeout(() => card.classList.add("dragging"), 0);
    }
}

function handleDragEnd(ev) {
    ev.target.classList.remove("dragging");
    document.querySelectorAll(".kanban-column").forEach(col => {
        col.classList.remove("drag-over");
    });
}

function allowDrop(ev) {
    ev.preventDefault();
    const col = ev.currentTarget;
    col.classList.add("drag-over");
}

function handleDragLeave(ev) {
    ev.currentTarget.classList.remove("drag-over");
}

async function handleDrop(ev, newStatus) {
    ev.preventDefault();
    const col = ev.currentTarget;
    col.classList.remove("drag-over");

    const id = ev.dataTransfer.getData("text/plain");
    if (!id) return;

    try {
        const response = await fetch(`${FASTAPI_URL}/api/tasks/${id}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ status: newStatus })
        });
        
        if (!response.ok) throw new Error("Failed to update status on drop");
        
        // WebSocket updates all other clients; we fetch locally for seamless speed
        await fetchTasks();
    } catch (err) {
        console.error("Error moving task status:", err);
        logActivity(`Failed to schedule task to ${newStatus}`, "delete");
    }
}

// Modal open/close controls
function openModal(id) {
    const modal = document.getElementById(id);
    if (modal) modal.classList.add("active");
}

function closeModal(id) {
    const modal = document.getElementById(id);
    if (modal) {
        modal.classList.remove("active");
        if (id === 'taskModal') {
            document.getElementById("taskForm").reset();
            document.getElementById("editTaskId").value = "";
            document.getElementById("taskModalTitle").textContent = "➕ Create Scheduler Task";
            document.getElementById("taskSubmitBtn").textContent = "Schedule Task";
        }
    }
}

function closeModalOnOuterClick(event, id) {
    if (event.target.id === id) {
        closeModal(id);
    }
}

// User registration submission handler (Django)
async function handleRegister(ev) {
    ev.preventDefault();
    const username = document.getElementById("regUsername").value;
    const email = document.getElementById("regEmail").value;
    const password = document.getElementById("regPassword").value;

    try {
        const response = await fetch(`${DJANGO_URL}/api/auth/register/`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ username, email, password })
        });

        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Failed to register user");

        alert(`Success! Team member "${username}" is registered in the system.`);
        closeModal("registerModal");
        document.getElementById("registerForm").reset();
        
        // Refresh users
        await fetchTeamMembers();
        logActivity(`New member registered: ${username}`, "create");
    } catch (err) {
        console.error("Registration error:", err);
        alert(err.message || "Failed to add member.");
    }
}

// Create or Edit task handler (FastAPI)
async function handleCreateTask(ev) {
    ev.preventDefault();
    const id = document.getElementById("editTaskId").value;
    const title = document.getElementById("taskTitle").value;
    const description = document.getElementById("taskDescription").value;
    const assigned_to = document.getElementById("taskAssignee").value;
    const priority = document.getElementById("taskPriority").value;
    const status = document.getElementById("taskStatus").value;
    const dueStr = document.getElementById("taskDueDate").value;
    
    const payload = {
        title,
        description,
        assigned_to,
        priority,
        status,
        due_date: dueStr ? new Date(dueStr).toISOString() : null
    };

    try {
        let response;
        if (id) {
            // Edit mode
            response = await fetch(`${FASTAPI_URL}/api/tasks/${id}`, {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload)
            });
        } else {
            // Create mode
            response = await fetch(`${FASTAPI_URL}/api/tasks`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload)
            });
        }

        if (!response.ok) {
            const errorData = await response.json().catch(() => ({}));
            throw new Error(errorData.detail || "Failed to process task operations");
        }
        
        closeModal("taskModal");
        await fetchTasks();
    } catch (err) {
        console.error("Task operation error:", err);
        alert("Action failed: " + err.message);
    }
}

// Edit Modal loader
function openEditTaskModal(id) {
    const task = currentTasks.find(t => t.id === id);
    if (!task) return;

    document.getElementById("editTaskId").value = task.id;
    document.getElementById("taskTitle").value = task.title;
    document.getElementById("taskDescription").value = task.description || "";
    document.getElementById("taskAssignee").value = task.assigned_to || "Unassigned";
    document.getElementById("taskPriority").value = task.priority;
    document.getElementById("taskStatus").value = task.status;
    
    if (task.due_date) {
        // Formats Date correctly for datetime-local value parameter: YYYY-MM-DDTHH:MM
        const d = new Date(task.due_date);
        const yyyy = d.getFullYear();
        const mm = String(d.getMonth() + 1).padStart(2, '0');
        const dd = String(d.getDate()).padStart(2, '0');
        const hh = String(d.getHours()).padStart(2, '0');
        const min = String(d.getMinutes()).padStart(2, '0');
        document.getElementById("taskDueDate").value = `${yyyy}-${mm}-${dd}T${hh}:${min}`;
    } else {
        document.getElementById("taskDueDate").value = "";
    }

    document.getElementById("taskModalTitle").textContent = "✏️ Modify Scheduled Task";
    document.getElementById("taskSubmitBtn").textContent = "Apply Adjustments";
    openModal("taskModal");
}

// Delete task handler (FastAPI)
async function deleteTask(id) {
    if (!confirm("Are you sure you want to unschedule and delete this task?")) return;

    try {
        const response = await fetch(`${FASTAPI_URL}/api/tasks/${id}`, {
            method: "DELETE"
        });
        if (!response.ok) throw new Error("Failed to delete task");
        
        await fetchTasks();
    } catch (err) {
        console.error("Deletion error:", err);
        alert("Failed to delete. Backend server unavailable.");
    }
}

// Setup standard user choices dropdown
function populateAssigneeDropdown(members) {
    const select = document.getElementById("taskAssignee");
    select.innerHTML = '<option value="Unassigned">Unassigned</option>';
    members.forEach(member => {
        const opt = document.createElement("option");
        opt.value = member.username;
        opt.textContent = member.username;
        select.appendChild(opt);
    });
}

// Populate team listings panel
function renderWorkspaceDirectory(members) {
    const list = document.getElementById("membersList");
    list.innerHTML = "";
    if (members.length === 0) {
        list.innerHTML = `<div class="empty-state" style="padding:1rem;"><span style="font-size:0.75rem;">No members registered in Django.</span></div>`;
        return;
    }
    members.forEach(m => {
        const initial = m.username.substring(0, 2).toUpperCase();
        const div = document.createElement("div");
        div.className = "feed-item";
        div.innerHTML = `
            <div style="display:flex; align-items:center; gap: 0.5rem;">
                <div class="assignee-avatar" style="width:24px; height:24px; font-size:0.7rem;">${initial}</div>
                <div>
                    <div style="font-weight:600; font-size:0.8rem;">${escapeHTML(m.username)}</div>
                    <div style="font-size:0.65rem; color:var(--text-muted);">${escapeHTML(m.email)}</div>
                </div>
            </div>
            <span style="font-size: 0.65rem; padding: 0.15rem 0.4rem; background:var(--color-pending-glow); color:var(--color-pending); border-radius:4px; font-weight:700;">TEAM</span>
        `;
        list.appendChild(div);
    });
}

// Active reconnecting WebSocket setup
function setupWebSocket() {
    const indicator = document.getElementById("wsIndicator");
    const statusText = document.getElementById("wsStatusText");

    wsConn = new WebSocket(WS_URL);

    wsConn.onopen = () => {
        indicator.classList.remove("disconnected");
        statusText.textContent = "CONNECTED (REAL-TIME)";
        logActivity("WebSocket network synchronized. Broadcast enabled.", "create");
    };

    wsConn.onclose = () => {
        indicator.classList.add("disconnected");
        statusText.textContent = "DISCONNECTED";
        // Attempt reconnection in 3 seconds
        setTimeout(setupWebSocket, 3000);
    };

    wsConn.onerror = (err) => {
        console.error("WS error:", err);
    };

    wsConn.onmessage = (event) => {
        try {
            const data = JSON.parse(event.data);
            if (data.event) {
                handleServerNotification(data);
            }
        } catch (e) {
            // Keepalive or simple ping notifications
        }
    };
}

// Translate server WebSocket triggers
function handleServerNotification(payload) {
    let msg = "";
    let type = "update";

    switch(payload.event) {
        case "task_created":
            msg = `Task scheduled: <span>"${payload.task.title}"</span> was assigned to <span>${payload.task.assigned_to}</span>`;
            type = "create";
            break;
        case "task_updated":
            msg = `Task modified: <span>"${payload.task.title}"</span> is now in phase <span>${payload.task.status}</span>`;
            type = "update";
            break;
        case "task_deleted":
            msg = `Task unscheduled: Card ID <span>#${payload.task_id}</span> was removed`;
            type = "delete";
            break;
    }

    logActivity(msg, type);
    // Refresh task boards globally for sync
    fetchTasks();
}

// Log activities to bottom status panel
function logActivity(text, type) {
    const feed = document.getElementById("activityFeed");
    const item = document.createElement("div");
    item.className = `feed-item ${type}`;
    
    const now = new Date();
    const timeStr = now.toLocaleTimeString("en-US", { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' });

    item.innerHTML = `
        <div class="feed-item-content">${text}</div>
        <div class="feed-item-time">${timeStr}</div>
    `;

    // Prepend to show most recent activities on top
    feed.insertBefore(item, feed.firstChild);

    // Caps logs to latest 10 rows
    while (feed.children.length > 10) {
        feed.removeChild(feed.lastChild);
    }
}

// Filters & interaction listeners
function setupEventListeners() {
    // Search input typing
    document.getElementById("taskSearch").addEventListener("input", (e) => {
        searchKeyword = e.target.value;
        fetchTasks();
    });

    // Priority filter clicks
    document.querySelectorAll(".filter-btn").forEach(btn => {
        btn.addEventListener("click", (e) => {
            document.querySelectorAll(".filter-btn").forEach(b => b.classList.remove("active"));
            e.target.classList.add("active");
            selectedPriorityFilter = e.target.getAttribute("data-priority");
            fetchTasks();
        });
    });
}

// String escaping utility to avoid simple security injection inside template outputs
function escapeHTML(str) {
    if (!str) return '';
    return str.replace(/[&<>'"]/g, 
        tag => ({
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            "'": '&#39;',
            '"': '&quot;'
        }[tag] || tag)
    );
}
