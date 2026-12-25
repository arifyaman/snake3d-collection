// ============================================================
// scene.js - all Three.js rendering: arena, snake, food,
// particles, path dots, camera fit and shake.
// The scene never mutates game state; it reads it each frame.
// ============================================================

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const CELL = 1;                    // world units per grid cell
const SEG_SIZE = 0.82;            // snake segment edge length (gaps look)
const SEG_Y = SEG_SIZE / 2 + 0.05;
const BG_COLOR = 0x070b12;

const lerp = (a, b, t) => a + (b - a) * t;

function lerpAngle(a, b, t) {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}

export class Scene3D {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {number} gridSize
   */
  constructor(canvas, gridSize) {
    this.gridSize = gridSize;
    this.half = (gridSize - 1) / 2;

    // ---------- renderer ----------
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    // ---------- scene / camera ----------
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(BG_COLOR);
    this.scene.fog = new THREE.Fog(BG_COLOR, 55, 130);

    this.camera = new THREE.PerspectiveCamera(50, 1, 0.1, 300);
    this.cameraBasePos = new THREE.Vector3();
    this.cameraDir = new THREE.Vector3(0, 1.12, 0.94).normalize();

    this._buildLights();
    this._buildArena();
    this._buildSnake();
    this._buildFood();
    this._buildParticles();
    this._buildPathDots();

    // animation state
    this.headYaw = 0;
    this.headPulse = 0;
    this.foodSpawnAt = 0;
    this._foodPopPending = false;
    this._shakeMag = 0;
    this._shakeTime = 0;
    this._shakeDur = 1;
    this._tmp = new THREE.Vector3();

    this.resize();
  }

  // ------------------------------------------------ construction

  _buildLights() {
    // One ambient + one directional (with shadows), per spec.
    this.scene.add(new THREE.AmbientLight(0x8fa8bf, 0.55));

    const sun = new THREE.DirectionalLight(0xffffff, 1.6);
    sun.position.set(16, 26, 12);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const s = this.gridSize * 0.75 + 3;
    sun.shadow.camera.left = -s;
    sun.shadow.camera.right = s;
    sun.shadow.camera.top = s;
    sun.shadow.camera.bottom = -s;
    sun.shadow.camera.near = 5;
    sun.shadow.camera.far = 80;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.02;
    this.scene.add(sun);
  }

  _buildArena() {
    const G = this.gridSize;

    // Floor
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(90, 90),
      new THREE.MeshStandardMaterial({ color: 0x0a1220, roughness: 0.95, metalness: 0 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.scene.add(floor);

    // Grid lines
    const grid = new THREE.GridHelper(G, G, 0x2f8a62, 0x14324a);
    grid.position.y = 0.02;
    grid.material.transparent = true;
    grid.material.opacity = 0.5;
    this.scene.add(grid);

    // Border walls with a neon trim
    const wallMat = new THREE.MeshStandardMaterial({
      color: 0x101c2a, roughness: 0.7, metalness: 0.25,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: 0x062018, roughness: 0.4, metalness: 0.1,
      emissive: 0x18e0a0, emissiveIntensity: 0.65,
    });
    const wallGeo = new THREE.BoxGeometry(G + 1, 0.85, 0.5);
    const trimGeo = new THREE.BoxGeometry(G + 1, 0.07, 0.54);
    const off = G / 2 + 0.25;
    const walls = [
      [0, -off, 0], [0, off, 0], [-off, 0, Math.PI / 2], [off, 0, Math.PI / 2],
    ];
    for (const [x, z, ry] of walls) {
      const wall = new THREE.Mesh(wallGeo, wallMat);
      wall.position.set(x, 0.425, z);
      wall.rotation.y = ry;
      wall.castShadow = true;
      wall.receiveShadow = true;
      this.scene.add(wall);

      const trim = new THREE.Mesh(trimGeo, trimMat);
      trim.position.set(x, 0.885, z);
      trim.rotation.y = ry;
      this.scene.add(trim);
    }
  }

  _buildSnake() {
    // Shared geometry/materials - segments are pooled and reused.
    this._segGeo = new RoundedBoxGeometry(SEG_SIZE, SEG_SIZE, SEG_SIZE, 3, 0.14);
    this._bodyMat = new THREE.MeshStandardMaterial({
      color: 0x1fd478, roughness: 0.35, metalness: 0.15,
      emissive: 0x0a5c36, emissiveIntensity: 0.4,
    });
    this._headMat = new THREE.MeshStandardMaterial({
      color: 0x52ffb0, roughness: 0.3, metalness: 0.15,
      emissive: 0x18b578, emissiveIntensity: 0.55,
    });

    // Head is a group: cube + eyes, so it can face its direction.
    this.head = new THREE.Group();
    const headMesh = new THREE.Mesh(this._segGeo, this._headMat);
    headMesh.castShadow = true;
    this.head.add(headMesh);

    const eyeGeo = new THREE.SphereGeometry(0.09, 12, 12);
    const pupilGeo = new THREE.SphereGeometry(0.045, 8, 8);
    const eyeMat = new THREE.MeshStandardMaterial({ color: 0xf4fbff, roughness: 0.2 });
    const pupilMat = new THREE.MeshStandardMaterial({ color: 0x0a1016, roughness: 0.3 });
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(eyeGeo, eyeMat);
      eye.position.set(side * 0.2, 0.16, 0.3);
      this.head.add(eye);
      const pupil = new THREE.Mesh(pupilGeo, pupilMat);
      pupil.position.set(side * 0.2, 0.16, 0.38);
      this.head.add(pupil);
    }
    this.head.position.y = SEG_Y;
    this.scene.add(this.head);

    this.bodyMeshes = [];
  }

  _buildFood() {
    this.foodGroup = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({
      color: 0xff5533, roughness: 0.3, metalness: 0.1,
      emissive: 0xff2800, emissiveIntensity: 0.75,
    });
    this.foodMesh = new THREE.Mesh(new THREE.IcosahedronGeometry(0.34, 1), mat);
    this.foodMesh.castShadow = true;
    this.foodGroup.add(this.foodMesh);

    // A little stem so it reads as an "apple"
    const stem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.035, 0.05, 0.18, 6),
      new THREE.MeshStandardMaterial({ color: 0x7a4a22, roughness: 0.9 })
    );
    stem.position.y = 0.38;
    stem.rotation.z = 0.25;
    this.foodGroup.add(stem);

