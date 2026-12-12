  renderVals() {
    const fin = this.props && this.props.finish;
    this.finish = fin === 'Silver' ? 'silver' : fin === 'Brass' ? 'brass' : 'cosmic';
    this.backdrop = this.props && this.props.backdrop === 'Halo' ? 'halo' : 'clock';
    // the Opening tweak, switched while the board is open: off steps into the sky, on shows the opening page again
    const wantIntro = !(this.props && (this.props.opening === false || this.props.opening === 'false' || this.props.opening === 'Off'));
    if (this.openingProp !== undefined && this.openingProp !== wantIntro && this.state.loaded) this.later(() => (wantIntro ? this.showIntro() : this.leaveIntro()), 0);
    this.openingProp = wantIntro;
    const pr = this.props || {}, themeCls = (/^Cinzel/.test(pr.typeface || '') ? ' t-cinzel' : pr.typeface === 'Forum' ? ' t-forum' : pr.typeface === 'Gilda' ? ' t-gilda' : '') + (pr.glass === 'Frosted' ? ' g-frost' : pr.glass === 'Solid' ? ' g-solid' : '');
    const s = this.state, today = this.today(), tm = this.ptClock();
    const dayPct = Math.round((1 - (tm.h * 3600 + tm.mi * 60 + tm.s) / 86400) * 100);
    const g = s.panel === 'goal' ? this.goalById(s.activeId) : null;
    const v = {};
    if (g) {
      const fin = g.stops.filter((x) => x.kind !== 'ongoing'), ongo = g.stops.length - fin.length, lit = fin.filter((x) => x.done).length, totalMin = g.sessions.reduce((a, x) => a + x.actual, 0);
      const groups = this.groupsOf(g), next = this.nextStep(g), stt = this.status(g, today), spent = this.spentBy(g), fills = this.stepFills(g);
      const title = g.title.trim() || 'Untitled goal';
      v.gTitle = title;
      v.gGc = this.rgbOf(this.hues(String(g.id))[0]); v.gGcl = this.tint(this.hues(String(g.id))[0], 0.45);
      { const m = this.miniOf(g); v.gTh = m.th; v.gSt = m.st; }
      v.crestCls = (g.done ? 'crest reached' : 'crest') + (this.popId === String(g.id) ? (this.popN % 2 ? ' pa' : ' pb') : ''); v.planCls = g.done ? 'plan nostub' : 'plan';
      v.gWhy = g.why.trim();
      v.gHasWhy = !!v.gWhy;
      v.gEyebrow = stt === 'reached' ? 'Goal reached' : stt === 'upcoming' ? 'Goal · starts soon' : stt === 'unscheduled' ? 'Goal · no start date yet' : 'Goal in progress';
      v.gBeginLabel = stt === 'active' || stt === 'reached' ? 'Began' : 'Begins';
      v.gBegin = g.startDate ? this.fmtDate(g.startDate) : 'Not set';
      v.gBeginSub = stt === 'reached' ? 'reached ' + this.fmtDate(g.doneDate || today)
        : stt === 'active' ? 'day ' + (this.between(g.startDate, today) + 1)
        : stt === 'upcoming' ? (this.between(today, g.startDate) === 1 ? 'tomorrow' : 'in ' + this.between(today, g.startDate) + ' days')
        : 'pick a date below';
      v.gLit = fin.length ? lit + ' of ' + fin.length : ongo ? ongo + ' ongoing' : 'None yet';
      v.gLitSub = g.done ? 'and the goal star' : fin.length ? (ongo ? '+ ' + ongo + ' ongoing' : 'on the way') : ongo ? 'no finish line' : 'add some below';
      v.gTotal = this.fmtMin(totalMin);
      v.gTotalSub = g.sessions.length + (g.sessions.length === 1 ? ' session' : ' sessions');
      v.gStart = g.startDate || '';
      v.gCanBeginToday = !g.done && g.startDate !== today;
      v.gOpen = !g.done;
      if (g.done) { v.planBig = 'Reached'; v.planText = 'You reached this goal on ' + this.fmtDate(g.doneDate || today) + '. Its star stays lit in your sky.'; }
      else if (!g.sessions.length) { v.planBig = 'Plan your first session'; v.planText = 'Start a session and choose how much time to give it. The time you really spend will shape the plan from then on.'; }
      else {
        const ng = next ? groups.find((m) => m.key === 'id:' + next.id) : null;
        const sumG = g.sessions.reduce((a, x) => a + x.guess, 0), bias = Math.round(((totalMin - sumG) / Math.max(1, sumG)) * 100);
        const avg = Math.max(5, Math.round(totalMin / g.sessions.length / 5) * 5);
        v.planBig = this.fmtMin(ng ? ng.plan : avg);
        v.planText = (ng ? 'For “' + ng.name + '”, from your ' + ng.n + ' real ' + (ng.n === 1 ? 'time' : 'times') + '. ' : 'Your average real session' + (next ? ', for “' + next.name + '”' : '') + '. ')
          + (bias > 10 ? 'This usually takes you ' + bias + '% more time than you plan, so give it the extra.' : bias < -10 ? 'This usually takes you ' + -bias + '% less time than you plan.' : 'Your plans match how you really spend your time.');
      }
      v.stopRows = g.stops.map((x, i) => {
        const name = x.name.trim() || 'Step ' + (i + 1), m = spent[x.id] || 0, on = x.kind === 'ongoing';
        const when = on ? (m ? this.fmtMin(m) + ' given so far' : 'no time yet')
          : x.done ? 'done ' + this.fmtDate(x.date || today) + (m ? ' · ' + this.fmtMin(m) : '')
          : x.target ? this.fmtMin(m) + ' of ' + this.fmtMin(x.target)
          : m ? this.fmtMin(m) + ' so far' : 'not started';
        return {
          name, when, cls: (x.done ? 'lit' : '') + (on ? ' ongoing' : ''), isOngoing: on, isFinish: !on,
          kindLabel: on ? 'Ongoing' : x.target ? 'Until done · about ' + this.fmtMin(x.target) : 'Until done',
          pct: Math.round(fills[i] * 100), hasBar: on ? m > 0 : !!x.target || x.done,
          fill: x.done ? '#FFE39A' : 'none', stroke: x.done ? '#F2D27E' : 'rgb(' + v.gGcl + ')', pressed: x.done ? 'true' : 'false',
          aria: name + (x.done ? ', done. Press to undo.' : ', not done yet. Press when you finish it.'),
          kindToggle: () => this.updateGoal(g.id, (G) => ({ ...G, stops: G.stops.map((y) => (y.id === x.id ? { ...y, kind: on ? 'finish' : 'ongoing', done: false, date: null } : y)) })),
          kindToggleLabel: name + ' is ' + (on ? 'ongoing. Press to make it until done.' : 'until done. Press to make it ongoing.'),
          removeLabel: 'Remove ' + name,
          toggle: () => this.toggleStop(g.id, x.id, i),
          remove: () => this.updateGoal(g.id, (G) => ({ ...G, stops: G.stops.filter((y) => y.id !== x.id) }))
        };
      });
      v.rows = g.sessions.slice().sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0)).map((x) => {
        const d = x.actual - x.guess;
        return {
          date: this.fmtDate(x.date), what: x.what || 'Work', guess: this.fmtMin(x.guess), actual: this.fmtMin(x.actual),
          gap: d === 0 ? 'spot on' : (d > 0 ? '+' : '−') + this.fmtMin(Math.abs(d)), cls: d > 0 ? 'over' : 'under',
          removeLabel: 'Remove ' + (x.what || 'work') + ' on ' + this.fmtDate(x.date),
          remove: () => this.updateGoal(g.id, (G) => ({ ...G, sessions: G.sessions.filter((y) => y.id !== x.id) }))
        };
      });
      v.hasRows = v.rows.length > 0;
      v.noRows = !v.hasRows;
      v.groups = groups.map((m) => {
        const max = Math.max(m.avgExp, m.avgAct, 1), p = Math.round(((m.avgAct - m.avgExp) / Math.max(1, m.avgExp)) * 100);
        return {
          name: m.name, n: m.n + (m.n === 1 ? ' session' : ' sessions'),
          exp: this.fmtMin(m.avgExp), act: this.fmtMin(m.avgAct),
          expPct: Math.max(6, Math.round((m.avgExp / max) * 100)), actPct: Math.max(6, Math.round((m.avgAct / max) * 100)),
          verdict: Math.abs(p) <= 10 ? 'Matches your plan. Give it ' + this.fmtMin(m.plan) + '.' : p > 0 ? 'Takes about ' + p + '% more time than you plan. Give it ' + this.fmtMin(m.plan) + '.' : 'Takes about ' + -p + '% less time than you plan. Give it ' + this.fmtMin(m.plan) + '.'
        };
      });
      v.hasGroups = v.groups.length > 0;
      v.finishCls = g.done ? 'ghost' : 'gold';
      v.finishPressed = g.done ? 'true' : 'false';
      v.finishLabel = g.done ? 'Reached · undo' : 'I reached this goal';
      v.newStop = s.newStop;
      v.pastOpen = s.pastOpen; v.pastAttr = s.pastOpen ? 'true' : 'false'; v.pastLabel = s.pastOpen ? 'Close this form' : '+ Add a session you did earlier';
      v.pWhat = s.pWhat; v.pGuess = s.pGuess; v.pActual = s.pActual; v.pErr = s.pErr; v.hasPErr = !!s.pErr;
      v.delAsk = s.delAsk; v.noDelAsk = !s.delAsk;
    }
    // begin a session
    const bg = this.goalById(s.bGoal);
    const opts = [];
    if (bg) {
      bg.stops.filter((x) => !x.done).forEach((x) => { if (x.name.trim()) opts.push(x.name.trim()); });
      bg.sessions.forEach((x) => { if (x.what.trim()) opts.push(x.what.trim()); });
    }
    const bm = bg ? this.groupsOf(bg).find((m) => m.key === (s.bStop ? 'id:' + s.bStop : s.bWhat.trim().toLowerCase())) : null;
    const guessVals = this.GUESS;
    // the half dial: the six times sit along it, and the light runs as far as the time chosen
    const dialAt = (i) => 0.1 + (0.8 * i) / (guessVals.length - 1), gv = Number(s.bGuess), gLast = guessVals.length - 1;
    let dialP = 0;
    if (gv > 0) {
      if (gv <= guessVals[0]) dialP = (dialAt(0) * gv) / guessVals[0];
      else if (gv >= guessVals[gLast]) dialP = dialAt(gLast) + 0.1 * Math.min(1, (gv - guessVals[gLast]) / 90);
      else { let i = 0; while (gv > guessVals[i + 1]) i++; dialP = dialAt(i) + ((dialAt(i + 1) - dialAt(i)) * (gv - guessVals[i])) / (guessVals[i + 1] - guessVals[i]); }
    }
    const gvOk = gv >= 1 && gv <= 600, endT = gvOk ? this.ptClock(Date.now() + Math.round(gv) * 60000) : null;
    // the running session
    const se = s.session, sg = se ? this.goalById(se.goalId) : null, ms = this.elapsedMs(), sec = Math.floor(ms / 1000);
    const hh = Math.floor(sec / 3600), mm = Math.floor((sec % 3600) / 60), ss = sec % 60, emin = ms / 60000;
    const r = s.result, ra = r ? Math.round(Number(r.actual)) || 0 : 0, rd = r ? ra - r.guess : 0;
    const cg = s.celebrate ? this.goalById(s.celebrate) : null;
    const marks = s.goals.map((x) => {
      const sub = this.markSub(x, today), name = x.title.trim() || 'Untitled goal';
      return { id: String(x.id), name, sub, cls: x.done ? 'done' : this.status(x, today) === 'active' ? '' : 'soon', glow: 'rgba(' + this.rgbOf(this.hues(String(x.id))[0]) + ',0.34)', gc: this.rgbOf(this.hues(String(x.id))[0]), gcl: this.tint(this.hues(String(x.id))[0], 0.45), aria: 'Open ' + name + ', ' + sub, open: () => this.openGoal(String(x.id)) };
    });
    const starLabels = [];
    s.goals.forEach((x) => x.stops.forEach((y, k) => starLabels.push({ key: x.id + ':' + k, name: y.name.trim() || 'Step ' + (k + 1), cls: y.done ? 'lit' : y.kind === 'ongoing' ? 'ongoing' : '' })));
    const hasGoals = s.goals.some((x) => !x.done);
    const chipDate = (n) => this.shift(today, n);
    const nextMonday = this.shift(today, ((8 - this.weekday(today)) % 7) || 7);
    const goalWord = (x) => x.title.trim() || 'Untitled goal';
    const out = {
      timeLabel: this.timeText(tm.h, tm.mi),
      dateLabel: this.WEEK[tm.wd] + ', ' + this.FULLMON[tm.mo - 1] + ' ' + tm.d,
      dayLeft: dayPct + '% of today left',
      setCanvas: this.setCanvas, setGL: this.setGL, setLabels: this.setLabels, setSkyCanvas: this.setSkyCanvas, setAura: this.setAura, setAuraSoul: this.setAuraSoul, setRaysA: this.setRaysA, setRaysB: this.setRaysB,
      stageLabel: (this.finish === 'cosmic' ? (this.backdrop === 'clock' ? 'A midnight-violet ring sundial with glowing gold markings, circled by stardust, in front of a cosmic clock with a slowly turning galaxy at its heart and a comet that circles once a minute.' : 'A midnight-violet ring sundial with glowing gold markings, in front of a single ring of light. A bright light on the ring marks the hour and a small one the minute.') : 'A ' + this.finish + ' ring sundial floating in front of a bronze sunburst clock in a night sky.') + ' A beam of light through the sundial lands on the hour, in Pacific time: gold by day, silver at night. Each constellation around it is one of your goals. Drag or flick to spin the sundial, zoom all the way in to open a goal or the clock.',
      marks, starLabels,
      showHud: !s.panel && !s.cineOn && !s.intro, cineOn: !!s.cineOn,
      // the opening page
      showIntro: !!(s.intro || s.introOut), introCls: s.introOut && !s.intro ? 'intro out' : 'intro',
      dayPctLabel: dayPct + '%',
      introSub: (() => { const mine = s.goals.filter((x) => !x.example), on = mine.filter((x) => !x.done).length, done = mine.length - on; return !mine.length ? 'Turn your goals into constellations, and see where your time really goes.' : 'Welcome back. ' + (on ? on + (on === 1 ? ' goal' : ' goals') + ' under way' : 'Every goal reached') + (on && done ? ', ' + done + ' reached.' : '.'); })(),
      enterSky: () => this.leaveIntro(),
      setDial: this.setDial,
      inSpace: !!s.space && s.zone !== 'done', notSpace: !s.space && s.zone !== 'done',
      // the reached sky
      zoneHome: s.zone !== 'done', zoneDone: s.zone === 'done',
      showEdge: !s.panel && !s.cineOn && !s.session && !s.guide && !s.intro,
      doneCount: s.goals.filter((x) => x.done).length,
      reachedLabel: 'Reached goals · ' + s.goals.filter((x) => x.done).length,
      reachedSub: (() => { const n = s.goals.filter((x) => x.done).length; return n === 0 ? 'Nothing here yet. When you reach a goal, its constellation comes to rest here.' : n === 1 ? 'One goal you finished' : n + ' goals you finished'; })(),
      edgeCls: s.ping % 2 ? 'btn ghost edge right pinga' : s.ping ? 'btn ghost edge right pingb' : 'btn ghost edge right',
      goDone: () => this.goZone('done'),
      goHome: () => this.goZone('home'),
      intoSpace: () => { this.idleAt = performance.now(); this.startCine(''); },
      backToDial: () => { this.idleAt = performance.now(); this.leaveSpace(); },
      skyCls: (s.panel === 'session' ? 'sky has-panel in-session' : s.panel === 'begin' ? 'sky has-panel is-begin' : s.panel === 'goal' ? 'sky has-panel is-goal' : s.panel === 'new' ? 'sky has-panel is-new' : s.panel ? 'sky has-panel' : 'sky') + (s.intro ? ' is-intro' : '') + themeCls,
      showGoal: !!g, showNew: s.panel === 'new', showBegin: s.panel === 'begin', showSession: s.panel === 'session' && !!se,
      showPill: !!se && s.panel !== 'session' && !s.cineOn,
      zoomIn: () => { this.idleAt = performance.now(); const c = this.w2s(0, 0); this.zoomAt(c[0], c[1], this.cam.z * 1.5, false); },
      zoomOut: () => { this.idleAt = performance.now(); if (s.panel && s.panel !== 'session') this.closePanel(); else { const c = this.w2s(0, 0); this.zoomAt(c[0], c[1], this.cam.z / 1.5, false); } },
      spinLeft: () => { this.idleAt = performance.now(); this.figTween = null; this.turnV = [-2, 0]; },
      spinRight: () => { this.idleAt = performance.now(); this.figTween = null; this.turnV = [2, 0]; },
      recenter: () => this.recenter(),
      closePanel: () => this.closePanel(),
      panelKey: (e) => { if (e.key === 'Escape') { e.preventDefault(); this.closePanel(); } },
      openNew: () => {
        this.closeGuide();
        this.setState({ nPick: false, panel: 'new', nTitle: '', nWhy: '', nStart: today, nStops: [{ id: 1, name: '' }, { id: 2, name: '' }, { id: 3, name: '' }], nNext: 4, nErr: '' });
        this.later(() => { try { const el = document.getElementById('n-title'); if (el) el.focus({ preventScroll: true }); } catch (e) {} }, 80);
      },
      openBegin: () => {
        this.closeGuide();
        if (this.state.session) { this.backToSession(); return; }
        if (!hasGoals) { this.setState({ panel: 'new', nPick: false, nTitle: '', nWhy: '', nStart: today, nErr: '' }); return; }
        this.leaveSpace(() => this.enterClock());
      },
      beginLabel: s.session ? 'Back to the session' : hasGoals ? 'Start a session' : 'Add a goal first',
      // the how-it-works guide
      showGuide: !!s.guide && !s.cineOn && !s.session,
      hasExamples: s.goals.some((x) => x.example),
      guideGoLabel: s.goals.some((x) => !x.example) ? 'Add a goal' : 'Add my first goal',
      guideLookLabel: s.goals.some((x) => !x.example) ? 'Got it' : 'Look around first',
      openGuide: () => this.openGuide(),
      guideLook: () => this.closeGuide(),
      guideGo: () => { this.closeGuide(); out.openNew(); },
      guideClear: () => { this.closeGuide(); this.clearExamples(); this.later(() => out.openNew(), 30); },
      guideKey: (e) => { if (e.key === 'Escape') { e.preventDefault(); this.closeGuide(); } },
      // goal panel
      gGc: '214,222,255', gGcl: '214,222,255', gTh: 'polygon(0px 0px, 0px 0px, 0px 0px)', gSt: 'polygon(0px 0px, 0px 0px, 0px 0px)', crestCls: 'crest', planCls: 'plan', sGc: sg ? this.rgbOf(this.hues(String(sg.id))[0]) : '214,222,255', sGcl: sg ? this.tint(this.hues(String(sg.id))[0], 0.45) : '214,222,255',
      hintCls: performance.now() < this.hintUntil ? 'hint' : 'hint gone',
      gTitle: '', gWhy: '', gHasWhy: false, gEyebrow: '', gBeginLabel: '', gBegin: '', gBeginSub: '', gLit: '', gLitSub: '', gTotal: '', gTotalSub: '', gStart: '', gCanBeginToday: false, gOpen: false,
      planBig: '', planText: '', stopRows: [], rows: [], hasRows: false, noRows: true, groups: [], hasGroups: false,
      finishCls: 'gold', finishPressed: 'false', finishLabel: '', newStop: '', pastOpen: false, pastAttr: 'false', pastLabel: '',
      pWhat: '', pGuess: '', pActual: '', pErr: '', hasPErr: false, delAsk: false, noDelAsk: true,
      ...v,
      setGStart: (e) => { const val = e.target.value; if (g) this.updateGoal(g.id, (G) => ({ ...G, startDate: this.parse(val) ? val : '' })); },
      beginToday: () => { if (g) { this.updateGoal(g.id, (G) => ({ ...G, startDate: this.today() })); this.startCine(String(g.id)); } },
      beginThis: () => {
        if (!g) return;
        if (this.state.session) { this.backToSession(); return; }
        const go = () => {
          this.setState({ panel: 'begin', activeId: String(g.id), bGoal: String(g.id), bWhat: this.nextWhat(g), bStop: this.nextStep(g) ? this.nextStep(g).id : '', bGuess: '', bErr: '' });
          this.flyTo(this.viewFor('clock'), 1100);
          this.resetFigure(1100);
        };
        this.leaveSpace(go);
      },
      setNewStop: (e) => this.setState({ newStop: e.target.value }),
      addStop: (e) => {
        if (e && e.preventDefault) e.preventDefault();
        const name = this.state.newStop.trim();
        if (!g || !name || g.stops.length >= 10) return;
        const kind = this.state.newKind === 'ongoing' ? 'ongoing' : 'finish', h = Number(this.state.newHours);
        // the little constellation in the panel takes its new star with a small pop
        this.popId = String(g.id); this.popN++;
        this.updateGoal(g.id, (G) => ({ ...G, stops: G.stops.concat([{ id: this.rid(), name, kind, target: kind === 'finish' && h > 0 ? Math.round(h * 60) : 0, done: false, date: null }]) }), { newStop: '', newHours: '' });
      },
      newKindFinish: s.newKind !== 'ongoing' ? 'true' : 'false', newKindOngoing: s.newKind === 'ongoing' ? 'true' : 'false', newIsFinish: s.newKind !== 'ongoing', newHours: s.newHours,
      pickNewFinish: () => this.setState({ newKind: 'finish' }),
      pickNewOngoing: () => this.setState({ newKind: 'ongoing' }),
      setNewHours: (e) => this.setState({ newHours: e.target.value }),
      togglePast: () => {
        const nx = this.nextStep(g);
        this.setState({ pastOpen: !this.state.pastOpen, pWhat: nx ? nx.name : '', pGuess: '', pActual: '', pErr: '' });
      },
      setPWhat: (e) => this.setState({ pWhat: e.target.value, pErr: '' }),
      setPGuess: (e) => this.setState({ pGuess: e.target.value, pErr: '' }),
      setPActual: (e) => this.setState({ pActual: e.target.value, pErr: '' }),
      addPast: (e) => {
        if (e && e.preventDefault) e.preventDefault();
        const st = this.state, guess = Math.round(Number(st.pGuess)), actual = Math.round(Number(st.pActual));
        if (!g) return;
        if (!(guess > 0) || !(actual > 0)) { this.setState({ pErr: 'Add the time you planned and the time you spent, in minutes.' }); return; }
        this.updateGoal(g.id, (G) => ({ ...G, startDate: G.startDate || this.today(), sessions: G.sessions.concat([{ id: this.rid(), what: st.pWhat.trim() || 'Work', stopId: (this.stepOf(G, { what: st.pWhat }) || {}).id || null, guess, actual, date: this.today() }]) }), { pastOpen: false });
        this.toast('Logged ' + this.fmtMin(actual) + '.');
      },
      toggleFinish: () => {
        if (!g) return;
        const now = !g.done;
        // it stays where it is while you are looking at it; it changes skies when you leave
        if (!this.hold) this.hold = { id: String(g.id), far: this.isFar(g) };
        this.updateGoal(g.id, (G) => ({ ...G, done: now, doneDate: now ? this.today() : null, startDate: G.startDate || this.today() }));
        if (now) { this.burst(g.id, g.stops.length, 'nova'); this.later(() => this.setState({ celebrate: String(g.id) }), 500); }
      },
      askDelete: () => this.setState({ delAsk: true }),
      cancelDelete: () => this.setState({ delAsk: false }),
      confirmDelete: () => {
        if (!g) return;
        this.setGoals(this.state.goals.filter((x) => String(x.id) !== String(g.id)), { panel: null, activeId: null, delAsk: false });
        this.enterLock = performance.now() + 1100;
        this.pendingFit = true;
        this.toast('That goal is gone from your sky.');
      },
      // new goal
      nTitle: s.nTitle, nWhy: s.nWhy, nStart: s.nStart, nErr: s.nErr, hasNErr: !!s.nErr,
      setNTitle: (e) => this.setState({ nTitle: e.target.value, nErr: '' }),
      setNWhy: (e) => this.setState({ nWhy: e.target.value }),
      setNStart: (e) => this.setState({ nStart: this.parse(e.target.value) ? e.target.value : '' }),
      nPick: !!s.nPick,
      startChips: [
        { label: 'Today', val: today }, { label: 'Tomorrow', val: chipDate(1) }, { label: 'Next Monday', val: nextMonday }, { label: 'Not sure yet', val: '' }
      ].map((c) => ({ label: c.label, pressed: !s.nPick && s.nStart === c.val ? 'true' : 'false', pick: () => this.setState({ nStart: c.val, nPick: false }) }))
        .concat([{ label: 'Pick a date', pressed: s.nPick ? 'true' : 'false', pick: () => { this.setState({ nPick: true, nStart: s.nStart || today }); this.later(() => { try { const el = document.getElementById('n-start'); if (el) el.focus({ preventScroll: true }); } catch (e) {} }, 60); } }]),
      nStartNote: s.nStart ? (s.nStart === today ? 'Day 1 is today.' : this.dnum(s.nStart) < this.dnum(today) ? 'You began ' + this.between(s.nStart, today) + ' days ago.' : 'It begins ' + this.WEEK[this.weekday(s.nStart)] + ', ' + this.fmtDate(s.nStart) + '.') : 'No start date yet. It waits in your sky until you pick one.',
      ...(() => { const n = s.nStops.filter((x) => x.name.trim()).length, m = this.miniOf({ id: s.nextId, stops: Array.from({ length: n }, () => ({ done: false })) }); return { nTh: m.th, nSt: m.st, nCrestCls: 'crest forming ' + (n % 2 ? 'pa' : 'pb'), nCrestNote: n ? n + 1 + ' stars: ' + n + (n === 1 ? ' step' : ' steps') + ' and the goal itself' : 'One star for the goal itself. Each step adds another.' }; })(),
      nStops: s.nStops.map((x, i) => ({
        cls: x.name.trim() ? 'nstop has' : 'nstop', hasName: !!x.name.trim(), kindGroup: 'What kind of step is step ' + (i + 1),
        finPressed: x.kind !== 'ongoing' ? 'true' : 'false', ongPressed: x.kind === 'ongoing' ? 'true' : 'false',
        pickFinish: () => this.setState({ nStops: this.state.nStops.map((y) => (y.id === x.id ? { ...y, kind: 'finish' } : y)) }),
        pickOngoing: () => this.setState({ nStops: this.state.nStops.map((y) => (y.id === x.id ? { ...y, kind: 'ongoing' } : y)) }),
        isFinish: x.kind !== 'ongoing', hours: x.hours || '', hoursLabel: 'Hours for step ' + (i + 1) + ', if you know',
        kindText: x.kind === 'ongoing' ? 'Ongoing' : 'Until done', kindAria: 'Step ' + (i + 1) + ' is ' + (x.kind === 'ongoing' ? 'ongoing. Press to make it until done.' : 'until done. Press to make it ongoing.'),
        toggleKind: () => this.setState({ nStops: this.state.nStops.map((y) => (y.id === x.id ? { ...y, kind: y.kind === 'ongoing' ? 'finish' : 'ongoing' } : y)) }),
        setHours: (e) => this.setState({ nStops: this.state.nStops.map((y) => (y.id === x.id ? { ...y, hours: e.target.value } : y)) }),
        num: i + 1, name: x.name, label: 'Step ' + (i + 1), placeholder: ['First step', 'Second step', 'Third step', 'Fourth step', 'Fifth step', 'Sixth step'][i] || 'Another step',
        canRemove: s.nStops.length > 1, removeLabel: 'Remove step ' + (i + 1),
        set: (e) => this.setState({ nStops: this.state.nStops.map((y) => (y.id === x.id ? { ...y, name: e.target.value } : y)) }),
        remove: () => this.setState({ nStops: this.state.nStops.filter((y) => y.id !== x.id) })
      })),
      nCanAdd: s.nStops.length < 6,
      nAddStop: () => this.setState({ nStops: this.state.nStops.concat([{ id: this.state.nNext, name: '', kind: 'finish', hours: '' }]), nNext: this.state.nNext + 1 }),
      saveNew: (e) => {
        if (e && e.preventDefault) e.preventDefault();
        const st = this.state, title = st.nTitle.trim();
        if (!title) { this.setState({ nErr: 'Write the end goal first.' }); return; }
        const id = st.nextId;
        const goal = { id, title, why: st.nWhy.trim(), startDate: this.parse(st.nStart) ? st.nStart : '', done: false, doneDate: null, example: false, hue: null,
          stops: st.nStops.filter((x) => x.name.trim()).map((x) => ({ id: this.rid(), name: x.name.trim(), kind: x.kind === 'ongoing' ? 'ongoing' : 'finish', target: x.kind !== 'ongoing' && Number(x.hours) > 0 ? Math.round(Number(x.hours) * 60) : 0, done: false, date: null })), sessions: [] };
        // its stars wait for the burst: starting a goal wakes the sundial and sends us into the constellations
        this.born[String(id)] = Infinity;
        this.setGoals(this.assignHues(st.goals.concat([goal])), { nextId: id + 1, panel: null, nErr: '' });
        this.later(() => this.startCine(String(id)), 30);
      },
      // begin
      bGc: bg ? this.rgbOf(this.hues(String(bg.id))[0]) : '206,216,255', bGcl: bg ? this.tint(this.hues(String(bg.id))[0], 0.45) : '206,216,255',
      deckCols: (() => { const n = s.goals.filter((x) => !x.done).length; return n <= 3 ? 3 : n === 4 ? 4 : n <= 6 ? 3 : 4; })(),
      dialP: dialP.toFixed(3), dialCls: gv > 0 ? 'dial' : 'dial empty',
      endsLabel: endT ? 'Ends about ' + this.timeText(endT.h, endT.mi) : 'Drag the light round the dial, tap a time, or type your own.',
      goalChips: s.goals.filter((x) => !x.done).map((x) => ({ label: goalWord(x), ...(() => { const m = this.miniOf(x), fin = x.stops.filter((y) => y.kind !== 'ongoing'); return { th: m.th, st: m.st, gc: this.rgbOf(this.hues(String(x.id))[0]), gcl: this.tint(this.hues(String(x.id))[0], 0.45), sub: !x.stops.length ? 'no steps yet' : !fin.length ? 'ongoing' : fin.filter((y) => y.done).length + ' of ' + fin.length + ' done' }; })(), pressed: String(x.id) === String(s.bGoal) ? 'true' : 'false', pick: () => this.setState({ bGoal: String(x.id), bWhat: this.nextWhat(x), bStop: this.nextStep(x) ? this.nextStep(x).id : '', bErr: '' }) })),
      stepChips: bg ? bg.stops.filter((x) => x.kind === 'ongoing' || !x.done).map((x, i) => ({ cls: i % 2 ? 'stone b' : 'stone a', label: x.name.trim() || 'Step', sub: x.kind === 'ongoing' ? 'ongoing' : x.target ? this.fmtMin((this.spentBy(bg)[x.id] || 0)) + ' of ' + this.fmtMin(x.target) : 'until done', pressed: s.bStop === x.id ? 'true' : 'false', pick: () => this.setState({ bStop: x.id, bWhat: x.name.trim(), bErr: '' }) })) : [],
      hasStepChips: !!(bg && bg.stops.some((x) => x.kind === 'ongoing' || !x.done)),
      hasGoals, noGoals: !hasGoals,
      bWhat: s.bWhat, bGuess: s.bGuess, bErr: s.bErr, hasBErr: !!s.bErr,
      setBWhat: (e) => { const val = e.target.value, m = bg ? this.stepOf(bg, { what: val }) : null; this.setState({ bWhat: val, bStop: m && (m.kind === 'ongoing' || !m.done) ? m.id : '', bErr: '' }); },
      setBGuess: (e) => this.setState({ bGuess: e.target.value, bErr: '' }),
      whatOptions: Array.from(new Set(opts)).slice(0, 20).map((x) => ({ v: x })),
      guessChips: guessVals.map((n, i) => ({ short: String(n), aria: n + ' minutes', deg: (dialAt(i) * 180).toFixed(1), label: n < 60 ? n + ' min' : n === 60 ? '1 h' : n / 60 + ' h', pressed: String(n) === String(s.bGuess) ? 'true' : 'false', pick: () => this.setState({ bGuess: String(n), bErr: '' }) })),
      hasHint: !!bm,
      hintText: bm ? 'The last ' + (bm.n === 1 ? 'time' : bm.n + ' times') + ', “' + bm.name + '” took you ' + this.fmtMin(bm.avgAct) + (bm.n === 1 ? '.' : ' on average.') : '',
      hintButton: bm ? 'Use ' + bm.plan + ' min' : '',
      useHint: () => { if (bm) this.setState({ bGuess: String(bm.plan), bErr: '' }); },
      startSession: (e) => {
        if (e && e.preventDefault) e.preventDefault();
        const st = this.state, sgoal = this.goalById(st.bGoal), guess = Math.round(Number(st.bGuess));
        if (!sgoal) { this.setState({ bErr: 'Pick which goal this session is for.' }); return; }
        if (!st.bWhat.trim()) { this.setState({ bErr: 'Say what you will work on, so your averages make sense.' }); return; }
        if (!(guess > 0 && guess <= 600)) { this.setState({ bErr: 'Choose how many minutes to give it.' }); return; }
        const t2 = this.today();
        if (!sgoal.startDate || this.dnum(sgoal.startDate) > this.dnum(t2)) {
          this.updateGoal(sgoal.id, (G) => ({ ...G, startDate: t2 }));
          this.toast('You began early. Day 1 is today.');
        }
        this.arcT = performance.now();
        this.setState({ panel: 'session', session: { goalId: String(sgoal.id), what: st.bWhat.trim(), stopId: st.bStop || ((this.stepOf(sgoal, { what: st.bWhat }) || {}).id || null), guess, start: Date.now(), paused: 0, pauseAt: null, hit: false }, activeId: String(sgoal.id), bErr: '', result: null });
        // beginning a session wakes the sundial too, and lands on this goal's constellation
        this.startCine(String(sgoal.id), { session: true });
      },
      // session
      sWhat: se ? se.what : '', sGoal: sg ? goalWord(sg) : '',
      elapsed: (hh ? hh + ':' + this.pad(mm) : this.pad(mm)) + ':' + this.pad(ss),
      guessLine: !se ? '' : emin <= se.guess ? 'Planned: ' + this.fmtMin(se.guess) + ' · ends near ' + this.endText(se) : this.fmtMin(Math.max(1, emin - se.guess)) + ' past the time you planned',
      guessCls: se && emin > se.guess ? 'sguess over' : 'sguess',
      pauseLabel: se && se.pauseAt ? 'Resume' : 'Pause',
      glassCls: se && se.pauseAt ? 'glass paused' : 'glass',
      // the rim of the little dial fills as the planned time is used up
      sArc: (169.65 * (se && se.guess > 0 ? Math.min(1, emin / se.guess) : 0)).toFixed(1) + ' 170',
      togglePause: () => {
        const x = this.state.session;
        if (!x) return;
        const now = Date.now();
        this.setState({ session: x.pauseAt ? { ...x, paused: x.paused + (now - x.pauseAt), pauseAt: null } : { ...x, pauseAt: now } });
      },
      stopSession: () => {
        const x = this.state.session;
        if (!x) return;
        const sgx = this.goalById(x.goalId), actual = Math.max(1, Math.round(this.elapsedMs() / 60000));
        const lk = sgx ? this.stepOf(sgx, x) : null, stop = lk && lk.kind !== 'ongoing' && !lk.done ? lk : null;
        this.setState({ session: { ...x, pauseAt: x.pauseAt || Date.now() }, result: { actual: String(actual), guess: x.guess, reach: false, stopId: stop ? stop.id : null, stopName: stop ? stop.name : '' } });
      },
      cancelSession: () => {
        this.setState({ session: null, result: null, panel: null });
        this.toast('Session cancelled. Nothing was logged.');
        this.flyTo(this.fitView(), 1000);
      },
      backToSession: () => this.backToSession(),
      // result
      showResult: !!r,
      rActual: r ? r.actual : '',
      setRActual: (e) => this.setState({ result: { ...this.state.result, actual: e.target.value } }),
      rGap: !r ? '' : !ra ? 'How many minutes did you spend?' : rd === 0 ? 'Right on the ' + this.fmtMin(r.guess) + ' you planned.' : 'You planned ' + this.fmtMin(r.guess) + ' and spent ' + this.fmtMin(Math.abs(rd)) + (rd > 0 ? ' more' : ' less') + ' (' + Math.round((Math.abs(rd) / Math.max(1, r.guess)) * 100) + '%). Now you know a little more about where your time goes.',
      rHasStop: !!(r && r.stopId),
      rPlanText: r ? this.fmtMin(r.guess) : '', rSpentText: r && ra ? this.fmtMin(ra) : '…',
      rPlanPct: r ? Math.round((r.guess / Math.max(1, r.guess, ra || 0)) * 100) : 0, rSpentPct: r && ra ? Math.round((ra / Math.max(1, r.guess, ra)) * 100) : 0,
      rSpentCls: r && ra > r.guess ? 'fill over' : 'fill r',
      rReachPressed: r && r.reach ? 'true' : 'false',
      rReachFill: r && r.reach ? '#FFE39A' : 'none',
      rReachLabel: r && r.reach ? 'Yes, “' + r.stopName + '” is reached' : 'Did you reach “' + (r ? r.stopName : '') + '”? Press if yes',
      toggleReach: () => this.setState({ result: { ...this.state.result, reach: !this.state.result.reach } }),
      saveResult: (e) => {
        if (e && e.preventDefault) e.preventDefault();
        const st = this.state, rr = st.result, x = st.session;
        if (!rr || !x) return;
        const actual = Math.round(Number(rr.actual));
        if (!(actual > 0)) return;
        const gid = x.goalId, sgx = this.goalById(gid);
        if (!sgx) { this.setState({ session: null, result: null, panel: null }); return; }
        const idx = rr.reach ? sgx.stops.findIndex((y) => y.id === rr.stopId) : -1;
        this.updateGoal(gid, (G) => ({
          ...G, startDate: G.startDate || this.today(),
          stops: G.stops.map((y) => (rr.reach && y.id === rr.stopId ? { ...y, done: true, date: this.today() } : y)),
          sessions: G.sessions.concat([{ id: this.rid(), what: x.what || 'Work', stopId: x.stopId || ((this.stepOf(G, x) || {}).id || null), guess: x.guess, actual, date: this.today() }])
        }), { session: null, result: null });
        this.openGoal(gid);
        if (idx >= 0) this.later(() => this.burst(gid, idx), 900);
        this.toast('Logged ' + this.fmtMin(actual) + ' on “' + (x.what || 'Work') + '”.' + (idx >= 0 ? ' A new star is lit.' : ''));
      },
      discardResult: () => {
        this.setState({ session: null, result: null, panel: null });
        this.toast('That session was not logged.');
        this.flyTo(this.fitView(), 1000);
      },
      // celebration
      showCelebrate: !!cg,
      cTitle: cg ? goalWord(cg) : '',
      cText: cg ? this.celebrateText(cg, today) : '',
      cTh: cg ? this.miniOf(cg).th : 'polygon(0px 0px, 0px 0px, 0px 0px)', cSt: cg ? this.miniOf(cg).st : 'polygon(0px 0px, 0px 0px, 0px 0px)',
      celebrateSky: () => { this.setState({ celebrate: null, panel: null }); this.releaseHold(); this.layout(); this.enterLock = performance.now() + 1100; this.flyTo(this.fitView(), 1100); },
      celebrateStay: () => this.setState({ celebrate: null }),
      // feedback
      hasToast: !!s.toast, toast: s.toast,
      flashOn: s.flashOn, flashCls: s.flashKey % 2 ? 'flash fa' : 'flash fb', fx: s.fx, fy: s.fy,
      saveNote: this.canStore ? 'Saved in this browser.' : 'Saving is not available here, so changes reset on reload.'
    };
    return out;
  }
  celebrateText(g, today) {
    const parts = ['Day ' + (g.startDate ? Math.max(1, this.between(g.startDate, today) + 1) : 1)];
    const mins = g.sessions.reduce((a, x) => a + x.actual, 0);
    if (mins > 0) parts.push(this.fmtMin(mins) + ' of real work');
    if (g.stops.length) parts.push(g.stops.filter((x) => x.done).length + ' of ' + g.stops.length + ' stars on the way');
    return parts.join(', ') + '. Its star stays lit in your sky.';
  }
  endText(se) {
    const end = this.ptClock(se.start + (se.guess * 60000) + se.paused + (se.pauseAt ? Date.now() - se.pauseAt : 0));
    return this.timeText(end.h, end.mi);
  }
  toggleStop(gid, sid, i) {
    const g = this.goalById(gid);
    if (!g) return;
    const x = g.stops.find((y) => y.id === sid);
    if (!x || x.kind === 'ongoing') return;
    const now = !x.done;
    this.updateGoal(gid, (G) => ({ ...G, startDate: G.startDate || this.today(), stops: G.stops.map((y) => (y.id === sid ? { ...y, done: now, date: now ? this.today() : null } : y)) }));
    if (now) {
      this.burst(gid, i);
      const rest = g.stops.filter((y) => y.id !== sid && !y.done && y.kind !== 'ongoing').length;
      this.toast(rest ? '“' + (x.name.trim() || 'That step') + '” is done. Its star is lit.' : 'Every step is done. The goal star is next.');
    }
  }
}
