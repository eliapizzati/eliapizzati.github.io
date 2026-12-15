/**
 * The animated figures of the BAQARO page.
 *
 * Each <figure class="stage" data-story="..."> gets a canvas that draws one
 * result of the model as a short animation, with a play button and a time
 * slider. Nothing here is a video or an image: the page draws the model's own
 * numbers (assets/story/story.json, written by scripts/export_web_story.py of the model repository).
 * The cover is drawn dark; every figure in the body is drawn on the white plate
 * of the model and explorer panels, in their ink and colours. Redshift has the
 * colours of the paper (zColour).
 *
 * A stage plays once when it scrolls into view and stops when it leaves.
 * Dragging across the figure moves through time; a click plays or pauses.
 * Only the opening moves on by itself (to the next black hole, after a pause).
 * With "reduce motion" set every stage shows its last frame.
 */

import { zColour } from "./baqaro-plot.js";

// next to this script, and with this script's version (the "?v=" the page adds), so both change together
const DATA_URL = new URL("../story/story.json" + new URL(import.meta.url).search, import.meta.url).href;
const FONT = "Inter, system-ui, -apple-system, sans-serif";

// Two looks with the palette of the site (tools/make_home_figures.py): DARK is the cover of the page, LIGHT every
// figure in the body, on a white plate. Black holes and accretion are green, quasars and mergers gold. `C` is the
// look being drawn.
const DARK = {
	ink: "#eef2e6", muted: "#a7b0a2", faint: "rgba(255,255,255,0.07)", axis: "rgba(255,255,255,0.30)",
	green: "#b6c83a", red: "#e2785c", gold: "#e3b04b",
	over: (a) => `rgba(255,255,255,${a})`, halo: "rgba(28,31,26,0.9)", ground: "rgba(28,31,26,0.9)",
	glow: true, box: false,
};
const LIGHT = {
	ink: "#1b1b1b", muted: "#5b6157", faint: "rgba(27,27,27,0.10)", axis: "rgba(27,27,27,0.42)",
	green: "#55700f", leaf: "#9fb32c", gold: "#c8842f", slate: "#3d6473", red: "#a8432f",
	agn: "#8a908a", grey: "rgba(27,27,27,0.26)",
	over: (a) => `rgba(27,27,27,${a})`, halo: "rgba(255,255,255,0.92)", ground: "#ffffff",
	glow: false, box: true,
};
let C = DARK;
/** Size of the time readout in a corner. */
const bigOf = (small) => (small ? 17 : 24);
const LOG_LEDD_PER_MSUN = 38.097;      // log10 of the Eddington luminosity of 1 Msun [erg/s]

// ------------------------------------------------------------------ text
function setFont(g, px, weight = 500) { g.font = `${weight} ${px}px ${FONT}`; }

/** Split "10^{46}" or "M_{BH}" into runs with a super/subscript flag. */
function parseRich(s) {
	const out = [], re = /([\^_])\{([^}]*)\}/g;
	let i = 0, m;
	while ((m = re.exec(s))) {
		if (m.index > i) out.push({ t: s.slice(i, m.index), k: 0 });
		out.push({ t: m[2], k: m[1] === "^" ? 1 : -1 });
		i = re.lastIndex;
	}
	if (i < s.length) out.push({ t: s.slice(i), k: 0 });
	return out;
}

/** Draw text with super/subscripts. (x, y) is the left/centre/right of the middle line. */
function rich(g, s, x, y, o = {}) {
	const size = o.size ?? 12, weight = o.weight ?? 500, small = Math.round(size * 0.72);
	const parts = parseRich(String(s));
	let w = 0;
	for (const p of parts) { setFont(g, p.k ? small : size, weight); p.w = g.measureText(p.t).width; w += p.w; }
	let cx = o.align === "center" ? x - w / 2 : o.align === "right" ? x - w : x;
	if (o.minX !== undefined) cx = Math.max(cx, o.minX);
	g.save();
	g.textAlign = "left"; g.textBaseline = "alphabetic";
	if (o.color) g.fillStyle = o.color;
	if (o.alpha !== undefined) g.globalAlpha *= o.alpha;
	const base = y + size * 0.35;
	for (const p of parts) {
		setFont(g, p.k ? small : size, weight);
		const ty = base - (p.k === 1 ? size * 0.42 : p.k === -1 ? -size * 0.2 : 0);
		if (o.halo) { g.lineWidth = 4; g.lineJoin = "round"; g.strokeStyle = C.halo; g.strokeText(p.t, cx, ty); }
		g.fillText(p.t, cx, ty);
		cx += p.w;
	}
	g.restore();
	return w;
}

function vrich(g, s, x, y, o = {}) {
	g.save(); g.translate(x, y); g.rotate(-Math.PI / 2);
	rich(g, s, 0, 0, { ...o, align: "center" });
	g.restore();
}

const pow10 = (e) => `10^{${e}}`;
const fmtLog = (v, nd = 1) => `10^{${v.toFixed(nd)}}`;

// ------------------------------------------------------------------ maths
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, f) => a + (b - a) * f;
const ease = (f) => { f = clamp(f); return f * f * (3 - 2 * f); };
const span = (p, a, b) => clamp((p - a) / (b - a));

/** Linear interpolation of ys at x, xs increasing. */
function interp(xs, ys, x) {
	if (x <= xs[0]) return ys[0];
	const n = xs.length;
	if (x >= xs[n - 1]) return ys[n - 1];
	let lo = 0, hi = n - 1;
	while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (xs[mid] <= x) lo = mid; else hi = mid; }
	return lerp(ys[lo], ys[hi], (x - xs[lo]) / (xs[hi] - xs[lo]));
}

// Age of the Universe against redshift (Planck 2018), for the top axes and the readouts.
const COSMO_Z = [0, 0.1, 0.2, 0.3, 0.5, 0.75, 1, 1.25, 1.5, 2, 2.5, 3, 3.5, 4, 5, 6, 7, 8, 9, 10, 12, 15, 20, 30];
const COSMO_T = [13.786, 12.441, 11.274, 10.258, 8.590, 7.020, 5.851, 4.961, 4.268, 3.276, 2.612, 2.143,
	1.799, 1.537, 1.170, 0.929, 0.760, 0.637, 0.544, 0.471, 0.367, 0.268, 0.178, 0.099];   // colossus planck18, as the exporter
const T_ASC = COSMO_T.slice().reverse(), Z_DESC = COSMO_Z.slice().reverse();
const LOG_T_ASC = T_ASC.map(Math.log10), LOG1Z_DESC = Z_DESC.map((z) => Math.log10(1 + z));
const LOG1Z_ASC = COSMO_Z.map((z) => Math.log10(1 + z)), LOG_T_DESC = COSMO_T.map(Math.log10);
const zOfAge = (t) => Math.pow(10, interp(LOG_T_ASC, LOG1Z_DESC, Math.log10(Math.max(t, 0.05)))) - 1;
const ageOfZ = (z) => Math.pow(10, interp(LOG1Z_ASC, LOG_T_DESC, Math.log10(1 + z)));
const fmtZ = (z) => (z >= 9.95 ? z.toFixed(0) : z >= 0.995 ? z.toFixed(1) : z.toFixed(2));
const fmtAge = (t) => (t >= 1 ? `${t.toFixed(1)} Gyr` : `${Math.round(t * 1000)} Myr`);

// ------------------------------------------------------------------ frame
/**
 * Axes around the box b = {x, y, w, h}. Ticks are [{p, l, a?}] with p in pixels.
 * Left ticks carry the grid; a tick alpha fades it (used while an axis morphs).
 */
