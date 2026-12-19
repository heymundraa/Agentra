import "@fontsource-variable/bricolage-grotesque/index.css";
import "@fontsource/jetbrains-mono/400.css";
import "./style.css";

import { startBall } from "../src/ball-app";
import { browserBridge } from "../src/bridge";
import type { Rect } from "../src/physics/vec";
import type { Settings } from "../src/settings";
import { SKINS, skinById } from "../src/skins";

const desk = document.getElementById("desk")!;
const canvas = document.getElementById("ball") as HTMLCanvasElement;
const dock = document.getElementById("dock")!;
const narrow = matchMedia("(max-width: 860px)").matches;

/** Every [data-platform] element is something the ball can land on, front-most first. */
function platforms(): Rect[] {
  const origin = canvas.getBoundingClientRect();
  return [...document.querySelectorAll<HTMLElement>("[data-platform]")]
    .sort((a, b) => Number(b.dataset.z ?? 0) - Number(a.dataset.z ?? 0))
    .map((el) => {
      const r = el.getBoundingClientRect();
      return { x: r.left - origin.left, y: r.top - origin.top, w: r.width, h: r.height };
    });
}

const bridge = browserBridge({
  storageKey: "agentra.web2",
  // Measure the desk, not the canvas: startBall writes the canvas's size inline.
  getSize: () => ({ width: desk.clientWidth, height: desk.clientHeight - canvas.offsetTop }),
  demoWindows: platforms,
  drawWindows: false, // the page draws its own windows
  initialSettings: narrow
    ? { size: "M", anchorX: 0.8, ropeLength: 80, volume: 0.35, ropeColor: "#1b1530" }
    : { size: "L", anchorX: 0.5, ropeLength: 230, volume: 0.35, ropeColor: "#1b1530" },
});

const ball = await startBall(canvas, bridge, { eventTarget: desk });

// On touch screens, a drag that starts on the ball moves the ball, not the page.
desk.addEventListener(
  "touchstart",
  (e) => {
    const t = e.touches[0];
    const o = canvas.getBoundingClientRect();
    const b = ball.world.ball.pos;
    if (Math.hypot(t.clientX - o.left - b.x, t.clientY - o.top - b.y) <= ball.radius() * 1.5 + 6) e.preventDefault();
  },
  { passive: false },
);

// Re-measure the landing spots when fonts load or the layout changes.
void document.fonts.ready.then(() => bridge.refresh?.());
new ResizeObserver(() => bridge.refresh?.()).observe(desk);

// ---- Skin pickers: the Dock in the hero and the gallery below -------------
let settings: Settings = await bridge.loadSettings();
const pick = (id: string) => void bridge.saveSettings({ ...settings, skin: id as Settings["skin"] });

function skinCanvas(id: string, size: number) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d")!;
  const r = size / 2 - 3;
  ctx.translate(size / 2, size / 2);
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.clip();
  skinById(id).draw(ctx, r);
  ctx.restore();
  ctx.lineWidth = 3;
  ctx.strokeStyle = "#1b1530";
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.stroke();
  return c;
}

for (const skin of SKINS) {
  const b = document.createElement("button");
  b.type = "button";
  b.dataset.skin = skin.id;
  b.title = skin.name;
  b.setAttribute("aria-label", `${skin.name} ball`);
  b.append(skinCanvas(skin.id, 72));
  b.addEventListener("click", () => pick(skin.id));
  dock.append(b);
}

const gallery = document.getElementById("gallery")!;
SKINS.forEach((skin, i) => {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "skin-pick";
  b.dataset.skin = skin.id;
  b.setAttribute("role", "radio");
  b.style.setProperty("--d", `${(i * 0.13).toFixed(2)}s`);
  b.append(skinCanvas(skin.id, 128), document.createTextNode(skin.name));
  b.addEventListener("click", () => pick(skin.id));
  gallery.append(b);
});

const paintPickers = () => {
  dock.querySelectorAll<HTMLButtonElement>("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.skin === settings.skin)));
  gallery.querySelectorAll<HTMLButtonElement>("button").forEach((b) => b.setAttribute("aria-checked", String(b.dataset.skin === settings.skin)));
};
bridge.onSettings((s) => {
  settings = s;
  paintPickers();
});
paintPickers();

// ---- Put the visitor's own OS first ----------------------------------------
if (/Windows/.test(navigator.userAgent)) {
  document.querySelectorAll("[data-downloads]").forEach((group) => {
    const mac = group.querySelector<HTMLAnchorElement>('[data-os="mac"]')!;
    const win = group.querySelector<HTMLAnchorElement>('[data-os="windows"]')!;
    mac.classList.replace("btn-coral", "btn-white");
    win.classList.replace("btn-white", "btn-coral");
    win.after(mac);
  });
}

// Explain the unsigned-app warning before sending visitors to the installer.
const downloadHelp = document.getElementById("download-help") as HTMLDialogElement;
const downloadHelpTitle = document.getElementById("download-help-title")!;
const downloadHelpCopy = document.getElementById("download-help-copy")!;
const downloadHelpSteps = document.getElementById("download-help-steps")!;
const downloadHelpContinue = document.getElementById("download-help-continue") as HTMLAnchorElement;

document.querySelectorAll<HTMLAnchorElement>("[data-downloads] a[data-os]").forEach((link) => {
  link.addEventListener("click", (event) => {
    event.preventDefault();
    const isMac = link.dataset.os === "mac";
    downloadHelpTitle.textContent = isMac ? "macOS may ask you to allow Agentra" : "Windows may ask you to allow Agentra";
    downloadHelpCopy.textContent = isMac
      ? "Agentra is an unsigned open-source app, so macOS may show a malware verification warning the first time you open it."
      : "Agentra is an unsigned open-source app, so Windows SmartScreen may show a warning the first time you open it.";
    downloadHelpSteps.replaceChildren(
      ...(
        isMac
          ? [
              "Open Agentra once, then close the warning.",
              "Go to System Settings → Privacy & Security.",
              "Click Open Anyway next to Agentra, then choose Open.",
            ]
          : [
              "If SmartScreen appears, click More info.",
              "Click Run anyway.",
              "Windows may ask for confirmation once during installation.",
            ]
      ).map((step) => {
        const item = document.createElement("li");
        item.textContent = step;
        return item;
      }),
    );
    downloadHelpContinue.href = link.href;
    if (typeof downloadHelp.showModal === "function") downloadHelp.showModal();
    else window.location.href = link.href;
  });
});

// ---- The agent in the terminal is always thinking --------------------------
const thinking = [...document.querySelectorAll<HTMLElement>("[data-thinking]")];
if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
  const frames = ["◐", "◓", "◑", "◒"];
  let s = 38;
  let i = 0;
  setInterval(() => {
    i++;
    if (i % 4 === 0) s++;
    for (const el of thinking) el.textContent = `${frames[i % 4]} Thinking… ${s}s`;
  }, 250);
}
