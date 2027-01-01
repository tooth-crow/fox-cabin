(() => {
  const { clamp } = Nest;
  const ui = Nest.ui;
  const $ = (id) => document.getElementById(id);

  const bScene = $('bScene');
  const panel = $('scene');
  const sGrid = $('sGrid');
  const sAuto = $('sAuto');
  const sPrev = $('sPrev');
  const sNext = $('sNext');

  const PER_PAGE = 2;
  const SCENES = [
    { id: 'home', name: '默认木屋', img: 'scene_home', tip: '默认木屋。' },
    { id: 'xmas', name: '圣诞木屋', img: 'scene_xmas', tip: '圣诞木屋。' },
  ];

  let page = 0;

  function render() {
    if (!panel || !sGrid) return;
    const activeId = Nest.room.theme;
    const isAuto = !!Nest.room.auto;
    if (sAuto) sAuto.classList.toggle('on', isAuto);

    const totalPages = Math.max(1, Math.ceil(SCENES.length / PER_PAGE));
    page = clamp(page, 0, totalPages - 1);
    if (sPrev) sPrev.disabled = page <= 0;
    if (sNext) sNext.disabled = page >= totalPages - 1;
    const sPage = $('sPage');
    if (sPage) sPage.textContent = `第 ${page + 1} 页`;

    const slice = SCENES.slice(page * PER_PAGE, (page + 1) * PER_PAGE);
    sGrid.innerHTML = '';
    for (const sc of slice) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'sCard' + (sc.id === activeId ? ' active' : '');
      const cv = document.createElement('canvas');
      cv.width = 120;
      cv.height = 90;
      const im = Nest.img[sc.img];
      if (im) {
        const g = cv.getContext('2d');
        g.imageSmoothingEnabled = false;
        g.drawImage(im, 0, 0);
      }
      btn.append(cv);
      ui.bindTip(btn, sc.tip);
      btn.onclick = () => {
        Nest.room.setTheme(sc.id);
        render();
        ui.refreshTip();
      };
      sGrid.appendChild(btn);
    }
  }

  if (sAuto) {
    sAuto.onclick = () => {
      Nest.room.setAuto(!Nest.room.auto);
      render();
      ui.refreshTip();
    };
  }
  if (sPrev) {
    sPrev.onclick = () => {
      if (page > 0) { page--; render(); }
    };
  }
  if (sNext) {
    sNext.onclick = () => {
      const totalPages = Math.max(1, Math.ceil(SCENES.length / PER_PAGE));
      if (page + 1 < totalPages) { page++; render(); }
    };
  }

  ui.registerGroup(bScene, [panel]);
  ui.registerTips({
    sAuto: '根据节日变化屋子布景。',
  });

  if (bScene) {
    bScene.onclick = () => {
      if (!ui.toggleHome(panel)) return;
      page = Math.max(0, Math.floor(SCENES.findIndex((sc) => sc.id === Nest.room.theme) / PER_PAGE));
      render();
    };
  }

  Nest.on('roomTheme', () => {
    if (panel && !panel.hidden) {
      render();
      ui.refreshTip();
    }
  });

  Nest.sceneUi = { render };
})();
