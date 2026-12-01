#!/usr/bin/env node
/**
 * SCOUT3D · © SCOUT SYSTEM
 * 手遊級光柵化（回答「手遊 3D 公仔係點做出嚟」）
 *
 * 原本 tools/proto_body.mjs 嘅 render() 有三個手遊一定唔會犯嘅錯：
 *   ① flat shading —— 每個三角一個顏色，曲面變成一格格（你用「波波人」形容嗰種）
 *   ② 冇抗鋸齒 —— 邊緣起樓梯
 *   ③ 只有一個硬光 —— 暗面死黑，冇手遊嘅「通透感」
 *
 * 呢個檔做三樣：
 *   ① 逐頂點法線插值（Gouraud）→ 曲面平滑
 *   ② 4× 超取樣（super-sampling）→ 邊緣乾淨
 *   ③ 三光（主光 + 補光 + 邊光）+ 半球環境光 → 手遊質感
 *
 * 全部 CPU，零 dependency，同 render() 一樣輸出 PNG。
 */
import * as THREE from 'three';
import { encodePNG } from './proto_body.mjs';
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

const L_KEY = new THREE.Vector3(-0.45, 0.75, 0.52).normalize(); // 主光（左上）
const L_FILL = new THREE.Vector3(0.62, 0.18, 0.55).normalize(); // 補光（右下）
const L_RIM = new THREE.Vector3(0.1, 0.55, -0.85).normalize(); // 邊光（後上）
const SKY = [0.62, 0.70, 0.86]; // 半球光上半（天空藍）
const GROUND = [0.38, 0.34, 0.30]; // 半球光下半（地色）

/**
 * @param {Array<{tri: THREE.Vector3[], colour: number[], normal?: THREE.Vector3[]}>} tris
 * @param {number} W 輸出闊
 * @param {number} H 輸出高
 */