function drawFrame(g, b, f) {
	const fs = f.small ? 11 : 12.5;
	g.save();
	g.lineWidth = 1;
	for (const t of f.yt || []) {
		g.strokeStyle = C.faint;
		g.beginPath(); g.moveTo(b.x, Math.round(t.p) + 0.5); g.lineTo(b.x + b.w, Math.round(t.p) + 0.5); g.stroke();
		rich(g, t.l, b.x - (f.yColor ? 10 : 8), t.p, { size: f.yColor ? fs + 0.5 : fs, weight: f.yColor ? 600 : 500, align: "right", color: f.yColor || C.muted });
	}
	const cw = f.yColor || f.yrColor ? 600 : 500;            // coloured (twin) axes are drawn stronger
	for (const t of f.yrt || []) {
		g.strokeStyle = f.yrColor || C.axis; g.lineWidth = 1.5;
		g.beginPath(); g.moveTo(b.x + b.w, Math.round(t.p) + 0.5); g.lineTo(b.x + b.w + (t.l ? 6 : 3), Math.round(t.p) + 0.5); g.stroke();
		if (t.l) rich(g, t.l, b.x + b.w + 10, t.p, { size: fs + 0.5, weight: cw, color: f.yrColor || C.muted });
	}
	if (f.yColor) for (const t of f.yt || []) {
		g.strokeStyle = f.yColor; g.lineWidth = 1.5;
		g.beginPath(); g.moveTo(b.x - 6, Math.round(t.p) + 0.5); g.lineTo(b.x, Math.round(t.p) + 0.5); g.stroke();
	}
	g.lineWidth = 1;
	for (const t of f.xm || []) {                             // minor ticks: a pixel position, or {p, a}
		const px = typeof t === "number" ? t : t.p;
		if (px < b.x - 0.5 || px > b.x + b.w + 0.5) continue;
		g.globalAlpha = typeof t === "number" ? 1 : t.a ?? 1;
		g.strokeStyle = C.axis;
		g.beginPath(); g.moveTo(Math.round(px) + 0.5, b.y + b.h); g.lineTo(Math.round(px) + 0.5, b.y + b.h + 3); g.stroke();
	}
	g.globalAlpha = 1;
	for (const t of f.xt || []) {
		g.globalAlpha = t.a ?? 1;
		g.strokeStyle = C.axis;
		g.beginPath(); g.moveTo(Math.round(t.p) + 0.5, b.y + b.h); g.lineTo(Math.round(t.p) + 0.5, b.y + b.h + 5); g.stroke();
		rich(g, t.l, t.p, b.y + b.h + 16, { size: fs, align: "center", color: C.muted });
	}
	for (const t of f.tt || []) {
		g.globalAlpha = t.a ?? 1;
		g.strokeStyle = C.axis;
		g.beginPath(); g.moveTo(Math.round(t.p) + 0.5, b.y); g.lineTo(Math.round(t.p) + 0.5, b.y - 5); g.stroke();
		rich(g, t.l, t.p, b.y - 15, { size: fs, align: "center", color: C.muted });
	}
	g.globalAlpha = 1;
	g.strokeStyle = C.axis;
	g.beginPath();
	g.moveTo(b.x + 0.5, b.y); g.lineTo(b.x + 0.5, b.y + b.h + 0.5); g.lineTo(b.x + b.w, b.y + b.h + 0.5);
	g.moveTo(b.x, b.y + 0.5); g.lineTo(b.x + b.w, b.y + 0.5);
	if (C.box) g.lineTo(b.x + b.w - 0.5, b.y + b.h);
	g.stroke();
	if (f.yColor) { g.strokeStyle = f.yColor; g.lineWidth = 1.5; g.beginPath(); g.moveTo(b.x + 0.5, b.y); g.lineTo(b.x + 0.5, b.y + b.h); g.stroke(); }
	if (f.yrt) { g.strokeStyle = f.yrColor || C.axis; g.lineWidth = 1.5; g.beginPath(); g.moveTo(b.x + b.w - 0.5, b.y); g.lineTo(b.x + b.w - 0.5, b.y + b.h); g.stroke(); }
	g.lineWidth = 1;
	const ls = f.small ? 11.5 : 13;
	if (f.xLabel) rich(g, f.xLabel, b.x + b.w / 2, b.y + b.h + (f.small ? 33 : 37), { size: ls, align: "center", color: C.muted });
	if (f.topLabel) rich(g, f.topLabel, b.x + b.w / 2, b.y - (f.small ? 31 : 34), { size: ls, align: "center", color: C.muted });
	if (f.yLabel) vrich(g, f.yLabel, b.x - (f.small ? 38 : f.yColor ? 54 : 48), b.y + b.h / 2, { size: f.yColor ? ls + 1 : ls, weight: f.yColor ? 600 : 500, color: f.yColor || C.muted });
	if (f.yrLabel) vrich(g, f.yrLabel, b.x + b.w + (f.small ? 40 : 56), b.y + b.h / 2, { size: ls + 1, weight: 600, color: f.yrColor || C.muted });
	g.restore();
}

function clipBox(g, b, right) {
	g.beginPath(); g.rect(b.x, b.y, right === undefined ? b.w : Math.max(0, right - b.x), b.h); g.clip();
}

function glow(g, color, blur = 10) { if (!C.glow) return; g.shadowColor = color; g.shadowBlur = blur; }

function dot(g, x, y, r, fill, ring) {
	g.beginPath(); g.arc(x, y, r, 0, 2 * Math.PI);
	g.fillStyle = fill; g.fill();
	if (ring) { g.lineWidth = 1.5; g.strokeStyle = ring; g.stroke(); }
}

function star(g, x, y, r) {
	g.beginPath();
	for (let i = 0; i < 10; i++) {
		const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r * 0.45 : r;
		g.lineTo(x + rr * Math.cos(a), y + rr * Math.sin(a));
	}
	g.closePath(); g.fill();
}

/** Polyline through (xs[i], ys[i]); null values break the line. */
function path(g, n, xAt, yAt) {
	g.beginPath();
	let pen = false;
	for (let i = 0; i < n; i++) {
		const y = yAt(i);
		if (y === null || y === undefined || Number.isNaN(y)) { pen = false; continue; }
		if (pen) g.lineTo(xAt(i), y); else { g.moveTo(xAt(i), y); pen = true; }
	}
}

// ------------------------------------------------------------------ stage
const ICON = {
	play: '<svg viewBox="0 0 10 10" aria-hidden="true"><path d="M2 1 L9 5 L2 9 Z"/></svg>',
	pause: '<svg viewBox="0 0 10 10" aria-hidden="true"><path d="M1.5 1 H4 V9 H1.5 Z M6 1 H8.5 V9 H6 Z"/></svg>',
	again: '<svg viewBox="0 0 10 10" aria-hidden="true"><path d="M5 1.2 A3.8 3.8 0 1 0 8.8 5 H7.5 A2.5 2.5 0 1 1 5 2.5 V4 L8 1.9 L5 0 Z"/></svg>',
};

