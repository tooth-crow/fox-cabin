(() => {
  const { clamp } = Nest;
  const SPOT = Nest.room.SPOT;

  function giftReaction(fox, kind, boxIdx, fromOpen = false) {
    if (kind === 'butterfly') {
      return [
        { img: 'sit_0', d: fromOpen ? 0.25 : 0.55, fn: fromOpen ? null : () => Nest.gifts.startButterflyShow(boxIdx, fox) },
        { img: 'sit_2', d: 1.25, sq: 1.2 },
        { img: 'stretch_0', d: 0.20, sq: 2.0 },
        { img: 'stretch_0', d: 0.35, wig01: true },
        { img: 'happy_1', d: 0.40, sq: 2.6, dy: (t) => Math.sin((Math.PI * t) / 0.40) * 8.0 },
        { img: 'sit_2', d: 0.75, sq: 3.4, fn: () => Nest.fx.dust(fox.x, fox.floor, 3) },
        { img: 'sit_1', d: 0.12 },
        { img: 'sit_2', d: 0.88 },
        { img: 'groom_1', d: 1.00, sq: 1.6, fn: () => fox.emote('heart', 4 * fox.face, -2) },
        { img: 'sit_1', d: 0.12 },
        { img: 'groom_1', d: 0.68, fn: () => fox.emote('heart', 4 * fox.face, -2) },
        { img: 'sit_2', d: 0.70, sq: 1.4 },
        { img: 'sit_0', d: 0.70 },
      ];
    }
    if (kind === 'ghost') {
      return [
        { img: 'sit_0', d: fromOpen ? 0.45 : 0.75 },
        { img: 'sit_2', d: 0.60, sq: 1.2 },
        { img: 'shock_puff_0', d: 0.45, sq: 2.8, moveX: -8 * fox.face, dy: (t) => Math.sin((Math.PI * t) / 0.45) * 3.0, fn: () => {
          fox.emote('exclaimRed', 2 * fox.face, -2);
          Nest.fx.fur(fox.x - 4 * fox.face, fox.y - 9, 4);
        } },
        { img: 'shock_puff_1', d: 1.20, sq: 3.6, fn: () => Nest.fx.dust(fox.x, fox.floor, 3) },
        { img: 'shock_1', d: 0.20, sq: 1.4 },
        { img: 'shock_1', d: 0.90, fn: () => fox.emote('dots', 2 * fox.face, 0) },
        { img: 'sit_0', d: 0.35, sq: 1.0 },
        { img: 'sit_2', d: 0.10, sq: 1.2 },
        { img: 'sit_2', d: 1.15, fn: () => fox.emote('question', 3 * fox.face, -2) },
      ];
    }
    return [{ img: 'sit_2', d: 1.35, sq: 1.2 }];
  }

  class Play {
    init() {
      this.openedGiftBox = -1;
      this.watchingGiftBox = -1;
      this.giftSeq = 0;
    }

    stop() {
      const watchIdx = this.watchingGiftBox;
      this.watchingGiftBox = -1;
      Nest.giftShows.onFoxInterrupted();
      Nest.cabinetShow.onFoxInterrupted();
      if (watchIdx >= 0) Nest.gifts.cancelButterflyShow(watchIdx);
      if (this.openedGiftBox >= 0) {
        const idx = this.openedGiftBox;
        this.openedGiftBox = -1;
        Nest.gifts.cancelButterflyShow(idx);
        Nest.gifts.close(idx, true);
      }
    }

    // 拆礼物
    watchInteractiveGift(boxIdx, box, kind) {
      this.face = box.x + box.w / 2 >= this.x ? 1 : -1;
      this.watchingGiftBox = boxIdx;
      const steps = [
        { img: 'sit_0', d: 0.45 },
        { img: 'sit_2', d: 0.40, sq: 0.8 },
      ];
      if (kind === 'cat') {
        steps.push({ img: 'sit_2', d: 1.20, fn: () => this.emote('question', 3 * this.face, -1) });
      }
      steps.push(
        { img: 'sit_2', d: 2.40 },
        { img: 'sit_1', d: 0.14 },
        { img: 'sit_2', d: 2.60 },
        { img: 'sit_1', d: 0.14 },
        { img: 'sit_2', d: 3.00 },
      );
      this.play(steps, () => { this.watchingGiftBox = -1; });
    }

    watchOpenGift(boxIdx, box, kind) {
      if (Nest.gifts.INTERACTIVE_KINDS.includes(kind)) {
        return this.watchInteractiveGift(boxIdx, box, kind);
      }
      this.face = box.x + box.w / 2 >= this.x ? 1 : -1;
      this.watchingGiftBox = boxIdx;
      Nest.gifts.keepOpen(kind === 'butterfly' ? 9.0 : kind === 'ghost' ? 6.5 : 3.2, boxIdx);
      const lead = (kind === 'butterfly' || kind === 'ghost') ? [] : [{ img: 'sit_0', d: 0.25 }];
      this.play([
        ...lead,
        ...giftReaction(this, kind, boxIdx, false),
        { img: 'sit_0', d: 0.35 },
      ], () => { this.watchingGiftBox = -1; });
    }

    openGift() {
      const boxes = Nest.gifts.BOXES;
      const boxIdx = Nest.forced('giftBox', () => Math.floor(Math.random() * boxes.length));
      const box = boxes[boxIdx];
      const kind = Nest.pick(Nest.gifts.ITEMS, 'gift');
      const interactive = Nest.gifts.INTERACTIVE_KINDS.includes(kind);
      const anc = interactive ? Nest.giftShows.anchorFor(box, kind) : null;
      const tx = anc ? anc.standX : clamp(box.x - 8, 74, 102);
      const ty = anc ? anc.standY : 71;

      this.goTo(tx, ty, this.guard(() => {
        const opened = Nest.gifts.current();
        if (opened && opened.boxIdx === boxIdx) return this.watchOpenGift(boxIdx, box, opened.kind);
        this.face = 1;
        if (interactive) {
          this.play([
            { img: 'sit_0', d: 0.22 },
            { img: 'reach_0', d: 0.20 },
            { img: 'reach_1', d: 0.28, sq: 1.8, fn: () => {
              const live = Nest.gifts.current();
              if (live && live.boxIdx === boxIdx) return this.watchInteractiveGift(boxIdx, box, live.kind);
              this.openedGiftBox = -1;
              this.watchingGiftBox = boxIdx;
              Nest.gifts.open(boxIdx, kind, 0);
            } },
          ], this.guard(() => {
            if (Nest.gifts.isOpen(boxIdx)) this.watchInteractiveGift(boxIdx, box, kind);
          }));
          return;
        }
        const closeSteps = kind === 'ghost'
          ? [{ img: 'sit_0', d: 0.90, fn: () => { this.openedGiftBox = -1; this.watchingGiftBox = -1; Nest.gifts.close(boxIdx, true); } }]
          : [
            { img: 'reach_0', d: kind === 'butterfly' ? 0.40 : 0.28, sq: 1.1, fn: () => { this.openedGiftBox = -1; this.watchingGiftBox = -1; Nest.gifts.close(boxIdx, true); } },
            { img: 'sit_0', d: kind === 'butterfly' ? 0.40 : 0.22 },
          ];
        this.play([
          { img: 'sit_0', d: 0.22 },
          { img: 'reach_0', d: 0.20 },
          { img: 'reach_1', d: 0.30, sq: 1.8, fn: () => {
            const live = Nest.gifts.current();
            if (live && live.boxIdx === boxIdx) return this.watchOpenGift(boxIdx, box, live.kind);
            this.openedGiftBox = boxIdx;
            this.watchingGiftBox = boxIdx;
            Nest.gifts.open(boxIdx, kind);
            if (kind === 'butterfly') Nest.gifts.startButterflyShow(boxIdx, this);
          } },
          ...giftReaction(this, kind, boxIdx, true),
          ...closeSteps,
        ]);
      }));
    }

    giftOpened(boxIdx) {
      if (this.watchingGiftBox >= 0 && this.watchingGiftBox !== boxIdx) {
        this.openedGiftBox = -1;
        this.watchingGiftBox = -1;
        if (this.state === 'act') { this.interrupt(); this.idle(0.3); }
      }
      if (!this.free() || this.inBurst('gift', 12) || Nest.clock < (this.cool.giftNotice || 0)) return;
      const seq = ++this.giftSeq;
      Nest.after(0.55, () => {
        if (seq !== this.giftSeq || !this.free()) return;
        const cur = Nest.gifts.current();
        if (!cur || cur.showActive) { this.bursts.gift = 0; return; }
        if (!this.notice('giftNotice', 0.30, [24, 38])) return;
        this.reactToGift(cur);
      }, this);
    }

    reactToGift(cur) {
      const { box, boxIdx, kind } = cur;
      const interactive = Nest.gifts.INTERACTIVE_KINDS.includes(kind);
      const dist = Math.hypot(box.x + box.w / 2 - this.x, box.y + box.h - this.y);
      if (dist > 32) return this.glanceAt(box.x + box.w / 2);
      if (!interactive && Nest.roll(0.50, 'giftStay')) {
        if (Nest.roll(0.50, 'giftWatch')) {
          this.interrupt();
          return this.watchOpenGift(boxIdx, box, kind);
        }
        return this.glanceAt(box.x + box.w / 2);
      }
      this.interrupt();
      if (!interactive) Nest.gifts.keepOpen(4.2, boxIdx);
      const anc = interactive ? Nest.giftShows.anchorFor(box, kind) : null;
      const tx = anc ? anc.standX : clamp(box.x - 8, 74, 102);
      const ty = anc ? anc.standY : 71;
      this.goTo(tx, ty, this.guard(() => {
        if (!Nest.gifts.isOpen(boxIdx)) return this.idle(0.3);
        const live = Nest.gifts.current();
        if (!live || live.showActive) return;
        this.watchOpenGift(boxIdx, box, live.boxIdx === boxIdx ? live.kind : kind);
      }));
    }

    giftClosed(boxIdx) {
      if (this.watchingGiftBox !== boxIdx && this.openedGiftBox !== boxIdx) return;
      if (Nest.giftShows.isActive()) return;
      this.openedGiftBox = -1;
      this.watchingGiftBox = -1;
      if (this.state === 'act') {
        this.interrupt();
        this.play([{ img: 'sit_0', d: 0.25 }]);
      }
    }

    // 跳窗台
    perchWindow() {
      if (Nest.room.curt !== 'open') return this.peek();
      if (!Nest.room.isHome() && Nest.gramo.isOnStump()) {
        this.goTo(46, 74, this.guard(() => {
          if (Nest.room.curt !== 'open') return this.peek();
          this.face = -1;
          this.play([
            { img: 'sit_0', d: 0.25 },
            { img: 'sit_2', d: 0.65 },
            { img: 'drowsy_2', d: 0.22, sq: 1.8 },
          ], this.guard(() => {
            this.jumpTo(35, 42, { dur: 0.50, h: 11.0, pose: 'happy_1', keepFace: true }, this.guard(() => {
              if (Nest.room.curt !== 'open') return this.ensureFloor(() => this.idle(0.3));
              this.face = -1;
              const wasPlaying = Nest.gramo.isPlaying();
              const steps = [
                { img: 'sit_0', d: 0.48 },
                { img: 'sit_2', d: 0.70, fn: () => { if (Nest.gramo.isOnStump()) Nest.gramo.setPlaying(true); } },
                { img: 'hum_0', d: 0.50, fn: () => this.emote('starGold', -4, -1) },
              ];
              for (let i = 0; i < 6; i++) {
                steps.push({ img: i % 2 === 0 ? 'hum_1' : 'hum_0', d: 0.50 });
              }
              steps.push({ img: 'sit_0', d: 0.45, fn: () => { if (!wasPlaying && Nest.gramo.isPlaced()) Nest.gramo.setPlaying(false); } });
              this.play(steps, this.guard(() => {
                this.ensureFloor(() => this.idle(0.4));
              }));
            }));
          }));
        }));
        return;
      }
      this.goTo(41, 72, this.guard(() => {
        if (Nest.room.curt !== 'open') return this.peek();
        this.face = -1;
        const onSill = this.guard(() => {
          if (Nest.room.curt !== 'open') return this.ensureFloor(() => this.idle(0.3));
          this.face = 1;
          this.play([
            { img: 'sit_0', d: 0.55 },
            { img: 'sit_2', d: 1.10 },
            { img: 'sit_1', d: 0.16 },
            { img: 'sit_0', d: 0.65 },
          ], this.guard(() => {
            this.ensureFloor(() => this.idle(0.4));
          }));
        });
        if (Nest.room.isHome()) {
          this.play([{ img: 'sit_0', d: 0.28 }], this.guard(() => {
            this.jumpTo(SPOT.winSill.x, SPOT.winSill.y, { dur: 0.56, h: 16.0 }, onSill);
          }));
          return;
        }
        this.play([{ img: 'sit_0', d: 0.28 }], this.guard(() => {
          this.jumpTo(SPOT.stumpTop.x, SPOT.stumpTop.y, { dur: 0.44, h: 9.0 }, this.guard(() => {
            this.play([{ img: 'sit_0', d: 0.45 }], this.guard(() => {
              this.jumpTo(SPOT.winSill.x, SPOT.winSill.y, { dur: 0.46, h: 9.0 }, onSill);
            }));
          }));
        }));
      }));
    }

    // 换围巾
    swapScarf() {
      this.goTo(SPOT.stumpEntry.x, SPOT.stumpEntry.y, this.guard(() => {
        this.jumpTo(SPOT.bed.x, SPOT.bed.y, { dur: 0.40, h: 6.5 }, this.guard(() => {
          this.face = 1;
          this.play([
            { img: 'sniff_0', d: 0.45 },
            { img: 'sniff_1', d: 0.45, sq: 1.2 },
            { img: 'reach_0', d: 0.25 },
            { img: 'reach_1', d: 0.35, sq: 1.8, fn: () => {
              Nest.scarf.swap();
              Nest.fx.flutter(this.x, this.y - 7, 'petal', 3);
            } },
            { img: 'happy_0', d: 0.55, sq: 1.6, fn: () => this.emote('heart') },
          ], this.guard(() => {
            this.jumpTo(SPOT.stumpEntry.x, SPOT.stumpEntry.y, { dur: 0.42, h: 7.5 }, this.guard(() => {
              this.play([
                { img: 'happy_1', d: 0.40, dy: (t) => Math.sin((Math.PI * t) / 0.40) * 4.0 },
                { img: 'sit_2', d: 0.55, sq: 1.4 },
                { img: 'sit_0', d: 0.20 },
              ]);
            }));
          }));
        }));
      }));
    }

    stumpScarfChanged() {
      if (!this.free() || this.inBurst('scarf', 10)) return;
      if (this.notice('scarfNotice', 0.28, [22, 34])) {
        this.interrupt();
        this.swapScarf();
      } else {
        this.glanceAt(SPOT.bed.x);
      }
    }

    // 扑松针
    chaseNeedle() {
      const tx = Nest.rnd(82, 92);
      this.goTo(tx, 72, this.guard(() => {
        this.face = 1;
        const n = Nest.ambient.spawnChaseNeedle(this.x + 7, 44, 6.67);
        let hit = false;
        this.play([
          { img: 'sit_2', d: 1.20 },
          { img: 'stretch_0', d: 0.20, sq: 1.8 },
          { img: 'stretch_0', d: 0.35, wig01: true },
          {
            img: 'happy_1', d: 0.40, moveX: 8 * this.face,
            dy: (t) => Math.sin((Math.PI * t) / 0.40) * 7.0,
            onStep: (st) => {
              if (!hit && st >= 0.20) {
                hit = true;
                Nest.ambient.scatter(n, null, null, this.floor);
              }
            },
          },
          { img: 'happy_0', d: 0.45, sq: 2.8, fn: () => Nest.fx.dust(this.x, this.floor, 3) },
          { img: 'sniff_2', d: 0.20, sq: 1.0 },
          { img: 'sniff_2', d: 0.90, fn: () => this.emote('question', 3 * this.face, 0) },
          { img: 'sit_0', d: 0.60, sq: 0.9 },
        ]);
      }));
    }
  }

  Nest.Fox.part(Play);
})();

