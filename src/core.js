window.Nest = {};
window.Nest.hadPriorSave = (() => {
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith('hollow.')) return true;
    }
  } catch {}
  return false;
})();

(() => {
  const TIMES = ['day', 'dusk', 'night'];
  const POSES = [
    'idle_1', 'idle_3',
    'walk_0', 'walk_1', 'walk_2', 'walk_3',
    'sit_0', 'sit_1', 'sit_2',
    'sleep_0', 'sleep_1', 'sleep_ear', 'sleep_tail',
    'bow',
    'stretch_0', 'stretch_1', 'stretch_2',
    'sniff_0', 'sniff_1', 'sniff_2',
    'reach_0', 'reach_1',
    'drowsy_0', 'drowsy_1', 'drowsy_2',
    'cold_0', 'cold_1', 'cold_2',
    'chew_0', 'chew_1',
    'eat_0', 'eat_1', 'eat_2',
    'cake_0', 'cake_1', 'cake_2',
    'pudding_0', 'pudding_1', 'pudding_2',
    'yawn',
    'sip_0', 'sip_1',
    'write_0', 'write_1',
    'groom_0', 'groom_1', 'groom_2', 'groom_3', 'groom_4', 'groom_5',
    'grump', 'ear_0', 'ear_1', 'push_0', 'push_1', 'snub', 'wake_0',
    'happy_0', 'happy_1',
    'shock_0', 'shock_1', 'shock_puff_0', 'shock_puff_1',
    'settle_0', 'settle_1', 'settle_2', 'settle_3',
    'apple_hug', 'apple_bite_0', 'apple_bite_1', 'apple_look', 'apple_core',
    'apple_puff_0', 'apple_puff_1', 'apple_puff_2', 'apple_puff_3',
    'sneeze_0', 'sneeze_1',
  ];
  const HELD = [
    'held_0', 'held_2',
    'held_hug_0', 'held_hug_1',
    'held_freeze_0', 'held_freeze_1',
    'held_teary_0', 'held_teary_1',
    'held_doze_0', 'held_doze_1',
  ];
  const FOX = [...POSES, ...HELD].map((p) => `fox_${p}`);
  const FOX_PLAIN = [
    'fox_hum_0', 'fox_hum_1', 'fox_look',
    'fox_cry_sit_0', 'fox_cry_sit_1', 'fox_cry_sit_sob',
    'fox_cry_lie_0', 'fox_cry_lie_1', 'fox_cry_lie_sob', 'fox_cry_lie_breath',
    'fox_nap_0', 'fox_nap_1', 'fox_nap_open',
    'fox_full_0', 'fox_full_1', 'fox_full_open', 'fox_full_happy',
  ];
  const PROPS = [
    'cat', 'butterfly', 'butterfly_rest', 'butterfly_rest_up', 'apple', 'bell', 'bell_o', 'star', 'feather', 'ghost', 'sparkles',
    'apple_core', 'apple_roll_0', 'apple_roll_1', 'apple_roll_2', 'apple_roll_3',
    'apple_roll_4', 'apple_roll_5', 'apple_roll_6', 'apple_roll_7',
    'giftcat_ball_0', 'giftcat_ball_1', 'giftcat_ears', 'giftcat_grow', 'giftcat_curl',
    'giftcat_wake', 'giftcat_leap', 'giftcat_sit', 'giftcat_sniff', 'giftcat_squint', 'giftcat_puff',
    'giftcat_look', 'giftcat_reach',
    'plant_fern', 'plant_sprout', 'plant_bush', 'plant_tall',
  ];
  const GHOST_NEW = ['ghost_look', 'ghost_open', 'ghost_bite', 'ghost_chew_0', 'ghost_chew_1', 'ghost_happy', 'ghost_side', 'ghost_sleep'];
  const TOYS = [
    'book_closed', 'book_open', 'book_heart_1', 'book_heart_2', 'book_heart_3', 'book_heart_4', 'book_heart_5', 'book_heart_6',
    'camera', 'polaroid', 'gramophone', 'firecracker', 'firecracker_flying', 'paw_hold',
    'letter_pink', 'letter_news', 'letter_news_o0', 'letter_news_o1', 'letter_news_empty',
    'letter_roll_0', 'letter_roll_1', 'letter_roll_2', 'letter_roll_3', 'letter_roll_4', 'letter_roll_5',
  ];
  const CURIO = ['curio_gramo'];
  const SCARVES = ['plum', 'oat', 'red', 'blue'];
  const ROOM_FX = [
    'tree_star0', 'tree_star1', 'tree_lights_0', 'tree_lights_1', 'tree_lights_2',
    'glow_mush', 'glow_gh', 'glow_star',
    'gh_lit', 'curtain_open_mask',
    'cab_open', 'cab_open_home', 'ui_egg_q', 'fx_paw_firework',
    'home_curtain_mask', 'home_sky_mask', 'home_sky_bars',
    'scene_home', 'scene_xmas',
    'cam_flash_0', 'cam_flash_1',
    'steam_0', 'steam_1', 'steam_2',
    'spore_0', 'spore_1',
    'needle_0', 'needle_1',
    'shadow_day', 'shadow_night',
  ];
  const NOTES = [
    'note_paper_0', 'note_paper_1', 'note_paper_2', 'note_paper_3',
    'note_page_0', 'note_page_1', 'note_page_2', 'note_page_3',
    'note_star', 'note_line', 'note_heart', 'note_paw', 'note_leaf', 'note_moon',
    'note_flower', 'note_mush', 'note_snow', 'note_cookie', 'note_sun', 'note_fox',
  ];
  const FX_ICONS = [
    'fx_heart', 'fx_z', 'fx_exclaim', 'fx_exclaim_red', 'fx_exclaim_red_s', 'fx_question',
    'fx_dots', 'fx_tilde', 'fx_angry', 'fx_star', 'fx_star_gold',
    'fx_star_pale', 'fx_star_amber', 'fx_note', 'fx_sweat',
    'fx_loading_0', 'fx_loading_1', 'fx_loading_2', 'fx_loading_3',
    'fx_dust', 'fx_tear', 'fx_puff', 'fx_breath', 'fx_droplet',
    'fx_crumb_0', 'fx_crumb_1', 'fx_crumb_2',
    'fx_apple_0', 'fx_apple_1', 'fx_apple_2',
    'fx_spark_0', 'fx_spark_1', 'fx_spark_2',
    'fx_fur_0', 'fx_fur_1', 'fx_fur_2',
    'fx_petal_0', 'fx_petal_1', 'fx_petal_2',
    'fx_feather_0', 'fx_feather_1', 'fx_feather_2',
    'fx_needle_bit_0', 'fx_needle_bit_1', 'fx_needle_bit_2',
    'fx_burp_0', 'fx_burp_1', 'fx_burp_2', 'fx_burp_3',
    'fx_leaf_0', 'fx_leaf_1', 'fx_leaf_2',
  ];
  const SKY_EXTRA = [
    'sky_sun', 'sky_moon', 'sky_stars0', 'sky_stars1', 'sky_bars', 'sky_frost', 'sky_mask', 'sky_meteor',
    'sky_snow_0', 'sky_snow_1',
    'sky_bird_day_0', 'sky_bird_day_1', 'sky_bird_dusk_0', 'sky_bird_dusk_1',
    'sky_cloud_big_night', 'sky_cloud_small_night',
    'sky_cloud_big_dawn', 'sky_cloud_small_dawn',
    'sky_cloud_big_day', 'sky_cloud_small_day',
    'sky_cloud_big_dusk', 'sky_cloud_small_dusk',
  ];
  const FOOD = [
    'cocoa_2', 'cocoa_1', 'cocoa_0',
    'cocoa_2_o', 'cocoa_1_o', 'cocoa_0_o',
    'plate_3', 'plate_2', 'plate_1', 'plate_0',
    'plate_3_o', 'plate_2_o', 'plate_1_o', 'plate_0_o',
    'lemoncake_2', 'lemoncake_1', 'lemoncake_2_o', 'lemoncake_1_o',
    'pudding_2', 'pudding_1', 'pudding_2_o', 'pudding_1_o',
    'pudding_j0', 'pudding_j1', 'pudding_j0_o', 'pudding_j1_o',
    'cookie_one', 'cookie_one_o', 'cake_one', 'pudding_one',
    'pudding_mold', 'pudding_mold_o', 'pudding_mold_short', 'pudding_mold_short_o',
    'lemoncake_body', 'lemoncake_body_o', 'lemoncake_fall', 'lemoncake_fall_o',
    'lemon_top', 'lemon_top_o',
    'cocoa_jug_0', 'cocoa_jug_1', 'cocoa_jug_2', 'cocoa_jug_3', 'cocoa_jug_4',
    'cocoa_stream_0', 'cocoa_stream_1',
  ];

  const names = [];
  for (const t of TIMES) {
    for (const on of ['on', 'off']) {
      for (const c of ['open', 'closed']) {
        for (const m of ['bright', 'dim']) {
          names.push(`room_${t}_${on}_${c}_${m}`);
          for (const l of ['lamp', 'dark']) names.push(`home_${t}_${on}_${c}_${m}_${l}`);
        }
      }
    }
  }
  for (const f of FOX) names.push(f, `${f}_rim`);
  for (let b = 0; b < 4; b++) for (let k = 0; k < 3; k++) names.push(`gift_lid${b}_${k}`, `home_lid${b}_${k}`);
  for (const s of SCARVES) names.push(`stump_scarf_${s}`);
  for (let s = 0; s < 11; s++) names.push(`sky_bg${s}`, `sky_land${s}`);
  names.push(...FOX_PLAIN, ...PROPS, ...GHOST_NEW, ...SKY_EXTRA, ...ROOM_FX, ...NOTES, ...FX_ICONS, ...FOOD, ...TOYS, ...CURIO);

  const img = {};
  function load(name) {
    return new Promise((ok, bad) => {
      const im = new Image();
      im.onload = () => { img[name] = im; ok(); };
      im.onerror = () => bad(new Error(`有张图找不到了，${name}.png，重装一下试试`));
      im.src = `assets/${name}.png`;
    });
  }

  Nest.img = img;
  Nest.loadAll = () => Promise.all(names.map(load)).then(() => {
    for (const f of FOX) {
      img[f].rim = img[`${f}_rim`];
      img[f].fox = true;
    }
    for (const f of FOX_PLAIN) {
      img[f].rim = img.fox_sit_0_rim;
      img[f].fox = true;
    }
    if (img.butterfly) {
      const cv = document.createElement('canvas');
      cv.width = 7;
      cv.height = 5;
      const g = cv.getContext('2d');
      const cols = [[1, 0], [2, 1], [3, 3], [4, 5], [5, 6]];
      for (const [dx, sx] of cols) g.drawImage(img.butterfly, sx, 0, 1, 5, dx, 0, 1, 5);
      img.butterfly_flap = cv;
    }
  });
})();

