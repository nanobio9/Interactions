"""一個彈跳循環中六個時刻的表面電荷（截面圓周著色）與電力線（Stokes 通量函數等值線）。"""
import numpy as np
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.collections import LineCollection
from matplotlib.colors import TwoSlopeNorm
from field_sphere import Solution, contact_charge

plt.rcParams["font.family"] = ["Microsoft JhengHei", "DejaVu Sans"]
plt.rcParams["axes.unicode_minus"] = False

h = 2.5            # d = 5a
R = 3.0            # 顯示的半高
GAP, NC = 0.01, 100
Qc = contact_charge(h, GAP, N=NC)
print(f"接觸電荷 Q/(4 pi eps0 a^2 E0) = {Qc/4/np.pi:.4f}")

xp = h - 1
states = [
    ("中性，在中央", 0.0, 0.0, 40),
    ("中性，接近 + 板", xp - 0.25, 0.0, 60),
    ("剛碰 + 板（帶 +q）", xp - GAP, +Qc, NC),
    ("帶 +q，在中央", 0.0, +Qc, 40),
    ("帶 +q，接近 − 板", -(xp - 0.25), +Qc, 60),
    ("剛碰 − 板（帶 −q）", -(xp - GAP), -Qc, NC),
]

sols = [Solution(s, h, Q, 1.0, N) for _, s, Q, N in states]
th = np.linspace(0, np.pi, 721)
vmax = max(np.abs(S.sigma(th)).max() for S in sols)
norm = TwoSlopeNorm(vcenter=0, vmin=-vmax, vmax=vmax)
cmap = plt.get_cmap("RdBu_r")

x = np.linspace(-h, h, 321)
rho = np.linspace(1e-4, R, 241)
X, P = np.meshgrid(x, rho)
rk = np.arange(0.2, R, 0.2)              # 在極板上等間距取電力線

fig, axs = plt.subplots(2, 3, figsize=(15, 9.6))
for ax, (title, s, Q, N), S in zip(axs.flat, states, sols):
    Psi = S.psi(X, P)
    Psi[(X - s) ** 2 + P**2 < 1] = np.nan
    Lm = S.psi(np.full_like(rk, -h + 1e-6), rk)
    Lp = S.psi(np.full_like(rk, h - 1e-6), rk)
    # 貪婪去重：新線與已選線的通量差須大於約半條線的通量（避免接觸點附近零通量區擠成一團）
    tol = 0.5 * 0.2 * np.maximum(rk, 1.0)
    levels = []
    for v, t in list(zip(Lm, tol)) + list(zip(Lp, tol)):
        if not levels or np.min(np.abs(np.array(levels) - v)) > t:
            levels.append(v)
    levels = np.sort(levels)
    for sgn in (1, -1):
        ax.contour(X, sgn * P, Psi, levels=levels, colors="0.35", linewidths=0.7, linestyles="solid")
    # 極板
    ax.plot([h, h], [-R, R], color="C3", lw=4)
    ax.plot([-h, -h], [-R, R], color="C0", lw=4)
    ax.text(h, R + 0.1, "+", color="C3", ha="center", fontsize=14)
    ax.text(-h, R + 0.1, "−", color="C0", ha="center", fontsize=14)
    # 球的截面：圓周依 sigma 著色
    phi = np.linspace(0, 2 * np.pi, 721)
    cx, cy = s + np.cos(phi), np.sin(phi)
    sig = S.sigma(np.arccos(np.cos(phi)))
    pts = np.array([cx, cy]).T.reshape(-1, 1, 2)
    lc = LineCollection(np.concatenate([pts[:-1], pts[1:]], axis=1), cmap=cmap, norm=norm, lw=7)
    lc.set_array(0.5 * (sig[:-1] + sig[1:]))
    ax.add_collection(lc)
    ax.fill(cx, cy, color="white", zorder=0.5)
    F = S.force()
    qE = Q
    dirn = "" if abs(F) < 1e-6 else ("，指向正板" if F > 0 else "，指向負板")
    ax.set_title(f"{title}\n$|F|$ = {abs(F):.2f}" + r" $\varepsilon_0E^2a^2$" +
                 (f" = {abs(F/Q):.2f} |q|E" if Q else "") + dirn, fontsize=11)
    ax.set_xlim(-h - 0.15, h + 0.15); ax.set_ylim(-R, R + 0.4)
    ax.set_aspect("equal"); ax.set_xticks([]); ax.set_yticks([])
cb = fig.colorbar(plt.cm.ScalarMappable(norm=norm, cmap=cmap), ax=axs, shrink=0.6, pad=0.02)
cb.set_label(r"表面電荷 $\sigma$ / ($\varepsilon_0 E$)")
fig.suptitle("靜態近似下的表面電荷與電力線（d = 5a，板視為無限大；電力線 = 軸對稱通量函數等值線）", fontsize=13)
fig.savefig("fig5_sigma_fieldlines.png", dpi=140, bbox_inches="tight")

# sigma(theta) 曲線
fig, ax = plt.subplots(figsize=(8, 4.5))
for (title, *_), S in zip(states, sols):
    ax.plot(np.degrees(th), S.sigma(th), label=title)
ax.axhline(0, color="k", lw=0.6)
ax.set_xlabel(r"極角 $\theta$（度；0° 朝向 + 板）"); ax.set_ylabel(r"$\sigma/(\varepsilon_0E)$")
ax.legend(fontsize=8); ax.grid(alpha=0.3)
fig.tight_layout(); fig.savefig("fig6_sigma_theta.png", dpi=140)
print("完成")
