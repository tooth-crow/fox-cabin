// 补吃的反应和吃撑了
(() => {
  const { clamp, lerp, rnd } = Nest;
  const PI = Math.PI;
  const { X_MIN, X_MAX, Y_BACK, Y_FRONT } = Nest.Fox.AREA;
  const {
    HOP_STEP, BURP_C,
    drawPx, drawDustSpread, drawFoxFrame, evalSeq,
    canFoxReact, placeFoxOnFloor, pickPlateStand, syncFoxToAct,
  } = Nest._mealFx;

  const MODES = new Set(['refill_react', 'too_full']);
  const REACT_COOL = 5.5;
  const TOO_FULL_WIN = 300;
  const TOO_FULL_COUNT = 3;
  const TOO_FULL_FLOP = 7.45;

  // 吃撑了倒下前时间线
  const TOO_FULL_SEQ = [
    [0.00, 'chew_0', 0, 0, 0], [0.25, 'chew_1', 0, 0, 0], [0.50, 'chew_0', 0, 0, 0], [0.75, 'chew_1', 0, 0, 0],
    [1.00, 'sit_1', 0, 1, 0], [1.15, 'sit_0', 0, 0, 0], [1.25, 'sit_0', 0, 1, 0], [1.35, 'sit_0', 0, 0, 0],
    [1.80, 'sit_1', 0, 0, 0], [1.92, 'sit_0', 0, 0, 0],
    [2.20, 'sit_0', 0, 1, 0], [2.32, 'sit_1', 0, 2, 0],
    [2.60, 'sit_1', 0, -2, 0], [2.68, 'sit_1', 0, -1, 0], [2.76, 'sit_1', 0, 1, 0], [2.86, 'sit_0', 0, 0, 0],
    [3.00, 'ear_0', 0, 0, 0], [3.12, 'sit_0', 0, 0, 0],
    [3.35, 'sit_0', 1, 0, -1], [3.80, 'sit_0', 0, 0, 0], [4.05, 'sit_1', 0, 0, 0], [4.17, 'sit_0', 0, 0, 0],
    [4.40, 'sit_0', 1, 1, -1], [4.50, 'sit_0', 1, -1, -2], [4.62, 'sit_0', 1, 1, -3], [4.74, 'sit_0', 1, 0, -3],
    [4.95, 'sit_1', 1, 0, -3], [5.45, 'sit_0', 1, 0, -3],
    [5.70, 'sit_0', 1, -1, -4], [5.82, 'sit_0', 1, 1, -5], [5.94, 'sit_1', 1, 0, -5], [6.70, 'sit_0', 1, 0, -5],
    [7.00, 'sit_1', 1, 0, -6], [7.14, 'sit_1', 1, 0, -5], [7.28, 'sit_1', 1, 0, -6],
  ];
  const FULL_POKE_K = [2, 0, 2, 0, 1, 0, 1, 0, 0, 0];

  let lastReactAt = -999;
  let mealTimes = [];

  function buildFloorReact(plate, fox) {
    const x0 = fox.x, y0 = fox.y;
    const face0 = fox.face || 1;
    const stand = pickPlateStand(plate, fox, 8);
    const toPlateFace = plate.x + plate.w / 2 >= x0 ? 1 : -1;
    const dist = Math.hypot(stand.x - x0, stand.y - y0);
    const hops = dist < 2 ? 0 : clamp(Math.round(dist / 5.5), 1, 8);
    const hopDur = hops * HOP_STEP;
    const hopStart = 2.00;
    const arr = hopStart + hopDur;

    const seq = [
      [0.00, 'sit_0', face0, 0],
      [0.48, 'ear_0', face0, 0],
      [0.62, 'sit_0', face0, 0],
      [0.74, 'ear_0', face0, 0],
      [0.88, 'sit_0', face0, 0],
      [1.10, 'sit_0', toPlateFace, 1],
      [1.20, 'sit_0', toPlateFace, 0],
      [1.65, 'ear_0', toPlateFace, 0],
      [1.78, 'sit_0', toPlateFace, 0],
      [1.90, 'sit_0', stand.face, 1],
    ];
    for (let i = 0; i < hops; i++) {
      seq.push([hopStart + i * HOP_STEP, i % 2 === 0 ? 'walk_1' : 'walk_2', stand.face, 0]);
    }
    seq.push(
      [arr + 0.00, 'sit_0', stand.face, 1],
      [arr + 0.10, 'sit_0', stand.face, 0],
      [arr + 0.46, 'reach_0', stand.face, 0],
      [arr + 0.61, 'reach_1', stand.face, 0],
      [arr + 0.86, 'reach_0', stand.face, 0],
      [arr + 0.98, 'reach_1', stand.face, 0],
      [arr + 1.26, 'ear_0', stand.face, 1],
      [arr + 1.36, 'sit_0', stand.face, 0],
      [arr + 1.51, 'ear_0', stand.face, 0],
      [arr + 1.64, 'sit_0', stand.face, 0],
      [arr + 2.16, 'sit_1', stand.face, 0],
      [arr + 2.28, 'sit_0', stand.face, 0],
      [arr + 2.56, 'happy_0', stand.face, 0],
      [arr + 2.81, 'happy_1', stand.face, 0],
      [arr + 3.06, 'happy_0', stand.face, 0],
      [arr + 3.31, 'happy_1', stand.face, 0],
      [arr + 3.56, 'happy_0', stand.face, 0],
      [arr + 3.86, 'sit_0', stand.face, 1],
      [arr + 3.96, 'sit_0', stand.face, 0],
      [arr + 4.66, 'sit_1', stand.face, 0],
      [arr + 4.78, 'sit_0', stand.face, 0],
    );
    return {
      mode: 'refill_react',
      elevated: false,
      plate,
      t: 0,
      dur: arr + 5.08,
      x0, y0,
      x1: stand.x, y1: stand.y,
      hopStart, hopDur, arr,
      jiggleAt: arr + 1.11,
      jiggled: false,
      seq,
      pose: 'sit_0',
      squish: 0,
      face: face0,
      x: x0, y: y0, groundY: y0,
    };
  }

  function buildHighReact(plate, fox) {
    const face0 = fox.face || 1;
    const toFace = plate.x + plate.w / 2 >= fox.x ? 1 : -1;
    const seq = [
      [0.00, 'sit_0', face0, 0],
      [0.48, 'ear_0', face0, 0],
      [0.62, 'sit_0', face0, 0],
      [0.74, 'ear_0', face0, 0],
      [0.88, 'sit_0', face0, 0],
      [1.10, 'sit_0', toFace, 1],
      [1.20, 'look', toFace, 0],
      [2.15, 'sit_1', toFace, 0],
      [2.27, 'look', toFace, 0],
      [2.75, 'sit_0', toFace, 0],
    ];
    return {
      mode: 'refill_react',
      elevated: true,
      plate,
      t: 0,
      dur: 3.10,
      seq,
      pose: 'sit_0',
      squish: 0,
      face: face0,
      x: fox.x, y: fox.y, groundY: fox.y,
    };
  }

  function startRefillReact(ctl, plate, forced = false) {
    const fox = Nest.fox;
    if (!plate || plate.hidden || !fox) return false;
    if (!forced) {
      if (ctl.act() || Nest.clock - lastReactAt < REACT_COOL || !canFoxReact(fox)) return false;
      fox.interrupt();
    } else {
      if (ctl.act()) ctl.cancel(true);
      placeFoxOnFloor(fox, 46, 90);
    }
    lastReactAt = Nest.clock;
    ctl.setAct(Nest.food.onFloor(plate) ? buildFloorReact(plate, fox) : buildHighReact(plate, fox));
    return true;
  }

  function startTooFull(ctl, forced = false, startT = 0) {
    const fox = Nest.fox;
    if (!fox) return false;
    if (forced) {
      if (ctl.act()) ctl.cancel(true);
      placeFoxOnFloor(fox);
    } else {
      if (ctl.act()) return false;
      fox.interrupt();
    }
    const x0 = clamp(fox.x, X_MIN + 2, X_MAX - 2);
    const y0 = clamp(fox.y, Y_BACK, Y_FRONT);
    const minLeft = y0 < 81 ? Nest.room.BOUNDS.stumpX + 8 : X_MIN + 8;
    let baseFace = fox.face || 1;
    if (baseFace > 0 && x0 - 8 < minLeft) baseFace = -1;
    else if (baseFace < 0 && x0 + 8 > X_MAX - 2) baseFace = 1;
    const lieDur = Nest.force.tooFullDur != null ? Nest.force.tooFullDur : rnd(80, 100);
    mealTimes = [];
    ctl.setAct({
      mode: 'too_full',
      t: startT,
      lieDur,
      riseAt: TOO_FULL_FLOP + lieDur,
      dur: TOO_FULL_FLOP + lieDur + 1.05,
      x0, y0,
      lieX: clamp(x0 - 6 * baseFace, minLeft - 6, X_MAX - 4),
      x: x0, y: y0, groundY: y0,
      baseFace,
      face: baseFace,
      pose: 'chew_0',
      squish: 0,
      pokeT: -1,
      puffs: [
        [5.0, -8 * baseFace, -8, -baseFace],
        [6.1, -10 * baseFace, -8, -baseFace],
        [8.6, -11 * baseFace, -5, -baseFace],
      ],
    });
    return true;
  }

  function recordMeal(ctl, allowTrigger = true) {
    const now = Nest.clock;
    mealTimes = mealTimes.filter((t) => now - t <= TOO_FULL_WIN);
    mealTimes.push(now);
    if (allowTrigger && mealTimes.length >= TOO_FULL_COUNT && Nest.feed.isFull()) {
      return startTooFull(ctl, false, 1.0);
    }
    return false;
  }

  function onFoxPoke(act) {
    if (!act || act.mode !== 'too_full') return false;
    if (act.t >= TOO_FULL_FLOP && act.t < act.riseAt && (act.pokeT < 0 || act.pokeT >= 1.9)) {
      act.pokeT = 0;
      const tNow = act.t;
      act.puffs.push([tNow + 1.2, -11 * act.baseFace, -5, -act.baseFace]);
      act.puffs.push([tNow + 2.1, -11 * act.baseFace, -5, -act.baseFace]);
    }
    return true;
  }

  function update(act, dt, fox, ctl) {
    const t = act.t;

    if (act.mode === 'refill_react') {
      if (!act.elevated && t < act.arr + 1.26 && (!act.plate || act.plate.hidden || !Nest.food.onFloor(act.plate))) {
        ctl.cancel(true);
        return;
      }
      const [, pose, face, sq] = evalSeq(act.seq, t);
      act.pose = pose;
      act.face = face;
      act.squish = sq;
      if (!act.elevated) {
        const q = act.hopDur > 0 ? clamp((t - act.hopStart) / act.hopDur, 0, 1) : (t >= act.hopStart ? 1 : 0);
        let dx = 0;
        const r = t - act.arr;
        if ((r >= 0.61 && r < 0.86) || (r >= 0.98 && r < 1.26)) dx = 2 * face;
        else if (r >= 0.46 && r < 1.26) dx = 1 * face;
        const up = q > 0 && q < 1 ? Math.round(3 * Math.sin(PI * (((t - act.hopStart) % HOP_STEP) / HOP_STEP))) : 0;
        act.groundY = lerp(act.y0, act.y1, q);
        act.x = lerp(act.x0, act.x1, q) + dx;
        act.y = act.groundY - up;
        if (!act.jiggled && t >= act.jiggleAt) {
          act.jiggled = true;
          if (act.plate && act.plate.kind === 'pudding') Nest.food.jigglePudding(0.85, act.plate);
        }
      }
      syncFoxToAct(fox, act);
      if (t >= act.dur) ctl.cancel(true);
      return;
    }

    if (act.mode === 'too_full') {
      if (fox.updateAlert) fox.updateAlert(dt);
      if (t < TOO_FULL_FLOP) {
        const [, pose, fl, k, dx] = evalSeq(TOO_FULL_SEQ, t);
        act.pose = pose;
        act.face = fl ? -act.baseFace : act.baseFace;
        act.squish = k > 0 ? k : 0;
        const up = k < 0 ? -k : 0;
        act.x = clamp(act.x0 + dx * act.baseFace, X_MIN, X_MAX);
        act.y = act.groundY - up;
      } else if (t < act.riseAt) {
        act.face = -act.baseFace;
        act.x = act.lieX;
        act.y = act.groundY;
        if (act.pokeT >= 0) {
          act.pokeT += dt;
          if (act.pokeT >= 2.15) act.pokeT = -1;
        }
      } else {
        const rt = t - act.riseAt;
        act.face = -act.baseFace;
        act.x = act.lieX;
        act.y = act.groundY;
        act.pose = rt < 0.25 ? 'full_open' : rt < 0.55 ? 'wake_0' : 'sit_0';
        act.squish = rt >= 0.55 && rt < 0.72 ? 1 : 0;
      }
      syncFoxToAct(fox, act);
      if (t >= act.dur) ctl.cancel(true);
    }
  }

  function drawTooFull(ctx, a) {
    const t = a.t;
    if (t < TOO_FULL_FLOP) {
      drawFoxFrame(ctx, `fox_${a.pose}`, a.x, a.y, a.groundY, a.face, { squish: a.squish, shadowW: 13 });
    } else if (t < a.riseAt) {
      const q = t - TOO_FULL_FLOP;
      let eye = 's', dy = 0, k = 0;
      if (q < 0.10) k = 2;
      else if (q < 0.20) { k = 0; dy = 1; }
      else if (q < 0.32) k = 1;
      else k = (t % 2.2) > 1.1 ? 1 : 0;

      if (a.pokeT >= 0 && a.pokeT < 1.0) {
        k = FULL_POKE_K[Math.min(9, Math.floor(a.pokeT / 0.1))];
        eye = a.pokeT > 0.15 ? 'a' : 's';
      } else if (a.pokeT >= 1.0 && a.pokeT < 1.9) {
        k = 0;
        eye = 'h';
      }

      const rawName = eye === 'h' ? 'fox_full_happy' : eye === 'a' ? 'fox_full_open' : (k >= 1 ? 'fox_full_1' : 'fox_full_0');
      const cutN = eye === 's' && k === 2 ? 1 : (eye === 'a' && k > 0 ? k : 0);
      const sliceRows = cutN === 1 ? [1] : cutN === 2 ? [1, 2] : null;
      drawFoxFrame(ctx, rawName, a.x, a.groundY - dy, a.groundY, a.face, {
        sliceRows,
        shadowW: 16,
        sampleY: a.groundY - 5,
      });
      if (q < 0.28) drawDustSpread(ctx, a.x, a.groundY, q / 0.28);
    } else if (a.pose === 'full_open') {
      drawFoxFrame(ctx, 'fox_full_open', a.x, a.y, a.groundY, a.face, { shadowW: 16 });
    } else {
      drawFoxFrame(ctx, `fox_${a.pose}`, a.x, a.y, a.groundY, a.face, { squish: a.squish });
    }

    // 打嗝气泡
    const bq = (t - 2.60) / 0.95;
    if (bq >= 0 && bq < 1) {
      const bx = a.x0 + (7.5 + 2.5 * (1 - (1 - bq) * (1 - bq))) * a.baseFace;
      const by = a.groundY - 8 - 5 * bq;
      if (bq < 0.74) {
        const bi = bq < 0.10 ? 0 : bq < 0.28 ? 1 : bq < 0.45 ? 2 : 3;
        const bim = Nest.img[`fx_burp_${bi}`];
        if (bim) Nest.light.draw(ctx, bim, Math.round(bx - bim.width / 2), Math.round(by - bim.height / 2), 0.9, 1);
      } else {
        const z = (bq - 0.74) / 0.26;
        const al = (230 / 255) * (1 - z);
        for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
          drawPx(ctx, bx + dx * (1.5 + z * 1.5), by + dy * (1.5 + z), BURP_C, al);
        }
      }
    }

    // 喘气小云
    if (Nest.img.fx_puff) {
      for (const [t0, dx, dy, dir] of a.puffs) {
        const pq = (t - t0) / 0.75;
        if (pq >= 0 && pq < 1) {
          const px = a.x0 + dx + dir * pq * 4 - (dir < 0 ? Nest.img.fx_puff.width : 0);
          Nest.light.draw(ctx, Nest.img.fx_puff, Math.round(px), Math.round(a.groundY + dy - pq * 3), 1, 0.9 * (1 - pq));
        }
      }
    }
  }

  function draw(ctx, a) {
    if (a.mode === 'refill_react') {
      drawFoxFrame(ctx, `fox_${a.pose}`, a.x, a.y, a.groundY, a.face, { squish: a.squish });
    } else if (a.mode === 'too_full') {
      drawTooFull(ctx, a);
    }
  }

  Nest._mealReact = {
    MODES,
    startRefillReact, startTooFull, recordMeal, onFoxPoke,
    resetReactCool: () => { lastReactAt = -999; },
    update, draw,
  };
})();
