// Ember Isle input: keyboard and mouse, kept in one small place so the game loop never
// touches the DOM directly. Clicks are queued with their world position and consumed once.
export class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.mouse = { x: 0, y: 0, down: false };
    this.clicks = [];
    this.pressed = new Set();
    canvas.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
      const key = e.key.toLowerCase();
      if (!this.keys.has(key)) this.pressed.add(key);
      this.keys.add(key);
    });
    canvas.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    canvas.addEventListener('blur', () => this.keys.clear());
    canvas.addEventListener('mousemove', (e) => {
      const r = canvas.getBoundingClientRect();
      this.mouse.x = ((e.clientX - r.left) / r.width) * canvas.width;
      this.mouse.y = ((e.clientY - r.top) / r.height) * canvas.height;
    });
    canvas.addEventListener('mousedown', (e) => {
      const r = canvas.getBoundingClientRect();
      const x = ((e.clientX - r.left) / r.width) * canvas.width;
      const y = ((e.clientY - r.top) / r.height) * canvas.height;
      this.mouse.down = true;
      this.clicks.push({ x, y });
    });
    canvas.addEventListener('mouseup', () => { this.mouse.down = false; });
    canvas.tabIndex = 0;
  }

  /** Movement vector from WASD / arrows, -1..1 on each axis. */
  moveVector() {
    let mx = 0;
    let my = 0;
    if (this.keys.has('a') || this.keys.has('arrowleft')) mx -= 1;
    if (this.keys.has('d') || this.keys.has('arrowright')) mx += 1;
    if (this.keys.has('w') || this.keys.has('arrowup')) my -= 1;
    if (this.keys.has('s') || this.keys.has('arrowdown')) my += 1;
    return { mx, my };
  }

  /** Keys pressed since the last frame, consumed once. */
  takePressed() {
    const out = [...this.pressed];
    this.pressed.clear();
    return out;
  }

  takeClicks() {
    const out = this.clicks;
    this.clicks = [];
    return out;
  }
}