class Stage {
	constructor(fig, duration, draw) {
		this.fig = fig; this.duration = duration; this.draw = draw;
		this.p = 0; this.playing = false; this.started = false; this.userPaused = false;
		this.still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
		this.theme = fig.closest(".stage-header") ? DARK : LIGHT;
		this.canvas = fig.querySelector("canvas");
		this.g = this.canvas.getContext("2d");

		const bar = document.createElement("div");
		bar.className = "stage-bar";
		this.btn = document.createElement("button");
		this.btn.type = "button";
		this.seekEl = document.createElement("input");
		Object.assign(this.seekEl, { type: "range", min: "0", max: "1000", step: "1", value: "0" });
		this.seekEl.setAttribute("aria-label", "Position in the animation");
		this.extra = document.createElement("div");
		this.extra.className = "stage-extra";
		bar.append(this.btn, this.seekEl, this.extra);
		this.canvas.parentElement.after(bar);

		this.btn.addEventListener("click", () => {
			if (this.playing) { this.userPaused = true; this.pause(); }
			else { this.userPaused = false; if (this.p >= 1) this.p = 0; this.play(); }
		});
		let drag = null;
		this.canvas.addEventListener("pointerdown", (e) => {
			if (e.button !== 0) return;
			drag = { x: e.clientX, p: this.p, moved: false };
			try { this.canvas.setPointerCapture(e.pointerId); } catch (err) { /* not an active pointer */ }
		});
		this.canvas.addEventListener("pointermove", (e) => {
			if (!drag) return;
			const dx = e.clientX - drag.x;
			if (!drag.moved && Math.abs(dx) < 5) return;
			drag.moved = true;
			this.userPaused = true; this.pause(); this.started = true;
			this.p = clamp(drag.p + dx / Math.max(1, this.canvas.clientWidth), 0, 1);
			this.render();
		});
		const drop = (e) => {
			if (!drag) return;
			const moved = drag.moved; drag = null;
			if (!moved && e.type === "pointerup") this.btn.click();
		};
		this.canvas.addEventListener("pointerup", drop);
		this.canvas.addEventListener("pointercancel", drop);
		this.seekEl.addEventListener("input", () => {
			this.userPaused = true; this.pause(); this.started = true;
			this.p = Number(this.seekEl.value) / 1000; this.render();
		});
		new ResizeObserver(() => this.render()).observe(this.canvas);
		new IntersectionObserver((es) => {
			for (const e of es) {
				this.inView = e.isIntersecting && e.intersectionRatio >= 0.45;
				if (this.inView) {
					if (!this.still && !this.userPaused && this.p < 1) this.play();
				} else if (this.playing) this.pause();
			}
		}, { threshold: [0, 0.45] }).observe(this.canvas);

		if (this.still) this.p = 1;
		this.syncButton();
		this.render();
		if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => this.render());
	}

	/** A row of choices in the bar; returns a function that marks the active one. */
	addChoices(labels, onPick, ariaLabel) {
		const wrap = document.createElement("div");
		wrap.className = "stage-tabs";
		wrap.setAttribute("role", "group");
		if (ariaLabel) {
			wrap.setAttribute("aria-label", ariaLabel);
			const lab = document.createElement("span");
			lab.className = "stage-tabs-label"; lab.textContent = ariaLabel; lab.setAttribute("aria-hidden", "true");
			wrap.append(lab);
		}
		const btns = labels.map((l, i) => {
			const b = document.createElement("button");
			b.type = "button"; b.textContent = l;
			b.addEventListener("click", () => { mark(i); onPick(i); });
			wrap.append(b);
			return b;
		});
		const mark = (i) => btns.forEach((b, k) => b.setAttribute("aria-pressed", String(k === i)));
		this.extra.append(wrap);
		mark(0);
		return mark;
	}

	addButton(label, onClick) {
		const b = document.createElement("button");
		b.type = "button"; b.className = "stage-pill"; b.textContent = label;
		b.addEventListener("click", onClick);
		this.extra.append(b);
		return b;
	}

	restart() { this.p = this.still ? 1 : 0; this.userPaused = false; this.render(); if (!this.still) this.play(); }

	play() {
		if (this.playing) return;
		this.playing = true; this.started = true; this.last = performance.now();
		this.syncButton();
		const tick = (now) => {
			if (!this.playing) return;
			this.p = Math.min(1, this.p + Math.max(0, now - this.last) / 1000 / this.duration);
			this.last = now;
			this.render();
			if (this.p >= 1) { this.playing = false; this.syncButton(); if (this.onEnd) this.onEnd(); return; }
			requestAnimationFrame(tick);
		};
		requestAnimationFrame(tick);
	}

	pause() { this.playing = false; this.syncButton(); }

	syncButton() {
		const k = this.playing ? "pause" : this.p >= 1 ? "again" : "play";
		this.btn.innerHTML = ICON[k];
		this.btn.setAttribute("aria-label", { pause: "Pause", again: "Play again", play: "Play" }[k]);
	}

	render() {
		const cv = this.canvas, dpr = window.devicePixelRatio || 1;
		const W = cv.clientWidth, H = cv.clientHeight;
		if (W < 40 || H < 40) return;
		if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) {
			cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
		}
		const g = this.g;
		g.setTransform(dpr, 0, 0, dpr, 0, 0);
		g.clearRect(0, 0, W, H);
		C = this.theme;
		this.draw(g, W, H, this.p, W < 500);
		if (!this.seekEl.matches(":active")) this.seekEl.value = String(Math.round(this.p * 1000));
		if (this.p >= 1 && !this.playing) this.syncButton();
	}
}

// ------------------------------------------------------------------ 0. one black hole's life
function stageLife(fig, D) {
	const L = D.life, n = L.n_bins;
	const lt0 = Math.log10(L.t_min), lt1 = Math.log10(L.t_max);
	const binT = (i) => Math.pow(10, lt0 + ((i + 0.5) / n) * (lt1 - lt0));
	let which = 0;
	const Y0 = 42.6, Y1 = 48.3;                       // log L_bol; the mass axis is its Eddington twin
	const st = new Stage(fig, 16, (g, W, H, p, small) => {
		const o = L.objects[which];
		const b = { x: small ? 50 : 78, y: small ? 46 : 52, w: 0, h: 0 };
		b.w = W - b.x - (small ? 50 : 78); b.h = H - b.y - (small ? 44 : 52);
		const X = (t) => b.x + ((Math.log10(t) - lt0) / (lt1 - lt0)) * b.w;
		const Y = (v) => b.y + (1 - (v - Y0) / (Y1 - Y0)) * b.h;
		const YM = (m) => Y(m + LOG_LEDD_PER_MSUN);
		const every = (a, z, lab) => { const o = []; for (let e = a; e <= z; e++) o.push([e, lab(e)]); return o; };
		drawFrame(g, b, {
			small,
			xt: [0.2, 0.5, 1, 2, 5, 13.8].map((t) => ({ p: X(t), l: String(t) })),
			xm: [0.3, 0.4, 0.6, 0.7, 0.8, 0.9, 3, 4, 6, 7, 8, 9, 10, 11, 12, 13].map(X),
			tt: [15, 10, 6, 4, 3, 2, 1, 0.5, 0].map((z) => ({ p: X(ageOfZ(z)), l: String(z) })),
			yt: every(43, 48, (e) => (small && e % 2 ? "" : pow10(e))).map(([e, l]) => ({ p: Y(e), l })),
			yrt: every(5, 10, (e) => (small && e % 2 ? "" : pow10(e))).map(([e, l]) => ({ p: YM(e), l })),
			xLabel: "Age of the Universe [Gyr]", topLabel: "Redshift",
			yLabel: "Luminosity [erg/s]", yColor: C.green, yrLabel: "Black hole mass [M_{☉}]", yrColor: C.red,
		});

		// time runs evenly along the (logarithmic) axis, from the seed to today
		const i0 = o.first, m = o.m.length;
		const iNow = Math.min(m - 1, Math.floor(p * (m - 1)));
		const xNow = X(binT(i0 + iNow));

		g.save(); clipBox(g, b);
		// the lightcurve: its range within each time bin, as one filled shape
		g.beginPath();
		for (let i = 0; i <= iNow; i++) g.lineTo(X(binT(i0 + i)), Y(Math.max(o.hi[i], Y0 - 1)));
		for (let i = iNow; i >= 0; i--) g.lineTo(X(binT(i0 + i)), Y(Math.max(o.lo[i], Y0 - 1)) + 0.8);
		g.closePath();
		// bright where the black hole shines as a quasar, fading toward the faint end
		const gr = g.createLinearGradient(0, Y(47.6), 0, Y(Y0));
		gr.addColorStop(0, "rgba(214,240,110,0.98)");
		gr.addColorStop(0.45, "rgba(191,224,74,0.62)");
		gr.addColorStop(1, "rgba(191,224,74,0.10)");
		g.fillStyle = gr;
		g.fill();
		// the upper envelope as a thin bright line
		path(g, iNow + 1, (i) => X(binT(i0 + i)), (i) => Y(Math.max(o.hi[i], Y0 - 1)));
		g.strokeStyle = "rgba(226,246,150,0.9)"; g.lineWidth = small ? 0.8 : 1.1; g.lineJoin = "round";
		g.save(); glow(g, "rgba(191,224,74,0.6)", small ? 3 : 6); g.stroke(); g.restore();
		// the mass, drawn at its Eddington luminosity
		path(g, iNow + 1, (i) => X(binT(i0 + i)), (i) => YM(o.m[i]));
		g.strokeStyle = C.red; g.lineWidth = small ? 2.2 : 3; g.lineJoin = "round";
		glow(g, "rgba(255,111,91,0.7)", 10);
		g.stroke();
		g.restore();

		dot(g, X(binT(i0)), YM(o.m[0]), 5, C.gold);
		rich(g, "seed", X(binT(i0)) - 2, YM(o.m[0]) - 15, { size: small ? 11 : 12.5, color: C.gold, weight: 700, align: "center", halo: true });
		if (p < 1) {
			g.strokeStyle = C.over(0.22); g.lineWidth = 1;
			g.beginPath(); g.moveTo(xNow, b.y); g.lineTo(xNow, b.y + b.h); g.stroke();
		}
		g.save(); glow(g, C.red, 12); dot(g, xNow, YM(o.m[iNow]), 4.5, "#fff", C.red); g.restore();

		// readout
		const t = binT(i0 + iNow), big = bigOf(small);
		const rx = b.x + (small ? 10 : 18), ry = b.y + (small ? 18 : 26);
		rich(g, p >= 1 ? "today" : `z = ${fmtZ(zOfAge(t))}`, rx, ry, { size: big, weight: 700, color: C.ink });
		rich(g, `${fmtAge(t)} after the Big Bang`, rx, ry + big * 0.95, { size: small ? 11 : 13, color: C.muted });
		rich(g, `mass  ${fmtLog(o.m[iNow])} M_{☉}`, rx, ry + big * 0.95 + (small ? 17 : 21), { size: small ? 11.5 : 13.5, color: C.red, weight: 600 });
		if (p > 0.55) {
			const a = span(p, 0.55, 0.65);
			const yEnd = YM(o.m[m - 1]);             // above the line, or below it when the line runs along the top
			rich(g, "black hole mass", X(6.3), yEnd - 16 < b.y + 16 ? yEnd + 24 : yEnd - 16, { size: small ? 11.5 : 13.5, color: C.red, weight: 600, align: "center", alpha: a, halo: true });
		}
	});
	let timer = 0;
	const next = () => { clearTimeout(timer); which = (which + 1) % L.objects.length; st.restart(); };
	st.addButton("Another black hole", next);
	// left alone, the opening moves on to the next black hole after a pause
	st.onEnd = () => {
		clearTimeout(timer);
		timer = setTimeout(() => { if (st.inView && !st.userPaused && !st.playing && st.p >= 1) next(); }, 4000);
	};
	return st;
}

