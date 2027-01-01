(() => {
  const { rnd, clamp } = Nest;
  const SPOT = Nest.room.SPOT;
  const SLEEP = 15, HALF = 45, BRIGHT = 70;
  const FAST = 0.45, SLOW = 0.05;
  const SELF_WAKE = 0.2;
  const CURTAIN_SHIFT = 15;
  const ANNOY_DECAY = 40;
  const ANNOY_LIMIT = 3.6;

  // 清醒值
  const WAKE_FLOOR = 25;
  const DAY_WAKE_DROP = 1 / 300;
  const NAP_TRIGGER = 50;
  const NAP_RISE = 5 / 60;
  const NAP_TARGET_MIN = 78;
  const NAP_TARGET_MAX = 82;
  const NAP_COOL_SEC = 1800;
  const NIGHT_SLEEP_RISE = 1 / 90;
  const NIGHT_AWAKE_RATE = 0.25;
  const WAKE_SAVE_EVERY = 30;

  const wakeStore = Nest.store('hollow.wake');
  const noon = () => (Nest.minutes() + 720) % 1440;
  const noonOfDate = (d) => ((d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60) + 720) % 1440;

  function planForNight(night) {
    const r = (k) => { const s = Math.sin(night * 12.9898 + k * 78.233) * 43758.5453; return s - Math.floor(s); };
    const bed = 600 + r(1) * 180, wake = 1110 + r(2) * 90;
    const selfWake = r(3) < SELF_WAKE ? bed + 60 + r(4) * (wake - bed - 120) : null;
    return { night, bed, wake, selfWake };
  }

  function isNightAtMs(ms, curtOpen) {
    const d = new Date(ms);
    const night = Math.floor((ms / 6e4 - d.getTimezoneOffset() - 720) / 1440);
    const p = planForNight(night);
    const m = noonOfDate(d);
    return m >= p.bed && m < p.wake + (curtOpen ? -CURTAIN_SHIFT : CURTAIN_SHIFT);
  }

  function calcOfflineWake(startVal, startMs, endMs, coolUntilMs, curtOpen) {
    const maxSpan = 24 * 3600 * 1000;
    let t = endMs - startMs > maxSpan ? endMs - maxSpan : startMs;
    let val = clamp(startVal, WAKE_FLOOR, 100);
    let coolLeft = Math.max(0, (coolUntilMs - t) / 1000);
    let napping = false;
    const stepMs = 5 * 60 * 1000;
    while (t < endMs) {
      const nextT = Math.min(endMs, t + stepMs);
      const sec = (nextT - t) / 1000;
      const inNight = isNightAtMs(t + (nextT - t) * 0.5, curtOpen);
      coolLeft = Math.max(0, coolLeft - sec);
      if (inNight) {
        napping = false;
        val = Math.min(100, val + NIGHT_SLEEP_RISE * sec);
      } else if (napping) {
        val = Math.min(100, val + NAP_RISE * sec);
        if (val >= 80) {
          napping = false;
          coolLeft = NAP_COOL_SEC;
        }
      } else {
        val = Math.max(WAKE_FLOOR, val - DAY_WAKE_DROP * sec);
        if (val < NAP_TRIGGER && coolLeft <= 0) {
          napping = true;
        }
      }
      t = nextT;
    }
    return { val: clamp(val, WAKE_FLOOR, 100), coolLeft };
  }

  class Night {
    init() {
      this.alert = 0;
      this.wake = 90;
      this.wakeSaveT = 0;
      this.napCoolLeft = 0;
      this.napping = false;
      this.napTarget = 80;
      this.woozyUntil = 0;
      this.groggyUntil = 0;
      this.pendingWakeClear = false;
      this.wokeFromSleep = false;
      this.wasSleepTime = null;
      this.floorWakeAt = 0;
      this.sleepingFlag = false;
      this.goingToBed = false;
      this.sleepAct = null;
      this.nextSleepActAt = 0;
      this.sleepZCycle = -1;
      this.annoy = 0;
      this.annoyT = 0;
      this.nightPulls = 0;
      this.pullNight = null;
      this.dragAcc = 0;
      this.clearedSleep = false;
      this.loadWake();
      window.addEventListener('beforeunload', () => this.saveWake());
    }

    // 存档
    loadWake() {
      const now = Date.now();
      const curtOpen = Nest.room.curt === 'open';
      const raw = wakeStore.load();
      if (raw && typeof raw === 'object' && typeof raw.val === 'number' && Number.isFinite(raw.val)) {
        const at = typeof raw.at === 'number' && Number.isFinite(raw.at) ? raw.at : now;
        const coolUntil = typeof raw.napCoolUntilAt === 'number' && Number.isFinite(raw.napCoolUntilAt) ? raw.napCoolUntilAt : 0;
        const sim = calcOfflineWake(raw.val, at, now, coolUntil, curtOpen);
        this.wake = sim.val;
        this.napCoolLeft = sim.coolLeft;
      } else {
        const sim = calcOfflineWake(100, now - 24 * 3600 * 1000, now, 0, curtOpen);
        this.wake = clamp(sim.val, 55, 100);
        this.napCoolLeft = 0;
      }
      this.saveWake();
    }

    saveWake() {
      wakeStore.save({
        val: Math.round(this.wake * 10) / 10,
        at: Date.now(),
        napCoolUntilAt: this.napCoolLeft > 0 ? Math.round(Date.now() + this.napCoolLeft * 1000) : 0,
      });
    }

    addWake(amt) {
      const n = Number(amt) || 0;
      if (!n) return;
      this.wake = clamp(this.wake + n, WAKE_FLOOR, 100);
      this.saveWake();
      Nest.emit('wakeChanged', this.wakeValue());
    }

    spendWake(amt = 1) {
      const n = Number(amt) || 0;
      if (n <= 0) return;
      this.wake = clamp(Math.max(WAKE_FLOOR, this.wake - n), WAKE_FLOOR, 100);
      this.saveWake();
      Nest.emit('wakeChanged', this.wakeValue());
    }

    setWake(val) {
      this.wake = clamp(Number(val) || 0, WAKE_FLOOR, 100);
      this.saveWake();
      Nest.emit('wakeChanged', this.wakeValue());
    }

    sleeping() { return this.state === 'sleep' || this.sleepingFlag; }
    woozy() { return !this.sleeping() && this.woozyUntil > Nest.clock; }
    sleepBusy() { return this.sleeping() || this.goingToBed || this.woozy() || (this.sleepTime() && this.alert < BRIGHT); }
    stop() { this.sleepingFlag = false; this.goingToBed = false; this.napping = false; }
    tick(dt) { this.updateAlert(dt); }
    pose(name) {
      if (!this.dozy()) return name;
      return {
        sit_0: 'drowsy_0', sit_1: 'drowsy_1', sit_2: 'drowsy_2',
        ear_0: 'drowsy_0', ear_1: 'drowsy_2',
      }[name] || name;
    }
    gait() { return this.dozy() ? 'dozy' : null; }

    startWakeGroggy(woozySec = rnd(6.5, 10), groggySec = rnd(18, 30)) {
      const now = Nest.clock;
      this.woozyUntil = Math.max(this.woozyUntil, now + woozySec);
      this.groggyUntil = Math.max(this.groggyUntil, now + woozySec + groggySec);
      this.pendingWakeClear = true;
    }

    // 醒来过渡
    wakeSteps(opts = {}) {
      const { fromSleep = true, emote = 'question', annoyed = false, yawn = true, loadDur = 3.2 } = opts;
      const steps = fromSleep
        ? [
          { img: 'sleep_0', d: 0.30, sq: 0.8 },
          { img: 'wake_0', d: 0.60, sq: 1.0 },
          { img: 'drowsy_1', d: 0.62, sq: 1.1, fn: () => this.showGroggyLoad(loadDur) },
        ]
        : [{ img: 'drowsy_1', d: 0.55, sq: annoyed ? 1.4 : 1.2, fn: () => this.showGroggyLoad(loadDur) }];
      steps.push(
        { img: 'drowsy_0', d: 0.85 },
        { img: 'drowsy_2', d: 0.58, fn: () => { this.face = -this.face; } },
        { img: 'drowsy_0', d: 0.55, fn: () => { this.face = -this.face; if (emote) this.emote(emote); } },
        { img: 'drowsy_1', d: 0.48, sq: 0.9 },
        { img: 'drowsy_2', d: 0.40, sq: -1.0 },
      );
      if (yawn) steps.push(...this.yawn());
      else steps.push({ img: 'drowsy_0', d: 0.45 });
      return steps;
    }

    resetSleepFlags() {
      this.sleepingFlag = false;
      this.goingToBed = false;
      this.napping = false;
      this.floorWakeAt = 0;
    }

    bumpAnnoy(amt) {
      const elapsed = Math.max(0, Nest.clock - this.annoyT);
      this.annoy = Math.max(0, this.annoy - elapsed / ANNOY_DECAY) + amt;
      this.annoyT = Nest.clock;
      return this.annoy;
    }

    clearSleepiness() {
      this.resetSleepFlags();
      this.annoy = 0;
      this.alert = Math.max(this.alert, rnd(78, 88));
      this.startWakeGroggy(rnd(7, 11), rnd(20, 32));
    }

    stirNight(alertAdd, annoyAdd, forceWake = false) {
      this.alert = Math.min(100, this.alert + alertAdd);
      if (forceWake || this.bumpAnnoy(annoyAdd) >= ANNOY_LIMIT || this.alert >= 84) {
        this.clearedSleep = true;
        this.clearSleepiness();
      }
    }

    // 夜间拎起
    lifted() {
      const wasSleeping = this.sleeping() || this.goingToBed;
      const wasNap = this.napping;
      const fromSleep = wasSleeping || (this.sleepTime() && this.alert <= SLEEP);
      this.resetSleepFlags();
      this.dragAcc = 0;
      if (wasNap) this.napCoolLeft = NAP_COOL_SEC;
      if (fromSleep) this.wokeFromSleep = true;
      if (!this.sleepTime()) return;
      const p = this.plan();
      if (this.pullNight !== p.night) { this.pullNight = p.night; this.nightPulls = 0; }
      if (fromSleep) {
        this.nightPulls++;
        this.alert = Math.max(this.alert, rnd(48, 60));
        this.wake = clamp(this.wake + 6, WAKE_FLOOR, 100);
      } else {
        this.alert = Math.min(100, Math.max(this.alert + 18, HALF + 8));
        this.wake = clamp(this.wake + 4, WAKE_FLOOR, 100);
      }
      this.stirNight(0, fromSleep ? 1.6 : 1.2, this.nightPulls >= 2);
    }

    onDragged(dist) {
      if (!this.sleepTime()) return;
      this.dragAcc += dist;
      if (this.dragAcc < 22) return;
      this.dragAcc -= 22;
      this.stirNight(6, 0.35);
    }

    onJolt() {
      if (!this.sleepTime()) return;
      this.stirNight(14, 1.0);
    }

    consumeWakeLand(keepPlay = false) {
      const woke = this.wokeFromSleep;
      const cleared = this.clearedSleep;
      this.wokeFromSleep = false;
      this.clearedSleep = false;
      if (!woke && !cleared) return false;
      const night = this.sleepTime();
      this.startWakeGroggy(
        night ? rnd(7, 11) : rnd(5.5, 8.5),
        night ? rnd(20, 32) : rnd(14, 24),
      );
      if (keepPlay) return false;
      this.play(this.wakeSteps({
        fromSleep: false,
        annoyed: cleared,
        emote: cleared ? 'angry' : 'question',
        yawn: true,
        loadDur: 3.4,
      }));
      return true;
    }

    onLanded(hardest) {
      if (this.sleepTime()) {
        this.perk(hardest > 130 ? 14 : 6);
        return this.consumeWakeLand(false);
      }
      if (this.wokeFromSleep) return this.consumeWakeLand(false);
      return this.noteRoughThrow ? this.noteRoughThrow(hardest) : false;
    }

    // 作息
    plan() {
      const night = Math.floor((Date.now() / 6e4 - new Date().getTimezoneOffset() - 720) / 1440);
      if (this.nightPlan && this.nightPlan.night === night) return this.nightPlan;
      this.nightPlan = planForNight(night);
      return this.nightPlan;
    }

    sleepTime() {
      const p = this.plan(), m = noon();
      return m >= p.bed && m < p.wake + (Nest.room.curt === 'open' ? -CURTAIN_SHIFT : CURTAIN_SHIFT);
    }

    awakeAtNight() { return this.sleepTime() && this.alert > SLEEP; }
    dozy() {
      return this.woozy()
        || (this.awakeAtNight() && this.alert < BRIGHT)
        || this.groggyUntil > Nest.clock
        || (!this.sleeping() && !this.sleepTime() && this.wake < NAP_TRIGGER);
    }
    halfAwake() { return this.awakeAtNight() && this.alert < HALF; }
    untilBed() {
      const m = noon();
      const bed = this.plan().bed;
      return m < bed ? bed - m : 0;
    }
    wakeValue() {
      return Math.round(clamp(this.wake, WAKE_FLOOR, 100));
    }
    perk(amt) {
      if (this.awakeAtNight()) this.alert = Math.min(100, this.alert + amt);
      if (amt > 0) this.wake = clamp(this.wake + amt * 0.4, WAKE_FLOOR, 100);
    }

    updateAlert(dt) {
      const simDt = dt * (Nest.simScale || 1);
      if (this.napCoolLeft > 0) this.napCoolLeft = Math.max(0, this.napCoolLeft - simDt);

      const inSleep = this.sleepTime();
      if (this.wasSleepTime === null) {
        this.wasSleepTime = inSleep;
        if (inSleep && !this.sleeping() && this.alert <= SLEEP) {
          this.alert = clamp(Math.min(this.wake, rnd(60, 68)), 40, 68);
        }
      } else if (!this.wasSleepTime && inSleep) {
        this.wasSleepTime = true;
        if (this.sleeping() && this.napping) {
          this.napping = false;
        } else if (!this.sleeping() && this.alert <= SLEEP) {
          this.alert = clamp(Math.min(this.wake, rnd(60, 68)), 40, 68);
        }
      } else if (this.wasSleepTime && !inSleep) {
        this.wasSleepTime = false;
        this.alert = 0;
        this.clearedSleep = false;
        if (!this.sleeping()) this.annoy = 0;
      } else {
        this.wasSleepTime = inSleep;
      }

      if (inSleep && !this.sleeping() && this.state !== 'held' && this.state !== 'fall' && this.alert > 0) {
        const brightRoom = Nest.room.mushBright || Nest.room.treeOn ? 0.6 : 1;
        const rate = (this.alert >= HALF ? SLOW : FAST) * brightRoom;
        const alertDt = (Nest.simScale || 1) > 1 ? simDt : dt;
        this.alert = Math.max(0, this.alert - rate * alertDt);
      }

      const prevRound = Math.round(this.wake);
      if (this.sleeping()) {
        const rise = this.napping ? NAP_RISE : NIGHT_SLEEP_RISE;
        this.wake = Math.min(100, this.wake + rise * simDt);
      } else if (!inSleep) {
        this.wake = Math.max(WAKE_FLOOR, this.wake - DAY_WAKE_DROP * simDt);
      } else {
        const target = clamp(Math.max(WAKE_FLOOR, this.alert), WAKE_FLOOR, 100);
        const step = NIGHT_AWAKE_RATE * Math.max(dt, Math.min(simDt, dt * 10));
        if (this.wake > target) this.wake = Math.max(target, this.wake - step);
        else if (this.wake < target) this.wake = Math.min(target, this.wake + step * 0.6);
      }
      this.wake = clamp(this.wake, WAKE_FLOOR, 100);
      if (Math.round(this.wake) !== prevRound) Nest.emit('wakeChanged', this.wakeValue());

      this.wakeSaveT += dt;
      if (this.wakeSaveT >= WAKE_SAVE_EVERY) {
        this.wakeSaveT = 0;
        this.saveWake();
      }
    }

    // 睡觉判断
    thinkSleep() {
      if (Nest.updateLetter.hasHollowLetter() || Nest.foxShowBusy() || Nest.cabinetShow.isActive()) return false;
      if (this.woozy()) { this.woozyDaze(); return true; }
      if (this.groggyUntil > Nest.clock) { this.drowsyThing(); return true; }
      if (this.pendingWakeClear && !this.dozy()) {
        this.pendingWakeClear = false;
        this.wakeClear();
        return true;
      }
      if (this.sleepTime()) {
        if (this.alert <= SLEEP) { this.napping = false; this.toBed(); return true; }
        if (this.alert < HALF) { this.doze(); return true; }
        if (this.alert < BRIGHT) { this.drowsyThing(); return true; }
        return false;
      }
      if (this.wake < NAP_TRIGGER && this.napCoolLeft <= 0) {
        this.napping = true;
        this.napTarget = rnd(NAP_TARGET_MIN, NAP_TARGET_MAX);
        this.goBed();
        return true;
      }
      return false;
    }

    woozyDaze() {
      const steps = [
        { img: 'drowsy_0', d: rnd(0.75, 1.05), fn: () => this.showGroggyLoad(3.2) },
        { img: 'drowsy_1', d: rnd(0.60, 0.82), sq: 1.0 },
        { img: 'drowsy_2', d: rnd(0.42, 0.58), sq: -1.0 },
      ];
      if (Math.random() < 0.55) {
        steps.push(
          { img: 'drowsy_0', d: 0.45, fn: () => { this.face = -this.face; } },
          { img: 'drowsy_2', d: 0.58, fn: () => this.emote('question') },
          { img: 'drowsy_0', d: 0.45 },
        );
      } else {
        steps.push(...this.yawn());
      }
      this.play(steps, () => this.idle(rnd(0.6, 1.1)));
    }

    wakeClear() {
      this.play([
        { img: 'drowsy_0', d: 0.30 },
        { img: 'drowsy_1', d: 0.22 },
        { img: 'settle_0', d: 0.16 },
        { img: 'settle_1', d: 0.16 },
        { img: 'sit_1', d: 0.16 },
        { img: 'sit_0', d: 0.35, sq: 1.0 },
      ], () => this.idle(rnd(0.4, 0.8)));
    }

    toBed() {
      this.goingToBed = true;
      if (Math.abs(this.x - SPOT.bed.x) < 12) return this.goBed();
      this.play([...this.yawn(), ...this.nod(), ...this.nod()], () => this.goBed());
    }

    doze() {
      const steps = [{ img: 'drowsy_0', d: 0.35, sq: 1.2 }];
      for (let n = Math.floor(rnd(2, 4)); n > 0; n--) steps.push(...this.nod());
      this.play(steps, () => {
        if (this.alert < 25 && Nest.roll(0.4, 'dozeOff')) return this.sleepHere();
        this.idle(rnd(1, 2));
      });
    }

    drowsyThing() {
      const what = Nest.pick([
        ['drowsySit', 8], ['warmMush', 6], [Nest.room.curt === 'open' ? 'window' : 'peek', 3], ['wander', 4],
      ], 'drowsy');
      this[what]();
    }

    drowsySit() {
      const steps = [];
      let left = rnd(3, 5.5);
      while (left > 0) {
        const a = rnd(1.2, 2.2);
        const turn = [{ img: 'drowsy_0', d: 0.12, fn: () => { this.face = -this.face; } }];
        steps.push({ img: 'drowsy_0', d: a }, ...Nest.pick([[this.nod(), 3], [this.yawn(), 2], [turn, 1]]));
        left -= a;
      }
      this.play(steps);
    }

    nod() {
      return [
        { img: 'drowsy_0', d: rnd(0.8, 1.4) },
        { img: 'drowsy_1', d: rnd(0.5, 0.85), sq: 1.0 },
        { img: 'drowsy_2', d: 0.42, sq: -1.0 },
      ];
    }

    yawn() {
      return [
        { img: 'drowsy_1', d: 0.72, sq: -2.0, fn: () => this.emote('tilde') },
        { img: 'drowsy_0', d: 0.50, sq: 1.2 },
      ];
    }

    goBed() {
      if (Nest.shove.isDoorBlocked() && Nest.shove.startAwake()) return;
      const b = SPOT.bed, entry = SPOT.stumpEntry;
      this.floorWakeAt = 0;
      this.sleepingFlag = false;
      this.goingToBed = true;
      const enterHollow = this.guard(() => {
        this.jumpTo(b.x, b.y, { dur: 0.40, h: 6.5 }, this.guard(() => {
          this.face = 1;
          this.play([{ img: 'sit_0', d: 0.25 }, { img: 'drowsy_1', d: 0.55, sq: 1.4 }, { img: 'sleep_0', d: 0.1 }], () => this.startSleep());
        }));
      });
      const bedDist = Math.hypot(this.x - b.x, this.y - b.y);
      if (bedDist < 10) {
        if (bedDist <= 2.5) {
          this.x = b.x; this.y = this.floor = b.y;
          this.face = 1;
          return this.play([{ img: 'drowsy_1', d: 0.45, sq: 1.4 }, { img: 'sleep_0', d: 0.1 }], () => this.startSleep());
        }
        return this.miniHop(b.x, b.y, this.guard(() => {
          this.face = 1;
          this.play([{ img: 'drowsy_1', d: 0.45, sq: 1.4 }, { img: 'sleep_0', d: 0.1 }], () => this.startSleep());
        }), { keepFace: false });
      }
      this.goTo(entry.x, entry.y, enterHollow);
    }

    startSleep() {
      this.setState('sleep');
      this.sq = 0;
      this.sqv = 0;
      this.alert = 0;
      this.sleepingFlag = true;
      this.angryUntil = 0;
      this.goingToBed = false;
      this.woozyUntil = 0;
      this.groggyUntil = 0;
      this.pendingWakeClear = false;
      this.wokeFromSleep = false;
      this.sleepAct = null;
      this.nextSleepActAt = Nest.clock + rnd(4.5, 9.5);
      this.sleepZCycle = -1;
      Nest.fx.clear('groggy');
    }

    sleepPose() {
      if (this.sleepAct) {
        const a = this.sleepAct;
        if (a.kind === 'ear') {
          if (!a.dbl) return 'sleep_ear';
          return a.t < 0.20 || a.t >= 0.30 ? 'sleep_ear' : 'sleep_0';
        }
        if (a.kind === 'tail') {
          if (!a.dbl) return 'sleep_tail';
          return a.t < 0.35 || a.t >= 0.50 ? 'sleep_tail' : 'sleep_0';
        }
      }
      const ph = (this.t % 3.2) / 3.2;
      return ph > 0.08 && ph < 0.48 ? 'sleep_1' : 'sleep_0';
    }

    updateSleep(dt) {
      this.t += dt;
      const zTime = this.t - 3.2 * 0.55;
      if (zTime >= 0) {
        const cyc = Math.floor(zTime / 3.2);
        if (cyc !== this.sleepZCycle) {
          this.sleepZCycle = cyc;
          this.emote('z');
        }
      }
      if (this.sleepAct) {
        this.sleepAct.t += dt;
        if (this.sleepAct.t >= this.sleepAct.dur) {
          this.sleepAct = null;
          this.nextSleepActAt = Nest.clock + rnd(5.0, 11.0);
        }
      } else if (Nest.clock >= this.nextSleepActAt) {
        const kind = Math.random() < 0.5 ? 'ear' : 'tail';
        const dbl = Math.random() < 0.4;
        const dur = kind === 'ear' ? (dbl ? 0.50 : 0.20) : (dbl ? 0.80 : 0.35);
        this.sleepAct = { kind, dbl, t: 0, dur };
      }
      if (this.floorWakeAt && Nest.clock > this.floorWakeAt) return this.creepToBed();
      if (this.selfWakeDue()) return this.wakeSelf();
      const napping = this.napping && this.wake < this.napTarget;
      if (napping || (!this.napping && this.sleepTime())) return;
      const wasNap = this.napping;
      const inHollow = Math.hypot(this.x - SPOT.bed.x, this.y - SPOT.bed.y) < 10;
      this.resetSleepFlags();
      this.napCoolLeft = NAP_COOL_SEC;
      if (!wasNap && !this.sleepTime() && this.wake >= 95) this.wake = 100;
      this.saveWake();
      if (wasNap) this.startWakeGroggy(rnd(4.5, 7), rnd(14, 24));
      else this.startWakeGroggy(rnd(6, 9), rnd(40, 85));
      this.play(this.wakeSteps({ fromSleep: true, emote: 'question', yawn: false, loadDur: 3.0 }), this.guard(() => {
        const afterWake = () => (Nest.updateLetter.hasHollowLetter() ? this.idle(0.1) : (wasNap ? this.idle(0.5) : this.morningUp()));
        if (inHollow) {
          this.jumpTo(SPOT.stumpEntry.x, SPOT.stumpEntry.y, { dur: 0.48, h: 7.5 }, this.guard(afterWake));
        } else {
          afterWake();
        }
      }));
    }

    // 吵醒反应
    tuckBack() {
      this.sleepingFlag = true;
      this.play([
        { img: 'sleep_0', d: 0.24, wig: 0.8 },
        { img: 'sleep_1', d: 0.55, sq: 1.2, fn: () => this.emote('dots') },
      ], () => { this.setState('sleep'); this.sleepingFlag = true; });
    }

    pokeNight() {
      if (this.woozy()) {
        this.woozyUntil = Math.max(Nest.clock, this.woozyUntil - 1.5);
        if (this.sleepTime()) this.alert = Math.min(100, this.alert + 8);
        this.play([
          { img: 'drowsy_2', d: 0.62, sq: 1.0, fn: () => { this.emote('question'); this.showGroggyLoad(2.6); } },
          { img: 'drowsy_1', d: 0.40 },
          { img: 'drowsy_0', d: 0.40 },
        ]);
        return true;
      }
      if (this.sleepTime()) {
        this.alert = Math.min(100, Math.max(this.alert, 40) + 12);
        if (this.bumpAnnoy(1.0) >= ANNOY_LIMIT) { this.wakeAnnoyed(); return true; }
        if (this.dozy()) {
          this.groggyUntil = Math.max(Nest.clock, this.groggyUntil - 4);
          this.play([
            { img: 'drowsy_0', d: 0.68, sq: 1.0, fn: () => this.emote('question') },
            { img: 'drowsy_1', d: 0.28 },
            { img: 'drowsy_0', d: 0.25 },
          ]);
          return true;
        }
        return false;
      }
      if (this.dozy()) {
        this.groggyUntil = Math.max(Nest.clock, this.groggyUntil - 5);
        this.play([
          { img: 'drowsy_2', d: 0.55, sq: 1.0, fn: () => this.emote(Nest.pick([['question', 2], ['tilde', 2]])) },
          { img: 'drowsy_0', d: 0.35 },
        ]);
        return true;
      }
      return false;
    }

    pokeSleeping() {
      const inHollow = this.inHollow();
      if (this.napping) {
        this.resetSleepFlags();
        this.napCoolLeft = NAP_COOL_SEC;
        this.saveWake();
        this.task++;
        this.startWakeGroggy(rnd(6, 9), rnd(16, 26));
        return this.play(this.wakeSteps({ fromSleep: true, emote: 'question', yawn: true, loadDur: 3.4 }), this.guard(() => {
          if (inHollow) this.exitHollow(() => this.idle(0.5));
          else this.idle(0.5);
        }));
      }
      this.task++;
      const a = this.bumpAnnoy(1.4);
      if (a >= ANNOY_LIMIT) return this.wakeAnnoyed();
      if (a >= 2.2) return this.tuckBack();
      this.sleepingFlag = true;
      this.play([
        { img: 'sleep_0', d: 0.24, wig: 0.6 },
        { img: 'wake_0', d: 0.48, sq: 0.9 },
        { img: 'drowsy_1', d: 0.36 },
        { img: 'drowsy_0', d: 0.75, sq: 0.9, fn: () => this.emote('question') },
        { img: 'drowsy_1', d: 0.30 },
        { img: 'sleep_0', d: 0.22 },
      ], () => { this.setState('sleep'); this.sleepingFlag = true; });
    }

    wakeAnnoyed() {
      const inHollow = this.inHollow();
      this.clearSleepiness();
      this.getAngry();
      this.play(this.wakeSteps({ fromSleep: true, emote: 'angry', annoyed: true, yawn: true, loadDur: 3.6 }), this.guard(() => {
        if (inHollow) this.exitHollow(() => this.idle(0.5));
        else this.idle(0.5);
      }));
    }

    sleepHere() {
      this.alert = 0;
      this.goingToBed = true;
      this.play([{ img: 'sleep_0', d: 0.2 }], () => { this.startSleep(); this.floorWakeAt = Nest.clock + rnd(60, 180); });
    }

    creepToBed() {
      this.resetSleepFlags();
      this.goingToBed = true;
      this.alert = rnd(18, 24);
      this.play([{ img: 'sleep_0', d: 0.5 }, { img: 'wake_0', d: 0.5, sq: 0.9 }, { img: 'drowsy_0', d: 1.0, sq: 1.0 }, { img: 'drowsy_1', d: 0.5 }], () => this.goBed());
    }

    selfWakeDue() {
      const p = this.plan();
      if (this.napping || p.selfWake === null || this.selfWoke === p.night || noon() < p.selfWake) return false;
      this.selfWoke = p.night;
      return this.sleepTime();
    }

    wakeSelf() {
      const inHollow = this.inHollow();
      this.resetSleepFlags();
      this.alert = rnd(48, 62);
      this.startWakeGroggy(rnd(5, 8), rnd(18, 28));
      this.play(this.wakeSteps({ fromSleep: true, emote: 'question', yawn: false, loadDur: 3.0 }), this.guard(() => {
        if (inHollow) this.exitHollow(() => this.idle(0.5));
        else this.idle(0.5);
      }));
    }

    morningUp() {
      this.play([
        { img: 'stretch_0', d: 0.50, sq: 1.4 },
        { img: 'stretch_1', d: 0.78, sq: -1.4 },
        { img: 'stretch_2', d: 0.42, sq: 1.0 },
        ...this.yawn(),
      ], () => this.groom());
    }
  }

  Nest.Fox.part(Night);
  Nest.alert = {
    value: (f = Nest.fox) => (f ? f.wakeValue() : 90),
    half: (f = Nest.fox) => !!(f && f.halfAwake()),
    groggy: (f = Nest.fox) => !!(f && (f.woozy() || (f.groggyUntil || 0) > Nest.clock)),
    drowsy: (f = Nest.fox) => !!(f && f.dozy()),
  };
})();

