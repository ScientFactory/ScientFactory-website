"""Run with Python 3 and matplotlib beside seedlings.csv."""
import csv
from pathlib import Path
from statistics import mean
import matplotlib.pyplot as plt

folder = Path(__file__).resolve().parent
groups = {8: [], 12: []}
with (folder / "seedlings.csv").open(newline="") as source:
    for row in csv.DictReader(source):
        groups[int(row["light_hours"])].append(float(row["height_mm"]))

fig, ax = plt.subplots(figsize=(5, 3), layout="constrained")
for hours, heights in groups.items():
    print(hours, len(heights), mean(heights))
    ax.scatter([hours] * len(heights), heights, color="#12685c", s=58)
    ax.hlines(mean(heights), hours - .6, hours + .6, color="#122f42", linewidth=2)
ax.set(xlim=(6, 14), xticks=list(groups), xlabel="Daily light (hours)",
       ylabel="Height on day seven (mm)")
ax.spines[["top", "right"]].set_visible(False)
fig.savefig(folder / "seedlings.png", dpi=180)
