// 围巾
(() => {
  const ORDER = ['plum', 'oat', 'red', 'blue'];
  const POS = { x: 15, y: 77 };
  const STYLES = {
    plum: { name: '梅子紫', fox: [[166, 82, 104], [110, 46, 66]] },
    oat:  { name: '暖燕麦', fox: [[222, 196, 154], [184, 74, 64]] },
    red:  { name: '圣诞红', fox: [[190, 68, 62], [130, 40, 38]] },
    blue: { name: '雾蓝灰', fox: [[110, 142, 173], [74, 102, 132]] },
  };
  const BASE_MAIN = [61, 111, 181];
  const BASE_SHADE = [44, 82, 138];

  const store = Nest.store('hollow.scarf');
  const todaySeed = Nest.todayKey;
  const hash01 = (seed, salt) => {
    const s = Math.sin(seed * 12.9898 + salt * 78.233) * 43758.5453;
    return s - Math.floor(s);
  };
  function dailyPair(seed) {
    const foxKey = ORDER[Math.floor(hash01(seed, 1) * ORDER.length)];
    const rest = ORDER.filter((k) => k !== foxKey);
    const stumpKey = rest[Math.floor(hash01(seed, 2) * rest.length)];
    return { fox: foxKey, stump: stumpKey };
  }

  const saved = store.load();
  const today = todaySeed();
  const init = (saved && saved.day === today && STYLES[saved.fox] && STYLES[saved.stump])
    ? { fox: saved.fox, stump: saved.stump, day: today }
    : { ...dailyPair(today), day: today };

  const scarf = {
    ORDER, POS, STYLES,
    fox: init.fox,
    stump: init.stump,
    day: init.day,
    hop: 0,
  };
  const save = () => store.save({ fox: scarf.fox, stump: scarf.stump, day: scarf.day });
  save();

  const cache = new Map();
  function recolor(im, key = scarf.fox) {
    if (!key || !STYLES[key]) return im;
    const ck = `${im.src}|${key}`;
    if (cache.has(ck)) return cache.get(ck);
    const cv = document.createElement('canvas');
    cv.width = im.width; cv.height = im.height;
    const ctx = cv.getContext('2d');
    ctx.drawImage(im, 0, 0);
    const id = ctx.getImageData(0, 0, im.width, im.height);
    const d = id.data;
    const [mCol, sCol] = STYLES[key].fox;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] === 0) continue;
      if (d[i] === BASE_MAIN[0] && d[i + 1] === BASE_MAIN[1] && d[i + 2] === BASE_MAIN[2]) {
        d[i] = mCol[0]; d[i + 1] = mCol[1]; d[i + 2] = mCol[2];
      } else if (d[i] === BASE_SHADE[0] && d[i + 1] === BASE_SHADE[1] && d[i + 2] === BASE_SHADE[2]) {
        d[i] = sCol[0]; d[i + 1] = sCol[1]; d[i + 2] = sCol[2];
      }
    }
    ctx.putImageData(id, 0, 0);
    cv.rim = im.rim;
    cv.fox = im.fox;
    cv.src = `${im.src}#${key}`;
    cache.set(ck, cv);
    return cv;
  }

  function swap() {
    const prev = scarf.fox;
    scarf.fox = scarf.stump;
    scarf.stump = prev;
    scarf.hop = 0.16;
    save();
    Nest.emit('scarfSwapped', scarf.fox, scarf.stump);
  }

  function cycleStump() {
    const rest = ORDER.filter((k) => k !== scarf.fox);
    const idx = rest.indexOf(scarf.stump);
    scarf.stump = rest[(idx + 1) % rest.length];
    scarf.hop = 0.16;
    save();
    Nest.emit('stumpScarfChanged', scarf.stump);
  }

  function update(dt) {
    if (scarf.hop > 0) scarf.hop = Math.max(0, scarf.hop - dt);
  }

  scarf.recolor = recolor;
  scarf.swap = swap;
  scarf.cycleStump = cycleStump;
  scarf.update = update;
  Nest.scarf = scarf;
})();