// 物件互动
(() => {
  const { clamp } = Nest;

  class Toys {
    init() {
      this.writingBook = null;
      this.usingCamera = null;
      this.curioReacting = false;
      this.curioSeq = 0;
    }

    stop() {
      this.writingBook = null;
      this.usingCamera = null;
      this.curioReacting = false;
    }

    canCurioReact() {
      if (this.sleepBusy() || this.eating || this.onHighSpot()) return false;
      if (['held', 'fall', 'jump'].includes(this.state)) return false;
      if (this.openedGiftBox >= 0 || this.watchingGiftBox >= 0) return false;
      if (Nest.eggs.isFading() || Nest.foxShowBusy()) return false;
      return true;
    }

    // 摆收反应
    curioReact(id, placed) {
      if (!placed && Nest.clock - (this.lastLostFoodAt || -99) < 0.30 && ['cocoa', 'cookie', 'lemoncake', 'pudding'].includes(id)) return;
      if (!this.canCurioReact()) return;
      const target = id === 'gramo' ? Nest.gramo.item
        : id === 'book' ? Nest.book.item
        : id === 'camera' ? Nest.camera.item
        : id.startsWith('plant_') ? Nest.plants.getItem(id)
        : id === 'cocoa' ? Nest.food.mug
        : Nest.food.plateByKind(id);
      if (!target) return;
      if (id.startsWith('plant_') && !Nest.room.isHome()) return;
      const snap = { x: target.x, y: target.y, w: target.w, h: target.h, bottom: target.bottom() };
      const seq = ++this.curioSeq;

      if (this.curioReacting) {
        this.interrupt();
        this.idle(0.25);
      }
      Nest.after(0.18, () => {
        if (seq !== this.curioSeq || !this.canCurioReact()) return;
        this.interrupt();
        this.curioReacting = true;
        const { X_MIN, X_MAX, Y_BACK, Y_FRONT } = Nest.Fox.AREA;
        const elevated = snap.bottom < Y_BACK - 2;
        const cx = snap.x + snap.w / 2;

        if (!placed) {
          const tx = elevated
            ? clamp(cx - 2, X_MIN, X_MAX)
            : clamp(snap.x - 4 >= X_MIN ? snap.x - 4 : snap.x + snap.w + 4, X_MIN, X_MAX);
          const ty = elevated ? 74 : clamp(snap.bottom, Y_BACK, Y_FRONT);
          this.face = cx >= this.x ? 1 : -1;
          this.play([
            { img: 'ear_0', d: 0.25 },
            { img: 'sit_0', d: 0.35 },
          ], this.guard(() => {
            this.approach(tx, ty, () => {
              this.curioReacting = true;
              this.face = cx >= this.x ? 1 : -1;
              const backX = clamp(this.x - this.face * 16, X_MIN, X_MAX);
              this.play([
                { img: 'sit_0', d: 0.20, sq: 1.0 },
                { img: 'sniff_0', d: 0.30 },
                { img: 'sniff_2', d: 0.50 },
                { img: 'sniff_0', d: 0.30 },
                { img: 'sniff_2', d: 0.50 },
                { img: 'sit_0', d: 0.90, sq: 0.6, fn: () => this.emote('question', 2 * this.face, -1) },
                { img: 'sit_1', d: 0.14 },
                { img: 'sit_0', d: 0.30 },
                { img: 'sit_0', d: 0.45, fn: () => { this.face = -this.face; } },
              ], this.guard(() => {
                this.approach(backX, ty, () => {
                  this.play([{ img: 'sit_0', d: 0.55, sq: 0.8 }], () => { this.curioReacting = false; });
                });
              }));
            });
          }));
          return;
        }

        if (elevated || ['cookie', 'lemoncake', 'pudding', 'cocoa'].includes(id)) {
          const onFloor = !elevated;
          const tx = onFloor
            ? clamp(snap.x - 7 >= X_MIN ? snap.x - 7 : snap.x + snap.w + 7, X_MIN, X_MAX)
            : clamp(cx - 4, X_MIN, X_MAX);
          const ty = onFloor ? clamp(snap.bottom, Y_BACK, Y_FRONT) : 80;
          this.face = cx >= this.x ? 1 : -1;
          this.play([
            { img: 'ear_0', d: 0.25 },
            { img: 'sit_2', d: 0.50 },
          ], this.guard(() => {
            this.approach(tx, ty, () => {
              this.curioReacting = true;
              this.face = cx >= this.x ? 1 : -1;
              this.play([
                { img: 'sit_2', d: 0.30, sq: 1.0 },
                { img: 'reach_0', d: 0.35 },
                { img: 'reach_1', d: 0.60 },
                { img: 'reach_0', d: 0.25 },
                { img: 'reach_1', d: 0.70 },
                { img: 'happy_0', d: 0.90, sq: 1.2, fn: () => this.emote('heart', 3 * this.face, -1) },
                { img: 'sit_2', d: 0.70 },
                { img: 'sit_0', d: 0.50 },
              ], () => { this.curioReacting = false; });
            });
          }));
          return;
        }

        if (id === 'gramo') {
          const leftOk = snap.x - 9 >= X_MIN;
          const tx = clamp(leftOk ? snap.x - 9 : snap.x + snap.w + 9, X_MIN, X_MAX);
          const ty = clamp(snap.bottom, Y_BACK, Y_FRONT);
          this.face = cx >= this.x ? 1 : -1;
          const wasPlaying = Nest.gramo.isPlaying();
          this.play([
            { img: 'sit_0', d: 0.20 },
            { img: 'shock_0', d: 0.24, moveX: -2 * this.face, dy: (t) => Math.sin((Math.PI * t) / 0.24) * 5, fn: () => this.emote('exclaim', 0, -2) },
            { img: 'shock_1', d: 0.40, sq: 1.8 },
            { img: 'sit_0', d: 0.35, sq: 0.6 },
          ], this.guard(() => {
            this.approach(tx, ty, () => {
              this.curioReacting = true;
              this.face = cx >= this.x ? 1 : -1;
              const steps = [
                { img: 'sit_0', d: 0.20, sq: 1.0 },
                { img: 'sniff_0', d: 0.30 },
                { img: 'sniff_2', d: 0.50 },
                { img: 'ear_0', d: 0.20, fn: () => { if (Nest.gramo.isPlaced()) Nest.gramo.setPlaying(true); } },
              ];
              for (let i = 0; i < 4; i++) {
                steps.push({ img: 'hum_0', d: 0.50 }, { img: 'hum_1', d: 0.50 });
              }
              steps.push(
                { img: 'happy_0', d: 0.80, sq: 1.2, fn: () => this.emote('heart', 2 * this.face, -1) },
                { img: 'sit_0', d: 0.60, fn: () => { if (!wasPlaying) Nest.gramo.setPlaying(false); } },
              );
              this.play(steps, () => { this.curioReacting = false; });
            });
          }));
          return;
        }

        if (id === 'book') {
          const leftOk = snap.x - 9 >= X_MIN;
          const tx = clamp(leftOk ? snap.x - 9 : snap.x + snap.w + 9, X_MIN, X_MAX);
          const ty = clamp(snap.bottom, Y_BACK, Y_FRONT);
          this.face = cx >= this.x ? 1 : -1;
          this.play([
            { img: 'ear_0', d: 0.25 },
            { img: 'sit_0', d: 0.25 },
          ], this.guard(() => {
            this.approach(tx, ty, () => {
              this.curioReacting = true;
              this.face = cx >= this.x ? 1 : -1;
              this.play([
                { img: 'sit_0', d: 0.20, sq: 1.0 },
                { img: 'sniff_0', d: 0.30 },
                { img: 'sniff_2', d: 0.50 },
                { img: 'push_1', d: 0.28, fn: () => { if (Nest.book.isPlaced()) Nest.book.item.hop = 0.12; } },
                { img: 'sit_0', d: 0.18 },
                { img: 'push_1', d: 0.28, fn: () => { if (Nest.book.isPlaced()) Nest.book.openBook(true); } },
                { img: 'sit_0', d: 0.40 },
                { img: 'happy_0', d: 0.90, sq: 1.2, fn: () => this.emote('heart', 3 * this.face, -1) },
                { img: 'sit_2', d: 0.70 },
                { img: 'sit_1', d: 0.14 },
                { img: 'sit_0', d: 0.90 },
              ], () => { this.curioReacting = false; });
            });
          }));
          return;
        }

        if (id === 'camera') {
          const leftOk = snap.x - 10 >= X_MIN;
          const tx = clamp(leftOk ? snap.x - 10 : snap.x + snap.w + 10, X_MIN, X_MAX);
          const ty = clamp(snap.bottom, Y_BACK, Y_FRONT);
          this.face = cx >= this.x ? 1 : -1;
          this.play([
            { img: 'ear_0', d: 0.25 },
            { img: 'sit_0', d: 0.20 },
          ], this.guard(() => {
            this.approach(tx, ty, () => {
              this.curioReacting = true;
              this.face = cx >= this.x ? 1 : -1;
              this.play([
                { img: 'sniff_2', d: 0.50, sq: 1.0 },
                { img: 'sit_0', d: 0.30 },
                { img: 'groom_2', d: 0.25 },
                { img: 'groom_1', d: 0.25 },
                { img: 'groom_2', d: 0.25 },
                { img: 'snub', d: 0.60, sq: 1.0 },
                { img: 'snub', d: 0.30, fn: () => { if (Nest.camera.ready()) Nest.camera.snap('fox'); } },
                { img: 'sit_1', d: 0.14 },
                { img: 'sit_0', d: 0.14 },
                { img: 'sit_1', d: 0.14 },
                { img: 'happy_1', d: 0.34, dy: (t) => Math.sin((Math.PI * t) / 0.34) * 4 },
                { img: 'happy_0', d: 0.90, sq: 1.4, fn: () => this.emote('heart', 3 * this.face, -1) },
                { img: 'sit_0', d: 0.70 },
              ], () => { this.curioReacting = false; });
            });
          }));
          return;
        }

        if (id.startsWith('plant_')) {
          const leftOk = snap.x - 8 >= X_MIN;
          const tx = clamp(leftOk ? snap.x - 6 : snap.x + snap.w + 6, X_MIN, X_MAX);
          const ty = clamp(snap.bottom, Y_BACK, Y_FRONT);
          this.face = cx >= this.x ? 1 : -1;
          this.play([
            { img: 'ear_0', d: 0.24 },
            { img: 'sit_2', d: 0.42 },
          ], this.guard(() => {
            this.approach(tx, ty, () => {
              this.curioReacting = true;
              this.face = cx >= this.x ? 1 : -1;
              this.play([
                { img: 'sit_0', d: 0.24 },
                { img: 'sniff_0', d: 0.26 },
                { img: 'sniff_2', d: 0.55 },
                { img: 'happy_0', d: 0.80, sq: 1.0 },
                { img: 'sit_0', d: 0.35 },
              ], () => { this.curioReacting = false; });
            });
          }));
          return;
        }

        this.curioReacting = false;
      }, this);
    }

    // 写笔记本
    canStickNote() {
      if (!Nest.room.isHome() || !Nest.notes.canStickToday()) return false;
      if (!Nest.book.ready()) return false;
      if (this.sleepBusy() || this.eating || Nest.foxShowBusy()) return false;
      return true;
    }

    stickNote() {
      const B = Nest.book;
      if (!Nest.room.isHome() || !B.ready()) return this.idle();
      const it = B.item;
      const leftOk = it.x - 8 >= 14;
      const tx = leftOk ? it.x - 8 : Math.min(104, it.x + 16);
      const ty = clamp(it.bottom(), 72, 82);
      this.writingBook = it;
      this.approach(tx, ty, () => {
        if (!Nest.room.isHome() || !B.ready()) return this.gone();
        this.face = leftOk ? 1 : -1;
        if (!it.open) {
          this.play([
            { img: 'reach_0', d: 0.24 },
            { img: 'reach_1', d: 0.28, sq: 1.4, fn: () => { if (B.ready()) B.openBook(false); } },
          ], this.guard(() => {
            this.writingBook = null;
            if (!Nest.stickShow.start(this)) this.idle();
          }));
          return;
        }
        this.writingBook = null;
        if (!Nest.stickShow.start(this)) this.idle();
      });
    }

    writeNotebook() {
      const B = Nest.book;
      if (!B.ready()) return this.idle();
      if (this.canStickNote() && Nest.roll(0.30, 'stickNote')) {
        return this.stickNote();
      }
      const it = B.item;
      const leftOk = it.x - 7 >= Nest.Fox.AREA.X_MIN;
      const tx = leftOk ? it.x - 5.2 : it.x + it.w + 5.2;
      const ty = clamp(it.bottom(), Nest.Fox.AREA.Y_BACK, Nest.Fox.AREA.Y_FRONT);
      this.writingBook = it;
      this.approach(tx, ty, () => {
        if (!B.ready() || Math.hypot(it.x + 4 - this.x, it.bottom() - this.y) > 18) return this.gone();
        this.writingBook = it;
        this.face = it.x + 4 >= this.x ? 1 : -1;
        const steps = [];
        if (!it.open) {
          steps.push(
            { img: 'reach_0', d: 0.24 },
            { img: 'reach_1', d: 0.28, sq: 1.4, fn: () => { if (B.ready()) B.openBook(); else this.gone(); } },
          );
        }
        const closeAfter = Nest.roll(0.45, 'closeBook');
        steps.push(
          { img: 'sit_2', d: 0.42 },
          { img: 'write_0', d: 0.36, sq: 0.8 },
          { img: 'write_1', d: 0.38, sq: 1.0 },
          { img: 'write_0', d: 0.34 },
          { img: 'write_1', d: 0.40, sq: 1.0, fn: () => this.emote('dots') },
          { img: 'write_0', d: 0.32 },
          { img: 'write_1', d: 0.38, sq: 1.0 },
          { img: 'happy_0', d: 0.65, sq: 1.5, fn: () => this.emote('heart') },
        );
        if (closeAfter) {
          steps.push({ img: 'reach_1', d: 0.28, sq: 1.1, fn: () => { if (B.ready()) B.closeBook(); } });
        }
        steps.push({ img: 'sit_0', d: 0.22, fn: () => { this.writingBook = null; } });
        this.play(steps, () => { this.writingBook = null; });
      });
    }

    bookNoticed(it) {
      if (!this.free() || !Nest.book.ready() || Math.hypot(it.x + 4 - this.x, it.bottom() - this.y) > 48) return;
      if (!this.notice('bookNotice', 0.30, [22, 34], [8, 12])) return;
      Nest.after(0.45, () => {
        if (!this.free() || !Nest.book.ready()) return;
        this.interrupt();
        this.writeNotebook();
      }, this);
    }

    lostBook(it) {
      if (this.writingBook !== it || !['act', 'hop', 'jump'].includes(this.state)) return;
      this.abortApproach();
    }

    // 玩相机
    playCamera() {
      const C = Nest.camera;
      if (!C.ready()) return this.idle();
      const it = C.item;
      const leftOk = it.x - 8 >= Nest.Fox.AREA.X_MIN;
      const tx = leftOk ? it.x - 6.0 : it.x + it.w + 6.0;
      const ty = clamp(it.bottom(), Nest.Fox.AREA.Y_BACK, Nest.Fox.AREA.Y_FRONT);
      this.usingCamera = it;
      this.approach(tx, ty, () => {
        if (!C.ready() || Math.hypot(it.x + 4 - this.x, it.bottom() - this.y) > 18) return this.gone();
        this.usingCamera = it;
        this.face = it.x + 4 >= this.x ? 1 : -1;
        this.play([
          { img: 'sniff_0', d: 0.40 },
          { img: 'sit_2', d: 0.38, sq: 1.0 },
          { img: 'reach_0', d: 0.22 },
          { img: 'push_1', d: 0.06, sq: 1.5 },
          { img: 'push_1', d: 0.28, fn: () => { if (C.ready()) C.snap('fox'); else this.gone(); } },
          { img: 'sit_1', d: 0.22, fn: () => this.emote('starPale', 0, 1) },
          { img: 'sit_0', d: 0.10 },
          { img: 'sit_1', d: 0.12 },
          { img: 'sit_2', d: 0.25 },
          { img: 'sniff_1', d: 0.90, sq: 1.0 },
          { img: 'happy_0', d: 0.75, sq: 1.8, fn: () => this.emote('starGold', 1 * this.face, -2) },
          { img: 'sit_0', d: 0.50, fn: () => { this.usingCamera = null; } },
        ], () => { this.usingCamera = null; });
      });
    }

    cameraSnapped(it, by) {
      if (by !== 'user' || !this.free() || !this.notice('camSnapNotice', 0.40, [12, 18], [6, 10])) return;
      this.interrupt();
      this.face = it.x + 4 >= this.x ? 1 : -1;
      const high = it.bottom() < 64;
      const pose = high ? 'sniff_1' : Nest.pick([['sit_2', 2], ['happy_0', 2]]);
      this.play([
        { img: pose, d: 0.55, sq: 1.4, fn: () => this.emote('star') },
        { img: 'happy_0', d: 0.70, sq: 1.4, fn: () => this.emote('heart') },
        { img: 'sit_0', d: 0.22 },
      ]);
    }

    cameraNoticed(it) {
      if (!this.free() || !Nest.camera.ready() || Math.hypot(it.x + 4 - this.x, it.bottom() - this.y) > 48) return;
      if (!this.notice('camNotice', 0.30, [22, 34], [8, 12])) return;
      Nest.after(0.45, () => {
        if (!this.free() || !Nest.camera.ready()) return;
        this.interrupt();
        this.playCamera();
      }, this);
    }

    lostCamera(it) {
      if (this.usingCamera !== it || !['act', 'hop', 'jump'].includes(this.state)) return;
      this.abortApproach();
    }

    // 看盆栽
    plantNoticed(it) {
      if (!Nest.room.isHome() || !this.free() || !it || it.state !== 'rest') return;
      const cx = it.x + it.w / 2;
      if (Math.hypot(cx - this.x, it.bottom() - this.y) > 42) return;
      if (!this.notice('plantNotice', 1.0, [4, 7], [2, 4])) return;
      this.interrupt();
      this.face = cx >= this.x ? 1 : -1;
      const { X_MIN, X_MAX, Y_BACK, Y_FRONT } = Nest.Fox.AREA;
      const side = this.x <= cx ? -(it.w / 2 + 5) : (it.w / 2 + 5);
      const tx = clamp(cx + side, X_MIN, X_MAX);
      const ty = clamp(it.bottom(), Y_BACK, Y_FRONT);
      this.play([
        { img: 'ear_0', d: 0.24 },
        { img: 'sit_2', d: 0.45 },
      ], this.guard(() => {
        if (!Nest.room.isHome() || it.state !== 'rest') return this.idle(0.3);
        this.approach(tx, ty, () => {
          if (!Nest.room.isHome() || it.state !== 'rest') return this.idle(0.3);
          this.face = cx >= this.x ? 1 : -1;
          const awayX = clamp(this.x - this.face * 10, X_MIN, X_MAX);
          this.play([
            { img: 'sit_0', d: 0.24 },
            { img: 'sniff_0', d: 0.26 },
            { img: 'sniff_2', d: 0.55 },
            { img: 'happy_0', d: 0.80, sq: 1.0 },
          ], this.guard(() => {
            this.approach(awayX, ty, () => this.idle(0.6));
          }));
        });
      }));
    }
  }

  Nest.Fox.part(Toys);
})();
