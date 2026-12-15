/**
 * The animated figures of the BAQARO page.
 *
 * Each <figure class="stage" data-story="..."> gets a canvas that draws one
 * result of the model as a short animation, with a play button and a time
 * slider. Nothing here is a video or an image: the page draws the model's own
 * numbers (assets/story/story.json, written by tools/export_baqaro_story.py).
 * The cover is drawn dark; every figure in the body is drawn on the white plate
 * of the model and explorer panels, in their ink and colours.
 *
 * A stage plays once when it scrolls into view and stops when it leaves.
 * Dragging across the figure moves through time; a click plays or pauses.
 * Only the opening moves on by itself (to the next black hole, after a pause).
 * With "reduce motion" set every stage shows its last frame.
 */

// next to this script, and with this script's version (the "?v=" the page adds), so both change together
const DATA_URL = new URL("../story/story.json" + new URL(import.meta.url).search, import.meta.url).href;
const FONT = "Inter, system-ui, -apple-system, sans-serif";

// Two looks. DARK is the cover of the page. LIGHT is every figure in the body: the white
// plate, ink, grid and colours of the model and explorer panels (baqaro-plot.js), so the
// animated figures and the interactive ones read as one set. `C` is the look being drawn.
const DARK = {
	ink: "#eef2e6", muted: "#9aa59a", faint: "rgba(255,255,255,0.07)", axis: "rgba(255,255,255,0.30)",
	green: "#bfe04a", red: "#ff6f5b", blue: "#62b6ff", orange: "#ffa24d", teal: "#45dca8",
	yellow: "#ffd34d", qso: "#ff5f7e", agn: "#c895f6", grey: "rgba(255,255,255,0.34)",
	over: (a) => `rgba(255,255,255,${a})`, halo: "rgba(13,17,20,0.9)", ground: "rgba(15,19,22,0.9)",
	glow: true, box: false,
};
const LIGHT = {
	ink: "#1b1b1b", muted: "#5b6157", faint: "rgba(27,27,27,0.10)", axis: "rgba(27,27,27,0.42)",
	green: "#228833", red: "#EE6677", blue: "#4477AA", orange: "#EE7733", teal: "#228833",
	yellow: "#CCBB44", qso: "#AA3377", agn: "#8a908a", grey: "rgba(27,27,27,0.26)",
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

		dot(g, X(binT(i0)), YM(o.m[0]), 5, C.yellow);
		rich(g, "seed", X(binT(i0)) - 2, YM(o.m[0]) - 15, { size: small ? 11 : 12.5, color: C.yellow, weight: 700, align: "center", halo: true });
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
		const HL = [C.blue, C.orange, C.teal, C.yellow];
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
		for (let i = 0; i < D.quasars.t.length; i++) dot(g, X(D.quasars.t[i]), Y(D.quasars.m[i]), small ? 2.2 : 2.8, C.qso);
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
		g.save(); glow(g, C.qso, 14 * pulse); dot(g, X(s.t_obs), Y(s.logM), (small ? 5 : 6.5) * pulse, C.qso, "#fff"); g.restore();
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

// ------------------------------------------------------------------ 2. quasars across cosmic time
function stageDensity(fig, D) {
	const B = D.density.bins;
	const lt0 = Math.log10(0.62), lt1 = Math.log10(13.787), N0 = -10.4, N1 = -3.5;
	return new Stage(fig, 7, (g, W, H, p, small) => {
		const COL = [C.blue, C.teal, C.orange];
		const b = { x: small ? 50 : 70, y: small ? 46 : 52, w: 0, h: 0 };
		b.w = W - b.x - (small ? 12 : 26); b.h = H - b.y - (small ? 44 : 52);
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
			const ipk = bin.band.hi.indexOf(Math.max(...bin.band.hi));
			const a = span(tNow, bin.band.t[ipk] * 0.9, bin.band.t[ipk] * 1.25);
			if (a > 0) rich(g, `L ~ ${pow10(bin.logL.toFixed(0))} erg/s`, X(3.9), Y(bin.band.hi[ipk]) - (small ? 14 : 17),
				{ size: small ? 11.5 : 13.5, weight: 600, align: "center", color: COL[j], alpha: a });
		});
		if (p < 0.92) {
			g.strokeStyle = C.over(0.22); g.lineWidth = 1;
			g.beginPath(); g.moveTo(xNow, b.y); g.lineTo(xNow, b.y + b.h); g.stroke();
		}
		const rx = b.x + (small ? 10 : 18), ry = b.y + (small ? 18 : 26), big = bigOf(small);
		rich(g, p >= 0.92 ? "today" : `z = ${fmtZ(zOfAge(tNow))}`, rx, ry, { size: big, weight: 700, color: C.ink });
		const ky = ry + big * 0.95 + 2;
		dot(g, rx + 5, ky, 4.5, C.ink);
		rich(g, "BAQARO", rx + 16, ky, { size: small ? 11 : 13, color: C.muted });
		g.fillStyle = C.over(0.3); g.fillRect(rx, ky + (small ? 12 : 14), 11, 9);
		rich(g, "observed", rx + 16, ky + (small ? 17 : 19), { size: small ? 11 : 13, color: C.muted });
	});
}

