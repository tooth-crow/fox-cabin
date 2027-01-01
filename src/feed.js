(() => {
  const { clamp } = Nest;
  const store = Nest.store('hollow.feed');

  const DEFAULT_VAL = 84;
  const FLOOR = 25;
  const LINES = { full: 85, hungry: 45, starve: 30 };
  const AWAKE_DROP = 1 / 150;
  const SLEEP_DROP = 1 / 600;
  const OFFLINE_MAX_LOSS = 15;
  const SAVE_EVERY = 30;

  let cur = DEFAULT_VAL;
  let saveTimer = 0;
  const listeners = [];

  function notify() {
    for (const fn of listeners) {
      try { fn(); } catch {}
    }
  }

  function save() {
    store.save({ val: Math.round(cur * 10) / 10, at: Date.now() });
  }

  (function load() {
    const raw = store.load();
    if (!raw || typeof raw !== 'object') {
      save();
      return;
    }
    const elapsed = Math.max(0, ((Date.now() - (raw.at || Date.now())) / 1000) || 0);
    const base = typeof raw.val === 'number' && Number.isFinite(raw.val) ? clamp(raw.val, FLOOR, 100) : DEFAULT_VAL;
    const loss = Math.min(OFFLINE_MAX_LOSS, elapsed * SLEEP_DROP);
    cur = clamp(Math.max(FLOOR, base - loss), FLOOR, 100);
    save();
  })();

  window.addEventListener('beforeunload', save);

  const value = () => Math.round(clamp(cur, FLOOR, 100));
  const exact = () => clamp(cur, FLOOR, 100);
  const isFull = () => cur >= LINES.full;
  const isHungry = () => cur < LINES.hungry;
  const isStarving = () => cur < LINES.starve;

  function eat(amt) {
    cur = clamp(cur + (Number(amt) || 0), FLOOR, 100);
    Nest.fox.ateAt = Nest.clock;
    save();
    notify();
  }

  function spend(amt = 1) {
    const n = Number(amt) || 0;
    if (n <= 0) return;
    cur = clamp(Math.max(FLOOR, cur - n), FLOOR, 100);
    save();
    notify();
  }

  function set(val) {
    cur = clamp(Number(val) || 0, FLOOR, 100);
    save();
    notify();
  }

  function update(dt) {
    const sleeping = Nest.fox.sleeping();
    const simDt = dt * (Nest.simScale || 1);
    const next = Math.max(FLOOR, cur - (sleeping ? SLEEP_DROP : AWAKE_DROP) * simDt);
    const prevRound = Math.round(cur);
    cur = clamp(next, FLOOR, 100);
    if (Math.round(cur) !== prevRound) notify();
    saveTimer += dt;
    if (saveTimer >= SAVE_EVERY) {
      saveTimer = 0;
      save();
    }
  }

  Nest.feed = {
    LINES,
    FLOOR,
    AWAKE_DROP,
    SLEEP_DROP,
    OFFLINE_MAX_LOSS,
    value,
    exact,
    isFull,
    isHungry,
    isStarving,
    eat,
    spend,
    set,
    update,
    save,
    onChange: (fn) => { listeners.push(fn); },
  };
})();
