(() => {
  const CLICK_FADE = 0.25;
  const MUSH_FADE = 0.40;
  const THEME_FADE = 0.42;
  const CAB_FADE_SEC = 0.22;
  const DATE_CHECK_SEC = 30;
  const MASK_X = 3, MASK_Y = 3;

  // 区域
  const TREE = { x0: 86, x1: 116, y0: 8, y1: 56 };
  const BOOKSHELF = { x0: 81, x1: 118, y0: 11, y1: 62 };
  const CURTAIN = { x0: 4, x1: 46, y0: 4, y1: 48 };
  const GH = { x0: 54, x1: 67, y0: 32, y1: 44 };
  const LAMP = { x0: 55, x1: 66, y0: 32, y1: 43 };
  const MUSH_R = { x0: 33, x1: 43, y0: 74, y1: 82 };
  const MUSH_L = { x0: 6, x1: 14, y0: 76, y1: 82 };
  const TENT = { x0: 8, x1: 39, y0: 52, y1: 81 };
  const STUMP_SCARF = { x0: 15, x1: 31, y0: 76, y1: 83 };
  const CABINET = { x0: 52, x1: 79, y0: 46, y1: 60 };
  const GLASS = { x0: 10, y0: 10, x1: 40, y1: 40 };

  const BOUNDS = {
    wallL: 6, wallR: 114, ceil: 5,
    stumpX: 43,
    floorMin: 70, floorStump: 82, floorDef: 80, floorMax: 84,
    shelf: { x0: 54, x1: 78, top: 19 },
    bookshelfTop: { x0: 81, x1: 119, top: 11 },
    winSill: { x0: 11, x1: 38, top: 42 },
    cabinet: { x0: 52, x1: 79, top: 44 },
    cabSlot: { x0: 54, x1: 65, y0: 48, y1: 58, top: 58, xMin: 55, xMax: 56 },
    stumpTop: { x0: 13, x1: 33, top: 61 },
    rug: { x0: 45, x1: 83, y: 80 },
  };
  const SPOT = {
    bed: { x: 23, y: 80 },
    stumpEntry: { x: 39, y: 81 },
    stumpTop: { x: 23, y: 61 },
    winSill: { x: 22, y: 42 },
    mush: { x: 47, y: 81 },
    rug: { x: 62, y: 80 },
    cabinet: { x: 68, y: 70 },
    tree: { x: 84, y: 72 },
    window: { x: 45, y: 74 },
  };

  const STOPS = [
    [0, 'night'], [5.5, 'night'], [6.8, 'dusk'], [8.2, 'day'],
    [16.5, 'day'], [18.0, 'dusk'], [19.8, 'night'],
  ];
  function skyBlend(h) {
    h = ((h % 24) + 24) % 24;
    let i = STOPS.length - 1;
    for (let j = 0; j < STOPS.length; j++) if (h >= STOPS[j][0]) i = j;
    const [h0, a] = STOPS[i];
    const [h1, b] = STOPS[(i + 1) % STOPS.length];
    const span = (h1 - h0 + 24) % 24;
    const t = span ? ((h - h0 + 24) % 24) / span : 0;
    const k = a === b ? 0 : Nest.easeIO(t);
    return { a, b, k };
  }

  const inside = (r, x, y) => x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1;
  const autoTheme = (d = new Date()) => {
    const m = d.getMonth() + 1, day = d.getDate();
    return (m === 12 || (m === 1 && day <= 6)) ? 'xmas' : 'home';
  };
  const imgName = (time, st) => (st.theme === 'home'
    ? `home_${time}_${st.treeOn ? 'on' : 'off'}_${st.curt}_${st.mushBright ? 'bright' : 'dim'}_${st.ghOn ? 'lamp' : 'dark'}`
    : `room_${time}_${st.treeOn ? 'on' : 'off'}_${st.curt}_${st.mushBright ? 'bright' : 'dim'}`);
  const moveToward = (cur, target, step) => (cur < target ? Math.min(target, cur + step) : Math.max(target, cur - step));

  function curtainOpenW(y) {
    return y < 22 ? 8 : Math.max(4, 8 - Math.floor((y - 22) / 6));
  }
  function isExposedGlass(x, y) {
    if (x < GLASS.x0 || x >= GLASS.x1 || y < GLASS.y0 || y >= GLASS.y1) return false;
    if (x === 24 || x === 25 || y === 24 || y === 25) return false;
    const cw = curtainOpenW(y);
    return x >= 5 + cw && x <= 44 - cw;
  }

  const store = Nest.store('hollow.room');
  const saved = store.load() || {};
  const urlTheme = new URLSearchParams(location.search).get('theme');
  const initTree = saved.treeOn !== false;
  const initCurt = saved.curt === 'closed' ? 'closed' : 'open';
  const initMush = saved.mushBright !== false;
  const initGh = saved.ghOn !== false;
  const initAuto = saved.auto !== false;
  const initTheme = (urlTheme === 'home' || urlTheme === 'xmas')
    ? urlTheme
    : (initAuto ? autoTheme() : (saved.theme === 'xmas' ? 'xmas' : 'home'));

  const room = {
    time: 'night',
    blend: { a: 'night', b: 'night', k: 0 },
    fade: 1, fadeDur: 1,
    treeK: initTree ? 1 : 0,
    openK: initCurt === 'open' ? 1 : 0,
    mushK: initMush ? 1 : 0,
    ghK: initGh ? 1 : 0,
    treeOn: initTree,
    curt: initCurt,
    mushBright: initMush,
    ghOn: initGh,
    auto: initAuto,
    theme: initTheme,
    cabinet: false,
    cabFade: 0,
    SPOT, BOUNDS, GLASS, GH, CABINET, isExposedGlass, autoTheme,
  };
  const save = () => store.save({
    treeOn: room.treeOn,
    curt: room.curt,
    mushBright: room.mushBright,
    ghOn: room.ghOn,
    auto: room.auto,
    theme: room.theme,
  });

  room.isHome = () => room.theme === 'home';
  room.isXmas = () => room.theme !== 'home';
  room.night = () => room.time === 'night';
  room.daylight = () => room.time !== 'night';
  room.darkness = () => {
    const { a, b, k } = room.blend;
    const w = (t) => (t === 'night' ? 1 : t === 'dusk' ? 0.45 : 0);
    return w(a) + (w(b) - w(a)) * k;
  };
  room.ghGlow = () => {
    const { a, b, k } = room.blend;
    const w = (t) => (t === 'night' ? 1 : t === 'dusk' ? 0.55 : 0.25);
    return (w(a) + (w(b) - w(a)) * k) * room.ghK;
  };

  function makeLayer() {
    const cv = document.createElement('canvas');
    cv.width = 120; cv.height = 90;
    const c = cv.getContext('2d');
    c.imageSmoothingEnabled = false;
    return { cv, ctx: c };
  }

  // 缓存层
  const prevBuf = makeLayer();
  const nextBuf = makeLayer();
  const closedBuf = makeLayer();
  const sillBuf = makeLayer();
  let hasPrev = false;
  let prevOpen = initCurt === 'open' ? 1 : 0;
  let prevTree = initTree ? 1 : 0;
  let prevMush = initMush ? 1 : 0;
  let prevGh = initGh ? 1 : 0;
  let dateCheckT = 0;

  function drawBase(ctx, st) {
    const { a, b, k } = room.blend;
    ctx.drawImage(Nest.img[imgName(a, st)], 0, 0);
    if (a !== b && k > 0) {
      ctx.globalAlpha = k;
      ctx.drawImage(Nest.img[imgName(b, st)], 0, 0);
      ctx.globalAlpha = 1;
    }
    if (st.curt === 'open' && Nest.sky) Nest.sky.draw(ctx, Nest.minutes() / 60, Nest.clock, st.theme);
  }

  function snapshot(before) {
    const curOpen = room.openK;
    const curTree = room.treeK;
    const curMush = room.mushK;
    const curGh = room.ghK;
    if (!Nest.img[imgName(room.blend.a, before)]) {
      hasPrev = false;
      prevOpen = curOpen;
      prevTree = curTree;
      prevMush = curMush;
      prevGh = curGh;
      return;
    }
    if (room.fade < 1 && hasPrev) {
      drawBase(nextBuf.ctx, before);
      prevBuf.ctx.globalAlpha = room.fade;
      prevBuf.ctx.drawImage(nextBuf.cv, 0, 0);
      prevBuf.ctx.globalAlpha = 1;
    } else {
      drawBase(prevBuf.ctx, before);
    }
    prevOpen = curOpen;
    prevTree = curTree;
    prevMush = curMush;
    prevGh = curGh;
    hasPrev = true;
  }

  function change(apply, dur) {
    const before = {
      theme: room.theme,
      treeOn: room.treeOn,
      curt: room.curt,
      mushBright: room.mushBright,
      ghOn: room.ghOn,
    };
    apply();
    if (
      before.theme === room.theme
      && before.treeOn === room.treeOn
      && before.curt === room.curt
      && before.mushBright === room.mushBright
      && before.ghOn === room.ghOn
    ) return;
    const rem = room.fade < 1 ? (1 - room.fade) * room.fadeDur : 0;
    snapshot(before);
    room.fade = 0;
    room.fadeDur = Math.max(dur, rem);
  }

  room.setTheme = (theme, opts = null) => {
    const next = theme === 'xmas' ? 'xmas' : 'home';
    const instant = !!(opts && opts.instant);
    const keepAuto = !!(opts && opts.keepAuto);
    const nextAuto = keepAuto ? room.auto : false;
    const changed = next !== room.theme || nextAuto !== room.auto;
    if (!changed) return;
    if (instant) {
      room.auto = nextAuto;
      room.theme = next;
      room.fade = 1;
      hasPrev = false;
    } else {
      change(() => {
        room.auto = nextAuto;
        room.theme = next;
      }, THEME_FADE);
    }
    if (!opts || opts.save !== false) save();
    Nest.emit('roomTheme', room.theme, room.auto, { auto: keepAuto, instant });
  };

  room.setAuto = (on) => {
    const nextAuto = !!on;
    const nextTheme = nextAuto ? autoTheme() : room.theme;
    if (nextAuto === room.auto && nextTheme === room.theme) return;
    if (nextTheme === room.theme) {
      room.auto = nextAuto;
    } else {
      change(() => {
        room.auto = nextAuto;
        room.theme = nextTheme;
      }, THEME_FADE);
    }
    save();
    Nest.emit('roomTheme', room.theme, room.auto, { auto: false, instant: false });
  };

  room.setMush = (bright) => {
    if (bright === room.mushBright) return;
    change(() => { room.mushBright = bright; }, MUSH_FADE);
    save();
    Nest.emit('mush', bright);
  };

  room.setTree = (on) => {
    if (on === room.treeOn) return;
    change(() => { room.treeOn = on; }, CLICK_FADE);
    save();
    Nest.emit('tree', on);
  };

  room.setCurtain = (curt) => {
    if (curt === room.curt) return;
    change(() => { room.curt = curt; }, CLICK_FADE);
    save();
    Nest.emit('curtain', curt);
  };

  room.setGh = (on) => {
    if (on === room.ghOn) return;
    if (room.isHome()) {
      change(() => { room.ghOn = on; }, CLICK_FADE);
    } else {
      room.ghOn = on;
    }
    save();
    Nest.emit('gingerbread', on);
  };

  room.setCabinet = (open, instant = false) => {
    room.cabinet = !!open;
    if (instant) room.cabFade = room.cabinet ? 1 : 0;
  };
  room.onHotspot = (x, y) => inside(CABINET, x, y) || (room.isHome() && Nest.notes.hit(x, y) >= 0);

  room.update = (dt) => {
    room.blend = skyBlend(Nest.minutes() / 60);
    room.time = room.blend.k < 0.5 ? room.blend.a : room.blend.b;
    if (room.fade < 1) room.fade = Math.min(1, room.fade + dt / room.fadeDur);
    const fading = room.fade < 1 && hasPrev;
    const f = fading ? room.fade : 1;
    if (!fading) hasPrev = false;

    if (room.auto && !urlTheme) {
      dateCheckT += dt;
      if (dateCheckT >= DATE_CHECK_SEC) {
        dateCheckT = 0;
        const target = autoTheme();
        if (target !== room.theme) room.setTheme(target, { keepAuto: true, save: false });
      }
    }

    const targetTree = room.treeOn ? 1 : 0;
    const targetOpen = room.curt === 'open' ? 1 : 0;
    const targetMush = room.mushBright ? 1 : 0;
    const targetGh = room.ghOn ? 1 : 0;
    room.treeK = fading ? prevTree + (targetTree - prevTree) * f : targetTree;
    room.openK = fading ? prevOpen + (targetOpen - prevOpen) * f : targetOpen;
    room.mushK = fading ? prevMush + (targetMush - prevMush) * f : targetMush;
    room.ghK = room.isHome()
      ? (fading ? prevGh + (targetGh - prevGh) * f : targetGh)
      : moveToward(room.ghK, targetGh, dt / CLICK_FADE);
    room.cabFade = moveToward(room.cabFade, room.cabinet ? 1 : 0, dt / CAB_FADE_SEC);
  };

  room.click = (x, y) => {
    if (room.isHome()) {
      if (Nest.notes.click(x, y)) return true;
      if (inside(BOOKSHELF, x, y)) { room.setTree(!room.treeOn); return true; }
      if (inside(CURTAIN, x, y)) { room.setCurtain(room.curt === 'open' ? 'closed' : 'open'); return true; }
      if (inside(LAMP, x, y)) { room.setGh(!room.ghOn); return true; }
      if (inside(CABINET, x, y)) {
        room.setCabinet(!room.cabinet);
        Nest.onCabinetToggle(room.cabinet);
        Nest.cabinetShow.onToggle(room.cabinet);
        return true;
      }
      if (inside(STUMP_SCARF, x, y)) { Nest.scarf.cycleStump(); return true; }
      if (inside(TENT, x, y)) { room.setMush(!room.mushBright); return true; }
      return false;
    }
    if (inside(TREE, x, y)) { room.setTree(!room.treeOn); return true; }
    if (inside(CURTAIN, x, y)) { room.setCurtain(room.curt === 'open' ? 'closed' : 'open'); return true; }
    if (inside(GH, x, y)) { room.setGh(!room.ghOn); return true; }
    if (inside(CABINET, x, y)) {
      room.setCabinet(!room.cabinet);
      Nest.onCabinetToggle(room.cabinet);
      Nest.cabinetShow.onToggle(room.cabinet);
      return true;
    }
    if (inside(MUSH_R, x, y) || inside(MUSH_L, x, y)) { room.setMush(!room.mushBright); return true; }
    if (inside(STUMP_SCARF, x, y)) { Nest.scarf.cycleStump(); return true; }
    return false;
  };

  room.draw = (ctx) => {
    ctx.globalAlpha = 1;
    if (room.fade < 1 && hasPrev) {
      ctx.drawImage(prevBuf.cv, 0, 0);
      drawBase(nextBuf.ctx, room);
      ctx.globalAlpha = room.fade;
      ctx.drawImage(nextBuf.cv, 0, 0);
      ctx.globalAlpha = 1;
    } else {
      drawBase(ctx, room);
    }

    const cabFade = Math.max(room.cabFade, Nest.mealShow ? Nest.mealShow.cabDoorFade() : 0);
    if (cabFade > 0.01) {
      Nest.light.draw(ctx, Nest.img[room.isHome() ? 'cab_open_home' : 'cab_open'], 54, 48, 1, cabFade);
    }

    // 围巾
    const sk = Nest.scarf;
    const sy = sk.POS.y - (sk.hop > 0.04 ? 1 : 0);
    Nest.light.draw(ctx, Nest.img[`stump_scarf_${sk.stump}`], sk.POS.x, sy, 1);

    // 便签
    if (room.isHome()) {
      Nest.notes.draw(ctx);
      return;
    }

    // 姜饼屋窗光
    if (room.ghK > 0.01) {
      ctx.globalAlpha = room.ghK * (0.65 + 0.35 * room.darkness());
      ctx.drawImage(Nest.img.gh_lit, 58, 39);
      ctx.globalAlpha = 1;
    }

    // 圣诞树灯
    if (room.treeK > 0) {
      const ph = (Nest.clock * 0.85) % 3;
      const i0 = Math.floor(ph);
      const i1 = (i0 + 1) % 3;
      const k = ph - i0;
      ctx.globalAlpha = room.treeK * (1 - k);
      ctx.drawImage(Nest.img[`tree_lights_${i0}`], 87, 17);
      ctx.globalAlpha = room.treeK * k;
      ctx.drawImage(Nest.img[`tree_lights_${i1}`], 87, 17);
      ctx.globalAlpha = room.treeK * 0.90;
      ctx.drawImage(Nest.img.tree_star0, 99, 9);
      ctx.globalAlpha = room.treeK * ((Math.sin(Nest.clock * 2.2) + 1) * 0.36);
      ctx.drawImage(Nest.img.tree_star1, 99, 9);
      ctx.globalAlpha = 1;
    }
  };

  // 窗帘遮罩
  room.drawBehindCurtain = (ctx, drawFn) => {
    const vis = room.openK;
    if (vis <= 0.005) return;
    const sctx = sillBuf.ctx;
    sctx.globalCompositeOperation = 'source-over';
    sctx.globalAlpha = 1;
    sctx.clearRect(0, 0, 120, 90);
    drawFn(sctx);
    sctx.globalCompositeOperation = 'destination-out';
    sctx.drawImage(Nest.img[room.isHome() ? 'home_curtain_mask' : 'curtain_open_mask'], MASK_X, MASK_Y);
    const closedAlpha = 1 - vis;
    if (closedAlpha > 0.005) {
      drawBase(closedBuf.ctx, {
        theme: room.theme,
        treeOn: room.treeOn,
        curt: 'closed',
        mushBright: room.mushBright,
        ghOn: room.ghOn,
      });
      sctx.globalCompositeOperation = 'source-atop';
      sctx.globalAlpha = closedAlpha;
      sctx.drawImage(closedBuf.cv, 0, 0);
      sctx.globalAlpha = 1;
    }
    sctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(sillBuf.cv, 0, 0);
  };

  // 灯光光晕
  room.drawGlow = (ctx) => {
    const dark = room.darkness();
    if (room.isHome()) {
      if (room.mushK <= 0.01) return;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = (0.04 + 0.06 * dark + 0.008 * Math.sin(Nest.clock * 1.8)) * room.mushK;
      ctx.drawImage(Nest.img.glow_mush, -4, 50);
      ctx.restore();
      return;
    }
    const gh = room.ghGlow();
    if (room.mushK <= 0.01 && room.treeK <= 0.01 && gh <= 0.01) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    if (room.mushK > 0.01) {
      ctx.globalAlpha = (0.04 + 0.06 * dark + 0.008 * Math.sin(Nest.clock * 1.8)) * room.mushK;
      ctx.drawImage(Nest.img.glow_mush, 10, 50);
    }
    if (gh > 0.01) {
      ctx.globalAlpha = (0.04 + 0.09 * dark + 0.01 * Math.sin(Nest.clock * 2.0)) * room.ghK;
      ctx.drawImage(Nest.img.glow_gh, 41, 20);
    }
    if (room.treeK > 0.01) {
      ctx.globalAlpha = (0.04 + 0.085 * dark + 0.012 * Math.sin(Nest.clock * 2.2)) * room.treeK;
      ctx.drawImage(Nest.img.glow_star, 92, 2);
    }
    ctx.restore();
  };

  Nest.room = room;
})();

