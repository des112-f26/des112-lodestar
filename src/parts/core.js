class Component extends DCLogic {
  state = this.initialState();

  R = { fig: 300, face: 214, hit: 292 };
  MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  FULLMON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  MONTHS = ['JANUARY', 'FEBRUARY', 'MARCH', 'APRIL', 'MAY', 'JUNE', 'JULY', 'AUGUST', 'SEPTEMBER', 'OCTOBER', 'NOVEMBER', 'DECEMBER'];
  ROMAN = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
  WEEK = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

  cv = null; ctx = null; glcv = null; gl = null; G3 = null; labelsEl = null; raf = 0; bg = null; bgKey = ''; wheelHost = null; drift = 0;
  W = 0; H = 0; dpr = 1;
  cam = { x: 0, y: 0, z: 0.7, sp: 0 };
  fitZ = 0.7; fitC = [0, 0]; fitted = false; userMoved = false;
  zoomTarget = null; tween = null;
  qRest = null; q = null; yaw = 0; pitch = 0; figTween = null; turnV = [0, 0]; dragAcc = [0, 0]; sway = 0; figMat = null;
  rings = { y: null, p: 0, wy: 0, wp: 0, h: 0, b: 0, vh: 0, vb: 0 }; gimH = 0; gimB = 0;
  ptrs = new Map(); gesture = null; hover = null; gz = null;
  geo = {}; layoutKey = ''; scr = [];
  sky = null;
  last = 0; idleAt = 0;
  fx = []; shoot = null; nextShoot = 5000; wishes = [];
  regoal = null; popId = null; popN = 0; introOn = false; guideAfter = false; lean = [0, 0]; ptrAt = null; dialEl = null; dialDrag = null;
  GUESS = [15, 25, 30, 45, 60, 90];
  cw = {}; fontState = ''; dialAt = 0; dialFonts = false;
  nodesAt = 0; markNodes = []; starNodes = [];
  timers = []; tickTimer = null;
  born = {}; bornStep = {}; enterLock = 0; hintAt = 0;
  lastZoomAt = 0; lastZoomPt = null;
  reduce = false; canStore = false; arcT = 0;
  pendingOpen = null; pendingFit = false; imported = false; errShown = false; reframe = false;
  finish = 'cosmic'; backdrop = 'clock'; panV = [0, 0]; movedAt = 0;
  zone = 'home'; hold = null; slideAt = -1e9;
  // the start of a goal: the sundial's soul, its spin, the burst, and the constellation view it opens onto
  inSpace = false; cine = null; parts = []; warpAt = -1e9; flashAt = -1e9; flashPeak = 0.95;
  neb = {}; nebUntil = 0; dprCap = 2; labelGen = 0;
  flares = { k: 0, todo: 0, at: 0, last: -1, ready: false }; flare = null; nextFlare = null;
  CS = 0.52; // the clock's size on the board: the goals are the main thing, the clock a centrepiece
  hintUntil = 0;
  figScale = 1; bgA = 1; soul = 0; spinYaw = 0; spinH = 0; spinB = 0; bgRot = 0; bgOmega = 0; labelA = 1; newGid = ''; newUntil = 0;
  _off = 0; _offAt = 0; _fmt = null;

  initialState() {
    return {
      goals: [], nextId: 1, loaded: false,
      panel: null, activeId: null,
      nTitle: '', nWhy: '', nStart: '', nStops: [{ id: 1, name: '', kind: 'finish', hours: '' }, { id: 2, name: '', kind: 'finish', hours: '' }, { id: 3, name: '', kind: 'finish', hours: '' }], nNext: 4, nErr: '',
      newStop: '', newKind: 'finish', newHours: '', pastOpen: false, pWhat: '', pGuess: '', pActual: '', pErr: '', delAsk: false,
      bGoal: '', bWhat: '', bStop: '', bGuess: '', bErr: '',
      session: null, result: null, celebrate: null,
      toast: '', toastKey: 0, flashOn: false, flashKey: 0, fx: 0, fy: 0,
      tick: 0, space: false, cineOn: false, guide: false, nPick: false, zone: 'home', ping: 0, intro: false, introOut: false
    };
  }

  // ---------- small helpers ----------
  rid() { return Math.random().toString(36).slice(2, 10); }
  clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  seeded(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  rot(x, y, a) { const c = Math.cos(a), s = Math.sin(a); return [x * c - y * s, x * s + y * c]; }
  w2s(x, y) { const c = this.cam, r = this.rot(x, y, c.sp); return [(r[0] - c.x) * c.z + this.W / 2, (r[1] - c.y) * c.z + this.H / 2]; }
  s2w(sx, sy) { const c = this.cam; return this.rot((sx - this.W / 2) / c.z + c.x, (sy - this.H / 2) / c.z + c.y, -c.sp); }
  later(fn, ms) { this.timers.push(setTimeout(fn, ms)); }
  // a goal's constellation, small enough for a card: its thread and its stars as two outlines
  miniOf(g) {
    const key = g.id + ':' + g.stops.map((x) => (x.done ? 1 : 0)).join('');
    this._mini = this._mini || {};
    if (this._mini[key]) return this._mini[key];
    // from the goal itself, never from the sky: there a constellation may still be the old shape, or half way to a new one
    const L = this.shape(g, 0, 0).local, W = 84, H = 42, pad = 9, n = L.length, f = (v) => v.toFixed(1) + 'px';
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    L.forEach((q) => { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); });
    const sc = Math.min((W - pad * 2) / Math.max(1, x1 - x0), (H - pad * 2) / Math.max(1, y1 - y0), 0.6);
    const P = L.map((q) => [W / 2 + (q[0] - (x0 + x1) / 2) * sc, H / 2 + (q[1] - (y0 + y1) / 2) * sc]);
    // the thread: a thin strip along the line, out on one side and back on the other
    const left = [], right = [];
    P.forEach((p, k) => {
      const a = P[Math.max(0, k - 1)], b = P[Math.min(n - 1, k + 1)], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / d * 0.7, ny = (b[0] - a[0]) / d * 0.7;
      left.push(f(p[0] + nx) + ' ' + f(p[1] + ny)); right.unshift(f(p[0] - nx) + ' ' + f(p[1] - ny));
    });
    const th = n > 1 ? 'polygon(' + left.concat(right).join(', ') + ')' : 'polygon(0px 0px, 0px 0px, 0px 0px)';
    // the stars: four-pointed, all in one outline, joined by lines with no width
    const pts = [], tops = [];
    P.forEach((p, k) => {
      const goal = k === n - 1, R = goal ? 7.5 : g.stops[k] && g.stops[k].done ? 4.8 : 3.6, r = R * 0.3, star = [];
      for (let j = 0; j < 8; j++) { const a = -Math.PI / 2 + (j * Math.PI) / 4, rad = j % 2 ? r : R; star.push(f(p[0] + Math.cos(a) * rad) + ' ' + f(p[1] + Math.sin(a) * rad)); }
      tops.push(star[0]); pts.push(...star, star[0]);
    });
    for (let k = n - 2; k >= 0; k--) pts.push(tops[k]);
    return (this._mini[key] = { th, st: 'polygon(' + pts.join(', ') + ')', n });
  }
  goalById(id) { return this.state.goals.find((g) => String(g.id) === String(id)) || null; }

  // ---------- Pacific time and dates ----------
  ptParts(d) {
    if (this._fmt === null) {
      try { this._fmt = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Los_Angeles', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric', hourCycle: 'h23' }); } catch (e) { this._fmt = false; }
    }
    if (!this._fmt) return null;
    const o = {};
    this._fmt.formatToParts(d).forEach((p) => { o[p.type] = p.value; });
    return { y: Number(o.year), mo: Number(o.month), d: Number(o.day), h: Number(o.hour) % 24, mi: Number(o.minute), s: Number(o.second) };
  }
  ptOffset() {
    const now = Date.now();
    if (this._offAt && now - this._offAt < 60000) return this._off;
    const base = now - (now % 1000), p = this.ptParts(new Date(base));
    this._off = p ? Date.UTC(p.y, p.mo - 1, p.d, p.h, p.mi, p.s) - base : -new Date().getTimezoneOffset() * 60000;
    this._offAt = now;
    return this._off;
  }
  ptClock(ms) {
    const d = new Date((ms == null ? Date.now() : ms) + this.ptOffset());
    return { y: d.getUTCFullYear(), mo: d.getUTCMonth() + 1, d: d.getUTCDate(), wd: d.getUTCDay(), h: d.getUTCHours(), mi: d.getUTCMinutes(), s: d.getUTCSeconds(), ms: d.getUTCMilliseconds() };
  }
  pad(n) { return String(n).padStart(2, '0'); }
  today() { const t = this.ptClock(); return t.y + '-' + this.pad(t.mo) + '-' + this.pad(t.d); }
  parse(s) { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ''); return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null; }
  dnum(s) { const p = this.parse(s); return p ? Math.round(Date.UTC(p[0], p[1] - 1, p[2]) / 86400000) : null; }
  fromDnum(n) { const d = new Date(n * 86400000); return d.getUTCFullYear() + '-' + this.pad(d.getUTCMonth() + 1) + '-' + this.pad(d.getUTCDate()); }
  shift(s, n) { return this.fromDnum(this.dnum(s) + n); }
  between(a, b) { return this.dnum(b) - this.dnum(a); }
  fmtDate(s) { const p = this.parse(s); return p ? this.MON[p[1] - 1] + ' ' + p[2] : ''; }
  weekday(s) { const n = this.dnum(s); return n == null ? 0 : (((n + 4) % 7) + 7) % 7; }
  yearAngle(s) {
    const p = this.parse(s);
    if (!p) return null;
    const a = Date.UTC(p[0], 0, 1), b = Date.UTC(p[0] + 1, 0, 1);
    return -Math.PI / 2 + ((Date.UTC(p[0], p[1] - 1, p[2]) - a + 43200000) / (b - a)) * Math.PI * 2;
  }
  fmtMin(m) {
    m = Math.round(m);
    if (m < 60) return m + ' min';
    const h = Math.floor(m / 60), r = m % 60;
    return r ? h + ' h ' + r + ' min' : h + ' h';
  }
  timeText(h, mi) { return ((h + 11) % 12 + 1) + ':' + this.pad(mi) + (h < 12 ? ' AM' : ' PM'); }

  // ---------- goals ----------
  status(g, today) {
    if (g.done) return 'reached';
    if (!g.startDate) return 'unscheduled';
    return this.dnum(g.startDate) > this.dnum(today) ? 'upcoming' : 'active';
  }
  // which step a session went to: its own link, or (for older sessions) a step of the same name
  stepOf(g, x) {
    if (x.stopId) { const s = g.stops.find((y) => y.id === x.stopId); if (s) return s; }
    const w = (x.what || '').trim().toLowerCase();
    return w ? g.stops.find((y) => y.name.trim().toLowerCase() === w) || null : null;
  }
  // minutes given to each step
  spentBy(g) {
    const out = {};
    g.sessions.forEach((x) => { const s = this.stepOf(g, x); if (s) out[s.id] = (out[s.id] || 0) + x.actual; });
    return out;
  }
  // how full each star is, 0 to 1: a finished step is full; an unfinished one fills toward its time target (never quite full
  // until you mark it done); an ongoing one glows by its share of the time, against the step you have given the most
  stepFills(g) {
    const sp = this.spentBy(g), most = Math.max(1, ...g.stops.map((y) => sp[y.id] || 0));
    return g.stops.map((y) => {
      const m = sp[y.id] || 0;
      if (y.kind === 'ongoing') return m ? 0.2 + 0.8 * (m / most) : 0;
      if (y.done) return 1;
      return y.target ? Math.min(0.92, m / y.target) : m ? 0.12 : 0;
    });
  }
  groupsOf(g) {
    const map = {}, order = [];
    g.sessions.forEach((x) => {
      const stp = this.stepOf(g, x), k = stp ? 'id:' + stp.id : x.what.trim().toLowerCase() || 'work';
      if (!map[k]) { map[k] = { key: k, name: stp ? stp.name.trim() || 'Work' : x.what.trim() || 'Work', n: 0, exp: 0, act: 0 }; order.push(k); }
      map[k].n++; map[k].exp += x.guess; map[k].act += x.actual;
    });
    return order.map((k) => {
      const m = map[k], avgExp = m.exp / m.n, avgAct = m.act / m.n;
      return { key: k, name: m.name, n: m.n, avgExp, avgAct, plan: Math.max(5, Math.round(avgAct / 5) * 5) };
    });
  }
  markSub(g, today) {
    const st = this.status(g, today), lit = g.stops.filter((x) => x.done).length;
    if (st === 'reached') return 'Reached ' + this.fmtDate(g.doneDate || today);
    if (st === 'upcoming') { const d = this.between(today, g.startDate); return 'Starts ' + (d === 1 ? 'tomorrow' : 'in ' + d + ' days'); }
    if (st === 'unscheduled') return 'No start date yet';
    const fin = g.stops.filter((x) => x.kind !== 'ongoing'), done = fin.filter((x) => x.done).length, mins = g.sessions.reduce((a, x) => a + x.actual, 0);
    return fin.length ? done + ' of ' + fin.length + ' steps done' : mins ? this.fmtMin(mins) + ' given so far' : 'Day ' + (this.between(g.startDate, today) + 1);
  }
  examples() {
    const t = this.today();
    const st = (name, ago, hours, kind) => ({ id: this.rid(), name, kind: kind || 'finish', target: Math.round((hours || 0) * 60), done: kind !== 'ongoing' && ago != null, date: kind !== 'ongoing' && ago != null ? this.shift(t, -ago) : null });
    const se = (what, guess, actual, ago) => ({ id: this.rid(), what, guess, actual, date: this.shift(t, -ago) });
    return [
      { id: 1, title: 'Finish my first short film', why: 'I want people to feel my stories', startDate: this.shift(t, -12), done: false, doneDate: null, example: true,
        stops: [st('Write the script', 9, 3), st('Shoot the scenes', 4, 4), st('Edit the cut', null, 6), st('Study great films', null, 0, 'ongoing'), st('Enter a festival')],
        sessions: [se('Write the script', 60, 80, 11), se('Write the script', 90, 95, 10), se('Study great films', 90, 110, 8), se('Shoot the scenes', 120, 150, 6), se('Edit the cut', 60, 95, 3), se('Study great films', 60, 60, 2), se('Edit the cut', 45, 70, 1)] },
      { id: 2, title: 'Run a half marathon', why: 'To prove to myself I can', startDate: this.shift(t, -30), done: false, doneDate: null, example: true,
        stops: [st('Easy runs', null, 0, 'ongoing'), st('Run 5K', 20), st('Run 10K', null, 2), st('Race day')],
        sessions: [se('Easy runs', 30, 35, 8), se('Easy runs', 40, 38, 5), se('Run 10K', 45, 52, 2)] },
      { id: 3, title: 'Cook 10 new meals', why: 'To eat better', startDate: this.shift(t, 5), done: false, doneDate: null, example: true,
        stops: [st('Pick 10 recipes'), st('Cook 5'), st('Cook 10')], sessions: [] },
      { id: 4, title: 'Read 12 books', why: 'I miss reading', startDate: this.shift(t, -340), done: true, doneDate: this.shift(t, -5), example: true,
        stops: [st('3 books', 250), st('6 books', 160), st('9 books', 70)],
        sessions: [se('Reading', 30, 40, 20), se('Reading', 30, 35, 12)] }
    ];
  }
  clean(list) {
    return list.filter((g) => g && g.id != null).map((g) => ({
      id: g.id, title: String(g.title || ''), why: String(g.why || ''),
      startDate: this.parse(g.startDate) ? g.startDate : '', done: !!g.done, doneDate: this.parse(g.doneDate) ? g.doneDate : null, example: !!g.example, hue: Number.isInteger(g.hue) ? g.hue : null,
      stops: Array.isArray(g.stops) ? g.stops.map((x) => ({ id: x.id || this.rid(), name: String(x.name || ''), kind: x.kind === 'ongoing' ? 'ongoing' : 'finish', target: Math.max(0, Math.round(Number(x.target) || 0)), done: x.kind === 'ongoing' ? false : !!x.done, date: this.parse(x.date) ? x.date : null })) : [],
      sessions: Array.isArray(g.sessions) ? g.sessions.map((x) => ({ id: x.id || this.rid(), what: String(x.what || ''), stopId: x.stopId ? String(x.stopId) : null, guess: Number(x.guess) || 0, actual: Number(x.actual) || 0, date: this.parse(x.date) ? x.date : this.today() })) : []
    }));
  }
  // every goal gets one of the palette's colours and keeps it; new goals take the first colour not in use
  assignHues(goals) {
    const n = this.ETHER.length, used = new Set(goals.filter((g) => Number.isInteger(g.hue)).map((g) => g.hue % n));
    goals.forEach((g, i) => {
      if (Number.isInteger(g.hue)) return;
      let h = 0;
      while (h < n && used.has(h)) h++;
      g.hue = h < n ? h : i % n;
      used.add(g.hue);
    });
    return goals;
  }
  load() {
    let goals = null, nextId = 1;
    try { window.localStorage.setItem('celestial-test', '1'); window.localStorage.removeItem('celestial-test'); this.canStore = true; } catch (e) { this.canStore = false; }
    if (this.canStore) {
      try {
        const d = JSON.parse(window.localStorage.getItem('celestial-goals-v1') || 'null');
        if (d && Array.isArray(d.goals)) { goals = this.clean(d.goals); nextId = Number(d.nextId) || 1; }
      } catch (e) {}
      if (!goals) {
        try {
          const n = JSON.parse(window.localStorage.getItem('goalboard-app-v1') || 'null');
          if (n && Array.isArray(n.goals) && n.goals.length) { goals = this.clean(n.goals); nextId = Number(n.nextId) || 1; this.imported = true; }
        } catch (e) {}
      }
    }
    if (!goals) goals = this.examples();
    goals.forEach((g) => { nextId = Math.max(nextId, (Number(g.id) || 0) + 1); });
    this.assignHues(goals);
    this.hintUntil = performance.now() + 14000;
    let seen = false;
    if (this.canStore) { try { seen = !!window.localStorage.getItem('celestial-welcome-v1'); } catch (e) {} }
    // the opening page: the sundial alone, until you step into the sky. The constellations wait unformed behind it
    const op = this.props ? this.props.opening : undefined, intro = !(op === false || op === 'false' || op === 'Off');
    this.introOn = intro; this.guideAfter = intro && !seen;
    if (intro) goals.forEach((g) => { this.born[String(g.id)] = Infinity; });
    this.setState({ goals, nextId, loaded: true, guide: !seen && !intro, intro });
    if (this.imported) this.later(() => this.toast('Your goals from the notebook are in the sky now.'), 1400);
  }
  save(goals, nextId) {
    if (!this.canStore) return;
    try { window.localStorage.setItem('celestial-goals-v1', JSON.stringify({ v: 1, goals, nextId })); } catch (e) {}
  }
  setGoals(goals, extra) {
    const nextId = extra && extra.nextId != null ? extra.nextId : this.state.nextId;
    this.setState({ ...(extra || {}), goals });
    this.save(goals, nextId);
  }
  // the how-it-works guide: shown on a first visit, and from the How it works button
  openGuide() { this.setState({ guide: true }); this.later(() => { try { const el = document.getElementById('guide-go'); if (el) el.focus({ preventScroll: true }); } catch (e) {} }, 60); }
  closeGuide() {
    if (this.canStore) { try { window.localStorage.setItem('celestial-welcome-v1', '1'); } catch (e) {} }
    if (this.state.guide) this.setState({ guide: false });
  }
  clearExamples() {
    const goals = this.state.goals.filter((g) => !g.example);
    this.setGoals(goals, { panel: null, activeId: null });
    this.pendingFit = true;
  }
  updateGoal(id, fn, extra) { this.setGoals(this.state.goals.map((g) => (String(g.id) === String(id) ? fn(g) : g)), extra); }

  // ---------- life cycle ----------
  componentDidMount() {
    try { this.reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) {}
    this.load();
    this.tickTimer = setInterval(() => this.onTick(), 1000);
  }
  componentDidUpdate() { this.nodesAt = 0; this.labelGen++; }
  componentWillUnmount() {
    clearInterval(this.tickTimer);
    this.timers.forEach((t) => clearTimeout(t));
    this.stopLoop();
    if (this.glcv) this.detach(this.glcv);
  }
  onTick() {
    this.setState({ tick: Date.now() });
    const se = this.state.session;
    if (se && !se.pauseAt && !se.hit && !this.state.result && this.elapsedMs() / 60000 >= se.guess) {
      this.setState({ session: { ...se, hit: true } });
      this.toast('That is the time you planned. Keep going, or stop the clock when you are done.');
    }
  }
  toast(text) {
    const k = this.state.toastKey + 1;
    this.setState({ toast: text, toastKey: k });
    this.later(() => { if (this.state.toastKey === k) this.setState({ toast: '' }); }, 3600);
  }
  flash(x, y) {
    if (this.reduce) return;
    const k = this.state.flashKey + 1;
    this.setState({ flashOn: true, flashKey: k, fx: Math.round(x), fy: Math.round(y) });
    this.later(() => { if (this.state.flashKey === k) this.setState({ flashOn: false }); }, 1000);
  }

  // ---------- the canvas and its input ----------
