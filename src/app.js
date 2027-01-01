(() => {
  const { clamp } = Nest;
  const cvs = document.getElementById('room');
  const shell = document.getElementById('shell');
  const EDGE_ZONE = 12;
  const HOLD_SEC = 0.25, HOLD_MOVE = 2;
  const MAX_V = 260;
  const HOLD = { x0: 10, x1: 110, y0: 6, y1: 83 };

  Nest.onEdge = (ev) => {
    if (!window.desk) return false;
    const r = cvs.getBoundingClientRect();
    const x = ev.clientX - r.left, y = ev.clientY - r.top;
    return x < EDGE_ZONE || y < EDGE_ZONE || x > r.width - EDGE_ZONE || y > r.height - EDGE_ZONE;
  };

  const sources = [];
  const downHooks = [];
  const clickHooks = [];
  const cancelHooks = [];
  const hand = { x: 0, y: 0, holding: null, trail: [], press: null, pending: null };
  let downId = null;

  hand.addHandles = (...items) => { for (const h of items.flat()) sources.push(h); };
  hand.onDown = (fn) => { downHooks.push(fn); };
  hand.onClick = (fn) => { clickHooks.push(fn); };
  hand.onCancel = (fn) => { cancelHooks.push(fn); };
  const allHandles = () => sources.flatMap((s) => (typeof s === 'function' ? s() : s));

  const clampHold = () => {
    const y0 = hand.holding && hand.holding.holdY0 != null ? hand.holding.holdY0 : HOLD.y0;
    const y1 = hand.holding && hand.holding.holdY1 != null ? hand.holding.holdY1 : HOLD.y1;
    const x1 = hand.holding && hand.holding.holdX1 != null ? hand.holding.holdX1 : HOLD.x1;
    hand.x = clamp(hand.x, HOLD.x0, x1);
    hand.y = clamp(hand.y, y0, y1);
  };

  function grab(who) {
    hand.pending = null;
    if (who.valid && !who.valid()) return;
    hand.holding = who;
    clampHold();
    hand.trail = [{ x: hand.x, y: hand.y, t: Nest.clock }];
    who.pickUp();
  }

  hand.down = (x, y) => {
    if (Nest.eggs.isPlaying()) return false;
    if (hand.holding) hand.cancel();
    hand.x = x; hand.y = y;
    if (Nest.updateLetter.hitLetter(x, y)) {
      hand.press = { x, y };
      return false;
    }
    for (const fn of downHooks) if (fn(x, y)) return true;
    const dist = (h) => { const c = h.center(); return Math.hypot(c.x - x, c.y - y); };
    const who = allHandles().filter((h) => h.hit(x, y))
      .reduce((best, h) => (!best || dist(h) < dist(best) ? h : best), null);
    if (!who) { hand.press = { x, y }; return false; }
    hand.pending = { who, x, y, t: Nest.clock };
    return true;
  };

  hand.update = () => {
    const p = hand.pending;
    if (p && Nest.clock - p.t >= HOLD_SEC) grab(p.who);
  };

  hand.move = (x, y) => {
    hand.x = x; hand.y = y;
    const p = hand.pending;
    if (p && Math.hypot(x - p.x, y - p.y) >= HOLD_MOVE) grab(p.who);
    if (!hand.holding) return;
    clampHold();
    hand.trail.push({ x: hand.x, y: hand.y, t: Nest.clock });
    while (hand.trail.length > 2 && Nest.clock - hand.trail[0].t > 0.1) hand.trail.shift();
  };

  hand.up = () => {
    const p = hand.press;
    hand.press = null;
    if (p && Math.hypot(hand.x - p.x, hand.y - p.y) < 3) {
      for (const fn of clickHooks) if (fn(p.x, p.y)) break;
    }
    if (hand.pending) {
      const who = hand.pending.who;
      hand.pending = null;
      if (!who.valid || who.valid()) who.poke();
    }
    const who = hand.holding;
    if (!who) return;
    hand.holding = null;
    const last = hand.trail[hand.trail.length - 1];
    const paused = !last || Nest.clock - last.t > 0.08;
    const a = hand.trail[0], dt = Math.max(0.016, Nest.clock - a.t);
    const vx = paused ? 0 : clamp((hand.x - a.x) / dt, -MAX_V, MAX_V);
    const vy = paused ? 0 : clamp((hand.y - a.y) / dt, -MAX_V, MAX_V);
    who.throwAt(hand.x, hand.y, vx, vy);
  };

  hand.cancel = () => {
    hand.press = null;
    hand.pending = null;
    for (const fn of cancelHooks) fn();
    const who = hand.holding;
    if (!who) return;
    hand.holding = null;
    who.throwAt(hand.x, hand.y, 0, 0);
  };

  const toCanvas = (ev) => {
    const r = cvs.getBoundingClientRect();
    if (!r.width || !r.height) return [hand.x, hand.y];
    return [(ev.clientX - r.left) * 120 / r.width, (ev.clientY - r.top) * 90 / r.height];
  };
  // 指针
  const pointer = {
    inRoom: false,
    x: 60,
    y: 50,
    movedAt: -999,
    hist: [],
    set(x, y, inRoom = true) {
      const now = Nest.clock || 0;
      const moved = !this.inRoom || Math.hypot(x - this.x, y - this.y) >= 0.4;
      this.inRoom = !!inRoom;
      this.x = x;
      this.y = y;
      if (inRoom) {
        if (moved) this.movedAt = now;
        this.hist.push({ x, y, t: now });
        while (this.hist.length > 2 && now - this.hist[0].t > 0.75) this.hist.shift();
      } else {
        this.hist.length = 0;
      }
    },
    inRoomNow() {
      return this.inRoom && !Nest.ui.hasOpenPanel();
    },
    stillSec() {
      return Math.max(0, (Nest.clock || 0) - this.movedAt);
    },
    recentMotion(win = 0.65) {
      const now = Nest.clock || 0;
      const pts = this.hist.filter((p) => now - p.t <= win);
      if (pts.length < 2) return { dist: 0, distX: 0, speed: 0, reversals: 0 };
      let dist = 0, distX = 0, reversals = 0;
      let lastDir = 0, segDx = 0;
      for (let i = 1; i < pts.length; i++) {
        const dx = pts[i].x - pts[i - 1].x;
        const dy = pts[i].y - pts[i - 1].y;
        dist += Math.hypot(dx, dy);
        distX += Math.abs(dx);
        segDx += dx;
        if (Math.abs(segDx) >= 4) {
          const d = segDx > 0 ? 1 : -1;
          if (lastDir && d !== lastDir) reversals++;
          lastDir = d;
          segDx = 0;
        }
      }
      const span = Math.max(0.05, pts[pts.length - 1].t - pts[0].t);
      return { dist, distX, speed: dist / span, reversals };
    },
  };
  Nest.pointer = pointer;

  cvs.addEventListener('pointerenter', (ev) => {
    const [x, y] = toCanvas(ev);
    pointer.set(x, y, true);
  });
  cvs.addEventListener('pointerleave', () => {
    pointer.set(pointer.x, pointer.y, false);
  });
  cvs.addEventListener('pointerdown', (ev) => {
    if (ev.button !== 0 || Nest.onEdge(ev)) return;
    downId = ev.pointerId;
    const [x, y] = toCanvas(ev);
    pointer.set(x, y, true);
    hand.down(x, y);
    try { cvs.setPointerCapture(ev.pointerId); } catch {}
  });
  cvs.addEventListener('pointermove', (ev) => {
    const [x, y] = toCanvas(ev);
    pointer.set(x, y, true);
    hand.move(x, y);
    if (downId === null) {
      const edge = Nest.onEdge(ev);
      const hot = !!(Nest.room.onHotspot(x, y) || Nest.updateLetter.hitLetter(x, y) || Nest.gifts.hitHover(x, y));
      cvs.classList.toggle('edge', edge);
      cvs.classList.toggle('point', !edge && hot);
    }
  });
  cvs.addEventListener('pointerup', (ev) => {
    if (ev.button !== 0) return;
    if (downId !== null && ev.pointerId !== downId) return;
    downId = null;
    hand.up();
  });
  cvs.addEventListener('pointercancel', (ev) => {
    if (downId !== null && ev.pointerId !== downId) return;
    downId = null;
    hand.cancel();
  });
  cvs.addEventListener('lostpointercapture', (ev) => {
    if (downId === ev.pointerId) {
      downId = null;
      hand.cancel();
    }
  });
  window.addEventListener('blur', () => { downId = null; hand.cancel(); pointer.set(pointer.x, pointer.y, false); });

  Nest.hand = hand;
  Nest.ui.initWindowDrag(cvs, () => downId !== null);

  // 网页缩放
  const params = new URLSearchParams(location.search);
  if (!window.desk && !params.has('preview')) {
    document.body.classList.add('web');
    const fitShell = () => {
      const maxK = Math.min((innerWidth - 16) / 327, (innerHeight - 16) / 224);
      const k = maxK >= 1 ? Math.min(4, Math.floor(maxK)) : Math.max(0.5, maxK);
      shell.style.transform = `scale(${k})`;
    };
    fitShell();
    window.addEventListener('resize', fitShell);
  }

  // 主循环
  Nest.minutes = () => {
    if (!params.has('hour')) { const d = new Date(); return d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60; }
    return (+params.get('hour') * 60 + Nest.clock * (+params.get('warp') || 0)) % 1440;
  };
  Nest.simScale = (params.has('warp') && +params.get('warp') > 0) ? +params.get('warp') * 60 : 1;
  Nest.spendEnergy = (n = 1) => {
    Nest.feed.spend(n);
    Nest.fox.spendWake(n);
  };
  Nest.clock = 0;

  if (params.get('sidebar') === '1') {
    Nest.room.setCabinet(true, true);
    Nest.ui.applySidebar(true, false, true);
  }

  const fox = Nest.fox = new Nest.Fox();
  Nest.hand.onDown((x, y) => Nest.food.release(x, y));
  Nest.hand.onCancel(() => Nest.food.cancelCarry());
  Nest.hand.addHandles(fox, Nest.food.handles, Nest.book.handle, Nest.camera.handle, Nest.gramo.handle, () => Nest.plants.handles(), () => Nest.food.cookieHandles());
  Nest.hand.onClick((x, y) => Nest.updateLetter.hitLetter(x, y) && Nest.updateLetter.openLetter());
  Nest.hand.onClick((x, y) => Nest.gifts.click(x, y));
  Nest.hand.onClick((x, y) => Nest.ambient.click(x, y));
  Nest.hand.onClick((x, y) => Nest.room.click(x, y));
  Nest.food.feedAt = (x, y, kind = 'cookie') => Nest.gifts.feedCookie(x, y) || fox.takeCookie(x, y, false, kind);

  Nest.on('meteor', () => fox.meteor());
  Nest.on('mush', (bright) => fox.mushChanged(bright));
  Nest.on('tree', () => fox.treeChanged());
  Nest.on('gingerbread', () => fox.ghChanged());
  Nest.on('curtain', (curt) => fox.curtainChanged(curt));
  Nest.on('cookieLanded', (c) => { if (!Nest.mealShow.onCookieLanded(c)) fox.cookieDropped(c); });
  Nest.on('mugPlaced', (mug) => fox.mugPlaced(mug));
  Nest.on('platePlaced', (plate) => { if (!Nest.mealShow.onPlatePlaced(plate)) fox.platePlaced(plate); });
  Nest.on('plateRefilled', (plate, opts) => Nest.mealShow.onPlateRefilled(plate, opts));
  Nest.on('foodTaken', (it, removed) => { Nest.mealShow.onFoodTaken(it, removed); fox.lostFood(it, removed); });
  Nest.on('bookPlaced', (it) => fox.bookNoticed(it));
  Nest.on('bookToggled', (it) => fox.bookNoticed(it));
  Nest.on('bookTaken', (it) => fox.lostBook(it));
  Nest.on('cameraPlaced', (it) => fox.cameraNoticed(it));
  Nest.on('cameraSnap', (it, by) => fox.cameraSnapped(it, by));
  Nest.on('cameraTaken', (it) => fox.lostCamera(it));
  Nest.on('plantPlaced', (it) => fox.plantNoticed(it));
  Nest.on('giftOpened', (i, kind) => fox.giftOpened(i, kind));
  Nest.on('giftClosed', (i) => fox.giftClosed(i));
  Nest.on('stumpScarfChanged', () => fox.stumpScarfChanged());
  Nest.on('curioVisual', (id, on, opts) => {
    if (opts && opts.instant) return;
    if (!opts || opts.isLast) fox.curioReact(id, on);
  });

  const ctx = cvs.getContext('2d');
  ctx.imageSmoothingEnabled = false;

  function update(dt) {
    Nest.clock += dt;
    Nest.hand.update();
    Nest.scarf.update(dt);
    Nest.sky.update(dt);
    Nest.room.update(dt);
    Nest.notes.update(dt);
    Nest.stickShow.update(dt);
    Nest.ambient.update(dt);
    Nest.eggs.update(dt);
    Nest.updateLetter.update(dt);
    Nest.shove.update(dt);
    Nest.mealShow.update(dt);
    Nest.leafShow.update(dt);
    const foxBusy = Nest.eggs.isPlaying() || Nest.updateLetter.ownsFox() || Nest.stickShow.isActive() || Nest.shove.isActive() || Nest.mealShow.ownsFox() || Nest.leafShow.ownsFox();
    if (!foxBusy) Nest.fox.update(dt);
    Nest.feed.update(dt);
    Nest.food.update(dt);
    Nest.book.update(dt);
    Nest.camera.update(dt);
    Nest.gramo.update(dt);
    Nest.plants.update(dt);
    Nest.curio.update(dt);
    Nest.placeFx.update(dt);
    Nest.gifts.update(dt);
    Nest.catFind.update(dt);
    Nest.cabinetShow.update(dt);
    Nest.foxPointer.update(dt);
    Nest.runTimers();
    Nest.fx.update(dt);
    if (!foxBusy) Nest.log.watch(dt);
  }

  function render() {
    if (Nest.eggs.isOpaque()) {
      Nest.eggs.drawRoom(ctx);
      Nest.healthUi.draw();
      Nest.wardrobe.draw();
      Nest.eggs.drawAlbum();
      return;
    }

    Nest.room.draw(ctx);

    const sh = Nest.giftShows.screenShake();
    if (sh && (sh.x || sh.y)) {
      ctx.save();
      ctx.translate(sh.x, sh.y);
      Nest.room.draw(ctx);
    }

    const foxActor = Nest.updateLetter.ownsFox()
      ? []
      : Nest.stickShow.isActive()
        ? Nest.stickShow.drawables()
        : Nest.shove.isActive()
          ? Nest.shove.drawables()
          : (Nest.mealShow.ownsFox() || Nest.leafShow.ownsFox())
            ? []
            : fox.drawables();
    const all = [
      ...Nest.food.drawables(),
      ...Nest.book.drawables(),
      ...Nest.camera.drawables(),
      ...Nest.gramo.drawables(),
      ...Nest.plants.drawables(),
      ...Nest.placeFx.drawables(),
      ...Nest.gifts.drawables(),
      ...Nest.giftShows.drawables(),
      ...Nest.catFind.drawables(),
      ...Nest.cabinetShow.drawables(),
      ...Nest.foxPointer.drawables(),
      ...Nest.updateLetter.drawables(),
      ...Nest.mealShow.drawables(),
      ...Nest.leafShow.drawables(),
      ...foxActor,
    ];
    const behind = all.filter((d) => d.behindCurtain).sort((a, b) => a.y - b.y);
    const front = all.filter((d) => !d.behindCurtain).sort((a, b) => a.y - b.y);

    if (behind.length || Nest.fx.has('sill')) {
      Nest.room.drawBehindCurtain(ctx, (bctx) => {
        for (const d of behind) d.draw(bctx);
        Nest.fx.draw(bctx, 'sill');
      });
    }

    Nest.fx.draw(ctx, 'back');
    Nest.ambient.drawWindow(ctx);

    for (const d of front) d.draw(ctx);

    Nest.food.drawCarry(ctx);
    Nest.fx.draw(ctx, 'front');
    Nest.room.drawGlow(ctx);
    Nest.eggs.drawRoom(ctx);

    if (sh && (sh.x || sh.y)) ctx.restore();

    Nest.healthUi.draw();
    Nest.wardrobe.draw();
    Nest.eggs.drawAlbum();
  }

  Nest.loadAll().then(() => {
    if (params.get('egg')) Nest.eggs.play(params.get('egg'));
    if (params.get('letter')) Nest.updateLetter.start(params.get('letter'), { immediate: true });
    if (params.has('preview')) {
      window.__step = (dt, draw = true) => { update(dt); if (draw) render(); };
      window.__ready = true;
      return;
    }
    if (!params.get('egg') && !params.get('letter')) {
      if (window.desk && window.desk.getVersion) {
        window.desk.getVersion()
          .then((v) => Nest.updateLetter.checkNewsOnStart(v))
          .catch(() => Nest.updateLetter.checkNewsOnStart());
      } else {
        Nest.updateLetter.checkNewsOnStart();
      }
    }
    update(0);
    render();
    if (window.desk) window.desk.ready();
    let last = performance.now();
    requestAnimationFrame(function frame(now) {
      try {
        update(Math.max(0, Math.min(0.1, (now - last) / 1000)));
        render();
      } catch (e) {
        Nest.log.error(e);
      }
      last = now;
      requestAnimationFrame(frame);
    });
  });
})();
