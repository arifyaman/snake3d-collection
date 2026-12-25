/*
 * main.js - entry point: connects the parts and runs the frame loop.
 *
 * index.html loads Three.js from the CDN and then calls Snake3D.main().
 */
window.Snake3D = window.Snake3D || {};

(function (Snake3D) {
  'use strict';

  Snake3D.main = function main(THREE, RoundedBoxGeometry) {
    const canvas = document.getElementById('game-canvas');
    const game = new Snake3D.Game();
    const scene = new Snake3D.SceneRenderer(THREE, RoundedBoxGeometry, canvas, game);
    const ui = new Snake3D.UI(game);

    new Snake3D.InputManager({
      canvas,
      dpad: document.getElementById('dpad'),
      actions: {
        steer: (dir) => game.steer(dir),
        confirm: () => ui.confirm(),
        togglePause: () => game.togglePause(),
        toggleAutoplay: () => game.toggleAutoplay(),
        cycleTimeScale: () => game.cycleTimeScale(),
        toggleMute: () => ui.toggleMute(),
      },
    });

    const resize = () => {
      const { innerWidth: width, innerHeight: height } = window;
      scene.resize(width, height, ui.getInsets(width, height));
    };
    window.addEventListener('resize', resize);
    resize();

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) game.pause();
    });

    // Rendering runs once per frame; game.update() turns the elapsed time into
    // however many fixed ticks are due.
    let previous = performance.now();
    const frame = (now) => {
      const deltaSeconds = Math.max(0, now - previous) / 1000;
      previous = now;
      game.update(deltaSeconds);
      scene.render(deltaSeconds);
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);

    Snake3D.app = { game, scene, ui }; // handy in the browser console
  };
})(window.Snake3D);