// 礼盒
(() => {
  const BOXES = [
    { x: 84,  y: 56, w: 8, h: 7 },
    { x: 91,  y: 59, w: 6, h: 4 },
    { x: 104, y: 58, w: 7, h: 5 },
    { x: 110, y: 55, w: 6, h: 8 },
  ];
  const ITEMS = [
    ['butterfly', 2.0], ['cat', 2.0], ['apple', 2.0], ['bell', 2.0],
    ['star', 1.8], ['feather', 2.0], ['ghost', 1.6], ['sparkles', 1.4],
  ];
  const INTERACTIVE_KINDS = ['cat', 'apple', 'bell', 'star', 'feather', 'sparkles'];
  const HINT_STAR_KINDS = ['cat', 'apple', 'bell', 'feather'];
  const SELF_LIT = ['star', 'sparkles'];
  // 小幽灵吃饼干
  const GHOST_T_OPEN = 0.50;
  const GHOST_T_BITE = 0.90;
  const GHOST_T_CHEW = 1.15;
  const GHOST_T_GULP = 2.95;
  const GHOST_T_HAPPY = 3.20;
  const GHOST_T_END = 4.50;
  const GHOST_HOPS = [1, 2, 2, 1, 0, 0, 1, 2, 2, 1];
  const GHOST_CRUMBS = [[1.10, -2], [1.50, 2], [2.10, -2]];

  // 悬浮参数
  const LID_OPEN_DUR = 0.24;
  const RISE_START = 0.16;
  const STEP_DT = 0.04;
  const HOVER_GAP = 2;
  const FLOAT_DELAY = 0.5;
  const FLOAT_STEP = 0.6;
  const POKES = [
    [-1, 1], [-1, 1], [1, 0], [2, 0], [2, 0], [2, 0], [1, 0], [0, 1], [0, 1],
  ];
  const DROP = [1, 1, 0, -1, -3, -6, -10, -15];
  const CLOSE_LID_DELAY = 0.32;
  const LID_CLOSE_DUR = 0.20;
  const CLOSE_TOTAL = CLOSE_LID_DELAY + LID_CLOSE_DUR;
  const FEED_DIST = 13;

  const entries = [];
  const riseCache = new Map();
  const flatCache = new Map();

  function riseSteps(D) {
    if (riseCache.has(D)) return riseCache.get(D);
    const out = [];
    let x = 0;
    while (x < D + 1) {
      x = Math.min(D + 1, x + Math.max(1, Math.round((D + 1 - x) * 0.38)));
      out.push(x);
    }
    const seq = [...out, D + 1, D + 1, D];
    riseCache.set(D, seq);
    return seq;
  }

  function flatSprite(im, n = 1) {
    if (!im || !n) return im;
    const key = `${im.src || ''}|${im.width}x${im.height}|${n}`;
    if (im.src && flatCache.has(key)) return flatCache.get(key);
    let cur = im;
    for (let step = 0; step < n; step++) {
      const w = cur.width, h = cur.height;
      const k = Math.round(h * 0.6);
      const cv = document.createElement('canvas');
      cv.width = w;
      cv.height = h;
      const g = cv.getContext('2d');
      g.imageSmoothingEnabled = false;
      if (k > 0) g.drawImage(cur, 0, 0, w, k, 0, 1, w, k);
      if (k + 1 < h) g.drawImage(cur, 0, k + 1, w, h - k - 1, 0, k + 1, w, h - k - 1);
      cur = cv;
    }
    if (im.src) {
      cur.src = `flat:${key}`;
      flatCache.set(key, cur);
    }
    return cur;
  }

  function hoverImage(e) {
    if (e.kind === 'cat') {
      return Math.floor((Nest.clock || 0) * 3) % 2 ? Nest.img.giftcat_ball_1 : Nest.img.giftcat_ball_0;
    }
    if (e.kind === 'ghost') return ghostFrame(e);
    if (e.kind === 'butterfly') {
      return Math.floor((Nest.clock || 0) * 8) % 2 === 0 ? Nest.img.butterfly : (Nest.img.butterfly_flap || Nest.img.butterfly);
    }
    return Nest.img[e.kind] || null;
  }

  function visHeight(kind, im) {
    if (kind === 'cat') return 7;
    return im ? im.height : 6;
  }

  function settleTime(kind, im) {
    const D = visHeight(kind, im) + HOVER_GAP;
    return RISE_START + riseSteps(D).length * STEP_DT;
  }

  const current = () => entries.find((e) => e.phase !== 'close') || null;
  const isOpen = (boxIdx) => entries.some((e) => e.phase !== 'close' && (boxIdx == null || e.boxIdx === boxIdx));

  function holdingCookie() {
    const F = Nest.food, H = Nest.hand;
    if (F.carry) return true;
    return !!(H.holding && H.holding.item && H.holding.item.id === 'cookie');
  }

  function ghostBusy(e) {
    return !!e && e.kind === 'ghost' && (!!e.eat || (e.eatQueue && e.eatQueue.length > 0) || holdingCookie());
  }

  function closeEntry(e, skipDrop = false) {
    if (!e || e.phase === 'close') return;
    if (e.showActive) {
      e.showActive = false;
      Nest.giftShows.cancelForBox(e.boxIdx);
      Nest.catFind.cancelForBox(e.boxIdx);
    }
    const notRisenYet = e.openT < RISE_START;
    e.closeT = (skipDrop || notRisenYet) ? CLOSE_LID_DELAY : 0;
    e.eat = null;
    e.eatQueue = [];
    e.bfly = null;
    e.phase = 'close';
  }

  function closeLidOnly(boxIdx) {
    const e = entries.find((k) => k.boxIdx === boxIdx && k.phase !== 'close');
    if (!e) return;
    e.showActive = false;
    e.closeT = CLOSE_LID_DELAY;
    e.phase = 'close';
    Nest.emit('giftClosed', boxIdx);
  }

  function open(boxIdx, kind, autoClose = 0) {
    const idx = boxIdx % BOXES.length;
    Nest.giftShows.cancelAll();
    Nest.catFind.cancelAll();
    for (let i = entries.length - 1; i >= 0; i--) {
      if (entries[i].boxIdx === idx) entries.splice(i, 1);
      else if (entries[i].phase !== 'close') closeEntry(entries[i]);
    }
    const box = BOXES[idx];
    const stayWait = INTERACTIVE_KINDS.includes(kind);
    entries.push({
      box,
      boxIdx: idx,
      kind,
      phase: 'open',
      openT: 0,
      showT: 0,
      waitT: 0,
      closeT: 0,
      pokeStartT: null,
      sparkT: 0.9,
      autoClose: stayWait ? 0 : autoClose,
      busyCloseAt: 0,
      flashT: 0,
      eat: null,
      eatQueue: [],
      bfly: null,
      showActive: false,
      selfRequested: false,
    });
    Nest.fx.sparkle(box.x + box.w / 2, box.y - 2, 1, 'back', 0.60);
    Nest.curio.unlockFind(kind);
  }

  // 蝴蝶
  function startButterflyShow(boxIdx, fox) {
    const e = entries.find((k) => k.boxIdx === boxIdx && k.phase !== 'close' && k.kind === 'butterfly');
    if (!e) return false;
    e.bfly = { t: Math.min(0.7, e.openT), fox, retreat: null };
    return true;
  }

  function cancelButterflyShow(boxIdx) {
    for (const e of entries) {
      if ((boxIdx != null && e.boxIdx !== boxIdx) || !e.bfly || e.bfly.retreat) continue;
      const fr = butterflyShowFrame(e);
      if (!fr) {
        e.bfly = null;
        continue;
      }
      e.bfly.fox = null;
      e.bfly.retreat = { sx: fr.ix, sy: fr.iy, t: 0, dur: 0.65 };
      if (e.autoClose > 0) e.autoClose = Math.min(e.autoClose, e.showT + 0.80);
    }
  }

  function butterflyShowFrame(e) {
    const b = e.bfly;
    if (!b) return null;
    const imBase = Nest.img.butterfly;
    const st = settleTime('butterfly', imBase);
    if (!b.retreat && e.openT < st) return null;

    const box = e.box;
    const bx = Nest.clamp(box.x + Math.round((box.w - 7) / 2), 4, 110);
    const by = box.y + 4;
    const { lerp, easeIO, clamp } = Nest;

    if (b.retreat) {
      const r = b.retreat;
      if (r.t >= r.dur) return null;
      const u = easeIO(r.t / r.dur);
      const x = lerp(r.sx, bx, u) + Math.sin(r.t * 9) * (1 - u);
      const y = lerp(r.sy, by, u) - Math.sin(u * Math.PI) * 3;
      const im = Math.floor(r.t * 8) % 2 === 0 ? Nest.img.butterfly : (Nest.img.butterfly_flap || Nest.img.butterfly);
      if (!im) return null;
      return {
        im,
        ix: clamp(Math.round(x), 1, 119 - im.width),
        iy: Math.round(y),
        clip: u > 0.45,
        rimY: box.y + 1,
      };
    }

    const t = b.t;
    if (t >= 7.6) return null;
    const hoverY = box.y - 7;
    const highY = box.y - 17;
    const fx = b.fox ? b.fox.x : box.x - 6;
    const fy = b.fox ? b.fox.y : 71;
    const face = b.fox ? b.fox.face : 1;
    const earX = face >= 0 ? fx : fx - 5;
    const earY = fy - 18;

    let x = bx, y = hoverY, resting = false, clip = false;
    if (t < 0.7) {
      const u = easeIO((t - st) / Math.max(0.05, 0.7 - st));
      x = lerp(bx, bx + 2, u);
      y = hoverY;
    } else if (t < 1.8) {
      x = bx + 2 + Math.sin(t * 3.5) * 4;
      y = hoverY + Math.sin(t * 7) * 2;
    } else if (t < 2.35) {
      x = bx + 4 + Math.sin(t * 6);
      y = hoverY + 2 + Math.sin(t * 9);
    } else if (t < 2.75) {
      const u = easeIO((t - 2.35) / 0.4);
      x = lerp(bx + 4, bx + 5, u);
      y = lerp(hoverY + 2, highY, u);
    } else if (t < 3.7) {
      x = bx + 6 + Math.sin(t * 4) * 2;
      y = highY + 2 + Math.sin(t * 8) * 1.5;
    } else if (t < 4.5) {
      const u = easeIO((t - 3.7) / 0.8);
      x = lerp(bx + 6, earX, u) + Math.sin(u * Math.PI) * 3;
      y = lerp(highY + 2, earY, u);
    } else if (t < 6.3) {
      x = earX;
      y = earY;
      resting = true;
    } else if (t < 6.9) {
      const u = easeIO((t - 6.3) / 0.6);
      x = lerp(earX, bx + 3, u) + Math.sin(t * 9);
      y = lerp(earY, hoverY - 3, u) - Math.sin(u * Math.PI) * 3;
    } else {
      const u = easeIO((t - 6.9) / 0.7);
      x = lerp(bx + 3, bx, u) + Math.sin(t * 8);
      y = lerp(hoverY - 3, by, u);
      clip = true;
    }

    const im = resting
      ? ((t % 1.4) > 1.25 ? Nest.img.butterfly_rest_up : Nest.img.butterfly_rest)
      : (Math.floor(t * 8) % 2 === 0 ? Nest.img.butterfly : (Nest.img.butterfly_flap || Nest.img.butterfly));
    if (!im) return null;
    return {
      im,
      ix: clamp(Math.round(x), 1, 119 - im.width),
      iy: clip ? Math.round(y) : clamp(Math.round(y), 1, 86 - im.height),
      clip,
      rimY: box.y + 1,
    };
  }

  function lidProgress(e) {
    if (e.phase === 'close') {
      if (e.closeT < CLOSE_LID_DELAY) return 1;
      return Math.max(0, 1 - (e.closeT - CLOSE_LID_DELAY) / LID_CLOSE_DUR);
    }
    return Math.min(1, e.openT / LID_OPEN_DUR);
  }

  // 悬浮位置
  function entryPos(e) {
    const im = hoverImage(e);
    if (!im) return null;
    const p = lidProgress(e);
    const visH = visHeight(e.kind, im);
    const D = visH + HOVER_GAP;
    const r = riseSteps(D);
    const st = RISE_START + r.length * STEP_DT;

    if (e.openT < RISE_START) {
      return { im, p, visible: false, D, settleT: st };
    }

    let lift = D;
    let sq = 0;
    if (e.phase === 'close') {
      const z = Math.floor((e.closeT + 1e-6) / STEP_DT);
      if (z >= DROP.length) return { im, p, visible: false, D, settleT: st };
      lift = D + DROP[z];
    } else {
      const i = Math.floor((e.openT - RISE_START + 1e-6) / STEP_DT);
      lift = i < r.length ? r[i] : D;
      if (e.kind === 'ghost' && e.eat) {
        const et = e.eat.t;
        if (et >= GHOST_T_OPEN && et < GHOST_T_HAPPY) {
          lift = D;
        } else if (et >= GHOST_T_HAPPY && et < GHOST_T_HAPPY + 0.60) {
          const idx = Math.min(GHOST_HOPS.length - 1, Math.floor((et - GHOST_T_HAPPY) / 0.06));
          lift = D + GHOST_HOPS[idx];
        } else if (e.openT > st + FLOAT_DELAY) {
          const fl = Math.floor((e.openT - st - FLOAT_DELAY) / FLOAT_STEP);
          lift = D + (fl % 2 === 0 ? 1 : 0);
        }
      } else if (e.pokeStartT != null && e.openT >= e.pokeStartT) {
        const q = Math.floor((e.openT - e.pokeStartT + 1e-6) / STEP_DT);
        if (q < POKES.length) {
          lift = D + POKES[q][0];
          sq = POKES[q][1];
        } else {
          const fl = Math.floor((e.openT - e.pokeStartT - POKES.length * STEP_DT) / FLOAT_STEP);
          lift = D + (fl % 2 === 1 ? 1 : 0);
        }
      } else if (e.openT > st + FLOAT_DELAY) {
        const fl = Math.floor((e.openT - st - FLOAT_DELAY) / FLOAT_STEP);
        lift = D + (fl % 2 === 0 ? 1 : 0);
      }
    }

    const ix = e.kind === 'cat'
      ? Nest.clamp(Math.round(e.box.x + e.box.w / 2 - 11), 0, 120 - im.width)
      : Nest.clamp(Math.round(e.box.x + (e.box.w - im.width) / 2), 0, 120 - im.width);
    const iy = e.box.y + visH - lift - im.height;
    const hx0 = e.kind === 'cat' ? ix + 5 : ix;
    const hy0 = e.kind === 'cat' ? iy + 9 : iy;
    const hw = e.kind === 'cat' ? 11 : im.width;
    const hh = e.kind === 'cat' ? 7 : im.height;
    return {
      im,
      p,
      visible: true,
      D,
      settleT: st,
      lift,
      sq,
      ix,
      iy,
      w: im.width,
      h: im.height,
      hx0,
      hy0,
      hw,
      hh,
      cx: hx0 + hw / 2,
      cy: hy0 + hh / 2,
    };
  }

  function ghostTarget() {
    const cur = current();
    if (!cur || cur.kind !== 'ghost' || cur.openT < RISE_START + 0.12) return null;
    const pos = entryPos(cur);
    return pos && pos.visible ? { entry: cur, ...pos } : null;
  }

  function hitsBody(x, y, pad = 3.0) {
    const g = ghostTarget();
    return !!g
      && x >= g.hx0 - pad && x <= g.hx0 + g.hw + pad
      && y >= g.hy0 - pad && y <= g.hy0 + g.hh + pad;
  }

  function canFeed(x, y) {
    const g = ghostTarget();
    return !!g && (hitsBody(x, y, 7.0) || Math.hypot(x - g.cx, y - g.cy) <= FEED_DIST);
  }

  function startEat(e, sx, sy, kind = 'cookie') {
    e.eat = { t: 0, sx, sy, kind };
  }

  // 喂小幽灵
  function feedCookie(x, y, kind = 'cookie') {
    const g = ghostTarget();
    if (!g || !canFeed(x, y)) return false;
    const e = g.entry;
    keepOpen(5.8, e.boxIdx);
    if (e.eat) e.eatQueue.push({ x, y, kind });
    else startEat(e, x, y, kind);
    return true;
  }

  function close(boxIdx, byFox = false) {
    for (const e of entries) {
      if (e.phase === 'close' || (boxIdx != null && e.boxIdx !== boxIdx)) continue;
      if (byFox && e.showActive) continue;
      if (byFox && INTERACTIVE_KINDS.includes(e.kind)) continue;
      if (byFox && e.bfly && e.bfly.retreat && e.bfly.retreat.t < e.bfly.retreat.dur) continue;
      if (byFox && ghostBusy(e)) {
        e.autoClose = Math.max(e.autoClose || 0, e.showT + 5.5);
        continue;
      }
      closeEntry(e);
    }
  }

  function keepOpen(sec, boxIdx) {
    const e = boxIdx == null ? current() : entries.find((k) => k.boxIdx === boxIdx && k.phase !== 'close');
    if (e && e.autoClose > 0) e.autoClose = Math.max(e.autoClose, e.showT + sec);
  }

  function pokeEntry(e, by = 'user') {
    if (!e || e.phase === 'close' || e.showActive) return false;
    e.pokeStartT = e.openT;
    if (INTERACTIVE_KINDS.includes(e.kind)) {
      if (Nest.giftShows.trigger(e, by)) return true;
      if (e.kind === 'cat' && Nest.catFind.start(e)) return true;
      const pos = entryPos(e);
      if (pos && pos.visible) {
        e.flashT = 0.45;
        Nest.fx.sparkle(pos.cx, pos.hy0 + 1, 2, 'back', 0.72);
        Nest.fx.starGold(pos.cx - 2, pos.hy0 - 2);
      }
      if (e.busyCloseAt <= 0) {
        const delay = Nest.force.giftBusyClose != null ? Nest.force.giftBusyClose : Nest.rnd(2.2, 2.8);
        e.busyCloseAt = e.showT + delay;
      }
      return true;
    }
    keepOpen(2.4, e.boxIdx);
    const pos = entryPos(e);
    if (pos && pos.visible) Nest.fx.sparkle(pos.cx, pos.hy0 + 1, 1, 'back', 0.65);
    return true;
  }

  function pokeActive(by = 'user') {
    const cur = current();
    if (!cur || cur.showActive) return false;
    return pokeEntry(cur, by);
  }

  function hitHover(x, y) {
    const cur = current();
    if (!cur || cur.showActive || cur.phase === 'close' || cur.openT < RISE_START) return false;
    const pos = entryPos(cur);
    if (!pos || !pos.visible) return false;
    return x >= pos.hx0 - 2 && x <= pos.hx0 + pos.hw + 2 && y >= pos.hy0 - 2 && y <= pos.hy0 + pos.hh + 2;
  }

  function click(x, y) {
    const cur = current();
    if (cur && cur.showActive) {
      const b = cur.box;
      if (x >= b.x - 1 && x <= b.x + b.w + 1 && y >= b.y - 1 && y <= b.y + b.h + 1) {
        Nest.giftShows.cancelForBox(cur.boxIdx);
        Nest.catFind.cancelForBox(cur.boxIdx);
        return true;
      }
      return false;
    }

    if (cur && cur.phase !== 'close' && cur.openT >= RISE_START) {
      const pos = entryPos(cur);
      if (pos && pos.visible) {
        if (x >= pos.hx0 - 2 && x <= pos.hx0 + pos.hw + 2 && y >= pos.hy0 - 2 && y <= pos.hy0 + pos.hh + 2) {
          return pokeEntry(cur, 'user');
        }
      }
    }

    for (let i = BOXES.length - 1; i >= 0; i--) {
      const b = BOXES[i];
      if (x < b.x - 1 || x > b.x + b.w + 1 || y < b.y - 1 || y > b.y + b.h + 1) continue;
      if (i === 0 && Nest.cabinetShow.ghostBusy()) return true;
      if (cur && cur.boxIdx === i) {
        closeEntry(cur);
        Nest.emit('giftClosed', i);
        return true;
      }
      const hasFloorCookie = Nest.food.floor.some((c) => !c.fading);
      const noGhost = Nest.cabinetShow.ghostBusy() || Nest.updateLetter.ghostBusy();
      let pool = hasFloorCookie ? ITEMS.map(([k, w]) => [k, k === 'ghost' ? 4.0 : w]) : ITEMS;
      if (noGhost) pool = pool.filter(([k]) => k !== 'ghost');
      const kind = Nest.pick(pool, 'gift');
      open(i, kind, INTERACTIVE_KINDS.includes(kind) ? 0 : 3.8);
      Nest.emit('giftOpened', i, kind);
      return true;
    }
    return false;
  }

  function updateGhostEat(e, dt) {
    const eat = e.eat;
    if (!eat) return;
    eat.t += dt;
    if (eat.t >= GHOST_T_END) {
      if (e.eatQueue && e.eatQueue.length > 0) {
        const next = e.eatQueue.shift();
        startEat(e, next.x, next.y, next.kind);
      } else {
        e.eat = null;
      }
    }
  }

  function update(dt) {
    const waitingFood = holdingCookie();
    for (let i = entries.length - 1; i >= 0; i--) {
      const e = entries[i];
      if (e.phase === 'close') {
        e.closeT += dt;
        if (e.closeT >= CLOSE_TOTAL) entries.splice(i, 1);
        continue;
      }

      e.openT += dt;
      if (e.flashT > 0) e.flashT = Math.max(0, e.flashT - dt);
      const im = hoverImage(e);
      const st = settleTime(e.kind, im);
      if (e.phase === 'open' && e.openT >= st) {
        e.phase = 'show';
        e.showT = 0;
      }

      const pauseClose = e.kind === 'ghost' && e.phase === 'show' && (waitingFood || !!e.eat || (e.eatQueue && e.eatQueue.length > 0));
      if (e.phase === 'show' && !pauseClose) e.showT += dt;

      if (e.bfly) {
        if (e.bfly.retreat) {
          e.bfly.retreat.t += dt;
          if (e.bfly.retreat.t >= e.bfly.retreat.dur && e.phase !== 'close' && e.autoClose <= 0) {
            closeEntry(e, true);
            Nest.emit('giftClosed', e.boxIdx);
          }
        } else {
          e.bfly.t += dt;
        }
      }

      if (e.kind === 'ghost') updateGhostEat(e, dt);

      if (e.phase === 'show' && !e.showActive) {
        e.sparkT -= dt;
        if (SELF_LIT.includes(e.kind) && e.sparkT <= 0) {
          e.sparkT = Nest.rnd(1.2, 1.9);
          Nest.fx.sparkle(e.box.x + e.box.w / 2, e.box.y - 3, 1, 'back', 0.55);
        }
        if (INTERACTIVE_KINDS.includes(e.kind)) {
          e.waitT += dt;
          if (e.busyCloseAt > 0 && e.showT >= e.busyCloseAt) {
            closeEntry(e);
            Nest.emit('giftClosed', e.boxIdx);
            continue;
          }
          const selfLimit = Nest.force.giftSelfWait != null ? Nest.force.giftSelfWait : 8.0;
          if (e.busyCloseAt <= 0 && e.waitT >= selfLimit && !e.selfRequested) {
            if (Nest.giftShows.trySelfPoke(e)) e.selfRequested = true;
          }
          const idleLimit = Nest.force.giftIdleClose != null ? Nest.force.giftIdleClose : 30.0;
          const foxApproaching = Nest.giftShows.isPending(e.boxIdx);
          if (!foxApproaching && e.waitT >= idleLimit) {
            closeEntry(e);
            Nest.emit('giftClosed', e.boxIdx);
            continue;
          }
        } else if (e.autoClose > 0 && !pauseClose && e.showT >= e.autoClose) {
          closeEntry(e);
          Nest.emit('giftClosed', e.boxIdx);
        }
      }
    }
    Nest.giftShows.update(dt);
  }

  function ghostFrame(e) {
    if (!e.eat) {
      if (holdingCookie() && e.phase === 'show') return Nest.img.ghost_look || Nest.img.ghost;
      return Nest.img.ghost;
    }
    const t = e.eat.t;
    if (t < GHOST_T_OPEN) return Nest.img.ghost_look || Nest.img.ghost;
    if (t < GHOST_T_BITE) return Nest.img.ghost_open || Nest.img.ghost;
    if (t < GHOST_T_CHEW) return Nest.img.ghost_bite || Nest.img.ghost;
    if (t < GHOST_T_GULP) {
      return Math.floor((t - GHOST_T_CHEW) / 0.20) % 2 === 0
        ? (Nest.img.ghost_chew_1 || Nest.img.ghost)
        : (Nest.img.ghost_chew_0 || Nest.img.ghost);
    }
    if (t < GHOST_T_HAPPY) return Nest.img.ghost_chew_1 || Nest.img.ghost;
    return Nest.img.ghost_happy || Nest.img.ghost;
  }

  function drawGhostEatFx(ctx, e, pos) {
    const eat = e.eat;
    if (!eat || !pos || !pos.visible) return;
    const t = eat.t;
    const pieceIm = Nest.img[Nest.cookie.pieceSprite(eat.kind)];
    const gx = pos.ix;
    const gy = pos.iy;
    if (pieceIm && t < GHOST_T_BITE) {
      const tx = gx + 1;
      const topY = gy - 5;
      if (t < 0.70) {
        const u = Nest.easeIO(t / 0.50);
        const cx = Nest.lerp(eat.sx != null ? eat.sx - 1 : tx - 10, tx, u);
        const cy = Nest.lerp(eat.sy != null ? eat.sy - 1 : topY - 5, topY, u);
        Nest.light.draw(ctx, pieceIm, Math.round(cx), Math.round(cy), 1, 1);
      } else {
        const cy = t < 0.78 ? gy - 3 : gy;
        Nest.light.draw(ctx, pieceIm, Math.round(tx), Math.round(cy), 1, 1);
      }
    }
    for (let c = 0; c < GHOST_CRUMBS.length; c++) {
      const [t0, dx] = GHOST_CRUMBS[c];
      const q = t - t0;
      if (q > 0 && q < 0.45) {
        const cx = Math.round(gx + 2 + dx * (1 + 1.2 * q));
        const cy = Math.round(gy + 4 - 4 * q + 34 * q * q);
        ctx.fillStyle = c % 2 ? '#f8d48c' : '#dc9246';
        ctx.fillRect(cx, cy, 1, 1);
      }
    }
    const hq = t - (GHOST_T_GULP + 0.35);
    if (hq > 0 && hq < 0.90) {
      ctx.save();
      ctx.globalAlpha = hq < 0.70 ? 1 : 0.5;
      ctx.drawImage(Nest.img.fx_heart, Math.round(gx + 5), Math.round(gy - 4 - Math.floor(hq * 4)));
      ctx.restore();
    }
  }

  function drawLid(ctx, boxIdx, progress) {
    if (progress <= 0) return;
    const box = BOXES[boxIdx];
    if (!box) return;
    const beat = progress < 0.30 ? 0 : progress < 0.62 ? 1 : 2;
    const prefix = Nest.room.isHome() ? 'home_lid' : 'gift_lid';
    const lid = Nest.img[`${prefix}${boxIdx}_${beat}`];
    if (lid) Nest.light.draw(ctx, lid, box.x - 2, box.y - 3, 1, Math.min(1, progress * 2.5));
  }

  function drawEntryBody(ctx, e, pos) {
    const { box, kind } = e;
    if (kind === 'star') {
      const r = 7 + 0.8 * (Math.floor(e.openT / 0.6) % 2) + (e.flashT > 0 ? 4 * (e.flashT / 0.45) : 0);
      const a = 0.42 + (e.flashT > 0 ? 0.35 * (e.flashT / 0.45) : 0);
      Nest.giftShows.drawStarGlow(ctx, Math.round(pos.ix) + 2, Math.round(pos.iy) + 2, r, a);
    } else if (e.flashT > 0) {
      const k = e.flashT / 0.45;
      Nest.giftShows.drawStarGlow(ctx, Math.round(pos.cx), Math.round(pos.cy), 5 + 4 * k, 0.55 * k);
    }

    const im = pos.sq ? flatSprite(pos.im, pos.sq) : pos.im;
    const alpha = kind === 'ghost' ? 0.92 : 1;
    const strength = SELF_LIT.includes(kind) ? 0.30 : (kind === 'ghost' ? 0.80 : 1);

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, 120, box.y + 1);
    ctx.clip();
    Nest.light.draw(ctx, im, pos.ix, pos.iy, strength, alpha);
    ctx.restore();

    if (kind === 'ghost' && e.eat) drawGhostEatFx(ctx, e, pos);
  }

  // 绘制
  function drawables() {
    const list = [];
    for (const e of entries) {
      const p = lidProgress(e);
      if (p > 0) {
        list.push({
          y: 62,
          behindCurtain: false,
          draw: (ctx) => drawLid(ctx, e.boxIdx, p),
        });
      }

      const bflySkip = e.bfly && (e.bfly.retreat || e.openT >= settleTime('butterfly', Nest.img.butterfly));
      if (!e.showActive && !bflySkip) {
        const pos = entryPos(e);
        if (pos && pos.visible) {
          list.push({
            y: 62.2,
            behindCurtain: false,
            draw: (ctx) => drawEntryBody(ctx, e, pos),
          });
          if (e.phase === 'show' && HINT_STAR_KINDS.includes(e.kind) && e.openT >= pos.settleT + 0.5 && Nest.img.fx_star_gold) {
            const bx = e.box.x, by = e.box.y;
            const spots = [[bx - 4, by - 12], [bx + 11, by - 13], [bx + 10, by - 4]];
            const [sx, sy] = spots[Math.floor(e.openT * 4) % 3];
            list.push({
              y: 62.3,
              behindCurtain: false,
              draw: (ctx) => ctx.drawImage(Nest.img.fx_star_gold, Nest.clamp(sx, 1, 114), Nest.clamp(sy, 1, 84)),
            });
          }
        }
      }

      const fr = butterflyShowFrame(e);
      if (fr) {
        const y = fr.clip ? 62.3 : Math.max(73.5, Nest.fox.layerY() + 0.5);
        list.push({
          y,
          behindCurtain: false,
          draw(ctx) {
            if (fr.clip) {
              ctx.save();
              ctx.beginPath();
              ctx.rect(0, 0, 120, fr.rimY);
              ctx.clip();
              Nest.light.draw(ctx, fr.im, fr.ix, fr.iy, 1, 1);
              ctx.restore();
            } else {
              Nest.light.draw(ctx, fr.im, fr.ix, fr.iy, 1, 1);
            }
          },
        });
      }
    }
    return list;
  }

  const hasGhostOut = () => entries.some((e) => e.kind === 'ghost' && e.phase !== 'close');

  Nest.gifts = {
    BOXES,
    ITEMS,
    INTERACTIVE_KINDS,
    POKES,
    flatSprite,
    drawLid,
    current,
    isOpen,
    hasGhostOut,
    open,
    close,
    closeEntry,
    closeLidOnly,
    keepOpen,
    pokeActive,
    hitHover,
    startButterflyShow,
    cancelButterflyShow,
    hitsBody,
    canFeed,
    feedCookie,
    click,
    update,
    drawables,
  };
})();
