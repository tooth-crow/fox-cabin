(() => {
  const POS = [
    [87, 47],
    [94, 49],
    [102, 46],
    [109, 48],
  ];
  const ICONS = [
    'star', 'line', 'heart', 'paw', 'leaf', 'moon',
    'flower', 'mush', 'snow', 'cookie', 'sun', 'fox',
  ];
  const PAPER_COLORS = ['#e3c987', '#d9a58c', '#e6d5b0', '#a9b48a'];
  const DEFAULT_SLOTS = [
    { paper: 0, icon: 'star' },
    { paper: 1, icon: 'line' },
    { paper: 2, icon: 'paw' },
    { paper: 3, icon: 'leaf' },
  ];

  // 便签文案
  const LINES = [
    { text: '嗷。' },
    { text: '今日安康(｡･ω･｡)' },
    { text: '要吃饱饱。' },
    { text: '想吃饼干。' },
    { text: '人回来了(・∀・)' },
    { text: '慢慢来，不着急。' },
    { text: '人，喝水。' },
    { text: '梦到好大一块饼干(＾∇＾)' },
    { text: '趴一会儿再说。' },
    { text: '人今天会很顺利。' },
    { text: '好香，人在吃什么？' },
    { text: '平平安安！' },
    { text: '人。要摸头。' },
    { text: '天亮了，再睡一下下。', when: 'morning' },
    { text: '太阳暖暖的，晒肚皮。', when: 'daytime' },
    { text: '明天见。', when: 'night' },
    { text: '好困，睡觉了。人也要早点休息(´-ω-`)', when: 'night' },
    { text: '下雪了，想出去踩。', when: 'winter' },
    { text: '人，新年好(´∀｀)♪', when: 'newyear' },
  ];

  const store = Nest.store('hollow.notes');
  const todayKey = Nest.todayKey;

  function sanitizeSlots(rawSlots) {
    const out = [];
    const used = new Set();
    for (let i = 0; i < 4; i++) {
      const src = Array.isArray(rawSlots) ? rawSlots[i] : null;
      const paper = src && Number.isInteger(src.paper) && src.paper >= 0 && src.paper < 4
        ? src.paper
        : DEFAULT_SLOTS[i].paper;
      let icon = src && typeof src.icon === 'string' && ICONS.includes(src.icon) && !used.has(src.icon)
        ? src.icon
        : null;
      if (!icon) {
        icon = DEFAULT_SLOTS[i].icon;
        if (used.has(icon)) icon = ICONS.find((k) => !used.has(k)) || ICONS[0];
      }
      used.add(icon);
      out.push({ paper, icon });
    }
    return out;
  }

  const saved = store.load() || {};
  const slots = sanitizeSlots(saved.slots);
  let stickDay = Number.isFinite(+saved.stickDay) ? +saved.stickDay : 0;
  let stickCount = Number.isFinite(+saved.stickCount) ? +saved.stickCount : 0;

  function save() {
    store.save({ slots, stickDay, stickCount });
  }
  save();

  const clickAnims = [];
  const usedTexts = new Set();
  let lastText = '';
  let hiddenSlot = -1;

  function lineAllowed(entry, date = new Date(), hour = Nest.minutes() / 60) {
    if (!entry.when) return true;
    const m = date.getMonth() + 1;
    const day = date.getDate();
    const h = ((hour % 24) + 24) % 24;
    if (entry.when === 'winter') return m === 12 || m === 1 || m === 2;
    if (entry.when === 'daytime') return h >= 8 && h < 17;
    if (entry.when === 'morning') return h >= 5.5 && h < 10;
    if (entry.when === 'night') return h >= 20 || h < 5.5;
    if (entry.when === 'newyear') return (m === 12 && day >= 29) || (m === 1 && day <= 5);
    return true;
  }

  function pickLine(date = new Date(), hour = Nest.minutes() / 60) {
    const eligible = LINES.filter((l) => lineAllowed(l, date, hour)).map((l) => l.text);
    if (!eligible.length) return LINES[0].text;
    let pool = eligible.filter((t) => !usedTexts.has(t));
    if (!pool.length) {
      usedTexts.clear();
      pool = eligible.filter((t) => t !== lastText);
      if (!pool.length) pool = eligible;
    }
    const chosen = pool[Math.floor(Math.random() * pool.length)];
    usedTexts.add(chosen);
    lastText = chosen;
    return chosen;
  }

  function hit(x, y) {
    if (!Nest.room.isHome()) return -1;
    let best = -1, bestD = 99;
    for (let i = 0; i < POS.length; i++) {
      if (i === hiddenSlot) continue;
      const [px, py] = POS[i];
      if (x >= px - 0.5 && x <= px + 5.5 && y >= py - 0.5 && y <= py + 5.5) {
        const d = Math.hypot(x - (px + 2.5), y - (py + 2.5));
        if (d < bestD) { bestD = d; best = i; }
      }
    }
    return best;
  }

  function click(x, y) {
    const idx = hit(x, y);
    if (idx < 0) return false;
    const prev = clickAnims.findIndex((a) => a.slot === idx);
    if (prev >= 0) clickAnims.splice(prev, 1);
    clickAnims.push({ slot: idx, t: 0, dur: 0.90 });
    const msg = pickLine();
    Nest.ui.showNote(msg, 4000);
    return true;
  }

  function canStickToday(date = new Date()) {
    const tk = todayKey(date);
    if (stickDay !== tk) return true;
    return stickCount < 2;
  }

  function recordStick(date = new Date()) {
    const tk = todayKey(date);
    if (stickDay !== tk) {
      stickDay = tk;
      stickCount = 0;
    }
    stickCount++;
    save();
  }

  function pickReplacement(forcedSlot = null) {
    const slot = (forcedSlot != null && forcedSlot >= 0 && forcedSlot < 4)
      ? forcedSlot
      : Math.floor(Math.random() * 4);
    const taken = new Set(slots.map((s) => s.icon));
    const pool = ICONS.filter((k) => !taken.has(k));
    const icon = pool.length ? pool[Math.floor(Math.random() * pool.length)] : ICONS[0];
    const paper = Math.floor(Math.random() * 4);
    return { slot, old: { ...slots[slot] }, next: { paper, icon } };
  }

  function setSlot(slot, paper, icon) {
    if (slot < 0 || slot >= 4) return;
    slots[slot] = { paper: paper % 4, icon };
    save();
  }

  function setHiddenSlot(slot) {
    hiddenSlot = slot == null ? -1 : slot;
  }

  function drawNoteGraphic(ctx, paper, icon, x, y, alpha = 1, usePage = false) {
    const pIm = Nest.img[`${usePage ? 'note_page' : 'note_paper'}_${paper}`];
    const iIm = Nest.img[`note_${icon}`];
    const rx = Math.round(x), ry = Math.round(y);
    if (pIm) Nest.light.draw(ctx, pIm, rx, ry, 0.6, alpha);
    if (iIm) Nest.light.draw(ctx, iIm, rx, ry, 0.6, alpha);
  }

  function update(dt) {
    for (let i = clickAnims.length - 1; i >= 0; i--) {
      clickAnims[i].t += dt;
      if (clickAnims[i].t >= clickAnims[i].dur) clickAnims.splice(i, 1);
    }
  }

  function draw(ctx) {
    if (!Nest.room.isHome()) return;
    for (let i = 0; i < POS.length; i++) {
      if (i === hiddenSlot) continue;
      const [x, y] = POS[i];
      const s = slots[i];
      const anim = clickAnims.find((a) => a.slot === i);
      const q = anim ? anim.t : -1;
      const pressed = anim && q >= 0 && q < 0.10 ? 1 : 0;
      drawNoteGraphic(ctx, s.paper, s.icon, x, y + pressed, 1, false);
      if (pressed) {
        ctx.fillStyle = 'rgba(40, 20, 10, 0.275)';
        ctx.fillRect(x, y + pressed, 5, 4);
        ctx.fillRect(x, y + pressed + 4, 4, 1);
      }
      if (anim && q > 0.10 && q < 0.75) {
        const u = (q - 0.10) / 0.65;
        ctx.save();
        ctx.globalAlpha = u < 0.70 ? 1 : 0.5;
        ctx.drawImage(Nest.img.fx_star_gold, x + 3, y - 2 - Math.round(4 * (1 - (1 - u) ** 2)));
        ctx.restore();
      }
    }
  }

  Nest.notes = {
    POS,
    ICONS,
    PAPER_COLORS,
    LINES,
    slots: () => slots,
    hit,
    click,
    pickLine,
    lineAllowed,
    canStickToday,
    recordStick,
    pickReplacement,
    setSlot,
    setHiddenSlot,
    drawNoteGraphic,
    update,
    draw,
  };
})();

