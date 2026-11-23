// Personaggi giocabili (solo estetici): DJ MIKO, KIKA, NINA. Pixel art 14x22 + contorno.
import { Ctx, flipH, makeCanvas, outlined, px, rect } from './pixel';

export const OUTLINE = '#0b0810';

export type CharId = 'miko' | 'kika' | 'nina';
export type Dir = 'down' | 'up' | 'right' | 'left' | 'dr' | 'dl' | 'ur' | 'ul';
export const CHAR_IDS: CharId[] = ['miko', 'kika', 'nina'];

interface Look {
  name: string;
  tag: string;
  style: 'emo' | 'buns' | 'bangs';
  hair: string;
  hairD: string;
  sheen: string;
  skin: string;
  skinS: string;
  eye: string;
  liner: string;
  blush: string;
  mouth: string;
  top: string;
  topL: string;
  topD: string;
  detail: string; // lacci, stampe
  accent: string; // cuffie, cuore, pon pon
  accentD: string;
  accentL: string;
  bottom: string;
  bottomL: string;
  shoe: string;
  sole: string;
  skirt: boolean;
}

export const LOOKS: Record<CharId, Look> = {
  miko: {
    name: 'DJ MIKO',
    tag: 'EMO · CUFFIE AL COLLO',
    style: 'emo',
    hair: '#1d1826', hairD: '#120f18', sheen: '#4b3f63',
    skin: '#f3d7ca', skinS: '#cfa296', eye: '#160818', liner: '#5a1d5e', blush: '#e8a0a8', mouth: '#86414f',
    top: '#26222e', topL: '#3b3647', topD: '#18151e', detail: '#9b96a8',
    accent: '#ff2e88', accentD: '#a3165a', accentL: '#ff8ac0',
    bottom: '#16131d', bottomL: '#2c2837', shoe: '#101015', sole: '#ececf4', skirt: false,
  },
  kika: {
    name: 'KIKA',
    tag: 'PON PON FUCSIA',
    style: 'buns',
    hair: '#ff2e9a', hairD: '#b0166a', sheen: '#ff9fd6',
    skin: '#f6dccf', skinS: '#d9aa9c', eye: '#2a0f3a', liner: '#2a0f3a', blush: '#ff8fb0', mouth: '#a8405a',
    top: '#f2f0f7', topL: '#ffffff', topD: '#c9c4d6', detail: '#ff2e9a',
    accent: '#ff2e9a', accentD: '#b0166a', accentL: '#ffc2e4',
    bottom: '#2a2233', bottomL: '#ff2e9a', shoe: '#ff5fae', sole: '#ffffff', skirt: true,
  },
  nina: {
    name: 'NINA',
    tag: 'FRANGETTA ROSSA · FELPA',
    style: 'bangs',
    hair: '#e5432a', hairD: '#a12414', sheen: '#ff8a5c',
    skin: '#f4d6c6', skinS: '#d2a593', eye: '#2a1410', liner: '#2a1410', blush: '#f29a8a', mouth: '#a3483c',
    top: '#8f7cff', topL: '#b3a6ff', topD: '#6352c9', detail: '#ffffff',
    accent: '#ffe23d', accentD: '#b8a020', accentL: '#fff3a8',
    bottom: '#334477', bottomL: '#4a5f9a', shoe: '#f2f2f6', sole: '#202028', skirt: false,
  },
};

