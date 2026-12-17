(() => {
  const canvas = document.querySelector('#asteroid-field');
  const context = canvas.getContext('2d');
  const play = document.querySelector('#arcade-play');
  const status = document.querySelector('#arcade-status');
  const scoreText = document.querySelector('#arcade-score');
  const bestText = document.querySelector('#arcade-best');
  const hullText = document.querySelector('#arcade-hull');
  const { width, height } = canvas;
  const shipY = height - 54;
  const keys = new Set();
  const stars = Array.from({ length: 250 }, () => ({
    x: Math.random() * width, y: Math.random() * height, radius: Math.random() * 1.6 + .4,
  }));
  let mode = 'ready';
  let score = 0, hull = 3, best = 0;
  let ship = width / 2, pointer = null, target = ship;
  let rocks = [], bolts = [], sparks = [];
  let elapsed = 0, nextRock = 0, cooldown = 0, shield = 0, previous = 0;
  try { best = Number(localStorage.getItem('ass.asteroid.best')) || 0; } catch {}
  bestText.textContent = best;

  function rock(x, y, radius) {
    return { x, y, radius, spin: Math.random() * 6, drift: 90 * Math.random() - 45,
      speed: 84 + 65 * Math.random() + Math.min(180, elapsed * 3),
      edges: Array.from({ length: 12 }, () => .78 + .27 * Math.random()) };
  }

  function draw() {
    const sky = context.createRadialGradient(740, 105, 10, 650, 100, 650);
    sky.addColorStop(0, '#513375');
    sky.addColorStop(.5, '#1c2148');
    sky.addColorStop(1, '#080e21');
    context.fillStyle = sky;
    context.fillRect(0, 0, width, height);
    context.fillStyle = '#c5dbff';
    for (const star of stars) {
      context.fillRect(star.x, (star.y + elapsed * star.radius * 12) % height, star.radius, star.radius);
    }
    for (const item of rocks) {
      context.save();
      context.translate(item.x, item.y);
      context.rotate(item.spin);
      context.scale(item.radius, item.radius);
      context.beginPath();
      item.edges.forEach((edge, index) => {
        const angle = 2 * Math.PI * index / item.edges.length;
        context.lineTo(Math.cos(angle) * edge, Math.sin(angle) * edge);
      });
      context.closePath();
      context.fillStyle = '#554471';
      context.fill();
      context.strokeStyle = '#d3b3f5';
      context.lineWidth = 2 / item.radius;
      context.stroke();
      context.fillStyle = '#352d50';
      for (const [x, y, r] of [[-.32, -.2, .26], [.22, .36, .19], [.36, -.28, .1]]) {
        context.beginPath();
        context.arc(x, y, r, 0, 2 * Math.PI);
        context.fill();
      }
      context.restore();
    }
    context.fillStyle = '#91f9ff';
    for (const bolt of bolts) context.fillRect(bolt.x - 2, bolt.y - 12, 4, 15);
    context.fillStyle = '#ffce87';
    for (const spark of sparks) context.fillRect(spark.x, spark.y, 4, 4);
    context.save();
    context.translate(ship, shipY);
    context.fillStyle = '#72efff';
    context.fillRect(-4, 12, 8, 12 + Math.sin(elapsed * 40) * 4);
    context.fillStyle = '#efeaff';
    context.beginPath();
    context.moveTo(0, -26);
    context.lineTo(25, 17);
    context.lineTo(0, 10);
    context.lineTo(-25, 17);
    context.closePath();
    context.fill();
    context.fillStyle = '#7956cb';
    context.fillRect(-4, -6, 8, 13);
    if (shield > 0) {
      context.strokeStyle = '#94f5ff';
      context.lineWidth = 3;
      context.beginPath();
      context.arc(0, 0, 32, 0, 2 * Math.PI);
      context.stroke();
    }
    context.restore();
  }

  function update(dt) {
    elapsed += dt;
    nextRock -= dt;
    cooldown -= dt;
    shield -= dt;
    if (nextRock <= 0) {
      rocks.push(rock(40 + Math.random() * (width - 80), -40, 17 + Math.random() * 21));
      nextRock = Math.max(.27, .9 - elapsed / 92);
    }
    if (pointer !== null) ship += Math.sign(target - ship) * Math.min(Math.abs(target - ship), 730 * dt);
    else ship += (Number(keys.has('ArrowRight')) - Number(keys.has('ArrowLeft'))) * dt * 480;
    ship = Math.min(width - 25, Math.max(25, ship));
    if (cooldown <= 0 && (pointer !== null || keys.has('Space'))) {
      bolts.push({ x: ship, y: shipY - 25 });
      cooldown = .14;
    }
    for (const bolt of bolts) bolt.y -= dt * 650;
    for (const spark of sparks) {
      spark.x += dt * spark.dx;
      spark.y += dt * spark.dy;
      spark.life -= dt;
    }
    sparks = sparks.filter(spark => spark.life > 0);
    rocks = rocks.filter(item => {
      item.y += dt * item.speed;
      item.x += dt * item.drift;
      item.spin += dt * .8;
      if (item.x < item.radius) item.drift = Math.abs(item.drift);
      if (item.x > width - item.radius) item.drift = -Math.abs(item.drift);
      const hit = bolts.find(bolt => !bolt.used && Math.hypot(bolt.x - item.x, bolt.y - item.y) < item.radius + 4);
      if (hit) {
        hit.used = true;
        score += 10;
        scoreText.textContent = score;
        if (score > best) {
          best = score;
          bestText.textContent = best;
          try { localStorage.setItem('ass.asteroid.best', best); } catch {}
        }
        for (let n = 0; n < 12; n++) sparks.push({ x: item.x, y: item.y, life: .32,
          dx: Math.random() * 250 - 125, dy: Math.random() * 250 - 125 });
        return false;
      }
      if (Math.hypot(ship - item.x, shipY - item.y) < item.radius + 16) {
        if (shield <= 0) {
          hullText.textContent = --hull;
          shield = 1.5;
        }
        return false;
      }
      return item.y < height + item.radius;
    });
    bolts = bolts.filter(bolt => !bolt.used && bolt.y > 0);
  }

  function frame(now) {
    if (mode !== 'playing') return;
    update(Math.min((now - previous) / 1000, .035));
    previous = now;
    draw();
    if (hull > 0) animation = requestAnimationFrame(frame);
    else stop('over');
  }

  let animation;
  function stop(next = 'paused') {
    if (mode !== 'playing') return;
    cancelAnimationFrame(animation);
    mode = next;
    keys.clear();
    pointer = null;
    status.textContent = mode === 'paused' ? 'Paused' : `Game over · ${score} points`;
    status.hidden = false;
    play.textContent = mode === 'paused' ? 'Resume' : 'Play again';
  }

  function toggle() {
    if (mode === 'playing') return stop();
    if (mode !== 'paused') {
      rocks = []; bolts = []; sparks = [];
      elapsed = nextRock = cooldown = shield = score = 0;
      hull = 3;
      ship = width / 2;
      scoreText.textContent = score;
      hullText.textContent = hull;
    }
    status.hidden = true;
    mode = 'playing';
    play.textContent = 'Pause';
    canvas.focus({ preventScroll: true });
    previous = performance.now();
    animation = requestAnimationFrame(frame);
  }

  function aim(event) {
    const rect = canvas.getBoundingClientRect();
    target = (event.clientX - rect.left) / rect.width * width;
  }
  canvas.addEventListener('pointerdown', event => {
    if (!event.isPrimary) return;
    if (mode !== 'playing') toggle();
    canvas.setPointerCapture(event.pointerId);
    pointer = event.pointerId;
    aim(event);
  });
  canvas.addEventListener('pointermove', event => { if (pointer === event.pointerId) aim(event); });
  canvas.addEventListener('lostpointercapture', () => { pointer = null; });
  canvas.addEventListener('keydown', event => {
    if (!['Space', 'ArrowLeft', 'ArrowRight', 'KeyP'].includes(event.code)) return;
    event.preventDefault();
    if (event.code === 'KeyP' && !event.repeat) toggle();
    else if (mode === 'playing') keys.add(event.code);
  });
  canvas.addEventListener('keyup', event => keys.delete(event.code));
  canvas.addEventListener('blur', () => keys.clear());
  window.addEventListener('blur', () => stop());
  window.addEventListener('hashchange', () => { if (location.hash !== '#games') stop(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });
  play.addEventListener('click', toggle);
  rocks = [rock(135, 195, 34), rock(285, 93, 18), rock(800, 305, 28), rock(653, 150, 25)];
  draw();
})();
