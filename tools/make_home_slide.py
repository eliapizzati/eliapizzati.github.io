#!/usr/bin/env python3
"""Pictures of the home page that are not the research figures: the cover art and the BAQARO figure.

    python3 tools/make_home_slide.py cover
        thesis_webpage/cover_image.jpg  ->  images/home_cover.webp
    python3 tools/make_home_slide.py lightcurve --fonts <dir with Inter.ttf, Inter-Bold.ttf>
        tools/home_lightcurve.json      ->  images/home_lightcurve.svg, images/home_lightcurve_small.svg (phones)
    python3 tools/make_home_slide.py snapshot --slab slab.npz
        a slab of the simulation        ->  images/home_snapshot.webp

The middle part of the BAQARO figure, the merger trees, is drawn in the page (_includes/home_baqaro_figure.html).

home_lightcurve.json holds one black hole of the published model (thinned for drawing): luminosity in
log10 erg/s, mass in log10 Msun, time in Gyr. The mass is drawn as its Eddington luminosity, so the red
line is also the Eddington limit of the green one. slab.npz holds the z = 0 subhaloes of FLAMINGO-10k in
a 40 Mpc slab: p (n, 3) comoving Mpc, m (n,) any mass unit.
"""
import argparse
import json
import os

import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
IMG = os.path.join(ROOT, "images")
NAVY, LUM, MASS, SEED, INK = "#15263d", "#3c7d3a", "#c9392c", "#dd8a2e", "#1b1b1b"
SNAP_COLOURS = ["#0b1533", "#16265a", "#24397a", "#4d5878", "#8d8463", "#cfa640", "#f6d774", "#fffbe6"]


