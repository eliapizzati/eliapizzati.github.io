#!/usr/bin/env python3
"""The small figures of the home page (four research topics and BAQARO), also used by research.html.

One canvas, one palette, few words, so that they read at thumbnail size. All data are public: the
animations' data of the BAQARO page (assets/story/story.json), the BAQARO data release, and one
radiative-transfer run with a constant quasar luminosity (the figure this replaces showed the same run).

    python3 tools/make_home_figures.py --release <dir of the data release> --rt rt_method_diag_collate.hdf5 \\
        [--font Inter.ttf] [--chains "mcmc_..._{}_....h5"]
        [--only growth web zone inference life]

``web`` reads a large catalogue (a minute). Writes images/home_<name>.webp.
"""
import argparse
import json
import os
import sys

import h5py
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
from matplotlib import font_manager
from matplotlib.colors import LinearSegmentedColormap
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
INK, MUTED, GREY = "#1b1b1b", "#5b6157", "#c3c7be"
GREEN, LEAF, GOLD, SLATE = "#55700f", "#9fb32c", "#c8842f", "#3d6473"
BEST = [-1.230071, 0.839931, 0.496464, 5.824241, -6.376841, 0.496323]
OPT = argparse.Namespace()


def canvas(w=8.0, h=6.0, left=0.115, bottom=0.125, right=0.975, top=0.965):
    fig = plt.figure(figsize=(w, h))
    ax = fig.add_axes([left, bottom, right - left, top - bottom])
    for s in ("top", "right"):
        ax.spines[s].set_visible(False)
    for s in ("left", "bottom"):
        ax.spines[s].set(color=INK, linewidth=1.6)
    ax.set_xticks([]); ax.set_yticks([])
    return fig, ax


def label(ax, x, y):
    ax.set_xlabel(x, color=MUTED, labelpad=9); ax.set_ylabel(y, color=MUTED, labelpad=9)


