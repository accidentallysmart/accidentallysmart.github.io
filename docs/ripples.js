// Each point is a small silver line tangent to the local wave. Generate the
// grid on the GPU so a drag only uploads a few coordinates per frame.
(() => {
  'use strict';
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const preference = 'as.ripples.paused';
  const fields = [];
  function readPause() {
    try { return reduced.matches || localStorage.getItem(preference) === 'true'; }
    catch { return reduced.matches; }
  }
  let paused = readPause();

  const capacity = 24;
  const vertex = `#version 300 es
    precision highp float;
    uniform vec2 size, origin;
    uniform float spacing, scale, ratio, clock;
    uniform int columns, count;
    uniform vec4 drops[${capacity}];
    out vec2 tangent;
    out float light, diameter, thickness;
    void main() {
      vec2 xy = vec2(gl_VertexID % columns, gl_VertexID / columns) * spacing;
      vec2 p = (xy - origin) / scale;
      float r = max(length(p), .001);
      float distortion = .024 * sin(p.x * 5. + p.y * 2. + clock * .8)
                       + .018 * cos(p.y * 6. - p.x * 3. - clock * .56);
      // One permanent source at the logo. All other waves come from input.
      float phase = (r + distortion) * 16. - clock * 2.7;
      float roll = .62 * sin(phase) + .26 * sin(phase * .5 + 1.8);
      vec2 slope = (p / r) * roll * (1. - smoothstep(.69, 1.09, r));
      float base = .07 * (1. - smoothstep(.66, 1.08, r));
      for (int i = 0; i < count; i++) {
        vec4 drop = drops[i];
        vec2 dist = (xy - drop.xy) / scale;
        float d = max(length(dist), .001);
        float age = drop.z;
        float front = d - age * .84;
        float impulse = (1. - smoothstep(.06, .31, abs(front))) * (1. - smoothstep(.0, 1.35, age));
        slope += (dist / d) * (impulse * drop.w * cos(front * 24.));
        base += impulse * .08;
      }
      vec2 edge = min(xy, size - xy);
      float fade = smoothstep(.21, .32, r) * smoothstep(0., scale * .18, min(edge.x, edge.y));
      float amplitude = length(slope);
      slope /= max(1., amplitude);
      float specular = max(0., dot(slope, vec2(-.67, -.74)));
      light = fade * min(1., base + .24 * amplitude + .86 * pow(min(1., amplitude), 4.) + .93 * pow(specular, 4.));
      float pitch = spacing * ratio;
      tangent = vec2(-slope.y, slope.x) * pitch * .39;
      thickness = max(.5 * ratio, pitch * .085);
      diameter = ceil(pitch + 2. * thickness + 1.);
      gl_PointSize = diameter;
      vec2 pos = xy + slope * spacing * .42;
      gl_Position = vec4(pos / size * vec2(2., -2.) + vec2(-1., 1.), 0., 1.);
    }`;
  const fragment = `#version 300 es
    precision highp float;
    in vec2 tangent;
    in float light, diameter, thickness;
    out vec4 color;
    void main() {
      vec2 p = (gl_PointCoord - .5) * diameter;
      vec2 nearest = tangent * clamp(dot(p, tangent) / max(.0001, dot(tangent, tangent)), -1., 1.);
      float opacity = 1. - smoothstep(thickness - .65, thickness + .65, length(p - nearest));
      color = vec4(.92, .91, 1., opacity * light);
    }`;

  function renderer(canvas) {
    const gl = canvas.getContext('webgl2', { antialias:false, depth:false, powerPreference:'low-power' });
    if (!gl) return;
    const program = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
    gl.useProgram(program);
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const uniform = name => gl.getUniformLocation(program, name);
    const clock = uniform('clock'), drops = uniform('drops[0]'), count = uniform('count');
    let points;
    return {
      size(width, height, center) {
        const ratio = Math.min(devicePixelRatio, 2, Math.sqrt(1800000 / (width * height)));
        const scale = Math.min(center, width - center, height * .57);
        const spacing = Math.max(4, scale / 42, Math.sqrt(width * height / 25000));
        const cols = Math.ceil(width / spacing);
        points = cols * Math.ceil(height / spacing);
        canvas.width = Math.round(width * ratio);
        canvas.height = Math.round(height * ratio);
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.uniform2f(uniform('size'), width, height);
        gl.uniform2f(uniform('origin'), center, height / 2);
        gl.uniform1f(uniform('spacing'), spacing);
        gl.uniform1f(uniform('ratio'), ratio);
        gl.uniform1f(uniform('scale'), scale);
        gl.uniform1i(uniform('columns'), cols);
      },
      draw(seconds, waves, length) {
        gl.uniform1f(clock, seconds);
        gl.uniform1i(count, length);
        if (length) gl.uniform4fv(drops, waves, 0, length * 4);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.drawArrays(gl.POINTS, 0, points);
      }
    };
  }

  function mount(art) {
    if (!window.ResizeObserver || !window.IntersectionObserver) return;
    const canvas = document.createElement('canvas');
    canvas.setAttribute('aria-hidden', 'true');
    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'ripple-motion';
    toggle.addEventListener('click', () => {
      paused = !paused;
      try { localStorage.setItem(preference, String(paused)); } catch {}
      fields.forEach(update => update());
    });

    const waves = new Float32Array(capacity * 4);
    const sources = [];
    let gpu, visible = false, last = 0, frame = 0, time = 0, dragging = null;
    function draw() {
      while (sources.length && time - sources[0].start >= 1.35) sources.shift();
      for (let i = 0; i < sources.length; i++) {
        const drop = sources[i];
        waves[4*i] = drop.x;
        waves[4*i+1] = drop.y;
        waves[4*i+2] = time - drop.start;
        waves[4*i+3] = drop.strength;
      }
      gpu.draw(time, waves, sources.length);
    }
    function resize() {
      if (!gpu || !art.clientWidth || !art.clientHeight) return;
      const center = parseFloat(getComputedStyle(art, '::after').left);
      gpu.size(art.clientWidth, art.clientHeight, center);
      sources.length = 0;
      draw();
    }
    function animate(now) {
      if (last) time += Math.min(.08, (now - last) / 1000);
      last = now;
      draw();
      frame = requestAnimationFrame(animate);
    }
    function update() {
      toggle.title = (paused ? 'Play' : 'Pause') + ' background animation';
      toggle.setAttribute('aria-label', toggle.title);
      toggle.classList.toggle('paused', paused);
      cancelAnimationFrame(frame);
      last = 0;
      if (visible && gpu && !document.hidden && !paused) frame = requestAnimationFrame(animate);
    }
    function ripple(event) {
      if (!gpu || paused || event.target === toggle || event.button > 0) return;
      const down = event.type === 'pointerdown';
      if (down) {
        dragging = event.pointerId;
        art.setPointerCapture(dragging);
      } else if (event.pointerId !== dragging || !event.buttons) return;
      const rect = art.getBoundingClientRect();
      const x = event.clientX - rect.left, y = event.clientY - rect.top;
      const prev = sources.at(-1);
      if (!down && prev) {
        const distance = Math.hypot(x - prev.x, y - prev.y);
        if (distance < 6) return;
        // Follow the pointer on every frame, with a short trail behind it.
        if (prev.strength < 1 && time - prev.start < .046 && distance < 28) {
          prev.x = x;
          prev.y = y;
          return;
        }
      }
      sources.push({ x, y, start:time, strength:down ? 1.55 : .72 });
      if (sources.length > capacity) sources.shift();
    }
    art.addEventListener('pointerdown', ripple, { passive:true });
    art.addEventListener('pointermove', ripple, { passive:true });
    art.addEventListener('lostpointercapture', () => { dragging = null; });
    canvas.addEventListener('webglcontextlost', e => {
      e.preventDefault();
      gpu = null;
      art.classList.remove('ripple-ready');
      update();
    });
    canvas.addEventListener('webglcontextrestored', init);
    function init() {
      gpu = renderer(canvas);
      if (!gpu) return;
      art.append(canvas, toggle);
      art.classList.add('ripple-ready');
      resize();
      update();
    }
    new ResizeObserver(resize).observe(art);
    new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible && !canvas.isConnected) init();
      update();
    }).observe(art);
    fields.push(update);
  }

  document.querySelectorAll('.ripple-art').forEach(mount);
  document.addEventListener('visibilitychange', () => fields.forEach(update => update()));
  reduced.addEventListener('change', () => {
    paused = readPause();
    fields.forEach(update => update());
  });
})();
