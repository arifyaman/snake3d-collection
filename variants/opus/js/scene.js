/*
 * scene.js - everything Three.js: arena, snake, food, effects, camera.
 *
 * The scene only reads the game state. Each frame it interpolates between the
 * last two ticks, so the motion is smooth at any frame rate. Meshes, matrices
 * and vectors are created once and reused; repeated objects are instanced, so
 * the snake costs one draw call whatever its length.
 */
window.Snake3D = window.Snake3D || {};

(function (Snake3D) {
  'use strict';

  const COLORS = {
    background: 0x070b16,
    tileLight: 0x18233d,
    tileDark: 0x131c32,
    gridLine: 0x2c416b,
    wall: 0x1b2746,
    wallTrim: 0x35e0ff,
    head: 0x5dffa0,
    bodyFront: 0x12e67c,
    bodyBack: 0x0893a8,
    snakeGlow: 0x064a30,
    danger: 0xff2d4f,
    food: 0xff3f5e,
    leaf: 0x7be06a,
    stem: 0x7a5236,
    dust: 0x6f8fd0,
  };

  const SEGMENT_SIZE = 0.88;
  const WALL_HEIGHT = 0.4;
  const PARTICLE_COUNT = 48;
  const PARTICLES_PER_BURST = 16;
  const MAX_HINTS = 48;
  const FIELD_OF_VIEW = 40;

  // Heading of the head for each direction (up, right, down, left).
  const DIR_YAW = [Math.PI, Math.PI / 2, 0, -Math.PI / 2];

  const clamp01 = (x) => Math.min(1, Math.max(0, x));
  const lerp = (a, b, t) => a + (b - a) * t;

  /** 0 to 1 with a small overshoot, for things that pop into place. */
  function easeOutBack(t) {
    const x = clamp01(t) - 1;
    return 1 + 2.7 * x * x * x + 1.7 * x * x;
  }

  class SceneRenderer {
    constructor(THREE, RoundedBoxGeometry, canvas, game) {
      this.THREE = THREE;
      this.RoundedBoxGeometry = RoundedBoxGeometry;
      this.game = game;
      this.grid = game.grid;
      this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

      this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFShadowMap; // soft-edged
      this.renderer.toneMapping = THREE.NeutralToneMapping; // keeps the neon colors saturated

      this.scene = new THREE.Scene();
      this.scene.background = new THREE.Color(COLORS.background);
      this.scene.fog = new THREE.Fog(COLORS.background, 1, 100); // range set in resize()
      this.camera = new THREE.PerspectiveCamera(FIELD_OF_VIEW, 1, 0.5, 400);

      // Scratch objects, reused every frame.
      this.dummy = new THREE.Object3D();
      this.color = new THREE.Color();
      this.point = new THREE.Vector3();

      this.clock = 0; // animation time; stands still while paused
      this.introTime = 0; // since the current run started
      this.headPop = 0; // 1 right after eating, decays to 0
      this.bulge = Infinity; // body index of the swallowed food
      this.deathTime = -1; // since the crash, or -1
      this.shake = 0;
      this.menuBlend = 1; // 1 = menu camera, 0 = game camera
      this.coloredLength = 0; // snake length the gradient was computed for
      this.foodCell = game.food.cell; // what is displayed; lags on eating
      this.foodAge = 0;
      this.eatDelay = -1; // seconds until the head visibly reaches the food
      this.cameraDistance = 40;
      this.cameraPitch = 1;

      this.buildLights();
      this.buildArena();
      this.buildSnake();
      this.buildFood();
      this.buildParticles();
      this.buildHints();

      game.on('start', () => this.onStart());
      game.on('eat', () => this.onEat());
      game.on('end', (result) => this.onEnd(result));
    }

    // --- Construction ------------------------------------------------------

    buildLights() {
      const { THREE } = this;
      this.scene.add(new THREE.AmbientLight(0xb9c8ff, 1));

      const sun = new THREE.DirectionalLight(0xfff4e4, 2.8);
      const reach = this.grid.cols / 2 + 4;
      sun.position.set(-9, 20, 7);
      sun.castShadow = true;
      sun.shadow.mapSize.set(2048, 2048);
      sun.shadow.camera.left = sun.shadow.camera.bottom = -reach;
      sun.shadow.camera.right = sun.shadow.camera.top = reach;
      sun.shadow.camera.near = 1;
      sun.shadow.camera.far = 50;
      sun.shadow.normalBias = 0.03;
      sun.shadow.radius = 3;
      this.scene.add(sun);
    }

    buildArena() {
      const { THREE, RoundedBoxGeometry, grid, dummy } = this;
      const width = grid.cols;
      const depth = grid.rows;

      // Slab under the tiles; its lighter top shows through as the grid lines.
      const slab = new THREE.Mesh(
        new RoundedBoxGeometry(width + 1.2, 0.8, depth + 1.2, 3, 0.2),
        new THREE.MeshStandardMaterial({ color: COLORS.gridLine, roughness: 0.8 })
      );
      slab.position.y = -0.42;
      slab.receiveShadow = true;
      this.scene.add(slab);

      const tiles = new THREE.InstancedMesh(
        new THREE.PlaneGeometry(0.95, 0.95).rotateX(-Math.PI / 2),
        new THREE.MeshStandardMaterial({ roughness: 0.75, metalness: 0.1 }),
        grid.size
      );
      for (let cell = 0; cell < grid.size; cell++) {
        dummy.position.set(this.cellX(cell), 0, this.cellZ(cell));
        dummy.updateMatrix();
        tiles.setMatrixAt(cell, dummy.matrix);
        const isLight = (grid.col(cell) + grid.row(cell)) % 2 === 0;
        tiles.setColorAt(cell, this.color.set(isLight ? COLORS.tileLight : COLORS.tileDark));
      }
      tiles.receiveShadow = true;
      this.scene.add(tiles);

      // Low walls, so the near one can never hide the snake.
      const wallMaterial = new THREE.MeshStandardMaterial({ color: COLORS.wall, roughness: 0.6 });
      const trimMaterial = new THREE.MeshBasicMaterial({ color: COLORS.wallTrim });
      const thickness = 0.4;
      const addWall = (x, z, sizeX, sizeZ) => {
        const wall = new THREE.Mesh(
          new RoundedBoxGeometry(sizeX, WALL_HEIGHT, sizeZ, 2, 0.08), wallMaterial);
        wall.position.set(x, WALL_HEIGHT / 2, z);
        wall.castShadow = wall.receiveShadow = true;
        const trim = new THREE.Mesh(
          new THREE.BoxGeometry(sizeX - 0.28, 0.04, sizeZ - 0.28), trimMaterial);
        trim.position.set(x, WALL_HEIGHT + 0.01, z);
        this.scene.add(wall, trim);
      };
      const offsetX = (width + thickness) / 2 + 0.03;
      const offsetZ = (depth + thickness) / 2 + 0.03;
      addWall(0, -offsetZ, width + thickness * 2, thickness);
      addWall(0, offsetZ, width + thickness * 2, thickness);
      addWall(-offsetX, 0, thickness, depth + thickness * 2);
      addWall(offsetX, 0, thickness, depth + thickness * 2);

      // Dust drifting around the platform; the fog fades it with distance.
      const dustCount = 220;
      const positions = new Float32Array(dustCount * 3);
      for (let i = 0; i < dustCount; i++) {
        const angle = Math.random() * Math.PI * 2;
        const radius = 18 + Math.random() * 32;
        positions[i * 3] = Math.cos(angle) * radius;
        positions[i * 3 + 1] = -16 + Math.random() * 18;
        positions[i * 3 + 2] = Math.sin(angle) * radius;
      }
      const dustGeometry = new THREE.BufferGeometry();
      dustGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      this.dust = new THREE.Points(dustGeometry, new THREE.PointsMaterial({
        color: COLORS.dust, size: 0.14, transparent: true, opacity: 0.7,
      }));
      this.scene.add(this.dust);
    }

    buildSnake() {
      const { THREE, RoundedBoxGeometry } = this;

      this.bodyMaterial = new THREE.MeshStandardMaterial({
        roughness: 0.35, metalness: 0.1, emissive: COLORS.snakeGlow, emissiveIntensity: 0.8,
      });
      this.bodyMesh = new THREE.InstancedMesh(
        new RoundedBoxGeometry(1, 1, 1, 2, 0.2), this.bodyMaterial, this.grid.size);
      this.bodyMesh.castShadow = this.bodyMesh.receiveShadow = true;
      this.bodyMesh.frustumCulled = false; // its bounds change every frame
      this.scene.add(this.bodyMesh);

      this.headMaterial = new THREE.MeshStandardMaterial({
        color: COLORS.head, roughness: 0.3, emissive: COLORS.snakeGlow,
      });
      this.head = new THREE.Group();
      const skull = new THREE.Mesh(new RoundedBoxGeometry(1, 0.92, 1, 4, 0.26), this.headMaterial);
      skull.position.y = 0.46;
      skull.castShadow = skull.receiveShadow = true;
      this.head.add(skull);

      // Eyes sit high on the head, so they stay visible from the camera even
      // when the snake moves away from it.
      const eyeGeometry = new THREE.SphereGeometry(0.17, 16, 12);
      const pupilGeometry = new THREE.SphereGeometry(0.1, 12, 10);
      const eyeMaterial = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.2 });
      const pupilMaterial = new THREE.MeshStandardMaterial({ color: 0x0a0f1c, roughness: 0.2 });
      for (const side of [-1, 1]) {
        const eye = new THREE.Mesh(eyeGeometry, eyeMaterial);
        eye.position.set(side * 0.27, 0.86, 0.1);
        const pupil = new THREE.Mesh(pupilGeometry, pupilMaterial);
        pupil.position.set(side * 0.28, 0.97, 0.17);
        this.head.add(eye, pupil);
      }
      this.scene.add(this.head);
    }

    buildFood() {
      const { THREE } = this;
      this.food = new THREE.Group();

      const apple = new THREE.Mesh(
        new THREE.SphereGeometry(0.4, 28, 20),
        new THREE.MeshStandardMaterial({
          color: COLORS.food, roughness: 0.25, emissive: COLORS.food, emissiveIntensity: 0.45,
        })
      );
      apple.scale.y = 0.9;
      apple.castShadow = true;

      const stem = new THREE.Mesh(
        new THREE.CylinderGeometry(0.03, 0.045, 0.22, 8),
        new THREE.MeshStandardMaterial({ color: COLORS.stem })
      );
      stem.position.y = 0.43;

      const leaf = new THREE.Mesh(
        new THREE.SphereGeometry(0.15, 12, 8),
        new THREE.MeshStandardMaterial({ color: COLORS.leaf, roughness: 0.5 })
      );
      leaf.scale.set(1, 0.25, 0.5);
      leaf.position.set(0.15, 0.47, 0);
      leaf.rotation.z = 0.4;

      const glow = new THREE.PointLight(COLORS.food, 5, 5);
      glow.position.y = 0.4;

      this.food.add(apple, stem, leaf, glow);
      this.scene.add(this.food);
    }

    buildParticles() {
      const { THREE } = this;
      this.particles = new THREE.InstancedMesh(
        new THREE.BoxGeometry(0.16, 0.16, 0.16),
        new THREE.MeshBasicMaterial(),
        PARTICLE_COUNT
      );
      this.particles.frustumCulled = false;
      this.particles.setColorAt(0, this.color.set(0xffffff)); // allocates the buffer
      this.particlePosition = new Float32Array(PARTICLE_COUNT * 3);
      this.particleVelocity = new Float32Array(PARTICLE_COUNT * 3);
      this.particleLife = new Float32Array(PARTICLE_COUNT); // 1 = new, 0 = gone
      this.nextParticle = 0;
      this.scene.add(this.particles);
    }

    /** Faint dots along the path the AI has committed to. */
    buildHints() {
      const { THREE } = this;
      this.hints = new THREE.InstancedMesh(
        new THREE.CircleGeometry(0.11, 16).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({
          color: COLORS.wallTrim, transparent: true, opacity: 0.45, depthWrite: false,
        }),
        MAX_HINTS
      );
      this.hints.frustumCulled = false;
      this.hints.count = 0;
      this.scene.add(this.hints);
    }

    // --- Game events -------------------------------------------------------

    onStart() {
      this.introTime = 0;
      this.deathTime = -1;
      this.shake = 0;
      this.headPop = 0;
      this.bulge = Infinity;
      this.coloredLength = 0;
      this.eatDelay = -1;
      this.head.rotation.y = DIR_YAW[this.game.snake.direction];
      this.showFood(-0.25);
    }

    onEat() {
      // The rules move the snake at the start of a tick, but on screen the head
      // still has to travel there. Keep the old food until it arrives.
      this.finishEating();
      this.eatDelay = 0.6 / this.game.speed;
    }

    onEnd(result) {
      this.finishEating();
      if (result.won) {
        this.burst(this.game.snake.head, COLORS.head);
        return;
      }
      this.deathTime = 0;
      this.shake = 1;
      this.burst(this.game.snake.head, COLORS.danger);
    }

    finishEating() {
      if (this.eatDelay < 0) return;
      this.eatDelay = -1;
      this.burst(this.foodCell, COLORS.food);
      this.headPop = 1;
      this.bulge = 0;
      // Fast-forward leaves no time to pop in, so show the food at full size.
      this.showFood(this.game.timeScale > 1 ? 1 : 0);
    }

    /** Pop the food in at its current cell; a negative age delays it. */
    showFood(age) {
      this.foodCell = this.game.food.cell;
      this.foodAge = age;
    }

    burst(cell, color) {
      this.color.set(color);
      for (let n = 0; n < PARTICLES_PER_BURST; n++) {
        const i = this.nextParticle;
        this.nextParticle = (i + 1) % PARTICLE_COUNT;
        const angle = Math.random() * Math.PI * 2;
        const speed = 1.5 + Math.random() * 3;
        this.particlePosition[i * 3] = this.cellX(cell);
        this.particlePosition[i * 3 + 1] = 0.5;
        this.particlePosition[i * 3 + 2] = this.cellZ(cell);
        this.particleVelocity[i * 3] = Math.cos(angle) * speed;
        this.particleVelocity[i * 3 + 1] = 3 + Math.random() * 3;
        this.particleVelocity[i * 3 + 2] = Math.sin(angle) * speed;
        this.particleLife[i] = 1;
        this.particles.setColorAt(i, this.color);
      }
      this.particles.instanceColor.needsUpdate = true;
    }

    // --- Layout ------------------------------------------------------------

    cellX(cell) { return this.grid.col(cell) - this.grid.cols / 2 + 0.5; }
    cellZ(cell) { return this.grid.row(cell) - this.grid.rows / 2 + 0.5; }

    /**
     * Fit the whole arena into the part of the window that is not covered by
     * the HUD or the touch controls. `insets` are those covered margins in px.
     */
    resize(width, height, insets) {
      const { camera } = this;
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      this.renderer.setSize(width, height, false);

      const freeWidth = Math.max(80, width - insets.left - insets.right);
      const freeHeight = Math.max(80, height - insets.top - insets.bottom);

      // A narrow window leaves height to spare: look more steeply from above.
      const portrait = clamp01((1.5 - freeWidth / freeHeight) / 0.7);
      this.cameraPitch = lerp(0.95, 1.2, portrait);

      camera.aspect = width / height;
      camera.clearViewOffset();
      camera.updateProjectionMatrix();

      let near = 10;
      let far = 300;
      for (let i = 0; i < 24; i++) {
        const middle = (near + far) / 2;
        const box = this.projectArena(middle, width, height);
        const fits = box.right - box.left <= freeWidth && box.bottom - box.top <= freeHeight;
        if (fits) far = middle;
        else near = middle;
      }
      this.cameraDistance = far;

      const box = this.projectArena(far, width, height);
      camera.setViewOffset(
        width, height,
        (box.left + box.right) / 2 - (insets.left + freeWidth / 2),
        (box.top + box.bottom) / 2 - (insets.top + freeHeight / 2),
        width, height
      );

      this.scene.fog.near = far;
      this.scene.fog.far = far * 2.4;
    }

    /** Screen-space bounds of the arena, in pixels, from a camera distance. */
    projectArena(distance, width, height) {
      const { camera, point } = this;
      this.placeCamera(distance, this.cameraPitch, 0);
      camera.updateMatrixWorld();

      const box = { left: Infinity, right: -Infinity, top: Infinity, bottom: -Infinity };
      const halfX = this.grid.cols / 2 + 0.7;
      const halfZ = this.grid.rows / 2 + 0.7;
      for (let corner = 0; corner < 8; corner++) {
        point.set(
          corner & 1 ? halfX : -halfX,
          corner & 2 ? 1 : -0.8,
          corner & 4 ? halfZ : -halfZ
        ).project(camera);
        const x = (point.x + 1) / 2 * width;
        const y = (1 - point.y) / 2 * height;
        box.left = Math.min(box.left, x);
        box.right = Math.max(box.right, x);
        box.top = Math.min(box.top, y);
        box.bottom = Math.max(box.bottom, y);
      }
      return box;
    }

    /** Orbit around the arena centre: pitch above the horizon, yaw sideways. */
    placeCamera(distance, pitch, yaw) {
      const horizontal = Math.cos(pitch) * distance;
      this.camera.position.set(
        Math.sin(yaw) * horizontal,
        Math.sin(pitch) * distance,
        Math.cos(yaw) * horizontal
      );
      this.camera.lookAt(0, 0, 0);
    }

    // --- Per-frame update --------------------------------------------------

    render(deltaSeconds) {
      const { State } = Snake3D;
      const dt = this.game.state === State.PAUSED ? 0 : Math.min(deltaSeconds, 0.1);
      this.clock += dt;
      this.introTime += dt;

      this.updateFood(dt);
      this.updateSnake(dt);
      this.updateParticles(dt);
      this.updateHints();
      this.updateCamera(dt);
      this.dust.rotation.y = this.clock * 0.012;

      this.renderer.render(this.scene, this.camera);
    }

    updateSnake(dt) {
      const { snake, tickProgress } = this.game;
      const { body } = snake;
      const { dummy, head } = this;

      this.headPop = Math.max(0, this.headPop - dt * 4);
      this.bulge += dt * 28;
      if (this.deathTime >= 0) this.deathTime += dt;
      if (this.coloredLength !== body.length) this.updateBodyColors(body.length);

      for (let i = 0; i < body.length; i++) {
        // During a tick each segment slides into the cell of the one ahead.
        const from = i + 1 < body.length ? body[i + 1] : snake.previousTail;
        const x = lerp(this.cellX(from), this.cellX(body[i]), tickProgress);
        const z = lerp(this.cellZ(from), this.cellZ(body[i]), tickProgress);
        const intro = easeOutBack((this.introTime - i * 0.07) / 0.35);

        if (i === 0) {
          head.position.set(x, 0, z);
          head.scale.setScalar(Math.max(0.001, intro * (1 + 0.3 * this.headPop)));
          continue;
        }

        const taper = 1 - 0.25 * (i / body.length);
        const bulge = 0.22 * Math.max(0, 1 - Math.abs(this.bulge - i) / 2);
        const size = Math.max(0.001, SEGMENT_SIZE * taper * intro * (1 + bulge));
        dummy.position.set(x, size / 2, z);
        dummy.scale.setScalar(size);
        dummy.updateMatrix();
        this.bodyMesh.setMatrixAt(i - 1, dummy.matrix);
      }
      this.bodyMesh.count = body.length - 1;
      this.bodyMesh.instanceMatrix.needsUpdate = true;

      // Turn the head the short way round.
      const turn = DIR_YAW[snake.direction] - head.rotation.y;
      const shortest = Math.atan2(Math.sin(turn), Math.cos(turn));
      head.rotation.y += this.game.timeScale > 1 ? shortest : shortest * (1 - Math.exp(-22 * dt));

      // After a crash the snake flashes, then stays red.
      const danger = this.deathTime < 0 ? 0
        : 0.65 + 0.35 * Math.cos(this.deathTime * 24) * Math.max(0, 1 - this.deathTime / 0.7);
      this.color.set(COLORS.danger);
      this.bodyMaterial.emissive.set(COLORS.snakeGlow).lerp(this.color, danger);
      this.bodyMaterial.color.set(0xffffff).lerp(this.color, danger); // tints the gradient
      this.headMaterial.color.set(COLORS.head).lerp(this.color, danger);
      this.headMaterial.emissive.copy(this.bodyMaterial.emissive);
    }

    updateBodyColors(length) {
      const back = this.point; // borrowed as an RGB triple
      this.color.set(COLORS.bodyBack);
      back.set(this.color.r, this.color.g, this.color.b);
      for (let i = 1; i < length; i++) {
        const t = i / length;
        this.color.set(COLORS.bodyFront);
        this.color.setRGB(
          lerp(this.color.r, back.x, t), lerp(this.color.g, back.y, t), lerp(this.color.b, back.z, t));
        this.bodyMesh.setColorAt(i - 1, this.color);
      }
      this.bodyMesh.instanceColor.needsUpdate = true;
      this.coloredLength = length;
    }

    updateFood(dt) {
      if (this.eatDelay >= 0) {
        this.eatDelay -= dt;
        if (this.eatDelay < 0) {
          this.eatDelay = 0;
          this.finishEating();
        }
      }
      this.foodAge += dt;
      this.food.visible = this.foodCell !== -1;
      if (!this.food.visible) return;

      const scale = Math.max(0.001, easeOutBack(this.foodAge / 0.35));
      this.food.position.set(
        this.cellX(this.foodCell),
        0.55 + Math.sin(this.clock * 3) * 0.1,
        this.cellZ(this.foodCell)
      );
      this.food.rotation.y = this.clock * 1.4;
      this.food.scale.setScalar(scale * (1 + 0.05 * Math.sin(this.clock * 5)));
    }

    updateParticles(dt) {
      const { dummy, particlePosition: position, particleVelocity: velocity } = this;
      for (let i = 0; i < PARTICLE_COUNT; i++) {
        const life = this.particleLife[i] = Math.max(0, this.particleLife[i] - dt * 1.6);
        velocity[i * 3 + 1] -= 14 * dt;
        for (let axis = 0; axis < 3; axis++) position[i * 3 + axis] += velocity[i * 3 + axis] * dt;
        if (position[i * 3 + 1] < 0.08) position[i * 3 + 1] = 0.08;
        dummy.position.fromArray(position, i * 3);
        dummy.scale.setScalar(life);
        dummy.updateMatrix();
        this.particles.setMatrixAt(i, dummy.matrix);
      }
      this.particles.instanceMatrix.needsUpdate = true;
    }

    updateHints() {
      const { State } = Snake3D;
      const { game, dummy } = this;
      // In fast-forward the path changes every frame and would only flicker.
      const active = game.autoplay && game.timeScale === 1 &&
        (game.state === State.PLAYING || game.state === State.PAUSED);
      const { plan } = game.ai;
      const count = active ? Math.min(MAX_HINTS, plan.length - 1) : 0; // the food marks the end
      this.hints.count = Math.max(0, count);
      for (let i = 0; i < count; i++) {
        dummy.position.set(this.cellX(plan[i]), 0.02, this.cellZ(plan[i]));
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        this.hints.setMatrixAt(i, dummy.matrix);
      }
      this.hints.instanceMatrix.needsUpdate = true;
    }

    updateCamera(dt) {
      const inMenu = this.game.state === Snake3D.State.MENU;
      const blend = 1 - Math.exp(-5 * dt);
      this.menuBlend = lerp(this.menuBlend, inMenu ? 1 : 0, blend);
      this.shake = Math.max(0, this.shake - dt * 2);

      const calm = this.reducedMotion.matches;
      const sway = calm ? 0 : Math.sin(this.clock * 0.25) * 0.3 * this.menuBlend;
      this.placeCamera(
        this.cameraDistance * (1 + 0.12 * this.menuBlend),
        this.cameraPitch - 0.12 * this.menuBlend,
        sway
      );
      if (this.shake > 0 && !calm) {
        const strength = this.shake * this.shake * 0.5;
        this.camera.position.x += Math.sin(this.clock * 71) * strength;
        this.camera.position.y += Math.sin(this.clock * 89) * strength;
      }
    }
  }

  Snake3D.SceneRenderer = SceneRenderer;
})(window.Snake3D);