export function renderSmooth(tris, W, H, opts = {}) {
  const {
    bg = [0.10, 0.12, 0.16],
    camZ = 200,
    fov = 0.82,
    target = 55,
    ss = 3, // 每軸超取樣倍數（3 → 9 個樣本）
    exposure = 1.0,
    ambient = 0.46,
  } = opts;

  const SW = Math.round(W * ss);
  const SH = Math.round(H * ss);
  const img = new Float32Array(SW * SH * 3);
  for (let i = 0; i < SW * SH; i++) img.set(bg, i * 3);
  const depth = new Float32Array(SW * SH).fill(Infinity);

  const focal = SH / (2 * Math.tan(fov / 2));
  const proj = (v) => {
    const z = camZ - v.z;
    return [SW / 2 + (v.x * focal) / z, SH / 2 - ((v.y - target) * focal) / z, z];
  };

  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

  for (const { tri, colour, normal: normals } of tris) {
    const n0 = new THREE.Vector3().subVectors(tri[1], tri[0]).cross(new THREE.Vector3().subVectors(tri[2], tri[0]));
    if (n0.lengthSq() === 0) continue;
    n0.normalize();

    const centre = tri[0].clone().add(tri[1]).add(tri[2]).multiplyScalar(1 / 3);
    const view = new THREE.Vector3(0, 0, camZ).sub(centre).normalize();
    const facing = n0.dot(view) >= 0;
    const fc = facing ? 1 : -1;

    // 逐頂點法線：有就用（平滑），冇就用面法線（退化成 flat）
    const nv = normals ?? [n0, n0, n0];

    const p = tri.map(proj);
    const minX = Math.max(0, Math.floor(Math.min(p[0][0], p[1][0], p[2][0])));
    const maxX = Math.min(SW - 1, Math.ceil(Math.max(p[0][0], p[1][0], p[2][0])));
    const minY = Math.max(0, Math.floor(Math.min(p[0][1], p[1][1], p[2][1])));
    const maxY = Math.min(SH - 1, Math.ceil(Math.max(p[0][1], p[1][1], p[2][1])));
    if (maxX < 0 || maxY < 0 || minX >= SW || minY >= SH) continue;

    const edge = (a, b, px, py) => (b[0] - a[0]) * (py - a[1]) - (b[1] - a[1]) * (px - a[0]);
    const area = edge(p[0], p[1], p[2][0], p[2][1]);
    if (Math.abs(area) < 1e-9) continue;
    const sign = area > 0 ? 1 : -1;

    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const px = x + 0.5;
        const py = y + 0.5;
        const e0 = edge(p[1], p[2], px, py) * sign;
        const e1 = edge(p[2], p[0], px, py) * sign;
        const e2 = edge(p[0], p[1], px, py) * sign;
        if (e0 < 0 || e1 < 0 || e2 < 0) continue;
        const sum = e0 + e1 + e2;
        const i = y * SW + x;
        const z = (e0 * p[0][2] + e1 * p[1][2] + e2 * p[2][2]) / sum;
        if (z >= depth[i]) continue;
        depth[i] = z;

        // 重心座標 → 插值法線
        const b0 = e0 / sum;
        const b1 = e1 / sum;
        const b2 = e2 / sum;
        const nx = nv[0].x * b0 + nv[1].x * b1 + nv[2].x * b2;
        const ny = nv[0].y * b0 + nv[1].y * b1 + nv[2].y * b2;
        const nz = nv[0].z * b0 + nv[1].z * b1 + nv[2].z * b2;
        const nl = Math.hypot(nx, ny, nz) || 1;
        const n = { x: (nx / nl) * fc, y: (ny / nl) * fc, z: (nz / nl) * fc };

        // 三光
        const key = Math.max(0, n.x * L_KEY.x + n.y * L_KEY.y + n.z * L_KEY.z);
        const fill = Math.max(0, n.x * L_FILL.x + n.y * L_FILL.y + n.z * L_FILL.z);
        const rim = Math.max(0, n.x * L_RIM.x + n.y * L_RIM.y + n.z * L_RIM.z);
        // 半球環境光：按法線 y 混天空／地色
        const up = (n.y + 1) / 2;
        const hemi = mix(GROUND, SKY, up);

        const lum = 0.60 * key + 0.16 * fill + 0.10 * rim + ambient;
        const spec = Math.pow(key, 28) * 0.18;

        const col = [
          Math.min(1, colour[0] * (lum * hemi[0] * 1.55) + spec),
          Math.min(1, colour[1] * (lum * hemi[1] * 1.55) + spec),
          Math.min(1, colour[2] * (lum * hemi[2] * 1.55) + spec),
        ];
        img[i * 3] = col[0] * exposure;
        img[i * 3 + 1] = col[1] * exposure;
        img[i * 3 + 2] = col[2] * exposure;
      }
    }
  }

  // 超取樣降採樣（呢一步就係抗鋸齒）
  // 注意：proto_body.encodePNG 食 **0–1 float RGB**（唔係 0–255 RGBA）
  const out = new Float32Array(W * H * 3);
  const inv = 1 / (ss * ss);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      let r = 0;
      let g = 0;
      let b = 0;
      for (let sy = 0; sy < ss; sy++) {
        for (let sx = 0; sx < ss; sx++) {
          const i = ((y * ss + sy) * SW + (x * ss + sx)) * 3;
          r += img[i];
          g += img[i + 1];
          b += img[i + 2];
        }
      }
      const o = (y * W + x) * 3;
      out[o] = Math.min(1, Math.max(0, r * inv));
      out[o + 1] = Math.min(1, Math.max(0, g * inv));
      out[o + 2] = Math.min(1, Math.max(0, b * inv));
    }
  }
  return out;
}

