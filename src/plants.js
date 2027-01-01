(() => {
  const { clamp } = Nest;
  const P = Nest.prop;
  const B = Nest.room.BOUNDS;
  const PLANT_CEIL = 1;
  const SILL_TOP = 41;

  const DEFS = [
    { id: 'plant_fern',   w: 9, h: 9, potRow: 5, defX: 28,  defBottom: 41 },
    { id: 'plant_sprout', w: 7, h: 7, potRow: 4, defX: 71,  defBottom: 19 },
    { id: 'plant_tall',   w: 7, h: 8, potRow: 4, defX: 85,  defBottom: 11 },
    { id: 'plant_bush',   w: 9, h: 8, potRow: 5, defX: 106, defBottom: 11 },
  ];

  const store = Nest.store('hollow.plants');
  const saved = store.load() || {};

  function plantSurfaces(includeHidden = false) {
    const list = [
      B.bookshelfTop,
      B.shelf,
      B.cabinet,
    ];
    if (includeHidden || Nest.room.curt === 'open') {
      list.splice(2, 0, { x0: 9, x1: 41, top: SILL_TOP, isWinSill: true });
    }
    return list;
  }

  function maxXFor(it, y = it.y) {
    const bot = y + it.h;
    const highBook = bot <= B.bookshelfTop.top + 5 && (it.x + it.w / 2 >= B.bookshelfTop.x0 - 2);
    return highBook ? 119 - it.w : B.wallR - it.w;
  }

  function onPlantSill(it) {
    if (!it || it.state !== 'rest') return false;
    const cx = it.x + it.w / 2;
    return cx >= 7 && cx <= 43 && Math.abs(it.bottom() - SILL_TOP) <= 1.5;
  }

  function behindClosedCurtain(it) {
    return Nest.room.curt !== 'open' && onPlantSill(it);
  }

  function findPlantSurface(it, beforeBottom) {
    if (it.vy <= 0) return null;
    const cx = it.x + it.w / 2;
    for (const s of plantSurfaces(false)) {
      if (cx >= s.x0 && cx <= s.x1 && beforeBottom <= s.top + 3.5 && it.bottom() >= s.top) return s;
    }
    return null;
  }

  function surfaceYAt(cx, bottomY, includeHidden = true) {
    for (const s of plantSurfaces(includeHidden)) {
      if (cx >= s.x0 && cx <= s.x1 && Math.abs(bottomY - s.top) <= 1.5) return s.top;
    }
    return null;
  }

  function shadowFloorAt(it) {
    const cx = it.x + it.w / 2;
    const bot = it.bottom();
    let best = null;
    for (const s of plantSurfaces(false)) {
      if (cx >= s.x0 && cx <= s.x1 && bot <= s.top + 1.5 && (best === null || s.top < best.top)) best = s;
    }
    if (best) return { y: best.top, elevated: true, isWinSill: !!best.isWinSill };
    if (P.onRugX(cx) && bot <= B.rug.y + 1.5) return { y: B.rug.y, elevated: false, isWinSill: false };
    return {
      y: clamp(Math.max(P.floorMinAt(cx, it.w / 2), B.floorDef, Math.round(bot)), B.floorMin, B.floorMax),
      elevated: false,
      isWinSill: false,
    };
  }

  function clampPlant(it) {
    const cx = it.x + it.w / 2;
    const surf = surfaceYAt(cx, it.bottom(), true);
    if (surf != null) {
      it.y = surf - it.h;
      const rightEdge = surf === B.bookshelfTop.top ? 119 - it.w : B.wallR - it.w;
      it.x = clamp(it.x, B.wallL, rightEdge);
      return;
    }
    it.x = clamp(it.x, B.wallL, B.wallR - it.w);
    const fy = P.floorAt(it.x + it.w / 2, it.bottom(), it.w / 2);
    it.y = fy - it.h;
  }

  const entries = DEFS.map((def) => {
    const defY = def.defBottom - def.h;
    const item = P.create(def.id, def.w, def.h, def.defX, defY, {
      potRow: def.potRow,
      lean: 0,
      leanV: 0,
      prevX: def.defX,
    });
    const sv = saved[def.id];
    if (sv && Number.isFinite(+sv.x) && Number.isFinite(+sv.y)) {
      item.x = +sv.x;
      item.y = +sv.y;
      clampPlant(item);
      item.prevX = item.x;
    }
    return { id: def.id, def, item };
  });
  const byId = Object.fromEntries(entries.map((e) => [e.id, e]));

  function save() {
    const out = {};
    for (const e of entries) {
      out[e.id] = { x: Math.round(e.item.x), y: Math.round(e.item.y) };
    }
    store.save(out);
  }

  const isVisible = (id) => Nest.room.isHome() && Nest.curio.isVisualPlaced(id);
  const onFloor = (it) => it.state === 'rest' && it.bottom() >= B.floorMin - 2;

  for (const e of entries) {
    const it = e.item;
    e.placed = () => isVisible(e.id);
    e.handle = {
      item: it,
      holdY0: 4,
      holdX1: 115,
      hit(x, y) {
        if (!isVisible(e.id)) return false;
        if (it.state !== 'rest' || behindClosedCurtain(it)) return false;
        return x >= it.x - 1.5 && x <= it.x + it.w + 1.5 && y >= it.y - 1.5 && y <= it.y + it.h + 1.5;
      },
      center() { return it.center(); },
      pickUp() {
        it.state = 'held';
        it.vx = it.vy = 0;
        it.ax = null;
        it.ox = it.ovx = it.oy = it.ovy = 0;
        it.prevX = it.x;
      },
      throwAt(_x, _y, vx, vy) {
        it.x += it.ox;
        it.y += it.oy;
        P.still(it);
        it.state = 'fall';
        it.vx = clamp(vx * 0.48, -90, 90);
        it.vy = clamp(vy * 0.42, -95, 95);
        it.floorY = P.floorAt(it.x + it.w / 2, it.bottom(), it.w / 2);
      },
      poke() {
        it.hop = 0.08;
        it.leanV += (it.lean >= 0 ? -20 : 20);
        if (Nest.leafShow) Nest.leafShow.onPlantPoke(e);
      },
    };
  }

  Nest.on('curioVisual', (id, on, opts) => {
    const e = byId[id];
    if (!e) return;
    const it = e.item;
    if (!on) {
      if (Nest.hand.holding === e.handle) Nest.hand.holding = null;
      if (Nest.room.isHome() && !(opts && opts.instant)) {
        Nest.placeFx.spawnVanish(id, it.x, it.y, it.w, it.h, onPlantSill(it));
      }
      it.state = 'rest';
      it.dropAnim = null;
      it.lean = it.leanV = 0;
      P.still(it);
      return;
    }
    it.state = 'rest';
    P.still(it);
    clampPlant(it);
    it.prevX = it.x;
    it.lean = 0;
    it.leanV = Nest.room.isHome() && !(opts && opts.instant) ? 26 : 0;
    if (Nest.room.isHome() && !(opts && opts.instant)) Nest.placeFx.startDrop(it);
    save();
  });

  Nest.on('roomTheme', (theme) => {
    if (theme === 'home') return;
    for (const e of entries) {
      const it = e.item;
      if (Nest.hand.holding === e.handle) Nest.hand.holding = null;
      it.dropAnim = null;
      if (it.state !== 'rest') {
        it.state = 'rest';
        P.still(it);
        clampPlant(it);
        save();
      }
      it.lean = it.leanV = 0;
    }
  });

  function landPlant(it) {
    it.vx = it.vy = 0;
    it.state = 'rest';
    it.oy = 0.7;
    it.ovy = 0;
    it.leanV += 26;
    Nest.fx.dust(it.x + it.w / 2, it.bottom(), 2);
    save();
    if (onFloor(it)) Nest.emit('plantPlaced', it);
  }

  function stepOne(e, dt) {
    const it = e.item;
    Nest.placeFx.updateDrop(it, dt);
    if (it.hop > 0) it.hop = Math.max(0, it.hop - dt);

    if (it.state === 'held') {
      const H = Nest.hand;
      if (!H.holding || H.holding !== e.handle) {
        it.state = 'fall';
        it.vx = 0;
        it.vy = 8;
        it.floorY = P.floorAt(it.x + it.w / 2, it.bottom(), it.w / 2);
      } else {
        P.follow(it, H.x, H.y, dt);
      }
    } else if (it.state === 'fall') {
      const before = it.bottom();
      it.vy += 380 * dt;
      it.vx *= Math.max(0, 1 - 0.14 * dt);
      it.x += it.vx * dt;
      it.y += it.vy * dt;

      const xMax = maxXFor(it);
      if (it.x < B.wallL || it.x > xMax) {
        it.x = clamp(it.x, B.wallL, xMax);
        it.vx = -it.vx * 0.15;
      }
      if (it.y < PLANT_CEIL && it.vy < 0) {
        it.y = PLANT_CEIL;
        it.vy = -it.vy * 0.15;
      }

      const surf = findPlantSurface(it, before);
      if (surf) {
        it.y = surf.top - it.h;
        const rxMax = surf === B.bookshelfTop ? 119 - it.w : B.wallR - it.w;
        it.x = clamp(it.x, B.wallL, rxMax);
        landPlant(it);
      } else {
        const fy = Math.max(it.floorY || B.floorDef, P.floorMinAt(it.x + it.w / 2, it.w / 2));
        if (it.vy > 0 && it.bottom() >= fy) {
          it.y = clamp(fy, B.floorMin, B.floorMax) - it.h;
          it.x = clamp(it.x, B.wallL, B.wallR - it.w);
          landPlant(it);
        }
      }
    } else {
      P.relax(it, dt);
    }

    // 叶子晃动
    const curX = it.x + it.ox;
    const velX = dt > 1e-4 ? clamp((curX - it.prevX) / dt, -260, 260) : 0;
    it.prevX = curX;
    let rem = Math.max(0, dt);
    while (rem > 0) {
      const s = Math.min(0.05, rem);
      rem -= s;
      const h = s / 8;
      for (let k = 0; k < 8; k++) {
        it.leanV += (-170 * it.lean - 7 * it.leanV - velX * 2.75) * h;
        it.lean = clamp(it.lean + it.leanV * h, -2.4, 2.4);
      }
    }
    if (it.state === 'rest' && Math.abs(velX) < 0.1 && Math.abs(it.lean) < 0.02 && Math.abs(it.leanV) < 0.1) {
      it.lean = 0;
      it.leanV = 0;
    }
  }

  function update(dt) {
    if (!Nest.room.isHome()) return;
    for (const e of entries) {
      if (!isVisible(e.id)) continue;
      stepOne(e, dt);
    }
  }

  function drawPlantSprite(ctx, im, rx, ry, potRow, lean, alpha) {
    if (!im) return;
    if (Math.abs(lean) < 0.05) {
      Nest.light.draw(ctx, im, rx, ry, 1, alpha);
      return;
    }
    const litIm = Nest.light.lit(im, rx + im.width / 2, ry + im.height / 2, 1);
    ctx.save();
    ctx.globalAlpha = alpha;
    for (let row = 0; row < im.height; row++) {
      const dx = row < potRow ? Math.round((lean * (potRow - row)) / potRow) : 0;
      ctx.drawImage(litIm, 0, row, im.width, 1, rx + dx, ry + row, im.width, 1);
    }
    ctx.restore();
  }

  function drawables() {
    if (!Nest.room.isHome()) return [];
    const list = [];
    for (const e of entries) {
      if (!isVisible(e.id)) continue;
      const it = e.item;
      const behind = onPlantSill(it);
      const dr = Nest.placeFx.dropOffset(it);
      const cx = it.x + it.w / 2;
      let gy, lift, shAlpha, shBehind;
      if (it.state === 'rest') {
        const elev = surfaceYAt(cx, it.bottom(), true);
        gy = elev ?? it.bottom();
        lift = Math.max(0, gy - it.bottom());
        shAlpha = (elev != null ? 0.18 : 0.24) * dr.alpha;
        shBehind = behind;
      } else {
        const under = shadowFloorAt(it);
        gy = Math.max(it.bottom(), under.y);
        lift = Math.max(0, gy - it.bottom());
        shAlpha = (under.elevated ? 0.18 : 0.24) * dr.alpha;
        shBehind = under.isWinSill;
      }
      const shW = Math.max(4, it.w - 3);
      list.push({
        y: gy - 0.5,
        behindCurtain: shBehind,
        draw(ctx) { P.drawShadow(ctx, cx, shW, gy, lift, shAlpha); },
      });
      list.push({
        y: P.layerY(it),
        behindCurtain: behind,
        draw(ctx) {
          const im = Nest.img[e.id];
          const rx = Math.round(it.x + it.ox);
          const ry = Math.round(it.y + it.oy - (it.hop > 0.04 ? 1 : 0) + dr.dy);
          drawPlantSprite(ctx, im, rx, ry, it.potRow, it.lean, dr.alpha);
          Nest.placeFx.drawDropFx(ctx, it, Math.round(it.x), Math.round(it.y), it.w, it.h);
        },
      });
    }
    return list;
  }

  Nest.plants = {
    DEFS,
    items: () => entries,
    handles: () => entries.map((e) => e.handle),
    getItem: (id) => (byId[id] ? byId[id].item : null),
    isPlaced: isVisible,
    save,
    update,
    drawables,
  };
})();