// ------------------------------------------------------------------ 1. the first billion years
function stageAnalogs(fig, D) {
	const A = D.analogs, T = A.t;
	let which = 0;
	const T0 = 0.2, T1 = 0.945, M0 = 4, M1 = 10.4, E0 = -1.6, E1 = 1.6;
	const st = new Stage(fig, 11, (g, W, H, p, small) => {
		const s = A.scenes[which];
		const HL = [C.green, C.slate, C.red, C.leaf];
		const padL = small ? 46 : 70, padR = small ? 12 : 26, top = small ? 46 : 52, bot = small ? 44 : 52;
		const hAll = H - top - bot, hE = Math.round(hAll * 0.24), gap = small ? 10 : 14;
		const b = { x: padL, y: top, w: W - padL - padR, h: hAll - hE - gap };
		const be = { x: padL, y: top + b.h + gap, w: b.w, h: hE };
		const X = (t) => b.x + ((t - T0) / (T1 - T0)) * b.w;
		const Y = (v) => b.y + (1 - (v - M0) / (M1 - M0)) * b.h;
		const YE = (v) => be.y + (1 - (clamp(v, E0, E1) - E0) / (E1 - E0)) * be.h;
		drawFrame(g, b, {
			small,
			tt: [15, 12, 10, 9, 8, 7, 6].map((z) => ({ p: X(ageOfZ(z)), l: String(z) })),
			yt: [4, 6, 8, 10].map((e) => ({ p: Y(e), l: pow10(e) })),
			topLabel: "Redshift", yLabel: small ? "Mass [M_{☉}]" : "Black hole mass [M_{☉}]",
		});
		// lower strip: accretion rate in Eddington units
		g.save();
		g.strokeStyle = C.axis; g.lineWidth = 1;
		g.strokeRect(be.x + 0.5, be.y + 0.5, be.w, be.h);
		g.setLineDash([4, 4]); g.strokeStyle = C.over(0.4);
		g.beginPath(); g.moveTo(be.x, YE(0)); g.lineTo(be.x + be.w, YE(0)); g.stroke();
		g.restore();
		for (const [v, l] of [[1, "10×"], [0, "Eddington"], [-1, "0.1×"]]) {
			rich(g, small && v === 0 ? "Edd." : l, be.x - 8, YE(v), { size: small ? 10 : 11.5, align: "right", color: C.muted });
		}
		for (const t of [0.25, 0.35, 0.45, 0.55, 0.65, 0.75, 0.85]) {
			g.strokeStyle = C.axis; g.beginPath(); g.moveTo(Math.round(X(t)) + 0.5, be.y + be.h); g.lineTo(Math.round(X(t)) + 0.5, be.y + be.h + 3); g.stroke();
		}
		for (const t of [0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9]) {
			g.strokeStyle = C.axis; g.beginPath(); g.moveTo(X(t) + 0.5, be.y + be.h); g.lineTo(X(t) + 0.5, be.y + be.h + 5); g.stroke();
			rich(g, String(t), X(t), be.y + be.h + 16, { size: small ? 11 : 12.5, align: "center", color: C.muted });
		}
		rich(g, "Age of the Universe [Gyr]", b.x + b.w / 2, be.y + be.h + (small ? 33 : 37), { size: small ? 11.5 : 13, align: "center", color: C.muted });

		// observed objects
		g.save(); clipBox(g, b);
		g.globalAlpha = 0.5; g.fillStyle = C.agn;
		for (let i = 0; i < D.agn.t.length; i++) star(g, X(D.agn.t[i]), Y(D.agn.m[i]), small ? 3.5 : 4.5);
		g.globalAlpha = 0.45;
		for (let i = 0; i < D.quasars.t.length; i++) dot(g, X(D.quasars.t[i]), Y(D.quasars.m[i]), small ? 2.2 : 2.8, C.gold);
		g.restore();

		// Eddington-limited growth to the observed point
		const mEdd = (t) => s.logM - ((s.t_obs - t) / A.t_edd) * Math.LOG10E;
		g.save(); clipBox(g, b);
		g.setLineDash([6, 5]); g.strokeStyle = C.over(0.6); g.lineWidth = 1.4;
		g.beginPath(); g.moveTo(X(T0), Y(mEdd(T0))); g.lineTo(X(s.t_obs), Y(s.logM)); g.stroke();
		g.restore();

		// the analogues, up to the current time
		const tNow = lerp(T0, s.t_obs, ease(Math.min(1, p / 0.9)));
		const iE = T.findIndex((t) => t > tNow);
		const nE = iE < 0 ? T.length : Math.max(1, iE);                 // samples of the fine grid shown
		const nM = Math.ceil(nE / 2);
		const xNow = X(tNow);
		g.save(); clipBox(g, b);
		s.tracks.forEach((tr, j) => {
			const k = s.hl.indexOf(j);
			path(g, Math.min(nM, tr.m.length), (i) => X(T[2 * i]), (i) => (tr.m[i] === null ? null : Y(tr.m[i])));
			g.lineJoin = "round";
			if (k < 0) { g.strokeStyle = C.grey; g.lineWidth = 1; g.shadowBlur = 0; }
			else { g.strokeStyle = HL[k]; g.lineWidth = small ? 2 : 2.6; glow(g, HL[k], 8); }
			g.stroke();
		});
		g.restore();
		g.save(); clipBox(g, be);
		s.hl.forEach((j, k) => {
			const e = s.tracks[j].e;
			path(g, Math.min(nE, e.length), (i) => X(T[i]), (i) => (e[i] === null ? null : YE(e[i])));
			g.strokeStyle = HL[k]; g.lineWidth = 1.2; g.globalAlpha = 0.9; g.stroke();
		});
		g.restore();
		s.hl.forEach((j, k) => {
			const m = s.tracks[j].m, i = Math.min(nM, m.length) - 1;
			if (i >= 0 && m[i] !== null) dot(g, X(T[2 * i]), Y(m[i]), 3.5, HL[k]);
		});
		if (p < 0.9) {
			g.strokeStyle = C.over(0.22); g.lineWidth = 1;
			g.beginPath(); g.moveTo(xNow, b.y); g.lineTo(xNow, be.y + be.h); g.stroke();
		}

		// the observed quasar they all have to reach
		const pulse = p >= 0.9 ? 1 + 0.5 * Math.sin(span(p, 0.9, 1) * Math.PI) : 1;
		g.save(); glow(g, C.gold, 14 * pulse); dot(g, X(s.t_obs), Y(s.logM), (small ? 5 : 6.5) * pulse, C.gold, "#fff"); g.restore();
		const lx = X(s.t_obs) - 12, ly = Y(s.logM) - (small ? 20 : 24);
		rich(g, `${s.name}, z = ${s.z.toFixed(2)}`, lx, ly, { size: small ? 11.5 : 13.5, weight: 700, align: "right", color: C.ink, halo: true });

		const rx = b.x + (small ? 10 : 18), ry = b.y + (small ? 18 : 26), big = bigOf(small);
		rich(g, `z = ${fmtZ(zOfAge(tNow))}`, rx, ry, { size: big, weight: 700, color: C.ink });
		rich(g, `${s.tracks.length} model black holes that end here`, rx, ry + big * 0.95, { size: small ? 11 : 13, color: C.muted });
		const ex = X(0.33), ey = Y(mEdd(0.33));
		if (b.w > 520) {
			g.save(); g.translate(ex, ey - 9);
			g.rotate(-Math.atan2(Y(mEdd(0.3)) - Y(mEdd(0.4)), X(0.4) - X(0.3)));
			rich(g, "growth at the Eddington limit", 0, 0, { size: 12, color: C.over(0.65) });
			g.restore();
		}
	});
	st.addChoices(A.scenes.map((s) => s.name), (i) => { which = i; st.restart(); }, "Observed quasar");
	return st;
}

