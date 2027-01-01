// 饿了、饿哭、哭累睡着和哭着补吃的
(() => {
  const { clamp, lerp, rnd } = Nest;
  const PI = Math.PI;
  const { X_MIN, X_MAX, Y_BACK, Y_FRONT } = Nest.Fox.AREA;
  const {
    HOP_STEP, TEAR_K, DUST_C, CHEEK_TEAR,
    drawPx, drawPuddle, drawTearFall, drawDustSpread, drawFoxFrame,
    evalSeq, canFoxReact, placeFoxOnFloor, pickFaceForSpace, pickPlateStand,
    nearestEmptyFloorPlate, syncFoxToAct,
  } = Nest._mealFx;

  const GHOST_WAIT_SEC = 600;
  const MODES = new Set(['hungry', 'cry', 'cry_sleep', 'cry_asleep', 'cry_high_look', 'cry_asleep_peek', 'refill_while_crying']);

  // 饿了时间线
  const HUNGRY_FULL = [
    [0.00, 'sit_0'], [0.55, 'sit_1'], [0.66, 'sit_0'], [0.90, 'bow'], [1.70, 'look'],
    [2.25, 'sit_1'], [2.36, 'look'], [2.80, 'sit_1'], [3.70, 'sit_0'], [3.95, 'bow'],
    [4.75, 'look'], [5.25, 'ear_0'], [5.43, 'look'], [5.90, 'sit_1'], [6.00, 'look'],
    [6.15, 'sit_1'], [6.25, 'look'], [7.40, 'sit_0'],
  ];
  const HUNGRY_PLAIN = [
    [0.00, 'sit_0'], [0.55, 'sit_1'], [0.66, 'sit_0'], [0.90, 'bow'], [1.70, 'look'],
    [2.25, 'sit_1'], [2.36, 'look'], [2.80, 'sit_1'], [3.70, 'sit_0'], [3.95, 'look'],
    [4.45, 'ear_0'], [4.63, 'look'], [5.10, 'sit_1'], [5.20, 'look'], [5.35, 'sit_1'],
    [5.45, 'look'], [6.60, 'sit_0'],
  ];
  const CRY_BLINKS = [0.6, 2.5, 4.0, 6.0, 7.4];
  const CRY_SLEEP_SHUT = [[0.9, 1.15], [1.9, 2.35], [2.75, 3.4], [3.65, 99]];
  const CRY_SLEEP_SNIFF = [1.45, 6.7, 9.3];

  function startHungry(ctl, forced = false) {
    const fox = Nest.fox;
    if (!fox) return false;
    if (!forced) {
      if (ctl.act() || !canFoxReact(fox)) return false;
      fox.interrupt();
    } else {
      if (ctl.act()) ctl.cancel(true);
      placeFoxOnFloor(fox);
    }
    ctl.scheduleHungry();
    const plate = nearestEmptyFloorPlate(fox.x, fox.y);
    const x0 = fox.x, y0 = fox.y;
    let x1 = x0, y1 = y0, face = fox.face || 1, hopDur = 0;
    if (plate) {
      const stand = pickPlateStand(plate, fox, 9);
      x1 = stand.x;
      y1 = stand.y;
      face = stand.face;
      const dist = Math.hypot(x1 - x0, y1 - y0);
      hopDur = dist < 2 ? 0 : clamp(Math.round(dist / 6), 1, 8) * HOP_STEP;
    } else {
      face = pickFaceForSpace(x0, y0, face, 10);
    }
    ctl.setAct({
      mode: 'hungry',
      plate,
      hasPlate: !!plate,
      plateX0: plate ? plate.x : 0,
      pushedStep: 0,
      t: 0,
      hopDur,
      dur: plate ? 7.70 : 6.90,
      x0, y0, x1, y1,
      x: x0, y: y0, groundY: y0,
      face,
      pose: 'sit_0',
      sqPx: 0,
    });
    return true;
  }

  function enterCry(ctl, fx, fy, face, startT = 0, initPuddle = 0) {
    ctl.setAct({
      mode: 'cry',
      t: startT,
      dur: 8.40,
      x: fx, y: fy, groundY: fy,
      face,
      puddleR: initPuddle,
      puddleCx: fx + (startT >= 4.5 ? 7 : 4) * face,
    });
  }

  function startCry(ctl, forced = false, startT = 0, initPuddle = 0) {
    const fox = Nest.fox;
    if (!fox) return false;
    if (!forced) {
      if (ctl.act() || !canFoxReact(fox)) return false;
      fox.interrupt();
    } else {
      if (ctl.act()) ctl.cancel(true);
      placeFoxOnFloor(fox);
    }
    const fx = clamp(fox.x, X_MIN, X_MAX);
    const fy = clamp(fox.y, Y_BACK, Y_FRONT);
    const face = pickFaceForSpace(fx, fy, fox.face || 1, 18);
    enterCry(ctl, fx, fy, face, startT, initPuddle);
    return true;
  }

  function startCrySleep(ctl, forced = false) {
    const fox = Nest.fox;
    if (!fox) return false;
    if (forced) {
      if (ctl.act()) ctl.cancel(true);
      placeFoxOnFloor(fox);
    }
    const prev = ctl.act();
    const fx = clamp(fox.x, X_MIN, X_MAX);
    const fy = clamp(fox.y, Y_BACK, Y_FRONT);
    const face = prev ? prev.face : pickFaceForSpace(fx, fy, fox.face || 1, 18);
    const pr = prev && prev.puddleR > 0 ? prev.puddleR : 5;
    ctl.setAct({
      mode: 'cry_sleep',
      t: 0,
      dur: 11.40,
      x: fx, y: fy, groundY: fy,
      face,
      puddleR: pr,
      puddleCx: fx + 6 * face,
    });
    return true;
  }

  function startCryHighLook(ctl, plate) {
    const prev = ctl.act();
    if (!prev) return false;
    if (prev.mode === 'ghost_cookie') Nest._mealGhost.spawnRetreat(prev);
    const wasAsleep = prev.mode === 'cry_asleep' || prev.mode === 'cry_asleep_peek'
      || prev.mode === 'ghost_cookie' || prev.mode === 'nap_after_ghost'
      || (prev.mode === 'cry_sleep' && prev.t >= 3.65);
    if (wasAsleep) {
      const hasGhostCookie = !!(prev.cookieDropped || prev.mode === 'nap_after_ghost' || prev.hasGhostCookie);
      ctl.setAct({
        mode: 'cry_asleep_peek',
        t: 0,
        dur: 2.35,
        x: prev.x, y: prev.groundY, groundY: prev.groundY,
        face: prev.face,
        puddleR: prev.puddleR || 0,
        puddleCx: prev.puddleCx || prev.x + 6 * prev.face,
        asleepElapsed: prev.asleepElapsed || 0,
        wiped: !!prev.wiped,
        hasGhostCookie,
        cookie: hasGhostCookie ? (prev.cookie || null) : null,
      });
      return true;
    }
    const toFace = plate.x + plate.w / 2 >= prev.x ? 1 : -1;
    const wasSitting = prev.mode === 'cry' && prev.t < 4.5;
    ctl.setAct({
      mode: 'cry_high_look',
      t: 0,
      dur: 2.35,
      wasSitting,
      x: prev.x, y: prev.groundY, groundY: prev.groundY,
      face: toFace,
      origFace: prev.face,
      puddleR: prev.puddleR || 0,
      puddleCx: prev.puddleCx || prev.x + 4 * prev.face,
    });
    return true;
  }

  function startRefillWhileCrying(ctl, plate, opts = null) {
    const fox = Nest.fox;
    if (!plate || plate.hidden || !Nest.food.onFloor(plate) || !fox) return false;
    const prev = ctl.act();
    if (prev && prev.mode === 'ghost_cookie') Nest._mealGhost.spawnRetreat(prev);
    const wasSitting = opts && opts.sitting != null
      ? !!opts.sitting
      : !!(prev && (prev.mode === 'cry_high_look' || (prev.mode === 'cry' && prev.t < 4.5)));
    const initPuddle = opts && opts.puddleR != null
      ? opts.puddleR
      : (prev ? (prev.puddleR || 0) : 5);
    const x0 = prev ? prev.x : clamp(fox.x, X_MIN, X_MAX);
    const y0 = prev ? prev.groundY : clamp(fox.y, Y_BACK, Y_FRONT);
    const stand = pickPlateStand(plate, fox, 8);
    const dist = Math.hypot(stand.x - x0, stand.y - y0);
    const hops = dist < 2 ? 0 : clamp(Math.round(dist / 7), 1, 8);
    const hopDur = hops * HOP_STEP;

    const alreadyFull = !!(opts && opts.alreadyFull);
    const wakeBase = wasSitting ? 1.50 : 3.20;
    const hopStart = wasSitting ? 1.80 : 3.50;
    const arr = hopStart + hopDur;
    const seq = [];
    if (wasSitting) {
      seq.push(
        [0.00, 'cry_sit', 0],
        [0.60, 'cry_sit_b', 0],
        [0.74, 'cry_sit', 0],
        [1.50, 'sit_0', 0],
        [1.64, 'ear_0', 0],
      );
    } else {
      seq.push(
        [0.00, 'O', 0], [0.60, 'O', 1], [0.78, 'O', 0],
        [2.30, 'L', 0], [2.42, 'O', 0], [2.60, 'L', 0], [2.72, 'O', 0],
        [3.20, 'wake_0', 0], [3.36, 'ear_0', 0],
      );
    }
    for (let i = 0; i < hops; i++) {
      seq.push([hopStart + i * HOP_STEP, i % 2 === 0 ? 'walk_1' : 'walk_2', 0]);
    }
    seq.push([arr, 'bow', 1]);
    for (let tt = arr + 0.12; tt < arr + 1.52; tt += 0.24) {
      seq.push([tt, 'bow', 0], [tt + 0.12, 'bow', 2]);
    }
    seq.push(
      [arr + 1.56, 'look', 0],
      [arr + 2.12, 'sit_1', 0], [arr + 2.24, 'look', 0],
      [arr + 2.72, 'chew_0', 0], [arr + 2.92, 'look', 0],
    );
    for (let tt = arr + 3.22; tt < arr + 5.22; tt += 0.24) {
      seq.push([tt, 'bow', 0], [tt + 0.12, 'bow', 2]);
    }
    seq.push(
      [arr + 5.32, 'chew_0', 0], [arr + 5.52, 'chew_1', 0],
      [arr + 5.72, 'chew_0', 0], [arr + 5.92, 'chew_1', 0],
      [arr + 6.12, 'sit_0', 0], [arr + 6.42, 'sit_0', 1], [arr + 6.58, 'sit_0', 0],
      [arr + 6.92, 'groom_2', 0], [arr + 7.07, 'groom_3', 0],
      [arr + 7.22, 'groom_2', 0], [arr + 7.37, 'groom_3', 0],
      [arr + 7.52, 'sit_0', 0],
      [arr + 7.72, 'happy_0', 0], [arr + 7.97, 'happy_1', 0],
      [arr + 8.22, 'happy_0', 0], [arr + 8.47, 'happy_1', 0],
    );
    const startT = alreadyFull ? Math.max(0, wakeBase - 1.1) : 0;
    const face0 = prev ? prev.face : stand.face;
    fox.interrupt();
    ctl.setAct({
      mode: 'refill_while_crying',
      plate,
      kind: plate.kind || 'cookie',
      t: startT,
      dur: arr + 8.82,
      wakeBase,
      hopStart,
      hopDur,
      arr,
      wipeAt: arr + 6.92,
      eatTimes: [arr + 0.82, arr + 3.92, arr + 5.02],
      eatenCount: 0,
      x0, y0,
      x1: stand.x, y1: stand.y,
      x: x0, y: y0, groundY: y0,
      face0,
      face: startT >= wakeBase ? stand.face : face0,
      standFace: stand.face,
      puddleR: initPuddle,
      puddleCx: x0 + 7 * face0,
      seq,
      pose: wasSitting ? 'cry_sit' : 'O',
      squish: 0,
      crumbTick: 0,
    });
    return true;
  }

  function update(act, dt, fox, ctl) {
    const t = act.t;

    if (act.mode === 'hungry') {
      if (t < act.hopDur) {
        const q = t / act.hopDur;
        const hopIdx = Math.floor(t / HOP_STEP);
        act.pose = hopIdx % 2 === 0 ? 'walk_1' : 'walk_2';
        act.sqPx = 0;
        const up = Math.round(3 * Math.sin(PI * ((t % HOP_STEP) / HOP_STEP)));
        act.groundY = lerp(act.y0, act.y1, q);
        act.x = lerp(act.x0, act.x1, q);
        act.y = act.groundY - up;
      } else {
        const mt = t - act.hopDur;
        const seq = act.hasPlate ? HUNGRY_FULL : HUNGRY_PLAIN;
        const [t0, pose] = evalSeq(seq, mt);
        act.pose = pose;
        let sq = 0;
        if (mt >= 2.9 && mt < 3.6) {
          const k = Math.floor((mt - 2.9) / 0.09) % 4;
          sq = [1, 0, -1, 0][k] * (mt < 3.4 ? 1 : (k % 2 === 0 && mt < 3.5 ? 1 : 0));
        } else if (mt - t0 < 0.10 && (pose === 'bow' || pose === 'look')) {
          sq = 1;
        }
        act.sqPx = sq;
        const dx = act.hasPlate && mt >= 4.15 && mt < 4.40 ? 1 * act.face : 0;
        act.groundY = act.y1;
        act.x = act.x1 + dx;
        act.y = act.y1;
        if (act.hasPlate && act.plate && Nest.food.onFloor(act.plate) && act.plate.cookies <= 0) {
          const step = mt >= 4.34 ? 2 : mt >= 4.20 ? 1 : 0;
          if (step > act.pushedStep) {
            act.pushedStep = step;
            act.plate.x = clamp(act.plateX0 + act.face * step, Nest.room.BOUNDS.wallL, Nest.room.BOUNDS.wallR - act.plate.w);
            if (step === 2) Nest.food.save();
          }
        }
        if (mt >= act.dur) {
          ctl.cancel(true);
          return;
        }
      }
      syncFoxToAct(fox, act);
      return;
    }

    if (act.mode === 'cry') {
      const lying = t >= 4.5;
      if (t > 2.0) {
        act.puddleR = Math.max(act.puddleR, Math.min(lying ? 5 : 4, 1 + (t - 2.0) * 1.1));
        act.puddleCx = act.x + (lying ? 7 : 4) * act.face;
      }
      syncFoxToAct(fox, act);
      if (t >= act.dur) startCrySleep(ctl, false);
      return;
    }

    if (act.mode === 'cry_sleep') {
      act.puddleR = t < 4 ? Math.max(act.puddleR, 5) : Math.max(0, 5 - (t - 4) * 0.95);
      syncFoxToAct(fox, act);
      if (t >= act.dur) {
        ctl.setAct({
          mode: 'cry_asleep',
          t: 0,
          asleepElapsed: 0,
          x: act.x,
          y: act.groundY,
          groundY: act.groundY,
          face: act.face,
          puddleR: 0,
          puddleCx: act.puddleCx,
        });
      }
      return;
    }

    if (act.mode === 'cry_asleep') {
      act.asleepElapsed += dt * (Nest.simScale || 1);
      if (fox.updateAlert) fox.updateAlert(dt);
      syncFoxToAct(fox, act);
      if (Nest.food.plateReady()) {
        const pl = Nest.food.nearestPlate(act.x, act.groundY);
        if (pl) {
          startRefillWhileCrying(ctl, pl, { alreadyFull: true, sitting: false, puddleR: 0 });
          return;
        }
      }
      const fc = Nest.food.floorCookie();
      if (fc) {
        ctl.cancel(true);
        fox.eatFloor(fc);
        return;
      }
      const waitSec = Nest.force.ghostWait != null ? Nest.force.ghostWait : GHOST_WAIT_SEC;
      if (act.asleepElapsed >= waitSec && Nest._mealGhost.canDeliver()) {
        Nest._mealGhost.startGhostCookie(ctl, false);
      }
      return;
    }

    if (act.mode === 'cry_high_look') {
      syncFoxToAct(fox, act);
      if (t >= act.dur) {
        enterCry(ctl, act.x, act.groundY, act.origFace || act.face, act.wasSitting ? 1.0 : 4.9, act.puddleR);
      }
      return;
    }

    if (act.mode === 'cry_asleep_peek') {
      act.asleepElapsed += dt * (Nest.simScale || 1);
      if (fox.updateAlert) fox.updateAlert(dt);
      syncFoxToAct(fox, act);
      if (t >= act.dur) {
        if (act.hasGhostCookie) {
          const waitWake = Nest.force.wakeDelay != null ? Nest.force.wakeDelay : rnd(12, 20);
          ctl.setAct({
            mode: 'nap_after_ghost',
            t: 0,
            dur: waitWake,
            x: act.x,
            y: act.groundY,
            groundY: act.groundY,
            face: act.face,
            cookie: act.cookie,
            wiped: !!act.wiped,
          });
        } else {
          ctl.setAct({
            mode: 'cry_asleep',
            t: 0,
            asleepElapsed: act.asleepElapsed,
            x: act.x,
            y: act.groundY,
            groundY: act.groundY,
            face: act.face,
            puddleR: 0,
            puddleCx: act.puddleCx,
            wiped: !!act.wiped,
          });
        }
      }
      return;
    }

    if (act.mode === 'refill_while_crying') {
      if (t < act.arr + 5.22 && (!act.plate || act.plate.hidden || !Nest.food.onFloor(act.plate))) {
        ctl.cancel(true);
        fox.emote('question');
        return;
      }
      const [, pose, sq] = evalSeq(act.seq, t);
      act.pose = pose;
      act.squish = sq;
      act.face = t >= act.wakeBase ? act.standFace : act.face0;
      if (t >= 4.0 && act.puddleR > 0) {
        act.puddleR = Math.max(0, act.puddleR - dt * 0.95);
      }
      const hopQ = act.hopDur > 0 ? clamp((t - act.hopStart) / act.hopDur, 0, 1) : (t >= act.hopStart ? 1 : 0);
      const up = hopQ > 0 && hopQ < 1 ? Math.round(4 * Math.sin(PI * (((t - act.hopStart) % HOP_STEP) / HOP_STEP))) : 0;
      act.groundY = lerp(act.y0, act.y1, hopQ);
      act.x = lerp(act.x0, act.x1, hopQ);
      act.y = act.groundY - up;

      while (act.eatenCount < act.eatTimes.length && t >= act.eatTimes[act.eatenCount]) {
        act.eatenCount++;
        if (act.plate) {
          if (Nest.foodFx.isPlateBusy(act.plate)) Nest.foodFx.cancelPlate(act.plate, Nest.food.save, true);
          if (act.plate.cookies > 0) {
            Nest.food.takeOne(act.plate);
            Nest.feed.eat(22);
          }
        }
      }

      if ((t > act.arr + 0.12 && t < act.arr + 1.62) || (t > act.arr + 3.22 && t < act.arr + 5.32)) {
        act.crumbTick += dt;
        if (act.crumbTick >= 0.22) {
          act.crumbTick = 0;
          const ck = act.kind === 'lemoncake' ? 'lemoncake' : act.kind === 'pudding' ? 'pudding' : 'crumb';
          Nest.fx.crumb(act.x + 6 * act.face, act.groundY - 6, act.groundY, 1, ck, 180, 0.42);
        }
      }

      syncFoxToAct(fox, act);
      if (t >= act.dur) {
        Nest._mealReact.recordMeal(ctl, false);
        ctl.scheduleCryDelay(180, 300);
        ctl.cancel(true);
      }
    }
  }

  function drawHungry(ctx, a) {
    const mt = a.t - a.hopDur;
    drawFoxFrame(ctx, `fox_${a.pose}`, a.x, a.y, a.groundY, a.face, { squashPx: a.sqPx });
    if (mt < 0) return;

    if (mt >= 2.95 && mt < 3.75) {
      const q = (mt - 2.95) / 0.80;
      const im = Nest.img.fx_tilde;
      if (im) {
        const al = q < 0.7 ? 1 : (1 - q) / 0.3;
        const j = Math.floor(mt * 8) % 2 ? 1 : 0;
        const bx = a.face > 0 ? a.x - 14 : a.x + 14 - im.width;
        const bx2 = a.face > 0 ? a.x - 12 : a.x + 12 - im.width;
        ctx.save();
        ctx.globalAlpha = al;
        ctx.drawImage(im, Math.round(bx + j), Math.round(a.groundY - 7 - q * 2));
        if (q > 0.2) ctx.drawImage(im, Math.round(bx2 - j), Math.round(a.groundY - 12 - q * 2));
        ctx.restore();
      }
    }
    const dotsT = a.hasPlate ? 5.6 : 4.8;
    if (mt >= dotsT && mt < dotsT + 1.6) {
      const n3 = Math.min(3, 1 + Math.floor((mt - dotsT) / 0.28));
      const im = Nest.img.fx_dots;
      if (im) {
        const w = Math.min(im.width, n3 * 2 - 1);
        ctx.drawImage(im, 0, 0, w, im.height, Math.round(a.x - 2), Math.round(a.groundY - 20), w, im.height);
      }
    }
  }

  function drawCry(ctx, a) {
    const t = a.t;
    const lying = t >= 4.5;
    const blink = CRY_BLINKS.some((x) => t >= x && t < x + 0.13);
    let sy = 0;
    if (t >= 1.5 && t < 4.3) {
      const q = (t - 1.5) % 1.45;
      sy = q < 0.18 ? -1 : 0;
    } else if (t >= 4.5 && t < 5.0) {
      const q = t - 4.5;
      sy = q < 0.07 ? -3 : q < 0.14 ? -2 : q < 0.24 ? 0 : q < 0.33 ? -1 : 0;
    } else if (t >= 5.7) {
      const q = (t - 5.7) % 1.6;
      sy = q < 0.22 ? -1 : 0;
    }

    let name;
    let flopK = 0;
    if (!lying) {
      name = sy === -1 ? 'fox_cry_sit_sob' : (blink ? 'fox_cry_sit_1' : 'fox_cry_sit_0');
    } else if (sy === -1) {
      name = blink ? 'fox_cry_lie_breath' : 'fox_cry_lie_sob';
    } else if (sy <= -2) {
      name = 'fox_cry_lie_0';
      flopK = -sy;
    } else {
      name = blink ? 'fox_cry_lie_1' : 'fox_cry_lie_0';
    }

    drawPuddle(ctx, a.puddleCx, a.groundY, a.puddleR);
    const info = drawFoxFrame(ctx, name, a.x, a.y, a.groundY, a.face, {
      sliceRows: flopK ? [13, 9, 14].slice(0, flopK) : null,
      sliceOpts: flopK ? { dupCol: 5, dupCount: flopK, outline: true } : null,
      shadowW: lying ? 18 : 14,
      shadowOx: lying ? 1 * a.face : 0,
    });
    const h = info ? info.h : 16;

    if (t >= 1.0) {
      const per = t < 4.5 ? 1.15 : 1.5;
      const q = (t % per) / per;
      const x0 = a.x + 3 * a.face;
      const y0 = a.groundY - h + (flopK ? 11 : (lying ? 12 : 6));
      if (q < 0.55) {
        drawTearFall(ctx, x0, y0, a.groundY, q / 0.55);
      } else if (q < 0.68) {
        drawPx(ctx, x0 - 1, a.groundY, TEAR_K, 200 / 255);
        drawPx(ctx, x0 + 1, a.groundY, TEAR_K, 200 / 255);
      }
    }
    if (t >= 4.52 && t < 4.80) drawDustSpread(ctx, a.x, a.groundY, (t - 4.52) / 0.28);
    if (t >= 6.7 && t < 7.5 && Nest.img.fx_puff) {
      const q = (t - 6.7) / 0.8;
      const px = a.face > 0 ? a.x + 9 + q * 4 : a.x - 9 - q * 4 - Nest.img.fx_puff.width;
      Nest.light.draw(ctx, Nest.img.fx_puff, Math.round(px), Math.round(a.groundY - 8 - q * 3), 1, 0.85 * (1 - q));
    }
  }

  function drawCrySleep(ctx, a) {
    const t = a.t;
    const shut = CRY_SLEEP_SHUT.some(([s, e]) => t >= s && t < e);
    let k = t >= 4.2 && ((t - 4.2) % 2.0) > 1.0 ? 1 : 0;
    for (const h0 of CRY_SLEEP_SNIFF) {
      if ((t >= h0 && t < h0 + 0.12) || (t >= h0 + 0.24 && t < h0 + 0.34)) k = 1;
      else if (t >= h0 + 0.12 && t < h0 + 0.24) k = 0;
    }
    const name = shut
      ? (k ? 'fox_cry_lie_breath' : 'fox_cry_lie_1')
      : (k ? 'fox_cry_lie_sob' : 'fox_cry_lie_0');

    drawPuddle(ctx, a.puddleCx, a.groundY, a.puddleR);
    const info = drawFoxFrame(ctx, name, a.x, a.y, a.groundY, a.face, { shadowW: 18, shadowOx: 1 * a.face });
    const h = info ? info.h : 16;

    for (const t0 of [0.2, 2.2]) {
      const q = (t - t0) / 0.7;
      if (q >= 0 && q < 1) drawTearFall(ctx, a.x + 3 * a.face, a.groundY - h + 12, a.groundY, q);
    }
    for (let n = 0; n < 3; n++) {
      const q = (t - 5.0 - n * 2.1) / 1.9;
      if (q >= 0 && q < 1 && Nest.img.fx_z) {
        const al = q < 0.6 ? 1 : (1 - q) / 0.4;
        ctx.save();
        ctx.globalAlpha = al;
        ctx.drawImage(Nest.img.fx_z, Math.round(a.x + (6 + q * 4) * a.face + Math.sin(q * 5)), Math.round(a.groundY - 13 - q * 8));
        ctx.restore();
      }
    }
  }

  function drawAsleepLoop(ctx, a, wiped = false) {
    const t = a.t;
    const breath = (t % 2.0) > 1.0;
    const name = wiped
      ? (breath ? 'fox_nap_1' : 'fox_nap_0')
      : (breath ? 'fox_cry_lie_breath' : 'fox_cry_lie_1');
    drawFoxFrame(ctx, name, a.x, a.y, a.groundY, a.face, { shadowW: 18, shadowOx: 1 * a.face });
    const cycT = t % 2.6;
    if (cycT < 1.9 && Nest.img.fx_z) {
      const q = cycT / 1.9;
      const al = q < 0.6 ? 1 : (1 - q) / 0.4;
      ctx.save();
      ctx.globalAlpha = al;
      ctx.drawImage(Nest.img.fx_z, Math.round(a.x + (6 + q * 4) * a.face + Math.sin(q * 5)), Math.round(a.groundY - 13 - q * 8));
      ctx.restore();
    }
  }

  function drawCryHighLook(ctx, a) {
    const t = a.t;
    drawPuddle(ctx, a.puddleCx, a.groundY, a.puddleR);
    let pose = 'look';
    if (!a.wasSitting && t < 0.18) pose = 'wake_0';
    else if (t >= 1.15 && t < 1.28) pose = 'sit_1';
    else if (t >= 2.10) pose = 'sit_0';
    drawFoxFrame(ctx, `fox_${pose}`, a.x, a.y, a.groundY, a.face, { cheekTear: pose });
  }

  function drawCryAsleepPeek(ctx, a) {
    const t = a.t;
    const open = (t >= 0.35 && t < 1.15) || (t >= 1.28 && t < 1.85);
    const name = a.wiped
      ? (open ? 'fox_nap_open' : 'fox_nap_0')
      : (open ? 'fox_cry_lie_0' : 'fox_cry_lie_1');
    drawFoxFrame(ctx, name, a.x, a.y, a.groundY, a.face, { shadowW: 18, shadowOx: 1 * a.face });
  }

  function drawRefillWhileCrying(ctx, a) {
    const t = a.t;
    drawPuddle(ctx, a.puddleCx, a.groundY, a.puddleR);
    const p = a.pose;
    if (p === 'O' || p === 'L') {
      const name = p === 'L' ? 'fox_cry_lie_1' : (a.squish ? 'fox_cry_lie_sob' : 'fox_cry_lie_0');
      drawFoxFrame(ctx, name, a.x, a.y, a.groundY, a.face, { shadowW: 18, shadowOx: 1 * a.face });
    } else if (p === 'cry_sit' || p === 'cry_sit_b') {
      const name = p === 'cry_sit_b' ? 'fox_cry_sit_1' : 'fox_cry_sit_0';
      drawFoxFrame(ctx, name, a.x, a.y, a.groundY, a.face);
    } else {
      const hasTear = t < a.wipeAt && CHEEK_TEAR[p] ? p : null;
      drawFoxFrame(ctx, `fox_${p}`, a.x, a.y, a.groundY, a.face, { squish: a.squish, cheekTear: hasTear });
    }

    const falls = [
      [0.10, a.x0 + 3 * a.face0, a.y0 - 4],
      [1.00, a.x0 + 3 * a.face0, a.y0 - 4],
      [a.arr + 1.72, a.x + 3 * a.face, a.groundY - 9],
      [a.arr + 6.17, a.x + 3 * a.face, a.groundY - 9],
    ];
    for (const [t0, fx, fy] of falls) {
      const q = (t - t0) / 0.65;
      if (q >= 0 && q < 1) drawTearFall(ctx, fx, fy, a.groundY, q);
    }

    if (t >= a.hopStart && t < a.hopStart + 0.25 && a.hopDur > 0) {
      const q = (t - a.hopStart) / 0.25;
      const al = (220 / 255) * (1 - q);
      const backDir = a.x1 >= a.x0 ? -1 : 1;
      for (const k of [0, 1]) {
        drawPx(ctx, a.x0 + backDir * (7 + q * 4 + k * 2), a.y0 - 1 - k - q * 2, DUST_C, al);
      }
    }
  }

  function draw(ctx, a) {
    if (a.mode === 'hungry') drawHungry(ctx, a);
    else if (a.mode === 'cry') drawCry(ctx, a);
    else if (a.mode === 'cry_sleep') drawCrySleep(ctx, a);
    else if (a.mode === 'cry_asleep') drawAsleepLoop(ctx, a, !!a.wiped);
    else if (a.mode === 'cry_high_look') drawCryHighLook(ctx, a);
    else if (a.mode === 'cry_asleep_peek') drawCryAsleepPeek(ctx, a);
    else if (a.mode === 'refill_while_crying') drawRefillWhileCrying(ctx, a);
  }

  Nest._mealCry = {
    MODES,
    startHungry, startCry, startCrySleep, startCryHighLook, startRefillWhileCrying,
    update, draw, drawAsleepLoop,
  };
})();
