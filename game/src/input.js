// Keyboard + mouse controls. Arrows / mouse steer, W-S throttle, G gear,
// B drop cargo, C camera, P pause, R restart, Enter start, M mute.
export class Input {
  constructor(canvas) {
    this.keys = {}; this.mousePitch = 0; this.mouseRoll = 0; this.wheel = 0;
    this.pressed = new Set();
    addEventListener('keydown', e => {
      if (!e.repeat) this.pressed.add(e.code);
      this.keys[e.code] = true;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    });
    addEventListener('keyup', e => { this.keys[e.code] = false; });
    addEventListener('mousemove', e => {
      const nx = e.clientX / innerWidth * 2 - 1, ny = e.clientY / innerHeight * 2 - 1;
      this.mouseRoll = Math.abs(nx) > 0.14 ? nx * 0.85 : 0;
      this.mousePitch = Math.abs(ny) > 0.16 ? -ny * 0.7 : 0;
    });
    addEventListener('wheel', e => { this.wheel += e.deltaY < 0 ? 0.06 : -0.06; }, { passive: true });
    canvas.addEventListener('click', () => this.pressed.add('Click'));
  }
  get pitchUp() { return this.keys.ArrowUp; }
  get pitchDown() { return this.keys.ArrowDown; }
  get rollLeft() { return this.keys.ArrowLeft || this.keys.KeyA; }
  get rollRight() { return this.keys.ArrowRight || this.keys.KeyD; }
  get throttleUp() { return this.keys.KeyW || this.keys.ShiftLeft; }
  get throttleDown() { return this.keys.KeyS || this.keys.ControlLeft; }
  take(code) { const had = this.pressed.has(code); this.pressed.delete(code); return had; }
  clearFrame() { this.pressed.clear(); }
}
