(() => {
  const { easeOut, easeIO, lerp } = Nest;

  const scoops = [];
  const plateRefills = new Map();
  let mugFill = null;

  const isPlateBusy = (plate = null) => (plate ? plateRefills.has(plate) : plateRefills.size > 0);
  const isMugBusy = () => !!mugFill;
  const hasScoops = () => scoops.length > 0;
  const mugProgress = () => (mugFill && mugFill.t > 0.22 ? easeIO((mugFill.t - 0.22) / 0.78) : 0);

  const plateMax = (kind) => (kind === 'cookie' ? 3 : 2);
  const pieceSprite = (kind) => (kind === 'lemoncake' ? 'cake_one' : kind === 'pudding' ? 'pudding_one' : 'cookie_one');
  const isSpecialPlate = (kind) => kind === 'pudding' || kind === 'lemoncake';
  const PUDDING_REFILL_SEQ = ['pudding_j0', 'pudding_2', 'pudding_j1', 'pudding_2', 'pudding_j0', 'pudding_2', 'pudding_j1', 'pudding_2'];
  const cakeSqCache = new Map();

  function squashedCakeBody(im, outlined) {
    if (!im) return null;
    const key = `${im.src || ''}|${outlined ? 'o' : 'n'}`;
    if (cakeSqCache.has(key)) return cakeSqCache.get(key);
    const cv = document.createElement('canvas');
    cv.width = im.width;
    cv.height = im.height;
    const g = cv.getContext('2d');
    g.imageSmoothingEnabled = false;
    if (outlined) {
      g.drawImage(im, 0, 0, im.width, 3, 0, 1, im.width, 3);
      g.drawImage(im, 0, 4, im.width, im.height - 4, 0, 4, im.width, im.height - 4);
    } else {
      g.drawImage(im, 0, 0, im.width, 2, 0, 1, im.width, 2);
      g.drawImage(im, 0, 3, im.width, im.height - 3, 0, 3, im.width, im.height - 3);
    }
    cakeSqCache.set(key, cv);
    return cv;
  }

  function drawRefillDust(ctx, cx, pb, t, t0, alphaMul = 1) {
    const q = t - t0;
    if (q < 0 || q >= 0.24) return;
    const baseA = (210 / 255) * (1 - q / 0.24) * alphaMul;
    if (baseA <= 0.01) return;
    const { m } = Nest.light.at(cx, pb - 2);
    const r = Math.min(255, Math.round(246 * m[0]));
    const g = Math.min(255, Math.round(236 * m[1]));
    const b = Math.min(255, Math.round(214 * m[2]));
    const prev = ctx.globalAlpha;
    ctx.fillStyle = `rgb(${r},${g},${b})`;
    ctx.globalAlpha = prev * baseA;
    for (const s of [-1, 1]) {
      for (const k of [0, 1]) {
        const x = Math.round(cx + s * (4 + q * 14 + k * 2));
        const y = Math.round(pb - 1 - k - q * 6);
        if (x >= 0 && x < 120 && y >= 0 && y < 90) ctx.fillRect(x, y, 1, 1);
      }
    }
    ctx.globalAlpha = prev;
  }

  function isSpecialRefill(plate) {
    const rf = plateRefills.get(plate);
    return !!(rf && isSpecialPlate(rf.kind));
  }

  function startPlateRefill(plate, onSave) {
    if (!plate) return false;
    const max = plateMax(plate.kind);
    if (plate.cookies >= max || plateRefills.has(plate) || plate.state !== 'rest') return false;
    plateRefills.set(plate, {
      t: 0,
      from: plate.cookies,
      need: max - plate.cookies,
      added: 0,
      max,
      kind: plate.kind || 'cookie',
      filled: false,
    });
    if (onSave) onSave();
    return true;
  }

  function cancelPlate(plate, onSave, finish = true) {
    if (!plate || !plateRefills.has(plate)) return;
    plate.ox = 0;
    if (finish) plate.cookies = plateMax(plate.kind);
    plateRefills.delete(plate);
    if (onSave) onSave();
  }

  function startMugRefill(mug, delay = 0) {
    if (!mug || mug.level >= 2 || mugFill || mug.state !== 'rest') return false;
    mugFill = { t: -delay, fromLevel: mug.level };
    return true;
  }

  function cancelMug(mug, onSave, finish = true) {
    if (!mugFill) return;
    if (finish && mug) mug.level = 2;
    mugFill = null;
    if (onSave) onSave();
  }

  function scoopToPaws(sx, sy, targetFn, dur = 0.20, kind = 'cookie') {
    scoops.push({ sx, sy, x: sx, y: sy, t: 0, dur, targetFn, kind });
  }

  function cancelScoops() {
    scoops.length = 0;
  }

  function update(dt, mug, onSave) {
    for (const [plate, rf] of [...plateRefills.entries()]) {
      rf.t += dt;
      if (rf.kind === 'pudding') {
        plate.ox = 0;
        if (!rf.filled && rf.t >= 1.0) {
          rf.filled = true;
          plate.cookies = rf.max;
          if (onSave) onSave();
        }
        if (rf.t >= 1.82) {
          plate.ox = 0;
          plate.cookies = rf.max;
          plateRefills.delete(plate);
          if (onSave) onSave();
        }
        continue;
      }
      if (rf.kind === 'lemoncake') {
        plate.ox = 0;
        if (!rf.filled && rf.t >= 1.22) {
          rf.filled = true;
          plate.cookies = rf.max;
          if (onSave) onSave();
        }
        if (rf.t >= 1.26) {
          plate.ox = 0;
          plate.cookies = rf.max;
          plateRefills.delete(plate);
          if (onSave) onSave();
        }
        continue;
      }
      if (rf.t < 0.28) {
        const p = rf.t / 0.28;
        plate.ox = Math.sin(p * Math.PI * 3) * (1 - p) * 0.9;
      } else {
        plate.ox = 0;
      }
      const nextLandAt = 0.22 + rf.added * 0.16 + 0.22;
      if (rf.added < rf.need && rf.t >= nextLandAt) {
        rf.added++;
        plate.cookies = Math.min(rf.max, rf.from + rf.added);
        plate.hop = 0.08;
        const layer = Nest.prop.onWinSill(plate) ? 'sill' : plate.bottom() >= Nest.room.BOUNDS.floorMin - 2 ? 'front' : 'back';
        Nest.fx.wisp(plate.x + 1.5 + (rf.added % 2) * 2, plate.y - 1, 0.44, layer);
        if (onSave) onSave();
      }
      const totalDur = 0.22 + rf.need * 0.16 + 0.36;
      if (rf.t >= totalDur) {
        plate.ox = 0;
        plate.cookies = rf.max;
        plateRefills.delete(plate);
        if (onSave) onSave();
      }
    }

    if (mugFill) {
      mugFill.t += dt;
      if (mugFill.t >= 1.48) {
        mug.level = 2;
        mug.hop = 0.09;
        const layer = Nest.prop.onWinSill(mug) ? 'sill' : mug.bottom() >= Nest.room.BOUNDS.floorMin - 2 ? 'front' : 'back';
        Nest.fx.wisp(mug.x + 2, mug.y - 1, 0.55, layer);
        mugFill = null;
        if (onSave) onSave();
      }
    }

    for (let i = scoops.length - 1; i >= 0; i--) {
      const s = scoops[i];
      s.t += dt;
      const p = easeIO(s.t / s.dur);
      const tgt = s.targetFn();
      s.x = lerp(s.sx, tgt.x, p);
      s.y = lerp(s.sy, tgt.y, p) - Math.sin(p * Math.PI) * 1.4;
      if (s.t >= s.dur) scoops.splice(i, 1);
    }
  }

  // 红茶杯绘制
  function drawMug(ctx, mug, outlined = false) {
    const suf = outlined ? '_o' : '';
    const pad = outlined ? -1 : 0;
    const dr = Nest.placeFx.dropOffset(mug);
    const hopDy = mug.hop > 0.04 ? -1 : 0;
    const mx = Math.round(mug.x + mug.ox) + pad;
    const my = Math.round(mug.y + mug.oy + hopDy + dr.dy) + pad;
    if (!mugFill || mugFill.t < 0) {
      const im = Nest.img[`cocoa_${mug.level}${suf}`];
      Nest.light.draw(ctx, im, mx, my, 1, dr.alpha);
      if (im) Nest.placeFx.drawDropFx(ctx, mug, mx, my - dr.dy, im.width, im.height);
      return;
    }
    const start = mugFill.fromLevel === 1 ? 0.5 : 0;
    const prog = start + (1 - start) * mugProgress();
    const a = prog < 0.5 ? 0 : 1;
    const b = prog < 0.5 ? 1 : 2;
    const k = prog < 0.5 ? prog * 2 : (prog - 0.5) * 2;
    Nest.light.draw(ctx, Nest.img[`cocoa_${a}${suf}`], mx, my, 1, dr.alpha);
    if (k > 0.02) Nest.light.draw(ctx, Nest.img[`cocoa_${b}${suf}`], mx, my, 1, k * dr.alpha);
  }

  // 布丁和蛋糕补盘
  function drawSpecialPlateRefill(ctx, plate, outlined, dr) {
    const rf = plateRefills.get(plate);
    if (!rf) return;
    const t = rf.t;
    const suf = outlined ? '_o' : '';
    const px = Math.round(plate.x) - (outlined ? 1 : 0);
    const pb = Math.round(plate.bottom() + (outlined ? 1 : 0) + plate.oy + dr.dy);
    const plateIm = Nest.img[`plate_0${suf}`];
    const plateY = pb - (plateIm ? plateIm.height : (outlined ? 5 : 3));
    const sh = t > 0.05 && t < 0.20 ? Math.round(Math.sin(t * 30)) : 0;
    const aMul = dr.alpha;

    if (rf.kind === 'pudding') {
      const fullIm = Nest.img[`pudding_2${suf}`];
      const top = pb - (fullIm ? fullIm.height : (outlined ? 6 : 4));
      const mold = Nest.img[`pudding_mold${suf}`];
      const moldShort = Nest.img[`pudding_mold_short${suf}`];
      if (t < 1.0) Nest.light.draw(ctx, plateIm, px + sh, plateY, 1, aMul);
      if (t >= 0.18 && t < 0.44) {
        const q = (t - 0.18) / 0.26;
        Nest.light.draw(ctx, mold, px, Math.round(top - 1 - 13 * (1 - q * q)), 1, Math.min(1, q * 3) * aMul);
      } else if (t >= 0.44 && t < 0.50) {
        Nest.light.draw(ctx, moldShort, px, top, 1, aMul);
      } else if (t >= 0.50 && t < 1.0) {
        const dx = t >= 0.66 && t < 0.90 ? [1, 0, -1, 0][Math.floor((t - 0.66) / 0.06) % 4] : 0;
        Nest.light.draw(ctx, mold, px + dx, top - 1, 1, aMul);
      } else if (t >= 1.0) {
        const idx = Math.floor((t - 1.06) / 0.095);
        const pName = idx >= 0 && idx < PUDDING_REFILL_SEQ.length ? PUDDING_REFILL_SEQ[idx] : 'pudding_2';
        Nest.light.draw(ctx, Nest.img[`${pName}${suf}`], px, top, 1, aMul);
        const q = (t - 1.0) / 0.34;
        if (q < 1) {
          const ma = q < 0.55 ? 1 : Math.max(0, (1 - q) / 0.45);
          Nest.light.draw(ctx, mold, px, Math.round(top - 1 - 12 * q * q), 1, ma * aMul);
        }
      }
      drawRefillDust(ctx, plate.x + 2.5, pb, t, 0.46, aMul);
      return;
    }

    if (rf.kind === 'lemoncake') {
      const fullIm = Nest.img[`lemoncake_2${suf}`];
      const top = pb - (fullIm ? fullIm.height : (outlined ? 7 : 5));
      const body = Nest.img[`lemoncake_body${suf}`];
      const bodySq = squashedCakeBody(body, outlined);
      const fallIm = Nest.img[`lemoncake_fall${suf}`];
      const lemon = Nest.img[`lemon_top${suf}`];
      if (t < 0.42) {
        Nest.light.draw(ctx, plateIm, px + sh, plateY, 1, aMul);
        if (t >= 0.18) {
          const q = (t - 0.18) / 0.24;
          Nest.light.draw(ctx, fallIm, px, Math.round(top + 1 - 13 * (1 - q * q)), 1, Math.min(1, q * 3) * aMul);
        }
      } else if (t < 0.50) {
        Nest.light.draw(ctx, bodySq, px, top, 1, aMul);
      } else if (t >= 1.22) {
        Nest.light.draw(ctx, fullIm, px, top, 1, aMul);
      } else {
        const bIm = t >= 0.90 && t < 0.97 ? bodySq : body;
        Nest.light.draw(ctx, bIm, px, top, 1, aMul);
        if (t >= 0.68 && t < 0.90) {
          const q = (t - 0.68) / 0.22;
          Nest.light.draw(ctx, lemon, px + 2, Math.round(top - 13 * (1 - q * q)), 1, Math.min(1, q * 3) * aMul);
        } else if (t >= 0.90 && t < 0.97) {
          Nest.light.draw(ctx, lemon, px + 2, top + 1, 1, aMul);
        } else if (t >= 0.97) {
          const q = (t - 0.97) / 0.25;
          Nest.light.draw(ctx, lemon, px + 2, Math.round(top - 3 * Math.sin(Math.PI * q)), 1, aMul);
        }
      }
      drawRefillDust(ctx, plate.x + 2.5, pb, t, 0.44, aMul);
    }
  }

  function drawPlateExtra(ctx, plate) {
    const rf = plateRefills.get(plate);
    if (!rf || isSpecialPlate(rf.kind)) return;
    const offsets = [0.8, 2.3, 1.5];
    const im = Nest.img[pieceSprite(rf.kind)];
    for (let k = rf.added; k < rf.need; k++) {
      const t0 = 0.22 + k * 0.16;
      if (rf.t < t0 || rf.t >= t0 + 0.22) continue;
      const p = (rf.t - t0) / 0.22;
      const ry = lerp(plate.y - 5.5, plate.y - 0.6, p * p);
      const alpha = easeOut(p / 0.32);
      const ox = offsets[(rf.from + k) % offsets.length];
      Nest.light.draw(ctx, im, Math.round(plate.x + ox), Math.round(ry), 1, alpha);
    }
  }

  // 倒茶
  function drawJug(ctx, mug) {
    if (!mugFill || mugFill.t < 0 || mugFill.t > 1.48) return;
    const lt = mugFill.t;
    const prog = mugProgress();
    const pa = easeOut(lt / 0.22) * easeOut((1.48 - lt) / 0.28);
    if (pa <= 0.02) return;

    const mx = Math.round(mug.x + mug.ox), my = Math.round(mug.y + mug.oy);
    const flip = mx + 9 > 114;
    const jx = flip ? mx - 4 : mx + 1;
    const jy = my - 7;
    const sx = flip ? mx + 2 : mx + 1;

    if (lt >= 0.18 && lt <= 1.02) {
      const sIn = Math.min(1, (lt - 0.18) / 0.10);
      const sOut = Math.max(0, 1 - Math.max(0, lt - 0.90) / 0.12);
      const y0 = jy + 3;
      const y1 = Math.round(lerp(y0, my, sIn));
      const streamIm = Nest.img[`cocoa_stream_${Math.floor(Nest.clock * 20) % 2}`];
      const h = Math.max(1, y1 - y0 + 1);
      ctx.save();
      ctx.beginPath();
      ctx.rect(sx, y0, 1, h);
      ctx.clip();
      Nest.light.draw(ctx, streamIm, sx, y0, 1, 0.94 * sOut);
      ctx.restore();
    }

    const remain = Math.max(0, Math.min(1, 1 - prog));
    const jugIm = Nest.img[`cocoa_jug_${Math.round(remain * 4)}`];
    const litJug = Nest.light.lit(jugIm, jx + 4, jy + 3, 1);
    ctx.save();
    ctx.globalAlpha = pa;
    if (flip) { ctx.translate(jx + 8, jy); ctx.scale(-1, 1); }
    else ctx.translate(jx, jy);
    ctx.drawImage(litJug, 0, 0);
    ctx.restore();
  }

  function drawScoops(ctx) {
    for (const s of scoops) {
      const im = Nest.img[pieceSprite(s.kind)];
      Nest.light.draw(ctx, im, Math.round(s.x - 1.5), Math.round(s.y - 1.5));
    }
  }

  Nest.foodFx = {
    plateMax, pieceSprite,
    isPlateBusy, isSpecialRefill, isMugBusy, hasScoops,
    startPlateRefill, cancelPlate, startMugRefill, cancelMug,
    scoopToPaws, cancelScoops, update, drawMug, drawSpecialPlateRefill, drawPlateExtra, drawJug, drawScoops,
  };
})();

