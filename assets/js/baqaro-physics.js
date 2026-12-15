/**
 * The model's three ingredients, in closed form.
 *
 * These panels do not use the emulator at all. Accretion, seeding and
 * variability are each two lines of arithmetic in BAQARO, and showing them
 * directly is the difference between "here is a fit" and "here is why the fit
 * looks like that". Every formula below is the one the forward model uses.
 */

// ---------------------------------------------------------------------------
// 1. Accretion: the distribution of eta_acc = Mdot_BH,acc / Mdot_Edd
//    (a dimensionless accretion rate, NOT the Eddington ratio L/L_Edd)
//
//     mu    = eta_0 + eta_evol * log10(sSAR_cold)
//     sigma = sigma_0                              (independent of everything)
//     log10(eta) ~ Normal(mu, sigma)
//
// So the model's central claim about accretion is a STRAIGHT LINE in
// log(eta)-log(sSAR) with constant scatter: eta_0 sets its height, eta_evol
// its slope, sigma_0 its width.
// ---------------------------------------------------------------------------

export function erdfRelation(theta, xs) {
	const [eta0, etaEvol, sigma0] = theta;
	const mu = new Float64Array(xs.length);
	const lo1 = new Float64Array(xs.length), hi1 = new Float64Array(xs.length);
	const lo2 = new Float64Array(xs.length), hi2 = new Float64Array(xs.length);
	for (let j = 0; j < xs.length; j++) {
		mu[j] = eta0 + etaEvol * xs[j];
		lo1[j] = mu[j] - sigma0; hi1[j] = mu[j] + sigma0;
		lo2[j] = mu[j] - 2 * sigma0; hi2[j] = mu[j] + 2 * sigma0;
	}
	return { mu, lo1, hi1, lo2, hi2 };
}

/** The lognormal itself, at one value of the cold specific accretion rate. */
export function erdfPdf(theta, logSSAR, xs) {
	const [eta0, etaEvol, sigma0] = theta;
	const mu = eta0 + etaEvol * logSSAR;
	const norm = 1 / (sigma0 * Math.sqrt(2 * Math.PI));
	const y = new Float64Array(xs.length);
	for (let j = 0; j < xs.length; j++) {
		const t = (xs[j] - mu) / sigma0;
		y[j] = norm * Math.exp(-0.5 * t * t);
	}
	return { y, mu };
}

// ---------------------------------------------------------------------------
// 2. Seeding:  M_BH = M_halo * 10^(log_f_seed + Normal(0, sigma_seed))
//
// A straight line of slope 1 in log-log, with a fixed vertical scatter. Both
// seed parameters are pure offsets here, which is exactly why they are the
// hardest pair to constrain from the luminosity function alone.
// ---------------------------------------------------------------------------

export function seedRelation(theta, logMhalo) {
	const logF = theta[4], sigmaSeed = theta[5];
	const med = new Float64Array(logMhalo.length);
	const lo1 = new Float64Array(logMhalo.length), hi1 = new Float64Array(logMhalo.length);
	const lo2 = new Float64Array(logMhalo.length), hi2 = new Float64Array(logMhalo.length);
	for (let j = 0; j < logMhalo.length; j++) {
		med[j] = logMhalo[j] + logF;
		lo1[j] = med[j] - sigmaSeed; hi1[j] = med[j] + sigmaSeed;
		lo2[j] = med[j] - 2 * sigmaSeed; hi2[j] = med[j] + 2 * sigmaSeed;
	}
	return { med, lo1, hi1, lo2, hi2 };
}

/** Distribution of seed masses for a fixed halo mass. */
export function seedPdf(theta, logMhalo, xs) {
	const mu = logMhalo + theta[4], s = Math.max(theta[5], 1e-6);
	const norm = 1 / (s * Math.sqrt(2 * Math.PI));
	const y = new Float64Array(xs.length);
	for (let j = 0; j < xs.length; j++) {
		const t = (xs[j] - mu) / s;
		y[j] = norm * Math.exp(-0.5 * t * t);
	}
	return { y, mu };
}

// ---------------------------------------------------------------------------
// 3. Variability: what the coherence time does to a light curve
//
// In BAQARO one accretion sub-step IS one coherence time: the accretion rate
// is redrawn from the same lognormal every tau = 10^(logtcoherence - 6) Myr
// and held constant in between. So a light curve in log(eta) is a block
// process -- piecewise constant, block length tau, each block an independent
// Normal(mu, sigma_0) draw.
//
// The realisation uses a FIXED noise field (a deterministic hash, not
// Math.random), so moving a slider changes the STRUCTURE of the light curve
// and never the luck of the draw. Without that, every parameter change
// reshuffles the noise and nothing is comparable.
// ---------------------------------------------------------------------------

