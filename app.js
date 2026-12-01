/* Lab Management - single page frontend (no framework) */

const app = document.getElementById("app");
const nav = document.getElementById("nav");
const toasts = document.getElementById("toasts");

const state = {
  token: localStorage.getItem("lab_token") || null,
  role: null,
  user: null
};

/* ---------- helpers ---------- */

const esc = s =>
  String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const fmtDate = iso => {
  const d = new Date(iso);
  return isNaN(d) ? "" : d.toLocaleString([], { dateStyle: "medium", timeStyle: "short" });
};

function toast(message, type = "") {
  const el = document.createElement("div");
  el.className = "toast " + type;
  el.textContent = message;
  toasts.appendChild(el);
  setTimeout(() => el.remove(), 3500);
}

async function api(path, { method = "GET", body } = {}) {
  const headers = {};
  if (body) headers["Content-Type"] = "application/json";
  if (state.token) headers["Authorization"] = "Bearer " + state.token;

  const res = await fetch(path, { method, headers, body: body ? JSON.stringify(body) : undefined });
  let data = {};
  try { data = await res.json(); } catch { /* empty body */ }

  if (res.status === 401 && state.token && !path.includes("login")) {
    logout(true);
    throw new Error("Session expired. Please log in again.");
  }
  if (!res.ok) throw new Error(data.error || "Something went wrong.");
  return data;
}

function setSession({ token, role, user }) {
  state.token = token;
  state.role = role;
  state.user = user;
  localStorage.setItem("lab_token", token);
}

function logout(silent) {
  state.token = state.role = state.user = null;
  localStorage.removeItem("lab_token");
  if (!silent) toast("Logged out.");
  go("auth");
}

/* ---------- nav ---------- */

function renderNav() {
  if (!state.user) { nav.innerHTML = ""; return; }
  nav.innerHTML = `<span class="nav-user">${esc(state.user.name)}</span>`;
  if (state.role === "student") {
    nav.innerHTML += `
      <button class="btn ghost small" data-go="dashboard">My Complaints</button>
      <button class="btn ghost small" data-go="new">New Complaint</button>
      <button class="btn ghost small" data-go="profile">Profile</button>`;
  }
  nav.innerHTML += `<button class="btn small" id="logout">Logout</button>`;
  nav.querySelectorAll("[data-go]").forEach(b => b.addEventListener("click", () => go(b.dataset.go)));
  document.getElementById("logout").addEventListener("click", () => logout());
}

/* ---------- router ---------- */

function go(view) {
  renderNav();
  if (!state.user) view = "auth";
  const views = { auth: viewAuth, dashboard: viewStudentDashboard, new: viewNewComplaint, profile: viewProfile, admin: viewAdmin };
  (views[view] || viewAuth)();
  window.scrollTo(0, 0);
}

function home() { go(state.role === "admin" ? "admin" : "dashboard"); }

/* ---------- auth view ---------- */

function viewAuth(mode = "login") {
  const title = { login: "Student Login", signup: "Create Account", admin: "Admin Login" }[mode];
  app.innerHTML = `
    <div class="auth-wrap">
      <div class="card">
        <div class="tabs">
          <button class="tab ${mode === "login" ? "active" : ""}" data-mode="login">Student Login</button>
          <button class="tab ${mode === "signup" ? "active" : ""}" data-mode="signup">Sign Up</button>
          <button class="tab ${mode === "admin" ? "active" : ""}" data-mode="admin">Admin</button>
        </div>
        <h2>${title}</h2>
        <p class="sub">${mode === "signup" ? "Register with your student ID to report lab issues." : "Welcome back. Please sign in to continue."}</p>
        <div id="err"></div>
        <form id="form" novalidate>${authFields(mode)}
          <button class="btn block" type="submit">${title}</button>
        </form>
      </div>
    </div>`;

  app.querySelectorAll(".tab").forEach(t => t.addEventListener("click", () => viewAuth(t.dataset.mode)));

  document.getElementById("form").addEventListener("submit", async e => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    const btn = e.target.querySelector("button[type=submit]");
    const err = document.getElementById("err");
    err.innerHTML = "";
    btn.disabled = true;
    try {
      if (mode === "signup") {
        await api("/api/signup", { method: "POST", body: f });
        toast("Account created! Please log in.", "success");
        return viewAuth("login");
      }
      const data = await api(mode === "admin" ? "/api/admin/login" : "/api/login", { method: "POST", body: f });
      setSession(data);
      toast(`Welcome ${data.user.name}!`, "success");
      home();
    } catch (ex) {
      err.innerHTML = `<div class="form-error">${esc(ex.message)}</div>`;
    } finally {
      btn.disabled = false;
    }
  });
}

