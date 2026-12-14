// Starting version. Owner: Member 1.
export class RepCounter {
  private count = 0;
  private startT: number | null = null;
  constructor(private downBelow: number, private upAbove: number) {}

  update(value: number, t: number): { count: number; completed: { startT: number; endT: number } | null } {
    let completed: { startT: number; endT: number } | null = null;
    if (this.startT === null && value < this.downBelow) this.startT = t;
    else if (this.startT !== null && value > this.upAbove) {
      completed = { startT: this.startT, endT: t };
      this.startT = null;
      this.count++;
    }
    return { count: this.count, completed };
  }
}
