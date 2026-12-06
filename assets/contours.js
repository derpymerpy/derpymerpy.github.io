const backdrop = document.querySelector('.contour-backdrop');
const masthead = document.querySelector('.masthead');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

const vertexSource = `
  attribute vec2 position;
  uniform vec2 viewport, tileSize;
  uniform float originX, phase;
  varying vec2 uv;

  void main() {
    const float tau = 6.28318530718;
    uv = (position * viewport - vec2(originX, 0.0)) / tileSize;
    vec2 p = tau * fract(uv);
    // Two traveling waves bend the print locally. Both offsets vanish at phase zero.
    vec2 bend = vec2(
      27.0 * (sin(p.y + phase) - sin(p.y))
        + 11.0 * (sin(p.x - p.y - 2.0 * phase + 0.6) - sin(p.x - p.y + 0.6)),
      22.0 * (cos(p.x + phase + 0.3) - cos(p.x + 0.3))
        + 13.0 * (sin(p.x + p.y + 2.0 * phase + 1.4) - sin(p.x + p.y + 1.4))
    );
    // Join the stationary print below the first screen with zero displacement and slope.
    uv += bend / vec2(1440.0, 1008.0) * smoothstep(0.0, 0.25, 1.0 - position.y);
    gl_Position = vec4(2.0 * position.x - 1.0, 1.0 - 2.0 * position.y, 0.0, 1.0);
  }
`;
const fragmentSource = `
  precision highp float;
  uniform sampler2D contours;
  varying vec2 uv;
  void main() {
    gl_FragColor = texture2D(contours, fract(uv));
  }
`;

function shader(gl, type, source) {
  const result = gl.createShader(type);
  gl.shaderSource(result, source);
  gl.compileShader(result);
  return result;
}

// Interpolate the displacement across small triangles so the slow waves are
// evaluated at mesh vertices, leaving just one texture read per screen pixel.
function makeMesh(columns, rows) {
  const vertices = [];
  for (let row = 0; row < rows; row++) {
    // Snake the strip back across each row, sharing vertices between triangles.
    for (let column = 0; column <= columns; column++) {
      const x = (row % 2 ? columns - column : column) / columns;
      vertices.push(x, row / rows, x, (row + 1) / rows);
    }
  }
  return new Float32Array(vertices);
}

async function initContours() {
  const image = new Image();
  image.src = new URL('./contours.webp', import.meta.url);
  await image.decode();
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl', {
    alpha: true, antialias: false, depth: false, stencil: false,
    powerPreference: 'low-power', preserveDrawingBuffer: true
  });
  if (!gl) return;
  const program = gl.createProgram();
  gl.attachShader(program, shader(gl, gl.VERTEX_SHADER, vertexSource));
  gl.attachShader(program, shader(gl, gl.FRAGMENT_SHADER, fragmentSource));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
  gl.useProgram(program);

  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  const position = gl.getAttribLocation(program, 'position');
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
  for (const axis of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) {
    gl.texParameteri(gl.TEXTURE_2D, axis, gl.CLAMP_TO_EDGE);
  }
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  const phase = gl.getUniformLocation(program, 'phase');
  const viewport = gl.getUniformLocation(program, 'viewport');
  const tile = gl.getUniformLocation(program, 'tileSize');
  const origin = gl.getUniformLocation(program, 'originX');

  const period = 40000;
  let count = 0, frame = 0, elapsed = 0, previous;
  function draw() {
    gl.uniform1f(phase, elapsed * 2 * Math.PI / period);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, count);
  }
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    const density = Math.min(devicePixelRatio, 2);
    canvas.width = Math.round(w * density);
    canvas.height = Math.round(h * density);
    gl.viewport(0, 0, canvas.width, canvas.height);

    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
    const tileWidth = Math.max(54 * rem, Math.min(w, 100 * rem));
    gl.uniform2f(viewport, w, h);
    gl.uniform2f(tile, tileWidth, tileWidth * image.height / image.width);
    gl.uniform1f(origin, (w - tileWidth) * .85);
    const mesh = makeMesh(Math.ceil(w / 24), Math.ceil(h / 24));
    gl.bufferData(gl.ARRAY_BUFFER, mesh, gl.STATIC_DRAW);
    count = mesh.length / 2;
    draw();
  }
  function animate(now) {
    if (previous !== undefined) elapsed = (elapsed + Math.min(now - previous, 50)) % period;
    previous = now;
    draw();
    frame = requestAnimationFrame(animate);
  }
  function syncMotion() {
    if (reducedMotion.matches || document.hidden || masthead.getBoundingClientRect().bottom <= 0) {
      cancelAnimationFrame(frame);
      frame = 0;
      previous = undefined;
    } else if (!frame) {
      frame = requestAnimationFrame(animate);
    }
  }

  const observer = new ResizeObserver(resize);
  const events = new AbortController();
  const options = {signal: events.signal, passive: true};
  canvas.addEventListener('webglcontextlost', () => {
    cancelAnimationFrame(frame);
    observer.disconnect();
    events.abort();
    canvas.remove(); // Reveal the original print if the graphics context goes away.
  }, {once: true});
  backdrop.append(canvas);
  resize();
  observer.observe(canvas);
  window.addEventListener('scroll', syncMotion, options);
  window.addEventListener('resize', syncMotion, options);
  window.addEventListener('pageshow', syncMotion, options);
  document.addEventListener('visibilitychange', syncMotion, options);
  reducedMotion.addEventListener('change', syncMotion, options);
  syncMotion();
}

function start() {
  if (reducedMotion.matches) return;
  reducedMotion.removeEventListener('change', start);
  initContours().catch(() => {}); // The CSS background covers image and graphics failures.
}
reducedMotion.addEventListener('change', start);
start();
