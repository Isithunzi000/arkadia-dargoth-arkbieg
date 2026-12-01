// Zegar wstrzykiwalny — rdzeń silnika nie zależy od Date.now().
export interface Clock {
  now(): number;
}

export class ManualClock implements Clock {
  private t: number;

  constructor(start = 0) {
    this.t = start;
  }

  now(): number {
    return this.t;
  }

  advance(ms: number): void {
    this.t += ms;
  }
}

export const systemClock: Clock = {
  now: () => Date.now(),
};