def cover(_):
    out = os.path.join(IMG, "home_cover.webp")
    Image.open(os.path.join(ROOT, "thesis_webpage", "cover_image.jpg")).convert("RGB").save(out, quality=80, method=6)
    print(out, os.path.getsize(out) // 1024, "kB")


def lightcurve(opt):
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.patheffects as pe
    import matplotlib.pyplot as plt
    import matplotlib.ticker as mt
    from matplotlib import font_manager
    from matplotlib.patches import ConnectionPatch, Rectangle
    for f in ("Inter.ttf", "Inter-Bold.ttf"):
        font_manager.fontManager.addfont(os.path.join(opt.fonts, f))
    with open(os.path.join(ROOT, "tools", "home_lightcurve.json")) as f:
        d = {k: np.array(v) if isinstance(v, list) else v for k, v in json.load(f).items()}

    def decade(v, _):
        n = int(round(np.log10(v)))
        return rf"$\mathregular{{10^{{{n}}}}}$" if n % 2 == 0 else ""

    def minor():
        return mt.LogLocator(base=10, subs=np.arange(2, 10) * 1.0, numticks=30)

    def draw(name, size, fs):
        plt.rcParams.update({"font.family": "Inter", "mathtext.fontset": "custom", "mathtext.rm": "Inter", "mathtext.it": "Inter",
                             "mathtext.default": "regular", "font.size": fs, "axes.linewidth": 1.3, "svg.fonttype": "path"})
        bold = dict(family="Inter Bold", fontsize=fs * 1.12, zorder=6, path_effects=[pe.withStroke(linewidth=5, foreground="w")])
        fig = plt.figure(figsize=size)
        ax = fig.add_axes([0.135, 0.115, 0.735, 0.765] if size[1] > 5 else [0.135, 0.185, 0.735, 0.62])
        edd = d["log_mass"] + d["log_ledd_per_msun"]
        lo, hi = edd[0] - 0.6, edd[-1] + 1.9
        t, lum = d["lum_t_small"], d["log_lum_small"]
        ax.plot(t, 10 ** np.maximum(lum, lo - 1), color=LUM, lw=0.8, zorder=2, solid_joinstyle="round")
        ax.plot(d["mass_t"], 10 ** edd, color=MASS, lw=4.2, zorder=3, solid_capstyle="round")
        ax.plot(d["mass_t"][0], 10 ** edd[0], "o", color=SEED, ms=14, mec="w", mew=1.8, zorder=4)
        ax.set(xscale="log", yscale="log", xlim=(0.2, 13.8), ylim=(10 ** lo, 10 ** hi))
        ax.xaxis.set_major_locator(mt.FixedLocator([0.2, 0.5, 1, 2, 5, 13.8]))
        ax.xaxis.set_major_formatter(mt.FuncFormatter(lambda v, _: f"{v:g}"))
        ax.xaxis.set_minor_formatter(mt.NullFormatter())
        ax.set_xlabel("Cosmic time [Gyr]", labelpad=6)
        right = ax.twinx()
        right.set(yscale="log", ylim=(10 ** (lo - d["log_ledd_per_msun"]), 10 ** (hi - d["log_ledd_per_msun"])))
        for a, side, c, text in ((ax, "left", LUM, "Luminosity [erg s$^{-1}$]"), (right, "right", MASS, "Mass [M$_\\odot$]")):
            a.yaxis.set_major_locator(mt.LogLocator(base=10, numticks=30)); a.yaxis.set_major_formatter(mt.FuncFormatter(decade))
            a.yaxis.set_minor_locator(minor()); a.yaxis.set_minor_formatter(mt.NullFormatter())
            a.set_ylabel(text, color=c, labelpad=6); a.tick_params(axis="y", which="both", colors=c)
            for s in ("left", "right"):
                a.spines[s].set_visible(s == side)
            a.spines[side].set_color(c)
        top = ax.twiny()
        top.set(xscale="log", xlim=ax.get_xlim())
        zt = [z for z in (15, 10, 6, 4, 3, 2, 1, 0.5, 0) if z not in (3, 0.5)]
        top.set_xticks(np.interp(zt, d["z"][::-1], d["age"][::-1])); top.set_xticklabels([f"{z:g}" for z in zt])
        top.xaxis.set_minor_locator(mt.NullLocator()); top.set_xlabel("Redshift", labelpad=8)
        for s in ("left", "right"):
            top.spines[s].set_visible(False)

        # the zoom: 40 Myr of the same curve, with a 10 Myr bar
        box = ax.inset_axes([0.115, 0.70, 0.36, 0.26])
        zt, zl = d["zoom_t"], d["log_zoom"]
        blo, bhi = max(zl.min() - 0.15, lo + 0.15), zl.max() + 0.15
        box.plot(zt, 10 ** np.maximum(zl, blo - 1), color=LUM, lw=1.1)
        box.set(yscale="log", xlim=(zt[0], zt[-1]), ylim=(10 ** blo, 10 ** bhi), xticks=[])
        box.yaxis.set_major_locator(mt.LogLocator(base=10, numticks=10))
        box.yaxis.set_major_formatter(mt.FuncFormatter(decade))
        box.yaxis.set_minor_locator(minor()); box.yaxis.set_minor_formatter(mt.NullFormatter())
        box.tick_params(axis="y", which="both", colors=LUM, labelsize=fs * 0.82); box.spines["left"].set_color(LUM)
        tr = box.get_xaxis_transform()
        yb = -0.1 if size[1] > 5 else -0.2
        box.plot([zt[0], zt[0] + 0.010], [yb, yb], color=INK, lw=2.6, transform=tr, clip_on=False, solid_capstyle="butt")
        box.text(zt[0] + 0.0112, yb, "10 Myr", transform=tr, ha="left", va="center", fontsize=fs * 0.86)
        ax.add_patch(Rectangle((zt[0], 10 ** blo), zt[-1] - zt[0], 10 ** bhi - 10 ** blo, fill=False, ec="0.3", lw=1.2, zorder=5))
        for y, f in ((bhi, 1.0), (blo, 0.0)):
            ax.add_artist(ConnectionPatch((zt[0], 10 ** y), (1.0, f), ax.transData, box.transAxes, color="0.3", lw=1.0, zorder=5))

        ax.text(0.985, 0.90, "Black hole mass", color=MASS, transform=ax.transAxes, ha="right", va="top", **bold)
        ax.text(0.66, 0.035, "Quasar luminosity", color=LUM, transform=ax.transAxes, ha="center", va="bottom", **bold)
        ax.annotate("Seeding", (d["mass_t"][0], 10 ** edd[0]), xytext=(11, 0), textcoords="offset points", color=SEED, ha="left", va="center", **bold)
        out = os.path.join(IMG, name)
        fig.savefig(out, transparent=True, metadata={"Date": None}); plt.close(fig)
        print(out, os.path.getsize(out) // 1024, "kB")

    draw("home_lightcurve.svg", (5.6, 3.36), 12.5)
    draw("home_lightcurve_small.svg", (5.6, 5.6), 13.5)


def density(x, y, w, width, height, scale, k, h_min, h_max):
    """Adaptive smoothing: every point is a Gaussian as wide as the distance to its k-th neighbour."""
    from scipy.ndimage import gaussian_filter
    from scipy.spatial import cKDTree
    pts = np.c_[x, y]
    h = np.clip(cKDTree(pts).query(pts, k=k, workers=8)[0][:, -1] * 0.55, h_min, h_max)
    edges = np.geomspace(h_min, h_max * 1.001, 12)
    level = np.digitize(h, edges) - 1
    out = np.zeros((round(height * scale), round(width * scale)))
    for i in range(len(edges) - 1):
        s = level == i
        if s.any():
            g = np.histogram2d(y[s], x[s], bins=out.shape, range=[[0, height], [0, width]], weights=w[s])[0]
            out += gaussian_filter(g, np.sqrt(edges[i] * edges[i + 1]) * scale, mode="constant")
    return out * scale ** 2


def web(slab, corner, width, height, px, depth):
    """RGB map of the window (x, z) >= corner, the first ``depth`` Mpc of the slab."""
    from matplotlib.colors import LinearSegmentedColormap
    f = np.load(slab)
    p, m = f["p"], f["m"]
    x, y = p[:, 0] - corner[0], p[:, 2] - corner[1]
    s = (p[:, 1] < p[:, 1].min() + depth) & (x > -10) & (x < width + 10) & (y > -10) & (y < height + 10)
    x, y, m = x[s], y[s], m[s] / np.median(m[s])
    v = np.log10(density(x, y, m ** 0.6, width, height, px / width, 6, 0.6 * width / px, 12.0) + 1e-3)
    lo, hi = np.percentile(v, [2, 99.85])
    v = np.clip((v - lo) / (hi - lo), 0, 1)[::-1]
    print(x.size, "subhaloes")
    return (LinearSegmentedColormap.from_list("w", SNAP_COLOURS)(v ** 1.25)[..., :3] * 255).astype(np.uint8)


def snapshot(opt):
    """300 Mpc around one of the most massive haloes of the slab, which sits 70 % from the left and 80 % from the
    top: the first arrow of the figure (_includes/home_baqaro_figure.html) starts there."""
    out = os.path.join(IMG, "home_snapshot.webp")
    f = np.load(opt.slab)
    s = (f["p"][:, 1] < f["p"][:, 1].min() + 20.0) & (np.abs(f["p"][:, 0] - 1450) < 1100) & (np.abs(f["p"][:, 2] - 1450) < 1100)
    x, z = f["p"][s][np.argsort(-f["m"][s])[opt.rank]][[0, 2]]
    print("halo at", x, z)
    Image.fromarray(web(opt.slab, (x - 0.7 * 300, z - 0.2 * 300), 300.0, 300.0, 640, 20.0)).save(out, quality=80, method=6)
    print(out, os.path.getsize(out) // 1024, "kB")


if __name__ == "__main__":
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    a.add_argument("what", choices=["cover", "lightcurve", "snapshot"])
    a.add_argument("--fonts"); a.add_argument("--slab"); a.add_argument("--rank", type=int, default=0)
    o = a.parse_args()
    globals()[o.what](o)
