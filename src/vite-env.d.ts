/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

interface DiaryHook {
  loadDemo: () => void;
}

declare global {
  interface Window {
    __diary?: DiaryHook;
  }
}

export {};
