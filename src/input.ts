// Tastiera e mouse. I tasti vengono letti per e.code (layout indipendente).

export interface KeyEv {
  code: string;
  shift: boolean;
  time: number; // performance.now()
  repeat: boolean;
}

const BLOCK = new Set(['Tab', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Backquote']);

export class Input {
  down = new Set<string>();
  queue: KeyEv[] = [];
  wheel = 0;
  mouseX = 0;
  mouseY = 0;
  /** tasto sinistro premuto sul mondo/HUD (non sul synth) */
  mouseDown = false;

  constructor() {
    window.addEventListener('keydown', (e) => {
      if (BLOCK.has(e.code) || /^Digit\d$/.test(e.code)) e.preventDefault();
      this.down.add(e.code);
      this.queue.push({ code: e.code, shift: e.shiftKey, time: performance.now(), repeat: e.repeat });
    });
    window.addEventListener('keyup', (e) => {
      this.down.delete(e.code);
    });
    window.addEventListener('blur', () => this.down.clear());
    window.addEventListener(
      'wheel',
      (e) => {
        const target = e.target as HTMLElement | null;
        if (target && target.id === 'synth') return;
        this.wheel += Math.sign(e.deltaY);
        e.preventDefault();
      },
      { passive: false },
    );
    window.addEventListener('pointerdown', (e) => {
      const id = (e.target as HTMLElement | null)?.id;
      if (e.button === 0 && (id === 'hud' || id === 'world')) this.mouseDown = true;
      this.mouseX = e.clientX;
      this.mouseY = e.clientY;
    });
    window.addEventListener('pointerup', (e) => {
      if (e.button === 0) this.mouseDown = false;
    });
    window.addEventListener('blur', () => (this.mouseDown = false));
    window.addEventListener('mousemove', (e) => {
      this.mouseX = e.clientX;
      this.mouseY = e.clientY;
    });
  }

  axis(): [number, number] {
    let x = 0;
    let z = 0;
    if (this.down.has('KeyA')) x -= 1;
    if (this.down.has('KeyD')) x += 1;
    if (this.down.has('KeyW')) z -= 1;
    if (this.down.has('KeyS')) z += 1;
    if (x && z) {
      x *= Math.SQRT1_2;
      z *= Math.SQRT1_2;
    }
    return [x, z];
  }

  takeKeys(): KeyEv[] {
    const q = this.queue;
    this.queue = [];
    return q;
  }
  takeWheel() {
    const w = this.wheel;
    this.wheel = 0;
    return w;
  }
}