function frame(look: Look, dir: 'down' | 'up' | 'right' | 'dr' | 'ur', f: number): HTMLCanvasElement {
  const L = look;
  const [cv, ctx] = makeCanvas(14, 22);
  const R = (x: number, y: number, w: number, h: number, c: string) => rect(ctx, x, y, w, h, c);
  const P = (x: number, y: number, c: string) => px(ctx, x, y, c);
  const clear = (x: number, y: number) => ctx.clearRect(x, y, 1, 1);
  const step = f === 1 ? -1 : f === 3 ? 1 : 0;

  // ---------------------------------------------------------------- corpo
  const bodyFront = (back: boolean) => {
    if (L.skirt) {
      // maglietta a maniche corte, braccia scoperte, gonna a pieghe
      R(3, 11, 8, 5, L.top);
      R(10, 11, 1, 5, L.topD);
      R(3, 11, 1, 5, L.topL);
      if (!back) {
        P(6, 12, L.detail);
        P(8, 12, L.detail);
        R(6, 13, 3, 1, L.detail);
        P(7, 14, L.detail);
      }
      const lh = step === (back ? 1 : -1) ? 15 : 16;
      const rh = step === (back ? -1 : 1) ? 15 : 16;
      R(2, 12, 1, 2, L.top);
      R(11, 12, 1, 2, L.topD);
      R(2, 14, 1, lh - 14 + 1, L.skin);
      R(11, 14, 1, rh - 14 + 1, L.skinS);
      R(2, 16, 10, 2, L.bottom);
      for (let x = 2; x < 12; x += 2) P(x, 16, L.bottomL);
      P(2, 17, L.bottom);
      clear(2, 17);
      clear(11, 17);
      const leg = (x: number, lifted: boolean) => {
        R(x, 18, 2, lifted ? 1 : 2, L.skin);
        R(x - (x < 6 ? 1 : 0), lifted ? 19 : 20, 3, 1, L.shoe);
        R(x - (x < 6 ? 1 : 0), lifted ? 20 : 21, 3, 1, L.sole);
      };
      leg(4, step === (back ? 1 : -1));
      leg(8, step === (back ? -1 : 1));
      return;
    }
    // felpa con cappuccio
    R(3, 11, 8, 6, L.top);
    R(3, 11, 1, 6, back ? L.topD : L.topL);
    R(10, 11, 1, 6, back ? L.topL : L.topD);
    if (back) {
      R(4, 11, 6, 3, L.topD);
      R(5, 12, 4, 1, L.top);
    } else {
      R(5, 15, 4, 1, L.topD);
      P(5, 12, L.detail);
      P(5, 13, L.detail);
      P(8, 12, L.detail);
      P(8, 13, L.detail);
      if (L.style === 'emo') {
        P(6, 13, L.accent);
        P(7, 14, L.accent);
        P(6, 14, L.accentD);
      } else {
        // stampa a fulmine
        P(7, 13, L.accent);
        P(6, 14, L.accent);
        P(7, 14, L.accentL);
      }
    }
    const lh = step === (back ? 1 : -1) ? 16 : 17;
    const rh = step === (back ? -1 : 1) ? 16 : 17;
    R(2, 12, 1, lh - 12, back ? L.topD : L.topL);
    R(11, 12, 1, rh - 12, back ? L.topL : L.topD);
    P(2, lh, back ? L.skinS : L.skin);
    P(11, rh, back ? L.skin : L.skinS);
    R(3, 17, 8, 1, L.style === 'emo' ? '#0f0d12' : L.topD);
    if (L.style === 'emo') {
      for (const x of back ? [5, 8] : [4, 6, 8, 10]) P(x, 17, '#c4c8d6');
    }
    const leg = (x: number, lifted: boolean, light: boolean) => {
      const col = light ? L.bottomL : L.bottom;
      const sx = back ? x : x - (x < 6 ? 1 : 0);
      const sw = back ? 3 : 4;
      if (lifted) {
        R(x, 18, 3, 1, col);
        R(sx, 19, sw, 1, L.shoe);
        R(sx, 20, sw, 1, L.sole);
      } else {
        R(x, 18, 3, 2, col);
        R(sx, 20, sw, 1, L.shoe);
        R(sx, 21, sw, 1, L.sole);
      }
    };
    leg(4, step === (back ? 1 : -1), !back);
    leg(7, step === (back ? -1 : 1), false);
  };

  const bodySide = () => {
    if (L.skirt) {
      R(4, 11, 6, 5, L.top);
      R(4, 11, 1, 5, L.topD);
      P(8, 13, L.detail);
      if (f === 1) {
        R(7, 12, 2, 1, L.top);
        R(8, 13, 1, 2, L.skin);
      } else if (f === 3) {
        R(5, 12, 2, 1, L.top);
        R(4, 13, 1, 2, L.skin);
      } else {
        R(6, 12, 2, 1, L.top);
        R(6, 13, 1, 3, L.skin);
      }
      R(3, 16, 8, 2, L.bottom);
      for (let x = 3; x < 11; x += 2) P(x, 16, L.bottomL);
      if (f === 1 || f === 3) {
        R(4, 18, 2, 2, L.skinS);
        R(3, 20, 3, 1, L.shoe);
        R(3, 21, 3, 1, L.sole);
        R(7, 18, 2, 2, L.skin);
        R(7, 20, 4, 1, L.shoe);
        R(7, 21, 4, 1, L.sole);
      } else {
        R(6, 18, 2, 2, L.skin);
        R(5, 20, 5, 1, L.shoe);
        R(5, 21, 5, 1, L.sole);
      }
      return;
    }
    R(4, 11, 6, 6, L.top);
    R(4, 11, 1, 6, L.topD);
    R(3, 11, 2, 3, L.topD);
    if (f === 1) {
      R(7, 12, 2, 4, L.topL);
      P(9, 15, L.skin);
    } else if (f === 3) {
      R(5, 12, 2, 4, L.topL);
      P(4, 15, L.skin);
    } else {
      R(6, 12, 2, 5, L.topL);
      P(6, 17, L.skin);
    }
    R(4, 17, 6, 1, L.style === 'emo' ? '#0f0d12' : L.topD);
    if (L.style === 'emo') {
      P(6, 17, '#c4c8d6');
      P(8, 17, '#c4c8d6');
    }
    if (f === 1 || f === 3) {
      const front = f === 1 ? L.bottomL : L.bottom;
      const back = f === 1 ? L.bottom : L.bottomL;
      R(4, 18, 2, 2, back);
      R(3, 20, 3, 1, L.shoe);
      R(3, 21, 3, 1, L.sole);
      R(7, 18, 2, 2, front);
      R(7, 20, 4, 1, L.shoe);
      R(7, 21, 4, 1, L.sole);
      P(10, 20, L.sole);
    } else {
      R(5, 18, 3, 2, L.bottom);
      R(5, 20, 5, 1, L.shoe);
      R(5, 21, 5, 1, L.sole);
      P(9, 20, L.sole);
    }
  };

  // ---------------------------------------------------------------- testa
  if (dir === 'dr') {
    // tre quarti di fronte, verso destra: il viso scivola a destra, si vede piu nuca a sinistra
    R(4, 3, 7, 7, L.skin);
    clear(4, 9);
    clear(10, 9);
    P(11, 6, L.skin);
    R(4, 4, 1, 5, L.skinS);
    R(5, 9, 5, 1, L.skinS);
    if (L.style === 'emo') {
      R(2, 0, 10, 4, L.hair);
      clear(2, 0);
      clear(11, 0);
      R(2, 3, 2, 6, L.hair);
      R(4, 3, 6, 1, L.hair);
      R(4, 4, 4, 1, L.hair);
      R(4, 5, 3, 1, L.hair);
      R(4, 6, 2, 1, L.hair);
      P(4, 7, L.hair);
      P(11, 3, L.hair);
      P(11, 4, L.hairD);
      P(8, 4, L.hairD);
      R(4, 1, 3, 1, L.sheen);
      P(3, 2, L.sheen);
      R(9, 5, 1, 2, L.eye);
      P(10, 5, L.liner);
      P(9, 7, L.liner);
      P(9, 8, L.mouth);
    } else if (L.style === 'buns') {
      R(3, 1, 8, 3, L.hair);
      clear(3, 1);
      clear(10, 1);
      R(0, 0, 3, 3, L.hair);
      clear(0, 0);
      P(1, 0, L.sheen);
      R(10, 0, 3, 2, L.hair);
      P(11, 0, L.sheen);
      R(2, 3, 2, 5, L.hair);
      R(4, 3, 7, 1, L.hair);
      P(5, 4, L.hair);
      P(8, 4, L.hair);
      P(11, 4, L.hair);
      P(11, 3, L.hair);
      R(5, 1, 3, 1, L.sheen);
      R(6, 5, 1, 2, L.eye);
      R(9, 5, 1, 2, L.eye);
      P(6, 5, '#ffffff');
      P(9, 5, '#ffffff');
      P(5, 7, L.blush);
      P(10, 7, L.blush);
      P(8, 8, L.mouth);
    } else {
      R(2, 0, 10, 4, L.hair);
      clear(2, 0);
      clear(11, 0);
      R(2, 3, 2, 9, L.hair);
      R(1, 6, 1, 5, L.hairD);
      R(4, 3, 7, 2, L.hair);
      R(4, 4, 7, 1, L.hairD);
      P(7, 4, L.hair);
      R(11, 3, 1, 6, L.hair);
      R(12, 6, 1, 3, L.hairD);
      R(4, 1, 4, 1, L.sheen);
      R(6, 5, 1, 2, L.eye);
      R(9, 5, 1, 2, L.eye);
      P(5, 7, L.blush);
      P(10, 7, L.blush);
      P(8, 8, L.mouth);
    }
    R(6, 10, 4, 1, L.skinS);
    bodyFront(false);
    if (L.style === 'emo') {
      R(4, 10, 2, 2, L.accent);
      R(10, 10, 2, 2, L.accent);
      P(10, 10, L.accentL);
      R(6, 11, 4, 1, L.accentD);
    } else if (L.style === 'bangs') {
      R(2, 10, 3, 2, L.hair);
      R(10, 10, 2, 1, L.topD);
    }
  } else if (dir === 'ur') {
    // tre quarti di spalle, verso destra: soprattutto capelli, uno spicchio di guancia a destra
    if (L.style === 'emo') {
      R(2, 0, 10, 10, L.hair);
      clear(2, 0);
      clear(11, 0);
      clear(2, 9);
      R(11, 5, 1, 3, L.skinS);
      P(11, 4, L.hair);
      R(3, 1, 4, 1, L.sheen);
      P(2, 3, L.sheen);
      P(5, 6, L.hairD);
      P(8, 7, L.hairD);
      R(6, 10, 4, 1, L.skinS);
    } else if (L.style === 'buns') {
      R(2, 1, 10, 7, L.hair);
      clear(2, 1);
      clear(11, 1);
      R(0, 0, 3, 3, L.hair);
      clear(0, 0);
      P(1, 0, L.sheen);
      R(10, 0, 3, 3, L.hair);
      clear(12, 0);
      P(11, 0, L.sheen);
      R(11, 4, 1, 3, L.skinS);
      R(3, 2, 4, 1, L.sheen);
      P(6, 5, L.hairD);
      R(5, 8, 6, 2, L.skinS);
      R(6, 10, 4, 1, L.skinS);
    } else {
      R(2, 0, 10, 12, L.hair);
      clear(2, 0);
      clear(11, 0);
      R(1, 6, 1, 5, L.hairD);
      R(11, 4, 1, 3, L.skinS);
      P(11, 3, L.hair);
      R(3, 1, 4, 1, L.sheen);
      P(5, 6, L.hairD);
      P(8, 9, L.hairD);
      P(4, 11, L.hairD);
    }
    bodyFront(true);
    if (L.style === 'emo') {
      R(4, 10, 7, 1, L.accentD);
      P(10, 10, L.accent);
    } else if (L.style === 'bangs') {
      R(3, 11, 8, 1, L.hair);
      R(4, 12, 6, 1, L.hairD);
    }
  } else if (dir === 'down') {
    // viso
    R(3, 3, 8, 7, L.skin);
    clear(3, 9);
    clear(10, 9);
    R(10, 4, 1, 5, L.skinS);
    R(4, 9, 6, 1, L.skinS);
    if (L.style === 'emo') {
      R(2, 0, 10, 4, L.hair);
      clear(2, 0);
      clear(11, 0);
      R(2, 4, 1, 5, L.hair);
      R(11, 4, 1, 4, L.hair);
      R(3, 3, 7, 1, L.hair);
      R(3, 4, 5, 1, L.hair);
      R(3, 5, 4, 1, L.hair);
      R(3, 6, 3, 1, L.hair);
      R(3, 7, 2, 1, L.hair);
      P(3, 8, L.hair);
      P(9, 3, L.hairD);
      P(7, 4, L.hairD);
      P(6, 5, L.hairD);
      R(4, 1, 3, 1, L.sheen);
      R(3, 2, 2, 1, L.sheen);
      P(8, 1, L.sheen);
      R(8, 5, 1, 2, L.eye);
      P(9, 5, L.liner);
      P(8, 7, L.liner);
      P(7, 8, L.mouth);
    } else if (L.style === 'buns') {
      R(3, 1, 8, 3, L.hair);
      clear(3, 1);
      clear(10, 1);
      // pon pon
      R(1, 0, 2, 1, L.hair);
      R(0, 1, 3, 2, L.hair);
      P(1, 0, L.sheen);
      P(0, 2, L.hairD);
      R(11, 0, 2, 1, L.hair);
      R(11, 1, 3, 2, L.hair);
      P(12, 0, L.sheen);
      P(13, 2, L.hairD);
      // caschetto
      R(2, 3, 1, 5, L.hair);
      R(11, 3, 1, 5, L.hair);
      R(3, 3, 8, 1, L.hair);
      P(3, 4, L.hair);
      P(6, 4, L.hair);
      P(7, 4, L.hair);
      P(10, 4, L.hair);
      R(4, 1, 3, 1, L.sheen);
      P(2, 7, L.hairD);
      P(11, 7, L.hairD);
      // occhioni con riflesso
      R(5, 5, 1, 2, L.eye);
      R(8, 5, 1, 2, L.eye);
      P(5, 5, '#ffffff');
      P(8, 5, '#ffffff');
      P(4, 7, L.blush);
      P(9, 7, L.blush);
      P(6, 8, L.mouth);
      P(7, 8, L.mouth);
    } else {
      R(2, 0, 10, 4, L.hair);
      clear(2, 0);
      clear(11, 0);
      // frangetta dritta
      R(3, 3, 8, 2, L.hair);
      R(3, 4, 8, 1, L.hairD);
      P(5, 4, L.hair);
      P(8, 4, L.hair);
      // capelli lunghi fino alle spalle
      R(2, 3, 1, 9, L.hair);
      R(11, 3, 1, 9, L.hair);
      R(1, 6, 1, 5, L.hairD);
      R(12, 6, 1, 5, L.hairD);
      R(4, 1, 4, 1, L.sheen);
      P(9, 2, L.sheen);
      R(5, 5, 1, 2, L.eye);
      R(8, 5, 1, 2, L.eye);
      P(4, 7, L.blush);
      P(9, 7, L.blush);
      P(7, 8, L.mouth);
    }
    R(5, 10, 4, 1, L.skinS);
    bodyFront(false);
    if (L.style === 'emo') {
      // cuffie al collo
      R(3, 10, 2, 2, L.accent);
      R(9, 10, 2, 2, L.accent);
      P(3, 10, L.accentL);
      P(9, 10, L.accentL);
      R(5, 11, 4, 1, L.accentD);
    } else if (L.style === 'bangs') {
      // collo del cappuccio sopra le spalle
      R(3, 10, 2, 1, L.topD);
      R(9, 10, 2, 1, L.topD);
    }
  } else if (dir === 'up') {
    if (L.style === 'emo') {
      R(2, 0, 10, 10, L.hair);
      clear(2, 0);
      clear(11, 0);
      clear(2, 9);
      clear(11, 9);
      R(4, 1, 4, 1, L.sheen);
      R(3, 2, 2, 1, L.sheen);
      P(9, 2, L.sheen);
      P(5, 6, L.hairD);
      P(8, 5, L.hairD);
      P(6, 8, L.hairD);
      P(9, 8, L.hairD);
      R(5, 10, 4, 1, L.skinS);
    } else if (L.style === 'buns') {
      R(2, 1, 10, 7, L.hair);
      clear(2, 1);
      clear(11, 1);
      R(1, 0, 2, 1, L.hair);
      R(0, 1, 3, 2, L.hair);
      P(1, 0, L.sheen);
      R(11, 0, 2, 1, L.hair);
      R(11, 1, 3, 2, L.hair);
      P(12, 0, L.sheen);
      R(4, 2, 4, 1, L.sheen);
      P(5, 5, L.hairD);
      P(8, 6, L.hairD);
      R(4, 8, 6, 2, L.skinS);
      R(5, 10, 4, 1, L.skinS);
    } else {
      R(2, 0, 10, 12, L.hair);
      clear(2, 0);
      clear(11, 0);
      R(1, 6, 1, 5, L.hairD);
      R(12, 6, 1, 5, L.hairD);
      R(4, 1, 4, 1, L.sheen);
      P(5, 6, L.hairD);
      P(8, 5, L.hairD);
      P(6, 9, L.hairD);
      P(9, 10, L.hairD);
      P(4, 11, L.hairD);
    }
    bodyFront(true);
    if (L.style === 'emo') {
      R(3, 10, 8, 1, L.accentD);
      P(3, 10, L.accent);
      P(10, 10, L.accent);
    } else if (L.style === 'bangs') {
      // la coda dei capelli copre il cappuccio
      R(3, 11, 8, 1, L.hair);
      R(4, 12, 6, 1, L.hairD);
    }
  } else {
    // profilo verso destra
    if (L.style === 'emo') {
      R(3, 0, 8, 4, L.hair);
      clear(3, 0);
      clear(10, 0);
      R(2, 2, 1, 6, L.hair);
      R(3, 4, 3, 5, L.hair);
      R(6, 3, 5, 7, L.skin);
      clear(10, 9);
      P(11, 6, L.skin);
      R(6, 9, 4, 1, L.skinS);
      P(6, 6, L.skinS);
      R(6, 3, 5, 1, L.hair);
      R(7, 4, 4, 1, L.hair);
      R(8, 5, 3, 2, L.hair);
      P(11, 4, L.hair);
      P(11, 5, L.hairD);
      P(9, 7, L.liner);
      P(10, 8, L.mouth);
      R(4, 1, 3, 1, L.sheen);
      P(3, 2, L.sheen);
    } else if (L.style === 'buns') {
      R(4, 1, 7, 3, L.hair);
      clear(4, 1);
      clear(10, 1);
      // pon pon dietro
      R(2, 0, 3, 1, L.hair);
      R(1, 1, 4, 2, L.hair);
      P(2, 0, L.sheen);
      P(1, 2, L.hairD);
      R(3, 3, 3, 5, L.hair);
      R(6, 3, 5, 7, L.skin);
      clear(10, 9);
      P(11, 6, L.skin);
      R(6, 9, 4, 1, L.skinS);
      P(6, 6, L.skinS);
      R(6, 3, 5, 1, L.hair);
      P(10, 4, L.hair);
      P(8, 4, L.hair);
      R(9, 5, 1, 2, L.eye);
      P(9, 5, '#ffffff');
      P(8, 7, L.blush);
      P(10, 8, L.mouth);
      R(5, 1, 3, 1, L.sheen);
    } else {
      R(3, 0, 8, 4, L.hair);
      clear(3, 0);
      clear(10, 0);
      R(2, 3, 4, 9, L.hair);
      R(2, 8, 3, 4, L.hairD);
      R(6, 4, 5, 6, L.skin);
      clear(10, 9);
      P(11, 6, L.skin);
      R(6, 9, 4, 1, L.skinS);
      P(6, 6, L.skinS);
      R(6, 3, 6, 2, L.hair);
      R(7, 4, 5, 1, L.hairD);
      R(9, 5, 1, 2, L.eye);
      P(8, 7, L.blush);
      P(10, 8, L.mouth);
      R(4, 1, 4, 1, L.sheen);
    }
    R(6, 10, 3, 1, L.skinS);
    bodySide();
    if (L.style === 'emo') {
      R(5, 10, 2, 2, L.accent);
      P(5, 10, L.accentL);
    } else if (L.style === 'bangs') {
      R(3, 11, 3, 2, L.hair);
    }
  }
  return outlined(cv, OUTLINE);
}

