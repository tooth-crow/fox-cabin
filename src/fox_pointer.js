(() => {
  const { clamp, rnd, kickSpring: kick } = Nest;
  const PI = Math.PI;

  const NEAR_DIST = 36;
  const LEAVE_DIST = 48;

  const GREET_SEQ = [
    { t0: 0.00, d: 0.20, pose: 'ear_0',   sq: 0 },
    { t0: 0.20, d: 0.25, pose: 'sit_0',   sq: 0 },
    { t0: 0.45, d: 0.65, pose: 'look',    sq: 0.06 },
    { t0: 1.10, d: 0.20, pose: 'sit_1',   sq: 0.16 },
    { t0: 1.30, d: 0.34, pose: 'happy_1', sq: 0, hop: 5 },
    { t0: 1.64, d: 0.24, pose: 'happy_0', sq: 0.20 },
    { t0: 1.88, d: 0.34, pose: 'happy_1', sq: 0, hop: 5 },
    { t0: 2.22, d: 0.88, pose: 'happy_0', sq: 0.20, starAt: 2.30 },
    { t0: 3.10, d: 0.40, pose: 'sit_0',   sq: 0.03 },
  ];
  const GREET_DUR = 3.50;

  const SNIFF_SEQ = [
    { t0: 0.00, d: 0.25, pose: 'sniff_0', sq: 0 },
    { t0: 0.25, d: 0.45, pose: 'sniff_2', sq: 0, starAt: 0.40 },
    { t0: 0.70, d: 0.20, pose: 'sniff_0', sq: 0 },
    { t0: 0.90, d: 0.45, pose: 'sniff_2', sq: 0 },
    { t0: 1.35, d: 0.25, pose: 'sit_0',   sq: 0.05 },
  ];
  const SNIFF_DUR = 1.60;

  let st = null;
  let greetCoolUntil = -999;
  let sniffCoolUntil = -999;
  let snubCoolUntil = -999;

  function canUseFox(fox) {
    if (!fox || fox.state !== 'idle') return false;
    if (fox.sleepBusy() || fox.dozy() || fox.shivering || fox.eating || fox.writingBook || fox.usingCamera) return false;
    if (fox.onHighSpot() || fox.inHollow()) return false;
    if (Nest.foxShowBusy() || Nest.catFind.isActive()) return false;
    const H = Nest.hand;
    if (H.holding || H.pending || H.press) return false;
    return true;
  }

  function clear() {
    if (!st) return;
    const fox = Nest.fox;
    if (fox && fox.state === 'idle') {
      fox.lift = 0;
    }
    st = null;
  }

  function spawnFx(name, x, y, dur, rise = 5) {
    if (!st) return;
    st.fx.push({ name, x, y, t: 0, dur, rise });
  }

  function startMode(mode, fox) {
    if (!st) {
      st = {
        mode,
        t: 0,
        idx: -1,
        pose: 'sit_0',
        lift: 0,
        sp: { sq: 0, v: 0 },
        petCycle: -1,
        petStarAt: 0,
        snubRecover: -1,
        starFired: false,
        fx: [],
      };
    } else {
      st.mode = mode;
      st.t = 0;
      st.idx = -1;
      st.lift = 0;
      st.starFired = false;
      st.petCycle = -1;
      st.petStarAt = 0;
      st.snubRecover = -1;
    }
    if (fox) fox.wait = Math.max(fox.wait || 0, 0.8);
  }

  function stepSeq(seq, dur, fox, starOff) {
    let idx = 0;
    for (let i = 0; i < seq.length; i++) {
      if (seq[i].t0 <= st.t + 1e-6) idx = i;
      else break;
    }
    const cur = seq[idx];
    if (idx !== st.idx) {
      st.idx = idx;
      if (cur.sq) kick(st.sp, cur.sq);
    }
    const u = cur.d > 0 ? clamp((st.t - cur.t0) / cur.d, 0, 1) : 1;
    st.pose = cur.pose;
    st.lift = cur.hop ? Math.round(cur.hop * Math.sin(PI * u)) : 0;
    if (cur.starAt != null && !st.starFired && st.t >= cur.starAt) {
      st.starFired = true;
      spawnFx('star_gold', fox.x + starOff[0] * fox.face, fox.y + starOff[1], 0.50, starOff[2]);
    }
    return st.t >= dur;
  }

  function update(dt) {
    const fox = Nest.fox;
    const P = Nest.pointer;
    if (!canUseFox(fox)) {
      clear();
      return;
    }

    const inRoom = P.inRoomNow();
    const px = P.x;
    const py = P.y;
    const fx = fox.x;
    const fy = fox.y;
    const dist = inRoom ? Math.hypot(px - fx, py - (fy - 8)) : 999;
    const mot = P.recentMotion(0.60);
    const still = P.stillSec();

    if (!st) {
      if (!inRoom || dist > NEAR_DIST) return;
      if (mot.reversals >= 3 && mot.distX >= 28 && Nest.clock >= snubCoolUntil) {
        fox.face = px >= fx ? 1 : -1;
        startMode('snub', fox);
        return;
      }
      if (still >= 0.22) {
        fox.face = px >= fx ? 1 : -1;
        if (Nest.clock >= greetCoolUntil) {
          const cool = Nest.force.foxGreetCool != null ? Nest.force.foxGreetCool : rnd(180, 300);
          greetCoolUntil = Nest.clock + cool;
          startMode('greet', fox);
        } else {
          startMode('watch', fox);
          st.pose = 'look';
          kick(st.sp, 0.05);
        }
      }
      return;
    }

    fox.wait = Math.max(fox.wait || 0, 0.8);
    let rem = Math.max(0, dt);
    while (rem > 0) {
      const s = Math.min(0.05, rem);
      rem -= s;
      st.t += s;
      Nest.stepSpring(st.sp, s, 16);
      for (let i = st.fx.length - 1; i >= 0; i--) {
        st.fx[i].t += s;
        if (st.fx[i].t >= st.fx[i].dur) st.fx.splice(i, 1);
      }

      if (st.mode === 'greet') {
        if (stepSeq(GREET_SEQ, GREET_DUR, fox, [6, -21, 4])) {
          if (inRoom && dist <= LEAVE_DIST) {
            startMode('watch', fox);
            st.pose = 'look';
            kick(st.sp, 0.05);
          } else {
            startMode('bye', fox);
          }
        }
        continue;
      }

      if (st.mode === 'sniff') {
        if (stepSeq(SNIFF_SEQ, SNIFF_DUR, fox, [9, -17, 3])) {
          sniffCoolUntil = Nest.clock + 3.5;
          if (inRoom && dist <= LEAVE_DIST) {
            startMode('watch', fox);
            st.pose = 'look';
          } else {
            startMode('bye', fox);
          }
        }
        continue;
      }

      if (st.mode === 'snub') {
        if (st.t < 0.60) {
          const step = Math.floor(st.t / 0.20);
          if (step !== st.idx) {
            st.idx = step;
            fox.face = step % 2 === 0 ? -1 : 1;
            st.pose = 'look';
            kick(st.sp, 0.05);
          }
        } else if (st.snubRecover < 0) {
          if (st.idx !== 99) {
            st.idx = 99;
            st.pose = 'snub';
            kick(st.sp, 0.10);
          }
          if (!inRoom || dist > LEAVE_DIST || still >= 0.65) {
            st.snubRecover = st.t;
            snubCoolUntil = Nest.clock + 2.0;
          }
        } else {
          const rt = st.t - st.snubRecover;
          if (rt < 0.14) st.pose = 'sit_1';
          else if (rt < 0.54) st.pose = 'sit_0';
          else {
            if (inRoom && dist <= LEAVE_DIST) {
              startMode('watch', fox);
              st.pose = 'look';
              kick(st.sp, 0.05);
            } else {
              startMode('bye', fox);
            }
          }
        }
        continue;
      }

      if (st.mode === 'bye') {
        st.pose = st.t < 0.90 ? 'look' : 'sit_0';
        if (st.t >= 1.15) {
          clear();
          return;
        }
        continue;
      }

      if (!inRoom || dist > LEAVE_DIST) {
        if (inRoom && Math.abs(px - fx) >= 3) fox.face = px >= fx ? 1 : -1;
        startMode('bye', fox);
        st.pose = 'look';
        kick(st.sp, 0.05);
        continue;
      }

      if (mot.reversals >= 3 && mot.distX >= 28 && Nest.clock >= snubCoolUntil) {
        startMode('snub', fox);
        continue;
      }

      // 蹭头顶
      const overHead = Math.abs(px - fx) <= 10 && py >= fy - 28 && py <= fy - 12;
      const gentlePet = overHead && mot.speed <= 32 && (mot.dist >= 1.0 || (st.mode === 'pet' && still < 0.45));
      if (gentlePet) {
        if (st.mode !== 'pet') {
          startMode('pet', fox);
          st.petStarAt = 0.40;
        }
        const halfIdx = Math.floor(st.t / 0.25);
        if (halfIdx !== st.petCycle) {
          st.petCycle = halfIdx;
          if (halfIdx % 2 === 0) {
            st.pose = 'hum_1';
            kick(st.sp, 0.12);
          } else {
            st.pose = 'hum_0';
          }
        }
        if (st.t >= st.petStarAt) {
          st.petStarAt += 0.80;
          spawnFx('star_pale', fx - 10 * fox.face, fy - 16, 0.70, 5);
        }
        continue;
      }

      if (st.mode === 'pet') {
        startMode('watch', fox);
        st.pose = 'sit_0';
        kick(st.sp, 0.04);
        continue;
      }

      // 跟着看
      if (Math.abs(px - fx) >= 4) {
        const wantFace = px >= fx ? 1 : -1;
        if (wantFace !== fox.face) {
          fox.face = wantFace;
          kick(st.sp, 0.07);
        }
      }
      st.pose = 'look';

      const noseDx = (px - fx) * fox.face;
      const nearNose = noseDx >= 4 && noseDx <= 16 && py >= fy - 18 && py <= fy - 4;
      if (nearNose && still >= 0.25 && Nest.clock >= sniffCoolUntil) {
        startMode('sniff', fox);
        continue;
      }

      if (still >= 7.0) {
        clear();
        return;
      }
    }

    if (st && fox && fox.state === 'idle') {
      fox.pose = st.pose;
      fox.lift = st.lift;
      fox.sq = st.sp.sq;
      fox.sqv = 0;
    }
  }

  function poseFor(fox) {
    if (!st || !fox || fox.state !== 'idle') return null;
    return st.pose;
  }

  function drawables() {
    if (!st || !st.fx.length) return [];
    const list = st.fx;
    return [{
      y: 86.5,
      behindCurtain: false,
      draw(ctx) {
        for (const fx of list) {
          const im = Nest.img[`fx_${fx.name}`];
          if (!im) continue;
          const q = fx.t / fx.dur;
          ctx.save();
          ctx.globalAlpha = q < 0.75 ? 1 : 0.5;
          ctx.drawImage(im, Math.round(fx.x), Math.round(fx.y - Math.round(fx.rise * q)));
          ctx.restore();
        }
      },
    }];
  }

  Nest.foxPointer = {
    update,
    clear,
    poseFor,
    drawables,
    isActive: () => !!st,
    mode: () => (st ? st.mode : null),
    resetCool: () => { greetCoolUntil = -999; sniffCoolUntil = -999; snubCoolUntil = -999; },
  };
})();
