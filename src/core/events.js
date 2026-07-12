// 전역 이벤트 버스. 원본의 ExplosionEvents(static event) 대응.
// 이벤트: "exploded" (pos: THREE.Vector3), "runComplete", "restart"

class EventBus {
  constructor() {
    this.listeners = new Map();
  }

  on(name, fn) {
    if (!this.listeners.has(name)) this.listeners.set(name, new Set());
    this.listeners.get(name).add(fn);
    return () => this.off(name, fn);
  }

  off(name, fn) {
    this.listeners.get(name)?.delete(fn);
  }

  emit(name, ...args) {
    for (const fn of this.listeners.get(name) ?? []) fn(...args);
  }
}

export const events = new EventBus();
