import type { SimEvent } from './sim';
import type { Bank } from './table';

export type Sound = 'bumper' | 'sling' | 'target' | 'roll' | 'hole' | 'eject' | 'launch' | 'drain' | 'accept' | 'win' | 'rank' | 'tilt' | 'save' | 'over' | 'bank' | 'ramp' | 'extra';
export type Fx = { t: 'msg'; text: string; secs: number } | { t: 'sound'; s: Sound } | { t: 'serve'; auto: boolean } | { t: 'celebrate'; big: boolean } | { t: 'over' };

interface Mission { name: string; todo: string; need: number; award: number; counts: (e: SimEvent) => boolean }
const roll = (e: SimEvent, ...ids: string[]) => e.t === 'roll' && ids.includes(e.id);
export const MISSIONS: Mission[] = [
  { name: 'SAUCER SWEEP', todo: 'HIT SAUCERS', need: 12, award: 50000, counts: (e) => e.t === 'bumper' && e.i < 4 },
  { name: 'METEOR SHIELD', todo: 'HIT ANY TARGETS', need: 6, award: 50000, counts: (e) => e.t === 'target' },
  { name: 'PLANET HOP', todo: 'HIT DECK PLANETS', need: 6, award: 60000, counts: (e) => e.t === 'bumper' && e.i >= 4 },
  { name: 'FUEL RUN', todo: 'SHOOT FUEL ORBIT', need: 2, award: 100000, counts: (e) => roll(e, 'orbit') },
  { name: 'WORMHOLE DIVE', todo: 'ENTER WORMHOLES', need: 2, award: 100000, counts: (e) => e.t === 'hole' && e.id !== 'hyper' },
  { name: 'SKY LANES', todo: 'ROLL TOP LANES', need: 6, award: 80000, counts: (e) => roll(e, 'lane0', 'lane1', 'lane2') },
];
export const RANKS = ['STOWAWAY', 'DECKHAND', 'PILOT', 'NAVIGATOR', 'PATHFINDER', 'CAPTAIN', 'VANGUARD', 'NOVA'];
export const RING = 18;
const MULT = [1, 2, 3, 5, 10];
const HYPER = [10000, 25000, 50000, 100000];
const FUEL_SECS = 12;

export class Rules {
  fx: Fx[] = [];
  playing = false;
  score = 0; ball = 1; balls = 3; extra = 0; bonus = 0;
  mult = 0; level = 0; hyper = 0;
  lanes = [false, false, false]; deck = [false, false, false];
  banks: Record<Bank, boolean[]> = { mission: [false, false, false], relay: [false, false, false], cargo: [false, false, false], shield: [false, false, false] };
  offered = -1; active = -1; count = 0; fuel = 6; burn = 0;
  rank = 0; ring = 0;
  save = 0; saved = false; inField = false; skill = 1; skillOpen = false;
  tilt = 0; tilted = false; live = 0;

  private say(text: string, secs = 2) { this.fx.push({ t: 'msg', text, secs }); }
  private sound(s: Sound) { this.fx.push({ t: 'sound', s }); }
  private add(n: number) { if (!this.tilted) { this.score += n * MULT[this.mult]; this.bonus += Math.round(n * 0.1); } }
  get multiplier() { return MULT[this.mult]; }

  newGame() {
    Object.assign(this, new Rules(), { playing: true });
    this.startBall();
  }
  private startBall() {
    this.inField = false; this.saved = false; this.save = 0; this.tilted = false; this.tilt = 0; this.bonus = 0;
    this.skill = Math.floor(Math.random() * 3); this.skillOpen = true; this.live = 1;
    this.fx.push({ t: 'serve', auto: false });
    this.say(`BALL ${this.ball}`, 2);
  }

  /** What the display shows when no message is up. */
  get status(): string {
    if (!this.playing) return 'PRESS START';
    if (this.tilted) return 'TILT';
    if (!this.inField) return 'HOLD AND RELEASE TO LAUNCH';
    if (this.active >= 0) { const m = MISSIONS[this.active]; return `${m.todo} ${m.need - this.count}`; }
    if (this.offered >= 0) return 'SHOOT THE RAMP TO ACCEPT';
    return 'HIT A MISSION TARGET';
  }

  /** Moves lit top lanes sideways with the flippers. */
  flip(side: 0 | 1) { const l = this.lanes; this.lanes = side ? [l[2], l[0], l[1]] : [l[1], l[2], l[0]]; }

  /** Returns false when the table has tilted. */
  nudge(): boolean {
    if (!this.playing || this.tilted || !this.inField) return !this.tilted;
    this.tilt += 1;
    if (this.tilt > 3) { this.tilted = true; this.save = 0; this.say('TILT', 3); this.sound('tilt'); return false; }
    if (this.tilt > 2) this.say('CAREFUL', 1);
    return true;
  }

  tick(dt: number) {
    if (!this.playing) return;
    this.tilt = Math.max(0, this.tilt - dt * 0.5);
    if (!this.inField) return;
    this.save = Math.max(0, this.save - dt);
    if (this.active >= 0 && !this.tilted) {
      this.burn += dt;
      if (this.burn >= FUEL_SECS) {
        this.burn = 0; this.fuel--;
        if (this.fuel === 1) this.say('FUEL LOW', 1.5);
        if (this.fuel <= 0) { this.active = -1; this.fuel = 6; this.say('OUT OF FUEL - MISSION LOST', 2.5); this.sound('drain'); }
      }
    }
  }