/** A fixed number in 0..1 for each index, to spread things without a pattern. */
const hash = (i) => { const v = Math.sin(i * 12.9898 + 4.1) * 43758.5453; return v - Math.floor(v); };

/** A quasar: a soft disc of light with a bright centre. */
function quasar(g, x, y, r, alpha) {
	const gr = g.createRadialGradient(x, y, 0, x, y, r);
	gr.addColorStop(0, C.gold); gr.addColorStop(0.25, C.gold); gr.addColorStop(1, "rgba(200,132,47,0)");
	g.globalAlpha = 0.45 * alpha; g.fillStyle = gr;
	g.beginPath(); g.arc(x, y, r, 0, 2 * Math.PI); g.fill();
	g.globalAlpha = alpha; dot(g, x, y, Math.max(1.6, r * 0.22), C.gold);
	g.globalAlpha = 1;
}

/** The black holes in the slice of the simulation, with their quasar phases (indices of S.z). */
function readSlice(S) {
	return S.bh.map((o, i) => {
		const [k0, x0, y0, x1, y1, m, lit] = o;
		return { k0, k1: k0 + m.length - 1, x0: x0 / 10, y0: y0 / 10, x1: x1 / 10, y1: y1 / 10, m, lit: lit || [], j: hash(i) - 0.5 };
	});
}
const bhRadius = (m, small) => (small ? 0.72 : 1) * (0.75 + Math.pow(Math.max(0, m - 7), 1.3));

// ------------------------------------------------------------------ 2. quasars across cosmic time
function stageDensity(fig, D) {
	const B = D.density.bins;
	const lt0 = Math.log10(0.62), lt1 = Math.log10(13.787), N0 = -10.4, N1 = -3.6;
	const S = D.slab, bh = readSlice(S), nz = S.z.length, lts = S.t.map(Math.log10), ks = lts.map((_, i) => i);
	const nLit = ks.map((k) => bh.filter((q) => q.lit.some((l) => l[0] === k)).length);
	// two panels that share the time: the slice of the simulation, and the number density of quasars in the whole box
	return new Stage(fig, 14, (g, W, H, p, small) => {
		const COL = [C.slate, C.green, C.gold];
		const b = { x: small ? 50 : 70, y: 0, w: 0, h: 0 };
		b.w = W - b.x - (small ? 12 : 26);
		const map = { x: b.x, y: small ? 8 : 12, w: 0, h: 0 };
		map.w = Math.min(b.w - (small ? 92 : 134), (H * 0.4 * S.size[0]) / S.size[1]); map.h = (map.w * S.size[1]) / S.size[0];
		b.y = map.y + map.h + (small ? 44 : 52); b.h = H - b.y - (small ? 44 : 52);
		const X = (t) => b.x + ((Math.log10(t) - lt0) / (lt1 - lt0)) * b.w;
		const Y = (v) => b.y + (1 - (v - N0) / (N1 - N0)) * b.h;
		drawFrame(g, b, {
			small,
			xt: [1, 2, 5, 10].map((t) => ({ p: X(t), l: String(t) })),
			xm: [0.7, 0.8, 0.9, 3, 4, 6, 7, 8, 9, 11, 12, 13].map(X),
			tt: [7, 5, 4, 3, 2, 1, 0.5, 0].map((z) => ({ p: X(ageOfZ(z)), l: String(z) })),
			yt: [-10, -8, -6, -4].map((e) => ({ p: Y(e), l: pow10(e) })),
			xLabel: "Age of the Universe [Gyr]", topLabel: "Redshift",
			yLabel: small ? "Quasars per Mpc^{3}" : "Quasars per Mpc^{3} per dex",
		});
		const tNow = Math.pow(10, lerp(lt0, lt1, Math.min(1, p / 0.92))), xNow = X(tNow);
		g.save(); clipBox(g, b, xNow);
		B.forEach((bin, j) => {
			const bd = bin.band, n = bd.t.length;
			g.beginPath();
			for (let i = 0; i < n; i++) g.lineTo(X(bd.t[i]), Y(bd.hi[i]));
			for (let i = n - 1; i >= 0; i--) g.lineTo(X(bd.t[i]), Y(bd.lo[i]));
			g.closePath(); g.fillStyle = COL[j]; g.globalAlpha = 0.3; g.fill();
		});
		g.restore();
		// the model points joined by a line, drawn as time passes
		g.save(); clipBox(g, b, xNow);
		B.forEach((bin, j) => {
			const md = bin.model;
			path(g, md.t.length, (i) => X(md.t[i]), (i) => (md.n[i] === null ? null : Y(md.n[i])));
			g.strokeStyle = COL[j]; g.lineWidth = small ? 1.5 : 1.8; g.lineJoin = "round"; g.stroke();
		});
		g.restore();
		B.forEach((bin, j) => {
			const md = bin.model;
			for (let i = 0; i < md.t.length; i++) {
				if (md.n[i] === null || md.t[i] > tNow || md.n[i] < N0) continue;
				const age = clamp((xNow - X(md.t[i])) / 26), r = (small ? 4.5 : 6) * (1 + 0.6 * (1 - age));
				g.save(); glow(g, COL[j], 10); dot(g, X(md.t[i]), Y(md.n[i]), r, COL[j], C.ground); g.restore();
			}
			const tl = 2.8, yl = Math.min(interp(bin.band.t, bin.band.lo, tl), interp(md.t.slice().reverse(), md.n.slice().reverse(), tl));
			rich(g, `L ~ ${pow10(bin.logL.toFixed(0))} erg/s`, X(tl), Y(yl) + (small ? 13 : 17),            // under each peak
				{ size: small ? 11 : 13, weight: 600, align: "center", color: COL[j] });
		});
		if (p < 0.92) {
			g.strokeStyle = C.over(0.22); g.lineWidth = 1;
			g.beginPath(); g.moveTo(xNow, b.y); g.lineTo(xNow, b.y + b.h); g.stroke();
		}
		const fs = small ? 11 : 13, big = bigOf(small), rx = b.x + (small ? 8 : 14), ky = b.y + (small ? 13 : 17);
		dot(g, rx + 5, ky, 4.5, C.ink);
		rich(g, "BAQARO", rx + 16, ky, { size: fs, color: C.muted });
		g.fillStyle = C.over(0.3); g.fillRect(rx, ky + (small ? 10 : 13), 11, 9);
		rich(g, "observed", rx + 16, ky + (small ? 15 : 18), { size: fs, color: C.muted });

		// the slice of the simulation at the same time
		const kf = interp(lts, ks, Math.log10(tNow)), sc = map.w / S.size[0], lit = [];
		drawFrame(g, map, { small });
		g.save(); clipBox(g, map); g.fillStyle = C.green;
		for (const q of bh) {
			const late = kf - q.k1, early = q.k0 - kf;
			if (early >= 0.5 || late >= 0.5) continue;
			const i = clamp(kf - q.k0, 0, q.m.length - 1), i0 = Math.floor(i), f = q.k1 > q.k0 ? i / (q.k1 - q.k0) : 0;
			const m0 = q.m[i0] || q.m[i0 + 1] || 140, m1 = q.m[Math.min(i0 + 1, q.m.length - 1)] || m0;
			const px = map.x + sc * lerp(q.x0, q.x1, f), py = map.y + sc * (S.size[1] - lerp(q.y0, q.y1, f));
			g.globalAlpha = 0.75 * clamp(1 - 2 * Math.max(early, late, 0));
			g.beginPath(); g.arc(px, py, 0.8 * bhRadius(lerp(m0, m1, i - i0) / 20, small), 0, 2 * Math.PI); g.fill();
			for (const [k, L] of q.lit) {                          // each quasar lights up around its snapshot
				const d = Math.abs(kf - k - (k === nz - 1 ? 0 : 0.7 * q.j));
				if (d < 0.6) lit.push([px, py, (small ? 0.65 : 0.9) * (7 + 5 * (L - 44.5)), clamp((0.6 - d) / 0.35)]);
			}
		}
		g.globalAlpha = 1;
		for (const [x, y, r, al] of lit) quasar(g, x, y, r, al);
		g.restore();
		// beside the map: the time, the number of quasars in it, the key and the scale
		const tx = map.x + map.w + (small ? 9 : 16), y0 = map.y + (small ? 12 : 16), end = p >= 0.92;
		rich(g, end ? "today" : `z = ${fmtZ(zOfAge(tNow))}`, tx, y0, { size: big, weight: 700, color: C.ink });
		rich(g, fmtAge(tNow), tx, y0 + big * 0.95, { size: fs, color: C.muted });
		const yq = y0 + big * (small ? 2.3 : 2.6);
		rich(g, String(Math.round(interp(ks, nLit, kf))), tx, yq, { size: big, weight: 700, color: C.gold });
		rich(g, "quasars", tx, yq + big * 0.95, { size: fs, color: C.muted });
		const yb = map.y + map.h - (small ? 8 : 10), dy = small ? 15 : 19;
		g.strokeStyle = C.ink; g.lineWidth = 2; g.beginPath(); g.moveTo(tx, yb + 5); g.lineTo(tx + 50 * sc, yb + 5); g.stroke();
		rich(g, "50 Mpc", tx, yb - 6, { size: fs, color: C.muted });
		quasar(g, tx + 5, yb - 6 - 1.3 * dy, small ? 7 : 9, 1); rich(g, "quasar", tx + 15, yb - 6 - 1.3 * dy, { size: fs, color: C.muted });
		g.globalAlpha = 0.75; dot(g, tx + 5, yb - 6 - 2.3 * dy, small ? 2.6 : 3.2, C.green); g.globalAlpha = 1;
		rich(g, "black hole", tx + 15, yb - 6 - 2.3 * dy, { size: fs, color: C.muted });
	});
}

