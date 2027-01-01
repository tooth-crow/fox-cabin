(() => {
  const { clamp } = Nest;
  const B = () => Nest.room.BOUNDS;

  function create(id, w, h, x, y, extra = {}) {
    return Object.assign({
      id, w, h, x, y, vx: 0, vy: 0, state: 'rest', hop: 0, bounces: 0,
      ox: 0, ovx: 0, oy: 0, ovy: 0, ax: null, ay: null, avx: 0, avy: 0,
      bottom() { return this.y + this.h; },
      center() { return { x: this.x + this.w / 2, y: this.y + this.h / 2 }; },
    }, extra);
  }

  function still(it) {
    it.ox = it.ovx = it.oy = it.ovy = 0;
    it.ax = null;
    it.bounces = 0;
  }

  function follow(it, x, y, dt) {
    if (it.ax === null || dt <= 0) { it.ax = x; it.ay = y; it.avx = it.avy = 0; }
    const vx = (x - it.ax) / Math.max(dt, 1e-3), vy = (y - it.ay) / Math.max(dt, 1e-3);
    const fx = -(vx - it.avx) * 0.62, fy = -(vy - it.avy) * 0.62;
    it.ax = x; it.ay = y; it.avx = vx; it.avy = vy;
    it.ovx += (-140 * it.ox - 9 * it.ovx + fx) * dt;
    it.ox = clamp(it.ox + it.ovx * dt, -2, 2);
    it.ovy += (-140 * it.oy - 9 * it.ovy + fy) * dt;
    it.oy = clamp(it.oy + it.ovy * dt, -1.8, 2.2);
    it.x = x - it.w / 2;
    it.y = y - it.h / 2;
  }

  function relax(it, dt) {
    if (!it.oy && !it.ovy) return;
    it.ovy += (-120 * it.oy - 14 * it.ovy) * dt;
    it.oy = clamp(it.oy + it.ovy * dt, -0.3, 1.4);
    if (Math.abs(it.oy) < 0.03 && Math.abs(it.ovy) < 0.2) it.oy = it.ovy = 0;
  }

  function onRugX(cx) {
    const r = B().rug;
    return cx >= r.x0 && cx <= r.x1;
  }

  function floorMinAt(cx, hw = 0) {
    const b = B();
    return cx - hw < b.stumpX ? b.floorStump : b.floorMin;
  }

  function floorAt(cx, bottomY, hw = 0) {
    const b = B();
    const min = floorMinAt(cx, hw);
    if (bottomY < min) return cx - hw < b.stumpX ? b.floorStump : b.floorDef;
    return Math.min(b.floorMax, Math.round(bottomY));
  }

  function canStoreInCabinet(it) {
    return !!it && (it.id === 'book' || it.id === 'camera');
  }

  function inCabinet(it) {
    if (!canStoreInCabinet(it) || it.state !== 'rest') return false;
    const c = B().cabSlot;
    const cx = it.x + it.w / 2;
    return cx >= c.x0 && cx <= c.x1 && Math.abs(it.bottom() - c.top) <= 1.5;
  }

  function cabinetOccupant(exclude = null) {
    for (const obj of [Nest.book && Nest.book.item, Nest.camera && Nest.camera.item]) {
      if (!obj || obj === exclude) continue;
      if (Nest.curio && !Nest.curio.isVisualPlaced(obj.id)) continue;
      if (inCabinet(obj)) return obj;
    }
    return null;
  }

  function cabSlotAvailable(it, includeHidden = false) {
    if (!canStoreInCabinet(it)) return false;
    if (!includeHidden && !Nest.room.cabinet) return false;
    return !cabinetOccupant(it);
  }

  function behindClosedCabinet(it) {
    return !Nest.room.cabinet && inCabinet(it);
  }

  function cabAlpha(it) {
    return inCabinet(it) ? Nest.room.cabFade : 1;
  }

  function surfaces(includeHidden = false, it = null) {
    const b = B();
    const list = [b.shelf, b.cabinet];
    if (!Nest.room.isHome()) list.push(b.stumpTop);
    if (includeHidden || Nest.room.curt === 'open') list.splice(1, 0, b.winSill);
    if (cabSlotAvailable(it, includeHidden)) list.push(b.cabSlot);
    return list;
  }

  function findSurface(it, beforeBottom) {
    if (it.vy <= 0) return null;
    const cx = it.x + it.w / 2;
    for (const s of surfaces(false, it)) {
      if (cx >= s.x0 && cx <= s.x1 && beforeBottom <= s.top + 3.5 && it.bottom() >= s.top) return s;
    }
    return null;
  }

  function surfaceYAt(cx, bottomY, includeHidden = true, it = null) {
    const b = B();
    if (includeHidden && cx >= 8 && cx <= 42 && Math.abs(bottomY - b.winSill.top) <= 1.5) return b.winSill.top;
    for (const s of surfaces(includeHidden, it)) {
      if (cx >= s.x0 && cx <= s.x1 && Math.abs(bottomY - s.top) <= 1.5) return s.top;
    }
    return null;
  }

  function onWinSill(it) {
    if (!it || it.state !== 'rest') return false;
    const s = B().winSill;
    const cx = it.id === 'cookie' ? it.x : it.x + it.w / 2;
    const bot = it.id === 'cookie' ? it.y + 1 : it.bottom();
    return cx >= 8 && cx <= 42 && Math.abs(bot - s.top) <= 1.5;
  }

  function onStumpTop(it) {
    if (!it || it.state !== 'rest') return false;
    const s = B().stumpTop;
    const cx = it.x + it.w / 2;
    return cx >= s.x0 - 3 && cx <= s.x1 + 3 && Math.abs(it.bottom() - s.top) <= 1.5;
  }

  function startTentSlide(it, targetX, targetFloor, onDone) {
    const startX = it.x;
    const startY = it.y;
    const endX = clamp(targetX, B().wallL, B().wallR - it.w);
    const endY = targetFloor - it.h;
    it.state = 'slide';
    it.vx = 0;
    it.vy = 0;
    it.slide = {
      t: 0,
      hopDur: 0.22,
      slideDur: 0.58,
      x0: startX,
      y0: startY,
      x1: endX,
      y1: endY,
      dusted: false,
      onDone,
    };
  }

  function stepTentSlide(it, dt) {
    if (!it.slide || it.state !== 'slide') return false;
    const s = it.slide;
    s.t += dt;
    if (s.t < s.hopDur) {
      const u = s.t / s.hopDur;
      it.x = s.x0;
      it.y = s.y0 - Math.sin(Math.PI * u) * 3;
      return true;
    }
    if (!s.dusted) {
      s.dusted = true;
      Nest.fx.dust(it.x + it.w / 2, it.bottom(), 2);
    }
    const u = clamp((s.t - s.hopDur) / s.slideDur, 0, 1);
    const p = u * u;
    it.x = s.x0 + (s.x1 - s.x0) * p;
    it.y = s.y0 + (s.y1 - s.y0) * p;
    if (u >= 1) {
      it.x = s.x1;
      it.y = s.y1;
      it.state = 'rest';
      it.oy = 0.8;
      it.ovy = 0;
      const done = s.onDone;
      it.slide = null;
      Nest.fx.dust(it.x + it.w / 2, it.bottom(), 3);
      if (done) done();
    }
    return true;
  }

  function behindClosedCurtain(it) {
    return Nest.room.curt === 'closed' && onWinSill(it);
  }

  function clampSaved(it) {
    const b = B();
    it.x = clamp(it.x, b.wallL, b.wallR - it.w);
    const cx = it.x + it.w / 2;
    const elevated = surfaceYAt(cx, it.bottom(), true, it);
    if (elevated != null) {
      it.y = elevated - it.h;
      if (elevated === b.winSill.top) {
        it.x = clamp(it.x, b.winSill.x0 - it.w / 2, b.winSill.x1 - it.w / 2);
      } else if (elevated === b.cabSlot.top) {
        it.x = clamp(it.x, b.cabSlot.xMin, b.cabSlot.xMax);
      }
      return;
    }
    if (!Nest.room.isHome() && it.stumpSaved && Number.isFinite(+it.stumpSaved.x) && Number.isFinite(+it.stumpSaved.y)) {
      it.x = clamp(+it.stumpSaved.x, b.wallL, b.wallR - it.w);
      it.y = +it.stumpSaved.y;
      it.stumpSaved = null;
      return;
    }
    if (Nest.room.isHome() && cx >= b.stumpTop.x0 - 3 && cx <= b.stumpTop.x1 + 3 && Math.abs(it.bottom() - b.stumpTop.top) <= 2) {
      if (!it.stumpSaved) it.stumpSaved = { x: Math.round(it.x), y: Math.round(b.stumpTop.top - it.h) };
      const slots = { book: 62, camera: 72, mug: 82, plate: 90, plate_cookie: 90, plate_lemoncake: 52, plate_pudding: 44 };
      const tx = slots[it.id] ?? (62 + ((it.id.charCodeAt(0) % 4) * 9));
      it.x = clamp(tx, b.wallL, b.wallR - it.w);
      it.y = b.floorMax - it.h;
      return;
    }
    const minB = floorMinAt(cx, it.w / 2);
    if (it.bottom() < minB) it.y = minB - it.h;
    if (it.bottom() > b.floorMax) it.y = b.floorMax - it.h;
  }

  function drop(it, vx, vy) {
    const b = B();
    it.x += it.ox;
    it.y += it.oy;
    still(it);
    it.state = 'fall';
    if (cabSlotAvailable(it, false)) {
      const c = b.cabSlot;
      const cx = it.x + it.w / 2;
      const cy = it.y + it.h / 2;
      if (cx >= c.x0 - 1 && cx <= c.x1 + 1 && cy >= c.y0 - 1 && cy <= c.y1 + 1) {
        it.x = clamp(it.x, c.xMin, c.xMax);
        if (it.bottom() > c.top - 0.5) it.y = c.top - it.h - 1.5;
        it.vx = clamp(vx * 0.12, -12, 12);
        it.vy = clamp(Math.max(vy * 0.25, 14), 14, 48);
        return clamp(Math.round(it.bottom()), b.floorDef, b.floorMax);
      }
    }
    it.vx = clamp(vx * 0.55, -90, 90);
    it.vy = clamp(vy * 0.45, -100, 100);
    return clamp(Math.round(it.bottom()), b.floorDef, b.floorMax);
  }

  function bounceWalls(it, wallBounce) {
    const b = B();
    if (it.x < b.wallL || it.x + it.w > b.wallR) {
      it.x = clamp(it.x, b.wallL, b.wallR - it.w);
      it.vx = -it.vx * wallBounce;
    }
    if (it.y < b.ceil && it.vy < 0) {
      it.y = b.ceil;
      it.vy = -it.vy * wallBounce;
    }
  }

  const layerY = (it) => (it.state === 'held' ? 999 : (it.state === 'fall' || it.state === 'slide') ? 998 : it.bottom());

  function handle(it, hooks = {}) {
    const valid = () => it.state !== 'held' && !behindClosedCurtain(it) && !behindClosedCabinet(it) && (!hooks.canHit || hooks.canHit());
    return {
      item: it,
      valid,
      hit(px, py) {
        if (!valid()) return false;
        const c = it.center(), hw = Math.max(it.w, 7) / 2, hh = Math.max(it.h, 7) / 2;
        return Math.abs(px - c.x) <= hw && Math.abs(py - c.y) <= hh;
      },
      center: () => it.center(),
      pickUp() {
        it.state = 'held';
        it.slide = null;
        it.stumpSaved = null;
        it.hop = 0;
        still(it);
        it.ax = Nest.hand.x;
        it.ay = Nest.hand.y;
        if (hooks.onPickUp) hooks.onPickUp();
      },
      throwAt(x, y, vx, vy) {
        it.x = x - it.w / 2;
        it.y = y - it.h / 2;
        if (hooks.onThrow) hooks.onThrow(vx, vy);
      },
      poke() { if (hooks.onPoke) hooks.onPoke(); },
    };
  }

  function drawShadow(ctx, cx, w, gy, lift = 0, baseAlpha = 0.24) {
    const a = Math.max(0.05, baseAlpha - lift / 55);
    const half = Math.max(1, Math.round(w * 0.5 - lift / 30));
    Nest.light.drawShadow(ctx, Math.round(cx) - half, gy, half * 2, a);
  }

  function drawSprite(ctx, im, it, alpha = 1) {
    Nest.light.draw(ctx, im, Math.round(it.x + it.ox), Math.round(it.y + it.oy - (it.hop > 0.04 ? 1 : 0)), 1, alpha);
  }

  // 物理
  function stepBody(it, dt, opts = {}) {
    const {
      grav = 300,
      airDrag = 0.25,
      wallBounce = 0.24,
      floorBounce = 0.15,
      rugBounce = 0,
      hitMin = 95,
      rugHitMin = 140,
      vxKeep = 0.28,
      maxBounces = 1,
      hop = 0,
      sink = 0.7,
      rugSink = 1.0,
      dust = 2,
      onImpact = null,
      onSettle = null,
    } = opts;

    if (it.hop > 0) it.hop = Math.max(0, it.hop - dt);
    if (it.state === 'slide') { stepTentSlide(it, dt); return; }
    if (it.state === 'held') {
      const H = Nest.hand;
      if (!H.holding || H.holding.item !== it) {
        it.floorY = drop(it, 0, 6);
      } else {
        follow(it, H.x, H.y, dt);
        return;
      }
    }
    relax(it, dt);
    if (it.state !== 'fall') return;

    const b = B();
    const before = it.bottom();
    it.vy += grav * dt;
    if (airDrag > 0) it.vx *= Math.max(0, 1 - airDrag * dt);
    it.x += it.vx * dt;
    it.y += it.vy * dt;
    bounceWalls(it, wallBounce);

    const handleLanding = (surfaceY, onRug, hitVy, surf) => {
      const inCab = surf === b.cabSlot;
      if (inCab) it.x = clamp(it.x, b.cabSlot.xMin, b.cabSlot.xMax);
      const cx = it.x + it.w / 2;
      it.y = surfaceY - it.h;
      if (onImpact) onImpact(hitVy, onRug, surf);

      const bounceK = inCab ? 0 : (onRug ? rugBounce : floorBounce);
      const minV = onRug ? rugHitMin : hitMin;
      if (bounceK > 0 && hitVy > minV && it.bounces < maxBounces) {
        it.bounces++;
        it.vy = -hitVy * bounceK;
        it.vx *= vxKeep;
        if (dust > 0) Nest.fx.dust(cx, surfaceY, onRug ? 1 : Math.max(1, Math.round(dust * 0.6)));
        return;
      }

      it.vx = 0;
      it.vy = 0;
      it.bounces = 0;
      it.state = 'rest';
      if (inCab) {
        it.hop = 0;
        it.oy = clamp(hitVy * 0.004, 0.20, 0.60);
        it.ovy = 0;
      } else if (onRug) {
        it.hop = 0;
        it.oy = clamp(hitVy * 0.008 * rugSink, 0.50, 1.35);
        it.ovy = 0;
        if (dust > 0) Nest.fx.dust(cx, surfaceY, Math.min(2, dust));
      } else {
        it.hop = hop;
        if (sink > 0) {
          it.oy = clamp(hitVy * 0.006 * sink, 0.25, 1.25);
          it.ovy = 0;
        }
        if (dust > 0) Nest.fx.dust(cx, surfaceY, dust);
      }
      if (onSettle) onSettle();
    };

    const surf = findSurface(it, before);
    if (surf != null) { handleLanding(surf.top, false, it.vy, surf); return; }

    const cx = it.x + it.w / 2;
    const onRug = onRugX(cx) && before <= b.rug.y + 1.5 && (it.floorY || b.floorDef) <= b.rug.y + 1.5;
    const floorY = onRug ? b.rug.y : Math.max(it.floorY || b.floorDef, floorMinAt(cx, it.w / 2));
    if (it.vy > 0 && it.bottom() >= floorY) {
      handleLanding(floorY, onRug, it.vy, null);
    }
  }

  // 影子
  function shadowFloorAt(cx, bottomY, hw = 0, it = null) {
    const b = B();
    let best = null;
    for (const s of surfaces(false, it)) {
      if (cx >= s.x0 && cx <= s.x1 && bottomY <= s.top + 1.5 && (best === null || s.top < best.top)) best = s;
    }
    if (best !== null) return { y: best.top, elevated: true, isWinSill: best === b.winSill };
    if (onRugX(cx) && bottomY <= b.rug.y + 1.5) return { y: b.rug.y, elevated: false, isWinSill: false };
    return {
      y: clamp(Math.max(floorMinAt(cx, hw), b.floorDef, Math.round(bottomY)), b.floorMin, b.floorMax),
      elevated: false,
      isWinSill: false,
    };
  }

  function shadowSpec(it, onFloor) {
    const cx = it.x + it.w / 2;
    if (onFloor) {
      return { cx, gy: it.bottom(), lift: 0, alpha: 0.26, behindCurtain: false };
    }
    if (it.state === 'rest') {
      const elev = surfaceYAt(cx, it.bottom(), true, it);
      const gy = elev ?? it.bottom();
      return {
        cx, gy, lift: Math.max(0, gy - it.bottom()), alpha: elev != null ? 0.20 : 0.26,
        behindCurtain: onWinSill(it),
      };
    }
    const under = shadowFloorAt(cx, it.bottom(), it.w / 2, it);
    const gy = Math.max(it.bottom(), under.y);
    return {
      cx, gy, lift: Math.max(0, gy - it.bottom()), alpha: under.elevated ? 0.20 : 0.26,
      behindCurtain: under.isWinSill,
    };
  }

  function shadowDrawable(it, width, onFloor, alphaMul = 1) {
    const s = shadowSpec(it, onFloor);
    const inCab = inCabinet(it);
    const gy = inCab ? B().cabSlot.top - 1 : s.gy;
    return {
      y: s.gy - 0.5,
      behindCurtain: s.behindCurtain,
      draw(ctx) { drawShadow(ctx, s.cx, width, gy, s.lift, s.alpha * alphaMul); },
    };
  }

  Nest.prop = {
    create, still, follow, relax, onRugX, surfaces, surfaceYAt,
    onWinSill, onStumpTop, startTentSlide, stepTentSlide,
    behindClosedCurtain, inCabinet, cabinetOccupant, behindClosedCabinet, cabAlpha,
    floorMinAt, floorAt, clampSaved, drop, layerY, handle, drawShadow,
    drawSprite, stepBody, shadowFloorAt, shadowDrawable,
  };
})();
