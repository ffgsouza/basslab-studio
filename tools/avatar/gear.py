"""Cabelos e acessórios criados em código, presos ao osso da cabeça. Unidade: decímetro."""
import numpy as np


def rgb(color):
    """Cor em hexadecimal para linear, que é o que o glTF espera em COLOR_0."""
    c = np.array([int(color[i:i + 2], 16) for i in (1, 3, 5)]) / 255
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


class Gear:
    def __init__(self, head):
        self.h = head
        self.pos, self.nor, self.col, self.tri = [], [], [], []
        self.count = 0
        self.rng = np.random.default_rng(7)

    def add(self, pos, nor, tri, color):
        color = np.broadcast_to(np.asarray(color, float), pos.shape)
        self.pos.append(pos)
        self.nor.append(nor / np.maximum(np.linalg.norm(nor, axis=1, keepdims=True), 1e-9))
        self.col.append(color)
        self.tri.append(np.asarray(tri) + self.count)
        self.count += len(pos)

    def grid(self, p, closed, color, inward=False):
        """Superfície a partir de uma grade [linhas, colunas, 3]."""
        rows, cols = p.shape[:2]
        du = np.roll(p, -1, 1) - np.roll(p, 1, 1) if closed else np.gradient(p, axis=1)
        n = np.cross(du, np.gradient(p, axis=0)).reshape(-1, 3)
        tri = []
        for r in range(rows - 1):
            for c in range(cols if closed else cols - 1):
                a, b = r * cols + c, r * cols + (c + 1) % cols
                tri += [[a, b, a + cols], [b, b + cols, a + cols]]
        tri = np.array(tri)
        if inward:
            n, tri = -n, tri[:, ::-1]
        color = np.asarray(color, float)
        self.add(p.reshape(-1, 3), n, tri, color.reshape(-1, 3) if color.ndim == 3 else color)

    def tube(self, path, radius, color, sides=6):
        path = np.asarray(path, float)
        t = np.gradient(path, axis=0)
        t /= np.maximum(np.linalg.norm(t, axis=1, keepdims=True), 1e-9)
        ref = np.array([0.13, 0.2, 1.0]) if abs(t[0][2]) < 0.8 else np.array([1.0, 0.1, 0])
        u = np.cross(t, ref)
        u /= np.maximum(np.linalg.norm(u, axis=1, keepdims=True), 1e-9)
        w = np.cross(t, u)
        a = np.arange(sides) / sides * 2 * np.pi
        radius = np.broadcast_to(radius, len(path))
        ring = u[:, None] * np.cos(a)[None, :, None] + w[:, None] * np.sin(a)[None, :, None]
        self.grid(path[:, None] + ring * radius[:, None, None], True, color)

    def ring(self, center, radius, thick, color, axis='z', stretch=(1, 1)):
        a = np.linspace(0, 2 * np.pi, 25)
        c, s = np.cos(a) * radius * stretch[0], np.sin(a) * radius * stretch[1]
        zero = np.zeros_like(a)
        path = np.stack([c, s, zero] if axis == 'z' else [zero, s, c] if axis == 'x' else [c, zero, s], 1)
        self.tube(np.asarray(center) + path, thick, color)

    def ball(self, center, radii, color, bumps=0.0, detail=18, tint=0.25):
        """Esfera irregular: um tufo de cabelo crespo."""
        th = np.linspace(0, np.pi, detail)[:, None]
        ph = (np.arange(detail * 2) / (detail * 2) * 2 * np.pi)[None]
        d = np.stack([np.sin(th) * np.cos(ph), np.cos(th) * np.ones_like(ph), -np.sin(th) * np.sin(ph)], -1)
        noise = self.rng.random(d.shape[:2])
        noise[:, 0] = noise[:, -1]
        noise[0], noise[-1] = 0.5, 0.5
        p = np.asarray(center) + d * np.asarray(radii) * (1 + bumps * (noise[..., None] - 0.5))
        shade = 1 + tint * (noise[..., None] - 0.6) * 2
        self.grid(p, True, np.asarray(color) * np.clip(shade, 0.3, 2), inward=False)

    def scalp(self, azimuth, height, grow=1.0):
        """Ponto do crânio: azimute 0 = testa, pi = nuca; altura de -1 a 1."""
        h = self.h
        r = np.sqrt(max(0.0, 1 - height ** 2))
        return h['center'] + np.array([np.sin(azimuth) * r, height, np.cos(azimuth) * r]) * h['radii'] * grow

    # --- Peças ---------------------------------------------------------------------
    def make(self, name, cfg):
        getattr(self, name)(cfg)

    def locs(self, cfg):
        h = self.h
        base = rgb(cfg['hair_color'])
        capped = 'rasta_cap' in cfg['gear']
        rows = [0.12, 0.42, 0.7, 0.9]
        for r, height in enumerate(rows):
            count = [26, 24, 18, 10][r]
            for i in range(count):
                front = 1.22 if height < 0.5 else 0.75
                az = front + (2 * np.pi - 2 * front) * (i + 0.5 * (r % 2)) / count
                az += self.rng.normal(0, 0.04)
                start = self.scalp(az, height, 0.98)
                out = np.array([np.sin(az), 0, np.cos(az)])
                rim = h['center'] + out * h['radii'] * (1.12 + 0.05 * r + self.rng.random() * 0.06)
                end_y = h['shoulder'] - self.rng.uniform(0.1, 0.55)
                n = 12
                t = np.linspace(0, 1, n)[:, None]
                hang = np.minimum(1, t * 3.2)
                p = start + (np.array([rim[0], start[1], rim[2]]) - start) * np.sin(hang * np.pi / 2)
                p[:, 1] = start[1] + 0.12 * np.sin(np.pi * np.minimum(1, t[:, 0] * 3)) * (height > 0.3) + \
                    (end_y - start[1]) * t[:, 0] ** 1.25
                # Abre um pouco sobre os ombros e as costas
                p += out * [0.32, 0, 0.42] * t ** 2
                p += self.rng.normal(0, 0.016, (n, 3)) * t
                thick = 0.052 * (1 - 0.25 * t[:, 0]) * (1 + 0.14 * np.sin(np.arange(n) * 2.4 + i))
                self.tube(p, thick, base * self.rng.uniform(0.75, 1.5), 5)
        if not capped:
            self.ball(h['center'] + [0, 0.02, -0.03], h['radii'] * 1.025, base, 0.03)

    def rasta_cap(self, cfg):
        h = self.h
        colors = [rgb(c) for c in ('#1c2a22', '#1f7f45', '#e3b021', '#b52c22', '#b52c22')]
        rows, cols = 26, 40
        p, c = np.zeros((rows, cols, 3)), np.zeros((rows, cols, 3))
        for r in range(rows):
            k = r / (rows - 1)
            y = 0.22 + 1.08 * np.sin(k * np.pi / 2)
            size = (1.07 + 0.2 * np.sin(np.pi * min(1, k * 1.25))) * np.sqrt(max(0, 1 - k ** 3.2))
            for i in range(cols):
                az = i / cols * 2 * np.pi
                # Mais baixo na nuca e com volume atrás, onde ficam os dreads
                drop = -0.16 * (1 - np.cos(az)) / 2 * (1 - k)
                rib = 1 + 0.012 * np.cos(i * np.pi)
                p[r, i] = h['center'] + [np.sin(az) * h['radii'][0] * size * rib,
                                         h['radii'][1] * (y + drop),
                                         np.cos(az) * h['radii'][2] * size * rib - 0.16 * k]
            band = 0 if k < 0.1 else 1 if k < 0.32 else 2 if k < 0.55 else 3
            c[r] = colors[band] * (0.9 + 0.2 * (r % 2))
        self.grid(p, True, c)

    def hat_band(self, color):
        """Fita em volta da copa, medida no próprio chapéu."""
        v = self.h['hat']
        middle = (v.max(0) + v.min(0)) / 2
        low = self.h['center'][1] + self.h['radii'][1] * 0.62
        cols = 40
        p = np.zeros((3, cols, 3))
        for r in range(3):
            y = low + r * 0.1
            for i in range(cols):
                a = i / cols * 2 * np.pi
                near = np.abs(v[:, 1] - y) < 0.14
                d = v[near] - middle
                turn = np.abs((np.arctan2(d[:, 0], d[:, 2]) - a + np.pi) % (2 * np.pi) - np.pi) < 0.3
                radius = np.percentile(np.hypot(d[turn, 0], d[turn, 2]), 50) if turn.any() else 0.8
                p[r, i] = [middle[0] + np.sin(a) * (radius + 0.03), y, middle[2] + np.cos(a) * (radius + 0.03)]
        p = (p + np.roll(p, 1, 1) + np.roll(p, -1, 1)) / 3
        self.grid(p, True, rgb(color))

    def topknot(self, cfg):
        """Coque de dreads no alto da cabeça."""
        h = self.h
        base = rgb(cfg['hair_color'])
        c = h['center'] + h['radii'] * [0, 1.12, -0.12]
        self.ball(c, [0.3, 0.26, 0.3], base * 0.7, 0.05, 10)
        for i in range(9):
            a = np.linspace(0, 2 * np.pi, 13) + i
            tilt = i / 9 * np.pi
            loop = np.stack([np.cos(a) * 0.33, np.sin(a) * 0.27 * np.sin(tilt), np.sin(a) * 0.33 * np.cos(tilt)], 1)
            self.tube(c + loop + [0, 0.05, 0], 0.06, base * self.rng.uniform(0.8, 1.5), 5)
        for i in range(22):
            az = i / 22 * 2 * np.pi
            p = np.array([self.scalp(az, y, 1.03) for y in np.linspace(0.45, 0.97, 6)])
            self.tube(p, 0.055, base * self.rng.uniform(0.8, 1.5), 5)

    def headband(self, cfg):
        h = self.h
        cols = 48
        for b, color in enumerate(cfg['band']):
            y = 0.36 + b * 0.12
            p = np.zeros((3, cols, 3))
            for r in range(3):
                for i in range(cols):
                    az = i / cols * 2 * np.pi
                    lift = 0.10 * np.cos(az)
                    p[r, i] = self.scalp(az, min(0.95, y + r * 0.06 + lift), 1.075 + (0.012 if r == 1 else 0))
            self.grid(p, True, rgb(color))

    def afro(self, cfg):
        h = self.h
        self.puffy(h['center'] + [0, 0.32, -0.2], h['radii'] * [1.52, 1.34, 1.32], cfg['hair_color'], 330, 0.175)

    def curls(self, cfg):
        h = self.h
        self.puffy(h['center'] + [0, 0.12, -0.3], h['radii'] * [1.62, 1.42, 1.2], cfg['hair_color'], 290, 0.22)
        for side in (-1, 1):
            self.puffy(h['center'] + [side * h['radii'][0] * 1.22, -0.85, -0.25], np.array([0.42, 0.75, 0.55]),
                       cfg['hair_color'], 70, 0.19)

    def puffs(self, cfg):
        h = self.h
        color = cfg['hair_color']
        self.ball(h['center'] + [0, 0.03, -0.06], h['radii'] * 1.03, rgb(color), 0.02)
        for side in (-1, 1):
            c = h['center'] + [side * h['radii'][0] * 0.95, h['radii'][1] * 0.88, -0.12]
            self.puffy(c, np.array([0.52, 0.5, 0.5]), color, 90, 0.18)

    def puffy(self, center, radii, color, count, size):
        """Volume crespo: um núcleo coberto de cachos pequenos, sem invadir o rosto."""
        h = self.h
        base = rgb(color)
        self.ball(center, np.asarray(radii) * 0.9, base * 0.7, 0.06, 22)
        k = np.arange(count) + 0.5
        phi, theta = np.arccos(1 - 2 * k / count), np.pi * (1 + 5 ** 0.5) * k
        for x, y, z in np.stack([np.sin(phi) * np.cos(theta), np.cos(phi), np.sin(phi) * np.sin(theta)], 1):
            p = np.asarray(center) + np.array([x, y, z]) * radii * self.rng.uniform(0.9, 1.0)
            if self.on_face(p, size):
                continue
            self.ball(p, np.full(3, size * self.rng.uniform(0.75, 1.15)), base * self.rng.uniform(0.8, 1.7), 0.25, 5, 0.3)

    def on_face(self, p, margin):
        h = self.h
        return p[2] > h['center'][2] + h['radii'][2] * 0.35 and p[1] < h['hairline'] + margin and \
            abs(p[0]) < h['radii'][0] * 1.02

    def glasses(self, cfg):
        h = self.h
        color = rgb(cfg['frame'])
        for eye in h['eyes']:
            self.ring([eye[0], eye[1] - 0.02, h['lens_z']], 0.235, 0.018, color, stretch=(1.05, 0.9))
        l, r = h['eyes']
        self.tube([[l[0] - 0.24, l[1] + 0.02, h['lens_z']], [0, l[1] + 0.07, h['lens_z'] + 0.05],
                   [r[0] + 0.24, r[1] + 0.02, h['lens_z']]], 0.016, color)
        for eye, side in zip(h['eyes'], (1, -1)):
            x = side * h['radii'][0] * 1.03
            self.tube([[eye[0] + side * 0.24, eye[1] + 0.04, h['lens_z']], [x, eye[1] + 0.05, h['lens_z'] - 0.28],
                       [x, eye[1] + 0.02, h['ear'][2]]], 0.014, color)

    def lens(self, cfg):
        """As lentes coloridas são uma malha à parte, por serem translúcidas."""

    def lens_mesh(self, cfg):
        h = self.h
        g = Gear(h)
        for eye in h['eyes']:
            a = np.arange(24) / 24 * 2 * np.pi
            rim = np.stack([np.cos(a) * 0.245, np.sin(a) * 0.21, np.zeros(24)], 1) + [eye[0], eye[1] - 0.02, h['lens_z']]
            pos = np.vstack([rim.mean(0) + [0, 0, 0.02], rim])
            g.add(pos, np.tile([0.0, 0, 1], (25, 1)), [[0, i + 1, (i + 1) % 24 + 1] for i in range(24)], rgb(cfg['lens']))
        return g

    def hoops(self, cfg):
        x, y, z = self.h['ear']
        for side in (-1, 1):
            self.ring([side * (x + 0.03), y - 0.42, z + 0.05], 0.2, 0.016, rgb('#e2b04a'), axis='x')

    def flower(self, cfg):
        h = self.h
        c = h['center'] + h['radii'] * [1.12, 0.62, 0.78]
        for i in range(5):
            a = i / 5 * 2 * np.pi
            self.ball(c + [np.cos(a) * 0.15, np.sin(a) * 0.15, -np.cos(a) * 0.06], [0.13, 0.13, 0.06], rgb('#e8455f'), 0, 8, 0)
        self.ball(c + [0.03, 0, 0.05], [0.07, 0.07, 0.06], rgb('#f6cf4a'), 0, 8, 0)

    def mesh(self):
        return dict(pos=np.vstack(self.pos), nor=np.vstack(self.nor), col=np.vstack(self.col), tris=np.vstack(self.tri))
