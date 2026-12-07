// Print what is inside GLB files: node tools/glbinfo.mjs public/models/*.glb
import fs from 'fs';
for (const f of process.argv.slice(2)) {
  const b = fs.readFileSync(f), len = b.readUInt32LE(12), j = JSON.parse(b.slice(20, 20 + len).toString());
  let tris = 0; const attrs = new Set();
  for (const m of j.meshes || []) for (const p of m.primitives) { tris += (p.indices !== undefined ? j.accessors[p.indices].count : j.accessors[p.attributes.POSITION].count) / 3; Object.keys(p.attributes).forEach((a) => attrs.add(a)); }
  const acc = j.accessors.filter((a) => a.min && a.type === 'VEC3');
  const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
  for (const m of j.meshes || []) for (const p of m.primitives) { const a = j.accessors[p.attributes.POSITION]; for (let i = 0; i < 3; i++) { mn[i] = Math.min(mn[i], a.min[i]); mx[i] = Math.max(mx[i], a.max[i]); } }
  console.log(`${f}: ${(b.length / 1024).toFixed(0)} kB, ${tris} tris, nodes ${j.nodes.map((n) => n.name).join(',')}, mats ${(j.materials || []).map((m) => m.name).join(',')}, attrs ${[...attrs].join(',')}, images ${(j.images || []).length}, skins ${(j.skins || []).length}, bbox ${mn.map((v) => v.toFixed(2))} .. ${mx.map((v) => v.toFixed(2))}`);
}