// 光点和松针
(() => {
  const { rnd } = Nest;
  const timer = { mote: 0.4, needle: rnd(30, 80) };
  const needles = [];

  Nest.on('roomTheme', (theme) => {
    if (theme === 'home') needles.length = 0;
  });

  function needlePos(n) {
    return {
      x: n.x + (n.rest ? 0 : Math.sin(n.ph) * 1.5),
      y: n.y,
    };
  }

  function scatter(n, px, py, floorY = 72) {
    const i = needles.indexOf(n);
    if (i < 0) return false;
    const p = needlePos(n);
    needles.splice(i, 1);
    Nest.fx.needleBits(px ?? p.x, py ?? p.y, floorY);
    return true;
  }

  function click(x, y) {
    for (let i = needles.length - 1; i >= 0; i--) {
      const n = needles[i];
      const p = needlePos(n);
      if (Math.abs(x - p.x) <= 4.5 && Math.abs(y - p.y) <= 4.5) {
        return scatter(n);
      }
    }
    return false;
  }

  function update(dt) {
    const R = Nest.room;
    if (R.mushBright && (timer.mote -= dt) <= 0) {
      timer.mote = rnd(1.2, 2.3);
      if (R.isHome()) {
        Nest.fx.spore(24 + rnd(-9, 9), 70 + rnd(-5, 5));
      } else {
        const mx = Math.random() < 0.7 ? 37 + rnd(-2, 3) : 10 + rnd(-1, 2);
        Nest.fx.spore(mx, 74);
      }
    }

    if (R.isHome()) {
      if (needles.length) needles.length = 0;
      return;
    }

    if ((timer.needle -= dt) <= 0) {
      timer.needle = rnd(40, 105);
      needles.push({ x: rnd(88, 112), y: rnd(28, 50), vy: 5.8, ph: rnd(0, 6.28), landY: rnd(66, 68), rest: 0, age: 0 });
    }
    for (let i = needles.length - 1; i >= 0; i--) {
      const n = needles[i];
      n.age = (n.age || 0) + dt;
      if (n.rest > 0) { if ((n.rest -= dt) <= 0) needles.splice(i, 1); continue; }
      n.y += n.vy * dt;
      n.ph += dt * 3;
      const ly = n.landY || 66;
      if (n.y >= ly) { n.y = ly; n.rest = rnd(6, 10); }
    }
  }

  function drawWindow(ctx) {
    for (const n of needles) {
      const p = needlePos(n);
      const x = Math.round(p.x) - 2;
      const y = Math.round(p.y) - 1;
      const fadeIn = Math.min(1, (n.age || 1) / 0.45);
      const fadeOut = n.rest > 0 && n.rest < 1 ? n.rest : 1;
      const frame = n.rest ? 'needle_0' : (Math.floor(n.age * 4) % 2 === 0 ? 'needle_0' : 'needle_1');
      Nest.light.draw(ctx, Nest.img[frame], x, y, 1, fadeIn * fadeOut);
    }
  }

  function spawnChaseNeedle(x, y = 44, vy = 6.67) {
    const n = { x: Nest.clamp(x, 82, 110), y, vy, ph: 0, landY: 67, rest: 0, age: 0 };
    needles.push(n);
    return n;
  }

  Nest.ambient = { update, drawWindow, spawnChaseNeedle, click, scatter };
})();