// 贴便签动画
(() => {
  const { clamp, lerp } = Nest;
  const MO = {
    sit_0: [6, -10],
    sit_2: [6, -11],
    stretch_0: [6, -9],
    happy_1: [6, -11],
    reach_1: [6, -12],
    sniff_1: [6, -12],
    sniff_2: [6, -9],
    sniff_0: [6, -10],
    walk_1: [6, -11],
    walk_2: [6, -11],
  };
  const SHELF_STAND = [
    { x: 94, flip: true,  dir: -1 },
    { x: 88, flip: false, dir: 1 },
    { x: 96, flip: false, dir: 1 },
    { x: 103, flip: false, dir: 1 },
  ];

  let show = null;
  const sp = { sq: 0, v: 0 };

  function buildShow(bookItem, opts = null) {
    const N = Nest.notes;
    const plan = N.pickReplacement(opts && opts.slot != null ? opts.slot : null);
    if (opts && opts.paper != null) plan.next.paper = opts.paper % 4;
    if (opts && opts.icon && N.ICONS.includes(opts.icon)) plan.next.icon = opts.icon;
    const [NX, NY] = N.POS[plan.slot];
    const st = SHELF_STAND[plan.slot];

    const bx = Math.round(bookItem.x);
    const by = Math.round(bookItem.y);
    const leftOk = bx - 8 >= 14;
    const X = leftOk ? bx - 8 : Math.min(104, bx + 16);
    const Y = clamp(Math.round(bookItem.bottom()), 72, 82);
    const fDir = leftOk ? 1 : -1;
    const startFlip = !leftOk;

    const Q = [];
    let dur = 0;
    const add = (n, d, k = 0, x0 = X, x1 = x0, y0 = Y, y1 = y0, flip = startFlip, h = 0, inShelf = false) => {
      Q.push({ n, d, k, x0, x1, y0, y1, flip, h, inShelf, t0: dur, t1: dur + d });
      dur += d;
    };

    add('sit_0', 0.50, 0, X, X, Y, Y, startFlip);
    const W0 = dur;
    for (let i = 0; i < 6; i++) {
      add('write_0', 0.20, 0, X, X, Y, Y, startFlip);
      add('write_1', 0.20, 0, X, X, Y, Y, startFlip);
    }
    add('sit_0', 0.40, 0.05, X, X, Y, Y, startFlip);
    add('sniff_2', 0.35, 0, X, X + fDir, Y, Y, startFlip);
    const R0 = dur;
    add('sniff_2', 0.12, 0.10, X, X, Y, Y, startFlip);
    add('sniff_0', 0.12, 0, X - fDir, X - fDir, Y, Y, startFlip);
    add('sniff_2', 0.12, 0, X, X, Y, Y, startFlip);
    add('sit_0', 0.25, 0.12, X - fDir, X - fDir, Y, Y, startFlip);
    const R1 = dur;

    let curX = X - fDir;
    const curY = Y;
    if (Math.abs(st.x - curX) > 26) {
      const targetPreX = st.x > curX ? Math.min(77, st.x - 12) : Math.max(77, st.x + 12);
      const walkFlip = targetPreX < curX;
      add('sit_2', 0.35, 0, curX, curX, curY, curY, walkFlip);
      const hops = Math.max(1, Math.min(4, Math.round(Math.abs(targetPreX - curX) / 14)));
      for (let i = 0; i < hops; i++) {
        const xA = Math.round(lerp(curX, targetPreX, i / hops));
        const xB = Math.round(lerp(curX, targetPreX, (i + 1) / hops));
        add(i % 2 ? 'walk_1' : 'walk_2', 0.28, i ? 0.08 : 0, xA, xB, curY, curY, walkFlip, 3);
      }
      curX = targetPreX;
    }

    const jumpFlip = st.x < curX;
    add('sit_2', 0.50, 0, curX, curX, curY, curY, jumpFlip);
    add('stretch_0', 0.25, 0.08, curX, curX, curY, curY, jumpFlip);
    const J0 = dur;
    add('happy_1', 0.50, -0.10, curX, st.x, curY, 62, jumpFlip, 12, false);
    const J1 = dur;

    add('sit_0', 0.35, 0.16, st.x, st.x, 62, 62, st.flip, 0, true);
    add('sit_2', 0.40, 0, st.x, st.x, 62, 62, st.flip, 0, true);
    const P0 = dur;
    add('reach_1', 0.30, 0.06, st.x, st.x + st.dir, 62, 62, st.flip, 0, true);
    add('sniff_1', 0.30, 0, st.x + st.dir, st.x + st.dir, 62, 62, st.flip, 0, true);
    const P2 = dur;
    add('reach_1', 0.16, 0.10, st.x + st.dir, st.x + st.dir * 2, 62, 62, st.flip, 0, true);
    add('sniff_1', 0.25, 0, st.x + st.dir, st.x + st.dir, 62, 62, st.flip, 0, true);
    add('push_1', 0.25, 0.06, st.x, st.x, 62, 62, st.flip, 0, true);
    add('sit_0', 0.20, 0, st.x, st.x, 62, 62, st.flip, 0, true);
    add('sit_2', 0.60, 0.05, st.x, st.x, 62, 62, st.flip, 0, true);
    const D0 = dur;
    add('happy_1', 0.45, 0, st.x, 72, 62, 80, true, 6, false);
    const D1 = dur;
    add('happy_0', 0.14, 0.18, 72, 72, 80, 80, true);
    add('sit_2', 0.70, 0.05, 72, 72, 80, 80, false);
    add('happy_0', 0.90, 0.10, 72, 72, 80, 80, false);
    add('sit_0', 0.70, 0, 72, 72, 80, 80, false);

    return {
      Q, dur, t: 0, idx: -1,
      W0, R0, R1, J0, J1, P0, P2, D0, D1,
      bx, by, NX, NY,
      slot: plan.slot,
      oldNote: plan.old,
      nextNote: plan.next,
      committed: false,
      bookItem,
    };
  }

  function cleanupBook() {
    if (!show || !show.bookItem) return;
    show.bookItem.heartStage = 0;
    show.bookItem.tearShake = false;
  }

  function cancel(releaseFox = true, instant = false) {
    if (!show) return;
    const s = show;
    cleanupBook();
    Nest.notes.setHiddenSlot(-1);
    show = null;
    sp.sq = sp.v = 0;
    if (releaseFox && Nest.fox.state !== 'held') {
      const cur = s.Q.find((q) => s.t >= q.t0 && s.t < q.t1) || s.Q[s.Q.length - 1];
      const u = clamp((s.t - cur.t0) / cur.d, 0, 1);
      const fx = Math.round(lerp(cur.x0, cur.x1, u));
      const fy = Math.round(lerp(cur.y0, cur.y1, u));
      Nest.fox.interrupt();
      Nest.fox.face = cur.flip ? -1 : 1;
      if (fy < 70 && !instant) {
        Nest.fox.x = clamp(fx, 14, 106);
        Nest.fox.y = Nest.fox.floor = fy;
        Nest.fox.jumpTo(72, 80, { dur: 0.44, h: 6.5 }, () => Nest.fox.idle(0.5));
      } else {
        Nest.fox.x = clamp(fx, 14, 106);
        Nest.fox.y = Nest.fox.floor = clamp(fy < 70 ? 80 : fy, 70, 84);
        Nest.fox.idle(0.5);
      }
    }
  }

  function start(fox, opts = null) {
    if (!Nest.room.isHome() || !Nest.book.ready()) return false;
    if (show) cancel(false);
    const bk = Nest.book.item;
    if (!bk.open) Nest.book.openBook(false);
    if (fox) fox.interrupt();
    show = buildShow(bk, opts);
    sp.sq = sp.v = 0;
    Nest.notes.setHiddenSlot(show.slot);
    if (!(opts && opts.noCount)) Nest.notes.recordStick();
    return true;
  }

  function update(dt) {
    if (!show) return;
    if (!Nest.room.isHome()) { cancel(true); return; }
    let rem = Math.max(0, dt);
    while (rem > 0 && show) {
      const s = Math.min(0.05, rem);
      rem -= s;
      show.t += s;

      const idx = show.Q.findIndex((q) => show.t >= q.t0 && show.t < q.t1);
      if (idx >= 0 && idx !== show.idx) {
        show.idx = idx;
        const k = show.Q[idx].k;
        if (k) { sp.sq = k; sp.v = 0; }
      }
      Nest.stepSpring(sp, s, 4);

      if (show.bookItem) {
        if (show.t >= show.W0 && show.t < show.R1) {
          show.bookItem.heartStage = clamp(Math.floor((show.t - show.W0) / 0.40) + 1, 1, 6);
        } else {
          show.bookItem.heartStage = 0;
        }
        show.bookItem.tearShake = show.t > show.R0 && show.t < show.R0 + 0.30
          && Math.floor((show.t - show.R0) / 0.06) % 2 === 1;
      }

      if (!show.committed && show.t >= show.P2 + 0.08) {
        show.committed = true;
        Nest.notes.setSlot(show.slot, show.nextNote.paper, show.nextNote.icon);
      }

      if (show.t >= show.dur) {
        cleanupBook();
        Nest.notes.setHiddenSlot(-1);
        show = null;
        Nest.spendEnergy(1);
        if (Nest.fox.state !== 'held') {
          Nest.fox.interrupt();
          Nest.fox.x = 72;
          Nest.fox.y = Nest.fox.floor = 80;
          Nest.fox.face = 1;
          Nest.fox.idle(0.6);
        }
      }
    }
  }

  function drawables() {
    if (!show) return [];
    const s = show;
    const q = s.Q.find((st) => s.t >= st.t0 && s.t < st.t1) || s.Q[s.Q.length - 1];
    const u = clamp((s.t - q.t0) / q.d, 0, 1);
    const x = Math.round(lerp(q.x0, q.x1, u));
    const groundY = Math.round(lerp(q.y0, q.y1, u));
    const y = groundY - Math.round(q.h * Math.sin(Math.PI * u));
    const foxLayerY = q.inShelf ? Math.min(groundY, 62) : groundY;
    const list = [];

    // 便签
    list.push({
      y: 61.5,
      behindCurtain: false,
      draw(ctx) {
        const N = Nest.notes;
        if (s.t < s.P0 + 0.18) {
          N.drawNoteGraphic(ctx, s.oldNote.paper, s.oldNote.icon, s.NX, s.NY, 1, false);
        } else {
          const z = s.t - s.P0 - 0.18;
          if (z < 1.10) {
            const ox = s.NX + 2 + Math.round(3 * Math.sin(z * 6));
            const oy = s.NY + z * 16;
            const alpha = z < 0.80 ? 1 : Math.max(0, 1 - (z - 0.80) / 0.30);
            N.drawNoteGraphic(ctx, s.oldNote.paper, s.oldNote.icon, ox, oy, alpha, false);
          }
        }
        if (s.t >= s.P2 + 0.08) {
          const z = s.t - s.P2 - 0.08;
          N.drawNoteGraphic(ctx, s.nextNote.paper, s.nextNote.icon, s.NX, s.NY + (z < 0.10 ? 1 : 0), 1, false);
        }
        const zs = s.t - s.P2 - 0.12;
        if (zs > 0 && zs < 0.65) {
          const us = zs / 0.65;
          ctx.save();
          ctx.globalAlpha = us < 0.70 ? 1 : 0.5;
          ctx.drawImage(Nest.img.fx_star_gold, s.NX + 3, s.NY - 2 - Math.round(4 * (1 - (1 - us) ** 2)));
          ctx.restore();
        }
      },
    });

    // 狐狸和纸屑
    list.push({
      y: foxLayerY,
      behindCurtain: false,
      draw(ctx) {
        Nest.drawLitFox(ctx, `fox_${q.n}`, x, y, groundY, sp.sq, q.flip, {
          shadow: !q.inShelf || groundY >= 62,
        });

        if (s.t >= s.R1 - 0.25 && s.t < s.P2 + 0.08) {
          const [mx, my] = MO[q.n] || [6, -10];
          const px = q.flip ? x - mx - 4 : x + mx - 1;
          const py = y + my + 1;
          Nest.notes.drawNoteGraphic(ctx, s.nextNote.paper, s.nextNote.icon, px, py, 1, true);
        }

        const col = Nest.notes.PAPER_COLORS[s.nextNote.paper] || '#e3c987';
        ctx.fillStyle = col;
        for (let i = 0; i < 3; i++) {
          const z = s.t - s.R0 - 0.10 - i * 0.08;
          if (z > 0 && z < 0.45) {
            const cx = Math.round(s.bx + 3 + i * 2 + (i - 1) * z * 8);
            const cy = Math.round(s.by + 1 - 10 * z + 40 * z * z);
            ctx.fillRect(cx, cy, 1, 1);
          }
        }

        const zh = s.t - s.D1 - 0.95;
        if (zh > 0 && zh < 0.80) {
          ctx.drawImage(Nest.img.fx_heart, 64, 60 - Math.round((zh / 0.80) * 3));
        }
      },
    });

    return list;
  }

  Nest.on('roomTheme', (theme, _auto, meta) => {
    if (theme !== 'home' && show) cancel(true, !!(meta && (meta.instant || meta.auto)));
  });
  Nest.on('bookTaken', () => {
    if (show && show.t < show.R1) cancel(true);
  });

  Nest.stickShow = {
    start,
    cancel,
    isActive: () => !!show,
    update,
    drawables,
  };
})();
