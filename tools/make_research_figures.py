#!/usr/bin/env python3
"""Figures of research.html that tools/make_home_figures.py does not make.

``merger``: a drawing of black holes merging (a sketch, not data). ``lrd``: the argument of Pizzati et al. (2025),
simplified (its Fig. 3, bottom right): the number of dark matter halos above a mass at z = 6.25 (colossus, Tinker et
al. 2008) and the number density of little red dots, 1.3 x 10^-5 Mpc^-3; the hosts of bright quasars start at 10^12.5 Msun.

``earlier``: the three dark pictures of "Earlier work", images/earlier_{outflow,disc,waves}.webp. M82 (Hubble) and
HD 163296 (ALMA) are crops of images/m82.jpg and images/disk.jpg, credited on the page; ``waves`` is a sketch of two
overlapping signals (leading-order chirps, arbitrary units).

    python3 tools/make_research_figures.py [--font Inter.ttf] [--only merger lrd earlier]
"""
import argparse
import os
import sys

import matplotlib.pyplot as plt
import numpy as np
from matplotlib import font_manager

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from make_home_figures import GOLD, GREEN, GREY, INK, LEAF, MUTED, SLATE, canvas, label, save      # noqa: E402


def merger():
    fig = plt.figure(figsize=(8, 6)); ax = fig.add_axes([0, 0, 1, 1]); ax.axis("off"); ax.set_xlim(0, 8); ax.set_ylim(0, 6)
    ease = lambda f: np.clip(f, 0, 1) ** 2 * (3 - 2 * np.clip(f, 0, 1))
    # branches: start x, y, merging x, target (index), width at the start and at the merger
    main = lambda x: 3.05 + 0.18 * np.sin(0.75 * x)
    wmain = lambda x: 0.10 + 0.045 * x
    B = [(0.5, 5.35, 3.0, None, 0.07, 0.17, LEAF), (0.9, 4.45, 1.95, 0, 0.05, 0.07, LEAF), (0.5, 1.15, 4.75, None, 0.09, 0.24, GOLD),
         (0.8, 2.05, 2.9, 2, 0.05, 0.10, GOLD), (3.5, 4.75, 6.2, None, 0.07, 0.15, LEAF)]

    def y_of(k, x):
        x0, y0, x1, to, *_ = B[k]
        f = ease((x - (x1 - 1.15)) / 1.15)
        return y0 + f * ((main(x1) if to is None else y_of(to, x1)) - y0)

    for k in (1, 3, 0, 2, 4):
        x0, y0, x1, to, w0, w1, c = B[k]
        x = np.linspace(x0, x1, 200); y = y_of(k, x); w = np.linspace(w0, w1, 200)
        ax.fill_between(x, y - w, y + w, color=c, lw=0, zorder=2)
        ax.plot(x0, y0, "o", ms=13, mfc="white", mec=c, mew=3.2, zorder=5)
    x = np.linspace(0.5, 7.25, 400)
    ax.fill_between(x, main(x) - wmain(x), main(x) + wmain(x), color=GREEN, lw=0, zorder=3)
    ax.plot(0.5, main(0.5), "o", ms=15, mfc="white", mec=GREEN, mew=3.6, zorder=5)
    ax.plot(7.25, main(7.25), "o", ms=66, color=INK, zorder=6)
    for k in (0, 2, 4):                                                     # waves leaving each merger with the main one
        x1 = B[k][2]
        for i, r in enumerate((0.75, 1.0, 1.25)):
            t = np.radians(np.linspace(-38, 38, 60) + (-90 if B[k][1] > 3 else 90))
            ax.plot(x1 + 0.25 + r * np.cos(t), main(x1) + r * np.sin(t), color=SLATE, lw=3, alpha=0.85 - 0.25 * i, solid_capstyle="round", zorder=1)
    ax.annotate("", (7.6, 0.28), (0.4, 0.28), arrowprops=dict(arrowstyle="-|>", color=INK, lw=1.8, mutation_scale=24))
    ax.text(4.0, 0.36, "Time", color=MUTED, ha="center", va="bottom", bbox=dict(fc="white", ec="none", pad=2))
    save(fig, "merger")


