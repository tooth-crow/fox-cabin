(() => {
  const { rnd, clamp } = Nest;
  const { X_MIN, X_MAX, Y_BACK, Y_FRONT } = Nest.Fox.AREA;
  const FEED_DIST = 9;

  class Eat {
    init() {
      this.eating = null;
      this.eatingFrom = null;
      this.hover = 0;
    }

    stop() {
      if (this.eating) Nest.foodFx.cancelScoops();
      this.eating = null;
      this.eatingFrom = null;
    }
    tick(dt) { this.updateHover(dt); }

    full() {
      return Nest.feed.isFull();
    }
    wantsCookie() {
      if (this.full()) return false;
      const v = Nest.feed.value();
      const chance = v < Nest.feed.LINES.hungry ? 0.95 : clamp(0.85 - (v - Nest.feed.LINES.hungry) * 0.012, 0.35, 0.85);
      return Nest.roll(chance, 'eatFeed');
    }
    mouth() { return { x: this.x + this.face * 5.5, y: this.y - 6.5 }; }
    paws() { return { x: this.x + this.face * 3.5, y: this.y - 7.5 }; }

    free() {
      return !this.sleepBusy() && !this.eating && !this.writingBook && !this.usingCamera && !this.onHighSpot()
        && this.openedGiftBox < 0 && this.watchingGiftBox < 0 && ['idle', 'hop'].includes(this.state);
    }

    canHandFeed() {
      return !this.sleepBusy() && !this.eating && !this.onHighSpot() && this.openedGiftBox < 0
        && this.lift <= 0 && !['held', 'fall', 'jump'].includes(this.state);
    }

    mugNear(m, dx = 18, dy = 10) {
      return Nest.food.isMugPlaced() && m.level > 0 && Nest.food.onFloor(m) && !Nest.foodFx.isMugBusy()
        && Math.abs(m.x + 2.5 - this.x) < dx && Math.abs(m.bottom() - this.y) < dy;
    }

    // 走过去
    approach(tx, ty, then) {
      const go = () => {
        const x = clamp(tx, X_MIN, X_MAX);
        const minY = x < Nest.room.BOUNDS.stumpX ? 81 : Y_BACK;
        const y = clamp(ty, minY, Y_FRONT);
        const d = Math.hypot(x - this.x, y - this.y);
        if (d < 1.5) return then();
        if (d <= 12) return this.miniHop(x, y, this.guard(then), { keepFace: false });
        return this.goTo(x, y, this.guard(then));
      };
      if (this.onHighSpot()) return this.ensureFloor(go);
      if (this.inHollow()) return this.exitHollow(go);
      go();
    }

    // 吃点心
    chewCookie(kind = 'cookie') {
      const prefix = kind === 'lemoncake' ? 'cake' : kind === 'pudding' ? 'pudding' : 'eat';
      const crumbKind = kind === 'lemoncake' ? 'lemoncake' : kind === 'pudding' ? 'pudding' : 'crumb';
      const bite = (n = 3) => Nest.fx.crumb(this.x + 6.0 * this.face, this.y - 6.0, this.floor, n, crumbKind, 240, 0.48);
      const steps = [
        { img: `${prefix}_0`, d: 0.34, sq: -0.8 },
        { img: `${prefix}_1`, d: 0.34, sq: 2.0, wig: 0.5, fn: () => bite(3) },
        { img: `${prefix}_2`, d: 0.34, sq: 1.0 },
        { img: `${prefix}_1`, d: 0.34, sq: 1.8, wig: 0.5, fn: () => bite(3) },
        { img: `${prefix}_2`, d: 0.32, sq: 1.0 },
        { img: 'chew_0', d: 0.30, sq: 1.4, fn: () => bite(2) },
        { img: 'chew_1', d: 0.35 },
      ];
      if (kind === 'lemoncake') {
        steps.push(
          { img: 'shock_1', d: 0.60, sq: 1.6, wig01: true, wigF: 10, fn: () => this.emote('exclaim', 1 * this.face, -1) },
          { img: 'sit_1', d: 0.45, sq: 0.8 },
          { img: 'sit_0', d: 0.50 },
        );
      }
      steps.push(
        { img: 'happy_0', d: 0.80, sq: 1.6, fn: () => {
          this.eating = null;
          this.eatingFrom = null;
          Nest.feed.eat(22);
          if (Nest.mealShow && Nest.mealShow.recordMeal(true)) return;
          this.emote('heart');
        } },
      );
      if (kind === 'lemoncake' || kind === 'pudding') {
        steps.push(
          { img: 'groom_1', d: 0.25 },
          { img: 'sit_1', d: 0.25 },
          { img: 'groom_1', d: 0.25 },
        );
      }
      steps.push({ img: 'sit_0', d: 0.25 });
      return steps;
    }

    gone() {
      this.eating = null;
      this.eatingFrom = null;
      this.emote('question');
      this.idle(0.5);
    }

    eat() {
      const F = Nest.food;
      const loose = F.floor
        .filter((k) => k.rest && !k.fading && k.y >= Y_BACK - 2)
        .map((k) => ({ type: 'floor', item: k, dist: Math.hypot(k.x - this.x, k.y + 1 - this.y) }));
      const plates = (F.plates || [])
        .filter((p) => F.plateReady(p))
        .map((p) => ({ type: 'plate', item: p, dist: Math.hypot(p.x + p.w / 2 - this.x, p.bottom() - this.y) }));
      const all = [...loose, ...plates].sort((a, b) => a.dist - b.dist);
      if (!all.length) {
        if (F.mugReady()) return this.drink();
        return this.idle();
      }
      if (all[0].type === 'floor') return this.eatFloor(all[0].item);
      return this.eatPlate(all[0].item);
    }

    eatFloor(c) {
      this.eating = c;
      this.eatingFrom = c;
      const kind = c.kind || 'cookie';
      const side = this.x <= c.x ? -5.5 : 5.5;
      const near = () => Nest.food.floor.includes(c) && c.rest && !c.fading && Math.abs(c.x - this.x) < 16;
      this.approach(c.x + side, clamp(c.y + 1, Y_BACK, Y_FRONT), () => {
        if (!near()) return this.gone();
        this.eating = c;
        this.eatingFrom = c;
        this.face = c.x >= this.x ? 1 : -1;
        this.play([
          { img: 'reach_1', d: 0.20, sq: 1.1, fn: () => {
            if (!near()) return this.gone();
            const sx = c.x, sy = c.y;
            Nest.food.eatFloor(c);
            Nest.food.scoopToPaws(sx, sy, () => this.paws(), kind);
            this.eating = kind;
            this.eatingFrom = null;
          } },
          ...this.chewCookie(kind),
        ]);
      });
    }

    eatPlate(targetPlate = null) {
      const F = Nest.food;
      const plate = targetPlate || F.nearestPlate(this.x, this.y);
      if (!plate || !F.plateReady(plate)) return this.idle();
      const leftMinX = plate.bottom() < 81 ? Nest.room.BOUNDS.stumpX : X_MIN;
      const left = plate.x - 5.5 >= leftMinX;
      const tx = left ? plate.x - 5.5 : plate.x + plate.w + 5.5;
      this.eating = plate;
      this.eatingFrom = plate;
      this.approach(tx, clamp(plate.bottom(), Y_BACK, Y_FRONT), () => {
        if (!F.plateReady(plate)) return this.gone();
        const kind = plate.kind || 'cookie';
        this.eating = plate;
        this.eatingFrom = plate;
        this.face = left ? 1 : -1;
        const pre = [];
        if (kind === 'lemoncake' || kind === 'pudding') {
          pre.push({ img: 'sniff_0', d: 0.30 }, { img: 'sniff_2', d: 0.45 });
        }
        if (kind === 'pudding' && plate.cookies >= 2) {
          pre.push(
            { img: 'push_1', d: 0.25, fn: () => { if (F.plateReady(plate)) F.jigglePudding(0.80, plate); } },
            { img: 'sit_0', d: 0.65 },
            { img: 'push_1', d: 0.25, fn: () => { if (F.plateReady(plate)) F.jigglePudding(0.80, plate); } },
            { img: 'sit_0', d: 0.65 },
            { img: 'sit_1', d: 0.14 },
            { img: 'sit_0', d: 0.20 },
          );
        }
        this.play([
          ...pre,
          { img: 'reach_1', d: 0.22, sq: 1.1, fn: () => {
            if (!F.plateReady(plate) || plate.kind !== kind || !F.takeOne(plate)) return this.gone();
            Nest.food.scoopToPaws(plate.x + 2.5, plate.y + 0.5, () => this.paws(), kind);
            this.eating = kind;
          } },
          ...this.chewCookie(kind),
        ], this.guard(() => {
          if (Nest.roll(0.40, 'sipAfter') && this.mugNear(F.mug, 20, 10)) this.drinkMug(F.mug);
          else this.idle();
        }));
      });
    }

    drink() {
      const m = Nest.food.mug;
      if (!Nest.food.mugReady()) return this.idle();
      this.drinkMug(m);
    }

    drinkMug(m) {
      this.eating = m;
      this.eatingFrom = m;
      const leftMinX = m.bottom() < 81 ? Nest.room.BOUNDS.stumpX : X_MIN;
      const side = (this.x <= m.x + 2.5 && m.x + 2.5 - 7.0 >= leftMinX) ? -7.0 : 7.0;
      this.approach(m.x + 2.5 + side, clamp(m.bottom(), Y_BACK, Y_FRONT), () => {
        if (!this.mugNear(m, 16, 10)) return this.gone();
        this.eating = m;
        this.eatingFrom = m;
        this.face = m.x + 2.5 >= this.x ? 1 : -1;
        const twoSips = m.level >= 2 && Nest.roll(0.65, 'twoSips');
        const wakePerSip = twoSips ? 5 : 10;
        const doSip = () => {
          if (!this.mugNear(m, 16, 10)) return this.gone();
          Nest.food.sipOnce();
          Nest.feed.eat(8);
          this.addWake(wakePerSip);
          this.cold = Math.max(0, (this.cold || 0) - 18);
        };
        const steps = [
          { img: 'reach_0', d: 0.20 },
          { img: 'sip_0', d: 0.56, sq: 1.2, fn: doSip },
          { img: 'sip_1', d: 0.58, sq: 1.2 },
        ];
        if (twoSips) {
          steps.push(
            { img: 'sip_0', d: 0.56, sq: 1.2, fn: doSip },
            { img: 'sip_1', d: 0.50, sq: 1.3 },
          );
        }
        steps.push(
          { img: 'happy_0', d: 0.55, sq: 1.5, fn: () => { this.eating = null; this.eatingFrom = null; this.emote('heart'); } },
          { img: 'sit_0', d: 0.22 },
        );
        this.play(steps);
      });
    }

    // 投喂反应
    cookieDropped(c) {
      if (!this.free() || this.full() || !this.notice('cookieNotice', 0.40, [18, 28], [8, 12])) return;
      Nest.after(rnd(0.35, 0.80), () => {
        if (!this.free() || !Nest.food.floor.includes(c) || !c.rest || c.fading) return;
        this.interrupt();
        this.eatFloor(c);
      }, this);
    }

    mugPlaced(mug) {
      if (!this.free() || !Nest.food.mugReady() || !this.mugNear(mug, 32, 14)) return;
      if (!this.notice('mugNotice', 0.35, [22, 34], [10, 16])) return;
      Nest.after(rnd(0.35, 0.75), () => {
        if (!this.free() || !this.mugNear(mug, 32, 14)) return;
        this.interrupt();
        this.drinkMug(mug);
      }, this);
    }

    platePlaced(plate) {
      if (!this.free() || this.full() || !Nest.food.plateReady(plate) || Math.abs(plate.x - this.x) > 34) return;
      if (!this.notice('plateNotice', 0.35, [22, 34], [10, 16])) return;
      Nest.after(rnd(0.40, 0.85), () => {
        if (!this.free() || !Nest.food.plateReady(plate) || Math.abs(plate.x - this.x) > 34) return;
        this.interrupt();
        this.eatPlate(plate);
      }, this);
    }

    takeCookie(x, y, accepted = false, kind = 'cookie') {
      if (Nest.mealShow && Nest.mealShow.blocksFeed()) return false;
      const m = this.mouth();
      const mealOwns = !!(Nest.mealShow && Nest.mealShow.ownsFox());
      const leafOwns = !!(Nest.leafShow && Nest.leafShow.ownsFox());
      const showOwns = mealOwns || leafOwns;
      const near = Math.hypot(x - m.x, y - m.y) <= FEED_DIST
        || (showOwns && Math.hypot(x - this.x, y - (this.y - 5)) <= 10);
      if (!near || ['held', 'fall', 'jump'].includes(this.state)) return false;
      if (this.sleepBusy()) return false;
      if (!showOwns && !this.canHandFeed()) return false;
      if (!accepted && !this.wantsCookie()) {
        if (showOwns) return false;
        if (Nest.clock >= (this.cool.refuse || 0)) {
          this.cool.refuse = Nest.clock + 2.5;
          this.refuse();
        }
        return false;
      }
      if (mealOwns) Nest.mealShow.onHandFeed();
      if (leafOwns) Nest.leafShow.cancel(false);
      this.interrupt();
      this.eating = 'hand';
      this.eatingFrom = null;
      this.face = x >= this.x ? 1 : -1;
      Nest.food.scoopToPaws(x, y, () => this.paws(), kind);
      this.play([{ img: 'reach_1', d: 0.20, sq: 1.1 }, ...this.chewCookie(kind)]);
      return true;
    }

    refuse(plate = null) {
      this.interrupt();
      const F = Nest.food;
      const p = plate || F.nearestFloorPlate(this.x, this.y, 18, 10);
      if (p) this.face = p.x + p.w / 2 >= this.x ? 1 : -1;
      this.play([
        { img: 'sit_0', d: 0.55 },
        { img: 'sit_1', d: 0.12 },
        { img: 'sit_0', d: 0.38 },
        { img: 'push_0', d: 0.15, sq: 1.5 },
        { img: 'push_0', d: 0.75, fn: () => {
          if (p && F.onFloor(p) && Math.abs(p.x + p.w / 2 - this.x) < 18) {
            F.pushPlate(this.face, 4, 0.30, p);
            Nest.fx.dust(p.x + p.w / 2, p.bottom(), 2);
          } else {
            Nest.fx.dust(this.x + 8 * this.face, this.floor, 2);
          }
        } },
        { img: 'sit_0', d: 0.25, sq: 1.0 },
        { img: 'snub', d: 0.20, sq: 1.8 },
        { img: 'snub', d: 1.30, fn: () => this.emote('dots', -5 * this.face, 0) },
        { img: 'sit_0', d: 0.90, sq: 1.2 },
      ]);
    }

    updateHover(dt) {
      const c = Nest.food.carry, m = this.mouth();
      if (!c || this.sleepBusy() || Math.hypot(c.x - m.x, c.y - m.y) > FEED_DIST) { this.hover = 0; return; }
      this.hover += dt;
      if (this.hover < 0.35 || !this.canHandFeed()) return;
      this.hover = -3;
      if (!this.wantsCookie()) {
        this.cool.refuse = Nest.clock + 2.5;
        return this.refuse();
      }
      const carried = Nest.food.takeCarry();
      this.takeCookie(carried ? carried.x : m.x, carried ? carried.y : m.y, true, carried ? carried.kind : 'cookie');
    }

    abortApproach() {
      if (this.state === 'jump' && this.jump) {
        this.task++;
        this.eating = null;
        this.eatingFrom = null;
        this.writingBook = null;
        this.usingCamera = null;
        this.then = this.guard(() => {
          if (this.onHighSpot()) this.ensureFloor(() => this.gone());
          else this.gone();
        });
        return;
      }
      this.interrupt();
      this.gone();
    }

    lostFood(it, removed = false) {
      const match = this.eating === it || (removed && this.eatingFrom === it);
      if (!match || !['act', 'hop', 'jump'].includes(this.state)) return;
      if (removed) this.lastLostFoodAt = Nest.clock;
      this.abortApproach();
    }
  }

  Nest.Fox.part(Eat);
})();
