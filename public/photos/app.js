(() => {
  'use strict';

  const allPhotos = window.PLOG_PHOTOS || [];
  const chapters = window.PLOG_CHAPTERS || [];
  const regions = window.PLOG_REGIONS || [];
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
  const statusEl = $('status');

  const printStage = $('printStage');
  const printImg = $('printImg');
  const printMetaLeft = $('printMetaLeft');
  const printMetaMid = $('printMetaMid');
  const printMetaRight = $('printMetaRight');

  const stripStage = $('stripStage');
  const stripRail = $('stripRail');

  const frameStamp = $('frameStamp');
  const stampNum = $('stampNum');
  const stampPlace = $('stampPlace');
  const stampDate = $('stampDate');

  const sheetDialog = $('sheetDialog');
  const sheetCount = $('sheetCount');
  const sheetThemeTabs = $('sheetThemeTabs');
  const sheetRegionTabs = $('sheetRegionTabs');
  const sheetGrid = $('sheetGrid');

  const viewer = $('viewer');
  const viewerImage = $('viewerImage');
  const viewerMeta = $('viewerMeta');
  const originalLink = $('originalLink');

  const bgmDeck = $('bgmDeck');
  const bgmDragHandle = $('bgmDragHandle');
  const bgmBarLabel = $('bgmBarLabel');
  const bgmListBtn = $('bgmListBtn');
  const bgmList = $('bgmList');
  const bgmPrev = $('bgmPrev');
  const bgmPlay = $('bgmPlay');
  const bgmNext = $('bgmNext');
  const bgmTrack = $('bgmTrack');
  const bgmArtist = $('bgmArtist');
  const bgmTime = $('bgmTime');
  const bgmScrub = $('bgmScrub');
  const bgmScrubFill = $('bgmScrubFill');
  const bgmScrubThumb = $('bgmScrubThumb');

  const MODES = ['tile', 'print', 'strip'];
  let modeIdx = 0;
  let activeChapter = 'all';
  let activeRegion = 'all';
  let roll = allPhotos.slice();
  let current = 0;
  let activeLayer = layerA;
  let idleLayer = layerB;
  let stampCount = 0;
  let announcementTimer = 0;

  function formatTime(sec) {
    const s = Math.max(0, Math.floor(sec || 0));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${m}:${String(r).padStart(2, '0')}`;
  }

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
    preload(roll[(current - 1 + roll.length) % roll.length]);
  }

  function announce(text) {
    clearTimeout(announcementTimer);
    statusEl.textContent = '';
    announcementTimer = setTimeout(() => { statusEl.textContent = text; }, 30);
  }

  function updateClearLabel() {
    clearMarksBtn.textContent = stampCount > 0 ? `wipe it clean [${stampCount}]` : 'wipe it clean';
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
        applyFilter(ch.id, 'all');
      });
      chaptersNav.appendChild(btn);
    });
  }

  function applyFilter(chapterId, regionId = 'all', targetPhotoId = null) {
    activeChapter = chapterId;
    activeRegion = regionId;
    roll = allPhotos.filter((p) => {
      const okC = chapterId === 'all' || p.chapter === chapterId;
      const okR = regionId === 'all' || p.region === regionId;
      return okC && okR;
    });
    if (!roll.length) {
      activeChapter = 'all';
      activeRegion = 'all';
      roll = allPhotos.slice();
    }

    if (targetPhotoId) {
      const idx = roll.findIndex((p) => p.id === targetPhotoId);
      current = idx >= 0 ? idx : 0;
    } else {
      current = 0;
    }

    renderChapters();
    if (MODES[modeIdx] === 'strip') renderStrip();
    render(false);
  }

  /* ── Layout Switcher: tile -> print -> strip ──────────────────────────── */
  function setMode(nextIdx) {
    modeIdx = ((nextIdx % MODES.length) + MODES.length) % MODES.length;
    const mode = MODES[modeIdx];
    const nextLabel = MODES[(modeIdx + 1) % MODES.length];

    document.body.dataset.mode = mode;
    modeButton.textContent = nextLabel;
    modeButton.setAttribute('aria-label', `Switch layout to ${nextLabel}`);

    printStage.hidden = mode !== 'print';
    stripStage.hidden = mode !== 'strip';

    if (mode === 'strip') {
      renderStrip();
    }
    render(true);
    announce(`${mode} view.`);
  }

  modeButton.addEventListener('click', (e) => {
    e.stopPropagation();
    setMode(modeIdx + 1);
  });

  function renderStrip() {
    const activeId = roll[current]?.id;
    stripRail.replaceChildren();
    roll.forEach((photo, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'strip-item' + (photo.id === activeId ? ' is-current' : '');
      btn.dataset.id = photo.id;

      const top = document.createElement('div');
      top.className = 'strip-item-top';
      const n = document.createElement('span');
      n.textContent = photo.num;
      const ch = document.createElement('span');
      ch.textContent = photo.chapter.toUpperCase();
      top.append(n, ch);

      const img = document.createElement('img');
      img.className = 'strip-item-img';
      img.src = photo.thumb;
      img.alt = `${photo.city}, ${photo.date}`;
      img.loading = 'lazy';
      img.decoding = 'async';

      const foot = document.createElement('div');
      foot.className = 'strip-item-foot';
      const loc = document.createElement('span');
      loc.textContent = `${photo.city} ${photo.jp}`;
      const dt = document.createElement('span');
      dt.textContent = photo.date;
      foot.append(loc, dt);

      btn.append(top, img, foot);
      btn.addEventListener('click', () => {
        current = idx;
        setMode(1); // open cleanly in print view
      });
      stripRail.appendChild(btn);
    });

    requestAnimationFrame(() => {
      const activeEl = stripRail.querySelector('.strip-item.is-current');
      if (activeEl) activeEl.scrollIntoView({ inline: 'center', block: 'nearest' });
    });
  }

  // Smooth horizontal wheel scrolling inside 35mm strip mode
  stripRail.addEventListener('wheel', (e) => {
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
      e.preventDefault();
      stripRail.scrollLeft += e.deltaY * 1.15;
    }
  }, { passive: false });

  function render(instant = false) {
    const photo = roll[current];
    if (!photo) return;

    const img = preload(photo);
    const apply = () => {
      if (photo !== roll[current]) return;

      document.documentElement.style.setProperty('--stage-tone', photo.tone || '#16191d');

      // Mode 1: Tile
      idleLayer.classList.toggle('is-instant', instant);
      activeLayer.classList.toggle('is-instant', instant);
      idleLayer.style.backgroundImage = `url("${photo.src}")`;
      idleLayer.classList.add('is-active');
      activeLayer.classList.remove('is-active');
      const prev = activeLayer;
      activeLayer = idleLayer;
      idleLayer = prev;

      photograph.dataset.photo = photo.id;
      photograph.setAttribute('aria-label', `${photo.city}, ${photo.date}. Click for next frame.`);

      // Mode 2: Print
      if (MODES[modeIdx] === 'print') {
        if (!instant) printImg.classList.add('is-swapping');
        printImg.src = photo.src;
        printImg.alt = `${photo.city}, ${photo.date}`;
        requestAnimationFrame(() => printImg.classList.remove('is-swapping'));
      } else {
        printImg.src = photo.src;
      }

      const digits = roll.length >= 100 ? 3 : 2;
      const pos = String(current + 1).padStart(digits, '0');
      const tot = String(roll.length).padStart(digits, '0');
      printMetaLeft.textContent = `NO. ${pos} / ${tot}`;
      printMetaMid.textContent = `${photo.city.toUpperCase()} · ${photo.jp}`;
      printMetaRight.textContent = photo.date.toUpperCase();

      stampNum.textContent = `${pos}/${tot}`;
      stampPlace.textContent = `${photo.city} ${photo.jp}`;
      stampDate.textContent = photo.date;

      if (location.hash !== `#${photo.id}`) {
        history.replaceState(null, '', `#${photo.id}`);
      }
      preloadNeighbors();
    };

    if (img && img.complete && img.naturalWidth) apply();
    else if (img) img.addEventListener('load', apply, { once: true });
    else apply();

    if (viewer.open) renderViewer();
  }

  function changePhoto(delta, instant = false) {
    current = (current + delta + roll.length) % roll.length;
    render(instant);
    const p = roll[current];
    announce(`${current + 1} of ${roll.length}, ${p.city} ${p.date}.`);
  }

  /* ── Click Stamps ─────────────────────────────────────────────────────── */
  function leaveMark(x, y) {
    const mark = document.createElement('span');
    mark.className = 'mark is-entering';
    mark.style.left = `${(x / innerWidth) * 100}%`;
    mark.style.top = `${(y / innerHeight) * 100}%`;
    mark.style.setProperty('--rotation', `${Math.floor(Math.random() * 360)}deg`);
    mark.appendChild(window.createPlogStamp());
    marks.appendChild(mark);

    requestAnimationFrame(() => mark.classList.remove('is-entering'));

    if (marks.children.length > 56) marks.firstElementChild.remove();
    stampCount = marks.children.length;
    updateClearLabel();
  }

  function clearAllMarks() {
    if (!marks.children.length) return;
    const existing = [...marks.children];
    existing.forEach((el) => el.classList.add('is-clearing'));
    stampCount = 0;
    updateClearLabel();
    setTimeout(() => existing.forEach((el) => el.remove()), 180);
    announce('Stamps cleared.');
  }

  photograph.addEventListener('click', (event) => {
    const x = event.detail ? event.clientX : innerWidth / 2;
    const y = event.detail ? event.clientY : innerHeight / 2;
    changePhoto(1, false);
    leaveMark(x, y);
  });

  clearMarksBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    clearAllMarks();
  });

  $('printPrev').addEventListener('click', () => changePhoto(-1, false));
  $('printNext').addEventListener('click', () => changePhoto(1, false));

  /* ── 35mm Archive Contact Sheet (2-axis filter) ───────────────────────── */
  let sheetTheme = 'all';
  let sheetRegion = 'all';

  function renderSheet() {
    const list = allPhotos.filter((p) => {
      const okC = sheetTheme === 'all' || p.chapter === sheetTheme;
      const okR = sheetRegion === 'all' || p.region === sheetRegion;
      return okC && okR;
    });

    sheetCount.textContent = `${list.length} FRAMES`;

    sheetThemeTabs.replaceChildren();
    chapters.forEach((ch) => {
      const count = allPhotos.filter((p) => (ch.id === 'all' || p.chapter === ch.id) && (sheetRegion === 'all' || p.region === sheetRegion)).length;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.role = 'tab';
      btn.className = 'sheet-tab' + (ch.id === sheetTheme ? ' is-active' : '');
      btn.setAttribute('aria-selected', ch.id === sheetTheme ? 'true' : 'false');
      btn.textContent = `${ch.label} [${count}]`;
      btn.addEventListener('click', () => {
        sheetTheme = ch.id;
        renderSheet();
      });
      sheetThemeTabs.appendChild(btn);
    });

    sheetRegionTabs.replaceChildren();
    regions.forEach((rg) => {
      const count = allPhotos.filter((p) => (sheetTheme === 'all' || p.chapter === sheetTheme) && (rg.id === 'all' || p.region === rg.id)).length;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.role = 'tab';
      btn.className = 'sheet-tab' + (rg.id === sheetRegion ? ' is-active' : '');
      btn.setAttribute('aria-selected', rg.id === sheetRegion ? 'true' : 'false');
      btn.textContent = `${rg.label} [${count}]`;
      btn.addEventListener('click', () => {
        sheetRegion = rg.id;
        renderSheet();
      });
      sheetRegionTabs.appendChild(btn);
    });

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
      img.alt = `${photo.city}, ${photo.date}`;
      img.loading = 'lazy';
      img.decoding = 'async';

      const num = document.createElement('span');
      num.className = 'sheet-num';
      num.textContent = photo.num;
      thumb.append(img, num);

      const meta = document.createElement('div');
      meta.className = 'sheet-card-meta';
      const city = document.createElement('span');
      city.className = 'sheet-card-city';
      city.textContent = `${photo.city} ${photo.jp}`;
      const dt = document.createElement('span');
      dt.textContent = photo.date;
      meta.append(city, dt);

      card.append(thumb, meta);
      card.addEventListener('click', () => {
        sheetDialog.close();
        applyFilter(sheetTheme, sheetRegion, photo.id);
      });
      sheetGrid.appendChild(card);
    });
  }

  function openSheet() {
    sheetTheme = activeChapter;
    sheetRegion = activeRegion;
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

  /* ── Full Uncropped Lightbox ──────────────────────────────────────────── */
  function renderViewer() {
    const p = roll[current];
    if (!p) return;
    viewerImage.src = p.src;
    viewerImage.alt = `${p.city}, ${p.date}`;
    viewerMeta.textContent = `${p.num} / ${String(allPhotos.length).padStart(3, '0')} · ${p.city} ${p.jp} · ${p.date} · ${p.chapter} · ${p.w}×${p.h}`;
    originalLink.href = p.src;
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
  frameStamp.addEventListener('click', (e) => {
    e.stopPropagation();
    openViewer();
  });
  $('closeViewer').addEventListener('click', () => viewer.close());
  viewer.addEventListener('close', () => $('infoButton').focus({ preventScroll: true }));
  $('previousPhoto').addEventListener('click', () => changePhoto(-1, true));
  $('nextPhoto').addEventListener('click', () => changePhoto(1, true));
  viewer.addEventListener('click', (e) => {
    if (e.target === viewer) viewer.close();
  });

  // Swipe inside lightbox
  let tx = 0;
  let ty = 0;
  viewer.addEventListener('touchstart', (e) => {
    if (e.touches.length !== 1) return;
    tx = e.touches[0].clientX;
    ty = e.touches[0].clientY;
  }, { passive: true });
  viewer.addEventListener('touchend', (e) => {
    if (!tx) return;
    const dx = e.changedTouches[0].clientX - tx;
    const dy = e.changedTouches[0].clientY - ty;
    tx = 0;
    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.4) {
      changePhoto(dx < 0 ? 1 : -1, true);
    }
  }, { passive: true });

  /* ── 5-Track Continuous-Mix BGM Deck + Draggable Window + Scrubbing ───── */
  let lastState = {
    playing: false,
    mixing: false,
    trackIndex: 0,
    track: tracks[0],
    currentTime: 0,
    duration: tracks[0]?.duration || 0,
    progress: 0
  };

  function renderPlaylist(activeIdx) {
    bgmList.replaceChildren();
    tracks.forEach((tr, idx) => {
      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'bgm-list-row' + (idx === activeIdx ? ' is-active' : '');

      const main = document.createElement('span');
      main.className = 'bgm-list-main';

      const head = document.createElement('span');
      head.className = 'bgm-list-head';
      const num = document.createElement('span');
      num.className = 'bgm-list-num';
      num.textContent = tr.num;
      const title = document.createElement('span');
      title.className = 'bgm-list-title';
      title.textContent = tr.title;
      head.append(num, title);

      const artist = document.createElement('span');
      artist.className = 'bgm-list-artist';
      artist.textContent = tr.artist;

      main.append(head, artist);

      const dur = document.createElement('span');
      dur.className = 'bgm-list-dur';
      dur.textContent = formatTime(tr.duration);

      row.append(main, dur);
      row.addEventListener('click', (e) => {
        e.stopPropagation();
        bgm.selectTrack(idx);
      });
      bgmList.appendChild(row);
    });
  }

  function updateScrubVisual(ratio01, curSec, durSec) {
    const pct = Math.max(0, Math.min(100, ratio01 * 100));
    bgmScrubFill.style.width = `${pct}%`;
    bgmScrubThumb.style.left = `${pct}%`;
    bgmScrub.setAttribute('aria-valuenow', String(Math.round(pct)));
    bgmTime.textContent = `${formatTime(curSec)} / ${formatTime(durSec)}`;
  }

  const bgm = new window.ContinuousMixBGM(tracks, (state) => {
    const prevIdx = lastState.trackIndex;
    lastState = state;

    bgmDeck.classList.toggle('is-playing', state.playing);
    bgmDeck.classList.toggle('is-mixing', state.mixing);
    bgmPlay.setAttribute('aria-pressed', state.playing ? 'true' : 'false');
    bgmPlay.setAttribute('aria-label', state.playing ? 'Pause BGM' : 'Play BGM');

    if (state.track) {
      bgmBarLabel.textContent = `MIX ${state.track.num}/${String(tracks.length).padStart(2, '0')}`;
      bgmTrack.textContent = state.track.title;
      bgmArtist.textContent = state.track.artist;
    }

    if (!bgm.scrubbing) {
      updateScrubVisual(state.progress, state.currentTime, state.duration);
    }

    if (prevIdx !== state.trackIndex || !bgmList.children.length) {
      renderPlaylist(state.trackIndex);
    }
  });
  window.__plogBGM = bgm;
  renderPlaylist(0);

  let userPaused = false;
  let awaitingGesture = false;

  function disarmGestureAutoplay() {
    if (!awaitingGesture) return;
    awaitingGesture = false;
    window.removeEventListener('pointerdown', onFirstGesture, true);
    window.removeEventListener('keydown', onFirstGesture, true);
  }

  function onFirstGesture(e) {
    // Let explicit transport clicks handle themselves without double-toggling
    if (e.target && e.target.closest && e.target.closest('#bgmPlay, #bgmPrev, #bgmNext, #bgmList')) {
      disarmGestureAutoplay();
      return;
    }
    disarmGestureAutoplay();
    if (!userPaused && !bgm.playing) {
      bgm.play(false);
    }
  }

  function armGestureAutoplay() {
    if (awaitingGesture || userPaused || bgm.playing) return;
    awaitingGesture = true;
    bgmBarLabel.textContent = `TAP ANYWHERE · 01/${String(tracks.length).padStart(2, '0')}`;
    window.addEventListener('pointerdown', onFirstGesture, true);
    window.addEventListener('keydown', onFirstGesture, true);
  }

  bgmPlay.addEventListener('click', (e) => {
    e.stopPropagation();
    disarmGestureAutoplay();
    if (bgm.playing) {
      userPaused = true;
      bgm.pause();
    } else {
      userPaused = false;
      bgm.play(false);
    }
  });
  bgmPrev.addEventListener('click', (e) => {
    e.stopPropagation();
    disarmGestureAutoplay();
    userPaused = false;
    bgm.prev();
  });
  bgmNext.addEventListener('click', (e) => {
    e.stopPropagation();
    disarmGestureAutoplay();
    userPaused = false;
    bgm.next();
  });

  function updateListPlacement() {
    const rect = bgmDeck.getBoundingClientRect();
    bgmDeck.classList.toggle('is-list-below', rect.top < 310);
  }

  bgmListBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    const opening = bgmList.hidden;
    if (opening) updateListPlacement();
    bgmList.hidden = !opening;
    bgmListBtn.setAttribute('aria-expanded', opening ? 'true' : 'false');
  });

  /* Scrubbable Progress Bar (click + drag smooth seek) */
  let scrubPointerId = null;
  let scrubRatio = 0;

  function ratioFromPointer(clientX) {
    const rect = bgmScrub.querySelector('.bgm-scrub-rail').getBoundingClientRect();
    if (!rect.width) return 0;
    return Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
  }

  bgmScrub.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    scrubPointerId = e.pointerId;
    bgm.scrubbing = true;
    bgmScrub.classList.add('is-scrubbing');
    bgmScrub.setPointerCapture(e.pointerId);
    scrubRatio = ratioFromPointer(e.clientX);
    const dur = lastState.duration || bgm.currentTrack?.duration || 0;
    updateScrubVisual(scrubRatio, scrubRatio * dur, dur);
  });

  bgmScrub.addEventListener('pointermove', (e) => {
    if (scrubPointerId !== e.pointerId) return;
    scrubRatio = ratioFromPointer(e.clientX);
    const dur = lastState.duration || bgm.currentTrack?.duration || 0;
    updateScrubVisual(scrubRatio, scrubRatio * dur, dur);
  });

  function commitScrub(e) {
    if (scrubPointerId !== e.pointerId) return;
    scrubPointerId = null;
    bgmScrub.classList.remove('is-scrubbing');
    try { bgmScrub.releasePointerCapture(e.pointerId); } catch {}
    bgm.scrubbing = false;
    bgm.seek(scrubRatio);
  }

  bgmScrub.addEventListener('pointerup', commitScrub);
  bgmScrub.addEventListener('pointercancel', commitScrub);

  bgmScrub.addEventListener('keydown', (e) => {
    const dur = lastState.duration || bgm.currentTrack?.duration || 1;
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      bgm.seek(Math.min(0.99, (lastState.currentTime + 5) / dur));
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      bgm.seek(Math.max(0, (lastState.currentTime - 5) / dur));
    }
  });

  /* Draggable BGM Player Window (pointer drag via top grip bar) */
  let dragId = null;
  let dragStartX = 0;
  let dragStartY = 0;
  let deckOriginX = 0;
  let deckOriginY = 0;

  bgmDragHandle.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button')) return;
    e.stopPropagation();
    const rect = bgmDeck.getBoundingClientRect();
    dragId = e.pointerId;
    dragStartX = e.clientX;
    dragStartY = e.clientY;
    deckOriginX = rect.left;
    deckOriginY = rect.top;

    // Switch from right/bottom anchor to explicit left/top on first drag
    bgmDeck.style.left = `${rect.left}px`;
    bgmDeck.style.top = `${rect.top}px`;
    bgmDeck.style.right = 'auto';
    bgmDeck.style.bottom = 'auto';
    bgmDeck.style.width = `${rect.width}px`;

    bgmDeck.classList.add('is-dragging');
    bgmDragHandle.setPointerCapture(e.pointerId);
  });

  bgmDragHandle.addEventListener('pointermove', (e) => {
    if (dragId !== e.pointerId) return;
    const rect = bgmDeck.getBoundingClientRect();
    const pad = 10;
    const nextX = Math.max(pad, Math.min(innerWidth - rect.width - pad, deckOriginX + (e.clientX - dragStartX)));
    const nextY = Math.max(pad, Math.min(innerHeight - rect.height - pad, deckOriginY + (e.clientY - dragStartY)));
    bgmDeck.style.left = `${nextX}px`;
    bgmDeck.style.top = `${nextY}px`;
    if (!bgmList.hidden) updateListPlacement();
  });

  function stopDrag(e) {
    if (dragId !== e.pointerId) return;
    dragId = null;
    bgmDeck.classList.remove('is-dragging');
    try { bgmDragHandle.releasePointerCapture(e.pointerId); } catch {}
  }

  bgmDragHandle.addEventListener('pointerup', stopDrag);
  bgmDragHandle.addEventListener('pointercancel', stopDrag);

  window.addEventListener('resize', () => {
    if (bgmDeck.style.left && bgmDeck.style.top) {
      const rect = bgmDeck.getBoundingClientRect();
      const pad = 10;
      bgmDeck.style.left = `${Math.max(pad, Math.min(innerWidth - rect.width - pad, rect.left))}px`;
      bgmDeck.style.top = `${Math.max(pad, Math.min(innerHeight - rect.height - pad, rect.top))}px`;
    }
  });

  window.addEventListener('load', () => {
    bgm.prewarm();
    // Try immediate autoplay first; if browser policy blocks unmuted autoplay, seamlessly start on the very first click/tap/key anywhere
    bgm.play(true).then((res) => {
      if (res && res.blocked && !userPaused) {
        armGestureAutoplay();
      }
    });
  });

  /* ── Keyboard Shortcuts (instant, no lag) ─────────────────────────────── */
  document.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.target === bgmScrub) return;
    const tag = e.target?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;

    if (e.key === 'ArrowRight' || (e.key === ' ' && !viewer.open && !sheetDialog.open)) {
      e.preventDefault();
      changePhoto(1, true);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      changePhoto(-1, true);
    } else if (e.key.toLowerCase() === 'm') {
      e.preventDefault();
      disarmGestureAutoplay();
      if (bgm.playing) {
        userPaused = true;
        bgm.pause();
      } else {
        userPaused = false;
        bgm.play(false);
      }
    } else if (e.key.toLowerCase() === 'n') {
      e.preventDefault();
      bgm.next();
    } else if (e.key.toLowerCase() === 'g') {
      e.preventDefault();
      if (sheetDialog.open) sheetDialog.close();
      else {
        if (viewer.open) viewer.close();
        openSheet();
      }
    } else if (e.key.toLowerCase() === 'i') {
      e.preventDefault();
      if (viewer.open) viewer.close();
      else {
        if (sheetDialog.open) sheetDialog.close();
        openViewer();
      }
    } else if (e.key.toLowerCase() === 'v' && !viewer.open && !sheetDialog.open) {
      e.preventDefault();
      setMode(modeIdx + 1);
    } else if (e.key.toLowerCase() === 'c' && !viewer.open && !sheetDialog.open) {
      e.preventDefault();
      clearAllMarks();
    }
  });

  /* ── Hash Deep-Linking ────────────────────────────────────────────────── */
  window.addEventListener('hashchange', () => {
    const id = location.hash.replace(/^#/, '');
    const idx = roll.findIndex((p) => p.id === id);
    if (idx >= 0) {
      current = idx;
      render(false);
    } else {
      const any = allPhotos.findIndex((p) => p.id === id);
      if (any >= 0) applyFilter('all', 'all', id);
    }
  });

  const hashId = location.hash.replace(/^#/, '');
  const hashIdx = allPhotos.findIndex((p) => p.id === hashId);
  if (hashIdx >= 0) {
    current = hashIdx;
  } else {
    const openers = [0, 12, 47, 87, 91, 139, 186, 191, 193];
    current = openers[Math.floor(Math.random() * openers.length)];
  }

  renderChapters();
  render(true);
  stage.dataset.ready = 'true';
})();