// ------------------------------------------------------------------ 3. from the first quasars to today
function stageTree(fig, D) {
	const R = D.tree, AG = R.ages, born = R.born;
	const tBorn = AG[born], t6 = AG[R.snap_qso], tEnd = AG[AG.length - 1];
	const M0 = 4, M1 = 11.7;
	const NARROW = [0.2, 0.945], WIDE = [0, tEnd];
	const mMain = (snap) => R.main[snap - born];
	return new Stage(fig, 18, (g, W, H, p, small) => {
		const b = { x: small ? 46 : 70, y: small ? 46 : 52, w: 0, h: 0 };
		b.w = W - b.x - (small ? 12 : 26); b.h = H - b.y - (small ? 44 : 52);
		// three acts: grow to z = 6.1 on the first-billion-years axes, open the axis, run to today
		const zoom = ease(span(p, 0.27, 0.40));
		const lo = lerp(NARROW[0], WIDE[0], zoom), hi = lerp(NARROW[1], WIDE[1], zoom);
		const tNow = p < 0.24 ? lerp(tBorn, t6, p / 0.24) : p < 0.40 ? t6 : lerp(t6, tEnd, span(p, 0.40, 0.96));
		const X = (t) => b.x + ((t - lo) / (hi - lo)) * b.w;
		const Y = (v) => b.y + (1 - (v - M0) / (M1 - M0)) * b.h;
		const xt = [], tt = [];
		for (const t of [0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9]) xt.push({ p: X(t), l: String(t), a: 1 - span(zoom, 0, 0.5) });
		for (const t of [0, 2, 4, 6, 8, 10, 12]) xt.push({ p: X(t), l: String(t), a: span(zoom, 0.5, 1) });
		for (const z of [15, 12, 10, 9, 8, 7]) tt.push({ p: X(ageOfZ(z)), l: String(z), a: 1 - span(zoom, 0, 0.5) });
		for (const z of [6, 3, 2, 1.5, 1, 0.5, 0]) tt.push({ p: X(ageOfZ(z)), l: String(z), a: span(zoom, 0.5, 1) });
		const inside = (t) => t.p >= b.x - 1 && t.p <= b.x + b.w + 1 && t.a > 0.01;
		const xm = [];
		for (const t of [0.25, 0.35, 0.45, 0.55, 0.65, 0.75, 0.85]) xm.push({ p: X(t), a: 1 - span(zoom, 0, 0.5) });
		for (const t of [1, 3, 5, 7, 9, 11, 13]) xm.push({ p: X(t), a: span(zoom, 0.5, 1) });
		drawFrame(g, b, {
			small, xt: xt.filter(inside), tt: tt.filter(inside), xm: xm.filter(inside),
			yt: [4, 6, 8, 10].map((e) => ({ p: Y(e), l: pow10(e) })),
			xLabel: "Age of the Universe [Gyr]", topLabel: "Redshift",
			yLabel: small ? "Mass [M_{☉}]" : "Black hole mass [M_{☉}]",
		});

		g.save(); clipBox(g, b);
		g.globalAlpha = 0.5;
		for (let i = 0; i < D.quasars.t.length; i++) dot(g, X(D.quasars.t[i]), Y(D.quasars.m[i]), lerp(small ? 2.2 : 2.8, 1.6, zoom), C.qso);
		g.globalAlpha = 1;

		// the black holes that merge into it
		const rings = [];
		for (const q of R.partners) {
			const tM = AG[q.merge];
			if (AG[q.s0] > tNow) continue;
			const nShow = q.m.length;
			g.beginPath();
			let last = null;
			for (let i = 0; i < nShow; i++) {
				const t = AG[q.s0 + i];
				if (t > tNow) break;
				g.lineTo(X(t), Y(q.m[i])); last = q.m[i];
			}
			if (last !== null) g.lineTo(X(Math.min(tNow, tM)), Y(last));     // waits at its last mass
			g.strokeStyle = C.orange; g.lineWidth = q.major ? 1.9 : 1.1; g.globalAlpha = q.major ? 0.95 : 0.6;
			g.lineJoin = "round"; g.stroke();
			if (tNow >= tM && last !== null) {
				g.globalAlpha = 0.35; g.lineWidth = 1;
				g.beginPath(); g.moveTo(X(tM), Y(last)); g.lineTo(X(tM), Y(mMain(q.merge))); g.stroke();
				const since = (tNow - tM) / (tEnd - t6);
				if (q.major && since < 0.05) rings.push([X(tM), Y(mMain(q.merge)), since / 0.05]);
			}
			g.globalAlpha = 1;
		}
		// accretion alone, and the black hole itself
		let iNow = born;
		while (iNow < AG.length - 1 && AG[iNow + 1] <= tNow) iNow++;
		const f = iNow < AG.length - 1 ? clamp((tNow - AG[iNow]) / (AG[iNow + 1] - AG[iNow])) : 0;
		const tip = (arr) => (iNow < AG.length - 1 ? lerp(arr[iNow - born], arr[iNow + 1 - born], f) : arr[iNow - born]);
		const trace = (arr) => {
			g.beginPath();
			for (let s = born; s <= iNow; s++) g.lineTo(X(AG[s]), Y(arr[s - born]));
			g.lineTo(X(tNow), Y(tip(arr)));
		};
		if (zoom > 0) {
			trace(R.insitu); g.setLineDash([5, 5]); g.strokeStyle = C.blue; g.lineWidth = 1.4; g.globalAlpha = 0.75 * zoom; g.stroke();
			g.setLineDash([]); g.globalAlpha = 1;
		}
		trace(R.main); g.strokeStyle = C.blue; g.lineWidth = small ? 2.4 : 3; g.lineJoin = "round";
		g.save(); glow(g, C.blue, 10); g.stroke(); g.restore();
		for (const [x, y, a] of rings) {
			g.beginPath(); g.arc(x, y, 6 + 22 * a, 0, 2 * Math.PI);
			g.strokeStyle = C.orange; g.globalAlpha = 1 - a; g.lineWidth = 2; g.stroke(); g.globalAlpha = 1;
		}
		g.restore();
		g.save(); glow(g, C.blue, 12); dot(g, X(tNow), Y(tip(R.main)), 4.5, "#fff", C.blue); g.restore();

		// words, each in its act
		const fs = small ? 11.5 : 13.5;
		const a6 = span(p, 0.22, 0.26) * (1 - span(p, 0.36, 0.40));
		if (a6 > 0) {
			rich(g, "a model quasar at z = 6.1", X(t6) - 14, Y(mMain(R.snap_qso)) + 26, { size: fs, weight: 700, align: "right", color: C.blue, alpha: a6, minX: b.x + 8, halo: true });
			rich(g, `shining at ${fmtLog(R.logL6)} erg/s`, X(t6) - 14, Y(mMain(R.snap_qso)) + 26 + fs * 1.35, { size: fs - 1, align: "right", color: C.blue, alpha: a6, minX: b.x + 8, halo: true });
		}
		const aP = span(tNow, tEnd * 0.5, tEnd * 0.62);   // once the tracks have reached the labels
		if (aP > 0) {
			rich(g, "black holes that merge into it", X(tEnd * 0.42), Y(6.3), { size: fs, weight: 600, color: C.orange, alpha: aP, halo: true });
			rich(g, "by accretion alone", X(tEnd * 0.42), Y(R.insitu[R.insitu.length - 1]) + 16, { size: fs, color: C.blue, alpha: aP * 0.9, halo: true });
		}
		const aE = span(p, 0.96, 1);
		if (aE > 0) {
			const mEndV = R.main[R.main.length - 1];
			rich(g, `today: ${fmtLog(mEndV)} M_{☉}`, X(tEnd) - 12, Y(mEndV) - 22, { size: fs + 1, weight: 700, align: "right", color: C.ink, alpha: aE });
			rich(g, `${Math.round(100 * R.fex)}% of it from mergers`, X(tEnd) - 12, Y(mEndV) - 22 - (fs + 1) * 1.35, { size: fs, align: "right", color: C.orange, weight: 600, alpha: aE });
		}
		const rx = b.x + (small ? 10 : 18), ry = b.y + (small ? 18 : 26), big = bigOf(small);
		rich(g, p >= 0.96 ? "today" : `z = ${fmtZ(zOfAge(tNow))}`, rx, ry, { size: big, weight: 700, color: C.ink });
		rich(g, `${fmtAge(tNow)} after the Big Bang`, rx, ry + big * 0.95, { size: small ? 11 : 13, color: C.muted });
	});
}

