async function main() {
  const game = new Game();
  const ui = new UI(game);
  landscape(ui.nodes.sky);
  const [THREE, { RoundedBoxGeometry }] = await Promise.all([
    import('three'), import('three/addons/geometries/RoundedBoxGeometry.js')
  ]);
  const scene = new ArenaScene(THREE, RoundedBoxGeometry, ui.nodes.world);
  let previous = performance.now(), accumulator = 0, time = 0;
  ui.nodes.start.disabled = false;
  let resizePending = false;
  window.addEventListener('resize', () => { resizePending = true; });

  new InputManager(game, (action, value) => {
    const state = game.state;
    if (action === 'auto') game.toggleAuto();
    else if (action === 'rate') game.setMultiplier(value);
    else if (action === 'sound') ui.sound = !ui.sound;
    else if (action === 'home') game.state = 'menu';
    else if (action === 'pause' || (action === 'again' && state === 'paused')) game.pause();
    else if (action === 'start' || action === 'again') {
      game.start();
      scene.pulse = -1;
      accumulator = 0;
    }
    ui.refresh();
    if (state !== game.state) {
      previous = performance.now();
      if (state === 'menu' || game.state === 'menu') resizePending = true;
    }
    ui.effect(game.state === 'playing' && state !== 'playing' ? 'start' : 'toggle');
  });

  function frame(now) {
    const dt = Math.max(0, Math.min(.25, (now - previous) / 1000));
    previous = now;
    const active = game.state === 'playing' || game.state === 'menu';
    if (resizePending) {
      landscape(ui.nodes.sky);
      scene.resize(game.state === 'menu');
    }
    if (active) time += dt;
    if (game.state === 'playing') {
      // Scale simulation time only. Every cell still gets a full AI and collision tick.
      const score = game.score;
      accumulator += dt * game.multiplier;
      while (accumulator >= 1 / game.speed && game.state === 'playing') {
        accumulator -= 1 / game.speed;
        game.tick();
      }
      // Fast-forward can eat several apples per frame. Batch HUD changes and
      // leave space between sound and animation cues so they don't pile up.
      if (game.state === 'gameover') {
        ui.effect(game.food === null ? 'start' : 'die');
        ui.refresh();
      } else if (game.score !== score) {
        if (game.multiplier === 1 || time - scene.pulse >= .24) {
          scene.pulse = time;
          ui.effect('eat');
        }
        ui.updateStats();
      }
    }
    if (active || resizePending) {
      scene.draw(game, game.state === 'gameover' ? 1 : accumulator * game.speed, time);
      resizePending = false;
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

main().catch(error => {
  document.getElementById('error').hidden = false;
  console.error(error);
});
