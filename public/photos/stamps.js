/* Original hand-crafted vermilion graphic stamps for Amonstercat Photo Journal */
(() => {
  'use strict';

  const NS = 'http://www.w3.org/2000/svg';

  const STAMP_PATHS = [
    // 1. Peeking cat (amonstercat signature)
    '<path d="M22 68V42l10-18 11 11h14l11-11 10 18v26c0 9-12 14-28 14s-28-5-28-14z"/><circle cx="39" cy="54" r="3" fill="currentColor" stroke="none"/><circle cx="61" cy="54" r="3" fill="currentColor" stroke="none"/><path d="M46 61c2 3 6 3 8 0"/>',
    // 2. 7-inch vinyl record
    '<circle cx="50" cy="50" r="34"/><circle cx="50" cy="50" r="22" stroke-dasharray="14 8"/><circle cx="50" cy="50" r="10"/><circle cx="50" cy="50" r="3" fill="currentColor" stroke="none"/>',
    // 3. Playful lo-fi smiley
    '<circle cx="36" cy="36" r="4" fill="currentColor" stroke="none"/><circle cx="64" cy="36" r="4" fill="currentColor" stroke="none"/><path d="M27 56c6 17 40 17 46 0"/><path d="M22 52l7 4M78 52l-7 4"/>',
    // 4. Four-petal zine flower
    '<path d="M50 50c-12-28 12-28 0 0zm0 0c28-12 28 12 0 0zm0 0c12 28-12 28 0 0zm0 0c-28 12-28-12 0 0z"/><circle cx="50" cy="50" r="5" fill="currentColor" stroke="none"/>',
    // 5. Double eighth note
    '<path d="M36 70V28l34-8v42"/><path d="M36 40l34-8"/><ellipse cx="29" cy="70" rx="8" ry="6" transform="rotate(-18 29 70)"/><ellipse cx="63" cy="62" rx="8" ry="6" transform="rotate(-18 63 62)"/>',
    // 6. Crescent moon & tiny star
    '<path d="M62 22a28 28 0 1 0 14 52 22 22 0 1 1-14-52z"/><path d="M69 27v10M64 32h10"/>',
    // 7. Rolling ocean waves
    '<path d="M14 44c9-10 18-10 27 0s18 10 27 0 12-7 18-3"/><path d="M14 62c9-10 18-10 27 0s18 10 27 0 12-7 18-3"/>',
    // 8. Minimalist Torii gate
    '<path d="M18 28c20 5 44 5 64 0"/><path d="M24 41h52"/><path d="M32 32v46M68 32v46M50 32v9"/>',
    // 9. Four-point sparkle star
    '<path d="M50 14c3 22 14 33 36 36-22 3-33 14-36 36-3-22-14-33-36-36 22-3 33-14 36-36z"/>',
    // 10. Daydream spiral
    '<path d="M50 50c0-5 6-5 6 0 0 9-12 10-13 0-1-14 19-16 21-1 2 19-26 22-29 2-3-24 33-28 37-3"/>',
    // 11. 35mm film frame
    '<rect x="16" y="24" width="68" height="52" rx="4"/><path d="M28 24v52M72 24v52M16 36h12M16 50h12M16 64h12M72 36h12M72 50h12M72 64h12"/>',
    // 12. Japanese paper lantern
    '<path d="M40 20h20M40 80h20"/><ellipse cx="50" cy="50" rx="22" ry="26"/><path d="M30 41h40M28 50h44M30 59h40"/>',
    // 13. Warm coffee cup & steam
    '<path d="M24 44h40v18a16 16 0 0 1-16 16H40a16 16 0 0 1-16-16V44z"/><path d="M64 49h7a8 8 0 0 1 0 16h-7"/><path d="M36 34c0-6 5-6 5-12M50 34c0-6 5-6 5-12"/>',
    // 14. Quirky question mark
    '<path d="M34 34c0-10 8-16 17-16s16 6 16 15c0 11-17 12-17 24"/><circle cx="50" cy="73" r="4" fill="currentColor" stroke="none"/>',
    // 15. Hand-drawn train ticket stub
    '<path d="M18 32h64v12a6 6 0 0 0 0 12v12H18V56a6 6 0 0 0 0-12V32z"/><path d="M58 32v36" stroke-dasharray="4 5"/><path d="M28 46h20M28 55h14"/>',
    // 16. Lo-fi wink / peace exclamation
    '<path d="M33 22l-3 42M54 22l12 39"/><circle cx="29" cy="75" r="3.8" fill="currentColor" stroke="none"/><circle cx="70" cy="73" r="3.8" fill="currentColor" stroke="none"/>'
  ];

  let lastIndex = -1;

  window.createPlogStamp = function createPlogStamp() {
    let idx = Math.floor(Math.random() * STAMP_PATHS.length);
    if (idx === lastIndex) idx = (idx + 1) % STAMP_PATHS.length;
    lastIndex = idx;

    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 100 100');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '4');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.innerHTML = STAMP_PATHS[idx];
    return svg;
  };
})();
