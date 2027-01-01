// 吃饭动画调度和测试入口
(() => {
  const { clamp, rnd } = Nest;
  const { X_MIN, X_MAX, Y_BACK, Y_FRONT } = Nest.Fox.AREA;
  const { canFoxReact, pickFaceForSpace } = Nest._mealFx;
  const Cry = Nest._mealCry;
  const Ghost = Nest._mealGhost;
  const React = Nest._mealReact;

  const FEED_DIST = 9;
  const CRY_MODES = new Set(['cry', 'cry_sleep', 'cry_asleep', 'cry_high_look', 'cry_asleep_peek', 'ghost_cookie', 'nap_after_ghost']);

  let act = null;
  let nextHungryAt = null;
  let cryReadyAt = null;
  let hoverT = 0;

  function scheduleHungry() {
    const cool = Nest.force.hungryCool != null ? Nest.force.hungryCool : rnd(240, 360);
    nextHungryAt = Nest.clock + cool;
  }

  function scheduleCryDelay(minS, maxS) {
    const d = Nest.force.cryDelay != null ? Nest.force.cryDelay : rnd(minS, maxS);
    cryReadyAt = Nest.clock + d;
  }

  function cancel(releaseFox = true) {
    if (!act) return;
    if (act.mode === 'ghost_cookie') Ghost.spawnRetreat(act);
    const a = act;
    act = null;
    hoverT = 0;
    if (releaseFox && Nest.fox && Nest.fox.state !== 'held') {
      const f = Nest.fox;
      f.x = clamp(a.x, X_MIN, X_MAX);
      f.y = f.floor = clamp(a.groundY || a.y, Y_BACK, Y_FRONT);
      f.face = a.face || f.face;
      f.lift = 0;
      f.idle(0.45);
    }
  }

  const ctl = {
    act: () => act,
    setAct: (next) => { act = next; },
    cancel,
    scheduleHungry,
    scheduleCryDelay,
  };

  function releaseToFox(resetIdle = false) {
    if (!act) return false;
    if (act.mode === 'ghost_cookie') Ghost.spawnRetreat(act);
    const wasCry = CRY_MODES.has(act.mode);
    const a = act;
    act = null;
    hoverT = 0;
    const f = Nest.fox;
    if (f && (resetIdle || f.state !== 'held')) {
      f.x = clamp(a.x, X_MIN, X_MAX);
      f.y = f.floor = clamp(a.groundY || a.y, Y_BACK, Y_FRONT);
      f.face = a.face || f.face;
      f.lift = 0;
    }
    if (wasCry) scheduleCryDelay(180, 300);
    return wasCry;
  }

  function onPlateRefilled(plate, opts = null) {
    if (opts && opts.auto) return;
    if (act && act.mode === 'too_full') return;
    if (act && CRY_MODES.has(act.mode)) {
      if (Nest.food.onFloor(plate)) Cry.startRefillWhileCrying(ctl, plate);
      else Cry.startCryHighLook(ctl, plate);
      return;
    }
    if (act && act.mode === 'hungry') {
      cancel(true);
      React.resetReactCool();
    }
    React.startRefillReact(ctl, plate, false);
  }

  function onPlatePlaced(plate) {
    if (!plate || plate.hidden || plate.cookies <= 0) return false;
    if (act && act.mode === 'too_full') return true;
    if (act && CRY_MODES.has(act.mode)) {
      Cry.startRefillWhileCrying(ctl, plate, { alreadyFull: true });
      return true;
    }
    return false;
  }

  function onCookieLanded(c) {
    if (!c || c.fading) return false;
    if (act && act.mode === 'too_full') return true;
    if (act && act.mode === 'ghost_cookie' && act.cookie === c) return true;
    if (act && CRY_MODES.has(act.mode)) {
      if (act.mode === 'ghost_cookie') Ghost.spawnRetreat(act);
      cancel(true);
      const fox = Nest.fox;
      if (fox && !fox.sleepBusy()) fox.eatFloor(c);
      return true;
    }
    return false;
  }

  function onFoodTaken(it) {
    if (!act) return;
    if (act.mode === 'refill_react' && act.plate === it && !act.elevated && act.t < act.arr + 1.26) {
      cancel(true);
      return;
    }
    if (act.mode === 'refill_while_crying' && act.plate === it && act.t < act.arr + 5.22) {
      cancel(true);
      if (Nest.fox) Nest.fox.emote('question');
      return;
    }
    if (act.mode === 'hungry' && act.plate === it) {
      act.plate = null;
      act.hasPlate = false;
      return;
    }
    if ((act.mode === 'ghost_cookie' || act.mode === 'nap_after_ghost' || act.mode === 'cry_asleep_peek') && act.cookie === it) {
      act.cookie = null;
      return;
    }
    if (act.mode === 'wake_find' && act.cookie === it && !act.ateCookie) {
      act.cookie = null;
      act.hasCookie = false;
      if (act.t < 5.90) {
        act.dur = 5.90;
      } else if (act.t < 11.60) {
        cancel(true);
        if (Nest.fox) Nest.fox.emote('question');
      }
    }
  }

  function checkHandHover(dt, fox) {
    const c = Nest.food.carry;
    if (!c) { hoverT = 0; return false; }
    const m = fox.mouth();
    const near = Math.hypot(c.x - m.x, c.y - m.y) <= FEED_DIST || Math.hypot(c.x - fox.x, c.y - (fox.y - 5)) <= 10;
    if (!near) { hoverT = 0; return false; }
    hoverT += dt;
    if (hoverT < 0.35) return false;
    hoverT = 0;
    if (!fox.wantsCookie()) return false;
    const carried = Nest.food.takeCarry();
    return fox.takeCookie(carried ? carried.x : m.x, carried ? carried.y : m.y, true, carried ? carried.kind : 'cookie');
  }

  function checkAutoTriggers() {
    const fox = Nest.fox;
    if (act || !fox) return;
    if (nextHungryAt === null) scheduleHungry();
    if (cryReadyAt === null) scheduleCryDelay(45, 75);
    if (!canFoxReact(fox)) return;
    if (Nest.feed.isStarving() && !Nest.food.canEat() && Nest.clock >= cryReadyAt) {
      Cry.startCry(ctl, false);
      return;
    }
    if (Nest.feed.isHungry() && Nest.clock >= nextHungryAt) {
      Cry.startHungry(ctl, false);
    }
  }

  function update(dt) {
    Ghost.updateRetreat(dt);
    const fox = Nest.fox;
    if (!act) {
      checkAutoTriggers();
      return;
    }
    if (!fox || fox.state === 'held') { cancel(false); return; }
    if (act.mode !== 'too_full' && checkHandHover(dt, fox)) return;

    act.t += dt;
    if (React.MODES.has(act.mode)) React.update(act, dt, fox, ctl);
    else if (Ghost.MODES.has(act.mode)) Ghost.update(act, dt, fox, ctl);
    else if (Cry.MODES.has(act.mode)) Cry.update(act, dt, fox, ctl);
  }

  function drawables() {
    const out = [];
    if (act) {
      const a = act;
      out.push({
        y: a.groundY,
        behindCurtain: false,
        draw(ctx) {
          if (React.MODES.has(a.mode)) React.draw(ctx, a);
          else if (Ghost.MODES.has(a.mode)) Ghost.drawFox(ctx, a);
          else if (Cry.MODES.has(a.mode)) Cry.draw(ctx, a);
        },
      });
    }
    out.push(...Ghost.drawables(act));
    return out;
  }

  Nest.on('roomTheme', () => {
    if (!act) return;
    if (act.mode === 'refill_react' && act.plate && !act.elevated && !Nest.food.onFloor(act.plate)) {
      cancel(true);
      return;
    }
    if (act.mode === 'refill_while_crying' && act.plate && !Nest.food.onFloor(act.plate)) {
      cancel(true);
    }
  });

  // 测试入口
  function ensurePlate(kind, onFloor = true) {
    if (!Nest.curio.isVisualPlaced(kind)) Nest.curio.setPlaced(kind, true);
    const pl = Nest.food.plateByKind(kind);
    if (!pl) return null;
    Nest.foodFx.cancelPlate(pl, null, false);
    pl.hidden = false;
    pl.state = 'rest';
    pl.dropAnim = null;
    pl.wobble = null;
    if (onFloor) {
      pl.x = kind === 'pudding' ? 74 : kind === 'lemoncake' ? 62 : 70;
      pl.y = 77;
    } else {
      pl.x = 71;
      pl.y = 41;
    }
    pl.cookies = 0;
    Nest.food.save();
    return pl;
  }

  Object.assign(Nest.force, {
    refillPudding: (onFloor = true) => {
      const pl = ensurePlate('pudding', onFloor);
      return pl ? Nest.food.refillPlate(pl, { auto: true }) : false;
    },
    refillCake: (onFloor = true) => {
      const pl = ensurePlate('lemoncake', onFloor);
      return pl ? Nest.food.refillPlate(pl, { auto: true }) : false;
    },
    refillReact: (kind = 'pudding', onFloor = true) => {
      const pl = ensurePlate(kind, onFloor);
      if (!pl) return false;
      React.resetReactCool();
      Nest.food.refillPlate(pl, { auto: true });
      return React.startRefillReact(ctl, pl, true);
    },
    hungry: (withPlate = true) => {
      if (withPlate) ensurePlate('cookie', true);
      else for (const p of Nest.food.plates) if (Nest.food.onFloor(p) && p.cookies <= 0) p.cookies = 1;
      return Cry.startHungry(ctl, true);
    },
    cry: () => {
      Nest.feed.set(27);
      return Cry.startCry(ctl, true);
    },
    crySleep: () => {
      Nest.feed.set(27);
      return Cry.startCrySleep(ctl, true);
    },
    refillWhileCrying: (kind = 'cookie') => {
      Nest.feed.set(27);
      const pl = ensurePlate(kind, true);
      if (!pl) return false;
      if (!act || !CRY_MODES.has(act.mode)) Cry.startCry(ctl, true, 5.2, 5);
      Nest.food.refillPlate(pl, { auto: true });
      return Cry.startRefillWhileCrying(ctl, pl);
    },
    ghostCookie: () => {
      Nest.feed.set(27);
      return Ghost.startGhostCookie(ctl, true);
    },
    wakeFind: (withCookie = true) => {
      const fox = Nest.fox;
      const fx = clamp(fox ? fox.x : 60, X_MIN, X_MAX);
      const fy = clamp(fox ? fox.y : 80, Y_BACK, Y_FRONT);
      const face = pickFaceForSpace(fx, fy, fox ? fox.face : 1, 14);
      let c = null;
      if (withCookie) {
        c = Nest.cookie.add(clamp(fx + 10 * face, Nest.room.BOUNDS.wallL + 2, Nest.room.BOUNDS.wallR - 3), fy - 1, 0, 0, true, 'cookie', { outlined: true });
        Nest.food.save();
      }
      return Ghost.startWakeFind(ctl, c);
    },
    resetGhostCookie: () => Ghost.resetToday(),
    tooFull: () => {
      Nest.feed.set(92);
      return React.startTooFull(ctl, true, 0);
    },
    leafPounce: (plantId = 'plant_sprout') => Nest.leafShow.forcePounce(plantId),
  });

  Nest.mealShow = {
    update,
    drawables,
    cabDoorFade: () => Ghost.cabDoorFade(act),
    recordMeal: (allowTrigger = true) => React.recordMeal(ctl, allowTrigger),
    onFoxPoke: () => React.onFoxPoke(act),
    onPlateRefilled,
    onPlatePlaced,
    onCookieLanded,
    onFoodTaken,
    onHandFeed: () => releaseToFox(false),
    onFoxPickedUp: () => releaseToFox(true),
    cancel,
    isActive: () => !!act || Ghost.hasRetreat(),
    ownsFox: () => !!act,
    ghostBusy: () => Ghost.ghostBusy(act),
    blocksFeed: () => !!(act && act.mode === 'too_full'),
    mode: () => (act ? act.mode : null),
    state: () => act,
  };
})();
