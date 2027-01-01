(() => {
  const { clamp, lerp, easeIO, kickSpring: kick } = Nest;
  const PI = Math.PI;
  const FLOOR_Y = 80;
  const X_MIN = 44;
  const X_MAX = 96;
  const HIGH_Y = 38;
  const LEAVE_SEC = 1.6;
  const IDLE_LEAVE_SEC = 13.0;

  function catSprite(name) {
    return Nest.img[`giftcat_${name}`] || Nest.img.giftcat_sit;
  }

  let act = null;

  function buildEmerge(box) {
    const bx = clamp(Math.round(box.x + box.w / 2), 68, 112);
    const by = box.y;
    const landX = clamp(bx - 13, 50, 92);
    return {
      bx,
      by,
      landX,
      steps: [
        { t0: 0.00, d: 0.25, pose: 'ball_1', x0: bx, y0: by - 2, x1: bx, y1: by - 2, hop: 0, sq: 0.14, shake: true },
        { t0: 0.25, d: 0.35, pose: 'ears',   x0: bx, y0: by - 2, x1: bx, y1: by - 2, hop: 0, sq: -0.08 },
        { t0: 0.60, d: 0.35, pose: 'grow',   x0: bx, y0: by - 2, x1: bx, y1: by - 2, hop: 0, sq: -0.08 },
        { t0: 0.95, d: 0.70, pose: 'curl',   x0: bx, y0: by - 1, x1: bx, y1: by - 1, hop: 0, sq: -0.08 },
        { t0: 1.65, d: 0.45, pose: 'wake',   x0: bx, y0: by,     x1: bx, y1: by,     hop: 0, sq: -0.08 },
        { t0: 2.10, d: 0.45, pose: 'leap',   x0: bx, y0: by,     x1: landX, y1: FLOOR_Y, hop: 7, sq: 0 },
        { t0: 2.55, d: 0.50, pose: 'sit',    x0: landX, y0: FLOOR_Y, x1: landX, y1: FLOOR_Y, hop: 0, sq: 0.22 },
        { t0: 3.05, d: 0.12, pose: 'squint', x0: landX, y0: FLOOR_Y, x1: landX, y1: FLOOR_Y, hop: 0, sq: 0 },
        { t0: 3.17, d: 0.38, pose: 'look',   x0: landX, y0: FLOOR_Y, x1: landX, y1: FLOOR_Y, hop: 0, sq: 0.06 },
      ],
      dur: 3.55,
    };
  }

  function buildReturn(startX, box) {
    const bx = clamp(Math.round(box.x + box.w / 2), 68, 112);
    const by = box.y;
    const landX = clamp(bx - 13, 50, 92);
    const steps = [];
    let t = 0;
    const dist = Math.abs(landX - startX);
    if (dist >= 2) {
      const n = Math.max(1, Math.ceil(dist / 7));
      const d = 0.40;
      const flip = landX > startX;
      for (let i = 0; i < n; i++) {
        steps.push({
          t0: t, d, pose: 'wake',
          x0: lerp(startX, landX, i / n), y0: FLOOR_Y,
          x1: lerp(startX, landX, (i + 1) / n), y1: FLOOR_Y,
          hop: 1, flip, sq: i % 2 ? 0.05 : 0,
        });
        t += d;
      }
    }
    const toBoxFlip = bx > landX;
    steps.push(
      { t0: t,        d: 0.25, pose: 'sit',    x0: landX, y0: FLOOR_Y, x1: landX, y1: FLOOR_Y, hop: 0, flip: toBoxFlip, sq: 0.14 },
      { t0: t + 0.25, d: 0.45, pose: 'leap',   x0: landX, y0: FLOOR_Y, x1: bx, y1: by,         hop: 9, flip: toBoxFlip, sq: 0 },
      { t0: t + 0.70, d: 0.45, pose: 'curl',   x0: bx,    y0: by,      x1: bx, y1: by,         hop: 0, flip: false, sq: 0.16 },
      { t0: t + 1.15, d: 0.30, pose: 'grow',   x0: bx,    y0: by - 1,  x1: bx, y1: by,         hop: 0, flip: false, sq: 0.08 },
      { t0: t + 1.45, d: 0.45, pose: 'ball_0', x0: bx,    y0: by - 1,  x1: bx, y1: by + 14,    hop: 0, flip: false, sq: 0.08, clip: true },
    );
    return { bx, by, steps, dur: t + 1.90, clipAt: t + 1.45 };
  }

  function start(entry) {
    if (!entry || entry.phase === 'close' || entry.showActive || act) return false;
    const em = buildEmerge(entry.box);
    entry.showActive = true;
    act = {
      entry,
      box: entry.box,
      boxIdx: entry.boxIdx,
      phase: 'emerge',
      t: 0,
      em,
      ret: null,
      x: em.bx,
      y: em.by - 2,
      pose: 'ball_1',
      flip: false,
      clip: false,
      sp: { sq: 0, v: 0 },
      stepIdx: -1,
      sub: null,
      outSec: 0,
      idleSec: 0,
      reachCool: 0,
      petT: 0,
      petNextSq: 0,
      petNextFx: 0,
      peakSpeed: 0,
      wasMoving: false,
      fx: [],
    };
    return true;
  }

  function beginReturn() {
    if (!act || act.phase === 'return') return;
    act.phase = 'return';
    act.t = 0;
    act.stepIdx = -1;
    act.sub = null;
    act.ret = buildReturn(act.x, act.box);
  }

  function finish() {
    if (!act) return;
    const boxIdx = act.boxIdx;
    act = null;
    Nest.gifts.closeLidOnly(boxIdx);
  }

  function cancelForBox(boxIdx) {
    if (!act || act.boxIdx !== boxIdx) return;
    if (act.phase === 'emerge') {
      act.entry.showActive = false;
      const idx = act.boxIdx;
      act = null;
      Nest.gifts.closeEntry(Nest.gifts.current());
      Nest.emit('giftClosed', idx);
      return;
    }
    beginReturn();
  }

  function cancelAll() {
    if (!act) return;
    act.entry.showActive = false;
    act = null;
  }

  function spawnFx(name, x, y, dur, rise = 4) {
    act.fx.push({ name, x, y, t: 0, dur, rise });
  }

  function stepSeqList(steps, t) {
    let idx = 0;
    for (let i = 0; i < steps.length; i++) {
      if (steps[i].t0 <= t + 1e-6) idx = i;
      else break;
    }
    const st = steps[idx];
    const u = st.d > 0 ? clamp((t - st.t0) / st.d, 0, 1) : 1;
    if (idx !== act.stepIdx) {
      act.stepIdx = idx;
      if (st.sq) kick(act.sp, st.sq);
    }
    let x = lerp(st.x0, st.x1, u);
    const y = lerp(st.y0, st.y1, u) - (st.hop ? st.hop * Math.sin(PI * u) : 0);
    if (st.shake) x += Math.floor(t / 0.05) % 2 ? 1 : -1;
    act.x = x;
    act.y = y;
    act.pose = st.pose;
    act.flip = !!st.flip;
    act.clip = !!st.clip;
  }

  function startChase(targetX, fast) {
    const startX = act.x;
    const dist = targetX - startX;
    const dir = dist >= 0 ? 1 : -1;
    const flip = dir > 0;
    const totalSteps = Math.max(1, Math.ceil(Math.abs(dist) / 7));
    const count = fast ? Math.min(2, totalSteps) : totalSteps;
    const stepLen = fast ? Math.min(Math.abs(dist), count * 7) * dir : dist;
    const endX = clamp(startX + stepLen, X_MIN, X_MAX);
    const d = fast ? 0.26 : 0.30;
    const quietZone = (Nest.fox && Nest.fox.sleeping() && Math.min(startX, endX) < 52);
    const segs = [];
    for (let i = 0; i < count; i++) {
      const isLeap = fast || i % 2 === 0;
      segs.push({
        t0: i * d,
        d,
        pose: isLeap ? 'leap' : 'wake',
        x0: lerp(startX, endX, i / count),
        x1: lerp(startX, endX, (i + 1) / count),
        hop: quietZone ? 1 : (isLeap ? 3 : 2),
        flip,
        sq: isLeap ? 0 : 0.06,
      });
    }
    segs.push({
      t0: count * d,
      d: fast ? 0.20 : 0.26,
      pose: fast ? 'look' : 'sit',
      x0: endX,
      x1: endX,
      hop: 0,
      flip,
      sq: fast ? 0.06 : 0.16,
    });
    act.sub = { kind: 'chase', fast, t: 0, idx: -1, segs, dur: count * d + (fast ? 0.20 : 0.26) };
  }

  function startReach() {
    const flip = act.flip;
    act.reachCool = 4.5;
    act.sub = {
      kind: 'reach',
      t: 0,
      idx: -1,
      star1: false,
      star2: false,
      segs: [
        { t0: 0.00, d: 0.15, pose: 'sit',   sq: 0.12, flip },
        { t0: 0.15, d: 0.35, pose: 'reach', sq: -0.10, flip },
        { t0: 0.50, d: 0.20, pose: 'look',  sq: 0.08, flip },
        { t0: 0.70, d: 0.40, pose: 'reach', sq: -0.10, flip },
        { t0: 1.10, d: 0.35, pose: 'look',  sq: 0.08, flip },
      ],
      dur: 1.45,
    };
  }

  function startDizzy() {
    act.sub = {
      kind: 'dizzy',
      t: 0,
      baseX: act.x,
      swayFlip: 1,
      nextTurn: 0,
      stage: 0,
      dur: 3.70,
    };
  }

  function updateSub(dt) {
    const sub = act.sub;
    sub.t += dt;

    if (sub.kind === 'chase') {
      let idx = 0;
      for (let i = 0; i < sub.segs.length; i++) {
        if (sub.segs[i].t0 <= sub.t + 1e-6) idx = i;
        else break;
      }
      const seg = sub.segs[idx];
      if (idx !== sub.idx) {
        sub.idx = idx;
        if (seg.sq) kick(act.sp, seg.sq);
      }
      const u = seg.d > 0 ? clamp((sub.t - seg.t0) / seg.d, 0, 1) : 1;
      act.x = lerp(seg.x0, seg.x1, u);
      act.y = FLOOR_Y - (seg.hop ? seg.hop * Math.sin(PI * u) : 0);
      act.pose = seg.pose;
      act.flip = seg.flip;
      if (sub.t >= sub.dur) {
        act.y = FLOOR_Y;
        act.pose = 'look';
        act.sub = null;
      }
      return;
    }

    if (sub.kind === 'reach') {
      let idx = 0;
      for (let i = 0; i < sub.segs.length; i++) {
        if (sub.segs[i].t0 <= sub.t + 1e-6) idx = i;
        else break;
      }
      const seg = sub.segs[idx];
      if (idx !== sub.idx) {
        sub.idx = idx;
        if (seg.sq) kick(act.sp, seg.sq);
      }
      act.pose = seg.pose;
      act.flip = seg.flip;
      if (!sub.star1 && sub.t >= 0.20) {
        sub.star1 = true;
        spawnFx('star_gold', act.x + (act.flip ? 5 : -7), FLOOR_Y - 16, 0.28, 0);
      }
      if (!sub.star2 && sub.t >= 0.75) {
        sub.star2 = true;
        spawnFx('star_gold', act.x + (act.flip ? 5 : -7), FLOOR_Y - 16, 0.28, 0);
      }
      if (sub.t >= sub.dur) {
        act.pose = 'look';
        act.sub = null;
      }
      return;
    }

    if (sub.kind === 'dizzy') {
      const t = sub.t;
      if (t < 1.05) {
        if (t >= sub.nextTurn) {
          sub.nextTurn += 0.13;
          sub.swayFlip = 1 - sub.swayFlip;
          act.flip = !!sub.swayFlip;
          act.pose = 'look';
          kick(act.sp, 0.05);
        }
      } else if (t < 2.60) {
        if (sub.stage < 1) {
          sub.stage = 1;
          act.pose = 'squint';
          act.flip = false;
          kick(act.sp, 0.24);
        }
        act.x = sub.baseX + Math.round(1.2 * Math.sin(t * 7));
      } else if (t < 3.10) {
        if (sub.stage < 2) {
          sub.stage = 2;
          act.x = sub.baseX;
          act.pose = 'sit';
          act.flip = false;
          kick(act.sp, 0.06);
        }
      } else {
        if (sub.stage < 3) {
          sub.stage = 3;
          act.flip = true;
          act.pose = 'sit';
          kick(act.sp, 0.08);
        }
        act.pose = (t >= 3.45 && t < 3.59) ? 'squint' : 'sit';
      }
      if (t >= sub.dur) {
        act.x = sub.baseX;
        act.pose = 'look';
        act.sub = null;
      }
    }
  }

  function updateActive(dt) {
    const P = Nest.pointer;
    const inRoom = !!(P && P.inRoomNow());
    if (act.reachCool > 0) act.reachCool = Math.max(0, act.reachCool - dt);

    if (!inRoom) {
      act.outSec += dt;
      if (!act.sub && act.outSec >= LEAVE_SEC) {
        beginReturn();
        return;
      }
      if (act.sub) updateSub(dt);
      else act.pose = 'sit';
      return;
    }

    act.outSec = 0;
    const px = P.x, py = P.y;
    const mot = P.recentMotion(0.65);
    const still = P.stillSec();

    if (still < 0.20) {
      act.wasMoving = true;
      act.peakSpeed = Math.max(act.peakSpeed * Math.exp(-dt * 2.5), mot.speed);
    }

    // 晃晕
    if ((!act.sub || act.sub.kind !== 'dizzy') && mot.reversals >= 3 && mot.distX >= 32) {
      act.idleSec = 0;
      act.petT = 0;
      startDizzy();
      return;
    }

    if (act.sub) {
      act.idleSec = 0;
      updateSub(dt);
      return;
    }

    if (Math.abs(px - act.x) >= 3) {
      const wantFlip = px > act.x;
      if (wantFlip !== act.flip) {
        act.flip = wantFlip;
        kick(act.sp, 0.08);
      }
    }

    // 蹭摸头
    const overHead = Math.abs(px - act.x) <= 10 && py >= FLOOR_Y - 28 && py <= FLOOR_Y - 12;
    const gentlePet = overHead && mot.speed <= 32 && (still < 0.9 || act.petT > 0);
    if (gentlePet && (mot.dist >= 1.2 || act.petT > 0 && still < 0.5)) {
      act.idleSec = 0;
      act.pose = 'squint';
      if (act.petT === 0) {
        act.petNextSq = 0;
        act.petNextFx = 0.1;
      }
      act.petT += dt;
      if (act.petT >= act.petNextSq) {
        act.petNextSq += 0.45;
        kick(act.sp, 0.12);
      }
      if (act.petT >= act.petNextFx) {
        act.petNextFx += 0.60;
        spawnFx('tilde', act.x + (act.flip ? -7 : 6), FLOOR_Y - 14, 0.80, 5);
      }
      return;
    }
    act.petT = 0;

    // 够指针
    const inReach = Math.abs(px - act.x) <= 15 && py >= FLOOR_Y - 28 && py <= FLOOR_Y - 10;
    if (inReach && still >= 0.25 && act.reachCool <= 0) {
      act.idleSec = 0;
      startReach();
      return;
    }

    // 追指针
    const tx = clamp(px, X_MIN, X_MAX);
    if (py >= HIGH_Y && Math.abs(tx - act.x) >= 8 && still >= 0.22) {
      const fast = act.peakSpeed >= 55;
      act.peakSpeed = 0;
      act.wasMoving = false;
      act.idleSec = 0;
      startChase(tx, fast);
      return;
    }

    // 发呆回盒
    act.pose = 'look';
    if (still >= 0.4 && Math.hypot(px - act.x, py - (FLOOR_Y - 10)) > 16) {
      act.idleSec += dt;
    } else if (still >= 2.5) {
      act.idleSec += dt;
    } else {
      act.idleSec = 0;
    }
    if (act.idleSec >= IDLE_LEAVE_SEC) {
      beginReturn();
    }
  }

  function update(dt) {
    if (!act) return;
    let rem = Math.max(0, dt);
    while (rem > 0) {
      const s = Math.min(0.05, rem);
      rem -= s;
      act.t += s;
      Nest.stepSpring(act.sp, s, 16);
      for (let i = act.fx.length - 1; i >= 0; i--) {
        act.fx[i].t += s;
        if (act.fx[i].t >= act.fx[i].dur) act.fx.splice(i, 1);
      }

      if (act.phase === 'emerge') {
        if (act.t >= 0.05 && !act.starOut1) {
          act.starOut1 = true;
          spawnFx('star_pale', act.em.bx + 4, act.em.by - 14, 0.40, 4);
        }
        if (act.t >= 2.10 && !act.starOut2) {
          act.starOut2 = true;
          spawnFx('star_pale', act.em.bx + 4, act.em.by - 14, 0.40, 4);
        }
        stepSeqList(act.em.steps, act.t);
        if (act.t >= act.em.dur) {
          act.phase = 'active';
          act.t = 0;
          act.y = FLOOR_Y;
          act.pose = 'look';
          act.clip = false;
        }
      } else if (act.phase === 'active') {
        updateActive(s);
        if (!act) return;
      } else if (act.phase === 'return') {
        stepSeqList(act.ret.steps, act.t);
        if (act.t >= act.ret.dur) {
          finish();
          return;
        }
      }
    }
  }

  function drawables() {
    if (!act) return [];
    const a = act;
    const out = [];
    const rimY = a.box.y + 1;
    const inBoxLayer = a.clip || (a.phase === 'emerge' && a.t < 2.10) || (a.phase === 'return' && a.t >= a.ret.clipAt - 0.75);
    const layerY = inBoxLayer ? 62.3 : Math.max(62.3, a.y + 0.5);

    out.push({
      y: layerY,
      behindCurtain: false,
      draw(ctx) {
        const sp = catSprite(a.pose);
        if (!sp) return;
        const sq = clamp(a.sp.sq, -0.18, 0.24);
        const dw = Math.max(1, Math.round(sp.width * (1 + sq * 0.8)));
        const dh = Math.max(1, Math.round(sp.height * (1 - sq)));
        const im = Nest.squash(sp, dw, dh, sp.src || `cat_${a.pose}`);
        const dx = Math.round(a.x) - 8 - Math.floor((im.width - 16) / 2);
        const dy = Math.round(a.y) - im.height;
        ctx.save();
        if (a.clip) {
          ctx.beginPath();
          ctx.rect(0, 0, 120, rimY);
          ctx.clip();
        }
        if (a.flip) {
          ctx.translate(dx * 2 + im.width, 0);
          ctx.scale(-1, 1);
        }
        Nest.light.draw(ctx, im, dx, dy, 1, 1);
        ctx.restore();
      },
    });

    const showDizzyStars = a.sub && a.sub.kind === 'dizzy' && a.sub.t >= 1.10 && a.sub.t < 2.55;
    if (a.fx.length || showDizzyStars) {
      out.push({
        y: 86.5,
        behindCurtain: false,
        draw(ctx) {
          if (showDizzyStars) {
            const dt_ = a.sub.t;
            for (let k = 0; k < 3; k++) {
              const w = dt_ * 6 + k * 2.09;
              const nm = k % 2 ? 'fx_star_gold' : 'fx_star_pale';
              const im = Nest.img && Nest.img[nm];
              if (im) ctx.drawImage(im, Math.round(a.x - 4 + 7 * Math.cos(w)), Math.round(FLOOR_Y - 18 + 2 * Math.sin(w)));
            }
          }
          for (const fx of a.fx) {
            const im = Nest.img && Nest.img[`fx_${fx.name}`];
            if (!im) continue;
            const q = fx.t / fx.dur;
            ctx.save();
            ctx.globalAlpha = q < 0.75 ? 1 : 0.5;
            ctx.drawImage(im, Math.round(fx.x), Math.round(fx.y - Math.round(fx.rise * q)));
            ctx.restore();
          }
        },
      });
    }
    return out;
  }

  Nest.catFind = {
    start,
    cancelForBox,
    cancelAll,
    update,
    drawables,
    isActive: () => !!act,
    state: () => (act ? { phase: act.phase, sub: act.sub ? act.sub.kind : null, x: Math.round(act.x), y: Math.round(act.y), pose: act.pose, flip: act.flip } : null),
  };
})();
