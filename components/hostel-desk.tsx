"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";

type Role = "student" | "admin";
type User = { id: number; name: string; email: string; role: Role };
type Complaint = { id: string; userId: number; name: string; email: string; room: string; category: string; title: string; description: string; priority: string; status: string; createdAt: string; updatedAt: string };
type View = "dashboard" | "complaints" | "submit" | "track";
type Summary = { counts: Record<string, number>; categories: { category: string; count: number }[] };
const categories = ["Plumbing", "Electrical", "Cleaning", "Furniture", "Internet", "Other"];
const statuses = ["Pending", "In Progress", "Resolved", "Rejected"];
const categoryIcon: Record<string, string> = { Plumbing: "♧", Electrical: "ϟ", Cleaning: "✧", Furniture: "▣", Internet: "◉", Other: "⋯" };

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { ...init, headers: { "Content-Type": "application/json", ...init?.headers }, credentials: "same-origin" });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.error || "Something went wrong. Please try again.");
  return payload as T;
}

function date(value: string) { return new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric" }).format(new Date(value)); }
function statusClass(value: string) { return ({ Pending: "pending", "In Progress": "progress", Resolved: "resolved", Rejected: "rejected" } as Record<string, string>)[value] || "pending"; }
function Badge({ value }: { value: string }) { return <span className={`status status-${statusClass(value)}`}>{value}</span>; }

export default function HostelDesk() {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);
  const [role, setRole] = useState<Role>("student");
  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  const [view, setView] = useState<View>("dashboard");
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [summary, setSummary] = useState<Summary>({ counts: {}, categories: [] });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("All statuses");
  const [categoryFilter, setCategoryFilter] = useState("All categories");
  const [selected, setSelected] = useState<Complaint | null>(null);
  const [trackingId, setTrackingId] = useState("");
  const [tracked, setTracked] = useState<Complaint | null>(null);

  const refresh = useCallback(async (account: User) => {
    const [list] = await Promise.all([api<{ complaints: Complaint[] }>("/api/complaints")]);
    setComplaints(list.complaints);
    if (account.role === "admin") setSummary(await api<Summary>("/api/admin/summary"));
  }, []);
  const load = useCallback(async () => { if (user) await refresh(user); }, [user, refresh]);

  useEffect(() => {
    let active = true;
    api<{ user: User | null }>("/api/auth/me").then(async (x) => {
      if (!active) return;
      setUser(x.user);
      if (x.user) await refresh(x.user);
    }).catch(() => { if (active) setError("Could not connect to the app. Check your database configuration."); }).finally(() => { if (active) setReady(true); });
    return () => { active = false; };
  }, [refresh]);

  const filtered = useMemo(() => complaints.filter((c) =>
    (statusFilter === "All statuses" || c.status === statusFilter) &&
    (categoryFilter === "All categories" || c.category === categoryFilter) &&
    (!query || [c.id, c.name, c.email, c.room, c.category, c.title].some((x) => x.toLowerCase().includes(query.toLowerCase()))),
  ), [complaints, statusFilter, categoryFilter, query]);

  async function submitAuth(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); setBusy(true); setError(""); setNotice("");
    const values = Object.fromEntries(new FormData(e.currentTarget).entries());
    try {
      const result = await api<{ user: User }>(authMode === "register" ? "/api/auth/register" : "/api/auth/login", { method: "POST", body: JSON.stringify({ ...values, role }) });
      setUser(result.user); await refresh(result.user); setView("dashboard");
    } catch (err) { setError((err as Error).message); } finally { setBusy(false); }
  }

  async function submitComplaint(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); setBusy(true); setError(""); setNotice("");
    const values = Object.fromEntries(new FormData(e.currentTarget).entries());
    try {
      const result = await api<{ id: string; status: string }>("/api/complaints", { method: "POST", body: JSON.stringify(values) });
      await load(); setTrackingId(result.id); setNotice(`Complaint submitted. Your tracking ID is ${result.id}.`); setView("track");
      setTracked(await api<{ complaint: Complaint }>(`/api/complaints/${encodeURIComponent(result.id)}`).then((x) => x.complaint));
      e.currentTarget.reset();
    } catch (err) { setError((err as Error).message); } finally { setBusy(false); }
  }

  async function track(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); setBusy(true); setError(""); setTracked(null);
    try { setTracked((await api<{ complaint: Complaint }>(`/api/complaints/${encodeURIComponent(trackingId.trim().toUpperCase())}`)).complaint); }
    catch (err) { setError((err as Error).message); } finally { setBusy(false); }
  }

  async function updateStatus(status: string) {
    if (!selected) return;
    setBusy(true); setError("");
    try {
      await api(`/api/complaints/${encodeURIComponent(selected.id)}`, { method: "PATCH", body: JSON.stringify({ status }) });
      await load(); setSelected(null); setNotice(`Complaint ${selected.id} updated to ${status}.`);
      if (tracked?.id === selected.id) setTracked((x) => x ? { ...x, status } : x);
    } catch (err) { setError((err as Error).message); } finally { setBusy(false); }
  }

  async function logout() {
    setBusy(true);
    try { await api("/api/auth/logout", { method: "POST" }); setUser(null); setComplaints([]); setView("dashboard"); setNotice("You have been signed out."); }
    catch (err) { setError((err as Error).message); } finally { setBusy(false); }
  }

  function go(next: View) { setView(next); setError(""); setNotice(""); setSelected(null); setQuery(""); setStatusFilter("All statuses"); setCategoryFilter("All categories"); }

  if (!ready) return <main className="loading-screen"><span className="brand-mark">H</span><span>Connecting to Hostel Desk…</span></main>;

  if (!user) return <main className="auth-screen"><div className="auth-brand"><span className="brand-mark">H</span><span>hostel<span className="brand-light">desk</span></span></div><div className="auth-card"><div className="eyebrow">HOSTEL OPERATIONS</div><h1>{authMode === "register" ? "Create your student account" : "Welcome back"}</h1><p className="auth-subtitle">{authMode === "register" ? "Sign up to raise and track hostel requests." : "Sign in to manage hostel requests."}</p><div className="role-switch"><button className={role === "student" ? "selected" : ""} onClick={() => { setRole("student"); setAuthMode("login"); setError(""); }}>Student</button><button className={role === "admin" ? "selected" : ""} onClick={() => { setRole("admin"); setAuthMode("login"); setError(""); }}>Admin</button></div><form className="auth-form" onSubmit={submitAuth}>{authMode === "register" && <div className="field"><label htmlFor="authName">Full name</label><input className="input" id="authName" name="name" required minLength={2} maxLength={80} autoComplete="name" placeholder="Your name"/> </div>}<div className="field"><label htmlFor="authEmail">Email address</label><input className="input" id="authEmail" name="email" type="email" required autoComplete="username" placeholder="you@college.edu"/></div><div className="field"><label htmlFor="authPassword">Password</label><input className="input" id="authPassword" name="password" type="password" required minLength={authMode === "register" ? 10 : 1} autoComplete={authMode === "register" ? "new-password" : "current-password"} placeholder={authMode === "register" ? "At least 10 characters" : "Enter your password"}/></div>{error && <p className="form-error" role="alert">{error}</p>}<button className="button button-primary auth-submit" disabled={busy}>{busy ? "Please wait…" : authMode === "register" ? "Create student account →" : `Sign in as ${role} →`}</button></form>{role === "student" && <p className="auth-toggle">{authMode === "register" ? "Already registered?" : "New to Hostel Desk?"} <button onClick={() => { setAuthMode(authMode === "register" ? "login" : "register"); setError(""); }}>{authMode === "register" ? "Sign in" : "Create a student account"}</button></p>}{role === "admin" && <p className="auth-hint">Admin accounts are created by the application administrator.</p>}</div><p className="auth-foot">A calmer way to take care of hostel life <span>✦</span></p></main>;

  const pending = Number(summary.counts?.Pending || 0), inProgress = Number(summary.counts?.["In Progress"] || 0), resolved = Number(summary.counts?.Resolved || 0), rejected = Number(summary.counts?.Rejected || 0);
  const openCount = user.role === "admin" ? pending + inProgress : complaints.filter((c) => ["Pending", "In Progress"].includes(c.status)).length;
  const title = { dashboard: user.role === "admin" ? "Good day, Admin ✦" : `Welcome, ${user.name.split(" ")[0]} ✦`, complaints: user.role === "admin" ? "All complaints" : "My complaints", submit: "New complaint", track: "Track a complaint" }[view];
  const description = { dashboard: "Here’s what’s happening with hostel requests today.", complaints: "Review requests and keep track of every update.", submit: "Tell us what needs attention and we’ll route it to the right team.", track: "Enter your complaint ID to see the latest progress." }[view];

  return <div className="app-shell"><aside className="sidebar" id="sidebar"><a className="brand" href="#home"><span className="brand-mark">H</span><span>hostel<span className="brand-light">desk</span></span></a><div className="workspace-label">WORKSPACE</div><nav className="main-nav" aria-label="Main navigation"><button className={`nav-item ${view === "dashboard" ? "active" : ""}`} onClick={() => go("dashboard")}><span className="nav-icon">▦</span>Overview</button><button className={`nav-item ${view === "complaints" ? "active" : ""}`} onClick={() => go("complaints")}><span className="nav-icon">☷</span>{user.role === "admin" ? "All complaints" : "My complaints"}<span className="nav-count">{openCount}</span></button><button className={`nav-item ${view === "submit" ? "active" : ""}`} onClick={() => go("submit")}><span className="nav-icon">＋</span>New complaint</button><button className={`nav-item ${view === "track" ? "active" : ""}`} onClick={() => go("track")}><span className="nav-icon">⌕</span>Track a complaint</button></nav><div className="sidebar-bottom"><div className="help-card"><div className="help-icon">✦</div><strong>Need a hand?</strong><p>Submit a complaint and your hostel team will take it from there.</p><button onClick={() => go("submit")}>Create a request <span>↗</span></button></div><div className="profile"><div className="avatar">{user.name.split(" ").map((x) => x[0]).slice(0,2).join("").toUpperCase()}</div><div className="profile-copy"><strong>{user.name}</strong><span>{user.role === "admin" ? "Hostel administrator" : "Student account"}</span></div><button className="signout" onClick={logout} disabled={busy}>Sign out</button></div></div></aside>
    <main className="main-area"><header className="topbar"><div className="breadcrumb"><span>Workspace</span><b>/</b><strong>{view === "dashboard" ? "Overview" : title}</strong></div><div className="topbar-right"><span className="live-pill"><i></i> Secure session</span><div className="avatar small">{user.name.split(" ").map((x) => x[0]).slice(0,2).join("").toUpperCase()}</div></div></header><div className="page-content">{(error || notice) && <div className={error ? "notice error-notice" : "notice success-notice"} role={error ? "alert" : "status"}>{error || notice}<button onClick={() => { setError(""); setNotice(""); }} aria-label="Dismiss">×</button></div>}
      <div className="page-heading"><div><div className="eyebrow">{view === "submit" || view === "track" ? "RESIDENT SERVICES" : "HOSTEL OPERATIONS"}</div><h1>{title}</h1><p>{description}</p></div>{view !== "submit" && <button className="button button-primary" onClick={() => go("submit")}>＋ New complaint</button>}</div>
      {view === "dashboard" && <><div className="hero-banner"><div><strong>{user.role === "admin" ? "Your hostel, running smoothly." : "Your requests, all in one place."}</strong><p>{user.role === "admin" ? "Review requests, keep residents informed, and close the loop." : "Submit a request and check its progress whenever you need."}</p></div><span className="hero-spark">✦</span></div><section className="stats-grid">{(user.role === "admin" ? [["Open complaints", openCount, "Needs attention", "purple"], ["Awaiting review", pending, "Pending requests", "amber"], ["In progress", inProgress, "Being worked on", "blue"], ["Resolved", resolved, "Successfully closed", "green"]] : [["My complaints", complaints.length, "All requests", "purple"], ["Awaiting review", complaints.filter((x) => x.status === "Pending").length, "Pending requests", "amber"], ["In progress", complaints.filter((x) => x.status === "In Progress").length, "Being worked on", "blue"], ["Resolved", complaints.filter((x) => x.status === "Resolved").length, "Successfully closed", "green"]]).map(([label, value, hint, color]) => <div className="stat-card" key={String(label)}><div className="stat-top">{label}<span className={`stat-icon ${color}`}>{color === "green" ? "✓" : color === "amber" ? "◷" : color === "blue" ? "↻" : "☷"}</span></div><div className="stat-value">{value}</div><div className="stat-hint">{hint}</div></div>)}</section><div className="dashboard-grid"><section className="card"><div className="card-header"><div><h2>{user.role === "admin" ? "Recent complaints" : "Your recent complaints"}</h2><span className="subtle">Latest requests</span></div><button className="text-button" onClick={() => go("complaints")}>View all →</button></div><div className="activity-list">{complaints.slice(0,5).map((c) => <button className="activity-row activity-button" key={c.id} onClick={() => setSelected(c)}><div className="category-icon">{categoryIcon[c.category]}</div><div className="activity-main"><strong>{c.title}</strong><span>{user.role === "admin" ? `${c.name} · Room ${c.room}` : `Room ${c.room}`} · {date(c.createdAt)}</span></div><div className="activity-meta"><Badge value={c.status}/><span className="id-label">{c.id}</span></div></button>)}{!complaints.length && <div className="empty-state"><div className="empty-icon">☷</div>No complaints yet. Start with a new request.</div>}</div></section>{user.role === "admin" && <section className="card"><div className="card-header"><div><h2>By category</h2><span className="subtle">Request distribution</span></div><span className="subtle">{complaints.length} total</span></div><div className="category-summary">{summary.categories.map((x) => <div className="category-line" key={x.category}><span>{x.category}</span><strong>{x.count}</strong><div className="progress-track"><div className="progress-fill" style={{ width: `${Math.max(7, Math.round(x.count / Math.max(1,...summary.categories.map((c) => c.count)) * 100))}%` }}/></div></div>)}{!summary.categories.length && <div className="empty-state">Categories will appear here</div>}</div></section>}</div></>}
      {view === "complaints" && <><div className="toolbar"><div className="search-wrap"><span>⌕</span><input className="input" placeholder="Search by ID, resident, room..." value={query} onChange={(e) => setQuery(e.target.value)}/></div><select className="select" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}><option>All statuses</option>{statuses.map((x) => <option key={x}>{x}</option>)}</select><select className="select" value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}><option>All categories</option>{categories.map((x) => <option key={x}>{x}</option>)}</select></div><section className="card table-card"><div className="table-scroll"><table><thead><tr><th>Complaint</th>{user.role === "admin" && <th>Resident</th>}<th>Category</th><th>Priority</th><th>Status</th><th>Submitted</th></tr></thead><tbody>{filtered.map((c) => <tr key={c.id} onClick={() => setSelected(c)}><td><span className="cell-title">{c.title}</span><span className="cell-sub">{c.id} · Room {c.room}</span></td>{user.role === "admin" && <td><span className="cell-title">{c.name}</span><span className="cell-sub">{c.email}</span></td>}<td>{c.category}</td><td><span className={`priority ${c.priority === "High" ? "high" : ""}`}>{c.priority}</span></td><td><Badge value={c.status}/></td><td>{date(c.createdAt)}</td></tr>)}{!filtered.length && <tr><td colSpan={user.role === "admin" ? 6 : 5}><div className="empty-state">No complaints match these filters.</div></td></tr>}</tbody></table></div><div className="pagination"><span>Showing {filtered.length} of {complaints.length} complaints</span><span>Latest 200 records</span></div></section></>}
      {view === "submit" && <div className="form-layout"><section className="card form-card"><h2 className="form-section-title">Complaint details</h2><p className="form-section-desc">Fields marked with <em style={{ color: "#d56d6d" }}>*</em> are required.</p><form onSubmit={submitComplaint}><div className="form-grid"><div className="field"><label htmlFor="room">Room number <em>*</em></label><input className="input" id="room" name="room" maxLength={20} required placeholder="e.g. B-204"/></div><div className="field"><label htmlFor="category">Category <em>*</em></label><select className="select" id="category" name="category" required defaultValue=""><option value="" disabled>Select a category</option>{categories.map((x) => <option key={x}>{x}</option>)}</select></div><div className="field"><label htmlFor="priority">Priority</label><select className="select" id="priority" name="priority" defaultValue="Medium"><option>Medium</option><option>Low</option><option>High</option></select></div><div className="field full"><label htmlFor="title">Short title <em>*</em></label><input className="input" id="title" name="title" maxLength={90} minLength={4} required placeholder="Briefly describe the issue"/></div><div className="field full"><label htmlFor="description">Description <em>*</em></label><textarea className="textarea" id="description" name="description" maxLength={1200} minLength={8} required placeholder="Add details that will help the hostel team resolve this..."/></div></div><div className="form-actions"><button className="button button-primary" disabled={busy}>{busy ? "Submitting…" : "Submit complaint →"}</button></div></form></section><aside className="card info-card"><h3>What happens next?</h3>{["Your request gets a unique tracking ID.","The hostel team reviews and works on it.","Use the ID to check progress at any time."].map((x,i) => <div className="step" key={x}><span className="step-num">{i+1}</span><p><strong>{["We receive your request","The team reviews it","Track the progress"][i]}</strong><br/>{x}</p></div>)}<div className="privacy-note">Your account and complaints are stored in the hostel MySQL database. Only you and hostel administrators can view your request.</div></aside></div>}
      {view === "track" && <div className="track-wrap"><section className="card form-card"><h2 className="form-section-title">Find your request</h2><p className="form-section-desc">Enter the tracking ID shown after submission.</p><form className="track-search" onSubmit={track}><input className="input" aria-label="Complaint ID" value={trackingId} onChange={(e) => setTrackingId(e.target.value)} required placeholder="Enter complaint ID"/><button className="button button-primary" disabled={busy}>{busy ? "Looking…" : "Track request →"}</button></form></section>{tracked && <section className="card track-result"><div className="track-hero"><div><h2>{tracked.title}</h2><span className="track-id">{tracked.id} · Submitted {date(tracked.createdAt)}</span></div><Badge value={tracked.status}/></div><div className="detail-grid" style={{ borderTop: 0, marginTop: 13 }}><div className="detail-item"><span>Room</span><strong>{tracked.room}</strong></div><div className="detail-item"><span>Category</span><strong>{tracked.category}</strong></div><div className="detail-item"><span>Last updated</span><strong>{date(tracked.updatedAt)}</strong></div><div className="detail-item"><span>Description</span><strong>{tracked.description}</strong></div></div><div className="timeline">{["Pending","In Progress","Resolved"].map((s,i) => <div className={`timeline-step ${["Pending","In Progress","Resolved"].indexOf(tracked.status) >= i ? "done" : ""}`} key={s}><strong>{s}</strong><span>{i === 0 ? `Request received · ${date(tracked.createdAt)}` : tracked.status === s ? `Last updated · ${date(tracked.updatedAt)}` : "The team will update the status here"}</span></div>)}</div></section>}</div>}
    </div><footer className="footer"><span>Hostel Desk</span><span>Secure student and admin access <b>✦</b></span><span>{new Date().getFullYear()}</span></footer></main>
    {selected && <div className="modal-backdrop" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) setSelected(null); }}><section className="detail-dialog-card" role="dialog" aria-modal="true" aria-labelledby="detailTitle"><div className="dialog-top"><div><div className="eyebrow">{selected.id} · {date(selected.createdAt)}</div><h2 id="detailTitle">{selected.title}</h2><Badge value={selected.status}/></div><button className="dialog-close" onClick={() => setSelected(null)} aria-label="Close">×</button></div><p className="detail-description">{selected.description}</p><div className="detail-grid"><div className="detail-item"><span>Resident</span><strong>{selected.name}</strong></div><div className="detail-item"><span>Room</span><strong>{selected.room}</strong></div><div className="detail-item"><span>Category</span><strong>{selected.category}</strong></div><div className="detail-item"><span>Priority</span><strong>{selected.priority}</strong></div></div>{user.role === "admin" ? <div className="dialog-footer"><label>Update status <select className="select" disabled={busy} value={selected.status} onChange={(e) => updateStatus(e.target.value)}>{statuses.map((x) => <option key={x}>{x}</option>)}</select></label></div> : <div className="dialog-footer"><button className="button button-secondary" onClick={() => { setTrackingId(selected.id); setTracked(selected); setSelected(null); go("track"); }}>Track this complaint</button></div>}</section></div>}
  </div>;
}
