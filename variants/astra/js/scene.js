// Paint the distant scenery once per resize on a low-resolution pixel grid.
function landscape(canvas) {
  const pixel = Math.max(2, Math.round(innerHeight / 310));
  const w = canvas.width = Math.ceil(innerWidth / pixel);
  const h = canvas.height = Math.ceil(innerHeight / pixel);
  const ctx = canvas.getContext('2d');
  let seed = 36479;
  function random() {
    seed = seed * 16807 % 2147483647;
    return seed / 2147483647;
  }
  function rect(x, y, width, height, color) {
    ctx.fillStyle = color;
    ctx.fillRect(Math.floor(x), Math.floor(y), Math.ceil(width), Math.ceil(height));
  }
  function glow(x, y, r, color) {
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, r);
    gradient.addColorStop(0, color);
    gradient.addColorStop(1, 'transparent');
    rect(x - r, y - r, r * 2, r * 2, gradient);
  }
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  ['#090922','#13103b','#23175a','#432684','#9651ba','#ed83b6','#512880','#231750','#110e31','#090921','#08091d'].forEach((color, i) => sky.addColorStop(i / 10, color));
  rect(0, 0, w, h, sky);
  for (let i = 0; i < w * h / 390; i++) {
    const x = Math.floor(random() * w), y = Math.floor(random() * h * .45);
    const color = ['#9587ea','#eefaff','#6f65ca','#ffda99','#aba8ff'][i % 5];
    if (i % 12 === 0) {
      glow(x, y, 5, '#ab9dff88');
      rect(x - 1, y, 3, 1, color);
      rect(x, y - 1, 1, 3, color);
    }
    rect(x, y, 1, 1, color);
  }
  const compact = w / h < 1.25;
  const moonX = Math.floor(w * (compact ? .898 : .847));
  const moonY = Math.floor(h * (compact ? .307 : .234));
  const r = Math.round(Math.min(w * .043, h * .036));
  glow(moonX, moonY, r * 3, '#ffbf9477');
  for (let y = -r; y <= r; y++) {
    for (let x = -r; x <= r; x++) {
      if (Math.hypot(x, y) <= r && Math.hypot(x - r * .46, y + r * .38) > r * .87) {
        rect(moonX + x, moonY + y, 1, 1, y > r * .65 ? '#ffd477' : '#fff1ab');
      }
    }
  }
  // Streaks of sunset light and low clouds.
  for (let i = 0; i < 48; i++) {
    const x = random() * w, y = h * (.3 + random() * .22);
    const length = random() * 45 + 6;
    rect(x, y, length, 1, '#ff9cee38');
    if (i % 4 === 0) {
      rect(x + 4, y - 2, length * .6, 2, '#f488f32a');
      rect(x + 11, y - 4, length * .35, 2, '#f488f32a');
    }
  }
  // Mountain ridges, with a stepped highlight along the lit slopes.
  for (let layer = 0; layer < 3; layer++) {
    const base = [.51, .565, .63][layer];
    const dark = ['#60368f','#362368','#211849'][layer];
    const light = ['#9650b0','#563286','#322366'][layer];
    let last = 0, ridge = 0;
    for (let i = 0; i < w; i++) {
      const x = i / h + layer * 5;
      ridge = .77 * ridge + random() * 1.7 - .84;
      const y = h * (base + .045 * Math.sin(13 * x) + .02 * Math.sin(32 * x) + .012 * Math.sin(64 * x)) + ridge;
      rect(i, y, 1, h * .692 - y, dark);
      if (y < last) rect(i, y, 1, random() * 3 + 1, light);
      last = y;
    }
  }
  for (let i = 0; i < w; i++) rect(random() * w, h * (.694 + .11 * random()), 1 + random() * 11, 1, '#a470ff21');
  function pine(x, y, height, color) {
    rect(x, y - height, 1, height, color);
    for (let i = 1; i < height * .92; i++) {
      const radius = Math.floor(i * (.14 + .1 * ((i % 6) / 6)));
      rect(x - radius, y - height + i, 2 * radius + 1, 1, color);
    }
  }
  for (const side of [-1, 1]) {
    for (let layer = 0; layer < 3; layer++) {
      const color = ['#181338','#100d2d','#08091e'][layer];
      for (let i = 0; i < w * (.34 - layer * .035); i++) {
        const x = side === -1 ? i : w - 1 - i;
        const y = h * (.634 + layer * .06 + i / w * .48 + .018 * Math.sin(.09 * i + side) + Math.max(0, i / w - .28 + layer * .035) * 4);
        rect(x, y, 1, h - y, color);
        if (random() < .19 / (layer + 1)) pine(x, y + 2, (.04 + random() * .1) * h * (layer + 1) * (.84 - 1.8 * i / w), color);
      }
    }
  }
  const shade = ctx.createLinearGradient(0, .66 * h, 0, .94 * h);
  shade.addColorStop(0, '#08091e00');
  shade.addColorStop(1, '#08091e');
  rect(0, 0, w, h, shade);
  for (let i = 0; i < w / 7; i++) {
    const x = random() * w, y = h * (.67 + .32 * random());
    if (Math.abs(x / w - .5) < .24) continue;
    const color = i % 3 ? '#7e64de' : '#ffc47c';
    glow(x, y, 3, color + '55');
    rect(x, y, 1, 1, color);
  }
}

