// In-memory stand-in for supabase-js, shared across tabs via a server-side store exposed at window.__STORE (injected per page).
(function () {
  const store = window.__SB;   // {users:{email:{id,pw}}, companies:[], members:[], records:[]}
  let session = JSON.parse(localStorage.getItem("mock-session") || "null"); const subs = [];
  const uid = () => session && session.user.id;
  const ok = data => ({data, error: null}), err = (message, code) => ({data: null, error: {message, code}});
  const offline = () => !navigator.onLine || window.__SB_DOWN;
  const isMember = c => store.members.some(m => m.company_id === c && m.user_id === uid() && m.approved !== false);
  function q(table) {
    const f = []; let lim = 1e9, ord = null, mode = "select", payload = null, sel = "";
    const api = {
      select(s) { sel = s; return api; }, eq(k, v) { f.push(r => r[k] === v); return api; }, in(k, vs) { f.push(r => vs.includes(r[k])); return api; }, gt(k, v) { f.push(r => r[k] > v); return api; },
      order(k) { ord = k; return api; }, limit(n) { lim = n; return api; },
      upsert(row) { mode = "upsert"; payload = row; return api; }, update(p) { mode = "update"; payload = p; return api; },
      then(res, rej) { return Promise.resolve(run()).then(res, rej); }
    };
    function run() {
      if (offline()) throw new TypeError("Failed to fetch");
      if (!uid()) return err("permission denied", "42501");
      // simulate a database that hasn't had the newer migrations: window.__oldCols = ["approved","brand_color",...]
      const miss = (window.__oldCols || []).find(c => sel.split(/[,()]/).includes(c));
      if (miss) return err(`column ${table}.${miss} does not exist`, "42703");
      if (table === "records") {
        if (mode === "upsert") {
          if (!isMember(payload.company_id)) return err('new row violates row-level security policy for table "records"', "42501");
          const i = store.records.findIndex(r => r.company_id === payload.company_id && r.kind === payload.kind && r.id === payload.id);
          const row = Object.assign({}, payload, {server_at: new Date(Date.now() + (store.tick = (store.tick || 0) + 1)).toISOString(), updated_by: uid()});
          if (i < 0) store.records.push(row); else if (payload.updated_at >= store.records[i].updated_at) store.records[i] = row;
          return ok(null);
        }
        let rows = store.records.filter(r => isMember(r.company_id)).filter(r => f.every(fn => fn(r)));
        if (ord) rows.sort((a, b) => a[ord] < b[ord] ? -1 : 1);
        return ok(JSON.parse(JSON.stringify(rows.slice(0, lim))));
      }
      if (table === "approvals") {
        store.approvals = store.approvals || [];
        const me = c => store.members.find(x => x.company_id === c && x.user_id === uid());
        let rows = store.approvals.filter(a => a.requested_by === uid() || (me(a.company_id) && ["Owner","Admin"].includes(me(a.company_id).role))).filter(r => f.every(fn => fn(r)));
        if (ord) rows.sort((a, b) => a[ord] < b[ord] ? -1 : 1);
        return ok(JSON.parse(JSON.stringify(rows)));
      }
      if (table === "team_requests") {
        store.team_requests = store.team_requests || [];
        const me = m => store.members.find(x => x.company_id === m.company_id && x.user_id === uid());
        let rows = store.team_requests.filter(r => r.user_id === uid() || (me(r) && (["Owner","Admin"].includes(me(r).role) || (me(r).team === r.team && me(r).team_lead)))).filter(r => f.every(fn => fn(r)));
        return ok(JSON.parse(JSON.stringify(rows.slice(0, lim))));
      }
      if (table === "members") {
        if (mode === "update") { const mine = store.members.filter(m => m.user_id === uid()).filter(m => f.every(fn => fn(m)));
          if (!window.__noNameRules) for (const m of mine) { const nm = (payload.name || "").trim().replace(/\s+/g, " "); if (!/^\S{2,}( \S+)* \S{2,}$/.test(nm)) return err("full name needed: enter your first and last name, like Caleb Memeh");
            if (store.members.some(o => o.company_id === m.company_id && o.user_id !== uid() && (o.name || "").toLowerCase() === nm.toLowerCase())) return err("name taken: someone in this company is already called " + nm); }
          mine.forEach(m => Object.assign(m, {name: (payload.name || "").trim().replace(/\s+/g, " ")})); return ok(null); }
        let rows = store.members.filter(m => isMember(m.company_id) || m.user_id === uid()).filter(r => f.every(fn => fn(r)));
        rows = rows.map(m => Object.assign({}, m, {companies: store.companies.find(c => c.id === m.company_id)}));
        return ok(JSON.parse(JSON.stringify(rows.slice(0, lim))));
      }
    }
    return api;
  }
  const canSeeFile = path => { const [co, tm] = path.split("/"); const m = store.members.find(x => x.company_id === co && x.user_id === uid()); return !!m && (tm === "_none" || m.team === tm || ["Owner","Admin","Rig Manager","Company Man"].includes(m.role)); };
  const storage = {from: () => ({
    async upload(path, blob) { if (offline()) throw new TypeError("Failed to fetch"); if (!uid()) return err("not signed in"); if (!canSeeFile(path)) return err("new row violates row-level security policy");
      const url = await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(blob); }); store.files = store.files || {}; store.files[path] = url; return ok({path}); },
    async createSignedUrl(path) { if (!canSeeFile(path) || !(store.files || {})[path]) return err("Object not found"); return ok({signedUrl: store.files[path]}); }
  })};
  window.supabase = {createClient: () => ({ storage,
    auth: {
      async getSession() { return {data: {session}}; },
      onAuthStateChange(cb) { subs.push(cb); },
      async signUp({email, password}) { if (offline()) throw new TypeError("Failed to fetch"); if (store.users[email]) return err("User already registered"); store.users[email] = {id: crypto.randomUUID(), pw: password}; session = {user: {id: store.users[email].id, email}}; localStorage.setItem("mock-session", JSON.stringify(session)); return {data: {session}, error: null}; },
      async signInWithPassword({email, password}) { if (window.__hang) await new Promise(() => {}); if (offline()) throw new TypeError("Failed to fetch"); const u = store.users[email]; if (!u || u.pw !== password) return err("Invalid login credentials"); session = {user: {id: u.id, email}}; localStorage.setItem("mock-session", JSON.stringify(session)); return {data: {session}, error: null}; },
      async signOut() { session = null; localStorage.removeItem("mock-session"); subs.forEach(cb => cb("SIGNED_OUT", null)); return {error: null}; },
      async resetPasswordForEmail() { return {error: null}; }
    },
    from: q,
    async rpc(fn, a) {
      if (offline()) throw new TypeError("Failed to fetch");
      const nameBad = (cid, nm) => { nm = (nm || "").trim().replace(/\s+/g, " "); if (!/^\S{2,}( \S+)* \S{2,}$/.test(nm)) return "full name needed: enter your first and last name, like Caleb Memeh";
        if (cid && store.members.some(m => m.company_id === cid && m.user_id !== uid() && (m.name || "").toLowerCase() === nm.toLowerCase())) return "name taken: someone in this company is already called " + nm; return ""; };
      if ((fn === "create_company" || fn === "join_company") && !window.__noNameRules) { const cid = fn === "join_company" ? (store.companies.find(c => c.join_code === (a.p_code || "").trim().toUpperCase()) || {}).id : null; const e2 = nameBad(cid, a.p_member_name); if (e2) return err(e2); }
      if (fn === "create_company") { const dom = (session.user.email.split("@")[1] || "").toLowerCase(); if (window.__oldCreateRule && ["gmail.com","yahoo.com","outlook.com","hotmail.com","icloud.com"].includes(dom)) return err("use your company email to create a company"); }
      if (fn === "create_company") { const c = {id: crypto.randomUUID(), name: a.p_name, join_code: Math.random().toString(16).slice(2, 10).toUpperCase(), email_domain: /^(gmail|yahoo|hotmail|outlook)\./.test(session.user.email.split("@")[1]) ? null : session.user.email.split("@")[1].toLowerCase(), join_policy: "approve_personal", extra_domains: []}; store.companies.push(c); store.members.push({company_id: c.id, user_id: uid(), name: a.p_member_name, role: "Owner"}); return ok(c); }
      const staffOf = c => { const d = (session.user.email.split("@")[1] || "").toLowerCase(); return d === c.email_domain || (c.extra_domains || []).includes(d); };
      if (fn === "company_by_code") { const c = store.companies.find(c => c.join_code === a.p_code.trim().toUpperCase()); if (!c) return err("join code not found"); return ok([{name: c.name, domain: c.email_domain, staff: staffOf(c), allowed: staffOf(c) || c.join_policy !== "company_only"}]); }
      if (fn === "join_company") { const c = store.companies.find(c => c.join_code === a.p_code.trim().toUpperCase()); if (!c) return err("join code not found");
        if (!staffOf(c) && c.join_policy === "company_only") return err(`company email only: ${c.name} accepts only @${c.email_domain} emails`);
        store.members.push({company_id: c.id, user_id: uid(), name: a.p_member_name, role: "Technician", approved: staffOf(c), email: session.user.email}); return ok(c.id); }
      if (fn === "set_join_rules") { const c = store.companies.find(c => c.id === a.p_company); if (!store.members.some(m => m.company_id === c.id && m.user_id === uid() && m.role === "Owner")) return err("only the owner can change who can join");
        const ds = a.p_domains.map(d => d.toLowerCase().replace(/^[\s@]+|\s+$/g, "")).filter(Boolean); if (ds.some(d => ["gmail.com","yahoo.com"].includes(d))) return err(ds.find(d => ["gmail.com","yahoo.com"].includes(d)) + " is a personal email service, not a company domain");
        c.join_policy = a.p_policy; c.extra_domains = ds; return ok(null); }
      const owner = c => store.members.some(m => m.company_id === c && m.user_id === uid() && m.role === "Owner");
      const adm = c => store.members.some(m => m.company_id === c && m.user_id === uid() && ["Owner","Admin"].includes(m.role));
      if (fn === "request_status") { if (a.p_kind === "member") { const t = store.members.find(m => m.user_id === a.p_ref && adm(m.company_id)); return ok(t ? [{waiting: t.approved === false, company_id: t.company_id, handled_by: null}] : []); }
        if (a.p_kind === "team") { const t = (store.team_requests || []).find(r => r.id === a.p_ref); return ok(t ? [{waiting: t.status === "pending", company_id: t.company_id, handled_by: null}] : []); }
        if (a.p_kind === "action") { const t = (store.approvals || []).find(r => r.id === a.p_ref); return ok(t ? [{waiting: t.status === "pending", company_id: t.company_id, handled_by: t.decided_name || null}] : []); } return ok([]); }
      if (fn === "waiting_members") { if (!adm(a.p_company)) return ok([]); return ok(store.members.filter(m => m.company_id === a.p_company && m.approved === false).map(m => ({user_id: m.user_id, name: m.name, email: m.email}))); }
      if (fn === "approve_member") { if (!adm(a.p_company)) return err("only the owner or an admin can approve people"); const t = store.members.find(m => m.company_id === a.p_company && m.user_id === a.p_user && m.approved === false); if (!t) return err("nobody waiting with that id");
        if (a.p_approve) t.approved = true; else store.members = store.members.filter(m => m !== t); return ok(null); }
      const mustHand = (c, u) => { const m = store.members.find(x => x.company_id === c && x.user_id === u); return !!(m && m.team_lead && store.members.some(x => x.company_id === c && x.team === m.team && x.user_id !== u)); };
      const roleOf = (c, u) => (store.members.find(m => m.company_id === c && m.user_id === u) || {}).role;
      if (fn === "remove_member") { if (mustHand(a.p_company, a.p_user)) return err("make someone else team lead before removing this person"); if (!adm(a.p_company) || (!owner(a.p_company) && ["Owner","Admin"].includes(roleOf(a.p_company, a.p_user)))) return err("only the owner or an admin can remove people"); store.members = store.members.filter(m => !(m.company_id === a.p_company && m.user_id === a.p_user)); return ok(null); }
      if (fn === "transfer_ownership") { if (!owner(a.p_company)) return err("only the company owner can transfer ownership"); store.members.find(m => m.company_id === a.p_company && m.user_id === a.p_new_owner).role = "Owner"; store.members.find(m => m.company_id === a.p_company && m.user_id === uid()).role = a.p_my_new_role; return ok(null); }
      if (fn === "leave_company") { if (mustHand(a.p_company, uid())) return err("hand over team lead before leaving"); const others = store.members.filter(m => m.company_id === a.p_company && m.user_id !== uid()); if (owner(a.p_company) && others.length && !others.some(m => m.role === "Owner")) return err("transfer ownership before leaving"); store.members = store.members.filter(m => !(m.company_id === a.p_company && m.user_id === uid())); return ok(null); }
      if (fn === "set_company_brand") { if (!owner(a.p_company)) return err("Only the owner can change the company logo and colour"); const c = store.companies.find(c => c.id === a.p_company); Object.assign(c, {brand_color: a.p_color || null, logo: a.p_logo || null, brand_asked: true}); return ok(null); }
      if (fn === "delete_company") { if (!owner(a.p_company)) return err("only owner"); const c = store.companies.find(c => c.id === a.p_company); if (c.name.toLowerCase() !== a.p_confirm_name.trim().toLowerCase()) return err("company name does not match"); store.companies = store.companies.filter(x => x.id !== c.id); store.members = store.members.filter(m => m.company_id !== c.id); store.records = store.records.filter(r => r.company_id !== c.id); return ok(null); }
      store.team_codes = store.team_codes || []; store.team_requests = store.team_requests || [];
      const meIn = c => store.members.find(m => m.company_id === c && m.user_id === uid());
      const isLead = (c, t) => { const m = meIn(c); return m && m.team === t && m.team_lead; };
      const isSup = (c, t) => { const m = meIn(c); return m && m.team === t && (m.team_lead || m.role === "Supervisor"); };
      if (fn === "remove_from_team") { const m = store.members.find(x => x.company_id === a.p_company && x.user_id === a.p_user); if (!m || !m.team) return err("this person is not in a team");
        if (!(adm(a.p_company) || isSup(a.p_company, m.team))) return err("only the team's supervisor, an admin or the owner can remove people from the team"); if (m.team_lead) return err("the team lead can't be removed: hand over team lead first");
        m.team = null; m.team_lead = false; return ok(null); }
      const codeOf = (c, t) => { let x = store.team_codes.find(z => z.company_id === c && z.team === t); if (!x) { x = {company_id: c, team: t, code: Math.random().toString(16).slice(2, 8).toUpperCase()}; store.team_codes.push(x); } return x.code; };
      if (fn === "create_team") { if (mustHand(a.p_company, uid())) return err("hand over team lead before changing team"); if (!meIn(a.p_company)) return err("not a member"); if (store.team_codes.some(z => z.company_id === a.p_company && z.team === a.p_team) && !owner(a.p_company)) return err("this team already exists: ask its lead for the code"); const c = codeOf(a.p_company, a.p_team); Object.assign(meIn(a.p_company), {team: a.p_team, team_lead: true}); return ok(c); }
      if (fn === "team_code") { if (!(adm(a.p_company) || isSup(a.p_company, a.p_team))) return err("only the team lead or owner can see the team code"); return ok(codeOf(a.p_company, a.p_team)); }
      if (fn === "join_team") { const cur = (meIn(a.p_company) || {}).team, tx = store.team_codes.find(z => z.company_id === a.p_company && z.code === a.p_code.trim().toUpperCase()); if (tx && tx.team !== cur && mustHand(a.p_company, uid())) return err("hand over team lead before changing team"); const x = store.team_codes.find(z => z.company_id === a.p_company && z.code === a.p_code.trim().toUpperCase()); if (!x) return err("team code not found"); Object.assign(meIn(a.p_company), {team: x.team, team_lead: false}); return ok(x.team); }
      if (fn === "request_team") { if (mustHand(a.p_company, uid())) return err("hand over team lead before changing team"); store.team_requests.push({id: crypto.randomUUID(), company_id: a.p_company, team: a.p_team, user_id: uid(), name: meIn(a.p_company).name, message: a.p_message || "", status: "pending", created_at: new Date().toISOString()}); return ok(null); }
      if (fn === "decide_request") { const r = store.team_requests.find(x => x.id === a.p_request); if (!(adm(r.company_id) || isSup(r.company_id, r.team))) return err("only the team lead or owner can decide"); r.status = a.p_approve ? "approved" : "declined"; if (a.p_approve) Object.assign(store.members.find(m => m.company_id === r.company_id && m.user_id === r.user_id), {team: r.team, team_lead: false}); return ok(null); }
      if (fn === "set_member_team") { if (!adm(a.p_company)) return err("only owner"); const m = store.members.find(x => x.company_id === a.p_company && x.user_id === a.p_user); const nt = a.p_team || null;
        if (m.team_lead && m.team !== nt && store.members.some(x => x.company_id === a.p_company && x.team === m.team && x.user_id !== m.user_id)) return err("hand over team lead before moving this person");
        if (m.team !== nt) { m.team = nt; m.team_lead = !!nt && !store.members.some(x => x.company_id === a.p_company && x.team === nt && x.team_lead && x !== m); } return ok(null); }
      if (fn === "transfer_team_lead") { const m = store.members.find(x => x.company_id === a.p_company && x.user_id === a.p_new_lead); if (!m || !m.team) return err("that person is not in a team yet"); if (!(adm(a.p_company) || isLead(a.p_company, m.team))) return err("only the team lead, an admin or the owner can hand over team lead"); store.members.filter(x => x.company_id === a.p_company && x.team === m.team).forEach(x => x.team_lead = x.user_id === a.p_new_lead); return ok(null); }
      store.approvals = store.approvals || [];
      const isAdmRole = c => ["Owner","Admin"].includes(roleOf(c, uid()));
      if (fn === "request_action") { const me = meIn(a.p_company);
        if (a.p_action === "remove_member" && !isAdmRole(a.p_company)) return err("only the owner or an admin can remove people");
        if (a.p_action === "remove_member" && mustHand(a.p_company, a.p_target)) return err("make someone else team lead before removing this person");
        if (a.p_action === "remove_site" && !(isAdmRole(a.p_company) || me.team_lead)) return err("only team leads, admins or the owner can ask to remove a site");
        if (store.approvals.some(x => x.company_id === a.p_company && x.action === a.p_action && x.target === a.p_target && x.status === "pending")) return err("already waiting for approval");
        const others = store.members.filter(m => m.company_id === a.p_company && ["Owner","Admin"].includes(m.role) && m.user_id !== uid()).length;
        if (isAdmRole(a.p_company) && !others) { if (a.p_action === "remove_member") store.members = store.members.filter(m => !(m.company_id === a.p_company && m.user_id === a.p_target)); return ok("done"); }
        const id = crypto.randomUUID(); store.approvals.push({id, company_id: a.p_company, action: a.p_action, target: a.p_target, target_name: a.p_target_name, details: a.p_details || {}, requested_by: uid(), requested_name: me.name, status: "pending", created_at: new Date().toISOString()}); return ok(id); }
      if (fn === "decide_action") { const x = store.approvals.find(y => y.id === a.p_id); if (!isAdmRole(x.company_id)) return err("only an admin or the owner can approve"); if (x.requested_by === uid()) return err("someone else must approve your own request");
        if (!a.p_approve) { x.status = "declined"; return ok("declined"); }
        if (x.action === "remove_member") { store.members = store.members.filter(m => !(m.company_id === x.company_id && m.user_id === x.target)); x.status = "done"; return ok("done"); }
        x.status = "approved"; return ok("approved"); }
      if (fn === "finish_action") { const x = store.approvals.find(y => y.id === a.p_id); if (x && x.status === "approved") x.status = "done"; return ok(null); }
      if (fn === "set_member_role") { const me = store.members.find(m => m.company_id === a.p_company && m.user_id === uid()); if (!me || !["Owner","Admin"].includes(me.role)) return err("only the owner or an admin can change roles"); if (me.role === "Admin" && (["Owner","Admin"].includes(roleOf(a.p_company, a.p_user)) || a.p_role === "Admin")) return err("only the owner can manage admins"); store.members.find(m => m.user_id === a.p_user).role = a.p_role; return ok(null); }
    }
  })};
})();
