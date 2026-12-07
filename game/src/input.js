// input.js — keyboard, mouse and touch, unified into one move vector and
// a set of edge-triggered actions. The game never reads raw events itself.
export class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.pressed = new Set(); // edge-triggered, consumed once per frame
    this.moveX = 0;
    this.moveY = 0;
    this.pointer = { x: 0, y: 0, down: false, clicked: false };
    this.touchDrag = null; // {x, y} while a touch drag steers the player
    canvas.addEventListener('mousedown', (e) => {
      const r = canvas.getBoundingClientRect();
      this.pointer.x = (e.clientX - r.left) * (canvas.width / r.width);
      this.pointer.y = (e.clientY - r.top) * (canvas.height / r.height);
      this.pointer.down = true;
      this.pointer.clicked = true;
    });
    window.addEventListener('mouseup', () => {
      this.pointer.down = false;
    });
    canvas.addEventListener('mousemove', (e) => {
      const r = canvas.getBoundingClientRect();
      this.pointer.x = (e.clientX - r.left) * (canvas.width / r.width);
      this.pointer.y = (e.clientY - r.top) * (canvas.height / r.height);
    });
    canvas.addEventListener('touchstart', (e) => {
      e.preventDefault();
      const t = e.touches[0];
      const r = canvas.getBoundingClientRect();
      this.touchDrag = {
        x: (t.clientX - r.left) * (canvas.width / r.width),
        y: (t.clientY - r.top) * (canvas.height / r.height),
      };
    }, { passive: false });
    canvas.addEventListener('touchmove', (e) => {
      e.preventDefault();
      const t = e.touches[0];
      const r = canvas.getBoundingClientRect();
      this.touchDrag = {
        x: (t.clientX - r.left) * (canvas.width / r.width),
        y: (t.clientY - r.top) * (canvas.height / r.height),
      };
    }, { passive: false });
    canvas.addEventListener('touchend', (e) => {
      e.preventDefault();
      // A quick tap (no drag) is a pass towards the tap point.
      if (this.touchDrag && e.changedTouches.length) {
        this.pointer.x = this.touchDrag.x;
        this.pointer.y = this.touchDrag.y;
        this.pointer.clicked = true;
      }
      this.touchDrag = null;
    }, { passive: false });
    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
      const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      if (!this.keys.has(k)) this.pressed.add(k);
      this.keys.add(k);
    });
    window.addEventListener('keyup', (e) => {
      const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      this.keys.delete(k);
    });
    window.addEventListener('blur', () => this.keys.clear());
  }

  // Recompute the move vector from keys and touch drag; call once a frame.
  poll() {
    let x = 0;
    let y = 0;
    if (this.keys.has('a') || this.keys.has('ArrowLeft')) x -= 1;
    if (this.keys.has('d') || this.keys.has('ArrowRight')) x += 1;
    if (this.keys.has('w') || this.keys.has('ArrowUp')) y -= 1;
    if (this.keys.has('s') || this.keys.has('ArrowDown')) y += 1;
    this.moveX = x;
    this.moveY = y;
    const len = Math.hypot(x, y);
    if (len > 0) {
      this.moveX = x / len;
      this.moveY = y / len;
    }
    return this;
  }

  get sprint() {
    return this.keys.has('Shift') || this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
  }

  get shootHeld() {
    return this.keys.has(' ');
  }

  // True only on the frame the key went down.
  wasPressed(...names) {
    return names.some((n) => this.pressed.has(n));
  }

  consumeClick() {
    const c = this.pointer.clicked;
    this.pointer.clicked = false;
    return c;
  }

  endFrame() {
    this.pressed.clear();
    this.pointer.clicked = false;
  }
}