// ------------------------------------------------------------------ 3. accretion and mergers
function stageAssembly(fig, D) {
	const R = D.assembly, AG = R.ages, ST = R.step.map((s) => AG[s]);
	const tEnd = AG[AG.length - 1], T0 = 0.2;
	let cur = 1;                                    // opens on 10^9 Msun, where both channels are visible
	const trees = R.trees.map((tr) => {
		const lanes = tr.nodes.map((q) => q.lane);
		return { ...tr, lo: Math.min(...lanes), hi: Math.max(...lanes), first: tr.nodes[0].t0 };
	});
	const stage = new Stage(fig, 13, (g, W, H, p, small) => {
		const T = trees[cur], N = T.nodes, mEnd = T.logm_end;
		const x = small ? 46 : 66, w = W - x - (small ? 12 : 24), top = small ? 44 : 50, bottom = H - (small ? 42 : 50);
		const gap = small ? 14 : 18, hB = (bottom - top - gap) * 0.33;
		const a = { x, y: top, w, h: bottom - top - gap - hB }, b = { x, y: bottom - hB, w, h: hB };
		const X = (t) => x + (t / tEnd) * w;
		const tNow = lerp(Math.max(T0, T.first * 0.8), tEnd, Math.min(1, p / 0.93));
		const ticks = [0, 2, 4, 6, 8, 10, 12];
		drawFrame(g, a, { small, tt: [6, 3, 2, 1, 0.5, 0.2, 0].map((z) => ({ p: X(ageOfZ(z)), l: String(z) })), topLabel: "Redshift" });
		drawFrame(g, b, {
			small, xt: ticks.map((t) => ({ p: X(t), l: String(t) })), xm: [1, 3, 5, 7, 9, 11, 13].map(X),
			yt: [0, 0.5, 1].map((v) => ({ p: b.y + b.h * (1 - v / 1.12), l: v === 0.5 ? "½" : String(v) })),
			xLabel: "Age of the Universe [Gyr]",
		});
		vrich(g, small ? "Mass" : "Mass / mass today", x - (small ? 34 : 42), b.y + b.h / 2, { size: small ? 10.5 : 12, color: C.muted });
		vrich(g, "Merger tree", x - (small ? 34 : 42), a.y + a.h / 2, { size: small ? 10.5 : 12, color: C.muted });

		// the tree: one ribbon per black hole, as wide as its mass (to the power 1/3)
		const wMax = small ? 13 : 19, pad = (small ? 38 : 46);
		const nL = Math.max(T.hi - T.lo, 1), laneH = Math.min((a.h - pad - 12) / nL, small ? 20 : 30);
		const yMid = a.y + pad + (a.h - pad - 12 - laneH * nL) / 2 - T.lo * laneH;
		const yAt = (k, t) => {
			const q = N[k], y = yMid + q.lane * laneH;
			if (q.p < 0) return y;
			const d = Math.min(0.55, 0.5 * (q.t1 - q.t0)), f = ease((t - (q.t1 - d)) / Math.max(d, 1e-3));
			return f > 0 ? lerp(y, yAt(q.p, t), f) : y;
		};
		const logM = (q, t) => {
			const n = q.m.length, i1 = Math.min(q.i0 + n - 1, ST.length - 1);
			if (t <= ST[q.i0] || n === 1) return q.m[0];
			if (t >= ST[i1]) return q.m[n - 1];
			let i = q.i0; while (i < i1 - 1 && ST[i + 1] <= t) i++;
			return lerp(q.m[i - q.i0], q.m[i - q.i0 + 1], (t - ST[i]) / (ST[i + 1] - ST[i]));
		};
		const half = (m) => Math.max(small ? 0.45 : 0.55, 0.5 * wMax * Math.pow(10, (m - mEnd) / 3));
		g.save(); clipBox(g, a);
		for (let k = N.length - 1; k >= 0; k--) {
			const q = N[k];
			if (q.t0 > tNow) continue;
			const t1 = Math.min(q.t1, tNow), n = Math.max(6, Math.round((t1 - q.t0) * 16)), up = [], dn = [];
			for (let i = 0; i <= n; i++) {                            // the width is measured across the branch
				const t = lerp(q.t0, t1, i / n), e = 0.02, h = half(logM(q, t)), y = yAt(k, t);
				const dx = X(t + e) - X(t - e), dy = yAt(k, Math.min(t + e, q.t1)) - yAt(k, t - e), l = Math.hypot(dx, dy) || 1;
				up.push([X(t) + (h * dy) / l, y - (h * dx) / l]); dn.push([X(t) - (h * dy) / l, y + (h * dx) / l]);
			}
			g.beginPath();
			for (const [px, py] of up) g.lineTo(px, py);
			for (const [px, py] of dn.reverse()) g.lineTo(px, py);
			g.closePath();
			g.fillStyle = k ? C.gold : C.green; g.globalAlpha = k ? 0.85 : 1; g.fill(); g.globalAlpha = 1;
		}
		for (const q of N) {                                        // a ring at each merger with the main black hole
			if (q.p !== 0 || tNow < q.t1 || p >= 1) continue;
			const f = (tNow - q.t1) / 0.7;
			if (f >= 1) continue;
			g.beginPath(); g.arc(X(q.t1), yAt(0, q.t1), 5 + 16 * f, 0, 2 * Math.PI);
			g.strokeStyle = C.gold; g.lineWidth = 1.8; g.globalAlpha = 1 - f; g.stroke(); g.globalAlpha = 1;
		}
		g.restore();
		if (tNow < tEnd) dot(g, X(tNow), yAt(0, tNow), 3.5, "#fff", C.green);

		// where the mass came from
		const Y = (v) => b.y + b.h * (1 - v / 1.12);
		let n = 0;
		while (n < AG.length && AG[n] <= tNow) n++;
		const f = n < AG.length && n > 0 ? (tNow - AG[n - 1]) / (AG[n] - AG[n - 1]) : 0;
		const tip = (arr) => (n < AG.length && n > 0 ? lerp(arr[n - 1], arr[n], f) : arr[Math.max(n - 1, 0)]);
		const area = (lo, hi, loTip, hiTip, color) => {
			g.beginPath();
			for (let i = 0; i < n; i++) g.lineTo(X(AG[i]), Y(hi(i)));
			g.lineTo(X(tNow), Y(hiTip)); g.lineTo(X(tNow), Y(loTip));
			for (let i = n - 1; i >= 0; i--) g.lineTo(X(AG[i]), Y(lo(i)));
			g.closePath(); g.fillStyle = color; g.fill();
		};
		g.save(); clipBox(g, b);
		const A = tip(T.acc), B = tip(T.mrg);
		g.globalAlpha = 0.85;
		area(() => 0, (i) => T.acc[i], 0, A, C.green);
		area((i) => T.acc[i], (i) => T.acc[i] + T.mrg[i], A, A + B, C.gold);
		g.restore();
		const fs = small ? 11.5 : 13.5, aE = span(p, 0.9, 0.98), pc = Math.round(100 * T.share);
		if (aE > 0) {
			rich(g, `${100 - pc}% by accretion`, X(tEnd) - 12, Y(T.acc[T.acc.length - 1] / 2), { size: fs, weight: 700, align: "right", color: "#fff", alpha: aE });
			const i9 = AG.findIndex((t) => t > 0.72 * tEnd), yM = Y(T.acc[i9] + T.mrg[i9] / 2), inside = T.mrg[i9] * b.h / 1.12 > fs * 1.4;
			if (inside) rich(g, `${pc}% by mergers`, X(tEnd) - 12, yM, { size: fs, weight: 700, align: "right", color: "#fff", alpha: aE });
			else rich(g, `${pc < 1 ? "less than 1" : pc}% by mergers`, X(0.35), Y(0.76), { size: fs, weight: 700, color: C.gold, alpha: aE });
		}
		const rx = x + (small ? 10 : 16), ry = a.y + (small ? 16 : 22), big = bigOf(small);
		rich(g, p >= 0.93 ? "today" : `z = ${fmtZ(zOfAge(tNow))}`, rx, ry, { size: big, weight: 700, color: C.ink, halo: true });
		rich(g, `${fmtLog(logM(N[0], tNow))} M_{☉}`, x + w - (small ? 10 : 16), ry, { size: big, weight: 700, color: C.green, align: "right", halo: true });
	});
	const mark = stage.addChoices(trees.map((t) => `10${{ 8: "⁸", 9: "⁹", 10: "¹⁰" }[t.logm]} M☉`), (i) => { cur = i; stage.restart(); }, "Mass today");
	mark(cur);
	return stage;
}

