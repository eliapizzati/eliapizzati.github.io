// Page behaviour for baqaro.html that is not a plot: the chapter bar and
// click-to-enlarge figures. The animated figures are in baqaro-story.js.

function trackNavHeight() {
	const nav = document.querySelector("nav.site");
	if (!nav) return;
	const set = () => document.documentElement.style.setProperty("--nav-h", nav.offsetHeight + "px");
	set();
	window.addEventListener("resize", set);
}

// Highlight the chapter being read. The active chapter is the last one whose
// heading has passed under the sticky bars, which is what a reader expects
// from a "you are here" marker (an IntersectionObserver on the headings alone
// goes blank between them).
function initChapterNav() {
	const bar = document.querySelector(".chapter-nav");
	if (!bar) return;
	const links = [...bar.querySelectorAll("a[href^='#']")];
	const targets = links.map((a) => document.getElementById(a.getAttribute("href").slice(1)));
	let current = -1, queued = false;

	const update = () => {
		queued = false;
		const line = bar.getBoundingClientRect().bottom + 24;
		let idx = -1;
		targets.forEach((t, i) => { if (t && t.getBoundingClientRect().top <= line) idx = i; });
		if (idx === current) return;
		current = idx;
		links.forEach((a, i) => a.classList.toggle("on", i === idx));
		if (idx >= 0 && bar.scrollWidth > bar.clientWidth) {
			const a = links[idx];
			bar.scrollTo({ left: a.offsetLeft - (bar.clientWidth - a.offsetWidth) / 2, behavior: "smooth" });
		}
	};
	const onScroll = () => { if (!queued) { queued = true; requestAnimationFrame(update); } };
	window.addEventListener("scroll", onScroll, { passive: true });
	window.addEventListener("resize", onScroll);
	update();
}

function initLightbox() {
	const imgs = document.querySelectorAll("img[data-zoom]");
	if (!imgs.length || typeof HTMLDialogElement === "undefined") return;

	const dlg = document.createElement("dialog");
	dlg.className = "lightbox";
	const big = document.createElement("img");
	const note = document.createElement("p");
	dlg.append(big, note);
	document.body.append(dlg);
	dlg.addEventListener("click", () => dlg.close());

	for (const img of imgs) {
		img.tabIndex = 0;
		img.setAttribute("role", "button");
		img.setAttribute("aria-label", "Enlarge figure: " + (img.alt || ""));
		const open = () => {
			big.src = img.currentSrc || img.src;
			big.alt = img.alt;
			note.textContent = img.alt;
			dlg.showModal();
		};
		img.addEventListener("click", open);
		img.addEventListener("keydown", (e) => {
			if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(); }
		});
	}
}

/**
 * Jumps inside the page stop at the title of their section.
 *
 * The plots are built when they come near the screen, so the page above a title can
 * still grow after the browser has chosen where to stop, and the title then ends up
 * far down the screen. The jump is repeated each time the page changes height, for a
 * few seconds, and given up as soon as the visitor scrolls, touches or types.
 */
let endJump = () => {};
function jumpTo(el) {
	endJump();
	const page = document.querySelector(".prose");
	const stops = ["wheel", "touchstart", "pointerdown", "keydown"];
	const ro = new ResizeObserver(() => el.scrollIntoView({ block: "start" }));
	const timer = setTimeout(() => endJump(), 6000);
	endJump = () => {
		ro.disconnect();
		clearTimeout(timer);
		stops.forEach((s) => window.removeEventListener(s, endJump));
		endJump = () => {};
	};
	stops.forEach((s) => window.addEventListener(s, endJump, { passive: true }));
	ro.observe(page);          // also fires once now, which starts the jump
}

function initJumps() {
	const target = (hash) => (hash.length > 1 ? document.getElementById(decodeURIComponent(hash.slice(1))) : null);
	document.querySelectorAll(".prose a[href^='#'], .stage-header a[href^='#']").forEach((a) => {
		a.addEventListener("click", () => {
			const el = target(a.getAttribute("href"));
			if (el) jumpTo(el);
		});
	});
	const el = target(location.hash);
	if (el) jumpTo(el);
}

/** The observable cards above the explorer: a click selects that statistic in it. */
function initObservableCards() {
	document.querySelectorAll("[data-goto-panel]").forEach((card) => {
		card.addEventListener("click", () => {
			const tab = document.querySelector(`.explorer-tabs button[data-panel="${card.dataset.gotoPanel}"]`);
			if (!tab) return;
			tab.click();
			jumpTo(tab.closest(".explorer"));
		});
	});
}

export function initPage() {
	trackNavHeight();
	initChapterNav();
	initLightbox();
	initObservableCards();
	initJumps();
}