/** Deterministic standard normal from an integer index (hash + Box-Muller). */
function gaussAt(i, seed = 1) {
	const hash = (n) => {
		n = Math.imul(n ^ (n >>> 16), 2246822507);
		n = Math.imul(n ^ (n >>> 13), 3266489909);
		return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
	};
	const u1 = Math.max(hash(i * 2 + seed * 1013), 1e-12);
	const u2 = hash(i * 2 + 1 + seed * 1013);
	return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

/** The fine time step of the noise field [Myr]: 2 kyr, under every coherence
 *  time the sliders reach (10 kyr). Shared by the step model and the DRW. */
const NOISE_DT = 0.002;

/**
 * White noise on a FIXED fine time grid, with its running sum: w[k] belongs to
 * the moment k * NOISE_DT. Both lightcurve models are built from this one
 * field, so each draw belongs to a moment of time whatever the coherence time
 * is, and the tau slider changes how long the accretion rate remembers, never
 * which stretch of history was lucky. Cached, because every panel of one
 * redraw asks for the same field.
 */
const noiseCache = new Map();
function noiseField(windowMyr, seed) {
	const K = Math.ceil(windowMyr / NOISE_DT);
	const key = `${seed}:${K}`;
	let f = noiseCache.get(key);
	if (!f) {
		const w = new Float64Array(K + 1), sum = new Float64Array(K + 2);
		for (let k = 0; k <= K; k++) { w[k] = gaussAt(k, seed); sum[k + 1] = sum[k] + w[k]; }
		f = { K, w, sum };
		if (noiseCache.size >= 6) noiseCache.delete(noiseCache.keys().next().value);
		noiseCache.set(key, f);
	}
	return f;
}

/**
 * Which clock the random history is tied to. Both lightcurve models (the
 * steps and the damped random walk) always share ONE history; this decides
 * what the tau slider does to it.
 *
 *   "tau"  : the history is fixed in units of the coherence time. Step b always
 *            gets draw number b, so tau stretches or squeezes the same sequence
 *            of bursts across the window. This is the mode in use.
 *   "time" : the history is fixed in time (noiseField above). tau changes how
 *            long the rate remembers, in place. The damped random walk had this
 *            from the first version of its panel.
 *
 * Mixing the two (steps on "tau", walk on "time") is what made the two panels
 * answer the same slider in two different ways.
 */
const NOISE_CLOCK = "tau";

/**
 * The history on the "tau" clock: one standard normal per coherence block,
 * z[b] = gaussAt(b, seed), and the SAME history at a finer grain for the walk.
 *
 * z[b] is read as the increment of a Brownian path over block b. Each level
 * splits every interval in two (left = half + s xi, right = half - s xi, with
 * a new normal xi and s chosen so the halves are independent with half the
 * variance): the path gets finer, its increments over the blocks stay exactly
 * z[b]. After L levels a block holds 2^L fine steps. L only sets how finely
 * the walk is drawn (at least 8 steps per block, about 8000 across the
 * window), so sliding tau never swaps the history, it only resolves it more.
 *
 * Returns z, and w = [start, fine draws...] as unit normals for the walk's
 * update (w[k] drives the step that ends at k * dt), with K steps of dt Myr.
 * Levels use seeds 1000 apart: gaussAt seeds are shifted windows of one
 * sequence (1013 indices per unit of seed), far more than a level ever reads.
 */
const tauNoiseCache = new Map();
function tauNoise(tauMyr, windowMyr, seed) {
	const nBlocks = Math.max(1, Math.ceil(windowMyr / tauMyr));
	const L = Math.max(3, Math.min(12, Math.ceil(Math.log2(8000 / nBlocks))));
	const key = `${seed}:${nBlocks}:${L}`;
	let f = tauNoiseCache.get(key);
	if (!f) {
		const z = new Float64Array(nBlocks);
		for (let b = 0; b < nBlocks; b++) z[b] = gaussAt(b, seed);
		let inc = z, v = 1;
		for (let l = 1; l <= L; l++) {
			const next = new Float64Array(inc.length * 2);
			const s = Math.sqrt(v) / 2, levelSeed = seed + 1000 * l;
			for (let i = 0; i < inc.length; i++) {
				const xi = gaussAt(i, levelSeed);
				next[2 * i] = inc[i] / 2 + s * xi;
				next[2 * i + 1] = inc[i] / 2 - s * xi;
			}
			inc = next;
			v /= 2;
		}
		const K = inc.length, norm = 1 / Math.sqrt(v);
		const w = new Float64Array(K + 1);
		// Where the walk starts: a draw of its own. It must not be z[0]: a start
		// tied to the first block's noise makes the walk too wide for its first
		// coherence time (+8 % mean growth at tau = 20 Myr over 3000 histories).
		// For the page's seed (LC_SEED in baqaro-explorer.js) this draw is +2.0,
		// next to the step model's first draw (+1.6): the seed was searched for
		// with that condition, so the two panels open at about the same level.
		// For any other seed it is just a draw.
		w[0] = gaussAt(0, seed + 50067);
		for (let k = 0; k < K; k++) w[k + 1] = inc[k] * norm;
		f = { z, w, K, perBlock: 1 << L };
		if (tauNoiseCache.size >= 6) tauNoiseCache.delete(tauNoiseCache.keys().next().value);
		tauNoiseCache.set(key, f);
	}
	return { ...f, dt: tauMyr / f.perBlock };
}

/**
 * The standard-normal draw of every coherence block in the window.
 *
 * "tau" clock: draw number b for block b (see NOISE_CLOCK).
 * "time" clock: block b spans [b tau, (b+1) tau); its draw is the fine noise
 * summed over that stretch and divided by sqrt(count): exactly N(0, 1), and
 * independent from block to block because the stretches do not overlap.
 */
function blockDraws(tauMyr, windowMyr, seed) {
	if (NOISE_CLOCK === "tau") return tauNoise(tauMyr, windowMyr, seed).z;
	const { K, sum } = noiseField(windowMyr, seed);
	const nBlocks = Math.max(1, Math.ceil(windowMyr / tauMyr));
	const z = new Float64Array(nBlocks);
	for (let b = 0; b < nBlocks; b++) {
		const i0 = Math.min(K, Math.round((b * tauMyr) / NOISE_DT));
		const i1 = Math.min(K + 1, Math.max(i0 + 1, Math.round(((b + 1) * tauMyr) / NOISE_DT)));
		z[b] = (sum[i1] - sum[i0]) / Math.sqrt(i1 - i0);
	}
	return z;
}

/**
 * A light curve in log10(eta) over `windowMyr`, sampled on `n` points.
 *
 * `logSSAR` fixes the mean through the ERDF relation; tau and sigma_0 come
 * from the parameter vector.
 */
export function lightcurve(theta, { windowMyr = 200, n = 900, logSSAR = 0.4, seed = 1 } = {}) {
	const [eta0, etaEvol, sigma0, logTau] = theta;
	const mu = eta0 + etaEvol * logSSAR;
	const tauMyr = Math.pow(10, logTau - 6);          // yr -> Myr
	const tauB = Math.max(tauMyr, windowMyr / MAX_BLOCKS);
	const z = blockDraws(tauB, windowMyr, seed);
	const t = new Float64Array(n), y = new Float64Array(n);
	for (let j = 0; j < n; j++) {
		t[j] = (j / (n - 1)) * windowMyr;
		const block = Math.min(Math.floor(t[j] / tauB), z.length - 1);
		y[j] = mu + sigma0 * z[block];
	}
	return { t, y, tauMyr, mu, nBlocks: windowMyr / tauMyr };
}

/** Blocks are capped so a very short coherence time cannot lock up the page
 *  (the sliders stop at 10 kyr, where the cap is far from binding). */
const MAX_BLOCKS = 250000;

/**
 * Time-averaged accretion rate up to each plotted time, log10.
 *
 * This is the quantity that actually builds black hole mass, and it has to be
 * averaged over the blocks that ELAPSED, not over the points that happen to be
 * plotted. Averaging over plotted points instead makes the convergence
 * saturate at the sample count, which inverts the very effect the panel exists
 * to show: with a short coherence time the mean settles almost immediately,
 * and with a long one it is still wandering after 200 Myr.
 */
export function runningMean(theta, { windowMyr = 200, n = 900, logSSAR = 0.4, seed = 1 } = {}) {
	const [eta0, etaEvol, sigma0, logTau] = theta;
	const mu = eta0 + etaEvol * logSSAR;
	const tauMyr = Math.max(Math.pow(10, logTau - 6), windowMyr / MAX_BLOCKS);
	const z = blockDraws(tauMyr, windowMyr, seed);
	const nBlocks = z.length;

	// one pass over the blocks, accumulating the running sum of linear eta
	const cum = new Float64Array(nBlocks + 1);
	for (let b = 0; b < nBlocks; b++) {
		cum[b + 1] = cum[b] + Math.pow(10, mu + sigma0 * z[b]);
	}

	const out = new Float64Array(n);
	for (let j = 0; j < n; j++) {
		const time = (j / (n - 1)) * windowMyr;
		const whole = Math.min(Math.floor(time / tauMyr), nBlocks);
		const frac = Math.min(time / tauMyr - whole, 1);
		const elapsed = whole + frac;
		if (elapsed <= 0) { out[j] = mu + sigma0 * z[0]; continue; }
		const partial = frac > 0 && whole < nBlocks
			? frac * Math.pow(10, mu + sigma0 * z[whole]) : 0;
		out[j] = Math.log10((cum[whole] + partial) / elapsed);
	}
	return out;
}

/**
 * Eddington ratio from the dimensionless accretion rate.
 *
 * eta_acc is Mdot/Mdot_Edd; lambda_Edd is L/L_Edd. They are NOT the same,
 * because the radiative efficiency depends on the accretion rate:
 *
 *     L = eps(eta) Mdot c^2,   L_Edd = eps_base Mdot_Edd c^2
 *     => lambda_Edd = eta * eps(eta) / eps_base
 *
 * with the Madau et al. (2014) Eq. 2 fit used by the model
 * (bh_accretion_fast.py, _MA/_MB/_MC). The eta cancels, leaving the
 * expression below.
 *
 * `adafEtaCrit` > 0 switches on the radiatively inefficient regime (Habouzit
 * et al. 2022, after Churazov et al. 2005): below eta_crit the luminosity drops
 * by a further eta / eta_crit. The published model has eta_crit = 0.03
 * (ADAF_ETA_CRIT) in the LIGHT only: the energy that is not radiated leaves in
 * an outflow, so the mass growth is the one without the regime. The page
 * therefore passes ADAF_ETA_CRIT to lambdaEdd and nothing to the growth rates.
 */
/** eta_crit of the published model's radiatively inefficient regime. */
export const ADAF_ETA_CRIT = 0.03;
const MA = 1.8260922439282448, MB = 0.7586284639465684, MC = 0.01611606486191978;
export function lambdaEdd(eta, adafEtaCrit = 0) {
	if (!(eta > 0)) return 0;
	const lam = MA * (0.985 / (1.6 / eta + MB) + 0.015 / (1.6 / eta + MC));
	return adafEtaCrit > 0 ? lam * Math.min(1, eta / adafEtaCrit) : lam;
}

/** Radiative efficiency at this accretion rate (Madau+ 2014, eps_base = 0.1).
 *  With `adafEtaCrit` > 0 it is the efficiency of the light; the published
 *  model's mass budget uses it at 0 (see lambdaEdd). */
export function radEfficiency(eta, adafEtaCrit = 0) {
	return eta > 0 ? 0.1 * lambdaEdd(eta, adafEtaCrit) / eta : 0.1;
}

/**
 * Mass growth along a light curve, as log10(M / M_start).
 *
 * The model grows a black hole at
 *     dlnM/dt = eta_acc (1 - eps(eta)) / t_Sal0,
 * with 1/t_Sal0 = inv_t_Edd_Gyr / eps_base ~= 22.18 per Gyr (the constant that
 * sets the Salpeter time; see bh_accretion_fast.py). Integrating the SAME
 * realisation the light curve draws is the point: the mass a black hole ends
 * with is the accumulated accretion rate, not the average one.
 *
 * `steady` integrates instead at a constant eta, which is what the long-run
 * average would give: the gap between the two is the luck of the draw.
 */
const INV_TSAL_PER_MYR = 22.18 / 1000;
/** d(lnM)/dt in 1/Myr at this accretion rate — shared by every growth track. */
export const growthRatePerMyr = (eta, adafEtaCrit = 0) =>
	eta * (1 - radEfficiency(eta, adafEtaCrit)) * INV_TSAL_PER_MYR;

/**
 * The expected growth rate E[dlnM/dt] over the lognormal ERDF, in 1/Myr: the
 * slope of the AVERAGE black hole's log-mass, which every walk follows on
 * average whatever its coherence time. The rate at the mean eta is 1.6% lower
 * at the best fit, because (1 - eps) is not constant in eta.
 */
export function meanGrowthRatePerMyr(mu, sigma, adafEtaCrit = 0) {
	let s = 0, w = 0;
	for (let i = -400; i <= 400; i++) {        // -8 to 8 sigma
		const z = i / 50, p = Math.exp(-0.5 * z * z);
		s += p * growthRatePerMyr(Math.pow(10, mu + sigma * z), adafEtaCrit);
		w += p;
	}
	return s / w;
}

export function growthTrack(theta, { windowMyr = 100, n = 900, logSSAR = 0.4, seed = 1,
		steadyEta = null } = {}) {
	const lc = lightcurve(theta, { windowMyr, n, logSSAR, seed });
	const out = new Float64Array(n);
	const rate = growthRatePerMyr;

	if (steadyEta !== null) {
		const r = rate(steadyEta);
		for (let j = 0; j < n; j++) out[j] = (r * lc.t[j]) / Math.LN10;
		return { t: lc.t, y: out, lc };
	}

	// Integrate over the coherence blocks that ELAPSED, not the points that
	// happen to be plotted -- the same trap runningMean documents. Summing the
	// 900 displayed samples caps the number of independent draws at the pixel
	// count, so at short tau the track kept a ~6x too-large scatter around the
	// average-rate line instead of self-averaging onto it (variance ~ tau).
	const [eta0, etaEvol, sigma0, logTau] = theta;
	const mu = eta0 + etaEvol * logSSAR;
	const tauMyr = Math.max(Math.pow(10, logTau - 6), windowMyr / MAX_BLOCKS);
	const z = blockDraws(tauMyr, windowMyr, seed);
	const nBlocks = z.length;

	const cum = new Float64Array(nBlocks + 1);   // ln-growth after each block
	for (let b = 0; b < nBlocks; b++) {
		cum[b + 1] = cum[b] + rate(Math.pow(10, mu + sigma0 * z[b])) * tauMyr;
	}
	for (let j = 0; j < n; j++) {
		const whole = Math.min(Math.floor(lc.t[j] / tauMyr), nBlocks);
		const frac = Math.max(0, Math.min(lc.t[j] / tauMyr - whole, 1));
		const partial = whole < nBlocks
			? frac * tauMyr * rate(Math.pow(10, mu + sigma0 * z[whole])) : 0;
		out[j] = (cum[whole] + partial) / Math.LN10;   // ln -> log10
	}
	return { t: lc.t, y: out, lc };
}

// ---------------------------------------------------------------------------
// 4. The same variability as a real damped random walk
//
// The block process above is the model's own variability: cheap enough to run
// over two billion halos, but piecewise-constant. When individual lightcurves
// are the point (feeding radiative transfer of quasar proximity zones —
// Pizzati et al., in prep.), the blocks are replaced by a damped random walk:
// an Ornstein-Uhlenbeck process in log10(eta) whose stationary marginal is the
// SAME lognormal ERDF and whose memory is the SAME coherence time. The
// discrete update below is exact for the OU process at any dt
// (drw_lightcurves.py in the model repository):
//
//     x_{k+1} = mu + rho (x_k - mu) + sigma sqrt(1 - rho^2) g_k,
//     rho = exp(-dt / tau_drw)
//
// One subtlety is inherited from the paper: the OU carries more integrated
// correlation than a block process of the same tau (a factor 2 in log space;
// R(sigma) after the exponential map to eta), so a DRW at the raw tau would
// grow slightly fatter bright tails. Setting tau_drw = tau / R(sigma)
// (0.711 tau at the best-fit sigma) makes the walk bank the same integrated
// variability -- and therefore build the same black hole masses -- as the
// block model it replaces, and the growth panel is comparable to the block
// one above it because of it.
//
// The factor is FROZEN at the best-fit sigma here, as it is in the model's
// own DRW lightcurves. Evaluating R at the slider's sigma made the sigma
// slider move the damping time (0.53 tau at sigma 0.2, 2.1 tau at sigma 1)
// and, through the fine step, re-draw the noise field, so a wider scatter
// looked like a slower and different walk. With the factor fixed, sigma only
// scales the same walk about its mean, which is what the slider means.
// ---------------------------------------------------------------------------

/** OU/block integrated-autocovariance ratio in eta-space (DRW_DELTA_T_TAU.md). */
export function areaRatioR(sigma) {
	const v = Math.pow(sigma * Math.LN10, 2);
	if (v < 1e-12) return 2;
	let sum = 0, term = 1;                       // term = v^k / k!
	for (let k = 1; k < 80; k++) {
		term *= v / k;
		sum += term / k;
	}
	return (2 * sum) / Math.expm1(v);
}

/**
 * One DRW realisation and everything the panels need from it, in one pass:
 * log10(eta) at the plotted times, the running time-average of eta, and the
 * accumulated mass growth (log10 M/M_start). The white-noise field is the same
 * deterministic hash as the block model, indexed by fine step.
 *
 * On the "tau" clock (NOISE_CLOCK, the present choice) the walk reads the
 * refined history of tauNoise: its fine step is tau / 2^L and its draws are
 * the block model's own draws split finer, so tau stretches the same walk as
 * it stretches the steps, with no change of behaviour anywhere on the slider.
 * What follows describes the "time" clock, kept as the alternative.
 *
 * The fine step is FIXED (DRW_DT), so each draw belongs to one moment of time
 * and a slider changes the walk's memory, never the luck of the draw. It used
 * to be tau/8 below tau ~ 1 Myr: the draws then rescaled with tau, so the tau
 * slider only stretched the same curve sideways until the step stopped
 * shrinking, where the behaviour changed abruptly. The update is the exact OU
 * transition at any step, so DRW_DT only has to resolve the plot and the
 * growth integral; 2 kyr is under the damping time across the whole slider
 * range (7 kyr at its 10 kyr floor). Integrating on this grid rather than over
 * plotted points avoids the pixel-capped-draws trap documented at runningMean.
 *
 * `adafEtaCrit` grows the mass with the ADAF efficiency (see lambdaEdd);
 * pass the same value to lambdaEdd for the matching light.
 */
/** sigma_acc of the best fit: the one place the DRW calibration is evaluated. */
const SIGMA_FIDUCIAL = 0.496464;
/** tau_drw / tau, the model's own value (1 / R at the best-fit sigma). */
export const TAU_DRW_SCALE = 1 / areaRatioR(SIGMA_FIDUCIAL);
/** The walk's fine step [Myr]; see above for why it must not depend on tau.
 *  It is the step of the shared noise field, so the walk and the step model
 *  are driven by the same draws at the same times. */
const DRW_DT = NOISE_DT;

export function drwTrack(theta, { windowMyr = 100, n = 900, logSSAR = 0.4, seed = 1,
		adafEtaCrit = 0 } = {}) {
	const [eta0, etaEvol, sigma0, logTau] = theta;
	const mu = eta0 + etaEvol * logSSAR;
	const tauDrw = Math.pow(10, logTau - 6) * TAU_DRW_SCALE;
	const tauMyr = Math.max(Math.pow(10, logTau - 6), windowMyr / MAX_BLOCKS);
	const { K, w, dt } = NOISE_CLOCK === "tau"
		? tauNoise(tauMyr, windowMyr, seed)
		: { ...noiseField(windowMyr, seed), dt: DRW_DT };
	const rho = Math.exp(-dt / tauDrw);
	const innov = sigma0 * Math.sqrt(Math.max(0, 1 - rho * rho));

	const x = new Float64Array(K + 1);
	const cumEta = new Float64Array(K + 2);      // integral of eta dt up to node k
	const cumG = new Float64Array(K + 2);        // integral of dlnM/dt up to node k
	let xk = mu + sigma0 * w[0];                 // stationary start
	for (let k = 0; k <= K; k++) {
		if (k > 0) xk = mu + rho * (xk - mu) + innov * w[k];
		x[k] = xk;
		const eta = Math.pow(10, xk);
		cumEta[k + 1] = cumEta[k] + eta * dt;
		cumG[k + 1] = cumG[k] + growthRatePerMyr(eta, adafEtaCrit) * dt;
	}

	const t = new Float64Array(n), y = new Float64Array(n);
	const mean = new Float64Array(n), growth = new Float64Array(n);
	for (let j = 0; j < n; j++) {
		t[j] = (j / (n - 1)) * windowMyr;
		const pos = t[j] / dt;
		const whole = Math.min(Math.floor(pos), K);
		const frac = Math.min(pos - whole, 1);
		y[j] = x[Math.min(Math.round(pos), K)];
		const etaW = Math.pow(10, x[whole]);
		const elapsed = (whole + frac) * dt;
		mean[j] = elapsed > 0
			? Math.log10((cumEta[whole] + frac * etaW * dt) / elapsed)
			: x[0];
		growth[j] = (cumG[whole] + frac * growthRatePerMyr(etaW, adafEtaCrit) * dt) / Math.LN10;
	}
	return { t, y, mean, growth, mu, tauDrwMyr: tauDrw };
}