// 茶杯和点心盘
(() => {
  const { clamp, rnd } = Nest;
  const P = Nest.prop;
  const FX = Nest.foodFx;
  const C = Nest.cookie;
  const B = Nest.room.BOUNDS;
  const FOOD_KINDS = ['cookie', 'lemoncake', 'pudding'];
  const MUG_HOME = { x: 68, y: 40 };
  const PLATE_HOMES = {
    cookie:    { x: 73, y: 41 },
    lemoncake: { x: 42, y: 81 },
    pudding:   { x: 46, y: 70 },
  };
  const JIG_FRAMES = ['pudding_j1', 'pudding_2', 'pudding_j0', 'pudding_2'];
  const REFILL_HOUR = 7;
  const SHAKE_HOLD_SEC = 0.45;
  const SHAKE_MIN_DX = 6;

  const store = Nest.store('hollow.food');
  const curioPlaced = (id) => Nest.curio.isVisualPlaced(id);

  const mug = P.create('mug', 5, 4, MUG_HOME.x, MUG_HOME.y, {
    curioId: 'cocoa',
    level: 2,
    hidden: !curioPlaced('cocoa'),
    hasPos: curioPlaced('cocoa'),
  });

  const platesById = {};
  const plates = FOOD_KINDS.map((kind) => {
    const home = PLATE_HOMES[kind];
    const pl = P.create(`plate_${kind}`, 6, 3, home.x, home.y, {
      kind,
      cookies: FX.plateMax(kind),
      wobble: null,
      pushSlide: null,
      hidden: !curioPlaced(kind),
      hasPos: curioPlaced(kind),
    });
    platesById[kind] = pl;
    return pl;
  });
  const items = [mug, ...plates];

  const food = {
    mug,
    plates,
    plateByKind: (kind) => platesById[kind] || null,
    get plate() { return plates.find((p) => !p.hidden) || platesById.cookie; },
    floor: C.floor,
    refillDay: 0,
    get carry() { return C.getCarry(); },
    set carry(v) { C.setCarry(v); },
    get feedAt() { return C.getFeedAt(); },
    set feedAt(fn) { C.setFeedAt(fn); },
  };

  // 存档
  const save = () => {
    const savedPlates = {};
    const plateStumps = {};
    for (const pl of plates) {
      savedPlates[pl.kind] = [Math.round(pl.x), Math.round(pl.y), pl.cookies, pl.hasPos ? 1 : 0];
      if (pl.stumpSaved) plateStumps[pl.kind] = pl.stumpSaved;
    }
    store.save({
      mug: [Math.round(mug.x), Math.round(mug.y), mug.level, mug.hasPos ? 1 : 0],
      plates: savedPlates,
      mugStump: mug.stumpSaved || null,
      plateStumps,
      floor: C.serialize(),
      refillDay: food.refillDay,
    });
  };
  food.save = save;
  C.setSave(save);

  const saved = store.load();
  if (saved && typeof saved === 'object') {
    if (Array.isArray(saved.mug)) {
      const [mx, my, ml, mHas] = saved.mug;
      if (Number.isFinite(+mx) && Number.isFinite(+my)) { mug.x = +mx; mug.y = +my; mug.hasPos = mHas == null ? true : !!mHas; }
      if (Number.isFinite(+ml)) mug.level = clamp(Math.round(+ml), 0, 2);
      if (saved.mugStump && Number.isFinite(+saved.mugStump.x)) mug.stumpSaved = saved.mugStump;
    }
    if (saved.plates && typeof saved.plates === 'object') {
      for (const pl of plates) {
        const entry = saved.plates[pl.kind];
        if (Array.isArray(entry)) {
          const [px, py, pc, pHas] = entry;
          if (Number.isFinite(+px) && Number.isFinite(+py)) { pl.x = +px; pl.y = +py; pl.hasPos = pHas == null ? true : !!pHas; }
          if (Number.isFinite(+pc)) pl.cookies = clamp(Math.round(+pc), 0, FX.plateMax(pl.kind));
        }
        const st = saved.plateStumps && saved.plateStumps[pl.kind];
        if (st && Number.isFinite(+st.x)) pl.stumpSaved = st;
      }
    } else if (Array.isArray(saved.plate)) {
      const [px, py, pc, pKind] = saved.plate;
      const oldKind = FOOD_KINDS.includes(pKind) ? pKind : Nest.curio.activeFood();
      const pl = platesById[oldKind];
      if (pl) {
        if (Number.isFinite(+px) && Number.isFinite(+py)) { pl.x = +px; pl.y = +py; pl.hasPos = true; }
        if (Number.isFinite(+pc)) pl.cookies = clamp(Math.round(+pc), 0, FX.plateMax(oldKind));
        if (saved.plateStump && Number.isFinite(+saved.plateStump.x)) pl.stumpSaved = saved.plateStump;
      }
    }
    for (const it of items) P.clampSaved(it);
    C.loadSaved(saved.floor);
    food.refillDay = Number.isFinite(+saved.refillDay) ? +saved.refillDay : 0;
  }

  function roomObstacles(exclude) {
    const out = [];
    const add = (o) => {
      if (!o || o === exclude || o.state !== 'rest') return;
      out.push({ x0: o.x, y0: o.y, x1: o.x + o.w, y1: o.bottom() });
    };
    if (!mug.hidden) add(mug);
    for (const pl of plates) if (!pl.hidden) add(pl);
    if (Nest.gramo.isPlaced()) add(Nest.gramo.item);
    if (Nest.book.isPlaced()) add(Nest.book.item);
    if (Nest.camera.isPlaced()) add(Nest.camera.item);
    if (Nest.room.isHome()) {
      for (const e of Nest.plants.items()) if (e.placed()) add(e.item);
    }
    return out;
  }

  function hasOverlap(x, y, w, h, obs, pad = 0) {
    for (const o of obs) {
      if (x < o.x1 + pad && x + w + pad > o.x0 && y < o.y1 + pad && y + h + pad > o.y0) return true;
    }
    return false;
  }

  // 找空位
  function placeFreeSpot(it) {
    const obs = roomObstacles(it);
    const elev = P.surfaceYAt(it.x + it.w / 2, it.bottom(), true, it);
    const pad = elev != null ? 0 : 1;
    if (!hasOverlap(it.x, it.y, it.w, it.h, obs, pad)) return;

    if (elev != null) {
      let minX = B.wallL, maxX = B.wallR - it.w;
      if (elev === B.cabinet.top) { minX = 67; maxX = B.cabinet.x1 - it.w; }
      else if (elev === B.shelf.top) { minX = B.shelf.x0; maxX = B.shelf.x1 - it.w; }
      else if (elev === B.winSill.top) { minX = B.winSill.x0; maxX = B.winSill.x1 - it.w; }
      else if (elev === B.stumpTop.top) { minX = B.stumpTop.x0; maxX = B.stumpTop.x1 - it.w; }
      const y = elev - it.h;
      let bestX = null, bestD = Infinity;
      for (let x = Math.ceil(minX); x <= Math.floor(maxX); x++) {
        if (!hasOverlap(x, y, it.w, it.h, obs, 0)) {
          const d = Math.abs(x - it.x);
          if (d < bestD) { bestD = d; bestX = x; }
        }
      }
      if (bestX != null) {
        it.x = bestX;
        it.y = y;
        return;
      }
    }

    const refX = it.x;
    const refBot = elev != null ? B.floorDef : clamp(it.bottom(), B.floorMin, B.floorMax);
    let best = null;
    for (let bot = B.floorMin; bot <= B.floorMax; bot += 2) {
      for (let x = B.wallL; x <= B.wallR - it.w; x += 2) {
        if (bot < P.floorMinAt(x + it.w / 2, it.w / 2)) continue;
        const y = bot - it.h;
        if (hasOverlap(x, y, it.w, it.h, obs, 1)) continue;
        const d = Math.hypot(x - refX, bot - refBot);
        if (!best || d < best.d) best = { x, y, d };
      }
    }
    if (best) {
      it.x = best.x;
      it.y = best.y;
    }
  }

  function plateSpriteKey(pl, outlined) {
    const suf = outlined ? '_o' : '';
    if (pl.cookies <= 0) return `plate_0${suf}`;
    if (pl.kind === 'lemoncake') return `lemoncake_${clamp(pl.cookies, 1, 2)}${suf}`;
    if (pl.kind === 'pudding') {
      if (pl.wobble && pl.cookies >= 2) {
        return `${JIG_FRAMES[Math.floor(pl.wobble.t / 0.1) % 4]}${suf}`;
      }
      return `pudding_${clamp(pl.cookies, 1, 2)}${suf}`;
    }
    return `plate_${clamp(pl.cookies, 0, 3)}${suf}`;
  }

  // 图鉴收放
  Nest.on('curioVisual', (id, on, opts) => {
    if (id === 'cocoa') {
      if (!on) {
        if (mug.hidden) return;
        if (Nest.hand.holding && Nest.hand.holding.item === mug) Nest.hand.holding = null;
        FX.cancelMug(mug, null, false);
        const outlined = food.onFloor(mug);
        const key = `cocoa_${mug.level}${outlined ? '_o' : ''}`;
        const im = Nest.img[key];
        const rx = Math.round(mug.x) - (outlined ? 1 : 0);
        const ry = Math.round(mug.y) - (outlined ? 1 : 0);
        if (!(opts && opts.instant)) {
          Nest.placeFx.spawnVanish(key, rx, ry, im ? im.width : mug.w, im ? im.height : mug.h, P.onWinSill(mug));
        }
        mug.hidden = true;
        mug.state = 'rest';
        mug.dropAnim = null;
        P.still(mug);
        Nest.emit('foodTaken', mug, true);
        return;
      }
      if (Nest.hand.holding && Nest.hand.holding.item === mug) Nest.hand.holding = null;
      FX.cancelMug(mug, null, false);
      mug.hidden = false;
      mug.state = 'rest';
      P.still(mug);
      if (!mug.hasPos) {
        mug.x = MUG_HOME.x;
        mug.y = MUG_HOME.y;
      }
      P.clampSaved(mug);
      placeFreeSpot(mug);
      mug.hasPos = true;
      if (!(opts && opts.instant)) Nest.placeFx.startDrop(mug);
      save();
      return;
    }

    if (!FOOD_KINDS.includes(id)) return;
    const pl = platesById[id];
    if (!pl) return;
    if (!on) {
      if (pl.hidden) return;
      if (Nest.hand.holding && Nest.hand.holding.item === pl) Nest.hand.holding = null;
      pl.slide = null;
      pl.pushSlide = null;
      pl.wobble = null;
      FX.cancelPlate(pl, null, false);
      const outlined = food.onFloor(pl);
      const key = plateSpriteKey(pl, outlined);
      const im = Nest.img[key];
      const rx = Math.round(pl.x) - (outlined ? 1 : 0);
      const ry = Math.round(pl.bottom() + (outlined ? 1 : 0) - (im ? im.height : pl.h));
      if (!(opts && opts.instant)) {
        Nest.placeFx.spawnVanish(key, rx, ry, im ? im.width : pl.w, im ? im.height : pl.h, P.onWinSill(pl));
      }
      pl.hidden = true;
      pl.state = 'rest';
      pl.dropAnim = null;
      P.still(pl);
      Nest.emit('foodTaken', pl, true);
      return;
    }
    if (Nest.hand.holding && Nest.hand.holding.item === pl) Nest.hand.holding = null;
    pl.slide = null;
    pl.pushSlide = null;
    pl.wobble = null;
    FX.cancelPlate(pl, null, false);
    pl.hidden = false;
    pl.state = 'rest';
    P.still(pl);
    if (!pl.hasPos) {
      const home = PLATE_HOMES[id];
      pl.x = home.x;
      pl.y = home.y;
    }
    P.clampSaved(pl);
    placeFreeSpot(pl);
    pl.hasPos = true;
    if (!(opts && opts.instant)) Nest.placeFx.startDrop(pl);
    save();
  });

  // 吃喝接口
  food.isMugPlaced = () => !mug.hidden;
  food.isPlatePlaced = (pl) => !!(pl && !pl.hidden);
  food.refillMug = (delay = 0) => !mug.hidden && FX.startMugRefill(mug, delay);
  food.refillPlate = (pl = null, opts = null) => {
    const auto = !!(opts && opts.auto);
    if (pl) {
      const ok = !pl.hidden && FX.startPlateRefill(pl, save);
      if (ok) Nest.emit('plateRefilled', pl, { auto });
      return ok;
    }
    let any = false;
    for (const p of plates) {
      if (!p.hidden && FX.startPlateRefill(p, save)) {
        any = true;
        Nest.emit('plateRefilled', p, { auto });
      }
    }
    return any;
  };
  food.refill = (opts = null) => {
    const started = food.refillPlate(null, opts);
    if (!mug.hidden) FX.startMugRefill(mug, started ? 0.55 : 0);
  };
  food.jigglePudding = (dur = 0.80, pl = null) => {
    const target = pl || platesById.pudding;
    if (!target || target.hidden || target.kind !== 'pudding' || target.cookies < 2) return false;
    target.wobble = { t: 0, dur };
    return true;
  };

  food.takeOne = (pl = null) => {
    const target = pl || food.plate;
    if (!target || target.hidden || target.cookies <= 0) return false;
    target.cookies--;
    target.wobble = null;
    target.hop = 0.10;
    save();
    return true;
  };

  food.sipOnce = () => {
    if (mug.hidden || mug.level <= 0) return false;
    mug.level--;
    mug.hop = 0.09;
    Nest.fx.droplet(mug.x + 2, mug.y);
    save();
    return true;
  };

  food.onFloor = (it) => !!it && !it.hidden && it.state === 'rest' && it.bottom() >= B.floorMin - 2;
  food.plateReady = (pl = null) => {
    if (pl) return !pl.hidden && pl.cookies > 0 && food.onFloor(pl) && !FX.isPlateBusy(pl);
    return plates.some((p) => !p.hidden && p.cookies > 0 && food.onFloor(p) && !FX.isPlateBusy(p));
  };
  food.nearestPlate = (x, y) => plates
    .filter((p) => food.plateReady(p))
    .sort((a, b) => Math.hypot(a.x + a.w / 2 - x, a.bottom() - y) - Math.hypot(b.x + b.w / 2 - x, b.bottom() - y))[0] || null;
  food.nearestFloorPlate = (x, y, maxDx = 18, maxDy = 10) => plates
    .filter((p) => food.onFloor(p) && Math.abs(p.x + p.w / 2 - x) < maxDx && Math.abs(p.bottom() - y) < maxDy)
    .sort((a, b) => Math.hypot(a.x + a.w / 2 - x, a.bottom() - y) - Math.hypot(b.x + b.w / 2 - x, b.bottom() - y))[0] || null;
  food.mugReady = () => !mug.hidden && mug.level > 0 && food.onFloor(mug) && !FX.isMugBusy();
  food.floorCookie = C.floorCookie;
  food.canEat = () => food.plateReady() || !!C.floorCookie();
  food.takeCarry = C.takeCarry;
  food.eatFloor = C.eatFloor;
  food.scoopToPaws = (x, y, targetFn, kind = 'cookie') => FX.scoopToPaws(x, y, targetFn, 0.20, kind);
  food.cookieHandles = C.handles;
  food.release = C.release;
  food.cancelCarry = C.cancelCarry;
  food.drawCarry = C.drawCarry;

  food.pushPlate = (dir, dist = 4, dur = 0.30, pl = null) => {
    const target = pl || food.plate;
    if (!target || target.hidden || !food.onFloor(target) || FX.isPlateBusy(target)) return false;
    const x1 = clamp(target.x + dir * dist, B.wallL, B.wallR - target.w);
    target.pushSlide = { x0: target.x, x1, t: 0, dur };
    return true;
  };

  // 拖拽和点喂
  const shake = { item: null, last: 0, dir: 0, t: 0, n: 0 };
  food.handles = items.map((it) => P.handle(it, {
    canHit: () => (it === mug ? (!mug.hidden && !FX.isMugBusy()) : (!it.hidden && !FX.isPlateBusy(it))),
    onPickUp() {
      if (it === mug) {
        FX.cancelMug(mug, save);
      } else {
        it.pushSlide = null;
        it.wobble = null;
        FX.cancelPlate(it, save);
        shake.item = it; shake.last = Nest.hand.x; shake.dir = 0; shake.n = 0; shake.t = Nest.clock;
      }
      Nest.emit('foodTaken', it, false);
    },
    onThrow(vx, vy) { it.floorY = P.drop(it, vx, vy); },
    onPoke() {
      if (it === mug) {
        if (mug.hidden || FX.isMugBusy()) return;
        if (mug.level <= 0) return food.refillMug();
        it.hop = 0.12;
        return;
      }
      if (it.hidden || FX.isPlateBusy(it)) return;
      if (it.cookies <= 0) return food.refillPlate(it);
      const kind = it.kind || 'cookie';
      food.takeOne(it);
      food.carry = { x: it.x + 2.5, y: it.y + 0.5, kind };
    },
  }));

  let steamT = 0.4;

  // 物理参数
  function mugPhysics() {
    const lv = mug.level;
    return {
      grav: lv === 2 ? 370 : lv === 1 ? 325 : 270,
      airDrag: 0.22,
      wallBounce: 0.24,
      floorBounce: lv === 2 ? 0 : lv === 1 ? 0.16 : 0.36,
      rugBounce: 0,
      hitMin: lv === 1 ? 95 : 40,
      vxKeep: lv === 0 ? 0.35 : 0.20,
      maxBounces: lv === 2 ? 0 : lv === 1 ? 1 : 2,
      hop: lv === 0 ? 0.08 : 0,
      sink: lv === 2 ? 1.15 : lv === 1 ? 0.90 : 0.65,
      rugSink: lv > 0 ? 1.25 : 0.90,
      dust: 1,
      onImpact(hitVy, onRug) {
        if (mug.level <= 0) return;
        const cx = mug.x + mug.w / 2;
        const n = onRug ? (hitVy > 105 ? 1 : 0) : (hitVy > 95 ? 2 : hitVy > 55 ? 1 : 0);
        for (let i = 0; i < n; i++) Nest.fx.droplet(cx + rnd(-1.0, 1.0), mug.y);
      },
      onSettle() {
        mug.hasPos = true;
        if (food.onFloor(mug)) Nest.emit('mugPlaced', mug);
        save();
      },
    };
  }

  function platePhysics(pl) {
    return {
      grav: 275,
      airDrag: 0.30,
      wallBounce: 0.32,
      floorBounce: 0.32,
      rugBounce: 0,
      hitMin: 50,
      vxKeep: 0.32,
      maxBounces: 1,
      hop: 0.07,
      sink: 0.45,
      rugSink: 0.85,
      dust: 1,
      onImpact(hitVy, onRug) {
        if (pl.cookies <= 0 || hitVy <= (onRug ? 115 : 68)) return;
        Nest.fx.crumb(pl.x + pl.w / 2, pl.y, pl.bottom(), 1, pl.kind || 'crumb');
      },
      onSettle() {
        pl.hasPos = true;
        if (food.onFloor(pl)) Nest.emit('platePlaced', pl);
        save();
      },
    };
  }
  const plateMats = new Map(plates.map((pl) => [pl, platePhysics(pl)]));

  function updateItems(dt) {
    if (!mug.hidden) {
      Nest.placeFx.updateDrop(mug, dt);
      P.stepBody(mug, dt, mugPhysics());
      if (mug.level > 0 && mug.state === 'rest' && !FX.isMugBusy()) {
        steamT -= dt;
        if (steamT <= 0) {
          steamT = mug.level === 2 ? rnd(0.80, 1.25) : rnd(1.25, 1.75);
          const layer = P.onWinSill(mug) ? 'sill' : food.onFloor(mug) ? 'front' : 'back';
          Nest.fx.wisp(mug.x + 2.5 + rnd(-0.5, 0.5), mug.y, mug.level === 2 ? 0.72 : 0.48, layer);
        }
      }
    }

    for (const pl of plates) {
      if (pl.hidden) continue;
      Nest.placeFx.updateDrop(pl, dt);
      if (pl.wobble) {
        pl.wobble.t += dt;
        if (pl.wobble.t >= pl.wobble.dur) pl.wobble = null;
      }
      P.stepBody(pl, dt, plateMats.get(pl));
      if (pl.pushSlide) {
        if (pl.state !== 'rest') {
          pl.pushSlide = null;
        } else {
          pl.pushSlide.t += dt;
          const p = Nest.easeIO(pl.pushSlide.t / pl.pushSlide.dur);
          pl.x = Nest.lerp(pl.pushSlide.x0, pl.pushSlide.x1, p);
          if (pl.pushSlide.t >= pl.pushSlide.dur) {
            pl.x = pl.pushSlide.x1;
            pl.pushSlide = null;
            pl.hasPos = true;
            save();
          }
        }
      }
    }
  }

  function updateShake() {
    const held = plates.find((pl) => !pl.hidden && pl.state === 'held');
    if (!held || shake.item !== held || Nest.clock - shake.t < SHAKE_HOLD_SEC) return;
    const x = Nest.hand.x, d = x - shake.last;
    if (Math.abs(d) < SHAKE_MIN_DX) return;
    const dir = Math.sign(d);
    shake.last = x;
    if (dir === shake.dir) return;
    const turned = shake.dir !== 0;
    shake.dir = dir;
    if (!turned) return;
    shake.n++;
    const kind = held.kind || 'cookie';
    if (food.takeOne(held)) C.add(held.x + 2.5, held.y + 1, rnd(-16, 16), -14, false, kind);
  }

  function checkDailyRefill() {
    const day = Nest.todayKey();
    const still = (mug.hidden || mug.state === 'rest') && plates.every((pl) => pl.hidden || pl.state === 'rest');
    if (day !== food.refillDay && Nest.minutes() >= REFILL_HOUR * 60 && still) {
      food.refillDay = day;
      food.refill({ auto: true });
    }
  }

  food.update = (dt) => {
    const hand = Nest.hand;
    FX.update(dt, mug, save);
    updateItems(dt);
    updateShake();
    C.update(dt, hand);
    checkDailyRefill();
  };

  food.drawables = () => {
    const list = [];
    for (const pl of plates) {
      if (pl.hidden) continue;
      const behind = P.onWinSill(pl);
      const onFlr = food.onFloor(pl);
      const dr = Nest.placeFx.dropOffset(pl);
      list.push(P.shadowDrawable(pl, 5, onFlr, dr.alpha));
      list.push({
        y: P.layerY(pl),
        behindCurtain: behind,
        draw: (ctx) => {
          if (FX.isSpecialRefill(pl)) {
            FX.drawSpecialPlateRefill(ctx, pl, onFlr, dr);
            return;
          }
          const key = plateSpriteKey(pl, onFlr);
          const im = Nest.img[key];
          if (im) {
            const hopDy = pl.hop > 0.04 ? -1 : 0;
            const rx = Math.round(pl.x + pl.ox) - (onFlr ? 1 : 0);
            const ry = Math.round(pl.bottom() + (onFlr ? 1 : 0) - im.height + pl.oy + hopDy + dr.dy);
            Nest.light.draw(ctx, im, rx, ry, 1, dr.alpha);
            Nest.placeFx.drawDropFx(ctx, pl, rx, ry - dr.dy, im.width, im.height);
          }
          FX.drawPlateExtra(ctx, pl);
        },
      });
    }
    if (!mug.hidden) {
      const mugBehind = P.onWinSill(mug);
      const mugFloor = food.onFloor(mug);
      const mugDr = Nest.placeFx.dropOffset(mug);
      list.push(P.shadowDrawable(mug, 4, mugFloor, mugDr.alpha));
      list.push({
        y: P.layerY(mug),
        behindCurtain: mugBehind,
        draw: (ctx) => { FX.drawMug(ctx, mug, mugFloor); },
      });
      if (FX.isMugBusy()) {
        list.push({
          y: P.layerY(mug) + 0.1,
          behindCurtain: mugBehind,
          draw: (ctx) => { FX.drawJug(ctx, mug); },
        });
      }
    }
    list.push(...C.drawables());
    if (FX.hasScoops()) {
      list.push({ y: Nest.fox.layerY() + 0.2, behindCurtain: false, draw: (ctx) => FX.drawScoops(ctx) });
    }
    return list;
  };

  Nest.food = food;
})();
