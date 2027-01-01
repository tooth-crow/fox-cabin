(() => {
  const { clamp, lerp, easeIO, compileSeq } = Nest;
  const { mkStep, sumDur, ACTS, IDLE_POOL, buildItemShow } = Nest._wardrobeShows;

  const SW = 46, SH = 31;
  const panel = document.getElementById('wardrobe');
  const stageCvs = document.getElementById('wStage');
  const sctx = stageCvs ? stageCvs.getContext('2d') : null;
  if (sctx) sctx.imageSmoothingEnabled = false;

  // 舞台底图
  const stageBg = document.createElement('canvas');
  stageBg.width = SW;
  stageBg.height = SH;

  (function buildStageBg() {
    const g = stageBg.getContext('2d');
    const im = g.createImageData(SW, SH);
    const d = im.data;
    const FLOOR_Y = 23, APRON_Y = 29, CX = 22.5;
    const mix = (c1, c2, a) => {
      const k = clamp(a, 0, 1);
      return [
        Math.round(c1[0] * (1 - k) + c2[0] * k),
        Math.round(c1[1] * (1 - k) + c2[1] * k),
        Math.round(c1[2] * (1 - k) + c2[2] * k),
      ];
    };
    const setPx = (x, y, rgb) => {
      const i = (y * SW + x) * 4;
      d[i] = rgb[0]; d[i + 1] = rgb[1]; d[i + 2] = rgb[2]; d[i + 3] = 255;
    };

    for (let y = 0; y < SH; y++) {
      for (let x = 0; x < SW; x++) {
        let col;
        if (y < FLOOR_Y) {
          const fold = 0.5 + 0.5 * Math.sin(x * 1.15);
          col = mix([0x38, 0x0b, 0x12], [0x64, 0x14, 0x1e], fold);
          if (y < 6) col = mix(col, [0x14, 0x0a, 0x0c], 0.35 * (1 - y / 6));
          if (y === FLOOR_Y - 1) col = [0x24, 0x14, 0x10];
          const dx = (x - CX) / 15.5, dy = (y - 14.5) / 13.0;
          const d2 = dx * dx + dy * dy;
          if (d2 < 1) col = mix(col, [255, 195, 125], 0.45 * Math.pow(1 - d2, 0.75));
          const edge = Math.min(x, SW - 1 - x);
          if (edge < 3) col = mix(col, [0x1a, 0x05, 0x08], 0.55 - edge * 0.16);
        } else if (y < APRON_Y) {
          if (y === FLOOR_Y) col = [0x5a, 0x39, 0x26];
          else if (y === 26) col = [0x52, 0x33, 0x21];
          else if (y === APRON_Y - 1) col = [0x7a, 0x52, 0x35];
          else col = [0x63, 0x40, 0x2a];
          const ex = (x - CX) / 16.5, ey = (y - 26.2) / 2.6;
          const d2 = ex * ex + ey * ey;
          if (d2 <= 1) {
            const a = d2 <= 0.45 ? 0.50 : (d2 <= 0.78 ? 0.32 : 0.16);
            col = mix(col, [255, 196, 110], a);
          }
        } else {
          col = y === APRON_Y ? [0x3c, 0x23, 0x17] : [0x2c, 0x19, 0x10];
        }
        setPx(x, y, col);
      }
    }
    g.putImageData(im, 0, 0);
  })();


  function put(im, x, y, a = 1, flip = false) {
    if (!im || !sctx || a <= 0.01) return;
    const rx = Math.round(x), ry = Math.round(y);
    sctx.save();
    sctx.globalAlpha = a;
    if (flip) {
      sctx.translate(rx * 2 + im.width, 0);
      sctx.scale(-1, 1);
    }
    sctx.drawImage(im, rx, ry);
    sctx.restore();
  }

  function emo(name, x, y, t, t0, d = 0.8, rise = 3) {
    if (t < t0 || t >= t0 + d) return;
    const im = Nest.img[`fx_${name}`];
    if (im) put(im, x, y - Math.round(((t - t0) / d) * rise));
  }

  function steam(x, y, t, a = 0.7) {
    const im = Nest.img[`steam_${Math.floor(t / 0.35) % 3}`];
    if (im) put(im, x - 1, y - 6, a);
  }

  let featherRot = null;
  function getFeatherRot90() {
    if (featherRot) return featherRot;
    const fe = Nest.img.feather;
    if (!fe) return null;
    const cv = document.createElement('canvas');
    cv.width = fe.height;
    cv.height = fe.width;
    const g = cv.getContext('2d');
    g.imageSmoothingEnabled = false;
    g.translate(fe.height, 0);
    g.rotate(Math.PI / 2);
    g.drawImage(fe, 0, 0);
    featherRot = cv;
    return featherRot;
  }

  function drawStarCircle(cx, cy, r, a) {
    const r2 = r * r;
    const x0 = Math.max(0, Math.floor(cx - r));
    const x1 = Math.min(SW - 1, Math.ceil(cx + r));
    const y0 = Math.max(0, Math.floor(cy - r));
    const y1 = Math.min(SH - 1, Math.ceil(cy + r));
    sctx.fillStyle = `rgba(255,214,120,${a})`;
    for (let yy = y0; yy <= y1; yy++) {
      for (let xx = x0; xx <= x1; xx++) {
        if ((xx - cx) * (xx - cx) + (yy - cy) * (yy - cy) < r2) {
          sctx.fillRect(xx, yy, 1, 1);
        }
      }
    }
  }



  const drawG = { sctx, SW, SH, put, emo, steam, getFeatherRot90, drawStarCircle };
  let itemShow = null;
  let itemWatchT = 0;

  // 推拉参数
  const IND = { heavy: 2.5, slide: 1.5, jelly: 2.1, leaf: 1.9, roll: 1.8, light: 1.35 };
  const OUTD = { heavy: 2.2, slide: 1.2, jelly: 1.8, leaf: 1.65, roll: 1.2, light: 1.15 };
  const SHEAR_K = { heavy: 2.8, leaf: 3.0, jelly: 2.4 };
  const STAGE_SPEC = {
    gramo:        { feel: 'heavy', img: 'gramophone',    ix: 21, iy: 3,    fx: 11, shearRows: 13 },
    book:         { feel: 'slide', img: 'book_closed',   ix: 27, iy: 21,   fx: 16 },
    camera:       { feel: 'slide', img: 'camera',        ix: 30, iy: 21,   fx: 14 },
    cocoa:        { feel: 'jelly', img: 'cocoa_2_o',     ix: 27, iy: 22,   fx: 17, shearRows: 4 },
    cookie:       { feel: 'jelly', img: 'plate_3_o',     ix: 27, iy: 23,   fx: 16, shearRows: 3 },
    lemoncake:    { feel: 'jelly', img: 'lemoncake_2_o', ix: 28, botY: 28, fx: 17, shearRows: 4 },
    pudding:      { feel: 'jelly', img: 'pudding_2_o',   ix: 28, botY: 28, fx: 17, shearRows: 5 },
    plant_fern:   { feel: 'leaf',  img: 'plant_fern',    ix: 28, botY: 27, fx: 16, shearRows: 5 },
    plant_sprout: { feel: 'leaf',  img: 'plant_sprout',  ix: 28, botY: 27, fx: 16, shearRows: 4 },
    plant_bush:   { feel: 'leaf',  img: 'plant_bush',    ix: 28, botY: 27, fx: 16, shearRows: 5 },
    plant_tall:   { feel: 'leaf',  img: 'plant_tall',    ix: 28, botY: 27, fx: 16, shearRows: 4 },
    apple:        { feel: 'roll',  img: 'apple_roll_0',  ix: 17, iy: 20,   fx: 9,  rollFrames: true },
    bell:         { feel: 'roll',  img: 'bell_o',        ix: 27, iy: 20,   fx: 17, rollFrames: false },
    feather:      { feel: 'light', img: 'feather',       ix: 28, iy: 17,   fx: 16, dropX: 20 },
    star:         { feel: 'light', img: 'star',          ix: 26, iy: 7,    fx: 19, dropX: 20, floatGlow: true },
    sparkles:     { feel: 'light', img: 'sparkles',      ix: 21, iy: 1,    fx: 22, dropX: 16 },
  };

  const curveO = (u) => 1 - Math.pow(1 - clamp(u, 0, 1), 2.2);
  function heave(u, n = 3) {
    const cu = clamp(u, 0, 1);
    const i = Math.min(n - 1, Math.floor(cu * n));
    const q = cu * n - i;
    return { p: (i + curveO((q - 0.3) / 0.45)) / n, q };
  }
  function feelProg(feel, u) {
    const cu = clamp(u, 0, 1);
    if (feel === 'heavy') return heave(cu).p;
    if (feel === 'slide') return curveO(cu / 0.8);
    if (feel === 'roll') return cu < 0.8 ? 1.05 * curveO(cu / 0.8) : lerp(1.05, 1, easeIO((cu - 0.8) / 0.2));
    if (feel === 'leaf') return clamp(cu + 0.018 * Math.sin(cu * 25), 0, 1);
    return cu;
  }

  function specBaseY(spec, im) {
    if (spec.iy != null) return spec.iy;
    const h = im ? im.height : 8;
    return (spec.botY != null ? spec.botY : 27) - h;
  }

  function drawSheared(im, x, y, rows, lean) {
    if (!im || !sctx) return;
    const rx = Math.round(x), ry = Math.round(y);
    if (!rows || Math.abs(lean) < 0.05) {
      sctx.drawImage(im, rx, ry);
      return;
    }
    const rMax = Math.min(rows, im.height);
    for (let r = 0; r < im.height; r++) {
      const dx = r < rMax ? Math.round((lean * (rMax - r)) / rMax) : 0;
      sctx.drawImage(im, 0, r, im.width, 1, rx + dx, ry + r, im.width, 1);
    }
  }

  function hopsSeg(x0, x1, t0, step = 6, d = 0.29, h = 3) {
    if (Math.abs(x1 - x0) < 1) return { segs: [], end: t0 };
    const n = Math.max(1, Math.ceil(Math.abs(x1 - x0) / step));
    const segs = [];
    for (let i = 0; i < n; i++) {
      segs.push({
        t0: t0 + i * d,
        d,
        mode: 'step',
        n: i % 2 ? 'walk_2' : 'walk_1',
        x0: lerp(x0, x1, i / n),
        x1: lerp(x0, x1, (i + 1) / n),
        flip: x1 < x0,
        hop: h,
        sq: 0.05,
      });
    }
    return { segs, end: t0 + n * d };
  }

  let curAct = null;
  let lastIdle = null;
  let nextIdleIn = null;
  let lastClock = -1;
  let foxPosX = 22;
  let onStageId = null;
  let queuedId = null;
  let trans = null;
  const sp = { sq: 0, v: 0 };

  function stepLean8(tr, velX, dt) {
    const k = SHEAR_K[tr.feel] || 0;
    const h = dt / 8;
    for (let i = 0; i < 8; i++) {
      tr.lv += (-230 * tr.ln - 8 * tr.lv - velX * k) * h;
      tr.ln = clamp(tr.ln + tr.lv * h, -2.3, 2.3);
    }
  }

  function playAct(kind) {
    const builder = ACTS[kind];
    if (!builder) return;
    const { seq, dur } = compileSeq(builder());
    curAct = { kind, seq, dur, t: 0, idx: -1 };
    nextIdleIn = null;
  }

  function startItemShow(id) {
    const built = buildItemShow(id, drawG);
    if (!built) {
      itemShow = null;
      return;
    }
    itemShow = { id, ...built, t: 0, idx: -1, watching: false };
    itemWatchT = 0;
    onStageId = id;
    sp.sq = 0;
    sp.v = 0;
  }

  function buildLeaveTrans(fromX) {
    const h = hopsSeg(fromX, -12, 0, 6, 0.29, 3);
    const dur = h.end + 0.12;
    return {
      kind: 'leave',
      t: 0,
      dur,
      foxSegs: h.segs.length ? h.segs : [{ t0: 0, d: 0.12, mode: 'step', n: 'sit_0', x0: fromX, x1: fromX, flip: true, hop: 0, sq: 0 }],
      idx: -1,
      ln: 0,
      lv: 0,
    };
  }

  function buildReturnCenterTrans(fromX) {
    const h = hopsSeg(fromX, 22, 0, 7, 0.30, 3);
    const segs = [...h.segs, { t0: h.end, d: 0.22, mode: 'step', n: 'sit_0', x0: 22, x1: 22, flip: false, hop: 0, sq: 0.14 }];
    return {
      kind: 'return',
      t: 0,
      dur: h.end + 0.22,
      foxSegs: segs,
      idx: -1,
      ln: 0,
      lv: 0,
    };
  }

  function buildBringInTrans(id) {
    const spec = STAGE_SPEC[id];
    const im = spec && Nest.img ? Nest.img[spec.img] : null;
    const W = im ? im.width : 8;
    const feel = spec ? spec.feel : 'slide';
    const ix = spec ? spec.ix : 27;
    const iy = spec ? specBaseY(spec, im) : 20;
    const fx = spec ? spec.fx : 16;
    const d = IND[feel] || 1.6;
    const foxSegs = [];
    let endT = 0;
    let itemEv = null;

    if (feel === 'light') {
      const dropX = spec.dropX != null ? spec.dropX : Math.max(8, ix - 8);
      const hIn = hopsSeg(-14, dropX, 0, 7, 0.29, 3);
      foxSegs.push(...hIn.segs);
      const putStart = hIn.end;
      const putDur = id === 'feather' ? 0.22 : 0.36;
      foxSegs.push({ t0: putStart, d: putDur, mode: 'step', n: id === 'feather' ? 'sniff_2' : 'sit_2', x0: dropX, x1: dropX, flip: false, hop: 0, sq: 0.06 });
      const putEnd = putStart + putDur;
      const hPos = hopsSeg(dropX, fx, putEnd, 6, 0.28, 3);
      foxSegs.push(...hPos.segs);
      foxSegs.push({ t0: hPos.end, d: 0.22, mode: 'step', n: 'sit_2', x0: fx, x1: fx, flip: false, hop: 0, sq: 0.06 });
      endT = hPos.end + 0.22;
      itemEv = { type: 'lightIn', putStart, putEnd, dropX, ix, iy };
    } else {
      const D = ix + W + 3;
      let moveEnd = d;
      if (feel === 'slide' || feel === 'roll') {
        foxSegs.push({ t0: 0, d: 0.45, mode: 'step', n: 'push_1', x0: -20, x1: -20, flip: false, hop: 0, sq: 0 });
        const chaseX = Math.max(-2, ix - 9);
        const hChase = hopsSeg(-14, chaseX, 0.45, 6, 0.29, 3);
        foxSegs.push(...hChase.segs);
        moveEnd = Math.max(d, hChase.end);
        if (hChase.end < moveEnd) {
          foxSegs.push({ t0: hChase.end, d: moveEnd - hChase.end, mode: 'step', n: 'sit_0', x0: chaseX, x1: chaseX, flip: false, hop: 0, sq: 0.12 });
        }
        foxSegs.push({ t0: moveEnd, d: 0.16, mode: 'step', n: 'sit_0', x0: chaseX, x1: chaseX, flip: false, hop: 0, sq: 0.16 });
        const hPos = hopsSeg(chaseX, fx, moveEnd + 0.16, 6, 0.30, 3);
        foxSegs.push(...hPos.segs);
        foxSegs.push({ t0: hPos.end, d: 0.25, mode: 'step', n: 'sit_2', x0: fx, x1: fx, flip: false, hop: 0, sq: 0.06 });
        endT = hPos.end + 0.25;
      } else {
        foxSegs.push({ t0: 0, d, mode: 'push', feel, x0: ix - 6 - D, x1: ix - 6, flip: false, hop: 0, sq: 0 });
        const stopX = ix - 6;
        foxSegs.push({ t0: d, d: 0.16, mode: 'step', n: 'sit_0', x0: stopX, x1: stopX, flip: false, hop: 0, sq: 0.16 });
        const hPos = hopsSeg(stopX, fx, d + 0.16, 6, 0.30, 3);
        foxSegs.push(...hPos.segs);
        foxSegs.push({ t0: hPos.end, d: 0.25, mode: 'step', n: 'sit_2', x0: fx, x1: fx, flip: false, hop: 0, sq: 0.06 });
        endT = hPos.end + 0.25;
      }
      itemEv = { type: 'pushIn', t0: 0, t1: d, ix, iy, D };
    }

    return {
      kind: 'in',
      id,
      spec,
      feel,
      imgKey: spec ? spec.img : null,
      t: 0,
      dur: endT,
      foxSegs,
      itemEv,
      idx: -1,
      ln: 0,
      lv: 0,
      px: null,
      curItemX: itemEv.type === 'pushIn' ? itemEv.ix - itemEv.D : -14,
      curItemY: iy,
    };
  }

  function currentOnStageSnapshot() {
    if (!onStageId) return null;
    const spec = STAGE_SPEC[onStageId];
    if (!spec) return null;
    const im = Nest.img ? Nest.img[spec.img] : null;
    let x = spec.ix;
    let y = specBaseY(spec, im);
    let imgKey = spec.img;
    if (itemShow && itemShow.id === onStageId) {
      const t = itemShow.watching ? itemShow.dur : itemShow.t;
      if (onStageId === 'apple' && t >= 6.8) {
        imgKey = 'apple_core';
        x = 34;
        y = 22;
      } else if (onStageId === 'cookie' && t > 5.0) {
        imgKey = 'plate_2_o';
        x = 29;
      }
    }
    return { id: onStageId, spec, x, y, imgKey };
  }

  function buildTakeOutTrans(snap, fromFoxX) {
    const { id, spec, x: cx, y: cy, imgKey } = snap;
    const im = Nest.img ? Nest.img[imgKey] : null;
    const W = im ? im.width : 8;
    const feel = spec.feel;
    const fullD = spec.ix + W + 4;
    const D = Math.max(4, cx + W + 4);
    const scale = clamp(D / Math.max(1, fullD), 0.35, 1.15);
    const d = (OUTD[feel] || 1.4) * scale;
    const foxSegs = [];
    let itemEv = null;
    let endT = 0;

    if (feel === 'slide' || feel === 'roll' || feel === 'light') {
      const grabX = clamp(cx - 5, 2, 34);
      const hTo = hopsSeg(fromFoxX, grabX, 0, 6, 0.28, 3);
      foxSegs.push(...hTo.segs);
      const grabT = hTo.end;
      const pickDur = 0.20;
      foxSegs.push({ t0: grabT, d: pickDur, mode: 'step', n: feel === 'light' && cy < 15 ? 'sit_2' : 'sniff_2', x0: grabX, x1: grabX, flip: false, hop: 0, sq: 0.04 });
      const carryStart = grabT + pickDur;
      const m = Math.max(2, Math.ceil((grabX + 16) / 8));
      const dd = d / m;
      for (let i = 0; i < m; i++) {
        foxSegs.push({
          t0: carryStart + i * dd,
          d: dd,
          mode: 'step',
          n: i % 2 ? 'walk_2' : 'walk_1',
          x0: lerp(grabX, -16, i / m),
          x1: lerp(grabX, -16, (i + 1) / m),
          flip: true,
          hop: 3,
          sq: 0.04,
        });
      }
      endT = carryStart + d + 0.10;
      itemEv = { type: 'mouthOut', grabT, carryStart, carryEnd: carryStart + d, cx, cy, W };
    } else {
      const grabX = clamp(cx - 6, -8, 30);
      const hTo = hopsSeg(fromFoxX, grabX, 0, 6, 0.28, 2);
      foxSegs.push(...hTo.segs);
      const dragStart = hTo.end;
      foxSegs.push({ t0: dragStart, d, mode: 'drag', feel, x0: grabX, x1: grabX - D, flip: false, hop: 0, sq: 0 });
      endT = dragStart + d + 0.10;
      itemEv = { type: 'dragOut', t0: dragStart, t1: dragStart + d, cx, cy, D };
    }

    return {
      kind: 'out',
      id,
      spec,
      feel,
      imgKey,
      t: 0,
      dur: endT,
      foxSegs,
      itemEv,
      idx: -1,
      ln: 0,
      lv: 0,
      px: cx,
      curItemX: cx,
      curItemY: cy,
    };
  }

  function requestStageItem(id) {
    if (!id || !STAGE_SPEC[id]) return;
    curAct = null;
    nextIdleIn = null;
    if (fadeIt) {
      fadeIt = null;
      itemShow = null;
      onStageId = null;
      queuedId = id;
      trans = buildLeaveTrans(foxPosX);
      return;
    }
    if (trans) {
      if (trans.kind === 'out' || trans.kind === 'leave') {
        queuedId = id;
        return;
      }
      if (trans.kind === 'return') {
        queuedId = id;
        trans = buildLeaveTrans(foxPosX);
        return;
      }
      if (trans.kind === 'in') {
        if (trans.id === id) {
          queuedId = null;
          return;
        }
        const im = Nest.img ? Nest.img[trans.imgKey] : null;
        const W = im ? im.width : 8;
        if (trans.curItemX + W <= 1) {
          queuedId = id;
          trans = buildLeaveTrans(foxPosX);
        } else {
          const snap = { id: trans.id, spec: trans.spec, x: clamp(trans.curItemX, -2, 36), y: trans.curItemY, imgKey: trans.imgKey };
          queuedId = id;
          onStageId = null;
          trans = buildTakeOutTrans(snap, foxPosX);
        }
        return;
      }
    }

    const snap = currentOnStageSnapshot();
    itemShow = null;
    if (snap) {
      if (snap.id === id) {
        startItemShow(id);
        return;
      }
      queuedId = id;
      onStageId = null;
      trans = buildTakeOutTrans(snap, foxPosX);
    } else {
      queuedId = id;
      trans = buildLeaveTrans(foxPosX);
    }
  }

  function clearStageItem() {
    queuedId = null;
    if (fadeIt) {
      fadeIt = null;
      itemShow = null;
      onStageId = null;
      trans = buildReturnCenterTrans(foxPosX);
      return;
    }
    if (trans) {
      if (trans.kind === 'out') return;
      if (trans.kind === 'leave') {
        trans = buildReturnCenterTrans(foxPosX);
        return;
      }
      if (trans.kind === 'in') {
        const im = Nest.img ? Nest.img[trans.imgKey] : null;
        const W = im ? im.width : 8;
        if (trans.curItemX + W <= 1) {
          trans = buildReturnCenterTrans(foxPosX);
        } else {
          const snap = { id: trans.id, spec: trans.spec, x: clamp(trans.curItemX, -2, 36), y: trans.curItemY, imgKey: trans.imgKey };
          onStageId = null;
          trans = buildTakeOutTrans(snap, foxPosX);
        }
        return;
      }
      return;
    }
    const snap = currentOnStageSnapshot();
    itemShow = null;
    if (snap) {
      onStageId = null;
      trans = buildTakeOutTrans(snap, foxPosX);
    }
  }

  // 收起消失
  let fadeIt = null;
  let lastVanishAt = -Infinity;
  const POP2 = [[-12, 1, 'star_pale'], [-9, -7, 'star_gold'], [-5, -12, 'star_pale'], [0, -9, 'star_gold'], [3, -14, 'star_pale'], [8, -10, 'star_gold'], [11, -4, 'star_pale'], [12, 3, 'star_gold'], [-3, 4, 'star_gold']];
  const POP = [[-9, -4, 'star_gold'], [-5, -10, 'star_pale'], [1, -12, 'star_gold'], [7, -9, 'star_pale'], [10, -3, 'star_gold']];

  function fadeStageItem(mode, short, inFlightTrans = null) {
    if (!sctx) return false;
    if (!mode) mode = Math.random() < 0.5 ? 'pop' : 'dust';

    let P = [];
    let eating = false;
    let rawX = Math.round(foxPosX);
    let snap = null;

    if (inFlightTrans) {
      const fe = evalTransFox(inFlightTrans, inFlightTrans.t);
      const it = evalTransItem(inFlightTrans, fe, 0);
      if (!it || !it.im || it.x + it.im.width <= 1) {
        trans = buildReturnCenterTrans(Math.max(-14, foxPosX));
        itemShow = null;
        onStageId = null;
        queuedId = null;
        curAct = null;
        fadeIt = null;
        return false;
      }
      sctx.drawImage(stageBg, 0, 0);
      const A = sctx.getImageData(0, 0, SW, SH).data;
      drawSheared(it.im, it.x, it.y, it.shearRows, it.lean);
      const B = sctx.getImageData(0, 0, SW, SH).data;
      for (let i = 0; i < A.length; i += 4) {
        if (Math.abs(A[i] - B[i]) + Math.abs(A[i + 1] - B[i + 1]) + Math.abs(A[i + 2] - B[i + 2]) > 6) {
          P.push({ x: (i / 4) % SW, y: Math.floor(i / 4 / SW), c: [B[i], B[i + 1], B[i + 2]] });
        }
      }
      if (!P.length) {
        trans = buildReturnCenterTrans(Math.max(-14, foxPosX));
        itemShow = null;
        onStageId = null;
        queuedId = null;
        curAct = null;
        fadeIt = null;
        return false;
      }
      trans = null;
    } else {
      snap = currentOnStageSnapshot();
      if (!snap || trans) return false;
      const im = Nest.img[snap.imgKey];
      let cur = '';
      if (itemShow && !itemShow.watching) {
        const q = itemShow.seq.find((k) => itemShow.t >= k.t0 && itemShow.t < k.t1);
        cur = q ? q.n : '';
      }
      eating = /eat|chew|bite|puff|cake|lick|bow|hug|core|sip|drink|cocoa|lap/.test(cur);
      sctx.drawImage(stageBg, 0, 0);
      const A = sctx.getImageData(0, 0, SW, SH).data;
      if (itemShow) {
        const q = itemShow.watching ? itemShow.dur - 0.01 : itemShow.t;
        itemShow.drawItem(q, false, null);
      } else {
        put(im, snap.x, snap.y);
      }
      const B = sctx.getImageData(0, 0, SW, SH).data;
      for (let i = 0; i < A.length; i += 4) {
        if (Math.abs(A[i] - B[i]) + Math.abs(A[i + 1] - B[i + 1]) + Math.abs(A[i + 2] - B[i + 2]) > 6) {
          P.push({ x: (i / 4) % SW, y: Math.floor(i / 4 / SW), c: [B[i], B[i + 1], B[i + 2]] });
        }
      }
      if (!P.length && im) {
        const g = document.createElement('canvas');
        g.width = im.width;
        g.height = im.height;
        const gx = g.getContext('2d');
        gx.drawImage(im, 0, 0);
        const D = gx.getImageData(0, 0, im.width, im.height).data;
        for (let i = 0; i < D.length; i += 4) {
          if (D[i + 3] > 128) {
            P.push({ x: rawX + 3 + ((i / 4) % im.width), y: 20 + Math.floor(i / 4 / im.width), c: [D[i], D[i + 1], D[i + 2]] });
          }
        }
      }
      if (!P.length) {
        itemShow = null;
        onStageId = null;
        queuedId = null;
        curAct = null;
        trans = buildReturnCenterTrans(foxPosX);
        return false;
      }
    }

    const now = Nest.clock || 0;
    const isShort = short != null ? !!short : (now - lastVanishAt < 20);
    lastVanishAt = now;

    const st = [];
    let X = rawX;
    if (inFlightTrans && rawX < 6) {
      const startX = Math.max(-10, rawX);
      X = 8;
      st.push(mkStep('fox_walk_2', 0.24, 0, startX, X, false, [], 3));
      if (mode === 'dust') st.push(mkStep('fox_sit_2', 0.72, 0.05, X));
    } else {
      if (eating) st.push(mkStep('fox_chew_0', 0.17, 0.05, X), mkStep('fox_chew_1', 0.17, 0, X), mkStep('fox_chew_0', 0.17, 0.05, X), mkStep('fox_sit_0', 0.2, 0, X));
      if (eating && mode === 'dust') st.push(mkStep('fox_sit_2', 0.45, 0.05, X));
      else if (!eating && mode === 'pop') st.push(mkStep('fox_sit_0', 0.14, 0, X));
      else if (!eating) st.push(mkStep('fox_sit_0', 0.42, 0, X), mkStep('fox_sit_2', 0.72, 0.05, X));
    }

    let Q, endX;
    if (isShort) {
      st.push(mkStep('fox_shock_0', 0.24, 0, X, X - 3, false, [], 3), mkStep('fox_shock_1', 0.26, 0.2, X - 3));
      Q = sumDur(st) - 0.1;
      st.push(mkStep('fox_sit_0', 0.4, 0.06, X - 3), mkStep('fox_sit_1', 0.1, 0, X - 3), mkStep('fox_sit_0', 0.4, 0, X - 3));
      endX = X - 3;
    } else {
      st.push(
        mkStep('fox_shock_0', 0.24, 0, X, X - 3, false, [], 3),
        mkStep('fox_shock_1', 0.42, 0.2, X - 3),
        mkStep('fox_sit_0', 0.34, 0.05, X - 3), mkStep('fox_sit_1', 0.10, 0, X - 3), mkStep('fox_sit_0', 0.16, 0, X - 3), mkStep('fox_sit_1', 0.10, 0, X - 3), mkStep('fox_sit_0', 0.26, 0, X - 3),
        mkStep('fox_sit_0', 0.28, 0.06, X - 3, X + 4, false, [], 3),
        mkStep('fox_sniff_0', 0.28, 0.1, X + 4), mkStep('fox_sniff_2', 0.34, 0, X + 4), mkStep('fox_sniff_0', 0.18, 0, X + 4), mkStep('fox_sniff_2', 0.30, 0, X + 4),
      );
      Q = sumDur(st);
      st.push(mkStep('fox_sit_0', 0.55, 0.12, X + 4), mkStep('fox_sit_0', 0.42, 0.05, X + 4, X + 4, true), mkStep('fox_sit_0', 0.45, 0.05, X + 4));
      endX = X + 4;
    }
    const c = compileSeq(st);
    const xs = P.map((k) => k.x), ys = P.map((k) => k.y);
    const y0 = Math.min(...ys), y1 = Math.max(...ys), N = P.length;
    P.forEach((k, j) => {
      const r = (z) => { const v = Math.sin(j * 127.1 + z * 311.7) * 43758.5; return v - Math.floor(v); };
      k.t0 = 0.10 + ((k.y - y0) / Math.max(1, y1 - y0)) * 0.42 + r(1) * 0.16;
      k.life = 0.55 + r(2) * 0.55;
      k.up = 6 + r(3) * 14;
      k.side = (r(4) - 0.5) * 20;
      k.ph = r(5) * 6.28;
      k.keep = r(6) < Math.min(1, Math.max(10, N / 16) / N);
      k.big = false;
    });
    P.filter((k) => k.keep).forEach((k, j) => { k.big = j % 5 === 1; });

    fadeIt = {
      short: isShort,
      mode,
      t: 0,
      seq: c.seq,
      dur: c.dur,
      idx: -1,
      Q,
      qx: endX,
      endX,
      cx: (Math.min(...xs) + Math.max(...xs) + 1) / 2,
      cy: (Math.min(...ys) + Math.max(...ys) + 1) / 2,
      sc: Math.max(1, (Math.max(...xs) - Math.min(...xs)) / 12),
      P,
    };
    itemShow = null;
    onStageId = null;
    queuedId = null;
    curAct = null;
    nextIdleIn = null;
    return true;
  }

  function evalTransFox(tr, t) {
    let segIdx = 0;
    for (let i = 0; i < tr.foxSegs.length; i++) {
      if (tr.foxSegs[i].t0 <= t + 1e-6) segIdx = i;
      else break;
    }
    const seg = tr.foxSegs[segIdx];
    const u = seg.d > 0 ? clamp((t - seg.t0) / seg.d, 0, 1) : 1;
    let x = lerp(seg.x0, seg.x1, u);
    let h = seg.hop ? seg.hop * Math.sin(Math.PI * u) : 0;
    let n = seg.n || 'sit_0';
    let flip = !!seg.flip;
    let qq = null;
    const dust = [];

    if (seg.mode === 'push' || seg.mode === 'drag') {
      const f = seg.feel;
      n = 'push_0';
      if (f === 'heavy') {
        const hv = heave(u);
        x = lerp(seg.x0, seg.x1, hv.p);
        const q = hv.q;
        qq = q < 0.3
          ? 0.17 * Math.sin(Math.PI * Math.min(1, q / 0.3))
          : -0.13 * Math.sin(Math.PI * Math.min(1, (q - 0.3) / 0.45));
        if (q > 0.3 && q < 0.7) {
          dust.push([x - 9 - 10 * (q - 0.3), 25 - 5 * (q - 0.3), 0.9 - q]);
          dust.push([x + 12, 26, 0.8 - q]);
        }
      } else if (f === 'jelly') {
        qq = 0.05 * Math.sin(((u * seg.d) / 0.27) * Math.PI);
        h = Math.floor((u * seg.d) / 0.27) % 2;
      } else {
        const ph = ((u * seg.d) / 0.42) % 1;
        qq = 0.09 * Math.sin(2 * Math.PI * ph);
        h = 1.5 * Math.max(0, Math.sin(Math.PI * ph));
      }
    }
    return { segIdx, seg, x, h, n, flip, qq, dust };
  }

  function evalTransItem(tr, foxEval, dt) {
    const ev = tr.itemEv;
    if (!ev) return null;
    const t = tr.t;
    const imBase = Nest.img ? Nest.img[tr.imgKey] : null;
    if (!imBase) return null;
    const feel = tr.feel;
    let X = tr.curItemX;
    let Y = tr.curItemY;
    let im = imBase;
    let dust = [];
    let wobbleX = 0;
    let glow = false;

    if (ev.type === 'pushIn') {
      const uu = clamp((t - ev.t0) / Math.max(1e-6, ev.t1 - ev.t0), 0, 1);
      X = t < ev.t1 ? ev.ix - ev.D * (1 - feelProg(feel, uu)) : ev.ix;
      Y = ev.iy;
      const vx = tr.px == null ? 0 : X - tr.px;
      tr.px = X;
      if (dt > 0) stepLean8(tr, vx / Math.max(0.01, dt), dt);
      if (feel === 'roll') {
        if (tr.spec.rollFrames) {
          im = Math.abs(vx) > 0.05
            ? (Nest.img[`apple_roll_${Math.floor((X + 60) / 1.9) % 8}`] || imBase)
            : (Nest.img.apple_roll_0 || imBase);
        } else if (t < ev.t1 && Math.abs(vx) > 0.04) {
          wobbleX = Math.round(Math.sin(uu * 24));
        }
      }
      if (feel === 'slide' && t < ev.t1 && uu < 0.7) {
        dust.push([X - 3, 25, 0.6 - uu * 0.7]);
      }
    } else if (ev.type === 'dragOut') {
      if (t < ev.t0) {
        X = ev.cx;
      } else if (t < ev.t1) {
        const uu = clamp((t - ev.t0) / Math.max(1e-6, ev.t1 - ev.t0), 0, 1);
        X = ev.cx - ev.D * feelProg(feel, uu);
      } else {
        return null;
      }
      Y = ev.cy;
      const vx = tr.px == null ? 0 : X - tr.px;
      tr.px = X;
      if (dt > 0) stepLean8(tr, vx / Math.max(0.01, dt), dt);
    } else if (ev.type === 'mouthOut') {
      if (t < ev.grabT) {
        X = ev.cx;
        Y = ev.cy;
      } else if (t < ev.carryStart) {
        const u = clamp((t - ev.grabT) / Math.max(1e-6, ev.carryStart - ev.grabT), 0, 1);
        const mx = foxEval.x + 2;
        const my = 22 - imBase.height;
        X = lerp(ev.cx, mx, u);
        Y = lerp(ev.cy, my, u);
      } else if (t < ev.carryEnd) {
        X = foxEval.x - 8 - imBase.width * 0.5 - (feel === 'roll' ? 1 : 2);
        Y = Math.min(ev.cy, 24 - imBase.height) - 4 - Math.round(foxEval.h);
      } else {
        return null;
      }
      glow = !!tr.spec.floatGlow;
    } else if (ev.type === 'lightIn') {
      const mouthX = foxEval.x + 6;
      const mouthY = 23 - imBase.height - Math.round(foxEval.h);
      if (t < ev.putStart) {
        X = mouthX;
        Y = mouthY;
      } else if (t < ev.putEnd) {
        const u = easeIO((t - ev.putStart) / Math.max(1e-6, ev.putEnd - ev.putStart));
        X = lerp(mouthX, ev.ix, u);
        Y = lerp(mouthY, ev.iy, u);
      } else {
        X = ev.ix;
        Y = ev.iy;
      }
      glow = !!tr.spec.floatGlow;
    }

    tr.curItemX = X;
    tr.curItemY = Y;
    const shearRows = tr.spec.shearRows || 0;
    const leanMul = feel === 'heavy' ? 0.8 : feel === 'jelly' ? 0.9 : 1.0;
    return { im, x: X + wobbleX, y: Y, shearRows, lean: tr.ln * leanMul, dust, glow };
  }

  function finishTrans() {
    const prev = trans;
    trans = null;
    if (!prev) return;
    if (prev.kind === 'out' || prev.kind === 'leave') {
      if (queuedId) {
        const next = queuedId;
        queuedId = null;
        trans = buildBringInTrans(next);
      } else {
        trans = buildReturnCenterTrans(foxPosX);
      }
      return;
    }
    if (prev.kind === 'in') {
      const id = prev.id;
      Nest.spendEnergy(1);
      if (queuedId && queuedId !== id) {
        const next = queuedId;
        queuedId = null;
        const spec = STAGE_SPEC[id];
        const im = spec ? Nest.img[spec.img] : null;
        trans = buildTakeOutTrans({ id, spec, x: spec.ix, y: specBaseY(spec, im), imgKey: spec.img }, foxPosX);
        queuedId = next;
        return;
      }
      queuedId = null;
      startItemShow(id);
      return;
    }
    if (prev.kind === 'return') {
      foxPosX = 22;
      nextIdleIn = 3.0 + Math.random() * 2.5;
    }
  }

  function resetStage() {
    curAct = null;
    itemShow = null;
    itemWatchT = 0;
    nextIdleIn = null;
    lastClock = -1;
    foxPosX = 22;
    onStageId = null;
    queuedId = null;
    trans = null;
    fadeIt = null;
    sp.sq = sp.v = 0;
  }


  function step(dt) {
    let rem = Math.max(0, dt);
    while (rem > 0) {
      const s = Math.min(0.04, rem);
      rem -= s;
      if (fadeIt) {
        fadeIt.t += s;
        let i = fadeIt.seq.findIndex((k) => fadeIt.t >= k.t0 && fadeIt.t < k.t1);
        if (i < 0) i = fadeIt.seq.length - 1;
        const st = fadeIt.seq[i];
        if (i !== fadeIt.idx) {
          fadeIt.idx = i;
          if (st.k) { sp.sq = st.k; sp.v = 0; }
        }
        const u = clamp((fadeIt.t - st.t0) / st.d, 0, 1);
        foxPosX = lerp(st.x0, st.x1, u);
        if (fadeIt.t >= fadeIt.dur) {
          foxPosX = fadeIt.endX;
          fadeIt = null;
          trans = buildReturnCenterTrans(foxPosX);
        }
      } else if (trans) {
        trans.t += s;
        const fe = evalTransFox(trans, trans.t);
        foxPosX = fe.x;
        if (fe.segIdx !== trans.idx) {
          trans.idx = fe.segIdx;
          if (fe.seg.sq) { sp.sq = fe.seg.sq; sp.v = 0; }
        }
        evalTransItem(trans, fe, s);
        if (trans.t >= trans.dur) {
          finishTrans();
        }
      } else if (itemShow) {
        if (itemShow.watching) {
          foxPosX = itemShow.restX;
          itemWatchT -= s;
          if (itemWatchT <= 0) {
            itemShow.watching = false;
            itemShow.t = 0;
            itemShow.idx = -1;
            sp.sq = sp.v = 0;
          }
        } else {
          itemShow.t += s;
          const idx = itemShow.seq.findIndex((st) => itemShow.t >= st.t0 && itemShow.t < st.t1);
          if (idx >= 0 && idx !== itemShow.idx) {
            itemShow.idx = idx;
            const k = itemShow.seq[idx].k;
            if (k) { sp.sq = Math.max(sp.sq, k); sp.v = 0; }
          }
          const st = itemShow.seq[idx >= 0 ? idx : itemShow.seq.length - 1];
          if (st) {
            const u = clamp((itemShow.t - st.t0) / st.d, 0, 1);
            foxPosX = lerp(st.x0, st.x1, u);
          }
          if (itemShow.t >= itemShow.dur) {
            itemShow.watching = true;
            itemWatchT = 3.8;
          }
        }
      } else {
        if (curAct) {
          curAct.t += s;
          const idx = curAct.seq.findIndex((st) => curAct.t >= st.t0 && curAct.t < st.t1);
          if (idx >= 0 && idx !== curAct.idx) {
            curAct.idx = idx;
            const k = curAct.seq[idx].k;
            if (k) { sp.sq = Math.max(sp.sq, k); sp.v = 0; }
          }
          const st = curAct.seq[idx >= 0 ? idx : curAct.seq.length - 1];
          if (st) {
            const u = clamp((curAct.t - st.t0) / st.d, 0, 1);
            foxPosX = lerp(st.x0, st.x1, u);
          }
          if (curAct.t >= curAct.dur) {
            curAct = null;
            foxPosX = 22;
            nextIdleIn = 4.5 + Math.random() * 3.0;
          }
        } else {
          foxPosX = 22;
          if (nextIdleIn == null) nextIdleIn = 4.5 + Math.random() * 3.0;
          nextIdleIn -= s;
          if (nextIdleIn <= 0) {
            const pool = IDLE_POOL.filter((m) => m !== lastIdle);
            const pick = pool[Math.floor(Math.random() * pool.length)];
            lastIdle = pick;
            playAct(pick);
          }
        }
      }
      Nest.stepSpring(sp, s, 4);
    }
  }

  function drawFoxOnStage(name, x, dy = 0, flip = false, overrideSq = null) {
    const raw = Nest.img[name] || Nest.img.fox_sit_0;
    const base = Nest.scarf ? Nest.scarf.recolor(raw) : raw;
    const sqVal = overrideSq != null ? overrideSq : sp.sq;
    const dw = Math.max(1, Math.round(base.width * (1 + sqVal * 0.8)));
    const dh = Math.max(1, Math.round(base.height * (1 - sqVal)));
    const im = Nest.squash(base, dw, dh, base.src || name);
    const dx = Math.round(x - 8 - Math.floor((im.width - 16) / 2));
    const topY = Math.round(27 - im.height + dy);
    sctx.save();
    if (flip) {
      sctx.translate(dx * 2 + im.width, 0);
      sctx.scale(-1, 1);
    }
    sctx.drawImage(im, dx, topY);
    sctx.restore();
    return { dx, topY, w: im.width, h: im.height };
  }

  function draw() {
    if (!panel || panel.hidden || !sctx || !Nest.img || !Nest.img.fox_sit_0) return;
    const now = Nest.clock || 0;
    const dt = lastClock < 0 ? 0 : Math.min(0.1, Math.max(0, now - lastClock));
    lastClock = now;
    if (dt > 0) step(dt);

    sctx.drawImage(stageBg, 0, 0);

    if (fadeIt) {
      const f = fadeIt;
      let i = f.seq.findIndex((k) => f.t >= k.t0 && f.t < k.t1);
      if (i < 0) i = f.seq.length - 1;
      const st = f.seq[i];
      const u = clamp((f.t - st.t0) / st.d, 0, 1);
      drawFoxOnStage(st.n, Math.round(lerp(st.x0, st.x1, u)), st.hop ? -Math.round(Math.sin(Math.PI * u) * st.hop) : 0, !!st.flip);
      if (f.mode === 'pop') {
        if (f.t < 0.09) {
          const g = Nest.img.fx_star_gold;
          if (g) for (const [dx, dy] of [[0, 0], [-3, 0], [3, 0], [0, -3]]) put(g, f.cx - g.width / 2 + dx, f.cy - g.height / 2 + dy);
        } else if (f.t < 0.72) {
          const v = (f.t - 0.09) / 0.63;
          const e = (1 - Math.pow(1 - v, 2.4)) * f.sc;
          (f.sc > 1.3 ? POP2 : POP).forEach(([dx, dy, n], j) => {
            const g = Nest.img['fx_' + n];
            const life = 0.82 + (j % 3) * 0.09;
            if (v > life) return;
            const x = f.cx + dx * e;
            const y = f.cy + dy * e + v * v * 3;
            if (v > life - 0.16) {
              sctx.fillStyle = '#ffe9a8';
              sctx.fillRect(Math.round(x), Math.round(y), 1, 1);
            } else if (g) {
              put(g, x - g.width / 2, y - g.height / 2);
            }
          });
        }
      } else {
        for (const k of f.P) {
          const q = f.t - k.t0;
          if (q < 0) {
            sctx.fillStyle = q > -0.09 ? '#ffe9a8' : `rgb(${k.c})`;
            sctx.fillRect(k.x, k.y, 1, 1);
            continue;
          }
          if (!k.keep || q > k.life) continue;
          const v = q / k.life;
          const x = Math.round(k.x + k.side * v + Math.sin(k.ph + v * 5) * 0.8);
          const y = Math.round(k.y - k.up * (1 - Math.pow(1 - v, 1.6)));
          if (v > 0.55 && Math.floor(q / 0.07 + k.ph) % 2) continue;
          if (k.big && v > 0.2 && v < 0.75) {
            const g = Nest.img[k.ph > 3 ? 'fx_star_gold' : 'fx_star_pale'];
            if (g) put(g, x - Math.floor(g.width / 2), y - Math.floor(g.height / 2));
          } else {
            sctx.fillStyle = v < 0.45 ? '#ffd678' : '#fff2c8';
            sctx.fillRect(x, y, 1, 1);
          }
        }
      }
      emo('question', f.qx + 11, 7, f.t, f.Q + 0.1, f.short ? 0.8 : 1.2, 2);
      return;
    }

    if (trans) {
      const fe = evalTransFox(trans, trans.t);
      const it = evalTransItem(trans, fe, 0);
      const dust = [...fe.dust, ...(it ? it.dust : [])];
      if (it && it.im) {
        if (it.glow) {
          drawStarCircle(it.x + 2, it.y + 2, 5, 0.14);
          drawStarCircle(it.x + 2, it.y + 2, 3.5, 0.20);
        }
        drawSheared(it.im, it.x, it.y, it.shearRows, it.lean);
      }
      drawFoxOnStage(`fox_${fe.n}`, fe.x, -Math.round(fe.h), fe.flip, fe.qq);
      for (const [dx, dy, a] of dust) {
        if (a > 0.02 && Nest.img.fx_dust) put(Nest.img.fx_dust, dx, dy, a);
      }
      return;
    }

    if (itemShow) {
      if (itemShow.watching) {
        const restT = Math.max(0, itemShow.dur - 0.01);
        itemShow.drawItem(restT, false, null);
        const blink = (now + 0.8) % 3.8 < 0.14;
        const foxBox = drawFoxOnStage(blink ? 'fox_sit_1' : 'fox_sit_0', itemShow.restX, 0, false);
        itemShow.drawItem(restT, true, foxBox);
        return;
      }
      const st = itemShow.seq.find((s) => itemShow.t >= s.t0 && itemShow.t < s.t1) || itemShow.seq[itemShow.seq.length - 1];
      const u = clamp((itemShow.t - st.t0) / st.d, 0, 1);
      const x = Math.round(lerp(st.x0, st.x1, u));
      const dy = st.hop ? -Math.round(Math.sin(Math.PI * u) * st.hop) : 0;
      itemShow.drawItem(itemShow.t, false, null);
      const foxBox = drawFoxOnStage(st.n, x, dy, !!st.flip);
      itemShow.drawItem(itemShow.t, true, foxBox);
      return;
    }

    let name = 'fox_sit_0';
    let x = 22, dy = 0, flip = false, fx = [], u = 0;
    if (curAct) {
      const st = curAct.seq.find((s) => curAct.t >= s.t0 && curAct.t < s.t1) || curAct.seq[curAct.seq.length - 1];
      u = clamp((curAct.t - st.t0) / st.d, 0, 1);
      name = st.n;
      x = Math.round(st.x0 + (st.x1 - st.x0) * u);
      dy = st.hop ? -Math.round(Math.sin(Math.PI * u) * st.hop) : 0;
      flip = !!st.flip;
      fx = st.fx || [];
    } else if ((now + 0.8) % 3.8 < 0.14) {
      name = 'fox_sit_1';
    }

    drawFoxOnStage(name, x, dy, flip);

    for (const [nm, fxX, fxY] of fx) {
      const fim = Nest.img[`fx_${nm}`];
      if (!fim) continue;
      let rise = 0;
      if (nm === 'heart') rise = Math.round(u * 3);
      else if (nm === 'star_pale') rise = -Math.round(u * 3);
      sctx.drawImage(fim, fxX, fxY - rise);
    }
  }


  function onStageClick() {
    if (trans || fadeIt) return;
    if (onStageId) {
      startItemShow(onStageId);
      draw();
      return;
    }
    if (curAct && curAct.kind === 'greet') return;
    const pool = IDLE_POOL.filter((m) => m !== lastIdle);
    const pick = pool[Math.floor(Math.random() * pool.length)];
    lastIdle = pick;
    playAct(pick);
    draw();
  }

  function handleUnplace(itemId) {
    const isOnStageNow = !trans && !fadeIt && onStageId === itemId;
    const isBringingIn = !!(trans && trans.kind === 'in' && trans.id === itemId);
    const isQueuedLeave = !!(trans && trans.kind === 'leave' && queuedId === itemId);
    const isQueuedOther = !!(trans && (trans.kind === 'out' || trans.kind === 'in') && queuedId === itemId);
    if (isOnStageNow) {
      fadeStageItem();
    } else if (isBringingIn) {
      fadeStageItem(null, null, trans);
    } else if (isQueuedLeave) {
      queuedId = null;
      trans = buildReturnCenterTrans(foxPosX);
    } else if (isQueuedOther) {
      queuedId = null;
    }
    return { clearTip: isOnStageNow || isBringingIn || isQueuedLeave, isQueuedOther };
  }

  Nest._wardrobeStage = {
    draw,
    playAct,
    requestStageItem,
    clearStageItem,
    fadeStageItem,
    resetStage,
    onStageClick,
    handleUnplace,
    kickBlocked: () => { sp.sq = 0.10; sp.v = 0; },
    syncClock: () => { lastClock = Nest.clock || 0; },
    playSpotlightIfIdle: () => { if (!trans && !curAct && !fadeIt) playAct('spotlight'); },
    currentShow: () => itemShow,
    stageState: (activeTipId) => ({
      activeTipId,
      onStageId,
      queuedId,
      transKind: trans ? trans.kind : null,
      transId: trans ? trans.id : null,
      fadeActive: !!fadeIt,
      fadeMode: fadeIt ? fadeIt.mode : null,
      fadeShort: fadeIt ? !!fadeIt.short : false,
      fadeT: fadeIt ? fadeIt.t : null,
      foxPosX,
    }),
  };
})();