/** 由 THREE.Mesh 收三角 + 逐頂點法線（平滑着色用） */
export function collectSmooth(root, rotY = 0) {
  const out = [];
  const m = new THREE.Matrix4().makeRotationY(rotY);
  const nrm = new THREE.Matrix3().getNormalMatrix(m);
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    if (!o.isMesh) return;
    const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry;
    if (!g.attributes.normal) g.computeVertexNormals();
    const pos = g.attributes.position;
    const nor = g.attributes.normal;
    const col = o.material.color;
    const colour = [col.r, col.g, col.b];
    const mw = new THREE.Matrix4().multiplyMatrices(m, o.matrixWorld);
    const nm = new THREE.Matrix3().getNormalMatrix(mw);
    for (let i = 0; i < pos.count; i += 3) {
      const tri = [];
      const normal = [];
      for (let k = 0; k < 3; k++) {
        const v = new THREE.Vector3(pos.getX(i + k), pos.getY(i + k), pos.getZ(i + k)).applyMatrix4(mw);
        tri.push(v);
        const nn = new THREE.Vector3(nor.getX(i + k), nor.getY(i + k), nor.getZ(i + k)).applyMatrix3(nm);
        if (nn.lengthSq() > 0) nn.normalize();
        normal.push(nn);
      }
      out.push({ tri, colour, normal });
    }
  });
  void nrm;
  return out;
}

/** 寫 PNG（自動開目錄）；img 係 0–1 float RGB */
export function writePNG(path, img, W, H) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, encodePNG(img, W, H));
}

/* ============================================================
 * 卡通着色（cel / toon）— 手遊真正用嘅那一類
 * ============================================================
 * 手遊（原神、崩壞、王者）唔係靠「圓滑」，而係靠：
 *   ① 光照**分級**（唔係連續漸變，係 3–4 段硬邊）
 *   ② 邊光（rim）勾出輪廓
 *   ③ 手繪貼圖（布紋、皺褶、面部）
 * 呢個函數做 ① ②，第 ③ 樣要人手畫，程式做唔到。
 */