function authFields(mode) {
  if (mode === "signup") return `
    <div class="field"><label>Full Name</label><input name="name" required autocomplete="name" /></div>
    <div class="row">
      <div class="field"><label>Student ID</label><input name="id" required /></div>
      <div class="field"><label>Email</label><input name="email" type="email" required autocomplete="email" /></div>
    </div>
    <div class="field"><label>Password (min 6 characters)</label><input name="password" type="password" required autocomplete="new-password" /></div>`;
  if (mode === "admin") return `
    <div class="field"><label>Username</label><input name="username" required autocomplete="username" /></div>
    <div class="field"><label>Password</label><input name="password" type="password" required autocomplete="current-password" /></div>`;
  return `
    <div class="field"><label>Student ID</label><input name="id" required autocomplete="username" /></div>
    <div class="field"><label>Password</label><input name="password" type="password" required autocomplete="current-password" /></div>`;
}

/* ---------- complaint card ---------- */

function complaintCard(c, { admin = false } = {}) {
  const statusClass = "s-" + c.status.replace(/\s/g, "");
  return `
    <article class="complaint">
      <div class="complaint-top">
        <span class="cid">${esc(c.id)}</span>
        <div class="badges">
          <span class="badge p-${esc(c.priority)}">${esc(c.priority)} priority</span>
          <span class="badge ${statusClass}">${esc(c.status)}</span>
        </div>
      </div>
      <p class="problem">${esc(c.problem)}</p>
      <div class="meta">
        <span>Room: <b>${esc(c.room)}</b></span>
        <span>Component: <b>${esc(c.component)}</b> (${esc(c.componentId)})</span>
        ${admin ? `<span>Student: <b>${esc(c.studentId)}</b></span>` : ""}
        <span>Submitted: <b>${fmtDate(c.createdAt)}</b></span>
      </div>
      ${admin ? `
      <div class="actions">
        <label for="st-${esc(c.id)}" style="margin:0">Status</label>
        <select id="st-${esc(c.id)}" data-id="${esc(c.id)}">
          ${["Pending", "In Progress", "Solved"].map(s => `<option ${s === c.status ? "selected" : ""}>${s}</option>`).join("")}
        </select>
      </div>` : ""}
    </article>`;
}

/* ---------- student views ---------- */

async function viewStudentDashboard() {
  app.innerHTML = `<div class="page-head"><div><h1>My Complaints</h1><p>Track the issues you reported.</p></div>
    <button class="btn" data-go="new">+ New Complaint</button></div><div id="list" class="list"><div class="empty">Loading...</div></div>`;
  app.querySelector("[data-go]").addEventListener("click", () => go("new"));
  try {
    const list = await api("/api/complaints/mine");
    document.getElementById("list").innerHTML = list.length
      ? list.map(c => complaintCard(c)).join("")
      : `<div class="empty">No complaints yet. Click "New Complaint" to report a problem.</div>`;
  } catch (ex) {
    toast(ex.message, "error");
  }
}

function viewNewComplaint() {
  app.innerHTML = `
    <div class="auth-wrap" style="max-width:640px">
      <div class="card">
        <h2>Submit Complaint</h2>
        <p class="sub">Describe the faulty lab equipment so the admin can fix it.</p>
        <div id="err"></div>
        <form id="form" novalidate>
          <div class="row">
            <div class="field"><label>Room Number</label><input name="room" required /></div>
            <div class="field"><label>Priority</label>
              <select name="priority"><option>Low</option><option selected>Medium</option><option>High</option></select>
            </div>
          </div>
          <div class="row">
            <div class="field"><label>Component Name</label><input name="component" placeholder="e.g. Monitor" required /></div>
            <div class="field"><label>Component ID</label><input name="componentId" placeholder="e.g. PC-014" required /></div>
          </div>
          <div class="field"><label>Problem Description</label><textarea name="problem" maxlength="1000" required></textarea></div>
          <button class="btn block" type="submit">Submit Complaint</button>
        </form>
      </div>
    </div>`;
  document.getElementById("form").addEventListener("submit", async e => {
    e.preventDefault();
    const btn = e.target.querySelector("button[type=submit]");
    const err = document.getElementById("err");
    err.innerHTML = "";
    btn.disabled = true;
    try {
      const c = await api("/api/complaints", { method: "POST", body: Object.fromEntries(new FormData(e.target)) });
      toast(`Complaint ${c.id} submitted!`, "success");
      go("dashboard");
    } catch (ex) {
      err.innerHTML = `<div class="form-error">${esc(ex.message)}</div>`;
      btn.disabled = false;
    }
  });
}

