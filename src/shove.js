(() => {
  const { clamp, lerp, easeOut: easeOut3 } = Nest;

  const C1 = 4.15, C2 = 5.35, P1 = 5.95, P2 = 6.35, C3 = 7.85;
  const DUR_AWAKE = 11.1;
  const DUR_ASLEEP = 11.1;
  const TARGET_X = 38;

  const HIT_AWAKE = [[2.95, 3], [C1, -8], [C2, -14], [P1, -6], [P2, -6], [C3, 24], [C3 + 0.5, 9]];
  const SQ_AWAKE = [
    [2.85, 0.06], [3.7, 0.22], [C1, -0.20], [C1 + 0.3, 0.20],
    [4.95, 0.24], [C2, -0.24], [C2 + 0.3, 0.12],
    [P1 - 0.12, 0.14], [P1, -0.14], [P2 - 0.12, 0.14], [P2, -0.14],
    [7.25, 0.30], [C3, -0.30], [C3 + 0.28, 0.26], [8.9, 0.12], [9.35, 0.10], [9.95, 0.10],
  ];

  const HIT_ASLEEP = [[0.72, 5], [2.0, -9], [2.45, 11], [2.85, -7], [C2, -14], [P1, -6], [P2, -6], [C3, 24], [C3 + 0.5, 9]];
  const SQ_ASLEEP = [
    [3.3, 0.16], [4.95, 0.24], [C2, -0.24], [C2 + 0.3, 0.12],
    [P1 - 0.12, 0.14], [P1, -0.14], [P2 - 0.12, 0.14], [P2, -0.14],
    [7.25, 0.30], [C3, -0.30], [C3 + 0.28, 0.26], [8.9, 0.12], [9.35, 0.10], [9.95, 0.10],
  ];

  function hop(t, a, b, x0, x1, h) {
    const u = clamp((t - a) / (b - a), 0, 1);
    return [lerp(x0, x1, u), Math.round(h * Math.sin(Math.PI * u))];
  }

  let act = null;

  function isDoorBlocked() {
    const gr = Nest.gramo;
    if (!gr || !gr.isPlaced()) return false;
    const it = gr.item;
    if (it.state !== 'rest' || it.slide) return false;
    if (it.bottom() < 76) return false;
    return it.x < 36 && it.x + it.w > 14;
  }

  function buildStops(g0, asleep) {
    const end = Math.max(TARGET_X, g0);
    const total = Math.max(0, end - g0);
    if (asleep) {
      const s2 = g0 + total * 0.26;
      const s3 = g0 + total * 0.37;
      const s4 = g0 + total * 0.47;
      return { g0, s1: g0, s2, s3, s4, end };
    }
    const s1 = g0 + total * 0.05;
    const s2 = g0 + total * 0.30;
    const s3 = g0 + total * 0.40;
    const s4 = g0 + total * 0.50;
    return { g0, s1, s2, s3, s4, end };
  }

  function evalGramX(st, t) {
    const { g0, s1, s2, s3, s4, end } = st.stops;
    if (st.asleep) {
      if (t < C2) return g0;
      if (t < P1) return lerp(g0, s2, easeOut3((t - C2) / 0.35));
      if (t < P2) return lerp(s2, s3, easeOut3((t - P1) / 0.20));
      if (t < C3) return lerp(s3, s4, easeOut3((t - P2) / 0.20));
      return lerp(s4, end, easeOut3((t - C3) / 0.55));
    }
    if (t < C1) return g0;
    if (t < C2) return lerp(g0, s1, clamp((t - C1) / 0.10, 0, 1));
    if (t < P1) return lerp(s1, s2, easeOut3((t - C2) / 0.35));
    if (t < P2) return lerp(s2, s3, easeOut3((t - P1) / 0.20));
    if (t < C3) return lerp(s3, s4, easeOut3((t - P2) / 0.20));
    return lerp(s4, end, easeOut3((t - C3) / 0.55));
  }

  function evalFox(st, t, g) {
    const { s1, s2, s4 } = st.stops;
    const stand0 = clamp(Math.round(st.stops.g0 - 7), 7, 26);
    const back0 = clamp(stand0 - 2, 7, 24);
    const hit1 = clamp(Math.round(st.stops.g0 - 6), 8, 28);
    const bounce1 = clamp(Math.round(st.stops.g0 - 10), 7, 24);
    const hit2 = clamp(Math.round(s1 - 6), 8, 28);
    const land2 = clamp(Math.round(s1 - 4), 9, 30);
    const wind3 = clamp(Math.round(s4 - 15), 7, 24);
    const hit3 = clamp(Math.round(s4 - 6), 11, 30);
    const land3 = clamp(Math.round(s4 - 4), 12, 31);

    if (st.asleep) {
      if (t < 2.9) {
        const ph = (t % 2.4) / 2.4;
        return [ph > 0.1 && ph < 0.5 ? 'sleep_1' : 'sleep_0', 23, 2, false, false];
      }
      if (t < 3.3) {
        const [x, h] = hop(t, 2.9, 3.3, 20, bounce1, 3);
        return ['walk_2', x, h, true, false];
      }
      if (t < 4.1) return ['grump', bounce1, 0, false, true];
      if (t < 4.4) return ['sit_2', bounce1, 0, false, true];
      if (t < 4.95) return ['sit_0', bounce1, 0, false, true];
      if (t < 5.12) return ['drowsy_2', bounce1, 0, false, true];
    } else {
      const startX = st.startX;
      const midX = clamp(Math.max(44, Math.round((startX + 46) / 2)), 38, 60);
      if (t < 0.9) return ['drowsy_2', startX, 0, false, false];
      if (t < 1.35) {
        const [x, h] = hop(t, 0.9, 1.35, startX, midX, 4);
        return ['walk_1', x, h, midX < startX, false];
      }
      if (t < 1.75) return ['sit_2', midX, 0, true, false];
      if (t < 2.5) {
        const u = (t - 1.75) / 0.75;
        return [Math.floor(u * 3) % 2 ? 'walk_2' : 'walk_1', lerp(midX, stand0, u), Math.round(4 * Math.abs(Math.sin(Math.PI * 3 * u))), true, false];
      }
      if (t < 2.85) return ['sit_0', stand0, 0, false, true];
      if (t < 3.1) return ['push_1', stand0, 0, false, true];
      if (t < 3.3) return ['push_0', stand0, 0, false, true];
      if (t < 3.7) return ['sit_2', stand0, 0, false, true];
      if (t < 3.9) return ['drowsy_2', back0, 0, false, true];
      if (t < C1) {
        const [x, h] = hop(t, 3.9, C1, back0, hit1, 4);
        return ['walk_2', x, h, false, true];
      }
      if (t < C1 + 0.06) return ['push_0', hit1, 1, false, true];
      if (t < C1 + 0.3) {
        const [x, h] = hop(t, C1 + 0.06, C1 + 0.3, hit1, bounce1, 3);
        return ['push_0', x, h, false, true];
      }
      if (t < 4.95) return ['sit_0', bounce1, 0, false, true];
      if (t < 5.12) return ['drowsy_2', bounce1, 0, false, true];
    }

    if (t < C2) {
      const [x, h] = hop(t, 5.12, C2, bounce1, hit2, 6);
      return ['walk_2', x, h, false, true];
    }
    if (t < C2 + 0.06) return ['push_0', hit2, 2, false, true];
    if (t < C2 + 0.3) {
      const [x, h] = hop(t, C2 + 0.06, C2 + 0.3, hit2, land2, 2);
      return ['push_0', x, h, false, true];
    }
    if (t < 6.75) {
      for (const p of [P1, P2]) {
        if (t >= p - 0.12 && t < p + 0.10) {
          const [x, h] = hop(t, p - 0.12, p + 0.10, Math.max(7, g - 8), Math.max(8, g - 6), 2);
          return ['push_0', x, h, false, true];
        }
      }
      return ['push_0', Math.max(7, g - 7), 0, false, true];
    }
    if (t < 7.05) {
      const [x, h] = hop(t, 6.75, 7.05, Math.max(10, Math.round(s4 - 7)), wind3, 4);
      return ['walk_1', x, h, false, true];
    }
    if (t < 7.25) return ['sit_0', wind3, 0, false, true];
    if (t < 7.5) return ['drowsy_2', wind3, 0, false, true];
    if (t < C3) {
      const [x, h] = hop(t, 7.5, C3 + 0.05, wind3, hit3, 13);
      return [t < 7.7 ? 'happy_1' : 'walk_2', x, h, false, true];
    }
    if (t < C3 + 0.06) return ['push_0', hit3, 2, false, true];
    if (t < C3 + 0.28) {
      const [x, h] = hop(t, C3 + 0.06, C3 + 0.28, hit3, land3, 3);
      return ['push_0', x, h, false, true];
    }
    if (t < 8.9) return ['sit_0', land3, 0, false, true];
    if (t < 9.65) return ['happy_0', land3, 0, false, true];
    if (t < 10.3) return ['drowsy_2', 23, 2, false, false];
    const ph = (t % 2.4) / 2.4;
    return [ph > 0.1 && ph < 0.5 ? 'sleep_1' : 'sleep_0', 23, 2, false, false];
  }

  function start(asleep) {
    if (!isDoorBlocked() || !Nest.fox) return false;
    if (Nest.foxShowBusy('shove')) return false;
    const gr = Nest.gramo;
    const f = Nest.fox;
    const g0 = Math.round(gr.item.x);
    const startX = clamp(Math.round(f.x), 36, 90);
    f.interrupt();
    act = {
      asleep: !!asleep,
      t: asleep ? 0.72 : 0,
      dur: asleep ? DUR_ASLEEP : DUR_AWAKE,
      startX,
      stops: buildStops(g0, !!asleep),
      ln: 0,
      lv: 0,
      sq: 0,
      sqv: 0,
      hits: asleep ? HIT_ASLEEP : HIT_AWAKE,
      sqs: asleep ? SQ_ASLEEP : SQ_AWAKE,
      hitFired: new Set(),
      sqFired: new Set(),
    };
    return true;
  }

  function cancel(releaseFox = true) {
    if (!act) return;
    const wasAsleep = act.asleep;
    const curT = act.t;
    act = null;
    if (Nest.gramo) {
      Nest.gramo.setLean(0);
      Nest.gramo.setShoveY(0);
      if (Nest.gramo.item.state === 'rest') Nest.gramo.save();
    }
    if (releaseFox && Nest.fox && Nest.fox.state !== 'held') {
      const f = Nest.fox;
      f.interrupt();
      if (wasAsleep && curT < 2.9) {
        f.x = 23;
        f.y = f.floor = 80;
        f.startSleep();
      } else {
        const lift = Math.max(0, 82 - f.y);
        f.x = clamp(f.x, 12, 108);
        f.y = f.floor = 82;
        f.idle(0.5);
        f.lift = lift;
      }
    }
  }

  function update(dt) {
    if (!act) return;
    const gr = Nest.gramo;
    const f = Nest.fox;
    if (!gr || !gr.isPlaced() || gr.item.state !== 'rest' || !f || f.state === 'held') {
      cancel(true);
      return;
    }

    let rem = Math.max(0, dt);
    while (rem > 0 && act) {
      const s = Math.min(0.05, rem);
      rem -= s;
      act.t += s;

      for (let i = 0; i < act.hits.length; i++) {
        const [at, k] = act.hits[i];
        if (!act.hitFired.has(i) && act.t >= at) {
          act.hitFired.add(i);
          act.lv += k * 3;
        }
      }
      for (let i = 0; i < act.sqs.length; i++) {
        const [at, k] = act.sqs[i];
        if (!act.sqFired.has(i) && act.t >= at) {
          act.sqFired.add(i);
          act.sq = k;
          act.sqv = 0;
        }
      }

      const h8 = s / 8;
      for (let k = 0; k < 8; k++) {
        act.lv += (-260 * act.ln - 9 * act.lv) * h8;
        act.ln += act.lv * h8;
      }
      const h16 = s / 16;
      for (let k = 0; k < 16; k++) {
        act.sqv += (-320 * act.sq - 13 * act.sqv) * h16;
        act.sq += act.sqv * h16;
      }

      const gx = evalGramX(act, act.t);
      gr.item.x = Math.round(gx);
      gr.item.y = 60;
      gr.setLean(act.ln);
      gr.setShoveY(act.t > C3 && act.t < C3 + 0.12 ? -1 : 0);

      const [, fx, fh, fl] = evalFox(act, act.t, gx);
      f.x = clamp(Math.round(fx), 7, 108);
      f.y = 82 - fh;
      f.floor = 82;
      f.face = fl ? -1 : 1;

      if (act.t >= act.dur) {
        gr.item.x = Math.round(act.stops.end);
        gr.item.y = 60;
        gr.setLean(0);
        gr.setShoveY(0);
        gr.save();
        act = null;
        Nest.spendEnergy(1);
        f.interrupt();
        f.x = 23;
        f.y = f.floor = 80;
        f.face = 1;
        f.startSleep();
      }
    }
  }

  function drawFox(ctx) {
    if (!act) return;
    const g = evalGramX(act, act.t);
    const [n, fx, fh, fl] = evalFox(act, act.t, g);
    Nest.drawLitFox(ctx, `fox_${n}`, fx, 82 - fh, 82, act.sq, fl, {
      alignRight: act.sq < -0.03 && n === 'push_0',
      shadowAlpha: 0.24,
    });
  }

  function drawFx(ctx) {
    if (!act) return;
    const t = act.t;
    const g = Math.round(evalGramX(act, t));
    const list = [];

    if (act.asleep) {
      if (t > 2.0 && t < 2.6) list.push(['question', 12, 62, 1]);
      if (t > 3.4 && t < 4.0) list.push(['dots', 11, 60, 1]);
    } else if (t > 1.4 && t < 1.75) {
      list.push(['question', 45, 58, 1]);
    }

    const dusts = act.asleep
      ? [[2.0, g + 19, 1], [C2, g + 22, 1], [C3, g + 20, 1], [C3 + 0.1, g + 24, 1], [3.3, 8, 2], [C2 + 0.3, 15, 2], [C3 + 0.28, 24, 2]]
      : [[C1, g + 18, 1], [C2, g + 22, 1], [C3, g + 20, 1], [C3 + 0.1, g + 24, 1], [C1 + 0.3, 8, 2], [C2 + 0.3, 15, 2], [C3 + 0.28, 24, 2]];
    for (const [a, X, cnt] of dusts) {
      const q = (t - a) / 0.4;
      if (q > 0 && q < 1) {
        const dirs = cnt === 1 ? [1] : [-1, 1];
        for (const d of dirs) {
          list.push(['dust', X - 1 + Math.round(d * ((cnt === 1 ? 0 : 6) + 5 * q)), 81 - Math.round(3 * q), 1 - q * 0.7]);
        }
      }
    }

    const stars = act.asleep ? [[C2, g - 1], [C3, g]] : [[C1, g - 1], [C2, g - 1], [C3, g]];
    for (const [a, X] of stars) {
      if (t >= a && t < a + 0.18) list.push(['star_pale', X, 70, 1]);
    }

    const qn = (t - C3) / 0.9;
    if (qn > 0 && qn < 1) {
      list.push(['note', g - 2 - Math.round(4 * qn), 60 - Math.round(9 * qn), qn < 0.7 ? 1 : 0.5]);
    }
    if (t > 9.0 && t < 9.5) {
      list.push(['star_gold', 31, 61 - Math.round((t - 9.0) * 8), 1]);
    }

    for (const [nm, x, y, al] of list) {
      const im = Nest.img[`fx_${nm}`];
      if (!im) continue;
      ctx.save();
      ctx.globalAlpha = clamp(al, 0, 1);
      ctx.drawImage(im, Math.round(x), Math.round(y));
      ctx.restore();
    }
  }

  function drawables() {
    if (!act) return [];
    const g = evalGramX(act, act.t);
    const [, , , , front] = evalFox(act, act.t, g);
    return [
      {
        y: front ? 85.2 : 80,
        behindCurtain: false,
        draw: (ctx) => drawFox(ctx),
      },
      {
        y: 86.5,
        behindCurtain: false,
        draw: (ctx) => drawFx(ctx),
      },
    ];
  }

  Nest.on('gramoTaken', () => {
    if (act) cancel(true);
  });

  Nest.shove = {
    isDoorBlocked,
    isActive: () => !!act,
    startAwake: () => start(false),
    startAsleep: () => start(true),
    cancel,
    onFoxPickedUp: () => { if (act) cancel(false); },
    update,
    drawables,
  };
})();