export function renderToon(tris, W, H, opts = {}) {
  const {
    bg = [0.10, 0.12, 0.16],
    camZ = 200,
    fov = 0.82,
    target = 55,
    bands = 3, // 光照分幾段
    rimAmt = 0.22,
    outline = true,
    outlineCol = [0.06, 0.05, 0.07],
    outlineW = 1.4,
  } = opts;

  const img = new Float32Array(W * H * 3).fill(0);
  for (let i = 0; i < W * H; i++) img.set(bg, i * 3);
  const depth = new Float32Array(W * H).fill(Infinity);
  const gn = new Float32Array(W * H * 3); // 法線緩衝（邊緣偵測用）

  const focal = H / (2 * Math.tan(fov / 2));
  const proj = (v) => {
    const z = camZ - v.z;
    return [W / 2 + (v.x * focal) / z, H / 2 - ((v.y - target) * focal) / z, z];
  };
  const L = new THREE.Vector3(-0.42, 0.72, 0.55).normalize();
  const RIM = new THREE.Vector3(0.25, 0.35, -0.90).normalize();

  for (const { tri, colour, normal: normals } of tris) {
    const n0 = new THREE.Vector3().subVectors(tri[1], tri[0]).cross(new THREE.Vector3().subVectors(tri[2], tri[0]));
    if (n0.lengthSq() === 0) continue;
    n0.normalize();
    const centre = tri[0].clone().add(tri[1]).add(tri[2]).multiplyScalar(1 / 3);
    const view = new THREE.Vector3(0, 0, camZ).sub(centre).normalize();
    const fc = n0.dot(view) >= 0 ? 1 : -1;
    const nv = normals ?? [n0, n0, n0];

    const p = tri.map(proj);
    const minX = Math.max(0, Math.floor(Math.min(p[0][0], p[1][0], p[2][0])));
    const maxX = Math.min(W - 1, Math.ceil(Math.max(p[0][0], p[1][0], p[2][0])));
    const minY = Math.max(0, Math.floor(Math.min(p[0][1], p[1][1], p[2][1])));
    const maxY = Math.min(H - 1, Math.ceil(Math.max(p[0][1], p[1][1], p[2][1])));
    if (maxX < 0 || maxY < 0 || minX >= W || minY >= H) continue;

    const edge = (a, b, px, py) => (b[0] - a[0]) * (py - a[1]) - (b[1] - a[1]) * (px - a[0]);
    const area = edge(p[0], p[1], p[2][0], p[2][1]);
    if (Math.abs(area) < 1e-9) continue;
    const sign = area > 0 ? 1 : -1;

    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const px = x + 0.5;
        const py = y + 0.5;
        const e0 = edge(p[1], p[2], px, py) * sign;
        const e1 = edge(p[2], p[0], px, py) * sign;
        const e2 = edge(p[0], p[1], px, py) * sign;
        if (e0 < 0 || e1 < 0 || e2 < 0) continue;
        const sum = e0 + e1 + e2;
        const i = y * W + x;
        const z = (e0 * p[0][2] + e1 * p[1][2] + e2 * p[2][2]) / sum;
        if (z >= depth[i]) continue;
        depth[i] = z;

        const b0 = e0 / sum;
        const b1 = e1 / sum;
        const b2 = e2 / sum;
        let nx = nv[0].x * b0 + nv[1].x * b1 + nv[2].x * b2;
        let ny = nv[0].y * b0 + nv[1].y * b1 + nv[2].y * b2;
        let nz = nv[0].z * b0 + nv[1].z * b1 + nv[2].z * b2;
        const nl = Math.hypot(nx, ny, nz) || 1;
        nx = (nx / nl) * fc;
        ny = (ny / nl) * fc;
        nz = (nz / nl) * fc;
        gn[i * 3] = nx;
        gn[i * 3 + 1] = ny;
        gn[i * 3 + 2] = nz;

        // ---- 分級光照（呢個就係「卡通感」來源）----
        const ndl = nx * L.x + ny * L.y + nz * L.z;
        const raw = Math.max(0, ndl); // 0..1
        const q = Math.min(bands - 1, Math.floor(raw * bands)) / (bands - 1); // 0, .5, 1
        const shade = 0.52 + 0.48 * q; // 暗面唔會死黑
        const rim = Math.pow(Math.max(0, nx * RIM.x + ny * RIM.y + nz * RIM.z), 2.2) * rimAmt;
        const c = [
          Math.min(1, colour[0] * shade + rim),
          Math.min(1, colour[1] * shade + rim),
          Math.min(1, colour[2] * shade + rim),
        ];
        img[i * 3] = c[0];
        img[i * 3 + 1] = c[1];
        img[i * 3 + 2] = c[2];
      }
    }
  }

  // ---- 邊線：只描輪廓（silhouette）----
  // 之前同時描「折邊」（法線差 > 0.55），結果腮紅、眼、袋邊全部勾出雜訊。
  // 手遊嘅描邊其實多數只描外輪廓（+ 少數硬邊），所以呢度只做 silhouette。
  if (outline) {
    const mask = new Uint8Array(W * H);
    const R = Math.max(1, Math.round(outlineW));
    for (let y = R; y < H - R; y++) {
      for (let x = R; x < W - R; x++) {
        const i = y * W + x;
        if (depth[i] === Infinity) continue;
        for (let dy = -R; dy <= R && !mask[i]; dy++) {
          for (let dx = -R; dx <= R; dx++) {
            if (depth[(y + dy) * W + (x + dx)] === Infinity) {
              mask[i] = 1;
              break;
            }
          }
        }
      }
    }
    for (let i = 0; i < W * H; i++) {
      if (!mask[i]) continue;
      img[i * 3] = outlineCol[0];
      img[i * 3 + 1] = outlineCol[1];
      img[i * 3 + 2] = outlineCol[2];
    }
  }

  return img;
}
