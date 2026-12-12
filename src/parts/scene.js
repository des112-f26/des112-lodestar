
  // ---------- canvases and input ----------
  D = 2600;
  // the sundial: a meridian ring, an hour ring at right angles to the polar axis, and a bridge along that axis
  AX = (() => { const f = (38.5 * Math.PI) / 180, c = Math.cos(f), s = Math.sin(f); return { phi: f, P: [c, s, 0], Q: [-s, c, 0], E: [0, 0, 1] }; })();
  TEXR = 214; BRK = 140 / 186; PLAIN = [0.5, 0.62]; SPOT = 177; PIN = 46; RB = 440;
  M = null; bufPool = {}; sunNow = null; bc = null; bcAt = 0;

  setCanvas = (el) => {
    this.cv = el;
    if (el) { this.ctx = el.getContext('2d'); this.startLoop(); }
  };
  setGL = (el) => {
    if (this.glcv && this.glcv !== el) { this.detach(this.glcv); this.gl = null; this.G3 = null; }
    this.glcv = el;
    if (el) { this.attach(el); this.initGL(el); this.startLoop(); }
  };
  setLabels = (el) => { this.labelsEl = el; this.nodesAt = 0; };
  setSkyCanvas = (el) => { this.skyEl = el; this.skyKey = ''; this.skyTf = ''; };
  setAura = (el) => { this.auraEl = el; this.auraSt = {}; };
  setRaysA = (el) => { this.rayA = el; this.rayASt = {}; this.flares.k = 0; };
  setRaysB = (el) => { this.rayB = el; this.rayBSt = {}; this.flares.k = 0; };
  setAuraSoul = (el) => { this.auraSoulEl = el; this.auraSoulSt = {}; };
  attach(el) {
    try { el.tabIndex = 0; } catch (e) {}
    el.addEventListener('pointerdown', this.onDown);
    el.addEventListener('pointermove', this.onMove);
    el.addEventListener('pointerup', this.onUp);
    el.addEventListener('pointercancel', this.onUp);
    el.addEventListener('pointerleave', this.onLeave);
    el.addEventListener('dblclick', this.onDbl);
    el.addEventListener('keydown', this.onKey);
    el.addEventListener('gesturestart', this.onGesture, { passive: false });
    el.addEventListener('gesturechange', this.onGesture, { passive: false });
    el.addEventListener('gestureend', this.onGesture, { passive: false });
    el.addEventListener('webglcontextlost', this.onLost, false);
    el.addEventListener('webglcontextrestored', this.onRestored, false);
    this.wheelHost = el.parentNode || el;
    this.wheelHost.addEventListener('wheel', this.onWheel, { passive: false });
  }
  detach(el) {
    el.removeEventListener('pointerdown', this.onDown);
    el.removeEventListener('pointermove', this.onMove);
    el.removeEventListener('pointerup', this.onUp);
    el.removeEventListener('pointercancel', this.onUp);
    el.removeEventListener('pointerleave', this.onLeave);
    el.removeEventListener('dblclick', this.onDbl);
    el.removeEventListener('keydown', this.onKey);
    el.removeEventListener('gesturestart', this.onGesture);
    el.removeEventListener('gesturechange', this.onGesture);
    el.removeEventListener('gestureend', this.onGesture);
    el.removeEventListener('webglcontextlost', this.onLost);
    el.removeEventListener('webglcontextrestored', this.onRestored);
    if (this.wheelHost) this.wheelHost.removeEventListener('wheel', this.onWheel);
  }
  onLost = (e) => { e.preventDefault(); this.gl = null; this.G3 = null; };
  onRestored = () => { if (this.glcv) this.initGL(this.glcv); };
  pt(e) { const r = (this.glcv || this.cv).getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }

  // the figure turns; the sky stays where it is
  // turned and seen a little from above, so both rings read as ellipses and the light on the hour ring stays in view all day
  restPose() { return this.qNorm(this.qMul(this.qAxis(1, 0, 0, 0.25), this.qAxis(0, 1, 0, -0.6))); }
  // the pose is a turn about the upright axis (it spins all the way round) and a tip toward or away from us
  // (limited, so it never ends up rolled over sideways): side-to-side always spins, up-and-down always tips
  REST = { yaw: -0.6, pitch: 0.25 };
  PITCH = 1.25;
  setPose(yaw, pitch) {
    this.yaw = yaw; this.pitch = this.clamp(pitch, -this.PITCH, this.PITCH);
    this.q = this.qNorm(this.qMul(this.qAxis(1, 0, 0, this.pitch), this.qAxis(0, 1, 0, this.yaw)));
  }
  ensurePose() { if (!this.q) { this.qRest = this.restPose(); this.setPose(this.REST.yaw, this.REST.pitch); } }
  turnBy(dx, dy) {
    if (!dx && !dy) return;
    this.ensurePose();
    this.setPose(this.yaw + dx * 0.0085, this.pitch + dy * 0.0085);
  }
  // how far a drag turns it follows its size on screen, so the surface stays under the pointer when it is big
  // tipping gets stiffer over the last part of its range (only on the way out; coming back is free)
  tipGive(dy) {
    const p = this.pitch || 0;
    if (!dy || dy * p <= 0) return 1;
    const u = this.clamp((Math.abs(p) / this.PITCH - 0.55) / 0.45, 0, 1);
    return 1 - u * u * (3 - 2 * u);
  }
  dragGain() { return this.clamp(1 / (214 * this.CS * this.cam.z), 0.0026, 0.0085) / 0.0085; }
  // the inner rings hang on pivots: when the sundial is spun or tipped they lag, swing and settle again, like a gyroscope.
  // gimH: the hour ring folding on its pivots in the outer ring; gimB: the bridge turning on the polar axis
  stepRings(dt) {
    if (!this.q) return;
    const R = this.rings, y = this.yaw, p = this.pitch;
    if (R.y == null || this.reduce || this.cine) { R.y = y; R.p = p; R.wy = R.wp = 0; if (this.reduce || this.cine) { R.h = R.b = R.vh = R.vb = 0; this.gimH = 0; this.gimB = 0; } return; }
    const s = Math.min(0.05, dt / 1000);
    const wy = this.clamp((y - R.y) / s, -30, 30), wp = this.clamp((p - R.p) / s, -30, 30);
    R.y = y; R.p = p;
    // the speed is smoothed over about a tenth of a second, and slow turning does not move the rings at all:
    // they lean out in proportion to how fast it spins, and ease home (with one soft overshoot) as it slows
    const kf = 1 - Math.exp(-(s * 1000) / 110), fy = R.wy + (wy - R.wy) * kf, fp = R.wp + (wp - R.wp) * kf;
    R.wy = fy; R.wp = fp;
    const dz = (w) => (Math.abs(w) <= 1.3 ? 0 : w - Math.sign(w) * 1.3), ey = dz(fy), ep = dz(fp);
    const tH = this.clamp(0.05 * ey + 0.07 * ep, -0.7, 0.7), tB = this.clamp(0.085 * ey - 0.09 * ep, -1.3, 1.3);
    R.vh += (36 * (tH - R.h) - 5.6 * R.vh) * s; R.vb += (49 * (tB - R.b) - 6.4 * R.vb) * s;
    R.h += R.vh * s; R.b += R.vb * s;
    if (!tH && Math.abs(R.h) < 0.003 && Math.abs(R.vh) < 0.02) { R.h = 0; R.vh = 0; }
    if (!tB && Math.abs(R.b) < 0.003 && Math.abs(R.vb) < 0.02) { R.b = 0; R.vb = 0; }
    this.gimH = R.h; this.gimB = R.b;
  }
  // the beam only lands on the time when the rings hang true: it fades while they swing and returns as they settle
  beamK() { const u = this.clamp(1 - (Math.abs(this.gimH) + Math.abs(this.gimB) - 0.02) / 0.22, 0, 1); return u * u * (3 - 2 * u); }
  resetFigure(dur) {
    this.ensurePose();
    const TAU = Math.PI * 2, y1 = this.REST.yaw + TAU * Math.round((this.yaw - this.REST.yaw) / TAU);
    this.figTween = { t0: performance.now(), dur: this.reduce ? 1 : dur || 900, y0: this.yaw, p0: this.pitch, y1, p1: this.REST.pitch };
    this.turnV = [0, 0]; this.dragAcc = [0, 0];
  }
  figQ(now) {
    this.ensurePose();
    const T = this.figTween;
    if (T) {
      const k = Math.min(1, (now - T.t0) / T.dur), e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
      this.setPose(T.y0 + (T.y1 - T.y0) * e, T.p0 + (T.p1 - T.p0) * e);
      if (k >= 1) { this.figTween = null; this.setPose(this.REST.yaw, this.REST.pitch); }
    }
    const idle = !this.reduce && !this.cine && !this.ptrs.size && !this.turnV[0] && !this.turnV[1] && !this.figTween && now - this.idleAt > 900;
    this.sway += ((idle ? 1 : 0) - this.sway) * 0.035;
    let q = this.spinYaw ? this.qMul(this.qAxis(0, 1, 0, this.spinYaw), this.q) : this.q;
    const L = this.lean, want = this.introOn && !this.reduce && this.ptrAt && !this.ptrs.size && this.W ? [this.ptrAt[0] / this.W - 0.5, this.ptrAt[1] / this.H - 0.5] : [0, 0];
    L[0] += (want[0] - L[0]) * 0.05; L[1] += (want[1] - L[1]) * 0.05;
    if (Math.abs(L[0]) > 0.0008 || Math.abs(L[1]) > 0.0008) q = this.qMul(this.qMul(this.qAxis(0, 1, 0, 0.55 * L[0]), this.qAxis(1, 0, 0, 0.4 * L[1])), q);
    if (this.sway < 0.002) return q;
    const s = this.sway;
    return this.qMul(this.qMul(this.qMul(this.qAxis(0, 1, 0, 0.11 * s * Math.sin(now / 1300)), this.qAxis(1, 0, 0, 0.06 * s * Math.sin(now / 1750 + 1))), this.qAxis(0, 0, 1, 0.025 * s * Math.sin(now / 2300 + 2))), q);
  }
  onDown = (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (!this.glcv) return;
    if (this.cine) { this.skipCine(); return; }
    const p = this.pt(e);
    try { this.glcv.setPointerCapture(e.pointerId); } catch (err) {}
    try { this.glcv.focus({ preventScroll: true }); } catch (err) {}
    this.ptrs.set(e.pointerId, { x: p[0], y: p[1], x0: p[0], y0: p[1], t0: performance.now(), type: e.pointerType });
    this.figTween = null; this.turnV = [0, 0]; this.dragAcc = [0, 0];
    this.idleAt = performance.now();
    if (this.ptrs.size === 1) {
      this.gesture = { mode: this.onDial(p) ? 'turn' : this.introOn ? 'none' : 'pan', moved: false, samples: [] };
      this.panV = [0, 0];
      this.glcv.style.cursor = 'grabbing';
    } else if (this.ptrs.size === 2 && !this.introOn) {
      const v = Array.from(this.ptrs.values()), a = v[0], b = v[1];
      this.gesture = { mode: 'pinch', moved: true, samples: [], d: Math.hypot(b.x - a.x, b.y - a.y), a: Math.atan2(b.y - a.y, b.x - a.x) };
    }
  };
  onMove = (e) => {
    if (!this.glcv) return;
    const p = this.pt(e), P = this.ptrs.get(e.pointerId);
    if (!P) { this.ptrAt = e.pointerType === 'touch' ? null : p; this.updateHover(p, e.pointerType === 'touch'); return; }
    const g = this.gesture;
    if (!g) return;
    const now = performance.now();
    if (g.mode === 'pinch') {
      P.x = p[0]; P.y = p[1];
      if (this.ptrs.size < 2) return;
      const v = Array.from(this.ptrs.values()), a = v[0], b = v[1];
      const d = Math.hypot(b.x - a.x, b.y - a.y), ang = Math.atan2(b.y - a.y, b.x - a.x);
      if (g.d > 10 && d > 10) { const an = this.zoomAnchor([(a.x + b.x) / 2, (a.y + b.y) / 2]); this.zoomAt(an[0], an[1], this.cam.z * d / g.d, true); }
      g.d = d; g.a = ang;
      this.idleAt = now;
      return;
    }
    const dx = p[0] - P.x, dy = p[1] - P.y;
    if (!g.moved && Math.hypot(p[0] - P.x0, p[1] - P.y0) > 5) g.moved = true;
    P.x = p[0]; P.y = p[1];
    if (!g.moved || g.mode === 'none') return;
    if (g.mode === 'pan') {
      // the sky moves with the pointer, one to one
      this.tween = null; this.zoomTarget = null;
      this.cam.x -= dx / this.cam.z; this.cam.y -= dy / this.cam.z;
      g.samples.push({ t: now, x: dx, y: dy });
      while (g.samples.length > 2 && now - g.samples[0].t > 110) g.samples.shift();
      this.idleAt = now; this.userMoved = true;
      return;
    }
    // it follows the pointer exactly; near the tipping limit it gives less and less, instead of hitting a stop
    const gain = this.dragGain(), sx = dx * gain, sy = dy * gain * this.tipGive(dy);
    this.turnBy(sx, sy);
    g.samples.push({ t: now, x: sx, y: sy });
    while (g.samples.length > 2 && now - g.samples[0].t > 110) g.samples.shift();
    this.idleAt = now;
    this.userMoved = true;
  };
  onUp = (e) => {
    const P = this.ptrs.get(e.pointerId);
    if (!P) return;
    this.ptrs.delete(e.pointerId);
    try { this.glcv.releasePointerCapture(e.pointerId); } catch (err) {}
    const g = this.gesture;
    if (g && g.mode === 'pinch') {
      this.gesture = this.ptrs.size === 1 ? { mode: 'turn', moved: true, samples: [] } : null;
      this.lastZoomAt = performance.now();
      return;
    }
    this.gesture = null;
    if (this.glcv) this.glcv.style.cursor = '';
    if (!g) return;
    const now = performance.now();
    if (!g.moved && e.type === 'pointerup' && now - P.t0 < 600) { this.tap(P.x, P.y, P.type === 'touch'); return; }
    // letting go carries on at the speed of the last tenth of a second, mostly sideways: a flick spins it
    // letting go carries on at exactly the speed it was moving: what was turned between the first and last
    // recent samples, over the time between them. A pointer that had already stopped leaves it still.
    const s = g.samples, n = s.length;
    if (n > 1 && now - s[n - 1].t < 70 && s[n - 1].t > s[0].t) {
      const span = Math.max(8, s[n - 1].t - s[0].t);
      let vx = 0, vy = 0;
      for (let i = 1; i < n; i++) { vx += s[i].x; vy += s[i].y; }
      vx /= span; vy /= span;
      if (g.mode === 'pan') { const sp0 = Math.hypot(vx, vy), lim0 = sp0 > 3 ? 3 / sp0 : 1; if (sp0 > 0.05) this.panV = [vx * lim0, vy * lim0]; return; }
      const sp = Math.hypot(vx, vy), lim = sp > 2.4 ? 2.4 / sp : 1;
      if (sp > 0.03) this.turnV = [vx * lim, vy * lim];
    }
  };
  onLeave = () => { this.ptrAt = null; if (!this.ptrs.size) this.hover = null; };
  // is this point on the sundial (so a drag there should spin it)?
  onDial(p) {
    if (this.inSpace || this.figScale < 0.99) return false;
    const S = this.w2s(0, 0);
    return Math.hypot(p[0] - S[0], p[1] - S[1]) <= this.R.hit * this.CS * this.cam.z * 1.06;
  }
  hitTest(p, touch) {
    const tol = touch ? 26 : 16;
    let best = null, bd = tol;
    this.scr.forEach((s) => { const d = Math.hypot(s.x - p[0], s.y - p[1]); if (d < bd) { bd = d; best = s; } });
    if (best) return { type: 'star', gid: best.gid, k: best.k };
    const S = this.w2s(0, 0);
    if (!this.inSpace && this.figScale > 0.99 && Math.hypot(p[0] - S[0], p[1] - S[1]) <= this.R.hit * this.CS * this.cam.z) return { type: 'face' };
    return null;
  }
  tap(x, y, touch) {
    if (this.introOn) {
      const S = this.w2s(0, 0);
      if (Math.hypot(x - S[0], y - S[1]) <= this.R.hit * this.CS * this.cam.z) this.leaveIntro(); else this.wish(x, y);
      return;
    }
    const h = this.hitTest([x, y], touch);
    if (!h) { this.wish(x, y); return; }
    if (h.type === 'star') this.openGoal(h.gid);
    else if (h.type === 'face') this.enterClock();
  }
  updateHover(p, touch) {
    const h = this.hitTest(p, touch);
    this.hover = h && h.type === 'star' ? h : null;
    if (this.glcv) this.glcv.style.cursor = h && h.type === 'star' ? 'pointer' : '';
  }
  onWheel = (e) => {
    const tg = e.target;
    if (tg && tg.closest && tg.closest('.panel, .resultcard, .sessionbar, .hud, .celebrate, .pill')) return;
    e.preventDefault();
    if (!this.glcv || this.cine || this.introOn) return;
    this.idleAt = performance.now();
    let dy = e.deltaY;
    if (e.deltaMode === 1) dy *= 18; else if (e.deltaMode === 2) dy *= 400;
    if (!dy) return;
    const f = Math.exp(-dy * (e.ctrlKey ? 0.011 : 0.0016));
    const st = this.state;
    if (f < 1 && st.panel && st.panel !== 'session') { this.closePanel(); return; }
    this.tween = null;
    const an = this.zoomAnchor(this.pt(e));
    this.zoomAt(an[0], an[1], (this.zoomTarget ? this.zoomTarget.z : this.cam.z) * f, false);
  };
  zoomAnchor(p) {
    let best = null, bd = 1e9;
    Object.values(this.geo).forEach((G) => {
      const c = this.w2s(G.cx, G.cy), d = Math.hypot(p[0] - c[0], p[1] - c[1]);
      if (d < G.r * this.cam.z * 0.95 && d < bd) { bd = d; best = [p[0], p[1]]; }
    });
    return best || this.w2s(0, 0);
  }
  onDbl = (e) => { e.preventDefault(); this.resetFigure(900); };
  onGesture = (e) => {
    e.preventDefault();
    if (e.type === 'gesturestart') { this.gz = { z: this.cam.z }; return; }
    if (!this.gz || e.type === 'gestureend') { this.gz = null; return; }
    const an = this.zoomAnchor(this.pt(e));
    this.idleAt = performance.now();
    this.zoomAt(an[0], an[1], this.gz.z * (e.scale || 1), true);
  };
  onKey = (e) => {
    const k = e.key;
    if (this.cine) { if (k === 'Escape' || k === 'Enter' || k === ' ') { e.preventDefault(); this.skipCine(); } return; }
    if (this.introOn && !/^Arrow/.test(k)) { if (k === 'Enter' || k === ' ') { e.preventDefault(); this.leaveIntro(); } return; }
    let used = true;
    if (k === 'ArrowLeft') this.turnV = [-0.2, 0];
    else if (k === 'ArrowRight') this.turnV = [0.2, 0];
    else if (k === 'ArrowUp') this.turnV = [0, -0.2];
    else if (k === 'ArrowDown') this.turnV = [0, 0.2];
    else if (k === '+' || k === '=' || k === 'Enter') { const c = this.w2s(0, 0); this.zoomAt(c[0], c[1], this.cam.z * 1.5, false); }
    else if (k === '-' || k === '_') { if (this.state.panel && this.state.panel !== 'session') this.closePanel(); else { const c = this.w2s(0, 0); this.zoomAt(c[0], c[1], this.cam.z / 1.5, false); } }
    else if (k === '0' || k === 'Home') this.recenter();
    else if (k === 'Escape') { if (this.state.panel && this.state.panel !== 'session') this.closePanel(); else used = false; }
    else used = false;
    if (used) { e.preventDefault(); this.idleAt = performance.now(); this.figTween = null; }
  };

  // ---------- the sky camera: zoom only, never dragged ----------
  zoomAt(sx, sy, z, immediate) {
    z = this.clamp(z, this.zMin(), this.zMax());
    const c = this.cam, rx = (sx - this.W / 2) / c.z + c.x, ry = (sy - this.H / 2) / c.z + c.y;
    if (immediate) { c.z = z; c.x = rx - (sx - this.W / 2) / z; c.y = ry - (sy - this.H / 2) / z; this.zoomTarget = null; }
    else this.zoomTarget = { z, sx, sy, rx, ry };
    this.lastZoomAt = performance.now();
    this.lastZoomPt = [sx, sy];
  }
  enterZ() { return Math.max(1.7, this.fitZ * 2.8); }
  zMax() { return this.state.panel ? 5 : this.enterZ() * 1.08; }
  zMin() { return Math.max(0.12, this.fitZ * 0.6); }
  setCam(P, S, z) {
    this.cam.z = z; this.cam.sp = 0;
    this.cam.x = P[0] - (S[0] - this.W / 2) / z;
    this.cam.y = P[1] - (S[1] - this.H / 2) / z;
  }
  flyTo(v, dur, done) {
    if (!v || !this.W) return;
    const c = this.cam;
    this.tween = { t0: performance.now(), dur: this.reduce ? 1 : dur, P0: this.s2w(v.S[0], v.S[1]), P1: v.P, S: v.S, z0: c.z, z1: v.z, done };
    this.zoomTarget = null;
  }
  starPos(G, k, target) {
    const cx = target ? G.tx : G.cx, cy = target ? G.ty : G.cy, a = Math.atan2(cy, cx), q = (target && G.to ? G.to : G.local)[k];
    const ux = Math.cos(a), uy = Math.sin(a);
    return [cx + q[0] * ux - q[1] * uy, cy + q[0] * uy + q[1] * ux];
  }
  decoPos(G, d) {
    const a = Math.atan2(G.cy, G.cx), ux = Math.cos(a), uy = Math.sin(a);
    return [G.cx + d[0] * ux - d[1] * uy, G.cy + d[0] * uy + d[1] * ux];
  }
  fitView() {
    const W = this.W, H = this.H, phone = W <= 720;
    const top = phone ? 188 : 108, bottom = phone ? 236 : 100, side = phone ? 10 : 28;
    const done = this.zone === 'done', R = this.inSpace ? 200 : (this.R.fig + 20) * this.CS, box = done ? [this.FARX - 330, -210, this.FARX + 330, 210] : [-R, -R, R, R];
    const ext = (x, y) => { box[0] = Math.min(box[0], x); box[1] = Math.min(box[1], y); box[2] = Math.max(box[2], x); box[3] = Math.max(box[3], y); };
    const all = Object.values(this.geo).filter((G) => !!G.far === done);
    all.forEach((G) => G.local.forEach((q, k) => { const p = this.starPos(G, k, true); ext(p[0] - 28, p[1] - 28); ext(p[0] + 28, p[1] + 28); }));
    let z = 1, b = box.slice();
    for (let pass = 0; pass < 2; pass++) {
      b = box.slice();
      all.forEach((G) => {
        const p = this.starPos(G, G.local.length - 1, true), up = Math.sin(Math.atan2(G.ty, G.tx)) < -0.2;
        const lx = (phone ? 20 : 70) / z, ly = (phone ? 44 : 58) / z;
        b[0] = Math.min(b[0], p[0] - lx); b[2] = Math.max(b[2], p[0] + lx);
        if (up) b[1] = Math.min(b[1], p[1] - ly); else b[3] = Math.max(b[3], p[1] + ly);
      });
      z = Math.min((W - 2 * side) / (b[2] - b[0]), (H - top - bottom) / (b[3] - b[1]));
      z = this.clamp(z, 0.16, 1.45);
    }
    const P = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2], S = [W / 2, top + (H - top - bottom) / 2];
    this.fitZ = z;
    this.fitC = [P[0] - (S[0] - W / 2) / z, P[1] - (S[1] - H / 2) / z];
    return { P, S, z };
  }
  viewFor(kind, id) {
    const W = this.W, H = this.H, phone = W <= 720;
    let P = [0, 0], rW = (this.R.fig - 10) * this.CS, S, rPx;
    if (kind === 'goal') {
      const G = this.geo[String(id)];
      if (!G) return null;
      P = [G.tx, G.ty]; rW = G.r;
    }
    if (kind === 'session') {
      const se = this.state.session, G = se && this.inSpace ? this.geo[String(se.goalId)] : null;
      if (G) { P = [G.tx, G.ty]; rW = Math.max(G.r, 140) * 1.1; }
      const bar = phone ? 260 : 170;
      S = [W / 2, 70 + (H - bar - 70) / 2];
      rPx = Math.min(W / 2 - 8, (H - bar - 70) / 2) * 0.97;
    } else if (phone) {
      const sheet = Math.round(H * 0.62);
      S = [W / 2, (H - sheet) / 2 + 6];
      rPx = Math.min(W / 2, (H - sheet) / 2) * 0.88;
    } else {
      const pw = Math.min(480, W - 32) + 24;
      S = [(W - pw) / 2, H / 2];
      rPx = Math.min((W - pw) / 2, H / 2 - 40) * 0.86;
    }
    return { P, S, z: this.clamp(rPx / rW, 0.15, 4) };
  }
  recenter() {
    const st = this.state;
    if (st.panel && st.panel !== 'session') this.setState({ panel: null, delAsk: false, pastOpen: false });
    this.enterLock = performance.now() + 1000;
    this.flyTo(this.fitView(), 1000);
    this.resetFigure(1000);
  }
  clampCam() {
    const c = this.cam;
    if (this.cine && this.cine.kind === 'in' && !this.cine.boomed) return;
    c.z = this.clamp(c.z, 0.1, 6);
    if (this.tween || !this.fitted || this.introOn) return;
    const pn = this.state.panel;
    if (pn) {
      // with a goal open you can drag around its constellation, but not lose it: the point you are looking at stays within reach of it
      const G = pn === 'goal' ? this.geo[String(this.state.activeId)] : pn === 'session' && this.inSpace && this.state.session ? this.geo[String(this.state.session.goalId)] : null;
      if (!G) return;
      const v = this.viewFor(pn === 'goal' ? 'goal' : 'session', G.id), w = this.s2w(v.S[0], v.S[1]), dxw = w[0] - G.cx, dyw = w[1] - G.cy, d = Math.hypot(dxw, dyw), lim = G.r * 1.15 + 40;
      if (d > lim) { c.x -= (dxw / d) * (d - lim); c.y -= (dyw / d) * (d - lim); this.panV = [0, 0]; }
      return;
    }
    const k = Math.max(0, 1 - this.fitZ / c.z), ex = (this.W / 2 / this.fitZ) * k + 60 / c.z, ey = (this.H / 2 / this.fitZ) * k + 60 / c.z;
    c.x = this.clamp(c.x, this.fitC[0] - ex, this.fitC[0] + ex);
    c.y = this.clamp(c.y, this.fitC[1] - ey, this.fitC[1] + ey);
  }

  // ---------- opening things ----------
  openGoal(id) {
    id = String(id);
    const G = this.geo[id], g = this.goalById(id);
    if (!G || !g) return;
    const s = this.w2s(G.cx, G.cy);
    this.popId = null;
    if (this.hold && this.hold.id !== id) { this.releaseHold(); this.layout(); }
    this.setState({ panel: 'goal', activeId: id, newStop: '', pastOpen: false, delAsk: false, pErr: '', celebrate: null });
    this.flash(s[0], s[1]);
    this.flyTo(this.viewFor('goal', id), 1350);
    this.idleAt = performance.now();
  }
  defaultGoal() {
    const st = this.state, open = st.goals.filter((g) => !g.done);
    const act = open.find((g) => String(g.id) === String(st.activeId));
    if (act) return act;
    let best = null, bd = '';
    open.forEach((g) => g.sessions.forEach((x) => { if (x.date > bd) { bd = x.date; best = g; } }));
    return best || open[0] || null;
  }
  // the step to work on next: the first unfinished one, else an ongoing one
  nextStep(g) { return g ? g.stops.find((x) => x.kind !== 'ongoing' && !x.done) || g.stops.find((x) => x.kind === 'ongoing') || null : null; }
  nextWhat(g) {
    if (!g) return '';
    const next = this.nextStep(g);
    return next ? next.name : g.sessions.length ? g.sessions[g.sessions.length - 1].what : '';
  }
  enterClock() {
    const st = this.state;
    if (st.session) { this.backToSession(); return; }
    this.homeZone();
    const g = this.defaultGoal(), s = this.w2s(0, 0);
    this.setState({ panel: 'begin', bGoal: g ? String(g.id) : '', bWhat: this.nextWhat(g), bStop: this.nextStep(g) ? this.nextStep(g).id : '', bGuess: '', bErr: '', activeId: g ? String(g.id) : st.activeId });
    this.flash(s[0], s[1]);
    this.flyTo(this.viewFor('clock'), 1100);
    this.resetFigure(1100);
    this.idleAt = performance.now();
  }
  closePanel() {
    const st = this.state;
    if (!st.panel || st.panel === 'session') return;
    this.setState({ panel: null, delAsk: false, pastOpen: false });
    this.releaseHold(); this.layout();
    this.enterLock = performance.now() + 1100;
    this.flyTo(this.fitView(), 1050);
  }
  backToSession() {
    const se = this.state.session;
    if (!se) return;
    if (!this.inSpace) { this.startCine(String(se.goalId), { session: true }); return; }
    this.setState({ panel: 'session' });
    this.flyTo(this.viewFor('session'), 1000);
  }
  elapsedMs() {
    const s = this.state.session;
    if (!s) return 0;
    const now = Date.now();
    return Math.max(0, now - s.start - s.paused - (s.pauseAt ? now - s.pauseAt : 0));
  }
  burst(gid, k, type) { this.fx.push({ gid: String(gid), k, type: type || 'burst', t0: performance.now(), dur: type === 'nova' ? 2400 : type === 'spark' ? 900 : 1500 }); }

  // ---------- the frame loop ----------
  startLoop() {
    if (this.raf || typeof requestAnimationFrame !== 'function') return;
    this.last = performance.now();
    const step = (now) => {
      this.raf = requestAnimationFrame(step);
      try { this.frame(now); } catch (err) { if (!this.errShown) { this.errShown = true; try { console.error(err); } catch (e) {} } }
    };
    this.raf = requestAnimationFrame(step);
  }
  // frames that keep coming slowly mean the device cannot keep up: step the drawing resolution down (2 → 1.5 → 1.25 → 1)
  pace(raw, now) {
    if (!(raw > 0) || raw > 1000) return;
    if (!this.paceAt) { this.paceAt = now; return; }
    this.slowEma = this.slowEma == null ? Math.min(raw, 200) : this.slowEma * 0.95 + Math.min(raw, 200) * 0.05;
    if (now - this.paceAt < 2500 || this.cine) return;
    if (this.slowEma > 26 && this.dprCap > 1) {
      this.dprCap = this.dprCap > 1.5 ? 1.5 : this.dprCap > 1.25 ? 1.25 : 1;
      this.paceAt = now; this.slowEma = 16.7;
    }
  }
  stopLoop() { if (this.raf && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(this.raf); this.raf = 0; }
  resize(w, h, dpr) {
    this.W = w; this.H = h; this.dpr = dpr;
    this.cv.width = Math.round(w * dpr); this.cv.height = Math.round(h * dpr);
    if (!this.sky || this.sky.T < Math.hypot(w, h) * 1.45) this.makeSky();
    this.bgKey = '';
    this.layoutKey = '';
    this.reframe = true;
  }
  frame(now) {
    const cv = this.cv;
    if (!cv || !this.ctx) return;
    const raw = now - (this.last || now), dt = Math.min(50, Math.max(1, raw));
    this.last = now;
    this.pace(raw, now);
    const w = cv.clientWidth, h = cv.clientHeight;
    if (!w || !h) return;
    const dpr = Math.min(this.dprCap, 2, (typeof window !== 'undefined' && window.devicePixelRatio) || 1);
    if (w !== this.W || h !== this.H || dpr !== this.dpr) this.resize(w, h, dpr);
    if (!this.state.loaded) return;
    try {
      const fs = document.fonts ? document.fonts.status : '';
      if (fs !== this.fontState) { this.fontState = fs; this.cw = {}; this.dialAt = 0; this.bc = null; }
      if (!this.dialFonts && document.fonts && document.fonts.load) {
        this.dialFonts = true;
        document.fonts.load('900 87px "Playfair Display"').then(() => { this.dialAt = 0; this.bc = null; }, () => {});
      }
    } catch (e) {}
    this.layout();
    this.stepMorphs(now);
    if (this.regoal) { const id = this.regoal; this.regoal = null; if (this.state.panel === 'goal' && String(this.state.activeId) === id && !this.cine) this.flyTo(this.viewFor('goal', id), 950); }
    if (!this.fitted) { let v = this.fitView(); if (this.introOn) v = this.introView(); this.setCam(v.P, v.S, v.z); this.fitted = true; this.reframe = false; }
    if (this.reframe) {
      this.reframe = false;
      const p = this.state.panel;
      if (this.introOn) { this.fitView(); const v = this.introView(); this.tween = null; this.setCam(v.P, v.S, v.z); }
      else if (p === 'goal') this.flyTo(this.viewFor('goal', this.state.activeId), 400);
      else if (p === 'begin') this.flyTo(this.viewFor('clock'), 400);
      else if (p === 'session') this.flyTo(this.viewFor('session'), 400);
      else if (p !== 'new') this.flyTo(this.fitView(), 400);
    }
    if (this.pendingOpen && this.geo[this.pendingOpen]) { const id = this.pendingOpen; this.pendingOpen = null; this.openGoal(id); }
    if (this.pendingFit) { this.pendingFit = false; this.flyTo(this.fitView(), 1000); }
    this.physics(now, dt);
    this.draw(now);
    this.renderGL(now);
    this.placeLabels(now);
  }
  slots(n, portrait, space) {
    const L = [[490, -215], [510, 175], [-490, -215], [-510, 175], [290, -470], [-290, 470], [290, 470], [-290, -470]];
    const P = [[200, -500], [-200, -520], [200, 520], [-200, 500], [0, -820], [0, 840], [230, -1080], [-230, 1100]];
    const base = portrait ? P : L, out = [], k = space ? (portrait ? 0.7 : 0.64) : 0.74;
    for (let i = 0; i < n; i++) {
      if (i < base.length) out.push([base[i][0] * k, base[i][1] * k]);
      else { const j = i - base.length, r = (1080 + 150 * Math.floor(j / 10)) * k, a = 0.35 + j * 0.63; out.push([Math.cos(a) * r, Math.sin(a) * r]); }
    }
    return out;
  }
  layout() {
    const goals = this.state.goals, portrait = this.H > this.W * 1.05;
    const H0 = this.hold, key = (portrait ? 'p' : 'l') + (this.inSpace ? 's' : '') + '|' + goals.map((g) => g.id + ':' + g.stops.length + (g.done ? 'd' : '')).join(',') + '|' + (H0 ? H0.id + H0.far : '');
    if (key === this.layoutKey) return;
    this.layoutKey = key;
    const near = goals.filter((g) => !this.isFar(g)), far = goals.filter((g) => this.isFar(g));
    const slots = this.slots(near.length, portrait, this.inSpace), next = {};
    near.forEach((g, i) => {
      const id = String(g.id), old = this.geo[id], G = this.shape(g, slots[i][0], slots[i][1]);
      this.carry(old, G, g);
      next[id] = G;
    });
    // the reached goals: rows of up to three (one a row on a tall screen), centred on their own spot
    const cols = portrait ? 1 : Math.min(3, Math.max(1, far.length)), rows = Math.ceil(far.length / cols);
    far.forEach((g, i) => {
      const col = i % cols, row = Math.floor(i / cols), inRow = row === rows - 1 ? far.length - row * cols : cols;
      const id = String(g.id), old = this.geo[id], G = this.shape(g, this.FARX + (col - (inRow - 1) / 2) * 540, (row - (rows - 1) / 2) * 360);
      this.carry(old, G, g);
      G.far = true;
      next[id] = G;
    });
    this.geo = next;
  }
  // What a constellation keeps when the sky is laid out again. If its steps changed it does not jump to its new shape:
  // its stars glide apart to make room, a thread grows out of the step before to the new star's place, and the star lights there.
  carry(old, G, g) {
    G.ids = g.stops.map((x) => String(x.id)).concat(['*']);
    G.to = G.local;
    if (!old) return;
    G.cx = old.cx; G.cy = old.cy; G.s = old.s;
    const oi = old.ids, n = G.ids.length;
    if (!oi) return;
    if (oi.length === n && oi.every((v, i) => v === G.ids[i])) {
      // the same stars: whatever was moving carries on
      G.lp = old.lp;
      if (old.morph) { G.local = old.local; G.morph = old.morph; G.motes = old.motes; }
      return;
    }
    if (this.reduce || this.cine || this.introOn) return;
    const now = performance.now(), OM = old.morph, at = {}, was = {};
    oi.forEach((v, i) => { at[v] = old.local[i]; was[v] = i; });
    const from = G.ids.map((v) => (at[v] ? at[v].slice() : null)), first = from.findIndex((q) => q), src = {}, ord = [], g0 = {}, sp = {}, o = [], shift = {};
    if (first < 0) return;
    // a new star leaves from the star before it, or from the one after it if nothing comes before
    for (let k = first - 1; k >= 0; k--) { src[k] = k + 1; ord.push(k); }
    for (let k = first + 1; k < n; k++) if (!from[k]) { src[k] = k - 1; ord.push(k); }
    const lag = 330, gdur = 850;
    ord.forEach((k, i) => { from[k] = from[src[k]].slice(); g0[k] = now + lag + i * 300; });
    const lab = [];
    G.ids.forEach((v, k) => {
      const ko = was[v];
      if (ko === undefined) return;
      if (old.lp && old.lp[ko]) lab[k] = old.lp[ko].slice();
      // a star that was still on its way to being lit carries on lighting
      if (OM && OM.g0[ko] !== undefined && now - OM.g0[ko] < OM.gdur) { g0[k] = OM.g0[ko]; sp[k] = OM.sp[ko]; }
      o[k] = ko - (OM && OM.shift[ko] ? OM.shift[ko] * (1 - OM.e) : 0);
    });
    ord.forEach((k) => { o[k] = o[src[k]]; });
    o.forEach((v, k) => { if (Math.abs(k - v) > 1e-6) shift[k] = k - v; });
    // the faint dust spreads with the constellation; the stardust that circled a star drifts to its new one
    let dust = null;
    if (old.dust && old.dust.length === G.dust.length && old.dust.some((d, i) => Math.abs(d[0] - G.dust[i][0]) > 0.01)) { dust = old.dust.map((d, i) => [d[0], G.dust[i][0]]); G.dust.forEach((d, i) => { d[0] = dust[i][0]; }); }
    G.motes.forEach((m, i) => {
      const om = old.motes && old.motes[i];
      if (!om) { m.nw = 1; return; }
      if (om.q0 || oi[om.k] !== G.ids[m.k]) { const q = this.moteAt(old, om); if (q) m.q0 = [q[0], q[1]]; else m.nw = 1; }
    });
    G.local = from.map((q) => q.slice());
    G.morph = { t0: now, dur: 800, gdur, tail: 380, e: 0, from, src, ord, g0, sp, shift, dust, lab, deco0: old.deco, dim0: OM ? this.aheadDim(OM, now) * (1 - OM.ord.reduce((m, k) => (OM.src[k] === k - 1 ? Math.max(m, this.aheadK(OM, k, now)) : m), 0)) : 0 };
    if (this.state.panel === 'goal' && String(this.state.activeId) === G.id) this.regoal = G.id;
  }
  // move every constellation that is changing shape one frame on
  stepMorphs(now) {
    const geo = this.geo, ease = (p) => p * p * p * (p * (p * 6 - 15) + 10);
    for (const id in geo) {
      const G = geo[id], M = G.morph;
      if (!M) continue;
      const p = this.clamp((now - M.t0) / M.dur, 0, 1), e = ease(p), L = G.local, T = G.to;
      let busy = p < 1;
      M.e = e;
      for (let k = 0; k < T.length; k++) if (M.src[k] === undefined) { const a = M.from[k]; L[k][0] = a[0] + (T[k][0] - a[0]) * e; L[k][1] = a[1] + (T[k][1] - a[1]) * e; }
      M.ord.forEach((k) => { const a = L[M.src[k]], e2 = ease(this.clamp((now - M.g0[k]) / M.gdur, 0, 1)); L[k][0] = a[0] + (T[k][0] - a[0]) * e2; L[k][1] = a[1] + (T[k][1] - a[1]) * e2; });
      for (const k in M.g0) {
        const p2 = (now - M.g0[k]) / M.gdur;
        if (p2 < 1) busy = true;
        if (!M.sp[k] && p2 >= 0.8) { M.sp[k] = 1; this.burst(id, +k, 'spark'); }
        // the link on from a new star is drawn last
        if (M.src[k] === k - 1 && +k < T.length - 1 && now < M.g0[k] + M.gdur * 0.88 + M.tail) busy = true;
      }
      if (M.dust) M.dust.forEach((d, i) => { G.dust[i][0] = d[0] + (d[1] - d[0]) * e; });
      if (!busy) { G.local = G.to; G.morph = null; G.motes.forEach((m) => { m.q0 = null; m.nw = 0; }); }
    }
  }
  // where a constellation's stars will be on screen once it has finished changing shape
  finalPts(G, now) {
    if (G._fAt === now && G._f) return G._f;
    const a = Math.atan2(G.cy, G.cx), ux = Math.cos(a), uy = Math.sin(a);
    G._fAt = now; G._f = G.to.map((q) => this.w2s(G.cx + q[0] * ux - q[1] * uy, G.cy + q[0] * uy + q[1] * ux));
    return G._f;
  }
  // how lit a star that is growing in is: 0 while its thread is still on the way, 1 once it shines
  growK(G, k, now) {
    const M = G.morph, t0 = M ? M.g0[k] : undefined;
    return t0 === undefined ? 1 : this.clamp(((now - t0) / M.gdur - 0.6) / 0.36, 0, 1);
  }
  // how far a growing star has come from the star it left, 0 to 1
  goneK(G, k, now) {
    const M = G.morph;
    if (!M || M.src[k] === undefined) return 1;
    const p = this.clamp((now - M.g0[k]) / M.gdur, 0, 1);
    return p * p * p * (p * (p * 6 - 15) + 10);
  }
  // The link beyond a star that is growing in (to the goal star) is redrawn: it fades back while the thread is on its way
  // to the new star, then is drawn on from there. How far it has faded, and how far the new drawing has come:
  aheadDim(M, now) { const p = this.clamp((now - M.t0) / 340, 0, 1); return M.ord.some((k) => M.src[k] === k - 1) ? M.dim0 + (1 - M.dim0) * p * p * (3 - 2 * p) : M.dim0 * (1 - p); }
  aheadK(M, k, now) { const p = this.clamp((now - M.g0[k] - M.gdur * 0.88) / M.tail, 0, 1); return 1 - Math.pow(1 - p, 3); }
  // the point a mote of stardust circles: its star, or on the way over from the one it circled before
  moteAt(G, m) {
    const q = G.local[m.k], M = G.morph;
    if (!q || !M || !m.q0) return q || null;
    return [m.q0[0] + (q[0] - m.q0[0]) * M.e, m.q0[1] + (q[1] - m.q0[1]) * M.e];
  }
  // ---------- the opening page ----------
  // the sundial alone in the middle, big enough to be the picture, with room for the title above and the way in below
  introView() {
    const W = this.W, H = this.H, phone = W <= 720, r = Math.min(H * (phone ? 0.2 : 0.22), W * (phone ? 0.36 : 0.2));
    return { P: [0, 0], S: [W / 2, H * (phone ? 0.47 : 0.5)], z: this.clamp(r / (this.R.hit * this.CS), 0.3, 6) };
  }
  // back to the opening page (the tweak was switched on again): the constellations fade and we close in on the sundial
  showIntro() {
    if (this.introOn || this.cine || this.inSpace || this.state.session || !this.W) return;
    this.introOn = true; this.guideAfter = false;
    this.homeZone(); this.releaseHold();
    this.setState({ intro: true, introOut: false, panel: null, guide: false, celebrate: null, delAsk: false, pastOpen: false });
    Object.values(this.geo).forEach((G) => { this.born[G.id] = Infinity; });
    this.layoutKey = ''; this.layout(); this.fitView();
    const v = this.introView();
    this.zoomTarget = null; this.panV = [0, 0];
    if (this.reduce) { this.tween = null; this.setCam(v.P, v.S, v.z); } else this.flyTo(v, 1100);
    this.resetFigure(900);
  }
  // step into the sky: we pull back from the sundial and the constellations draw themselves, one after another
  leaveIntro() {
    if (!this.introOn) return;
    const now = performance.now();
    this.introOn = false;
    this.setState({ intro: false, introOut: true });
    this.later(() => this.setState({ introOut: false }), 950);
    this.layoutKey = ''; this.layout();
    const near = Object.values(this.geo).filter((G) => !G.far);
    near.forEach((G, i) => { this.born[G.id] = this.reduce ? now - 10000 : now + 620 + i * 340; this.bornStep[G.id] = 150; });
    Object.keys(this.born).forEach((k) => { if (this.born[k] === Infinity) this.born[k] = now - 10000; });
    const v = this.fitView(), S = this.w2s(0, 0);
    if (this.reduce) { this.tween = null; this.setCam(v.P, v.S, v.z); } else { this.flyTo(v, 1700); this.flash(S[0], S[1]); }
    this.resetFigure(1500);
    this.hintUntil = now + 15000; this.idleAt = now; this.enterLock = now + 2300; this.panV = [0, 0];
    if (this.guideAfter) { this.guideAfter = false; this.later(() => this.openGuide(), this.reduce ? 60 : 2000); }
  }
  // ---------- the time dial in Start a session: drag the light round it ----------
  setDial = (el) => {
    const T = ['pointerdown', 'pointermove', 'pointerup', 'pointercancel'];
    if (this.dialEl && this.dialEl !== el) { T.forEach((t) => this.dialEl.removeEventListener(t, this.onDialPtr)); this.dialDrag = null; }
    if (el && el !== this.dialEl) T.forEach((t) => el.addEventListener(t, this.onDialPtr));
    this.dialEl = el;
  };
  // where a point on the dial falls: how far round the half circle (0 at the left, 1 at the right), and whether it is on the band
  dialHit(e) {
    const r = this.dialEl.getBoundingClientRect(), rn = (r.width - 48) / 2, ra = rn - 27, dx = e.clientX - (r.left + r.width / 2), dy = r.bottom - e.clientY, d = Math.hypot(dx, dy);
    return { p: this.clamp(Math.atan2(Math.max(0, dy), -dx) / Math.PI, 0, 1), on: d > ra - 36 && d < rn + 28 };
  }
  dialToMin(p) {
    const V = this.GUESS, n = V.length - 1, at = (i) => 0.1 + (0.8 * i) / n;
    let m;
    if (p <= at(0)) m = (V[0] * p) / at(0);
    else if (p >= at(n)) m = V[n] + ((p - at(n)) / 0.1) * 90;
    else { let i = 0; while (p > at(i + 1)) i++; m = V[i] + ((V[i + 1] - V[i]) * (p - at(i))) / (at(i + 1) - at(i)); }
    return this.clamp(Math.round(m / 5) * 5, 5, 180);
  }
  onDialPtr = (e) => {
    const el = this.dialEl;
    if (!el) return;
    const onCtl = !!(e.target && e.target.closest && e.target.closest('button, input'));
    if (e.type === 'pointerdown') {
      if ((e.pointerType === 'mouse' && e.button !== 0) || onCtl) return;
      const h = this.dialHit(e);
      if (!h.on) return;
      this.dialDrag = e.pointerId;
      try { el.setPointerCapture(e.pointerId); } catch (err) {}
      if (e.preventDefault) e.preventDefault();
      el.style.cursor = 'grabbing';
      this.setDialMin(this.dialToMin(h.p));
    } else if (e.type === 'pointermove') {
      const h = this.dialHit(e);
      if (this.dialDrag === e.pointerId) this.setDialMin(this.dialToMin(h.p));
      else if (this.dialDrag == null) el.style.cursor = h.on && !onCtl ? 'grab' : '';
    } else if (this.dialDrag === e.pointerId) {
      this.dialDrag = null; el.style.cursor = '';
      try { el.releasePointerCapture(e.pointerId); } catch (err) {}
    }
  };
  setDialMin(m) { if (String(m) !== String(this.state.bGuess)) this.setState({ bGuess: String(m), bErr: '' }); }
  // ---------- the reached sky: where finished goals go ----------
  FARX = 3600;
  // a goal lives in the reached sky once it is done; while its panel is still open it stays put, and leaves when you do
  isFar(g) { const H0 = this.hold; return H0 && H0.id === String(g.id) ? H0.far : !!g.done; }
  releaseHold() {
    const H0 = this.hold;
    if (!H0) return;
    this.hold = null; this.layoutKey = '';
    const g = this.goalById(H0.id);
    if (!g || !!g.done === H0.far) return;
    const name = g.title.trim() || 'Your goal';
    this.toast(g.done ? '“' + name + '” has gone to your reached goals, off to the right.' : '“' + name + '” is back among your goals.');
    if (g.done) this.setState({ ping: (this.state.ping || 0) + 1 });
  }
  // whoosh across to the reached sky, or back
  goZone(zone) {
    if (this.cine || !this.W || zone === this.zone || this.state.session) return;
    const now = performance.now();
    this.releaseHold();
    this.zone = zone;
    this.setState({ zone, panel: null, delAsk: false, pastOpen: false });
    this.layoutKey = ''; this.layout();
    this.flyTo(this.fitView(), 1500);
    if (this.tween) this.tween.arc = 0.16;
    this.slideAt = now; this.panV = [0, 0]; this.turnV = [0, 0]; this.hover = null;
    this.enterLock = now + 1700; this.hintUntil = now + 9000; this.idleAt = now;
  }
  homeZone() { if (this.zone !== 'home') { this.zone = 'home'; this.setState({ zone: 'home' }); } }
  // how far across we are: 0 at home, 1 in the reached sky
  zoneK() { const x = this.clamp(this.cam.x / this.FARX, 0, 1); return x * x * x * (x * (x * 6 - 15) + 10); }
  // the reached sky has a warm light of its own, so it reads as another place
  drawReachedGlow(c, now) {
    const z = this.cam.z, P = this.w2s(this.FARX, 0), R = 1250 * z, W = this.W, H = this.H;
    if (P[0] + R < 0 || P[0] - R > W || P[1] + R < 0 || P[1] - R > H) return;
    const amber = this.softSprite('255,168,72', true), rose = this.softSprite('255,120,150', true), violet = this.softSprite('150,130,255', true);
    if (!amber) return;
    const far = Object.values(this.geo).filter((G) => G.far);
    let floor = 190, half = 620;
    far.forEach((G) => { floor = Math.max(floor, G.ty + G.r * 0.55 + 70); half = Math.max(half, Math.abs(G.tx - this.FARX) + 420); });
    const br = this.reduce ? 1 : 1 + 0.05 * Math.sin(now / 2600);
    c.save();
    c.globalCompositeOperation = 'lighter';
    // a wide warm haze, with a little rose and violet in it so it does not go flat
    c.globalAlpha = 0.13 * br; c.drawImage(amber, P[0] - R, P[1] - R * 0.6, R * 2, R * 1.2);
    if (rose) { c.globalAlpha = 0.08; c.drawImage(rose, P[0] - R * 1.05, P[1] - R * 0.15, R * 1.1, R * 0.85); }
    if (violet) { c.globalAlpha = 0.08; c.drawImage(violet, P[0] + R * 0.05, P[1] - R * 0.75, R * 1.1, R * 0.85); }
    // a shelf of light the reached constellations rest above
    const streak = this.streakSprite('255,214,150'), fy = P[1] + floor * z, hw = half * z;
    if (streak) {
      c.globalAlpha = 0.5 * br; c.drawImage(streak, P[0] - hw, fy - 16 * z, hw * 2, 32 * z);
      c.globalAlpha = 0.16; c.drawImage(streak, P[0] - hw * 1.25, fy - 70 * z, hw * 2.5, 140 * z);
    }
    // gold dust drifting up from it
    const dot = this.starSprite('255,226,170', 'dot'), shine = this.starSprite('255,232,190', 'shine');
    if (dot) {
      if (!this._shelf) { const rnd = this.seeded(90210); this._shelf = Array.from({ length: 54 }, () => ({ x: rnd() * 2 - 1, y: Math.pow(rnd(), 1.8), s: 0.6 + rnd() * 1.6, p: rnd() * 6.283, v: 0.25 + rnd() * 0.5, big: rnd() < 0.16 })); }
      this._shelf.forEach((d) => {
        const rise = this.reduce ? d.y : (d.y + (now / 1000) * 0.012 * d.v) % 1;
        const x = P[0] + d.x * hw * (1 - rise * 0.25), y = fy - rise * 230 * z;
        const a = (1 - rise) * (this.reduce ? 0.7 : 0.55 + 0.35 * Math.sin(now / 900 * d.v + d.p)), img = d.big && shine ? shine : dot, sz = (d.big ? 20 : 7) * d.s * Math.max(0.6, Math.min(1.4, z));
        if (a <= 0.02) return;
        c.globalAlpha = a; c.drawImage(img, x - sz / 2, y - sz / 2, sz, sz);
      });
    }
    c.restore();
  }
  slideK(now) { const t = now - this.slideAt; return this.reduce || t < 0 || t > 1500 ? 0 : Math.sin((Math.PI * t) / 1500); }
  shape(g, tx, ty) {
    const n = g.stops.length + 1, rnd = this.seeded(this.hashStr('star-' + g.id));
    const L = n <= 1 ? 0 : Math.min(250, 76 + 44 * (n - 1)), ph = rnd() * 6.283, local = [];
    for (let k = 0; k < n; k++) {
      const u = n <= 1 ? 0 : -L / 2 + (L * k) / (n - 1);
      let v = Math.sin(ph + k * 1.9) * 34 + (rnd() - 0.5) * 26;
      if (n > 6) v += (k % 2 ? 1 : -1) * 24;
      if (k === n - 1) v *= 0.3;
      local.push([u, v]);
    }
    const dust = [], dr = this.seeded(this.hashStr('dust-' + g.id));
    for (let i = 0; i < 34; i++) dust.push([(dr() - 0.5) * (L + 230), (dr() + dr() - 1) * 120, 0.9 + dr() * 1.5, Math.floor(dr() * 5), 0.35 + dr() * 0.6]);
    const deco = [];
    for (let i = 0; i < 14 && deco.length < 4; i++) {
      const p = [(rnd() - 0.5) * (L + 120), (rnd() - 0.5) * 170];
      if (local.every((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) > 36)) deco.push([p[0], p[1], 0.5 + rnd() * 0.8]);
    }
    let r = 70;
    local.forEach((q) => { r = Math.max(r, Math.hypot(q[0], q[1]) + 52); });
    const motes = [], mr = this.seeded(this.hashStr('motes-' + g.id)), mn = Math.min(16, 6 + 2 * n);
    for (let i = 0; i < mn; i++) motes.push({ k: Math.floor(mr() * n), r: 16 + mr() * 62, ph: mr() * 6.283, w: (mr() < 0.5 ? -1 : 1) * (0.07 + mr() * 0.3), e: 0.35 + mr() * 0.65, tilt: mr() * 3.1416, s: 0.7 + mr() * 1.6, tw: 0.6 + mr() * 2.2, c: mr() < 0.42 ? 0 : mr() < 0.72 ? 1 : 2 });
    return { id: String(g.id), tx, ty, cx: tx, cy: ty, local, deco, r, s: [], motes, dust };
  }
  bornK(G, k, now) {
    const b = this.born[G.id];
    if (!b) return 1;
    return this.clamp((now - b - k * (this.bornStep[G.id] || 240)) / 520, 0, 1);
  }
  activeGid() {
    const st = this.state;
    if (st.session) return String(st.session.goalId);
    if (st.panel === 'goal') return String(st.activeId);
    if (st.panel === 'begin') return String(st.bGoal || '');
    return this.hover ? this.hover.gid : '';
  }
  physics(now, dt) {
    if (this.cine) this.stepCine(now, dt);
    const cam = this.cam, k0 = 1 - Math.exp(-dt / 260);
    Object.values(this.geo).forEach((G) => { G.cx += (G.tx - G.cx) * k0; G.cy += (G.ty - G.cy) * k0; });
    if (this.tween) {
      const T = this.tween, k = Math.min(1, (now - T.t0) / T.dur);
      // eases away from rest and back into rest with no jolt at either end
      const e = k * k * k * (k * (6 * k - 15) + 10);
      const P = [T.P0[0] + (T.P1[0] - T.P0[0]) * e, T.P0[1] + (T.P1[1] - T.P0[1]) * e];
      this.setCam(P, T.S, Math.exp(Math.log(T.z0) + (Math.log(T.z1) - Math.log(T.z0)) * e) * (1 - (T.arc || 0) * Math.sin(Math.PI * e)));
      if (k >= 1) { this.tween = null; if (T.done) T.done(); }
    } else if (this.zoomTarget) {
      const zt = this.zoomTarget;
      cam.z += (zt.z - cam.z) * (1 - Math.exp(-dt / 135));
      if (Math.abs(zt.z - cam.z) < cam.z * 0.0008) { cam.z = zt.z; this.zoomTarget = null; }
      cam.x = zt.rx - (zt.sx - this.W / 2) / cam.z;
      cam.y = zt.ry - (zt.sy - this.H / 2) / cam.z;
    }
    const pv = this.panV;
    if ((pv[0] || pv[1]) && !this.ptrs.size && !this.tween) {
      cam.x -= (pv[0] * dt) / cam.z; cam.y -= (pv[1] * dt) / cam.z;
      const f = Math.exp(-dt / 280); pv[0] *= f; pv[1] *= f;
      if (Math.hypot(pv[0], pv[1]) < 0.01) { pv[0] = 0; pv[1] = 0; }
    } else if (this.tween) { pv[0] = 0; pv[1] = 0; }
    // coasting: it slows evenly (a steady drag plus a little constant friction), down to a clean stop
    const v = this.turnV;
    if (v[0] || v[1]) {
      this.ensurePose();
      const give = this.tipGive(v[1]);
      this.turnBy(v[0] * dt, v[1] * dt * give);
      if (give < 1) v[1] *= Math.exp(-dt / 140);
      const sp = Math.hypot(v[0], v[1]);
      if (sp > 0) {
        const next = Math.max(0, sp * Math.exp(-dt / 1400) - 0.00045 * dt);
        v[0] *= next / sp; v[1] *= next / sp;
        if (next < 0.003) { v[0] = 0; v[1] = 0; }
      }
    }
    this.stepRings(dt);
    if (!this.reduce && !this.ptrs.size && now - this.idleAt > 4000) this.drift += dt * 0.000006;
    this.clampCam();
    this.checkEnter(now);
  }
  checkEnter(now) {
    const st = this.state;
    if (this.cine || st.panel || st.result || st.celebrate || this.tween || this.ptrs.size || now < this.enterLock) return;
    const EZ = this.enterZ();
    if (this.cam.z < EZ) return;
    const pt = this.lastZoomPt && now - this.lastZoomAt < 1500 ? this.lastZoomPt : [this.W / 2, this.H / 2];
    const w = this.s2w(pt[0], pt[1]);
    let best = null, bd = 1e9;
    Object.values(this.geo).forEach((G) => { const d = Math.hypot(w[0] - G.cx, w[1] - G.cy); if (d < G.r * 1.05 && d < bd) { bd = d; best = G; } });
    if (best) { this.openGoal(best.id); return; }
    if (!this.inSpace && Math.hypot(w[0], w[1]) < this.R.fig * this.CS) { this.enterClock(); return; }
    if (this.zoomTarget && this.zoomTarget.z > EZ) this.zoomTarget.z = EZ * 0.995;
    if (now - this.hintAt > 9000) { this.hintAt = now; this.toast(this.inSpace ? 'Zoom into a constellation to open it.' : 'Zoom into a constellation, or into the clock, to open it.'); }
  }

  // ---------- the sky ----------
  makeSky() {
    const rnd = this.seeded(20261210), diag = Math.hypot(this.W, this.H), T = Math.ceil(Math.max(1600, diag * 1.55));
    const k = this.clamp((this.W * this.H) / (1280 * 860), 0.45, 1.7);
    const mk = (n, par, r0, r1, a0, a1) => {
      const stars = [];
      for (let i = 0; i < n; i++) {
        const hu = rnd();
        stars.push({ x: rnd() * T, y: rnd() * T, r: r0 + Math.pow(rnd(), 2.4) * (r1 - r0), a: a0 + rnd() * (a1 - a0), tw: 0.4 + rnd() * 2.2, ph: rnd() * 6.283, col: hu < 0.22 ? 0 : hu < 0.62 ? 1 : hu < 0.82 ? 2 : hu < 0.94 ? 3 : 4 });
      }
      stars.sort((p, q) => p.col - q.col);
      return { par, stars };
    };
    this.sky = { T, layers: [mk(Math.round(620 * k), 0.05, 0.35, 1.0, 0.22, 0.7), mk(Math.round(210 * k), 0.12, 0.6, 1.4, 0.3, 0.85), mk(Math.round(48 * k), 0.24, 1.1, 2.2, 0.55, 1)] };
  }
  draw(now) {
    const c = this.ctx, W = this.W, H = this.H, dpr = this.dpr, cam = this.cam;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.globalAlpha = 1;
    this.drawBackground(c, now);
    this.drawStars(c, now);
    const S0 = this.w2s(0, 0);
    this.updateAura(S0);
    // far off in the reached sky there is no sundial to draw
    const away = Math.hypot(S0[0] - W / 2, S0[1] - H / 2) > 1500 * cam.z + Math.hypot(W, H) / 2;
    const world = () => c.setTransform(dpr * cam.z, 0, 0, dpr * cam.z, dpr * (W / 2 - cam.x * cam.z), dpr * (H / 2 - cam.y * cam.z));
    this.drawReachedGlow(c, now);
    if (!away) {
      if (this.bgA > 0.01) this.drawBeams(c, now, S0);
      world();
      this.drawChart(c, cam.z);
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (this.inSpace && !this.auraEl) this.drawHeart(c, S0);
      this.drawBackClock(c, now, S0);
      if (!this.inSpace && !this.cine) { world(); this.drawRiver(c, cam.z, now); c.setTransform(dpr, 0, 0, dpr, 0, 0); }
      if (!this.gl && this.figScale > 0.01) this.drawFigure2D(c, now, S0);
    }
    this.drawConstellations(c, now);
    this.drawSessionStar(c, now);
    this.drawFx(c, now);
    this.drawParts(c, now);
    this.drawShoot(c, now);
    this.drawFlash(c, now);
  }
  // ---------- the painted sky: its own layer under the canvas, painted once per size and moved by the browser ----------
  drawBackground(c, now) {
    if (this.skyEl && this.skyEl.getContext) { c.clearRect(0, 0, this.W, this.H); this.updateSky(now || 0); return; }
    this.drawBackgroundFlat(c);
  }
  updateSky(now) {
    const el = this.skyEl, W = this.W, H = this.H, diag = Math.hypot(W, H), D = Math.ceil(diag * 1.2), key = W + 'x' + H;
    if (key !== this.skyKey) {
      this.skyKey = key;
      this.skyJob = { D, rs: 0.5, N: 192, y: 0, step: 0 };
      try { el.style.width = D + 'px'; el.style.height = D + 'px'; el.style.opacity = '0'; } catch (e) {}
    }
    if (this.skyJob) this.skyStep();
    const cam = this.cam, m = (D - diag) * 0.38, wp = this.warpK(now);
    const ox = this.clamp(-cam.x * cam.z * 0.03, -m, m), oy = this.clamp(-cam.y * cam.z * 0.03, -m, m);
    const zs = this.clamp(Math.pow(cam.z / (this.fitZ || cam.z), 0.06), 0.97, 1.3) * (1 + 0.22 * wp);
    const tf = 'translate(-50%,-50%) translate(' + ox.toFixed(1) + 'px,' + oy.toFixed(1) + 'px) rotate(' + (this.drift + 0.5 * this.zoneK()).toFixed(4) + 'rad) scale(' + zs.toFixed(4) + ')';
    if (tf !== this.skyTf) { this.skyTf = tf; try { el.style.transform = tf; } catch (e) {} }
  }
  // the sky is made in small steps, a few milliseconds a frame: two noise textures, then the layers
  skyStep() {
    const J = this.skyJob, until = performance.now() + 4;
    if (typeof document === 'undefined') { this.skyJob = null; return; }
    if (!J.nA) {
      const mk = () => { const cv = document.createElement('canvas'); cv.width = J.N; cv.height = J.N; const x = cv.getContext ? cv.getContext('2d') : null; return { cv, x, img: x && x.createImageData ? x.createImageData(J.N, J.N) : null }; };
      J.nA = mk(); J.nB = mk();
      if (!J.nA.img || !J.nB.img) { this.skyJob = null; return; }
    }
    const N = J.N;
    while (J.y < N && performance.now() < until) {
      const y = J.y++, a = J.nA.img.data, b = J.nB.img.data;
      for (let x = 0; x < N; x++) {
        const u = x / N, v = y / N, o = (y * N + x) * 4;
        const n1 = this.fbm(u * 5.2 + 11.3, v * 5.2 + 2.9, 71, 5), n2 = this.fbm(u * 7.5 + 4.1, v * 7.5 + 8.7, 113, 4), rg = 1 - Math.abs(2 * n2 - 1);
        const fa = Math.min(1, x / (N * 0.14), (N - 1 - x) / (N * 0.14), y / (N * 0.14), (N - 1 - y) / (N * 0.14));
        a[o] = a[o + 1] = a[o + 2] = 255; a[o + 3] = 255 * this.clamp((n1 - 0.36) / 0.4, 0, 1) * fa;
        b[o] = b[o + 1] = b[o + 2] = 255; b[o + 3] = 255 * Math.pow(rg, 2.6) * fa;
      }
    }
    if (J.y < N) return;
    if (!J.put) { J.nA.x.putImageData(J.nA.img, 0, 0); J.nB.x.putImageData(J.nB.img, 0, 0); J.put = true; return; }
    if (J.step < 6) { this.paintSkyStep(J); J.step++; return; }
    try { this.skyEl.style.opacity = '1'; } catch (e) {}
    this.skyJob = null;
  }
  paintSkyStep(J) {
    const el = this.skyEl, D = J.D, rs = J.rs, S = Math.max(16, Math.round(D * rs)), R = D / 2, TAU = Math.PI * 2;
    if (J.step === 0) { el.width = S; el.height = S; J.L = document.createElement('canvas'); J.L.width = S; J.L.height = S; }
    const c = el.getContext('2d'), l = J.L.getContext ? J.L.getContext('2d') : null, rnd = this.seeded(31337 + J.step * 101);
    if (!c || !l) return;
    const ba = -0.48, bx = -0.04 * D, by = -0.06 * D, ca = Math.cos(ba), sa = Math.sin(ba);
    const radial = (ctx, x, y, r, stops) => { const g = ctx.createRadialGradient(x, y, 0, x, y, r); stops.forEach((s2) => g.addColorStop(s2[0], s2[1])); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); };
    const band = (ctx, sy, r, stops) => { ctx.save(); ctx.translate(bx, by); ctx.rotate(ba); ctx.scale(1, sy); radial(ctx, 0, 0, r, stops); ctx.restore(); };
    const along = (t, n) => [bx + t * ca - n * sa, by + t * sa + n * ca];
    const gauss = () => (rnd() + rnd() + rnd() + rnd() - 2) / 0.58;
    // a layer painted on its own, kept only where the noise is, then laid onto the sky
    const masked = (paint, masks, op, alpha) => {
      l.setTransform(1, 0, 0, 1, 0, 0); l.globalCompositeOperation = 'source-over'; l.globalAlpha = 1; l.clearRect(0, 0, S, S);
      l.setTransform(rs, 0, 0, rs, S / 2, S / 2); paint(l);
      l.globalCompositeOperation = 'destination-in';
      masks.forEach((m) => { l.save(); l.translate(m.x, m.y); l.rotate(m.a); l.drawImage(m.img, -m.w / 2, -m.h / 2, m.w, m.h); l.restore(); });
      l.globalCompositeOperation = 'source-over';
      c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = op; c.globalAlpha = alpha; c.drawImage(J.L, 0, 0); c.restore();
    };
    c.setTransform(rs, 0, 0, rs, S / 2, S / 2);
    if (J.step === 0) {
      // the Milky Way: a broad glow, a brighter heart, and faint stardust everywhere
      c.clearRect(-R, -R, D, D);
      c.globalCompositeOperation = 'lighter';
      band(c, 0.2, 0.62 * D, [[0, 'rgba(140,150,230,0.16)'], [0.5, 'rgba(110,120,210,0.07)'], [1, 'rgba(110,120,210,0)']]);
      band(c, 0.075, 0.55 * D, [[0, 'rgba(232,226,255,0.17)'], [0.6, 'rgba(200,200,255,0.05)'], [1, 'rgba(200,200,255,0)']]);
      for (let i = 0; i < 900; i++) { const t = rnd() * TAU, r = Math.sqrt(rnd()) * R, s = 0.5 + rnd() * 0.6; c.fillStyle = 'rgba(220,226,255,' + (0.06 + rnd() * 0.22).toFixed(3) + ')'; c.fillRect(Math.cos(t) * r, Math.sin(t) * r, s, s); }
    } else if (J.step === 1) {
      // star clouds crowding the band
      c.globalCompositeOperation = 'lighter';
      const cols = ['236,236,255', '236,236,255', '255,226,204', '204,218,255'];
      for (let i = 0; i < 2600; i++) {
        const t = (rnd() * 2 - 1) * 0.62 * D;
        if (rnd() > Math.exp(-Math.pow(t / (0.42 * D), 2))) continue;
        const n = gauss() * (rnd() < 0.6 ? 0.05 : 0.12) * D, p = along(t, n), s = 0.45 + rnd() * 0.75;
        c.fillStyle = 'rgba(' + cols[Math.floor(rnd() * cols.length)] + ',' + (0.12 + rnd() * 0.4).toFixed(3) + ')';
        c.fillRect(p[0], p[1], s, s);
      }
      masked((x) => { for (let i = 0; i < 16; i++) { const p = along((rnd() * 2 - 1) * 0.5 * D, gauss() * 0.04 * D); radial(x, p[0], p[1], (0.03 + rnd() * 0.05) * D, [[0, 'rgba(226,220,255,0.16)'], [1, 'rgba(226,220,255,0)']]); } },
        [{ img: J.nA.cv, x: bx, y: by, a: ba + 0.2, w: 0.9 * D, h: 0.5 * D }], 'lighter', 1);
    } else if (J.step === 2) {
      // dark lanes of dust down the middle of the band
      masked((x) => band(x, 0.05, 0.6 * D, [[0, 'rgba(2,3,12,0.85)'], [0.6, 'rgba(2,3,12,0.4)'], [1, 'rgba(2,3,12,0)']]),
        [{ img: J.nB.cv, x: bx, y: by, a: ba, w: 1.3 * D, h: 0.32 * D }, { img: J.nA.cv, x: bx + 0.05 * D, y: by, a: ba + 0.3, w: 0.95 * D, h: 0.55 * D }], 'source-over', 1);
    } else if (J.step === 3) {
      // glowing gas along the band: rose, teal, violet, amber
      masked((x) => {
        [[-0.3, 0.02, 0.1, '150,120,235'], [0.06, -0.03, 0.08, '90,170,235'], [0.3, 0.025, 0.09, '120,130,255'], [-0.08, 0.05, 0.06, '200,170,230']].forEach((q) => {
          const p = along(q[0] * D, q[1] * D);
          radial(x, p[0], p[1], q[2] * D, [[0, 'rgba(' + q[3] + ',0.3)'], [0.5, 'rgba(' + q[3] + ',0.11)'], [1, 'rgba(' + q[3] + ',0)']]);
        });
      }, [{ img: J.nA.cv, x: bx, y: by, a: ba - 0.4, w: 0.7 * D, h: 0.7 * D }, { img: J.nB.cv, x: bx, y: by, a: ba + 1.1, w: 0.8 * D, h: 0.8 * D }], 'lighter', 0.9);
    } else if (J.step === 4) {
      // wide clouds of colour toward the corners: violet and magenta above, blue and teal below
      masked((x) => {
        radial(x, -0.32 * D, -0.2 * D, 0.3 * D, [[0, 'rgba(90,84,205,0.3)'], [0.55, 'rgba(80,76,190,0.11)'], [1, 'rgba(80,76,190,0)']]);
        radial(x, -0.24 * D, -0.27 * D, 0.16 * D, [[0, 'rgba(140,110,225,0.16)'], [1, 'rgba(140,110,225,0)']]);
        radial(x, 0.3 * D, 0.26 * D, 0.28 * D, [[0, 'rgba(50,104,215,0.3)'], [0.55, 'rgba(44,90,200,0.11)'], [1, 'rgba(44,90,200,0)']]);
        radial(x, 0.36 * D, 0.2 * D, 0.14 * D, [[0, 'rgba(70,150,225,0.16)'], [1, 'rgba(70,150,225,0)']]);
      }, [{ img: J.nA.cv, x: 0, y: 0, a: 0.7, w: 1.05 * D, h: 1.05 * D }, { img: J.nB.cv, x: 0, y: 0, a: -0.4, w: 0.85 * D, h: 0.85 * D }], 'lighter', 1);
    } else if (J.step === 5) {
      // a softer, unmasked bloom under those clouds so they do not end hard
      c.globalCompositeOperation = 'lighter';
      radial(c, -0.3 * D, -0.22 * D, 0.36 * D, [[0, 'rgba(80,76,190,0.07)'], [1, 'rgba(80,76,190,0)']]);
      radial(c, 0.3 * D, 0.25 * D, 0.34 * D, [[0, 'rgba(40,100,210,0.07)'], [1, 'rgba(40,100,210,0)']]);
      J.L = null;
    }
    c.globalCompositeOperation = 'source-over';
  }
  drawBackgroundFlat(c) {
    const W = this.W, H = this.H, cam = this.cam;
    const ox = Math.round(-cam.x * cam.z * 0.03), oy = Math.round(-cam.y * cam.z * 0.03), a = Math.round(this.drift * 0.5 * 200) / 200;
    const key = W + 'x' + H + ':' + ox + ',' + oy + ',' + a;
    if (!this.bg && typeof document !== 'undefined') this.bg = document.createElement('canvas');
    const b = this.bg;
    if (!b || !b.getContext) { c.fillStyle = '#061336'; c.fillRect(0, 0, W, H); return; }
    if (key !== this.bgKey) {
      this.bgKey = key;
      const s = 0.5, bw = Math.max(2, Math.round(W * s)), bh = Math.max(2, Math.round(H * s));
      if (b.width !== bw || b.height !== bh) { b.width = bw; b.height = bh; }
      const g2 = b.getContext('2d'), d = Math.hypot(W, H);
      g2.setTransform(s, 0, 0, s, 0, 0);
      let g = g2.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#02061A'); g.addColorStop(0.55, '#061336'); g.addColorStop(1, '#0B1F5C');
      g2.fillStyle = g; g2.fillRect(0, 0, W, H);
      const blob = (fx, fy, r, rgba) => {
        const p = this.rot(fx * W, fy * H, a), x = W / 2 + p[0] + ox, y = H / 2 + p[1] + oy;
        const gg = g2.createRadialGradient(x, y, 0, x, y, r * d);
        gg.addColorStop(0, rgba); gg.addColorStop(1, 'rgba(0,0,0,0)');
        g2.fillStyle = gg; g2.fillRect(0, 0, W, H);
      };
      blob(-0.3, -0.22, 0.55, 'rgba(70,62,170,0.22)');
      blob(0.34, 0.26, 0.5, 'rgba(24,96,176,0.2)');
      blob(0.06, 0.5, 0.42, 'rgba(116,64,156,0.14)');
      g2.save();
      g2.translate(W / 2 + ox * 1.5, H / 2 + oy * 1.5);
      g2.rotate(-0.55 + a);
      g2.scale(1, 0.2);
      g = g2.createRadialGradient(0, 0, 0, 0, 0, d * 0.8);
      g.addColorStop(0, 'rgba(176,186,240,0.14)'); g.addColorStop(0.5, 'rgba(120,140,220,0.06)'); g.addColorStop(1, 'rgba(120,140,220,0)');
      g2.fillStyle = g; g2.beginPath(); g2.arc(0, 0, d * 0.8, 0, Math.PI * 2); g2.fill();
      g2.restore();
      g = g2.createLinearGradient(0, H * 0.6, 0, H);
      g.addColorStop(0, 'rgba(40,110,255,0)'); g.addColorStop(1, 'rgba(40,110,255,0.16)');
      g2.fillStyle = g; g2.fillRect(0, H * 0.6, W, H * 0.4);
    }
    c.drawImage(b, 0, 0, W, H);
  }
  // ---------- shining stars: soft cores with spikes of light, drawn from small pictures made once ----------
  STARCOL = ['176,200,255', '232,238,255', '255,246,228', '255,226,170', '255,192,140'];
  starSprite(rgb, kind) {
    this._ss = this._ss || {};
    const key = rgb + '|' + kind;
    if (this._ss[key] !== undefined) return this._ss[key];
    let cv = null;
    if (typeof document !== 'undefined') {
      const S = kind === 'big' ? 144 : kind === 'shine' ? 64 : 16, h = S / 2;
      cv = document.createElement('canvas'); cv.width = S; cv.height = S;
      const c = cv.getContext ? cv.getContext('2d') : null;
      if (c) {
        c.globalCompositeOperation = 'lighter';
        // bloom: bright at the heart, with a long faint skirt, the way light spreads in a lens
        let g = c.createRadialGradient(h, h, 0, h, h, h);
        if (kind === 'dot') { g.addColorStop(0, 'rgba(' + rgb + ',0.5)'); g.addColorStop(0.18, 'rgba(' + rgb + ',0.2)'); g.addColorStop(0.5, 'rgba(' + rgb + ',0.04)'); g.addColorStop(1, 'rgba(' + rgb + ',0)'); }
        else { g.addColorStop(0, 'rgba(' + rgb + ',0.6)'); g.addColorStop(0.07, 'rgba(' + rgb + ',0.32)'); g.addColorStop(0.2, 'rgba(' + rgb + ',0.1)'); g.addColorStop(0.5, 'rgba(' + rgb + ',0.022)'); g.addColorStop(1, 'rgba(' + rgb + ',0)'); }
        c.fillStyle = g; c.fillRect(0, 0, S, S);
        if (kind !== 'dot') {
          // one ray of glare: a sliver that narrows to nothing and fades along its length, white near the star, coloured further out
          const ray = (a, len, w, al) => {
            const ca = Math.cos(a), sa = Math.sin(a), gg = c.createLinearGradient(h, h, h + ca * len, h + sa * len);
            gg.addColorStop(0, 'rgba(255,255,255,' + al.toFixed(3) + ')'); gg.addColorStop(0.22, 'rgba(255,255,255,' + (al * 0.62).toFixed(3) + ')'); gg.addColorStop(0.55, 'rgba(' + rgb + ',' + (al * 0.26).toFixed(3) + ')'); gg.addColorStop(1, 'rgba(' + rgb + ',0)');
            c.fillStyle = gg; c.beginPath(); c.moveTo(h - sa * w, h + ca * w); c.lineTo(h + ca * len, h + sa * len); c.lineTo(h + sa * w, h - ca * w); c.closePath(); c.fill();
          };
          // each spike is three slivers, wide and faint to hair-thin and bright, so its edges are soft
          const spike = (a, len, w, al) => { ray(a, len, w * 2.8, al * 0.12); ray(a, len * 0.95, w * 1.3, al * 0.34); ray(a, len * 0.9, w * 0.5, al); };
          const rnd = this.seeded(this.hashStr('glare-' + key)), w0 = h * (kind === 'big' ? 0.034 : 0.05), n = kind === 'big' ? 34 : 16;
          // a spray of fine glare at uneven angles and lengths: no two rays alike
          for (let i = 0; i < n; i++) ray(rnd() * Math.PI * 2, h * (0.14 + 0.42 * Math.pow(rnd(), 1.8)), w0 * (0.3 + rnd() * 0.5), 0.06 + 0.2 * rnd());
          // the four long spikes (the up-and-down pair a little shorter) and four short ones between them
          for (let i = 0; i < 4; i++) spike((i * Math.PI) / 2, h * (i % 2 ? 0.8 : 0.98), w0, 0.95);
          for (let i = 0; i < 4; i++) spike(Math.PI / 4 + (i * Math.PI) / 2, h * 0.36, w0 * 0.8, 0.4);
        }
        const cr = h * (kind === 'big' ? 0.062 : kind === 'shine' ? 0.11 : 0.3);
        g = c.createRadialGradient(h, h, 0, h, h, cr * 2.6);
        g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.22, 'rgba(255,255,255,0.92)'); g.addColorStop(0.45, 'rgba(' + rgb + ',0.42)'); g.addColorStop(1, 'rgba(' + rgb + ',0)');
        c.fillStyle = g; c.beginPath(); c.arc(h, h, cr * 2.6, 0, Math.PI * 2); c.fill();
      } else cv = null;
    }
    return (this._ss[key] = cv);
  }
  // the long sideways streak a bright star leaves in a lens: brightest at the star, trailing off to nothing at both ends,
  // and feathered above and below so it has no edge
  streakSprite(rgb) {
    this._streak = this._streak || {};
    if (this._streak[rgb] !== undefined) return this._streak[rgb];
    let cv = null;
    if (typeof document !== 'undefined') {
      const W = 256, H = 32;
      cv = document.createElement('canvas'); cv.width = W; cv.height = H;
      const c = cv.getContext ? cv.getContext('2d') : null;
      if (c) {
        let g = c.createLinearGradient(0, 0, W, 0);
        g.addColorStop(0, 'rgba(' + rgb + ',0)'); g.addColorStop(0.22, 'rgba(' + rgb + ',0.05)'); g.addColorStop(0.38, 'rgba(' + rgb + ',0.2)'); g.addColorStop(0.47, 'rgba(255,255,255,0.7)'); g.addColorStop(0.5, 'rgba(255,255,255,1)');
        g.addColorStop(0.53, 'rgba(255,255,255,0.7)'); g.addColorStop(0.62, 'rgba(' + rgb + ',0.2)'); g.addColorStop(0.78, 'rgba(' + rgb + ',0.05)'); g.addColorStop(1, 'rgba(' + rgb + ',0)');
        c.fillStyle = g; c.fillRect(0, 0, W, H);
        c.globalCompositeOperation = 'destination-in';
        g = c.createLinearGradient(0, 0, 0, H);
        g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.3, 'rgba(0,0,0,0.08)'); g.addColorStop(0.44, 'rgba(0,0,0,0.5)'); g.addColorStop(0.5, 'rgba(0,0,0,1)'); g.addColorStop(0.56, 'rgba(0,0,0,0.5)'); g.addColorStop(0.7, 'rgba(0,0,0,0.08)'); g.addColorStop(1, 'rgba(0,0,0,0)');
        c.fillStyle = g; c.fillRect(0, 0, W, H);
      } else cv = null;
    }
    return (this._streak[rgb] = cv);
  }
  // a soft round glow with no bright centre, for halos and the light around the clock
  softSprite(rgb, big) {
    this._soft = this._soft || {};
    const key = rgb + (big ? '|b' : '');
    if (this._soft[key] !== undefined) return this._soft[key];
    let cv = null;
    if (typeof document !== 'undefined') {
      const S = big ? 160 : 64, h = S / 2;
      cv = document.createElement('canvas'); cv.width = S; cv.height = S;
      const c = cv.getContext ? cv.getContext('2d') : null;
      if (c) {
        const g = c.createRadialGradient(h, h, 0, h, h, h);
        g.addColorStop(0, 'rgba(' + rgb + ',1)'); g.addColorStop(0.25, 'rgba(' + rgb + ',0.55)'); g.addColorStop(0.6, 'rgba(' + rgb + ',0.15)'); g.addColorStop(1, 'rgba(' + rgb + ',0)');
        c.fillStyle = g; c.fillRect(0, 0, S, S);
      } else cv = null;
    }
    return (this._soft[key] = cv);
  }
  drawStars(c, t) {
    const sky = this.sky, W = this.W, H = this.H, cam = this.cam;
    if (!sky) return;
    const T = sky.T, still = this.reduce, cols = this.STARCOL;
    const zf0 = this.clamp(cam.z / (this.fitZ || cam.z), 0.4, 8), wp = this.warpK(t), sk = this.slideK(t);
    sky.layers.forEach((L, li) => {
      const ox = cam.x * cam.z * L.par, oy = cam.y * cam.z * L.par;
      const zf = Math.pow(zf0, 0.12 + L.par * 0.8) * (1 + wp * (0.6 + L.par * 5)), ang = this.drift * (1 + L.par), cs = Math.cos(ang), sn = Math.sin(ang);
      const grow = li === 2 ? Math.min(1.5, Math.pow(zf, 0.3)) : 1;
      let key = '', img = null;
      for (let i = 0; i < L.stars.length; i++) {
        const s = L.stars[i];
        const x = ((((s.x - ox) % T) + T) % T - T / 2) * zf, y = ((((s.y - oy) % T) + T) % T - T / 2) * zf;
        const X = W / 2 + x * cs - y * sn, Y = H / 2 + x * sn + y * cs;
        if (X < -24 || Y < -24 || X > W + 24 || Y > H + 24) continue;
        const kind = li === 0 ? 'dot' : li === 1 ? (s.r > 1.05 ? 'shine' : 'dot') : s.r > 1.6 ? 'big' : 'shine';
        if (key !== s.col + kind) { key = s.col + kind; img = this.starSprite(cols[s.col] || cols[1], kind); }
        const tw = still ? 1 : 0.5 + 0.5 * Math.sin(t * 0.001 * s.tw + s.ph);
        c.globalAlpha = s.a * (still ? 1 : 0.6 + 0.4 * tw);
        let d = kind === 'dot' ? (li === 0 ? 3.4 + s.r * 2.6 : 4.4 + s.r * 2.4) : kind === 'big' ? 12 + s.r * 9 : 8 + s.r * 5;
        if (li === 2) d *= grow * (still ? 1 : 0.9 + 0.14 * tw);
        if (img) { const w = sk ? d * (1 + sk * (3 + L.par * 40)) : d; c.drawImage(img, X - w / 2, Y - d / 2, w, d); }
        else { c.fillStyle = 'rgb(' + (cols[s.col] || cols[1]) + ')'; c.fillRect(X - 0.6, Y - 0.6, 1.2, 1.2); }
      }
    });
    c.globalAlpha = 1;
  }
  drawBeams(c, t, S0) {
    const W = this.W, H = this.H, r = this.R.fig * this.CS * this.cam.z;
    if (S0[1] < -r || S0[1] > H + r || S0[0] < -r || S0[0] > W + r) return;
    c.save();
    c.globalCompositeOperation = 'lighter';
    c.globalAlpha = this.bgA;
    for (let i = 0; i < 4; i++) {
      const sway = this.reduce ? 0 : Math.sin(t / 3200 + i * 1.7) * 30;
      const topX = S0[0] + (i - 1.5) * 80 + sway, w0 = 16 + i * 5, w1 = r * (0.3 + i * 0.1), bx = S0[0] + (i - 1.5) * r * 0.28;
      const g = c.createLinearGradient(0, -20, 0, S0[1]);
      g.addColorStop(0, 'rgba(190,210,255,0.055)'); g.addColorStop(1, 'rgba(190,210,255,0)');
      c.fillStyle = g;
      c.beginPath(); c.moveTo(topX - w0, -20); c.lineTo(topX + w0, -20); c.lineTo(bx + w1, S0[1]); c.lineTo(bx - w1, S0[1]); c.closePath(); c.fill();
    }
    c.restore();
  }
  drawChart(c, z) {
    c.lineWidth = 1 / z;
    c.strokeStyle = 'rgba(201,178,122,0.11)';
    [420, 720, 1020].forEach((r, i) => { c.setLineDash(i === 1 ? [6 / z, 8 / z] : []); c.beginPath(); c.arc(0, 0, r, 0, Math.PI * 2); c.stroke(); });
    c.setLineDash([]);
    c.strokeStyle = 'rgba(201,178,122,0.06)';
    c.beginPath();
    for (let i = 0; i < 24; i++) { const a = (i * Math.PI) / 12; c.moveTo(Math.cos(a) * 340, Math.sin(a) * 340); c.lineTo(Math.cos(a) * 1020, Math.sin(a) * 1020); }
    c.stroke();
    if (z > 0.45) {
      c.strokeStyle = 'rgba(201,178,122,0.14)';
      c.beginPath();
      for (let i = 0; i < 72; i++) { const a = (i * Math.PI) / 36, r2 = i % 6 ? 728 : 738; c.moveTo(Math.cos(a) * 720, Math.sin(a) * 720); c.lineTo(Math.cos(a) * r2, Math.sin(a) * r2); }
      c.stroke();
    }
  }
  qpt(p, u) {
    const a = (1 - u) * (1 - u), b = 2 * (1 - u) * u, d = u * u;
    return [a * p.Q[0] + b * p.C[0] + d * p.F[0], a * p.Q[1] + b * p.C[1] + d * p.F[1]];
  }
  drawRiver(c, z, t) {
    const act = this.activeGid(), G = act && this.geo[act];
    if (!G || G.far || this.introOn) return;
    const F = this.starPos(G, 0, false), ang = Math.atan2(F[1], F[0]);
    const Q = [Math.cos(ang) * (this.R.fig - 30) * this.CS, Math.sin(ang) * (this.R.fig - 30) * this.CS];
    const M = [(Q[0] + F[0]) / 2, (Q[1] + F[1]) / 2], l = Math.hypot(M[0], M[1]) || 1, len = Math.hypot(F[0] - Q[0], F[1] - Q[1]);
    const p = { Q, F, C: [M[0] + (-M[1] / l) * len * 0.12, M[1] + (M[0] / l) * len * 0.12] };
    const pulse = this.reduce ? 1 : 0.75 + 0.25 * Math.sin(t / 700);
    [[24, 0.05], [10, 0.09], [3, 0.4 * pulse]].forEach((s) => {
      c.lineWidth = s[0] / z; c.strokeStyle = 'rgba(' + this.tint(this.hues(act)[0], 0.35) + ',' + s[1] + ')';
      c.beginPath(); c.moveTo(p.Q[0], p.Q[1]); c.quadraticCurveTo(p.C[0], p.C[1], p.F[0], p.F[1]); c.stroke();
    });
    if (!this.reduce) {
      c.fillStyle = 'rgba(255,241,193,0.9)';
      for (let i = 0; i < 16; i++) {
        const u = (t * 0.00011 + i / 16) % 1, q = this.qpt(p, u), s = (1.3 + Math.sin(i * 2.1 + t / 300)) / z;
        c.beginPath(); c.arc(q[0], q[1], Math.max(0.7 / z, s), 0, Math.PI * 2); c.fill();
      }
    }
  }
  // ---------- the constellations, drawn ethereal ----------
  // each goal has its own pair of colours for its nebula, stardust and halos
  ETHER = [
    [[40, 215, 210], [110, 235, 255]], [[255, 105, 160], [255, 160, 200]], [[170, 235, 90], [215, 245, 140]],
    [[176, 120, 255], [220, 160, 255]], [[90, 150, 255], [150, 190, 255]], [[255, 138, 96], [255, 180, 130]]
  ];
  // teal, rose, lime, violet, blue, coral: each goal keeps the one it was given when it was made
  hues(id) { const g = this.goalById(id), i = g && Number.isInteger(g.hue) ? g.hue : this.hashStr('ether-' + id); return this.ETHER[i % this.ETHER.length]; }
  tint(c, t) { return Math.round(c[0] + (255 - c[0]) * t) + ',' + Math.round(c[1] + (255 - c[1]) * t) + ',' + Math.round(c[2] + (255 - c[2]) * t); }
  mixRgb(a, b, f) { const A = a.split(',').map(Number), B = b.split(',').map(Number); return A.map((v, i) => Math.round(v + (B[i] - v) * f)).join(','); }
  rgbOf(c) { return Math.round(c[0]) + ',' + Math.round(c[1]) + ',' + Math.round(c[2]); }
  hash2(ix, iy, s) { let h = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(s, 1442695041)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; }
  vnoise(x, y, s) {
    const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
    const a = this.hash2(ix, iy, s), b = this.hash2(ix + 1, iy, s), c = this.hash2(ix, iy + 1, s), d = this.hash2(ix + 1, iy + 1, s);
    return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
  }
  fbm(x, y, s, oct) { let v = 0, amp = 0.5, f = 1, n = 0; for (let i = 0; i < oct; i++) { v += amp * this.vnoise(x * f, y * f, s + i * 17); n += amp; amp *= 0.5; f *= 2.03; } return v / n; }
  // a wispy nebula that follows the constellation's shape. It is painted a few rows a frame, so no
  // frame stalls, then fades in; when a star lights, the brighter one is painted and crossfades in
  nebulaFor(G, g, now) {
    this.neb = this.neb || {};
    const lit = g.stops.filter((x) => x.done).length + (g.done ? 1 : 0);
    const key = (G.to || G.local).map((q) => q[0].toFixed(0) + ',' + q[1].toFixed(0)).join(';') + '|' + lit + '|' + (g.done ? 1 : 0) + '|' + (g.hue == null ? '' : g.hue);
    let N = this.neb[G.id];
    if (!N) N = this.neb[G.id] = { key: '', pic: null, old: null, at: 0, job: null, ph: (this.hashStr('ph-' + G.id) % 1000) / 159 };
    if (N.key !== key && (!N.job || N.job.key !== key)) N.job = this.nebulaJob(G, g, key, lit);
    if (N.job && N.job.failed) { N.key = key; N.job = null; }
    if (N.job && performance.now() < this.nebUntil) this.paintRows(N, now);
    return N;
  }
  nebulaJob(G, g, key, lit) {
    if (typeof document === 'undefined') return { key, failed: true };
    const loc = G.to || G.local, n = loc.length;
    let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9;
    loc.forEach((q) => { u0 = Math.min(u0, q[0]); u1 = Math.max(u1, q[0]); v0 = Math.min(v0, q[1]); v1 = Math.max(v1, q[1]); });
    u0 -= 125; u1 += 125; v0 -= 118; v1 += 118;
    const k = 0.3, W = Math.max(8, Math.ceil((u1 - u0) * k)), H = Math.max(8, Math.ceil((v1 - v0) * k));
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    const c = cv.getContext ? cv.getContext('2d') : null, img = c && c.createImageData ? c.createImageData(W, H) : null;
    if (!img || !img.data) return { key, failed: true };
    return {
      key, cv, c, img, W, H, k, y: 0, u0, v0, w: u1 - u0, h: v1 - v0, loc, n,
      seed: this.hashStr('neb-' + G.id) % 9973, hue: this.hues(G.id), bright: 0.6 + (0.6 * lit) / n, warm: g.done ? 0.7 : 0,
      cu: loc.reduce((a, q) => a + q[0], 0) / n, cv0: loc.reduce((a, q) => a + q[1], 0) / n,
      wS: loc.map((q, i) => (i === n - 1 ? 1.3 : g.stops[i] && g.stops[i].done ? 1 : 0.6))
    };
  }
  paintRows(N, now) {
    const J = N.job, d = J.img.data, loc = J.loc, n = J.n, k = J.k, W = J.W, H = J.H, H2 = J.hue, seed = J.seed;
    while (J.y < H && performance.now() < this.nebUntil) {
      const y = J.y++, v = J.v0 + (y + 0.5) / k, ey = Math.min(1, Math.min(y + 0.5, H - y - 0.5) / (H * 0.16)), wy = ey * ey * (3 - 2 * ey);
      for (let x = 0; x < W; x++) {
        const u = J.u0 + (x + 0.5) / k, ex = Math.min(1, Math.min(x + 0.5, W - x - 0.5) / (W * 0.12));
        let ds = 0, dl = 0;
        for (let i = 0; i < n; i++) { const du = u - loc[i][0], dv = v - loc[i][1]; ds += J.wS[i] * Math.exp(-(du * du + dv * dv) / 6700); }
        for (let i = 0; i < n - 1; i++) {
          const A0 = loc[i], B0 = loc[i + 1], bx = B0[0] - A0[0], by = B0[1] - A0[1], l2 = bx * bx + by * by || 1;
          const tt = this.clamp(((u - A0[0]) * bx + (v - A0[1]) * by) / l2, 0, 1), qx = u - A0[0] - bx * tt, qy = v - A0[1] - by * tt;
          dl += 0.75 * Math.exp(-(qx * qx + qy * qy) / 2300);
        }
        const dh = 0.32 * Math.exp(-((u - J.cu) * (u - J.cu) + (v - J.cv0) * (v - J.cv0)) / 57800);
        const n1 = this.fbm(u * 0.011 + seed, v * 0.011 - seed, seed, 3), n2 = this.fbm(u * 0.028 + 3.1, v * 0.028 + 7.7, seed + 5, 2);
        const rr = this.fbm(u * 0.02 - 4.2, v * 0.02 + 1.3, seed + 9, 2), ridge = 1 - Math.abs(2 * rr - 1);
        const dens = (ds * 0.9 + dl + dh) * (0.2 + 1.15 * n1 * (0.55 + 0.45 * ridge * ridge));
        const a = Math.min(0.66, dens * 0.44 * J.bright) * ex * ex * (3 - 2 * ex) * wy;
        let R = H2[0][0] + (H2[1][0] - H2[0][0]) * n2, Gc = H2[0][1] + (H2[1][1] - H2[0][1]) * n2, B = H2[0][2] + (H2[1][2] - H2[0][2]) * n2;
        if (J.warm) { R += (255 - R) * J.warm; Gc += (214 - Gc) * J.warm; B += (150 - B) * J.warm; }
        const o = (y * W + x) * 4;
        d[o] = R; d[o + 1] = Gc; d[o + 2] = B; d[o + 3] = a * 255;
      }
    }
    if (J.y < H) return;
    J.c.putImageData(J.img, 0, 0);
    N.old = N.pic && !this.reduce ? N.pic : null;
    N.pic = { cv: J.cv, u0: J.u0, v0: J.v0, w: J.w, h: J.h };
    N.key = J.key; N.at = now; N.job = null;
  }
  drawNebula(c, G, N, A, t) {
    if (!N || !N.pic || A <= 0.01) return;
    const s = this.w2s(G.cx, G.cy), z = this.cam.z, d = this.dpr, R = Math.max(N.pic.w, N.pic.h) * z;
    if (s[0] < -R || s[0] > this.W + R || s[1] < -R || s[1] > this.H + R) return;
    const a = Math.atan2(G.cy, G.cx) + this.cam.sp, still = this.reduce, f = still ? 1 : this.clamp((t - N.at) / 900, 0, 1);
    const br = still ? 1 : 0.84 + 0.16 * Math.sin(t / 2300 + N.ph);
    const ax = Math.cos(a) * z * d, ay = Math.sin(a) * z * d;
    c.save();
    c.globalCompositeOperation = 'lighter';
    c.setTransform(ax, ay, -ay, ax, d * s[0], d * s[1]);
    const put = (P, k) => { if (!P || k <= 0.004) return; c.globalAlpha = this.clamp(A * br * k, 0, 1); c.drawImage(P.cv, P.u0, P.v0, P.w, P.h); };
    put(N.old, 1 - f);
    put(N.pic, N.old ? f : f * f * (3 - 2 * f));
    c.restore();
    if (f >= 1) N.old = null;
  }
  // stardust that drifts in slow orbits around the stars
  drawMotes(c, G, A, t, hue) {
    if (!G.motes || A <= 0.01) return;
    const a = Math.atan2(G.cy, G.cx), ux = Math.cos(a), uy = Math.sin(a), z = this.cam.z, ts = this.reduce ? 0 : t / 1000;
    const sp = [this.starSprite(this.tint(hue[0], 0.4), 'shine'), this.starSprite(this.tint(hue[1], 0.4), 'shine'), this.starSprite('255,244,214', 'shine')];
    c.save();
    c.globalCompositeOperation = 'lighter';
    G.motes.forEach((m) => {
      const q = this.moteAt(G, m), img = sp[m.c];
      if (!q || !img) return;
      const ang = m.ph + m.w * ts, ex = Math.cos(ang) * m.r, ey = Math.sin(ang) * m.r * m.e, ct = Math.cos(m.tilt), st = Math.sin(m.tilt);
      const lu = q[0] + ex * ct - ey * st, lv = q[1] + ex * st + ey * ct, s = this.w2s(G.cx + lu * ux - lv * uy, G.cy + lu * uy + lv * ux);
      if (s[0] < -20 || s[1] < -20 || s[0] > this.W + 20 || s[1] > this.H + 20) return;
      const tw = Math.pow(0.5 + 0.5 * Math.sin(ts * m.tw * 1.4 + m.ph * 3), 2), r = (3.2 + m.s * 2.4) * (0.8 + 0.3 * Math.min(1.6, z)) * (0.7 + 0.5 * tw);
      c.globalAlpha = this.clamp(A * (0.25 + 0.75 * tw) * (m.nw && G.morph ? G.morph.e : 1), 0, 1);
      c.drawImage(img, s[0] - r, s[1] - r, r * 2, r * 2);
    });
    c.restore();
  }
  // a lit link: a thread of gold light with sparks running along it
  drawThreadLit(c, a, b, A, t, k, emph) {
    c.save();
    c.globalCompositeOperation = 'lighter'; c.lineCap = 'round';
    [[13, 0.07], [5, 0.2], [2, 0.95]].forEach((w) => {
      c.lineWidth = w[0] * (emph ? 1.15 : 1); c.strokeStyle = 'rgba(255,222,150,' + (w[1] * A).toFixed(3) + ')';
      c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke();
    });
    c.lineWidth = 0.8; c.strokeStyle = 'rgba(255,252,238,' + (0.7 * A).toFixed(3) + ')';
    c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke();
    const img = this.starSprite('255,236,190', 'shine');
    if (img && !this.reduce) {
      // one sparkle travelling along the line
      const u = (t * 0.00016 + k * 0.37) % 1, r = 7 + 5 * Math.sin(Math.PI * u);
      c.globalAlpha = this.clamp(A * Math.sin(Math.PI * u), 0, 1);
      c.drawImage(img, a[0] + (b[0] - a[0]) * u - r, a[1] + (b[1] - a[1]) * u - r, r * 2, r * 2);
    }
    c.restore();
  }
  // a link not yet lit: a silk thread that sways a little, with light drifting along it
  drawThreadSilk(c, a, b, A, t, k, emph, hue, light, fresh, part) {
    const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, sway = this.reduce ? 0 : Math.sin(t / 1900 + k * 1.7) * Math.min(8, l * 0.06);
    let cx = (a[0] + b[0]) / 2 - (dy / l) * sway, cy = (a[1] + b[1]) / 2 + (dx / l) * sway, ex = b[0], ey = b[1];
    if (part !== undefined && part < 1) {
      // only the first part of the thread, along the same curve
      const h = Math.max(0, part), u = 1 - h;
      ex = u * u * a[0] + 2 * u * h * cx + h * h * b[0]; ey = u * u * a[1] + 2 * u * h * cy + h * h * b[1];
      cx = a[0] + (cx - a[0]) * h; cy = a[1] + (cy - a[1]) * h;
    }
    const path = () => { c.beginPath(); c.moveTo(a[0], a[1]); c.quadraticCurveTo(cx, cy, ex, ey); c.stroke(); };
    c.save();
    c.globalCompositeOperation = 'lighter'; c.lineCap = 'round';
    c.strokeStyle = 'rgba(' + hue + ',' + (0.1 * A).toFixed(3) + ')'; c.lineWidth = 8; path();
    c.strokeStyle = 'rgba(' + hue + ',' + (0.2 * A).toFixed(3) + ')'; c.lineWidth = 3; path();
    c.strokeStyle = 'rgba(' + (light || hue) + ',' + ((emph ? 0.95 : 0.8) * A).toFixed(3) + ')'; c.lineWidth = 1.5; path();
    c.strokeStyle = 'rgba(255,255,255,' + (0.4 * A).toFixed(3) + ')'; c.lineWidth = 0.7; path();
    if (fresh > 0.004) {
      // newly grown: still bright from the light that drew it
      c.strokeStyle = 'rgba(' + (light || hue) + ',' + (0.3 * A * fresh).toFixed(3) + ')'; c.lineWidth = 6; path();
      c.strokeStyle = 'rgba(255,255,255,' + (0.6 * A * fresh).toFixed(3) + ')'; c.lineWidth = 1.3; path();
    }

    c.restore();
  }
  drawConstellations(c, t) {
    const st = this.state, today = this.today(), act = this.activeGid(), hov = this.hover ? this.hover.gid : '', panel = st.panel;
    this.scr = [];
    this.nebUntil = performance.now() + (this.W <= 720 ? 3 : 4);
    st.goals.forEach((g) => {
      const id = String(g.id), G = this.geo[id];
      if (!G) return;
      const n = G.local.length, pts = [], hue = this.hues(id), hueA = this.rgbOf(hue[0]), fills = this.stepFills(g);
      const on = (k) => (k === n - 1 ? g.done : fills[k] >= 1 || (g.stops[k] && g.stops[k].kind === 'ongoing' && fills[k] > 0));
      for (let k = 0; k < n; k++) { const p = this.starPos(G, k, false); pts.push(this.w2s(p[0], p[1])); }
      G.s = pts;
      const isAct = id === act, emph = isAct || id === hov || (id === this.newGid && t < this.newUntil), stt = this.status(g, today);
      let A = panel && !isAct ? 0.45 : 1;
      const waiting = stt === 'upcoming' || stt === 'unscheduled';
      if (waiting) A *= 0.6;
      let bAvg = 0;
      for (let k = 0; k < n; k++) bAvg += this.bornK(G, k, t) / n;
      this.drawNebula(c, G, this.nebulaFor(G, g, t), A * bAvg * (emph ? 1.15 : 1) * (this.inSpace ? 1 : 0.85) * (waiting ? 0.7 : 1), t);
      if (G.dust) {
        const DC = ['255,130,140', '255,255,255', '150,180,255', '255,224,160', this.tint(hue[0], 0.3)], ba = A * this.bornK(G, 0, t);
        G.dust.forEach((d) => { const p = this.decoPos(G, d), s2 = this.w2s(p[0], p[1]); c.fillStyle = 'rgba(' + DC[d[3]] + ',' + (d[4] * ba).toFixed(3) + ')'; c.fillRect(s2[0] - d[2] / 2, s2[1] - d[2] / 2, d[2], d[2]); });
      }
      const dimg = this.starSprite('215,225,255', 'dot'), da = this.clamp(0.7 * A * this.bornK(G, 0, t), 0, 1);
      const M = G.morph, me = M ? M.e : 1;
      const speck = (d, al) => {
        const p = this.decoPos(G, d), s = this.w2s(p[0], p[1]), sz = 4 + d[2] * 4;
        if (dimg) { c.globalAlpha = al; c.drawImage(dimg, s[0] - sz / 2, s[1] - sz / 2, sz, sz); }
        else { c.fillStyle = 'rgba(210,222,255,' + (0.45 * al).toFixed(3) + ')'; c.beginPath(); c.arc(s[0], s[1], d[2] * 1.2, 0, Math.PI * 2); c.fill(); }
      };
      G.deco.forEach((d) => speck(d, da * me));
      if (M && M.deco0 && me < 1) M.deco0.forEach((d) => speck(d, da * (1 - me)));
      c.globalAlpha = 1;
      for (let k = 0; k < n - 1; k++) {
        const a = pts[k], b = pts[k + 1];
        const lit = on(k) && on(k + 1), bk = Math.min(this.bornK(G, k, t), this.bornK(G, k + 1, t));
        if (bk <= 0) continue;
        const e = [a[0] + (b[0] - a[0]) * bk, a[1] + (b[1] - a[1]) * bk], kk = M && M.shift[k] ? k - M.shift[k] * (1 - me) : k;
        const gs = M ? (M.src[k + 1] === k ? k + 1 : M.src[k] === k + 1 ? k : -1) : -1, fresh = gs < 0 ? 0 : Math.min(1, this.goneK(G, gs, t) * 5) * (1 - this.growK(G, gs, t));
        const hueL = this.tint(hue[0], 0.5);
        if (lit) this.drawThreadLit(c, a, e, A, t, kk, emph);
        else if (M && gs < 0 && M.src[k] === k - 1) {
          // the link on from a star that is growing in: faint while the thread is on its way there, then drawn on from the new star
          const dim = 0.8 * this.aheadDim(M, t), h = this.aheadK(M, k, t);
          this.drawThreadSilk(c, a, e, A * (1 - dim), t, kk, emph, hueA, hueL);
          if (h > 0) this.drawThreadSilk(c, a, e, A * dim, t, kk, emph, hueA, hueL, 0, h);
        } else this.drawThreadSilk(c, a, e, A, t, kk, emph, hueA, hueL, fresh);
      }
      this.drawMotes(c, G, A * bAvg, t, hue);
      for (let k = 0; k < n; k++) {
        const p = pts[k], isGoal = k === n - 1, done = isGoal ? g.done : !!(g.stops[k] && g.stops[k].done), gk = M ? this.growK(G, k, t) : 1, b = this.bornK(G, k, t) * gk, ongoing = !isGoal && !!(g.stops[k] && g.stops[k].kind === 'ongoing');
        if (gk < 1 && M.src[k] !== undefined) {
          // the light that draws the thread, riding its tip until the star takes over
          const seed = this.starSprite(this.tint(hue[0], 0.6), 'shine'), sz = 24 * (this.reduce ? 1 : 0.9 + 0.1 * Math.sin(t / 90)), sa = A * this.bornK(G, k, t) * Math.min(1, this.goneK(G, k, t) * 6) * (1 - gk);
          if (seed && sa > 0.004) { c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = this.clamp(sa, 0, 1); c.drawImage(seed, p[0] - sz / 2, p[1] - sz / 2, sz, sz); c.restore(); }
        }
        if (b <= 0) continue;
        if (p[0] > -40 && p[1] > -40 && p[0] < this.W + 40 && p[1] < this.H + 40) this.scr.push({ gid: id, k, x: p[0], y: p[1] });
        this.drawStar(c, p[0], p[1], isGoal, done, A * b, t, emph, M && M.shift[k] ? k - M.shift[k] * (1 - me) : k, hue, this.hashStr(id + ':' + k) % 997, isGoal ? (g.done ? 1 : 0) : fills[k] || 0, ongoing);
      }
    });
  }
  // four tapered spikes of light
  spikes(c, x, y, len, w, rot, rgba) {
    c.fillStyle = rgba;
    c.beginPath();
    for (let i = 0; i < 4; i++) {
      const a = rot + (i * Math.PI) / 2, ca = Math.cos(a), sa = Math.sin(a);
      c.moveTo(x - sa * w, y + ca * w); c.lineTo(x + ca * len, y + sa * len); c.lineTo(x + sa * w, y - ca * w);
    }
    c.fill();
  }
  // Every star is a shining star, with no rings. What it is shows in how it shines:
  // a finished step is gold and big; a step in progress wears its goal's colour and grows as time goes into it;
  // an ongoing step is an eight-pointed star that turns slowly; the goal star is the biggest, with a slow wheel of rays
  drawStar(c, x, y, isGoal, lit, A, t, emph, k, hue, seed, fill, ongoing) {
    if (x < -70 || y < -70 || x > this.W + 70 || y > this.H + 70) return;
    const still = this.reduce, tw = still ? 1 : 0.92 + 0.08 * Math.sin(t / 700 + k * 1.3 + x * 0.01), f = lit ? 1 : fill || 0;
    const hA = this.rgbOf(hue[0]), hL = this.tint(hue[0], 0.5), col = lit ? '255,228,160' : hL;
    const sd = (isGoal ? (lit ? 74 : 56) : lit ? 44 : ongoing ? 30 + 14 * f : 28 + 12 * f) * (emph ? 1.12 : 1) * tw;
    const glowR = sd * (isGoal ? 0.6 : 0.52);
    const put = (img, size, rot, al) => {
      if (!img || al <= 0.004) return;
      c.globalAlpha = this.clamp(al, 0, 1);
      if (rot) { c.save(); c.translate(x, y); c.rotate(rot); c.drawImage(img, -size / 2, -size / 2, size, size); c.restore(); }
      else c.drawImage(img, x - size / 2, y - size / 2, size, size);
    };
    c.save();
    c.globalCompositeOperation = 'lighter';
    // a soft halo in the goal's colour, then the star's own glow
    put(this.softSprite(hA), glowR * 4.6, 0, 0.34 * A);
    put(this.softSprite(col), glowR * 2, 0, 0.6 * A);
    // a long streak of light across the star, like a lens catching it: a coloured one, and a thin white one inside it
    const wide = (img, w, h, al) => { if (!img || al <= 0.004) return; c.globalAlpha = this.clamp(al, 0, 1); c.drawImage(img, x - w / 2, y - h / 2, w, h); };
    const white = this.softSprite('255,255,255');
    wide(this.streakSprite(lit ? '255,214,180' : this.tint(hue[1], 0.3)), sd * 4.6, sd * 0.5, 0.75 * A);
    const spr = this.starSprite(col, sd > 26 ? 'big' : 'shine');
    if (spr) {
      if (isGoal) {
        put(spr, sd * 0.6, Math.PI / 8, 0.55 * A);
        put(spr, sd, 0, 1.1 * A);
      } else if (ongoing) {
        const r0 = still ? 0 : t / 9000 + k;
        put(spr, sd * 0.78, r0 + Math.PI / 4, 0.85 * A);
        put(spr, sd, r0 || 0.0001, 1.1 * A);
      } else put(spr, sd, 0, 1.1 * A);
    } else { c.globalAlpha = this.clamp(A, 0, 1); c.fillStyle = '#FFFFFF'; c.fillRect(x - 1.5, y - 1.5, 3, 3); }
    // a white-hot heart
    put(white, sd * 0.36, 0, 0.9 * A);
    c.globalAlpha = 1;
    // every few seconds a star catches the light
    if (!still) {
      const period = 4 + (seed % 5), ph = (t / 1000 + seed * 1.37) % period;
      // for a moment its whole glare swells, as when a real star scintillates
      if (ph < 0.9 && spr) { const gl = Math.pow(Math.sin((Math.PI * ph) / 0.9), 2); put(spr, sd * (1 + 0.55 * gl), 0, 0.7 * gl * A); }
    }
    // the goal star is simply the grandest: when reached it also sits in a wide bloom of gold
    if (isGoal && lit) put(this.softSprite('255,226,160', true), 170, 0, 0.26 * A);
    c.globalAlpha = 1;
    c.restore();
  }
  drawFx(c, t) {
    this.fx = this.fx.filter((f) => t - f.t0 < f.dur);
    this.fx.forEach((f) => {
      const G = this.geo[f.gid];
      if (!G || !G.s || !G.s[f.k]) return;
      const x = G.s[f.k][0], y = G.s[f.k][1], p = (t - f.t0) / f.dur, e = 1 - Math.pow(1 - p, 3), big = f.type === 'nova';
      if (f.type === 'spark') {
        // a new star catching the light: one soft bloom in its goal's own colour that opens and fades, and a few motes let go. No ring, no gold.
        const col = this.tint(this.hues(f.gid)[0], 0.72), soft = this.softSprite(col), img = this.starSprite(col, 'shine'), q = 1 - p;
        c.save(); c.globalCompositeOperation = 'lighter';
        if (soft) { const d = 46 + 104 * e; c.globalAlpha = this.clamp(0.42 * q * q, 0, 1); c.drawImage(soft, x - d / 2, y - d / 2, d, d); }
        if (img) {
          const d = 30 + 62 * e;
          c.globalAlpha = this.clamp(0.8 * q * q, 0, 1); c.drawImage(img, x - d / 2, y - d / 2, d, d);
          // each mote leaves at its own angle and pace, so they never make a circle
          for (let i = 0; i < 5; i++) {
            const a = i * 2.399 + 0.7 + f.k * 1.3, r = 4 + e * (16 + ((i * 53) % 37)), s2 = (8 + ((i * 7) % 6)) * (0.5 + 0.5 * q);
            c.globalAlpha = this.clamp(0.85 * q * Math.min(1, p * 7), 0, 1); c.drawImage(img, x + Math.cos(a) * r - s2 / 2, y + Math.sin(a) * r - s2 / 2, s2, s2);
          }
        }
        c.restore();
        return;
      }
      if (big) {
        const g = c.createRadialGradient(x, y, 0, x, y, 130);
        g.addColorStop(0, 'rgba(255,240,200,' + (0.6 * (1 - p)).toFixed(3) + ')'); g.addColorStop(1, 'rgba(255,240,200,0)');
        c.fillStyle = g; c.beginPath(); c.arc(x, y, 130, 0, Math.PI * 2); c.fill();
      }
      c.strokeStyle = 'rgba(255,230,170,' + (1 - p).toFixed(3) + ')'; c.lineWidth = big ? 3 : 2;
      c.beginPath(); c.arc(x, y, 6 + e * (big ? 150 : 64), 0, Math.PI * 2); c.stroke();
      c.fillStyle = 'rgba(255,240,200,' + (1 - p).toFixed(3) + ')';
      const n = big ? 26 : 12;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + i * 0.3, d = e * (big ? 180 : 74) * (0.6 + 0.04 * ((i * 37) % 10));
        c.beginPath(); c.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, (big ? 2.6 : 1.8) * (1 - p) + 0.4, 0, Math.PI * 2); c.fill();
      }
    });
  }
  drawShoot(c, t) {
    if (this.reduce) return;
    if (!this.shoot && t > this.nextShoot) {
      const a = 0.35 + Math.random() * 0.5, sp = 0.9 + Math.random() * 0.6;
      this.shoot = { t0: t, x: Math.random() * this.W * 0.8 + this.W * 0.1, y: Math.random() * this.H * 0.35, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, dur: 900 };
      this.nextShoot = t + 6000 + Math.random() * 9000;
    }
    if (this.wishes.length) this.wishes = this.wishes.filter((w) => this.drawStreak(c, w, t, true));
    const s = this.shoot;
    if (!s) return;
    if (!this.drawStreak(c, s, t, false)) this.shoot = null;
  }
  // tap the empty sky and a shooting star leaves from under the finger
  wish(x, y) {
    if (this.reduce || this.cine) return;
    const now = performance.now(), dir = x < this.W / 2 ? 1 : -1, a = 0.16 + Math.random() * 0.5, sp = 0.7 + Math.random() * 0.45;
    this.wishes = this.wishes.slice(-5);
    this.wishes.push({ t0: now, x, y, vx: Math.cos(a) * sp * dir, vy: Math.sin(a) * sp, dur: 1050 });
    this.idleAt = now;
  }
  drawStreak(c, s, t, strong) {
    const p = (t - s.t0) / s.dur;
    if (p >= 1) return false;
    const hx = s.x + s.vx * (t - s.t0), hy = s.y + s.vy * (t - s.t0), sv = Math.hypot(s.vx, s.vy), len = (strong ? 200 : 130) * Math.sin(p * Math.PI);
    if (strong) {
      const img = this.starSprite('255,246,220', 'shine'), q = (t - s.t0) / 460, a = Math.sin(p * Math.PI);
      if (img) {
        if (q < 1) { const d = 14 + 44 * q; c.globalAlpha = 0.9 * (1 - q); c.drawImage(img, s.x - d / 2, s.y - d / 2, d, d); }
        c.globalAlpha = a; c.drawImage(img, hx - 15, hy - 15, 30, 30); c.globalAlpha = 1;
      }
    }
    const tx = hx - (s.vx / sv) * len, ty = hy - (s.vy / sv) * len;
    const g = c.createLinearGradient(hx, hy, tx, ty);
    g.addColorStop(0, 'rgba(255,248,220,' + (0.9 * Math.sin(p * Math.PI)).toFixed(3) + ')'); g.addColorStop(1, 'rgba(255,248,220,0)');
    c.strokeStyle = g; c.lineWidth = strong ? 2.2 : 1.6;
    c.beginPath(); c.moveTo(hx, hy); c.lineTo(tx, ty); c.stroke();
    return true;
  }
  // the parts of the screen the bars and buttons use: goal labels are kept off them
  hudRects() {
    const W = this.W, H = this.H, st = this.state, phone = W <= 720, out = [];
    if (st.panel || st.intro || st.cineOn) return out;
    if (phone) { out.push([0, 0, W, 138], [0, H - 130, W, H], st.zone === 'done' ? [0, H - 184, 230, H - 136] : [W - 250, H - 184, W, H - 136]); return out; }
    out.push([0, 0, 500, 92], [W - 500, 0, W, 70], [0, H - 128, 640, H], [W - 380, H - 72, W, H]);
    if (!st.session && !st.guide) out.push(st.zone === 'done' ? [0, H / 2 - 28, 224, H / 2 + 28] : [W - 252, H / 2 - 28, W, H / 2 + 28]);
    if (st.zone === 'done') out.push([W / 2 - 290, 84, W / 2 + 290, 172]);
    return out;
  }
  placeLabels(now) {
    const root = this.labelsEl;
    if (!root) return;
    if (!this.nodesAt || now - this.nodesAt > 1200) {
      this.markNodes = Array.from(root.querySelectorAll('[data-gid]'));
      this.starNodes = Array.from(root.querySelectorAll('[data-star]'));
      this.markNodes.forEach((el) => { el._w = el.offsetWidth || 160; el._h = el.offsetHeight || 42; });
      this.starNodes.forEach((el) => { el._w = el.offsetWidth || 92; el._h = el.offsetHeight || 15; });
      this.nodesAt = now;
    }
    const st = this.state, panel = st.panel, act = this.activeGid(), hov = this.hover ? this.hover.gid : '', zr = this.cam.z / this.fitZ, la = this.labelA;
    const put = (el, x, y, tx, ty, op) => {
      const vis = op > 0.02 && x > -260 && x < this.W + 260 && y > -120 && y < this.H + 120;
      if (el._g !== this.labelGen) { el._g = this.labelGen; el._tf = el._op = el._vi = null; }
      const tf = 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px) translate(' + tx + ',' + ty + ')', o = vis ? op.toFixed(3) : '0', vi = vis ? 'visible' : 'hidden';
      if (el._tf !== tf) { el._tf = tf; el.style.transform = tf; }
      if (el._op !== o) { el._op = o; el.style.opacity = o; }
      if (el._vi !== vi) { el._vi = vi; el.style.visibility = vi; }
    };
    // goal labels keep clear of each other too: the later one steps aside, or failing that further from its star
    const hud = this.hudRects(), onHud = (r) => hud.some((q) => r[0] < q[2] && r[2] > q[0] && r[1] < q[3] && r[3] > q[1]);
    const marksAt = [], over = (r) => marksAt.find((q) => r[0] < q[2] && r[2] > q[0] && r[1] < q[3] && r[3] > q[1]);
    this.markNodes.forEach((el) => {
      const gid = el.getAttribute('data-gid'), G = this.geo[gid];
      if (!G || !G.s || !G.s.length) { put(el, -999, -999, '0', '0', 0); return; }
      const n = G.s.length - 1, p = G.s[n], o = this.w2s(G.cx, G.cy);
      let up = n > 0 ? p[1] < o[1] - 4 : Math.sin(Math.atan2(G.cy, G.cx)) < 0;
      let op = 1;
      const hw0 = (el._w || 160) / 2;
      if (panel === 'goal' && gid === String(st.activeId)) op = 0;
      else if (panel) op = p[1] < 150 || (this.W > 720 ? p[0] + hw0 > this.W - 530 : panel !== 'session' && p[1] > this.H * 0.38 - 30) ? 0 : 0.4;
      op *= this.bornK(G, n, now) * la;
      if (p[0] < -120 || p[0] > this.W + 120 || p[1] < -120 || p[1] > this.H + 120) op = 0;
      const hw = (el._w || 160) / 2, lh = el._h || 42;
      let x = this.W > hw * 2 + 16 ? this.clamp(p[0], hw + 8, this.W - hw - 8) : p[0];
      let y = p[1] + (up ? -18 : 18);
      y = up ? Math.max(y, lh + 8) : Math.min(y, this.H - lh - 8);
      if (op > 0.02) {
        const box = () => [x - hw - 3, (up ? y - lh : y) - 3, x + hw + 3, (up ? y : y + lh) + 3];
        // on a bar or a button: try the other side of the star
        if (onHud(box())) {
          const up0 = up, y0 = y;
          up = !up; y = p[1] + (up ? -18 : 18); y = up ? Math.max(y, lh + 8) : Math.min(y, this.H - lh - 8);
          if (onHud(box()) || over(box())) { up = up0; y = y0; }
        }
        let q = over(box());
        if (q && this.W > hw * 2 + 16) {
          const qc = (q[0] + q[2]) / 2, need = x >= qc ? q[2] - (x - hw - 3) : (x + hw + 3) - q[0];
          const nx2 = this.clamp(x + (x >= qc ? need : -need), hw + 8, this.W - hw - 8), keep = x;
          x = nx2; q = over(box());
          if (q) x = keep;
        }
        for (let tries = 0; q && tries < 2; tries++) { y += up ? -(lh + 6) : lh + 6; q = over(box()); }
        marksAt.push(box());
      }
      put(el, x, y, '-50%', up ? '-100%' : '0%', op);
    });
    // star names keep clear of each other: one that would sit on top of another goes to the other side of its star
    const taken = [], hits = (r) => taken.some((q) => r[0] < q[2] && r[2] > q[0] && r[1] < q[3] && r[3] > q[1]);
    this.starNodes.forEach((el) => {
      const key = el.getAttribute('data-star') || '', i = key.lastIndexOf(':'), gid = key.slice(0, i), k = Number(key.slice(i + 1)), G = this.geo[gid];
      if (!G || !G.s || !G.s[k]) { put(el, -999, -999, '0', '0', 0); return; }
      let op = panel ? (gid === act ? 1 : 0) : Math.max(this.clamp((zr - 1.45) / 0.45, 0, 1), gid === hov ? 0.95 : 0);
      if (st.result || st.guide || st.celebrate) op = 0;
      op *= this.bornK(G, k, now) * la * (G.morph ? this.growK(G, k, now) : 1);
      // nothing shows through a panel: names under it are hidden
      if (panel && panel !== 'session' && G.s[k] && (this.W > 720 ? G.s[k][0] > this.W - 540 : G.s[k][1] > this.H * 0.38 - 14)) op = 0;
      // while a constellation is changing shape its names are placed for the shape it is heading to, and slide there from where they were
      const M = G.morph, F = M ? this.finalPts(G, now) : G.s;
      const p = F[k], q = F[k + 1] || F[k - 1] || [p[0] + 1, p[1]];
      let nx = -(q[1] - p[1]), ny = q[0] - p[0];
      const nl = Math.hypot(nx, ny) || 1;
      nx /= nl; ny /= nl;
      if (ny > 0) { nx = -nx; ny = -ny; }
      const w = el._w || 92, h = el._h || 15;
      const spot = (mx, my) => { const ax = mx < -0.35 ? 1 : mx > 0.35 ? 0 : 0.5, ay = my < -0.35 ? 1 : my > 0.35 ? 0 : 0.5, x = p[0] + mx * 14, y = p[1] + my * 14; return { ox: mx * 14, oy: my * 14, ax, ay, tx: ax === 1 ? '-100%' : ax === 0 ? '0%' : '-50%', ty: ay === 1 ? '-100%' : ay === 0 ? '0%' : '-50%', r: [x - w * ax - 3, y - h * ay - 2, x - w * ax + w + 3, y - h * ay + h + 2] }; };
      let s0 = spot(nx, ny);
      if (op > 0.02) { if (hits(s0.r)) { const s1 = spot(-nx, -ny); if (!hits(s1.r)) s0 = s1; } taken.push(s0.r); }
      // where the middle of the name sits from its star
      const at = G.s[k], mid = [s0.ox - w * s0.ax + w / 2, s0.oy - h * s0.ay + h / 2], was = M && M.lab ? M.lab[k] : null;
      if (!G.lp) G.lp = [];
      if (was && M.e < 1) {
        // it goes round its star to the new side, never across it
        const A = w / 2 + 14, B = h / 2 + 14, a0 = Math.atan2(was[1] / B, was[0] / A), r0 = Math.hypot(was[0] / A, was[1] / B), r1 = Math.hypot(mid[0] / A, mid[1] / B);
        let da = Math.atan2(mid[1] / B, mid[0] / A) - a0;
        while (da > Math.PI) da -= Math.PI * 2;
        while (da < -Math.PI) da += Math.PI * 2;
        const a = a0 + da * M.e, r = r0 + (r1 - r0) * M.e, c = [Math.cos(a) * r * A, Math.sin(a) * r * B];
        G.lp[k] = c;
        put(el, at[0] + c[0], at[1] + c[1], '-50%', '-50%', op);
      } else {
        G.lp[k] = mid;
        put(el, at[0] + s0.ox, at[1] + s0.oy, s0.tx, s0.ty, op);
      }
    });
  }

  // ---------- 3D math ----------
  qMul(a, b) {
    return [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
  }
  qAxis(x, y, z, ang) { const l = Math.hypot(x, y, z) || 1, s = Math.sin(ang / 2) / l; return [x * s, y * s, z * s, Math.cos(ang / 2)]; }
  qNorm(q) { const l = Math.hypot(q[0], q[1], q[2], q[3]) || 1; return [q[0] / l, q[1] / l, q[2] / l, q[3] / l]; }
  qSlerp(a, b, t) {
    let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3], c = b;
    if (d < 0) { d = -d; c = [-b[0], -b[1], -b[2], -b[3]]; }
    if (d > 0.9995) return this.qNorm([a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t, a[2] + (c[2] - a[2]) * t, a[3] + (c[3] - a[3]) * t]);
    const th = Math.acos(d), s = Math.sin(th), wa = Math.sin((1 - t) * th) / s, wb = Math.sin(t * th) / s;
    return [a[0] * wa + c[0] * wb, a[1] * wa + c[1] * wb, a[2] * wa + c[2] * wb, a[3] * wa + c[3] * wb];
  }
  qMat(q) {
    const x = q[0], y = q[1], z = q[2], w = q[3];
    return [1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w), 0, 2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w), 0, 2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y), 0, 0, 0, 0, 1];
  }
  mMul(a, b) {
    const o = new Array(16);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; }
    return o;
  }
  mT(x, y, z) { return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]; }
  mS(s) { return [s, 0, 0, 0, 0, s, 0, 0, 0, 0, s, 0, 0, 0, 0, 1]; }
  mRx(a) { const c = Math.cos(a), s = Math.sin(a); return [1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]; }
  mRy(a) { const c = Math.cos(a), s = Math.sin(a); return [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]; }
  mRz(a) { const c = Math.cos(a), s = Math.sin(a); return [c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]; }
  mAp(m, x, y, z) { return [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]]; }
  mDir(m, x, y, z) { return [m[0] * x + m[4] * y + m[8] * z, m[1] * x + m[5] * y + m[9] * z, m[2] * x + m[6] * y + m[10] * z]; }

  // ---------- meshes ----------
  meshFrom(pos, nor, uv, tri) { return { p: new Float32Array(pos), n: new Float32Array(nor), t: new Float32Array(uv), i: new Uint16Array(tri) }; }
  triFix(tri, pos, a, b, c, rx, ry, rz) {
    const ax = pos[a * 3], ay = pos[a * 3 + 1], az = pos[a * 3 + 2];
    const ux = pos[b * 3] - ax, uy = pos[b * 3 + 1] - ay, uz = pos[b * 3 + 2] - az, vx = pos[c * 3] - ax, vy = pos[c * 3 + 1] - ay, vz = pos[c * 3 + 2] - az;
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    if (nx * nx + ny * ny + nz * nz < 1e-9) return;
    if (nx * rx + ny * ry + nz * rz >= 0) tri.push(a, b, c); else tri.push(a, c, b);
  }
  triN(tri, pos, nor, a, b, c) {
    this.triFix(tri, pos, a, b, c, nor[a * 3] + nor[b * 3] + nor[c * 3], nor[a * 3 + 1] + nor[b * 3 + 1] + nor[c * 3 + 1], nor[a * 3 + 2] + nor[b * 3 + 2] + nor[c * 3 + 2]);
  }
  lathe(prof, segs) {
    const segN = [], acc = [0];
    let total = 0;
    for (let i = 0; i < prof.length - 1; i++) {
      const dr = prof[i + 1][0] - prof[i][0], dy = prof[i + 1][1] - prof[i][1], l = Math.hypot(dr, dy) || 1;
      segN.push([dy / l, -dr / l]);
      total += l;
      acc.push(total);
    }
    const ent = [];
    for (let i = 0; i < prof.length; i++) {
      const a = segN[i - 1], b = segN[i], v = total ? acc[i] / total : 0;
      if (a && b && a[0] * b[0] + a[1] * b[1] < 0.64) { ent.push({ r: prof[i][0], y: prof[i][1], n: a, v }); ent.push({ r: prof[i][0], y: prof[i][1], n: b, v, split: true }); }
      else { const n = a && b ? [a[0] + b[0], a[1] + b[1]] : a || b, l = Math.hypot(n[0], n[1]) || 1; ent.push({ r: prof[i][0], y: prof[i][1], n: [n[0] / l, n[1] / l], v }); }
    }
    const pos = [], nor = [], uv = [], tri = [], cols = segs + 1;
    ent.forEach((e) => {
      for (let j = 0; j <= segs; j++) {
        const th = (j / segs) * Math.PI * 2, c = Math.cos(th), s = Math.sin(th);
        pos.push(e.r * c, e.y, e.r * s); nor.push(e.n[0] * c, e.n[1], e.n[0] * s); uv.push(j / segs, e.v);
      }
    });
    for (let k = 0; k < ent.length - 1; k++) {
      if (ent[k + 1].split) continue;
      for (let j = 0; j < segs; j++) {
        const a = k * cols + j, b = (k + 1) * cols + j;
        this.triN(tri, pos, nor, a, b, b + 1);
        this.triN(tri, pos, nor, a, b + 1, a + 1);
      }
    }
    return this.meshFrom(pos, nor, uv, tri);
  }
  torus(R, r, su, sv) {
    const pos = [], nor = [], uv = [], tri = [], cols = sv + 1;
    for (let i = 0; i <= su; i++) {
      const u = (i / su) * Math.PI * 2, cu = Math.cos(u), su2 = Math.sin(u);
      for (let j = 0; j <= sv; j++) {
        const v = (j / sv) * Math.PI * 2, cv = Math.cos(v), sv2 = Math.sin(v);
        const nx = cv * cu, ny = cv * su2, nz = sv2;
        pos.push(R * cu + r * nx, R * su2 + r * ny, r * nz); nor.push(nx, ny, nz); uv.push(i / su, j / sv);
      }
    }
    for (let i = 0; i < su; i++) for (let j = 0; j < sv; j++) {
      const a = i * cols + j, b = (i + 1) * cols + j;
      this.triN(tri, pos, nor, a, b, b + 1);
      this.triN(tri, pos, nor, a, b + 1, a + 1);
    }
    return this.meshFrom(pos, nor, uv, tri);
  }
  sphere(su, sv) {
    const pos = [], nor = [], uv = [], tri = [], cols = su + 1;
    for (let i = 0; i <= sv; i++) {
      const la = -Math.PI / 2 + (i / sv) * Math.PI, cl = Math.cos(la), sl = Math.sin(la);
      for (let j = 0; j <= su; j++) {
        const lo = (j / su) * Math.PI * 2, x = cl * Math.cos(lo), y = sl, z = cl * Math.sin(lo);
        pos.push(x, y, z); nor.push(x, y, z); uv.push(j / su, i / sv);
      }
    }
    for (let i = 0; i < sv; i++) for (let j = 0; j < su; j++) {
      const a = i * cols + j, b = (i + 1) * cols + j;
      this.triN(tri, pos, nor, a, b, b + 1);
      this.triN(tri, pos, nor, a, b + 1, a + 1);
    }
    return this.meshFrom(pos, nor, uv, tri);
  }
  disc(R, n, z, cx, cy, uvR) {
    cx = cx || 0; cy = cy || 0;
    const UR = uvR || R, pos = [cx, cy, z], nor = [0, 0, 1], uv = [0.5 + cx / (2 * UR), 0.5 - cy / (2 * UR)], tri = [];
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2, x = cx + Math.cos(a) * R, y = cy + Math.sin(a) * R;
      pos.push(x, y, z); nor.push(0, 0, 1); uv.push(0.5 + x / (2 * UR), 0.5 - y / (2 * UR));
    }
    for (let i = 1; i <= n; i++) this.triFix(tri, pos, 0, i, i + 1, 0, 0, 1);
    return this.meshFrom(pos, nor, uv, tri);
  }
  flat(pts, ctr) {
    const pos = [ctr[0], ctr[1], 0], nor = [0, 0, 1], uv = [0.5, 0.5], tri = [];
    pts.forEach((p) => { pos.push(p[0], p[1], 0); nor.push(0, 0, 1); uv.push(0.5, 0.5); });
    for (let i = 1; i <= pts.length; i++) this.triFix(tri, pos, 0, i, i === pts.length ? 1 : i + 1, 0, 0, 1);
    return this.meshFrom(pos, nor, uv, tri);
  }
  bake(m, M) {
    const p = new Float32Array(m.p.length), n = new Float32Array(m.n.length);
    for (let i = 0; i < m.p.length; i += 3) {
      const q = this.mAp(M, m.p[i], m.p[i + 1], m.p[i + 2]), d = this.mDir(M, m.n[i], m.n[i + 1], m.n[i + 2]), l = Math.hypot(d[0], d[1], d[2]) || 1;
      p[i] = q[0]; p[i + 1] = q[1]; p[i + 2] = q[2];
      n[i] = d[0] / l; n[i + 1] = d[1] / l; n[i + 2] = d[2] / l;
    }
    return { p, n, t: m.t, i: m.i };
  }
  merge(list) {
    let vc = 0, ic = 0;
    list.forEach((m) => { vc += m.p.length / 3; ic += m.i.length; });
    const p = new Float32Array(vc * 3), n = new Float32Array(vc * 3), t = new Float32Array(vc * 2), i = new Uint16Array(ic);
    let vo = 0, io = 0;
    list.forEach((m) => {
      p.set(m.p, vo * 3); n.set(m.n, vo * 3); t.set(m.t, vo * 2);
      for (let k = 0; k < m.i.length; k++) i[io + k] = m.i[k] + vo;
      vo += m.p.length / 3; io += m.i.length;
    });
    return { p, n, t, i };
  }
  // ---------- the sundial's pieces ----------
  cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  // a squashed sphere with true normals
  ellip(ax, ay, az, su, sv) {
    const m = this.sphere(su, sv), p = m.p, n = m.n;
    for (let i = 0; i < p.length; i += 3) {
      const x = p[i], y = p[i + 1], z = p[i + 2], nx = x / ax, ny = y / ay, nz = z / az, l = Math.hypot(nx, ny, nz) || 1;
      p[i] = x * ax; p[i + 1] = y * ay; p[i + 2] = z * az;
      n[i] = nx / l; n[i + 1] = ny / l; n[i + 2] = nz / l;
    }
    for (let i = 0; i < m.t.length; i += 2) { m.t[i] = this.PLAIN[0]; m.t[i + 1] = this.PLAIN[1]; }
    return m;
  }
  plainUV(m) { for (let i = 0; i < m.t.length; i += 2) { m.t[i] = this.PLAIN[0]; m.t[i + 1] = this.PLAIN[1]; } return m; }
  box(x0, x1, y0, y1, z0, z1) {
    const pos = [], nor = [], uv = [], tri = [], W = this.PLAIN;
    const quad = (a, b, c, d, n) => {
      const k = pos.length / 3;
      [a, b, c, d].forEach((q) => { pos.push(q[0], q[1], q[2]); nor.push(n[0], n[1], n[2]); uv.push(W[0], W[1]); });
      this.triFix(tri, pos, k, k + 1, k + 2, n[0], n[1], n[2]);
      this.triFix(tri, pos, k, k + 2, k + 3, n[0], n[1], n[2]);
    };
    quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1]);
    quad([x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [x1, y0, z0], [0, 0, -1]);
    quad([x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1], [1, 0, 0]);
    quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0]);
    quad([x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [0, 1, 0]);
    quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0]);
    return this.meshFrom(pos, nor, uv, tri);
  }
  // a flat piece cut to a convex outline: both faces (engraved through uvAt) and its edge
  prism(outline, z0, z1, uvAt) {
    const pos = [], nor = [], uv = [], tri = [], n = outline.length, W = this.PLAIN;
    let cx = 0, cy = 0;
    outline.forEach((q) => { cx += q[0] / n; cy += q[1] / n; });
    [[z1, 1], [z0, -1]].forEach((f) => {
      const b = pos.length / 3, back = f[1] < 0;
      const put = (x, y) => { pos.push(x, y, f[0]); nor.push(0, 0, f[1]); const t = uvAt ? uvAt(x, y, back) : W; uv.push(t[0], t[1]); };
      put(cx, cy);
      outline.forEach((q) => put(q[0], q[1]));
      for (let i = 1; i <= n; i++) this.triFix(tri, pos, b, b + i, b + (i === n ? 1 : i + 1), 0, 0, f[1]);
    });
    for (let i = 0; i < n; i++) {
      const a = outline[i], q = outline[(i + 1) % n], dx = q[0] - a[0], dy = q[1] - a[1], l = Math.hypot(dx, dy) || 1;
      let nx = dy / l, ny = -dx / l;
      if (nx * ((a[0] + q[0]) / 2 - cx) + ny * ((a[1] + q[1]) / 2 - cy) < 0) { nx = -nx; ny = -ny; }
      const b = pos.length / 3;
      pos.push(a[0], a[1], z1, q[0], q[1], z1, q[0], q[1], z0, a[0], a[1], z0);
      for (let k = 0; k < 4; k++) { nor.push(nx, ny, 0); uv.push(W[0], W[1]); }
      this.triFix(tri, pos, b, b + 1, b + 2, nx, ny, 0);
      this.triFix(tri, pos, b, b + 2, b + 3, nx, ny, 0);
    }
    return this.meshFrom(pos, nor, uv, tri);
  }
  // a flat ring in the xy plane with chamfered edges; both faces engraved (the back reads true from behind)
  ringSolid(ri, ro, t, ch, segs) {
    const h = t / 2, R = this.TEXR, W = this.PLAIN, mid = (ri + ro) / 2;
    const prof = [
      [[ri, -h + ch], [ri, h - ch], 0], [[ri, h - ch], [ri + ch, h], 0], [[ri + ch, h], [ro - ch, h], 1], [[ro - ch, h], [ro, h - ch], 0],
      [[ro, h - ch], [ro, -h + ch], 0], [[ro, -h + ch], [ro - ch, -h], 0], [[ro - ch, -h], [ri + ch, -h], -1], [[ri + ch, -h], [ri, -h + ch], 0]
    ];
    const pos = [], nor = [], uv = [], tri = [];
    prof.forEach((sg) => {
      const A = sg[0], B = sg[1], kind = sg[2], dr = B[0] - A[0], dz = B[1] - A[1], l = Math.hypot(dr, dz) || 1;
      let nr = dz / l, nz = -dr / l;
      if (nr * ((A[0] + B[0]) / 2 - mid) + nz * ((A[1] + B[1]) / 2) < 0) { nr = -nr; nz = -nz; }
      const b = pos.length / 3;
      for (let i = 0; i <= segs; i++) {
        const a = (i / segs) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
        [A, B].forEach((q) => {
          const x = q[0] * c, y = q[0] * s;
          pos.push(x, y, q[1]); nor.push(nr * c, nr * s, nz);
          if (kind) uv.push(0.5 + (kind > 0 ? x : -x) / (2 * R), 0.5 - y / (2 * R)); else uv.push(W[0], W[1]);
        });
      }
      for (let i = 0; i < segs; i++) {
        const q = b + i * 2, a = ((i + 0.5) / segs) * Math.PI * 2, nx = nr * Math.cos(a), ny = nr * Math.sin(a);
        this.triFix(tri, pos, q, q + 2, q + 3, nx, ny, nz);
        this.triFix(tri, pos, q, q + 3, q + 1, nx, ny, nz);
      }
    });
    return this.meshFrom(pos, nor, uv, tri);
  }
  cyl(r, y0, y1, segs) { return this.plainUV(this.lathe([[0, y0], [r, y0], [r, y1], [0, y1]], segs)); }
  // a unit tube along x, for beams of light
  tube(segs) {
    const pos = [], nor = [], uv = [], tri = [];
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      pos.push(0, c, s, 1, c, s); nor.push(0, c, s, 0, c, s); uv.push(i / segs, 0, i / segs, 1);
    }
    for (let i = 0; i < segs; i++) {
      const q = i * 2, a = ((i + 0.5) / segs) * Math.PI * 2;
      this.triFix(tri, pos, q, q + 2, q + 3, 0, Math.cos(a), Math.sin(a));
      this.triFix(tri, pos, q, q + 3, q + 1, 0, Math.cos(a), Math.sin(a));
    }
    return this.meshFrom(pos, nor, uv, tri);
  }
  // the hour ring's own frame: x toward the noon mark, y toward the 6 AM mark, z along the polar axis (its north face)
  ringFrame() { const P = this.AX.P, Q = this.AX.Q; return [-Q[0], -Q[1], -Q[2], 0, 0, 0, -1, 0, P[0], P[1], P[2], 0, 0, 0, 0, 1]; }
  // where an hour sits on the hour ring, drawn on the texture (canvas y points down): noon at 0, the light walks clockwise
  hourCanvasAngle(h) { return ((h - 12) * Math.PI) / 12; }
  buildSundial() {
    const M = {}, A = this.AX, phi = A.phi, toP = this.mRz(phi - Math.PI / 2), toQ = this.mRz(phi);
    // meridian ring, with its degree scale
    M.merid = this.ringSolid(188, 214, 7, 1.4, 256);
    // hour ring, in the plane square to the polar axis
    M.hours = this.bake(this.ringSolid(152, 182, 5, 1.1, 256), this.ringFrame());
    // bridge along the polar axis: two rails around a slot, and ends that pivot in the meridian ring
    const R = this.TEXR, K = this.BRK, uvB = (x, y, back) => [0.5 + ((back ? -x : x) * K) / (2 * R), 0.5 - y / (2 * R)];
    M.bridge = this.merge([
      this.prism([[-128, 3.2], [128, 3.2], [128, 12], [-128, 12]], -2, 2, uvB),
      this.prism([[-128, -12], [128, -12], [128, -3.2], [-128, -3.2]], -2, 2, uvB),
      this.prism([[128, -12], [174, -12], [186, -6], [186, 6], [174, 12], [128, 12]], -2, 2, uvB),
      this.prism([[-128, -12], [-128, 12], [-174, 12], [-186, 6], [-186, -6], [-174, -12]], -2, 2, uvB)
    ]);
    // the slider with the pinhole, clamped on both faces of the bridge
    const h = this.PIN;
    M.slider = this.merge([this.box(h - 12, h + 12, -15, 15, 2, 3.6), this.box(h - 12, h + 12, -15, 15, -3.6, -2), this.bake(this.ellip(3, 3, 1.4, 14, 8), this.mT(h + 7.5, 9, 3.6)), this.bake(this.ellip(3, 3, 1.4, 14, 8), this.mT(h + 7.5, -9, 3.6))]);
    // fittings: pivots for the bridge, hinges for the hour ring, screws, and the hanging ring
    const screw = (rot) => this.bake(this.ellip(4.6, 2.6, 4.6, 16, 10), this.mMul(rot, this.mT(0, 214, 0)));
    const parts = [];
    [1, -1].forEach((sg) => {
      parts.push(this.bake(this.cyl(5.2, sg > 0 ? 172 : -191, sg > 0 ? 191 : -172, 18), toP));
      parts.push(this.bake(this.cyl(3.3, sg > 0 ? 176 : -193, sg > 0 ? 193 : -176, 14), toQ));
      parts.push(this.bake(this.box(-4.6, 4.6, sg > 0 ? 180 : -190, sg > 0 ? 190 : -180, -4.2, 4.2), toQ));
    });
    [toP, toQ, this.mMul(this.mRz(Math.PI), toP), this.mMul(this.mRz(Math.PI), toQ)].forEach((m) => parts.push(screw(m)));
    parts.push(this.box(-9, 9, 207, 223, -6.5, 6.5));
    parts.push(this.plainUV(this.bake(this.torus(16, 3.1, 48, 12), this.mT(0, 236.5, 0))));
    M.fit = this.merge(parts);
    // light: a tube for beams, a disc for glows
    M.tube = this.tube(14);
    M.glow = this.disc(1, 40, 0);
    this.M = M;
  }
  // the sun's place now: its hour angle, where its light lands on the hour ring, and how the bridge turns to face it
  sunAt(ms) {
    const t = this.ptClock(ms), hrs = t.h + t.mi / 60 + (t.s + t.ms / 1000) / 3600, H = ((hrs - 12) * Math.PI) / 12, A = this.AX;
    const c = Math.cos(H), s = Math.sin(H), P = A.P;
    const sq = [c * A.Q[0] - s * A.E[0], c * A.Q[1] - s * A.E[1], c * A.Q[2] - s * A.E[2]];
    const r = this.SPOT, face = 2.5, h = this.PIN;
    const spot = [-r * sq[0] + face * P[0], -r * sq[1] + face * P[1], -r * sq[2] + face * P[2]];
    const pin = [h * P[0], h * P[1], h * P[2]], yb = this.cross(sq, P);
    const B = [P[0], P[1], P[2], 0, yb[0], yb[1], yb[2], 0, sq[0], sq[1], sq[2], 0, 0, 0, 0, 1];
    return { hrs, H, sq, spot, pin, B, day: hrs >= 6 && hrs < 18 };
  }
  segMat(A, B, r) {
    const d = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], l = Math.hypot(d[0], d[1], d[2]) || 1, u = [d[0] / l, d[1] / l, d[2] / l];
    let e1 = this.cross(u, Math.abs(u[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0]);
    const l1 = Math.hypot(e1[0], e1[1], e1[2]) || 1;
    e1 = [e1[0] / l1, e1[1] / l1, e1[2] / l1];
    const e2 = this.cross(u, e1);
    return [d[0], d[1], d[2], 0, e1[0] * r, e1[1] * r, e1[2] * r, 0, e2[0] * r, e2[1] * r, e2[2] * r, 0, A[0], A[1], A[2], 1];
  }
  // three tilted orbits for the stardust: a circle facing us, tipped about x, then turned about z
  ORBITS = [
    { r: 246, ax: 1.18, az: 0.42, w: 0.2, n: 2, c: [0.5, 0.82, 1] },
    { r: 272, ax: -1.05, az: -0.5, w: -0.14, n: 1, c: [0.85, 0.55, 1] },
    { r: 228, ax: 1.32, az: -1.35, w: 0.26, n: 1, c: [1, 0.85, 0.55] }
  ];
  orbitPt(o, th, s) {
    const x = Math.cos(th) * o.r, y0 = Math.sin(th) * o.r, y = y0 * Math.cos(o.ax), z = y0 * Math.sin(o.ax), cz = Math.cos(o.az), sz = Math.sin(o.az);
    return [(x * cz - y * sz) * s, (x * sz + y * cz) * s, z * s];
  }
  billboard(Rm, p, r) { const v = this.mAp(Rm, p[0], p[1], p[2]); return [r, 0, 0, 0, 0, r, 0, 0, 0, 0, r, 0, v[0], v[1], v[2], 1]; }

  // ---------- drawing the sundial with WebGL ----------
  VS = 'attribute vec3 aPos;\nattribute vec3 aNor;\nattribute vec2 aUV;\nuniform mat4 uModel;\nuniform vec4 uProj;\nuniform mediump float uD;\nvarying vec3 vN;\nvarying vec3 vP;\nvarying vec2 vUV;\nvoid main() {\n  vec4 wp = uModel * vec4(aPos, 1.0);\n  vP = wp.xyz;\n  vN = mat3(uModel[0].xyz, uModel[1].xyz, uModel[2].xyz) * aNor;\n  vUV = aUV;\n  float w = (uD - wp.z) / uD;\n  gl_Position = vec4(uProj.x * w + uProj.z * wp.x, uProj.y * w + uProj.w * wp.y, -wp.z / 900.0 * w, w);\n}\n';
  FS = "#ifdef GL_FRAGMENT_PRECISION_HIGH\nprecision highp float;\n#else\nprecision mediump float;\n#endif\nvarying vec3 vN;\nvarying vec3 vP;\nvarying vec2 vUV;\nuniform vec3 uColor;\nuniform float uMetal;\nuniform float uGloss;\nuniform float uAlpha;\nuniform float uMode;\nuniform float uTime;\nuniform sampler2D uTex;\nuniform mediump float uD;\nuniform float uSoul;\nuniform float uCos;\nvoid main() {\n  vec3 N = normalize(vN);\n  if (!gl_FrontFacing) N = -N;\n  vec3 V = normalize(vec3(0.0, 0.0, uD) - vP);\n  if (uMode > 7.5) {\n    float a;\n    if (uMode < 8.5) {\n      float d = length(vUV - vec2(0.5)) * 2.0;\n      a = pow(max(0.0, 1.0 - d), 2.2);\n    } else {\n      a = pow(abs(dot(N, V)), 1.5) * (0.8 + 0.2 * sin(vUV.y * 70.0 - uTime * 6.0));\n      a *= mix(1.0, pow(clamp(vUV.y, 0.0, 1.0), 1.4), uGloss);\n    }\n    gl_FragColor = vec4(uColor * (a * uAlpha), 1.0);\n    return;\n  }\n  vec3 L1 = normalize(vec3(-0.35, 0.45, 0.82));\n  vec3 L2 = normalize(vec3(0.75, -0.25, -0.45));\n  vec3 base = uColor;\n  float spk = 1.0;\n  if (uMode > 6.5) {\n    vec3 tx = texture2D(uTex, vUV).rgb;\n    base = uColor * tx;\n    spk = tx.g;\n  }\n  float d1 = max(dot(N, L1), 0.0);\n  float d2 = max(dot(N, L2), 0.0);\n  vec3 H1 = normalize(L1 + V);\n  float sp = pow(max(dot(N, H1), 0.0), mix(12.0, 110.0, uGloss)) * spk;\n  vec3 R = reflect(-V, N);\n  float ndv = max(dot(N, V), 0.0);\n  float fres = pow(1.0 - ndv, 3.0);\n  vec3 col;\n  if (uCos > 0.5) {\n    float th = 1.0 - ndv;\n    float eng = step(6.5, uMode);\n    float sh = clamp(th * 1.25 + R.y * 0.12, 0.0, 1.0);\n    vec3 irid = mix(mix(vec3(0.62, 0.34, 1.0), vec3(0.3, 0.86, 1.0), smoothstep(0.0, 0.55, sh)), vec3(1.0, 0.38, 0.82), smoothstep(0.45, 1.0, sh));\n    float up = smoothstep(-0.6, 0.95, R.y);\n    vec3 env = mix(vec3(0.06, 0.05, 0.16), vec3(0.34, 0.28, 0.7), up);\n    env += vec3(0.95, 0.35, 0.85) * pow(max(dot(R, vec3(0.62, 0.36, 0.7)), 0.0), 4.0) * 0.7;\n    env += vec3(0.2, 0.8, 1.0) * pow(max(dot(R, vec3(-0.72, -0.12, 0.68)), 0.0), 4.0) * 0.6;\n    env += vec3(1.0, 0.95, 0.85) * pow(max(dot(R, normalize(vec3(-0.35, 0.75, 0.55))), 0.0), 40.0) * 1.4;\n    env = mix(vec3(dot(env, vec3(0.2126, 0.7152, 0.0722))), env, mix(0.25, 1.0, eng));\n    vec3 spc = mix(mix(irid, vec3(1.0, 0.92, 0.75), 0.7), irid, eng);\n    vec3 met = base * (0.1 + 0.3 * d1) + env * mix(base, irid, mix(0.12, 0.55, eng)) * 1.1 + spc * sp * 0.9;\n    col = mix(base * (0.35 + 0.6 * d1), met, uMetal);\n    float ink = 1.0 - spk;\n    float cut = smoothstep(0.35, 0.8, ink) * eng;\n    col = col * (1.0 - 0.7 * cut) + base * 0.06 * (1.0 - eng) + irid * pow(th, 2.5) * 0.55 * spk;\n    col += vec3(1.0, 0.76, 0.38) * cut * 0.85 + vec3(0.5, 0.6, 1.0) * ink * 0.18 * eng;\n    vec2 g = vUV * 120.0;\n    float h = fract(sin(dot(floor(g), vec2(12.9898, 78.233))) * 43758.5453);\n    vec2 o = vec2(fract(h * 37.0), fract(h * 91.0)) - 0.5;\n    float star = (1.0 - smoothstep(0.0, 0.22, length(fract(g) - 0.5 - o * 0.6))) * step(0.96, h);\n    col += vec3(0.85, 0.9, 1.0) * star * (0.55 + 0.45 * sin(uTime * (1.5 + h * 3.0) + h * 40.0)) * spk * eng * 1.4;\n  } else {\n    float sky = smoothstep(-0.4, 0.9, R.y);\n    vec3 env = mix(vec3(0.05, 0.07, 0.18), vec3(0.66, 0.68, 0.82), sky);\n    env += vec3(1.0, 0.95, 0.84) * pow(max(dot(R, normalize(vec3(-0.35, 0.75, 0.55))), 0.0), 24.0) * 1.3;\n    vec3 dif = base * (0.45 + 0.75 * d1) + base * d2 * vec3(0.22, 0.28, 0.45);\n    vec3 met = base * (0.14 + 0.44 * d1) + env * base * 0.85 + vec3(1.0, 0.97, 0.9) * sp * 0.9;\n    col = mix(dif + vec3(1.0) * sp * 0.12 * uGloss, met, uMetal);\n    col += vec3(0.3, 0.4, 0.75) * fres * 0.22 * spk;\n  }\n  col += uSoul * (vec3(1.0, 0.84, 0.48) * (1.0 - spk) * 1.7 + base * 0.32 + vec3(0.55, 0.75, 1.0) * fres * 0.9);\n  gl_FragColor = vec4(col * uAlpha, uAlpha);\n}\n";
  compile(gl, type, src) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { try { console.warn('sundial shader: ' + gl.getShaderInfoLog(s)); } catch (e) {} return null; }
    return s;
  }
  initGL(el) {
    this.gl = null; this.G3 = null; this.bufPool = {};
    let gl = null;
    const opts = { alpha: true, antialias: true, premultipliedAlpha: true, stencil: false, depth: true };
    try { gl = el.getContext('webgl', opts) || el.getContext('experimental-webgl', opts); } catch (e) { gl = null; }
    if (!gl) return false;
    const vs = this.compile(gl, gl.VERTEX_SHADER, this.VS), fs = this.compile(gl, gl.FRAGMENT_SHADER, this.FS);
    if (!vs || !fs) return false;
    const pr = gl.createProgram();
    gl.attachShader(pr, vs); gl.attachShader(pr, fs);
    gl.bindAttribLocation(pr, 0, 'aPos'); gl.bindAttribLocation(pr, 1, 'aNor'); gl.bindAttribLocation(pr, 2, 'aUV');
    gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) { try { console.warn('sundial program: ' + gl.getProgramInfoLog(pr)); } catch (e) {} return false; }
    gl.useProgram(pr);
    const U = {};
    ['uModel', 'uProj', 'uD', 'uColor', 'uMetal', 'uGloss', 'uAlpha', 'uMode', 'uTime', 'uTex', 'uSoul', 'uCos'].forEach((n) => { U[n] = gl.getUniformLocation(pr, n); });
    gl.enableVertexAttribArray(0); gl.enableVertexAttribArray(1); gl.enableVertexAttribArray(2);
    if (!this.M) this.buildSundial();
    let mt = 0;
    try { mt = gl.getParameter(gl.MAX_TEXTURE_SIZE) || 0; } catch (e) { mt = 0; }
    this.G3 = {
      gl, pr, U, tex: gl.createTexture(), texSize: mt >= 4096 ? 2048 : 1024,
      aniso: gl.getExtension('EXT_texture_filter_anisotropic') || gl.getExtension('WEBKIT_EXT_texture_filter_anisotropic') || gl.getExtension('MOZ_EXT_texture_filter_anisotropic')
    };
    this.gl = gl;
    Object.keys(this.M).forEach((k) => this.upload(this.M[k], 'static:' + k, false));
    this.dialAt = 0;
    return true;
  }
  upload(m, key, dynamic) {
    const gl = this.gl;
    if (!gl || !m) return;
    let b = this.bufPool[key];
    if (!b) b = this.bufPool[key] = { p: gl.createBuffer(), n: gl.createBuffer(), t: gl.createBuffer(), i: gl.createBuffer() };
    const mode = dynamic ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW;
    gl.bindBuffer(gl.ARRAY_BUFFER, b.p); gl.bufferData(gl.ARRAY_BUFFER, m.p, mode);
    gl.bindBuffer(gl.ARRAY_BUFFER, b.n); gl.bufferData(gl.ARRAY_BUFFER, m.n, mode);
    gl.bindBuffer(gl.ARRAY_BUFFER, b.t); gl.bufferData(gl.ARRAY_BUFFER, m.t, mode);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, b.i); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m.i, mode);
    b.count = m.i.length;
    m.key = key;
  }
  // the engraving for both rings and the bridge, on one texture: white is bare brass, dark is cut
  paintEngraving(c, S) {
    const k = S / (2 * this.TEXR), TAU = Math.PI * 2, rnd = this.seeded(1738), ink = '#2A2119';
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = '#FFFFFF'; c.fillRect(0, 0, S, S);
    c.setTransform(k, 0, 0, k, S / 2, S / 2);
    for (let i = 0; i < 80; i++) {
      const a = rnd() * TAU, r = 150 + rnd() * 66, x = Math.cos(a) * r, y = Math.sin(a) * r, s = 4 + rnd() * 16;
      const g = c.createRadialGradient(x, y, 0, x, y, s);
      g.addColorStop(0, 'rgba(84,62,34,' + (0.08 + rnd() * 0.14).toFixed(3) + ')'); g.addColorStop(1, 'rgba(84,62,34,0)');
      c.fillStyle = g; c.beginPath(); c.arc(x, y, s, 0, TAU); c.fill();
    }
    c.strokeStyle = 'rgba(70,52,30,0.2)'; c.lineWidth = 0.25;
    for (let i = 0; i < 300; i++) {
      const a = rnd() * TAU, r = 152 + rnd() * 62, l = 2 + rnd() * 10, b = rnd() * TAU, x = Math.cos(a) * r, y = Math.sin(a) * r;
      c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(b) * l, y + Math.sin(b) * l); c.stroke();
    }
    const ring = (r, w) => { c.strokeStyle = ink; c.lineWidth = w; c.beginPath(); c.arc(0, 0, r, 0, TAU); c.stroke(); };
    const tick = (a, r0, r1, w) => { c.lineWidth = w; c.beginPath(); c.moveTo(Math.cos(a) * r0, Math.sin(a) * r0); c.lineTo(Math.cos(a) * r1, Math.sin(a) * r1); c.stroke(); };
    const font = (px, wt) => wt + ' ' + px + 'px "Playfair Display", "Times New Roman", Georgia, serif';
    const radial = (text, a, r) => { c.save(); c.rotate(a + Math.PI / 2); c.translate(0, -r); c.fillText(text, 0, 0); c.restore(); };
    c.textAlign = 'center'; c.textBaseline = 'middle';
    // meridian ring: degrees in four quarters, 0 at the top and bottom, 90 at the sides
    ring(190.5, 0.7); ring(203, 0.5); ring(212, 0.7);
    c.strokeStyle = ink;
    for (let d = 0; d < 360; d++) {
      const a = (d * Math.PI) / 180 - Math.PI / 2, ten = d % 10 === 0, five = d % 5 === 0;
      tick(a, ten ? 203 : five ? 205.5 : 207.5, 212, ten ? 0.75 : five ? 0.55 : 0.4);
    }
    c.fillStyle = ink; c.font = font(8.4, 700);
    for (let d = 0; d < 360; d += 10) {
      const q = d % 180;
      radial(String(q <= 90 ? q : 180 - q), (d * Math.PI) / 180 - Math.PI / 2, 196.8);
    }
    // hour ring: all 24 hours, with half hours and ten-minute marks; day hours get a solid rule, night hours dots
    ring(154, 0.7); ring(172.5, 0.45); ring(180.5, 0.7);
    c.strokeStyle = ink;
    for (let m = 0; m < 144; m++) {
      const a = this.hourCanvasAngle(m / 6), hr = m % 6 === 0, half = m % 3 === 0;
      tick(a, hr ? 172.5 : half ? 175 : 177, 180.5, hr ? 0.8 : half ? 0.6 : 0.4);
    }
    c.lineWidth = 0.6; c.beginPath(); c.arc(0, 0, 157, this.hourCanvasAngle(6), this.hourCanvasAngle(18)); c.stroke();
    c.fillStyle = ink;
    for (let m = 0; m < 48; m++) {
      const hh = m / 4;
      if (hh > 6 && hh < 18) continue;
      const a = this.hourCanvasAngle(hh);
      c.beginPath(); c.arc(Math.cos(a) * 157, Math.sin(a) * 157, 0.75, 0, TAU); c.fill();
    }
    c.font = font(12, 900);
    for (let hh = 1; hh <= 24; hh++) radial(this.ROMAN[hh % 12], this.hourCanvasAngle(hh), 164);
    // bridge: a scale along both rails (the strip is squeezed to fit inside the hour ring)
    c.save(); c.scale(this.BRK, 1);
    c.strokeStyle = ink; c.lineWidth = 0.5;
    [-11, 11].forEach((y) => { c.beginPath(); c.moveTo(-180, y); c.lineTo(180, y); c.stroke(); });
    for (let x = -126; x <= 126.1; x += 4.2) {
      const big = Math.abs(Math.round(x / 4.2)) % 5 === 0;
      [1, -1].forEach((sg) => { c.lineWidth = big ? 0.6 : 0.35; c.beginPath(); c.moveTo(x, sg * 4.2); c.lineTo(x, sg * (big ? 8 : 6.2)); c.stroke(); });
    }
    c.font = font(4.6, 700); c.fillStyle = ink;
    [-20, -10, 0, 10, 20].forEach((d) => { const x = 167 * Math.tan((d * Math.PI) / 180); c.fillText(String(Math.abs(d)), x, -9.6); c.fillText(String(Math.abs(d)), x, 9.6); });
    c.restore();
  }
  texFrom(tex, size, paint) {
    const G = this.G3;
    if (!G || typeof document === 'undefined') return null;
    const gl = G.gl, cvs = document.createElement('canvas');
    cvs.width = size; cvs.height = size;
    const c = cvs.getContext('2d');
    if (!c) return null;
    paint(c, size);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cvs);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (G.aniso) gl.texParameterf(gl.TEXTURE_2D, G.aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(G.aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT) || 1));
    return cvs;
  }
  makeEngraving() { const G = this.G3; if (G) this.texFrom(G.tex, G.texSize, (c, S) => this.paintEngraving(c, S)); }
  palette() {
    const silver = this.finish === 'silver';
    // cosmic: midnight-violet rings that shimmer as they turn, engravings lit gold from within, rose-gold fittings
    if (this.finish === 'cosmic') return {
      ring: [0.3, 0.32, 0.62], fit: [0.95, 0.74, 0.42], slider: [0.98, 0.84, 0.56],
      sun: { core: [1, 0.9, 0.62], halo: [1, 0.68, 0.28] },
      moon: { core: [0.84, 0.91, 1], halo: [0.45, 0.62, 1] }
    };
    return {
      ring: silver ? [0.84, 0.86, 0.9] : [0.9, 0.7, 0.36],
      fit: silver ? [0.7, 0.72, 0.78] : [0.78, 0.58, 0.28],
      slider: silver ? [0.92, 0.93, 0.95] : [0.95, 0.8, 0.48],
      sun: { core: [1, 0.9, 0.62], halo: [1, 0.68, 0.28] },
      moon: { core: [0.84, 0.91, 1], halo: [0.45, 0.62, 1] }
    };
  }
  drawMesh(m, model, mat) {
    const gl = this.gl, U = this.G3.U, b = m && this.bufPool[m.key];
    if (!b || !b.count) return;
    gl.uniformMatrix4fv(U.uModel, false, model);
    gl.uniform3f(U.uColor, mat.c[0], mat.c[1], mat.c[2]);
    gl.uniform1f(U.uMetal, mat.m || 0);
    gl.uniform1f(U.uGloss, mat.g || 0);
    gl.uniform1f(U.uAlpha, mat.a == null ? 1 : mat.a);
    gl.uniform1f(U.uMode, mat.mode || 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, b.p); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, b.n); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, b.t); gl.vertexAttribPointer(2, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, b.i);
    gl.drawElements(gl.TRIANGLES, b.count, gl.UNSIGNED_SHORT, 0);
  }
  renderGL(now) {
    const G = this.G3, gl = this.gl;
    if (!G || !gl || !this.glcv) return;
    if (gl.isContextLost && gl.isContextLost()) return;
    const W = this.W, H = this.H, bw = Math.max(1, Math.round(W * this.dpr)), bh = Math.max(1, Math.round(H * this.dpr));
    if (this.glcv.width !== bw || this.glcv.height !== bh) { this.glcv.width = bw; this.glcv.height = bh; }
    gl.viewport(0, 0, bw, bh);
    gl.clearColor(0, 0, 0, 0); gl.clearDepth(1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const S0 = this.w2s(0, 0), z = this.cam.z * this.CS, rr = this.R.fig * z * 1.6;
    if (S0[0] < -rr || S0[0] > W + rr || S0[1] < -rr || S0[1] > H + rr) return;
    if (this.figScale < 0.002) return;
    if (!this.dialAt) { this.makeEngraving(); this.dialAt = now; }
    const U = G.U, M = this.M, P = this.palette();
    gl.useProgram(G.pr);
    gl.uniform4f(U.uProj, (S0[0] * 2) / W - 1, 1 - (S0[1] * 2) / H, (z * 2) / W, (z * 2) / H);
    gl.uniform1f(U.uD, this.D);
    gl.uniform1f(U.uTime, this.reduce ? 0 : (now % 600000) / 1000);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, G.tex); gl.uniform1i(U.uTex, 0);
    const R0 = this.qMat(this.figQ(now)), Rm = this.figScale === 1 ? R0 : this.mMul(R0, this.mS(this.figScale)), sun = this.sunAt(), AP = this.AX.P;
    const BM = this.mMul(Rm, this.mMul(this.mAxis(AP, this.spinB + this.gimB), sun.B)), soul = this.soul;
    const HM = this.gimH || this.spinH ? this.mMul(Rm, this.mMul(this.mAxis(this.AX.Q, this.gimH), this.mAxis(AP, this.spinH))) : Rm;
    this.figMat = R0; this.sunNow = sun;
    gl.uniform1f(U.uSoul, soul);
    gl.uniform1f(U.uCos, this.finish === 'cosmic' ? 1 : 0);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true);
    gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE);
    const eng = { c: P.ring, m: 0.78, g: 0.62, mode: 7 };
    this.drawMesh(M.merid, Rm, eng);
    this.drawMesh(M.hours, HM, eng);
    this.drawMesh(M.bridge, BM, eng);
    this.drawMesh(M.slider, BM, { c: P.slider, m: 0.84, g: 0.8 });
    this.drawMesh(M.fit, Rm, { c: P.fit, m: 0.8, g: 0.7 });
    // the light: in through the pinhole, out to the hour ring, where it lands on the time
    gl.uniform1f(U.uSoul, 0);
    const L = sun.day ? P.sun : P.moon, p = sun.pin, q = sun.spot, lit = (1 - soul) * this.beamK();
    const d = [p[0] - q[0], p[1] - q[1], p[2] - q[2]], dl = Math.hypot(d[0], d[1], d[2]) || 1, far = [p[0] + (d[0] / dl) * 230, p[1] + (d[1] / dl) * 230, p[2] + (d[2] / dl) * 230];
    gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ZERO, gl.ONE); gl.depthMask(false);
    if (lit > 0.01 && !this.spinH) {
      this.drawMesh(M.tube, this.mMul(Rm, this.segMat(far, p, 3.6)), { c: L.halo, a: 0.3 * lit, g: 1, mode: 10 });
      this.drawMesh(M.tube, this.mMul(Rm, this.segMat(far, p, 0.9)), { c: L.core, a: 0.95 * lit, g: 1, mode: 10 });
      this.drawMesh(M.tube, this.mMul(Rm, this.segMat(p, q, 3.6)), { c: L.halo, a: 0.32 * lit, g: 0, mode: 10 });
      this.drawMesh(M.tube, this.mMul(Rm, this.segMat(p, q, 0.9)), { c: L.core, a: lit, g: 0, mode: 10 });
      const on = this.mT(q[0] + AP[0] * 0.9, q[1] + AP[1] * 0.9, q[2] + AP[2] * 0.9), F = this.ringFrame();
      this.drawMesh(M.glow, this.mMul(Rm, this.mMul(on, this.mMul(F, this.mS(14)))), { c: L.halo, a: 0.55 * lit, mode: 8 });
      this.drawMesh(M.glow, this.mMul(Rm, this.mMul(on, this.mMul(F, this.mS(6)))), { c: L.core, a: 1.2 * lit, mode: 8 });
    }
    // the soul: spokes of light that turn with the sundial, and a heart of light that beats
    if (soul > 0.01) {
      const dirs = this.soulDirs();
      dirs.forEach((d) => {
        const len = 300 * soul * d[3], tip = [d[0] * len, d[1] * len, d[2] * len];
        this.drawMesh(M.tube, this.mMul(Rm, this.segMat(tip, [0, 0, 0], 3.2)), { c: [0.55, 0.74, 1], a: 0.42 * soul, g: 1, mode: 10 });
        this.drawMesh(M.tube, this.mMul(Rm, this.segMat(tip, [0, 0, 0], 0.8)), { c: [1, 0.93, 0.74], a: 0.85 * soul, g: 1, mode: 10 });
      });
    }
    // stardust on tilted orbits around the sundial, passing behind its rings and in front of them
    if (this.finish === 'cosmic' && this.figScale > 0.02) {
      const I = this.mS(1), t = this.reduce ? 0 : now / 1000, fs = this.figScale, fade = 1 - soul * 0.6;
      this.ORBITS.forEach((o, oi) => {
        const dir = o.w < 0 ? -1 : 1;
        for (let j = 0; j < o.n; j++) {
          const th0 = t * o.w + j * Math.PI + oi * 2.1 + this.spinYaw * 0.35 * dir;
          for (let k = 3; k >= 0; k--) {
            const p = this.orbitPt(o, th0 - k * 0.06 * dir, fs), f = 1 - k / 4;
            this.drawMesh(M.glow, this.billboard(I, p, (k ? 5 : 11) * f * fs + 1), { c: o.c, a: (k ? 0.35 : 0.5) * f * fade, mode: 8 });
          }
          this.drawMesh(M.glow, this.billboard(I, this.orbitPt(o, th0, fs), 3.4 * fs + 0.5), { c: [1, 1, 1], a: 0.95 * fade, mode: 8 });
        }
      });
    }
    gl.disable(gl.DEPTH_TEST);
    if (lit > 0.01 && !this.spinH) {
      this.drawMesh(M.glow, this.billboard(Rm, q, 24), { c: L.halo, a: 0.32 * lit, mode: 8 });
      this.drawMesh(M.glow, this.billboard(Rm, p, 9), { c: L.core, a: 0.9 * lit, mode: 8 });
    }
    if (soul > 0.01) {
      const t = now / 1000, beat = Math.pow(Math.max(0, Math.sin(t * 7.2)), 6) + 0.6 * Math.pow(Math.max(0, Math.sin(t * 7.2 - 0.9)), 6);
      this.drawMesh(M.glow, this.billboard(R0, [0, 0, 0], (150 + 40 * beat) * soul * this.figScale), { c: [0.5, 0.68, 1], a: 0.5 * soul, mode: 8 });
      this.drawMesh(M.glow, this.billboard(R0, [0, 0, 0], (54 + 22 * beat) * soul * this.figScale), { c: [1, 0.9, 0.66], a: 1.1 * soul, mode: 8 });
      this.drawMesh(M.glow, this.billboard(R0, [0, 0, 0], (18 + 6 * beat) * soul * this.figScale), { c: [1, 1, 0.95], a: 1.4 * soul, mode: 8 });
    }
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
  }

  // ---------- the bronze sunburst clock, behind the brass and silver finishes (2D, painted once per zoom level) ----------
  bronze(t, a) {
    const S = [[0, 46, 31, 16], [0.35, 112, 80, 42], [0.65, 188, 146, 86], [0.85, 228, 192, 130], [1, 252, 234, 194]];
    t = this.clamp(t, 0, 1);
    let i = 1;
    while (i < S.length - 1 && t > S[i][0]) i++;
    const A = S[i - 1], B = S[i], f = (t - A[0]) / (B[0] - A[0] || 1);
    return 'rgba(' + Math.round(A[1] + (B[1] - A[1]) * f) + ',' + Math.round(A[2] + (B[2] - A[2]) * f) + ',' + Math.round(A[3] + (B[3] - A[3]) * f) + ',' + this.clamp(a, 0, 1).toFixed(3) + ')';
  }
  polar(r, t) { return [Math.cos(t) * r, Math.sin(t) * r]; }
  star5(c, x, y, R, r) {
    c.beginPath();
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, d = i % 2 ? r : R; if (i) c.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d); else c.moveTo(x + Math.cos(a) * d, y + Math.sin(a) * d); }
    c.closePath();
  }
  rayStraight(c, a, r1, lx, ly) {
    const r0 = 280, w = 0.07, C = this.polar(r0, a), T = this.polar(r1, a);
    [[this.polar(r0, a - w), -1], [this.polar(r0, a + w), 1]].forEach((f) => {
      const nx = Math.cos(a + (f[1] * Math.PI) / 2), ny = Math.sin(a + (f[1] * Math.PI) / 2), lit = 0.5 + 0.5 * (nx * lx + ny * ly);
      const g = c.createLinearGradient(C[0], C[1], T[0], T[1]);
      g.addColorStop(0, this.bronze(0.32 + 0.62 * lit, 0.98)); g.addColorStop(0.72, this.bronze(0.22 + 0.5 * lit, 0.78)); g.addColorStop(1, this.bronze(0.18 + 0.3 * lit, 0));
      c.fillStyle = g;
      c.beginPath(); c.moveTo(C[0], C[1]); c.lineTo(f[0][0], f[0][1]); c.lineTo(T[0], T[1]); c.closePath(); c.fill();
    });
  }
  rayWavy(c, a, r1, seed, lx, ly) {
    const r0 = 284, N = 30, ph = seed * 1.7, left = [], right = [];
    for (let i = 0; i <= N; i++) {
      const t = i / N, r = r0 + (r1 - r0) * t, off = Math.sin(t * Math.PI * 2.3 + ph) * 9 * (0.25 + 0.75 * t), hw = 10.5 * Math.pow(1 - t, 0.8) + 0.4;
      left.push(this.polar(r, a + (off - hw) / r)); right.push(this.polar(r, a + (off + hw) / r));
    }
    const A0 = this.polar(r0, a), A1 = this.polar(r1, a), g = c.createLinearGradient(A0[0], A0[1], A1[0], A1[1]);
    g.addColorStop(0, this.bronze(0.62, 0.95)); g.addColorStop(0.75, this.bronze(0.42, 0.7)); g.addColorStop(1, this.bronze(0.3, 0));
    c.fillStyle = g;
    c.beginPath(); left.forEach((q, i) => (i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]))); for (let i = right.length - 1; i >= 0; i--) c.lineTo(right[i][0], right[i][1]); c.closePath(); c.fill();
    const litLeft = Math.cos(a - Math.PI / 2) * lx + Math.sin(a - Math.PI / 2) * ly > 0;
    [[litLeft ? left : right, 'rgba(255,236,190,0.42)'], [litLeft ? right : left, 'rgba(40,26,12,0.4)']].forEach((e) => {
      c.strokeStyle = e[1]; c.lineWidth = 1.1;
      c.beginPath(); e[0].forEach((q, i) => (i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]))); c.stroke();
    });
  }
  meander(c, r0, r1, n) {
    const TAU = Math.PI * 2, key = [[0, 0], [0, 0.92], [0.78, 0.92], [0.78, 0.26], [0.34, 0.26], [0.34, 0.6], [0.56, 0.6]];
    const at = (cell, u, w) => this.polar(r0 + (r1 - r0) * w, ((cell + u) / n) * TAU);
    const pass = (col, lw) => {
      c.strokeStyle = col; c.lineWidth = lw; c.lineJoin = 'miter'; c.lineCap = 'square';
      c.beginPath(); c.arc(0, 0, r0, 0, TAU); c.stroke();
      c.beginPath(); c.arc(0, 0, r1 + 1.6, 0, TAU); c.stroke();
      c.beginPath();
      for (let i = 0; i < n; i++) key.forEach((p, j) => { const q = at(i, p[0], p[1]); if (j) c.lineTo(q[0], q[1]); else c.moveTo(q[0], q[1]); });
      c.stroke();
    };
    c.save(); c.translate(0.8, 0.9); pass('rgba(30,18,6,0.75)', 2.6); c.restore();
    pass('#F3DCA2', 1.9);
  }
  paintBack(c, k, n) {
    const RB = this.RB, TAU = Math.PI * 2, rnd = this.seeded(4242), lx = -0.61, ly = -0.79;
    const annulus = (r0, r1) => { c.beginPath(); c.arc(0, 0, r1, 0, TAU); c.arc(0, 0, r0, 0, TAU, true); };
    const font = (px) => '900 ' + px + 'px "Playfair Display", "Times New Roman", Georgia, serif';
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, n, n);
    c.setTransform(k, 0, 0, k, RB * k, RB * k);
    // rays: straight and wavy in turn, the longest on the quarters
    for (let i = 0; i < 32; i++) {
      const a = (i / 32) * TAU - Math.PI / 2;
      if (i % 2 === 0) this.rayStraight(c, a, i % 4 === 0 ? 436 : 398, lx, ly);
      else this.rayWavy(c, a, i % 4 === 1 ? 386 : 366, i, lx, ly);
    }
    // bronze bezel with a Greek key
    let g = c.createRadialGradient(0, 0, 262, 0, 0, 294);
    g.addColorStop(0, '#3A2712'); g.addColorStop(0.15, '#B8935A'); g.addColorStop(0.45, '#E8CB8E'); g.addColorStop(0.8, '#9C7442'); g.addColorStop(1, '#3B2813');
    c.fillStyle = g; annulus(262, 294); c.fill();
    g = c.createLinearGradient(-176, -235, 176, 235);
    g.addColorStop(0, 'rgba(255,240,205,0.28)'); g.addColorStop(0.5, 'rgba(255,240,205,0)'); g.addColorStop(1, 'rgba(20,10,0,0.35)');
    c.fillStyle = g; annulus(262, 294); c.fill();
    this.meander(c, 268, 288, 48);
    // blue enamel chapter ring: gold numerals, stars between them, a minute track
    g = c.createRadialGradient(0, 0, 216, 0, 0, 262);
    g.addColorStop(0, '#10276E'); g.addColorStop(0.45, '#2A55BE'); g.addColorStop(1, '#173687');
    c.fillStyle = g; annulus(216, 262); c.fill();
    g = c.createLinearGradient(-200, -240, 200, 240);
    g.addColorStop(0, 'rgba(255,255,255,0.12)'); g.addColorStop(0.55, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(0,0,20,0.18)');
    c.fillStyle = g; annulus(216, 262); c.fill();
    for (let i = 0; i < 260; i++) { const t = rnd() * TAU, r = 217 + rnd() * 44; c.fillStyle = 'rgba(255,236,190,' + (0.08 + rnd() * 0.22).toFixed(3) + ')'; c.fillRect(Math.cos(t) * r, Math.sin(t) * r, 0.7, 0.7); }
    const gold = (r, w) => { c.lineWidth = w; c.strokeStyle = 'rgba(8,14,40,0.7)'; c.beginPath(); c.arc(0.6, 0.7, r, 0, TAU); c.stroke(); c.strokeStyle = '#E9C982'; c.beginPath(); c.arc(0, 0, r, 0, TAU); c.stroke(); };
    gold(217.6, 2); gold(226.5, 0.8); gold(261, 2.2);
    c.strokeStyle = '#E9C982';
    for (let i = 0; i < 60; i++) { const a = (i / 60) * TAU, five = i % 5 === 0, p0 = this.polar(five ? 251.5 : 254.5, a), p1 = this.polar(259.5, a); c.lineWidth = five ? 1.6 : 0.8; c.beginPath(); c.moveTo(p0[0], p0[1]); c.lineTo(p1[0], p1[1]); c.stroke(); }
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = font(24);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU - Math.PI / 2;
      c.save(); c.rotate(a + Math.PI / 2); c.translate(0, -239.5);
      c.fillStyle = 'rgba(6,12,36,0.85)'; c.fillText(this.ROMAN[i], 0.9, 1.1);
      c.fillStyle = '#F4D58C'; c.fillText(this.ROMAN[i], 0, 0);
      c.restore();
      const s = this.polar(239.5, a + Math.PI / 12);
      c.fillStyle = '#EFCB7A'; this.star5(c, s[0], s[1], 5, 2.1); c.fill();
    }
    // starry blue centre with a small sun
    g = c.createRadialGradient(-40, -50, 10, 0, 0, 216);
    g.addColorStop(0, '#24479F'); g.addColorStop(0.55, '#132F7A'); g.addColorStop(1, '#0A1A4B');
    c.fillStyle = g; c.beginPath(); c.arc(0, 0, 216, 0, TAU); c.fill();
    for (let i = 0; i < 700; i++) { const t = rnd() * TAU, r = Math.sqrt(rnd()) * 212, s = 0.35 + rnd() * 0.8; c.fillStyle = 'rgba(243,213,142,' + (0.2 + rnd() * 0.55).toFixed(3) + ')'; c.fillRect(Math.cos(t) * r, Math.sin(t) * r, s, s); }
    for (let i = 0; i < 16; i++) { const t = rnd() * TAU, r = 70 + rnd() * 130, q = this.polar(r, t); c.fillStyle = 'rgba(244,213,140,' + (0.55 + rnd() * 0.4).toFixed(3) + ')'; this.star5(c, q[0], q[1], 2.6 + rnd() * 4.2, 1.1 + rnd() * 1.1); c.fill(); }
    gold(212.5, 1.5); gold(208.5, 0.6);
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * TAU, r = i % 2 ? 34 : 44, b0 = this.polar(18, a - 0.13), b1 = this.polar(18, a + 0.13), tp = this.polar(r, a);
      c.fillStyle = i % 2 ? '#C99A48' : '#EBC77C'; c.beginPath(); c.moveTo(b0[0], b0[1]); c.lineTo(tp[0], tp[1]); c.lineTo(b1[0], b1[1]); c.closePath(); c.fill();
    }
    g = c.createRadialGradient(-6, -7, 2, 0, 0, 20);
    g.addColorStop(0, '#FFF0C2'); g.addColorStop(0.6, '#E2B868'); g.addColorStop(1, '#94692E');
    c.fillStyle = g; c.beginPath(); c.arc(0, 0, 20, 0, TAU); c.fill();
  }
  // ---------- the cosmic clock (the default): a nebula chapter ring, rays of light, a galaxy that turns slowly ----------
  GR = 210;
  NEB = ['226,92,206', '150,104,255', '64,200,236', '86,120,255', '255,150,120'];
  // stardust, spread evenly over a ring's area
  dust(c, rnd, r0, r1, n, cols) {
    for (let i = 0; i < n; i++) {
      const t = rnd() * Math.PI * 2, r = Math.sqrt(r0 * r0 + rnd() * (r1 * r1 - r0 * r0)), s = 0.45 + rnd() * 0.75;
      c.fillStyle = 'rgba(' + cols[Math.floor(rnd() * cols.length)] + ',' + (0.18 + rnd() * 0.6).toFixed(3) + ')';
      c.fillRect(Math.cos(t) * r - s / 2, Math.sin(t) * r - s / 2, s, s);
    }
  }
  // a line drawn in light: a wide faint glow, a softer one, then the bright line
  glowRing(c, r, w, rgb, core) {
    [[w * 5, 0.08], [w * 2.4, 0.22], [w, 1]].forEach((p, i) => {
      c.lineWidth = p[0]; c.strokeStyle = i === 2 ? core : 'rgba(' + rgb + ',' + p[1] + ')';
      c.beginPath(); c.arc(0, 0, r, 0, Math.PI * 2); c.stroke();
    });
  }
  blob(c, x, y, s, rgb, a) {
    const g = c.createRadialGradient(x, y, 0, x, y, s);
    g.addColorStop(0, 'rgba(' + rgb + ',' + this.clamp(a, 0, 1).toFixed(3) + ')'); g.addColorStop(1, 'rgba(' + rgb + ',0)');
    c.fillStyle = g; c.beginPath(); c.arc(x, y, s, 0, Math.PI * 2); c.fill();
  }
  beamRay(c, a, r1) {
    const r0 = 278, w = 0.07, C = this.polar(r0, a), T = this.polar(r1, a), L = this.polar(r0, a - w), Rr = this.polar(r0, a + w);
    let g = c.createLinearGradient(C[0], C[1], T[0], T[1]);
    g.addColorStop(0, 'rgba(255,244,224,0.9)'); g.addColorStop(0.3, 'rgba(196,208,255,0.5)'); g.addColorStop(0.7, 'rgba(120,140,255,0.2)'); g.addColorStop(1, 'rgba(90,140,255,0)');
    c.fillStyle = g; c.beginPath(); c.moveTo(L[0], L[1]); c.lineTo(T[0], T[1]); c.lineTo(Rr[0], Rr[1]); c.closePath(); c.fill();
    g = c.createLinearGradient(C[0], C[1], T[0], T[1]);
    g.addColorStop(0, 'rgba(255,255,255,0.85)'); g.addColorStop(0.6, 'rgba(220,200,255,0.3)'); g.addColorStop(1, 'rgba(200,200,255,0)');
    c.strokeStyle = g; c.lineWidth = 1.3; c.beginPath(); c.moveTo(C[0], C[1]); c.lineTo(T[0], T[1]); c.stroke();
  }
  plasmaRay(c, a, r1, seed) {
    const r0 = 284, N = 30, ph = seed * 1.7, left = [], right = [], mid = [];
    for (let i = 0; i <= N; i++) {
      const t = i / N, r = r0 + (r1 - r0) * t, off = Math.sin(t * Math.PI * 2.3 + ph) * 9 * (0.25 + 0.75 * t), hw = 10.5 * Math.pow(1 - t, 0.8) + 0.4;
      left.push(this.polar(r, a + (off - hw) / r)); right.push(this.polar(r, a + (off + hw) / r)); mid.push(this.polar(r, a + off / r));
    }
    const A0 = this.polar(r0, a), A1 = this.polar(r1, a);
    let g = c.createLinearGradient(A0[0], A0[1], A1[0], A1[1]);
    g.addColorStop(0, 'rgba(170,220,255,0.7)'); g.addColorStop(0.45, 'rgba(130,140,255,0.34)'); g.addColorStop(1, 'rgba(120,130,255,0)');
    c.fillStyle = g;
    c.beginPath(); left.forEach((q, i) => (i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]))); for (let i = right.length - 1; i >= 0; i--) c.lineTo(right[i][0], right[i][1]); c.closePath(); c.fill();
    g = c.createLinearGradient(A0[0], A0[1], A1[0], A1[1]);
    g.addColorStop(0, 'rgba(235,250,255,0.8)'); g.addColorStop(0.7, 'rgba(200,170,255,0.25)'); g.addColorStop(1, 'rgba(200,170,255,0)');
    c.strokeStyle = g; c.lineWidth = 1; c.beginPath(); mid.forEach((q, i) => (i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]))); c.stroke();
  }
  // the key pattern of the outer band, drawn in light
  lightKey(c, r0, r1, n) {
    const TAU = Math.PI * 2, key = [[0, 0], [0, 0.92], [0.78, 0.92], [0.78, 0.26], [0.34, 0.26], [0.34, 0.6], [0.56, 0.6]];
    const at = (cell, u, w) => this.polar(r0 + (r1 - r0) * w, ((cell + u) / n) * TAU);
    c.lineJoin = 'round'; c.lineCap = 'round';
    [[5, 'rgba(110,190,255,0.1)'], [2.6, 'rgba(150,215,255,0.28)'], [1.1, 'rgba(236,248,255,0.95)']].forEach((p) => {
      c.lineWidth = p[0]; c.strokeStyle = p[1];
      c.beginPath(); c.arc(0, 0, r0, 0, TAU); c.stroke();
      c.beginPath(); c.arc(0, 0, r1 + 1.6, 0, TAU); c.stroke();
      c.beginPath();
      for (let i = 0; i < n; i++) key.forEach((q, j) => { const p2 = at(i, q[0], q[1]); if (j) c.lineTo(p2[0], p2[1]); else c.moveTo(p2[0], p2[1]); });
      c.stroke();
    });
    c.lineJoin = 'miter'; c.lineCap = 'butt';
  }
  // ---------- sun flares behind the clock ----------
  // one soft ray: three nested wedges, wide and faint to narrow and bright
  softBeam(c, a, r0, r1, half, base, tip, al) {
    const C = this.polar(r0, a), T = this.polar(r1, a), g = c.createLinearGradient(C[0], C[1], T[0], T[1]);
    g.addColorStop(0, 'rgba(' + base + ',1)'); g.addColorStop(0.45, 'rgba(' + tip + ',0.62)'); g.addColorStop(1, 'rgba(' + tip + ',0)');
    c.fillStyle = g;
    [[2.8, 0.26], [1.15, 0.6], [0.38, 1]].forEach((w) => {
      const L = this.polar(r0, a - half * w[0]), R = this.polar(r0, a + half * w[0]);
      c.globalAlpha = al * w[1];
      c.beginPath(); c.moveTo(L[0], L[1]); c.lineTo(T[0], T[1]); c.lineTo(R[0], R[1]); c.closePath(); c.fill();
    });
    c.globalAlpha = 1;
  }
  hairs(c, rnd, n, r0, rMin, rMax, rgb, aMax) {
    c.lineCap = 'round';
    for (let i = 0; i < n; i++) {
      const a = rnd() * Math.PI * 2, r1 = rMin + Math.pow(rnd(), 1.6) * (rMax - rMin), P = this.polar(r0, a), Q = this.polar(r1, a), g = c.createLinearGradient(P[0], P[1], Q[0], Q[1]);
      g.addColorStop(0, 'rgba(' + rgb + ',' + (aMax * (0.4 + 0.6 * rnd())).toFixed(3) + ')'); g.addColorStop(1, 'rgba(' + rgb + ',0)');
      c.strokeStyle = g; c.lineWidth = 0.7 + rnd() * 0.9;
      c.beginPath(); c.moveTo(P[0], P[1]); c.lineTo(Q[0], Q[1]); c.stroke();
    }
    c.lineCap = 'butt';
  }
  // which 0: a warm corona, long beams on the eight winds and a spray of fine rays. which 1: cool plasma tendrils and their own fine rays
  paintFlares(c, which) {
    const TAU = Math.PI * 2, rnd = this.seeded(which ? 6161 : 4747);
    if (which === 2) {
      // the halo's own light: a soft corona and a spray of very fine rays, nothing more
      const g = c.createRadialGradient(0, 0, this.HALO, 0, 0, 480);
      g.addColorStop(0, 'rgba(255,226,190,0.4)'); g.addColorStop(0.16, 'rgba(196,176,255,0.2)'); g.addColorStop(0.55, 'rgba(90,120,255,0.06)'); g.addColorStop(1, 'rgba(90,120,255,0)');
      c.fillStyle = g; c.beginPath(); c.arc(0, 0, 480, 0, TAU); c.fill();
      this.hairs(c, rnd, 110, this.HALO + 6, 300, 430, '255,236,214', 0.26);
      return;
    }
    if (!which) {
      // a wide corona, a bright ring of light hugging the rim, a spray of fine rays, then the long beams
      let g = c.createRadialGradient(0, 0, 262, 0, 0, 500);
      g.addColorStop(0, 'rgba(255,226,184,0.5)'); g.addColorStop(0.2, 'rgba(176,166,255,0.24)'); g.addColorStop(0.6, 'rgba(90,120,255,0.07)'); g.addColorStop(1, 'rgba(90,120,255,0)');
      c.fillStyle = g; c.beginPath(); c.arc(0, 0, 500, 0, TAU); c.fill();
      g = c.createRadialGradient(0, 0, 284, 0, 0, 340);
      g.addColorStop(0, 'rgba(255,240,210,0.6)'); g.addColorStop(0.4, 'rgba(255,214,170,0.2)'); g.addColorStop(1, 'rgba(255,214,170,0)');
      c.fillStyle = g; c.beginPath(); c.arc(0, 0, 340, 0, TAU); c.fill();
      this.hairs(c, rnd, 130, 288, 320, 470, '255,238,214', 0.5);
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * TAU - Math.PI / 2, major = i % 2 === 0;
        this.softBeam(c, a, 276, major ? (i % 4 === 0 ? 512 : 470) : 392, major ? 0.07 : 0.045, '255,246,226', '186,202,255', major ? 1 : 0.8);
      }
    } else {
      this.hairs(c, rnd, 80, 288, 312, 440, '176,214,255', 0.42);
      for (let i = 0; i < 16; i++) { const a = ((i + 0.5) / 16) * TAU - Math.PI / 2, r1 = i % 2 ? 420 : 380; this.plasmaRay(c, a, r1, i * 2 + 1); this.plasmaRay(c, a, r1, i * 2 + 1); }
      for (let i = 0; i < 8; i++) this.softBeam(c, ((i + 0.5) / 8) * TAU, 276, 450, 0.022, '214,236,255', '150,180,255', 0.75);
      c.strokeStyle = 'rgba(170,190,255,0.07)'; c.lineWidth = 14; c.beginPath(); c.arc(0, 0, 350, 0, TAU); c.stroke();
    }
  }
  isHalo() { return this.finish === 'cosmic' && this.backdrop !== 'clock'; }
  flaresOn() { return this.finish === 'cosmic' && !!(this.rayA && this.rayB && this.rayA.getContext && this.rayB.getContext); }
  // The halo: nothing but a dark disc that lets the sundial stand out, one ring of light, and twelve small stars for the hours.
  // A bright light rides the ring at the hour and a small one at the minute, so the ring is the clock.
  HALO = 262;
  paintHalo(c, k, n, rad, layered) {
    const TAU = Math.PI * 2, R = this.HALO;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, n, n);
    c.setTransform(k, 0, 0, k, rad * k, rad * k);
    if (!layered) { c.globalCompositeOperation = 'lighter'; this.paintFlares(c, 2); c.globalCompositeOperation = 'source-over'; }
    let g = c.createRadialGradient(0, 0, 0, 0, 0, R);
    g.addColorStop(0, 'rgba(8,7,34,0.74)'); g.addColorStop(0.7, 'rgba(5,5,24,0.84)'); g.addColorStop(1, 'rgba(3,3,14,0.92)');
    c.fillStyle = g; c.beginPath(); c.arc(0, 0, R, 0, TAU); c.fill();
    c.globalCompositeOperation = 'lighter';
    [[36, '255,214,170', 0.05], [15, '255,226,190', 0.13], [5.5, '255,238,214', 0.5], [2, '255,255,255', 1]].forEach((w) => {
      c.lineWidth = w[0]; c.strokeStyle = 'rgba(' + w[1] + ',' + w[2] + ')'; c.beginPath(); c.arc(0, 0, R, 0, TAU); c.stroke();
    });
    c.lineWidth = 0.8; c.strokeStyle = 'rgba(214,224,255,0.26)'; c.beginPath(); c.arc(0, 0, R - 15, 0, TAU); c.stroke();
    for (let i = 0; i < 12; i++) {
      const q = this.polar(R + 27, (i / 12) * TAU - Math.PI / 2), big = i % 3 === 0;
      this.blob(c, q[0], q[1], big ? 11 : 6, '255,232,196', big ? 0.5 : 0.3);
      this.spikes(c, q[0], q[1], big ? 11 : 5.5, big ? 1.1 : 0.8, 0, 'rgba(255,255,255,0.95)');
      if (i === 0) this.spikes(c, q[0], q[1], 6, 0.8, Math.PI / 4, 'rgba(255,236,206,0.9)');
    }
    c.globalCompositeOperation = 'source-over';
  }
  // the hour light and the minute light on the ring
  drawHaloHands(c, now, S0, z, A, rot) {
    const tm = this.ptClock(), TAU = Math.PI * 2, r = this.HALO * z;
    const ha = (((tm.h % 12) + tm.mi / 60) / 12) * TAU - Math.PI / 2 + rot, ma = ((tm.mi + tm.s / 60) / 60) * TAU - Math.PI / 2 + rot;
    const light = (a, size, warm, al) => {
      const x = S0[0] + Math.cos(a) * r, y = S0[1] + Math.sin(a) * r, soft = this.softSprite(warm ? '255,220,170' : '190,214,255'), white = this.softSprite('255,255,255'), spr = this.starSprite(warm ? '255,236,206' : '214,228,255', size > 26 ? 'big' : 'shine');
      const put = (img, w, h, k2) => { if (!img) return; c.globalAlpha = this.clamp(A * al * k2, 0, 1); c.drawImage(img, x - w / 2, y - h / 2, w, h); };
      put(soft, size * 2.6, size * 2.6, 0.5); put(this.streakSprite(warm ? '255,220,170' : '190,214,255'), size * 4.2, size * 0.5, 0.75);
      put(spr, size, size, 1); put(white, size * 0.34, size * 0.34, 1);
    };
    c.save();
    c.globalCompositeOperation = 'lighter';
    light(ma, 16 * z + 10, false, 0.85);
    light(ha, 34 * z + 18, true, 1);
    c.restore();
  }
  // the two layers are page elements: painted once per size, then turned, scaled and faded by the browser for free
  updateFlares(now, S0, z, A) {
    const a = this.rayA, b = this.rayB;
    if (!a || !b) return;
    const put = (el, st, tf, op) => {
      const o = this.clamp(op, 0, 1).toFixed(3);
      if (tf && st.tf !== tf) { st.tf = tf; el.style.transform = tf; }
      if (st.o !== o) { st.o = o; el.style.opacity = o; }
    };
    const F = this.flares;
    if (!this.flaresOn() || A < 0.01 || typeof document === 'undefined') { put(a, this.rayASt, '', 0); put(b, this.rayBSt, '', 0); return; }
    const want = this.clamp(this.dpr * z * 0.7, 0.25, 1.5), busy = !!(this.tween || this.zoomTarget || this.cine || this.ptrs.size) || now - (this.movedAt || 0) < 500;
    const halo = this.isHalo(), plan = halo ? [[a, 2]] : [[a, 0], [b, 1]];
    if (!F.k || F.halo !== halo || (Math.abs(Math.log(want / F.k)) > 0.3 && !busy && now - F.at > 320)) { if (F.halo !== halo) F.ready = false; F.k = want; F.halo = halo; F.todo = plan.length; F.at = now; }
    if (F.todo && this.bcAt !== now && F.last !== now) {
      const job = plan[plan.length - F.todo], el = job[0], n = Math.max(64, Math.ceil(1040 * F.k)), cx = el.getContext('2d');
      if (el.width !== n || el.height !== n) { el.width = n; el.height = n; }
      if (cx) {
        const k = n / 1040;
        cx.setTransform(1, 0, 0, 1, 0, 0); cx.clearRect(0, 0, n, n);
        cx.setTransform(k, 0, 0, k, 520 * k, 520 * k);
        cx.globalCompositeOperation = 'lighter';
        this.paintFlares(cx, job[1]);
      }
      F.todo--; F.last = now;
      if (!F.todo) F.ready = true;
    }
    if (!F.ready) { put(a, this.rayASt, '', 0); put(b, this.rayBSt, '', 0); return; }
    const t = this.reduce ? 0 : (now % 3600000) / 1000, lift = 1 + this.soul * 0.25;
    const tf = (rot, sc) => 'translate(' + S0[0].toFixed(1) + 'px,' + S0[1].toFixed(1) + 'px) rotate(' + rot.toFixed(4) + 'rad) scale(' + (z * sc).toFixed(4) + ')';
    if (halo) { put(a, this.rayASt, tf(this.bgRot + t * 0.006, 1 + 0.01 * Math.sin(t / 5.2)), A * lift * (0.92 + 0.08 * Math.sin(t / 6.3))); put(b, this.rayBSt, '', 0); return; }
    put(a, this.rayASt, tf(this.bgRot + t * 0.011, 1 + 0.012 * Math.sin(t / 4.3)), A * lift * (0.93 + 0.07 * Math.sin(t / 5.1)));
    put(b, this.rayBSt, tf(this.bgRot - t * 0.016, 1 + 0.016 * Math.sin(t / 3.7 + 1)), A * lift * (0.9 + 0.1 * Math.sin(t / 4.4 + 2)));
  }
  // ---------- the clock's hands: blades of light that tell the real time ----------
  // one hand, painted once: a leaf of light that swells and then narrows to a point, soft at its edges, white along its spine
  handSprite(kind, rgb) {
    this._hands = this._hands || {};
    const key = kind + '|' + rgb;
    if (this._hands[key] !== undefined) return this._hands[key];
    let cv = null;
    if (typeof document !== 'undefined') {
      const W = 128, H = 600, cx = W / 2, py = 540, len = 520, hour = kind === 'hour';
      cv = document.createElement('canvas'); cv.width = W; cv.height = H;
      const c = cv.getContext ? cv.getContext('2d') : null;
      if (c) {
        c.globalCompositeOperation = 'lighter';
        const leaf = (w, peak, al, tail) => {
          const g = c.createLinearGradient(0, py, 0, py - len);
          g.addColorStop(0, 'rgba(' + rgb + ',' + (al * 0.55).toFixed(3) + ')'); g.addColorStop(0.55, 'rgba(' + rgb + ',' + al.toFixed(3) + ')'); g.addColorStop(0.9, 'rgba(255,255,255,' + al.toFixed(3) + ')'); g.addColorStop(1, 'rgba(255,255,255,0)');
          c.fillStyle = g;
          c.beginPath();
          c.moveTo(cx, py + tail);
          c.quadraticCurveTo(cx - w * 0.9, py, cx - w, py - len * peak);
          c.quadraticCurveTo(cx - w * 0.5, py - len * 0.8, cx, py - len);
          c.quadraticCurveTo(cx + w * 0.5, py - len * 0.8, cx + w, py - len * peak);
          c.quadraticCurveTo(cx + w * 0.9, py, cx, py + tail);
          c.fill();
        };
        const w0 = hour ? 23 : 13, peak = hour ? 0.46 : 0.3;
        leaf(w0 * 2.3, peak, 0.12, 50); leaf(w0 * 1.4, peak, 0.24, 42); leaf(w0, peak, 0.55, 36); leaf(w0 * 0.3, peak, 0.9, 30);
        // a hairline of white down the spine, and a small star set into the blade
        const g = c.createLinearGradient(0, py, 0, py - len);
        g.addColorStop(0, 'rgba(255,255,255,0.25)'); g.addColorStop(0.8, 'rgba(255,255,255,0.95)'); g.addColorStop(1, 'rgba(255,255,255,0)');
        c.strokeStyle = g; c.lineWidth = 2.6; c.beginPath(); c.moveTo(cx, py); c.lineTo(cx, py - len); c.stroke();
        const sy = py - len * (hour ? 0.6 : 0.74);
        this.blob(c, cx, sy, hour ? 30 : 20, rgb, 0.55);
        this.spikes(c, cx, sy, hour ? 26 : 17, hour ? 2.4 : 1.7, 0, 'rgba(255,255,255,0.95)');
        this.spikes(c, cx, sy, hour ? 12 : 8, 1.5, Math.PI / 4, 'rgba(255,255,255,0.7)');
      } else cv = null;
    }
    return (this._hands[key] = cv);
  }
  // where the hands point right now, as turns from twelve
  handAngles() {
    const tm = this.ptClock(), TAU = Math.PI * 2, sec = tm.s + tm.ms / 1000, min = tm.mi + sec / 60;
    return { h: (((tm.h % 12) + min / 60) / 12) * TAU, m: (min / 60) * TAU, s: (sec / 60) * TAU };
  }
  drawHands(c, now, S0, z, A, rot, warm) {
    const T = this.handAngles(), still = this.reduce;
    const hand = (kind, ang, L, rgb, tipSize) => {
      const img = this.handSprite(kind, rgb);
      if (!img) return;
      const k = (L * z) / 520, w = 128 * k, h = 600 * k;
      c.save();
      c.translate(S0[0], S0[1]); c.rotate(ang + rot);
      c.globalAlpha = this.clamp(A, 0, 1);
      c.drawImage(img, -w / 2, -540 * k, w, h);
      // a star at the tip, so the time reads at a glance even where the sundial is in front
      const tip = this.starSprite(rgb, 'big'), glow = this.softSprite(rgb), ts = tipSize * (0.7 + 0.5 * Math.min(1.4, z)) * (still ? 1 : 0.94 + 0.06 * Math.sin(now / 900 + L));
      if (glow) { c.globalAlpha = this.clamp(A * 0.6, 0, 1); c.drawImage(glow, -ts * 0.9, -L * z - ts * 0.9, ts * 1.8, ts * 1.8); }
      if (tip) { c.globalAlpha = this.clamp(A, 0, 1); c.drawImage(tip, -ts / 2, -L * z - ts / 2, ts, ts); }
      c.restore();
    };
    c.save();
    c.globalCompositeOperation = 'lighter';
    // the seconds: a hairline of light out to the comet on the minute track (left out when motion is reduced)
    if (!still && !warm) {
      const a = T.s - Math.PI / 2 + rot, r = 255.5 * z, g = c.createLinearGradient(S0[0], S0[1], S0[0] + Math.cos(a) * r, S0[1] + Math.sin(a) * r);
      g.addColorStop(0, 'rgba(170,225,255,0)'); g.addColorStop(0.5, 'rgba(170,225,255,' + (0.22 * A).toFixed(3) + ')'); g.addColorStop(1, 'rgba(210,240,255,' + (0.6 * A).toFixed(3) + ')');
      c.strokeStyle = g; c.lineWidth = Math.max(0.8, 1.1 * z); c.lineCap = 'round';
      c.beginPath(); c.moveTo(S0[0], S0[1]); c.lineTo(S0[0] + Math.cos(a) * r, S0[1] + Math.sin(a) * r); c.stroke();
    }
    hand('minute', T.m, 252, warm ? '255,226,170' : '190,220,255', 30);
    hand('hour', T.h, 226, warm ? '255,196,110' : '255,204,120', 40);
    c.restore();
  }
  // now and then a flare leaps out from the rim and fades
  drawFlare(c, now, S0, z, A, rot) {
    if (this.reduce) return;
    if (this.nextFlare == null) this.nextFlare = now + 6000;
    if (!this.flare && now > this.nextFlare) {
      this.flare = { a: Math.random() * Math.PI * 2, t0: now, dur: 3200 + Math.random() * 1200, len: 90 + Math.random() * 90 };
      this.nextFlare = now + 16000 + Math.random() * 14000;
    }
    const F = this.flare;
    if (!F) return;
    const u = (now - F.t0) / F.dur;
    if (u >= 1) { this.flare = null; return; }
    const soft = this.softSprite('255,232,190'), env = Math.sin(Math.PI * Math.pow(u, 0.7)), grow = 1 - Math.pow(1 - u, 3), r0 = 290 * z, len = F.len * z * grow;
    if (!soft) return;
    c.save();
    c.translate(S0[0], S0[1]); c.rotate(F.a + rot);
    c.globalCompositeOperation = 'lighter';
    c.globalAlpha = this.clamp(A * env * 0.5, 0, 1);
    c.drawImage(soft, r0 - len * 0.2, -(5 * z + 2), len * 1.4, 10 * z + 4);
    c.globalAlpha = this.clamp(A * env * 0.55, 0, 1);
    c.drawImage(soft, r0 + len - 10 * z, -10 * z, 20 * z, 20 * z);
    c.restore();
  }
  paintCosmic(c, k, n, rad, layered, simple) {
    const RB = rad || this.RB, TAU = Math.PI * 2, rnd = this.seeded(9191), NEB = this.NEB;
    const annulus = (r0, r1) => { c.beginPath(); c.arc(0, 0, r1, 0, TAU); c.arc(0, 0, r0, 0, TAU, true); };
    const font = (px) => '900 ' + px + 'px "Playfair Display", "Times New Roman", Georgia, serif';
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, n, n);
    c.setTransform(k, 0, 0, k, RB * k, RB * k);
    let g;
    // when the page has its moving flare layers the rays live there; otherwise they are painted here, still
    if (!layered) {
      c.globalCompositeOperation = 'lighter';
      this.paintFlares(c, 0); this.paintFlares(c, 1);
      c.globalCompositeOperation = 'source-over';
    }
    // a soft shadow so the clock sits in front of its flares
    g = c.createRadialGradient(0, 0, 286, 0, 0, 303);
    g.addColorStop(0, 'rgba(3,3,16,0.55)'); g.addColorStop(1, 'rgba(3,3,16,0)');
    c.fillStyle = g; annulus(286, 303); c.fill();
    // the outer band: deep space with an iridescent sheen
    g = c.createRadialGradient(0, 0, 262, 0, 0, 294);
    g.addColorStop(0, '#080520'); g.addColorStop(0.45, '#221868'); g.addColorStop(0.62, '#1A1252'); g.addColorStop(1, '#07051C');
    c.fillStyle = g; annulus(262, 294); c.fill();
    g = c.createLinearGradient(-210, -230, 210, 230);
    g.addColorStop(0, 'rgba(255,120,220,0.24)'); g.addColorStop(0.5, 'rgba(120,110,255,0.05)'); g.addColorStop(1, 'rgba(60,220,255,0.22)');
    c.fillStyle = g; annulus(262, 294); c.fill();
    if (simple) {
      // small on screen: a clean beaded rim reads better than fine pattern. A bead for every minute, a jewel on the fives
      c.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 60; i++) {
        const q = this.polar(278, (i / 60) * TAU - Math.PI / 2), five = i % 5 === 0;
        if (five) { this.blob(c, q[0], q[1], 9, '255,214,150', 0.55); this.spikes(c, q[0], q[1], 7, 1, 0, 'rgba(255,244,220,0.95)'); }
        c.fillStyle = five ? 'rgba(255,246,226,1)' : 'rgba(206,216,255,0.8)';
        c.beginPath(); c.arc(q[0], q[1], five ? 2.6 : 1.35, 0, TAU); c.fill();
      }
      c.globalCompositeOperation = 'source-over';
      this.glowRing(c, 263, 1.7, '255,200,130', '#FFE6B0');
      this.glowRing(c, 293.2, 1.9, '255,200,130', '#FFE6B0');
    } else {
      this.dust(c, rnd, 263, 293, 240, ['255,255,255', '190,220,255', '255,190,240']);
      this.lightKey(c, 268, 288, 48);
      this.glowRing(c, 262.6, 1.2, '255,200,130', '#FFE2A4');
      this.glowRing(c, 293.6, 1.2, '255,200,130', '#FFE2A4');
    }
    // the chapter ring: a band of nebula, with numerals and a minute track in starlight
    g = c.createRadialGradient(0, 0, 216, 0, 0, 262);
    g.addColorStop(0, '#07051C'); g.addColorStop(0.5, '#110C3A'); g.addColorStop(1, '#090624');
    c.fillStyle = g; annulus(216, 262); c.fill();
    c.save(); annulus(216, 262); c.clip();
    c.globalCompositeOperation = 'lighter';
    const nb = simple ? 30 : 54;
    for (let i = 0; i < nb; i++) { const q = this.polar(218 + rnd() * 42, ((i + rnd() * 0.9) / nb) * TAU); this.blob(c, q[0], q[1], (simple ? 20 : 12) + rnd() * 26, NEB[Math.floor(rnd() * NEB.length)], (simple ? 0.12 : 0.1) + rnd() * 0.2); }
    if (simple) { for (let i = 0; i < 70; i++) { const q = this.polar(219 + rnd() * 40, rnd() * TAU); c.fillStyle = 'rgba(232,238,255,' + (0.3 + rnd() * 0.6).toFixed(3) + ')'; c.beginPath(); c.arc(q[0], q[1], 0.6 + rnd() * 0.7, 0, TAU); c.fill(); } }
    else this.dust(c, rnd, 217, 261, 300, ['255,255,255', '200,225,255', '255,214,240']);
    c.restore();
    this.glowRing(c, 217.6, 1.4, '255,200,130', '#FFE2A4');
    this.glowRing(c, 226.5, 0.6, '255,200,130', 'rgba(255,226,170,0.9)');
    this.glowRing(c, 261, 1.6, '255,200,130', '#FFE2A4');
    c.lineCap = 'round';
    for (let i = 0; i < 60; i++) {
      if (simple && i % 5) continue;
      const a = (i / 60) * TAU, five = i % 5 === 0, p0 = this.polar(five ? (simple ? 250 : 251.5) : 254.5, a), p1 = this.polar(259.5, a);
      c.strokeStyle = 'rgba(255,220,160,0.16)'; c.lineWidth = five ? 4.2 : 2.4; c.beginPath(); c.moveTo(p0[0], p0[1]); c.lineTo(p1[0], p1[1]); c.stroke();
      c.strokeStyle = five ? '#FFF0CC' : 'rgba(255,236,200,0.85)'; c.lineWidth = five ? 1.5 : 0.75; c.beginPath(); c.moveTo(p0[0], p0[1]); c.lineTo(p1[0], p1[1]); c.stroke();
    }
    c.lineCap = 'butt';
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = font(simple ? 27 : 24);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU - Math.PI / 2;
      c.save(); c.rotate(a + Math.PI / 2); c.translate(0, simple ? -238.5 : -239.5);
      c.shadowColor = 'rgba(255,190,110,0.95)'; c.shadowBlur = (simple ? 7 : 9) * k;
      const tg = c.createLinearGradient(0, -12, 0, 12);
      tg.addColorStop(0, '#FFF7DA'); tg.addColorStop(0.55, '#F7D27E'); tg.addColorStop(1, '#E7A74E');
      c.fillStyle = tg; c.fillText(this.ROMAN[i], 0, 0);
      c.restore();
      const s = this.polar(239.5, a + Math.PI / 12);
      c.globalCompositeOperation = 'lighter';
      this.blob(c, s[0], s[1], 9, '150,200,255', 0.45);
      this.spikes(c, s[0], s[1], 7.5, 0.9, 0, 'rgba(255,255,255,0.95)');
      this.spikes(c, s[0], s[1], 3.6, 0.6, Math.PI / 4, 'rgba(200,225,255,0.8)');
      c.globalCompositeOperation = 'source-over';
    }
    // the middle: deep space, faint nebulae and distant stars; the galaxy is painted on its own layer so it can turn
    g = c.createRadialGradient(0, 0, 0, 0, 0, 216);
    g.addColorStop(0, '#1C1048'); g.addColorStop(0.5, '#0D0A2E'); g.addColorStop(1, '#05041A');
    c.fillStyle = g; c.beginPath(); c.arc(0, 0, 216, 0, TAU); c.fill();
    c.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 10; i++) { const q = this.polar(60 + rnd() * 140, rnd() * TAU); this.blob(c, q[0], q[1], 30 + rnd() * 40, NEB[Math.floor(rnd() * NEB.length)], 0.05 + rnd() * 0.06); }
    this.dust(c, rnd, 0, 214, simple ? 200 : 420, ['255,255,255', '190,210,255', '255,220,200']);
    c.globalCompositeOperation = 'source-over';
    // a glassy rim of light inside the face, brightest at the upper left
    g = c.createLinearGradient(-150, -170, 150, 170);
    g.addColorStop(0, 'rgba(210,220,255,0.3)'); g.addColorStop(0.4, 'rgba(210,220,255,0.02)'); g.addColorStop(1, 'rgba(120,200,255,0.14)');
    c.strokeStyle = g; c.lineWidth = 5; c.beginPath(); c.arc(0, 0, 204, 0, TAU); c.stroke();
    this.glowRing(c, 212.5, simple ? 1.5 : 1.1, '255,200,130', '#FFE2A4');
    this.glowRing(c, 208.5, 0.45, '255,200,130', 'rgba(255,226,170,0.8)');
  }
  // a spiral galaxy, two arms of stars around a bright heart, on a clear layer
  paintGalaxy(c, k, n) {
    const GR = this.GR, TAU = Math.PI * 2, rnd = this.seeded(5150);
    const arm = (j, r, jit) => j * Math.PI + Math.log(r / 14) * 1.8 + jit;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, n, n);
    c.setTransform(k, 0, 0, k, GR * k, GR * k);
    c.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 150; i++) {
      const j = i % 2, t = rnd(), r = 16 + t * 178, q = this.polar(r, arm(j, r, (rnd() - 0.5) * 0.45));
      this.blob(c, q[0], q[1], 10 + rnd() * 18 * (0.5 + t), t < 0.22 ? '255,196,160' : t < 0.55 ? '236,112,214' : '118,132,255', (0.05 + rnd() * 0.07) * (1.1 - t * 0.6));
    }
    for (let i = 0; i < 1400; i++) {
      const j = i % 2, t = Math.pow(rnd(), 0.85), r = 10 + t * 190, sp = 0.16 + 0.42 * t;
      const q = this.polar(r, arm(j, r, (rnd() + rnd() + rnd() - 1.5) * sp)), s = 0.4 + rnd() * (1.1 - 0.5 * t), pick = rnd();
      const col = t < 0.2 ? '255,238,214' : t < 0.5 ? (pick < 0.5 ? '255,182,232' : '255,236,240') : pick < 0.6 ? '176,196,255' : '226,236,255';
      c.fillStyle = 'rgba(' + col + ',' + (0.3 + rnd() * 0.6).toFixed(3) + ')';
      c.fillRect(q[0] - s / 2, q[1] - s / 2, s, s);
    }
    for (let i = 0; i < 260; i++) { const q = this.polar(Math.sqrt(rnd()) * 200, rnd() * TAU), s = 0.35 + rnd() * 0.6; c.fillStyle = 'rgba(220,226,255,' + (0.15 + rnd() * 0.4).toFixed(3) + ')'; c.fillRect(q[0] - s / 2, q[1] - s / 2, s, s); }
    const g = c.createRadialGradient(0, 0, 0, 0, 0, 64);
    g.addColorStop(0, 'rgba(255,248,230,0.95)'); g.addColorStop(0.16, 'rgba(255,214,170,0.55)'); g.addColorStop(0.45, 'rgba(226,128,220,0.16)'); g.addColorStop(1, 'rgba(226,128,220,0)');
    c.fillStyle = g; c.beginPath(); c.arc(0, 0, 64, 0, TAU); c.fill();
    c.globalCompositeOperation = 'source-over';
  }
  // the clock's small motions: stars that twinkle on its rings and among its rays, a comet that circles once a minute
  drawCosmicLife(c, now, S0, z, A, rot) {
    if (!this.twk) {
      const rnd = this.seeded(777);
      this.twk = [];
      for (let i = 0; i < 12; i++) { const b = i % 3; this.twk.push({ r: b === 0 ? 264 + rnd() * 28 : b === 1 ? 228 + rnd() * 30 : 300 + rnd() * 110, a: rnd() * Math.PI * 2, ph: rnd() * 6.283, w: 0.3 + rnd() * 0.6, s: 0.7 + rnd() * 0.9 }); }
    }
    const still = this.reduce, t = now / 1000, img = this.glowSprite('236,244,255');
    c.save();
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    c.globalCompositeOperation = 'lighter';
    this.twk.forEach((p) => {
      const tw = still ? 0.6 : Math.pow(0.5 + 0.5 * Math.sin(t * p.w + p.ph), 3);
      if (tw < 0.03) return;
      const x = S0[0] + Math.cos(p.a + rot) * p.r * z, y = S0[1] + Math.sin(p.a + rot) * p.r * z, L = (4 + 7 * tw) * p.s * Math.max(0.6, z);
      if (img) { c.globalAlpha = this.clamp(A * tw * 0.8, 0, 1); c.drawImage(img, x - L * 0.8, y - L * 0.8, L * 1.6, L * 1.6); }
      c.globalAlpha = 1;
      this.spikes(c, x, y, L, 0.7, 0, 'rgba(255,255,255,' + this.clamp(0.85 * tw * A, 0, 1).toFixed(3) + ')');
    });
    if (!still) {
      const a = ((Date.now() % 60000) / 60000) * Math.PI * 2 - Math.PI / 2 + rot, rr = 255.5 * z, hr = Math.max(5, 9 * z);
      c.globalAlpha = 1; c.lineCap = 'round';
      for (let i = 0; i < 16; i++) {
        const f = 1 - i / 16;
        c.strokeStyle = 'rgba(170,225,255,' + (0.42 * f * f * A).toFixed(3) + ')'; c.lineWidth = Math.max(0.6, 3.2 * z * f);
        c.beginPath(); c.arc(S0[0], S0[1], rr, a - (i + 1) * 0.04, a - i * 0.04); c.stroke();
      }
      const h = [S0[0] + Math.cos(a) * rr, S0[1] + Math.sin(a) * rr];
      if (img) { c.globalAlpha = this.clamp(A, 0, 1); c.drawImage(img, h[0] - hr, h[1] - hr, hr * 2, hr * 2); }
      c.globalAlpha = 1;
      this.spikes(c, h[0], h[1], hr * 1.1, 0.6, 0, 'rgba(255,255,255,' + (0.9 * A).toFixed(3) + ')');
      c.lineCap = 'butt';
    }
    c.restore();
  }
  drawBackClock(c, now, S0) {
    const z = this.cam.z * this.CS, R = this.RB * z, TAU = Math.PI * 2, A = this.bgA, cos = this.finish === 'cosmic';
    const gone = A < 0.01 || S0[0] < -R || S0[0] > this.W + R || S0[1] < -R || S0[1] > this.H + R;
    this.updateFlares(now, S0, z, gone ? 0 : A);
    if (gone) return;
    if (!this.auraEl) {
      const aura = (rgb, r, a) => { const im = this.softSprite(rgb, true); if (!im || a <= 0.004) return; c.globalAlpha = this.clamp(a, 0, 1); c.drawImage(im, S0[0] - r, S0[1] - r, r * 2, r * 2); c.globalAlpha = 1; };
      aura(cos ? '190,130,255' : '255,212,140', 580 * z, (cos ? 0.34 : 0.26) * A + 0.45 * this.soul);
    }
    // the clock's picture is repainted for the size it is shown at (a little larger, then scaled down, for clean edges);
    // small on screen it gets the cleaner face, close up the fine one
    const moving = !!(this.tween || this.zoomTarget || this.cine || this.ptrs.size || this.panV[0] || this.panV[1]);
    if (moving) this.movedAt = now;
    const want = Math.min(this.dpr * z, 2048 / (2 * this.RB)), bc = this.bc, busy = moving || now - (this.movedAt || 0) < 350;
    const lay = this.flaresOn(), halo = this.isHalo(), simple = cos && !halo && z < 0.85, rad = halo ? (lay ? 322 : 480) : cos ? (lay ? 304 : 520) : this.RB;
    const off = bc ? Math.abs(Math.log(want / bc.k)) : 99;
    if (typeof document !== 'undefined' && (!bc || bc.f !== this.finish || bc.lay !== lay || bc.halo !== halo || ((off > 0.1 || bc.simple !== simple) && !busy && now - this.bcAt > 220))) {
      const cv = (bc && bc.cv) || document.createElement('canvas'), n = Math.max(64, Math.min(2048, Math.ceil(2 * rad * want * 1.3)));
      if (cv.width !== n || cv.height !== n) { cv.width = n; cv.height = n; }
      const cx = cv.getContext ? cv.getContext('2d') : null;
      if (cx) {
        const k = n / (2 * rad);
        if (halo) this.paintHalo(cx, k, n, rad, lay); else if (cos) this.paintCosmic(cx, k, n, rad, lay, simple); else this.paintBack(cx, k, n);
        // the galaxy is painted on the next frame, so the two paintings never land in one frame
        this.bc = { cv, k: want, f: this.finish, lay, simple, halo, rad, gx: cos && !halo && bc && bc.f === 'cosmic' ? bc.gx : null, gk: cos && !halo ? k : 0 }; this.bcAt = now;
      }
    } else if (this.bc && this.bc.gk && now > this.bcAt && typeof document !== 'undefined') {
      const B = this.bc, gc = B.gx || document.createElement('canvas'), m = Math.max(32, Math.ceil(2 * this.GR * B.gk)), gcx = gc.getContext ? gc.getContext('2d') : null;
      if (gc.width !== m || gc.height !== m) { gc.width = m; gc.height = m; }
      if (gcx) { this.paintGalaxy(gcx, m / (2 * this.GR), m); B.gx = gc; }
      B.gk = 0;
    }
    const rot = this.bgRot;
    if (this.bc) {
      const blur = this.clamp(this.bgOmega * 0.02, 0, 0.5), n = blur > 0.02 ? 5 : 1, Rc = this.bc.rad * z;
      c.save();
      c.imageSmoothingQuality = 'high';
      for (let i = n - 1; i >= 0; i--) {
        c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
        c.translate(S0[0], S0[1]); c.rotate(rot - (blur * i) / n);
        c.globalAlpha = A * (i ? 0.28 : 1);
        c.drawImage(this.bc.cv, -Rc, -Rc, 2 * Rc, 2 * Rc);
      }
      // the galaxy in the middle, tipped a little, turning once every four minutes or so
      if (this.bc.gx) {
        const Rg = this.GR * z, spin = this.reduce ? 0 : now / 38000;
        c.globalCompositeOperation = 'lighter';
        for (let i = n - 1; i >= 0; i--) {
          c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
          c.translate(S0[0], S0[1]); c.rotate(rot - (blur * i) / n - 0.5); c.scale(1, 0.74); c.rotate(spin);
          c.globalAlpha = A * (i ? 0.28 : 0.95);
          c.drawImage(this.bc.gx, -Rg, -Rg, 2 * Rg, 2 * Rg);
        }
      }
      c.restore();
    }
    if (halo && this.bc) this.drawHaloHands(c, now, S0, z, A, rot);
    else if (cos && this.bc) { this.drawFlare(c, now, S0, z, A, rot); this.drawHands(c, now, S0, z, A, rot, false); this.drawCosmicLife(c, now, S0, z, A, rot); }
    else if (this.bc) this.drawHands(c, now, S0, z, A, rot, true);
    if (A > 0.5) this.drawSessionRing(c, S0, z, halo ? this.HALO : 221.8);
  }
  // a running session fills a gold ring from XII: an hour around for short guesses, twelve hours for long ones
  sessionArc() {
    const se = this.state.session;
    if (!se) return null;
    const TAU = Math.PI * 2, long = se.guess > 55, per = long ? TAU / 720 : TAU / 60;
    const k = this.clamp((performance.now() - this.arcT) / 1200, 0, 1), ek = 1 - Math.pow(1 - k, 3);
    return { a0: -Math.PI / 2, plan: Math.min(TAU, se.guess * per) * ek, done: Math.min(TAU, (this.elapsedMs() / 60000) * per), long };
  }
  // The session timer, drawn the way the rest of the sky is drawn: the time you planned is a ring of tiny stars,
  // the time you have spent is a thread of light laid along them, and a comet leads it.
  // o: { a0: start angle, plan: angle planned, done: angle spent, rgb, k: size, t: now, n: stars in a full turn }
  drawTimeArc(c, x, y, r, o) {
    const TAU = Math.PI * 2, k = o.k, still = this.reduce, steps = Math.max(1, Math.round(((o.n || 48) * o.plan) / TAU)), full = o.plan > TAU - 0.001;
    const lit = this.starSprite(o.rgb, 'shine'), d = Math.min(o.done, o.plan);
    c.save();
    c.globalCompositeOperation = 'lighter'; c.lineCap = 'round';
    for (let i = 0; i <= steps; i++) {
      if (full && i === steps) break;
      const a = o.a0 + (i / steps) * o.plan, px = x + Math.cos(a) * r, py = y + Math.sin(a) * r, on = (i / steps) * o.plan <= d + 1e-6;
      if (on && lit) {
        const tw = still ? 1 : 0.75 + 0.25 * Math.sin(o.t / 600 + i * 1.7), sz = (i % 6 === 0 ? 13 : 8.5) * k * tw;
        c.globalAlpha = 0.95; c.drawImage(lit, px - sz / 2, py - sz / 2, sz, sz);
      } else {
        const sz = (i % 6 === 0 ? 2.6 : 1.7) * k;
        c.globalAlpha = 1; c.fillStyle = 'rgba(' + o.rgb + ',' + (i % 6 === 0 ? 0.75 : 0.45) + ')'; c.fillRect(px - sz / 2, py - sz / 2, sz, sz);
      }
    }
    c.globalAlpha = 1;
    if (d > 0.002) {
      [[10 * k, 0.1], [4 * k, 0.28], [1.4 * k, 0.9]].forEach((w) => { c.lineWidth = w[0]; c.strokeStyle = 'rgba(' + o.rgb + ',' + w[1] + ')'; c.beginPath(); c.arc(x, y, r, o.a0, o.a0 + d); c.stroke(); });
      c.lineWidth = 0.7 * k; c.strokeStyle = 'rgba(255,255,255,0.6)'; c.beginPath(); c.arc(x, y, r, o.a0, o.a0 + d); c.stroke();
    }
    // the comet at the head of the thread: a tail along the ring behind it, a glow, and a bright star
    const ha = o.a0 + d, hx = x + Math.cos(ha) * r, hy = y + Math.sin(ha) * r, streak = this.streakSprite(o.rgb), soft = this.softSprite(o.rgb), star = this.starSprite('255,250,236', 'big');
    c.translate(hx, hy);
    if (streak && d > 0.02) { c.save(); c.rotate(ha + Math.PI / 2); c.globalAlpha = 0.85; c.drawImage(streak, 0, 0, 128, 32, -Math.min(64 * k, r * d), -7 * k, Math.min(64 * k, r * d), 14 * k); c.restore(); }
    if (soft) { c.globalAlpha = 0.7; c.drawImage(soft, -17 * k, -17 * k, 34 * k, 34 * k); }
    if (star) { const sz = (still ? 30 : 30 + 3 * Math.sin(o.t / 420)) * k; c.globalAlpha = 1; c.drawImage(star, -sz / 2, -sz / 2, sz, sz); }
    c.restore();
  }
  drawSessionRing(c, S0, z, r0) {
    const A = this.sessionArc();
    if (!A) return;
    const r = (r0 || 221.8) * z, k = this.clamp(z * 1.25, 0.8, 1.6), now = performance.now(), rgb = this.tint(this.hues(this.state.session.goalId)[0], 0.35);
    this.drawTimeArc(c, S0[0], S0[1], r, { a0: A.a0, plan: A.plan, done: Math.min(A.done, A.plan), rgb, k, t: now, n: A.long ? 720 / 10 : 60 });
    if (A.done > A.plan) this.drawTimeArc(c, S0[0], S0[1], r, { a0: A.a0 + A.plan, plan: A.done - A.plan, done: A.done - A.plan, rgb: '255,150,120', k, t: now, n: A.long ? 72 : 60 });
  }
  // the star a session works toward: the unlit stop it names, else the next unlit stop, else the goal star
  sessionStar() {
    const se = this.state.session, g = se ? this.goalById(se.goalId) : null, G = g ? this.geo[String(g.id)] : null;
    if (!G) return null;
    const what = (se.what || '').trim().toLowerCase();
    let k = se.stopId ? g.stops.findIndex((x) => x.id === se.stopId) : -1;
    if (k < 0) k = g.stops.findIndex((x) => !x.done && x.name.trim().toLowerCase() === what);
    if (k < 0) k = g.stops.findIndex((x) => !x.done);
    if (k < 0 || k >= G.local.length) k = G.local.length - 1;
    return { G, k, frac: this.elapsedMs() / 60000 / Math.max(1, se.guess) };
  }
  // among the constellations, the session fills a gold ring around that star: full at the guess, coral beyond it
  drawSessionStar(c, now) {
    if (!this.inSpace || this.cine) return;
    const T = this.sessionStar();
    if (!T) return;
    const p = this.starPos(T.G, T.k, false), s = this.w2s(p[0], p[1]), z = this.cam.z, TAU = Math.PI * 2, a0 = -Math.PI / 2;
    const r = this.clamp(44 * z, 34, 78), k = this.clamp(z * 0.8, 0.85, 1.5), g = this.clamp((now - this.arcT) / 1200, 0, 1), ek = 1 - Math.pow(1 - g, 3);
    const rgb = this.tint(this.hues(T.G.id)[0], 0.35);
    // once round the star is the time you planned; anything past that runs on in coral, just outside
    this.drawTimeArc(c, s[0], s[1], r, { a0, plan: TAU * ek, done: Math.min(1, T.frac) * TAU * ek, rgb, k, t: now, n: 48 });
    if (T.frac > 1) { const over = Math.min(1, T.frac - 1) * TAU; this.drawTimeArc(c, s[0], s[1], r + 11 * k, { a0, plan: over, done: over, rgb: '255,150,120', k: k * 0.85, t: now, n: 48 }); }
  }
  // without WebGL: the sundial's rings and its light drawn flat
  drawFigure2D(c, now, S0) {
    const Rm = this.qMat(this.figQ(now)), z = this.cam.z * this.CS, sun = this.sunAt(), F = this.ringFrame(), A = this.AX;
    const proj = (p) => { const v = this.mAp(Rm, p[0], p[1], p[2]); return [S0[0] + v[0] * z, S0[1] - v[1] * z]; };
    const ringPts = (M, r) => { const out = []; for (let i = 0; i <= 96; i++) { const a = (i / 96) * Math.PI * 2; out.push(proj(this.mAp(M, Math.cos(a) * r, Math.sin(a) * r, 0))); } return out; };
    const line = (pts, w, col) => { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.stroke(); };
    const I = this.mS(1), HF = this.gimH ? this.mMul(this.mAxis(A.Q, this.gimH), F) : F, bk = this.beamK(), cos = this.finish === 'cosmic', K = cos ? ['#1B1450', '#5B4FC8', '#16103F', '#4C44B0', '#E9C982'] : ['#6E5126', '#D3AE6C', '#5E4520', '#C9A464', '#BF9A5C'];
    c.lineCap = 'round';
    line(ringPts(I, 201), 26 * z, K[0]); line(ringPts(I, 201), 20 * z, K[1]);
    line(ringPts(HF, 167), 30 * z, K[2]); line(ringPts(HF, 167), 24 * z, K[3]);
    if (cos) { line(ringPts(I, 201), Math.max(0.8, 1.2 * z), 'rgba(255,214,150,0.85)'); line(ringPts(HF, 167), Math.max(0.8, 1.2 * z), 'rgba(255,214,150,0.85)'); }
    line([proj([A.P[0] * -186, A.P[1] * -186, 0]), proj([A.P[0] * 186, A.P[1] * 186, 0])], 14 * z, K[4]);
    const q = proj(sun.spot), p = proj(sun.pin), col = sun.day ? '255,214,140' : '190,210,255';
    if (bk < 0.02) return;
    c.globalAlpha = bk;
    line([p, q], Math.max(1.5, 2.4 * z), 'rgba(' + col + ',0.95)');
    const g = c.createRadialGradient(q[0], q[1], 0, q[0], q[1], 20 * z);
    g.addColorStop(0, 'rgba(' + col + ',0.95)'); g.addColorStop(1, 'rgba(' + col + ',0)');
    c.fillStyle = g; c.beginPath(); c.arc(q[0], q[1], 20 * z, 0, Math.PI * 2); c.fill();
    c.globalAlpha = 1;
  }

  // ---------- starting a goal: the sundial gains a soul, spins, bursts, and its stars become your constellations ----------
  CT = { reach: 700, soul: 1100, spin0: 600, spin1: 2300, zoom0: 1800, zoom1: 2800, boom: 2800, out: 1600 };
  mAxis(a, t) { return this.qMat(this.qAxis(a[0], a[1], a[2], t)); }
  soulDirs() {
    if (this._soulDirs) return this._soulDirs;
    const rnd = this.seeded(9091), out = [];
    for (let i = 0; i < 12; i++) {
      const u = rnd() * 2 - 1, a = rnd() * Math.PI * 2, r = Math.sqrt(1 - u * u);
      out.push([r * Math.cos(a), r * Math.sin(a), u, 0.6 + rnd() * 0.4]);
    }
    return (this._soulDirs = out);
  }
  warpK(now) { const t = now - this.warpAt; return t < 0 || t > 2600 ? 0 : Math.exp(-t / 420); }
  startCine(gid, opts) {
    const now = performance.now(), session = !!(opts && opts.session);
    gid = gid ? String(gid) : '';
    this.releaseHold(); this.homeZone();
    if (this.cine || !this.W) { if (gid && this.born[gid] === Infinity) this.born[gid] = now; return; }
    this.setState({ panel: null, delAsk: false, pastOpen: false, cineOn: true });
    this.tween = null; this.zoomTarget = null; this.turnV = [0, 0]; this.hover = null;
    if (this.inSpace || this.reduce) {
      // already among the stars (or motion turned down): only the burst, or no flight at all
      this.cine = { kind: 'in', t0: now - this.CT.boom, gid, boomed: false, onlyNew: this.inSpace && !!gid, session };
      this.boom(now);
      if (this.reduce) this.finishBirths(now);
      return;
    }
    this.resetFigure(this.CT.reach);
    this.spinYaw = 0; this.spinH = 0; this.spinB = 0; this.bgRot = 0; this.bgOmega = 0;
    const W = this.W, H = this.H, rnd = Math.random, parts = [];
    // light gathers in from the sky around the sundial
    for (let i = 0; i < 110; i++) {
      const a = rnd() * Math.PI * 2, r = 420 + rnd() * 520;
      parts.push({ kind: 'gather', x0: Math.cos(a) * r, y0: Math.sin(a) * r, bend: (rnd() < 0.5 ? -1 : 1) * (0.5 + rnd() * 0.6), t0: now + 60 + rnd() * 900, t1: 0, s: 0.8 + rnd() * 1.6, col: rnd() < 0.35 ? '190,214,255' : '255,232,176' });
      parts[i].t1 = parts[i].t0 + 650 + rnd() * 500;
    }
    this.parts = parts;
    this.cine = { kind: 'in', t0: now, gid, boomed: false, onlyNew: false, session, z0: this.cam.z, P0: this.s2w(W / 2, H / 2), zc: this.clamp((Math.min(W, H) * 0.43) / (this.R.fig * this.CS), 0.3, 6) };
  }
  stepCine(now, dt) {
    const C = this.cine, T = this.CT, t = now - C.t0, W = this.W, H = this.H;
    const cl = (x) => this.clamp(x, 0, 1), sm = (x) => { x = cl(x); return x * x * (3 - 2 * x); };
    this.turnV = [0, 0];
    if (C.kind === 'in') {
      if (!C.boomed) {
        this.soul = sm(t / T.soul);
        this.labelA = 1 - cl(t / 500);
        // glide to the sundial, then rush into it
        const k = sm(t / T.reach), rush = Math.exp(Math.log(4.4) * Math.pow(cl((t - T.zoom0) / (T.zoom1 - T.zoom0)), 2.2));
        const z = Math.exp(Math.log(C.z0) + (Math.log(C.zc) - Math.log(C.z0)) * k) * rush;
        this.setCam([C.P0[0] * (1 - k), C.P0[1] * (1 - k)], [W / 2, H / 2], z);
        // spin up: the whole sundial, its hour ring and its bridge each on their own axis
        const w = 26 * Math.pow(sm((t - T.spin0) / (T.spin1 - T.spin0)), 2), s = dt / 1000;
        this.spinYaw += w * s; this.spinH += 1.7 * w * s; this.spinB -= 2.4 * w * s;
        this.bgOmega = 0.45 * w; this.bgRot += this.bgOmega * s;
        if (t >= T.boom) this.boom(now);
      } else if (now >= C.formEnd) this.endCine();
    } else {
      // back to the sundial: it reforms from the stars and spins down into place
      const k = cl((t - 650) / 650), c1 = 1.70158;
      this.figScale = k <= 0 ? 0 : 1 + (c1 + 1) * Math.pow(k - 1, 3) + c1 * Math.pow(k - 1, 2);
      this.bgA = cl((t - 650) / 600);
      this.spinYaw = 6 * Math.PI * (1 - Math.pow(1 - cl((t - 650) / 900), 3));
      this.labelA = 1;
      if (!C.flashed && t >= 650) { C.flashed = true; this.flashAt = now; this.flashPeak = 0.4; }
      if (t >= T.out) { this.figScale = 1; this.bgA = 1; this.spinYaw = 0; this.endCine(); }
    }
  }
  // the burst: a flash, and we are among the constellations; each one forms from the flying stars, the new one last
  boom(now) {
    const C = this.cine, gid = C.gid, onlyNew = C.onlyNew, rnd = Math.random;
    C.boomed = true; C.tb = now;
    this.soul = 0; this.figScale = 0; this.bgA = 0; this.bgOmega = 0; this.labelA = 1;
    this.spinYaw = 0; this.spinH = 0; this.spinB = 0; this.bgRot = 0;
    this.inSpace = true; this.hintUntil = now + 9000;
    this.setState({ space: true });
    this.layoutKey = ''; this.layout();
    const geos = Object.values(this.geo).filter((G) => !G.far && (!onlyNew || G.id === gid));
    geos.forEach((G) => { G.cx = G.tx; G.cy = G.ty; });
    const v = this.fitView();
    this.setCam(v.P, v.S, v.z); this.tween = null; this.zoomTarget = null;
    const parts = [];
    let end = now;
    geos.sort((a, b) => (a.id === gid ? 1 : 0) - (b.id === gid ? 1 : 0)).forEach((G, gi) => {
      // the others form first; the new one waits until they are done, then forms on its own
      const b = G.id === gid ? Math.max(now + 340, end + 240) : now + 340 + gi * 90, step = G.id === gid ? 200 : 140;
      this.born[G.id] = b; this.bornStep[G.id] = step;
      G.local.forEach((q, k) => parts.push({ kind: 'to', gid: G.id, k, t0: now, t1: b + step * k, bend: (rnd() < 0.5 ? -1 : 1) * (0.45 + rnd() * 0.7), reach: 1.05 + rnd() * 0.55, big: G.id === gid }));
      end = Math.max(end, b + step * (G.local.length - 1));
    });
    C.formEnd = end + 700;
    for (let i = 0; i < (onlyNew ? 50 : 170); i++) {
      const a = rnd() * Math.PI * 2;
      parts.push({ kind: 'fly', t0: now, t1: now + 650 + rnd() * 800, a, d: 500 + rnd() * 1700, s: 0.7 + rnd() * 1.9, col: rnd() < 0.3 ? '190,214,255' : rnd() < 0.5 ? '255,255,255' : '255,228,168' });
    }
    this.parts = parts;
    this.flashAt = now; this.flashPeak = onlyNew ? 0.45 : 0.95; this.warpAt = onlyNew ? -1e9 : now;
    this.newGid = gid; this.newUntil = now + 7000;
  }
  finishBirths(now) {
    Object.keys(this.born).forEach((k) => { if (this.born[k] > now - 10000) this.born[k] = now - 10000; });
    this.parts = []; this.flashAt = -1e9; this.warpAt = -1e9;
    this.endCine();
  }
  endCine() {
    const C = this.cine;
    this.cine = null;
    this.soul = 0; this.spinH = 0; this.spinB = 0; this.bgRot = 0; this.bgOmega = 0; this.labelA = 1;
    if (!this.inSpace) { this.figScale = 1; this.bgA = 1; this.spinYaw = 0; }
    this.setState({ cineOn: false });
    this.enterLock = performance.now() + 700;
    if (C && C.kind === 'in' && C.session) this.later(() => this.landSession(), 0);
    else if (C && C.kind === 'in') {
      const g = C.gid ? this.goalById(C.gid) : null;
      this.toast(g ? '“' + (g.title.trim() || 'Your goal') + '” is in your sky now. Tap it to add or change its steps.' : 'These are your constellations. Tap one to open it.');
    }
    if (C && C.then) C.then();
  }
  // the sequence for a session lands on its goal's constellation, with the session bar up
  landSession() {
    const se = this.state.session;
    if (!se || !this.inSpace) return;
    this.setState({ panel: 'session', activeId: String(se.goalId) });
    this.flyTo(this.viewFor('session'), this.reduce ? 1 : 1000);
    this.toast((se.what ? '“' + se.what + '”' : 'Your session') + ' is underway. The ring around its star fills as you use the time you planned.');
  }
  skipCine() {
    const C = this.cine, now = performance.now();
    if (!C) return;
    if (C.kind === 'in') { if (!C.boomed) this.boom(now); this.finishBirths(now); return; }
    this.figScale = 1; this.bgA = 1; this.spinYaw = 0; this.parts = []; this.flashAt = -1e9;
    this.endCine();
  }
  // leave the constellations: their stars stream back into the middle, and the sundial forms again
  leaveSpace(then) {
    const now = performance.now();
    if (this.cine) this.skipCine();
    if (!this.inSpace) { if (then) then(); return; }
    const parts = [], rnd = Math.random;
    Object.values(this.geo).filter((G) => !G.far).forEach((G) => G.local.forEach((q, k) => {
      const p = this.starPos(G, k, false);
      parts.push({ kind: 'home', x0: p[0], y0: p[1], bend: (rnd() < 0.5 ? -1 : 1) * (0.5 + rnd() * 0.5), t0: now + rnd() * 160, t1: now + 520 + rnd() * 160, s: 1.2 + rnd() * 1.2, col: '255,232,176' });
    }));
    this.inSpace = false; this.hintUntil = performance.now() + 9000;
    this.setState({ space: false, cineOn: true, panel: null, delAsk: false, pastOpen: false });
    this.layoutKey = ''; this.layout();
    this.q = null; this.ensurePose(); this.figTween = null; this.turnV = [0, 0]; this.dragAcc = [0, 0];
    this.spinYaw = 0; this.spinH = 0; this.spinB = 0; this.figScale = 0; this.bgA = 0;
    this.newGid = ''; this.hover = null;
    this.parts = this.reduce ? [] : parts;
    this.cine = { kind: 'out', t0: now, then };
    this.flyTo(this.fitView(), this.reduce ? 1 : 1300);
    if (this.reduce) this.skipCine();
  }
  // the glow around the clock (and, among the constellations, around their heart) is a page element
  // the browser slides and scales by itself: nothing is painted for it frame by frame
  updateAura(S0) {
    const set = (el, st, rgb, r, op) => {
      if (!el || !el.style) return;
      const tf = 'translate(' + S0[0].toFixed(1) + 'px,' + S0[1].toFixed(1) + 'px) scale(' + Math.max(0.001, r / 500).toFixed(4) + ')', o = this.clamp(op, 0, 1).toFixed(3);
      if (st.rgb !== rgb) { st.rgb = rgb; el.style.setProperty('--au', rgb); }
      if (st.tf !== tf) { st.tf = tf; el.style.transform = tf; }
      if (st.o !== o) { st.o = o; el.style.opacity = o; }
    };
    const z = this.cam.z, cos = this.finish === 'cosmic';
    if (this.inSpace) set(this.auraEl, this.auraSt, '150,170,255', 300 * z, 0.4);
    else set(this.auraEl, this.auraSt, cos ? '150,150,255' : '255,212,140', 580 * z * this.CS, this.bgA * (cos ? 1 : 0.8));
    set(this.auraSoulEl, this.auraSoulSt, '255,214,150', (this.inSpace ? 170 : 600 * this.CS) * z, this.inSpace ? 0.36 : this.soul * 1.3);
  }
  drawHeart(c, S0) {
    const r = 260 * this.cam.z, a = this.softSprite('150,170,255', true), b = this.softSprite('255,226,170', true);
    if (a) { c.globalAlpha = 0.1; c.drawImage(a, S0[0] - r, S0[1] - r, r * 2, r * 2); }
    if (b) { c.globalAlpha = 0.12; c.drawImage(b, S0[0] - r * 0.6, S0[1] - r * 0.6, r * 1.2, r * 1.2); }
    c.globalAlpha = 1;
  }
  drawParts(c, now) {
    if (!this.parts.length) return;
    const keep = [], dot = (x, y, r, rgb, a) => {
      if (a <= 0.004) return;
      const sp = this.glowSprite(rgb);
      if (!sp) return;
      c.globalAlpha = Math.min(1, a);
      c.drawImage(sp, x - r * 4, y - r * 4, r * 8, r * 8);
      c.globalAlpha = 1;
    };
    const bez = (A, Cp, B, e) => { const u = 1 - e; return [u * u * A[0] + 2 * u * e * Cp[0] + e * e * B[0], u * u * A[1] + 2 * u * e * Cp[1] + e * e * B[1]]; };
    const bendPt = (A, B, bend, reach) => {
      const dx = B[0] - A[0], dy = B[1] - A[1], l = Math.hypot(dx, dy) || 1, cs = Math.cos(bend), sn = Math.sin(bend);
      return [A[0] + ((dx * cs - dy * sn) / l) * l * reach, A[1] + ((dx * sn + dy * cs) / l) * l * reach];
    };
    c.save();
    c.globalCompositeOperation = 'lighter';
    this.parts.forEach((p) => {
      const u = (now - p.t0) / (p.t1 - p.t0);
      if (u >= 1) {
        if (p.kind === 'to' && p.big && this.geo[p.gid]) this.burst(p.gid, p.k, p.k === this.geo[p.gid].local.length - 1 ? 'nova' : 'burst');
        return;
      }
      keep.push(p);
      if (u < 0) return;
      if (p.kind === 'to') {
        const G = this.geo[p.gid];
        if (!G) return;
        const B = this.starPos(G, p.k, false), Cp = bendPt([0, 0], B, p.bend, p.reach), e = 1 - Math.pow(1 - u, 3);
        const q = this.w2s(...bez([0, 0], Cp, B, e)), q0 = this.w2s(...bez([0, 0], Cp, B, Math.max(0, e - 0.05)));
        c.strokeStyle = 'rgba(255,236,190,' + (0.5 * (1 - u * 0.5)).toFixed(3) + ')'; c.lineWidth = p.big ? 2 : 1.3;
        c.beginPath(); c.moveTo(q0[0], q0[1]); c.lineTo(q[0], q[1]); c.stroke();
        dot(q[0], q[1], p.big ? 2.6 : 1.8, p.big ? '255,236,190' : '235,240,255', 1);
      } else if (p.kind === 'fly') {
        const e = 1 - Math.pow(1 - u, 2), ca = Math.cos(p.a), sa = Math.sin(p.a), d = p.d * e;
        const q = this.w2s(ca * d, sa * d), tail = (16 + 70 * (1 - u)) * p.s;
        c.strokeStyle = 'rgba(' + p.col + ',' + (0.75 * (1 - u)).toFixed(3) + ')'; c.lineWidth = p.s;
        c.beginPath(); c.moveTo(q[0], q[1]); c.lineTo(q[0] - ca * tail, q[1] - sa * tail); c.stroke();
        dot(q[0], q[1], p.s * 0.8, p.col, 1 - u);
      } else {
        const A = [p.x0, p.y0], Cp = bendPt(A, [0, 0], p.bend, 0.6), e = u * u, q = this.w2s(...bez(A, Cp, [0, 0], e));
        dot(q[0], q[1], p.s, p.col, Math.min(1, u * 5) * (1 - Math.pow(u, 6)));
      }
    });
    c.restore();
    this.parts = keep;
  }
  glowSprite(rgb) {
    this._sprites = this._sprites || {};
    if (this._sprites[rgb] !== undefined) return this._sprites[rgb];
    let cv = null;
    if (typeof document !== 'undefined') {
      cv = document.createElement('canvas');
      cv.width = 32; cv.height = 32;
      const g2 = cv.getContext ? cv.getContext('2d') : null;
      if (g2) {
        const g = g2.createRadialGradient(16, 16, 0, 16, 16, 16);
        g.addColorStop(0, 'rgba(' + rgb + ',1)'); g.addColorStop(0.25, 'rgba(' + rgb + ',0.45)'); g.addColorStop(1, 'rgba(' + rgb + ',0)');
        g2.fillStyle = g; g2.fillRect(0, 0, 32, 32);
      } else cv = null;
    }
    return (this._sprites[rgb] = cv);
  }
  drawFlash(c, now) {
    const t = now - this.flashAt;
    if (t < 0 || t > 1600) return;
    const A = (t < 90 ? t / 90 : Math.exp(-(t - 90) / 280)) * this.flashPeak;
    if (A < 0.004) return;
    const S = this.flashPeak > 0.6 ? [this.W / 2, this.H / 2] : this.w2s(0, 0), R = Math.hypot(this.W, this.H) * 0.75;
    const g = c.createRadialGradient(S[0], S[1], 0, S[0], S[1], R);
    g.addColorStop(0, 'rgba(255,251,238,' + A.toFixed(3) + ')'); g.addColorStop(0.35, 'rgba(255,226,170,' + (A * 0.7).toFixed(3) + ')'); g.addColorStop(1, 'rgba(255,200,120,' + (A * 0.22).toFixed(3) + ')');
    c.fillStyle = g; c.fillRect(0, 0, this.W, this.H);
  }