function viewProfile() {
  app.innerHTML = `
    <div class="auth-wrap">
      <div class="card">
        <h2>My Profile</h2>
        <p class="sub">Your account details.</p>
        <dl class="profile-grid">
          <dt>Name</dt><dd>${esc(state.user.name)}</dd>
          <dt>Student ID</dt><dd>${esc(state.user.id)}</dd>
          <dt>Email</dt><dd>${esc(state.user.email)}</dd>
        </dl>
      </div>
    </div>`;
}

/* ---------- admin view ---------- */

async function viewAdmin() {
  app.innerHTML = `
    <div class="page-head"><div><h1>Admin Panel</h1><p>Review and resolve lab complaints.</p></div></div>
    <div class="stats" id="stats"></div>
    <div class="toolbar">
      <select id="fStatus"><option value="">All statuses</option><option>Pending</option><option>In Progress</option><option>Solved</option></select>
      <select id="fPriority"><option value="">All priorities</option><option>High</option><option>Medium</option><option>Low</option></select>
      <input id="fSearch" placeholder="Search room, component, student, problem..." />
    </div>
    <div id="list" class="list"><div class="empty">Loading...</div></div>`;

  let all = [];

  const renderStats = s => {
    document.getElementById("stats").innerHTML = `
      <div class="stat"><span>Total</span><strong>${s.total}</strong></div>
      <div class="stat pending"><span>Pending</span><strong>${s.pending}</strong></div>
      <div class="stat progress"><span>In Progress</span><strong>${s.inProgress}</strong></div>
      <div class="stat solved"><span>Solved</span><strong>${s.solved}</strong></div>
      <div class="stat high"><span>Open High Priority</span><strong>${s.high}</strong></div>`;
  };

  const renderList = () => {
    const q = document.getElementById("fSearch").value.toLowerCase();
    const shown = all.filter(c =>
      !q || [c.id, c.room, c.component, c.componentId, c.studentId, c.problem].some(v => String(v).toLowerCase().includes(q)));
    document.getElementById("list").innerHTML = shown.length
      ? shown.map(c => complaintCard(c, { admin: true })).join("")
      : `<div class="empty">No complaints match your filters.</div>`;
    document.querySelectorAll(".actions select").forEach(sel =>
      sel.addEventListener("change", async () => {
        try {
          await api("/api/admin/complaints/" + encodeURIComponent(sel.dataset.id), { method: "PATCH", body: { status: sel.value } });
          toast(`${sel.dataset.id} marked ${sel.value}.`, "success");
          load();
        } catch (ex) {
          toast(ex.message, "error");
        }
      }));
  };

  async function load() {
    const params = new URLSearchParams();
    const st = document.getElementById("fStatus").value;
    const pr = document.getElementById("fPriority").value;
    if (st) params.set("status", st);
    if (pr) params.set("priority", pr);
    try {
      const [list, stats] = await Promise.all([api("/api/admin/complaints?" + params), api("/api/admin/stats")]);
      all = list;
      renderStats(stats);
      renderList();
    } catch (ex) {
      toast(ex.message, "error");
    }
  }

  document.getElementById("fStatus").addEventListener("change", load);
  document.getElementById("fPriority").addEventListener("change", load);
  document.getElementById("fSearch").addEventListener("input", renderList);
  load();
}

/* ---------- boot ---------- */

(async function init() {
  if (state.token) {
    try {
      const me = await api("/api/me");
      state.role = me.role;
      state.user = me.user;
      return home();
    } catch {
      localStorage.removeItem("lab_token");
      state.token = null;
    }
  }
  go("auth");
})();