export function charFrames(id: CharId): Record<Dir, HTMLCanvasElement[]> {
  const look = LOOKS[id];
  const down = [0, 1, 2, 3].map((f) => frame(look, 'down', f));
  const up = [0, 1, 2, 3].map((f) => frame(look, 'up', f));
  const right = [0, 1, 2, 3].map((f) => frame(look, 'right', f));
  const dr = [0, 1, 2, 3].map((f) => frame(look, 'dr', f));
  const ur = [0, 1, 2, 3].map((f) => frame(look, 'ur', f));
  return { down, up, right, left: right.map(flipH), dr, dl: dr.map(flipH), ur, ul: ur.map(flipH) };
}

// ---------------------------------------------------------------- keytar a tracolla
/** keytar vista di fronte, di lato e (quasi nascosta) da dietro */
export function keytarFrames(): Record<Dir, HTMLCanvasElement> {
  const front = (() => {
    const [cv, ctx] = makeCanvas(13, 6);
    drawKeytarBody(ctx, 0, 0, 13);
    return outlined(cv, OUTLINE);
  })();
  const side = (() => {
    const [cv, ctx] = makeCanvas(12, 5);
    // vista di taglio: il manico punta avanti
    rect(ctx, 0, 1, 8, 3, '#f2f2f6');
    rect(ctx, 0, 1, 8, 1, '#ffffff');
    rect(ctx, 1, 3, 6, 1, '#16151b');
    rect(ctx, 8, 2, 4, 1, '#ff2e88');
    rect(ctx, 11, 1, 1, 3, '#ff2e88');
    px(ctx, 2, 2, '#3df0ff');
    return outlined(cv, OUTLINE);
  })();
  const back = (() => {
    const [cv, ctx] = makeCanvas(13, 3);
    rect(ctx, 0, 0, 13, 2, '#d9d9e2');
    rect(ctx, 11, 0, 2, 3, '#ff2e88');
    return outlined(cv, OUTLINE);
  })();
  const sideL = flipH(side);
  return { down: front, up: back, right: side, left: sideL, dr: side, dl: sideL, ur: back, ul: back };
}

function drawKeytarBody(ctx: Ctx, x: number, y: number, w: number) {
  // corpo bianco, tastiera, manico fucsia
  rect(ctx, x, y + 1, w - 3, 4, '#f2f2f6');
  rect(ctx, x, y + 1, w - 3, 1, '#ffffff');
  for (let i = 0; i < w - 5; i++) px(ctx, x + 1 + i, y + 3, i % 3 === 1 ? '#16151b' : '#ffffff');
  rect(ctx, x + 1, y + 4, w - 5, 1, '#16151b');
  rect(ctx, x + w - 3, y + 2, 3, 1, '#ff2e88');
  rect(ctx, x + w - 1, y, 1, 4, '#ff2e88');
  px(ctx, x + 1, y + 2, '#3df0ff');
  px(ctx, x + 3, y + 2, '#ff2e88');
}