// ------------------------------------------------------------------ 4. the Universe today
function stageBhmf(fig, D) {
	const B = D.bhmf, n = B.z.length, LM = B.logm;
	// saved redshifts run from high to low, so time increases with the index
	const lt = B.t.map(Math.log10);
	const X0 = 6.6, X1 = 10.95, P0 = -7.8, P1 = -1.5;
	const GHOST = [6, 4, 2];
	const rowAt = (ltNow) => {
		let i = 0;
		while (i < n - 2 && lt[i + 1] <= ltNow) i++;
		const f = clamp((ltNow - lt[i]) / (lt[i + 1] - lt[i]));
		return LM.map((_, k) => {
			const a = B.phi[i][k], c = B.phi[i + 1][k];
			return a === null || c === null ? (f < 0.5 ? a : c) : lerp(a, c, f);
		});
	};
	return new Stage(fig, 9, (g, W, H, p, small) => {
		const b = { x: small ? 50 : 70, y: small ? 22 : 26, w: 0, h: 0 };
		b.w = W - b.x - (small ? 12 : 26); b.h = H - b.y - (small ? 44 : 52);
		const X = (v) => b.x + ((v - X0) / (X1 - X0)) * b.w;
		const Y = (v) => b.y + (1 - (v - P0) / (P1 - P0)) * b.h;
		drawFrame(g, b, {
			small,
			xt: [7, 8, 9, 10].map((e) => ({ p: X(e), l: pow10(e) })),
			xm: [6, 7, 8, 9, 10].flatMap((e) => [2, 3, 4, 5, 6, 7, 8, 9].map((k) => X(e + Math.log10(k)))),
			yt: [-7, -5, -3].map((e) => ({ p: Y(e), l: pow10(e) })),
			xLabel: "Black hole mass [M_{☉}]",
			yLabel: small ? "Black holes per Mpc^{3}" : "Black holes per Mpc^{3} per dex",
		});
		const ltNow = lerp(lt[0], lt[n - 1], Math.min(1, p / 0.9));
		const tNow = Math.pow(10, ltNow);
		g.save(); clipBox(g, b);
		// the local census
		const aL = 0.35 + 0.65 * span(p, 0.75, 0.9);
		for (const o of B.local) {
			const m = o.x.length;
			if (o.band) {
				g.beginPath();
				for (let i = 0; i < m; i++) g.lineTo(X(o.x[i]), Y(o.hi[i]));
				for (let i = m - 1; i >= 0; i--) g.lineTo(X(o.x[i]), Y(o.lo[i]));
				g.closePath(); g.fillStyle = C.over(1); g.globalAlpha = 0.13 * aL; g.fill();
			} else {
				path(g, m, (i) => X(o.x[i]), (i) => Y(o.hi[i]));
				g.strokeStyle = C.over(1); g.globalAlpha = 0.35 * aL; g.lineWidth = 1.3; g.stroke();
			}
		}
		g.globalAlpha = 1;
		const curve = (row) => path(g, LM.length, (k) => X(LM[k]), (k) => (row[k] === null ? null : Y(row[k])));
		// traces left behind at round redshifts
		for (const zg of GHOST) {
			const tg = Math.log10(ageOfZ(zg));
			if (tg > ltNow) continue;
			const row = rowAt(tg);
			curve(row); g.strokeStyle = C.blue; g.globalAlpha = 0.45; g.lineWidth = 1.4; g.stroke(); g.globalAlpha = 1;
			const k = row.findIndex((v, kk) => v !== null && v < -5.6 && LM[kk] > 6.8);
			if (k > 0) rich(g, `z = ${zg}`, X(LM[k]) - 8, Y(row[k]) + 4, { size: small ? 11 : 12.5, align: "right", color: C.blue, alpha: 0.8 });
		}
		const now = rowAt(ltNow);
		curve(now); g.strokeStyle = C.blue; g.lineWidth = small ? 2.6 : 3.4; g.lineJoin = "round";
		g.save(); glow(g, C.blue, 12); g.stroke(); g.restore();
		g.restore();

		const rx = b.x + b.w - (small ? 10 : 18), ry = b.y + (small ? 18 : 26), big = bigOf(small);
		rich(g, p >= 0.9 ? "today" : `z = ${fmtZ(zOfAge(tNow))}`, rx, ry, { size: big, weight: 700, color: C.ink, align: "right" });
		rich(g, `${fmtAge(tNow)} after the Big Bang`, rx, ry + big * 0.95, { size: small ? 11 : 13, color: C.muted, align: "right" });
		const fs = small ? 11.5 : 13.5;
		rich(g, "BAQARO", X(8.55), Y(-2.15), { size: fs, weight: 700, color: C.blue });
		rich(g, "local estimates", b.x + b.w - (small ? 8 : 12), Y(-3.55), { size: fs, color: C.over(0.7), alpha: aL, align: "right" });
	});
}