// 怕冷和烤火
(() => {
  const { clamp } = Nest;
  const store = Nest.store('hollow.form');
  const SPOT = Nest.room.SPOT;

  class Warm {
    init() {
      const s = store.load() || {};
      this.shivering = !!s.shivering;
      this.cold = s.cold != null && Number.isFinite(+s.cold) ? +s.cold : 28;
      this.saveT = 0;
    }

    tick(dt) { this.updateCold(dt); }

    pose(name) {
      if (!this.shivering) return name;
      return { sit_0: 'cold_0', sit_1: 'cold_1', ear_0: 'cold_0' }[name] || name;
    }

    saveWarm() { store.save({ shivering: this.shivering, cold: Math.round(this.cold) }); }

    thinkWarm() {
      if (this.shivering && this.cold < 25) { this.shakeWarm(() => this.idle(0.3)); return true; }
      if (!this.shivering && this.cold > 70 && Nest.roll(0.45, 'cold')) { this.getChilly(() => this.warmMush()); return true; }
      return false;
    }

    getChilly(then) {
      this.play([
        { img: 'cold_0', d: 0.45, fn: () => { this.shivering = true; this.saveWarm(); } },
        { img: 'cold_1', d: 0.38, wig: 0.7, fn: () => Nest.fx.puff(this.x + 5 * this.face, this.y - 8, this.face) },
        { img: 'cold_0', d: 0.42 },
        { img: 'cold_1', d: 0.42, wig: 0.7, fn: () => Nest.fx.puff(this.x + 5 * this.face, this.y - 8, this.face) },
        { img: 'cold_0', d: 0.35 },
      ], then);
    }

    shakeWarm(then) {
      this.play([
        { img: 'cold_2', d: 0.48, wig: 0.9, fn: () => Nest.fx.fur(this.x, this.y - 8, 3) },
        { img: 'happy_0', d: 0.55, sq: 1.6, fn: () => { this.shivering = false; this.cold = Math.max(0, this.cold - 20); this.saveWarm(); } },
        { img: 'sit_0', d: 0.22 },
      ], then);
    }

    updateCold(dt) {
      const nearMush = Nest.room.mushBright && Math.abs(this.x - SPOT.mush.x) < 16 && this.y >= 74 && !['held', 'fall'].includes(this.state);
      const inBed = this.asleep() && Math.hypot(this.x - SPOT.bed.x, this.y - SPOT.bed.y) < 10;
      let rate = (Nest.room.night() ? 0.42 : 0.16) + (Nest.room.mushBright ? 0 : 0.28);
      if (this.watching) rate += 1.0;
      if (nearMush) rate = -8.5;
      else if (inBed) rate = -0.5;
      this.cold = clamp(this.cold + rate * dt, 0, 100);
      this.saveT += dt;
      if (this.saveT > 30) { this.saveT = 0; this.saveWarm(); }
    }
  }

  Nest.Fox.part(Warm);
})();
