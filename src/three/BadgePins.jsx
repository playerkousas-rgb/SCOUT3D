// SCOUT3D · © SCOUT SYSTEM — v1.0
// 徽章定位點（pin）層：喺 3D 公仔身上直接指出「邊度有章」，唔使用戶喺側欄逐個對。
//
// 為咩要呢個（參考市面上 3D configurator 嘅共識）：
//   Weber／Jaguar／Penny Skateboards 都用「接觸點（pin）」而唔係側欄列表，
//   因為用戶一望就知邊個部位可以撳；撳落去就跳到嗰個部位。
//   Smashing Magazine：「tap on a pin and be brought to the area of interest」。
//
// 呢個圖層**只係顯示用**，完全唔會改動徽章幾何或位置，
// 所以「章準確」唔受影響 —— 佢只係把已算好嘅位置投影成 2D 點。

import * as THREE from 'three';

/**
 * @param {object} props
 * @param {Map} props.registry 徽章 mesh 登記表（key → mesh）
 * @param {number} props.width 畫布闊（CSS px）
 * @param {number} props.height 畫布高（CSS px）
 * @param {(pos: THREE.Vector3) => object} props.project 由世界座標投影成 {x, y, visible}
 * @param {string|null} props.selected 而家揀咗邊個章
 * @param {(id: string) => void} props.onPick 撳 pin
 */
export default function BadgePins({ registry, pins, selected, onPick }) {
  void registry;
  const list = pins ?? [];
  if (!list.length) return null;
  return (
    <div className="pins" aria-hidden="true">
      {list.map((p) => (
        <button
          key={p.id}
          type="button"
          className={`pin${selected === p.id ? ' pin--on' : ''}${p.tiny ? ' pin--tiny' : ''}`}
          style={{ left: `${p.x}px`, top: `${p.y}px` }}
          title={p.label}
          aria-label={p.label}
          onClick={() => onPick?.(p.id)}
        >
          <span className="pin__dot" />
        </button>
      ))}
    </div>
  );
}

/** 由 registry 計出每個章喺畫面嘅位置（每幀由 Scene 呼叫） */
export function computePins(registry, camera, size, selected) {
  if (!registry || !camera || !size?.width) return [];
  const out = [];
  const v = new THREE.Vector3();
  const seen = new Set();
  for (const [key, mesh] of registry.entries()) {
    if (!mesh) continue;
    // 進步獎章一個 id 有幾格 → 只出一個 pin（用第一格）
    const id = key.split('-')[0];
    if (seen.has(id)) continue;
    mesh.getWorldPosition(v);
    v.project(camera);
    // 背面嘅章（投影後 z > 1 或喺相機後面）唔顯示
    if (v.z > 1 || v.z < -1) continue;
    const x = (v.x * 0.5 + 0.5) * size.width;
    const y = (-v.y * 0.5 + 0.5) * size.height;
    if (x < -40 || y < -40 || x > size.width + 40 || y > size.height + 40) continue;
    // 判斷喺正面定背面：用相機方向 dot 章嘅法線
    const dir = new THREE.Vector3();
    camera.getWorldDirection(dir);
    const n = new THREE.Vector3(0, 0, 1).applyQuaternion(mesh.getWorldQuaternion(new THREE.Quaternion()));
    if (n.dot(dir) > 0.12) continue; // 背向相機 → 唔顯示
    seen.add(id);
    out.push({
      id,
      x: Math.round(x),
      y: Math.round(y),
      label: id,
      tiny: selected === id,
    });
  }
  return out;
}
