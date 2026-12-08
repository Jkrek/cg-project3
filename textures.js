// textures.js — procedural textures drawn with the 2D canvas API, so the project has
// extra textures to swap and blend without any image files.

const SIZE = 512;

function makeCanvas() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  return [canvas, canvas.getContext('2d')];
}

function checker() {
  const [c, g] = makeCanvas();
  const n = 8, s = SIZE / n;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    g.fillStyle = (x + y) % 2 ? '#ff2d95' : '#19e6ff';
    g.fillRect(x * s, y * s, s, s);
  }
  return c;
}

function stripes() {
  const [c, g] = makeCanvas();
  const n = 16;
  for (let i = -n; i < n * 2; i++) {
    g.fillStyle = `hsl(${(i * 360) / n}, 90%, 55%)`;
    g.beginPath();
    const x = (i * SIZE) / n;
    g.moveTo(x, 0); g.lineTo(x + SIZE / n, 0);
    g.lineTo(x + SIZE / n - SIZE, SIZE); g.lineTo(x - SIZE, SIZE);
    g.fill();
  }
  return c;
}

function plasma() {
  const [c, g] = makeCanvas();
  const img = g.createImageData(SIZE, SIZE);
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    const u = (x / SIZE) * 2 * Math.PI, v = (y / SIZE) * 2 * Math.PI; // periodic, so it tiles
    const t = Math.sin(3 * u) + Math.sin(2 * v + 1) + Math.sin(2 * (u + v)) + Math.sin(3 * Math.hypot(Math.sin(u), Math.cos(v)));
    const h = (t / 8 + 0.5) % 1;
    const i = (y * SIZE + x) * 4;
    const [r, gr, b] = hsl(h, 0.9, 0.55);
    img.data[i] = r; img.data[i + 1] = gr; img.data[i + 2] = b; img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return c;
}

function dots() {
  const [c, g] = makeCanvas();
  const grad = g.createLinearGradient(0, 0, SIZE, SIZE);
  grad.addColorStop(0, '#2b0b5e'); grad.addColorStop(1, '#0b5e6e');
  g.fillStyle = grad; g.fillRect(0, 0, SIZE, SIZE);
  const n = 8, s = SIZE / n;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    g.fillStyle = `hsl(${(x + y) * 40}, 95%, 60%)`;
    g.beginPath(); g.arc(x * s + s / 2, y * s + s / 2, s * 0.32, 0, Math.PI * 2); g.fill();
  }
  return c;
}

function grid() {
  const [c, g] = makeCanvas();
  g.fillStyle = '#10102a'; g.fillRect(0, 0, SIZE, SIZE);
  g.strokeStyle = '#37f0ff'; g.lineWidth = 6;
  const n = 8, s = SIZE / n;
  for (let i = 0; i <= n; i++) {
    g.beginPath(); g.moveTo(i * s, 0); g.lineTo(i * s, SIZE); g.stroke();
    g.beginPath(); g.moveTo(0, i * s); g.lineTo(SIZE, i * s); g.stroke();
  }
  return c;
}

function hsl(h, s, l) {
  const k = (n) => (n + h * 12) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [Math.round(255 * f(0)), Math.round(255 * f(8)), Math.round(255 * f(4))];
}


function livery() {
  // cream fabric with a red band and a blue band, for the airplane
  const [c, g] = makeCanvas();
  g.fillStyle = '#f1e6c8'; g.fillRect(0, 0, SIZE, SIZE);
  for (let i = 0; i < 4000; i++) {           // fabric speckle
    g.fillStyle = `rgba(120,95,50,${Math.random() * 0.08})`;
    g.fillRect(Math.random() * SIZE, Math.random() * SIZE, 2, 2);
  }
  g.fillStyle = '#c4202d'; g.fillRect(SIZE * 0.30, 0, SIZE * 0.14, SIZE);
  g.fillStyle = '#1d3f8f'; g.fillRect(SIZE * 0.60, 0, SIZE * 0.07, SIZE);
  g.fillStyle = '#1d3f8f'; g.fillRect(0, SIZE * 0.52, SIZE, SIZE * 0.05);
  return c;
}

/** name -> canvas, for the texture registry in main.js */
export function makeProceduralTextures() {
  return {
    livery:  { label: 'Cream, red and blue (airplane)', source: livery() },
    checker: { label: 'Neon checkerboard', source: checker() },
    stripes: { label: 'Rainbow stripes', source: stripes() },
    plasma:  { label: 'Plasma', source: plasma() },
    dots:    { label: 'Polka dots', source: dots() },
    grid:    { label: 'Neon grid', source: grid() },
  };
}