// ------------------------------------------------------------------ 5. black holes and their hosts
function stageHosts(fig, D) {
	const R = D.hosts, n = R.z.length, MH = R.mh, MS = R.mstar, nb = MH.length;
	const lt = R.t.map(Math.log10);
	const H0 = 11.5, H1 = 15.3, S0 = 9.5, S1 = 12.45, Y0 = 5.4, Y1 = 10.7;
	const rowAt = (key, ltNow) => {
		let i = 0;
		while (i < n - 2 && lt[i + 1] <= ltNow) i++;
		const f = clamp((ltNow - lt[i]) / (lt[i + 1] - lt[i]));
		return MH.map((_, k) => {
			const a = R[key][i][k], c = R[key][i + 1][k];
			return a === null || c === null ? (f < 0.5 ? a : c) : lerp(a, c, f);
		});
	};
	const ltGhost = Math.log10(ageOfZ(6));
	const ghost = rowAt("p50", ltGhost);
	// two acts: the relation with halo mass from z = 7 to today, then the halo mass read as a stellar mass
	return new Stage(fig, 12, (g, W, H, p, small) => {
		const b = { x: small ? 50 : 70, y: small ? 22 : 26, w: 0, h: 0 };
		b.w = W - b.x - (small ? 12 : 26); b.h = H - b.y - (small ? 44 : 52);
		const zoom = ease(span(p, 0.62, 0.78)), aObs = span(p, 0.78, 0.9);
		const XH = (v) => b.x + ((v - H0) / (H1 - H0)) * b.w;
		const XS = (v) => b.x + ((v - S0) / (S1 - S0)) * b.w;
		const X = (k) => lerp(XH(MH[k]), XS(MS[k]), zoom);
		const Y = (v) => b.y + (1 - (v - Y0) / (Y1 - Y0)) * b.h;
		const xt = [];
		for (const e of [12, 13, 14, 15]) xt.push({ p: XH(e), l: pow10(e), a: 1 - span(zoom, 0, 0.5) });
		for (const e of [10, 11, 12]) xt.push({ p: XS(e), l: pow10(e), a: span(zoom, 0.5, 1) });
		drawFrame(g, b, {
			small, xt: xt.filter((t) => t.a > 0.01),
			yt: [6, 7, 8, 9, 10].map((e) => ({ p: Y(e), l: small && e % 2 ? "" : pow10(e) })),
			yLabel: small ? "Mass [M_{☉}]" : "Black hole mass [M_{☉}]",
		});
		const ls = small ? 11.5 : 13, yl = b.y + b.h + (small ? 33 : 37);
		rich(g, "Host halo mass [M_{☉}]", b.x + b.w / 2, yl, { size: ls, align: "center", color: C.muted, alpha: 1 - span(zoom, 0, 0.5) });
		rich(g, small ? "Host stellar mass [M_{☉}]" : "Stellar mass of the host galaxy [M_{☉}]", b.x + b.w / 2, yl, { size: ls, align: "center", color: C.muted, alpha: span(zoom, 0.5, 1) });

		const ltNow = lerp(lt[0], lt[n - 1], Math.min(1, p / 0.55));
		const tNow = Math.pow(10, ltNow);
		const lo = rowAt("p16", ltNow), md = rowAt("p50", ltNow), hi = rowAt("p84", ltNow);
		g.save(); clipBox(g, b);
		// galaxies with a measured black hole mass
		if (aObs > 0) {
			g.globalAlpha = 0.6 * aObs;
			for (let i = 0; i < R.obs.x.length; i++) dot(g, XS(R.obs.x[i]), Y(R.obs.y[i]), small ? 2.6 : 3.2, C.agn);
			g.globalAlpha = 1;
		}
		// the relation at z = 6, left behind
		if (ltNow > ltGhost && zoom < 1) {
			path(g, nb, X, (k) => (ghost[k] === null ? null : Y(ghost[k])));
			g.strokeStyle = C.blue; g.globalAlpha = 0.5 * (1 - zoom); g.lineWidth = 1.4; g.stroke(); g.globalAlpha = 1;
			let kl = -1;
			for (let k = 0; k < nb; k++) if (ghost[k] !== null) kl = k;
			if (kl > 0) rich(g, "z = 6", X(kl) + 4, Y(ghost[kl]) + 13, { size: small ? 11 : 12.5, color: C.blue, alpha: 0.85 * (1 - zoom) });
		}
		// 16 to 84 per cent of the black holes, and the median
		g.beginPath();
		for (let k = 0; k < nb; k++) if (hi[k] !== null && lo[k] !== null) g.lineTo(X(k), Y(hi[k]));
		for (let k = nb - 1; k >= 0; k--) if (hi[k] !== null && lo[k] !== null) g.lineTo(X(k), Y(lo[k]));
		g.closePath(); g.fillStyle = C.blue; g.globalAlpha = 0.22; g.fill(); g.globalAlpha = 1;
		path(g, nb, X, (k) => (md[k] === null ? null : Y(md[k])));
		g.strokeStyle = C.blue; g.lineWidth = small ? 2.6 : 3.4; g.lineJoin = "round";
		g.save(); glow(g, C.blue, 12); g.stroke(); g.restore();
		g.restore();

		const rx = b.x + (small ? 10 : 18), ry = b.y + (small ? 18 : 26), big = bigOf(small);
		rich(g, p >= 0.55 ? "today" : `z = ${fmtZ(zOfAge(tNow))}`, rx, ry, { size: big, weight: 700, color: C.ink });
		rich(g, `${fmtAge(tNow)} after the Big Bang`, rx, ry + big * 0.95, { size: small ? 11 : 13, color: C.muted });
		// key, in the empty corner
		const fs = small ? 11.5 : 13, kx = b.x + b.w - (small ? 150 : 178), ky = b.y + b.h - (small ? 38 : 44);
		g.fillStyle = C.blue; g.globalAlpha = 0.22; g.fillRect(kx, ky - 6, 22, 12); g.globalAlpha = 1;
		g.strokeStyle = C.blue; g.lineWidth = 2.6; g.beginPath(); g.moveTo(kx, ky); g.lineTo(kx + 22, ky); g.stroke();
		rich(g, "BAQARO", kx + 30, ky, { size: fs, weight: 700, color: C.blue });
		if (aObs > 0) {
			g.globalAlpha = 0.6 * aObs; dot(g, kx + 11, ky + (small ? 17 : 20), 3.2, C.agn); g.globalAlpha = 1;
			rich(g, "observed galaxies", kx + 30, ky + (small ? 17 : 20), { size: fs, color: C.over(0.7), alpha: aObs });
		}
	});
}

// ------------------------------------------------------------------ start
const BUILDERS = { life: stageLife, analogs: stageAnalogs, density: stageDensity, tree: stageTree, bhmf: stageBhmf, hosts: stageHosts };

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
