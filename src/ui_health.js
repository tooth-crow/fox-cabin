(() => {
  const ui = Nest.ui;
  const $ = (id) => document.getElementById(id);

  const DOM_REFRESH_SEC = 0.3;
  const RECENT_EAT_SEC = 12;
  const POKE_WINDOW_SEC = 2.2;
  const POKE_MANY_COUNT = 4;
  const ANGRY_SEC = 8;
  const WAKE_LOW_LINE = 50;

  const bHealth = $('bHealth');
  const panel = $('health');
  const summaryEl = $('hSummary');
  const cvs = $('hAvFox');
  const box = cvs ? cvs.parentElement : null;
  const infoEl = box ? box.nextElementSibling : null;
  const tagEl = $('hFoxTag');
  const feedBar = $('hFoxFeedBar');
  const feedNum = $('hFoxFeedNum');
  const wakeBar = $('hFoxWakeBar');
  const wakeNum = $('hFoxWakeNum');

  const card = {
    action: null,
    idleIn: null,
    lastIdle: null,
    blinkIn: 2.2,
    blinkLeft: 0,
    pokes: [],
    sleepZCycle: -1,
    fx: [],
  };
  let lastDomAt = -999;
  let lastAnimAt = -999;
  let prevFeedVal = null;
  let prevWakeVal = null;

  function bumpBar(fillEl) {
    const bar = fillEl && fillEl.parentElement;
    if (!bar) return;
    bar.classList.remove('bump');
    void bar.offsetWidth;
    bar.classList.add('bump');
  }

  const lines = () => Nest.feed.LINES;

  ui.registerGroup(bHealth, [panel], (except) => {
    if (except !== panel) {
      card.action = null;
      card.idleIn = null;
      card.pokes = [];
      card.fx.length = 0;
      card.sleepZCycle = -1;
      lastAnimAt = -999;
    }
  });

  ui.registerTips({
    hHeadRow: '戳戳它。',
  });
  ui.bindTip(box, '戳戳它。');
  ui.bindTip(infoEl, '人，记得喂。');

  function isAngry(f) {
    if (f.sleeping()) return false;
    if (card.action && card.action.kind === 'pokeMany') return true;
    return (f.angryUntil || 0) > Nest.clock;
  }

  function moodState(f, feedVal) {
    const L = lines();
    if (f.sleeping()) {
      return f.napping
        ? { text: '打盹', say: '就眯一下', cls: 'dim' }
        : { text: '做梦中', say: '嘘', cls: 'dim' };
    }
    if (isAngry(f)) return { text: '生气', say: '不理人', cls: 'alert' };
    if (feedVal < L.starve) return { text: '难过', say: '没人喂', cls: 'alert' };
    if (feedVal < L.hungry) return { text: '肚子咕咕', say: '有饼干吗', cls: 'alert' };
    if (f.shivering) return { text: '发抖', say: '好冷好冷', cls: 'sky' };
    if (Nest.alert.half(f) || Nest.alert.groggy(f)) return { text: '没睡醒', say: '这是哪', cls: 'sky' };
    if (Nest.alert.drowsy(f)) return { text: '犯困', say: '眼睛睁不开', cls: 'sky' };
    if (feedVal >= L.full) return { text: '满足', say: '圆滚滚', cls: 'gold' };
    return { text: '开心', say: '今天很好', cls: 'gold' };
  }

  function spawnFx(kind, x, y, life) {
    if (card.fx.length >= 4) card.fx.shift();
    card.fx.push({ kind, x, y, age: 0, life });
  }

  function resetOnOpen() {
    card.action = null;
    card.idleIn = null;
    card.pokes = [];
    card.fx.length = 0;
    card.sleepZCycle = -1;
    card.blinkIn = 1.8 + Math.random() * 2.4;
    card.blinkLeft = 0;
    prevFeedVal = null;
    prevWakeVal = null;
    if (Nest.fox.sleeping()) spawnFx('z', 15, 5, 1.5);
  }

  // 戳头像
  function pokeAvatar() {
    const f = Nest.fox;
    if (!f) return;
    if (f.sleeping()) {
      spawnFx('z', 15, 5, 1.4);
      return;
    }
    if (card.action && card.action.kind === 'pokeMany') return;
    const now = Nest.clock || 0;
    card.pokes = card.pokes.filter((t) => now - t < POKE_WINDOW_SEC).concat(now);
    card.idleIn = null;
    if (card.pokes.length >= POKE_MANY_COUNT) {
      card.pokes = [];
      card.action = { kind: 'pokeMany', t: 0, dur: 4.8 };
      f.getAngry(ANGRY_SEC);
      renderDom();
    } else {
      card.action = { kind: 'poke', t: 0, dur: 2.0 };
      if ((f.angryUntil || 0) > now) f.calmDown();
    }
  }

  if (box) box.addEventListener('click', pokeAvatar);

  const IDLE_POOL = ['ear', 'yawn', 'lick', 'look'];

  function isCalm(f, feedVal) {
    const L = lines();
    return !f.sleeping() && !f.shivering && !Nest.alert.drowsy(f)
      && feedVal >= L.hungry && feedVal < L.full && (Nest.clock - (f.ateAt || -999) >= RECENT_EAT_SEC);
  }

  function stepTimers(f, feedVal, dt) {
    if (card.action) {
      card.action.t += dt;
      if (card.action.t >= card.action.dur) {
        const wasAngry = card.action.kind === 'pokeMany';
        card.action = null;
        if (wasAngry) {
          f.calmDown();
          renderDom();
        }
      }
    }
    for (let i = card.fx.length - 1; i >= 0; i--) {
      card.fx[i].age += dt;
      if (card.fx[i].age >= card.fx[i].life) card.fx.splice(i, 1);
    }

    if (f.sleeping()) {
      const cyc = Math.floor((Nest.clock + 1.4) / 3.2);
      if (cyc !== card.sleepZCycle) {
        card.sleepZCycle = cyc;
        spawnFx('z', 15, 5, 1.6);
      }
      card.idleIn = null;
      return;
    }

    if (card.blinkLeft > 0) {
      card.blinkLeft = Math.max(0, card.blinkLeft - dt);
    } else {
      card.blinkIn -= dt;
      if (card.blinkIn <= 0) {
        card.blinkLeft = 0.14;
        card.blinkIn = 2.4 + Math.random() * 2.8;
      }
    }

    if (card.action || !isCalm(f, feedVal)) {
      card.idleIn = null;
      return;
    }
    if (card.idleIn == null) card.idleIn = 5.5 + Math.random() * 4.0;
    card.idleIn -= dt;
    if (card.idleIn > 0) return;

    const pool = IDLE_POOL.filter((m) => m !== card.lastIdle);
    const pick = pool[Math.floor(Math.random() * pool.length)];
    card.lastIdle = pick;
    card.idleIn = null;
    if (pick === 'ear') {
      const dbl = Math.random() < 0.45;
      card.action = { kind: 'idle', mode: dbl ? 'ear2' : 'ear', t: 0, dur: dbl ? 1.0 : 0.5 };
    } else if (pick === 'yawn') {
      card.action = { kind: 'idle', mode: 'yawn', t: 0, dur: 2.6 };
    } else if (pick === 'lick') {
      card.action = { kind: 'idle', mode: 'lick', t: 0, dur: 1.6 };
    } else {
      card.action = { kind: 'idle', mode: 'look', t: 0, dur: 1.4 };
    }
  }

  // 头像动画
  function evalFrame(f, feedVal, now) {
    const L = lines();

    if (card.action && (card.action.kind === 'poke' || card.action.kind === 'pokeMany')) {
      const t = card.action.t;
      if (card.action.kind === 'poke') {
        if (t < 0.25) return { img: 'fox_happy_0', dx: 0, dy: 0, breath: false, fx: [] };
        if (t < 0.60) return { img: 'fox_happy_0', dx: 1, dy: 0, breath: false, fx: [['heart', 15, 4 - Math.round((t - 0.25) * 6)]] };
        if (t < 1.40) return { img: 'fox_happy_0', dx: 0, dy: 0, breath: false, fx: [['heart', 15, 2 - Math.round((t - 0.60) * 2)]] };
        return { img: 'fox_sit_0', dx: 0, dy: 0, breath: false, fx: [] };
      }
      if (t < 0.45) return { img: 'fox_sit_0', dx: 0, dy: t < 0.15 ? -1 : 0, breath: false, fx: [['exclaim', 15, 2]] };
      if (t < 1.60) return { img: 'fox_grump', dx: 0, dy: 0, breath: false, fx: [['angry', 15, 3]] };
      if (t < 3.40) return { img: 'fox_snub', dx: 0, dy: 0, breath: false, fx: t > 1.90 ? [['dots', 4, 3]] : [] };
      if (t < 4.40) return { img: 'fox_sit_2', dx: 0, dy: 0, breath: false, fx: [] };
      return { img: 'fox_sit_0', dx: 0, dy: 0, breath: false, fx: [] };
    }

    if (f.sleeping()) {
      const ph = (now % 3.2) / 3.2;
      return { img: ph > 0.08 && ph < 0.48 ? 'fox_sleep_1' : 'fox_sleep_0', dx: 0, dy: 0, breath: false, fx: [] };
    }

    if (feedVal < L.hungry) {
      const c = now % 5.0;
      const fx = [];
      if (c < 1.2) return { img: c > 0.6 && c < 0.74 ? 'fox_sit_1' : 'fox_sit_0', dx: 0, dy: 0, breath: false, fx };
      if (c < 2.6) {
        if (c > 1.6) fx.push(['tilde', 15 + (Math.floor(c * 6) % 2), 17 - Math.round((c - 1.6) * 2)]);
        return { img: 'fox_sniff_2', dx: 0, dy: 0, breath: false, fx };
      }
      if (c > 2.9) fx.push(['dots', 14, 2]);
      return { img: 'fox_sit_2', dx: 0, dy: 0, breath: false, fx };
    }

    if (f.shivering) {
      const c = now % 3.6;
      const dx = (c > 0.4 && c < 0.7) || (c > 2.6 && c < 2.85) ? (Math.floor(c * 8) % 2) : 0;
      const fx = [];
      if (c > 1.1 && c < 2.5) {
        const u = (c - 1.1) / 1.4;
        fx.push(['breath', 17 + Math.round(u), 11 - Math.round(u * 4)]);
      }
      return { img: 'fox_cold_0', dx, dy: 0, breath: false, fx };
    }

    if (Nest.alert.drowsy(f)) {
      const c = now % 4.6;
      if (c < 1.0) return { img: 'fox_drowsy_0', dx: 0, dy: 0, breath: false, fx: [] };
      if (c < 2.2) return { img: 'fox_drowsy_1', dx: 0, dy: 0, breath: false, fx: [['z', 15, 4 - Math.round((c - 1.0) * 2)]] };
      if (c < 2.5) return { img: 'fox_sit_0', dx: 0, dy: -1, breath: false, fx: [] };
      if (c < 3.3) return { img: c < 2.9 ? 'fox_sit_0' : 'fox_sit_1', dx: 0, dy: 0, breath: false, fx: [] };
      return { img: 'fox_drowsy_0', dx: 0, dy: 0, breath: false, fx: [] };
    }

    if (feedVal >= L.full || now - (f.ateAt || -999) < RECENT_EAT_SEC) {
      const c = now % 4.0;
      const dx = c < 2.8 ? Math.round(Math.sin((c * Math.PI * 2) / 2.0) * 1) : 0;
      const fx = c < 2.8 ? [['heart', 14, 4 - Math.round(((c % 2.0) / 2.0) * 3)]] : [];
      return { img: c < 2.8 ? 'fox_happy_0' : 'fox_happy_1', dx, dy: 0, breath: false, fx };
    }

    let breath = Math.sin((now * Math.PI * 2) / 2.8) > 0.15;
    let img = 'fox_sit_0';
    const fx = [];
    if (card.action && card.action.kind === 'idle') {
      const { mode, t: u } = card.action;
      if (mode === 'ear') img = u < 0.35 ? 'fox_ear_0' : 'fox_sit_0';
      else if (mode === 'ear2') img = u < 0.25 || (u > 0.45 && u < 0.70) ? 'fox_ear_0' : 'fox_sit_0';
      else if (mode === 'look') img = 'fox_sit_2';
      else if (mode === 'lick') {
        img = u < 0.2 || u > 1.4 ? 'fox_groom_0' : (Math.floor((u - 0.2) / 0.3) % 2 === 0 ? 'fox_groom_2' : 'fox_groom_0');
        breath = false;
      } else if (mode === 'yawn') {
        if (u < 0.3) img = 'fox_sit_1';
        else if (u < 1.3) {
          img = 'fox_sit_1';
          breath = true;
          fx.push(['tilde', 16, 3 - Math.round((u - 0.3) * 3)]);
        } else if (u < 1.7) {
          img = 'fox_sit_1';
          breath = false;
        } else if (u < 2.4) {
          img = 'fox_sit_0';
          breath = false;
          fx.push(['tear', 14, 12]);
        } else {
          img = 'fox_sit_1';
          breath = false;
        }
      }
    }
    if (card.blinkLeft > 0 && img === 'fox_sit_0') img = 'fox_sit_1';
    return { img, dx: 0, dy: 0, breath, fx };
  }

  function drawAvatar(f, feedVal, dt) {
    if (!cvs) return;
    if (dt > 0) stepTimers(f, feedVal, dt);
    const g = cvs.getContext('2d');
    g.imageSmoothingEnabled = false;
    g.clearRect(0, 0, cvs.width, cvs.height);

    const fr = evalFrame(f, feedVal, Nest.clock);
    const raw = Nest.img[fr.img] || Nest.img.fox_sit_0;
    if (!raw) return;
    let im = Nest.scarf.recolor(raw);
    if (fr.breath) im = Nest.sprite.inhale(im);
    const x = Math.floor((cvs.width - im.width) / 2) + (fr.dx || 0);
    const y = 21 - im.height + (fr.dy || 0);
    g.drawImage(im, x, y);

    for (const [kind, fxX, fxY] of fr.fx) {
      const fim = Nest.img[`fx_${kind}`];
      if (fim) g.drawImage(fim, fxX, fxY);
    }
    for (const fx of card.fx) {
      const p = fx.age / fx.life;
      const fim = Nest.img[`fx_${fx.kind}`];
      if (!fim) continue;
      g.globalAlpha = Math.max(0, 1 - Math.max(0, (p - 0.65) / 0.35));
      g.drawImage(fim, Math.round(fx.x), Math.round(fx.y - p * 3.5));
      g.globalAlpha = 1;
    }
  }

  function renderDom() {
    const f = Nest.fox;
    if (!f) return 84;
    const L = lines();
    const feedVal = Nest.feed.value();
    const wakeVal = Nest.alert.value(f);
    const mood = moodState(f, feedVal);

    ui.setTag(summaryEl, mood.say, mood.cls);
    ui.setTag(tagEl, mood.text, mood.cls);

    if (prevFeedVal !== null && feedVal > prevFeedVal) bumpBar(feedBar);
    if (prevWakeVal !== null && wakeVal > prevWakeVal) bumpBar(wakeBar);
    prevFeedVal = feedVal;
    prevWakeVal = wakeVal;

    const feedCls = feedVal < L.hungry ? 'alert' : '';
    feedBar.style.width = `${feedVal}%`;
    feedBar.className = 'hFill' + (feedCls ? ` ${feedCls}` : '');
    feedNum.textContent = String(feedVal);
    feedNum.className = 'hNum' + (feedCls ? ` ${feedCls}` : '');

    const wakeCls = wakeVal < WAKE_LOW_LINE ? 'dim' : 'sky';
    wakeBar.style.width = `${wakeVal}%`;
    wakeBar.className = `hFill ${wakeCls}`;
    wakeNum.textContent = String(wakeVal);
    wakeNum.className = `hNum ${wakeCls}`;
    return feedVal;
  }

  function render() {
    if (!Nest.fox) return;
    const feedVal = renderDom();
    drawAvatar(Nest.fox, feedVal, 0);
    lastDomAt = Nest.clock;
    lastAnimAt = Nest.clock;
  }

  function draw() {
    if (panel.hidden || !Nest.fox) return;
    const dt = lastAnimAt < 0 ? 0 : Math.min(0.1, Math.max(0, Nest.clock - lastAnimAt));
    lastAnimAt = Nest.clock;
    const feedVal = Nest.feed.value();
    drawAvatar(Nest.fox, feedVal, dt);
    if (Nest.clock - lastDomAt >= DOM_REFRESH_SEC || Nest.clock < lastDomAt) {
      renderDom();
      lastDomAt = Nest.clock;
    }
  }

  bHealth.onclick = () => {
    if (!ui.toggleHome(panel)) return;
    resetOnOpen();
    render();
  };

  Nest.feed.onChange(() => { if (!panel.hidden) render(); });
  Nest.on('wakeChanged', () => { if (!panel.hidden) render(); });
  Nest.on('foxMood', () => { if (!panel.hidden) renderDom(); });
  Nest.on('scarfSwapped', () => { if (!panel.hidden) render(); });

  Nest.healthUi = { render, draw, pokeAvatar, resetOnOpen };
})();
