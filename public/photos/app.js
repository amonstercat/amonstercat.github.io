(() => {
  'use strict';

  const allPhotos = window.PLOG_PHOTOS || [];
  const chapters = window.PLOG_CHAPTERS || [];
  const tracks = window.PLOG_BGM_TRACKS || [];
  if (!allPhotos.length) return;

  const $ = (id) => document.getElementById(id);
  const stage = $('stage');
  const photograph = $('photograph');
  const layerA = $('layerA');
  const layerB = $('layerB');
  const marks = $('marks');
  const clearMarksBtn = $('clearMarks');
  const chaptersNav = $('chapters');
  const modeButton = $('modeButton');
  const stageHint = $('stageHint');
  const frameCaption = $('frameCaption');
  const frameNum = $('frameNum');
  const framePlace = $('framePlace');
  const frameTitle = $('frameTitle');
  const statusEl = $('status');

  const sheetDialog = $('sheetDialog');
  const sheetTabs = $('sheetTabs');
  const sheetGrid = $('sheetGrid');
  const sheetSubtitle = $('sheetSubtitle');

  const viewer = $('viewer');
  const viewerImage = $('viewerImage');
  const viewerKicker = $('viewerKicker');
  const viewerTitle = $('viewerTitle');
  const viewerDescription = $('viewerDescription');
  const originalLink = $('originalLink');

  const bgmDock = $('bgmDock');
  const bgmPlay = $('bgmPlay');
  const bgmSide = $('bgmSide');
  const bgmTrack = $('bgmTrack');
  const bgmArtist = $('bgmArtist');
  const bgmSwitch = $('bgmSwitch');
  const bgmProgress = $('bgmProgress');

  let activeChapter = 'all';
  let roll = allPhotos.slice();
  let current = 0;
  let activeLayer = layerA;
  let idleLayer = layerB;
  let stampCount = 0;
  let announcementTimer = 0;
  let hintDismissed = false;

  const cache = new Map();
  function preload(photo) {
    if (!photo) return null;
    if (cache.has(photo.id)) return cache.get(photo.id);
    const img = new Image();
    img.decoding = 'async';
    img.src = photo.src;
    cache.set(photo.id, img);
    return img;
  }

  function preloadNeighbors() {
    if (!roll.length) return;
    preload(roll[current]);
    preload(roll[(current + 1) % roll.length]);
    preload(roll[(current + 2) % roll.length]);
    preload(roll[(current - 1 + roll.length) % roll.length]);
  }

  function announce(text) {
    clearTimeout(announcementTimer);
    statusEl.textContent = '';
    announcementTimer = setTimeout(() => {
      statusEl.textContent = text;
    }, 30);
  }

  function dismissHint() {
    if (hintDismissed) return;
    hintDismissed = true;
    stageHint.classList.add('is-hidden');
  }

  setTimeout(dismissHint, 6800);

  function updateClearLabel() {
    clearMarksBtn.textContent = stampCount > 0 ? `Am I dreaming? (${stampCount})` : 'Am I dreaming?';
  }

  function renderChapters() {
    chaptersNav.replaceChildren();
    chapters.forEach((ch) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'chapter-btn' + (ch.id === activeChapter ? ' is-active' : '');
      btn.dataset.chapter = ch.id;
      btn.setAttribute('aria-pressed', ch.id === activeChapter ? 'true' : 'false');
      btn.textContent = ch.label;
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        selectChapter(ch.id);
      });
      chaptersNav.appendChild(btn);
    });
  }

  function selectChapter(chapterId, targetPhotoId = null) {
    activeChapter = chapterId;
    roll = chapterId === 'all'
      ? allPhotos.slice()
      : allPhotos.filter((p) => p.chapter === chapterId);
    if (!roll.length) roll = allPhotos.slice();

    if (targetPhotoId) {
      const idx = roll.findIndex((p) => p.id === targetPhotoId);
      current = idx >= 0 ? idx : 0;
    } else {
      current = 0;
    }

    renderChapters();
    render(false);
    const meta = chapters.find((c) => c.id === chapterId);
    if (meta) announce(`${meta.label} chapter, ${roll.length} photographs.`);
  }

  function render(instant = false) {
    const photo = roll[current];
    if (!photo) return;

    const img = preload(photo);
    const apply = () => {
      if (photo !== roll[current]) return;

      document.documentElement.style.setProperty('--stage-tone', photo.tone || '#181c20');
      idleLayer.classList.toggle('is-instant', instant);
      activeLayer.classList.toggle('is-instant', instant);
      idleLayer.style.backgroundImage = `url("${photo.src}")`;

      // Swap double-buffered layers for flash-free transition
      idleLayer.classList.add('is-active');
      activeLayer.classList.remove('is-active');
      const prev = activeLayer;
      activeLayer = idleLayer;
      idleLayer = prev;

      photograph.dataset.photo = photo.id;
      photograph.setAttribute('aria-label', `${photo.title}, ${photo.city} ${photo.year}. Click for the next photograph.`);

      const pos = String(current + 1).padStart(2, '0');
      const tot = String(roll.length).padStart(2, '0');
      frameNum.textContent = `${pos} / ${tot}`;
      framePlace.textContent = `${photo.city} · ${photo.cityZh} · ${photo.year}`;
      frameTitle.textContent = photo.title;

      if (location.hash !== `#${photo.id}`) {
        history.replaceState(null, '', `#${photo.id}`);
      }
      preloadNeighbors();
    };

    if (img && img.complete && img.naturalWidth) {
      apply();
    } else if (img) {
      img.addEventListener('load', apply, { once: true });
    } else {
      apply();
    }

    if (viewer.open) renderViewer();
  }

  function changePhoto(delta, instant = false) {
    current = (current + delta + roll.length) % roll.length;
    render(instant);
    const photo = roll[current];
    announce(`Photograph ${current + 1} of ${roll.length}. ${photo.title}, ${photo.city} ${photo.year}.`);
  }

  function leaveMark(x, y) {
    const mark = document.createElement('span');
    mark.className = 'mark is-entering';
    mark.style.left = `${(x / innerWidth) * 100}%`;
    mark.style.top = `${(y / innerHeight) * 100}%`;
    mark.style.setProperty('--rotation', `${Math.floor(Math.random() * 360)}deg`);
    mark.appendChild(window.createPlogStamp());
    marks.appendChild(mark);

    requestAnimationFrame(() => {
      mark.classList.remove('is-entering');
    });

    if (marks.children.length > 56) {
      marks.firstElementChild.remove();
    }
    stampCount = marks.children.length;
    updateClearLabel();
  }

  function clearAllMarks() {
    if (!marks.children.length) return;
    const existing = [...marks.children];
    existing.forEach((el) => el.classList.add('is-clearing'));
    stampCount = 0;
    updateClearLabel();
    setTimeout(() => {
      existing.forEach((el) => el.remove());
    }, 200);
    announce('Stamps cleared.');
  }

  photograph.addEventListener('click', (event) => {
    dismissHint();
    const x = event.detail ? event.clientX : innerWidth / 2;
    const y = event.detail ? event.clientY : innerHeight / 2;
    changePhoto(1, false);
    leaveMark(x, y);
  });

  clearMarksBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    clearAllMarks();
  });

  /* Repeat triptych vs Single frame toggle */
  function toggleViewMode() {
    const next = document.body.dataset.mode === 'repeat' ? 'frame' : 'repeat';
    document.body.dataset.mode = next;
    modeButton.textContent = next === 'repeat' ? 'frame' : 'repeat';
    modeButton.setAttribute('aria-label', next === 'repeat' ? 'Switch to single frame view' : 'Switch to tiled repeat view');
    announce(next === 'repeat' ? 'Tiled repeat view.' : 'Single frame view.');
  }

  modeButton.addEventListener('click', (e) => {
    e.stopPropagation();
    toggleViewMode();
  });

  /* 35mm Contact Sheet Drawer */
  let sheetFilter = 'all';

  function renderSheet() {
    const meta = chapters.find((c) => c.id === sheetFilter) || chapters[0];
    sheetSubtitle.textContent = meta ? `${meta.zh} · ${meta.note}` : '';

    sheetTabs.replaceChildren();
    chapters.forEach((ch) => {
      const count = ch.id === 'all' ? allPhotos.length : allPhotos.filter((p) => p.chapter === ch.id).length;
      const tab = document.createElement('button');
      tab.type = 'button';
      tab.role = 'tab';
      tab.className = 'sheet-tab' + (ch.id === sheetFilter ? ' is-active' : '');
      tab.setAttribute('aria-selected', ch.id === sheetFilter ? 'true' : 'false');
      tab.textContent = `${ch.label} ${count}`;
      tab.addEventListener('click', () => {
        sheetFilter = ch.id;
        renderSheet();
      });
      sheetTabs.appendChild(tab);
    });

    const list = sheetFilter === 'all'
      ? allPhotos
      : allPhotos.filter((p) => p.chapter === sheetFilter);
    const activeId = roll[current]?.id;

    sheetGrid.replaceChildren();
    list.forEach((photo) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'sheet-card' + (photo.id === activeId ? ' is-current' : '');

      const thumb = document.createElement('div');
      thumb.className = 'sheet-thumb';
      const img = document.createElement('img');
      img.src = photo.thumb;
      img.alt = `${photo.title} — ${photo.city} ${photo.year}`;
      img.loading = 'lazy';
      img.decoding = 'async';

      const num = document.createElement('span');
      num.className = 'sheet-num';
      num.textContent = photo.num;
      thumb.append(img, num);

      const metaEl = document.createElement('div');
      metaEl.className = 'sheet-card-meta';
      const titleEl = document.createElement('span');
      titleEl.className = 'sheet-card-title';
      titleEl.textContent = photo.title;
      const placeEl = document.createElement('span');
      placeEl.className = 'sheet-card-place';
      placeEl.textContent = `${photo.city} · ${photo.cityZh} · ${photo.year}`;
      metaEl.append(titleEl, placeEl);

      card.append(thumb, metaEl);
      card.addEventListener('click', () => {
        sheetDialog.close();
        selectChapter(sheetFilter, photo.id);
      });
      sheetGrid.appendChild(card);
    });
  }

  function openSheet() {
    sheetFilter = activeChapter;
    renderSheet();
    sheetDialog.showModal();
    $('closeSheet').focus();
  }

  $('indexButton').addEventListener('click', (e) => {
    e.stopPropagation();
    openSheet();
  });
  $('closeSheet').addEventListener('click', () => sheetDialog.close());
  sheetDialog.addEventListener('click', (e) => {
    if (e.target === sheetDialog) sheetDialog.close();
  });

  /* Full-Frame Lightbox Viewer */
  function renderViewer() {
    const photo = roll[current];
    if (!photo) return;
    const ch = chapters.find((c) => c.id === photo.chapter);
    viewerImage.src = photo.src;
    viewerImage.alt = `${photo.title} — ${photo.note}`;
    viewerKicker.textContent = `${photo.num} / ${String(allPhotos.length).padStart(2, '0')} · ${photo.city} (${photo.cityZh}) · ${photo.year}${ch ? ' · ' + ch.label : ''}`;
    viewerTitle.textContent = photo.title;
    viewerDescription.textContent = photo.note;
    originalLink.href = photo.src;
  }

  function openViewer() {
    renderViewer();
    viewer.showModal();
    $('closeViewer').focus();
  }

  $('infoButton').addEventListener('click', (e) => {
    e.stopPropagation();
    openViewer();
  });
  frameCaption.addEventListener('click', (e) => {
    e.stopPropagation();
    openViewer();
  });
  $('closeViewer').addEventListener('click', () => viewer.close());
  viewer.addEventListener('close', () => $('infoButton').focus({ preventScroll: true }));
  $('previousPhoto').addEventListener('click', () => changePhoto(-1, true));
  $('nextPhoto').addEventListener('click', () => changePhoto(1, true));
  viewer.addEventListener('click', (event) => {
    if (event.target === viewer) viewer.close();
  });

  /* Touch swipe inside viewer */
  let touchStartX = 0;
  let touchStartY = 0;
  viewer.addEventListener('touchstart', (e) => {
    if (e.touches.length !== 1) return;
    touchStartX = e.touches[0].clientX;
    touchStartY = e.touches[0].clientY;
  }, { passive: true });
  viewer.addEventListener('touchend', (e) => {
    if (!touchStartX) return;
    const dx = e.changedTouches[0].clientX - touchStartX;
    const dy = e.changedTouches[0].clientY - touchStartY;
    touchStartX = 0;
    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.4) {
      changePhoto(dx < 0 ? 1 : -1, true);
    }
  }, { passive: true });

  /* Dual-deck continuous-mix BGM wiring */
  const bgm = new window.ContinuousMixBGM(tracks, (state) => {
    bgmDock.classList.toggle('is-playing', state.playing);
    bgmDock.classList.toggle('is-loading', state.loading);
    bgmDock.classList.toggle('is-mixing', state.mixing);
    bgmPlay.setAttribute('aria-pressed', state.playing ? 'true' : 'false');
    bgmPlay.setAttribute('aria-label', state.playing ? 'Pause background music' : 'Play background music');

    if (state.track) {
      bgmSide.textContent = state.track.side;
      bgmTrack.textContent = state.track.title;
      const modeTag = state.mixing
        ? 'crossfading…'
        : state.backend === 'fallback'
          ? 'loop mix'
          : 'continuous mix';
      bgmArtist.textContent = `${state.track.artist} · ${modeTag}`;
    }
    bgmProgress.style.transform = `scaleX(${state.progress || 0})`;
  });
  window.__plogBGM = bgm;

  bgmPlay.addEventListener('click', (e) => {
    e.stopPropagation();
    dismissHint();
    bgm.toggle();
  });

  bgmSwitch.addEventListener('click', (e) => {
    e.stopPropagation();
    dismissHint();
    bgm.switchSide();
  });

  /* Pre-warm audio decks quietly once initial hero image settles */
  window.addEventListener('load', () => {
    setTimeout(() => bgm.prewarm(), 600);
  });

  /* Keyboard shortcuts (instant transitions for keyboard navigation) */
  document.addEventListener('keydown', (event) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    const tag = event.target?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;

    if (event.key === 'ArrowRight' || (event.key === ' ' && !viewer.open && !sheetDialog.open)) {
      event.preventDefault();
      dismissHint();
      changePhoto(1, true);
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      dismissHint();
      changePhoto(-1, true);
    } else if (event.key.toLowerCase() === 'm') {
      event.preventDefault();
      bgm.toggle();
    } else if (event.key.toLowerCase() === 'n') {
      event.preventDefault();
      bgm.switchSide();
    } else if (event.key.toLowerCase() === 'g') {
      event.preventDefault();
      if (sheetDialog.open) sheetDialog.close();
      else {
        if (viewer.open) viewer.close();
        openSheet();
      }
    } else if (event.key.toLowerCase() === 'i') {
      event.preventDefault();
      if (viewer.open) viewer.close();
      else {
        if (sheetDialog.open) sheetDialog.close();
        openViewer();
      }
    } else if (event.key.toLowerCase() === 'f' && !viewer.open && !sheetDialog.open) {
      event.preventDefault();
      toggleViewMode();
    } else if (event.key.toLowerCase() === 'c' && !viewer.open && !sheetDialog.open) {
      event.preventDefault();
      clearAllMarks();
    }
  });

  /* Hash deep-linking */
  window.addEventListener('hashchange', () => {
    const id = location.hash.replace(/^#/, '');
    const idx = roll.findIndex((p) => p.id === id);
    if (idx >= 0) {
      current = idx;
      render(false);
    } else {
      const any = allPhotos.findIndex((p) => p.id === id);
      if (any >= 0) {
        activeChapter = 'all';
        roll = allPhotos.slice();
        current = any;
        renderChapters();
        render(false);
      }
    }
  });

  /* Initial frame selection: honor #hash, else start with our iconic Kobe seaside platform or random top pick */
  const hashId = location.hash.replace(/^#/, '');
  const hashIdx = allPhotos.findIndex((p) => p.id === hashId);
  if (hashIdx >= 0) {
    current = hashIdx;
  } else {
    // Rotate among standout opening frames so every visit feels alive yet curated
    const openers = [0, 2, 10, 11, 16, 17, 25, 29];
    current = openers[Math.floor(Math.random() * openers.length)];
  }

  renderChapters();
  render(true);
  stage.dataset.ready = 'true';
})();