// ------------------------------------------------------------------ 4. the light of the quasars and the mass it leaves
function stageCensus(fig, D) {
	const S = D.soltan, T1 = 13.8, L1 = 7.4, M1 = 9.2, nt = S.t.length, nm = S.tm.length;
	return new Stage(fig, 9, (g, W, H, p, small) => {
		const x = small ? 40 : 58, w = W - x - (small ? 14 : 22), top = small ? 40 : 50, gap = small ? 26 : 34;
		const free = H - top - gap - (small ? 44 : 52);
		const a = { x, w, y: top, h: free * 0.42 }, b = { x, w, y: top + free * 0.42 + gap, h: free * 0.58 };
		const X = (t) => x + (t / T1) * w;
		const YL = (v) => a.y + (1 - v / L1) * a.h, YM = (v) => b.y + (1 - v / M1) * b.h;
		const fs = small ? 11.5 : 13.5, now = lerp(S.t[0], T1, span(p, 0, 0.82)), end = span(p, 0.82, 0.92);
		const ages = [0, 2, 4, 6, 8, 10, 12];
		drawFrame(g, a, {
			small, xt: ages.map((t) => ({ p: X(t), l: "" })), yt: [0, 2, 4, 6].map((v) => ({ p: YL(v), l: String(v) })),
			tt: (small ? [6, 3, 2, 1, 0.5, 0] : [6, 4, 3, 2, 1, 0.5, 0]).map((z) => ({ p: X(ageOfZ(z)), l: String(z) })), topLabel: "Redshift",
		});
		drawFrame(g, b, {
			small, xt: ages.map((t) => ({ p: X(t), l: String(t) })), yt: [0, 2, 4, 6, 8].map((v) => ({ p: YM(v), l: String(v) })),
			xLabel: "Time after the Big Bang [Gyr]",
		});

		const area = (n, xs, ys, Y, box, colour) => {              // what has been emitted, or assembled, so far
			g.beginPath(); g.moveTo(X(xs[0]), Y(0));
			for (let i = 0; i < n; i++) g.lineTo(X(xs[i]), Y(ys[i]));
			g.lineTo(X(xs[n - 1]), Y(0)); g.closePath(); g.fillStyle = colour; g.fill();
		};
		g.save(); clipBox(g, a, X(now));
		g.globalAlpha = 0.32; area(nt, S.t, S.light, YL, a, C.gold); g.globalAlpha = 1;
		path(g, nt, (i) => X(S.t[i]), (i) => YL(S.light[i])); g.strokeStyle = C.gold; g.lineWidth = small ? 2.2 : 2.8; g.stroke();
		g.restore();
		g.save(); clipBox(g, b, X(now));
		g.globalAlpha = 0.15; area(nm, S.tm, S.rho, YM, b, C.green); g.globalAlpha = 1;
		path(g, nm, (i) => X(S.tm[i]), (i) => YM(S.rho[i])); g.strokeStyle = C.green; g.lineWidth = small ? 2.2 : 2.8; g.stroke();
		path(g, nt, (i) => X(S.t[i]), (i) => YM(S.implied[i])); g.strokeStyle = C.gold; g.setLineDash([7, 5]); g.stroke(); g.setLineDash([]);
		g.restore();
		if (end < 1) {
			g.strokeStyle = C.over(0.3 * (1 - end)); g.lineWidth = 1;
			g.beginPath(); g.moveTo(X(now), a.y); g.lineTo(X(now), b.y + b.h); g.stroke();
		}
		dot(g, X(now), YL(interp(S.t, S.light, now)), small ? 3.6 : 4.6, C.gold, "#fff");
		dot(g, X(now), YM(interp(S.t, S.implied, now)), small ? 3.6 : 4.6, C.gold, "#fff");
		dot(g, X(now), YM(interp(S.tm, S.rho, now)), small ? 3.6 : 4.6, C.green, "#fff");

		// each panel says what it shows, in its own empty corner
		rich(g, small ? "Light emitted by quasars" : "Light emitted by all quasars", a.x + a.w - 10, a.y + (small ? 15 : 20), { size: fs + 1, weight: 700, align: "right", color: C.gold });
		rich(g, "10^{41} erg s^{−1} Mpc^{−3}", a.x + a.w - 10, a.y + (small ? 31 : 39), { size: fs - 1, align: "right", color: C.muted });
		rich(g, "Mass in black holes", b.x + 10, b.y + (small ? 15 : 20), { size: fs + 1, weight: 700, color: C.ink });
		rich(g, "10^{5} M_{☉} Mpc^{−3}", b.x + 10, b.y + (small ? 31 : 39), { size: fs - 1, color: C.muted });
		const kx = b.x + b.w - (small ? 148 : 206), ky = b.y + b.h - (small ? 34 : 44), dy = small ? 17 : 21;
		g.lineWidth = small ? 2.2 : 2.8;
		g.strokeStyle = C.green; g.beginPath(); g.moveTo(kx, ky); g.lineTo(kx + 24, ky); g.stroke();
		rich(g, "in the model", kx + 32, ky, { size: fs, weight: 600, color: C.green });
		g.strokeStyle = C.gold; g.setLineDash([7, 5]); g.beginPath(); g.moveTo(kx, ky + dy); g.lineTo(kx + 24, ky + dy); g.stroke(); g.setLineDash([]);
		rich(g, small ? "from the light" : "expected from the light", kx + 32, ky + dy, { size: fs, weight: 600, color: C.gold });
		// what is measured around us
		if (end > 0) {
			const bx = X(T1) - 5, y0 = YM(S.local[0]), y1 = YM(S.local[1]);
			g.globalAlpha = end; g.strokeStyle = C.over(0.55); g.lineWidth = 2;
			g.beginPath(); g.moveTo(bx - 5, y0); g.lineTo(bx + 5, y0); g.moveTo(bx, y0); g.lineTo(bx, y1); g.moveTo(bx - 5, y1); g.lineTo(bx + 5, y1); g.stroke();
			g.globalAlpha = 1;
			rich(g, "measured today", bx - 12, y1 + 2, { size: fs, weight: 600, align: "right", color: C.over(0.65), alpha: end });
		}
	});
}

