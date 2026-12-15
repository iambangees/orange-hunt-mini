/* Orange Hunt Mini icon registry — custom SVG icons, zero emoji UI (UMD).
   Bangees icon system (same as hub/CutLab): 24px grid, 1.8 stroke,
   rounded caps/joins, currentColor. Gameplay art (oranges, bombs,
   golden glow on canvas) is content and stays; this registry covers
   all UI chrome: menu, HUD, leaderboard, shop, settings, game over. */
(function (root, factory) {
  if (typeof module !== "undefined" && module.exports) module.exports = factory();
  else root.OHIcons = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var F = ' fill="currentColor" stroke="none"';
  var ICONS = {
    /* ---- navigation / chrome ---- */
    menu: '<path d="M4 7h16M4 12h16M4 17h16" stroke-width="2.1"/>',
    x: '<path d="M6 6l12 12M18 6 6 18" stroke-width="2.1"/>',
    chevronRight: '<path d="m9 5 7 7-7 7" stroke-width="2.1"/>',
    arrowRight: '<path d="M4 12h15"/><path d="m13.5 6 6 6-6 6"/>',
    play: '<path d="M8 5.2v13.6a.8.8 0 0 0 1.2.7l11-6.8a.8.8 0 0 0 0-1.4l-11-6.8A.8.8 0 0 0 8 5.2Z"' + F + '/>',
    pause: '<rect x="6.2" y="4.8" width="4" height="14.4" rx="1.3"' + F + '/><rect x="13.8" y="4.8" width="4" height="14.4" rx="1.3"' + F + '/>',
    replay: '<path d="M4.5 9.5A8 8 0 1 1 4 14.5"/><path d="M4.2 4.8v5h5"/>',
    stop: '<path d="M8.2 4.2h7.6l4 4v7.6l-4 4H8.2l-4-4V8.2Z"/><rect x="9.2" y="9.2" width="5.6" height="5.6" rx="1"' + F + '/>',
    share: '<path d="M12 15.5v-11"/><path d="m7.2 8.6 4.8-4.8 4.8 4.8"/><path d="M5 13.5V19a1.8 1.8 0 0 0 1.8 1.8h10.4A1.8 1.8 0 0 0 19 19v-5.5"/>',
    help: '<circle cx="12" cy="12" r="9"/><path d="M9.6 9.4A2.5 2.5 0 1 1 12 12.4v1.1"/><path d="M12 16.9h.01" stroke-width="2.6"/>',
    gear: '<circle cx="12" cy="12" r="3.2"/><path d="M12 2.9v3M12 18.1v3M2.9 12h3M18.1 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1"/>',
    volume: '<path d="M4 9.5v5h3.4L12 18.6V5.4L7.4 9.5Z"/><path d="M15.4 9.2a4.2 4.2 0 0 1 0 5.6M18 6.8a7.6 7.6 0 0 1 0 10.4"/>',
    volumeX: '<path d="M4 9.5v5h3.4L12 18.6V5.4L7.4 9.5Z"/><path d="m15.6 9.6 5 5M20.6 9.6l-5 5"/>',
    check: '<path d="m4.5 12.5 5 5L19.5 6.5" stroke-width="2.1"/>',
    sparkles: '<path d="M11 3.5l1.7 5 5 1.7-5 1.7L11 17l-1.7-5.1-5-1.7 5-1.7Z"/><path d="M18.5 15.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8Z"/>',

    /* ---- game UI ---- */
    trophy: '<path d="M7 4h10v5a5 5 0 0 1-10 0Z"/><path d="M7 5.5H4.6a2.9 2.9 0 0 0 2.9 4.4M17 5.5h2.4a2.9 2.9 0 0 1-2.9 4.4"/><path d="M12 14v3.2"/><path d="M8.6 20.4h6.8M10 17.2h4l.7 3.2H9.3Z"/>',
    medal: '<circle cx="12" cy="14.6" r="5.4"/><path d="m12 11.8 1 2 2.2.3-1.6 1.5.4 2.2-2-1.1-2 1.1.4-2.2-1.6-1.5 2.2-.3Z"/><path d="m8.8 10.2-3-6.7h4.4l1.8 3.6 1.8-3.6h4.4l-3 6.7"/>',
    shield: '<path d="M12 3 5 5.4v5.4c0 4.6 2.9 8.2 7 10.2 4.1-2 7-5.6 7-10.2V5.4Z"/><path d="m8.8 11.8 2.3 2.3 4.2-4.6"/>',
    star: '<path d="m12 3.5 2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9L3.5 9.7l5.9-.8Z"/>',
    starFill: '<path d="m12 3.5 2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9L3.5 9.7l5.9-.8Z"' + F + '/>',
    golden: '<circle cx="12" cy="13.4" r="6.4"/><path d="M12 7c0-1.7 1.1-2.9 2.8-3.2.2 1.7-.9 3-2.8 3.2Z"/><path d="M4.4 4.2l.7 1.9 1.9.7-1.9.7-.7 1.9-.7-1.9-1.9-.7 1.9-.7Z"/><path d="M19.8 8.6l.5 1.4 1.4.5-1.4.5-.5 1.4-.5-1.4-1.4-.5 1.4-.5Z"/>',
    orange: '<circle cx="11.4" cy="13.8" r="7"/><path d="M11.4 6.8c0-1.8 1.1-3 3-3.3.2 1.8-.9 3.1-3 3.3Z"/><path d="M11.4 6.8c.1-1.2.6-2.1 1.5-2.8"/><circle cx="8.8" cy="11.4" r="0.7"' + F + '/><circle cx="13.6" cy="15.8" r="0.7"' + F + '/><circle cx="9.8" cy="16.8" r="0.7"' + F + '/>',
    bomb: '<circle cx="10.6" cy="14" r="6.8"/><path d="M14.8 8.6 17.6 5.8"/><path d="M17.2 3.4l.6 1.7 1.7.6-1.7.6-.6 1.7-.6-1.7-1.7-.6 1.7-.6Z"/><circle cx="8.2" cy="11.6" r="1.5" fill="rgba(255,255,255,.55)" stroke="none"/>',
    flame: '<path d="M12 3.2c.6 3.4-1.2 5-2.6 6.6C8 11.4 6.8 13 6.8 15.2A5.3 5.3 0 0 0 12 20.6a5.3 5.3 0 0 0 5.2-5.4c0-1.8-.8-3.2-1.8-4.6-.5 1-1.2 1.7-2.2 2.1.5-3.3-.2-6.8-1.2-9.5Z"/>',
    clock: '<circle cx="12" cy="12" r="8.6"/><path d="M12 7.4V12l3.2 2"/>',
    calendar: '<rect x="3.5" y="5.2" width="17" height="15.4" rx="2.4"/><path d="M3.5 9.8h17M8 3.2v4M16 3.2v4"/><path d="m9.4 15.6 2 2 3.6-3.9"/>',
    target: '<circle cx="12" cy="12" r="8.6"/><circle cx="12" cy="12" r="4.9"/><circle cx="12" cy="12" r="1.4"' + F + '/>',
    user: '<circle cx="12" cy="8.2" r="3.8"/><path d="M4.8 20.2c1.2-3.4 3.9-5 7.2-5s6 1.6 7.2 5"/>'
  };

  function icon(name, size, cls) {
    var body = ICONS[name] || ICONS.help;
    size = size || 20;
    return '<svg class="ic' + (cls ? " " + cls : "") + '" width="' + size +
      '" height="' + size + '" viewBox="0 0 24 24" fill="none" ' +
      'stroke="currentColor" stroke-width="1.8" stroke-linecap="round" ' +
      'stroke-linejoin="round" aria-hidden="true" focusable="false">' +
      body + "</svg>";
  }

  /* Hydrate static placeholders: <span data-icon="trophy" data-icon-size="18"> */
  function hydrate(scope) {
    var root = scope || (typeof document !== "undefined" ? document : null);
    if (!root) return 0;
    var nodes = root.querySelectorAll("[data-icon]");
    var n = 0;
    nodes.forEach(function (el) {
      el.innerHTML = icon(el.getAttribute("data-icon"),
        parseInt(el.getAttribute("data-icon-size") || "20", 10),
        el.getAttribute("data-icon-class") || "");
      n++;
    });
    return n;
  }

  return { ICONS: ICONS, icon: icon, hydrate: hydrate };
});
