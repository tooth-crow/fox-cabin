(() => {
  const { clamp, lerp, easeIO } = Nest;
  const PI = Math.PI;
  const GHOST_KEY = 'hollow.cabGhost';
  const ghostStore = Nest.store(GHOST_KEY);

  function todayStr(d = new Date()) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function ghostWokenToday() {
    const saved = ghostStore.load();
    return !!(saved && saved.day === todayStr());
  }

  function markWokenToday() {
    ghostStore.save({ day: todayStr() });
  }

  function clearWokenToday() {
    ghostStore.save({ day: '' });
  }

  let sleepBreathCv = null;
  function sleepBreath() {
    if (sleepBreathCv) return sleepBreathCv;
    const base = Nest.img.ghost_sleep;
    if (!base) return null;
    const cv = document.createElement('canvas');
    cv.width = 5;
    cv.height = 5;
    const g = cv.getContext('2d');
    g.imageSmoothingEnabled = false;
    g.drawImage(base, 0, 0, 5, 2, 0, 0, 5, 2);
    g.drawImage(base, 0, 3, 5, 3, 0, 2, 5, 3);
    sleepBreathCv = cv;
    return sleepBreathCv;
  }

  function foxCanReact(fox) {
    if (!fox || Nest.foxShowBusy('cabinetShow')) return false;
    if (fox.sleepBusy() || fox.eating || fox.writingBook || fox.usingCamera) return false;
    if (fox.onHighSpot() || fox.inHollow()) return false;
    return ['idle', 'hop'].includes(fox.state);
  }

  function canGhostAppear() {
    if (Nest.prop.cabinetOccupant()) return false;
    for (const obj of [Nest.book.item, Nest.camera.item]) {
      if (obj && obj.state === 'fall') {
        const c = Nest.room.BOUNDS.cabSlot;
        const cx = obj.x + obj.w / 2;
        if (cx >= c.x0 - 2 && cx <= c.x1 + 2 && obj.y <= c.y1 + 2) return false;
      }
    }
    if (Nest.eggs.isPlaying()) return false;
    if (Nest.updateLetter.ghostBusy()) return false;
    if (Nest.mealShow && Nest.mealShow.ghostBusy()) return false;
    if (Nest.gifts.hasGhostOut()) return false;
    if (ghostWokenToday()) return false;
    return true;
  }

  let act = null;
  let emptyCoolUntil = -999;

  function claimFox(fox) {
    if (!fox) return null;
    fox.interrupt();
    fox.play([{ img: 'sit_0', d: 999 }]);
    fox.lift = 0;
    fox.wig = 0;
    return fox;
  }

  function releaseFox(fox, wait = 0.6) {
    if (!fox) return;
    if (fox.state === 'act') {
      fox.lift = 0;
      fox.wig = 0;
      fox.idle(wait);
    }
  }

  function buildHopSeq(x0, y0, x1, y1, startT) {
    const dist = Math.hypot(x1 - x0, y1 - y0);
    const n = Math.max(2, Math.ceil(dist / 7));
    const stepD = 0.30;
    const face = Math.abs(x1 - x0) > 0.5 ? (x1 > x0 ? 1 : -1) : 1;
    const list = [];
    for (let i = 0; i < n; i++) {
      list.push({
        t0: startT + i * stepD,
        d: stepD,
        pose: i % 2 === 0 ? 'walk_1' : 'walk_2',
        sq: i % 2 === 1 ? 0.05 : 0,
        x0: lerp(x0, x1, i / n),
        y0: lerp(y0, y1, i / n),
        x1: lerp(x0, x1, (i + 1) / n),
        y1: lerp(y0, y1, (i + 1) / n),
        face,
        hop: 3,
      });
    }
    return { steps: list, endT: startT + n * stepD };
  }

  function makeEmptyPlan(origX, origY) {
    const lookFace = origX <= 60 ? 1 : -1;
    const steps = [
      { t0: 0.00, d: 0.20, pose: 'sit_0', sq: 0, x0: origX, y0: origY, x1: origX, y1: origY, face: lookFace, hop: 0 },
      { t0: 0.20, d: 0.25, pose: 'ear_0', sq: 0.05, x0: origX, y0: origY, x1: origX, y1: origY, face: lookFace, hop: 0 },
      { t0: 0.45, d: 0.55, pose: 'sit_0', sq: 0, x0: origX, y0: origY, x1: origX, y1: origY, face: lookFace, hop: 0 },
    ];
    const go = buildHopSeq(origX, origY, 52, 71, 1.00);
    steps.push(...go.steps);
    const arr = go.endT;
    steps.push(
      { t0: arr + 0.00, d: 0.30, pose: 'sit_0', sq: 0.14, x0: 52, y0: 71, x1: 52, y1: 71, face: 1, hop: 0 },
      { t0: arr + 0.30, d: 0.30, pose: 'reach_0', sq: 0, x0: 52, y0: 71, x1: 52, y1: 71, face: 1, hop: 0 },
      { t0: arr + 0.60, d: 0.70, pose: 'reach_1', sq: -0.06, x0: 52, y0: 71, x1: 52, y1: 71, face: 1, hop: 0 },
      { t0: arr + 1.30, d: 0.20, pose: 'reach_0', sq: 0, x0: 52, y0: 71, x1: 52, y1: 71, face: 1, hop: 0 },
      { t0: arr + 1.50, d: 0.40, pose: 'sit_0', sq: 0.10, x0: 52, y0: 71, x1: 52, y1: 71, face: 1, hop: 0 },
      { t0: arr + 1.90, d: 1.00, pose: 'look', sq: 0.05, x0: 52, y0: 71, x1: 52, y1: 71, face: -1, hop: 0 },
      { t0: arr + 2.90, d: 0.14, pose: 'sit_1', sq: 0, x0: 52, y0: 71, x1: 52, y1: 71, face: -1, hop: 0 },
      { t0: arr + 3.04, d: 0.36, pose: 'sit_0', sq: 0, x0: 52, y0: 71, x1: 52, y1: 71, face: -1, hop: 0 },
    );
    const back = buildHopSeq(52, 71, origX, origY, arr + 3.40);
    steps.push(...back.steps);
    steps.push(
      { t0: back.endT, d: 0.45, pose: 'sit_0', sq: 0.14, x0: origX, y0: origY, x1: origX, y1: origY, face: origX <= 60 ? 1 : -1, hop: 0 },
    );
    return {
      steps,
      arrT: arr,
      qStart: arr + 1.95,
      qEnd: arr + 2.80,
      dur: back.endT + 0.45,
    };
  }

  const ITEM_FOX_SEQ = [
    [0.00, 'sit_0', 0],
    [0.15, 'ear_0', 0.05],
    [0.35, 'sit_0', 0],
    [0.50, 'happy_0', 0.10],
    [1.60, 'sit_2', 0.04],
    [2.40, 'sit_0', 0],
  ];

  const GHOST_FOX_SEQ = [
    [0.00, 'sit_0', 0],
    [0.20, 'ear_0', 0.05],
    [0.45, 'sit_0', 0],
    [1.00, 'sit_2', 0.04],
    [2.40, 'sit_0', 0],
    [3.30, 'shock_0', 0],
    [3.64, 'shock_1', 0.20],
    [4.30, 'sit_2', 0.06],
    [5.80, 'sit_0', 0],
    [6.30, 'sit_1', 0],
    [6.44, 'sit_0', 0],
    [7.30, 'happy_0', 0.10],
    [8.60, 'sit_0', 0.03],
  ];

  function startItemShow(occ) {
    const fox = Nest.fox;
    const takeFox = foxCanReact(fox) ? claimFox(fox) : null;
    if (takeFox) takeFox.face = 60 >= takeFox.x ? 1 : -1;
    act = {
      mode: 'item',
      item: occ,
      t: 0,
      dur: takeFox ? 2.80 : 1.95,
      fox: takeFox,
      sp: { sq: 0, v: 0, cur: null },
    };
  }

  function startGhostShow() {
    const fox = Nest.fox;
    const takeFox = foxCanReact(fox) ? claimFox(fox) : null;
    if (takeFox) takeFox.face = 60 >= takeFox.x ? 1 : -1;
    act = {
      mode: 'ghost',
      t: 0,
      dur: 8.80,
      woken: false,
      closedEarly: false,
      fox: takeFox,
      sp: { sq: 0, v: 0, cur: null },
    };
  }

  function startEmptyShow() {
    const fox = Nest.fox;
    if (Nest.clock < emptyCoolUntil) return;
    if (!foxCanReact(fox)) return;
    const cool = Nest.force.cabEmptyCool != null ? Nest.force.cabEmptyCool : Nest.rnd(180, 300);
    emptyCoolUntil = Nest.clock + cool;
    const origX = fox.x;
    const origY = fox.y;
    const tl = makeEmptyPlan(origX, origY);
    const takeFox = claimFox(fox);
    act = {
      mode: 'empty',
      t: 0,
      dur: tl.dur,
      tl,
      fox: takeFox,
      sp: { sq: 0, v: 0, cur: null },
    };
  }

  function finish() {
    if (!act) return;
    const fox = act.fox;
    act = null;
    releaseFox(fox, 0.5);
  }

  function cancel(release = true) {
    if (!act) return;
    const fox = act.fox;
    act = null;
    if (release) releaseFox(fox, 0.4);
  }

  function onFoxPickedUp() {
    if (!act || !act.fox) return;
    if (act.mode === 'empty') {
      act = null;
      return;
    }
    act.fox = null;
  }

  function onFoxInterrupted() {
    if (!act || !act.fox) return;
    if (act.mode === 'empty') {
      act = null;
      return;
    }
    act.fox = null;
  }

  // 开关柜门
  function onToggle(open) {
    if (!open) {
      if (!act) return;
      if (act.mode === 'ghost') {
        if (!act.woken && act.t < 1.70) {
          act.closedEarly = true;
          releaseFox(act.fox, 0.4);
          act.fox = null;
        } else if (act.t < 3.30) {
          act.woken = true;
          markWokenToday();
          act.t = 3.30;
        }
        return;
      }
      if (act.mode === 'empty' && act.t < act.tl.arrT) {
        cancel(true);
      }
      return;
    }

    if (act && act.mode === 'ghost') {
      if (act.closedEarly) act.closedEarly = false;
      return;
    }
    if (act) cancel(true);

    const occ = Nest.prop.cabinetOccupant();
    if (occ) {
      startItemShow(occ);
      return;
    }

    if (canGhostAppear() && Nest.roll(0.20, 'cabGhost')) {
      startGhostShow();
      return;
    }

    startEmptyShow();
  }

  function stepSimpleFox(seq, t, sp, fox, dt, shockJump = false) {
    if (!fox) return;
    let hit = seq[0];
    for (let i = 0; i < seq.length; i++) {
      if (seq[i][0] <= t + 1e-6) hit = seq[i];
      else break;
    }
    const key = `${hit[1]}@${hit[0]}`;
    if (key !== sp.cur) {
      sp.cur = key;
      if (hit[2]) {
        sp.sq = hit[2];
        sp.v = 0;
      }
    }
    Nest.stepSpring(sp, dt, 16);
    fox.pose = hit[1];
    fox.sq = sp.sq;
    fox.sqv = 0;
    fox.lift = (shockJump && hit[1] === 'shock_0')
      ? Math.round(4 * Math.sin(PI * clamp((t - hit[0]) / 0.34, 0, 1)))
      : 0;
  }

  function update(dt) {
    if (!act) return;
    act.t += dt;

    if (act.mode === 'item') {
      stepSimpleFox(ITEM_FOX_SEQ, act.t, act.sp, act.fox, dt, false);
      if (act.t >= act.dur) finish();
      return;
    }

    if (act.mode === 'ghost') {
      if (act.closedEarly) {
        if (Nest.room.cabFade <= 0.01) {
          finish();
        }
        return;
      }
      if (act.t < 3.30 && Nest.prop.cabinetOccupant()) {
        act.woken = true;
        markWokenToday();
        act.t = 3.30;
      }
      if (!act.woken && act.t >= 1.70) {
        act.woken = true;
        markWokenToday();
      }
      stepSimpleFox(GHOST_FOX_SEQ, act.t, act.sp, act.fox, dt, true);
      if (act.t >= act.dur) finish();
      return;
    }

    if (act.mode === 'empty') {
      const fox = act.fox;
      if (!fox) { act = null; return; }
      const steps = act.tl.steps;
      let hit = steps[0];
      for (let i = 0; i < steps.length; i++) {
        if (steps[i].t0 <= act.t + 1e-6) hit = steps[i];
        else break;
      }
      const key = `${hit.pose}@${hit.t0}`;
      if (key !== act.sp.cur) {
        act.sp.cur = key;
        if (hit.sq) {
          act.sp.sq = hit.sq;
          act.sp.v = 0;
        }
      }
      Nest.stepSpring(act.sp, dt, 16);
      const u = hit.d > 0 ? clamp((act.t - hit.t0) / hit.d, 0, 1) : 1;
      fox.x = lerp(hit.x0, hit.x1, u);
      fox.y = fox.floor = lerp(hit.y0, hit.y1, u);
      fox.face = hit.face;
      fox.pose = hit.pose;
      fox.lift = hit.hop ? Math.round(hit.hop * Math.sin(PI * u)) : 0;
      fox.sq = act.sp.sq;
      fox.sqv = 0;
      if (act.t >= act.dur) finish();
    }
  }

  function itemDy(it) {
    if (!act || act.mode !== 'item' || act.item !== it) return 0;
    if (!Nest.prop.inCabinet(it)) return 0;
    const t = act.t;
    if (t > 0.55 && t < 0.89) {
      return -Math.round(2 * Math.sin((PI * (t - 0.55)) / 0.34));
    }
    return 0;
  }

  function drawables() {
    if (!act) return [];
    const out = [];
    const t = act.t;

    if (act.mode === 'item') {
      const stars = [[0.60, 55, 'fx_star_gold'], [0.82, 63, 'fx_star_pale'], [1.06, 59, 'fx_star_gold']];
      out.push({
        y: 86.5,
        behindCurtain: false,
        draw(ctx) {
          for (const [a, sx, name] of stars) {
            const q = (t - a) / 0.85;
            if (q <= 0 || q >= 1) continue;
            const im = Nest.img[name];
            if (!im) continue;
            ctx.save();
            ctx.globalAlpha = q < 0.7 ? 1 : 0.5;
            ctx.drawImage(im, sx, 49 - Math.round(6 * q));
            ctx.restore();
          }
        },
      });
      return out;
    }

    if (act.mode === 'empty') {
      if (t > act.tl.qStart && t < act.tl.qEnd) {
        const rise = Math.round(Math.min(1, (t - act.tl.qStart) / 0.30) * 2);
        out.push({
          y: 86.5,
          behindCurtain: false,
          draw(ctx) { ctx.drawImage(Nest.img.fx_question, 49, 51 - rise); },
        });
      }
      return out;
    }

    // 小幽灵
    if (act.mode === 'ghost') {
      if (t < 3.30) {
        const fade = Nest.room.cabFade;
        if (fade > 0.01) {
          out.push({
            y: 58.2,
            behindCurtain: false,
            draw(ctx) {
              const tPy = t + 0.60;
              const sh = (t > 2.65 && t < 3.25) ? [0, 0, 1, 1, 0, 0, -1, -1][Math.floor(tPy / 0.05) % 8] : 0;
              const jy = (t > 2.35 && t < 2.65) ? Math.round(3 * Math.sin((PI * (t - 2.35)) / 0.30)) : 0;
              let g = t < 1.70 ? Nest.img.ghost_sleep : Nest.img.ghost;
              if (t < 1.70 && Math.floor(tPy / 0.70) % 2 === 1) {
                g = sleepBreath() || g;
              }
              if (!g) return;
              ctx.save();
              ctx.beginPath();
              ctx.rect(54, 48, 11, 10);
              ctx.clip();
              Nest.light.draw(ctx, g, 57 + sh, 58 - g.height - jy, 0.80, 0.95 * fade);
              ctx.restore();
            },
          });
        }
        if (t > 0.40 && t < 1.70 && fade > 0.01) {
          const q = ((t - 0.40) % 1.1) / 1.1;
          out.push({
            y: 86.5,
            behindCurtain: false,
            draw(ctx) {
              ctx.save();
              ctx.globalAlpha = (q < 0.7 ? 1 : 0.5) * fade;
              ctx.drawImage(Nest.img.fx_z, 62 + Math.round(2 * q), 49 - Math.round(5 * q));
              ctx.restore();
            },
          });
        }
        if (t > 2.35 && t < 3.10) {
          out.push({
            y: 86.5,
            behindCurtain: false,
            draw(ctx) { ctx.drawImage(Nest.img.fx_exclaim_red_s, 55, 49); },
          });
        }
      }

      let lo = 0;
      if (t > 4.00 && t < 5.60) {
        lo = t < 5.30 ? Math.min(1, (t - 4.00) / 0.30) : Math.max(0, 1 - (t - 5.30) / 0.30);
      } else if (t > 6.60 && t < 8.70) {
        lo = t < 8.45 ? 0.45 * Math.min(1, (t - 6.60) / 0.30) : Math.max(0, 0.45 * (1 - (t - 8.45) / 0.25));
      }
      if (lo > 0) {
        out.push({
          y: 62,
          behindCurtain: false,
          draw: (ctx) => Nest.gifts.drawLid(ctx, 0, lo),
        });
      }

      if (t >= 3.30 && t < 4.70) {
        const u = easeIO((t - 3.30) / 1.40);
        const gx = Math.round(lerp(57, 86, u));
        const gy = Math.round(lerp(52, 45, u) - 9 * Math.sin(PI * u)) + (Math.floor((t + 0.60) / 0.15) % 2);
        out.push({
          y: Math.max(63, gy + 13),
          behindCurtain: false,
          draw(ctx) {
            if (Nest.img.ghost) Nest.light.draw(ctx, Nest.img.ghost, gx, gy, 0.80, 0.95);
          },
        });
      } else if (t >= 4.70 && t < 5.20) {
        const gy = Math.round(45 + (t - 4.70) * 30);
        out.push({
          y: 62.2,
          behindCurtain: false,
          draw(ctx) {
            if (!Nest.img.ghost) return;
            ctx.save();
            ctx.beginPath();
            ctx.rect(0, 0, 120, 57);
            ctx.clip();
            Nest.light.draw(ctx, Nest.img.ghost, 86, gy, 0.80, 0.95);
            ctx.restore();
          },
        });
      } else if (t > 6.85 && t < 8.50) {
        const gy = t < 8.25
          ? 54 - Math.min(3, Math.round((t - 6.85) / 0.15))
          : 51 + Math.round((t - 8.25) / 0.08);
        out.push({
          y: 62.2,
          behindCurtain: false,
          draw(ctx) {
            const im = Nest.img.ghost_side || Nest.img.ghost;
            if (!im) return;
            ctx.save();
            ctx.beginPath();
            ctx.rect(0, 0, 120, 57);
            ctx.clip();
            Nest.light.draw(ctx, im, 86, gy, 0.80, 0.95);
            ctx.restore();
          },
        });
      }
      return out;
    }

    return out;
  }

  Nest.cabinetShow = {
    onToggle,
    onFoxPickedUp,
    onFoxInterrupted,
    cancel,
    update,
    itemDy,
    drawables,
    isActive: () => !!act,
    mode: () => (act ? act.mode : null),
    ownsFox: (fox) => !!(act && act.fox && (!fox || act.fox === fox)),
    ghostBusy: () => !!(act && act.mode === 'ghost'),
    ghostWokenToday,
    clearWokenToday,
    resetEmptyCool: () => { emptyCoolUntil = -999; },
  };
})();
