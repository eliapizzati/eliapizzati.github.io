#!/usr/bin/env python3
"""The map of the talks page: one dot per city of _data/talks.yml, its area set by the number of talks.

    python3 tools/make_talk_map.py [--land ne_50m_land.pn2]

Writes _includes/talk_map.html (two inline SVG panels, the world and Europe; colours from site.css). Run it
again after adding a talk. A new city needs a line in CITIES (key = a piece of the `place` text, checked in order).
Coastline: Natural Earth 1:50m land (public domain), read from the copy that KDE Marble installs.
"""
import argparse
import math
import os
import struct
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))
from preview import parse_yaml                                                       # noqa: E402

# piece of `place`: (name, longitude, latitude, panel with the label, label anchor, dx, dy)
CITIES = {
    "Hilo": ("Hilo", -155.09, 19.71, "w", "start", 8, 4),
    "Santa Barbara": ("Santa Barbara", -119.70, 34.42, "w", "end", -8, 8),
    "Berkeley": ("Berkeley", -122.27, 37.87, "w", "end", -8, 2),
    "Ann Arbor": ("Ann Arbor", -83.74, 42.28, "w", "end", -7, 1),
    "Montreal": ("Montreal", -73.57, 45.50, "w", "start", 6, -6),
    "Cambridge MA": ("Cambridge MA", -71.11, 42.37, "w", "start", 11, 4),
    "New York": ("New York", -74.01, 40.71, "w", "start", 9, 14),
    "Princeton": ("Princeton", -74.66, 40.35, "w", "end", -5, 14),
    "Tokyo": ("Tokyo", 139.69, 35.69, "w", "end", -8, 12),
    "Kinsale": ("Kinsale", -8.52, 51.71, "e", "start", 9, 4),
    "Madrid": ("Madrid", -3.70, 40.42, "e", "start", 9, 4),
    "Leiden": ("Leiden", 4.49, 52.16, "e", "end", -13, 2),
    "Dwingeloo": ("Dwingeloo", 6.37, 52.83, "e", "start", 9, 1),
    "Copenhagen": ("Copenhagen", 12.57, 55.68, "e", "start", 9, 4),
    "Heidelberg": ("Heidelberg", 8.69, 49.41, "e", "start", 9, 4),
    "Sexten": ("Sexten", 12.35, 46.70, "e", "start", 10, 0),
    "Padova": ("Padova", 11.88, 45.41, "e", "end", -11, 4),
    "Pisa": ("Pisa", 10.40, 43.72, "e", "end", -11, 5),
    "Napoli": ("Napoli", 14.25, 40.85, "e", "start", 9, 4),
    "Roma": ("Roma", 12.50, 41.90, "e", "start", 9, 4),
    "Santa Cruz": ("Santa Cruz", -122.03, 36.97, "w", "end", -8, 6),
    "Honolulu": ("Honolulu", -157.86, 21.31, "w", "end", -8, 4),
}


def read_pn2(path):
    """Outlines of a Marble .pn2 file (version 2): [(lon, lat), ...] per polygon."""
    with open(path, "rb") as f:
        d = f.read()
    p, out = 6, []
    while p < len(d):
        if d[p] == 4:                                                   # a polygon with holes follows
            p += 6
            continue
        _, _, n_abs = struct.unpack(">BII", d[p:p + 9]); p += 9
        pts = []
        for _ in range(n_abs):
            lat, lon, n_rel = struct.unpack(">hhH", d[p:p + 6]); p += 6
            pts.append((lon / 120, lat / 120))
            for _ in range(n_rel):
                a, b = struct.unpack(">bb", d[p:p + 2]); p += 2
                pts.append(((lon + b) / 120, (lat + a) / 120))
        out.append(pts)
    return out


def simplify(pts, tol):
    """Douglas-Peucker."""
    if len(pts) < 3:
        return pts
    keep, stack = {0, len(pts) - 1}, [(0, len(pts) - 1)]
    while stack:
        a, b = stack.pop()
        (x0, y0), (x1, y1) = pts[a], pts[b]
        n = math.hypot(x1 - x0, y1 - y0)
        best, k = tol, None
        for i in range(a + 1, b):
            x, y = pts[i]
            d = abs((x1 - x0) * (y0 - y) - (x0 - x) * (y1 - y0)) / n if n > 0 else math.hypot(x - x0, y - y0)
            if d > best:
                best, k = d, i
        if k is not None:
            keep.add(k); stack += [(a, k), (k, b)]
    return [pts[i] for i in sorted(keep)]


