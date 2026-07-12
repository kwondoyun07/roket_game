// 키보드/마우스 입력. Unity InputSystem의 isPressed / wasPressedThisFrame을 에뮬레이션한다.
// 포인터락이 걸려 있을 때만 마우스 delta/버튼이 게임에 전달된다 (원본과 동일).

class Input {
  constructor() {
    this.down = new Set();
    this.pressedThisFrame = new Set();
    this.mouseDelta = { x: 0, y: 0 };
    this.wheelDelta = 0;
    this.mouseButtons = new Set();
    this.mousePressedThisFrame = new Set();
    this.pointerLocked = false;
    this._el = null;
  }

  attach(el) {
    this._el = el;
    window.addEventListener("keydown", (e) => {
      if (e.repeat) return;
      this.down.add(e.code);
      this.pressedThisFrame.add(e.code);
      if (["Space", "Tab", "KeyW", "KeyA", "KeyS", "KeyD"].includes(e.code)) e.preventDefault();
    });
    window.addEventListener("keyup", (e) => this.down.delete(e.code));
    window.addEventListener("blur", () => {
      this.down.clear();
      this.mouseButtons.clear();
    });
    el.addEventListener("mousemove", (e) => {
      if (!this.pointerLocked) return;
      this.mouseDelta.x += e.movementX;
      this.mouseDelta.y += e.movementY;
    });
    el.addEventListener("mousedown", (e) => {
      if (!this.pointerLocked) return;
      this.mouseButtons.add(e.button);
      this.mousePressedThisFrame.add(e.button);
    });
    window.addEventListener("mouseup", (e) => this.mouseButtons.delete(e.button));
    el.addEventListener("wheel", (e) => {
      if (this.pointerLocked) this.wheelDelta += -Math.sign(e.deltaY);
      e.preventDefault();
    }, { passive: false });
    el.addEventListener("contextmenu", (e) => e.preventDefault());
    document.addEventListener("pointerlockchange", () => {
      this.pointerLocked = document.pointerLockElement === el;
      if (!this.pointerLocked) {
        this.mouseButtons.clear();
        this.down.clear();
      }
    });
  }

  requestLock() {
    if (this._el && !this.pointerLocked) this._el.requestPointerLock();
  }

  releaseLock() {
    if (this.pointerLocked) document.exitPointerLock();
  }

  pressed(code) {
    return this.down.has(code);
  }

  justPressed(code) {
    return this.pressedThisFrame.has(code);
  }

  mousePressed(btn) {
    return this.mouseButtons.has(btn);
  }

  mouseJustPressed(btn) {
    return this.mousePressedThisFrame.has(btn);
  }

  /** 프레임 끝에서 호출 — delta/justPressed 초기화 */
  endFrame() {
    this.pressedThisFrame.clear();
    this.mousePressedThisFrame.clear();
    this.mouseDelta.x = 0;
    this.mouseDelta.y = 0;
    this.wheelDelta = 0;
  }
}

export const input = new Input();
