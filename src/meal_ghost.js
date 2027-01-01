// 小幽灵送饭和醒来找人
(() => {
  const { clamp, lerp, rnd, easeIO } = Nest;
  const { X_MIN, X_MAX, Y_BACK, Y_FRONT } = Nest.Fox.AREA;
  const {
    drawGhostImg, drawFoxFrame, evalSeq, evalPath,
    placeFoxOnFloor, pickFaceForSpace, cookieStillNear, syncFoxToAct,
  } = Nest._mealFx;

  const MODES = new Set(['ghost_cookie', 'nap_after_ghost', 'wake_find']);
  const ghostDayStore = Nest.store('hollow.ghostCookie');

  // 醒来找人时间线
  const WAKE_FIND_SEQ = [
    [0.00, 'L', 0, 0], [1.00, 'L', 0, 1], [2.00, 'L', 0, 0],
    [2.50, 'L', 0, 1], [2.62, 'L', 0, 0], [2.74, 'L', 0, 1], [2.84, 'L', 0, 0],
    [3.20, 'O', 0, 0], [3.75, 'L', 0, 0], [3.87, 'O', 0, 0], [4.05, 'L', 0, 0], [4.17, 'O', 0, 0],
    [5.00, 'wake_0', 0, 0], [5.25, 'sit_0', 0, 1], [5.37, 'sit_0', 0, 0],
    [5.90, 'ear_0', 0, 0], [6.05, 'sit_0', 0, 0],
    [6.50, 'sit_0', 1, 1], [6.60, 'sit_0', 1, 0], [7.40, 'sit_1', 1, 0], [7.52, 'sit_0', 1, 0],
    [8.50, 'ear_0', 1, 0], [8.65, 'sit_0', 1, 0],
    [8.85, 'sit_0', 0, 1], [8.95, 'sit_0', 0, 0], [9.40, 'look', 0, 0],
    [10.60, 'sit_1', 0, 0], [10.72, 'sit_0', 0, 0],
    [11.10, 'reach_0', 0, 0], [11.30, 'reach_1', 0, 0],
    [11.60, 'eat_0', 0, 0], [12.10, 'eat_1', 0, 0], [12.40, 'eat_2', 0, 0], [12.70, 'eat_1', 0, 0],
    [13.00, 'chew_0', 0, 0], [13.25, 'chew_1', 0, 0], [13.50, 'chew_0', 0, 0], [13.75, 'chew_1', 0, 0],
    [14.00, 'chew_0', 0, 0], [14.25, 'sit_0', 0, 0],
    [14.60, 'happy_0', 0, 0], [14.85, 'happy_1', 0, 0], [15.10, 'happy_0', 0, 0], [15.35, 'happy_1', 0, 0],
    [15.60, 'happy_0', 0, 0], [16.20, 'sit_0', 0, 0],
  ];
  const WAKE_CRUMBS = [[12.1, 8], [12.15, 10], [12.7, 9], [12.75, 11], [13.3, 8]];

  let retreat = null;

  function deliveredToday() {
    const saved = ghostDayStore.load();
    return !!(saved && saved.day === Nest.todayKey());
  }

  function markDeliveredToday() {
    ghostDayStore.save({ day: Nest.todayKey() });
  }

  function resetToday() {
    ghostDayStore.save({ day: '' });
  }

  function canDeliver() {
    if (deliveredToday()) return false;
    if (Nest.prop.cabinetOccupant()) return false;
    if (Nest.eggs.isPlaying() || Nest.eggs.isFading() || Nest.shove.isActive()) return false;
    if (Nest.updateLetter.ghostBusy()) return false;
    if (Nest.gifts.hasGhostOut()) return false;
    if (Nest.cabinetShow.isActive() || Nest.cabinetShow.ghostBusy()) return false;
    return !retreat;
  }

  // 小幽灵飞行路径
  function buildGhostKeys(fx, fy, face) {
    const dropGx = clamp(fx + 13.5 * face - 2.5, 8, 108);
    const dropGy = fy - 8;
    const midOutX = lerp(58, dropGx, 0.45);
    const midOutY = lerp(48, dropGy, 0.29);
    const push0 = clamp(fx + 16.5 * face - 2.5, 8, 108);
    const push1 = clamp(fx + 17.5 * face - 2.5, 8, 108);
    const push2 = clamp(fx + 16.5 * face - 2.5, 8, 108);
    const push3 = clamp(fx + 15.5 * face - 2.5, 8, 108);
    const push4 = clamp(fx + 14.5 * face - 2.5, 8, 108);
    const hoverX = clamp(fx + 11.5 * face - 2.5, 8, 108);
    const hoverY = fy - 11;
    const wipeX = clamp(fx + 6.5 * face - 2.5, 8, 108);
    const wipeY = fy - 7;
    const midBackX = lerp(hoverX, 57, 0.55);
    const midBackY = lerp(hoverY, 51, 0.72);
    return [
      [1.50, 65, 51], [1.70, 62, 51], [2.30, 62, 51], [2.60, 57, 51], [3.50, 57, 51],
      [3.90, 65, 51], [4.30, 65, 48], [4.70, 58, 48], [5.10, 58, 48],
      [5.80, midOutX, midOutY], [6.60, dropGx, dropGy], [6.90, dropGx, dropGy],
      [7.10, push0, fy - 10], [7.30, push1, fy - 6], [7.50, push1, fy - 6],
      [7.55, push2, fy - 6], [7.85, push2, fy - 6],
      [7.90, push3, fy - 6], [8.20, push3, fy - 6],
      [8.25, push4, fy - 6], [8.70, push4, fy - 6],
      [9.10, hoverX, hoverY], [9.50, wipeX, wipeY], [10.60, wipeX, wipeY],
      [11.00, hoverX, hoverY], [12.10, hoverX, hoverY],
      [12.90, midBackX, midBackY],
      [13.50, 57, 51], [13.60, 57, 51], [14.00, 62, 51], [14.50, 62, 51], [14.70, 65, 51],
    ];
  }

  function ghostPoseAt(t, face) {
    const foxFlip = face < 0;
    if (t < 3.00) return ['ghost_side', false];
    if (t < 3.40) return ['ghost', false];
    if (t < 3.90) return ['ghost_side', true];
    if (t < 4.70) return ['ghost_side', false];
    if (t < 5.70) return ['ghost', false];
    if (t < 11.20) return ['ghost_side', foxFlip];
    if (t < 12.10) return ['ghost_happy', false];
    if (t < 13.50) return ['ghost_side', false];
    if (t < 13.95) return ['ghost_side', true];
    if (t < 14.80) return ['ghost_side', false];
    return ['ghost', false];
  }

  function evalGhostPos(a, t) {
    let [gx, gy] = evalPath(t, a.ks);
    const inside = t < 5.10 || t >= 13.50;
    if (t >= 9.55 && t < 10.45) {
      gx -= (Math.floor((t - 9.55) / 0.15) % 2) * a.face;
    }
    if (!inside && !(t > 6.4 && t < 8.7) && !(t > 9.4 && t < 10.6)) {
      gy += 0.6 * Math.sin(t * 5);
    }
    return { gx, gy, inside };
  }

  function spawnRetreat(a) {
    if (!a || a.mode !== 'ghost_cookie') return;
    if (a.t <= 1.50 || a.t >= 14.70) return;
    const { gx, gy, inside } = evalGhostPos(a, a.t);
    const hasCookie = a.t >= 4.30 && !a.cookieDropped;
    if (inside) {
      retreat = {
        t: 0,
        insideAt: 0,
        hideAt: 0.45,
        dur: 0.78,
        hasCookie,
        ks: [[0, gx, gy], [0.45, 65, gy]],
      };
    } else {
      const dist = Math.hypot(57 - gx, 51 - gy);
      const flyT = clamp(dist / 36, 0.45, 1.15);
      retreat = {
        t: 0,
        insideAt: flyT,
        hideAt: flyT + 0.55,
        dur: flyT + 0.88,
        hasCookie,
        ks: [[0, gx, gy], [flyT, 57, 51], [flyT + 0.55, 65, 51]],
      };
    }
  }

  function startGhostCookie(ctl, forced = false) {
    const fox = Nest.fox;
    if (!fox) return false;
    if (!forced && !canDeliver()) return false;
    const prev = ctl.act();
    let fx, fy, face;
    if (prev && (prev.mode === 'cry_asleep' || prev.mode === 'cry_sleep')) {
      fx = prev.x;
      fy = prev.groundY;
      face = pickFaceForSpace(fx, fy, prev.face, 18);
    } else {
      if (prev) ctl.cancel(true);
      placeFoxOnFloor(fox);
      fx = clamp(fox.x, X_MIN, X_MAX);
      fy = clamp(fox.y, Y_BACK, Y_FRONT);
      face = pickFaceForSpace(fx, fy, fox.face || 1, 18);
    }
    if (forced) retreat = null;
    ctl.setAct({
      mode: 'ghost_cookie',
      t: 0,
      dur: 16.20,
      x: fx, y: fy, groundY: fy,
      face,
      ks: buildGhostKeys(fx, fy, face),
      cookieDropped: false,
      cookie: null,
      cookieX0: clamp(fx + 13 * face, Nest.room.BOUNDS.wallL + 2, Nest.room.BOUNDS.wallR - 3),
      cookieNudged: 0,
      wiped: false,
      forced,
    });
    return true;
  }

  function startWakeFind(ctl, cookie = null) {
    const fox = Nest.fox;
    if (!fox) return false;
    const prev = ctl.act();
    let fx, fy, baseFace;
    if (prev && (prev.mode === 'nap_after_ghost' || prev.mode === 'ghost_cookie')) {
      fx = prev.x;
      fy = prev.groundY;
      baseFace = prev.face;
    } else {
      if (prev) ctl.cancel(true);
      placeFoxOnFloor(fox);
      fx = clamp(fox.x, X_MIN, X_MAX);
      fy = clamp(fox.y, Y_BACK, Y_FRONT);
      baseFace = pickFaceForSpace(fx, fy, fox.face || 1, 14);
    }
    const targetCookie = cookie || (prev && prev.cookie) || null;
    const hasCookie = cookieStillNear(targetCookie, fx, fy, baseFace);
    ctl.setAct({
      mode: 'wake_find',
      t: 0,
      dur: hasCookie ? 17.00 : 5.90,
      x: fx, y: fy, groundY: fy,
      baseFace,
      face: baseFace,
      cookie: hasCookie ? targetCookie : null,
      hasCookie,
      ateCookie: false,
      pose: 'L',
      squish: 0,
    });
    return true;
  }

  function updateRetreat(dt) {
    if (!retreat) return;
    retreat.t += dt;
    if (retreat.t >= retreat.dur) retreat = null;
  }

  function update(act, dt, fox, ctl) {
    const t = act.t;

    if (act.mode === 'ghost_cookie') {
      if (fox.updateAlert) fox.updateAlert(dt);
      if (!act.cookieDropped && t >= 6.90) {
        act.cookieDropped = true;
        act.cookie = Nest.cookie.add(act.cookieX0, act.groundY - 1, 0, 0, true, 'cookie', { outlined: true });
        Nest.food.save();
        if (!act.forced) markDeliveredToday();
      }
      if (act.cookie && Nest.cookie.floor.includes(act.cookie) && act.cookie.rest && act.cookie.state === 'rest') {
        const nudge = t >= 8.25 ? 3 : t >= 7.90 ? 2 : t >= 7.55 ? 1 : 0;
        if (nudge > act.cookieNudged) {
          act.cookieNudged = nudge;
          act.cookie.x = clamp(act.cookieX0 - nudge * act.face, Nest.room.BOUNDS.wallL + 2, Nest.room.BOUNDS.wallR - 3);
          if (nudge === 3) Nest.food.save();
        }
      }
      if (!act.wiped && t >= 10.10) act.wiped = true;
      syncFoxToAct(fox, act);
      if (t >= act.dur) {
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
          wiped: true,
        });
      }
      return;
    }

    if (act.mode === 'nap_after_ghost') {
      if (fox.updateAlert) fox.updateAlert(dt);
      syncFoxToAct(fox, act);
      if (t >= act.dur) startWakeFind(ctl, act.cookie);
      return;
    }

    if (act.mode === 'wake_find') {
      const [, pose, fl, sq] = evalSeq(WAKE_FIND_SEQ, t);
      act.pose = pose;
      act.squish = sq;
      act.face = fl ? -act.baseFace : act.baseFace;

      if (act.hasCookie && !act.ateCookie && t >= 11.60) {
        if (cookieStillNear(act.cookie, act.x, act.groundY, act.baseFace)) {
          act.ateCookie = true;
          Nest.food.eatFloor(act.cookie);
          Nest.feed.eat(22);
          Nest._mealReact.recordMeal(ctl, false);
          act.cookie = null;
        } else {
          ctl.cancel(true);
          fox.emote('question');
          return;
        }
      }
      syncFoxToAct(fox, act);
      if (t >= act.dur) {
        ctl.scheduleCryDelay(180, 300);
        ctl.cancel(true);
      }
    }
  }

  function cabDoorFade(act) {
    let d = 0;
    if (act && act.mode === 'ghost_cookie') {
      const raw = easeIO((act.t - 1.1) / 0.3) * (1 - easeIO((act.t - 14.9) / 0.3));
      d = Math.max(d, Math.round(raw * 3) / 3);
    } else if (act && act.mode === 'wake_find' && act.hasCookie && !Nest.prop.cabinetOccupant()) {
      const raw = easeIO((act.t - 6.9) / 0.25) * (1 - easeIO((act.t - 8.6) / 0.20));
      d = Math.max(d, Math.round(raw * 3) / 3);
    }
    if (retreat) {
      const closeQ = retreat.t < retreat.hideAt ? 1 : (1 - easeIO((retreat.t - retreat.hideAt) / 0.30));
      d = Math.max(d, Math.round(closeQ * 3) / 3);
    }
    return d;
  }

  function drawGhostCookieFox(ctx, a) {
    const t = a.t;
    const k = t > 9.0 && t < 11.0 ? 0 : ((t % 2.0) > 1.0 ? 1 : 0);
    const name = a.wiped
      ? (k ? 'fox_nap_1' : 'fox_nap_0')
      : (k ? 'fox_cry_lie_breath' : 'fox_cry_lie_1');
    drawFoxFrame(ctx, name, a.x, a.y, a.groundY, a.face, { shadowW: 18, shadowOx: 1 * a.face });
    for (const t0 of [-0.6, 1.5, 12.6, 14.5]) {
      const q = (t - t0) / 1.9;
      if (q >= 0 && q < 1 && Nest.img.fx_z) {
        ctx.save();
        ctx.globalAlpha = q < 0.6 ? 1 : (1 - q) / 0.4;
        ctx.drawImage(Nest.img.fx_z, Math.round(a.x + (9 + q * 4) * a.face + Math.sin(q * 5)), Math.round(a.groundY - 13 - q * 6));
        ctx.restore();
      }
    }
  }

  function drawWakeFindFox(ctx, a) {
    const t = a.t;
    const p = a.pose;
    if (p === 'L' || p === 'O') {
      const name = p === 'O' ? 'fox_nap_open' : (a.squish ? 'fox_nap_1' : 'fox_nap_0');
      drawFoxFrame(ctx, name, a.x, a.y, a.groundY, a.face, { shadowW: 18, shadowOx: 1 * a.face });
    } else {
      drawFoxFrame(ctx, `fox_${p}`, a.x, a.y, a.groundY, a.face, { squish: a.squish });
    }
    if (a.hasCookie && t >= 9.5 && t < 10.6 && Nest.img.fx_question) {
      const q = (t - 9.5) / 1.1;
      const bob = Math.floor(t / 0.25) % 2 ? 1 : 0;
      ctx.save();
      ctx.globalAlpha = q < 0.8 ? 1 : (1 - q) / 0.2;
      ctx.drawImage(Nest.img.fx_question, Math.round(a.x + 8 * a.baseFace - (a.baseFace < 0 ? 3 : 0)), Math.round(a.groundY - 20 - bob));
      ctx.restore();
    }
    if (a.hasCookie) {
      for (let j = 0; j < WAKE_CRUMBS.length; j++) {
        const [t0, dx] = WAKE_CRUMBS[j];
        const q = (t - t0) / 0.45;
        const im = Nest.img[`fx_crumb_${j % 3}`];
        if (q >= 0 && q < 1 && im) {
          Nest.light.draw(ctx, im, Math.round(a.x + dx * a.baseFace + q * ((j % 3) - 1) * 2), Math.round(a.groundY - 7 + q * q * 7), 1, 1);
        }
      }
      if (t >= 14.9 && t < 16.4 && Nest.img.fx_heart) {
        const q = (t - 14.9) / 1.5;
        ctx.save();
        ctx.globalAlpha = q < 0.65 ? 1 : (1 - q) / 0.35;
        ctx.drawImage(Nest.img.fx_heart, Math.round(a.x + 8 * a.baseFace + Math.sin(q * 5)), Math.round(a.groundY - 17 - q * 6));
        ctx.restore();
      }
    }
  }

  function drawFox(ctx, a) {
    if (a.mode === 'ghost_cookie') drawGhostCookieFox(ctx, a);
    else if (a.mode === 'nap_after_ghost') Nest._mealCry.drawAsleepLoop(ctx, a, !!a.wiped);
    else if (a.mode === 'wake_find') drawWakeFindFox(ctx, a);
  }

  function drawables(act) {
    const out = [];
    if (act && act.mode === 'ghost_cookie' && act.t > 1.60 && act.t < 14.80) {
      const { gx, gy, inside } = evalGhostPos(act, act.t);
      const [gName, gFlip] = ghostPoseAt(act.t, act.face);
      const carry = act.t >= 4.30 && act.t < 6.90 && !act.cookieDropped;
      const sway = act.t > 5.2 && act.t < 6.4 ? [0, 1, 0, -1][Math.floor(act.t / 0.24) % 4] : 0;
      out.push({
        y: inside ? 58.2 : Math.max(63, gy + 13),
        behindCurtain: false,
        draw(ctx) {
          if (!inside && gy > act.groundY - 16) {
            Nest.light.drawShadow(ctx, Math.round(gx) + 1, act.groundY + 1, 3, 0.20);
          }
          ctx.save();
          if (inside) {
            ctx.beginPath();
            ctx.rect(54, 48, 11, 10);
            ctx.clip();
          }
          if (carry && Nest.img.cookie_one_o) {
            Nest.light.draw(ctx, Nest.img.cookie_one_o, Math.round(gx + sway), Math.round(Math.min(gy + 5, act.groundY - 3)), 0.90, 1);
          }
          drawGhostImg(ctx, gName, gx, gy, gFlip, 0.95);
          ctx.restore();
        },
      });
    }

    // 醒来找人时柜子里偷看
    if (act && act.mode === 'wake_find' && act.hasCookie && !Nest.prop.cabinetOccupant()) {
      const gx = 65 - 3 * easeIO((act.t - 7.2) / 0.25) * (1 - easeIO((act.t - 8.45) / 0.12));
      if (gx < 64.5) {
        out.push({
          y: 58.2,
          behindCurtain: false,
          draw(ctx) {
            ctx.save();
            ctx.beginPath();
            ctx.rect(54, 48, 11, 10);
            ctx.clip();
            drawGhostImg(ctx, 'ghost_side', gx, 51, false, 0.95);
            ctx.restore();
          },
        });
      }
    }

    // 被打断回柜子
    if (retreat && retreat.t < retreat.hideAt) {
      const r = retreat;
      const [gx, gy] = evalPath(r.t, r.ks);
      const inside = r.t >= r.insideAt;
      const flip = inside || gx < 57;
      out.push({
        y: inside ? 58.2 : Math.max(63, gy + 13),
        behindCurtain: false,
        draw(ctx) {
          ctx.save();
          if (inside) {
            ctx.beginPath();
            ctx.rect(54, 48, 11, 10);
            ctx.clip();
          }
          if (r.hasCookie && Nest.img.cookie_one_o) {
            Nest.light.draw(ctx, Nest.img.cookie_one_o, Math.round(gx), Math.round(gy + 5), 0.90, 1);
          }
          drawGhostImg(ctx, 'ghost_side', gx, gy, flip, 0.95);
          ctx.restore();
        },
      });
    }

    return out;
  }

  function ghostBusy(act) {
    return !!(retreat || (act && (act.mode === 'ghost_cookie' || (act.mode === 'wake_find' && act.hasCookie && act.t >= 6.8 && act.t <= 8.9))));
  }

  Nest._mealGhost = {
    MODES,
    canDeliver, startGhostCookie, startWakeFind, spawnRetreat, resetToday,
    updateRetreat, update, drawFox, drawables, cabDoorFade, ghostBusy,
    hasRetreat: () => !!retreat,
  };
})();
