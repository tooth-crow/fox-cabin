(() => {
  const { clamp, lerp, easeIO } = Nest;
  const PI = Math.PI;
  const STEP_DT = 0.04;
  const SELF_CROUCH = 0.40;
  const SELF_JUMP_HALF = 0.27;
  const SELF_PRE_DUR = SELF_CROUCH + SELF_JUMP_HALF;

  const MAX_OX = {
    cat: 14,
    apple: 14,
    bell: 16,
    star: 16,
    feather: 14,
    sparkles: 14,
  };

  // 亮片坐标
  const SPARKLE_CHIPS = [
    [[58, 42], [56, 71], 0, 3.00],
    [[64, 39], [70, 66], 1, 3.45],
    [[69, 44], [61, 70], 0, 3.40],
    [[74, 38], [75, 62], 1, 3.55],
    [[79, 42], [74, 58], 1, 3.70],
    [[84, 37], [83, 71], 0, 3.20],
    [[89, 41], [91, 70], 0, 2.80],
    [[95, 38], [97, 71], 0, 3.30],
    [[61, 48], [69, 69], 1, 3.60],
    [[72, 49], [78, 69], 1, 3.75],
    [[99, 44], [101, 70], 0, 2.90],
    [[81, 48], [87, 71], 0, 3.50],
    [[67, 36], [73, 67], 1, 3.80],
  ];

  const CHIP_GOLD = '#ffe480';
  const CHIP_BLUE = '#c8e0f8';
  const CHIP_CENTER = '#fffdf0';

  const rotCache = new Map();
  const glowCache = new Map();
  let catBreathCanvas = null;

  function rot90(im, k) {
    if (!im) return null;
    const step = ((k % 4) + 4) % 4;
    if (step === 0) return im;
    const key = `${im.src || ''}|${im.width}x${im.height}|r${step}`;
    if (im.src && rotCache.has(key)) return rotCache.get(key);
    const w = im.width, h = im.height;
    const cw = step % 2 ? h : w;
    const ch = step % 2 ? w : h;
    const cv = document.createElement('canvas');
    cv.width = cw;
    cv.height = ch;
    const g = cv.getContext('2d');
    g.imageSmoothingEnabled = false;
    g.translate(cw / 2, ch / 2);
    g.rotate((step * PI) / 2);
    g.drawImage(im, -w / 2, -h / 2);
    if (im.src) {
      cv.src = `rot:${key}`;
      rotCache.set(key, cv);
    }
    return cv;
  }

  function catBreathIm() {
    const base = Nest.img.giftcat_curl;
    if (!base) return null;
    if (catBreathCanvas) return catBreathCanvas;
    const cv = document.createElement('canvas');
    cv.width = 16;
    cv.height = 16;
    const g = cv.getContext('2d');
    g.imageSmoothingEnabled = false;
    g.drawImage(base, 0, 1, 16, 7, 0, 0, 16, 7);
    g.drawImage(base, 0, 7, 16, 9, 0, 7, 16, 9);
    cv.src = 'giftcat_curl_breath';
    catBreathCanvas = cv;
    return cv;
  }

  // 星星光晕
  function drawStarGlow(ctx, cx, cy, r, a) {
    if (r <= 0.5 || a <= 0.01) return;
    const rq = Math.max(2, Math.round(r * 2));
    const aq = Math.max(1, Math.round(a * 40));
    const key = `${rq}|${aq}`;
    let cv = glowCache.get(key);
    if (!cv) {
      const rad = rq / 2;
      const alpha = aq / 40;
      const half = Math.ceil(rad);
      const size = half * 2 + 1;
      cv = document.createElement('canvas');
      cv.width = size;
      cv.height = size;
      const g = cv.getContext('2d');
      const imgData = g.createImageData(size, size);
      const d = imgData.data;
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          const dist = Math.hypot(x - half, y - half) / rad;
          if (dist >= 1) continue;
          const k = (y * size + x) * 4;
          d[k] = 255;
          d[k + 1] = 216;
          d[k + 2] = 128;
          d[k + 3] = Math.round(255 * alpha * Math.pow(1 - dist, 1.4));
        }
      }
      g.putImageData(imgData, 0, 0);
      glowCache.set(key, cv);
    }
    const half = (cv.width - 1) / 2;
    ctx.drawImage(cv, Math.round(cx) - half, Math.round(cy) - half);
  }

  function drawChip(ctx, x, y, idx, big) {
    const rx = Math.round(x), ry = Math.round(y);
    if (rx < -1 || rx > 120 || ry < -1 || ry > 90) return;
    const col = idx % 3 === 2 ? CHIP_BLUE : CHIP_GOLD;
    if (big) {
      ctx.fillStyle = col;
      ctx.fillRect(rx + 1, ry, 1, 1);
      ctx.fillRect(rx - 1, ry, 1, 1);
      ctx.fillRect(rx, ry + 1, 1, 1);
      ctx.fillRect(rx, ry - 1, 1, 1);
      ctx.fillStyle = CHIP_CENTER;
      ctx.fillRect(rx, ry, 1, 1);
    } else {
      ctx.fillStyle = col;
      ctx.fillRect(rx, ry, 1, 1);
    }
  }

  function drawFxIcon(ctx, name, x, y) {
    const im = Nest.img[name];
    if (!im) return;
    ctx.drawImage(im, clamp(Math.round(x), 0, 120 - im.width), clamp(Math.round(y), 0, 90 - im.height));
  }

  function drawSpriteClipped(ctx, im, x, y, clip, rimY, strength = 1) {
    if (!im) return;
    const rx = Math.round(x), ry = Math.round(y);
    if (clip) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, 120, rimY);
      ctx.clip();
      Nest.light.draw(ctx, im, rx, ry, strength, 1);
      ctx.restore();
    } else {
      Nest.light.draw(ctx, im, rx, ry, strength, 1);
    }
  }

  function stepSeq(seq, t, sp) {
    let hit = null;
    for (let i = 0; i < seq.length; i++) {
      if (seq[i][1] <= t + 1e-6) hit = seq[i];
      else break;
    }
    if (!hit) return null;
    const key = `${hit[0]}@${hit[1]}`;
    if (key !== sp.cur) {
      sp.cur = key;
      if (hit[2]) {
        sp.sq = hit[2];
        sp.v = 0;
      }
    }
    return hit[0];
  }

  function anchorFor(box, kind) {
    const rawOx = Math.round(box.x + box.w / 2 - 88);
    const maxOx = MAX_OX[kind] != null ? MAX_OX[kind] : 14;
    const sceneOx = clamp(rawOx, 0, maxOx);
    const baseFx = 65 + sceneOx;
    const standX = baseFx + 8;
    const standY = 72;
    const boxCx = Math.round(box.x + box.w / 2);
    const jumpDx = clamp(Math.round(boxCx - baseFx - 17), 6, 12);
    return {
      rawOx,
      sceneOx,
      baseFx,
      standX,
      standY,
      boxCx,
      boxY: box.y,
      jumpDx,
    };
  }

  // 狐狸时间轴
  function buildFoxSeq(kind, selfPoke) {
    const head = selfPoke
      ? [['happy_1', 0, 0], ['happy_0', 0.27, 0.20], ['sit_2', 0.58, 0.06]]
      : [['sit_2', 0, 0]];

    if (kind === 'cat') {
      return [
        ...head,
        ['sit_0', 1.28, 0.06], ['sit_1', 2.08, 0], ['sit_0', 2.23, 0],
        ['sit_2', 3.08, 0.12], ['sit_0', 4.03, 0.08], ['sniff_0', 4.83, 0.10],
        ['sit_1', 5.83, 0], ['happy_0', 6.38, 0.14], ['sit_0', 7.88, 0.08],
        ['sit_2', 8.78, 0.06], ['sit_0', 9.68, 0.06], ['sit_1', 9.98, 0], ['sit_0', 10.13, 0],
      ];
    }

    if (kind === 'apple') {
      const seq = [
        ...head,
        ['shock_1', 0.78, 0.10], ['sit_0', 1.40, 0.06], ['sniff_2', 2.25, 0.10],
        ['apple_hug', 2.75, 0.10], ['apple_bite_0', 3.55, 0.06],
      ];
      let cur = 3.85;
      for (let i = 0; i < 8; i++) { seq.push([`apple_puff_${i % 2}`, cur, 0]); cur += 0.16; }
      seq.push(['apple_look', cur, 0]); cur += 0.20;
      seq.push(['apple_bite_1', cur, 0.06]); cur += 0.30;
      for (let i = 0; i < 8; i++) { seq.push([`apple_puff_${2 + (i % 2)}`, cur, 0]); cur += 0.16; }
      seq.push(['apple_core', cur, 0.06]);
      const ts = cur + 0.95;
      seq.push(
        ['happy_1', ts, 0.14], ['sit_2', ts + 0.30, 0.06],
        ['groom_1', ts + 0.95, 0.12], ['sit_1', ts + 1.90, 0], ['sit_0', ts + 2.05, 0.04],
      );
      return seq;
    }

    if (kind === 'bell') {
      const HOP = 0.36, H0 = 4.20, H1 = H0 + 0.18 + 6 * HOP, TS = H1 + 1.00;
      const seq = selfPoke
        ? [...head]
        : [
          ['sit_2', 0, 0], ['ear_1', 0.06, 0], ['sit_2', 0.22, 0],
          ['ear_1', 0.34, 0], ['sit_2', 0.50, 0],
        ];
      seq.push(
        ['ear_0', 0.90, 0.08], ['sit_0', 1.12, 0], ['ear_0', 1.22, 0], ['sit_0', 1.40, 0],
        ['push_1', 1.85, 0.08], ['sit_0', 2.12, 0], ['push_1', 2.40, 0.08], ['sit_0', 2.67, 0],
        ['sniff_2', 3.00, 0.08], ['happy_0', 3.55, 0.14],
      );
      for (let i = 0; i < 6; i++) {
        const t = H0 + (i >= 3 ? 0.18 : 0) + i * HOP;
        seq.push(['happy_1', t, 0], ['happy_0', t + HOP - 0.06, 0.12]);
      }
      seq.push(
        ['sit_0', H1 + 0.12, 0.05], ['stretch_0', H1 + 0.55, 0.08],
        ['happy_1', TS, -0.06], ['sit_2', TS + 0.34, 0.06],
        ['happy_0', TS + 0.98, 0.12], ['groom_1', TS + 1.30, 0.06],
        ['sit_1', TS + 2.20, 0], ['sit_0', TS + 2.35, 0.04],
      );
      seq.sort((a, b) => a[1] - b[1]);
      return seq;
    }

    if (kind === 'star') {
      const O0 = 0.85, HALF = 0.62, NH = 4, O1 = O0 + HALF * NH;
      const LAND = O1 + 2.35, FL = LAND + 0.75, UP = FL + 1.35;
      const seq = [...head];
      for (let i = 0; i < NH; i++) {
        const a = O0 + i * HALF + 0.16;
        seq.push(['happy_1', a, 0], ['happy_0', a + 0.34, 0.14]);
      }
      seq.push(
        ['shock_1', O1 + 0.12, 0.08], ['sit_0', O1 + 1.35, 0.06],
        ['sit_1', LAND + 0.30, 0], ['sit_0', LAND + 0.42, 0],
        ['sit_1', FL, 0.05], ['happy_0', FL + 0.55, 0.10],
        ['sit_2', UP, 0.06], ['groom_1', UP + 1.15, 0.10],
        ['sit_1', UP + 2.10, 0], ['sit_0', UP + 2.25, 0],
      );
      seq.sort((a, b) => a[1] - b[1]);
      return seq;
    }

    if (kind === 'feather') {
      const DR = 2.60, TC = 0.36 + DR * 0.60, AC = 4.40, BK = AC + 0.95, IN = BK + 2.00;
      return [
        ...head,
        ['sit_0', 1.20, 0.04], ['sit_1', TC + 0.02, 0], ['sit_0', TC + 0.20, 0],
        ['ear_0', TC + 0.65, 0], ['sit_0', TC + 0.80, 0],
        ['sit_1', 3.00, 0], ['sneeze_0', 3.20, 0], ['sit_1', 3.50, 0], ['sneeze_0', 3.70, 0],
        ['sneeze_1', AC, 0.10],
        ['sit_1', AC + 0.75, 0.06], ['sit_0', AC + 1.15, 0], ['sit_1', AC + 1.35, 0], ['sit_0', AC + 1.50, 0],
        ['sit_2', BK + 0.90, 0.06], ['happy_0', IN + 0.60, 0.10], ['groom_1', IN + 1.20, 0.05],
        ['sit_1', IN + 2.30, 0], ['sit_0', IN + 2.45, 0],
      ];
    }

    // 亮片
    const SH = 5.25, BACK = 6.00, L = 7.75;
    return [
      ...head,
      ['stretch_0', 1.65, 0.06], ['happy_1', 1.90, 0], ['happy_0', 2.28, 0.14],
      ['sit_2', 2.50, 0], ['happy_1', 2.75, 0], ['happy_0', 3.13, 0.14],
      ['sit_0', 3.35, 0], ['sit_1', 3.80, 0], ['sit_0', 3.92, 0],
      ['snub', 4.10, 0.05], ['sit_0', 4.85, 0], ['stretch_0', 5.05, 0.06],
      ['stretch_1', SH, 0], ['sit_0', SH + 0.62, 0.10], ['sit_2', BACK + 0.10, 0.05],
      ['happy_0', L + 0.45, 0.10], ['sit_0', L + 1.60, 0.04], ['sit_1', L + 2.10, 0], ['sit_0', L + 2.22, 0],
    ];
  }

  const CAT_SEQ = [
    ['ball', 0, 0], ['ears', 0.36, -0.08], ['grow', 0.78, -0.08], ['curl', 1.23, -0.08],
    ['wake', 3.13, -0.08], ['leap', 3.58, 0], ['sit', 4.03, 0.24], ['squint', 4.43, 0],
    ['sit', 4.58, 0], ['sniff', 5.08, 0.08], ['squint', 6.38, 0.10], ['sit', 7.78, 0],
    ['curl', 8.03, 0.16], ['grow', 8.38, 0.10], ['ball', 8.63, 0.12],
  ];

  const SHOW_META = {
    cat:      { dur: 10.48, closeAt: 9.63 },
    apple:    { dur: 10.26, closeAt: 8.48 },
    bell:     { dur: 10.34, closeAt: 8.40 },
    star:     { dur: 10.38, closeAt: 8.62 },
    feather:  { dur: 10.25, closeAt: 7.69 },
    sparkles: { dur: 10.65, closeAt: 7.75 },
  };


  function bellFoxMotion(show, t) {
    const base = show.anc.baseFx;
    const HOP = 0.36, HT = 5, H0 = 4.20, H1 = H0 + 0.18 + 6 * HOP, TS = H1 + 1.00;
    const hx = [base + 3, base - 2, base - 7, base - 12, base - 7, base - 2, base + 3];
    if (t < 1.60) return { fx: base, dy: 0, face: 1 };
    if (t < 1.85) return { fx: lerp(base, base + 3, easeIO((t - 1.60) / 0.25)), dy: 0, face: 1 };
    if (t < H0) return { fx: base + 3, dy: 0, face: 1 };
    if (t < H1) {
      let q = t - H0;
      if (q >= 3 * HOP && q < 3 * HOP + 0.18) {
        return { fx: base - 12, dy: 0, face: q > 3 * HOP + 0.06 ? 1 : -1 };
      }
      if (q >= 3 * HOP) q -= 0.18;
      const i = Math.min(5, Math.floor(q / HOP));
      const u = q / HOP - i;
      return { fx: lerp(hx[i], hx[i + 1], u), dy: Math.round(HT * Math.sin(PI * u)), face: i < 3 ? -1 : 1 };
    }
    if (t < TS + 0.30) return { fx: base + 3, dy: 0, face: 1 };
    return { fx: lerp(base + 3, base, easeIO((t - TS - 0.30) / 0.30)), dy: 0, face: 1 };
  }

  function starFoxMotion(show, t) {
    const base = show.anc.baseFx;
    const O0 = 0.85, HALF = 0.62, NH = 4, O1 = O0 + HALF * NH;
    if (t >= O0 && t < O1 + 0.10) {
      const i = Math.min(NH - 1, Math.floor(Math.max(0, t - O0) / HALF));
      const q = t - O0 - i * HALF - 0.16;
      const f = i % 2 === 0 ? -1 : 1;
      if (q < 0) return { fx: base, dy: 0, face: i ? -f : 1 };
      if (q < 0.34) {
        const u = q / 0.34;
        return { fx: base + f * 4 * Math.sin(PI * u), dy: Math.round(6 * Math.sin(PI * u)), face: f };
      }
      return { fx: base, dy: 0, face: f };
    }
    return { fx: base, dy: 0, face: 1 };
  }

  function foxMotion(show, t) {
    const base = show.anc.baseFx;
    if (show.selfPoke && t < 0.27) {
      const u = clamp((t + SELF_JUMP_HALF) / (SELF_JUMP_HALF * 2), 0, 1);
      return { fx: base + show.anc.jumpDx * Math.sin(PI * u), dy: Math.round(8 * Math.sin(PI * u)), face: 1, wig: 0 };
    }
    const k = show.kind;
    if (k === 'cat') {
      let fx = base;
      if (t >= 4.83 && t < 5.08) fx = lerp(base, base + 4, easeIO((t - 4.83) / 0.25));
      else if (t >= 5.08 && t < 6.38) fx = base + 4;
      else if (t >= 6.38 && t < 6.53) fx = base + 3;
      else if (t >= 6.53 && t < 7.88) fx = base + 2;
      else if (t >= 7.88) fx = lerp(base + 2, base, easeIO((t - 7.88) / 0.20));
      return { fx, dy: 0, face: 1, wig: 0 };
    }
    if (k === 'apple') {
      const TS = 7.86;
      let fx = base;
      if (t >= 2.25 && t < 2.75) fx = base + 1;
      else if (t >= 2.75 && t < TS + 0.30) fx = base + 3;
      else if (t >= TS + 0.30) fx = lerp(base + 3, base, easeIO((t - TS - 0.30) / 0.30));
      return { fx, dy: 0, face: 1, wig: 0 };
    }
    if (k === 'bell') {
      const m = bellFoxMotion(show, t);
      return { ...m, wig: 0 };
    }
    if (k === 'star') {
      const m = starFoxMotion(show, t);
      return { ...m, wig: 0 };
    }
    if (k === 'feather') {
      const AC = 4.40, BK = AC + 0.95;
      let fx = base;
      if (t >= AC && t < AC + 0.28) {
        const u = (t - AC) / 0.28;
        fx = base - 5 * (1 - (1 - u) * (1 - u));
      } else if (t >= AC + 0.28 && t < BK + 0.55) {
        fx = base - 5;
      } else if (t >= BK + 0.55) {
        fx = lerp(base - 5, base, easeIO((t - BK - 0.55) / 0.35));
      }
      return { fx, dy: 0, face: 1, wig: 0 };
    }
    // 亮片
    const SH = 5.25;
    let dx = 0, dy = 0, wig = 0;
    for (const s of [1.90, 2.75]) {
      if (t >= s && t < s + 0.38) {
        const u = (t - s) / 0.38;
        dx = 3 * Math.sin(PI * u);
        dy = Math.round(7 * Math.sin(PI * u));
      }
    }
    if (t >= SH && t < SH + 0.62) {
      wig = Math.floor((t - SH) / 0.08) % 2 === 0 ? -1 : 1;
    }
    return { fx: base + dx, dy, face: 1, wig };
  }

  // 道具位置
  function catFrameAt(show, t, cn) {
    const { box, anc } = show;
    const hoverX = clamp(anc.boxCx - 11, 0, 104);
    const hoverY = box.y - 18;
    const base = anc.baseFx;
    if (t < 3.58) {
      const off = { ball: 0, ears: 0, grow: 2, curl: 3, wake: 5 }[cn] || 0;
      const x = clamp(hoverX + off, 0, 104);
      const pokeIdx = t < 0.36 ? Math.floor((t + 1e-6) / STEP_DT) : -1;
      const pokes = Nest.gifts.POKES;
      const up = pokeIdx >= 0 && pokeIdx < pokes.length ? pokes[pokeIdx][0] : (Math.floor(t / 0.6) % 2);
      const flat = pokeIdx >= 0 && pokeIdx < pokes.length && pokes[pokeIdx][1] > 0;
      return { x, y: hoverY - up, clip: false, flat, air: true };
    }
    if (t < 4.03) {
      const u = (t - 3.58) / 0.45;
      const sx = clamp(hoverX + 5, 0, 104);
      const ex = clamp(base + 21, 0, 104);
      return { x: lerp(sx, ex, u), y: lerp(hoverY, 57, u * u) - 3 * Math.sin(PI * u), clip: false, flat: false, air: false };
    }
    if (t < 8.03) {
      const gx = clamp(base + (cn === 'sniff' ? 19 : 20), 0, 104);
      return { x: gx, y: 56, clip: false, flat: false, air: false };
    }
    if (t < 8.83) {
      const off = { curl: 18, grow: 16, ball: 15 }[cn] ?? 15;
      return { x: clamp(base + off, 0, 104), y: 56, clip: false, flat: false, air: false };
    }
    if (t < 9.38) {
      const u = (t - 8.83) / 0.55;
      const sx = clamp(base + 15, 0, 104);
      return { x: lerp(sx, hoverX, u), y: lerp(56, hoverY, u) - 9 * Math.sin(PI * u), clip: false, flat: false, air: false };
    }
    if (t < 9.60) {
      const u = (t - 9.38) / 0.22;
      return { x: hoverX, y: lerp(hoverY, box.y - 5, u * u), clip: true, flat: false, air: false };
    }
    return null;
  }

  function applePropAt(show, t) {
    const { box, anc } = show;
    const base = anc.baseFx;
    const hx = clamp(Math.round(box.x + (box.w - 5) / 2), 0, 115);
    const hyBottom = box.y - 2;
    const landX = Math.min(base + 30, 108);
    const rollIm = (x, b, k = null) => {
      let idx = k;
      if (idx == null) {
        idx = Math.round((x - (base + 15)) / (2.6 * (PI / 4)));
      }
      idx = ((idx % 8) + 8) % 8;
      const im = Nest.img[`apple_roll_${idx}`] || Nest.img.apple;
      const liftStem = idx === 4 && b >= 72 ? 1 : 0;
      return { im, x: x - 2, bottom: b + 2 - liftStem, clip: false };
    };
    if (t < 0.36) {
      const q = Math.min(8, Math.floor((t + 1e-6) / STEP_DT));
      const [u, f] = Nest.gifts.POKES[q];
      const ap = Nest.img.apple;
      return { im: f ? Nest.gifts.flatSprite(ap, f) : ap, x: hx, bottom: hyBottom - u, clip: false };
    }
    if (t < 0.78) {
      const u = (t - 0.36) / 0.42;
      return rollIm(lerp(hx, landX, u), lerp(hyBottom, 72, u * u) - 3 * Math.sin(PI * u), Math.round(u * 7));
    }
    if (t < 1.06) {
      const u = (t - 0.78) / 0.28;
      return rollIm(lerp(landX, landX - 2, u), 72 - 4 * Math.sin(PI * u));
    }
    if (t < 2.05) {
      const u = (t - 1.06) / 0.99;
      return rollIm(lerp(landX - 2, base + 13.4, 1 - Math.pow(1 - u, 1.8)), 72);
    }
    if (t < 2.30) {
      return rollIm(lerp(base + 13.4, base + 15, easeIO((t - 2.05) / 0.25)), 72);
    }
    if (t < 2.75) {
      return { im: Nest.img.apple, x: base + 15, bottom: 72, clip: false };
    }
    const TS = 7.86;
    if (t >= TS + 0.05 && t < TS + 0.58) {
      const u = (t - TS - 0.05) / 0.53;
      const core = rot90(Nest.img.apple_core, Math.floor(u * 4));
      const cx = lerp(base + 15, hx, u);
      const cy = lerp(64, box.y + 1, u) - 15 * Math.sin(PI * u);
      return { im: core, x: cx, bottom: cy + (core ? core.height : 5), clip: u > 0.5 };
    }
    return null;
  }

  function bellPropAt(show, t) {
    const { box, anc } = show;
    const base = anc.baseFx;
    const hx = clamp(Math.round(box.x + (box.w - 5) / 2), 0, 115);
    const hy = box.y - 8;
    const bx = clamp(base + 19, 4, 114);
    const H0 = 4.20, HOP = 0.36, H1 = H0 + 0.18 + 6 * HOP, TS = H1 + 1.00;
    if (t < 0.50) {
      const u = t < 0.36 ? Nest.gifts.POKES[Math.floor((t + 1e-6) / STEP_DT)][0] : 0;
      const f = t < 0.36 ? Nest.gifts.POKES[Math.floor((t + 1e-6) / STEP_DT)][1] : 0;
      return { x: hx, y: hy - u, clip: false, flat: f };
    }
    if (t < 0.90) {
      const u = (t - 0.50) / 0.40;
      return { x: lerp(hx, bx, u), y: lerp(hy, 66, u * u) - 2 * Math.sin(PI * u), clip: false, flat: 0 };
    }
    if (t < 1.16) {
      const u = (t - 0.90) / 0.26;
      return { x: bx, y: 66 - 4 * Math.sin(PI * u), clip: false, flat: 0 };
    }
    if (t < 1.34) {
      const u = (t - 1.16) / 0.18;
      return { x: bx, y: 66 - 2 * Math.sin(PI * u), clip: false, flat: 0 };
    }
    for (const s of [1.92, 2.47]) {
      if (t >= s && t < s + 0.16) return { x: bx, y: 66 - 2 * Math.sin(PI * (t - s) / 0.16), clip: false, flat: 0 };
      if (t >= s + 0.16 && t < s + 0.26) return { x: bx, y: 65, clip: false, flat: 0 };
    }
    if (t < 3.55) return { x: bx, y: 66, clip: false, flat: 0 };
    if (t < TS + 0.04) {
      const cur = bellFoxMotion(show, t);
      const prev = bellFoxMotion(show, Math.max(3.55, t - 0.06));
      const lagDy = clamp(prev.dy, cur.dy - 1, cur.dy + 1);
      const low = show.foxPose === 'stretch_0' ? 2 : 0;
      const sqDip = show.foxSp.sq > 0.05 ? 1 : 0;
      return {
        x: Math.round(cur.fx) + (cur.face > 0 ? 13 : -2),
        y: 63 + low + sqDip - lagDy,
        clip: false,
        flat: 0,
      };
    }
    if (t < TS + 0.82) {
      const u = (t - TS - 0.04) / 0.78;
      return {
        x: lerp(base + 16, hx, u),
        y: lerp(62, box.y + 1, u) - 20 * Math.sin(PI * u),
        clip: u > 0.5,
        flat: 0,
      };
    }
    return null;
  }

  function starPropAt(show, t) {
    const { box, anc } = show;
    const base = anc.baseFx;
    const hx = clamp(Math.round(box.x + (box.w - 5) / 2), 0, 115);
    const hy = box.y - 7;
    const O0 = 0.85, HALF = 0.62, NH = 4, O1 = O0 + HALF * NH;
    const LAND = O1 + 2.35, FL = LAND + 0.75, UP = FL + 1.35;
    const orb = (th) => [base + 6 + 17 * Math.cos(th), 51 - 9 * Math.sin(th)];
    if (t < 0) return null;
    if (t < 0.36) {
      const q = Math.min(8, Math.floor((t + 1e-6) / STEP_DT));
      return { x: hx, y: hy - Nest.gifts.POKES[q][0], clip: false, flat: Nest.gifts.POKES[q][1] };
    }
    if (t < O0) {
      const u = easeIO((t - 0.36) / (O0 - 0.36));
      const [ox, oy] = orb(0.35);
      return { x: lerp(hx, ox, u), y: lerp(hy, oy, u) - 5 * Math.sin(PI * u), clip: false, flat: 0 };
    }
    if (t < O1) {
      const th = 0.35 + ((t - O0) / HALF) * PI;
      const [ox, oy] = orb(th);
      return { x: ox, y: oy, clip: false, flat: 0 };
    }
    const topX = base + 8, topY = 45;
    if (t < O1 + 1.40) {
      const u = easeIO((t - O1) / 0.50);
      const [ex, ey] = orb(0.35 + NH * PI);
      const bob = u >= 1 ? (Math.floor((t - O1) / 0.5) % 2) : 0;
      return { x: lerp(ex, topX, u), y: lerp(ey, topY, u) - bob, clip: false, flat: 0 };
    }
    if (t < LAND) {
      const u = (t - O1 - 1.40) / (LAND - O1 - 1.40);
      const sx = lerp(topX, base + 14, easeIO(u)) + 1.5 * Math.sin(u * PI * 2) * (1 - u);
      const sy = lerp(topY, 58, u * u * (3 - 2 * u));
      return { x: sx, y: sy, clip: false, flat: 0 };
    }
    if (t < UP) return { x: base + 14, y: 58, clip: false, flat: 0 };
    if (t < UP + 0.80) {
      const u = (t - UP) / 0.80;
      return {
        x: lerp(base + 14, hx, easeIO(u)),
        y: lerp(58, box.y + 2, u) - 17 * Math.sin(PI * u),
        clip: u > 0.5,
        flat: 0,
      };
    }
    return null;
  }

  function featherPropAt(show, t) {
    const { box, anc } = show;
    const base = anc.baseFx;
    const cxBox = anc.boxCx;
    const cyBox = box.y - 7;
    const DR = 2.60, AC = 4.40, BK = AC + 0.95, IN = BK + 2.00;
    const peakX = Math.min(base + 36, 112);
    if (t < 0.36) {
      const q = Math.min(8, Math.floor((t + 1e-6) / STEP_DT));
      return { rot: 0, cx: cxBox, cy: cyBox - Nest.gifts.POKES[q][0], clip: false, flat: Nest.gifts.POKES[q][1] };
    }
    if (t < 0.36 + DR) {
      const u = (t - 0.36) / DR;
      const x = (base + 24.5) + 4.5 * Math.sin(2.5 * PI * u) + (u < 0.2 ? -1.5 * (1 - u) : 0);
      const y = 48 + 21 * Math.pow(u, 0.8);
      return { rot: 3, cx: x, cy: y, clip: false, flat: 0 };
    }
    if (t < AC) return { rot: 3, cx: Math.min(base + 29, 113), cy: 69, clip: false, flat: 0 };
    if (t < BK) {
      const u = (t - AC) / (BK - AC);
      const v = 1 - Math.pow(1 - u, 2.6);
      const rots = [3, 0, 1, 2, 3, 0];
      return {
        rot: rots[Math.min(5, Math.floor(v * 5.99))],
        cx: lerp(Math.min(base + 29, 113), peakX, v),
        cy: lerp(68, 40, v),
        clip: false,
        flat: 0,
      };
    }
    if (t < IN) {
      const u = (t - BK) / (IN - BK);
      const w = Math.sin(u * PI * 3);
      return {
        rot: 0,
        cx: lerp(peakX, cxBox, easeIO(u)) + 4 * w * (1 - u),
        cy: lerp(40, box.y - 6, u) - 1.2 * Math.abs(w) * (1 - u),
        clip: false,
        flat: 0,
      };
    }
    if (t < IN + 0.32) {
      const u = (t - IN) / 0.32;
      return { rot: 0, cx: cxBox, cy: box.y - 6 + 13 * u * u, clip: true, flat: 0 };
    }
    return null;
  }

  function sparkleChipPos(show, idx, t) {
    const { box, anc } = show;
    const ox = anc.sceneOx;
    const [sRaw, eRaw, , lt] = SPARKLE_CHIPS[idx];
    const sx = clamp(sRaw[0] + ox, 2, 117), sy = sRaw[1];
    const ex = clamp(eRaw[0] + ox, 2, 117), ey = eRaw[1];
    const B0 = 0.36, SH = 5.25, BACK = 6.00;
    const bx = anc.boxCx, by = box.y;
    if (t < B0) return null;
    if (t < B0 + 0.55) {
      const u = (t - B0) / 0.55;
      const v = 1 - Math.pow(1 - u, 3);
      return { x: lerp(bx, sx, v), y: lerp(by - 6, sy, v), landed: false, returning: false };
    }
    if (t < SH + 0.05) {
      const u = Math.min(1, (t - B0 - 0.55) / (lt - B0 - 0.55));
      const sway = 1.6 * Math.sin((t + 2.50) * 2.6 + idx * 1.7) * (1 - u) * Math.min(1, u * 6);
      return { x: lerp(sx, ex, u) + sway, y: lerp(sy, ey, u), landed: u >= 1, returning: false };
    }
    const fx = clamp(ex + (ex - (anc.baseFx + 7)) * 0.9, 2, 117);
    const fy = clamp(ey - (9 + (idx * 5) % 9), 10, 74);
    const st = BACK + idx * 0.07;
    if (t < st) {
      const u = Math.min(1, (t - SH - 0.05) / 0.40);
      const v = 1 - Math.pow(1 - u, 2);
      const bob = u >= 1 ? (Math.floor((t + 2.50) / 0.3 + idx) % 2) : 0;
      return { x: lerp(ex, fx, v), y: lerp(ey, fy, v) - bob, landed: false, returning: false };
    }
    const u = (t - st) / 0.80;
    if (u >= 1) return null;
    const eu = easeIO(u);
    const mx = (fx + bx) / 2, my = 34;
    const x = (1 - eu) * (1 - eu) * fx + 2 * eu * (1 - eu) * mx + eu * eu * bx;
    const y = (1 - eu) * (1 - eu) * fy + 2 * eu * (1 - eu) * my + eu * eu * (by + 3);
    if (y > by && t > st + 0.60) return null;
    return { x, y, landed: false, returning: true };
  }


  Nest._giftShowsData = {
    PI, STEP_DT, SELF_CROUCH, SELF_JUMP_HALF, SELF_PRE_DUR,
    SPARKLE_CHIPS, CAT_SEQ, SHOW_META,
    rot90, catBreathIm, drawStarGlow, drawChip, drawFxIcon, drawSpriteClipped,
    stepSeq, anchorFor, buildFoxSeq,
    bellFoxMotion, starFoxMotion, foxMotion,
    catFrameAt, applePropAt, bellPropAt, starPropAt, featherPropAt, sparkleChipPos,
  };
})();
