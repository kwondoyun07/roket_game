// Unity PlayerPrefs 대응 — 원본과 같은 "settings.*" 키 체계를 localStorage에 저장.

const PREFIX = "flyingthing.";

export const prefs = {
  getFloat(key, def) {
    const v = localStorage.getItem(PREFIX + key);
    return v === null ? def : parseFloat(v);
  },
  setFloat(key, val) {
    localStorage.setItem(PREFIX + key, String(val));
  },
  getBool(key, def) {
    const v = localStorage.getItem(PREFIX + key);
    return v === null ? def : v === "1";
  },
  setBool(key, val) {
    localStorage.setItem(PREFIX + key, val ? "1" : "0");
  },
  has(key) {
    return localStorage.getItem(PREFIX + key) !== null;
  },
};