class ArenaScene {
  constructor(THREE, RoundedBoxGeometry, canvas) {
    this.T = THREE;
    this.renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.camera = new THREE.PerspectiveCamera(40, 1, .1, 120);
    this.scene = new THREE.Scene();
    this.scene.add(new THREE.AmbientLight(0xe6e4ff, 1.68));
    const sun = new THREE.DirectionalLight(0xfff5eb, 2.35);
    sun.position.set(-6, 14, 6);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, near: .5, far: 40 });
    sun.shadow.normalBias = .025;
    sun.shadow.radius = 2;
    this.scene.add(sun);
    const rim = new THREE.DirectionalLight(0x8bbcff, 1.2);
    rim.position.set(2, 4, -7);
    this.scene.add(rim);
    this.cube = new THREE.BoxGeometry();
    this.rounded = new RoundedBoxGeometry(1, 1, 1, 2, .12);
    this.boards = [this.board(SIZE), this.board(14)];
    this.snake = new THREE.InstancedMesh(this.rounded, new THREE.MeshStandardMaterial({ roughness: .4 }), CELLS);
    this.snake.frustumCulled = false;
    this.snake.castShadow = this.snake.receiveShadow = true;
    this.scene.add(this.snake);
    this.glow = this.buildGlow();
    this.scene.add(this.glow);
    this.matrix = new THREE.Matrix4();
    const color = new THREE.Color();
    for (let i = 0; i < CELLS; i++) {
      color.set('#86ff4d').lerp(new THREE.Color('#00e398'), Math.min(i / 14, 1));
      this.snake.setColorAt(i, color);
    }
    this.face = new THREE.Group();
    this.scene.add(this.face);
    this.buildFace();
    this.apple = this.buildApple();
    this.scene.add(this.apple);
    this.light = new THREE.PointLight(0xff2848, 4, 3);
    this.scene.add(this.light);
    this.preview = [8,7,6,5,4,3].map(x => 10 * 14 + x)
      .concat([129,115,101,102,103,104,105,106,92,78,64,63,62,61,47,33]);
    this.pulse = 0;
    this.resize(true);
  }

  box(parent, x, y, z, width, height, depth, color, lit = false, round = false) {
    const material = lit ? new this.T.MeshStandardMaterial({ color, roughness: .52 }) : new this.T.MeshBasicMaterial({ color });
    const mesh = new this.T.Mesh(round ? this.rounded : this.cube, material);
    mesh.position.set(x, y, z);
    mesh.scale.set(width, height, depth);
    mesh.castShadow = mesh.receiveShadow = lit;
    parent.add(mesh);
    return mesh;
  }

  board(size) {
    const T = this.T;
    const group = new T.Group();
    this.scene.add(group);
    // A generated texture keeps the entire checkerboard and grid in one draw.
    const tile = document.createElement('canvas');
    tile.width = tile.height = 128;
    const ctx = tile.getContext('2d');
    ctx.fillStyle = '#464783';
    ctx.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = i === 0 || i === 3 ? '#191940' : '#222252';
      ctx.fillRect(i % 2 * 64 + 1, (i >> 1) * 64 + 1, 62, 62);
    }
    const texture = new T.CanvasTexture(tile);
    texture.colorSpace = T.SRGBColorSpace;
    texture.wrapS = texture.wrapT = T.RepeatWrapping;
    texture.repeat.set(size / 2, size / 2);
    texture.anisotropy = 4;
    const floor = new T.Mesh(new T.PlaneGeometry(size, size), new T.MeshStandardMaterial({ map: texture, roughness: 1, metalness: .32 }));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    group.add(floor);
    this.box(group, 0, -.39, 0, size + .53, .7, size + .53, 0x121030);
    this.box(group, 0, -.5, 0, size + .58, .065, size + .58, 0x7342e8);
    this.box(group, 0, -.19, 0, size + .64, .36, size + .64, 0x443485);
    this.box(group, 0, -.09, 0, size + .67, .1, size + .67, 0x9673ff);
    for (let i = 0; i < 4; i++) {
      const side = new T.Group();
      group.add(side);
      side.rotation.y = i * Math.PI / 2;
      const edge = size / 2;
      this.box(side, 0, .025, edge + .16, size + .3, .08, .31, 0x6651c1);
      this.box(side, 0, .075, edge + .07, size + .13, .025, .075, 0xc2aeff);
      this.box(side, edge + .15, .07, edge + .15, .38, .18, .38, 0x9c81ff);
      this.box(side, edge + .15, .17, edge + .15, .26, .04, .26, 0xe7efff);
      for (const sign of [-1, 1]) {
        this.box(side, sign * (edge - 1), -.085, edge + .34, 1.6, .11, .015, 0x55faff);
      }
    }
    return group;
  }

  // Soft pools of reflected color with one instanced, additive draw call.
  buildGlow() {
    const T = this.T;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 64;
    const ctx = canvas.getContext('2d');
    const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    gradient.addColorStop(0, '#ffffff66');
    gradient.addColorStop(.5, '#ffffff22');
    gradient.addColorStop(1, '#ffffff00');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 64, 64);
    const material = new T.MeshBasicMaterial({ map: new T.CanvasTexture(canvas), transparent: true,
      depthWrite: false, blending: T.AdditiveBlending });
    const pool = new T.InstancedMesh(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), material, CELLS + 1);
    pool.frustumCulled = false;
    pool.setColorAt(0, new T.Color(0xff2854));
    const green = new T.Color(0x1ce57b);
    for (let i = 1; i <= CELLS; i++) pool.setColorAt(i, green);
    return pool;
  }

  buildFace() {
    this.eyes = new this.T.Group();
    this.face.add(this.eyes);
    for (const side of [-1, 1]) {
      const x = side * .255;
      this.box(this.face, x, .16, .48, .24, .34, .09, 0xf9fff3);
      this.box(this.face, x + .025, .15, .535, .16, .26, .04, 0x0c1530);
      this.box(this.face, x + .06, .215, .56, .07, .075, .015, 0xffffff);
      this.box(this.face, side * .36, -.08, .49, .115, .06, .04, 0xff948b);
    }
    this.box(this.face, 0, -.115, .51, .27, .055, .04, 0x102638);
    this.box(this.face, .155, -.069, .507, .055, .055, .04, 0x102638);
    this.box(this.face, -.155, -.069, .507, .055, .055, .04, 0x102638);
    // Top markings remain visible from above, regardless of travel direction.
    for (const side of [-1, 1]) {
      this.box(this.eyes, side * .21, .5, .22, .125, .025, .15, 0x122038);
    }
  }

  buildApple() {
    const apple = new this.T.Group();
    this.box(apple, 0, 0, 0, 1, .82, .88, 0xff163d, true, true);
    this.box(apple, 0, -.28, 0, .75, .42, .74, 0xe70b35, true, true);
    for (const x of [-.215, .215]) this.box(apple, x, .31, 0, .45, .35, .72, 0xff3047, true, true);
    this.box(apple, 0, .57, 0, .105, .43, .1, 0x813e2b, true).rotation.z = -.2;
    this.box(apple, .25, .72, 0, .44, .16, .3, 0x74ff45, true).rotation.z = .48;
    this.box(apple, -.27, .19, .45, .135, .21, .035, 0xffe4cb);
    this.box(apple, -.14, .295, .45, .12, .08, .035, 0xffe4cb);
    return apple;
  }

  resize(menu) {
    this.menu = menu;
    this.boards[0].visible = !menu;
    this.boards[1].visible = menu;
    const canvas = this.renderer.domElement;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.setSize(w, h, false);
    const size = menu ? 14 : SIZE;
    const angle = (menu ? (w < h * 1.7 ? 42 : 32) : 59) * Math.PI / 180;
    this.eyes.visible = !menu;
    const distance = size * (menu ? 1.88 : 2.6);
    const sin = Math.sin(angle), cos = Math.cos(angle);
    const edge = size / 2 + .38;
    const near = (edge * sin + .72 * cos) / (distance - edge * cos);
    const far = (edge * sin + .25 * cos) / (distance + edge * cos);
    // Fit both the closest corners and the full projected depth. Offset the
    // frustum to center the trapezoid, not just the origin of the world.
    const span = Math.max((near + far) * 1.04, (2 * edge + 1) / (distance - edge * cos) * h / w);
    const camera = this.camera;
    camera.position.set(0, distance * sin, distance * cos);
    camera.lookAt(0, 0, 0);
    camera.aspect = w / h;
    camera.fov = 2 * Math.atan(span / 2) * 180 / Math.PI;
    camera.updateProjectionMatrix();
    camera.projectionMatrix.elements[9] = (far - near) / span;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  }

  draw(game, alpha, time) {
    const menu = this.menu;
    const body = menu ? this.preview : game.snake.body;
    const previous = menu ? body : game.snake.previous;
    const size = menu ? 14 : SIZE, offset = (size - 1) / 2;
    this.snake.count = body.length;
    this.glow.count = body.length + 1;
    const pulse = Math.max(0, 1 - (time - this.pulse) * 5);
    for (let i = 0; i < body.length; i++) {
      const a = previous[i] ?? body[i], b = body[i];
      const x = a % size + (b % size - a % size) * alpha - offset;
      const z = Math.floor(a / size) + (Math.floor(b / size) - Math.floor(a / size)) * alpha - offset;
      const s = i === 0 ? (menu ? 1.32 : 1 + pulse * .25) : .94;
      const y = .45 * s + .025;
      this.matrix.makeScale(s, s * .92, s).setPosition(x, y, z);
      this.snake.setMatrixAt(i, this.matrix);
      this.glow.setMatrixAt(i + 1, this.matrix.makeScale(2.6, 1, 2.6).setPosition(x, .01, z));
      if (i === 0) {
        this.face.position.set(x, y, z);
        this.face.scale.set(s, s * .92, s);
        this.face.rotation.y = menu ? 0 : Math.atan2(Math.sign(game.snake.direction % SIZE), Math.trunc(game.snake.direction / SIZE));
      }
    }
    this.snake.instanceMatrix.needsUpdate = true;
    const food = menu ? 10 * 14 + 11 : game.food;
    this.apple.visible = this.light.visible = food !== null;
    this.apple.position.set(food % size - offset, (menu ? 1 : .75) + Math.sin(time * 3) * .09, Math.floor(food / size) - offset);
    this.apple.scale.setScalar(menu ? 1.16 : .89);
    this.apple.rotation.y = Math.sin(time * 1.7) * .4;
    this.light.position.copy(this.apple.position);
    this.glow.setMatrixAt(0, this.matrix.makeScale(3.5, 1, 3.5).setPosition(this.apple.position.x, .01, this.apple.position.z));
    this.glow.instanceMatrix.needsUpdate = true;
    this.glow.visible = food !== null;
    this.renderer.render(this.scene, this.camera);
  }
}
