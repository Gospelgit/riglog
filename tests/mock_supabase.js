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

      // ---- partners (migration 019) ----
      store.links = store.links || []; store.jreqs = store.jreqs || []; store.rmsgs = store.rmsgs || [];
      if (window.__no019 && /^(partner_overview|link_|request_(create|decide|update|set_approver|sign|cancel|message))/.test(fn)) return err("Could not find the function public." + fn + " in the schema cache", "PGRST202");
      const mem = c => store.members.find(m => m.company_id === c && m.user_id === uid() && m.approved !== false);
      const canAs = c => { const m = mem(c); return !!m && (["Owner","Admin","Supervisor","Rig Manager","Company Man"].includes(m.role) || m.team_lead); };
      const safe = c => { const m = mem(c); if (!m) return false; if (m.role === "HSE Officer") return true; const d = store.records.find(r => r.company_id === c && r.kind === "departments" && r.id === m.team && !r.deleted); return !!d && /\b(hse|hsse|qhse|safety)\b/i.test((d.data || {}).name || ""); };
      const coName = c => (store.companies.find(x => x.id === c) || {}).name;
      const inv = {contractor: "client", client: "contractor", supplier: "customer", customer: "supplier", subcontractor: "main contractor", "main contractor": "subcontractor"};
      const myName = c => (mem(c) || {}).name || "";
      const R = id => store.jreqs.find(r => r.id === id);
      const now = () => new Date(Date.now() + (store.tick = (store.tick || 0) + 1)).toISOString();
      if (fn === "link_request") { if (!adm(a.p_company)) return err("only the owner or an admin can link companies"); const o = store.companies.find(c => c.join_code === (a.p_code || "").trim().toUpperCase()); if (!o) return err("no company has that code"); if (o.id === a.p_company) return err("that is your own company code");
        if (store.links.some(l => ["pending","active"].includes(l.status) && ((l.from_company === a.p_company && l.to_company === o.id) || (l.from_company === o.id && l.to_company === a.p_company)))) return err("you are already linked with this company, or a request is waiting");
        const id = crypto.randomUUID(); store.links.push({id, from_company: a.p_company, to_company: o.id, relation: a.p_relation, status: "pending", permit_default: "requester", created_at: now()}); return ok(id); }
      if (fn === "link_decide") { const l = store.links.find(x => x.id === a.p_link); if (!l || l.status !== "pending") return err("link request not found"); if (!adm(l.to_company)) return err("only the owner or an admin can accept a link"); l.status = a.p_accept ? "active" : "declined"; return ok(null); }
      if (fn === "link_end") { const l = store.links.find(x => x.id === a.p_link); if (!l) return err("link not found"); if (!(adm(l.from_company) || adm(l.to_company))) return err("only the owner or an admin can end a link"); l.status = "ended"; store.jreqs.filter(r => r.link_id === l.id && ["Requested","Accepted","In progress"].includes(r.status)).forEach(r => { r.status = "Cancelled"; r.updated_at = now(); }); return ok(null); }
      if (fn === "link_set_permit_default") { const l = store.links.find(x => x.id === a.p_link); if (!l || l.status !== "active") return err("link not found"); if (!(adm(l.from_company) || adm(l.to_company))) return err("only the owner or an admin can change this"); l.permit_default = a.p_value; return ok(null); }
      if (fn === "request_create") { const l = store.links.find(x => x.id === a.p_link && x.status === "active"); if (!l) return err("you are not linked with that company"); if (![l.from_company, l.to_company].includes(a.p_company)) return err("not your link");
        if (!canAs(a.p_company)) return err("only a supervisor, team lead or manager can send job requests"); if (!(a.p_title || "").trim()) return err("give the job a title");
        const id = crypto.randomUUID(); store.jreqs.push({id, link_id: l.id, from_company: a.p_company, to_company: a.p_company === l.from_company ? l.to_company : l.from_company, title: a.p_title.trim(), details: a.p_details || "", site: a.p_site || "", equipment: a.p_equipment || "", due: a.p_due || "", priority: a.p_priority || "Medium", status: "Requested", permit_approver: a.p_approver || l.permit_default, permit: null, sig_requester: null, sig_receiver: null, wo_no: "", created_by_name: myName(a.p_company), created_at: now(), updated_at: now()}); return ok(id); }
      if (fn === "request_decide") { const r = R(a.p_request); if (!r || r.status !== "Requested") return err("request not found or already decided"); if (!canAs(r.to_company)) return err("only a supervisor, team lead or manager can accept job requests"); r.status = a.p_accept ? "Accepted" : "Declined"; r.wo_no = a.p_wo_no || ""; r.updated_at = now(); return ok(null); }
      if (fn === "request_update") { const r = R(a.p_request); if (!r) return err("request not found"); if (!mem(r.to_company)) return err("only the company doing the job can update it"); if (["Requested","Declined","Cancelled"].includes(r.status)) return err("this request is not active"); if (a.p_status) r.status = a.p_status; if (a.p_permit) r.permit = a.p_permit; r.updated_at = now(); return ok(null); }
      if (fn === "request_set_approver") { const r = R(a.p_request); if (!r) return err("request not found"); if (!(canAs(r.from_company) || canAs(r.to_company))) return err("only a supervisor, team lead or manager can change who approves the permit"); const apd = r.permit_approver === "requester" ? !!r.sig_requester : r.permit_approver === "receiver" ? !!r.sig_receiver : !!(r.sig_requester && r.sig_receiver); if (apd) return err("the permit is already approved, so who approves it can't change"); r.permit_approver = a.p_value; if (a.p_value === "receiver") r.sig_requester = null; if (a.p_value === "requester") r.sig_receiver = null; const cid = mem(r.from_company) ? r.from_company : r.to_company; store.rmsgs.push({id: crypto.randomUUID(), request_id: r.id, company_id: cid, author_name: myName(cid), body: "Changed who approves the permit", at: now()}); r.updated_at = now(); return ok(null); }
      if (fn === "request_sign") { const r = R(a.p_request); if (!r) return err("request not found"); if (!["Accepted","In progress"].includes(r.status)) return err("this request has no permit waiting"); if (!r.permit || !(r.permit.types || []).length) return err("the permit has no permit type yet");
        let side = null; if (["requester","both"].includes(r.permit_approver) && safe(r.from_company) && !r.sig_requester) side = "requester"; else if (["receiver","both"].includes(r.permit_approver) && safe(r.to_company) && !r.sig_receiver) side = "receiver"; if (!side) return err("only the safety team of the approving company can sign this permit");
        const c = side === "requester" ? r.from_company : r.to_company; r["sig_" + side] = {name: myName(c), company: coName(c), at: now()}; r.updated_at = now(); return ok(side); }
      if (fn === "request_cancel") { const r = R(a.p_request); if (!r) return err("request not found"); if (!canAs(r.from_company)) return err("only the requesting company can cancel"); if (!["Requested","Accepted","In progress"].includes(r.status)) return err("this request can no longer be cancelled"); r.status = "Cancelled"; r.updated_at = now(); return ok(null); }
      if (fn === "request_message") { const r = R(a.p_request); if (!r) return err("request not found"); const cid = mem(r.from_company) ? r.from_company : mem(r.to_company) ? r.to_company : null; if (!cid) return err("not your request"); store.rmsgs.push({id: crypto.randomUUID(), request_id: r.id, company_id: cid, author_name: myName(cid), body: a.p_body.trim(), at: now()}); r.updated_at = now(); return ok(null); }
      if (fn === "partner_overview") { const c = a.p_company; if (!mem(c)) return err("not a member of this company");
        const links = store.links.filter(l => (l.from_company === c || l.to_company === c) && ["pending","active"].includes(l.status)).map(l => ({id: l.id, status: l.status, permit_default: l.permit_default, outgoing: l.from_company === c, other_id: l.from_company === c ? l.to_company : l.from_company, other_name: coName(l.from_company === c ? l.to_company : l.from_company), relation: l.from_company === c ? l.relation : inv[l.relation], created_at: l.created_at}));
        const requests = store.jreqs.filter(r => r.from_company === c || r.to_company === c).sort((x, y) => x.updated_at < y.updated_at ? 1 : -1).map(r => Object.assign(JSON.parse(JSON.stringify(r)), {outgoing: r.from_company === c, other_name: coName(r.from_company === c ? r.to_company : r.from_company),
          messages: store.rmsgs.filter(m => m.request_id === r.id).map(m => ({id: m.id, mine: m.company_id === c, author_name: m.author_name, company: coName(m.company_id), body: m.body, at: m.at}))}));
        return ok(JSON.parse(JSON.stringify({links, requests}))); }
      if (fn === "set_member_role") { const me = store.members.find(m => m.company_id === a.p_company && m.user_id === uid()); if (!me || !["Owner","Admin"].includes(me.role)) return err("only the owner or an admin can change roles"); if (me.role === "Admin" && (["Owner","Admin"].includes(roleOf(a.p_company, a.p_user)) || a.p_role === "Admin")) return err("only the owner can manage admins"); store.members.find(m => m.user_id === a.p_user).role = a.p_role; return ok(null); }
    }
  })};
})();
