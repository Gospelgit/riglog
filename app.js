{
// ---------- helpers ----------
const $ = s => document.querySelector(s);
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const pad = n => String(n).padStart(2, "0");
const ymd = d => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
const today = () => ymd(new Date());
const parseD = s => { const [y, m, d] = String(s).split("-").map(Number); return new Date(y, m - 1, d); };
const addDays = (s, n) => { const d = parseD(s); d.setDate(d.getDate() + n); return ymd(d); };
const dayDiff = (a, b) => Math.round((parseD(b) - parseD(a)) / 864e5);
const fmtD = s => s ? parseD(s).toLocaleDateString("en-GB", {day: "numeric", month: "short", year: "numeric"}) : "";
const nowStamp = () => { const d = new Date(); return ymd(d) + " " + pad(d.getHours()) + ":" + pad(d.getMinutes()); };
const num = v => (v === "" || v == null || isNaN(+v)) ? null : +v;
const toast = m => { const t = $("#toast"); t.textContent = m; t.style.display = "block"; clearTimeout(toast.h); toast.h = setTimeout(() => t.style.display = "none", 2600); };
const APP_VERSION = "20 Dec 2026 (job requests between companies)";
const TYPES = ["equipment", "plans", "records", "workorders", "ptws", "templates", "departments", "reports", "crew", "hazards", "sites", "media", "comments"];
const S = {}; TYPES.forEach(t => S[t] = {});
const lsGet = (k, d) => { try { const v = localStorage.getItem("riglog:" + k); return v ? JSON.parse(v) : d; } catch { return d; } };
const lsSet = (k, v) => { try { localStorage.setItem("riglog:" + k, JSON.stringify(v)); } catch {} };
let me = lsGet("me", {name: "", role: "Technician"});
let site = lsGet("site", "");
let deptFilter = lsGet("deptFilter", "all");   // "all" or a department id
const depts = () => Object.values(S.departments || {}).sort((a, b) => a.name.localeCompare(b.name));
const deptName = id => (S.departments[id] || {}).name || "";
// Each person belongs to one team (department). They see their own team's work; owners and
// rig/company managers can switch to any team or all teams. Teams that log drilling get the Drilling tab.
const myTeam = () => (acct && acct.team) || "";
let pickOpen = false, pickTeamId = "", openHandover = false;   // team picker opened from More to change team; team chosen to join
const isAdmin = () => !!acct && ["Owner", "Admin"].includes(acct.role);
// Names: first and last name, unique in the company (Gospel, 14 Dec). Profile shows initials.
const cleanName = n => { const c = (n || "").trim().replace(/\s+/g, " "); return c && c === c.toLowerCase() ? c.replace(/(^|[ '-])(\p{L})/gu, (m, a, b) => a + b.toUpperCase()) : c; };   // "caleb memeh" becomes "Caleb Memeh"
const nameProblem = n => /^\S{2,}( \S+)* \S{2,}$/.test(cleanName(n)) ? "" : "Enter your first and last name, like Caleb Memeh.";
const initials = n => { const w = cleanName(n).split(" ").filter(Boolean); return ((w[0] || "?")[0] + (w.length > 1 ? w[w.length - 1][0] : "")).toUpperCase(); };
const avatar = (n, big) => `<span class="av${big ? " big" : ""}" aria-hidden="true">${esc(initials(n))}</span>`;
const nameErr = m => /name taken/i.test(m) ? m.replace(/^.*name taken: /i, "").replace(/^someone/, "Someone") + ". Add a middle name or initial so people can tell you apart." : /full name needed/i.test(m) ? "Enter your first and last name, like Caleb Memeh." : "";
// Safety people (approve permits): anyone in the HSE team, plus anyone with the HSE Officer role (Gospel, 14 Dec).
const isSafetyTeam = t => /\b(hse|hsse|qhse|safety)\b/i.test(deptName(t || "") || t || "");
const isSafety = () => !sb || !acct || !acct.userId || acct.role === "HSE Officer" || isSafetyTeam(acct.team);
// Supervisor of a team: its lead, or anyone with the Supervisor role in that team.
const supervises = team => !sb || !acct || !acct.userId || ((acct.teamLead || acct.role === "Supervisor") && !!team && team === acct.team);
// Who can create (assign) work orders: supervisors and leads, plus management.
// Team supervisor: the lead or anyone with the Supervisor role in that team (they add and remove team members).
const isTeamSup = () => !!acct && !!acct.team && (acct.teamLead || acct.role === "Supervisor");
// Equipment added by crew waits for a supervisor's approval before its maintenance tasks start (Caleb, 14 Dec).
// The team's supervisors (its lead or anyone with the Supervisor role in it) know its equipment, so they approve
// every item anyone else adds, to stop duplicates. Owner/Admin add directly and approve only for a team with no supervisor yet.
const teamHasSup = dept => !!dept && people.some(p => p.team === dept && (p.team_lead || p.role === "Supervisor"));
const needsEqApproval = dept => !!sb && !!acct && !!acct.userId && !supervises(dept) && (!isAdmin() || teamHasSup(dept));
const canApproveEq = e => !sb || !acct || !acct.userId || supervises(e.dept) || (isAdmin() && !teamHasSup(e.dept));
// Same-type equipment the team already has, shown to the approver so duplicates are easy to spot.
const eqSimilar = e => list("equipment").filter(x => x.id !== e.id && !x.pending && !x.archived && x.dept === e.dept && ((e.type && x.type === e.type) || (x.name || "").toLowerCase() === (e.name || "").toLowerCase()));
const similarNote = e => { const s = eqSimilar(e); return s.length ? `<div class="m" style="color:var(--amb,#b54708)">Team already has: ${esc(s.slice(0, 4).map(x => x.tag + " " + x.name).join(", "))}${s.length > 4 ? ` and ${s.length - 4} more` : ""}. Check it isn't a duplicate.</div>` : ""; };
// Pick the checklist from the equipment's name, so nobody has to choose one.
const guessType = name => { const n = (name || "").toLowerCase(), ts = templateNames();
  return ts.find(t => n === t.toLowerCase()) || ts.find(t => n.includes(t.toLowerCase())) || ts.find(t => t.toLowerCase().split(/[ /()]+/).filter(w => w.length > 3).some(w => n.includes(w))) || ""; };
const canAssignWork = () => !sb || !acct || !acct.userId || acct.teamLead || acct.role === "Supervisor" || isAdmin() || ["Rig Manager", "Company Man"].includes(acct.role);
// Sign-off of finished work: the person who assigned it, or a supervisor of its team (Gospel and Caleb, 14 Dec).
const canSignOffWO = w => !sb || !acct || !acct.userId || w.createdById === acct.userId || supervises(teamOf("workorders", w.id));
const canSeeAll = () => !sb || !acct || ["Owner", "Admin", "Rig Manager", "Company Man"].includes(acct.role);
const isDrillName = n => /drill/i.test(n || "");
const teamDrills = id => { const d = S.departments[id]; return !!(d && (d.drilling ?? isDrillName(d.name))); };
function effFilter() {
  if (!canSeeAll()) return myTeam() || "all";
  return deptFilter === "all" || S.departments[deptFilter] ? deptFilter : "all";
}
const showDrilling = () => { if (!depts().length) return true; const f = effFilter(); return f === "all" ? depts().some(d => teamDrills(d.id)) : teamDrills(f); };
const inDept0 = e => { const f = effFilter(); return f === "all" || (e && e.dept === f); };
// Sites: where a team works. A rig, base, yard, workshop, plant, field or vessel, named by the team.
// Companies without rigs just use other site types, or none at all. A site with no team is shared.
const SITE_TYPES = ["Rig", "Base / yard", "Workshop", "Plant / facility", "Field / well site", "Vessel / barge", "Office", "Other"];
let siteFilter = lsGet("siteFilter", "all");
const allSites = () => list("sites").sort((a, b) => a.name.localeCompare(b.name, undefined, {numeric: true}));
const visibleSites = () => { const f = effFilter(); return allSites().filter(x => f === "all" || !x.team || x.team === f); };
const siteName = id => (S.sites[id] || {}).name || "";
const effSite = () => siteFilter !== "all" && visibleSites().some(x => x.id === siteFilter) ? siteFilter : "all";
const inSite = e => effSite() === "all" || (e && e.site === effSite());
const inDept = e => inDept0(e) && inSite(e);
const canDelEq = e => !sb || !!(e && acct && acct.teamLead && (!e.dept || e.dept === acct.team));
const canManageSites = () => !sb || isAdmin() || (acct && acct.teamLead);
const sitePicker = () => visibleSites().length ? `<select id="siteSel" aria-label="Site" style="max-width:200px"><option value="all">All sites</option>${visibleSites().map(x => `<option value="${esc(x.id)}" ${x.id === effSite() ? "selected" : ""}>${esc(x.name)}</option>`).join("")}</select>` : "";
const siteOpts = cur => `<option value="">No site</option>` + visibleSites().concat(cur && S.sites[cur] && !visibleSites().some(x => x.id === cur) ? [S.sites[cur]] : []).map(x => `<option value="${esc(x.id)}" ${x.id === cur ? "selected" : ""}>${esc(x.name)} (${esc(x.type)})</option>`).join("");
function archView(e) {
  const recs = listAll("records").filter(r => r.equipmentId === e.id).sort((a, b) => (b.date || "").localeCompare(a.date || ""));
  const wos = listAll("workorders").filter(w => w.equipmentId === e.id).sort((a, b) => (b.no || "").localeCompare(a.no || ""));
  open(head(`${e.tag} · ${e.name} (removed)`) + `<p class="small mut">${esc(e.type)} · ${esc(deptName(e.dept) || "No team")}${e.site ? " · " + esc(siteName(e.site)) : ""} · ${esc((e.hours || 0).toLocaleString())} h · removed ${esc(e.archivedAt || "")} by ${esc(e.archivedBy || "")}</p>
  <h3>Inspection records (${recs.length})</h3>${recs.length ? `<div class="list">${recs.map(r => `<div class="item n" data-rec="${esc(r.id)}"><div><div class="t">${esc(r.title || r.planTitle || "Inspection")}</div><div class="m">${esc(r.date || "")} · ${esc(r.status || "")}</div></div></div>`).join("")}</div>` : `<p class="small mut">None.</p>`}
  <h3>Work orders (${wos.length})</h3>${wos.length ? `<div class="list">${wos.map(w => `<div class="item n" data-wo="${esc(w.id)}"><div><div class="t">${esc(w.no)} · ${esc(w.description)}</div><div class="m">${esc(w.status)} · ${esc(w.date || "")}</div></div></div>`).join("")}</div>` : `<p class="small mut">None.</p>`}
  ${(e.history || []).length ? `<h3>Past failures</h3><div class="list">${e.history.map(h => `<div class="item n"><div><div class="t">${esc(h.what || "Failure")}</div><div class="m">${esc(h.date)}${h.hours != null ? " · " + esc(h.hours) + " h" : ""}</div></div></div>`).join("")}</div>` : ""}`);
}
function siteForm(x) {
  const isNew = !x; x = x || {id: uid(), name: "", type: "Rig", team: isAdmin() || !sb ? "" : myTeam()};
  const n = list("equipment").filter(e => e.site === x.id).length;
  open(head(isNew ? "New site" : "Site: " + x.name) + `<p class="small mut">A site is wherever your team works: a rig, base, yard, workshop, plant, field or vessel. Name it the way your crew says it.</p>
  <div class="grid g2"><div class="f"><label for="s_name">Name</label><input type="text" id="s_name" value="${esc(x.name)}" placeholder="e.g. Rig 1, Onne base, Eleme yard"></div>
  <div class="f"><label for="s_type">Type</label>${sel("s_type", SITE_TYPES, x.type)}</div>
  <div class="f"><label for="s_team">Team</label><select id="s_team"><option value="">Shared by all teams</option>${depts().map(d => `<option value="${esc(d.id)}" ${d.id === x.team ? "selected" : ""}>${esc(d.name)}</option>`).join("")}</select></div></div>
  <div class="row"><button class="btn p" data-act="saveSite" data-id="${esc(x.id)}">Save site</button>${isNew ? "" : `<button class="btn d" data-act="delSite" data-id="${esc(x.id)}">Remove site</button>`}</div><div id="delChoice" style="margin-top:12px"></div>
  ${isNew ? "" : `<p class="small mut">${n} equipment at this site. When removing the site you choose whether its equipment moves, stays with no site, or is removed too.</p>`}`);
}
function saveSite(id) {
  const name = val("s_name"); if (!name) return toast("Type the site name");
  if (allSites().some(x => x.id !== id && x.name.toLowerCase() === name.toLowerCase())) return toast("A site with that name already exists");
  const x = Object.assign(S.sites[id] || {id}, {name, type: val("s_type"), team: val("s_team")});
  save("sites", x, S.sites[id] ? "Edited" : "Created"); close(); toast("Site saved");
}
const eqInDept = id => inDept(S.equipment[id]);
const deptPicker = () => sitePicker() + (depts().length && canSeeAll() ? `<select id="deptSel" aria-label="Department" style="max-width:220px"><option value="all">All departments</option>${depts().map(d => `<option value="${esc(d.id)}" ${d.id === effFilter() ? "selected" : ""}>${esc(d.name)}</option>`).join("")}</select>` : (myTeam() && S.departments[myTeam()] ? `<span class="pill b">${esc(S.departments[myTeam()].name)}</span>` : ""));
const ROLES = ["Technician", "Supervisor", "Rig Manager", "HSE Officer", "Company Man"];
const CODES = [["S","Satisfactory"],["M","Monitor"],["D","Defect"],["CA","Corrective action"],["OOS","Out of service"],["NA","N/A"]];
// What the result codes mean (Caleb asked for a legend, 14 Dec).
const CODE_LEGEND = `<div class="legend small"><b>S</b> Satisfactory · <b>M</b> Monitor (OK for now, keep an eye on it) · <b>D</b> Defect found · <b>CA</b> Corrective action needed · <b>OOS</b> Out of service · <b>N/A</b> Not applicable</div>`;
const WORK_TYPES = ["Preventive", "Corrective", "Breakdown", "Inspection", "Lubrication", "Servicing", "Repair", "Installation", "Calibration", "Certification", "Cleaning / housekeeping", "Rig move", "Training"];
const EQ_STATUS = ["In service", "Standby", "Under maintenance", "Out of service", "Decommissioned"];
const WO_STATUS = ["Waiting for permit", "Open", "In progress", "Awaiting parts", "Completed", "Verified", "Closed"];
const PTW_STATUS = ["Requested", "Approved", "Active", "Suspended", "Closed", "Cancelled"];
const PTW_TYPES = ["Cold work","Hot work","Electrical","Work at height","Confined space","Lifting","Excavation","Pressure / well control"];
const HAZARDS = ["Flammable gas","Toxic gas (H2S, CO)","Stored pressure","Electrical energy","Rotating parts","Hot surfaces","Suspended loads","Falls from height","Chemicals","Noise"];
const PRECAUTIONS = ["Area barricaded","Equipment shut down and depressurised","Lines drained or vented","Fire watch in place","Gas test done","Rescue plan in place","Toolbox talk held"];
const PPE = ["Basic PPE (hat, boots, coverall, gloves, glasses)","Hearing protection","Face shield / welding mask","Fall-arrest harness","Breathing apparatus / H2S set","Chemical gloves / apron"];
const CLOSEOUT = ["Work completed as described","Area left clean and safe","Guards and covers refitted","Isolations removed, locks returned","Equipment tested and returned to service","Work record updated"];

// ---------- local store (IndexedDB, falls back to memory) ----------
let idb = null;
const idbOpen = () => new Promise(res => {
  try { const r = indexedDB.open("riglog", 1); r.onupgradeneeded = () => r.result.createObjectStore("kv");
    r.onsuccess = () => res(r.result); r.onerror = () => res(null); } catch { res(null); }
});
const idbAll = () => new Promise(res => {
  if (!idb) return res([]);
  try { const out = [], tx = idb.transaction("kv").objectStore("kv").openCursor();
    tx.onsuccess = e => { const c = e.target.result; if (c) { out.push([c.key, c.value]); c.continue(); } else res(out); };
    tx.onerror = () => res([]); } catch { res([]); }
});
const idbPut = (k, v) => { try { idb && idb.transaction("kv", "readwrite").objectStore("kv").put(v, k); } catch {} };
const idbDel = k => { try { idb && idb.transaction("kv", "readwrite").objectStore("kv").delete(k); } catch {} };

// ---------- sync ----------
// Two back ends: the Claude artifact db (when running inside claude.ai) or Supabase
// (hosted version, one walled-off space per company). Either way every change is
// saved on the device first and queued in an outbox, so the app works with no signal.
const CFG = window.RIGLOG_CONFIG || {};
let db = null, sb = null, outbox = lsGet("outbox", []), flushing = false, dbReady = false;
let acct = lsGet("acct", null);   // {userId, email, companyId, companyName, joinCode, role}
let pullCursor = lsGet("pullCursor", "1970-01-01T00:00:00Z"), lastPullOk = 0;
const online = () => navigator.onLine;
const setSync = () => {
  const el = $("#sync"); if (!el) return;
  const linked = db || (sb && acct && acct.companyId);
  if (!linked) { el.className = "sync loc"; el.textContent = online() ? "Saved on this device" : "Offline · saved on device"; return; }
  if (!online() || outbox.length) { el.className = "sync off"; el.textContent = (online() ? "Syncing " : "Offline · ") + outbox.length + " to send"; return; }
  el.className = "sync ok"; el.textContent = dbReady ? "Synced" : "Connecting…";
};
async function pushOne({t, id, del}) {
  if (db) { const ref = db.collection(t).doc(id); if (del) await ref.delete(); else if (S[t][id]) await ref.set(JSON.parse(JSON.stringify(S[t][id]))); return; }
  const o = S[t][id];
  const row = {company_id: acct.companyId, kind: t, id, data: del || !o ? {} : JSON.parse(JSON.stringify(o)), updated_at: del || !o ? Date.now() : (o.updatedAt || Date.now()), deleted: !!del || !o};
  const {error} = await sb.from("records").upsert(row, {onConflict: "company_id,kind,id"});
  if (error) throw error;
}
async function flush() {
  const ready = db || (sb && acct && acct.companyId);
  if (!ready || flushing || !online()) return setSync();
  flushing = true; setSync();
  while (outbox.length && online()) {
    // Remove exactly the item sent: it may have been re-queued (saved again) while uploading, which moves it to the end.
    const item = outbox[0];
    try { await pushOne(item); outbox = outbox.filter(x => x !== item); lsSet("outbox", outbox); }
    catch (e) {
      const code = e && (e.code || "");
      // Bad data (Claude db) or rejected by the server rules (Supabase): drop it so the queue keeps moving.
      if (["invalid_argument", "quota_exceeded", "42501", "23514", "22P02"].includes(code)) { outbox = outbox.filter(x => x !== item); lsSet("outbox", outbox); toast("Could not sync one item: " + (e.message || code)); }
      else { if (code === "revoked" || code === "not_granted") { db = null; break; } await new Promise(r => setTimeout(r, 4000)); if (sb) break; }
    }
  }
  flushing = false; setSync(); flushMedia();
  if (sb && outbox.length && online()) setTimeout(flush, 15000);
}
function save(t, o, note) {
  o.updatedAt = Date.now(); o.updatedBy = me.name || "Unnamed";
  if (note) { o.log = (o.log || []).concat([{at: nowStamp(), by: o.updatedBy, note}]).slice(-40); }
  S[t][o.id] = o; idbPut(t + "/" + o.id, o);
  outbox = outbox.filter(x => !(x.t === t && x.id === o.id)); outbox.push({t, id: o.id}); lsSet("outbox", outbox);
  if (o.requestId && (t === "workorders" || t === "ptws") && typeof reqSync === "function") reqSync(t, o);
  flush(); render();
}
function remove(t, id) {
  delete S[t][id]; idbDel(t + "/" + id);
  outbox = outbox.filter(x => !(x.t === t && x.id === id)); outbox.push({t, id, del: true}); lsSet("outbox", outbox);
  flush(); render();
}
function mergeOne(t, id, v, deleted) {
  if (!S[t]) return false;
  if (outbox.some(x => x.t === t && x.id === id)) return false;   // local edit waiting to go up wins until sent
  const cur = S[t][id];
  if (deleted) { if (cur && (v.updatedAt || 0) >= (cur.updatedAt || 0) - 1) { delete S[t][id]; idbDel(t + "/" + id); return true; } return false; }
  if (!cur || (v.updatedAt || 0) > (cur.updatedAt || 0)) { S[t][id] = v; idbPut(t + "/" + id, v); return true; }
  return false;
}
function merge(t, snap) {
  let changed = false;
  snap.docChanges().forEach(ch => {
    const d = ch.doc, id = d.id;
    if (ch.type === "removed") { if (!outbox.some(x => x.t === t && x.id === id)) { delete S[t][id]; idbDel(t + "/" + id); changed = true; } return; }
    changed = mergeOne(t, id, JSON.parse(JSON.stringify(d.data())), false) || changed;
  });
  if (changed) render();
}
async function pull() {
  if (!sb || !acct || !acct.companyId || !online()) return;
  let changed = false, more = true, cursor = pullCursor;
  try {
    while (more) {
      // 5 s overlap so rows committed at the same instant are not missed; merging is idempotent.
      const since = new Date(new Date(cursor).getTime() - 5000).toISOString();
      const {data, error} = await sb.from("records").select("kind,id,data,updated_at,deleted,server_at")
        .eq("company_id", acct.companyId).gt("server_at", since).order("server_at").limit(500);
      if (error) throw error;
      data.forEach(r => { changed = mergeOne(r.kind, r.id, Object.assign(r.data || {}, {updatedAt: r.data && r.data.updatedAt || r.updated_at}), r.deleted) || changed; });
      if (data.length) { const last = data[data.length - 1].server_at; more = data.length === 500 && last !== cursor; cursor = last; } else more = false;
    }
    pullCursor = cursor; lsSet("pullCursor", pullCursor); if (!dbReady) changed = true; dbReady = true; lastPullOk = Date.now();
  } catch (e) { if (e && /JWT|token/i.test(e.message || "")) toast("Please sign in again to sync"); }
  if (changed) render(); setSync();
  flushReq(); loadPartners();
}
async function connect() {
  try { db = await window.claude?.use?.("db"); } catch { db = null; }
  if (db) {
    let pending = TYPES.length; const timer = setTimeout(() => { if (!dbReady) toast("Shared data can't be reached yet. Working from this device."); }, 10000);
    TYPES.forEach(t => db.collection(t).onSnapshot(snap => { merge(t, snap); if (!snap.metadata.fromCache && --pending <= 0) { dbReady = true; clearTimeout(timer); } setSync(); }, () => setSync()));
    return flush();
  }
  if (!CFG.supabaseUrl || !window.supabase) return setSync();   // device-only mode
  sb = window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseKey, {auth: {persistSession: true, autoRefreshToken: true, storageKey: "riglog-auth"}});
  sb.auth.onAuthStateChange((ev, session) => { if (ev === "SIGNED_OUT") { acct = null; lsSet("acct", null); render(); } });
  if (online()) await refreshAccount();
  render(); flush(); pull();
  setInterval(() => { if (document.visibilityState === "visible") { flush(); pull(); } }, 30000);
}
// Reads who is signed in and which company they belong to. Works from the saved copy when offline.
let dbBehind = 0;
async function refreshAccount() {
  if (!sb) return;
  const {data: {session}} = await sb.auth.getSession();
  if (!session) { if (acct) { acct = null; lsSet("acct", null); } return; }
  // Newest columns first. If the database hasn't had the newer migrations yet, fall back step by step
  // so people can still sign in (the Owner sees a "database update needed" note in More).
  const SELECTS = ["company_id,name,role,team,team_lead,approved,companies(name,join_code,brand_color,logo,brand_asked,join_policy,email_domain,extra_domains)",
    "company_id,name,role,team,team_lead,companies(name,join_code,brand_color,logo,brand_asked)",
    "company_id,name,role,team,team_lead,companies(name,join_code)",
    "company_id,name,role,companies(name,join_code)"];
  let mem = null, error = null, level = 0;
  for (; level < SELECTS.length; level++) {
    ({data: mem, error} = await sb.from("members").select(SELECTS[level]).eq("user_id", session.user.id).limit(1));
    if (!error || !/column|does not exist|could not find|schema cache|relationship/i.test(error.message || "")) break;
  }
  if (error) { console.warn("RigLog: could not load account", error); return "failed"; }   // probably offline; keep the saved copy
  dbBehind = level;
  let m = mem[0], waiting = null;
  // Joined with a personal email and not approved yet: can sign in, but sees nothing of the company.
  if (m && m.approved === false) { waiting = {company: lsGet("joinName", "") || "the company", companyId: m.company_id}; m = null; }
  if (m && !m.companies) m.companies = {name: acct && acct.companyName || "", join_code: acct && acct.joinCode || ""};
  if (!m && acct && acct.companyId) wipeLocal();
  const next = {userId: session.user.id, email: session.user.email, companyId: m ? m.company_id : null, companyName: m ? m.companies.name : "", joinCode: m ? m.companies.join_code : "", role: m ? m.role : "", name: m ? m.name : "", team: m ? m.team || "" : "", teamLead: !!(m && m.team_lead), pending: null,
    brandColor: m ? m.companies.brand_color || "" : "", logo: m ? m.companies.logo || "" : "", brandAsked: !!(m && m.companies.brand_asked),
    waiting,
    joinPolicy: m ? m.companies.join_policy || "approve_personal" : "", emailDomain: m ? m.companies.email_domain || "" : "", extraDomains: m ? m.companies.extra_domains || [] : []};
  if (m && !m.team) { const rq = await sb.from("team_requests").select("id,team,status").eq("user_id", session.user.id).eq("company_id", m.company_id).eq("status", "pending").limit(1); if (!rq.error && rq.data[0]) next.pending = rq.data[0]; }
  if (acct && acct.team && next.team && acct.team !== next.team) { deptFilter = next.team; lsSet("deptFilter", deptFilter); }
  linkCompany(next); loadPeople();
}
// Called when the company link is known. Local data from another company is cleared;
// data made on this device before signing in is uploaded to the new company.
function linkCompany(next) {
  const prevCo = lsGet("deviceCompany", null);
  acct = next; lsSet("acct", acct);
  if (!acct.companyId) return;
  if (prevCo && prevCo !== acct.companyId) {
    TYPES.forEach(t => { Object.keys(S[t]).forEach(id => idbDel(t + "/" + id)); S[t] = {}; });
    outbox = []; lsSet("outbox", outbox); pullCursor = "1970-01-01T00:00:00Z"; lsSet("pullCursor", pullCursor);
  } else if (!prevCo) {
    TYPES.forEach(t => Object.keys(S[t]).forEach(id => { if (!outbox.some(x => x.t === t && x.id === id)) outbox.push({t, id}); }));
    lsSet("outbox", outbox);
  }
  lsSet("deviceCompany", acct.companyId);
  if (acct.name) { me = {name: acct.name, role: ["Owner", "Admin"].includes(acct.role) ? (me.role || "Rig Manager") : acct.role}; lsSet("me", me); }
  if (acct.companyName) { site = acct.companyName; lsSet("site", site); }   // the header always shows the company name set by the owner
}
function wipeLocal() {
  TYPES.forEach(t => { Object.keys(S[t]).forEach(id => idbDel(t + "/" + id)); S[t] = {}; });
  outbox = []; lsSet("outbox", outbox); pullCursor = "1970-01-01T00:00:00Z"; lsSet("pullCursor", pullCursor);
  lsSet("deviceCompany", null); deptFilter = "all"; lsSet("deptFilter", deptFilter); site = ""; lsSet("site", site);
}
const needsTeam = () => sb && acct && acct.companyId && (pickOpen || (!myTeam() && !lsGet("ownerNoTeam", false) && acct.role !== "Admin")) && (dbReady || !online());
async function teamRpc(fn, args, okMsg) {
  if (!online()) { toast("Joining a team needs signal"); return null; }
  const r = await sb.rpc(fn, Object.assign({p_company: acct.companyId}, args));
  if (r.error) { toast(r.error.message.replace(/^.*?: /, "")); return null; }
  await refreshAccount(); if (okMsg) toast(okMsg); return r;
}
function vTeamPick() {
  const D = Object.keys(window.RIGLOG_DEPTS || {}), have = depts(), owner = acct.role === "Owner", pend = acct.pending;
  if (pend && !pickOpen) { const tn = (S.departments[pend.team] || {}).name || "the team";
    return `<h2>Waiting for approval</h2><div class="card" style="max-width:520px"><p>You asked to join <b>${esc(tn)}</b>. Your team lead or the company owner will approve you, then you'll go straight to your team.</p>
    <div class="row"><button class="btn p" data-act="checkTeam">Check again</button><button class="btn" data-act="pickAgain">Choose another team</button></div><p class="small mut">If you have the team code, choose another team and enter it.</p></div>`; }
  const teamCard = d => { const on = pickTeamId === d.id;
    return `<div class="item n" style="display:block"><div class="row" style="justify-content:space-between;cursor:pointer" data-act="pickTeam" data-id="${esc(d.id)}"><div><div class="t">${esc(d.name)}</div><div class="m">${list("equipment").filter(x => x.dept === d.id).length} equipment${teamDrills(d.id) ? " · logs drilling reports" : ""}</div></div><span class="pill b">${on ? "Selected" : "Join"}</span></div>
    ${on ? `<div style="margin-top:10px"><div class="row"><input type="text" id="tmCode" placeholder="Team code from your team lead" autocapitalize="characters" style="flex:1"><button class="btn p" data-act="joinTeamCode" data-id="${esc(d.id)}">Join</button></div>
      <details style="margin-top:8px"><summary class="small">I don't have the code</summary><div class="f" style="margin-top:6px"><label for="tmMsg">Message to the team lead (optional)</label><input type="text" id="tmMsg" placeholder="e.g. I'm the new cementing supervisor on Rig 4"></div>
      <button class="btn" data-act="reqTeam" data-id="${esc(d.id)}">Ask to join</button></details></div>` : ""}</div>`; };
  if (pickOpen && acct.teamLead) return `<h2>Change team</h2><div class="card" style="max-width:520px"><p>You lead <b>${esc((S.departments[acct.team] || {}).name || "your team")}</b>. Hand over team lead to someone in your team first, then you can change team.</p>
    <div class="row"><button class="btn p" data-act="goHandover">Hand over team lead</button><button class="btn" data-act="pickCancel">Cancel</button></div><p class="small mut">If you're the only person in the team, ask an admin to move you, or add your replacement first.</p></div>`;
  return `<h2>${pickOpen ? "Change team" : "Which team are you in?"}</h2><p class="mut">Join an existing team in ${esc(acct.companyName)} with the code from its lead, or start a new team. You'll see everything your team has logged.</p>
  ${have.length ? `<h3>Teams in your company</h3><div class="list" style="margin-bottom:16px">${have.map(teamCard).join("")}</div>` : ""}
  <div class="card" style="max-width:520px"><h3 style="margin-top:0">${have.length ? "Or start a new team" : "Start your team"}</h3><p class="small mut">You become the team lead and get a code to share with your crew.</p>
  <div class="f"><label for="ntName">Team name</label><input type="text" id="ntName" list="ntList" placeholder="e.g. Cementing, or your own name"><datalist id="ntList">${D.map(n => `<option value="${esc(n)}">`).join("")}</datalist></div>
  <label class="chk"><input type="checkbox" id="ntDrill"> This team logs drilling shift reports</label>
  <div class="row" style="margin-top:10px"><button class="btn p" data-act="newTeam">Create team</button></div>
  <p class="small mut">Suggested: ${D.map(esc).join(", ")}. Any name works.</p></div>
  <div class="row" style="margin-top:14px">${pickOpen ? `<button class="btn" data-act="pickCancel">Cancel</button>` : owner ? `<div><button class="btn" data-act="ownerNoTeam">I'm not in a team</button><p class="small mut" style="margin-top:6px">For HR or operations managers who set up the company. You manage people and teams from More, and can still view any team's work.</p></div>` : ""}</div>`;
}
// Join requests for team leads (their team) and the owner (all teams).
async function loadRequests() {
  const box = $("#reqBox"); if (!box || !sb || !online() || !(isTeamSup() || isAdmin())) return;
  let q = sb.from("team_requests").select("id,team,name,message,created_at").eq("company_id", acct.companyId).eq("status", "pending");
  if (!isAdmin()) q = q.eq("team", acct.team);
  const {data, error} = await q; if (error || !data.length) { box.innerHTML = ""; return; }
  box.innerHTML = `<div class="card" style="margin-bottom:14px"><h3 style="margin-top:0">Join requests</h3><div class="list">${data.map(r => `<div class="item a"><div><div class="t">${esc(r.name || "Someone")} → ${esc((S.departments[r.team] || {}).name || "team")}</div><div class="m">${esc(r.message || "No message")}</div></div><div class="end"><button class="btn s p" data-act="reqYes" data-id="${esc(r.id)}">Approve</button> <button class="btn s" data-act="reqNo" data-id="${esc(r.id)}">Decline</button></div></div>`).join("")}</div></div>`;
}
// ---------- two-person approval ----------
// Removing a site, a team or a person needs a second Admin or the Owner to approve.
const ACTIONS = {remove_site: "Remove site", remove_team: "Remove team", remove_member: "Remove person"};
// details.mode: "move" (to details.dest), "keep" (no site) or "archive" (remove the equipment too, kept with history).
function removeSite(id, details, by) {
  const d = details || {}, dest = d.mode === "move" && S.sites[d.dest] ? d.dest : "";
  listAll("equipment").filter(e => e.site === id && !e.archived).forEach(e => {
    if (d.mode === "archive") Object.assign(e, {site: "", archived: true, archivedAt: nowStamp(), archivedBy: (by || "") + " (site removed)"});
    else e.site = dest;
    save("equipment", e, d.mode === "archive" ? "Removed with its site" : dest ? "Moved to " + siteName(dest) : "Site removed");
  });
  if (S.sites[id]) remove("sites", id); if (siteFilter === id) { siteFilter = "all"; lsSet("siteFilter", siteFilter); }
}
function removeDept(id) {
  listAll("equipment").filter(x => x.dept === id).forEach(x => { x.dept = ""; save("equipment", x, "Team removed"); });
  listAll("sites").filter(x => x.team === id).forEach(x => { x.team = ""; save("sites", x, "Team removed"); });
  if (S.departments[id]) remove("departments", id); if (deptFilter === id) { deptFilter = "all"; lsSet("deptFilter", deptFilter); }
}
async function askApproval(action, target, name, doIt, details) {
  if (!online()) return toast("This needs signal so a second person can approve it");
  const r = await sb.rpc("request_action", {p_company: acct.companyId, p_action: action, p_target: target, p_target_name: name, p_details: details || {}});
  if (r.error) { const m = r.error.message; return toast(m.includes("already") ? "Already waiting for approval" : m.includes("team lead") ? "This person leads a team. Make someone else lead first." : m.replace(/^.*?: /, "")); }
  if (r.data === "done") { doIt(); toast(ACTIONS[action] + ": done (no one else to approve)"); }
  else toast(`${ACTIONS[action]} sent for approval. An admin or the owner must approve it.`);
  render();
}
async function loadApprovals() {
  const box = $("#apprBox"); if (!box || !sb || !online()) return;
  const {data, error} = await sb.from("approvals").select("id,action,target,target_name,details,requested_by,requested_name,status,decided_name,created_at").eq("company_id", acct.companyId).in("status", ["pending", "approved"]).order("created_at");
  if (error) return;
  // Finish site/team removals that were approved but not yet carried out on a device.
  for (const a of data.filter(a => a.status === "approved" && isAdmin())) {
    if (a.action === "remove_site") removeSite(a.target, a.details, a.requested_name); if (a.action === "remove_team") removeDept(a.target);
    await sb.rpc("finish_action", {p_id: a.id});
  }
  const pend = data.filter(a => a.status === "pending"), forMe = pend.filter(a => isAdmin() && a.requested_by !== acct.userId), mine = pend.filter(a => a.requested_by === acct.userId);
  box.innerHTML = (forMe.length ? `<div class="card" style="margin-bottom:14px"><h3 style="margin-top:0">Needs your approval</h3><div class="list">${forMe.map(a => `<div class="item a"><div><div class="t">${esc(ACTIONS[a.action])}: ${esc(a.target_name)}</div><div class="m">Asked by ${esc(a.requested_name || "someone")}</div></div><div class="end"><button class="btn s p" data-act="apYes" data-id="${esc(a.id)}">Approve</button> <button class="btn s" data-act="apNo" data-id="${esc(a.id)}">Decline</button></div></div>`).join("")}</div></div>` : "")
    + (mine.length ? `<div class="card" style="margin-bottom:14px"><h3 style="margin-top:0">Waiting for approval</h3><div class="list">${mine.map(a => `<div class="item n"><div><div class="t">${esc(ACTIONS[a.action])}: ${esc(a.target_name)}</div><div class="m">Asked by you · an admin or the owner must approve</div></div></div>`).join("")}</div></div>` : "");
}
async function loadTeamCode() {
  const el = $("#myCode"); if (!el || !online()) return;
  const r = await sb.rpc("team_code", {p_company: acct.companyId, p_team: acct.team}); el.textContent = r.error ? "(not available)" : r.data;
}
const needsAccount = () => sb && (!acct || !acct.companyId);
const FREE_MAIL = ["gmail.com","googlemail.com","yahoo.com","yahoo.co.uk","ymail.com","rocketmail.com","outlook.com","hotmail.com","hotmail.co.uk","live.com","msn.com","icloud.com","me.com","mac.com","aol.com","proton.me","protonmail.com","gmx.com","gmx.net","mail.com","zoho.com","zohomail.com","yandex.com","yandex.ru","tutanota.com","hey.com","fastmail.com","qq.com","163.com"];
const freeEmail = e => !e || !e.includes("@") || FREE_MAIL.includes(e.split("@")[1].toLowerCase());
const authDraft = {email: "", pw: ""};
// Plain-English versions of the sign-in errors people actually hit.
const authErr = m => /invalid login/i.test(m) ? "Wrong email or password. Check them and try again." : /already registered|already exists/i.test(m) ? "That email already has an account. Tap Sign in below." :
  /not confirmed/i.test(m) ? "Your email isn't confirmed yet. Tap the link in the email we sent, then sign in." : /rate limit|too many/i.test(m) ? "Too many tries. Wait a minute and try again." :
  /valid email|invalid email|email address .* invalid/i.test(m) ? "That email doesn't look right." : m;
// Stop waiting after 25 seconds so a weak signal never looks like a dead button.
const withTimeout = pr => Promise.race([pr, new Promise((_, rj) => setTimeout(() => rj(new Error("timeout")), 25000))]);
let joinConfirmed = false, createPart = null;
async function authAction(kind) {
  const email = val("auEmail").toLowerCase(), pw = (document.getElementById("auPw") || {}).value || "", msg = $(kind === "create" ? "#auMsg2" : kind === "join" ? "#auMsg1" : "#auMsg");
  const say = (m, ok) => { if (msg) { msg.textContent = m; msg.className = "aumsg on" + (ok ? " ok" : m.endsWith("…") ? " wait" : ""); msg.scrollIntoView({block: "nearest"}); } };
  const btns = [...document.querySelectorAll("#view [data-act^=au], #view [data-act^=co]")]; const busy = b => btns.forEach(x => x.disabled = b);
  if (!sb) return say("The sign-in service didn't load. Check your signal, then close and reopen RigLog.");
  if ((kind === "signin" || kind === "signup") && !email) return say("Enter your email.");
  if ((kind === "signin" || kind === "signup") && !pw) return say("Enter your password.");
  if (!online()) return say("You need signal to sign in the first time. After that RigLog works offline.");
  busy(true); say(kind === "signin" ? "Signing in…" : kind === "signup" ? "Creating your account…" : "Working…");
  try {
    if (kind === "signin") {
      const {error} = await withTimeout(sb.auth.signInWithPassword({email, password: pw})); if (error) return say(authErr(error.message));
    } else if (kind === "signup") {
      if (pw.length < 8) return say("Use a password of at least 8 characters.");
      const {data, error} = await withTimeout(sb.auth.signUp({email, password: pw, options: {emailRedirectTo: location.origin + location.pathname}}));
      if (error) return say(authErr(error.message));
      if (data && data.user && Array.isArray(data.user.identities) && !data.user.identities.length) return say("That email already has an account. Tap Sign in below.");
      if (!data.session) return say("Check your email and tap the confirmation link, then sign in here.");
    } else if (kind === "create" || kind === "join") {
      const name = cleanName(val(kind === "create" ? "coMe2" : "coMe")); if (!name) return say("Enter your full name. It goes on your sign-offs.");
      if (nameProblem(name)) return say(nameProblem(name));
      if (kind === "create" && val("coName").length < 2) return say("Enter your company name.");
      if (kind === "join" && !val("coCode")) return say("Enter the join code.");
      say("Working…");
      // Pilot: any email can create a company (personal-email creators get no company domain).
      if (kind === "join" && !joinConfirmed) {
        const pk = await withTimeout(sb.rpc("company_by_code", {p_code: val("coCode")}));
        if (pk.error && !/function|schema cache|could not find/i.test(pk.error.message)) return say(pk.error.message.includes("join code") ? "That join code was not found." : pk.error.message);
        const info = pk.data && pk.data[0];
        if (info && !info.allowed) return say(`${info.name} only accepts @${info.domain} emails. Sign in with your work email.`);
        if (info && !info.staff) {
          lsSet("joinName", info.name);
          if (msg) { msg.className = "aumsg on info"; msg.innerHTML = `<b>${esc(info.name)} will need to approve you first.</b><br>${esc(email || acct.email)} isn't a @${esc(info.domain)} email, so an Owner or Admin must approve you. You can sign in any time; you'll see the company's work once you're approved.
            <div class="row" style="margin-top:10px"><button class="btn p" data-act="coJoinRequest">Send request</button><button class="btn" data-act="signOut">Use my work email instead</button></div>`; }
          return;
        }
      }
      const part = kind === "create" ? ((document.querySelector('input[name="coPart"]:checked') || {}).value || "all") : "", teamNm = part === "lead" ? val("coTeam").trim() : "";
      if (kind === "create" && !val("coName").trim()) return say("Enter the company name.");
      if (part === "lead" && !teamNm) return say("Type your team's name, like Drilling or Maintenance.");
      if (kind === "create") createPart = {part, team: teamNm};
      const r = kind === "create" ? await sb.rpc("create_company", {p_name: val("coName"), p_member_name: name})
                                  : await sb.rpc("join_company", {p_code: val("coCode"), p_member_name: name});
      if (r.error) return say(r.error.message.includes("join code") ? "That join code was not found." : nameErr(r.error.message) ? nameErr(r.error.message) : r.error.message.includes("use your company email") ? "The database still blocks personal emails. Run migration 016 in Supabase, then try again." : r.error.message.includes("company email only") ? r.error.message.replace(/^.*company email only: /, "").replace(/ accepts only/, " only accepts") + ". Sign in with your work email." : r.error.message.includes("company email") ? "Use your company email (like name@yourcompany.com) to create a company. Personal emails such as Gmail can still join a company with its code." : r.error.message);
    } else if (kind === "reset") {
      if (!email) return say("Enter your email first.");
      const {error} = await withTimeout(sb.auth.resetPasswordForEmail(email, {redirectTo: location.origin + location.pathname})); return say(error ? authErr(error.message) : "Password reset email sent. Check your inbox.", !error);
    }
    if (await withTimeout(refreshAccount()) === "failed" && !acct) return say("You're signed in, but RigLog couldn't load your company. Check your signal and try again.");
    authDraft.email = authDraft.pw = ""; authMode = "signin";
    if (createPart && acct && acct.companyId) { const cp = createPart; createPart = null;
      if (cp.part === "lead") { const d = {id: uid(), name: cp.team, drilling: isDrillName(cp.team)}; save("departments", d, "Created");
        const tr = await sb.rpc("create_team", {p_company: acct.companyId, p_team: d.id});
        if (tr.error) toast(tr.error.message.replace(/^.*?: /, "")); else { await refreshAccount(); deptFilter = d.id; lsSet("deptFilter", deptFilter); toast(`You lead ${d.name}. Team code: ${tr.data}`); } }
      else lsSet("ownerNoTeam", true); }
    render(); flush(); pull();
  } catch (e) { say(e && e.message === "timeout" ? "No answer from the server. Your signal may be weak. Try again." : "Could not reach the server. Check your signal and try again."); }
  finally { busy(false); }
}
async function signOut() {
  if (outbox.length && !confirm(outbox.length + " changes have not been sent yet and will stay on this device. Sign out anyway?")) return;
  try { await sb.auth.signOut(); } catch {}
  acct = null; lsSet("acct", null); authMode = "signin"; render();
}
let authMode = "signin";
function vAccount() {
  if (!acct || !acct.userId) { const up = authMode === "signup";
    return `<div class="auth"><div class="authbrand"><span class="dia"></span>RigLog</div>
    <h2>${up ? "Create your account" : "Sign in"}</h2>
    <p class="mut">Works offline. Sign in once with signal; your changes send when signal returns. Only your company sees its records.</p>
    <div class="card">
    <div class="f"><label for="auEmail">${up ? "Your work email" : "Email"}</label><input type="email" id="auEmail" autocomplete="email" inputmode="email" autocapitalize="none" autocorrect="off" spellcheck="false" value="${esc(authDraft.email)}"></div>
    <div class="f"><label for="auPw">${up ? "Choose a password (8 or more characters)" : "Password"}</label><input type="password" id="auPw" autocomplete="${up ? "new-password" : "current-password"}" value="${esc(authDraft.pw)}" style="width:100%;padding:10px 12px;border:1px solid var(--line);border-radius:8px;background:var(--card);min-height:44px">
      <label class="small" style="display:flex;gap:6px;align-items:center;margin-top:6px"><input type="checkbox" id="auShow"> Show password</label></div>
    <button class="btn p wide" data-act="${up ? "auSignup" : "auSignin"}">${up ? "Create account" : "Sign in"}</button>
    <div class="aumsg" id="auMsg" role="status" aria-live="polite"></div>
    ${up ? "" : `<button class="linkbtn" data-act="auReset">Forgot password?</button>`}</div>
    <div class="authswitch">${up ? `Already have an account? <button class="linkbtn" data-act="auMode">Sign in</button>` : `New to RigLog? <button class="btn wide" data-act="auMode">Create an account</button>`}</div>
    ${up ? `<p class="small mut">By creating an account you agree to the <a href="privacy.html" target="_blank" rel="noopener">privacy policy</a>.</p>` : ""}</div>`; }
  return `<h2>Set up your company</h2><p class="small mut">Signed in as ${esc(acct.email)} · <a href="#" data-act="signOut">Sign out</a></p>
    ${acct.waiting ? `<div class="card" style="max-width:520px"><h3 style="margin-top:0">Waiting for approval</h3><p>You've asked to join <b>${esc(acct.waiting.company)}</b>. Because you used a personal email, an Owner or Admin there needs to approve you. You'll see the company's work as soon as they do.</p>
      <div class="row"><button class="btn p" data-act="waitCheck">Check again</button><button class="btn" data-act="signOut">Sign out</button></div><p class="small" id="waitMsg"></p></div>` : `<div class="grid g2">
    <div class="card"><h3 style="margin-top:0">Join your company</h3><p class="small mut">Ask your supervisor for the 8-character join code.</p>
    <div class="joinnote">With your work email (like name@yourcompany.com) you get straight in. With a personal email such as Gmail or Yahoo, the company approves you first.</div>
    <div class="f"><label for="coCode">Join code</label><input type="text" id="coCode" autocapitalize="characters"></div>
    <div class="f"><label for="coMe">Your full name * (first and last, used for sign-offs)</label><input type="text" id="coMe" placeholder="e.g. Caleb Memeh" autocomplete="name"></div><button class="btn p" data-act="coJoin">Join</button><div class="aumsg" id="auMsg1" role="status" aria-live="polite"></div></div>
    <div class="card"><h3 style="margin-top:0">New company</h3><p class="small mut">For the first person setting up RigLog for a company. You become its owner.</p>
    <div class="f"><label for="coName">${req("Company name")}</label><input type="text" id="coName"></div>
    <div class="f"><label for="coMe2">Your full name * (first and last, used for sign-offs)</label><input type="text" id="coMe2" placeholder="e.g. Caleb Memeh" autocomplete="name"></div>
    <div class="f"><label>${req("Your part in the company")}</label>
      <label class="chk part"><input type="radio" name="coPart" value="all" checked> <span><b>I oversee everything</b> (no team). For a CEO, MD, HR or operations manager. You see every team's work.</span></label>
      <label class="chk part"><input type="radio" name="coPart" value="lead"> <span><b>I lead a team.</b> You'll get a team code to share with your crew.</span></label>
      <input type="text" id="coTeam" placeholder="Team name, e.g. Drilling, Maintenance, HSE, Cementing" style="margin:2px 0 6px 26px;width:calc(100% - 26px)" hidden>
      <label class="chk part"><input type="radio" name="coPart" value="later"> <span><b>Not sure yet.</b> Skip for now; you can create or join a team later from More.</span></label></div>
    <button class="btn p" data-act="coCreate">Create company</button>
    <div class="aumsg" id="auMsg2" role="status" aria-live="polite"></div></div></div>
    <p class="small" id="auMsg" role="status" style="margin-top:10px;color:var(--red,#b42318)"></p>`}`;
}
async function vTeamLoad() {
  const box = $("#team"); if (!box || !sb || !online()) return;
  const {data, error} = await sb.from("members").select("user_id,name,role,team,team_lead").eq("company_id", acct.companyId).order("name");
  if (error) return;
  const owner = acct.role === "Owner", adm = isAdmin();
  // Owner manages everyone; an Admin manages everyone except the Owner and other Admins.
  const canManage = m => m.user_id !== acct.userId && m.role !== "Owner" && (owner || m.role !== "Admin");
  const roleOpts = owner ? ["Admin"].concat(ROLES) : ROLES;
  box.innerHTML = data.map(m => { const other = m.user_id !== acct.userId, mg = adm && canManage(m);
    const canRm = other && m.team && !m.team_lead && !["Owner", "Admin"].includes(m.role) && (isAdmin() || (isTeamSup() && m.team === acct.team));
    return `<tr><td>${avatar(m.name)} ${esc(m.name || "(no name)")}${canRm ? ` <button class="btn s" data-act="rmTeam" data-id="${esc(m.user_id)}" data-name="${esc(m.name)}">Remove from team</button>` : ""}${other ? "" : " (you)"}</td><td>${mg ? `<select data-role="${esc(m.user_id)}">${roleOpts.map(r => `<option ${r === m.role ? "selected" : ""}>${r}</option>`).join("")}</select>` : esc(m.role)}</td>
    <td>${adm && (mg || !other) ? `<select data-mteam="${esc(m.user_id)}" aria-label="Team"><option value="">No team</option>${depts().map(d => `<option value="${esc(d.id)}" ${d.id === m.team ? "selected" : ""}>${esc(d.name)}${d.id === m.team && m.team_lead ? " (lead)" : ""}</option>`).join("")}</select>
      ${m.team && !m.team_lead ? `<button class="btn s" data-act="mkLead" data-id="${esc(m.user_id)}" data-name="${esc(m.name)}">Make lead</button>` : ""}` : esc((S.departments[m.team] || {}).name || "")}${m.team_lead && !(adm && (mg || !other)) ? " (lead)" : ""}</td>
    <td>${mg ? `<button class="btn s d" data-act="rmMember" data-id="${esc(m.user_id)}" data-name="${esc(m.name)}">Remove</button>` : ""}</td></tr>`; }).join("");
  const lt = $("#leadTo"); if (lt) { const mates = data.filter(m => m.team && m.team === acct.team && m.user_id !== acct.userId);
    lt.innerHTML = mates.length ? `<option value="">Choose a team member</option>` + mates.map(m => `<option value="${esc(m.user_id)}">${esc(m.name || "(no name)")}</option>`).join("") : `<option value="">No one else in your team yet</option>`; }
  const tr = $("#xferTo"); if (tr) tr.innerHTML = `<option value="">Choose a member</option>` + data.filter(m => m.user_id !== acct.userId).map(m => `<option value="${esc(m.user_id)}">${esc(m.name || "(no name)")} · ${esc(m.role)}</option>`).join("");
}
document.addEventListener("change", async e => {
  const mt = e.target.dataset && e.target.dataset.mteam;
  if (mt) { const r = await sb.rpc("set_member_team", {p_company: acct.companyId, p_user: mt, p_team: e.target.value, p_lead: null});
    toast(r.error ? (r.error.message.includes("hand over") ? "Hand over team lead before moving this person" : r.error.message) : "Team updated");
    if (mt === acct.userId) await refreshAccount(); return render(); }
  const u = e.target.dataset && e.target.dataset.role; if (!u) return;
  const {error} = await sb.rpc("set_member_role", {p_company: acct.companyId, p_user: u, p_role: e.target.value});
  toast(error ? "Role not changed: " + error.message : "Role updated");
});
addEventListener("online", () => { refreshAccount().then(() => { flush(); pull(); }); }); addEventListener("offline", setSync);

// ---------- domain ----------
const eqName = id => !id ? "General task (no equipment)" : S.equipment[id] ? S.equipment[id].tag + " · " + S.equipment[id].name : "Unknown equipment";
// Removed equipment is archived, not deleted: hidden from everyday lists, kept with its history for admins.
const listAll = t => Object.values(S[t]);
const list = t => t === "equipment" ? listAll(t).filter(e => !e.archived) : t === "plans" ? listAll(t).filter(p => !(S.equipment[p.equipmentId] || {}).archived) : listAll(t);
function due(p) {
  const eq = S.equipment[p.equipmentId];
  if (!p.interval) return {st: "n", label: "Set interval", left: null, sort: 9e9};
  if (eq && (eq.status === "Out of service" || eq.status === "Decommissioned")) return {st: "n", label: eq.status, left: null, sort: 8e9};
  if (p.kind === "hours") {
    if (p.lastHours == null) return {st: "r", label: "Never done", left: -1, sort: -1e6};
    const left = p.lastHours + p.interval - (eq ? eq.hours || 0 : 0), warn = Math.max(25, Math.round(p.interval * .1));
    return {st: left < 0 ? "r" : left <= warn ? "a" : "g", label: left < 0 ? Math.abs(left) + " h overdue" : left + " h left", left, sort: left * 24 / 10, next: (p.lastHours + p.interval) + " h"};
  }
  if (!p.lastDate) return {st: "r", label: "Never done", left: -1, sort: -1e6};
  const next = addDays(p.lastDate, p.interval), left = dayDiff(today(), next), warn = p.interval <= 1 ? 0 : Math.min(7, Math.ceil(p.interval * .2));
  return {st: left < 0 ? "r" : left <= warn ? "a" : "g", label: left < 0 ? Math.abs(left) + " d overdue" : left === 0 ? "Due today" : left + " d left", left, sort: left, next: fmtD(next)};
}
const pillOf = st => ({r: "r", a: "a", g: "g", n: "n"}[st]);
// ---------- prediction ----------
// Starts from a sourced typical figure when we have one, then moves toward the equipment's own
// failure history as repairs are logged. No percentages: we show a confidence level instead.
const FAMILIES = {
  rotating: {label: "Run-hours model", unit: "h", basis: "hours"},
  downhole: {label: "Downhole tool model", unit: "h", basis: "hours"},
  calendar: {label: "Calendar model", unit: "days", basis: "days"}
};
const familyOf = type => (window.RIGLOG_MODELS || {})[type] || (templateItems(type).some(i => i.freq === "Hours") ? "rotating" : "calendar");
const dayN = d => Math.round(new Date(d + "T00:00:00").getTime() / 864e5);
function failuresOf(e) {
  const wo = list("workorders").filter(w => w.equipmentId === e.id && ["Corrective", "Breakdown"].includes(w.type)).map(w => ({date: w.date, hours: w.hours, what: w.description, wo: w.no}));
  return (e.history || []).map(h => ({date: h.date, hours: h.hours, what: h.what, hid: h.id})).concat(wo).filter(f => f.date).sort((a, b) => a.date.localeCompare(b.date) || (a.hours || 0) - (b.hours || 0));
}
function predict(e) {
  const fam = familyOf(e.type), F = FAMILIES[fam], typ = (window.RIGLOG_TYPICAL || {})[e.type], ev = failuresOf(e);
  const at = x => F.basis === "hours" ? (x.hours == null || x.hours === "" ? null : +x.hours) : dayN(x.date);
  const pts = [];
  if (F.basis === "hours" && e.overhaulHours != null && e.overhaulHours !== "") pts.push(+e.overhaulHours);
  if (F.basis === "days" && e.inService) pts.push(dayN(e.inService));
  ev.forEach(x => { const v = at(x); if (v != null) pts.push(v); });
  const gaps = []; for (let i = 1; i < pts.length; i++) if (pts[i] - pts[i - 1] > 0) gaps.push(pts[i] - pts[i - 1]);
  const k = gaps.length, prior = typ ? +typ.value : null, W = 2;
  const out = {fam, model: F.label, unit: F.unit, failures: ev.length, k, typical: typ};
  if (!k && prior == null) return Object.assign(out, {conf: "none"});
  const est = prior == null ? gaps.reduce((a, b) => a + b, 0) / k : (prior * W + gaps.reduce((a, b) => a + b, 0)) / (W + k);
  const last = pts.length ? pts[pts.length - 1] : (F.basis === "hours" ? 0 : dayN(e.hoursAt || today()));
  const now = F.basis === "hours" ? (+e.hours || 0) : dayN(today());
  const next = last + est, left = next - now;
  const st = left <= 0 ? "r" : left <= est * 0.15 ? "a" : "g";
  const conf = k === 0 ? "typical" : k <= 2 ? "early" : "own";
  const nextTxt = F.basis === "hours" ? `around ${Math.round(next).toLocaleString()} h` : `around ${fmtD(new Date(next * 864e5).toISOString().slice(0, 10))}`;
  return Object.assign(out, {conf, est, next, left, st, nextTxt});
}
const CONF = {none: ["n", "No figure yet"], typical: ["b", "Industry typical"], early: ["a", "Early estimate"], own: ["g", "Based on your data"]};
const PRED_HELP = "RigLog gives a figure once you log at least one past failure or repair for this equipment, plus when it was overhauled or put in service. It gets sharper with every repair you log. Typical industry figures are only shown when we have a source for them.";
function predCard(e) {
  const p = predict(e), [cc, cl] = CONF[p.conf];
  const body = p.conf === "none"
    ? `<p class="small">No typical figure yet for ${esc(e.type)}.</p><p class="small mut">Log past failures below, or just keep using RigLog: every repair from a failed check counts.</p>`
    : `<p><b>Next likely repair: ${esc(p.nextTxt)}</b> <span class="pill ${p.st}">${p.left <= 0 ? "past the usual interval" : Math.round(p.left).toLocaleString() + " " + p.unit + " to go"}</span></p>
       <p class="small mut">Usual interval for this unit: about ${Math.round(p.est).toLocaleString()} ${p.unit}, from ${p.k} interval${p.k === 1 ? "" : "s"} between failures${p.typical ? " and the industry figure" : ""}.</p>`;
  const hist = (e.history || []).slice().sort((a, b) => a.date.localeCompare(b.date));
  return `<div class="card" style="margin:14px 0"><div class="row" style="justify-content:space-between"><h3 style="margin:0">Prediction</h3><span class="pill ${cc}">${cl}</span></div>
  <p class="small mut" style="margin:4px 0 8px">${esc(p.model)} · ${p.failures} failure${p.failures === 1 ? "" : "s"} on record</p>${body}
  <details style="margin-bottom:6px"><summary class="small">ⓘ How predictions work</summary><p class="small mut">${esc(PRED_HELP)}</p></details>
  <details id="logPast"><summary class="small"><b>Log a past failure</b></summary>
  <div class="grid g2"><div class="f"><label for="h_date">Date</label><input type="date" id="h_date" value="${today()}"></div><div class="f"><label for="h_hours">Hours at failure</label><input type="number" id="h_hours" inputmode="numeric"></div></div>
  <div class="f"><label for="h_what">What failed</label><input type="text" id="h_what" placeholder="e.g. fluid end valve washed out"></div>
  <button class="btn" data-act="addHist" data-id="${esc(e.id)}">Add to history</button>
  ${hist.length ? `<div class="list" style="margin-top:10px">${hist.map(h => `<div class="item n"><div><div class="t">${esc(h.what || "Failure")}</div><div class="m">${esc(fmtD(h.date))}${h.hours != null && h.hours !== "" ? " · " + esc(h.hours) + " h" : ""}</div></div><button class="btn s d" data-act="delHist" data-id="${esc(e.id)}" data-h="${esc(h.id)}">Remove</button></div>`).join("")}</div>` : ""}</details></div>`;
}
function templateNames() { return [...new Set(Object.keys(window.RIGLOG_TEMPLATES || {}).concat(list("templates").map(t => t.name)))].sort(); }
function templateItems(name) {
  const own = list("templates").find(t => t.name === name); if (own) return own.items;
  return (window.RIGLOG_TEMPLATES[name] || []).map(([f, iv, a, r, c]) => ({freq: f, hours: f === "Hours" ? +iv : null, activity: a, requirement: r, acceptance: c}));
}
function plansFromTemplate(eqId, name) {
  const items = templateItems(name), groups = {};
  items.forEach(it => {
    let key, kind = "days", interval = null, title;
    if (it.freq === "Daily") { key = "D"; interval = 1; title = "Daily checks"; }
    else if (it.freq === "Weekly") { key = "W"; interval = 7; title = "Weekly checks"; }
    else if (it.hours) { key = "H" + it.hours; kind = "hours"; interval = it.hours; title = it.hours.toLocaleString() + " h service"; }
    else { key = "P" + it.activity; interval = it.freq === "Annual" ? 365 : null; title = it.activity; }
    (groups[key] = groups[key] || {title, kind, interval, items: []}).items.push({activity: it.activity, requirement: it.requirement, acceptance: it.acceptance});
  });
  return Object.values(groups).map(g => ({id: uid(), equipmentId: eqId, title: g.title, kind: g.kind, interval: g.interval, lastDate: null, lastHours: null, ptwRequired: g.kind === "hours" || !["Daily checks", "Weekly checks"].includes(g.title), items: g.items}));
}
const nextNo = (t, pre) => pre + "-" + String(list(t).reduce((m, o) => Math.max(m, +(String(o.no || "").split("-")[1]) || 0), 0) + 1).padStart(4, "0");

// ---------- view shell ----------
let view = "dashboard", woMode = "board", query = "";
function go() { const h = location.hash.slice(1), prev = view; view = ["dashboard","drilling","schedule","equipment","work","permits","more"].includes(h) ? h : "dashboard"; if (prev !== view) query = ""; render(); }
addEventListener("hashchange", go);
function render() {
  $("#siteName").textContent = site || ""; applyBrand();
  document.querySelectorAll("#tabs a").forEach(a => a.classList.toggle("on", a.dataset.v === view));
  const v = $("#view"); const y = scrollY;
  const gate = needsAccount(), tgate = !gate && needsTeam(); $("#tabs").style.display = gate || tgate ? "none" : "";
  const dl = document.querySelector('#tabs a[data-v="drilling"]'); if (dl) dl.style.display = showDrilling() ? "" : "none";
  if (view === "drilling" && !showDrilling()) view = "dashboard";
  v.innerHTML = gate ? vAccount() : tgate ? vTeamPick() : ({dashboard: vDash, drilling: vDrill, schedule: vSched, equipment: vEquip, work: vWork, permits: vPermits, more: vMore})[view]();
  if (!gate && !tgate && view === "more") { vTeamLoad(); loadTeamCode(); if (openHandover) { openHandover = false; const hb = $("#handoverBox"); if (hb) setTimeout(() => hb.scrollIntoView({block: "center"}), 50); } }
  if (!gate && !tgate && (view === "more" || view === "dashboard")) { loadRequests(); loadApprovals(); loadWaiting(); }
  if (!gate && !tgate) openApproveLink();
  document.querySelectorAll("table.stack").forEach(tb => { const hs = [...tb.querySelectorAll("thead th")].map(h => h.textContent); tb.querySelectorAll("tbody tr").forEach(tr => [...tr.children].forEach((td, i) => td.setAttribute("data-l", hs[i] || ""))); });
  scrollTo(0, y); setSync(); hydrateMedia();
  if (!gate && sb && acct && acct.role === "Owner" && acct.companyId && !acct.logo && !brandShown && !linkNote && !(() => { try { return sessionStorage.getItem("riglog:approveLink"); } catch { return null; } })() && online() && !$("#sheet").classList.contains("on")) { brandShown = true; setTimeout(() => brandSheet(), 0); }
}
const planRow = p => { const d = due(p); return `<div class="item ${d.st}" data-plan="${esc(p.id)}"><div><div class="t">${esc(p.title)}</div><div class="m">${esc(eqName(p.equipmentId))}${p.ptwRequired ? " · PTW" : ""}</div></div><div class="end"><span class="pill ${pillOf(d.st)}">${esc(d.label)}</span>${d.next ? `<div class="m">next ${esc(d.next)}</div>` : ""}</div></div>`; };

// One simple table for management: every team, its people, equipment and what needs attention (Caleb, 14 Dec).
// Items behind each number on "All teams at a glance". team: a team id, "" for no team, "*" for all teams.
const OV_KINDS = {od: "Overdue tasks", oos: "Out of service", ds: "Due soon", wait: "Waiting for permit", open: "Open work", done: "Signed off in the last 7 days"};
function ovItems(team, kind) {
  const inT = dept => team === "*" || (dept || "") === team;
  const eqs = list("equipment").filter(e => !e.pending && inT(e.dept)), ids = new Set(eqs.map(e => e.id));
  if (kind === "od" || kind === "ds") return list("plans").filter(p => ids.has(p.equipmentId) && due(p).st === (kind === "od" ? "r" : "a"));
  if (kind === "oos") return eqs.filter(e => e.status === "Out of service");
  const wos = list("workorders").filter(w => inT(teamOf("workorders", w.id))), wk = ymd(new Date(Date.now() - 7 * 864e5));
  if (kind === "done") return wos.filter(w => ["Verified", "Closed"].includes(w.status) && (w.completed || w.date || "") >= wk);
  const open = wos.filter(w => !["Verified", "Closed"].includes(w.status));
  return kind === "wait" ? open.filter(w => w.status === "Waiting for permit") : open;
}
function ovSheet(team, kind) {
  const items = ovItems(team, kind), tname = team === "*" ? "All teams" : team ? (S.departments[team] || {}).name || "Team" : "No team";
  const woRow = w => `<div class="item n" data-wo="${esc(w.id)}" style="cursor:pointer"><div><div class="t">${esc(w.no)} · ${esc(w.description || "")}</div><div class="m">${esc([w.status, eqName(w.equipmentId), w.assignee, kind === "done" && w.completed ? "done " + fmtD(w.completed) : ""].filter(Boolean).join(" · "))}</div></div></div>`;
  const eqRow = e => `<div class="item r" data-eq="${esc(e.id)}" style="cursor:pointer"><div><div class="t">${esc(e.tag)} · ${esc(e.name)}</div><div class="m">${esc(e.type || "")}${e.location ? " · " + esc(e.location) : ""}</div></div></div>`;
  const body = kind === "od" || kind === "ds" ? items.map(planRow) : kind === "oos" ? items.map(eqRow) : items.map(woRow);
  open(head(OV_KINDS[kind] + " · " + tname) + (items.length ? `<p class="small mut">Tap one to open it.</p><div class="list">${body.join("")}</div>` : `<div class="empty">Nothing here now.</div>`));
}
function overviewCard() {
  if (!sb || !acct || !acct.userId || !canSeeAll()) return "";
  const teams = depts().concat([{id: "", name: "No team"}]);
  const rows = teams.map(d => {
    const c = k => ovItems(d.id, k).length;
    return {d, people: people.filter(p => (p.team || "") === d.id).length, eq: list("equipment").filter(e => (e.dept || "") === d.id && !e.pending).length,
      od: c("od"), ds: c("ds"), oos: c("oos"), open: c("open"), wait: c("wait"), done: c("done")};
  }).filter(r => r.d.id || r.eq || r.open || r.people || r.done);
  if (!rows.length) return "";
  const sum = k => rows.reduce((a, r) => a + r[k], 0);
  const flags = (r, id) => { const f = [["od", "overdue", "r"], ["oos", "out of service", "r"], ["ds", "due soon", "a"], ["wait", "waiting for permit", "a"], ["open", "open work", "n"], ["done", "done this week", "g"]].filter(x => r[x[0]]);
    return f.length ? f.map(x => `<button type="button" class="pill ${x[2]} ovp" data-ov="${esc(id + "|" + x[0])}">${r[x[0]]} ${x[1]}</button>`).join(" ") : `<span class="pill g">All clear</span>`; };
  const line = (r, name, id) => `<div class="item" ${id !== "*" ? `data-team="${esc(id)}" style="cursor:pointer"` : ""}><div><div class="t">${esc(name)}</div><div class="m">${r.people} ${r.people === 1 ? "person" : "people"} · ${r.eq} equipment</div></div><div class="end" style="text-align:right">${flags(r, id)}</div></div>`;
  const tot = {people: sum("people"), eq: sum("eq"), od: sum("od"), ds: sum("ds"), oos: sum("oos"), open: sum("open"), wait: sum("wait"), done: sum("done")};
  return `<div class="card" style="margin-bottom:14px"><h3 style="margin-top:0">All teams at a glance</h3><div class="list">${rows.map(r => line(r, r.d.name, r.d.id)).join("")}${line(tot, "All teams", "*")}</div>
    <p class="small mut" style="margin:6px 0 0">Tap a number to see those items. Tap a team name to see only that team's work below.</p></div>`;
}
document.addEventListener("click", e => {
  const ov = e.target.closest("[data-ov]"); if (ov) { e.stopPropagation(); const [t, k] = ov.dataset.ov.split("|"); return ovSheet(t, k); }
  const tr = e.target.closest("[data-team]"); if (!tr || e.target.closest("#sheet")) return; deptFilter = tr.dataset.team || "all"; lsSet("deptFilter", deptFilter); render(); scrollTo(0, 0); }, true);
const forYouCard = inbox => inbox.length ? `<div class="card" style="margin-bottom:14px"><h3 style="margin-top:0">For you</h3><div class="list">${inbox.slice(0, 8).map(x => `<div class="item b" data-inbox="${esc(x.kind + "|" + x.id + "|" + x.key)}" style="cursor:pointer"><div><div class="t">${esc(x.title)}</div><div class="m">${esc(x.sub || "")}</div></div></div>`).join("")}</div></div>` : "";
function vDash() {
  const ps = list("plans").filter(p => eqInDept(p.equipmentId)).map(p => [p, due(p)]);
  const n = s => ps.filter(x => x[1].st === s).length;
  const oos = list("equipment").filter(inDept).filter(e => e.status === "Out of service").length;
  const openWO = list("workorders").filter(w => !["Verified", "Closed"].includes(w.status)).length;
  const activePTW = list("ptws").filter(p => ["Approved", "Active"].includes(p.status)).length;
  const urgent = ps.filter(x => x[1].st === "r" || x[1].st === "a").sort((a, b) => a[1].sort - b[1].sort).slice(0, 12);
  const toSign = list("records").filter(r => r.status !== "Verified").sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6);
  if (!list("equipment").length) return `${linkBanner()}${nameNudge()}${logoNudge()}${eqNudge()}${overviewCard()}${forYouCard(myInbox())}<div id="waitBox"></div><div id="apprBox"></div><div id="reqBox"></div><h2>Welcome to RigLog</h2><div class="card"><p>Start by setting up your departments. RigLog suggests the usual equipment for each one; keep what you have, remove what you don't, and add your own. Each item gets its maintenance checklists and schedule automatically.</p><div class="row"><button class="btn p" data-act="setup">Set up departments and equipment</button><a class="btn" href="#equipment">Add equipment one by one</a><button class="btn" data-act="demo">Load sample data to try it</button></div><p class="small mut">Sample data is clearly marked and can be cleared from More.</p></div>`;
  const inbox = myInbox();
  return `${linkBanner()}${nameNudge()}${logoNudge()}${eqNudge()}${overviewCard()}${forYouCard(inbox)}<div id="waitBox"></div><div id="apprBox"></div><div id="reqBox"></div><div class="row" style="align-items:center"><h2 style="margin-right:auto">${new Date().toLocaleDateString("en-GB", {weekday: "long", day: "numeric", month: "long"})}</h2>${deptPicker()}</div>
  <div class="grid g4" style="margin-bottom:18px"><a class="stat r" href="#schedule"><b>${n("r")}</b><span>Overdue</span></a><a class="stat a" href="#schedule"><b>${n("a")}</b><span>Due soon</span></a>
  <a class="stat" href="#work"><b>${openWO}</b><span>Open work orders</span></a><a class="stat ${oos ? "r" : ""}" href="#equipment"><b>${oos}</b><span>Out of service</span></a></div>
  <div class="grid g2"><div><h3>Needs doing</h3><div class="list">${urgent.map(x => planRow(x[0])).join("") || `<div class="empty">Nothing overdue or due soon.</div>`}</div></div>
  <div><h3>Waiting for sign-off</h3><div class="list">${toSign.map(r => `<div class="item ${r.status === "Submitted" ? "a" : "n"}" data-rec="${esc(r.id)}"><div><div class="t">${esc(r.title)}</div><div class="m">${esc(eqName(r.equipmentId))} · ${esc(fmtD(r.date))}</div></div><div class="end"><span class="pill ${r.status === "Submitted" ? "a" : "b"}">${esc(r.status === "Submitted" ? "Needs supervisor" : "Needs rig manager")}</span></div></div>`).join("") || `<div class="empty">All records signed off.</div>`}</div>
  ${(() => { const pr = list("equipment").filter(inDept).map(e => [e, predict(e)]).filter(x => x[1].st === "r" || x[1].st === "a").sort((a, b) => a[1].left - b[1].left).slice(0, 6);
     return pr.length ? `<h3>Predicted to need repair soon</h3><div class="list">${pr.map(([e, p]) => `<div class="item ${p.st}" data-eq="${esc(e.id)}"><div><div class="t">${esc(e.tag)} · ${esc(e.name)}</div><div class="m">${esc(p.nextTxt)} · ${esc(CONF[p.conf][1])}</div></div></div>`).join("")}</div>` : ""; })()}
  <h3>Permits</h3><p class="mut">${activePTW} approved or active · <a href="#permits">open permits</a></p></div></div>`;
}
function vSched() {
  const f = vSched.f || "all";
  let ps = list("plans").filter(p => eqInDept(p.equipmentId)).map(p => [p, due(p)]).sort((a, b) => a[1].sort - b[1].sort);
  if (f !== "all") ps = ps.filter(x => x[1].st === f);
  if (query) ps = ps.filter(x => (x[0].title + " " + eqName(x[0].equipmentId)).toLowerCase().includes(query.toLowerCase()));
  return `<h2>Maintenance schedule</h2><div class="row" style="margin-bottom:12px"><div class="seg">${[["all","All"],["r","Overdue"],["a","Due soon"],["g","OK"],["n","Not set"]].map(([k, l]) => `<button data-sf="${k}" class="${f === k ? "on" : ""}">${l}</button>`).join("")}</div>
  ${deptPicker()}<input type="search" id="q" placeholder="Search task or equipment" value="${esc(query)}" style="max-width:300px"></div>
  <div class="list">${ps.map(x => planRow(x[0])).join("") || `<div class="empty">No tasks here.</div>`}</div>
  <p class="small mut">Due soon = within 20% of the interval (up to 7 days) or within 10% of the hours (at least 25 h). Daily checks turn amber on the day they are due.</p>`;
}
function vEquip() {
  let es = list("equipment").filter(inDept).sort((a, b) => a.tag.localeCompare(b.tag, undefined, {numeric: true}));
  if (query) es = es.filter(e => (e.tag + e.name + e.type).toLowerCase().includes(query.toLowerCase()));
  const stc = s => s === "In service" ? "g" : s === "Out of service" ? "r" : s === "Under maintenance" ? "a" : "n";
  return `<h2>Equipment</h2><div class="row" style="margin-bottom:12px"><button class="btn p" data-act="newEq">Add equipment</button><button class="btn" data-act="setup">Add suggested equipment</button>${deptPicker()}<input type="search" id="q" placeholder="Search" value="${esc(query)}" style="max-width:260px"></div>
  ${es.length ? `<div class="scroll"><table class="stack"><thead><tr><th>ID</th><th>Name</th><th>Type</th><th>Site</th><th>Department</th><th>Status</th><th class="n">Hours</th><th>Next due</th></tr></thead><tbody>
  ${es.map(e => { const ps = list("plans").filter(p => p.equipmentId === e.id).map(due).sort((a, b) => a.sort - b.sort)[0];
    return `<tr data-eq="${esc(e.id)}" style="cursor:pointer"><td><b>${esc(e.tag)}</b></td><td>${esc(e.name)}${e.demo ? ' <span class="pill n">sample</span>' : ""}</td><td>${esc(e.type)}</td><td>${esc(siteName(e.site))}</td><td>${esc(deptName(e.dept))}</td><td>${e.pending ? `<span class="pill a">Waiting for approval</span>` : `<span class="pill ${stc(e.status)}">${esc(e.status)}</span>`}</td><td class="n">${esc((e.hours || 0).toLocaleString())}</td><td>${ps ? `<span class="pill ${pillOf(ps.st)}">${esc(ps.label)}</span>` : ""}</td></tr>`; }).join("")}</tbody></table></div>` : `<div class="empty">No equipment yet.</div>`}`;
}
function vWork() {
  let ws = list("workorders").sort((a, b) => (b.no || "").localeCompare(a.no || ""));
  if (query) { const q = query.toLowerCase(); ws = ws.filter(w => q.startsWith("#") ? (w.tags || []).some(t => ("#" + t).toLowerCase() === q) : (w.no + w.description + eqName(w.equipmentId) + w.type + (w.tags || []).join(" ") + (w.assignee || "")).toLowerCase().includes(q)); }
  const DONE = ["Verified", "Closed"], past = ws.filter(w => DONE.includes(w.status)).sort((a, b) => (b.completed || b.date || "").localeCompare(a.completed || a.date || ""));
  const pc = p => p === "High" ? "r" : p === "Medium" ? "a" : "n";
  const card = w => `<div class="wo" data-wo="${esc(w.id)}"><div class="row"><b>${esc(w.no)}</b><span class="sp"></span><span class="pill ${pc(w.priority)}">${esc(w.priority)}</span></div><div>${esc(w.description)}</div><div class="m small mut">${esc(eqName(w.equipmentId))} · ${esc(w.type || "")}</div>${(w.tags || []).length ? `<div style="margin-top:4px">${tagPills(w)}</div>` : ""}</div>`;
  return `<h2>Work orders</h2><div class="row" style="margin-bottom:12px">${canAssignWork() ? `<button class="btn p" data-act="newWO">New work order</button>` : ""}<div class="seg"><button data-wm="board" class="${woMode === "board" ? "on" : ""}">Board</button><button data-wm="table" class="${woMode === "table" ? "on" : ""}">Table</button><button data-wm="past" class="${woMode === "past" ? "on" : ""}">Past jobs</button>${sb && acct && acct.companyId ? `<button data-wm="req" class="${woMode === "req" ? "on" : ""}">Requests${partnerInbox().filter(x => x.kind === "jobreq").length ? " •" : ""}</button>` : ""}</div><input type="search" id="q" placeholder="Search, or #tag" value="${esc(query)}" style="max-width:240px"></div>
  ${allTags().length ? `<div class="small" style="margin:-4px 0 10px">Tags: ${allTags().map(t => `<span class="pill n tag" data-tag="${esc(t)}">#${esc(t)}</span>`).join(" ")}${query.startsWith("#") ? ` <a class="linkbtn" data-tag="">Clear</a>` : ""}</div>` : ""}
  ${woMode === "req" ? requestsView() : woMode === "past" ? (past.length ? `<div class="scroll"><table class="stack"><thead><tr><th>No.</th><th>Finished</th><th>Equipment</th><th>Type</th><th>Description</th><th>Done by</th><th>Signed off</th><th>Result</th></tr></thead><tbody>${past.map(w => `<tr data-wo="${esc(w.id)}" style="cursor:pointer"><td><b>${esc(w.no)}</b></td><td>${esc(fmtD(w.completed || w.date))}</td><td>${esc(eqName(w.equipmentId))}</td><td>${esc(w.type)}</td><td>${esc(w.description)} ${tagPills(w)}</td><td>${esc(w.assignee || "")}</td><td>${esc(w.signoff ? w.signoff.name : "")}</td><td>${esc(w.result || "")}</td></tr>`).join("")}</tbody></table></div>` : `<div class="empty">No finished jobs yet. Jobs show here once they are signed off.</div>`)
  : woMode === "board" ? `<div class="board">${WO_STATUS.filter(s => !DONE.includes(s)).map(s => { const c = ws.filter(w => w.status === s); return `<div class="col"><h3>${esc(s)} <span class="mut">${c.length}</span></h3>${c.map(card).join("")}</div>`; }).join("")}</div>`
  : `<div class="scroll"><table class="stack"><thead><tr><th>No.</th><th>Date</th><th>Equipment</th><th>Type</th><th>Description</th><th>Priority</th><th>Status</th><th>Result</th></tr></thead><tbody>${ws.map(w => `<tr data-wo="${esc(w.id)}" style="cursor:pointer"><td><b>${esc(w.no)}</b></td><td>${esc(fmtD(w.date))}</td><td>${esc(eqName(w.equipmentId))}</td><td>${esc(w.type)}</td><td>${esc(w.description)} ${tagPills(w)}</td><td>${esc(w.priority)}</td><td>${esc(w.status)}</td><td>${esc(w.result || "")}</td></tr>`).join("")}</tbody></table></div>`}`;
}
function vPermits() {
  const pc = s => ({Requested: "n", Approved: "b", Active: "a", Suspended: "r", Closed: "g", Cancelled: "n"}[s]);
  const ps = list("ptws").sort((a, b) => (b.no || "").localeCompare(a.no || ""));
  return `<h2>Permits to work</h2><div class="row" style="margin-bottom:12px"><button class="btn p" data-act="newPTW">Raise permit</button></div>
  <div class="list">${ps.map(p => `<div class="item ${p.status === "Active" ? "a" : p.status === "Suspended" ? "r" : "n"}" data-ptw="${esc(p.id)}"><div><div class="t">${esc(p.no)} · ${esc((p.types || []).join(", ") || "Permit")}</div><div class="m">${esc(eqName(p.equipmentId))} · ${esc(p.description || "")}</div></div><div class="end"><span class="pill ${pc(p.status)}">${esc(p.status)}</span><div class="m">${esc(fmtD(p.date))}</div></div></div>`).join("") || `<div class="empty">No permits yet.</div>`}</div>`;
}
function vMore() {
  const tpl = list("templates");
  return `<h2>More</h2><div class="grid g2">
  ${sb && acct ? `<div class="card"><h3 style="margin-top:0">Company</h3><p><b>${esc(acct.companyName)}</b><br><span class="small mut">Signed in as ${esc(acct.email)} · ${esc(acct.role)}</span></p>
  <p class="small">Company code (to join ${esc(acct.companyName)}): <b class="cond" style="font-size:20px;letter-spacing:.08em">${esc(acct.joinCode)}</b><br><span class="mut">New people use this first, then their team code.</span></p>
  <div id="waitBox"></div><div id="apprBox"></div><div id="reqBox"></div>
  <div class="scroll"><table><thead><tr><th>Member</th><th>Role</th><th>Team</th><th></th></tr></thead><tbody id="team"><tr><td colspan="4" class="small mut">${online() ? "Loading…" : "Team list needs signal"}</td></tr></tbody></table></div>
  ${dbBehind && isAdmin() ? `<div class="aumsg on" style="margin-top:12px">The database needs an update before some features work. Run the newest migration files in the Supabase SQL Editor, in order.</div>` : ""}
  ${acct.role === "Owner" ? `<details style="margin-top:12px" id="joinRules"><summary class="small"><b>Who can join</b> · ${acct.joinPolicy === "company_only" ? "company email only" : "personal emails need approval"}</summary>
    <p class="small mut">${acct.emailDomain || (acct.extraDomains || []).length ? `Company emails: ${[acct.emailDomain, ...(acct.extraDomains || [])].filter(Boolean).map(d => `<b>@${esc(d)}</b>`).join(", ")}. These join straight in.` : "No company email domain yet, so everyone who joins waits for approval. Add your company's domain below (like yourcompany.com) to let staff straight in."}</p>
    <label class="small" style="display:flex;gap:8px;align-items:flex-start;margin:6px 0"><input type="radio" name="jpol" value="approve_personal" ${acct.joinPolicy !== "company_only" ? "checked" : ""}> <span><b>Personal emails need approval.</b> Gmail, Yahoo and others can ask to join; an Owner or Admin approves them.</span></label>
    <label class="small" style="display:flex;gap:8px;align-items:flex-start;margin:6px 0"><input type="radio" name="jpol" value="company_only" ${acct.joinPolicy === "company_only" ? "checked" : ""}> <span><b>Company email only.</b> Personal emails can't join. People already in stay.</span></label>
    <div class="f"><label for="xDomains">Other company email domains (optional, separate with commas)</label><input type="text" id="xDomains" placeholder="e.g. bluegroup.com" value="${esc((acct.extraDomains || []).join(", "))}" autocapitalize="none"></div>
    <button class="btn" data-act="saveJoinRules">Save</button> <span class="small" id="jrMsg"></span></details>
    <div class="row" style="margin-top:12px;align-items:center">${acct.logo ? `<img src="${esc(acct.logo)}" alt="" style="height:32px;max-width:96px;object-fit:contain;background:#fff;border-radius:6px;padding:2px">` : ""}<button class="btn" data-act="brand">${acct.logo ? "Company logo" : "Add company logo"}</button></div>
    <details style="margin-top:12px"><summary class="small"><b>Hand over ownership</b></summary><p class="small mut">For when the person who set up the company is leaving. The new owner can manage people and departments; you become a Supervisor.</p>
    <div class="row"><select id="xferTo" style="flex:1"><option value="">${online() ? "Loading…" : "Needs signal"}</option></select><button class="btn" data-act="xferOwner">Make owner</button></div></details>
    <details style="margin-top:8px"><summary class="small"><b>Delete company</b></summary><p class="small mut">Deletes the company with all its equipment, records, permits and members, for everyone. This cannot be undone. Export to Excel first if you need a copy.</p>
    <div class="row"><input type="text" id="delCoName" placeholder="Type the company name" style="flex:1"><button class="btn d" data-act="delCompany">Delete company</button></div></details>` : ""}
  <div class="row" style="margin-top:12px"><button class="btn" data-act="signOut">Sign out</button><button class="btn" data-act="leaveCo">Leave company</button><button class="btn d" data-act="delAccount">Delete my account</button></div></div>` : ""}
  ${linksCard()}
  <div class="card"><h3 style="margin-top:0;display:flex;align-items:center;gap:10px">${avatar(me.name, true)}<span>${esc(me.name || "You")}</span></h3><div class="f"><label for="meName">Your full name * (first and last, used for sign-offs)</label><input type="text" id="meName" value="${esc(me.name)}" placeholder="e.g. Caleb Memeh" autocomplete="name"></div>
  ${sb && acct ? `<div class="f"><label>My team</label><div class="row" style="align-items:center"><b>${esc((S.departments[myTeam()] || {}).name || "No team")}</b>${acct.teamLead ? ' <span class="pill b">lead</span>' : ""}<button class="btn s" data-act="changeTeam">Change team</button></div>
    ${isTeamSup() || (isAdmin() && myTeam()) ? `<p class="small">Team code for your crew: <b class="cond" id="myCode" style="font-size:18px;letter-spacing:.08em">…</b></p>` : ""}
    ${acct.teamLead ? `<details ${openHandover ? "open" : ""} id="handoverBox"><summary class="small"><b>Hand over team lead</b></summary><p class="small mut">A team always has a lead. Choose who takes over; you stay in the team as a member.</p>
      <div class="row"><select id="leadTo" style="flex:1"><option value="">${online() ? "Loading…" : "Needs signal"}</option></select><button class="btn" data-act="giveLead">Hand over</button></div></details>` : ""}</div>` : ""}
  <div class="f"><label for="meRole">Role</label><select id="meRole">${ROLES.map(r => `<option ${r === me.role ? "selected" : ""}>${r}</option>`).join("")}</select></div>
  ${sb ? "" : `<div class="f"><label for="siteIn">Site / rig name</label><input type="text" id="siteIn" value="${esc(site)}"></div>`}<button class="btn p" data-act="saveMe">Save</button></div>
  ${(!sb || isAdmin()) && listAll("equipment").some(e => e.archived) ? `<div class="card"><h3 style="margin-top:0">Removed equipment</h3><p class="small mut">Removed by team leads. Kept so you can see their history.</p><div class="list">${listAll("equipment").filter(e => e.archived).map(e => `<div class="item n" data-arch="${esc(e.id)}" style="cursor:pointer"><div><div class="t">${esc(e.tag)} · ${esc(e.name)}</div><div class="m">${esc(deptName(e.dept) || "No team")} · removed ${esc(e.archivedAt || "")} by ${esc(e.archivedBy || "")}</div></div></div>`).join("")}</div></div>` : ""}
  <div class="card"><h3 style="margin-top:0">Sites</h3><p class="small mut">Rigs, bases, yards, workshops or plants your teams work at. Optional: skip this if you work from one place.</p>
  ${allSites().length ? `<div class="list" style="margin-bottom:10px">${allSites().map(x => `<div class="item n" ${canManageSites() ? `data-site="${esc(x.id)}" style="cursor:pointer"` : ""}><div><div class="t">${esc(x.name)}</div><div class="m">${esc(x.type)} · ${x.team ? esc(deptName(x.team)) : "shared"} · ${list("equipment").filter(e => e.site === x.id).length} equipment</div></div></div>`).join("")}</div>` : ""}
  ${canManageSites() ? `<button class="btn" data-act="newSite">Add a site</button>` : `<p class="small mut">Team leads and admins can add sites.</p>`}</div>
  <div class="card"><h3 style="margin-top:0">Departments</h3><p class="small mut">${depts().length ? depts().map(d => `${esc(d.name)} (${list("equipment").filter(x => x.dept === d.id).length})`).join(" · ") : "No departments yet."}</p>
  <button class="btn" data-act="setup">Manage departments and equipment</button></div>
  <div class="card"><h3 style="margin-top:0">Export</h3><p class="small mut">Everything as one Excel workbook (equipment, schedule, work orders, permits, inspection records).</p><div class="row"><button class="btn" data-act="xlsx">Excel workbook</button><button class="btn" data-act="backup">Backup (JSON)</button><button class="btn" data-act="restore">Restore backup</button></div></div>
  <div class="card"><h3 style="margin-top:0">Checklist library</h3><p class="small mut">${templateNames().length} equipment types available. Import your own library as CSV with columns: equipment, frequency (Daily / Weekly / Hours/Periodic), interval, activity, requirement, acceptance.</p>
  <div class="row"><button class="btn" data-act="importLib">Import CSV library</button>${tpl.length ? `<span class="small mut">${tpl.length} imported</span>` : ""}</div></div>
  <div class="card"><h3 style="margin-top:0">Data</h3><p class="small mut">Records save on this device first and sync when there is signal. Pending: ${outbox.length}.</p><div class="row"><button class="btn" data-act="demo">Load sample data</button><button class="btn d" data-act="clearDemo">Remove sample data</button></div></div></div>
  <p class="small mut" style="margin-top:18px"><a href="privacy.html" target="_blank" rel="noopener">Privacy policy</a> · ${acct && acct.logo ? "Powered by RigLog · " : ""}RigLog version ${APP_VERSION} · Status codes: ${CODES.map(c => `<b>${c[0] === "NA" ? "N/A" : c[0]}</b> ${c[1]}`).join(" · ")}</p>`;
}

// ---------- sheets (forms) ----------
const open = h => { const pn = $("#panel"); pn._rec = pn._wo = pn._ptwMeta = pn._ptw = null; pn.innerHTML = h; $("#sheet").classList.add("on"); $("#panel").scrollIntoView(); initPads(); hydrateMedia(); };
const close = () => { $("#sheet").classList.remove("on"); brandDraft = null;
  render(); };
const head = (t, extra = "") => `<header><h2>${esc(t)}</h2><span class="sp"></span>${extra}<button class="btn" data-act="close" aria-label="Close">Close</button></header>`;
const sel = (id, opts, v) => `<select id="${id}">${opts.map(o => `<option ${o === v ? "selected" : ""}>${esc(o)}</option>`).join("")}</select>`;
const eqSel = (id, v, none) => `<select id="${id}"><option value="">${none || "Choose equipment"}</option>${list("equipment").sort((a, b) => a.tag.localeCompare(b.tag, undefined, {numeric: true})).map(e => `<option value="${esc(e.id)}" ${e.id === v ? "selected" : ""}>${esc(e.tag + " · " + e.name)}</option>`).join("")}</select>`;
const chks = (name, opts, on = []) => { const all = opts.concat((on || []).filter(v => !opts.includes(v)));
  return `<div class="chks">${all.map(o => `<label class="chk"><input type="checkbox" name="${name}" value="${esc(o)}" ${(on || []).includes(o) ? "checked" : ""}>${esc(o)}</label>`).join("")}<label class="chk other">Other<input type="text" data-other="${name}" placeholder="Not listed? Type it here (separate with commas)"></label></div>`; };
const getChks = name => { const out = [...document.querySelectorAll(`input[name="${name}"]:checked`)].map(i => i.value);
  const o = document.querySelector(`input[data-other="${name}"]`); if (o) o.value.split(",").map(x => x.trim()).filter(Boolean).forEach(x => { if (!out.some(y => y.toLowerCase() === x.toLowerCase())) out.push(x); });
  return out; };
const req = t => `${t} <span class="req" aria-label="required">*</span>`;
// Company-wide tags on work orders: everyone sees the same tag list.
const allTags = () => [...new Set(list("workorders").flatMap(w => w.tags || []))].sort((a, b) => a.localeCompare(b));
const tagPills = w => (w.tags || []).map(t => `<span class="pill n tag" data-tag="${esc(t)}">#${esc(t)}</span>`).join(" ");
const workTypes = () => [...new Set(WORK_TYPES.concat(list("workorders").map(w => w.type).filter(Boolean)))];
const val = id => { const e = document.getElementById(id); return e ? e.value.trim() : ""; };
const sigBox = (key, role, s) => `<div class="sigbox"><label>${esc(role)}</label>${s ? `${s.img ? `<img class="sigimg" src="${esc(s.img)}" alt="Signature">` : `<div class="small"><b>Approved in RigLog</b></div>`}<div class="small">${esc(s.name)} · ${esc(s.at)}</div>` : `<canvas class="sig" data-pad="${key}"></canvas><div class="row" style="margin-top:6px"><input type="text" id="sn_${key}" placeholder="Name" value="${esc(me.name)}" style="flex:1"><button class="btn s" data-clear="${key}">Clear</button><button class="btn s p" data-sign="${key}">Sign</button></div>`}</div>`;
const pads = {};
function initPads() {
  document.querySelectorAll("canvas[data-pad]").forEach(c => {
    const r = c.getBoundingClientRect(); c.width = r.width * 2; c.height = r.height * 2;
    const x = c.getContext("2d"); x.lineWidth = 4; x.lineCap = "round"; x.strokeStyle = "#111"; let dn = false; pads[c.dataset.pad] = {c, used: false};
    const pt = e => { const b = c.getBoundingClientRect(); return [(e.clientX - b.left) * 2, (e.clientY - b.top) * 2]; };
    c.onpointerdown = e => { dn = true; c.setPointerCapture(e.pointerId); x.beginPath(); x.moveTo(...pt(e)); };
    c.onpointermove = e => { if (!dn) return; x.lineTo(...pt(e)); x.stroke(); pads[c.dataset.pad].used = true; };
    c.onpointerup = () => dn = false;
  });
}
function takeSig(key) {
  const p = pads[key]; const name = val("sn_" + key);
  if (!p || !p.used) { toast("Sign in the box first"); return null; }
  if (!name) { toast("Type the signer's name"); return null; }
  const sm = document.createElement("canvas"); sm.width = 300; sm.height = 100; sm.getContext("2d").drawImage(p.c, 0, 0, 300, 100);
  return {name, at: nowStamp(), img: sm.toDataURL("image/png")};
}

function approveEq(e, yes) {
  if (!canApproveEq(e)) return toast("Only the team's supervisor can approve equipment");
  if (yes) { e.pending = false; e.approvedBy = me.name || ""; e.approvedAt = nowStamp(); save("equipment", e, "Approved by " + e.approvedBy);
    if (e.type) plansFromTemplate(e.id, e.type).forEach(p => { p.lastDate = today(); p.lastHours = e.hours || 0; p.baseline = true; save("plans", p); });
    toast(e.tag + " approved. Its maintenance tasks have started."); }
  else { Object.assign(e, {pending: false, archived: true, archivedAt: nowStamp(), archivedBy: me.name || "", declined: true}); save("equipment", e, "Declined by " + (me.name || "supervisor")); toast(e.tag + " declined"); }
  close();
}
const pendingEq = () => list("equipment").filter(e => e.pending && canApproveEq(e));
const eqNudge = () => { const ps = sb ? pendingEq() : []; if (!ps.length) return "";
  return `<div class="card" style="margin-bottom:14px"><h3 style="margin-top:0">Equipment to approve</h3><div class="list">${ps.map(e => `<div class="item a"><div><div class="t">${esc(e.tag + " · " + e.name)}</div><div class="m">${esc(e.type || "")} · added by ${esc(e.addedBy || "a team member")}</div>${similarNote(e)}</div><div class="end row"><button class="btn s p" data-act="eqYes" data-id="${esc(e.id)}">Approve</button><button class="btn s" data-act="eqNo" data-id="${esc(e.id)}">Decline</button></div></div>`).join("")}</div></div>`; };
function eqForm(e) {
  const isNew = !e; e = e || {id: uid(), status: "In service", criticality: "Medium", hours: 0};
  open(head(isNew ? "Add equipment" : e.tag + " · " + e.name) + `${!isNew && e.pending ? `<div class="aumsg on info">Added by ${esc(e.addedBy || "a team member")}, waiting for the team's supervisor to approve. Its maintenance tasks start once approved.${similarNote(e)}${canApproveEq(e) ? `<div class="row" style="margin-top:8px"><button class="btn p" data-act="eqYes" data-id="${esc(e.id)}">Approve</button><button class="btn" data-act="eqNo" data-id="${esc(e.id)}">Decline</button></div>` : ""}</div>` : ""}${isNew && needsEqApproval(effFilter() !== "all" ? effFilter() : myTeam()) ? `<p class="small mut">The team's supervisor will approve this before its maintenance tasks start.</p>` : ""}<div class="grid g2">
  <div class="f"><label for="e_tag">${req("Equipment ID")}</label><input type="text" id="e_tag" value="${esc(e.tag)}" placeholder="e.g. MP-01"></div>
  <div class="f"><label for="e_size">Size (if it has one, e.g. drill line 1-3/8 in)</label><input type="text" id="e_size" value="${esc(e.size)}"></div>
  <div class="f"><label for="e_name">${req("Name")}</label><input type="text" id="e_name" value="${esc(e.name)}" placeholder="e.g. Mud Pump No. 1"></div>
  <div class="f"><label for="e_type">Equipment type</label>${isNew ? sel("e_type", templateNames(), e.type) : `<input type="text" id="e_type" value="${esc(e.type)}" disabled>`}</div>
  <div class="f"><label for="e_status">Status</label>${sel("e_status", EQ_STATUS, e.status)}</div>
  <div class="f"><label for="e_hours">Current operating hours</label><input type="number" id="e_hours" value="${esc(e.hours ?? 0)}" inputmode="numeric"></div>
  <div class="f"><label for="e_crit">Criticality</label>${sel("e_crit", ["High", "Medium", "Low"], e.criticality)}</div>
  <div class="f"><label for="e_make">Manufacturer / model</label><input type="text" id="e_make" value="${esc(e.make)}"></div>
  <div class="f"><label for="e_serial">Serial no.</label><input type="text" id="e_serial" value="${esc(e.serial)}"></div>
  <div class="f"><label for="e_cert">Certification due</label><input type="date" id="e_cert" value="${esc(e.certDue)}"></div>
  <div class="f"><label for="e_site">Site</label><select id="e_site">${siteOpts(e.site || (isNew && effSite() !== "all" ? effSite() : ""))}</select></div>
  <div class="f"><label for="e_loc">Position at site (optional)</label><input type="text" id="e_loc" value="${esc(e.location)}" placeholder="e.g. pump house, sub-base"></div>
  <div class="f"><label for="e_insvc">In service since (optional)</label><input type="date" id="e_insvc" value="${esc(e.inService)}"></div>
  <div class="f"><label for="e_ohh">Hours at last overhaul (optional)</label><input type="number" id="e_ohh" value="${esc(e.overhaulHours ?? "")}" inputmode="numeric"></div>
  <div class="f"><label for="e_dept">Department</label><select id="e_dept"><option value="">None</option>${depts().map(d => `<option value="${esc(d.id)}" ${d.id === (e.dept || (isNew ? (effFilter() !== "all" ? effFilter() : myTeam()) : "")) ? "selected" : ""}>${esc(d.name)}</option>`).join("")}</select></div></div>
  <div class="row"><button class="btn p" data-act="saveEq" data-id="${esc(e.id)}" data-new="${isNew ? 1 : ""}">Save</button>${isNew ? "" : `<button class="btn" data-act="hours" data-id="${esc(e.id)}">Log hours</button>${canDelEq(e) ? `<button class="btn d" data-act="delEq" data-id="${esc(e.id)}">Remove equipment</button>` : ""}`}</div>
  ${isNew ? "" : `<h3>Photos and videos</h3>${mediaGrid("equipment", e.id)}`}
  ${isNew ? "" : predCard(e)}
  ${isNew ? "" : `<h3>Maintenance tasks</h3><div class="list">${list("plans").filter(p => p.equipmentId === e.id).sort((a, b) => due(a).sort - due(b).sort).map(planRow).join("")}</div>
  <h3>History</h3><div class="list">${list("records").filter(r => r.equipmentId === e.id).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 15).map(r => `<div class="item n" data-rec="${esc(r.id)}"><div><div class="t">${esc(r.title)}</div><div class="m">${esc(fmtD(r.date))} · ${esc(r.status)}</div></div></div>`).join("") || `<div class="empty">No records yet.</div>`}</div>
  ${commentBox("equipment", e.id)}`}`);
  sheetBack = isNew ? null : ["equipment", e.id];
}
function planSheet(p) {
  const d = due(p), eq = S.equipment[p.equipmentId] || {};
  const ptws = list("ptws").filter(x => x.equipmentId === p.equipmentId && ["Approved", "Active"].includes(x.status));
  open(head(p.title, `<span class="pill ${pillOf(d.st)}">${esc(d.label)}</span>`) + `<p class="mut">${esc(eqName(p.equipmentId))} · every ${esc(p.interval ?? "?")} ${p.kind === "hours" ? "operating hours" : "days"} · last done ${esc(p.kind === "hours" ? (p.lastHours != null ? p.lastHours + " h" : "never") : (p.lastDate ? fmtD(p.lastDate) : "never"))}</p>
  <details style="margin-bottom:12px"><summary class="small">Edit interval or last done${p.baseline ? " (starts from the day it was added)" : ""}</summary><div class="row" style="margin-top:8px">${sel("p_kind", ["days", "hours"], p.kind)}<input type="number" id="p_int" value="${esc(p.interval ?? "")}" placeholder="Interval" style="max-width:120px"><label class="small">Last done <input type="date" id="p_ld" value="${esc(p.lastDate)}" style="max-width:170px"></label>${p.kind === "hours" ? `<label class="small">at hours <input type="number" id="p_lh" value="${esc(p.lastHours)}" style="max-width:120px"></label>` : ""}<label class="chk"><input type="checkbox" id="p_ptw" ${p.ptwRequired ? "checked" : ""}>Needs PTW</label><button class="btn s" data-act="savePlan" data-id="${esc(p.id)}">Save</button></div></details>
  <div class="f"><label for="r_hours">Hour meter reading now</label><input type="number" id="r_hours" value="${esc(eq.hours ?? "")}" style="max-width:200px"></div>
  ${p.ptwRequired ? `<div class="f"><label for="r_ptw">Permit to work</label>${ptws.length ? `<select id="r_ptw">${ptws.map(x => `<option value="${esc(x.id)}">${esc(x.no + " · " + x.status)}</option>`).join("")}</select>` : `<div class="row"><span class="pill r">No approved permit for this equipment</span><button class="btn s" data-act="newPTW" data-eq="${esc(p.equipmentId)}">Raise permit</button></div>`}</div>` : ""}
  <h3>Checklist</h3>${CODE_LEGEND}${p.items.map((it, i) => `<div class="ck" data-i="${i}"><div class="a">${i + 1}. ${esc(it.activity)}</div><div class="q">${esc(it.requirement)}</div><div class="q"><b>Accept if:</b> ${esc(it.acceptance)}</div>
  <div class="codes">${CODES.map(c => `<button data-c="${c[0]}" title="${c[1]}">${c[0] === "NA" ? "N/A" : c[0]}</button>`).join("")}</div><input type="text" class="note" placeholder="Note (optional)"></div>`).join("")}
  <div class="row" style="margin:10px 0"><button class="btn s" data-act="allS">Mark the rest S</button></div>
  <div class="grid g2"><div class="f"><label for="r_find">Findings / condition</label><textarea id="r_find"></textarea></div><div class="f"><label for="r_corr">Corrective action</label><textarea id="r_corr"></textarea></div></div>
  <div class="f"><label for="r_parts">Parts / consumables used</label><input type="text" id="r_parts"></div>
  ${sigBox("tech", "Technician", null)}
  <div class="row" style="margin-top:14px"><button class="btn p" data-act="submitRec" data-id="${esc(p.id)}">Submit for supervisor sign-off</button></div>`);
}
function recSheet(r) {
  const canSup = !r.sig.sup && supervises((S.equipment[r.equipmentId] || {}).dept), canMgr = false;
  open(head(r.title, `<span class="pill ${r.status === "Verified" ? "g" : "a"}">${esc(r.status)}</span><button class="btn" data-act="pdfRec" data-id="${esc(r.id)}">PDF</button>`) + `<p class="mut">${esc(eqName(r.equipmentId))} · ${esc(fmtD(r.date))} · hours ${esc(r.hours ?? "")}${r.ptwNo ? " · " + esc(r.ptwNo) : ""}</p>
  <div class="scroll"><table class="stack"><thead><tr><th>#</th><th>Activity</th><th>Status</th><th>Note</th></tr></thead><tbody>${r.items.map((it, i) => `<tr><td>${i + 1}</td><td>${esc(it.activity)}</td><td><b>${esc(it.code === "NA" ? "N/A" : it.code)}</b></td><td>${esc(it.note || "")}</td></tr>`).join("")}</tbody></table></div>
  <p><b>Findings:</b> ${esc(r.findings || "None")}<br><b>Corrective action:</b> ${esc(r.corrective || "None")}<br><b>Parts:</b> ${esc(r.parts || "None")}</p>
  <div class="grid g3">${sigBox("tech", "Technician", r.sig.tech)}${canSup ? sigBox("sup", "Supervisor sign-off", null) : r.sig.sup ? sigBox("sup", "Supervisor sign-off", r.sig.sup) : `<div class="sigbox mut small">Waiting for the team's supervisor to sign off.</div>`}</div>`);
  $("#panel")._rec = r.id;
}
// A new work order always comes with its permit to work. Nothing starts until the safety team approves the permit.
function newWorkOrder(w, note, noPermit) {
  w.team = w.team || (S.equipment[w.equipmentId] || {}).dept || (acct && acct.team) || "";
  if (noPermit) { Object.assign(w, {status: "Open", permitNeeded: false, createdBy: w.createdBy || me.name || "", createdById: w.createdById || (acct ? acct.userId : "")}); save("workorders", w, note || "Created (no permit needed)"); return null; }
  const p = {id: uid(), no: nextNo("ptws", "PTW"), date: today(), status: "Requested", equipmentId: w.equipmentId || "", description: w.description || "",
    woId: w.id, woNo: w.no, team: w.team, validText: suggestValid(), types: [], hazards: [], precautions: [], ppe: [], isolations: [], gas: [], sig: {}, closeout: [], demo: w.demo,
    requestedBy: me.name || "", requestedById: acct ? acct.userId : ""};
  Object.assign(w, {status: "Waiting for permit", ptwId: p.id, ptwNo: p.no, createdBy: w.createdBy || me.name || "", createdById: w.createdById || (acct ? acct.userId : "")});
  save("ptws", p, "Raised with " + w.no + ", sent to the safety team");
  save("workorders", w, note || "Created");
  return p;
}
// Suggested permit time: today's day shift. People can type anything.
const suggestValid = () => `${fmtD(today())}, 07:00 to 19:00 (one shift)`;
const woPermit = w => w && w.ptwId ? S.ptws[w.ptwId] : null;
const permitOk = p => p && ["Approved", "Active", "Closed"].includes(p.status);
function permitBanner(w) {
  const p = woPermit(w); if (!p) return "";
  if (p.status === "Cancelled") return `<div class="aumsg on">Permit ${esc(p.no)} was cancelled by the safety team. This work can't start. <a class="linkbtn" role="button" tabindex="0" data-ptw="${esc(p.id)}">Open permit</a></div>`;
  if (!permitOk(p)) return `<div class="aumsg on">Not approved to begin yet. Permit ${esc(p.no)} ${permitWaitText(p)}. <a class="linkbtn" role="button" tabindex="0" data-ptw="${esc(p.id)}">Open permit</a></div>`;
  const by = p.sig && p.sig.appr ? ` by ${esc(p.sig.appr.name)}` : "";
  return `<div class="aumsg on ok">Permit ${esc(p.no)} approved${by}. Work can start. <a class="linkbtn" role="button" tabindex="0" data-ptw="${esc(p.id)}">Open permit</a></div>`;
}
function woForm(w) {
  if (!w && !canAssignWork()) { open(head("New work order") + `<p>Only a supervisor or team lead can create work orders. Ask your supervisor to assign the work.</p>`); return; }
  const isNew = !w; w = w || {id: uid(), no: nextNo("workorders", "WO"), date: today(), type: "Corrective", priority: "Medium", status: "Waiting for permit"};
  const pmt = woPermit(w), waiting = isNew || (pmt && !permitOk(pmt)), signer = isNew || canSignOffWO(w);
  const stOpts = waiting ? ["Waiting for permit"] : WO_STATUS.filter(s => s !== "Waiting for permit" && (signer || !["Verified", "Closed"].includes(s) || s === w.status));
  open(head(isNew ? "New work order" : w.no, isNew ? "" : `<button class="btn" data-act="pdfWO" data-id="${esc(w.id)}">PDF</button>`) + `${isNew ? "" : reqBanner(w) + permitBanner(w)}${w.signoff ? `<div class="aumsg on ok">Signed off by ${esc(w.signoff.name)} · ${esc(w.signoff.at)}</div>` : ""}${w.createdBy ? `<p class="small mut">Assigned by ${esc(w.createdBy)}</p>` : ""}<div class="grid g2">
  <div class="f"><label for="w_eq">Equipment (leave empty for a general task)</label>${eqSel("w_eq", w.equipmentId, "No equipment (general task)")}</div>
  <div class="f"><label for="w_type">${req("Type of work")}</label><select id="w_type">${workTypes().map(o => `<option ${o === w.type ? "selected" : ""}>${esc(o)}</option>`).join("")}<option value="__other">Other (type your own)</option></select><input type="text" id="w_typeOther" placeholder="Type of work, e.g. Welding" style="margin-top:6px" hidden></div>
  <div class="f"><label for="w_pri">Priority</label>${sel("w_pri", ["High", "Medium", "Low"], w.priority)}</div><div class="f"><label for="w_st">Status</label>${sel("w_st", stOpts, waiting ? "Waiting for permit" : w.status === "Waiting for permit" ? "Open" : w.status)}${!signer ? `<div class="small mut">Only the person who assigned this, or a supervisor, can sign it off as Verified.</div>` : ""}</div>
  <div class="f"><label for="w_res">Result code</label><select id="w_res">${[["", "Not set"]].concat(CODES.map(c => [c[0] === "NA" ? "N/A" : c[0], (c[0] === "NA" ? "N/A" : c[0]) + " · " + c[1]])).map(([v, l]) => `<option value="${esc(v)}" ${v === (w.result || "") ? "selected" : ""}>${esc(l)}</option>`).join("")}</select></div><div class="f"><label for="w_asg">Assigned to</label>${people.length ? `<select id="w_asg"><option value="">Not assigned</option>${people.filter(p => p.name).map(p => `<option value="${esc(p.user_id)}" ${p.user_id === w.assigneeId || (!w.assigneeId && p.name === w.assignee) ? "selected" : ""}>${esc(p.name)}${p.team ? " · " + esc(deptName(p.team)) : ""}</option>`).join("")}</select>` : `<input type="text" id="w_asg" value="${esc(w.assignee)}">`}</div>
  <div class="f"><label>Permit to work</label><div style="padding-top:8px">${isNew ? `<span class="small mut">Raised automatically and sent to the safety team when you save.</span>` : pmt ? `<a class="linkbtn" role="button" tabindex="0" data-ptw="${esc(pmt.id)}">${esc(pmt.no)}</a> · ${esc(pmt.status === "Requested" ? "waiting for safety" : pmt.status)}` : esc(w.ptwNo || "None")}</div></div><div class="f"><label for="w_down">Downtime hours</label><input type="number" id="w_down" value="${esc(w.downtime)}"></div></div>
  <div class="f"><label for="w_desc">${req("Description of the work")}</label><textarea id="w_desc">${esc(w.description)}</textarea></div>
  ${isNew ? `<label class="chk" style="margin:4px 0 10px"><input type="checkbox" id="w_permit" checked> Needs a permit to work (the safety team must approve before work starts). Work on equipment always needs one.</label>` : ""}
  <div class="f"><label for="w_tags">Tags (shared across the company, separate with commas)</label><input type="text" id="w_tags" list="tagList" value="${esc((w.tags || []).join(", "))}" placeholder="e.g. rig 2, shutdown, urgent spares"><datalist id="tagList">${allTags().map(t => `<option value="${esc(t)}">`).join("")}</datalist></div>
  <div class="grid g2"><div class="f"><label for="w_find">Findings</label><textarea id="w_find">${esc(w.findings)}</textarea></div><div class="f"><label for="w_corr">Corrective action</label><textarea id="w_corr">${esc(w.corrective)}</textarea></div></div>
  <div class="grid g2"><div class="f"><label for="w_parts">Parts / consumables</label><input type="text" id="w_parts" value="${esc(w.parts)}"></div><div class="f"><label for="w_lab">Labour hours</label><input type="number" id="w_lab" value="${esc(w.labour)}"></div></div>
  <div class="row"><button class="btn p" data-act="saveWO" data-id="${esc(w.id)}">Save</button>${isNew ? "" : `<button class="btn d" data-act="delWO" data-id="${esc(w.id)}">Delete</button>`}</div>
  ${isNew ? `<p class="small mut">Save the work order, then add photos, videos and comments.</p>` : `<h3>Photos and videos</h3><p class="small mut">Show what needs doing or what was found.</p>${mediaGrid("workorders", w.id)}${commentBox("workorders", w.id)}`}
  ${(w.log || []).length ? `<h3>Activity</h3><p class="small mut">${w.log.slice().reverse().map(l => esc(l.at + " · " + l.by + " · " + l.note)).join("<br>")}</p>` : ""}`);
  $("#panel")._wo = {no: w.no, date: w.date, isNew}; sheetBack = isNew ? null : ["workorders", w.id];
}
function ptwForm(p, eqId) {
  const isNew = !p; p = p || {id: uid(), no: nextNo("ptws", "PTW"), date: today(), status: "Requested", equipmentId: eqId || "", types: [], hazards: [], precautions: [], ppe: [], isolations: [], gas: [], sig: {}, closeout: []};
  const lock = !["Requested"].includes(p.status);
  const iso = (p.isolations.length ? p.isolations : [{}, {}]).map((r, i) => `<tr>${["energy", "point", "tag", "by", "verified"].map(k => `<td><input type="text" data-iso="${i}" data-k="${k}" value="${esc(r[k])}"></td>`).join("")}</tr>`).join("");
  const gas = (p.gas.length ? p.gas : [{}]).map((r, i) => `<tr>${["time", "o2", "lel", "h2s", "co", "by"].map(k => `<td><input type="text" data-gas="${i}" data-k="${k}" value="${esc(r[k])}"></td>`).join("")}</tr>`).join("");
  open(head(p.no, `<span class="pill b">${esc(p.status)}</span>${isNew ? "" : `<button class="btn" data-act="pdfPTW" data-id="${esc(p.id)}">PDF</button>`}`) + `<p class="small mut">No work may start until this permit is approved and the precautions are in place.</p>
  <h3>1. Work details</h3><div class="grid g2"><div class="f"><label for="t_eq">Equipment (optional)</label>${eqSel("t_eq", p.equipmentId, "No equipment")}</div><div class="f"><label for="t_loc">Location / area</label><input type="text" id="t_loc" value="${esc(p.location)}"></div>
  <div class="f"><label for="t_valid">${req("Valid for")}</label><input type="text" id="t_valid" value="${esc(p.validText || (p.validFrom ? (p.validFrom + " to " + (p.validTo || "")).replace(/T/g, " ") : suggestValid()))}" placeholder="${esc(suggestValid())}"><div class="small mut">Suggested: one shift. Change it to suit the job, e.g. "14 Dec, 08:00 to 12:00".</div></div>
  ${isSafety() ? `<div class="f"><label for="t_jsa">Risk management reference (optional, safety team only)</label><input type="text" id="t_jsa" value="${esc(p.jsa)}"></div>` : ""}<div class="f"><label>Linked work order</label><div style="padding-top:8px">${p.woId && S.workorders[p.woId] ? `<a class="linkbtn" role="button" tabindex="0" data-wo="${esc(p.woId)}">${esc(p.woNo)}</a>` : esc(p.woNo || "None")}</div></div></div>
  <div class="f"><label for="t_desc">${req("Description of work")}</label><textarea id="t_desc">${esc(p.description)}</textarea></div>
  <h3>2. ${req("Permit type")}</h3>${chks("types", PTW_TYPES, p.types)}<h3>3. Hazards</h3>${chks("hazards", HAZARDS, p.hazards)}<h3>4. Precautions</h3>${chks("prec", PRECAUTIONS, p.precautions)}
  <h3>5. Energy isolation (LOTO)</h3><div class="scroll"><table><thead><tr><th>Energy</th><th>Isolation point</th><th>Lock / tag no.</th><th>Isolated by</th><th>Verified by</th></tr></thead><tbody>${iso}</tbody></table></div><button class="btn s" data-act="addIso">Add row</button>
  <h3>6. Gas test</h3><div class="scroll"><table><thead><tr><th>Time</th><th>O2 %</th><th>LEL %</th><th>H2S ppm</th><th>CO ppm</th><th>Tested by</th></tr></thead><tbody>${gas}</tbody></table></div><button class="btn s" data-act="addGas">Add row</button>
  <h3>7. PPE</h3>${chks("ppe", PPE, p.ppe)}
  <div class="row" style="margin:14px 0"><button class="btn p" data-act="savePTW" data-id="${esc(p.id)}">Save permit</button></div>
  ${isNew ? `<p class="small mut">Save first, then collect signatures.</p>` : `<h3>8. Safety approval</h3>${extPermitNote(p)}${p.sig.appr ? `<div class="grid g3">${sigBox("appr", "Approved by (safety)", p.sig.appr)}</div>` : isSafety() && ownSigns(p) ? (p.status === "Requested" ? `<p class="small mut">Check the hazards, precautions and PPE above and save, then sign to approve. Work on ${esc(p.woNo || "this job")} can start once you sign.</p><div class="grid g3">${sigBox("appr", "Safety approval", null)}</div>` : "") : (p.requestId && !ownSigns(p) ? "" : `<div class="aumsg on">${p.status === "Requested" ? "Waiting for the safety team to approve. Only HSE can approve permits." : "Not approved."}</div>`)}
  <div class="row" style="margin-top:12px">${p.status === "Approved" ? `<button class="btn p" data-act="ptwSt" data-st="Active">Start work (activate)</button>` : ""}${p.status === "Active" ? `<button class="btn" data-act="ptwSt" data-st="Suspended">Suspend</button>` : ""}${p.status === "Suspended" ? `<button class="btn" data-act="ptwSt" data-st="Active">Resume</button>` : ""}${["Requested", "Approved"].includes(p.status) && isSafety() ? `<button class="btn d" data-act="ptwSt" data-st="Cancelled">Cancel permit</button>` : ""}</div>
  ${["Active", "Suspended", "Closed"].includes(p.status) ? `<h3>9. Close-out</h3>${chks("close", CLOSEOUT, p.closeout)}<div class="grid g2" style="margin-top:10px">${sigBox("cperf", "Performing authority (work complete)", p.sig.cperf)}${sigBox("ciss", "Issuing authority (permit closed)", p.sig.ciss)}</div>${p.status !== "Closed" ? `<button class="btn p" style="margin-top:12px" data-act="ptwClose">Close permit</button>` : ""}` : ""}`}
  ${isNew ? "" : commentBox("ptws", p.id)}
  ${(p.log || []).length ? `<h3>Activity</h3><p class="small mut">${p.log.slice().reverse().map(l => esc(l.at + " · " + l.by + " · " + l.note)).join("<br>")}</p>` : ""}`);
  $("#panel")._ptwMeta = {id: p.id, isNew, lock};
  $("#panel")._ptw = p;
}
function readPTW(p) {
  const rows = (attr, keys) => { const out = []; document.querySelectorAll(`input[data-${attr}]`).forEach(i => { const n = +i.dataset[attr]; (out[n] = out[n] || {})[i.dataset.k] = i.value.trim(); }); return out.filter(r => r && keys.some(k => r[k])); };
  return Object.assign(p, {equipmentId: val("t_eq"), location: val("t_loc"), validText: val("t_valid"), jsa: $("#t_jsa") ? val("t_jsa") : p.jsa, woNo: p.woNo || "", description: val("t_desc"),
    types: getChks("types"), hazards: getChks("hazards"), precautions: getChks("prec"), ppe: getChks("ppe"),
    isolations: rows("iso", ["energy", "point", "tag", "by", "verified"]), gas: rows("gas", ["time", "o2", "lel", "h2s", "co", "by"])});
}

// ---------- actions ----------
document.addEventListener("change", e => {
  if (e.target.name === "coPart") { const tb = $("#coTeam"); if (tb) { tb.hidden = e.target.value !== "lead"; if (!tb.hidden) tb.focus(); } }
  if (e.target.id === "w_type") { const o = $("#w_typeOther"); if (o) { o.hidden = e.target.value !== "__other"; if (!o.hidden) o.focus(); } }
  if (e.target.id === "w_eq") { const c = $("#w_permit"); if (c) { if (e.target.value) c.checked = true; c.disabled = !!e.target.value; } }
});
document.addEventListener("click", e => { const tg = e.target.closest("[data-tag]"); if (tg && !e.target.closest("#sheet")) { query = tg.dataset.tag ? "#" + tg.dataset.tag : ""; render(); } });
document.addEventListener("change", e => { if (e.target.id === "siteSel") { siteFilter = e.target.value; lsSet("siteFilter", siteFilter); return render(); } if (e.target.id === "deptSel") { deptFilter = e.target.value; lsSet("deptFilter", deptFilter); render(); } });
document.addEventListener("input", e => { if (e.target.id === "auEmail") authDraft.email = e.target.value; if (e.target.id === "auPw") authDraft.pw = e.target.value; });
document.addEventListener("change", e => { if (e.target.id === "auShow") { const p = $("#auPw"); if (p) p.type = e.target.checked ? "text" : "password"; } });
document.addEventListener("keydown", e => { if (e.key === "Enter" && (e.target.id === "auEmail" || e.target.id === "auPw")) { e.preventDefault(); authAction(authMode === "signup" ? "signup" : "signin"); } });
document.addEventListener("input", e => { if (e.target.id === "q") { query = e.target.value; const pos = e.target.selectionStart; render(); const q = $("#q"); if (q) { q.focus(); q.setSelectionRange(pos, pos); } } });
document.addEventListener("click", async e => {
  const t = e.target.closest("[data-mview],[data-inbox],[data-arch],[data-site],[data-haz],[data-rpt],[data-act],[data-plan],[data-eq],[data-wo],[data-ptw],[data-rec],[data-sf],[data-wm],[data-c],[data-sign],[data-clear]");
  if (!t) { if (e.target.id === "sheet") close(); return; }
  if (t.dataset.c) { const box = t.parentElement; box.querySelectorAll("button").forEach(b => b.classList.toggle("on", b === t)); return; }
  if (t.dataset.clear) { const p = pads[t.dataset.clear]; p.c.getContext("2d").clearRect(0, 0, p.c.width, p.c.height); p.used = false; return; }
  if (t.dataset.sign) return sign(t.dataset.sign);
  if (t.dataset.rpt) return rptForm(S.reports[t.dataset.rpt]);
  if (t.dataset.haz) return hazForm(S.hazards[t.dataset.haz]);
  if (t.dataset.site) return siteForm(S.sites[t.dataset.site]);
  if (t.dataset.arch) return archView(S.equipment[t.dataset.arch]);
  if (t.dataset.mview) return viewMedia(t.dataset.mview);
  if (t.dataset.inbox) { const [k, i, key] = t.dataset.inbox.split("|"); if (key) lsSet("seenMentions", mineSeen().concat([key]).slice(-500)); return reopenParent(k, i); }
  if (t.dataset.sf) { vSched.f = t.dataset.sf; return render(); }
  if (t.dataset.wm) { woMode = t.dataset.wm; return render(); }
  const a = t.dataset.act;
  if (!a) {
    if (t.dataset.plan) return planSheet(S.plans[t.dataset.plan]);
    if (t.dataset.eq) return eqForm(S.equipment[t.dataset.eq]);
    if (t.dataset.wo) return woForm(S.workorders[t.dataset.wo]);
    if (t.dataset.ptw) return ptwForm(S.ptws[t.dataset.ptw]);
    if (t.dataset.rec) return recSheet(S.records[t.dataset.rec]);
  }
  const id = t.dataset.id;
  switch (a) {
    case "close": return close();
    case "newEq": return eqForm(null);
    case "setup": return setupSheet(t.dataset.dept || "");
    case "newRpt": return rptForm(null);
    case "newHaz": return hazForm(null);
    case "addMedia": { const k = t.dataset.kind, pid = t.dataset.id, tm = t.dataset.hasteam ? t.dataset.team : undefined;
      return pickMedia(k, pid, () => { if (k === "comments") { const box = $("#cmMedia"); if (box) { box.innerHTML = mediaGrid("comments", pid, true, tm); hydrateMedia(); } } else reopenParent(k, pid); }, tm); }
    case "delMedia": { if (!t.dataset.sure) { t.dataset.sure = 1; t.textContent = "Tap again to remove"; return; }
      const m = S.media[id]; m.removed = true; save("media", m, "Removed"); blobDel(id); const bk = $("#panel")._back; toast("Removed"); return bk ? reopenParent(bk[0], bk[1]) : close(); }
    case "mBack": { const bk = $("#panel")._back; return bk ? reopenParent(bk[0], bk[1]) : close(); }
    case "postComment": return postComment(t.dataset.kind, id);
    case "newSite": return siteForm(null);
    case "saveSite": return saveSite(id);
    case "delSite": { const n = list("equipment").filter(e => e.site === id).length, box = $("#delChoice");
      if (!n) { if (!t.dataset.sure) { t.dataset.sure = 1; t.textContent = "Tap again to ask for removal"; return; }
        if (!sb) { removeSite(id); close(); return toast("Site removed"); }
        close(); return askApproval("remove_site", id, siteName(id), () => removeSite(id), {mode: "keep"}); }
      const others = visibleSites().filter(x => x.id !== id), canArch = !sb || (acct && acct.teamLead);
      box.innerHTML = `<div class="card"><h3 style="margin-top:0">${n} equipment at ${esc(siteName(id))}. What should happen to it?</h3>
        <label class="chk"><input type="radio" name="dsMode" value="move" ${others.length ? "checked" : "disabled"}> Move it to another site</label>
        <div class="f" style="margin-left:28px"><select id="dsDest" ${others.length ? "" : "disabled"}>${others.length ? others.map(x => `<option value="${esc(x.id)}">${esc(x.name)} (${esc(x.type)})</option>`).join("") : "<option>No other site yet</option>"}</select></div>
        <label class="chk"><input type="radio" name="dsMode" value="keep" ${others.length ? "" : "checked"}> Keep it with no site</label>
        ${canArch ? `<label class="chk"><input type="radio" name="dsMode" value="archive"> Remove the equipment too <span class="small mut">(kept with its history for admins)</span></label>` : ""}
        <div class="row" style="margin-top:10px"><button class="btn d" data-act="delSiteGo" data-id="${esc(id)}">${sb ? "Ask to remove site" : "Remove site"}</button></div></div>`;
      t.style.display = "none"; return; }
    case "delSiteGo": { const mode = (document.querySelector('input[name="dsMode"]:checked') || {}).value || "keep", dest = mode === "move" ? val("dsDest") : "", n = list("equipment").filter(e => e.site === id).length;
      const details = {mode, dest}, what = mode === "move" ? `move its ${n} equipment to ${siteName(dest)}` : mode === "archive" ? `remove its ${n} equipment too` : `keep its ${n} equipment with no site`;
      if (!sb) { removeSite(id, details, me.name); close(); return toast("Site removed"); }
      close(); return askApproval("remove_site", id, `${siteName(id)} (${what})`, () => removeSite(id, details, me.name), details); }
    case "saveHaz": return saveHaz(id);
    case "delHaz": if (t.dataset.sure) { remove("hazards", id); close(); return toast("Deleted"); } t.dataset.sure = 1; t.textContent = "Tap again to delete"; return;
    case "pickTeam": pickTeamId = pickTeamId === id ? "" : id; render(); { const c = $("#tmCode"); if (c) c.focus(); } return;
    case "joinTeamCode": { const code = val("tmCode"); if (!code) return toast("Enter the team code");
      const r = await teamRpc("join_team", {p_code: code}); if (!r) return;
      pickOpen = false; pickTeamId = ""; deptFilter = acct.team; lsSet("deptFilter", deptFilter); toast("You're in " + ((S.departments[acct.team] || {}).name || "the team")); return render(); }
    case "reqTeam": { const r = await teamRpc("request_team", {p_team: id, p_message: val("tmMsg")}, "Request sent to the team lead"); if (r) { pickOpen = false; pickTeamId = ""; } return render(); }
    case "checkTeam": await refreshAccount(); if (acct.team) { deptFilter = acct.team; lsSet("deptFilter", deptFilter); toast("Approved. Welcome to the team"); } else toast("Not approved yet"); return render();
    case "pickAgain": pickOpen = true; return render();
    case "pickCancel": pickOpen = false; pickTeamId = ""; return render();
    case "goHandover": pickOpen = false; openHandover = true; if (location.hash === "#more") render(); else location.hash = "#more"; return;
    case "changeTeam": pickOpen = true; pickTeamId = ""; location.hash = "#dashboard"; return render();
    case "ownerNoTeam": lsSet("ownerNoTeam", true); location.hash = "#more"; return render();
    case "reqYes": case "reqNo": { const r = await sb.rpc("decide_request", {p_request: id, p_approve: a === "reqYes"}); toast(r.error ? r.error.message : a === "reqYes" ? "Approved" : "Declined"); return loadRequests(); }
    case "newTeam": { const nm = val("ntName"); if (!nm) return toast("Type a team name");
      const ex = depts().find(x => x.name.toLowerCase() === nm.toLowerCase());
      if (ex && acct.role !== "Owner") { pickTeamId = ex.id; render(); return toast(nm + " already exists. Enter its code or ask to join."); }
      const d = ex || {id: uid(), name: nm, drilling: $("#ntDrill").checked || isDrillName(nm)};
      if (!ex) save("departments", d, "Created");
      const r = await teamRpc("create_team", {p_team: d.id}); if (!r) return;
      pickOpen = false; pickTeamId = ""; deptFilter = d.id; lsSet("deptFilter", deptFilter); render();
      toast(`You lead ${d.name}. Team code: ${r.data}`);
      if ((window.RIGLOG_DEPTS || {})[d.name] && !list("equipment").some(x => x.dept === d.id)) setupSheet(d.name); return; }
    case "saveRpt": return saveRpt(id);
    case "delRpt": if (t.dataset.sure) { remove("reports", id); close(); return toast("Deleted"); } t.dataset.sure = 1; t.textContent = "Tap again to delete"; return;
    case "addHist": { const eq = S.equipment[id]; const d = val("h_date"); if (!d) return toast("Pick the date");
      eq.history = (eq.history || []).concat([{id: uid(), date: d, hours: num(val("h_hours")), what: val("h_what")}]); save("equipment", eq, "Past failure logged"); toast("Added"); eqForm(eq); const lg = $("#logPast"); if (lg) lg.open = true; return; }
    case "delHist": { const eq = S.equipment[id]; eq.history = (eq.history || []).filter(h => h.id !== t.dataset.h); save("equipment", eq, "Past failure removed"); return eqForm(eq); }
    case "setupDepts": return setupApply();
    case "xAdd": return setupAddExtra(t);
    case "xDel": t.closest(".xitem").remove(); return;
    case "addDept": { const nm = val("newDept"); if (!nm) return toast("Type a department name"); if (depts().some(d => d.name.toLowerCase() === nm.toLowerCase())) return toast("That department exists");
      save("departments", {id: uid(), name: nm, drilling: isDrillName(nm)}, "Created"); return setupSheet(""); }
    case "delDept": { if (!t.dataset.sure) { t.dataset.sure = 1; t.textContent = "Tap again to ask for removal"; return; }
      if (!sb) { removeDept(id); return setupSheet(""); }
      close(); return askApproval("remove_team", id, deptName(id), () => removeDept(id)); }
    case "newWO": return woForm(null);
    case "newPTW": return ptwForm(null, t.dataset.eq);
    case "saveMe": { const nm = cleanName(val("meName"));
      if (sb && acct && acct.companyId) {
        if (nameProblem(nm)) return toast(nameProblem(nm));
        if (people.some(p => p.user_id !== acct.userId && cleanName(p.name).toLowerCase() === nm.toLowerCase())) return toast(`Someone in ${acct.companyName} is already called ${nm}. Add a middle name or initial so people can tell you apart.`);
        if (nm !== acct.name) {
          if (!online()) return toast("Changing your name needs signal");
          const r = await sb.from("members").update({name: nm}).eq("company_id", acct.companyId).eq("user_id", acct.userId);
          if (r.error) return toast(nameErr(r.error.message) || r.error.message);
          acct.name = nm; lsSet("acct", acct); loadPeople();
        }
      }
      me = {name: nm, role: val("meRole")}; if ($("#siteIn")) { site = val("siteIn"); lsSet("site", site); } lsSet("me", me);
      toast("Saved"); return render(); }
    case "auSignin": return authAction("signin");
    case "auMode": authDraft.email = val("auEmail"); authDraft.pw = (document.getElementById("auPw") || {}).value || ""; authMode = authMode === "signup" ? "signin" : "signup"; render(); { const m = $("#auMsg"); if (m) m.className = "aumsg"; } return;
    case "auSignup": return authAction("signup");
    case "auReset": return authAction("reset");
    case "coJoin": return authAction("join");
    case "eqYes": return approveEq(S.equipment[id], true);
    case "eqNo": if (!confirm("Decline this equipment? It won't be added.")) return; return approveEq(S.equipment[id], false);
    case "rmTeam": { if (!confirm(`Remove ${t.dataset.name} from the team? They stay in the company and can join a team again with a code.`)) return;
      const r = await sb.rpc("remove_from_team", {p_company: acct.companyId, p_user: id});
      if (r.error) return toast(/function|schema cache/i.test(r.error.message) ? "Run migration 018 in Supabase first" : r.error.message);
      toast(t.dataset.name + " removed from the team"); loadPeople(); return vTeamLoad(); }
    case "saveJoinRules": { const pol = (document.querySelector('input[name="jpol"]:checked') || {}).value || "approve_personal";
      const doms = val("xDomains").split(/[,\s]+/).map(x => x.trim()).filter(Boolean), m = $("#jrMsg");
      if (!online()) { if (m) m.textContent = "Needs signal."; return; }
      const r = await sb.rpc("set_join_rules", {p_company: acct.companyId, p_policy: pol, p_domains: doms});
      if (r.error) { if (m) { m.textContent = r.error.message; m.style.color = "var(--red)"; } return; }
      await refreshAccount(); render(); const jr = $("#joinRules"); if (jr) jr.open = true; return toast("Join rules saved"); }
    case "coJoinRequest": joinConfirmed = true; try { await authAction("join"); } finally { joinConfirmed = false; } return;
    case "waitCheck": { const m = $("#waitMsg"); if (m) m.textContent = "Checking…"; await refreshAccount(); render(); if (acct && acct.waiting) { const m2 = $("#waitMsg"); if (m2) m2.textContent = "Not approved yet. Try again later."; } return; }
    case "coCreate": return authAction("create");
    case "signOut": e.preventDefault(); return signOut();
    case "mkLead": case "giveLead": { const u = a === "mkLead" ? id : val("leadTo"); if (!u) return toast("Choose who becomes team lead");
      if (!t.dataset.sure) { t.dataset.sure = 1; t.textContent = "Tap again to confirm"; return; }
      const r = await sb.rpc("transfer_team_lead", {p_company: acct.companyId, p_new_lead: u}); if (r.error) return toast(r.error.message);
      await refreshAccount(); toast("Team lead handed over"); return render(); }
    case "apYes": case "apNo": { const r = await sb.rpc("decide_action", {p_id: id, p_approve: a === "apYes"});
      if (r.error) return toast(r.error.message.replace(/^.*?: /, ""));
      if (r.data === "approved") { await loadApprovals(); toast("Approved and done"); } else toast(r.data === "done" ? "Approved: person removed" : "Declined");
      return render(); }
    case "rmMember": { if (!t.dataset.sure) { t.dataset.sure = 1; t.textContent = "Tap again to remove"; return; }
      return askApproval("remove_member", id, t.dataset.name || "Member", () => {}); }
    case "xferOwner": { const u = val("xferTo"); if (!u) return toast("Choose who becomes owner");
      if (!t.dataset.sure) { t.dataset.sure = 1; t.textContent = "Tap again to confirm"; return; }
      const r = await sb.rpc("transfer_ownership", {p_company: acct.companyId, p_new_owner: u, p_my_new_role: "Supervisor"});
      if (r.error) return toast(r.error.message); await refreshAccount(); toast("Ownership handed over"); return render(); }
    case "delCompany": { const nm = val("delCoName"); if (!nm) return toast("Type the company name to confirm");
      if (!t.dataset.sure) { t.dataset.sure = 1; t.textContent = "Tap again: delete everything"; return; }
      const r = await sb.rpc("delete_company", {p_company: acct.companyId, p_confirm_name: nm});
      if (r.error) return toast(r.error.message.includes("match") ? "The name doesn't match" : r.error.message);
      wipeLocal(); await refreshAccount(); toast("Company deleted"); location.hash = ""; return render(); }
    case "leaveCo": { if (!t.dataset.sure) { t.dataset.sure = 1; t.textContent = "Tap again to leave"; return; }
      const r = await sb.rpc("leave_company", {p_company: acct.companyId});
      if (r.error) return toast(r.error.message.includes("team lead") ? "Hand over team lead first (More → My team)" : r.error.message.includes("transfer") ? "Hand over ownership first (owners only)" : r.error.message);
      wipeLocal(); await refreshAccount(); toast("You left the company"); return render(); }
    case "delAccount": { if (!t.dataset.sure) { t.dataset.sure = 1; t.textContent = "Tap again: delete my login"; return; }
      const r = await sb.rpc("delete_my_account");
      if (r.error) return toast(r.error.message.includes("team lead") ? "Hand over team lead first (More → My team)" : r.error.message.includes("transfer") ? "Hand over ownership first (owners only)" : r.error.message);
      wipeLocal(); try { await sb.auth.signOut(); } catch {} acct = null; lsSet("acct", null); toast("Account deleted"); return render(); }
    case "saveEq": {
      const tag = val("e_tag"), name = val("e_name"); if (!tag || !name) return toast("Equipment ID and name are needed");
      const isNew = !!t.dataset.new, cur = S.equipment[id] || {id};
      const eq = Object.assign(cur, {tag, name, size: val("e_size"), status: val("e_status"), hours: num(val("e_hours")) ?? 0, hoursAt: today(), criticality: val("e_crit"), make: val("e_make"), serial: val("e_serial"), certDue: val("e_cert"), location: val("e_loc"), site: val("e_site"), dept: val("e_dept"), inService: val("e_insvc"), overhaulHours: num(val("e_ohh"))});
      if (isNew) { eq.type = val("e_type");
        if (needsEqApproval(eq.dept)) { Object.assign(eq, {pending: true, addedBy: me.name || "", addedById: acct.userId, addedAt: nowStamp()}); save("equipment", eq, "Added, waiting for supervisor approval"); toast("Sent to the team's supervisor for approval. Its maintenance tasks start once approved."); }
        else { save("equipment", eq, "Added"); plansFromTemplate(eq.id, eq.type).forEach(p => { p.lastDate = today(); p.lastHours = eq.hours; p.baseline = true; save("plans", p); }); toast("Added with its maintenance tasks"); } }
      else save("equipment", eq, "Edited");
      return close();
    }
    case "delEq": if (t.dataset.sure) { const eq = S.equipment[id]; if (!canDelEq(eq)) return toast("Only the team lead can remove equipment");
      Object.assign(eq, {archived: true, archivedAt: nowStamp(), archivedBy: me.name || acct && acct.name || ""}); save("equipment", eq, "Removed by team lead"); close(); return toast("Removed. Admins can still see its history."); }
      t.dataset.sure = 1; t.textContent = "Tap again to delete with its tasks"; return;
    case "hours": { const v = num(val("e_hours")); if (v == null) return; const eq = S.equipment[id]; eq.hours = v; eq.hoursAt = today(); save("equipment", eq, "Hours logged: " + v); return toast("Hours logged"); }
    case "savePlan": { const p = S.plans[id]; p.kind = val("p_kind"); p.interval = num(val("p_int")); p.ptwRequired = $("#p_ptw").checked; if (val("p_ld")) p.lastDate = val("p_ld"); if ($("#p_lh")) p.lastHours = num(val("p_lh")); p.baseline = false; save("plans", p, "Schedule edited"); return planSheet(p); }
    case "allS": document.querySelectorAll(".ck .codes").forEach(c => { if (!c.querySelector(".on")) c.querySelector('[data-c="S"]').classList.add("on"); }); return;
    case "submitRec": return submitRec(S.plans[id]);
    case "saveWO": {
      const meta = $("#panel")._wo, cur = S.workorders[id] || {id, no: meta.no, date: meta.date};
      if (!val("w_desc")) return toast("Describe the work (required)");
      const wtype = val("w_type") === "__other" ? val("w_typeOther") : val("w_type"); if (!wtype) return toast("Type the kind of work (required)");
      const before = cur.status;
      Object.assign(cur, {equipmentId: val("w_eq"), type: wtype, tags: [...new Set(val("w_tags").split(",").map(x => x.trim().replace(/^#/, "")).filter(Boolean))], priority: val("w_pri"), status: val("w_st"), result: val("w_res"), assignee: people.length ? personName(val("w_asg")) : val("w_asg"), assigneeId: people.length ? val("w_asg") : "", ptwNo: cur.ptwNo || "", downtime: num(val("w_down")), description: val("w_desc"), findings: val("w_find"), corrective: val("w_corr"), parts: val("w_parts"), labour: num(val("w_lab"))});
      const pm = woPermit(cur);
      if (pm && !permitOk(pm)) cur.status = "Waiting for permit";   // nothing starts without the permit
      if (["Verified", "Closed"].includes(cur.status) && before !== cur.status) { if (!canSignOffWO(cur)) { cur.status = before; return toast("Only the person who assigned this, or a supervisor, can sign it off"); } cur.signoff = {name: me.name || acct && acct.email || "", at: nowStamp()}; }
      if (pm && cur.status === "In progress" && pm.status === "Approved") { pm.status = "Active"; save("ptws", pm, "Work started on " + cur.no); }
      if (["Completed", "Verified", "Closed"].includes(cur.status) && !cur.completed) cur.completed = today();
      if (cur.hours == null && S.equipment[cur.equipmentId]) cur.hours = S.equipment[cur.equipmentId].hours;
      if (meta.isNew) { const noPermit = !cur.equipmentId && $("#w_permit") && !$("#w_permit").checked;
        const np = newWorkOrder(cur, "Created", noPermit);
        toast(np ? `Work order saved. Permit ${np.no} sent to the safety team. Work can't start until they approve it.` : "Task saved. No permit needed, so work can start."); return close(); }
      save("workorders", cur, before !== cur.status ? "Status: " + before + " → " + cur.status : "Edited"); toast("Saved"); return close();
    }
    case "delWO": if (t.dataset.sure) { remove("workorders", id); close(); return toast("Deleted"); } t.dataset.sure = 1; t.textContent = "Tap again to delete"; return;
    case "addIso": case "addGas": { const p = readPTW($("#panel")._ptw); (a === "addIso" ? p.isolations : p.gas).push({}); return ptwForm(p); }
    case "savePTW": { const meta = $("#panel")._ptwMeta, p = readPTW($("#panel")._ptw); if (!p.description) return toast("Describe the work (required)"); if (!p.validText) return toast("Say how long the permit is valid (required)"); if (!p.types.length) return toast("Tick at least one permit type (required)");
      save("ptws", p, meta.isNew ? "Raised" : "Edited"); toast("Permit saved"); return ptwForm(S.ptws[p.id]); }
    case "ptwSt": { const p = S.ptws[$("#panel")._ptwMeta.id], st = t.dataset.st; const b = p.status; p.status = st; save("ptws", p, b + " → " + st);
      const w = p.woId && S.workorders[p.woId]; if (w && st === "Cancelled") save("workorders", w, "Permit " + p.no + " cancelled by the safety team");
      if (w && st === "Active" && w.status === "Open") { w.status = "In progress"; save("workorders", w, "Work started (permit active)"); }
      return ptwForm(p); }
    case "ptwClose": { const p = S.ptws[$("#panel")._ptwMeta.id]; p.closeout = getChks("close");
      if (p.closeout.length < CLOSEOUT.length) return toast("Tick every close-out item first");
      if (!p.sig.cperf || !p.sig.ciss) return toast("Both close-out signatures are needed");
      p.status = "Closed"; p.closedAt = nowStamp(); save("ptws", p, "Closed"); toast("Permit closed"); return ptwForm(p); }
    case "demo": loadDemo(); return toast("Sample data loaded");
    case "clearDemo": TYPES.forEach(tt => list(tt).filter(o => o.demo).forEach(o => remove(tt, o.id))); return toast("Sample data removed");
    case "xlsx": return exportXlsx();
    case "backup": return download("riglog-backup-" + today() + ".json", new Blob([JSON.stringify(S, null, 1)], {type: "application/json"}));
    case "restore": return pickFile(".json", async f => { try { const d = JSON.parse(await f.text()); let n = 0; TYPES.forEach(tt => Object.values(d[tt] || {}).forEach(o => { if (o && o.id) { save(tt, o); n++; } })); toast(n + " items restored"); } catch { toast("That file is not a RigLog backup"); } });
    case "importLib": return pickFile(".csv", async f => importLibrary(await f.text()));
    case "pdfRec": return pdfRecord(S.records[id]);
    case "pdfWO": return pdfWO(S.workorders[id]);
    case "pdfPTW": return pdfPTW(S.ptws[id]);
  }
});
function sign(key) {
  const s = takeSig(key); if (!s) return;
  const panel = $("#panel");
  if (panel._rec) {
    const r = S.records[panel._rec]; r.sig[key] = s;
    if (key === "sup" && !supervises((S.equipment[r.equipmentId] || {}).dept)) { delete r.sig.sup; return toast("Only the team's supervisor can sign this off"); }
    r.status = r.sig.sup ? "Verified" : "Submitted";
    save("records", r, (key === "sup" ? "Supervisor" : "Rig manager") + " signed: " + s.name); return recSheet(r);
  }
  if (panel._ptwMeta) {
    const p = S.ptws[panel._ptwMeta.id]; p.sig[key] = s;
    if (key === "appr") {
      if (!isSafety()) { delete p.sig.appr; return toast("Only the safety team can approve permits"); }
      if (!ownSigns(p)) { delete p.sig.appr; return toast("The requesting company's HSE approves this permit"); }
      if (!(p.types || []).length) { delete p.sig.appr; return toast("Tick at least one permit type and save before approving"); }
      if (p.requestId) { const r = reqById(p.requestId);
        save("ptws", p, "Signed by " + s.name + " (safety)"); reqCall("request_sign", {p_request: p.requestId});
        if (otherSigns(p) && !(r && r.sig_requester)) { toast(`Signed. Waiting for ${r ? r.other_name : "the requesting company"}'s HSE too.`); return ptwForm(p); } }
      p.status = "Approved";
      const w = p.woId && S.workorders[p.woId];
      if (w && w.status === "Waiting for permit") { w.status = "Open"; save("workorders", w, "Permit " + p.no + " approved by " + s.name + ". Work can start"); }
    }
    save("ptws", p, key === "appr" ? "Approved by " + s.name : "Signed by " + s.name + " (" + key + ")"); return ptwForm(p);
  }
  pads[key].signed = s; const box = pads[key].c.closest(".sigbox"); box.innerHTML = `<label>Technician</label><img class="sigimg" src="${s.img}" alt="Signature"><div class="small">${esc(s.name)} · ${esc(s.at)}</div>`;
}
function submitRec(p) {
  const eq = S.equipment[p.equipmentId];
  const items = [...document.querySelectorAll(".ck")].map(el => ({...p.items[+el.dataset.i], code: el.querySelector(".codes .on")?.dataset.c || "", note: el.querySelector(".note").value.trim()}));
  const miss = items.filter(i => !i.code).length; if (miss) return toast(miss + " item(s) still need a status code");
  const tech = pads.tech && pads.tech.signed; if (!tech) return toast("Technician must sign before submitting");
  let ptw = null; if (p.ptwRequired) { const pid = val("r_ptw"); ptw = pid && S.ptws[pid]; if (!ptw) return toast("This task needs an approved permit to work"); }
  const hours = num(val("r_hours"));
  const r = {id: uid(), planId: p.id, equipmentId: p.equipmentId, title: p.title, date: today(), hours, ptwNo: ptw ? ptw.no : "", items, findings: val("r_find"), corrective: val("r_corr"), parts: val("r_parts"), sig: {tech}, status: "Submitted", demo: p.demo};
  save("records", r, "Submitted by " + tech.name);
  p.lastDate = today(); if (hours != null) p.lastHours = hours; else if (p.kind === "hours") p.lastHours = eq ? eq.hours : null; save("plans", p, "Done");
  if (eq && hours != null && hours > (eq.hours || 0)) { eq.hours = hours; eq.hoursAt = today(); }
  const bad = items.filter(i => ["D", "CA", "OOS"].includes(i.code));
  const oos = bad.some(i => i.code === "OOS");
  if (bad.length) {
    newWorkOrder({id: uid(), no: nextNo("workorders", "WO"), date: today(), equipmentId: p.equipmentId, type: "Corrective", hours: eq ? eq.hours : null, priority: oos ? "High" : "Medium", status: "Open", result: oos ? "OOS" : bad.some(i => i.code === "CA") ? "CA" : "D",
      description: "From " + p.title + ": " + bad.map(i => i.activity + (i.note ? " (" + i.note + ")" : "")).join("; "), findings: r.findings, demo: p.demo, createdBy: "Raised from inspection"}, "Raised from inspection");
    if (oos && eq) { eq.status = "Out of service"; }
    toast(bad.length + " defect(s) found. Work order and permit raised; the safety team must approve before work starts" + (oos ? ". Equipment marked Out of service" : ""));
  } else toast("Submitted. Waiting for supervisor sign-off");
  if (eq) save("equipment", eq, oos ? "Marked out of service" : "Hours " + eq.hours);
  close();
}

// ---------- files ----------
function pickFile(accept, cb) { const i = $("#fileIn"); i.accept = accept; i.value = ""; i.onchange = () => i.files[0] && cb(i.files[0]); i.click(); }
async function download(filename, blob) {
  try { const d = await window.claude?.use?.("downloads"); if (d) { await d.save({filename, data: blob}); return toast("Saved " + filename); } } catch (e) { return toast("Download was not saved"); }
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = filename; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
function csvParse(text) {
  const rows = []; let row = [], f = "", q = false;
  for (let i = 0; i < text.length; i++) { const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"') q = true; else if (c === ",") { row.push(f); f = ""; } else if (c === "\n" || c === "\r") { if (c === "\r" && text[i + 1] === "\n") i++; row.push(f); rows.push(row); row = []; f = ""; } else f += c; }
  if (f || row.length) { row.push(f); rows.push(row); } return rows.filter(r => r.some(x => x.trim()));
}
const titleCase = s => s.toLowerCase().replace(/(^|[\s/(–-])(\S)/g, (m, a, b) => a + b.toUpperCase()).replace(/\b(Bop|Hpu|Mcc|Plc|Esd|Scr|Vfd|Hvac|No)\b/g, w => w.toUpperCase().replace("NO", "No"));
function importLibrary(text) {
  const rows = csvParse(text); if (rows.length < 2) return toast("That CSV is empty");
  const h = rows[0].map(x => x.trim().toLowerCase()), ix = k => h.indexOf(k);
  if (ix("equipment") < 0 || ix("activity") < 0) return toast("CSV needs at least equipment and activity columns");
  const by = {};
  rows.slice(1).forEach(r => { const g = k => ix(k) >= 0 ? (r[ix(k)] || "").trim() : "";
    const name = titleCase(g("equipment")), fr = g("frequency"), iv = g("interval"), hrs = +(g("interval_hours")) || (iv.match(/^([\d,]+)\s*H/i) ? +iv.match(/^([\d,]+)/)[1].replace(/,/g, "") : null);
    const freq = /daily/i.test(fr) ? "Daily" : /weekly/i.test(fr) ? "Weekly" : hrs ? "Hours" : /annual/i.test(iv) ? "Annual" : "Periodic";
    let act = g("activity"); if (/^(periodic|annual)$/i.test(act)) act = g("requirement").split(/[,;.]/)[0].split(" ").slice(0, 5).join(" ");
    (by[name] = by[name] || []).push({freq, hours: freq === "Hours" ? hrs : null, activity: titleCase(act), requirement: g("requirement").toLowerCase().replace(/^./, c => c.toUpperCase()), acceptance: g("acceptance").toLowerCase().replace(/^./, c => c.toUpperCase())}); });
  Object.entries(by).forEach(([name, items]) => { const cur = list("templates").find(t => t.name === name); save("templates", {id: cur ? cur.id : uid(), name, items}); });
  toast(Object.keys(by).length + " equipment types imported");
}
const loadLib = (src, test) => test() ? Promise.resolve() : new Promise((res, rej) => { const s = document.createElement("script"); s.src = src; s.onload = res; s.onerror = () => rej(new Error("Could not load " + src)); document.head.appendChild(s); });
const JSPDF = "https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js", AUTOT = "https://cdnjs.cloudflare.com/ajax/libs/jspdf-autotable/3.8.2/jspdf.plugin.autotable.min.js", XLSX_SRC = "https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js";
async function pdfDoc(title, sub) {
  try { await loadLib(JSPDF, () => window.jspdf); await loadLib(AUTOT, () => window.jspdf && window.jspdf.jsPDF.API.autoTable); } catch { toast("PDF tools need one-time internet to load"); return null; }
  const doc = new window.jspdf.jsPDF({unit: "pt", format: "a4"}); const W = doc.internal.pageSize.getWidth();
  doc.setFillColor(20, 24, 29); doc.rect(0, 0, W, 58, "F"); doc.setTextColor(255); doc.setFontSize(16); doc.text(title, 40, 36);
  doc.setFontSize(9); doc.text((site || "RigLog") + " · printed " + nowStamp(), W - 40, 36, {align: "right"}); doc.setTextColor(20); doc.setFontSize(10); doc.text(sub, 40, 80);
  return doc;
}
const tbl = (doc, head, body, y) => { doc.autoTable({head: [head], body, startY: y ?? (doc.lastAutoTable ? doc.lastAutoTable.finalY + 14 : 92), styles: {fontSize: 8.5, cellPadding: 4}, headStyles: {fillColor: [232, 89, 12]}, margin: {left: 40, right: 40}}); return doc.lastAutoTable.finalY; };
function sigs(doc, list2) {
  let y = (doc.lastAutoTable ? doc.lastAutoTable.finalY : 100) + 20, x = 40;
  if (y > 700) { doc.addPage(); y = 60; }
  list2.forEach(([role, s]) => { doc.setFontSize(8); doc.text(role, x, y); if (s) { try { doc.addImage(s.img, "PNG", x, y + 4, 120, 40); } catch {} doc.text(s.name + " · " + s.at, x, y + 54); } else doc.text("Not signed", x, y + 20); x += 175; });
}
async function pdfRecord(r) {
  const doc = await pdfDoc("Maintenance record · " + r.title, eqName(r.equipmentId) + "   Date: " + fmtD(r.date) + "   Hours: " + (r.hours ?? "") + (r.ptwNo ? "   PTW: " + r.ptwNo : "") + "   Status: " + r.status); if (!doc) return;
  tbl(doc, ["#", "Activity", "Requirement", "Acceptance criteria", "Status", "Note"], r.items.map((it, i) => [i + 1, it.activity, it.requirement, it.acceptance, it.code === "NA" ? "N/A" : it.code, it.note || ""]), 92);
  tbl(doc, ["Findings / condition", "Corrective action", "Parts / consumables"], [[r.findings || "None", r.corrective || "None", r.parts || "None"]]);
  sigs(doc, [["Technician", r.sig.tech], ["Supervisor", r.sig.sup], ["Rig manager verification", r.sig.mgr]]);
  download(r.title.replace(/\W+/g, "-") + "-" + r.date + ".pdf", doc.output("blob"));
}
async function pdfWO(w) {
  const doc = await pdfDoc("Work order " + w.no, eqName(w.equipmentId) + "   Raised: " + fmtD(w.date) + "   Status: " + w.status); if (!doc) return;
  tbl(doc, ["Field", "Detail"], [["Type", w.type], ["Priority", w.priority], ["Description", w.description], ["PTW no.", w.ptwNo || ""], ["Assigned to", w.assignee || ""], ["Result code", w.result || ""], ["Findings", w.findings || ""], ["Corrective action", w.corrective || ""], ["Parts / consumables", w.parts || ""], ["Labour hours", w.labour ?? ""], ["Downtime hours", w.downtime ?? ""], ["Completed", fmtD(w.completed)]], 92);
  if ((w.log || []).length) tbl(doc, ["When", "Who", "What"], w.log.map(l => [l.at, l.by, l.note]));
  download(w.no + ".pdf", doc.output("blob"));
}
async function pdfPTW(p) {
  const doc = await pdfDoc("Permit to work " + p.no, eqName(p.equipmentId) + "   Status: " + p.status + "   Valid: " + (p.validText || ((p.validFrom || "").replace("T", " ") + " to " + (p.validTo || "").replace("T", " ")))); if (!doc) return;
  tbl(doc, ["Field", "Detail"], [["Location", p.location || ""], ["Description", p.description || ""], ["JSA ref.", p.jsa || ""], ["Linked work order", p.woNo || ""], ["Permit type", (p.types || []).join(", ")], ["Hazards", (p.hazards || []).join(", ")], ["Precautions", (p.precautions || []).join(", ")], ["PPE", (p.ppe || []).join(", ")]], 92);
  if (p.isolations.length) tbl(doc, ["Energy", "Isolation point", "Lock / tag", "Isolated by", "Verified by"], p.isolations.map(r => [r.energy, r.point, r.tag, r.by, r.verified]));
  if (p.gas.length) tbl(doc, ["Time", "O2 %", "LEL %", "H2S ppm", "CO ppm", "By"], p.gas.map(r => [r.time, r.o2, r.lel, r.h2s, r.co, r.by]));
  sigs(doc, [["Approved by (safety)", p.sig.appr]]);
  if (p.status === "Closed") { doc.lastAutoTable.finalY += 70; tbl(doc, ["Close-out (" + p.closedAt + ")"], (p.closeout || []).map(c => ["✓ " + c])); sigs(doc, [["Performing (complete)", p.sig.cperf], ["Issuing (closed)", p.sig.ciss]]); }
  download(p.no + ".pdf", doc.output("blob"));
}
async function exportXlsx() {
  try { await loadLib(XLSX_SRC, () => window.XLSX); } catch { return toast("Excel export needs one-time internet to load"); }
  const X = window.XLSX, wb = X.utils.book_new(), add = (n, rows) => X.utils.book_append_sheet(wb, X.utils.json_to_sheet(rows.length ? rows : [{}]), n);
  add("Equipment", listAll("equipment").map(e => ({"Equipment ID": e.tag, Removed: e.archived ? `${e.archivedAt || ""} by ${e.archivedBy || ""}` : "", Name: e.name, Type: e.type, Status: e.status, Criticality: e.criticality, "Current hours": e.hours, "Hours updated": e.hoursAt, "Make / model": e.make, "Serial no.": e.serial, Site: siteName(e.site), Department: deptName(e.dept), Position: e.location, "Certification due": e.certDue})));
  add("Sites", allSites().map(x => ({Site: x.name, Type: x.type, Team: x.team ? deptName(x.team) : "Shared", Equipment: list("equipment").filter(e => e.site === x.id).length})));
  add("Schedule", list("plans").map(p => { const d = due(p); return {"Equipment": eqName(p.equipmentId), Task: p.title, "Interval type": p.kind, Interval: p.interval, "Last done (date)": p.lastDate, "Last done (hours)": p.lastHours, "Next due": d.next || "", Status: d.label, "PTW required": p.ptwRequired ? "Yes" : "No"}; }));
  add("Work orders", list("workorders").map(w => ({"WO no.": w.no, Date: w.date, Equipment: eqName(w.equipmentId), Type: w.type, Description: w.description, "PTW no.": w.ptwNo, Priority: w.priority, Status: w.status, Result: w.result, "Assigned to": w.assignee, Findings: w.findings, "Corrective action": w.corrective, Parts: w.parts, "Labour h": w.labour, "Downtime h": w.downtime, Completed: w.completed})));
  add("Permits", list("ptws").map(p => ({"PTW no.": p.no, Date: p.date, Types: (p.types || []).join(", "), Equipment: eqName(p.equipmentId), Location: p.location, Description: p.description, Status: p.status, "Valid from": p.validFrom, "Valid to": p.validTo, "Performing": p.sig.perf?.name, "Issued by": p.sig.iss?.name, "Approved by": p.sig.appr?.name, Closed: p.closedAt})));
  add("Inspection records", list("records").flatMap(r => r.items.map(it => ({Date: r.date, Equipment: eqName(r.equipmentId), Task: r.title, Activity: it.activity, Code: it.code === "NA" ? "N/A" : it.code, Note: it.note, Technician: r.sig.tech?.name, Supervisor: r.sig.sup?.name, "Rig manager": r.sig.mgr?.name, Status: r.status}))));
  add("Shift reports", list("reports").sort((a, b) => (a.well + a.date + String(a.startHr).padStart(2, "0")).localeCompare(b.well + b.date + String(b.startHr).padStart(2, "0"))).map(r => ({Well: r.well, Rig: r.rig, Date: r.date, "Start hr": r.startHr, Section: r.section, "Depth from ft": r.depthFrom, "Depth to ft": r.depthTo, "Drilling h": r.drillHrs, "ROP ft/h": ropOf(r) != null ? +ropOf(r).toFixed(1) : "", "WOB klb": r.wob, RPM: r.rpm, "Flow gpm": r.flow, "SPP psi": r.spp, "Torque on": r.torqueOn, "Torque off": r.torqueOff, "Pick-up klb": r.pickUp, "Slack-off klb": r.slackOff, "Rotating klb": r.rotWt, "MW in": r.mwIn, "MW out": r.mwOut, "Losses bbl/h": r.lossBph, "BG gas": r.bgGas, "Max gas": r.maxGas, Lithology: r.lith, Remarks: r.remarks, Warnings: flagsFor(r).map(x => x.what).join("; "), "Logged by": r.by})));
  add("Hazards", list("hazards").sort((a, b) => (a.well + String(a.depth).padStart(7, "0")).localeCompare(b.well + String(b.depth).padStart(7, "0"))).map(h => ({Well: h.well, Field: h.field, "Depth ft": h.depth, "To ft": h.depthTo, Type: h.type, Severity: h.severity, Formation: h.formation, Date: h.date, Notes: h.notes, "Logged by": h.by})));
  const out = X.write(wb, {bookType: "xlsx", type: "array"});
  download("riglog-" + today() + ".xlsx", new Blob([out], {type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}));
}

// ---------- shift drilling reports ----------
// Crews log each shift. RigLog compares the shift with the last three on the same well and
// raises plain-language flags when torque, drag, pressure, losses, gas or ROP move the wrong way.
// The thresholds are starting rules for the pilot, not a model; the logged data later trains one.
const RULES = {torquePct: 20, dragPct: 20, dragAbs: 10, sppPct: 10, flowPct: 5, ropDropPct: 40, lossBph: 0, lossRiseX: 2, lossRed: 20, gasX: 2, mwDiff: 0.2};
let drillWell = lsGet("drillWell", "");
const reportsOf = well => list("reports").filter(r => r.well === well).sort((a, b) => (a.date + String(a.startHr).padStart(2, "0")).localeCompare(b.date + String(b.startHr).padStart(2, "0")));
const wells = () => [...new Set(list("reports").map(r => r.well).filter(Boolean))].sort();
const avg = a => { const v = a.filter(x => x != null && x !== "" && !isNaN(x)).map(Number); return v.length ? v.reduce((p, c) => p + c, 0) / v.length : null; };
const pct = (now, base) => base ? (now - base) / base * 100 : 0;
const ropOf = r => r.drillHrs > 0 && r.depthTo > r.depthFrom ? (r.depthTo - r.depthFrom) / r.drillHrs : null;
const dragOf = r => r.pickUp != null && r.rotWt != null && r.pickUp !== "" && r.rotWt !== "" ? r.pickUp - r.rotWt : null;
function flagsFor(r) {
  const prev = reportsOf(r.well).filter(x => x.id !== r.id && (x.date + String(x.startHr).padStart(2, "0")) < (r.date + String(r.startHr).padStart(2, "0"))).slice(-3);
  const f = [], add = (lvl, what, hint) => f.push({lvl, what, hint});
  const has = v => v != null && v !== "" && !isNaN(v);
  if (prev.length) {
    const tq = avg(prev.map(x => x.torqueOn));
    if (has(r.torqueOn) && tq && pct(r.torqueOn, tq) >= RULES.torquePct) add("a", `Torque up ${Math.round(pct(r.torqueOn, tq))}% on the last ${prev.length} shift${prev.length > 1 ? "s" : ""}`, "Watch for tight hole, poor hole cleaning or a formation change.");
    const dg = avg(prev.map(dragOf)), d = dragOf(r);
    if (d != null && dg != null && (pct(d, dg) >= RULES.dragPct && d - dg >= RULES.dragAbs * 0.5 || d - dg >= RULES.dragAbs)) add("a", `Overpull up ${Math.round(d - dg)} klb (now ${Math.round(d)} klb)`, "Rising drag can mean cuttings build-up or a tight spot. Consider a wiper trip or extra circulation.");
    const sp = avg(prev.map(x => x.spp)), fl = avg(prev.map(x => x.flow));
    if (has(r.spp) && sp && (!fl || !has(r.flow) || Math.abs(pct(r.flow, fl)) <= RULES.flowPct)) {
      const ch = pct(r.spp, sp);
      if (ch <= -RULES.sppPct) add("r", `Pump pressure down ${Math.round(-ch)}% at the same flow`, "A pressure drop at constant flow can mean a washout in the string. Check surface lines, then consider pulling to inspect.");
      if (ch >= RULES.sppPct) add("a", `Pump pressure up ${Math.round(ch)}% at the same flow`, "Rising pressure can mean a pack-off, plugged nozzle or mud property change.");
    }
    const rp = avg(prev.map(ropOf)), ro = ropOf(r);
    if (ro != null && rp && pct(ro, rp) <= -RULES.ropDropPct) add("a", `ROP down ${Math.round(-pct(ro, rp))}% (${ro.toFixed(1)} vs ${rp.toFixed(1)} ft/h)`, "Could be a harder formation, bit wear or balling. Compare with lithology and gas.");
    const lp = avg(prev.map(x => x.lossBph));
    if (has(r.lossBph) && r.lossBph > 0 && lp && r.lossBph >= lp * RULES.lossRiseX) add("r", `Losses rising: ${r.lossBph} bbl/h (was about ${lp.toFixed(1)})`, "Rising losses can lead to total loss and well control trouble. Consider LCM, lower flow or mud weight review.");
  }
  // Steady background seepage is normal on many wells, so losses are flagged when they start, jump or get large.
  if (has(r.lossBph) && !f.some(x => x.what.startsWith("Losses"))) {
    const lp0 = avg(prev.map(x => x.lossBph));
    if (r.lossBph >= RULES.lossRed) add("r", `Losses ${r.lossBph} bbl/h`, "Heavy losses. Review flow rate, mud weight and LCM; watch the trip tank closely.");
    else if (r.lossBph > 0 && prev.length && !lp0) add("a", `Losses started: ${r.lossBph} bbl/h`, "Keep watching the trip tank and pit volumes.");
  }
  if (has(r.maxGas) && has(r.bgGas) && r.bgGas > 0 && r.maxGas >= r.bgGas * RULES.gasX) add("a", `Gas peak ${r.maxGas} units (${(r.maxGas / r.bgGas).toFixed(1)}× background)`, "Watch for gas-cut mud and flow on connections.");
  if (has(r.mwIn) && has(r.mwOut) && r.mwIn - r.mwOut >= RULES.mwDiff - 1e-9) add("a", `Mud weight out ${r.mwOut} vs in ${r.mwIn} ppg`, "Lighter mud coming out can mean gas or water influx. Check for flow.");
  return f;
}
const worst = f => f.some(x => x.lvl === "r") ? "r" : f.length ? "a" : "g";
function spark(vals, label, unit) {
  const v = vals.map(x => x == null || x === "" || isNaN(x) ? null : +x), ok = v.filter(x => x != null);
  if (ok.length < 2) return "";
  const W = 220, H = 44, mn = Math.min(...ok), mx = Math.max(...ok), sx = i => 4 + i * (W - 8) / Math.max(1, v.length - 1), sy = y => H - 6 - (mx === mn ? .5 : (y - mn) / (mx - mn)) * (H - 12);
  const pts = v.map((y, i) => y == null ? null : `${sx(i).toFixed(1)},${sy(y).toFixed(1)}`).filter(Boolean).join(" ");
  return `<div class="card" style="padding:10px"><div class="small mut">${esc(label)}</div><div><b>${esc(String(Math.round(ok[ok.length - 1] * 10) / 10))}</b> <span class="small mut">${esc(unit)}</span></div>
    <svg viewBox="0 0 ${W} ${H}" width="100%" height="${H}" role="img" aria-label="${esc(label)} trend"><polyline points="${pts}" fill="none" stroke="currentColor" stroke-width="2" vector-effect="non-scaling-stroke"/></svg></div>`;
}
// ---------- hazard log and offset-well lookahead ----------
// Every downhole problem is logged by depth. When another well in the same field gets within
// LOOK_FT of that depth, the crew sees it in "Ahead". Memory, not a model: it grows with every well.
const LOOK_FT = 500;
const HAZ_TYPES = ["Losses", "Stuck pipe", "Tight hole", "Kick / gas", "Hole collapse / cavings", "Washout", "Bit balling", "High torque", "Other"];
const fieldOf = well => { const xs = list("reports").filter(r => r.well === well && r.field).concat(list("hazards").filter(h => h.well === well && h.field)).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)); return xs.length ? xs[0].field : ""; };
const curDepth = well => { const rs = reportsOf(well); return rs.length ? Math.max(...rs.map(r => +r.depthTo || 0)) : null; };
function lookahead(well) {
  const d = curDepth(well); if (d == null) return [];
  const fld = fieldOf(well);
  return list("hazards").filter(h => h.well !== well && (!fld || !h.field || h.field === fld) && h.depth >= d - 50 && h.depth <= d + LOOK_FT)
    .sort((a, b) => a.depth - b.depth).map(h => Object.assign({}, h, {gap: Math.round(h.depth - d)}));
}
const sevCls = s => s === "High" ? "r" : s === "Medium" ? "a" : "n";
function hazForm(h) {
  const isNew = !h, d0 = drillWell ? curDepth(drillWell) : null;
  h = h || {id: uid(), date: today(), well: drillWell, field: drillWell ? fieldOf(drillWell) : "", depth: d0 ?? "", type: "Losses", severity: "Medium"};
  open(head(isNew ? "Log a hazard" : "Hazard at " + h.depth + " ft") + `<p class="small mut">Record any downhole problem by depth. Other wells in the same field will be warned ${LOOK_FT} ft before they reach it.</p>
  <div class="grid g2"><div class="f"><label for="z_well">Well</label><input type="text" id="z_well" value="${esc(h.well || "")}"></div>
  <div class="f"><label for="z_field">Field</label><input type="text" id="z_field" value="${esc(h.field || "")}" placeholder="Wells in the same field warn each other"></div>
  <div class="f"><label for="z_depth">Depth <span class="small mut">(ft)</span></label><input type="number" step="any" inputmode="decimal" id="z_depth" value="${esc(h.depth ?? "")}"></div>
  <div class="f"><label for="z_to">To depth, if an interval <span class="small mut">(ft)</span></label><input type="number" step="any" inputmode="decimal" id="z_to" value="${esc(h.depthTo ?? "")}"></div>
  <div class="f"><label for="z_type">What happened</label>${sel("z_type", HAZ_TYPES, h.type)}</div><div class="f"><label for="z_sev">Severity</label>${sel("z_sev", ["Low", "Medium", "High"], h.severity)}</div>
  <div class="f"><label for="z_form">Formation / lithology</label><input type="text" id="z_form" value="${esc(h.formation || "")}"></div><div class="f"><label for="z_date">Date</label><input type="date" id="z_date" value="${esc(h.date)}"></div></div>
  <div class="f"><label for="z_notes">What was seen and what worked</label><textarea id="z_notes" placeholder="e.g. 40 bbl/h losses, cured with 25 ppb LCM pill, reduced flow to 450 gpm">${esc(h.notes || "")}</textarea></div>
  <div class="row"><button class="btn p" data-act="saveHaz" data-id="${esc(h.id)}">Save hazard</button>${isNew ? "" : `<button class="btn d" data-act="delHaz" data-id="${esc(h.id)}">Delete</button>`}</div>`);
}
function saveHaz(id) {
  const well = val("z_well"), depth = num(val("z_depth")); if (!well) return toast("Enter the well"); if (depth == null) return toast("Enter the depth");
  const h = Object.assign(S.hazards[id] || {id}, {well, field: val("z_field"), depth, depthTo: num(val("z_to")), type: val("z_type"), severity: val("z_sev"), formation: val("z_form"), date: val("z_date") || today(), notes: val("z_notes"), by: me.name, dept: (S.hazards[id] || {}).dept || myTeam()});
  save("hazards", h, S.hazards[id] ? "Edited" : "Logged"); close(); toast("Hazard saved. Other wells will be warned before this depth.");
}
const hazRow = h => `<div class="item ${sevCls(h.severity)}" data-haz="${esc(h.id)}" style="cursor:pointer"><div><div class="t">${esc(h.type)} at ${esc(Number(h.depth).toLocaleString())}${h.depthTo ? "–" + esc(Number(h.depthTo).toLocaleString()) : ""} ft · ${esc(h.well)}</div><div class="m">${esc(h.severity)}${h.formation ? " · " + esc(h.formation) : ""}${h.notes ? " · " + esc(h.notes.slice(0, 90)) : ""}</div></div>${h.gap != null ? `<div class="end"><span class="pill ${sevCls(h.severity)}">${h.gap > 0 ? h.gap + " ft ahead" : "at your depth"}</span></div>` : ""}</div>`;
function vDrill() {
  const ws = wells(); if (!drillWell || !ws.includes(drillWell)) drillWell = ws[ws.length - 1] || "";
  const rs = drillWell ? reportsOf(drillWell) : [];
  const last = rs[rs.length - 1], lf = last ? flagsFor(last) : [];
  const recent = rs.slice(-12), ahead = drillWell ? lookahead(drillWell) : [], ownHaz = list("hazards").filter(h => h.well === drillWell).sort((a, b) => a.depth - b.depth);
  const aheadCard = drillWell && rs.length ? `<div class="card" style="margin-bottom:14px"><div class="row" style="justify-content:space-between"><h3 style="margin:0">Ahead: next ${LOOK_FT} ft from offset wells</h3><span class="pill ${ahead.some(h => h.severity === "High") ? "r" : ahead.length ? "a" : "g"}">${ahead.length || "Nothing logged"}</span></div>
    ${ahead.length ? `<div class="list" style="margin-top:8px">${ahead.map(hazRow).join("")}</div>` : `<p class="small mut">No hazards logged on ${fieldOf(drillWell) ? "other wells in " + esc(fieldOf(drillWell)) : "other wells"} between ${Number(curDepth(drillWell)).toLocaleString()} and ${(curDepth(drillWell) + LOOK_FT).toLocaleString()} ft. This fills up as hazards are logged on each well.</p>`}</div>` : "";
  return `<h2>Drilling</h2><div class="row" style="margin-bottom:12px"><button class="btn p" data-act="newRpt">New shift report</button><button class="btn" data-act="newHaz">Log a hazard</button>
    ${ws.length ? `<select id="wellSel" aria-label="Well" style="max-width:220px">${ws.map(w => `<option ${w === drillWell ? "selected" : ""}>${esc(w)}</option>`).join("")}</select>` : ""}</div>
  ${aheadCard}
  ${!rs.length ? `<div class="empty">No shift reports yet. Log each shift's depth, drilling hours, torque, drag, pump pressure, mud weight, losses and gas. RigLog compares every shift with the last three and flags anything moving the wrong way.</div>` : `
  <div class="card" style="margin-bottom:14px"><div class="row" style="justify-content:space-between"><h3 style="margin:0">Latest: ${esc(fmtD(last.date))} ${esc(String(last.startHr).padStart(2, "0"))}:00 · ${esc(String(last.depthTo))} ft</h3><span class="pill ${worst(lf)}">${lf.length ? lf.length + " warning" + (lf.length > 1 ? "s" : "") : "No warnings"}</span></div>
  ${lf.length ? `<div class="list" style="margin-top:8px">${lf.map(x => `<div class="item ${x.lvl}"><div><div class="t">${esc(x.what)}</div><div class="m">${esc(x.hint)}</div></div></div>`).join("")}</div>` : `<p class="small mut">Nothing unusual compared with the last three shifts.</p>`}</div>
  <div class="grid g4" style="margin-bottom:14px">${spark(recent.map(ropOf), "ROP", "ft/h")}${spark(recent.map(x => x.torqueOn), "Torque on bottom", "kft·lb")}${spark(recent.map(dragOf), "Overpull", "klb")}${spark(recent.map(x => x.spp), "Pump pressure", "psi")}</div>
  <div class="scroll"><table class="stack"><thead><tr><th>Shift</th><th class="n">Depth (ft)</th><th class="n">ROP</th><th class="n">Torque</th><th class="n">Overpull</th><th class="n">SPP</th><th class="n">Losses</th><th>Warnings</th></tr></thead><tbody>
  ${rs.slice().reverse().map(r => { const f = flagsFor(r), ro = ropOf(r), d = dragOf(r);
    return `<tr data-rpt="${esc(r.id)}" style="cursor:pointer"><td>${esc(fmtD(r.date))} ${esc(String(r.startHr).padStart(2, "0"))}:00</td><td class="n">${esc(String(r.depthFrom))}–${esc(String(r.depthTo))}</td><td class="n">${ro != null ? ro.toFixed(1) : ""}</td><td class="n">${esc(r.torqueOn ?? "")}</td><td class="n">${d != null ? Math.round(d) : ""}</td><td class="n">${esc(r.spp ?? "")}</td><td class="n">${esc(r.lossBph ?? "")}</td><td><span class="pill ${worst(f)}">${f.length || "OK"}</span></td></tr>`; }).join("")}</tbody></table></div>`}
  ${ownHaz.length ? `<h3>Hazards logged on ${esc(drillWell)}</h3><div class="list">${ownHaz.map(hazRow).join("")}</div>` : ""}
  ${list("hazards").length ? `<p class="small mut" style="margin-top:8px">${list("hazards").length} hazard${list("hazards").length > 1 ? "s" : ""} logged across ${new Set(list("hazards").map(h => h.well)).size} well${new Set(list("hazards").map(h => h.well)).size > 1 ? "s" : ""}.</p>` : ""}
  <p class="small mut">Warnings are starting rules for the pilot (for example torque up ${RULES.torquePct}% on the last three shifts, pump pressure change of ${RULES.sppPct}% at the same flow). They are prompts to look, not predictions.</p>`;
}
function rptForm(r) {
  const isNew = !r, lastR = drillWell ? reportsOf(drillWell).slice(-1)[0] : null;
  r = r || {id: uid(), date: today(), startHr: lastR ? (lastR.startHr + (lastR.hours || 6)) % 24 : 6, hours: lastR ? lastR.hours || 6 : 6, well: drillWell, rig: lastR ? lastR.rig : site, section: lastR ? lastR.section : "", depthFrom: lastR ? lastR.depthTo : "", mwIn: lastR ? lastR.mwIn : "", mwOut: lastR ? lastR.mwOut : ""};
  const n = (id, label, v, unit) => `<div class="f"><label for="${id}">${esc(label)}${unit ? ` <span class="small mut">(${esc(unit)})</span>` : ""}</label><input type="number" step="any" inputmode="decimal" id="${id}" value="${esc(v ?? "")}"></div>`;
  const tx = (id, label, v, ph) => `<div class="f"><label for="${id}">${esc(label)}</label><input type="text" id="${id}" value="${esc(v ?? "")}" placeholder="${esc(ph || "")}"></div>`;
  open(head(isNew ? "New shift report" : "Shift report " + fmtD(r.date)) + `
  <div class="grid g2">${tx("d_well", "Well", r.well, "e.g. UTA-64")}${tx("d_field", "Field", r.field ?? (r.well ? fieldOf(r.well) : ""), "Wells in the same field share hazard warnings")}<div class="f"><label for="d_rig">Rig</label><input type="text" id="d_rig" value="${esc(r.rig ?? "")}" list="rigList" placeholder="Pick or type"><datalist id="rigList">${allSites().filter(x => x.type === "Rig").map(x => `<option value="${esc(x.name)}">`).join("")}</datalist></div>
  <div class="f"><label for="d_date">Date</label><input type="date" id="d_date" value="${esc(r.date)}"></div>${n("d_start", "Shift start", r.startHr, "hour, 0–23")}
  ${n("d_hours", "Shift length", r.hours, "h")}${tx("d_sec", "Hole section", r.section, "e.g. 8-1/2\"")}</div>
  <h3>Depth and drilling time</h3><div class="grid g2">${n("d_from", "Depth from", r.depthFrom, "ft")}${n("d_to", "Depth to", r.depthTo, "ft")}${n("d_dh", "Drilling hours (on bottom)", r.drillHrs, "h")}<div class="f"><label>ROP</label><div id="d_rop" class="small mut" style="padding:12px 0">Fill depths and drilling hours</div></div></div>
  <h3>Parameters</h3><div class="grid g2">${n("d_wob", "Weight on bit", r.wob, "klb")}${n("d_rpm", "RPM", r.rpm)}${n("d_flow", "Flow rate", r.flow, "gpm")}${n("d_spp", "Pump pressure", r.spp, "psi")}
  ${n("d_tqon", "Torque on bottom", r.torqueOn, "kft·lb")}${n("d_tqoff", "Torque off bottom", r.torqueOff, "kft·lb")}${n("d_pu", "Pick-up weight", r.pickUp, "klb")}${n("d_so", "Slack-off weight", r.slackOff, "klb")}${n("d_rot", "Rotating weight", r.rotWt, "klb")}</div>
  <h3>Mud, losses and gas</h3><div class="grid g2">${n("d_mwi", "Mud weight in", r.mwIn, "ppg")}${n("d_mwo", "Mud weight out", r.mwOut, "ppg")}${n("d_loss", "Losses", r.lossBph, "bbl/h")}${n("d_bg", "Background gas", r.bgGas, "units")}${n("d_mg", "Max gas", r.maxGas, "units")}${tx("d_lith", "Lithology", r.lith, "e.g. 70% shale, 30% sand")}</div>
  <div class="f"><label for="d_rem">Remarks / operations</label><textarea id="d_rem">${esc(r.remarks || "")}</textarea></div>
  <div class="row"><button class="btn p" data-act="saveRpt" data-id="${esc(r.id)}">Save report</button>${isNew ? "" : `<button class="btn d" data-act="delRpt" data-id="${esc(r.id)}">Delete</button>`}</div>`);
  const upd = () => { const a = num(val("d_from")), b = num(val("d_to")), h = num(val("d_dh")); const el = $("#d_rop"); if (el) el.textContent = a != null && b != null && h > 0 && b > a ? `${((b - a) / h).toFixed(1)} ft/h over ${b - a} ft` : "Fill depths and drilling hours"; };
  ["d_from", "d_to", "d_dh"].forEach(i => { const el = document.getElementById(i); if (el) el.oninput = upd; }); upd();
}
function saveRpt(id) {
  const well = val("d_well"), from = num(val("d_from")), to = num(val("d_to"));
  if (!well) return toast("Enter the well name");
  if (from == null || to == null) return toast("Enter depth from and to");
  if (to < from) return toast("Depth to is less than depth from");
  const g = i => num(val(i)), r = Object.assign(S.reports[id] || {id}, {well, field: val("d_field"), rig: val("d_rig"), site: (allSites().find(x => x.name.toLowerCase() === val("d_rig").toLowerCase()) || {}).id || "", date: val("d_date") || today(), startHr: Math.max(0, Math.min(23, g("d_start") ?? 0)), hours: g("d_hours"), section: val("d_sec"),
    depthFrom: from, depthTo: to, drillHrs: g("d_dh"), wob: g("d_wob"), rpm: g("d_rpm"), flow: g("d_flow"), spp: g("d_spp"), torqueOn: g("d_tqon"), torqueOff: g("d_tqoff"),
    pickUp: g("d_pu"), slackOff: g("d_so"), rotWt: g("d_rot"), mwIn: g("d_mwi"), mwOut: g("d_mwo"), lossBph: g("d_loss"), bgGas: g("d_bg"), maxGas: g("d_mg"), lith: val("d_lith"), remarks: val("d_rem"), by: me.name, dept: (S.reports[id] || {}).dept || myTeam()});
  save("reports", r, S.reports[id] ? "Edited" : "Logged"); drillWell = well; lsSet("drillWell", drillWell);
  const f = flagsFor(r), la = lookahead(well); close();
  toast((f.length ? `Saved · ${f.length} warning${f.length > 1 ? "s" : ""}` : "Saved · no warnings") + (la.length ? ` · ${la.length} hazard${la.length > 1 ? "s" : ""} ahead` : ""));
}
document.addEventListener("change", e => { if (e.target.id === "wellSel") { drillWell = e.target.value; lsSet("drillWell", drillWell); render(); } });

// ---------- photos, videos, comments and mentions ----------
// Media files live in a separate on-device store until uploaded to the company's private
// storage folder; the record (who, when, what it belongs to) syncs like everything else.
const MAX_VIDEO_MB = 50, IMG_MAX = 1600;
let blobDb = null, mediaQueue = lsGet("mediaQueue", []), mediaBusy = false, pendingCommentId = uid();
const urlCache = {};
const blobOpen = () => new Promise(res => { try { const r = indexedDB.open("riglog-blobs", 1); r.onupgradeneeded = () => r.result.createObjectStore("b"); r.onsuccess = () => res(r.result); r.onerror = () => res(null); } catch { res(null); } });
const blobPut = (k, v) => new Promise(res => { try { const tx = blobDb.transaction("b", "readwrite"); tx.objectStore("b").put(v, k); tx.oncomplete = () => res(true); tx.onerror = () => res(false); } catch { res(false); } });
const blobGet = k => new Promise(res => { try { const r = blobDb.transaction("b").objectStore("b").get(k); r.onsuccess = () => res(r.result || null); r.onerror = () => res(null); } catch { res(null); } });
const blobDel = k => { try { blobDb.transaction("b", "readwrite").objectStore("b").delete(k); } catch {} };
// Photos and videos belong to a team: the team of the equipment (or the work order's equipment).
// Only that team, and roles that see every team, can see them. Equipment with no team is company-wide.
function teamOf(kind, id) {
  if (kind === "equipment") return (S.equipment[id] || {}).dept || "";
  if (kind === "workorders") { const w = S.workorders[id] || {}; return (S.equipment[w.equipmentId] || {}).dept || w.team || ""; }
  if (kind === "ptws") { const p = S.ptws[id] || {}; return p.woId ? teamOf("workorders", p.woId) : (S.equipment[p.equipmentId] || {}).dept || p.team || ""; }
  if (kind === "comments") { const c = S.comments[id]; return c ? teamOf(c.parentKind, c.parentId) : ""; }
  return "";
}
const canSeeMedia = m => !sb || !m.team || canSeeAll() || m.team === myTeam() || m.byId === (acct && acct.userId);
const mediaOf = (kind, id) => list("media").filter(m => m.parentKind === kind && m.parentId === id && !m.removed && canSeeMedia(m)).sort((a, b) => (a.at || "").localeCompare(b.at || ""));
let people = lsGet("people", []);   // [{user_id, name, team, role}] cached for offline @mentions
async function loadPeople() {
  if (!sb || !acct || !acct.companyId || !online()) return;
  const {data, error} = await sb.from("members").select("user_id,name,team,role,team_lead").eq("company_id", acct.companyId);
  if (!error) { people = data; lsSet("people", people); }
}
const personName = id => (people.find(p => p.user_id === id) || {}).name || "";
async function shrinkImage(file) {
  try {
    const bmp = await createImageBitmap(file, {imageOrientation: "from-image"}), s = Math.min(1, IMG_MAX / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas"); c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s);
    c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
    return await new Promise(r => c.toBlob(b => r(b || file), "image/jpeg", 0.78));
  } catch { return file; }
}
function pickMedia(kind, id, after, team) {
  const inp = document.createElement("input"); inp.type = "file"; inp.accept = "image/*,video/*"; inp.multiple = true;
  inp.onchange = async () => {
    let n = 0;
    for (const f of inp.files) {
      const isVid = f.type.startsWith("video/");
      if (!isVid && !f.type.startsWith("image/")) continue;
      if (isVid && f.size > MAX_VIDEO_MB * 1048576) { toast(`Video over ${MAX_VIDEO_MB} MB skipped. Record a shorter clip.`); continue; }
      const blob = isVid ? f : await shrinkImage(f), mid = uid(), ext = isVid ? (f.name.split(".").pop() || "mp4").toLowerCase() : "jpg";
      const mime = isVid ? (f.type || "video/mp4") : "image/jpeg";
      if (!(await blobPut(mid, blob))) { toast("Could not store the file on this device"); continue; }
      const tm = team ?? teamOf(kind, id);
      const m = {id: mid, parentKind: kind, parentId: id, team: tm, type: isVid ? "video" : "image", mime, ext, size: blob.size, by: me.name || "", byId: acct ? acct.userId : "", at: nowStamp(),
        path: sb && acct && acct.companyId ? `${acct.companyId}/${tm || "_none"}/${mid}.${ext}` : "", uploaded: !sb};
      save("media", m, "Added");
      if (sb) { mediaQueue.push(mid); lsSet("mediaQueue", mediaQueue); }
      n++;
    }
    if (n) toast(`${n} file${n > 1 ? "s" : ""} added${sb && !online() ? ". Uploads when you have signal" : ""}`);
    flushMedia(); if (after) after();
  };
  inp.click();
}
async function flushMedia() {
  if (!sb || mediaBusy || !online() || !acct || !acct.companyId) return;
  mediaBusy = true;
  while (mediaQueue.length && online()) {
    const mid = mediaQueue[0], m = S.media[mid], blob = m ? await blobGet(mid) : null;
    if (!m || !blob || m.removed) { mediaQueue.shift(); lsSet("mediaQueue", mediaQueue); continue; }
    const {error} = await sb.storage.from("media").upload(m.path, blob, {contentType: m.mime, upsert: true});
    if (error) { if (/exceed|size|mime|type/i.test(error.message || "")) { mediaQueue.shift(); lsSet("mediaQueue", mediaQueue); toast("Upload refused: " + error.message); continue; } break; }
    m.uploaded = true; save("media", m); mediaQueue.shift(); lsSet("mediaQueue", mediaQueue);
  }
  mediaBusy = false;
}
async function mediaUrl(m) {
  const c = urlCache[m.id]; if (c && c.exp > Date.now()) return c.url;
  const b = await blobGet(m.id);
  if (b) { const url = URL.createObjectURL(b); urlCache[m.id] = {url, exp: Infinity}; return url; }
  if (sb && m.uploaded && online()) {
    const {data, error} = await sb.storage.from("media").createSignedUrl(m.path, 3600);
    if (!error && data) { urlCache[m.id] = {url: data.signedUrl, exp: Date.now() + 3300e3}; return data.signedUrl; }
  }
  return null;
}
function hydrateMedia() {
  document.querySelectorAll("[data-mthumb]:not([data-done])").forEach(async el => {
    el.dataset.done = 1; const m = S.media[el.dataset.mthumb]; if (!m) return;
    const url = await mediaUrl(m);
    if (!url) { el.innerHTML = `<span class="small mut">${m.uploaded ? "Needs signal" : "Uploading from " + esc(m.by || "another phone")}</span>`; return; }
    el.innerHTML = m.type === "video" ? `<video src="${esc(url)}" muted preload="metadata" playsinline></video><span class="play">▶</span>` : `<img src="${esc(url)}" alt="Photo by ${esc(m.by)}" loading="lazy">`;
  });
}
const mediaGrid = (kind, id, canAdd = true, team) => { const ms = mediaOf(kind, id);
  return `<div class="mgrid">${ms.map(m => `<button class="mthumb" data-mview="${esc(m.id)}" data-mthumb="${esc(m.id)}" aria-label="Open ${m.type}"></button>`).join("")}
  ${canAdd ? `<button class="mthumb add" data-act="addMedia" data-kind="${esc(kind)}" data-id="${esc(id)}" data-team="${esc(team ?? "")}" data-hasteam="${team === undefined ? "" : 1}" aria-label="Add photo or video">+<span class="small">Photo / video</span></button>` : ""}</div>`; };
async function viewMedia(mid) {
  const m = S.media[mid]; if (!m) return;
  const url = await mediaUrl(m), canDel = m.byId === (acct && acct.userId) || isAdmin() || !sb;
  const back = sheetBack;
  open(head(m.type === "video" ? "Video" : "Photo", back ? `<button class="btn" data-act="mBack">Back</button>` : "") + (url ? (m.type === "video" ? `<video src="${esc(url)}" controls playsinline style="width:100%;max-height:70vh;background:#000;border-radius:8px"></video>` : `<img src="${esc(url)}" alt="Photo by ${esc(m.by)}" style="width:100%;border-radius:8px">`) : `<div class="empty">Not available offline yet. Open with signal once to load it.</div>`)
    + `<p class="small mut" style="margin-top:8px">Added by ${esc(m.by || "someone")} · ${esc(m.at)}${m.uploaded ? "" : " · waiting to upload"}</p>${canDel ? `<button class="btn d" data-act="delMedia" data-id="${esc(m.id)}">Remove</button>` : ""}`);
  $("#panel")._back = back;
}
let sheetBack = null;   // reopens the equipment or work order after viewing a photo
// Comments with @mentions on equipment and work orders.
const commentsOf = (kind, id) => list("comments").filter(c => c.parentKind === kind && c.parentId === id && !c.removed).sort((a, b) => (a.at || "").localeCompare(b.at || ""));
const mentionHtml = t => esc(t).replace(/@([A-Za-z][\w.'-]*(?: [A-Z][\w.'-]*)?)/g, (m, n) => people.some(p => (p.name || "").toLowerCase() === n.toLowerCase()) ? `<b class="mention">@${n}</b>` : m);
function commentBox(kind, id) {
  const cs = commentsOf(kind, id);
  return `<h3>Comments</h3><div class="list">${cs.map(c => `<div class="item n" style="display:block"><div class="m">${avatar(c.by)} <b>${esc(c.by || "Someone")}</b> · ${esc(c.at)}</div><div style="white-space:pre-wrap;margin-top:4px">${mentionHtml(c.text)}</div>${mediaOf("comments", c.id).length ? mediaGrid("comments", c.id, false) : ""}</div>`).join("") || `<p class="small mut">No comments yet. Type @ to tag someone.</p>`}</div>
  <div class="f" style="position:relative;margin-top:10px"><label for="cmText">Add a comment</label><textarea id="cmText" placeholder="Type @ to tag someone" data-ckind="${esc(kind)}" data-cid="${esc(id)}"></textarea><div id="atList" class="atlist"></div></div>
  <div id="cmMedia">${mediaGrid("comments", pendingCommentId, true, teamOf(kind, id))}</div>
  <div class="row"><button class="btn p" data-act="postComment" data-kind="${esc(kind)}" data-id="${esc(id)}">Post comment</button></div>`;
}
function postComment(kind, id) {
  const text = val("cmText"); const att = mediaOf("comments", pendingCommentId).length;
  if (!text && !att) return toast("Write something or add a photo");
  const mentions = people.filter(p => p.name && text.toLowerCase().includes("@" + p.name.toLowerCase())).map(p => p.user_id);
  save("comments", {id: pendingCommentId, parentKind: kind, parentId: id, text, mentions, by: me.name || "", byId: acct ? acct.userId : "", at: nowStamp()}, "Posted");
  pendingCommentId = uid(); toast(mentions.length ? `Posted. ${mentions.length} person${mentions.length > 1 ? "s" : ""} tagged` : "Posted");
  reopenParent(kind, id);
}
function reopenParent(kind, id) {
  if (kind === "equipment" && S.equipment[id]) return eqForm(S.equipment[id]);
  if (kind === "workorders" && S.workorders[id]) return woForm(S.workorders[id]);
  if (kind === "ptws" && S.ptws[id]) return ptwForm(S.ptws[id]);
  if (kind === "jobreq") return reqSheet(reqById(id));
  if (kind === "link") { location.hash = "#more"; return; }
}
document.addEventListener("input", e => {
  if (e.target.id !== "cmText") return;
  const ta = e.target, before = ta.value.slice(0, ta.selectionStart), m = before.match(/@([\w.'-]*)$/), box = $("#atList");
  if (!m) { box.innerHTML = ""; return; }
  const q = m[1].toLowerCase(), hits = people.filter(p => p.name && p.user_id !== (acct && acct.userId) && p.name.toLowerCase().includes(q)).slice(0, 6);
  box.innerHTML = hits.map(p => `<button type="button" class="atpick" data-atname="${esc(p.name)}">${avatar(p.name)} ${esc(p.name)}<span class="small mut"> ${esc(deptName(p.team) || p.role || "")}</span></button>`).join("");
});
document.addEventListener("click", e => {
  const b = e.target.closest("[data-atname]"); if (!b) return;
  const ta = $("#cmText"), pos = ta.selectionStart, before = ta.value.slice(0, pos).replace(/@[\w.'-]*$/, "@" + b.dataset.atname + " ");
  ta.value = before + ta.value.slice(pos); ta.focus(); ta.selectionStart = ta.selectionEnd = before.length; $("#atList").innerHTML = "";
});
// Things that need this person: comments that tag them and open work orders assigned to them.
const mineSeen = () => lsGet("seenMentions", []);
function myInbox() {
  if (!acct || !acct.userId) return [];
  const seen = new Set(mineSeen());
  const tags = list("comments").filter(c => (c.mentions || []).includes(acct.userId) && !seen.has(c.id)).map(c => ({key: c.id, kind: c.parentKind, id: c.parentId, title: `${c.by} tagged you`, sub: c.text.slice(0, 90), at: c.at}));
  const asg = list("workorders").filter(w => w.assigneeId === acct.userId && !["Completed", "Verified", "Closed"].includes(w.status)).map(w => ({key: "", kind: "workorders", id: w.id, title: `Assigned to you: ${w.no}${w.status === "Waiting for permit" ? " · not approved to begin yet" : ""}`, sub: w.description, at: w.date}));
  const ptw = isSafety() ? list("ptws").filter(p => p.status === "Requested" && ownSigns(p) && !(p.sig && p.sig.appr)).map(p => ({key: "", kind: "ptws", id: p.id, title: `Permit to approve: ${p.no}${p.woNo ? " for " + p.woNo : ""}`, sub: p.description, at: p.date})) : [];
  return partnerInbox().concat(ptw, tags, asg);
}

// ---------- departments setup ----------
// Team leads pick their departments; RigLog suggests the usual equipment for each.
// Everything is optional: untick what they don't have, change counts, add their own later.
function setupSheet(focusDept) {
  const D = window.RIGLOG_DEPTS || {}, have = depts();
  const mine = (S.departments[myTeam()] || {}).name || "";
  const names = [...new Set([mine, focusDept].filter(Boolean).concat(have.map(d => d.name), Object.keys(D)))];
  const typeOpts = templateNames().map(t => `<option>${esc(t)}</option>`).join("") + `<option value="">Other (no checklist yet)</option>`;
  const card = name => {
    const ex = have.find(d => d.name === name), sug = D[name] || [], open = !!ex || name === focusDept || name === mine;
    return `<div class="card" style="margin-bottom:10px${name === mine ? ";border-color:var(--accent,#1a73e8)" : ""}"><label class="chk" style="font-weight:600"><input type="checkbox" name="sdept" value="${esc(name)}" ${open ? "checked" : ""} ${ex ? "disabled" : ""}>${esc(name)}${name === mine ? ' <span class="pill b">your team</span>' : ex ? ' <span class="pill g">added</span>' : ""}</label>
      ${sug.length ? `<p class="small mut" style="margin:6px 0">Suggested equipment. Tick what you have and set how many (for drill line, its size).</p>
      <div class="grid g2">${sug.map(tp => { const n = list("equipment").filter(x => x.type === tp && (!ex || x.dept === ex.id)).length;
        const grp = (window.RIGLOG_GROUPS || {})[tp], head1 = grp && sug.find(x => (window.RIGLOG_GROUPS || {})[x] === grp) === tp ? `<div class="small" style="grid-column:1/-1;margin-top:6px"><b>${esc(grp)}</b> <span class="mut">(tick each one you have)</span></div>` : "";
        if (window.RIGLOG_BY_SIZE && window.RIGLOG_BY_SIZE.includes(tp)) return head1 + `<label class="chk" style="justify-content:space-between"><span><input type="checkbox" name="seq" data-dept="${esc(name)}" value="${esc(tp)}"> ${esc(tp)}${n ? ` <span class="small mut">(${n} already)</span>` : ""}</span><input type="text" placeholder="Size, e.g. 1-3/8 in" data-size="${esc(name + "|" + tp)}" style="width:130px"></label>`;
        return head1 + `<label class="chk" style="justify-content:space-between"><span><input type="checkbox" name="seq" data-dept="${esc(name)}" value="${esc(tp)}"> ${esc(tp)}${n ? ` <span class="small mut">(${n} already)</span>` : ""}</span><input type="number" min="1" max="20" value="1" data-qty="${esc(name + "|" + tp)}" style="width:64px" aria-label="How many ${esc(tp)}"></label>`; }).join("")}</div>` : ""}
      <div class="xlist" data-dept="${esc(name)}"></div>
      <details style="margin-top:8px"><summary class="small"><b>+ Add other equipment</b></summary>
        <div class="grid g2" style="margin-top:6px"><div class="f"><label>Equipment name</label><input type="text" class="xname" placeholder="e.g. Choke manifold"></div>
        <div class="f"><label>How many</label><input type="number" class="xqty" min="1" max="20" value="1"></div>
        <div class="f" style="align-self:end"><button class="btn" data-act="xAdd" data-dept="${esc(name)}">+ Add</button></div></div></details></div>`; };
  const vs = visibleSites();
  open(head("Departments and equipment") + `${vs.length ? `<div class="f"><label for="setupSite">Site for the equipment you add</label><select id="setupSite">${siteOpts(effSite() !== "all" ? effSite() : "")}</select></div>` : ""}<p class="small mut">Tick the equipment your team has and set how many. Use "+ Add other equipment" for anything not listed. Each item gets its own maintenance tasks, and you can rename, remove or add equipment any time.</p>
    ${names.map(card).join("")}
    <div class="card" style="margin-bottom:10px"><h3 style="margin-top:0">Add a department</h3>
    <div class="row"><input type="text" id="newDept" placeholder="e.g. Well Testing" style="flex:1"><button class="btn" data-act="addDept">Add department</button></div>
    ${have.map(d => `<div class="row" style="justify-content:space-between;margin-top:8px"><span class="small">${esc(d.name)} · ${list("equipment").filter(x => x.dept === d.id).length} equipment</span>${!sb || isAdmin() || (acct.teamLead && acct.team === d.id) ? `<button class="btn s d" data-act="delDept" data-id="${esc(d.id)}">Remove team</button>` : ""}</div>`).join("")}</div>
    <div class="row"><button class="btn p" data-act="setupDepts">Add ticked equipment</button></div>`);
}
function setupAddExtra(btn) {
  const box = btn.closest(".card"), name = box.querySelector(".xname").value.trim(), type = guessType(name), q = Math.max(1, Math.min(20, +box.querySelector(".xqty").value || 1));
  if (!name) return toast("Type the equipment name");
  const li = document.createElement("div"); li.className = "row xitem"; li.style.cssText = "justify-content:space-between;margin-top:6px";
  li.dataset.name = name; li.dataset.type = type; li.dataset.qty = q;
  li.innerHTML = `<label class="chk" style="margin:0"><input type="checkbox" class="xon" checked> <span class="small"><b>${esc(name)}</b> × ${q}${type ? ` <span class="mut">· checks from ${esc(type)}</span>` : ""}</span></label><button class="btn s" data-act="xDel" aria-label="Remove">×</button>`;
  box.querySelector(".xlist").appendChild(li); box.querySelector(".xname").value = ""; box.querySelector(".xqty").value = 1;
  const dc = box.querySelector('input[name="sdept"]'); if (dc) dc.checked = true;
}
document.addEventListener("change", e => { if (e.target.name === "seq" && e.target.checked) { const dc = e.target.closest(".card").querySelector('input[name="sdept"]'); if (dc) dc.checked = true; } });
function setupApply() {
  const PRE = window.RIGLOG_PREFIX || {}, setupSite = $("#setupSite") ? $("#setupSite").value : "";
  let nEq = 0, nDept = 0, nPend = 0;
  const addEq = (d, tp, label, q, size) => {
    const pre = PRE[tp] || (label || tp).split(/\s+/).map(w => w[0] || "").join("").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 3) || "EQ";
    for (let k = 0; k < q; k++) {
      const used = new Set(list("equipment").map(x => x.tag)); let i = 1; while (used.has(pre + "-" + String(i).padStart(2, "0"))) i++;
      const tag = pre + "-" + String(i).padStart(2, "0"), base = label || tp;
      const eq = {id: uid(), tag, name: (q > 1 || list("equipment").some(x => x.name === base) ? `${base} No. ${i}` : base) + (size ? " " + size : ""), size: size || "", type: tp || "Other", status: "In service", criticality: "Medium", hours: 0, hoursAt: today(), dept: d.id, site: setupSite};
      if (needsEqApproval(d.id)) { Object.assign(eq, {pending: true, addedBy: me.name || "", addedById: acct.userId, addedAt: nowStamp()}); save("equipment", eq, "Added from setup, waiting for supervisor approval"); nPend++; nEq++; continue; }
      save("equipment", eq, "Added from setup");
      if (tp) plansFromTemplate(eq.id, tp).forEach(p => { p.lastDate = today(); p.lastHours = 0; p.baseline = true; save("plans", p); });
      nEq++;
    }
  };
  document.querySelectorAll('#panel .card').forEach(box => {
    const dc = box.querySelector('input[name="sdept"]'); if (!dc) return;
    const name = dc.value, picks = [...box.querySelectorAll('input[name="seq"]:checked')], extras = [...box.querySelectorAll(".xitem")].filter(x => { const c = x.querySelector(".xon"); return !c || c.checked; });
    if (!dc.checked && !picks.length && !extras.length) return;
    let d = depts().find(x => x.name === name);
    if (!d) { d = {id: uid(), name, drilling: isDrillName(name)}; save("departments", d, "Created"); nDept++; }
    picks.forEach(cb => { const sz = box.querySelector(`[data-size="${CSS.escape(name + "|" + cb.value)}"]`);
      if (sz) return addEq(d, cb.value, "", 1, sz.value.trim());
      addEq(d, cb.value, "", Math.max(1, Math.min(20, +(box.querySelector(`[data-qty="${CSS.escape(name + "|" + cb.value)}"]`) || {}).value || 1))); });
    extras.forEach(x => addEq(d, x.dataset.type, x.dataset.name, +x.dataset.qty || 1));
  });
  close(); toast(nDept || nEq ? `Added ${nEq} equipment${nDept ? ` and ${nDept} department${nDept === 1 ? "" : "s"}` : ""}${nPend ? `. ${nPend} waiting for the team supervisor's approval` : ""}` : "Nothing ticked");
  if (nEq) { location.hash = "#equipment"; render(); }
}

// ---------- sample data ----------
function loadDemo() {
  let rig = allSites().find(x => x.name === "Rig 1"); if (!rig) { rig = {id: uid(), name: "Rig 1", type: "Rig", team: "", demo: true}; save("sites", rig, "Sample"); }
  const mk = (tag, name, type, hours, status) => { const e = {id: uid(), tag, name, type, hours, hoursAt: today(), status: status || "In service", criticality: "High", demo: true, dept: effFilter() !== "all" ? effFilter() : myTeam(), site: rig.id}; save("equipment", e, "Sample"); return e; };
  const eqs = [mk("DE-01", "Diesel Engine No. 1", "Diesel Engine", 3215), mk("MP-01", "Mud Pump No. 1", "Mud Pump", 1840), mk("AC-01", "Air Compressor No. 1", "Air Compressor", 920), mk("CR-01", "Crane", "Crane", 4410), mk("GEN-01", "Generator No. 1", "Generator", 2760),
    mk("TD-01", "Top Drive", "Top Drive", 1460), mk("DW-01", "Drawworks", "Drawworks", 5120), mk("BOP-01", "BOP Stack and Accumulator", "BOP and Well Control", 0), mk("SS-01", "Shale Shaker No. 1", "Shale Shaker", 2210)];
  const back = [[0, 2, 3000], [1, 6, 1000], [2, 1, 0], [3, 0, 0], [4, 10, 2300], [5, 1, 1300], [6, 3, 4700], [7, 5, 0], [8, 0, 0]];
  eqs.forEach((e, i) => plansFromTemplate(e.id, e.type).forEach(p => { p.demo = true;
    if (p.kind === "days" && p.interval) p.lastDate = addDays(today(), -(p.interval === 1 ? back[i][1] % 2 : p.interval === 7 ? back[i][1] + 2 : Math.round(p.interval * .9)));
    if (p.kind === "hours") p.lastHours = back[i][2] || Math.max(0, e.hours - p.interval + 30);
    if (p.interval === 365) p.lastDate = addDays(today(), -350);
    save("plans", p); }));
  save("ptws", {id: uid(), no: nextNo("ptws", "PTW"), date: today(), status: "Requested", equipmentId: eqs[3].id, location: "Rig yard", description: "Replace boom hydraulic hose", types: ["Cold work", "Lifting"], hazards: ["Stored pressure", "Suspended loads"], precautions: ["Area barricaded", "Equipment shut down and depressurised"], ppe: [PPE[0]], isolations: [{energy: "Hydraulic", point: "Main isolation valve", tag: "L-014", by: "", verified: ""}], gas: [], sig: {}, closeout: [], demo: true}, "Sample");
  save("workorders", {id: uid(), no: nextNo("workorders", "WO"), date: today(), equipmentId: eqs[3].id, type: "Corrective", priority: "High", status: "Open", description: "Hydraulic hose weeping at crimp on boom cylinder", demo: true}, "Sample");
}

// ---------- start ----------
// ---------- working with other companies (migration 019) ----------
// Two companies link up; one sends the other a job request; the receiver accepts it as a work order in its own RigLog.
// Both see the request's status, the permit summary and a shared comment thread. Nothing else crosses over.
// Who approves the permit is set per request: the requesting company's HSE (default), the receiver's HSE, or both.
let partners = lsGet("partners", {links: [], requests: []}), partnersOff = false, reqQ = lsGet("reqQ", []), partnersSig = "";
const REL = ["contractor", "client", "supplier", "customer", "subcontractor", "main contractor"];
const cap = s => s ? s[0].toUpperCase() + s.slice(1) : "";
const APPROVER = {requester: "The requesting company's HSE", receiver: "The HSE of the company doing the job", both: "Both companies' HSE"};
const REQ_OPEN = ["Requested", "Accepted", "In progress"];
const activeLinks = () => partners.links.filter(l => l.status === "active");
const reqById = id => partners.requests.find(r => r.id === id);
const reqWO = r => list("workorders").find(w => w.requestId === r.id);
const reqPermit = r => list("ptws").find(p => p.requestId === r.id);
async function loadPartners() {
  if (!sb || !acct || !acct.companyId || !online() || partnersOff) return;
  let res; try { res = await sb.rpc("partner_overview", {p_company: acct.companyId}); } catch { return; }
  if (res.error) { if (/partner_overview|function|schema cache|does not exist/i.test(res.error.message || "")) { partnersOff = true; render(); } return; }
  const d = res.data || {}, next = {links: d.links || [], requests: d.requests || []}, sig = JSON.stringify(next);
  partners = next; lsSet("partners", partners); applyRequestSigs();
  if (sig !== partnersSig) { partnersSig = sig; render(); if ($("#panel") && $("#panel")._req) reqSheet(reqById($("#panel")._req)); }
}
// Calls that must reach the other company even if the signal drops: queued and retried.
function reqCall(fn, args) { reqQ.push({fn, args}); lsSet("reqQ", reqQ); flushReq(); }
async function flushReq() {
  if (!sb || !online() || flushReq.busy) return; flushReq.busy = true;
  while (reqQ.length && online()) {
    const {fn, args} = reqQ[0]; let r;
    try { r = await sb.rpc(fn, args); } catch { break; }
    reqQ.shift(); lsSet("reqQ", reqQ);
    if (r.error && !/not active|finished/i.test(r.error.message || "")) toast("Couldn't update the other company: " + r.error.message);
  }
  flushReq.busy = false; loadPartners();
}
// Calls that need signal now (linking, sending, accepting, signing as the requester).
async function pcall(fn, args, okMsg) {
  if (!online()) { toast("This needs signal. Try again when you're back online."); return false; }
  let r; try { r = await sb.rpc(fn, args); } catch { toast("Couldn't reach the server. Try again."); return false; }
  if (r.error) { toast(cap(r.error.message)); return false; }
  if (okMsg) toast(okMsg); await loadPartners(); return r.data == null ? true : r.data;
}
const permitSummary = p => ({no: p.no, types: p.types || [], hazards: p.hazards || [], precautions: p.precautions || [], ppe: p.ppe || [],
  valid: p.validText || "", description: p.description || "", status: p.status, location: p.location || ""});
const reqStatusOf = w => w.status === "In progress" || w.status === "Awaiting parts" ? "In progress" : ["Completed", "Verified", "Closed"].includes(w.status) ? w.status : "Accepted";
// Keep the requesting company up to date when the receiver saves the linked work order or permit.
function reqSync(t, o) {
  const r = reqById(o.requestId); if (!r || r.outgoing || !REQ_OPEN.includes(r.status) && t === "ptws") return;
  if (["Requested", "Declined", "Cancelled"].includes(r.status)) return;
  if (t === "workorders") { const st = reqStatusOf(o); if (st !== r.status) { r.status = st; reqCall("request_update", {p_request: r.id, p_status: st, p_permit: null}); } }
  if (t === "ptws") { const s = permitSummary(o); if (JSON.stringify(s) !== JSON.stringify(r.permit)) { r.permit = s; reqCall("request_update", {p_request: r.id, p_status: null, p_permit: s}); } }
}
// Does this company's own HSE sign this permit? (Always yes for permits not tied to a request.)
const ownSigns = p => { if (!p || !p.requestId) return true; const r = reqById(p.requestId); const a = r ? r.permit_approver : "requester"; return a !== "requester"; };
const otherSigns = p => { if (!p || !p.requestId) return false; const r = reqById(p.requestId); const a = r ? r.permit_approver : "requester"; return a !== "receiver"; };
function extPermitNote(p) {
  if (!p.requestId) return "";
  const r = reqById(p.requestId), who = r ? r.other_name : (p.client || "the requesting company");
  const a = r ? r.permit_approver : "requester", s = r && r.sig_requester;
  const line = a === "receiver" ? `This job came from <b>${esc(who)}</b>. Your own safety team approves this permit.`
    : `This job came from <b>${esc(who)}</b>. ${a === "both" ? "Their HSE and yours both" : "Their HSE"} approve${a === "both" ? "" : "s"} this permit.` +
      (s ? ` Approved by ${esc(s.name)} (${esc(s.company)}).` : ` Waiting for ${esc(who)}'s HSE.`);
  return `<div class="aumsg on info">${line} <a class="linkbtn" role="button" tabindex="0" data-pa="openReq" data-id="${esc(p.requestId)}">Open job request</a></div>`;
}
const permitWaitText = p => p.requestId && otherSigns(p) && !(reqById(p.requestId) || {}).sig_requester ? `is waiting for ${esc((reqById(p.requestId) || {}).other_name || p.client || "the requesting company")}'s HSE` : "is waiting for the safety team";
// Receiver side: when every required signature is in, approve the local permit and open the work order.
function applyRequestSigs() {
  partners.requests.filter(r => !r.outgoing && ["Accepted", "In progress"].includes(r.status)).forEach(r => {
    const p = reqPermit(r); if (!p || p.status !== "Requested") return;
    const a = r.permit_approver, own = !!(p.sig && p.sig.appr && !p.sig.appr.remote), ext = !!r.sig_requester;
    const done = a === "requester" ? ext : a === "receiver" ? own : own && ext; if (!done) return;
    p.sig = p.sig || {};
    if (ext) p.sig.ext = {name: r.sig_requester.name, company: r.sig_requester.company, at: fmtStamp(r.sig_requester.at)};
    if (!p.sig.appr) p.sig.appr = {name: `${r.sig_requester.name} (${r.sig_requester.company} HSE)`, at: fmtStamp(r.sig_requester.at), img: "", remote: true};
    p.status = "Approved"; save("ptws", p, `Approved by ${r.sig_requester ? r.sig_requester.name + " of " + r.sig_requester.company : p.sig.appr.name}`);
    const w = p.woId && S.workorders[p.woId];
    if (w && w.status === "Waiting for permit") { w.status = "Open"; save("workorders", w, "Permit " + p.no + " approved. Work can start"); }
  });
}
const fmtStamp = s => { try { const d = new Date(s); return d.toLocaleDateString("en-GB", {day: "numeric", month: "short", year: "numeric"}) + " " + d.toTimeString().slice(0, 5); } catch { return s || ""; } };
function partnerInbox() {
  if (!sb || !acct || !acct.userId || partnersOff) return [];
  const out = [];
  if (isAdmin()) partners.links.filter(l => l.status === "pending" && !l.outgoing).forEach(l => out.push({key: "", kind: "link", id: l.id, title: `Link request from ${l.other_name}`, sub: `They'd be your ${l.relation}. Accept it in More.`}));
  if (canAssignWork()) partners.requests.filter(r => !r.outgoing && r.status === "Requested").forEach(r => out.push({key: "", kind: "jobreq", id: r.id, title: `Job request from ${r.other_name}: ${r.title}`, sub: [r.site, r.due && "by " + r.due].filter(Boolean).join(" · ")}));
  if (isSafety()) partners.requests.filter(r => mySignSide(r)).forEach(r => out.push({key: "", kind: "jobreq", id: r.id, title: `Permit to approve for ${r.other_name}: ${r.title}`, sub: r.permit ? r.permit.no + " · " + (r.permit.types || []).join(", ") : ""}));
  return out;
}
const reqApproved = r => r.permit_approver === "requester" ? !!r.sig_requester : r.permit_approver === "receiver" ? !!r.sig_receiver : !!(r.sig_requester && r.sig_receiver);
const mySignSide = r => r && r.outgoing && isSafety() && ["requester", "both"].includes(r.permit_approver) && !r.sig_requester && r.permit && (r.permit.types || []).length && ["Accepted", "In progress"].includes(r.status);
const reqPill = s => `<span class="pill ${s === "Requested" ? "a" : ["Declined", "Cancelled"].includes(s) ? "n" : ["Completed", "Verified", "Closed"].includes(s) ? "g" : "b"}">${esc(s)}</span>`;
function requestsView() {
  if (partnersOff) return `<div class="empty">Working with other companies needs a database update. Ask your admin to run migration 019.</div>`;
  const links = activeLinks(), item = r => `<div class="item n" data-pa="openReq" data-id="${esc(r.id)}" style="cursor:pointer"><div><div class="t">${esc(r.title)} ${reqPill(r.status)}</div><div class="m">${r.outgoing ? "To" : "From"} ${esc(r.other_name)}${r.wo_no ? " · " + esc(r.wo_no) : ""}${r.due ? " · by " + esc(r.due) : ""}${r.messages && r.messages.length ? " · " + r.messages.length + " comment" + (r.messages.length > 1 ? "s" : "") : ""}</div></div></div>`;
  const rec = partners.requests.filter(r => !r.outgoing), sent = partners.requests.filter(r => r.outgoing);
  return `<div class="row" style="margin-bottom:10px">${canAssignWork() && links.length ? `<button class="btn p" data-pa="newReq">New job request</button>` : ""}</div>
    ${!links.length ? `<p class="small mut">Link with a client, contractor or supplier first (More, then Linked companies). Then you can send each other job requests.</p>` : ""}
    <h3>Received</h3>${rec.length ? `<div class="list">${rec.map(item).join("")}</div>` : `<div class="empty">No job requests from other companies yet.</div>`}
    <h3>Sent</h3>${sent.length ? `<div class="list">${sent.map(item).join("")}</div>` : `<div class="empty">You haven't sent any job requests.</div>`}`;
}
function reqForm() {
  const links = activeLinks(); if (!links.length) return toast("Link with another company first (More, then Linked companies)");
  open(head("New job request") + `<p class="small mut">Goes to the other company. They accept it as a work order in their RigLog and you both follow it here.</p>
    <div class="f"><label for="rq_link">${req("Send to")}</label><select id="rq_link">${links.map(l => `<option value="${esc(l.id)}" data-def="${esc(l.permit_default)}">${esc(l.other_name)} (your ${esc(l.relation)})</option>`).join("")}</select></div>
    <div class="f"><label for="rq_title">${req("What needs doing")}</label><input type="text" id="rq_title" placeholder="e.g. Service mud pump MP-01, liner leak"></div>
    <div class="f"><label for="rq_det">Details</label><textarea id="rq_det" rows="3" placeholder="What you've seen, access, contacts"></textarea></div>
    <div class="grid g2"><div class="f"><label for="rq_site">Site</label><input type="text" id="rq_site" placeholder="e.g. Rig 2, Ogbele"></div>
    <div class="f"><label for="rq_eq">Equipment</label><input type="text" id="rq_eq" placeholder="e.g. MP-01 mud pump"></div>
    <div class="f"><label for="rq_due">Needed by</label><input type="text" id="rq_due" placeholder="e.g. 10 Jan, 7am"></div>
    <div class="f"><label for="rq_pri">Priority</label><select id="rq_pri">${["Low", "Medium", "High", "Critical"].map(x => `<option ${x === "Medium" ? "selected" : ""}>${x}</option>`).join("")}</select></div></div>
    <div class="f"><label for="rq_appr">Who approves the permit</label><select id="rq_appr">${Object.entries(APPROVER).map(([k, v]) => `<option value="${k}" ${k === links[0].permit_default ? "selected" : ""}>${esc(v)}</option>`).join("")}</select><span class="small mut">Either company can change this later, until the permit is approved.</span></div>
    <div class="row"><button class="btn p" data-pa="sendReq">Send request</button></div>`);
}
function reqSheet(r) {
  if (!r) return toast("That request isn't here any more");
  const fin = !REQ_OPEN.includes(r.status), canEdit = canAssignWork() && !fin && !reqApproved(r);
  const p = r.permit, w = !r.outgoing && reqWO(r), lp = !r.outgoing && reqPermit(r);
  const sig = (s, who) => s ? `<div class="small"><b>${esc(who)}:</b> approved by ${esc(s.name)} (${esc(s.company)}) · ${esc(fmtStamp(s.at))}</div>` : `<div class="small mut"><b>${esc(who)}:</b> not yet</div>`;
  const needR = ["requester", "both"].includes(r.permit_approver), needV = ["receiver", "both"].includes(r.permit_approver);
  const reqName = r.outgoing ? acct.companyName : r.other_name, recName = r.outgoing ? r.other_name : acct.companyName;
  open(head(r.title) + `<div class="row" style="margin-bottom:8px">${reqPill(r.status)}<span class="small mut">${r.outgoing ? "Sent to" : "From"} <b>${esc(r.other_name)}</b> · by ${esc(r.created_by_name || "")} · ${esc(fmtStamp(r.created_at))}</span></div>
    ${r.details ? `<p>${esc(r.details)}</p>` : ""}
    <p class="small">${[r.site && "Site: " + esc(r.site), r.equipment && "Equipment: " + esc(r.equipment), r.due && "Needed by: " + esc(r.due), "Priority: " + esc(r.priority)].filter(Boolean).join(" · ")}</p>
    ${w ? `<div class="aumsg on info">Accepted as <a class="linkbtn" role="button" tabindex="0" data-wo="${esc(w.id)}">${esc(w.no)}</a> in your RigLog.</div>` : r.wo_no ? `<p class="small">Their work order: <b>${esc(r.wo_no)}</b></p>` : ""}
    ${!r.outgoing && r.status === "Requested" && canAssignWork() ? `<div class="card" style="margin:10px 0"><h3 style="margin-top:0">Accept this job?</h3>
      <div class="grid g2"><div class="f"><label for="rq_team">Team</label><select id="rq_team">${depts().map(d => `<option value="${esc(d.id)}" ${d.id === myTeam() ? "selected" : ""}>${esc(d.name)}</option>`).join("")}</select></div>
      <div class="f"><label for="rq_weq">Your equipment (optional)</label><select id="rq_weq"><option value="">No equipment (general task)</option>${list("equipment").filter(e => !e.pending).map(e => `<option value="${esc(e.id)}">${esc(e.tag + " · " + e.name)}</option>`).join("")}</select></div></div>
      <div class="row"><button class="btn p" data-pa="acceptReq" data-id="${esc(r.id)}">Accept as work order</button><button class="btn" data-pa="declineReq" data-id="${esc(r.id)}">Decline</button></div></div>` : ""}
    <h3>Permit to work</h3>
    <div class="f"><label for="rq_apprSet">Who approves the permit</label>${canEdit ? `<select id="rq_apprSet" data-pachg="setApprover" data-id="${esc(r.id)}">${Object.entries(APPROVER).map(([k, v]) => `<option value="${k}" ${k === r.permit_approver ? "selected" : ""}>${esc(v)}</option>`).join("")}</select>` : `<div>${esc(APPROVER[r.permit_approver])}</div>`}</div>
    ${p ? `<p class="small"><b>${esc(p.no)}</b> · ${esc(p.status || "")}${p.valid ? " · valid " + esc(p.valid) : ""}<br>Types: ${esc((p.types || []).join(", ") || "none yet")}${(p.hazards || []).length ? "<br>Hazards: " + esc(p.hazards.join(", ")) : ""}${(p.precautions || []).length ? "<br>Precautions: " + esc(p.precautions.join(", ")) : ""}${(p.ppe || []).length ? "<br>PPE: " + esc(p.ppe.join(", ")) : ""}</p>` : `<p class="small mut">${r.status === "Requested" ? "The permit is raised when the job is accepted." : "Waiting for " + esc(recName) + " to fill in the permit."}</p>`}
    ${needR ? sig(r.sig_requester, reqName + " HSE") : ""}${needV ? sig(r.sig_receiver || (lp && lp.sig && lp.sig.appr && !lp.sig.appr.remote ? {name: lp.sig.appr.name, company: acct.companyName, at: ""} : null), recName + " HSE") : ""}
    ${mySignSide(r) ? `<div class="row" style="margin-top:8px"><button class="btn p" data-pa="signReq" data-id="${esc(r.id)}">Approve this permit for ${esc(acct.companyName)}</button></div><p class="small mut">Check the types, hazards and precautions above first.</p>` : ""}
    ${!r.outgoing && lp && needV && !(lp.sig && lp.sig.appr && !lp.sig.appr.remote) ? `<p class="small">Your safety team signs it in <a class="linkbtn" role="button" tabindex="0" data-ptw="${esc(lp.id)}">${esc(lp.no)}</a>.</p>` : ""}
    <h3>Comments</h3><div class="list">${(r.messages || []).map(m => `<div class="item ${m.mine ? "b" : "n"}"><div><div class="m"><b>${esc(m.author_name)}</b> · ${esc(m.company)} · ${esc(fmtStamp(m.at))}</div><div>${esc(m.body)}</div></div></div>`).join("") || `<div class="small mut">No comments yet. Both companies see what you write here.</div>`}</div>
    ${!["Declined", "Cancelled"].includes(r.status) ? `<div class="f" style="margin-top:8px"><textarea id="rq_msg" rows="2" placeholder="Write to ${esc(r.other_name)}"></textarea></div><div class="row"><button class="btn" data-pa="msgReq" data-id="${esc(r.id)}">Send comment</button>${r.outgoing && canAssignWork() && REQ_OPEN.includes(r.status) ? `<button class="btn d" data-pa="cancelReq" data-id="${esc(r.id)}">Cancel request</button>` : ""}</div>` : ""}`);
  $("#panel")._req = r.id;
}
const reqBanner = w => { if (!w.requestId) return ""; const r = reqById(w.requestId);
  return `<div class="aumsg on info">Job request from <b>${esc(r ? r.other_name : w.client || "another company")}</b>. They see this job's status and permit. <a class="linkbtn" role="button" tabindex="0" data-pa="openReq" data-id="${esc(w.requestId)}">Open job request</a></div>`; };
function linksCard() {
  if (!sb || !acct || !acct.companyId) return "";
  if (partnersOff) return isAdmin() ? `<div class="card"><h3 style="margin-top:0">Linked companies</h3><p class="small mut">Needs a database update: run migration 019 in Supabase.</p></div>` : "";
  const ls = partners.links, adm = isAdmin();
  return `<div class="card"><h3 style="margin-top:0">Linked companies</h3><p class="small mut">Link with clients, contractors, suppliers or subcontractors to send each other job requests. Only those jobs are shared, nothing else.</p>
    ${ls.length ? `<div class="list">${ls.map(l => `<div class="item n"><div><div class="t">${esc(l.other_name)} <span class="pill b">${esc(cap(l.relation))}</span></div>
      <div class="m">${l.status === "pending" ? (l.outgoing ? "Waiting for them to accept" : "Wants to link with you") : "Linked · permits approved by default by: " + esc(APPROVER[l.permit_default])}</div>
      ${adm && l.status === "pending" && !l.outgoing ? `<div class="row" style="margin-top:6px"><button class="btn s p" data-pa="linkYes" data-id="${esc(l.id)}">Accept</button><button class="btn s" data-pa="linkNo" data-id="${esc(l.id)}">Decline</button></div>` : ""}
      ${adm && l.status === "active" ? `<div class="row" style="margin-top:6px"><select data-pachg="linkDefault" data-id="${esc(l.id)}" aria-label="Default permit approver">${Object.entries(APPROVER).map(([k, v]) => `<option value="${k}" ${k === l.permit_default ? "selected" : ""}>${esc(v)}</option>`).join("")}</select><button class="btn s d" data-pa="linkEnd" data-id="${esc(l.id)}" data-name="${esc(l.other_name)}">Unlink</button></div>` : ""}</div></div>`).join("")}</div>` : `<p class="small">No linked companies yet.</p>`}
    ${adm ? `<details style="margin-top:8px"><summary class="small"><b>+ Link a company</b></summary><p class="small mut">Ask them for their company code (in their More tab).</p>
      <div class="grid g2"><div class="f"><label for="lkCode">Their company code</label><input type="text" id="lkCode" autocapitalize="characters" placeholder="e.g. 7F3A9C21"></div>
      <div class="f"><label for="lkRel">They are our</label><select id="lkRel">${REL.map(x => `<option value="${esc(x)}">${esc(cap(x))}</option>`).join("")}</select></div></div>
      <button class="btn p" data-pa="linkAsk">Send link request</button></details>` : ""}</div>`;
}
document.addEventListener("change", async e => {
  const t = e.target.closest("[data-pachg]"); if (!t) return;
  if (t.dataset.pachg === "setApprover") { if (await pcall("request_set_approver", {p_request: t.dataset.id, p_value: t.value}, "Updated who approves the permit")) reqSheet(reqById(t.dataset.id)); }
  if (t.dataset.pachg === "linkDefault") await pcall("link_set_permit_default", {p_link: t.dataset.id, p_value: t.value}, "Default saved for new requests");
});
document.addEventListener("click", async e => {
  const t = e.target.closest("[data-pa]"); if (!t) return;
  e.stopPropagation(); const id = t.dataset.id;
  switch (t.dataset.pa) {
    case "openReq": return reqSheet(reqById(id));
    case "newReq": return reqForm();
    case "sendReq": { const title = val("rq_title"); if (!title) return toast("Say what needs doing (required)");
      const rid = await pcall("request_create", {p_link: val("rq_link"), p_company: acct.companyId, p_title: title, p_details: val("rq_det"), p_site: val("rq_site"),
        p_equipment: val("rq_eq"), p_due: val("rq_due"), p_priority: val("rq_pri"), p_approver: val("rq_appr")}, "Job request sent");
      if (rid) close(); return; }
    case "acceptReq": { const r = reqById(id); if (!r) return;
      const w = {id: uid(), no: nextNo("workorders", "WO"), date: today(), type: "Job request", priority: r.priority || "Medium", equipmentId: val("rq_weq"), team: val("rq_team"),
        description: r.title + (r.details ? ". " + r.details : ""), tags: [r.other_name], requestId: r.id, client: r.other_name, site: r.site || ""};
      if (!(await pcall("request_decide", {p_request: r.id, p_accept: true, p_wo_no: w.no}, `Accepted as ${w.no}. The permit has gone to ${r.permit_approver === "requester" ? r.other_name + "'s HSE once you fill it in" : "your safety team"}.`))) return;
      r.status = "Accepted"; const p = newWorkOrder(w, "Accepted job request from " + r.other_name);
      if (p) { p.requestId = r.id; p.client = r.other_name; p.location = p.location || r.site || ""; save("ptws", p, "Linked to job request from " + r.other_name); }
      return reqSheet(reqById(id)); }
    case "declineReq": if (await pcall("request_decide", {p_request: id, p_accept: false, p_wo_no: ""}, "Declined")) close(); return;
    case "cancelReq": if (!confirm("Cancel this job request? The other company will see it as cancelled.")) return; if (await pcall("request_cancel", {p_request: id}, "Request cancelled")) reqSheet(reqById(id)); return;
    case "msgReq": { const body = val("rq_msg"); if (!body) return; if (await pcall("request_message", {p_request: id, p_body: body})) reqSheet(reqById(id)); return; }
    case "signReq": if (await pcall("request_sign", {p_request: id}, "Permit approved. They can start the work.")) reqSheet(reqById(id)); return;
    case "linkAsk": { const code = val("lkCode"); if (!code) return toast("Enter their company code");
      if (await pcall("link_request", {p_company: acct.companyId, p_code: code, p_relation: val("lkRel")}, "Link request sent. It shows once they accept.")) render(); return; }
    case "linkYes": if (await pcall("link_decide", {p_link: id, p_accept: true}, "Linked. You can now send each other job requests.")) render(); return;
    case "linkNo": if (await pcall("link_decide", {p_link: id, p_accept: false}, "Declined")) render(); return;
    case "linkEnd": if (!confirm(`Unlink from ${t.dataset.name}? Open job requests between you are cancelled. Your own work orders stay.`)) return; if (await pcall("link_end", {p_link: id}, "Unlinked")) render(); return;
  }
}, true);
// For automated tests only: read-only peek at state and a few sheets.
window.__riglog = {get S() { return S; }, get outbox() { return outbox.length; }, get reqQ() { return reqQ.length; }, ptwForm: id => ptwForm(S.ptws[id]), woForm: id => woForm(S.workorders[id]), reqSheet: id => reqSheet(reqById(id))};
(async () => {
  idb = await idbOpen(); blobDb = await blobOpen();
  (await idbAll()).forEach(([k, v]) => { const [t, id] = k.split("/"); if (S[t]) S[t][id] = v; });
  go(); connect();
  if (!window.claude && "serviceWorker" in navigator && location.protocol === "https:") {
    const hadSW = !!navigator.serviceWorker.controller; let reloaded = false;
    navigator.serviceWorker.addEventListener("controllerchange", () => { if (!hadSW || reloaded) return;
      const typing = needsAccount() || $("#sheet").classList.contains("on") || ["INPUT", "TEXTAREA", "SELECT"].includes((document.activeElement || {}).tagName);
      if (typing) return toast("A new version of RigLog is ready. It loads next time you open the app.");
      reloaded = true; location.reload(); });
    navigator.serviceWorker.register("sw.js", {updateViaCache: "none"}).then(r => r.update()).catch(() => {});
  }
})();

// ---------- company logo and colour (Owner only) ----------
// The Owner can add the company logo and pick a brand colour. RigLog suggests a colour taken from the logo.
// Only the accent (buttons, active tab, links) changes. Warning colours (overdue red, due-soon amber, OK green) never change.
const DEFAULT_ACC = "#185FA5", SAFETY_YELLOW = "#EF9F27";
let brandShown = false, brandDraft = null;
const hex2rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const rgb2hex = c => "#" + c.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("");
const relLum = h => { const [r, g, b] = hex2rgb(h).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; };
const contrast = (a, b) => { const x = relLum(a), y = relLum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
const mixTo = (h, to, t) => { const a = hex2rgb(h), b = hex2rgb(to); return rgb2hex(a.map((v, i) => v + (b[i] - v) * t)); };
// Darken (or lighten) the colour just enough to read against a background.
const readableOn = (h, bg, to) => { for (let t = 0; t <= 1; t += .05) { const c = mixTo(h, to, t); if (contrast(c, bg) >= 4.5) return c; } return to; };
function hueOf(h) { const [r, g, b] = hex2rgb(h).map(v => v / 255), mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  if (!d) return {h: 0, s: 0}; let hh = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; hh = (hh * 60 + 360) % 360;
  const l = (mx + mn) / 2; return {h: hh, s: d / (1 - Math.abs(2 * l - 1))}; }
function warnClash(h) { const {h: hh, s} = hueOf(h); if (s < .45) return "";
  if (hh < 12 || hh > 345) return "This is close to the red RigLog uses for overdue work. Warnings will stay labelled, but a deeper or lighter shade may be clearer.";
  if (hh > 100 && hh < 150) return "This is close to the green RigLog uses for work that is OK. Warnings will stay labelled, but another shade may be clearer.";
  return ""; }
function brandVars(c) {
  return {acc: c, accInk: contrast(c, "#ffffff") >= contrast(c, "#1a1a1a") ? "#ffffff" : "#1a1a1a",
    accDk: `light-dark(${readableOn(c, "#ffffff", "#000000")},${readableOn(c, "#181c21", "#ffffff")})`, accLt: `light-dark(${readableOn(c, "#ffffff", "#000000")},${readableOn(c, "#14181d", "#ffffff")})`};
}
const nameNudge = () => sb && acct && acct.companyId && nameProblem(me.name || acct.name) ? `<div class="card" style="margin-bottom:14px;display:flex;gap:12px;align-items:center;flex-wrap:wrap"><div style="flex:1;min-width:200px"><b>Add your full name</b><div class="small mut">RigLog now uses first and last names (like Caleb Memeh) so two people never share a name on sign-offs.</div></div><a class="btn p" href="#more">Update name</a></div>` : "";
const logoNudge = () => sb && acct && acct.role === "Owner" && acct.companyId && !acct.logo ? `<div class="card" style="margin-bottom:14px;display:flex;gap:12px;align-items:center;flex-wrap:wrap"><div style="flex:1;min-width:200px"><b>Add your company logo</b><div class="small mut">It shows at the top of RigLog for everyone in ${esc(acct.companyName)}.</div></div><button class="btn p" data-act="brand">Add logo</button></div>` : "";
// Colour: every company uses the standard blue (Gospel, 11 Dec). Only the logo is the company's own.
function applyMe() {
  const el = $("#meAv"); if (!el) return; const n = (acct && acct.userId) ? (me.name || acct.name || "") : "";
  el.hidden = !n; el.textContent = initials(n); el.title = n;
}
function applyBrand() { applyMe();
  const lg = document.querySelector(".top .logo"), want = acct && acct.logo ? acct.logo : "";
  if (lg && lg.dataset.logo !== want) { lg.dataset.logo = want; lg.innerHTML = want ? `<img src="${esc(want)}" alt="${esc(acct.companyName || "Company")} logo" class="colog">` : "<i></i>RigLog"; }
}
// Shrink the logo to 256 px and keep it as a small image so it shows offline.
async function logoData(file) {
  const bmp = await createImageBitmap(file), s = Math.min(1, 256 / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(bmp.width * s)); c.height = Math.max(1, Math.round(bmp.height * s));
  c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
  let url = c.toDataURL("image/png");
  if (url.length > 250000) { const w = document.createElement("canvas"); w.width = c.width; w.height = c.height; const x = w.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, w.width, w.height); x.drawImage(c, 0, 0); url = w.toDataURL("image/jpeg", .85); }
  return {url, colours: logoColours(c)};
}
// The main colours in a logo, most used first. Ignores white, black, greys and see-through parts.
function logoColours(c) {
  const s = Math.min(1, 64 / Math.max(c.width, c.height)), w = Math.max(1, Math.round(c.width * s)), h = Math.max(1, Math.round(c.height * s));
  const t = document.createElement("canvas"); t.width = w; t.height = h; const x = t.getContext("2d"); x.drawImage(c, 0, 0, w, h);
  const d = x.getImageData(0, 0, w, h).data, bins = {};
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 128) continue; const hx = rgb2hex([d[i], d[i + 1], d[i + 2]]), {h: hh, s: sat} = hueOf(hx), L = (Math.max(d[i], d[i + 1], d[i + 2]) + Math.min(d[i], d[i + 1], d[i + 2])) / 510;
    if (sat < .25 || L > .93 || L < .07) continue;
    const k = Math.round(hh / 15) % 24 + "-" + (L < .35 ? 0 : L < .65 ? 1 : 2); const b = bins[k] || (bins[k] = {n: 0, r: 0, g: 0, b: 0});
    b.n++; b.r += d[i]; b.g += d[i + 1]; b.b += d[i + 2];
  }
  const tot = Object.values(bins).reduce((a, b) => a + b.n, 0);
  return Object.values(bins).filter(b => b.n >= Math.max(3, tot * .05)).sort((a, b) => b.n - a.n).map(b => rgb2hex([b.r / b.n, b.g / b.n, b.b / b.n]))
    .filter((c, i, a) => a.findIndex(o => contrast(o, c) < 1.25 && Math.abs(hueOf(o).h - hueOf(c).h) < 20) === i).slice(0, 5);
}
function brandPreview(c, logo) {
  const v = brandVars(c || DEFAULT_ACC), clash = c ? warnClash(c) : "";
  return `<div class="bprev"><div class="bbar">${logo ? `<img src="${esc(logo)}" alt="" class="colog">` : `<span class="dia" style="background:${v.acc}"></span><b>RigLog</b>`}<span class="small" style="color:#5b6570">${esc(acct.companyName)}</span></div>
    <div class="btabs"><span style="color:${readableOn(v.acc, "#ffffff", "#000000")};border-color:${v.acc};font-weight:600">Today</span><span>Equipment</span><span>Work</span></div>
    <div style="padding:12px;display:flex;gap:8px;flex-wrap:wrap;align-items:center"><span class="btn" style="background:${v.acc};color:${v.accInk};border-color:${v.acc};pointer-events:none">Raise permit</span>
    <span class="pill r">Overdue</span><span class="pill a">Due soon</span><span class="pill g">OK</span></div></div>
    <p class="small mut">Overdue, due soon and OK keep their usual colours so warnings always look the same.</p>${clash ? `<p class="small" style="color:var(--amb)">${esc(clash)}</p>` : ""}`;
}
function brandSheet() {
  if (!acct || acct.role !== "Owner") return;
  if (!brandDraft) brandDraft = {logo: acct.logo || ""};
  const b = brandDraft, co = esc(acct.companyName), changed = b.logo !== (acct.logo || "");
  open(head(acct.logo ? "Company logo" : "Add your company logo") + `<p>${acct.logo ? `This is the ${co} logo everyone sees at the top of RigLog.` : `Would you like to add the ${co} logo? It shows at the top of every screen for everyone in ${co}.`}</p>
    ${b.logo ? `<p><img src="${esc(b.logo)}" alt="Company logo" style="max-height:96px;max-width:220px;object-fit:contain;background:#fff;border-radius:4px;padding:6px;border:1px solid var(--line)"></p>` : ""}
    <div class="row">${changed && b.logo ? `<button class="btn p" data-act="brSave">Save logo</button>` : ""}
      <button class="btn ${changed && b.logo ? "" : "p"}" data-act="brLogo">${b.logo ? "Choose a different logo" : "Add company logo"}</button>
      ${acct.logo ? `<button class="btn" data-act="brNoLogo">Remove logo</button>` : `<button class="btn" data-act="close">Not now</button>`}</div>
    <p class="small mut">A PNG with a see-through background looks best. Only you, the owner, can change this.</p><p class="small" id="brMsg"></p>`);
}
async function brandSave() {
  const b = brandDraft, msg = t => { const m = $("#brMsg"); if (m) m.textContent = t; };
  if (!online()) return msg("Needs signal to save. Try again when you're connected.");
  msg("Saving…");
  const r = await sb.rpc("set_company_brand", {p_company: acct.companyId, p_color: "", p_logo: b.logo || ""});
  if (r.error) return msg(r.error.message.includes("owner") ? "Only the owner can change the logo." : r.error.message);
  acct.brandColor = ""; acct.logo = b.logo || ""; acct.brandAsked = true; lsSet("acct", acct); brandDraft = null;
  close(); toast(acct.logo ? "Logo saved for everyone in " + acct.companyName : "Logo removed");
}
document.addEventListener("click", async e => {
  const t = e.target.closest("[data-act]"); if (!t) return;
  const a = t.dataset.act;
  if (a === "brand") { brandDraft = null; return brandSheet(); }
  if (a === "brNoLogo") { if (!confirm("Remove the company logo?")) return; brandDraft = {logo: ""}; return brandSave(); }
  if (a === "brSave") return brandSave();
  if (a === "brLogo") {
    const inp = document.createElement("input"); inp.type = "file"; inp.accept = "image/png,image/jpeg,image/webp,image/svg+xml";
    inp.onchange = async () => { const f = inp.files[0]; if (!f) return;
      try { const r = await logoData(f); brandDraft.logo = r.url; brandSheet(); }
      catch { const m = $("#brMsg"); if (m) m.textContent = "Could not read that image. Try a PNG or JPG."; } };
    inp.click();
  }
});

// ---------- people who joined with a personal email and wait for approval (Owner and Admins) ----------
async function loadWaiting() {
  const box = $("#waitBox"); if (!box || !sb || !acct || !acct.companyId || !isAdmin() || !online()) return;
  const {data, error} = await sb.rpc("waiting_members", {p_company: acct.companyId});
  if (error || !data || !data.length) { box.innerHTML = ""; return; }
  box.innerHTML = `<div class="card" style="margin-bottom:14px"><h3 style="margin-top:0">Waiting for approval</h3><p class="small mut">These people joined with a personal email. Approve only people you know.</p>
    <div class="list">${data.map(w => `<div class="item a"><div><div class="t">${esc(w.name || "(no name)")}</div><div class="m">${esc(w.email)}</div></div>
    <div class="end row"><button class="btn s p" data-act="wApprove" data-id="${esc(w.user_id)}">Approve</button><button class="btn s" data-act="wDecline" data-id="${esc(w.user_id)}" data-name="${esc(w.name || w.email)}">Decline</button></div></div>`).join("")}</div></div>`;
}
document.addEventListener("click", async e => {
  const t = e.target.closest("[data-act=wApprove],[data-act=wDecline]"); if (!t) return;
  const yes = t.dataset.act === "wApprove"; linkNote = null;
  if (!yes && !confirm(`Decline ${t.dataset.name}? They won't get access.`)) return;
  t.disabled = true;
  const r = await sb.rpc("approve_member", {p_company: acct.companyId, p_user: t.dataset.id, p_approve: yes});
  toast(r.error ? r.error.message : yes ? "Approved. They can now pick their team." : "Declined");
  loadWaiting(); loadPeople(); if (view === "more") vTeamLoad();
});

// ---------- links in approval emails: ?approve=<member|team|action>.<id> ----------
// Opens Today at the request. If it was already approved or declined, says so.
let linkNote = null, linkBusy = false;
try { const a = new URLSearchParams(location.search).get("approve");
  if (a) { sessionStorage.setItem("riglog:approveLink", a); history.replaceState(null, "", location.pathname + (location.hash || "#dashboard")); } } catch {}
addEventListener("hashchange", () => { if (!location.hash.startsWith("#dashboard")) linkNote = null; });
const linkBanner = () => { const n = linkNote; if (!n) return "";
  return `<div class="aumsg on ${n.waiting ? "info" : "ok"}" style="margin-bottom:14px">${esc(n.text)}</div>`; };
async function openApproveLink() {
  let v = null; try { v = sessionStorage.getItem("riglog:approveLink"); } catch {}
  if (!v || !sb || !online() || linkBusy) return;
  linkBusy = true;
  const [kind, ref] = v.split(".");
  const box = {member: "#waitBox", team: "#reqBox", action: "#apprBox"}[kind]; if (!box || !ref) return;
  const r = await sb.rpc("request_status", {p_kind: kind, p_ref: ref});
  const row = r.data && r.data[0];
  if (!row || !row.waiting) linkNote = {waiting: false, text: row && row.handled_by ? `This request has already been handled by ${row.handled_by}. Nothing more to do.` : "This request has already been handled. Nothing more to do."};
  else linkNote = {waiting: true, text: "Here's the request from your email. Approve or decline it below."};
  try { sessionStorage.removeItem("riglog:approveLink"); } catch {}
  linkBusy = false; brandShown = true;   // don't cover the request with the logo prompt this time
  if (view !== "dashboard") location.hash = "#dashboard"; else render();
  if (row && row.waiting) setTimeout(() => { const b = $(box); if (b) { b.scrollIntoView({block: "center"}); b.classList.add("flash"); setTimeout(() => b.classList.remove("flash"), 2500); } }, 900);
}
}