def clip(pts, box):
    """Sutherland-Hodgman against (lon0, lat0, lon1, lat1)."""
    for axis, value, sign in ((0, box[0], 1), (0, box[2], -1), (1, box[1], 1), (1, box[3], -1)):
        out = []
        for i, q in enumerate(pts):
            p = pts[i - 1]
            inp, inq = sign * (p[axis] - value) >= 0, sign * (q[axis] - value) >= 0
            if inp != inq:
                f = (value - p[axis]) / (q[axis] - p[axis])
                out.append((p[0] + f * (q[0] - p[0]), p[1] + f * (q[1] - p[1])))
            if inq:
                out.append(q)
        pts = out
        if not pts:
            break
    return pts


def panel(land, counts, key, box, width, cos, tol, min_area, title):
    s = width / ((box[2] - box[0]) * cos)
    height = round((box[3] - box[1]) * s)
    xy = lambda lon, lat: ((lon - box[0]) * cos * s, (box[3] - lat) * s)
    d = []
    for pts in land:
        pts = clip(pts, box)
        if len(pts) < 3:
            continue
        q = [xy(*v) for v in pts]
        area = 0.5 * abs(sum(q[i - 1][0] * q[i][1] - q[i][0] * q[i - 1][1] for i in range(len(q))))
        if area < min_area:
            continue
        q = simplify(q, tol)
        if len(q) > 3:
            d.append("M" + "L".join(f"{x:.1f} {y:.1f}" for x, y in q) + "Z")
    out = [f'\t<svg class="talk-map-{key}" viewBox="0 0 {width} {height}" role="img" aria-label="{title}">',
           f'\t\t<path class="land" d="{"".join(d)}"/>']
    dots, labels = [], []
    for name, lon, lat, where, anchor, dx, dy in CITIES.values():
        if not counts.get(name) or not (box[0] < lon < box[2] and box[1] < lat < box[3]):
            continue
        x, y = xy(lon, lat)
        r = (3.0 if key == "w" else 3.8) * math.sqrt(counts[name])
        n = counts[name]
        dots.append(f'\t\t<circle cx="{x:.1f}" cy="{y:.1f}" r="{r:.1f}"><title>{name}: {n} talk{"s" if n > 1 else ""}</title></circle>')
        if where == key:
            labels.append(f'\t\t<text x="{x + dx:.1f}" y="{y + dy:.1f}" text-anchor="{anchor}">{name}</text>')
    return "\n".join(out + dots + labels + ["\t</svg>"])


def main():
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    a.add_argument("--land", default="/usr/share/marble/data/naturalearth/ne_50m_land.pn2")
    a = a.parse_args()
    with open(os.path.join(ROOT, "_data", "talks.yml")) as f:
        data = parse_yaml(f.read())
    counts = {}
    for t in data["talks"] + data["public"]:
        hit = [c[0] for k, c in CITIES.items() if k in t["place"]]
        if len(hit) != 1:
            raise SystemExit(f"no city (or more than one) in CITIES for: {t['place']}")
        counts[hit[0]] = counts.get(hit[0], 0) + 1
    land = read_pn2(a.land)
    svg = [panel(land, counts, "w", (-168, -56, 180, 76), 640, 0.78, 0.45, 5.0, "World map with the cities of the talks"),
           panel(land, counts, "e", (-12.5, 36, 22, 58), 360, 0.68, 0.45, 6.0, "Map of Europe with the cities of the talks")]
    out = os.path.join(ROOT, "_includes", "talk_map.html")
    with open(out, "w") as f:
        f.write("<!-- Written by tools/make_talk_map.py from _data/talks.yml. Do not edit. -->\n"
                '<div class="talk-map">\n' + "\n".join(svg) + "\n</div>\n")
    print(f"{out}: {os.path.getsize(out) / 1024:.0f} kB, {sum(counts.values())} talks in {len(counts)} cities")


if __name__ == "__main__":
    main()
