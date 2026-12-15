"""
兩無限大平行板之間的導體球：靜態近似下的表面電荷與電力線

無因次化：長度以球半徑 a、電場以 E0 = V/d、電位以 E0 a、
          sigma 以 eps0 E0、電荷以 eps0 E0 a^2、力以 eps0 E0^2 a^2 為單位。

幾何：x 軸垂直極板，+ 板在 x = +h（電位 +E0 h），- 板在 x = -h；外加電位 phi_app = E0 x。
     球心在 x = s（軸上），總電荷 Q（浮接導體）。

球的外部電位以軸向多極展開：phi_ball = sum_l A_l P_l(cos th)/r^{l+1}（th 從 +x 軸量起）。
兩板（接地於外加場之外的部分）產生無窮鏡像：
  同型：s + 4k h（k != 0），矩不變
  反型：(4k+2) h - s，矩乘 -(-1)^l
在球面 r = 1 上要求總電位為常數 Phi_s，得到 A_1..A_N 的線性方程；A_0 = Q/(4 pi)。
表面電荷：sigma(th) = sum_l (2l+1) A_l P_l(cos th)。
"""
import numpy as np
from scipy.special import gammaln, eval_legendre


def _image_sources(s, h, K):
    k = np.arange(-K, K + 1)
    same = s + 4 * k * h
    same_k = k
    same = same[same_k != 0]
    opp = (4 * k + 2) * h - s
    return same, opp


def _B(n, l, D, side):
    """位於球心 side 側距離 D 的 l 階軸向多極，在球心附近展開的 r^n P_n 係數。"""
    logc = gammaln(n + l + 1) - gammaln(l + 1) - gammaln(n + 1) - (n + l + 1) * np.log(D)
    sign = np.where(side > 0, (-1.0) ** l, (-1.0) ** n)
    return sign * np.exp(logc)


def coupling(s, h, N, K=600):
    """M[n, l]：所有鏡像（含每個 l 對應的矩因子）對球心展開的係數，n,l = 0..N。"""
    same, opp = _image_sources(s, h, K)
    l = np.arange(N + 1)[:, None]
    M = np.zeros((N + 1, N + 1))
    for pos, fac in ((same, 1.0), (opp, -(-1.0) ** l)):
        D = np.abs(pos - s)[None, :]
        side = np.sign(pos - s)[None, :]
        for n in range(N + 1):
            M[n] += (fac * _B(n, l, D, side)).sum(axis=1)
    return M


def row0(s, h, N, K=40000):
    """n = 0 那一列（條件收斂，用大 K 並依 k 對稱截斷）。"""
    same, opp = _image_sources(s, h, K)
    l = np.arange(N + 1)[:, None]
    out = np.zeros(N + 1)
    for pos, fac in ((same, 1.0), (opp, None)):
        D = np.abs(pos - s)[None, :]
        side = np.sign(pos - s)[None, :]
        f = 1.0 if fac is not None else -(-1.0) ** l
        out += (f * _B(0, l, D, side)).sum(axis=1)
    return out


class Solution:
    def __init__(self, s, h, Q, E0, N=40):
        self.s, self.h, self.Q, self.E0, self.N = s, h, Q, E0, N
        M = coupling(s, h, N)
        A0 = Q / (4 * np.pi)
        rhs = -M[1:, 0] * A0
        rhs[0] -= E0
        A = np.linalg.solve(np.eye(N) + M[1:, 1:], rhs)
        self.A = np.r_[A0, A]
        self.Phi = self.A[0] + row0(s, h, N) @ self.A + E0 * s   # 球的電位

    def sigma(self, th):
        mu = np.cos(th)
        return sum((2 * l + 1) * self.A[l] * eval_legendre(l, mu) for l in range(self.N + 1))

    def force(self, nth=4001):
        th = np.linspace(0, np.pi, nth)
        sg = self.sigma(th)
        return np.pi * np.trapezoid(sg**2 * np.cos(th) * np.sin(th), th)   # F_x

    def psi(self, x, rho, K=40):
        """Stokes 通量函數（通量 / 2pi）；等值線即電力線。"""
        Psi = -self.E0 * rho**2 / 2
        same, opp = _image_sources(self.s, self.h, K)
        srcs = [(self.s, 1.0, False)] + [(c, 1.0, False) for c in same] + [(c, None, True) for c in opp]
        for c, _, is_opp in srcs:
            dx, r = x - c, np.hypot(x - c, rho)
            r = np.where(r == 0, 1e-12, r)
            mu = dx / r
            Lmax = self.N if abs(c - self.s) < 1e-12 else min(self.N, int(np.ceil(16 / np.log10(max(abs(c - self.s), 1.01)))))
            for l in range(Lmax + 1):
                Al = self.A[l] * ((-(-1.0) ** l) if is_opp else 1.0)
                if l == 0:
                    g = 1 - mu
                else:
                    g = -(l + 1) * (eval_legendre(l + 1, mu) - eval_legendre(l - 1, mu)) / (2 * l + 1)
                Psi = Psi + Al * g / r**l
        return Psi


def contact_charge(h, gap, E0=1.0, N=80, plate=+1):
    """球貼近 plate（+1 或 -1）板、間隙 gap 時，與該板等電位所需的電荷。"""
    s = plate * (h - 1 - gap)
    sE = Solution(s, h, 0.0, E0, N)
    sQ = Solution(s, h, 1.0, 0.0, N)
    return (plate * E0 * h - sE.Phi) / sQ.Phi