  handle(e: SimEvent) {
    if (!this.playing) return;
    switch (e.t) {
      case 'launch': this.sound('launch'); break;
      case 'field':
        if (!this.inField) { this.inField = true; this.save = 12; }
        break;
      case 'bumper': this.add(e.i < 4 ? 500 * (this.level + 1) : 750); this.sound('bumper'); break;
      case 'sling': this.add(250); this.sound('sling'); break;
      case 'target': this.target(e.bank, e.i % 3); break;
      case 'hole': this.hole(e.id); break;
      case 'eject': this.sound('eject'); break;
      case 'roll': this.roll(e.id); break;
      case 'drain': this.drained(e.left); return;
      default: return;
    }
    if (this.active >= 0 && !this.tilted && MISSIONS[this.active].counts(e) && ++this.count >= MISSIONS[this.active].need) this.win();
  }

  private target(bank: Bank, i: number) {
    this.add(1000); this.sound('target');
    const b = this.banks[bank];
    if (bank === 'mission') {
      if (this.active >= 0) return;
      this.offered = i + (this.rank % 2) * 3;
      b.fill(false); b[i] = true;
      this.say(MISSIONS[this.offered].name, 2);
      return;
    }
    b[i] = true;
    if (!b.every(Boolean)) return;
    b.fill(false); this.sound('bank'); this.add(10000);
    if (bank === 'relay') { this.mult = Math.min(MULT.length - 1, this.mult + 1); this.say(`${this.multiplier}X SCORING`); }
    if (bank === 'cargo') { this.hyper = Math.min(HYPER.length - 1, this.hyper + 1); this.say('HYPERSPACE RAISED'); }
    if (bank === 'shield') { this.save = Math.max(this.save, 20); this.say('BALL SAVE ON'); }
  }

  private hole(id: string) {
    this.sound('hole');
    if (id !== 'hyper') { this.add(7500); this.say('WORMHOLE', 1.2); return; }
    const win = HYPER[this.hyper];
    this.add(win); this.say(`HYPERSPACE ${win * this.multiplier}`);
    if (this.hyper === HYPER.length - 1) { this.hyper = 0; this.extraBall(); } else this.hyper++;
  }

  private extraBall() { this.extra++; this.say('EXTRA BALL', 2.5); this.sound('extra'); }

  private roll(id: string) {
    const light = (set: boolean[], i: number) => { set[i] = true; if (!set.every(Boolean)) return false; set.fill(false); return true; };
    if (id.startsWith('lane')) {
      const i = +id[4];
      this.add(2000); this.sound('roll');
      if (this.skillOpen) { this.skillOpen = false; if (i === this.skill) { this.add(25000); this.say('SKILL SHOT'); this.sound('bank'); } }
      if (light(this.lanes, i)) { this.level = Math.min(3, this.level + 1); this.add(10000); this.say(`SAUCERS LEVEL ${this.level + 1}`); this.sound('bank'); }
    } else if (id.startsWith('deck')) {
      this.add(1500); this.sound('roll');
      if (light(this.deck, +id[4])) { this.add(20000); this.say('DECK BONUS 20000'); this.sound('bank'); }
    } else if (id === 'ramp') {
      this.add(5000); this.sound('ramp');
      if (this.offered >= 0 && this.active < 0) {
        this.active = this.offered; this.offered = -1; this.count = 0; this.fuel = 6; this.burn = 0;
        this.banks.mission.fill(false);
        this.say(`MISSION: ${MISSIONS[this.active].name}`, 2.5); this.sound('accept'); this.fx.push({ t: 'celebrate', big: false });
      }
    } else if (id === 'orbit') {
      this.add(5000); this.sound('ramp');
      if (this.fuel < 6) this.say('REFUELLED', 1.5);
      this.fuel = 6; this.burn = 0;
    } else { this.add(id.startsWith('out') ? 5000 : 1000); this.sound('roll'); }
  }

  private win() {
    const m = MISSIONS[this.active];
    this.active = -1; this.add(m.award); this.say('MISSION COMPLETE', 2.5); this.sound('win');
    this.ring += RING / 3;
    if (this.ring >= RING) {
      this.ring = 0; this.rank = Math.min(RANKS.length - 1, this.rank + 1);
      this.say(`PROMOTED: ${RANKS[this.rank]}`, 3); this.say('MULTIBALL', 2); this.sound('rank');
      this.fx.push({ t: 'celebrate', big: true }, { t: 'serve', auto: true }, { t: 'serve', auto: true });
      this.live += 2; this.save = Math.max(this.save, 15);
    } else this.fx.push({ t: 'celebrate', big: false });
  }

  private drained(left: number) {
    this.live = Math.max(0, this.live - 1);
    if (this.save > 0 && !this.tilted && (this.live > 0 || !this.saved)) {
      if (!this.live) this.saved = true;
      this.live++; this.say('BALL SAVED'); this.sound('save'); this.fx.push({ t: 'serve', auto: true });
      return;
    }
    if (left > 0 || this.live > 0) return;
    this.sound('drain');
    if (!this.tilted && this.bonus) { this.score += this.bonus * this.multiplier; this.say(`BONUS ${this.bonus * this.multiplier}`, 2.2); }
    this.mult = 0; this.level = 0;
    if (this.extra > 0) { this.extra--; this.say('SHOOT AGAIN'); this.startBall(); return; }
    if (this.ball >= this.balls) { this.playing = false; this.inField = false; this.say('GAME OVER', 4); this.sound('over'); this.fx.push({ t: 'over' }); return; }
    this.ball++; this.startBall();
  }
}