// 工具
(() => {
  Nest.rnd = (a, b) => a + Math.random() * (b - a);
  Nest.clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  Nest.lerp = (a, b, p) => a + (b - a) * Nest.clamp(p, 0, 1);
  Nest.easeOut = (p) => { const x = Nest.clamp(p, 0, 1); return 1 - (1 - x) * (1 - x) * (1 - x); };
  Nest.easeIO = (p) => { const x = Nest.clamp(p, 0, 1); return x * x * (3 - 2 * x); };
  Nest.stepSpring = (sp, dt, substeps = 4) => {
    let rem = Math.max(0, dt);
    while (rem > 0) {
      const s = Math.min(0.05, rem);
      rem -= s;
      const h = s / substeps;
      for (let k = 0; k < substeps; k++) {
        sp.v += (-320 * sp.sq - 13 * sp.v) * h;
        sp.sq += sp.v * h;
      }
    }
  };
  Nest.kickSpring = (sp, sq) => {
    if (sq) { sp.sq = sq; sp.v = 0; }
  };
  Nest.todayKey = (d = new Date()) => d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
  Nest.compileSeq = (seq) => {
    let dur = 0;
    for (const s of seq) {
      s.t0 = dur;
      dur += s.d;
      s.t1 = dur;
    }
    return { seq, dur };
  };
  Nest.drawLitFox = (ctx, name, x, y, groundY, sq, flip = false, opts = null) => {
    const raw = Nest.img[name] || Nest.img.fox_sit_0;
    if (!raw) return null;
    const base = Nest.scarf.recolor(raw);
    const dw = Math.max(1, Math.round(base.width * (1 + sq * 0.8)));
    const dh = Math.max(1, Math.round(base.height * (1 - sq)));
    const im = Nest.squash(base, dw, dh, base.src || name);
    const sx = Math.round(x);
    const lift = Math.max(0, groundY - y);
    const showShadow = opts && opts.shadow != null ? opts.shadow : !name.startsWith('fox_sleep_');
    if (showShadow) {
      const half = Math.max(3, Math.round(5 - lift / 22));
      const baseAlpha = opts && opts.shadowAlpha != null ? opts.shadowAlpha : 0.25;
      Nest.light.drawShadow(ctx, sx - half, groundY, half * 2, Math.max(0.06, baseAlpha - lift / 80));
    }
    const ox = opts && opts.alignRight
      ? sx + 8 - im.width
      : Math.round(sx - 8 - Math.floor((im.width - 16) / 2));
    const oy = Math.round(y - im.height);
    const sampleY = opts && opts.sampleY != null ? opts.sampleY : (y - 6);
    const litIm = Nest.light.lit(im, sx, sampleY, 0.62);
    ctx.save();
    if (flip) {
      ctx.translate(ox * 2 + im.width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(litIm, ox, oy);
    ctx.restore();
    return { ox, oy, w: im.width, h: im.height };
  };
  Nest.foxShowBusy = (skip = null) => {
    const off = (k) => skip === k || (Array.isArray(skip) && skip.includes(k));
    if (!off('eggs') && Nest.eggs.isPlaying()) return true;
    if (!off('updateLetter') && Nest.updateLetter.ownsFox()) return true;
    if (!off('giftShows') && Nest.giftShows.isActive()) return true;
    if (!off('shove') && Nest.shove.isActive()) return true;
    if (!off('stickShow') && Nest.stickShow.isActive()) return true;
    if (!off('cabinetShow') && Nest.cabinetShow.ownsFox()) return true;
    if (!off('mealShow') && Nest.mealShow && Nest.mealShow.ownsFox()) return true;
    if (!off('leafShow') && Nest.leafShow && Nest.leafShow.ownsFox()) return true;
    return false;
  };

  Nest.mixin = (Target, Source, skip = []) => {
    for (const k of Object.getOwnPropertyNames(Source.prototype)) {
      if (k !== 'constructor' && !skip.includes(k)) {
        Object.defineProperty(Target.prototype, k, Object.getOwnPropertyDescriptor(Source.prototype, k));
      }
    }
  };

  // 存档
  Nest.store = (key) => ({
    load() { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } },
    save(v) { try { localStorage.setItem(key, JSON.stringify(v)); } catch {} },
  });

  // 事件
  const listeners = {};
  Nest.on = (name, fn) => { (listeners[name] ||= []).push(fn); };
  Nest.emit = (name, ...a) => { for (const fn of listeners[name] || []) fn(...a); };

  // 随机
  Nest.force = {};
  Nest.roll = (p, key) => (key && key in Nest.force ? Nest.force[key] : Math.random() < p);
  Nest.forced = (key, fallback) => (key in Nest.force ? Nest.force[key] : fallback());
  Nest.pick = (opts, key) => {
    if (key && key in Nest.force) return Nest.force[key];
    let r = Math.random() * opts.reduce((s, o) => s + o[1], 0);
    for (const o of opts) {
      r -= o[1];
      if (r <= 0) return o[0];
    }
    return opts[opts.length - 1][0];
  };

  // 计时
  const timers = [];
  Nest.after = (sec, fn, ...owners) => {
    const tasks = owners.map((c) => c.task);
    timers.push({ at: Nest.clock + sec, fn: () => { if (owners.every((c, k) => c.task === tasks[k])) fn(); } });
  };
  Nest.runTimers = () => {
    for (let i = timers.length - 1; i >= 0; i--) {
      if (Nest.clock >= timers[i].at) { const { fn } = timers[i]; timers.splice(i, 1); fn(); }
    }
  };
})();

// 日志
(() => {
  const KEY = 'hollow.log', MAX = 30, STUCK_SEC = 60, SAME_SEC = 60;
  const DOING = { idle: '发呆', hop: '蹦着走', jump: '跳过去', act: '在玩', fall: '往下掉' };
  const FINE = ['sleep', 'held'];

  const store = Nest.store(KEY);
  const raw = store.load();
  let list = Array.isArray(raw) ? raw : [];
  const save = () => store.save(list);

  const pad = (n) => String(n).padStart(2, '0');
  const stamp = (d = new Date()) => `${d.getMonth() + 1}月${d.getDate()}日 ${pad(d.getHours())}:${pad(d.getMinutes())}`;

  function add(kind, text, detail = '') {
    const last = list[0];
    if (last && last.kind === kind && last.text === text && Date.now() - last.at < SAME_SEC * 1000) {
      last.times = (last.times || 1) + 1;
    } else {
      const rec = { kind, text, at: Date.now(), time: stamp() };
      if (detail) rec.detail = detail;
      list.unshift(rec);
      list.length = Math.min(list.length, MAX);
    }
    save();
  }

  function error(e) {
    const where = String((e && e.stack) || '').split('\n').find((l) => /\.js:\d+/.test(l)) || '';
    const file = (where.match(/([\w.]+\.js):(\d+)/) || []).slice(1).join(' 第 ');
    add('出错了', `小狐狸这里出了点问题，${file ? `在${file} 行，` : ''}${(e && e.message) || e}`);
  }
  window.addEventListener('error', (ev) => error(ev.error || ev.message));
  window.addEventListener('unhandledrejection', (ev) => error(ev.reason));

  function describe(c, sec) {
    const h = Math.floor(Nest.minutes() / 60), m = Math.floor(Nest.minutes() % 60);
    const bits = [
      `state=${c.state}`, `x=${Math.round(c.x)}`, `y=${Math.round(c.y)}`,
      `屋里${pad(h)}:${pad(m)}`, `冷=${Math.round(c.cold || 0)}`,
    ];
    if (c.state === 'idle') bits.push(`wait=${(c.wait ?? NaN).toFixed(1)}`);
    if (c.state === 'act') {
      const next = c.done ? String(c.done).replace(/\s+/g, ' ').slice(0, 80) : '';
      bits.push(`第${c.si + 1}/${c.steps ? c.steps.length : 0}步 ${c.pose} 接着=${next}`);
    }
    if (c.state === 'hop') bits.push(`去=${Math.round(c.tx)},${Math.round(c.ty)}`);
    return {
      text: `小狐狸${DOING[c.state] || c.state}了${Math.round(sec)}秒没动，可能卡住了`,
      detail: `［${bits.join(' ')}］`,
    };
  }

  let seen = null;
  function watch(dt) {
    const c = Nest.fox;
    const mark = `${Math.round(c.x * 2)},${Math.round(c.y * 2)},${c.state},${c.pose},${c.si}`;
    if (FINE.includes(c.state) || !seen || seen.mark !== mark) { seen = { mark, t: 0, told: false }; return; }
    seen.t += dt;
    if (seen.t >= STUCK_SEC && !seen.told) {
      seen.told = true;
      const d = describe(c, seen.t);
      add('卡住了', d.text, d.detail);
    }
  }

  const text = () => list.map((r) => `${r.time} ${r.kind}${r.times > 1 ? `，又出了 ${r.times - 1} 次` : ''}，${r.text}${r.detail || ''}`).join('\n');

  Nest.log = {
    add, error, watch, text,
    list: () => list,
    clear() { list = []; save(); },
  };
})();
