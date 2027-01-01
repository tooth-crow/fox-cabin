(() => {
  const { clamp } = Nest;

  // 烟花配置
  const GOLD = [255, 214, 96];
  const PINK = [255, 138, 170];
  const CYAN = [130, 220, 255];
  const LIME = [180, 255, 140];
  const WHITE = [255, 246, 220];
  const SP = '#ffe278';
  const SP2 = '#ff963c';
  const SMOKE = '#968c8c';

  const T1 = 7.6;
  const OPEN = 6.95;
  const S1 = [
    [0, 'fox_sit_0'], [0.6, 'fox_sit_1'], [0.74, 'fox_sit_0'], [1.4, 'fox_sit_2'],
    [1.9, 'fox_ear_1'], [2.05, 'fox_sit_2'], [2.15, 'fox_ear_1'], [2.3, 'fox_sit_2'],
    [2.55, 'HOP'], [3.05, 'fox_sit_0'], [3.5, 'fox_ear_0'], [3.65, 'fox_sit_0'],
    [4.3, 'fox_sit_2'], [4.75, 'fox_sit_1'], [4.9, 'fox_sit_2'], [5.6, 'SQ'],
    [6.4, 'fox_sit_0'], [6.9, 'fox_ear_0'], [7.05, 'fox_sit_0'],
  ];
  const FW_HEAD = [
    [1.4, 24, 14, GOLD, PINK, 10, 0],
    [3.0, 15, 22, PINK, WHITE, 8, 1],
    [4.3, 33, 12, CYAN, WHITE, 9, 2],
    [5.0, 19, 13, LIME, GOLD, 8, 3],
    [6.4, 26, 20, GOLD, WHITE, 10, 4],
  ];

  // 离屏缓存
  const sceneCv = document.createElement('canvas');
  sceneCv.width = 120;
  sceneCv.height = 90;
  const sceneCtx = sceneCv.getContext('2d', { alpha: false });
  sceneCtx.imageSmoothingEnabled = false;

  const maskCv = document.createElement('canvas');
  maskCv.width = 30;
  maskCv.height = 30;
  const maskCtx = maskCv.getContext('2d');
  const skyMasks = { home: null, xmas: null };

  const noteTintCache = new Map();
  let crackerRot = null;
  let pawPoints = null;

  function getPawPoints() {
    if (pawPoints) return pawPoints;
    const im = Nest.img.fx_paw_firework;
    if (!im) return [];
    const cv = document.createElement('canvas');
    cv.width = im.width;
    cv.height = im.height;
    const g = cv.getContext('2d');
    g.drawImage(im, 0, 0);
    const d = g.getImageData(0, 0, im.width, im.height).data;
    const pts = [];
    for (let y = 0; y < im.height; y++) {
      for (let x = 0; x < im.width; x++) {
        const i = (y * im.width + x) * 4;
        if (!d[i + 3]) continue;
        pts.push({
          x,
          y,
          toe: d[i + 1] > 200,
          h: (x * 7 + y * 5) % 6,
          rgb: [d[i], d[i + 1], d[i + 2]],
        });
      }
    }
    pawPoints = pts;
    return pawPoints;
  }

  function ensureSkyMask(theme) {
    const key = theme === 'home' ? 'home' : 'xmas';
    if (skyMasks[key]) return skyMasks[key];
    const mIm = Nest.img[key === 'home' ? 'home_sky_mask' : 'sky_mask'];
    if (!mIm) return null;
    maskCtx.clearRect(0, 0, 30, 30);
    maskCtx.drawImage(mIm, 0, 0);
    const data = maskCtx.getImageData(0, 0, 30, 30).data;
    const mask = new Uint8Array(120 * 90);
    for (let y = 0; y < 30; y++) {
      if (y === 14 || y === 15) continue;
      for (let x = 0; x < 30; x++) {
        if (x === 14 || x === 15) continue;
        if (data[(y * 30 + x) * 4 + 3] > 0) {
          mask[(y + 10) * 120 + (x + 10)] = 1;
        }
      }
    }
    skyMasks[key] = mask;
    return mask;
  }

  function getNightNote(paper, icon) {
    const key = `${paper}_${icon}`;
    if (noteTintCache.has(key)) return noteTintCache.get(key);
    const pIm = Nest.img[`note_paper_${paper}`];
    const iIm = Nest.img[`note_${icon}`];
    if (!pIm) return null;
    const cv = document.createElement('canvas');
    cv.width = pIm.width;
    cv.height = pIm.height;
    const g = cv.getContext('2d');
    g.drawImage(pIm, 0, 0);
    if (iIm) g.drawImage(iIm, 0, 0);
    const id = g.getImageData(0, 0, cv.width, cv.height);
    const d = id.data;
    for (let i = 0; i < d.length; i += 4) {
      if (!d[i + 3]) continue;
      d[i] = Math.floor(d[i] * 0.58);
      d[i + 1] = Math.floor(d[i + 1] * 0.54);
      d[i + 2] = Math.floor(d[i + 2] * 0.66);
    }
    g.putImageData(id, 0, 0);
    noteTintCache.set(key, cv);
    return cv;
  }

  function getCrackerRot90() {
    if (crackerRot) return crackerRot;
    const cr = Nest.img.firecracker;
    if (!cr) return null;
    const cv = document.createElement('canvas');
    cv.width = cr.height;
    cv.height = cr.width;
    const g = cv.getContext('2d');
    g.imageSmoothingEnabled = false;
    g.translate(0, cr.width);
    g.rotate(-Math.PI / 2);
    g.drawImage(cr, 0, 0);
    crackerRot = cv;
    return crackerRot;
  }

  function makeRng(seed) {
    let s = (seed + 1) * 1664525 + 1013904223;
    return () => {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  function putMaskPx(ctx, mask, x, y, rgb, a = 1) {
    const rx = Math.floor(x + 0.5);
    const ry = Math.floor(y + 0.5);
    if (rx < 10 || rx >= 40 || ry < 10 || ry >= 40 || a <= 0.01) return;
    if (!mask[ry * 120 + rx]) return;
    ctx.globalAlpha = clamp(a, 0, 1);
    ctx.fillStyle = `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`;
    ctx.fillRect(rx, ry, 1, 1);
  }

  function drawRocket(ctx, mask, cx, cy, t) {
    const y = cy + 14 * (-t);
    putMaskPx(ctx, mask, cx, y, [255, 240, 190], 1);
    putMaskPx(ctx, mask, cx, y + 1, [255, 190, 110], 0.7);
    putMaskPx(ctx, mask, cx, y + 2, [200, 120, 60], 0.4);
  }

  function drawFirework(ctx, mask, cx, cy, t, col, col2, R, seed) {
    if (t < 0) { drawRocket(ctx, mask, cx, cy, t); return; }
    const rnd = makeRng(seed);
    const r = 1 + R * (1 - Math.pow(1 - t, 2.2));
    const fade = t < 0.55 ? 1 : Math.max(0, 1 - (t - 0.55) / 0.45);
    for (let k = 0; k < 10; k++) {
      const ang = (k * 2 * Math.PI) / 10 + rnd() * 0.16 - 0.08;
      const rr = r * (0.85 + rnd() * 0.20);
      const C = Math.cos(ang), S = Math.sin(ang);
      putMaskPx(ctx, mask, cx + C * rr, cy + S * rr + t * t * 4, t < 0.2 ? WHITE : col, fade);
      putMaskPx(ctx, mask, cx + C * rr * 0.78, cy + S * rr * 0.78 + t * t * 3, col, fade * 0.7);
      putMaskPx(ctx, mask, cx + Math.cos(ang + 0.26) * rr * 0.5, cy + Math.sin(ang + 0.26) * rr * 0.5 + t * t * 2, col2, fade * 0.8);
    }
    if (t < 0.3) {
      const ca = 1 - t / 0.3;
      for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
        putMaskPx(ctx, mask, cx + dx, cy + dy, [255, 255, 240], ca);
      }
    }
  }

  function drawPawFirework(ctx, mask, cx, cy, t) {
    if (t < 0) { drawRocket(ctx, mask, 22, cy, t); return; }
    const s = Math.min(1, 1 - Math.pow(1 - Math.min(1, t * 4.5), 2));
    const fd = t < 0.66 ? 1 : Math.max(0, 1 - (t - 0.66) / 0.34);
    const pts = getPawPoints();
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      if (!p.toe && t < 0.13) continue;
      const dr = Math.max(0, t - 0.64 - p.h * 0.02) * (7 + p.h);
      const tw = t < 0.34 || ((p.x * 3 + p.y * 5 + Math.floor(t * 15)) % 11) !== 0 ? 1 : 0.45;
      const col = t < (p.toe ? 0.13 : 0.22) ? WHITE : p.rgb;
      putMaskPx(ctx, mask, cx + (p.x - 6.5) * s, cy + (p.y - 5) * s + dr, col, fd * tw);
    }
  }

  function applyFlash(ctx, k) {
    if (k <= 0.005) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = `rgba(255,200,140,${(0.08 * k).toFixed(3)})`;
    ctx.fillRect(0, 0, 120, 90);
    ctx.fillStyle = `rgba(255,200,140,${(0.12 * k).toFixed(3)})`;
    ctx.fillRect(6, 0, 41, 61);
    ctx.restore();
  }

  function makeTrack(t, x, y) {
    const tr = { q: [], t, x, y };
    tr.do = (n, d, x1 = null, y1 = null, h = 0, f = 0, k = 0) => {
      const nx = x1 == null ? tr.x : x1;
      const ny = y1 == null ? tr.y : y1;
      tr.q.push({ t0: tr.t, d, t1: tr.t + d, n, x0: tr.x, x1: nx, y0: tr.y, y1: ny, h, f: !!f, k });
      tr.t += d;
      tr.x = nx;
      tr.y = ny;
      return tr;
    };
    tr.until = (targetT, n, f = 0, k = 0) => {
      if (targetT > tr.t + 1e-6) tr.do(n, targetT - tr.t, null, null, 0, f, k);
      return tr;
    };
    return tr;
  }

  // 时间轨
  function buildNewYearPlan(theme, hasGramo, gx, gy) {
    const home = theme === 'home';
    const shift = (hasGramo && gx < 93 && gx + 22 > 42) ? clamp(gx - 93, -26, -4) : 0;
    const CX = 64 + shift;
    const CY = 62;

    const F = makeTrack(7.6, 22, 42);
    const K = makeTrack(7.35, 88, 58);

    const kLandX = 80 + shift;
    const kPutX = 77 + shift;
    const kBack1X = 81 + shift;
    const kBack2X = 85 + shift;
    const kPuffX = 90 + shift;

    if (shift === 0) {
      K.do('giftcat_leap', 0.50, 80, 72, 9).do('giftcat_sit', 0.35, null, null, 0, 0, 0.16);
      K.until(9.55, 'giftcat_sit')
        .do('giftcat_leap', 0.26, 77, 72, 3)
        .do('giftcat_sniff', 0.30, null, null, 0, 0, 0.10);
    } else {
      K.do('giftcat_leap', 0.50, 80, 72, 9).do('giftcat_sit', 0.22, null, null, 0, 0, 0.16);
      const midX = Math.round((80 + kLandX) / 2);
      K.do('giftcat_leap', 0.26, midX, 72, 4, 0, 0.08)
        .do('giftcat_leap', 0.26, kLandX, 72, 4, 0, 0.08);
      K.until(9.55, 'giftcat_sit')
        .do('giftcat_leap', 0.26, kPutX, 72, 3)
        .do('giftcat_sniff', 0.30, null, null, 0, 0, 0.10);
    }
    const TP = K.t - 0.10;
    K.do('giftcat_sit', 0.25, null, null, 0, 0, 0.08)
      .do('giftcat_wake', 0.30, kBack1X)
      .do('giftcat_sit', 0.20, null, null, 0, 0, 0.10)
      .do('giftcat_squint', 0.70);

    const fLandX = Math.min(40, 40 + shift);
    const fStandX = 53 + shift;
    const fMidX = Math.round((fLandX + fStandX) / 2);
    const fStep1X = shift === 0 ? 46 : fMidX;
    const fBackX = 49 + shift;
    const fPuffX = 43 + shift;

    F.do('sit_0', 0.20, null, null, 0, 0, 0.08).do('ear_0', 0.16).do('sit_0', 0.35);
    const E1 = F.t - 0.40;
    F.do('happy_1', 0.50, fLandX, 71, 8)
      .do('sit_0', 0.18, null, null, 0, 0, 0.25)
      .do('walk_2', 0.30, fStep1X, 71, 3, fStep1X < fLandX ? 1 : 0)
      .do('walk_1', 0.30, fStandX, 71, 3, fStandX < fStep1X ? 1 : 0, 0.10)
      .do('sit_0', 0.35, null, null, 0, 0, 0.14);
    F.until(TP + 0.15, 'sit_0')
      .do('sniff_0', 0.25)
      .do('sniff_2', 0.50)
      .do('sit_2', 0.35, null, null, 0, 0, 0.05)
      .do('push_1', 0.45);
    const TL = F.t - 0.25;

    K.until(TL, 'giftcat_sit');
    F.do('shock_1', 0.75, fBackX);
    K.do('giftcat_wake', 0.95, kBack2X);
    const TB = F.t;
    const lastK = K.q[K.q.length - 1];
    lastK.d = Math.max(0.05, TB - lastK.t0);
    lastK.t1 = TB;
    K.t = TB;

    F.do('shock_puff_0', 0.45, fPuffX, 71, 4).do('shock_puff_1', 1.00, null, null, 0, 0, 0.30);
    K.do('giftcat_puff', 0.45, kPuffX, 72, 6).do('giftcat_puff', 0.95, null, null, 0, 0, 0.25);

    F.do('sit_1', 0.14, null, null, 0, 0, 0.12).do('sit_0', 0.45);
    const E2 = F.t;
    F.do('happy_0', 0.70, null, null, 0, 0, 0.12);
    K.do('giftcat_sit', 0.50, null, null, 0, 0, 0.12).do('giftcat_squint', 0.75, null, null, 0, 0, 0.06);

    const TC = Math.max(F.t, K.t);
    F.until(TC, 'sit_0');
    K.until(TC, 'giftcat_sit');

    // 上窗台
    F.do('sit_2', 0.50, null, null, 0, 1, 0.05);
    if (Math.abs(41 - fPuffX) <= 10) {
      F.do('walk_2', 0.22, 41, 71, 2, 41 < fPuffX ? 1 : 0);
    } else {
      const mX = Math.round((fPuffX + 41) / 2);
      const goLeft = 41 < fPuffX ? 1 : 0;
      F.do('walk_2', 0.22, mX, 71, 3, goLeft)
        .do('walk_1', 0.22, 41, 71, 3, goLeft, 0.08);
    }

    K.do('giftcat_sit', 0.35);
    if (shift === 0) {
      for (const x of [78, 68, 58, 48]) K.do('giftcat_leap', 0.26, x, 71, 4, 0, 0.08);
    } else {
      const hops = Math.max(2, Math.min(4, Math.round(Math.abs(kPuffX - 48) / 10)));
      const stepD = 1.04 / hops;
      for (let i = 1; i <= hops; i++) {
        const nx = Math.round(kPuffX + ((48 - kPuffX) * i) / hops);
        K.do('giftcat_leap', stepD, nx, 71, 4, nx > K.x ? 1 : 0, 0.08);
      }
    }

    if (home) {
      F.do('happy_1', 0.55, 17, 42, 10, 1, -0.10);
      K.do('giftcat_sit', 0.14, null, null, 0, 0, 0.14)
        .do('giftcat_leap', 0.55, 33, 42, 10);
    } else {
      F.do('happy_1', 0.44, 23, 61, 9, 1)
        .do('sit_1', 0.14, null, null, 0, 1, 0.14)
        .do('happy_1', 0.44, 17, 42, 9, 1);
      K.do('giftcat_sit', 0.14, null, null, 0, 0, 0.14)
        .do('giftcat_leap', 0.44, 26, 61, 9)
        .do('giftcat_sit', 0.14, null, null, 0, 0, 0.14)
        .do('giftcat_leap', 0.44, 33, 42, 9);
    }

    F.do('sit_0', 0.25, null, null, 0, 0, 0.18);
    K.do('giftcat_sit', 0.30, null, null, 0, 0, 0.16);
    const TW = Math.max(F.t, K.t);
    F.until(TW, 'sit_2');
    K.until(TW, 'giftcat_sit');

    // 看烟花
    F.do('sit_2', 1.40)
      .do('happy_1', 0.30, null, null, 4)
      .do('happy_0', 0.50, null, null, 0, 0, 0.14)
      .do('sit_2', 2.70, null, null, 0, 0, 0.04);
    const TH = F.t;
    K.do('giftcat_sit', 1.55)
      .do('giftcat_leap', 0.28, null, null, 3)
      .do('giftcat_squint', 0.60, null, null, 0, 0, 0.14)
      .until(TH, 'giftcat_sit');

    F.do('happy_1', 0.34, null, null, 4)
      .do('happy_0', 1.10, null, null, 0, 0, 0.14)
      .do('sit_2', 1.10);
    K.do('giftcat_leap', 0.34, null, null, 4)
      .do('giftcat_squint', 1.30, null, null, 0, 0, 0.14)
      .until(F.t, 'giftcat_sit');

    // 小猫回盒
    const K_LEAVE = K.t;
    K.do('giftcat_sit', 0.20, null, null, 0, 1);
    if (home) {
      K.do('giftcat_leap', 0.55, 48, 71, 10, 1)
        .do('giftcat_sit', 0.16, null, null, 0, 1, 0.16);
    } else {
      K.do('giftcat_leap', 0.44, 26, 61, 9, 1)
        .do('giftcat_sit', 0.14, null, null, 0, 1, 0.14)
        .do('giftcat_leap', 0.44, 48, 71, 9, 1)
        .do('giftcat_sit', 0.14, null, null, 0, 1, 0.16);
    }
    for (const x of [58, 68, 78, 80]) {
      K.do('giftcat_leap', 0.26, x, 72, 4, 1, 0.08);
    }
    K.do('giftcat_sit', 0.18, null, null, 0, 1, 0.12);
    const OPEN2 = K.t - 0.15;
    const K_ENTER_T0 = K.t;
    K.do('giftcat_leap', 0.50, 88, 58, 9, 1);
    const K_HIDE = K.t;
    const CLOSE2 = K_HIDE;
    const dur = CLOSE2 + 0.65;

    F.do('sit_0', Math.max(0.40, K_HIDE - F.t))
      .until(dur, 'sit_2');

    const HT = TW + 2.0;
    const MUS = TB + 0.3;
    const FWS = [
      ...FW_HEAD,
      [TB - 0.9, 30, 12, PINK, GOLD, 9, 5],
      [TC - 0.55, 18, 15, CYAN, WHITE, 9, 6],
      [TW, 30, 14, GOLD, PINK, 10, 7],
      [TW + 0.55, 16, 17, LIME, WHITE, 9, 8],
      [TW + 1.05, 31, 19, PINK, GOLD, 9, 9],
    ];

    return {
      theme,
      home,
      hasGramo,
      gx,
      gy,
      shift,
      CX,
      CY,
      F,
      K,
      FWS,
      OPEN,
      E1,
      TP,
      TL,
      TB,
      E2,
      TC,
      TW,
      HT,
      TH,
      MUS,
      K_START: K.q[0].t0,
      K_LEAVE,
      OPEN2,
      K_ENTER_T0,
      K_HIDE,
      CLOSE2,
      dur,
      endX: 17,
      endY: 42,
      endFace: 1,
    };
  }

  function makeRunner(id, loop, useLiveGramo) {
    const theme = Nest.room.isHome() ? 'home' : 'xmas';
    const hasGramo = useLiveGramo ? Nest.gramo.isPlaced() : true;
    const gx = (useLiveGramo && hasGramo) ? Math.round(Nest.gramo.item.x) : 95;
    const gy = (useLiveGramo && hasGramo) ? Math.round(Nest.gramo.item.y) : 60;
    const plan = buildNewYearPlan(theme, hasGramo, gx, gy);
    return {
      id,
      loop,
      t: 0,
      plan,
      spF: { sq: 0, v: 0, idx: -1 },
      spK: { sq: 0, v: 0, idx: -1 },
      camX: 2,
      camY: 4,
      camInit: false,
      lastFx: 22,
      lastFy: 42,
      lastKx: null,
      lastKy: null,
    };
  }

  function stepTrackSpring(tr, t, sp, dt) {
    if (!tr || !tr.q.length || t < tr.q[0].t0) {
      sp.sq = sp.v = 0;
      sp.idx = -1;
      return;
    }
    let idx = tr.q.length - 1;
    for (let i = 0; i < tr.q.length; i++) {
      if (tr.q[i].t0 <= t + 1e-6) idx = i;
      else break;
    }
    if (idx !== sp.idx) {
      sp.idx = idx;
      const k = tr.q[idx].k;
      if (k) { sp.sq = k; sp.v = 0; }
    }
    Nest.stepSpring(sp, dt, 16);
  }

  function sampleTrack(tr, t) {
    let st = tr.q[0];
    for (let i = 0; i < tr.q.length; i++) {
      if (tr.q[i].t0 <= t + 1e-6) st = tr.q[i];
      else break;
    }
    const u = clamp((t - st.t0) / st.d, 0, 1);
    return {
      n: st.n,
      x: Math.round(st.x0 + (st.x1 - st.x0) * u),
      y: Math.round(st.y0 + (st.y1 - st.y0) * u) - Math.round(Math.sin(Math.PI * u) * st.h),
      f: st.f,
      stepT: t - st.t0,
    };
  }

  function stepRunner(r, dt) {
    if (!r) return false;
    let rem = Math.max(0, dt);
    while (rem > 0) {
      const step = Math.min(0.05, rem);
      rem -= step;
      r.t += step;
      if (r.t >= T1) stepTrackSpring(r.plan.F, r.t, r.spF, step);
      else { r.spF.sq = r.spF.v = 0; r.spF.idx = -1; }
      if (r.t >= r.plan.K_START && r.t < r.plan.K_HIDE) stepTrackSpring(r.plan.K, r.t, r.spK, step);
      else { r.spK.sq = r.spK.v = 0; r.spK.idx = -1; }

      if (r.t >= r.plan.dur) {
        if (!r.loop) return true;
        r.t = 0;
        r.spF = { sq: 0, v: 0, idx: -1 };
        r.spK = { sq: 0, v: 0, idx: -1 };
        r.camInit = false;
      }
    }
    return false;
  }

  function drawSquashSpr(ctx, name, cx, bottomY, flip, sq, recolorFox) {
    const raw = Nest.img[name];
    if (!raw) return;
    const base = recolorFox ? Nest.scarf.recolor(raw) : raw;
    const dw = Math.max(1, Math.round(base.width * (1 + sq * 0.8)));
    const dh = Math.max(1, Math.round(base.height * (1 - sq)));
    const im = Nest.squash(base, dw, dh, base.src || name);
    const dx = Math.round(cx - 8 - Math.floor((im.width - 16) / 2));
    const dy = Math.round(bottomY - im.height);
    ctx.save();
    if (flip) {
      ctx.translate(dx * 2 + im.width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(im, dx, dy);
    ctx.restore();
  }

  function drawBoxLid(ctx, home, t, openAt, closeAt) {
    if (t < openAt || t >= closeAt + 0.30) return;
    const p = t < closeAt ? Math.min(1, (t - openAt) / 0.24) : Math.max(0, 1 - (t - closeAt) / 0.30);
    const beat = p < 0.30 ? 0 : p < 0.62 ? 1 : 2;
    const im = Nest.img[`${home ? 'home_lid' : 'gift_lid'}0_${beat}`];
    if (im) ctx.drawImage(im, 82, 53);
  }

  // 场景渲染
  function renderNewYearScene(r) {
    const P = r.plan;
    const bgName = P.home ? 'home_night_off_open_dim_dark' : 'room_night_off_open_dim';
    const bg = Nest.img[bgName];
    const mask = ensureSkyMask(P.theme);
    if (!bg || !mask) return false;
    const t = r.t;

    sceneCtx.globalAlpha = 1;
    sceneCtx.drawImage(bg, 0, 0);

    if (P.home) {
      const slots = Nest.notes.slots();
      for (let i = 0; i < Nest.notes.POS.length; i++) {
        const s = slots[i];
        const [nx, ny] = Nest.notes.POS[i];
        const im = s ? getNightNote(s.paper, s.icon) : null;
        if (im) sceneCtx.drawImage(im, nx, ny);
      }
    }

    const sk = Nest.scarf;
    if (Nest.img[`stump_scarf_${sk.stump}`]) {
      sceneCtx.drawImage(Nest.img[`stump_scarf_${sk.stump}`], sk.POS.x, sk.POS.y);
    }

    // 烟花
    let fl = 0;
    for (const [st, x, y, c1, c2, R, sd] of P.FWS) {
      const u = t - st;
      if (u >= 0 && u < 0.5) drawFirework(sceneCtx, mask, x, y, u / 0.5 - 1, c1, c2, R, sd);
      else if (u >= 0.5 && u < 1.8) {
        const k = (u - 0.5) / 1.3;
        drawFirework(sceneCtx, mask, x, y, k, c1, c2, R, sd);
        fl = Math.max(fl, Math.max(0, 1 - k * 3));
      }
    }
    const uPaw = t - P.HT;
    if (uPaw >= 0 && uPaw < 0.5) {
      drawPawFirework(sceneCtx, mask, 24.5, 17, uPaw / 0.5 - 1);
    } else if (uPaw >= 0.5 && uPaw < 3.3) {
      const k = (uPaw - 0.5) / 2.8;
      drawPawFirework(sceneCtx, mask, 24.5, 17, k);
      fl = Math.max(fl, Math.max(0, 1.5 - k * 4));
    }
    sceneCtx.globalAlpha = 1;

    if (t > P.OPEN - 0.5 && t < P.OPEN && Math.floor(t / 0.07) % 2 === 1) {
      sceneCtx.drawImage(bg, 84, 55, 8, 7, 84, 54, 8, 7);
    }
    drawBoxLid(sceneCtx, P.home, t, P.OPEN, P.TC);
    drawBoxLid(sceneCtx, P.home, t, P.OPEN2, P.CLOSE2);

    const fxs = [];
    const dots = [];

    let foxActor;
    if (t < T1) {
      let cur = 'fox_sit_0', s0 = 0;
      for (const [ts, nm] of S1) {
        if (ts <= t) { cur = nm; s0 = ts; }
      }
      let dy = 0;
      if (cur === 'HOP') {
        const u = (t - s0) / 0.5;
        cur = 'fox_sit_1';
        dy = -Math.round(Math.sin(Math.PI * u) * 4);
        fxs.push(['star_gold', 27, 23 - Math.round(u * 3)]);
      } else if (cur === 'SQ') {
        const u = (t - s0) / 0.8;
        cur = 'fox_sit_1';
        fxs.push(['star_gold', 27, 24 - Math.round(u * 3)]);
      }
      foxActor = { who: 'f', n: cur, x: 22, y: 42 + dy, f: false, sq: 0 };
    } else {
      const f = sampleTrack(P.F, t);
      foxActor = { who: 'f', n: `fox_${f.n}`, x: f.x, y: f.y, f: f.f, sq: r.spF.sq };
    }

    let catActor = null;
    if (t >= P.K_START && t < P.K_HIDE) {
      const c = sampleTrack(P.K, t);
      catActor = { who: 'c', n: c.n, x: c.x, y: c.y, f: c.f, sq: r.spK.sq, stepT: c.stepT };
    }

    // 二踢脚
    const crIm = Nest.img.firecracker;
    const flyIm = Nest.img.firecracker_flying;
    if (t >= P.TP && t < P.TB && crIm) {
      sceneCtx.drawImage(crIm, P.CX + 1, P.CY);
    }
    if (t >= P.TL && t < P.TB) {
      const q = makeRng(Math.floor(t * 20));
      const cnt = t < P.TL + 0.2 ? 1 : 3;
      for (let i = 0; i < cnt; i++) {
        dots.push([P.CX + 2 + Math.floor(q() * 3) - 1, P.CY - 2 - Math.floor(q() * 3), q() < 0.5 ? SP : SP2]);
      }
    }
    const z = t - P.TB;
    if (z >= 0 && z < 0.45) {
      const u = z / 0.45;
      const cy = Math.round(P.CY - u * 38);
      if (flyIm) sceneCtx.drawImage(flyIm, P.CX + 1, cy);
      fl = Math.max(fl, 0.5);
      for (let j = 0; j < Math.floor(u * 10); j++) {
        if (cy + 10 + j * 3 < 72) dots.push([P.CX + 2, cy + 10 + j * 3, SMOKE]);
      }
      dots.push([P.CX + 2, 71, '#ffd26e'], [P.CX + 1, 71, '#ffeca0'], [P.CX + 3, 71, '#ffd26e']);
    } else if (z >= 0.45 && z < 1.4) {
      const u = (z - 0.45) / 0.95;
      if (1 - u > 0.15) {
        for (let j = 0; j < 12; j++) {
          const a = (j * Math.PI) / 6;
          const rr = 1 + Math.min(1, u * 3) * 7;
          dots.push([Math.round(P.CX + 2 + Math.cos(a) * rr), Math.round(24 + Math.sin(a) * rr + u * 4), j % 2 ? SP : SP2]);
        }
      }
      fl = Math.max(fl, Math.max(0, 0.9 - u * 2));
    }

    applyFlash(sceneCtx, fl);

    // 角色和留声机
    const drawList = [{ y: foxActor.y, kind: 'actor', a: foxActor }];
    if (catActor) drawList.push({ y: catActor.y, kind: 'actor', a: catActor });
    if (P.hasGramo) drawList.push({ y: P.gy + 24, kind: 'gramo' });
    drawList.sort((a, b) => a.y - b.y);

    const rotCr = getCrackerRot90();
    for (const item of drawList) {
      if (item.kind === 'gramo') {
        const gyDraw = P.gy - (z > 0 && z < 0.3 && Math.floor(z / 0.08) % 2 === 0 ? 1 : 0);
        const playing = t > P.MUS;
        const beat = playing && Math.floor((t - P.MUS) / 0.5) % 2 === 1;
        const gIm = Nest.gramo.frame(playing ? Math.floor((t - P.MUS) * 4) : 0, beat);
        if (gIm) sceneCtx.drawImage(gIm, P.gx, gyDraw);
        if (playing) {
          const kNote = (t - P.MUS) % 1.5;
          if (kNote < 1.2) {
            sceneCtx.save();
            sceneCtx.globalAlpha = kNote < 0.9 ? 1 : 0.5;
            sceneCtx.drawImage(Nest.img.fx_note, P.gx - 1 - Math.round(kNote * 7), P.gy + 2 - Math.round(kNote * 11));
            sceneCtx.restore();
          }
        }
        continue;
      }

      const a = item.a;
      const clipOut = a.who === 'c' && t < P.K_START + 0.2 && a.stepT < 0.14;
      const clipIn = a.who === 'c' && t >= P.K_ENTER_T0 && a.stepT > 0.36;
      if (clipOut || clipIn) {
        sceneCtx.save();
        sceneCtx.beginPath();
        sceneCtx.rect(0, 0, 120, 57);
        sceneCtx.clip();
        drawSquashSpr(sceneCtx, a.n, a.x, a.y, a.f, a.sq, false);
        sceneCtx.restore();
      } else {
        drawSquashSpr(sceneCtx, a.n, a.x, a.y, a.f, a.sq, a.who === 'f');
      }
      if (a.who === 'c' && t < P.TP && rotCr) {
        const my = a.n === 'giftcat_leap' ? 10 : a.n === 'giftcat_sniff' ? 9 : 8;
        sceneCtx.drawImage(rotCr, a.x - 13, a.y - 16 + my);
      }
    }

    // 表情气泡
    const em = (nm, x, y, a, d, rise = 3) => {
      if (t >= a && t < a + d) fxs.push([nm, x, y - Math.round(((t - a) / d) * rise)]);
    };
    em('exclaim', 25, 19, P.E1 - 0.35, 0.60, 0);
    em('star_gold', 56 + P.shift, 48, P.E2, 0.70, 3);
    em('exclaim', 41 + P.shift, 48, P.TC, 0.45, 0);
    em('star_gold', 17, 21, P.TH + 0.20, 0.70, 3);
    em('star_gold', 33, 21, P.TH + 0.20, 0.70, 3);

    for (const [nm, x, y] of fxs) {
      const im = Nest.img[`fx_${nm}`];
      if (im) sceneCtx.drawImage(im, x, y);
    }
    for (const [x, y, col] of dots) {
      if (x >= 0 && x < 120 && y >= 0 && y < 90) {
        sceneCtx.fillStyle = col;
        sceneCtx.fillRect(x, y, 1, 1);
      }
    }
    sceneCtx.globalAlpha = 1;

    r.lastFx = foxActor.x;
    r.lastFy = foxActor.y;
    r.lastKx = catActor ? catActor.x : null;
    r.lastKy = catActor ? catActor.y : null;
    return true;
  }


  Nest._eggNewYear = {
    T1,
    sceneCv,
    makeRunner,
    stepRunner,
    renderNewYearScene,
  };
})();