// ------------------------------------------------------------------ 5. black holes and their hosts
function stageHosts(fig, D) {
	const R = D.hosts, lt = R.t.map(Math.log10), nT = R.t.length, cols = R.t.map((t) => zColour(zOfAge(t)));
	const LT0 = Math.log10(ageOfZ(9)), LT1 = lt[nT - 1];
	const VIEW = [{ x0: 10.7, x1: 15.25, ticks: [11, 12, 13, 14, 15], secs: 13 }, { x0: 9.5, x1: 12.35, ticks: [10, 11, 12], secs: 4 }];
	const Y0 = 5, Y1 = 10.6;
	let view = 0;
	const stage = new Stage(fig, VIEW[0].secs, (g, W, H, p, small) => {
		const v = VIEW[view], halo = view === 0;
		const b = { x: small ? 50 : 70, y: small ? 12 : 14, w: 0, h: 0 };
		b.w = W - b.x - (small ? 12 : 22); b.h = H - b.y - (small ? 44 : 52);
		const X = (m) => b.x + ((m - v.x0) / (v.x1 - v.x0)) * b.w, Y = (m) => b.y + (1 - (m - Y0) / (Y1 - Y0)) * b.h;
		drawFrame(g, b, {
			small, xt: v.ticks.map((e) => ({ p: X(e), l: pow10(e) })),
			yt: [5, 6, 7, 8, 9, 10].map((e) => ({ p: Y(e), l: pow10(e) })),
			xLabel: halo ? "Halo mass [M_{☉}]" : small ? "Stellar mass today [M_{☉}]" : "Stellar mass of the galaxy today [M_{☉}]",
			yLabel: "Black hole mass [M_{☉}]",
		});
		const fs = small ? 11.5 : 13.5, big = bigOf(small), rx = b.x + (small ? 10 : 16), ry = b.y + (small ? 18 : 24);
		const today = (xs, al) => {
			g.globalAlpha = al; g.fillStyle = halo ? C.agn : C.green;
			for (let i = 0; i < xs.length; i++) { g.beginPath(); g.arc(X(xs[i]), Y(R.dots.m[i]), small ? 1.4 : 1.9, 0, 2 * Math.PI); g.fill(); }
			g.globalAlpha = 1;
		};
		g.save(); clipBox(g, b);
		if (!halo) {
			const aM = span(p, 0, 0.25), aO = span(p, 0.4, 0.75), n = R.mstar.length;
			g.beginPath();
			for (let k = 0; k < n; k++) g.lineTo(X(R.mstar[k]), Y(R.p84[k]));
			for (let k = n - 1; k >= 0; k--) g.lineTo(X(R.mstar[k]), Y(R.p16[k]));
			g.closePath(); g.fillStyle = C.green; g.globalAlpha = 0.2 * aM; g.fill();
			path(g, n, (k) => X(R.mstar[k]), (k) => Y(R.p50[k])); g.strokeStyle = C.green; g.lineWidth = small ? 2.2 : 2.8; g.globalAlpha = aM; g.stroke();
			for (let i = 0; i < R.obs.x.length; i++) { g.globalAlpha = 0.75 * aO; dot(g, X(R.obs.x[i]), Y(R.obs.y[i]), small ? 2.6 : 3.4, C.gold, "#fff"); }
			g.restore(); g.globalAlpha = 1;
			const dy = small ? 17 : 21;
			g.globalAlpha = aM; g.strokeStyle = C.green; g.beginPath(); g.moveTo(rx, ry); g.lineTo(rx + 22, ry); g.stroke(); g.globalAlpha = 1;
			rich(g, "the model", rx + 31, ry, { size: fs, weight: 600, color: C.green, alpha: aM });
			g.globalAlpha = aO; dot(g, rx + 11, ry + dy, small ? 3 : 3.8, C.gold, "#fff"); g.globalAlpha = 1;
			rich(g, "observed galaxies", rx + 31, ry + dy, { size: fs, weight: 600, color: C.gold, alpha: aO });
			return;
		}
		const ltNow = lerp(LT0, LT1, span(p, 0, 0.88)), tNow = Math.pow(10, ltNow), aT = span(p, 0.9, 1);
		if (aT > 0) today(R.dots.h, 0.5 * aT);
		// the whole path of every black hole, in the colour of its redshift
		g.lineCap = "round"; g.lineWidth = small ? 1.8 : 2.4;
		const heads = [];
		for (const q of R.tracks) {
			const n = q.m.length;
			if (lt[q.i0] > ltNow) continue;
			let hx = X(q.h[0]), hy = Y(q.m[0]);
			for (let i = 0; i < n - 1 && lt[q.i0 + i] < ltNow; i++) {
				const f = clamp((ltNow - lt[q.i0 + i]) / (lt[q.i0 + i + 1] - lt[q.i0 + i]));
				const nx = X(lerp(q.h[i], q.h[i + 1], f)), ny = Y(lerp(q.m[i], q.m[i + 1], f));
				g.strokeStyle = cols[q.i0 + i + 1];
				g.beginPath(); g.moveTo(hx, hy); g.lineTo(nx, ny); g.stroke();
				hx = nx; hy = ny;
			}
			heads.push([hx, hy]);
		}
		for (const [hx, hy] of heads) dot(g, hx, hy, small ? 3.6 : 4.8, zColour(zOfAge(tNow)), C.ink);
		g.restore();
		rich(g, p >= 0.88 ? "today" : `z = ${fmtZ(zOfAge(tNow))}`, rx, ry, { size: big, weight: 700, color: C.ink });
		rich(g, `${fmtAge(tNow)} after the Big Bang`, rx, ry + big * 0.95, { size: small ? 11 : 13, color: C.muted });
		// key: the redshift colours
		const kw = small ? 120 : 180, kx = b.x + b.w - kw - (small ? 14 : 22), ky = b.y + b.h - (small ? 32 : 40), kh = small ? 8 : 10;
		for (let i = 0; i < kw; i++) { g.fillStyle = zColour((7 * i) / (kw - 1)); g.fillRect(kx + i, ky, 1.5, kh); }
		rich(g, "Redshift", kx + kw / 2, ky - (small ? 10 : 12), { size: fs, align: "center", color: C.muted });
		for (const z of [0, 2, 4, 6]) rich(g, String(z), kx + (z / 7) * kw, ky + kh + (small ? 9 : 11), { size: fs - 1, align: "center", color: C.muted });
		if (aT > 0) {
			g.globalAlpha = 0.6 * aT; dot(g, kx - (small ? 9 : 0) + 5, ky - (small ? 30 : 36), small ? 2 : 2.6, C.agn); g.globalAlpha = 1;
			rich(g, small ? "others today" : "other black holes today", kx - (small ? 9 : 0) + 15, ky - (small ? 30 : 36), { size: fs - (small ? 1 : 0.5), color: C.muted, alpha: aT });
		}
	});
	stage.addChoices(["Halo mass", "Stellar mass"], (i) => { view = i; stage.duration = VIEW[i].secs; stage.restart(); }, "Against");
	return stage;
}

// ------------------------------------------------------------------ start
const BUILDERS = { life: stageLife, analogs: stageAnalogs, density: stageDensity, assembly: stageAssembly, census: stageCensus, hosts: stageHosts };

export async function initStory() {
	const figs = [...document.querySelectorAll("figure.stage[data-story]")];
	if (!figs.length) return;
	let data;
	try {
		const res = await fetch(DATA_URL);
		if (!res.ok) throw new Error(String(res.status));
		data = await res.json();
	} catch (err) {
		for (const f of figs) f.classList.add("stage-failed");
		console.error("BAQARO story data did not load:", err);
		return;
	}
	const stages = {};
	for (const f of figs) {
		const build = BUILDERS[f.dataset.story];
		if (!build) continue;
		try { stages[f.dataset.story] = build(f, data); f.classList.add("stage-ready"); }
		catch (err) { f.classList.add("stage-failed"); console.error("stage", f.dataset.story, err); }
	}
	window.__baqaroStages = stages;         // for tests: seek a stage and look at it
}