def lrd():
    from colossus.cosmology import cosmology
    from colossus.lss import mass_function
    cosmo = cosmology.setCosmology("planck18"); h = cosmo.h
    lm = np.linspace(10.2, 13.4, 400); z = 6.25
    dn = mass_function.massFunction(10 ** lm * h, z, mdef="200m", model="tinker08", q_out="dndlnM") * h ** 3 * np.log(10)
    n = np.log10(np.cumsum(dn[::-1])[::-1] * (lm[1] - lm[0]))
    n_lrd = np.log10(1.3e-5)
    m_min = np.interp(-n_lrd, -n, lm)
    print(f"lrd: at z = {z} there are 1.3e-5 halos per Mpc^3 above 10^{m_min:.2f} Msun; above 10^12.5 there are 10^{np.interp(12.5, lm, n):.1f}")
    fig, ax = canvas()
    ax.fill_between(lm, n, -9.4, where=lm >= 12.5, color=GOLD, alpha=0.22, lw=0)
    ax.plot(lm, n, color=GREEN, lw=5, solid_capstyle="round")
    ax.plot([10.2, 13.3], [n_lrd] * 2, color="#a8432f", lw=4.2, ls=(0, (2.6, 1.5)))
    ax.text(13.3, n_lrd + 0.22, "little red dots", color="#a8432f", ha="right", weight=600)
    ax.text(11.05, -3.05, "dark matter halos", color=GREEN, weight=600)
    ax.text(12.18, -8.3, "halos of\nbright quasars", color="#8a5a1c", ha="right", va="center", weight=600, linespacing=1.15)
    ax.annotate("", (12.62, -8.3), (12.24, -8.3), arrowprops=dict(arrowstyle="-", color="#8a5a1c", lw=2.2))
    ax.set_xlim(10.2, 13.3); ax.set_ylim(-9.4, -2.6)
    label(ax, "Halo mass", "Number in the Universe")
    save(fig, "lrd")


def earlier():
    from PIL import Image
    img = lambda f: os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "images", f)
    size = (720, 480)
    for src, out, box in (("m82.jpg", "outflow", (0, 30, 650, 463)), ("disk.jpg", "disc", (27, 142, 587, 515))):
        Image.open(img(src)).convert("RGB").crop(box).resize(size, Image.LANCZOS).save(img(f"earlier_{out}.webp"), quality=80, method=6)
    fig = plt.figure(figsize=(7.2, 4.8), facecolor="#0b0d10"); ax = fig.add_axes([0, 0, 1, 1]); ax.axis("off")
    t = np.linspace(0, 1, 12000)
    for tc, amp, f, c, z in ((0.66, 1.0, 95, "#e0a04a", 2), (0.86, 0.8, 120, "#b5cf45", 3)):
        u = np.clip(tc - t, 2e-3, None)
        h = amp * 0.20 * u ** -0.25 * np.cos(f * u ** 0.625)
        end = tc - 0.004                                                   # after the merger the signal rings down
        i = np.searchsorted(t, end); late = t > end
        h[late] = h[:i].max() * np.exp(-(t[late] - end) / 0.012) * np.cos(2 * np.pi * (t[late] - end) / 0.012)
        ax.plot(t, h, color=c, lw=3, alpha=0.92, zorder=z, solid_joinstyle="round")
    ax.set_xlim(0, 1); ax.set_ylim(-0.92, 0.92)
    fig.savefig(img(".w.png"), dpi=100, facecolor=fig.get_facecolor()); plt.close(fig)
    Image.open(img(".w.png")).convert("RGB").save(img("earlier_waves.webp"), quality=84, method=6); os.remove(img(".w.png"))
    print({k: os.path.getsize(img(f"earlier_{k}.webp")) // 1024 for k in ("outflow", "disc", "waves")}, "kB")


FIGS = {"merger": merger, "lrd": lrd, "earlier": earlier}

if __name__ == "__main__":
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    a.add_argument("--font"); a.add_argument("--only", nargs="+", choices=list(FIGS), default=list(FIGS))
    a = a.parse_args()
    if a.font:
        font_manager.fontManager.addfont(a.font)
        plt.rcParams["font.family"] = font_manager.FontProperties(fname=a.font).get_name()
    plt.rcParams["font.size"] = 24
    for name in a.only:
        FIGS[name]()