def save(fig, name):
    tmp = os.path.join(ROOT, "images", f".{name}.png")
    out = os.path.join(ROOT, "images", f"home_{name}.webp")
    fig.savefig(tmp, dpi=130, facecolor="white"); plt.close(fig)
    Image.open(tmp).convert("RGB").save(out, quality=88, method=6)
    os.remove(tmp)
    print(out, os.path.getsize(out) // 1024, "kB", Image.open(out).size)


def story():
    with open(os.path.join(ROOT, "assets", "story", "story.json")) as f:
        return json.load(f)


def growth():
    """Model black holes that end as the z = 6.84 quasar J2211-6320."""
    a = story()["analogs"]
    t, sc = np.array(a["t"]), a["scenes"][0]
    fig, ax = canvas()
    hl = dict(zip(sc["hl"], (GREEN, SLATE, GOLD, LEAF)))
    for j in sorted(range(len(sc["tracks"])), key=lambda j: j in hl):
        m = np.array(sc["tracks"][j]["m"], float)
        tt = t[:2 * m.size:2]                             # masses are stored at every second time
        ok = np.isfinite(m) & (tt <= sc["t_obs"])
        ax.plot(tt[ok], m[ok], color=hl.get(j, GREY), lw=4.2 if j in hl else 1.5, solid_capstyle="round", zorder=3 if j in hl else 1)
        i = np.flatnonzero(ok)[0]
        if j in hl:
            ax.plot(tt[i], m[i], "o", ms=11, mfc="white", mec=hl[j], mew=3, zorder=4)
    ax.plot(sc["t_obs"], sc["logM"], "o", ms=20, color=INK, zorder=6)
    ax.text(sc["t_obs"] - 0.012, sc["logM"] + 0.52, "quasar", color=INK, ha="right", weight=600)
    ax.text(0.5, 4.62, "seeds", color=MUTED)
    ax.set_xlim(0.21, 0.815); ax.set_ylim(4.1, 9.7)
    label(ax, "Time", "Black hole mass")
    save(fig, "growth")


def web():
    """Black holes and quasars of the model in a thin slice at z = 2."""
    with h5py.File(os.path.join(OPT.release, "catalogue_z02.00.hdf5"), "r") as f:
        y = f["y"][:]
        k = np.flatnonzero((y >= OPT.slice[1]) & (y < OPT.slice[1] + 20))
        x, z = f["x"][:][k] - OPT.slice[0], f["z"][:][k] - OPT.slice[2]
        s = (x > 0) & (x < 140) & (z > 0) & (z < 105)
        k, x, z = k[s], x[s], z[s]
        m, lum = np.log10(f["M_BH"][:][k]), np.log10(np.maximum(f["L_bol_Lsun"][:][k], 1e-9)) + np.log10(3.826e33)
    fig = plt.figure(figsize=(8, 6)); ax = fig.add_axes([0, 0, 1, 1]); ax.axis("off")
    ax.scatter(x, z, s=16 + 80 * np.clip(m - 7, 0, 3) ** 1.5, c=GREEN, alpha=0.5, lw=0)
    q = lum > 45.7
    ax.scatter(x[q], z[q], s=1500, c=GOLD, alpha=0.18, lw=0); ax.scatter(x[q], z[q], s=700, c=GOLD, alpha=0.25, lw=0)
    ax.scatter(x[q], z[q], s=230, c=GOLD, lw=1.6, ec="white")
    ax.set_xlim(0, 140); ax.set_ylim(0, 105)
    print(f"web: {x.size} black holes, {q.sum()} above 10^45.7 erg/s")
    save(fig, "web")


def zone():
    """Lyman-alpha transmission against distance for four quasar ages (smoothed, 20 A observed)."""
    from scipy.ndimage import uniform_filter1d
    with h5py.File(OPT.rt, "r") as f:
        vel, lya, lt, z = f["sightline/vel_grid"][:], f["Lya_skewers"][:, 0, 0, :], f["params/logtQ_vec"][:], float(f["rt_params"].attrs["z"])
    hz = 67.7 * np.sqrt(0.31 * (1 + z) ** 3 + 0.69)
    d = -vel / hz                                          # gas in front of the quasar has negative velocities
    n = max(1, int(round(20 / (1215.67 * (1 + z)) * 2.998e5 / abs(np.median(np.diff(vel))))))
    fig, ax = canvas()
    cols = LinearSegmentedColormap.from_list("t", ["#d9a24f", LEAF, GREEN, "#24310a"])
    picks = [i for i, v in enumerate(lt) if v in (3.0, 4.0, 5.0, 7.0)]
    for c, i in enumerate(picks):
        col = cols(c / (len(picks) - 1))
        s = uniform_filter1d(lya[i].astype(float), n, mode="nearest")
        ok = d > -0.05
        ax.plot(d[ok], s[ok], color=col, lw=4.2, zorder=3 + c, label=f"10$^{{{lt[i]:.0f}}}$ yr")
        ax.fill_between(d[ok], 0, s[ok], color=col, alpha=0.12, lw=0)
    leg = ax.legend(title="quasar age", frameon=False, loc="upper right", handlelength=1.1, labelspacing=0.25, borderaxespad=0)
    leg.get_title().set_color(MUTED)
    ax.set_xlim(0, 6); ax.set_ylim(0, 1.0)
    label(ax, "Distance from the quasar", "Transmitted light")
    print(f"zone: z = {z:.2f}, ages {lt[picks]}, smoothing {n} pixels")
    save(fig, "zone")


def inference():
    """Posterior of the BAQARO fit for two of its six parameters, the mean accretion rate (log eta_0) and its
    scatter: luminosity function alone (gold) and all the data (green), 68 and 95 per cent. Published chains."""
    from scipy.ndimage import gaussian_filter, gaussian_filter1d
    lim, n, px, py = [(-1.85, -0.88), (0.13, 0.87)], 130, 0, 2
    sets = []
    for name in ("qlf", "qlf+cerdf+corr"):
        with h5py.File(OPT.chains.format(name), "r") as h:
            c = h["mcmc/chain"][25000::20].reshape(-1, 6)
        H, ex, ey = np.histogram2d(c[:, px], c[:, py], bins=n, range=lim)
        sets.append((gaussian_filter(H, 3.2), gaussian_filter1d(H.sum(1), 2.5), gaussian_filter1d(H.sum(0), 2.5)))
    x, y = 0.5 * (ex[1:] + ex[:-1]), 0.5 * (ey[1:] + ey[:-1])
    fig = plt.figure(figsize=(8.0, 6.0))
    ax = fig.add_axes([0.115, 0.125, 0.665, 0.655])
    at = fig.add_axes([0.115, 0.795, 0.665, 0.17], sharex=ax); ar = fig.add_axes([0.795, 0.125, 0.18, 0.655], sharey=ax)
    for (H, mx, my), col in zip(sets, (GOLD, GREEN)):
        s = np.sort(H.ravel())[::-1]; cum = np.cumsum(s) / s.sum()
        l95, l68 = (s[np.searchsorted(cum, q)] for q in (0.95, 0.68))
        ax.contourf(x, y, H.T, levels=[l95, l68, H.max()], colors=[col, col], alpha=0.30)
        ax.contourf(x, y, H.T, levels=[l68, H.max()], colors=[col], alpha=0.45)
        ax.contour(x, y, H.T, levels=[l95, l68], colors=[col], linewidths=2.6)
        at.fill_between(x, mx / mx.max(), color=col, alpha=0.3, lw=0); at.plot(x, mx / mx.max(), color=col, lw=2.8)
        ar.fill_betweenx(y, my / my.max(), color=col, alpha=0.3, lw=0); ar.plot(my / my.max(), y, color=col, lw=2.8)
    ax.set_xlim(*lim[0]); ax.set_ylim(*lim[1]); at.set_ylim(0, 1.08); ar.set_xlim(0, 1.08)
    for a in (ax, at, ar):
        a.tick_params(bottom=False, left=False, labelbottom=False, labelleft=False)
        for k, sp in a.spines.items():
            sp.set_visible((a is ax) or (a is at and k == "bottom") or (a is ar and k == "left")); sp.set(color=INK, linewidth=1.6)
    ax.text(0.96, 0.93, "one data set", color=GOLD, weight=700, ha="right", va="top", transform=ax.transAxes)
    ax.text(0.96, 0.80, "all data", color=GREEN, weight=700, ha="right", va="top", transform=ax.transAxes)
    label(ax, "Mean accretion rate", "Scatter")
    save(fig, "inference")


def life():
    """One black hole of the model from its seed to z = 0: luminosity (filled) and mass (line)."""
    L = story()["life"]
    o = L["objects"][OPT.life]
    n = L["n_bins"]
    t = np.logspace(np.log10(L["t_min"]), np.log10(L["t_max"]), n + 1)
    t = np.sqrt(t[1:] * t[:-1])[o["first"]:o["first"] + len(o["m"])]
    lo, hi, m = (np.array(o[k], float) for k in ("lo", "hi", "m"))
    fig = plt.figure(figsize=(12, 6.6)); ax = fig.add_axes([0.095, 0.15, 0.815, 0.80]); bx = ax.twinx()
    lo = np.where(np.isfinite(lo), np.maximum(lo, 42.0), 42.0); hi = np.where(np.isfinite(hi), hi, 42.0)
    ax.fill_between(t, lo, np.maximum(hi, lo), color="#8fa32e", lw=0.6)
    bx.plot(t, m, color="white", lw=11, solid_capstyle="round"); bx.plot(t, m, color=GOLD, lw=6, solid_capstyle="round")
    bx.plot(t[0], m[0], "o", ms=17, mfc="white", mec=GOLD, mew=4)
    ax.set_xscale("log"); ax.set_xlim(0.2, 13.8); ax.set_ylim(42.4, 48.2); bx.set_ylim(4.35, 10.15)
    ax.set_xticks([0.3, 1, 3, 10]); ax.set_xticklabels(["0.3", "1", "3", "10"]); ax.minorticks_off()
    ax.set_yticks([44, 46, 48]); ax.set_yticklabels([f"$10^{{{v}}}$" for v in (44, 46, 48)], color=GREEN)
    bx.set_yticks([6, 8, 10]); bx.set_yticklabels([f"$10^{{{v}}}$" for v in (6, 8, 10)], color=GOLD)
    ax.set_xlabel("Age of the Universe [billion years]", color=MUTED, labelpad=8)
    ax.tick_params(axis="x", colors=MUTED, length=6, width=1.4); ax.tick_params(axis="y", colors=GREEN, length=0); bx.tick_params(length=0)
    for a in (ax, bx):
        for s in a.spines.values():
            s.set_visible(False)
    ax.spines["bottom"].set(visible=True, color=INK, linewidth=1.6)
    bx.text(13.6, m[-1] + 0.36, "black hole mass [solar masses]", color=GOLD, ha="right", weight=600)
    ax.text(0.215, 47.05, "luminosity [erg/s]", color=GREEN, weight=600)
    save(fig, "life")


FIGS = {"growth": growth, "web": web, "zone": zone, "inference": inference, "life": life}

if __name__ == "__main__":
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    a.add_argument("--release", required=True); a.add_argument("--rt"); a.add_argument("--chains"); a.add_argument("--font")
    a.add_argument("--only", nargs="+", choices=list(FIGS), default=list(FIGS))
    a.add_argument("--slice", type=float, nargs=3, default=[60.0, 2138.0, 20.0], help="corner of the slice of `web` [Mpc]")
    a.add_argument("--life", type=int, default=0)
    a.parse_args(namespace=OPT)
    if OPT.font:
        font_manager.fontManager.addfont(OPT.font)
        plt.rcParams["font.family"] = font_manager.FontProperties(fname=OPT.font).get_name()
    plt.rcParams.update({"font.size": 24, "mathtext.fontset": "custom", "mathtext.rm": plt.rcParams["font.family"][0],
                         "mathtext.it": plt.rcParams["font.family"][0]})
    for name in OPT.only:
        FIGS[name]()