    const glow = new THREE.PointLight(0xff7744, 10, 7, 2);
    glow.position.y = 0.4;
    this.foodGroup.add(glow);

    this.foodGroup.visible = false;
    this.scene.add(this.foodGroup);
  }

  _buildParticles() {
    this.particles = [];
    const geo = new THREE.BoxGeometry(0.09, 0.09, 0.09);
    for (let i = 0; i < 24; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xffa64d, transparent: true });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.particles.push({ mesh, vel: new THREE.Vector3(), life: 0, maxLife: 1 });
    }
  }

  _buildPathDots() {
    this.pathDots = [];
    const geo = new THREE.SphereGeometry(0.07, 8, 8);
    this._dotMat = new THREE.MeshBasicMaterial({
      color: 0x39d7ff, transparent: true, opacity: 0.5,
    });
    for (let i = 0; i < 48; i++) {
      const mesh = new THREE.Mesh(geo, this._dotMat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.pathDots.push(mesh);
    }
  }

  // ------------------------------------------------ per-frame update

  /**
   * @param {number} dt seconds since last frame
   * @param {number} time seconds since start
   * @param {object} game the Game instance (read-only here)
   * @param {number} alpha interpolation factor within the current tick
   */
  update(dt, time, game, alpha) {
    this._updateSnake(game.snake, alpha, dt);
    this._updateFood(game.food, dt, time);
    this._updateParticles(dt);
    this._updatePathDots(game, time);
    this._updateCamera(dt);
  }

  _updateSnake(snake, alpha, dt) {
    const n = snake.segments.length;
    this._ensureBodyMeshes(n - 1);

    for (let i = 0; i < n; i++) {
      const cur = snake.segments[i];
      const prev = snake.prevSegments[i] || cur;
      const wx = (lerp(prev.x, cur.x, alpha) - this.half) * CELL;
      const wz = (lerp(prev.z, cur.z, alpha) - this.half) * CELL;

      if (i === 0) {
        this.head.position.set(wx, SEG_Y, wz);
        const targetYaw = Math.atan2(snake.direction.x, snake.direction.z);
        this.headYaw = lerpAngle(this.headYaw, targetYaw, 1 - Math.exp(-14 * dt));
        this.head.rotation.y = this.headYaw;
        const s = 1 + this.headPulse * 0.4;
        this.head.scale.setScalar(s);
      } else {
        this.bodyMeshes[i - 1].position.set(wx, SEG_Y, wz);
      }
    }
    this.headPulse = Math.max(0, this.headPulse - dt * 3.2);
  }

  _ensureBodyMeshes(count) {
    while (this.bodyMeshes.length < count) {
      const mesh = new THREE.Mesh(this._segGeo, this._bodyMat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.scene.add(mesh);
      this.bodyMeshes.push(mesh);
    }
    while (this.bodyMeshes.length > count) {
      const mesh = this.bodyMeshes.pop();
      this.scene.remove(mesh);
    }
  }

  _updateFood(food, dt, time) {
    if (this._foodPopPending) {
      this.foodSpawnAt = time;
      this._foodPopPending = false;
    }
    if (!food.visible) {
      this.foodGroup.visible = false;
      return;
    }
    this.foodGroup.visible = true;
    const wx = (food.x - this.half) * CELL;
    const wz = (food.z - this.half) * CELL;
    this.foodGroup.position.set(wx, 0.55 + Math.sin(time * 2.6) * 0.09, wz);
    this.foodMesh.rotation.y += dt * 1.5;
    this.foodMesh.rotation.x = Math.sin(time * 1.7) * 0.25;

    // Pop-in scale after each respawn (ease-out-back).
    const t = Math.min(1, (time - this.foodSpawnAt) * 3.2);
    const c = 1.70158;
    const e = 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2);
    this.foodMesh.scale.setScalar(Math.max(0.001, e));
  }

  _updateParticles(dt) {
    for (const p of this.particles) {
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.mesh.visible = false;
        continue;
      }
      p.vel.y -= 6.5 * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      if (p.mesh.position.y < 0.05) {
        p.mesh.position.y = 0.05;
        p.vel.y *= -0.4;
      }
      const k = p.life / p.maxLife;
      p.mesh.scale.setScalar(Math.max(0.05, k));
      p.mesh.material.opacity = k;
    }
  }

  _updatePathDots(game, time) {
    const show = game.autoplay && game.state === 'playing';
    const path = show ? game.ai.lastPath : null;
    for (let i = 0; i < this.pathDots.length; i++) {
      const dot = this.pathDots[i];
      if (!path || i >= path.length) {
        dot.visible = false;
        continue;
      }
      const cell = path[i];
      dot.visible = true;
      dot.position.set((cell.x - this.half) * CELL, 0.14, (cell.z - this.half) * CELL);
    }
    this._dotMat.opacity = 0.35 + 0.15 * Math.sin(time * 5);
  }

  _updateCamera(dt) {
    if (this._shakeTime > 0) {
      this._shakeTime -= dt;
      const k = this._shakeMag * Math.max(0, this._shakeTime / this._shakeDur);
      this.camera.position.set(
        this.cameraBasePos.x + (Math.random() - 0.5) * k,
        this.cameraBasePos.y + (Math.random() - 0.5) * k,
        this.cameraBasePos.z + (Math.random() - 0.5) * k
      );
    }
  }

  // ------------------------------------------------ effects (called by game)

  /** Small particle burst at grid cell (x, z). */
  burst(x, z) {
    const wx = (x - this.half) * CELL;
    const wz = (z - this.half) * CELL;
    let spawned = 0;
    for (const p of this.particles) {
      if (p.life > 0) continue;
      p.mesh.visible = true;
      p.mesh.position.set(wx, 0.5, wz);
      p.mesh.material.opacity = 1;
      const a = Math.random() * Math.PI * 2;
      const r = 1.5 + Math.random() * 2.5;
      p.vel.set(Math.cos(a) * r, 2.5 + Math.random() * 3, Math.sin(a) * r);
      p.maxLife = p.life = 0.45 + Math.random() * 0.25;
      if (++spawned >= 12) break;
    }
  }

  /** Scale-pop feedback on the snake head. */
  pulseHead(strength = 1) {
    this.headPulse = Math.max(this.headPulse, strength);
  }

  /** Mark food as freshly spawned so it pops in on the next frame. */
  popFood() {
    this._foodPopPending = true;
  }

  /** Camera shake for death feedback. */
  shake(mag = 0.6, dur = 0.45) {
    this._shakeMag = mag;
    this._shakeDur = dur;
    this._shakeTime = dur;
  }

  // ------------------------------------------------ layout / render

  resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;

    // Fit the whole arena in view for any aspect ratio.
    const vFov = THREE.MathUtils.degToRad(this.camera.fov);
    const hFov = 2 * Math.atan(Math.tan(vFov / 2) * this.camera.aspect);
    const radius = this.gridSize * 0.71 + 1.4;
    const dist = radius / Math.sin(Math.min(vFov, hFov) / 2);
    this.cameraBasePos.copy(this.cameraDir).multiplyScalar(dist);
    this.camera.position.copy(this.cameraBasePos);
    this.camera.lookAt(0, 0, 0);
    this.camera.updateProjectionMatrix();
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }
}