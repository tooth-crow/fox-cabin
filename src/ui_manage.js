(() => {
  const desk = window.desk;
  const ui = Nest.ui;
  const $ = (id) => document.getElementById(id);

  // 设置面板
  const bManage = $('bManage');
  const manage = $('manage');
  const mVer = $('mVer');
  const pPin = $('pPin'), pPinT = $('pPinT'), pPinS = $('pPinS');
  const pAuto = $('pAuto'), pAutoT = $('pAutoT'), pAutoS = $('pAutoS');
  const pUpdate = $('pUpdate');
  const pQuit = $('pQuit');

  // 日志面板
  const bLog = $('bLog');
  const log = $('log');
  const logCount = $('logCount');
  const logList = $('logList');
  const prev = $('logPrev'), next = $('logNext'), copy = $('logCopy'), clear = $('logClear');

  const PER_PAGE = 3;
  let page = 0;
  let clearTimer = null;
  let curPin = true;
  let curAuto = true;
  let appVer = (mVer.textContent || '').replace(/^v/, '') || '0.1.14';
  let pendingUpdate = null;

  function resetClearBtn() {
    if (clearTimer) { clearTimeout(clearTimer); clearTimer = null; }
    clear.textContent = '清空';
  }

  ui.registerGroup(bManage, [manage]);
  ui.registerGroup(bLog, [log], (except) => {
    if (except !== log) resetClearBtn();
  });

  ui.registerTips({
    pPin: '窗口永远悬浮在最上面。',
    pAuto: '开机自动打开。',
    pUpdate: '更新完会重启，请等待。',
    pQuit: '关闭小屋。',
    logHeadRow: '出错的时候会记在这里。',
  });

  function renderUpdateBadge() {
    bManage.classList.toggle('hasUpdate', !!pendingUpdate);
    if (pendingUpdate) {
      ui.setTag(mVer, `有新版本 v${pendingUpdate.version}`, '');
      if (!pUpdate.disabled || !desk) pUpdate.textContent = '现在更新';
      pUpdate.classList.add('hasUpdate');
    } else {
      ui.setTag(mVer, `v${appVer}`, 'dim');
      if (!pUpdate.disabled || !desk) pUpdate.textContent = '检查更新';
      pUpdate.classList.remove('hasUpdate');
    }
  }

  function setPendingUpdate(ver) {
    const clean = ver ? String(ver).replace(/^v/i, '').trim() : '';
    pendingUpdate = clean ? { version: clean } : null;
    renderUpdateBadge();
    ui.refreshTip();
  }

  function renderManageInfo() {
    renderUpdateBadge();
    if (!desk) {
      ui.setTile(pPinT, pPinS, '仅桌面版可用', false);
      ui.setTile(pAutoT, pAutoS, '仅桌面版可用', false);
      pPin.disabled = true;
      pAuto.disabled = true;
      pUpdate.disabled = true;
      pQuit.disabled = true;
      return;
    }
    ui.setTile(pPinT, pPinS, curPin ? '已开 浮在最上层' : '已关 正常叠放', curPin);
    ui.setTile(pAutoT, pAutoS, curAuto ? '已开 随电脑启动' : '已关 仅手动打开', curAuto);
  }

  async function syncManageFlags() {
    if (!desk) {
      renderManageInfo();
      return;
    }
    const [pinned, autoStart, ver] = await Promise.all([
      desk.isPinned(),
      desk.isAutoStart(),
      desk.getVersion ? desk.getVersion() : Promise.resolve(''),
    ]);
    curPin = pinned;
    curAuto = autoStart;
    if (ver) appVer = ver;
    renderManageInfo();
  }

  bManage.onclick = () => {
    if (!ui.toggleHome(manage)) return;
    syncManageFlags().catch(() => {});
  };

  pPin.onclick = async () => {
    if (!desk) return;
    curPin = await desk.togglePin();
    renderManageInfo();
  };

  pAuto.onclick = async () => {
    if (!desk) return;
    curAuto = await desk.toggleAutoStart();
    renderManageInfo();
  };

  pQuit.onclick = () => {
    if (desk && desk.quit) desk.quit();
  };

  if (desk && desk.onUpdateStatus) {
    desk.onUpdateStatus((s) => {
      if (!s) return;
      if (s.state === 'checking') pUpdate.textContent = '检查中';
      else if (s.state === 'downloading') pUpdate.textContent = `下载 ${s.pct || 0}%`;
      else if (s.state === 'installing') pUpdate.textContent = '安装中';
    });
  }

  pUpdate.onclick = async () => {
    if (!desk || !desk.update || pUpdate.disabled) return;
    pUpdate.disabled = true;
    pUpdate.textContent = pendingUpdate ? '准备下载' : '检查中';
    try {
      const r = await desk.update();
      if (r && r.ok) {
        if (r.latest) {
          setPendingUpdate(null);
          Nest.updateLetter.cancel();
          pUpdate.textContent = '已是最新';
          setTimeout(() => { pUpdate.disabled = false; renderUpdateBadge(); }, 2200);
        } else {
          Nest.updateLetter.cancel();
          pUpdate.textContent = '准备重启';
        }
        return;
      }
      ui.showNote(`更新失败，${(r && r.msg) || '稍后再试'}，点一下关掉。`);
    } catch (e) {
      Nest.log.error(e);
      ui.showNote('更新失败，稍后再试，点一下关掉。');
    }
    pUpdate.textContent = '更新失败';
    setTimeout(() => { pUpdate.disabled = false; renderUpdateBadge(); }, 3000);
  };

  function makeEmptyLogRow() {
    const row = document.createElement('div');
    row.className = 'logRow empty';
    const raw = Nest.img.fox_sleep_0;
    if (raw) {
      const im = Nest.scarf.recolor(raw);
      const cv = document.createElement('canvas');
      cv.className = 'logNap';
      cv.width = 16;
      cv.height = 10;
      const g = cv.getContext('2d');
      g.imageSmoothingEnabled = false;
      g.drawImage(im, 0, -6);
      row.appendChild(cv);
    }
    const label = document.createElement('span');
    label.textContent = '小狐狸好好的。';
    row.appendChild(label);
    return row;
  }

  function showLog() {
    const all = Nest.log.list();
    const paged = ui.paginate(all, page, PER_PAGE, prev, next);
    page = paged.page;
    ui.setTag(logCount, all.length ? `共 ${all.length} 条` : '没有出错', all.length ? 'alert' : 'dim');
    logList.replaceChildren(...(all.length ? paged.slice.map((r) => {
      const row = document.createElement('div');
      row.className = 'logRow';
      const head = document.createElement('b');
      head.textContent = `${r.time} ${r.kind}${r.times > 1 ? `，又出了 ${r.times - 1} 次` : ''}`;
      const body = document.createElement('span');
      body.textContent = r.text;
      row.append(head, body);
      return row;
    }) : [makeEmptyLogRow()]));
    ui.refreshTip();
  }

  function openForUpdate(ver) {
    if (ver) setPendingUpdate(ver);
    ui.showPanel(manage);
    syncManageFlags().catch(() => {});
  }

  Nest.manageUi = {
    setPendingUpdate,
    openForUpdate,
    getPendingUpdate: () => pendingUpdate,
  };

  bLog.onclick = () => {
    if (!ui.toggleHome(log)) return;
    page = 0;
    showLog();
  };
  prev.onclick = () => { page--; showLog(); };
  next.onclick = () => { page++; showLog(); };

  copy.onclick = async () => {
    const text = Nest.log.text() || '没有出错。';
    let ok = false;
    try {
      if (desk && desk.copy) ok = await desk.copy(text);
      else if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        ok = true;
      }
    } catch (e) {
      if (desk) Nest.log.error(e);
    }
    copy.textContent = ok ? '复制好了' : '没复制上';
    setTimeout(() => { copy.textContent = '复制'; }, 1200);
  };

  clear.onclick = () => {
    if (clear.textContent !== '确定') {
      clear.textContent = '确定';
      if (clearTimer) clearTimeout(clearTimer);
      clearTimer = setTimeout(resetClearBtn, 2000);
      return;
    }
    Nest.log.clear();
    resetClearBtn();
    showLog();
  };
})();
