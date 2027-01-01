(() => {
  const { clamp, lerp, easeIO } = Nest;
  const {
    PI, STEP_DT, SELF_CROUCH, SELF_JUMP_HALF, SELF_PRE_DUR,
    SPARKLE_CHIPS, CAT_SEQ, SHOW_META,
    rot90, catBreathIm, drawStarGlow, drawChip, drawFxIcon, drawSpriteClipped,
    stepSeq, anchorFor, buildFoxSeq,
    bellFoxMotion, foxMotion,
    catFrameAt, applePropAt, bellPropAt, starPropAt, featherPropAt, sparkleChipPos,
  } = Nest._giftShowsData;

  let active = null;
  let pending = null;
  let strayEarSpark = null;

  function foxFree(fox) {
    if (!fox || Nest.foxShowBusy('giftShows') || Nest.updateLetter.ghostBusy()) return false;
    return !fox.sleepBusy() && !['held', 'fall', 'jump'].includes(fox.state);
  }

  function foxFreeSelf(fox, boxIdx) {
    if (!foxFree(fox)) return false;
    if (fox.eating || fox.writingBook || fox.usingCamera) return false;
    return ['idle', 'hop'].includes(fox.state) || fox.watchingGiftBox === boxIdx;
  }

  // 退场
  function startRetreat(show) {
    if (!show || show.retreat) return;
    if (show.closedLid) {
      finishShow(show);
      return;
    }
    const { kind, t, box, anc } = show;
    const boxCx = anc.boxCx, boxY = box.y;
    let r = { t: 0, dur: 0.60, kind };

    if (kind === 'cat') {
      const cur = catFrameAt(show, Math.max(0, t), show.catPose || 'ball');
      const hoverX = clamp(boxCx - 11, 0, 104);
      const hoverY = boxY - 18;
      r = {
        t: 0,
        dur: cur && !cur.air ? 1.10 : 0.55,
        kind,
        sx: cur ? cur.x : hoverX,
        sy: cur ? cur.y : hoverY,
        hoverX,
        hoverY,
        onFloor: !!(cur && !cur.air),
      };
    } else if (kind === 'apple') {
      const cur = applePropAt(show, Math.max(0, t));
      const inHands = !cur && t >= 2.75 && t < 7.86;
      const sx = cur ? cur.x : (anc.baseFx + 15);
      const sy = cur ? (cur.bottom - (cur.im ? cur.im.height : 6)) : 66;
      r = {
        t: 0,
        dur: 0.65,
        kind,
        sx,
        sy,
        isCore: t >= 5.63,
        ex: clamp(Math.round(box.x + (box.w - 5) / 2), 0, 115),
        ey: boxY + 1,
      };
      if (inHands) r.sy = 65;
    } else if (kind === 'bell') {
      const cur = bellPropAt(show, Math.max(0, t));
      r = {
        t: 0,
        dur: 0.68,
        kind,
        sx: cur ? cur.x : (anc.baseFx + 16),
        sy: cur ? cur.y : 64,
        ex: clamp(Math.round(box.x + (box.w - 5) / 2), 0, 115),
        ey: boxY + 1,
      };
    } else if (kind === 'star') {
      const cur = starPropAt(show, Math.max(0, t));
      r = {
        t: 0,
        dur: 0.58,
        kind,
        sx: cur ? cur.x : (anc.baseFx + 14),
        sy: cur ? cur.y : 54,
        ex: clamp(Math.round(box.x + (box.w - 5) / 2), 0, 115),
        ey: boxY + 2,
      };
    } else if (kind === 'feather') {
      const cur = featherPropAt(show, Math.max(0, t));
      r = {
        t: 0,
        dur: 0.90,
        kind,
        sx: cur ? cur.cx : boxCx,
        sy: cur ? cur.cy : (boxY - 6),
        ex: boxCx,
        ey: boxY + 5,
      };
    } else if (kind === 'sparkles') {
      const chips = [];
      for (let i = 0; i < SPARKLE_CHIPS.length; i++) {
        const p = t >= 0.36 ? sparkleChipPos(show, i, t) : { x: boxCx, y: boxY - 6 };
        if (p) chips.push({ idx: i, sx: p.x, sy: p.y });
      }
      r = { t: 0, dur: 0.60, kind, chips, ex: boxCx, ey: boxY + 2 };
    }

    show.fox = null;
    show.retreat = r;
    show.entry.showActive = true;
  }

  function finishShow(show) {
    if (!show) return;
    const completed = !show.retreat && show.startedMain;
    if (!show.closedLid) {
      show.closedLid = true;
      Nest.gifts.closeLidOnly(show.boxIdx);
    } else {
      show.entry.showActive = false;
    }
    const fox = show.fox;
    if (active === show) active = null;
    if (completed) Nest.spendEnergy(1);
    if (fox && fox.state === 'act' && fox.watchingGiftBox === show.boxIdx) {
      fox.watchingGiftBox = -1;
      fox.openedGiftBox = -1;
      fox.lift = 0;
      fox.wig = 0;
      fox.idle(0.5);
    }
  }

  function beginShow(entry, fox, selfPoke) {
    if (!entry || entry.phase === 'close') return false;
    const kind = entry.kind;
    const anc = anchorFor(entry.box, kind);
    const show = {
      entry,
      box: entry.box,
      boxIdx: entry.boxIdx,
      kind,
      anc,
      fox,
      selfPoke: !!selfPoke,
      preT: selfPoke ? -SELF_PRE_DUR : 0,
      t: 0,
      startedMain: !selfPoke,
      closedLid: false,
      ateApple: false,
      foxSeq: buildFoxSeq(kind, !!selfPoke),
      foxSp: { sq: 0, v: 0, cur: null },
      catSp: { sq: 0, v: 0, cur: null },
      foxPose: selfPoke ? 'stretch_0' : 'sit_2',
      catPose: 'ball',
      startFoxX: fox ? fox.x : anc.standX,
      startFoxY: fox ? fox.y : anc.standY,
      retreat: null,
    };

    if (fox) {
      fox.interrupt();
      fox.watchingGiftBox = entry.boxIdx;
      fox.openedGiftBox = -1;
      fox.face = 1;
      fox.lift = 0;
      fox.wig = 0;
      fox.play([{ img: show.foxPose, d: 999 }]);
    }

    active = show;
    if (!selfPoke) {
      entry.showActive = true;
      entry.pokeStartT = entry.openT;
    }
    return true;
  }

  function walkAndStart(entry, fox, selfPoke) {
    const anc = anchorFor(entry.box, entry.kind);
    const startNow = () => {
      if (!pending || pending.entry !== entry) return;
      pending = null;
      if (entry.phase === 'close' || entry.showActive || !Nest.gifts.isOpen(entry.boxIdx)) return;
      beginShow(entry, fox, selfPoke);
    };
    const dist = Math.hypot(fox.x - anc.standX, fox.y - anc.standY);
    if (dist <= 4 && !fox.onHighSpot() && !fox.inHollow()) {
      pending = { entry, boxIdx: entry.boxIdx, selfPoke };
      startNow();
      return true;
    }
    fox.interrupt();
    pending = { entry, boxIdx: entry.boxIdx, selfPoke };
    fox.watchingGiftBox = entry.boxIdx;
    fox.goTo(anc.standX, anc.standY, fox.guard(startNow));
    return true;
  }

  function trigger(entry, by = 'user') {
    if (!entry || entry.phase === 'close' || entry.showActive) return false;
    if (active) return false;
    const fox = Nest.fox;
    if (!foxFree(fox)) return false;
    if (pending && pending.entry === entry && by === 'user') {
      pending.selfPoke = false;
      return true;
    }
    pending = null;
    entry.selfRequested = true;
    return walkAndStart(entry, fox, by === 'self');
  }

  function trySelfPoke(entry) {
    if (!entry || entry.phase === 'close' || entry.showActive || active || pending) return false;
    const fox = Nest.fox;
    if (!foxFreeSelf(fox, entry.boxIdx)) return false;
    return walkAndStart(entry, fox, true);
  }

  function onFoxInterrupted() {
    if (pending) {
      if (pending.entry) pending.entry.selfRequested = false;
      pending = null;
    }
    if (active && !active.retreat) {
      if (!active.startedMain) {
        const ent = active.entry;
        active = null;
        if (ent) ent.selfRequested = false;
        return;
      }
      if (active.kind === 'sparkles' && active.closedLid && active.t < 10.20) {
        strayEarSpark = { t: Math.max(0, active.t - 7.85), dur: 2.35 };
      }
      startRetreat(active);
    }
  }

  function cancelForBox(boxIdx) {
    if (pending && pending.boxIdx === boxIdx) {
      pending = null;
    }
    if (active && active.boxIdx === boxIdx) {
      if (!active.startedMain) {
        const fox = active.fox;
        active = null;
        if (fox && fox.state === 'act') {
          fox.watchingGiftBox = -1;
          fox.idle(0.3);
        }
        Nest.gifts.closeEntry(Nest.gifts.current());
        return;
      }
      const fox = active.fox;
      startRetreat(active);
      if (fox && fox.state === 'act') {
        fox.watchingGiftBox = -1;
        fox.lift = 0;
        fox.wig = 0;
        fox.idle(0.4);
      }
    }
  }

  function cancelAll() {
    pending = null;
    if (active) {
      const fox = active.fox;
      active.entry.showActive = false;
      active = null;
      if (fox && fox.state === 'act') {
        fox.watchingGiftBox = -1;
        fox.lift = 0;
        fox.wig = 0;
        fox.idle(0.3);
      }
    }
  }

  function update(dt) {
    if (strayEarSpark) {
      strayEarSpark.t += dt;
      if (strayEarSpark.t >= strayEarSpark.dur) strayEarSpark = null;
    }
    if (pending && (!Nest.gifts.isOpen(pending.boxIdx) || pending.entry.phase === 'close')) {
      pending = null;
    }
    if (!active) return;

    const show = active;
    if (show.retreat) {
      show.retreat.t += dt;
      if (show.retreat.t >= show.retreat.dur) finishShow(show);
      return;
    }

    if (!show.startedMain) {
      show.preT += dt;
      const fox = show.fox;
      if (fox) {
        if (show.preT < -SELF_JUMP_HALF) {
          if (show.foxSp.cur !== 'pre_crouch') {
            show.foxSp.cur = 'pre_crouch';
            show.foxSp.sq = 0.10;
            show.foxSp.v = 0;
          }
          Nest.stepSpring(show.foxSp, dt, 4);
          const u = clamp((show.preT + SELF_PRE_DUR) / 0.18, 0, 1);
          fox.x = lerp(show.startFoxX, show.anc.standX, u);
          fox.y = fox.floor = lerp(show.startFoxY, show.anc.standY, u);
          fox.face = 1;
          fox.pose = 'stretch_0';
          fox.lift = 0;
          fox.sq = show.foxSp.sq;
          fox.sqv = 0;
        } else {
          const u = clamp((show.preT + SELF_JUMP_HALF) / (SELF_JUMP_HALF * 2), 0, 0.5);
          Nest.stepSpring(show.foxSp, dt, 4);
          fox.x = show.anc.standX + show.anc.jumpDx * Math.sin(PI * u);
          fox.y = fox.floor = show.anc.standY;
          fox.face = 1;
          fox.pose = 'happy_1';
          fox.lift = Math.round(8 * Math.sin(PI * u));
          fox.sq = show.foxSp.sq;
          fox.sqv = 0;
        }
      }
      if (show.preT >= 0) {
        show.startedMain = true;
        show.t = show.preT;
        show.entry.showActive = true;
        show.entry.pokeStartT = show.entry.openT;
        show.foxSp.cur = null;
      } else {
        return;
      }
    } else {
      show.t += dt;
    }

    const t = show.t;
    const meta = SHOW_META[show.kind];

    if (!show.closedLid && t >= meta.closeAt) {
      show.closedLid = true;
      Nest.gifts.closeLidOnly(show.boxIdx);
    }

    if (show.kind === 'apple' && !show.ateApple && t >= 3.55) {
      show.ateApple = true;
      Nest.feed.eat(12);
    }

    if (show.kind === 'cat') {
      const cn = stepSeq(CAT_SEQ, t, show.catSp);
      if (cn) show.catPose = cn;
      Nest.stepSpring(show.catSp, dt, 4);
    }

    const fox = show.fox;
    if (fox) {
      const fn = stepSeq(show.foxSeq, t, show.foxSp);
      if (fn) show.foxPose = fn;
      Nest.stepSpring(show.foxSp, dt, 4);
      const mot = foxMotion(show, t);
      const align = show.selfPoke ? 1 : clamp(t / 0.16, 0, 1);
      fox.x = lerp(show.startFoxX, mot.fx + 8, align);
      fox.y = fox.floor = lerp(show.startFoxY, show.anc.standY, align);
      fox.face = mot.face;
      fox.pose = show.foxPose;
      fox.lift = mot.dy;
      fox.wig = mot.wig;
      fox.sq = show.foxSp.sq;
      fox.sqv = 0;
    }

    if (t >= meta.dur) finishShow(show);
  }

  // 震屏
  function screenShake() {
    if (!active || active.retreat || !active.startedMain || active.kind !== 'feather') return null;
    const q = active.t - 4.40;
    if (q < 0 || q >= 0.12) return null;
    const frame = Math.floor((q + 1e-6) / STEP_DT);
    if (frame === 0) return { x: 1, y: 0 };
    if (frame === 1) return { x: -1, y: 0 };
    if (frame === 2) return { x: 0, y: 1 };
    return null;
  }

  // 柔光层
  function drawBack(ctx) {
    if (!active || !active.startedMain || active.kind !== 'star') return;
    if (active.retreat) {
      const r = active.retreat;
      const u = easeIO(r.t / r.dur);
      const sx = lerp(r.sx, r.ex, u);
      const sy = lerp(r.sy, r.ey, u) - 10 * Math.sin(PI * u);
      drawStarGlow(ctx, sx + 2, sy + 2, 7, 0.42 * (1 - u * 0.5));
      return;
    }
    const t = active.t;
    const pos = starPropAt(active, t);
    if (!pos) return;
    const FL = 6.43;
    let rad = 7 + 0.8 * (Math.floor((t + 2.50) / 0.6) % 2);
    let alpha = 0.42;
    if (t >= FL && t < FL + 0.80) {
      const k = Math.pow(Math.sin(PI * clamp((t - FL) / 0.80, 0, 1)), 0.6);
      rad += 10 * k;
      alpha += 0.38 * k;
    }
    drawStarGlow(ctx, Math.round(pos.x) + 2, Math.round(pos.y) + 2, rad, alpha);
  }

  function drawRetreat(ctx, show) {
    const r = show.retreat;
    const u = clamp(r.t / r.dur, 0, 1);
    const rimY = show.box.y + 1;

    if (r.kind === 'cat') {
      let im = Nest.img.giftcat_ball_0;
      let x = r.sx, y = r.sy, clip = false;
      if (r.onFloor && u < 0.35) {
        im = u < 0.14 ? Nest.img.giftcat_curl : u < 0.26 ? Nest.img.giftcat_grow : Nest.img.giftcat_ball_0;
      } else {
        const v = r.onFloor ? (u - 0.35) / 0.65 : u;
        im = Math.floor((Nest.clock || 0) * 3) % 2 ? Nest.img.giftcat_ball_1 : Nest.img.giftcat_ball_0;
        if (v < 0.72) {
          const w = v / 0.72;
          x = lerp(r.sx, r.hoverX, w);
          y = lerp(r.sy, r.hoverY, w) - 8 * Math.sin(PI * w);
        } else {
          const w = (v - 0.72) / 0.28;
          x = r.hoverX;
          y = lerp(r.hoverY, show.box.y - 5, w * w);
          clip = true;
        }
      }
      drawSpriteClipped(ctx, im, x, y, clip, rimY, 1);
      return;
    }

    if (r.kind === 'apple') {
      const im = r.isCore ? rot90(Nest.img.apple_core, Math.floor(u * 4)) : Nest.img[`apple_roll_${Math.floor(u * 8) % 8}`];
      const x = lerp(r.sx, r.ex, easeIO(u));
      const y = lerp(r.sy, r.ey, u) - 12 * Math.sin(PI * u);
      drawSpriteClipped(ctx, im || Nest.img.apple, x, y, u > 0.55, rimY, 1);
      return;
    }

    if (r.kind === 'bell') {
      const x = lerp(r.sx, r.ex, easeIO(u));
      const y = lerp(r.sy, r.ey, u) - 14 * Math.sin(PI * u);
      drawSpriteClipped(ctx, Nest.img.bell, x, y, u > 0.55, rimY, 1);
      return;
    }

    if (r.kind === 'star') {
      const x = lerp(r.sx, r.ex, easeIO(u));
      const y = lerp(r.sy, r.ey, u) - 10 * Math.sin(PI * u);
      drawSpriteClipped(ctx, Nest.img.star, x, y, u > 0.55, rimY, 0.30);
      return;
    }

    if (r.kind === 'feather') {
      const g = Nest.img.feather;
      if (!g) return;
      const w = Math.sin(u * PI * 2);
      const cx = lerp(r.sx, r.ex, easeIO(u)) + 3 * w * (1 - u);
      const cy = lerp(r.sy, r.ey, u) - 8 * Math.sin(PI * u);
      drawSpriteClipped(ctx, g, cx - Math.floor(g.width / 2), cy - Math.floor(g.height / 2), u > 0.65, rimY, 1);
      return;
    }

    if (r.kind === 'sparkles') {
      const eu = easeIO(u);
      for (const c of r.chips) {
        const mx = (c.sx + r.ex) / 2, my = 36;
        const x = (1 - eu) * (1 - eu) * c.sx + 2 * eu * (1 - eu) * mx + eu * eu * r.ex;
        const y = (1 - eu) * (1 - eu) * c.sy + 2 * eu * (1 - eu) * my + eu * eu * r.ey;
        if (y > show.box.y && u > 0.75) continue;
        drawChip(ctx, x, y, c.idx, (c.idx + Math.floor(r.t * 8)) % 3 === 0);
      }
    }
  }

  function drawCatFront(ctx, show) {
    const t = show.t;
    const { box, anc } = show;
    const base = anc.baseFx;
    const hoverX = clamp(anc.boxCx - 11, 0, 104);
    const hoverY = box.y - 18;
    const cn = show.catPose || 'ball';

    if (t < 9.60) {
      const pos = catFrameAt(show, t, cn);
      if (pos) {
        let sp = null;
        if (cn === 'ball') {
          sp = Math.floor((t + 2.52) * 3) % 2 ? Nest.img.giftcat_ball_1 : Nest.img.giftcat_ball_0;
        } else if (cn === 'curl' && t > 1.48 && t < 3.13 && ((t - 1.48) % 1.2) < 0.6) {
          sp = catBreathIm();
        } else {
          sp = Nest.img[`giftcat_${cn}`] || Nest.img.giftcat_sit;
        }
        if (sp && pos.flat) sp = Nest.gifts.flatSprite(sp, 1);
        if (sp) {
          const sq = clamp(show.catSp.sq, -0.18, 0.24);
          const dw = Math.max(1, Math.round(sp.width * (1 + sq * 0.8)));
          const dh = Math.max(1, Math.round(sp.height * (1 - sq)));
          const im = Nest.squash(sp, dw, dh, sp.src || `cat_${cn}`);
          const dy = Math.floor((16 - im.height) / (pos.air ? 2 : 1));
          const dx = Math.round(pos.x) - Math.floor((im.width - 16) / 2);
          drawSpriteClipped(ctx, im, dx, Math.round(pos.y) + dy, pos.clip, box.y + 1, 1);
        }
      }
    }

    if (t < 0.18) {
      const nm = t < 0.08 ? 'fx_star_gold' : 'fx_puff';
      for (const [ox, oy] of [[6, 5], [18, 5], [6, 16], [18, 16]]) {
        drawFxIcon(ctx, nm, hoverX + ox, hoverY + oy);
      }
    }
    if (t >= 1.48 && t < 3.10) {
      for (const st of [1.58, 2.38]) {
        const u = (t - st) / 1.0;
        if (u >= 0 && u < 1) drawFxIcon(ctx, 'fx_z', hoverX + 2 - 3 * u + Math.sin(u * 6), hoverY + 9 - 8 * u);
      }
    }
    if (t >= 3.18 && t < 3.88) drawFxIcon(ctx, 'fx_exclaim', base + 10, 50 - (t < 3.28 ? 1 : 0));
    if (t >= 4.03 && t < 4.38) {
      const u = (t - 4.03) / 0.35;
      for (const [a, d] of [[base + 22, -4], [base + 21, -2], [base + 32, 4], [base + 33, 2]]) {
        drawFxIcon(ctx, 'fx_dust', a + d * u, 71 - Math.round(2 * Math.sin(PI * u)));
      }
    }
    if (t >= 5.48 && t < 6.28) drawFxIcon(ctx, 'fx_dots', base + 17, 52 - (((t - 5.48) % 0.6) < 0.3 ? 1 : 0));
    for (const [st, dx, hy] of [[6.43, 14, 52], [6.73, 24, 51], [7.13, 18, 49]]) {
      const u = (t - st) / 1.0;
      if (u >= 0 && u < 1) drawFxIcon(ctx, 'fx_heart', base + dx + Math.sin(u * 5), hy - 7 * u);
    }
  }

  function drawAppleFront(ctx, show) {
    const t = show.t;
    const { box, anc } = show;
    const base = anc.baseFx;
    const hx = clamp(Math.round(box.x + (box.w - 5) / 2), 0, 115);
    const landX = Math.min(base + 30, 108);
    const B2 = 5.33, CT = 6.91, TS = 7.86;

    const p = applePropAt(show, t);
    if (p && p.im) {
      drawSpriteClipped(ctx, p.im, p.x, p.bottom - p.im.height, p.clip, box.y + 1, 1);
    }

    if (t < 0.12) {
      for (const [ox, oy] of [[-4, -12], [8, -12], [-4, -2], [8, -2]]) {
        drawFxIcon(ctx, 'fx_star_gold', hx + ox, box.y + oy);
      }
    }
    if (t >= 0.78 && t < 1.10) {
      const u = (t - 0.78) / 0.32;
      for (const [a, d] of [[landX - 2, -4], [landX - 3, -2], [landX + 6, 4], [landX + 7, 2]]) {
        drawFxIcon(ctx, 'fx_dust', a + d * u, 71 - Math.round(2 * Math.sin(PI * u)));
      }
    }
    if (t >= 0.78 && t < 1.40) drawFxIcon(ctx, 'fx_exclaim', base + 10, 50);
    if (t >= 2.30 && t < 2.70) drawFxIcon(ctx, 'fx_question', base + 13, 51);
    if (t >= 2.85 && t < 3.45) drawFxIcon(ctx, 'fx_star_gold', base + 19, 55 - Math.round((t - 2.85) * 4));

    for (const st of [3.55, B2]) {
      const u = t - st;
      if (u >= 0 && u < 0.50) {
        const vels = [[10, -18], [16, -10], [-6, -20], [5, -26]];
        for (let k = 0; k < vels.length; k++) {
          const x = base + 17 + vels[k][0] * u;
          const y = 66 + vels[k][1] * u + 75 * u * u;
          if (y < 72) drawFxIcon(ctx, `fx_apple_${k % 3}`, x, y);
        }
      }
    }
    for (const st of [3.95, B2 + 0.40]) {
      if (t >= st && t < st + 1.10) {
        drawFxIcon(ctx, 'fx_tilde', base + 18 + (Math.floor((t - st) * 4) % 2), 54 - Math.round((t - st) * 3));
      }
    }
    for (const [st, dx] of [[CT + 0.10, 16], [TS + 1.00, 11], [TS + 1.30, 15]]) {
      const u = (t - st) / 0.90;
      if (u >= 0 && u < 1) drawFxIcon(ctx, 'fx_heart', base + dx + Math.sin(u * 5), 52 - 7 * u);
    }
  }

  function drawBellFront(ctx, show) {
    const t = show.t;
    const { box, anc } = show;
    const base = anc.baseFx;
    const bx = clamp(base + 19, 4, 114);
    const hx = clamp(Math.round(box.x + (box.w - 5) / 2), 0, 115);
    const HOP = 0.36, H0 = 4.20, H1 = H0 + 0.18 + 6 * HOP, TS = H1 + 1.00;

    const p = bellPropAt(show, t);
    if (p && Nest.img.bell) {
      const im = p.flat ? Nest.gifts.flatSprite(Nest.img.bell, p.flat) : Nest.img.bell;
      drawSpriteClipped(ctx, im, p.x, p.y, p.clip, box.y + 1, 1);
    }

    const ring = [0.02, 0.90, 2.49, H0 + 2 * HOP, H0 + 0.18 + 5 * HOP, TS + 0.84];
    for (let k = 0; k < ring.length; k++) {
      const r = ring[k];
      const u = (t - r) / 0.70;
      if (u < 0 || u >= 1) continue;
      let nx = hx, ny = box.y - 10;
      if (r < 0.90) { nx = hx; ny = box.y - 10; }
      else if (r < H0) { nx = bx; ny = 62; }
      else if (r > H1 + 0.10) { nx = hx; ny = box.y - 6; }
      else {
        const m = bellFoxMotion(show, Math.max(0, r - 0.02));
        nx = m.fx + (m.face > 0 ? 13 : -2);
        ny = 58;
      }
      const sd = k % 2 ? 1 : -1;
      drawFxIcon(ctx, 'fx_note', nx + 1 + sd * (4 + 5 * u), ny - 9 * u);
    }

    if (t >= 0.90 && t < 1.20) {
      const u = (t - 0.90) / 0.30;
      for (const [a, d] of [[bx - 2, -3], [bx - 3, -1], [bx + 5, 3], [bx + 6, 1]]) {
        drawFxIcon(ctx, 'fx_dust', a + d * u, 71);
      }
    }
    if (t >= 0.90 && t < 1.45) drawFxIcon(ctx, 'fx_exclaim', base + 10, 50);
    if (t >= 3.05 && t < 3.50) drawFxIcon(ctx, 'fx_question', base + 15, 51);
    for (const [st, dx] of [[3.65, 12], [TS + 1.10, 11], [TS + 1.45, 15]]) {
      const u = (t - st) / 0.90;
      if (u >= 0 && u < 1) drawFxIcon(ctx, 'fx_heart', base + dx + Math.sin(u * 5), 51 - 6 * u);
    }
  }

  function drawStarFront(ctx, show) {
    const t = show.t;
    const { box, anc } = show;
    const base = anc.baseFx;
    const O0 = 0.85, HALF = 0.62, NH = 4, O1 = O0 + HALF * NH;
    const LAND = O1 + 2.35, FL = LAND + 0.75, UP = FL + 1.35;

    const pos = starPropAt(show, t);
    if (pos && Nest.img.star) {
      if (t > 0.40 && t < O1 + 0.30) {
        for (const [d, nm, off] of [[0.13, 'fx_star_gold', 1], [0.24, 'fx_spark_0', 2]]) {
          if (t - d > 0.36) {
            const q = starPropAt(show, t - d);
            if (q) drawFxIcon(ctx, nm, q.x + off, q.y + off);
          }
        }
      }
      const im = pos.flat ? Nest.gifts.flatSprite(Nest.img.star, pos.flat) : Nest.img.star;
      drawSpriteClipped(ctx, im, pos.x, pos.y, pos.clip, box.y + 1, 0.30);
    }

    if (t >= 0.45 && t < 1.00) drawFxIcon(ctx, 'fx_exclaim', base + 9, 50);
    for (let k = 0; k < NH; k++) {
      const u = (t - (O0 + k * HALF + 0.50)) / 0.26;
      if (u >= 0 && u < 1) {
        drawFxIcon(ctx, 'fx_dust', base + 2 - 3 * u, 71);
        drawFxIcon(ctx, 'fx_dust', base + 12 + 3 * u, 71);
      }
    }
    if (t >= O1 + 0.35 && t < O1 + 1.30) {
      drawFxIcon(ctx, 'fx_dots', base + 13, 53 - (Math.floor((t - O1) / 0.30) % 2));
    }
    if (t >= FL + 0.05 && t < FL + 0.70) {
      const u = (t - FL - 0.05) / 0.65;
      for (const a of [0.5, 2.2, -0.7]) {
        drawFxIcon(ctx, 'fx_star_gold', base + 15 + (5 + 7 * u) * Math.cos(a), 59 - (5 + 7 * u) * Math.sin(a));
      }
    }
    for (const [st, dx] of [[FL + 0.70, 9], [UP + 1.25, 11]]) {
      const u = (t - st) / 0.90;
      if (u >= 0 && u < 1) drawFxIcon(ctx, 'fx_heart', base + dx + Math.sin(u * 5), 51 - 6 * u);
    }
  }

  function drawFeatherFront(ctx, show) {
    const t = show.t;
    const { box, anc } = show;
    const base = anc.baseFx;
    const DR = 2.60, TC = 0.36 + DR * 0.60, AC = 4.40, BK = AC + 0.95, IN = BK + 2.00;

    const p = featherPropAt(show, t);
    if (p && Nest.img.feather) {
      let im = rot90(Nest.img.feather, p.rot);
      if (p.flat) im = Nest.gifts.flatSprite(im, p.flat);
      drawSpriteClipped(ctx, im, p.cx - Math.floor(im.width / 2), p.cy - Math.floor(im.height / 2), p.clip, box.y + 1, 1);
    }

    if (t >= TC + 0.15 && t < TC + 0.65) drawFxIcon(ctx, 'fx_question', base + 10, 49);
    if (t >= AC && t < AC + 0.55) {
      const u = (t - AC) / 0.55;
      const puffs = [[16, -7], [20, -2], [14, 3], [22, -10], [18, 5]];
      const v = 1 - (1 - u) * (1 - u);
      for (let k = 0; k < puffs.length; k++) {
        if (u < 0.60 + 0.08 * k) drawFxIcon(ctx, 'fx_puff', base + 14 + puffs[k][0] * v, 65 + puffs[k][1] * v);
      }
      if (u < 0.50) drawFxIcon(ctx, 'fx_breath', base + 13 + 6 * u, 65);
      const bits = [[12, -16], [19, -12], [24, -20]];
      for (let k = 0; k < bits.length; k++) {
        drawFxIcon(ctx, `fx_feather_${k}`, Math.min(base + 27, 110) + bits[k][0] * u * 0.6, 66 + bits[k][1] * u + 14 * u * u);
      }
    }
    if (t >= AC && t < AC + 0.30) {
      for (const d of [0, 3]) drawFxIcon(ctx, 'fx_dust', base + 11 + d + 4 * (t - AC), 71);
    }
    if (t >= AC && t < AC + 0.60) drawFxIcon(ctx, 'fx_exclaim_red', base + 5, 51 - (t < AC + 0.08 ? 1 : 0));
    if (t >= AC + 1.00 && t < BK + 0.50) drawFxIcon(ctx, 'fx_dots', base + 5, 52);
    for (const [st, dx] of [[IN + 0.70, 12], [IN + 1.30, 15]]) {
      const u = (t - st) / 0.90;
      if (u >= 0 && u < 1) drawFxIcon(ctx, 'fx_heart', base + dx + Math.sin(u * 5), 51 - 6 * u);
    }
  }

  function drawSparklesFront(ctx, show) {
    const t = show.t;
    const { box, anc } = show;
    const base = anc.baseFx;
    const hx = clamp(Math.round(box.x + (box.w - 5) / 2), 0, 115);
    const B0 = 0.36, SH = 5.25, L = 7.75, DUR = 10.65;

    if (t < B0 && Nest.img.sparkles) {
      const q = Math.min(8, Math.floor((t + 1e-6) / STEP_DT));
      const [u, f] = Nest.gifts.POKES[q];
      const im = f ? Nest.gifts.flatSprite(Nest.img.sparkles, f) : Nest.img.sparkles;
      drawSpriteClipped(ctx, im, hx, box.y - 7 - u, true, box.y + 1, 0.30);
    }

    if (t >= B0) {
      const absT = t + 2.50;
      for (let i = 0; i < SPARKLE_CHIPS.length; i++) {
        const p = sparkleChipPos(show, i, t);
        if (!p) continue;
        const duty = t < SH + 0.10 && t > SPARKLE_CHIPS[i][3] ? 0.30 : 0.36;
        const big = ((absT * 1.6 + i * 0.37) % 1.0) < duty && (i % 2 === Math.floor(absT / 0.5) % 2);
        drawChip(ctx, p.x, p.y, i, big);
      }
    }

    if (t >= 0.45 && t < 1.00) drawFxIcon(ctx, 'fx_exclaim', base + 9, 50);
    if (t >= 4.15 && t < 4.80) drawFxIcon(ctx, 'fx_question', base + 6, 47);
    for (const st of [2.28, 3.13]) {
      const u = (t - st) / 0.28;
      if (u >= 0 && u < 1) {
        drawFxIcon(ctx, 'fx_dust', base + 1 - 3 * u, 71);
        drawFxIcon(ctx, 'fx_dust', base + 13 + 3 * u, 71);
      }
    }
    if (t >= SH && t < SH + 0.60) {
      const u = (t - SH) / 0.60;
      const furs = [[-12, -10], [13, -9], [-6, -16], [8, -15]];
      for (let j = 0; j < furs.length; j++) {
        drawFxIcon(ctx, `fx_fur_${j % 3}`, base + 8 + furs[j][0] * u, 62 + furs[j][1] * u + 12 * u * u);
      }
    }
    const hu = (t - L - 0.50) / 0.90;
    if (hu >= 0 && hu < 1) drawFxIcon(ctx, 'fx_heart', base + 15 + Math.sin(hu * 5), 51 - 6 * hu);

    if (t >= L + 0.10 && t < DUR - 0.45) {
      const fx = show.fox ? show.fox.x : base + 8;
      const fy = show.fox ? show.fox.y : 72;
      const face = show.fox ? show.fox.face : 1;
      drawChip(ctx, fx + 1 * face, fy - 15, 0, ((t - L - 0.10) % 0.8) < 0.3);
    }
  }

  function drawActiveFront(ctx) {
    if (!active || !active.startedMain) return;
    if (active.retreat) {
      drawRetreat(ctx, active);
      return;
    }
    switch (active.kind) {
      case 'cat': drawCatFront(ctx, active); break;
      case 'apple': drawAppleFront(ctx, active); break;
      case 'bell': drawBellFront(ctx, active); break;
      case 'star': drawStarFront(ctx, active); break;
      case 'feather': drawFeatherFront(ctx, active); break;
      case 'sparkles': drawSparklesFront(ctx, active); break;
    }
  }

  function activeInBox(show) {
    const t = show.t;
    switch (show.kind) {
      case 'cat': { const p = catFrameAt(show, t, show.catPose || 'ball'); return !!(p && (p.clip || p.air)); }
      case 'apple': { const p = applePropAt(show, t); return !!(p && p.clip); }
      case 'bell': { const p = bellPropAt(show, t); return !!(p && p.clip); }
      case 'star': { const p = starPropAt(show, t); return !!(p && p.clip); }
      case 'feather': { const p = featherPropAt(show, t); return !!(p && p.clip); }
      case 'sparkles': return t < 0.36;
      default: return false;
    }
  }

  function drawables() {
    const list = [];
    if (strayEarSpark && Nest.fox && Nest.fox.state !== 'sleep') {
      const f = Nest.fox;
      list.push({
        y: f.layerY() + 0.3,
        behindCurtain: f.onWinSill(),
        draw(ctx) {
          const dy = f.state === 'hop' || f.state === 'act' ? -f.liftNow() : 0;
          drawChip(ctx, f.x + 1 * f.face, f.y + dy - 15, 0, (strayEarSpark.t % 0.8) < 0.3);
        },
      });
    }
    if (active && active.startedMain) {
      const foxY = active.fox ? active.fox.y : 72;
      if (active.kind === 'star') {
        list.push({
          y: active.retreat ? 62.1 : Math.max(62.1, foxY - 0.5),
          behindCurtain: false,
          draw: (ctx) => drawBack(ctx),
        });
      }
      let y;
      if (active.retreat) {
        const r = active.retreat;
        const u = clamp(r.t / r.dur, 0, 1);
        const intoBox = r.kind === 'cat' ? (!r.onFloor || u > 0.72) : u > 0.55;
        y = intoBox ? 62.3 : 73.5;
      } else if (activeInBox(active)) {
        y = 62.3;
      } else {
        y = Math.max(73.5, foxY + 0.5);
      }
      list.push({
        y,
        behindCurtain: false,
        draw: (ctx) => drawActiveFront(ctx),
      });
    }
    return list;
  }

  Nest.giftShows = {
    anchorFor,
    drawStarGlow,
    trigger,
    trySelfPoke,
    onFoxInterrupted,
    cancelForBox,
    cancelAll,
    update,
    drawables,
    screenShake,
    isActive: () => !!active,
    isPending: (boxIdx) => !!(pending && (boxIdx == null || pending.boxIdx === boxIdx)),
    activeKind: () => (active ? active.kind : null),
    ownsFox: (fox) => !!(active && !active.retreat && active.fox === fox),
  };
})();
