export class RequestGeneration {
  private value = 0;
  begin() { this.value += 1; return this.value; }
  invalidate() { this.value += 1; }
  isCurrent(generation: number) { return generation === this.value; }
}
