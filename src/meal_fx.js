// 眼泪、水、灰和通用画法
(() => {
  const { clamp, easeIO } = Nest;
  const { X_MIN, X_MAX, Y_BACK, Y_FRONT } = Nest.Fox.AREA;

  const HOP_STEP = 0.28;
  const TEAR_J = [122, 200, 244];
  const TEAR_K = [223, 246, 255];
  const DUST_C = [246, 236, 214];
  const BURP_C = [255, 250, 240];

  // 挂泪像素位置
  const CHEEK_TEAR = {
    wake_0: [11, 9],
    walk_1: [11, 6],
    walk_2: [11, 6],
    sit_0:  [11, 7],
    sit_1:  [11, 7],
    ear_0:  [11, 7],
    look:   [11, 7],
    bow:    [11, 9],
    chew_0: [11, 8],
    chew_1: [11, 7],
  };

  const squishCache = new Map();
  function squishSprite(im, k, cutY = 12) {
    if (!im || !k) return im;
    const key = `${im.src || ''}|${im.width}x${im.height}|${k}|${cutY}`;
    if (im.src && squishCache.has(key)) return squishCache.get(key);
    const cv = document.createElement('canvas');
    cv.width = im.width;
    cv.height = im.height;
    const g = cv.getContext('2d');
    g.imageSmoothingEnabled = false;
    const topH = Math.max(0, cutY - k);
    if (topH > 0) g.drawImage(im, 0, 0, im.width, topH, 0, k, im.width, topH);
    if (cutY < im.height) g.drawImage(im, 0, cutY, im.width, im.height - cutY, 0, cutY, im.width, im.height - cutY);
    cv.fox = im.fox;
    cv.src = key;
    if (im.src) squishCache.set(key, cv);
    return cv;
  }

  // 抽行和按列拉宽
  const sliceCache = new Map();
  function sliceSprite(im, cutRows, opts = null) {
    if (!im || !cutRows || !cutRows.length) return im;
    const dupCol = opts && opts.dupCol != null ? opts.dupCol : -1;
    const dupCount = opts && opts.dupCount > 0 ? opts.dupCount : 0;
    const outline = !!(opts && opts.outline);
    const key = `${im.src || ''}|sl:${cutRows.join(',')}|${dupCol}x${dupCount}|${outline ? 1 : 0}`;
    if (im.src && sliceCache.has(key)) return sliceCache.get(key);

    const w = im.width, h = im.height;
    const cut = new Set(cutRows);
    const ys = [];
    for (let y = 0; y < h; y++) if (!cut.has(y)) ys.push(y);
    const xs = [];
    if (dupCol >= 0 && dupCount > 0) {
      const col = Math.min(dupCol, w - 1);
      for (let x = 0; x < Math.min(dupCol, w); x++) xs.push(x);
      for (let n = 0; n < dupCount; n++) xs.push(col);
      for (let x = Math.min(dupCol, w); x < w; x++) xs.push(x);
    } else {
      for (let x = 0; x < w; x++) xs.push(x);
    }

    const srcCv = document.createElement('canvas');
    srcCv.width = w;
    srcCv.height = h;
    const sctx = srcCv.getContext('2d');
    sctx.drawImage(im, 0, 0);
    const sd = sctx.getImageData(0, 0, w, h).data;

    const ow = xs.length, oh = ys.length;
    const cv = document.createElement('canvas');
    cv.width = ow;
    cv.height = oh;
    const g = cv.getContext('2d');
    const mid = g.createImageData(ow, oh);
    const md = mid.data;
    for (let j = 0; j < oh; j++) {
      const sy = ys[j];
      for (let i = 0; i < ow; i++) {
        const si = (sy * w + xs[i]) * 4;
        const di = (j * ow + i) * 4;
        md[di] = sd[si];
        md[di + 1] = sd[si + 1];
        md[di + 2] = sd[si + 2];
        md[di + 3] = sd[si + 3];
      }
    }

    if (outline) {
      const out = g.createImageData(ow, oh);
      const od = out.data;
      od.set(md);
      for (let y = 0; y < oh; y++) {
        for (let x = 0; x < ow; x++) {
          const di = (y * ow + x) * 4;
          if (md[di + 3] > 0) continue;
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const u = x + dx, v = y + dy;
            if (u < 0 || u >= ow || v < 0 || v >= oh) continue;
            const ni = (v * ow + u) * 4;
            if (md[ni + 3] > 0 && !(md[ni] === 90 && md[ni + 1] === 42 && md[ni + 2] === 18)) {
              od[di] = 90; od[di + 1] = 42; od[di + 2] = 18; od[di + 3] = 255;
              break;
            }
          }
        }
      }
      g.putImageData(out, 0, 0);
    } else {
      g.putImageData(mid, 0, 0);
    }

    cv.fox = im.fox;
    cv.src = key;
    if (im.src) sliceCache.set(key, cv);
    return cv;
  }

  function litRgb(rgb, x, y, strength = 1) {
    const { m } = Nest.light.at(x, y);
    const mr = 1 + (m[0] - 1) * strength;
    const mg = 1 + (m[1] - 1) * strength;
    const mb = 1 + (m[2] - 1) * strength;
    const r = Math.min(255, Math.round(rgb[0] * mr));
    const g = Math.min(255, Math.round(rgb[1] * mg));
    const b = Math.min(255, Math.round(rgb[2] * mb));
    return `rgb(${r},${g},${b})`;
  }

  function drawPx(ctx, x, y, rgb, alpha = 1, strength = 1) {
    const rx = Math.round(x), ry = Math.round(y);
    if (rx < 0 || rx >= 120 || ry < 0 || ry >= 90 || alpha <= 0.01) return;
    const prev = ctx.globalAlpha;
    ctx.globalAlpha = prev * alpha;
    ctx.fillStyle = litRgb(rgb, rx, ry, strength);
    ctx.fillRect(rx, ry, 1, 1);
    ctx.globalAlpha = prev;
  }

  function drawPuddle(ctx, cx, groundY, r) {
    if (r <= 0.05) return;
    const a1 = r > 1 ? 200 / 255 : 120 / 255;
    const x0 = Math.round(cx - r), x1 = Math.round(cx + r);
    for (let x = x0; x <= x1; x++) drawPx(ctx, x, groundY + 1, TEAR_J, a1);
    if (r > 3) {
      for (let x = x0 + 2; x <= x1 - 2; x++) drawPx(ctx, x, groundY + 2, TEAR_J, 150 / 255);
    }
    if (r > 1.5) drawPx(ctx, cx - 1, groundY + 1, TEAR_K, 230 / 255);
  }

  function drawTearFall(ctx, x, y0, groundY, q) {
    if (q < 0 || q >= 1) return;
    const y = y0 + q * q * (groundY + 1 - y0);
    drawPx(ctx, x, y, TEAR_K, 1);
    drawPx(ctx, x, Math.min(groundY + 1, y + 1), TEAR_J, 1);
  }

  function drawDustSpread(ctx, cx, groundY, q, spreadBase = 8, spreadMul = 4) {
    if (q < 0 || q >= 1) return;
    const a = (220 / 255) * (1 - q);
    for (const s of [-1, 1]) {
      for (const k of [0, 1]) {
        drawPx(ctx, cx + s * (spreadBase + q * spreadMul + k * 2), groundY - 1 - k - q * 2, DUST_C, a);
      }
    }
  }

  function drawGhostImg(ctx, name, x, y, flip = false, alpha = 0.95) {
    const im = Nest.img[name] || Nest.img.ghost;
    if (!im || alpha <= 0.01) return;
    const rx = Math.round(x), ry = Math.round(y);
    const litIm = Nest.light.lit(im, rx + im.width / 2, ry + im.height / 2, 0.80);
    ctx.save();
    ctx.globalAlpha = alpha;
    if (flip) {
      ctx.translate(rx * 2 + im.width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(litIm, rx, ry);
    ctx.restore();
  }

  function drawFoxFrame(ctx, name, x, y, groundY, face, opts = null) {
    const raw = Nest.img[name] || Nest.img.fox_sit_0;
    if (!raw) return null;
    let im = Nest.scarf.recolor(raw);
    if (opts && opts.sliceRows) {
      im = sliceSprite(im, opts.sliceRows, opts.sliceOpts);
    } else if (opts && opts.squashPx) {
      const sp = opts.squashPx;
      im = Nest.squash(im, Math.max(4, im.width + sp), Math.max(4, im.height - sp), `${im.src || name}|sq${sp}`);
    } else if (opts && opts.squish) {
      im = squishSprite(im, opts.squish, (opts && opts.cutY) || 12);
    }
    const sx = Math.round(x);
    const lift = Math.max(0, groundY - y);
    const shW = opts && opts.shadowW != null ? opts.shadowW : Math.max(6, 14 - Math.round(lift));
    if (!opts || opts.shadow !== false) {
      const shOx = opts && opts.shadowOx ? opts.shadowOx : 0;
      Nest.light.drawShadow(ctx, Math.round(sx - shW / 2 + shOx), Math.round(groundY), shW, (opts && opts.shadowAlpha) || 0.25);
    }
    const ox = Math.round(sx - im.width / 2);
    const oy = Math.round(y - im.height);
    const sampleY = opts && opts.sampleY != null ? opts.sampleY : y - 6;
    const litIm = Nest.light.lit(im, sx, sampleY, 0.62);
    ctx.save();
    if (face < 0) {
      ctx.translate(ox * 2 + im.width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(litIm, ox, oy);
    ctx.restore();

    if (opts && opts.cheekTear) {
      const pt = CHEEK_TEAR[opts.cheekTear];
      if (pt) {
        const tx = face < 0 ? ox + (im.width - 1 - pt[0]) : ox + pt[0];
        const ty = oy + pt[1] + (opts.squish ? opts.squish : 0);
        drawPx(ctx, tx, ty, TEAR_J, 1, 0.62);
      }
    }
    return { ox, oy, w: im.width, h: im.height };
  }

  function evalSeq(seq, t) {
    let hit = seq[0];
    for (let i = 0; i < seq.length; i++) {
      if (seq[i][0] <= t + 1e-6) hit = seq[i];
      else break;
    }
    return hit;
  }

  function evalPath(t, ks) {
    if (t <= ks[0][0]) return [ks[0][1], ks[0][2]];
    for (let i = 0; i < ks.length - 1; i++) {
      const a = ks[i], b = ks[i + 1];
      if (t < b[0]) {
        const q = easeIO((t - a[0]) / (b[0] - a[0]));
        return [a[1] + (b[1] - a[1]) * q, a[2] + (b[2] - a[2]) * q];
      }
    }
    const last = ks[ks.length - 1];
    return [last[1], last[2]];
  }

  function canFoxReact(fox, skip = 'mealShow') {
    if (!fox || Nest.hand.holding || Nest.eggs.isPlaying() || Nest.eggs.isFading()) return false;
    if (Nest.foxShowBusy(skip)) return false;
    if (fox.sleepBusy() || fox.eating || fox.writingBook || fox.usingCamera) return false;
    if (fox.onHighSpot() || fox.inHollow()) return false;
    if (fox.openedGiftBox >= 0 || fox.watchingGiftBox >= 0) return false;
    return ['idle', 'hop'].includes(fox.state);
  }

  function placeFoxOnFloor(fox, minX = 48, maxX = 88) {
    fox.interrupt();
    if (fox.onHighSpot() || fox.inHollow()) {
      fox.x = clamp(fox.x, minX, maxX);
      fox.y = fox.floor = 80;
    }
  }

  function pickFaceForSpace(x, y, face, needFront = 18) {
    const minLeft = y < 81 ? Nest.room.BOUNDS.stumpX + 6 : X_MIN + 4;
    if (face > 0 && x + needFront > X_MAX) return -1;
    if (face < 0 && x - needFront < minLeft) return 1;
    return face || 1;
  }

  function pickPlateStand(plate, fox, gap = 8) {
    const ty = clamp(plate.bottom(), Y_BACK, Y_FRONT);
    const minLeft = ty < 81 ? Nest.room.BOUNDS.stumpX : X_MIN;
    const leftX = plate.x - gap;
    const rightX = plate.x + plate.w + gap;
    const leftOk = leftX >= minLeft;
    const rightOk = rightX <= X_MAX;
    if (leftOk && (!rightOk || Math.abs(fox.x - leftX) <= Math.abs(fox.x - rightX))) {
      return { x: clamp(leftX, minLeft, X_MAX), y: ty, face: 1 };
    }
    if (rightOk) return { x: clamp(rightX, minLeft, X_MAX), y: ty, face: -1 };
    return { x: clamp(leftX, minLeft, X_MAX), y: ty, face: 1 };
  }

  function nearestEmptyFloorPlate(x, y) {
    return (Nest.food.plates || [])
      .filter((p) => Nest.food.onFloor(p) && p.cookies <= 0 && !Nest.foodFx.isPlateBusy(p))
      .sort((a, b) => Math.hypot(a.x + a.w / 2 - x, a.bottom() - y) - Math.hypot(b.x + b.w / 2 - x, b.bottom() - y))[0] || null;
  }

  function cookieStillNear(c, fx, fy, face) {
    if (!c || !Nest.cookie.floor.includes(c) || !c.rest || c.fading) return false;
    return Math.abs(c.x - (fx + 10 * face)) < 16 && Math.abs((c.y + 1) - fy) < 10;
  }

  function syncFoxToAct(fox, act) {
    fox.x = clamp(act.x, X_MIN, X_MAX);
    fox.y = act.y;
    fox.floor = act.groundY;
    fox.face = act.face;
    fox.lift = Math.max(0, act.groundY - act.y);
  }

  Nest._mealFx = {
    HOP_STEP, TEAR_J, TEAR_K, DUST_C, BURP_C, CHEEK_TEAR,
    squishSprite, sliceSprite,
    drawPx, drawPuddle, drawTearFall, drawDustSpread, drawGhostImg, drawFoxFrame,
    evalSeq, evalPath,
    canFoxReact, placeFoxOnFloor, pickFaceForSpace, pickPlateStand,
    nearestEmptyFloorPlate, cookieStillNear, syncFoxToAct,
  };
})();
