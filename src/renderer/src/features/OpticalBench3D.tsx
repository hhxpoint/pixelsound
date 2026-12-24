import { useEffect, useRef, useState } from 'react'
import { useAppStore, useResolvedTheme } from '../stores'

type Vec3 = [number, number, number]

function buildPrismPlanes(): Array<[number, number, number, number]> {
  const xL = 0.55
  const xR = 0.45
  const ax = 0.06
  const H = 1.3
  const ay = -1.1 + H
  const hypL = Math.hypot(H, ax + xL)
  const hypR = Math.hypot(H, xR - ax)
  const nLx = -H / hypL
  const nLy = (ax + xL) / hypL
  const nRx = H / hypR
  const nRy = (xR - ax) / hypR
  return [
    [0, -1, 0, 1.1],
    [nLx, nLy, 0, nLx * ax + nLy * ay],
    [nRx, nRy, 0, nRx * ax + nRy * ay],
    [0, 0, 1, 0.6],
    [0, 0, -1, 0.6]
  ]
}

const PLANES: ReadonlyArray<readonly [number, number, number, number]> =
  buildPrismPlanes()
const PLANE_FLAT = new Float32Array(PLANES.flat())
const PRISM_CENTER: Vec3 = [0, 0.29, 0]
const FLOOR_Y = -0.95
const IORS = [1.7, 1.65, 1.6, 1.55, 1.5] as const
const BEAM_SRC: Vec3 = [-2.02676, -0.16452, 0.51839]
const BEAM_DIR: Vec3 = norm([0.9835801, 0.077262, -0.1630977])
const BASE_YAW = 0.75

function sub(a: Vec3, b: Vec3): Vec3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
}
function add(a: Vec3, b: Vec3): Vec3 {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
}
function scale(a: Vec3, s: number): Vec3 {
  return [a[0] * s, a[1] * s, a[2] * s]
}
function dot(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}
function norm(a: Vec3): Vec3 {
  const len = Math.hypot(a[0], a[1], a[2]) || 1
  return [a[0] / len, a[1] / len, a[2] / len]
}

type Mat3 = number[]

function rotY(ay: number): Mat3 {
  const cy = Math.cos(ay)
  const sy = Math.sin(ay)
  return [cy, 0, sy, 0, 1, 0, -sy, 0, cy]
}

function applyMat(m: Mat3, v: Vec3): Vec3 {
  return [
    m[0] * v[0] + m[1] * v[1] + m[2] * v[2],
    m[3] * v[0] + m[4] * v[1] + m[5] * v[2],
    m[6] * v[0] + m[7] * v[1] + m[8] * v[2]
  ]
}

function transpose(m: Mat3): Mat3 {
  return [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]]
}

function refractVec(i: Vec3, n: Vec3, eta: number): Vec3 {
  const cosi = -dot(n, i)
  const k = 1 - eta * eta * (1 - cosi * cosi)
  if (k < 0) return norm(sub(i, scale(n, 2 * dot(i, n))))
  return norm(add(scale(i, eta), scale(n, eta * cosi - Math.sqrt(k))))
}

interface LocalHit {
  tNear: number
  tFar: number
  nNear: Vec3
  nFar: Vec3
}

function intersectLocal(ro: Vec3, rd: Vec3): LocalHit | null {
  let tNear = -1e5
  let tFar = 1e5
  let nNear: Vec3 = [0, 0, 0]
  let nFar: Vec3 = [0, 0, 0]
  for (const [nx, ny, nz, d] of PLANES) {
    const sd = nx * ro[0] + ny * ro[1] + nz * ro[2] - d
    const dn = nx * rd[0] + ny * rd[1] + nz * rd[2]
    if (Math.abs(dn) < 1e-8) {
      if (sd > 0) return null
      continue
    }
    const t = -sd / dn
    if (dn < 0) {
      if (t > tNear) {
        tNear = t
        nNear = [nx, ny, nz]
      }
    } else if (t < tFar) {
      tFar = t
      nFar = [nx, ny, nz]
    }
  }
  if (tNear > tFar || tFar <= 0) return null
  return { tNear, tFar, nNear, nFar }
}

function traceDispersion(rot: Mat3): {
  entry: Vec3
  exits: [Vec3, Vec3, Vec3, Vec3, Vec3]
  lands: [Vec3, Vec3, Vec3, Vec3, Vec3]
} {
  const inv = transpose(rot)
  const roLocal = applyMat(inv, sub(BEAM_SRC, PRISM_CENTER))
  const rdLocal = applyMat(inv, BEAM_DIR)
  const first = intersectLocal(roLocal, rdLocal)
  if (!first) {
    const p = add(BEAM_SRC, scale(BEAM_DIR, 2.0))
    const f = sub(p, PRISM_CENTER)
    const exits: [Vec3, Vec3, Vec3, Vec3, Vec3] = [p, p, p, p, p]
    const lands: [Vec3, Vec3, Vec3, Vec3, Vec3] = [
      [f[0], FLOOR_Y, f[2]],
      [f[0] + 0.1, FLOOR_Y, f[2]],
      [f[0] + 0.2, FLOOR_Y, f[2]],
      [f[0] + 0.3, FLOOR_Y, f[2]],
      [f[0] + 0.4, FLOOR_Y, f[2]]
    ]
    return { entry: p, exits, lands }
  }
  const entryLocal = add(roLocal, scale(rdLocal, first.tNear))
  const entryNWorld = norm(applyMat(rot, first.nNear))
  const entryWorld = add(PRISM_CENTER, applyMat(rot, entryLocal))

  const exits: Vec3[] = []
  const lands: Vec3[] = []
  for (const ior of IORS) {
    const dirInLocal = norm(applyMat(inv, refractVec(BEAM_DIR, entryNWorld, 1 / ior)))
    const insideStart = add(entryLocal, scale(dirInLocal, 1e-4))
    const exitHit = intersectLocal(insideStart, dirInLocal)
    if (!exitHit) {
      exits.push(entryWorld)
      lands.push([entryWorld[0], FLOOR_Y, entryWorld[2]])
      continue
    }
    const exitLocal = add(insideStart, scale(dirInLocal, exitHit.tFar))
    const outNLocal = exitHit.nFar
    let outDirLocal = refractVec(dirInLocal, scale(outNLocal, -1), ior)
    if (dot(outDirLocal, outNLocal) < 0.001) {
      const reflected = norm(
        sub(dirInLocal, scale(outNLocal, 2 * dot(dirInLocal, outNLocal)))
      )
      const retry = intersectLocal(
        add(exitLocal, scale(reflected, 1e-3)),
        reflected
      )
      if (retry) {
        const rExitLocal = add(
          add(exitLocal, scale(reflected, 1e-3)),
          scale(reflected, retry.tFar)
        )
        const rOut = refractVec(reflected, scale(retry.nFar, -1), ior)
        const rOutW = norm(applyMat(rot, rOut))
        const rPosW = add(PRISM_CENTER, applyMat(rot, rExitLocal))
        const tLand = Math.max(0.5, (FLOOR_Y - rPosW[1]) / Math.min(rOutW[1], -0.08))
        exits.push(rPosW)
        lands.push(add(rPosW, scale(rOutW, tLand)))
        continue
      }
      outDirLocal = reflected
    }
    const dirOutW = norm(applyMat(rot, outDirLocal))
    const outPosW = add(PRISM_CENTER, applyMat(rot, exitLocal))
    const tLand = Math.max(0.5, (FLOOR_Y - outPosW[1]) / Math.min(dirOutW[1], -0.08))
    exits.push(outPosW)
    lands.push(add(outPosW, scale(dirOutW, tLand)))
  }
  return {
    entry: entryWorld,
    exits: [exits[0], exits[1], exits[2], exits[3], exits[4]],
    lands: [lands[0], lands[1], lands[2], lands[3], lands[4]]
  }
}

export const OPTICAL_META = (() => {
  const rot = rotY(BASE_YAW)
  const inv = transpose(rot)
  const roL = applyMat(inv, sub(BEAM_SRC, PRISM_CENTER))
  const rdL = applyMat(inv, BEAM_DIR)
  const hit = intersectLocal(roL, rdL)
  const nWorld = hit ? norm(applyMat(rot, hit.nNear)) : ([0, 1, 0] as Vec3)
  const cosI = Math.min(1, Math.max(-1, -dot(BEAM_DIR, nWorld)))
  const nLo = [PLANES[1][0], PLANES[1][1]]
  const nRo = [PLANES[2][0], PLANES[2][1]]
  const cosA = Math.min(
    1,
    Math.max(-1, -(nLo[0] * nRo[0] + nLo[1] * nRo[1]))
  )
  return {
    ior: IORS[2],
    incDeg: (Math.acos(cosI) * 180) / Math.PI,
    apexDeg: (Math.acos(cosA) * 180) / Math.PI
  }
})()

function projectBenchPoint(p: Vec3): [number, number] {
  const ro: Vec3 = [3.1, 2.4, 5.9]
  const fwd = norm(sub([0.34, -0.03, -0.08], ro))
  const right = norm([-fwd[2], 0, fwd[0]])
  const up: Vec3 = [
    right[1] * fwd[2] - right[2] * fwd[1],
    right[2] * fwd[0] - right[0] * fwd[2],
    right[0] * fwd[1] - right[1] * fwd[0]
  ]
  const v = sub(p, ro)
  const z = Math.max(0.1, dot(v, fwd))
  const x = (dot(v, right) / z) * 3.08
  const y = (dot(v, up) / z) * 3.08
  return [(x * 680 + 1200) / 2, 680 - (y * 680 + 680) / 2]
}

const VERT_SRC = `
attribute vec2 a_pos;
void main() {
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`

const FRAG_SRC = `
precision highp float;

uniform vec2 u_res;
uniform float u_time;
uniform float u_light;
uniform mat3 u_rot;
uniform mat3 u_rotInv;
uniform vec2 u_ptr;
uniform float u_yaw;
uniform vec3 u_entry;
uniform vec3 u_ex[5];
uniform vec3 u_land[5];
uniform vec4 u_planes[5];

const float FLOOR_Y = -0.95;
const vec3 CENTER = vec3(0.0, 0.29, 0.0);
const vec3 BEAM_SRC = vec3(-2.02676, -0.16452, 0.51839);
const vec3 BEAM_DIR = vec3(0.98358006, 0.07726200, -0.16309769);

float sq(float x) {
  return x * x;
}

float bandMask(float lo, float hi, float v) {
  return step(lo, v) * (1.0 - step(hi, v));
}

// Newton spectrum order: blue-violet -> cyan -> green -> amber -> vermilion.
vec3 specColor(float w) {
  float x = clamp(w, 0.0, 1.0) * 4.0;
  vec3 c = mix(vec3(0.28, 0.34, 1.0), vec3(0.05, 0.78, 0.85), clamp(x, 0.0, 1.0));
  c = mix(c, vec3(0.22, 0.86, 0.36), clamp(x - 1.0, 0.0, 1.0));
  c = mix(c, vec3(1.0, 0.76, 0.14), clamp(x - 2.0, 0.0, 1.0));
  return mix(c, vec3(1.0, 0.2, 0.12), clamp(x - 3.0, 0.0, 1.0));
}

vec3 envMap(vec3 d) {
  vec3 n = normalize(d);
  float up = clamp(n.y * 0.5 + 0.5, 0.0, 1.0);
  vec3 dark = mix(vec3(0.032, 0.034, 0.042), vec3(0.14, 0.13, 0.118), up);
  vec3 light = mix(vec3(0.52, 0.51, 0.49), vec3(0.95, 0.94, 0.91), up);
  float k = max(dot(n, normalize(vec3(-0.42, 0.74, 0.52))), 0.0);
  float k4 = sq(sq(k));
  float k16 = sq(sq(k4));
  float strip = (1.0 - smoothstep(0.0, 0.16, abs(n.y - 0.62))) * (1.0 - smoothstep(0.15, 0.75, abs(n.x + 0.1)));
  return mix(dark, light, u_light) + vec3(1.0, 0.92, 0.78) * (k16 * 0.65 + k4 * 0.12 + strip * 0.35);
}

vec4 cylHit(vec3 ro, vec3 rd, vec2 c, float r, float y0, float y1) {
  vec2 oc = ro.xz - c;
  float a = max(dot(rd.xz, rd.xz), 1e-8);
  float b = dot(oc, rd.xz);
  float q = dot(oc, oc) - r * r;
  float disc = b * b - a * q;
  float sqd = sqrt(max(disc, 0.0));
  float t0 = (-b - sqd) / a;
  float t1 = (-b + sqd) / a;
  float ok = step(0.0, disc);
  float yA = ro.y + rd.y * t0;
  float yB = ro.y + rd.y * t1;
  float v0 = ok * step(0.001, t0) * step(y0, yA) * step(yA, y1);
  float v1 = ok * step(0.001, t1) * step(y0, yB) * step(yB, y1);
  float ty = step(1e-7, abs(rd.y));
  float tCap = ((rd.y > 0.0 ? y0 : y1) - ro.y) / (abs(rd.y) > 1e-7 ? rd.y : 1e-7);
  vec2 capP = oc + rd.xz * tCap;
  float vc = ty * step(0.001, tCap) * (1.0 - step(r * r, dot(capP, capP)));
  float tS = mix(1e5, min(mix(1e5, t0, v0), mix(1e5, t1, v1)), max(v0, v1));
  float t = min(tS, mix(1e5, tCap, vc));
  float sideW = (1.0 - step(1e-4, abs(tS - t))) * max(v0, v1);
  vec3 nSide = normalize(vec3(oc.x + rd.x * t, 0.0, oc.y + rd.z * t) / r + vec3(0.0, 1e-5, 0.0));
  vec3 nCap = vec3(0.0, rd.y > 0.0 ? -1.0 : 1.0, 0.0);
  return vec4(normalize(mix(nCap, nSide, sideW) + vec3(0.0, 1e-6, 0.0)), t);
}

vec4 cylZHit(vec3 ro, vec3 rd, float r, float z0, float z1) {
  float a = max(dot(rd.xy, rd.xy), 1e-8);
  float b = dot(ro.xy, rd.xy);
  float q = dot(ro.xy, ro.xy) - r * r;
  float disc = b * b - a * q;
  float sqd = sqrt(max(disc, 0.0));
  float t0 = (-b - sqd) / a;
  float t1 = (-b + sqd) / a;
  float ok = step(0.0, disc);
  float zA = ro.z + rd.z * t0;
  float zB = ro.z + rd.z * t1;
  float v0 = ok * step(0.001, t0) * step(z0, zA) * step(zA, z1);
  float v1 = ok * step(0.001, t1) * step(z0, zB) * step(zB, z1);
  float tz = step(1e-7, abs(rd.z));
  float tCap = ((rd.z > 0.0 ? z0 : z1) - ro.z) / (abs(rd.z) > 1e-7 ? rd.z : 1e-7);
  float vc = tz * step(0.001, tCap) * (1.0 - step(r * r, dot(ro.xy + rd.xy * tCap, ro.xy + rd.xy * tCap)));
  float tS = mix(1e5, min(mix(1e5, t0, v0), mix(1e5, t1, v1)), max(v0, v1));
  float t = min(tS, mix(1e5, tCap, vc));
  float sideW = (1.0 - step(1e-4, abs(tS - t))) * max(v0, v1);
  vec3 nSide = normalize(vec3((ro.xy + rd.xy * t) / r, 1e-5));
  vec3 nCap = vec3(0.0, 0.0, rd.z > 0.0 ? -1.0 : 1.0);
  return vec4(normalize(mix(nCap, nSide, sideW)), t);
}

vec4 boxHit(vec3 ro, vec3 rd, vec3 bmin, vec3 bmax) {
  vec3 sgn = mix(vec3(-1.0), vec3(1.0), step(0.0, rd));
  vec3 invD = 1.0 / (rd + sgn * 1e-8);
  vec3 t0s = (bmin - ro) * invD;
  vec3 t1s = (bmax - ro) * invD;
  vec3 tmn = min(t0s, t1s);
  vec3 tmx = max(t0s, t1s);
  float tN = max(max(tmn.x, tmn.y), tmn.z);
  float tF = min(min(tmx.x, tmx.y), tmx.z);
  float ok = step(tN, tF) * step(0.001, tN);
  vec3 w = vec3(step(tmn.y, tmn.x) * step(tmn.z, tmn.x), step(tmn.x, tmn.y) * step(tmn.z, tmn.y), 0.0);
  w.z = max(0.0, 1.0 - w.x - w.y);
  return vec4(normalize(-sgn * w + vec3(0.0, 1e-6, 0.0)), mix(1e5, tN, ok));
}

vec3 brassColor() {
  return mix(vec3(0.8, 0.59, 0.29), vec3(0.64, 0.46, 0.2), u_light);
}

vec3 metalShade(vec3 n, vec3 rd, vec3 baseCol, float shininess, float specGain) {
  vec3 l1 = normalize(vec3(-0.45, 0.85, 0.55));
  vec3 l2 = normalize(vec3(0.8, 0.45, -0.2));
  float diff = max(dot(n, l1), 0.0) * 0.74 + max(dot(n, l2), 0.0) * 0.26;
  float s = max(dot(n, normalize(l1 - rd)), 0.0);
  float s2 = s * s;
  float s4 = s2 * s2;
  float s8 = s4 * s4;
  float sp = mix(s8 * s2 * s2, s8 * s8 * s4 * s4, clamp(shininess, 0.0, 1.0));
  float fres = sq(1.0 - clamp(dot(n, -rd), 0.0, 1.0));
  return baseCol * (0.26 + 0.74 * diff) + mix(vec3(1.0, 0.93, 0.8), baseCol, 0.45) * sp * specGain + fres * 0.04;
}

vec3 studioSweep(vec3 rd) {
  float h = clamp(rd.y, -1.0, 1.0);
  vec3 dLow = mix(vec3(0.026, 0.028, 0.036), vec3(0.86, 0.85, 0.82), u_light);
  vec3 dHigh = mix(vec3(0.055, 0.058, 0.072), vec3(0.95, 0.94, 0.91), u_light);
  float pool = exp(-pow(clamp((rd.x + 0.18) * 1.4, -2.0, 2.0), 2.0) * 1.2) * (1.0 - smoothstep(0.05, 0.42, abs(h - 0.12)));
  vec3 base = mix(dLow, dHigh, smoothstep(-0.05, 0.45, h));
  return base + mix(vec3(0.05, 0.042, 0.032), vec3(0.025, 0.024, 0.02), u_light) * pool;
}

vec3 boardField(vec3 p) {
  vec3 base = mix(vec3(0.068, 0.074, 0.088), vec3(0.82, 0.808, 0.774), u_light);
  return base * (0.72 + 0.48 * exp(-dot(p.xz, p.xz) * 0.055));
}

vec3 boardBase(vec3 p) {
  vec2 xz = p.xz;
  vec3 base = boardField(p);
  vec2 cell = fract(xz / 0.25 + 0.5) - 0.5;
  float rH = length(cell) * 0.25;
  float hole = 1.0 - smoothstep(0.010, 0.016, rH);
  float rim = (1.0 - smoothstep(0.001, 0.004, abs(rH - 0.019))) * clamp((cell.y - 0.2) * 2.0, 0.0, 1.0);
  base = mix(base, mix(vec3(0.01, 0.012, 0.016), vec3(0.48, 0.47, 0.44), u_light), hole * 0.9);
  base += mix(vec3(0.05, 0.052, 0.06), vec3(0.06, 0.06, 0.055), u_light) * rim * 0.6;
  vec2 grid = abs(fract(xz / 0.5 + 0.5) - 0.5) * 0.5;
  float line = 1.0 - smoothstep(0.0, 0.0022, min(grid.x, grid.y));
  return mix(base, mix(vec3(0.13, 0.14, 0.16), vec3(0.62, 0.61, 0.57), u_light), line * 0.24);
}

vec3 wallColor(vec3 p) {
  vec2 q = p.xy - vec2(0.2, 0.35);
  float pool = exp(-dot(q, q) * 0.075);
  vec3 dark = mix(vec3(0.036, 0.038, 0.046), vec3(0.135, 0.12, 0.105), pool);
  vec3 light = mix(vec3(0.89, 0.88, 0.85), vec3(0.965, 0.955, 0.93), pool);
  return mix(dark, light, u_light);
}

vec3 boardColor(vec3 p) {
  vec3 base = boardBase(p);
  float r2 = dot(p.xz, p.xz);
  float r = sqrt(r2);
  float ringOut = 1.0 - smoothstep(0.0, 0.004, abs(r - 1.36));
  float ringIn = 1.0 - smoothstep(0.0, 0.003, abs(r - 1.31));
  float ringW = clamp(ringOut * 0.5 + ringIn * 0.28, 0.0, 1.0);
  if (r > 1.3 && r < 1.37) {
    float ang = atan(p.z, p.x);
    float tick = abs(fract(ang / 0.05236 + 0.5) - 0.5) * 0.05236 * r;
    float ticks = (1.0 - smoothstep(0.0, 0.0022, tick)) * bandMask(1.315, 1.355, r);
    ringW = clamp(ringW + ticks * 0.5, 0.0, 1.0);
  }
  base = mix(base, brassColor(), ringW * 0.85);

  // Soft contact shadow + stage ambient occlusion.
  vec2 ps = (p.xz - vec2(0.08, -0.04)) * vec2(0.85, 1.2);
  base *= (1.0 - exp(-dot(ps, ps) * 2.1) * 0.42) * (1.0 - exp(-max(r - 0.95, 0.0) * 8.0) * 0.42);

  // Continuous Newton spectrum projected onto the breadboard landing line.
  vec2 a = u_land[0].xz;
  vec2 ab = u_land[4].xz - a;
  float ab2 = max(dot(ab, ab), 1e-5);
  float midD2 = dot(p.xz - (a + ab * 0.5), p.xz - (a + ab * 0.5));
  if (midD2 < 4.5) {
    float w = clamp(dot(p.xz - a, ab) / ab2, 0.0, 1.0);
    vec2 dv = (p.xz - a) - ab * w;
    float perp2 = dot(dv, dv);
    float endEnv = smoothstep(0.0, 0.05, w) * (1.0 - smoothstep(0.95, 1.0, w));
    float bar = exp(-perp2 * 1500.0) * endEnv;
    float midGlow = exp(-perp2 * 240.0) * endEnv;
    float glow = exp(-perp2 * 42.0) * endEnv;
    vec3 tint = specColor(w);
    vec3 dLit = base + tint * (bar * 1.2 + midGlow * 0.5 + glow * 0.18);
    vec3 lLit = mix(base, tint, clamp(bar * 0.85 + midGlow * 0.55 + glow * 0.25, 0.0, 0.92));
    base = mix(dLit, lLit, u_light);
  }

  return base;
}

// Smooth low-frequency light field seen through refracting crystal, with soft rainbow bounce of the floor spectrum.
vec3 backdrop(vec3 ro, vec3 rd) {
  float okY = step(1e-4, -rd.y);
  float ry = okY * rd.y + (1.0 - okY) * -1e-4;
  float tFl = max((FLOOR_Y - ro.y) / ry, 0.0);
  vec3 pB = ro + rd * min(tFl, 40.0);
  float rXZ = length(pB.xz);
  vec3 sweep = studioSweep(rd);
  vec2 aL = u_land[0].xz;
  vec3 abL3 = u_land[4] - u_land[0];
  vec2 abL = abL3.xz;
  float wL = clamp(dot(pB.xz - aL, abL) / max(dot(abL, abL), 1e-5), 0.0, 1.0);
  vec2 dL = (pB.xz - aL) - abL * wL;
  vec3 caustic = specColor(wL) * exp(-dot(dL, dL) * 3.2) * mix(0.95, 0.5, u_light);
  vec3 cBoard = mix(boardField(pB) + caustic, sweep, smoothstep(3.4, 8.5, rXZ));
  return mix(sweep, cBoard, okY);
}

vec4 prismFar(vec3 ro, vec3 rd) {
  float tF = 1e5;
  vec3 nF = vec3(0.0, 1.0, 0.0);
  for (int i = 0; i < 5; i++) {
    vec3 n = u_planes[i].xyz;
    float dn = dot(n, rd);
    float sd = dot(n, ro) - u_planes[i].w;
    float safeDn = dn > 1e-6 ? dn : 1e-6;
    float t = -sd / safeDn;
    float hit = step(1e-6, dn) * step(1e-4, t) * (1.0 - step(tF, t));
    tF = mix(tF, t, hit);
    nF = mix(nF, n, hit);
  }
  return vec4(nF, tF);
}

vec4 prismNear(vec3 ro, vec3 rd) {
  float tN = -1e5;
  float tF = 1e5;
  vec3 nN = vec3(0.0, -1.0, 0.0);
  float parOut = 0.0;
  for (int i = 0; i < 5; i++) {
    vec3 n = u_planes[i].xyz;
    float dn = dot(n, rd);
    float sd = dot(n, ro) - u_planes[i].w;
    float safeDn = abs(dn) < 1e-6 ? (dn < 0.0 ? -1e-6 : 1e-6) : dn;
    float t = -sd / safeDn;
    float enterM = step(dn, -1e-6);
    float exitM = step(1e-6, dn);
    float nUpd = enterM * step(tN, t);
    tN = mix(tN, t, nUpd);
    nN = mix(nN, n, nUpd);
    tF = mix(tF, t, exitM * (1.0 - step(tF, t)));
    parOut += (1.0 - enterM - exitM) * step(0.0, sd);
  }
  float ok = step(tN, tF) * step(0.001, tF) * (1.0 - step(0.5, parOut));
  return vec4(nN, mix(-1.0, max(tN, 0.0), ok));
}

vec2 segGlow(vec3 ro, vec3 rd, vec3 p0, vec3 p1) {
  vec3 d = p1 - p0;
  float len = length(d);
  vec3 dir = d / max(len, 1e-5);
  vec3 w0 = p0 - ro;
  float b = dot(dir, rd);
  float denom = max(1.0 - b * b, 1e-4);
  float s = clamp((b * dot(rd, w0) - dot(dir, w0)) / denom, 0.0, len);
  vec3 onSeg = p0 + dir * s;
  float tView = max(dot(onSeg - ro, rd), 0.0);
  return vec2(length(ro + rd * tView - onSeg), tView);
}

float pointGlow(vec3 ro, vec3 rd, vec3 p, float sharpness) {
  vec3 w = p - ro;
  float t = dot(w, rd);
  float d2 = max(dot(w, w) - t * t, 0.0);
  return (1.0 / (1.0 + d2 * sharpness)) * step(0.0, t);
}

vec4 opaqueScene(vec3 ro, vec3 rd) {
  vec4 hSlab = boxHit(ro, rd, vec3(-24.0, -1.14, -24.0), vec3(24.0, FLOOR_Y, 24.0));
  vec4 hStage = cylHit(ro, rd, vec2(0.0), 0.97, FLOOR_Y, -0.81);
  vec3 BU = normalize(cross(BEAM_DIR, vec3(0.0, 1.0, 0.0)));
  vec3 BV = cross(BEAM_DIR, BU);
  vec3 rel = ro - BEAM_SRC;
  vec3 roB = vec3(dot(rel, BU), dot(rel, BV), dot(rel, BEAM_DIR));
  vec3 rdB = vec3(dot(rd, BU), dot(rd, BV), dot(rd, BEAM_DIR));
  vec4 hTube = cylZHit(roB, rdB, 0.205, -1.18, 0.0);
  vec2 postC = (BEAM_SRC - BEAM_DIR * 0.58).xz;
  float postTop = (BEAM_SRC.y - BEAM_DIR.y * 0.58) - 0.18;
  vec4 hPost = cylHit(ro, rd, postC, 0.056, FLOOR_Y, postTop);

  float tWall = 1e5;

  float tBest = min(min(hSlab.w, hStage.w), min(min(hTube.w, hPost.w), tWall));
  float hitMask = 1.0 - step(1e4, tBest);
  vec3 col = studioSweep(rd);
  float w;

  if (hitMask > 0.5) {
    w = (1.0 - step(1e-4, tWall - tBest));
    if (w > 0.002) {
      col = mix(col, wallColor(ro + rd * min(tWall, 60.0)), w);
    }
    w = (1.0 - step(1e-4, hSlab.w - tBest));
    if (w > 0.002) {
      vec3 p = ro + rd * min(hSlab.w, 80.0);
      vec3 cSl = mix(boardColor(p), studioSweep(rd), smoothstep(3.4, 8.5, length(p.xz)));
      if (hSlab.y < 0.5) {
        cSl = metalShade(hSlab.xyz, rd, mix(vec3(0.05, 0.053, 0.062), vec3(0.4, 0.395, 0.38), u_light), 0.4, 0.3);
      }
      col = mix(col, cSl, w);
    }
    w = (1.0 - step(1e-4, hStage.w - tBest));
    if (w > 0.002) {
      vec3 p = ro + rd * min(hStage.w, 40.0);
      float r = length(p.xz);
      vec3 cStg = vec3(0.0);
      if (hStage.y > 0.5) {
        vec3 topCol = metalShade(hStage.xyz, rd, mix(vec3(0.065, 0.068, 0.078), vec3(0.21, 0.21, 0.22), u_light) * (0.96 + 0.04 * sin(r * 340.0)), 0.8, 0.9);
        vec3 brass = metalShade(hStage.xyz, rd, brassColor(), 0.5, 0.85);
        float brassZone = bandMask(0.835, 0.955, r) + bandMask(0.79, 0.8, r) * 0.4;
        if (r > 0.83 && r < 0.96) {
          float ang = atan(p.z, p.x) - u_yaw;
          float mTick = abs(fract(ang / 0.05236 + 0.5) - 0.5) * 0.05236 * r;
          float M = abs(fract(ang / 0.2618 + 0.5) - 0.5) * 0.2618 * r;
          float ticks = (1.0 - smoothstep(0.0, 0.0022, mTick)) * bandMask(0.885, 0.94, r) * 0.8 + (1.0 - smoothstep(0.0, 0.0025, M)) * bandMask(0.84, 0.94, r);
          brass = mix(brass, brass * 0.22, clamp(ticks, 0.0, 1.0) * 0.85);
        }
        cStg = mix(topCol, brass, clamp(brassZone, 0.0, 1.0));
      } else {
        float sideKnurl = sin(atan(p.z, p.x) * 160.0) * 0.5 + 0.5;
        vec3 sideCol = metalShade(hStage.xyz, rd, mix(vec3(0.1, 0.105, 0.12), vec3(0.24, 0.245, 0.26), u_light) * (0.92 + 0.14 * sideKnurl * bandMask(-0.95, -0.88, p.y)), 0.65, 0.7);
        if (p.y > -0.87 && p.y < -0.82) {
          vec3 brass = metalShade(hStage.xyz, rd, brassColor(), 0.5, 0.85);
          sideCol = mix(sideCol, brass, bandMask(-0.868, -0.824, p.y));
        }
        cStg = sideCol;
      }
      col = mix(col, cStg, w);
    }
    w = (1.0 - step(1e-4, hTube.w - tBest));
    if (w > 0.002) {
      float zAx = roB.z + rdB.z * min(hTube.w, 40.0);
      vec3 nW = normalize(BU * hTube.x + BV * hTube.y + BEAM_DIR * hTube.z);
      float knurl = sin(zAx * 210.0) * 0.5 + 0.5;
      vec3 barrel = metalShade(nW, rd, mix(vec3(0.085, 0.09, 0.105), vec3(0.18, 0.185, 0.2), u_light) * (0.88 + 0.24 * knurl * bandMask(-0.95, -0.68, zAx)), 0.8, 1.0);
      barrel = mix(barrel, metalShade(nW, rd, brassColor(), 0.5, 0.9), clamp(bandMask(-0.18, -0.16, zAx) + bandMask(-1.15, -1.11, zAx), 0.0, 1.0));
      if (abs(hTube.z) > 0.5) {
        float rB = length(roB.xy + rdB.xy * min(hTube.w, 40.0));
        float bowl = smoothstep(0.09, 0.18, rB);
        vec3 cavity = mix(vec3(0.05, 0.045, 0.04), vec3(0.18, 0.17, 0.15), bowl) + vec3(0.35, 0.3, 0.2) * (1.0 - smoothstep(0.0, 0.004, abs(rB - 0.14))) * 0.5;
        float core = exp(-rB * rB * 320.0);
        cavity = mix(cavity, mix(vec3(1.0, 0.8, 0.46), vec3(1.0, 0.97, 0.9), core) * mix(2.2, 1.25, u_light), 1.0 - smoothstep(0.084, 0.104, rB));
        barrel = mix(barrel, mix(brassColor() * (0.85 + 0.35 * max(dot(nW, normalize(vec3(-0.4, 0.8, 0.5))), 0.0)), cavity, 1.0 - smoothstep(0.176, 0.186, rB)), step(0.5, hTube.z));
      }
      col = mix(col, barrel, w);
    }
    w = (1.0 - step(1e-4, hPost.w - tBest));
    if (w > 0.002) {
      vec3 p = ro + rd * min(hPost.w, 40.0);
      vec3 postCol = metalShade(hPost.xyz, rd, mix(vec3(0.3, 0.31, 0.33), vec3(0.62, 0.62, 0.64), u_light), 0.85, 1.1);
      if ((p.y - FLOOR_Y) < 0.46) {
        postCol = mix(postCol, metalShade(hPost.xyz, rd, brassColor(), 0.5, 0.8), clamp(bandMask(0.39, 0.45, p.y - FLOOR_Y) + (1.0 - smoothstep(0.0, 0.012, p.y - FLOOR_Y)), 0.0, 1.0));
      }
      col = mix(col, postCol, w);
    }
  }
  return vec4(col, tBest);
}

vec4 glassScene(vec3 ro, vec3 rd, float tOpaque) {
  vec3 roL = u_rotInv * (ro - CENTER);
  vec3 rdL = normalize(u_rotInv * rd);
  vec4 nearH = prismNear(roL, rdL);
  float t0 = nearH.w;
  float valid = step(0.001, t0) * step(t0, tOpaque);
  vec3 col = vec3(0.0);

  if (valid > 0.0) {
    vec3 pL = roL + rdL * t0;
    vec3 nL = normalize(nearH.xyz + vec3(0.0, -1e-6, 0.0));
    float edge = 10.0;
    vec3 accN = nL;
    for (int i = 0; i < 5; i++) {
      float other = 1.0 - step(0.98, dot(u_planes[i].xyz, nL));
      float s = max(u_planes[i].w - dot(u_planes[i].xyz, pL), 0.0);
      edge = min(edge, mix(10.0, s, other));
      float u = max(1.0 - s / 0.022, 0.0) * other;
      accN += u_planes[i].xyz * (u * u * 1.4);
    }
    vec3 N = normalize(u_rot * normalize(accN));
    float ndv = clamp(dot(N, -rd), 0.0, 1.0);
    float om = 1.0 - ndv;
    float fres = 0.06 + 0.94 * sq(om) * sq(om) * om;
    vec3 rVec = reflect(rd, N);
    vec3 refl = envMap(rVec);
    vec3 hK = normalize(normalize(vec3(-0.5, 0.88, 0.62)) - rd);
    float sk = max(dot(N, hK), 0.0);
    float sk4 = sq(sq(sk));
    float spec = sq(sq(sk4)) * sk4;
    refl += vec3(1.0, 0.95, 0.86) * (spec * 2.2 + sk4 * 0.14);

    vec3 tIn = normalize(refract(rdL, nL, 1.0 / 1.6) + vec3(0.0, -1e-6, 0.0));
    vec4 farH = prismFar(pL + tIn * 0.001, tIn);
    float t1 = min(farH.w, 10.0);
    vec3 pOutL = pL + tIn * (0.001 + t1);
    vec3 dOut = refract(tIn, -farH.xyz, 1.6);
    float tir = 1.0 - step(1e-5, dot(dOut, dOut));
    dOut = normalize(mix(dOut, reflect(tIn, farH.xyz), tir) + vec3(0.0, -1e-6, 0.0));
    vec3 exitW = CENTER + u_rot * pOutL;
    vec3 axisL = normalize(cross(rdL, nL) + vec3(0.0, 0.0, 1e-4));

    vec3 transmitted = vec3(0.0);
    for (int c = 0; c < 3; c++) {
      float ang = (1.0 - float(c)) * 0.03;
      vec3 dc = dOut * cos(ang) + cross(axisL, dOut) * sin(ang) + axisL * dot(axisL, dOut) * (1.0 - cos(ang));
      vec3 dw = normalize(u_rot * normalize(dc));
      vec3 sampleCol = backdrop(exitW + dw * 0.004, dw) * exp(-vec3(0.18, 0.06, 0.11) * (t1 + 0.2));
      vec3 wch = vec3(1.0 - step(0.5, float(c)), 1.0 - step(0.5, abs(float(c) - 1.0)), step(1.5, float(c)));
      transmitted += sampleCol * wch;
    }
    transmitted *= mix(vec3(1.25, 1.32, 1.45), vec3(0.84, 0.87, 0.9), u_light);
    transmitted += vec3(0.018, 0.026, 0.042) * (1.0 - u_light);
    float stripLobe = (1.0 - smoothstep(0.02, 0.085, abs(rVec.y - 0.44))) * (1.0 - smoothstep(0.25, 0.85, abs(rVec.x + 0.25)));
    refl += mix(vec3(0.75, 0.72, 0.65), vec3(0.35, 0.34, 0.32), u_light) * stripLobe;

    col = mix(transmitted, refl, clamp(fres * mix(1.15, 1.45, u_light), 0.0, 1.0));
    float bevelBand = 1.0 - smoothstep(0.0025, 0.022, edge);
    col += vec3(1.0, 0.96, 0.88) * bevelBand * mix(0.11, 0.14, u_light) * (0.4 + spec);
    float edgeLine = 1.0 - smoothstep(0.0012, 0.0048, edge);
    col = mix(col, mix(vec3(1.0, 0.97, 0.9), vec3(0.16, 0.19, 0.24), u_light), edgeLine * mix(0.72, 0.78, u_light));
  }
  return vec4(col, mix(-1.0, t0, valid));
}

void main() {
  vec2 uv = (gl_FragCoord.xy * 2.0 - u_res) / u_res.y;
  vec3 ro = vec3(3.1 + u_ptr.x * 0.34, 2.4 + u_ptr.y * 0.22, 5.9);
  vec3 target = vec3(0.34, -0.03, -0.08);
  vec3 fwd = normalize(target - ro);
  vec3 right = normalize(cross(fwd, vec3(0.0, 1.0, 0.0)));
  vec3 up = cross(right, fwd);
  vec3 rd = normalize(fwd * 3.08 + right * uv.x + up * uv.y);

  vec4 opaque = opaqueScene(ro, rd);
  float tOpaque = opaque.w;
  vec4 glass = glassScene(ro, rd, tOpaque);
  float tGlass = glass.w;
  float glassOn = step(0.0, tGlass);
  float tScene = mix(tOpaque, min(tOpaque, tGlass), glassOn);
  vec3 col = mix(opaque.xyz, glass.xyz, glassOn);

  vec3 warmWhite = mix(vec3(1.0, 0.93, 0.78), vec3(0.92, 0.56, 0.14), u_light);

  // 1. Incident collimated white beam up to entry face: white core with warm golden aura on porcelain.
  vec2 sgIn = segGlow(ro, rd, BEAM_SRC + BEAM_DIR * 0.02, u_entry);
  float dIn2 = sq(sgIn.x);
  float visIn = 1.0 - step(tScene + 0.035, sgIn.y);
  float amtIn = (1.0 / (1.0 + dIn2 * 18000.0) * 1.35 + 1.0 / (1.0 + dIn2 * 300.0) * 0.17) * visIn;
  float coreIn = exp(-dIn2 * 19000.0) * visIn;
  float rimIn = exp(-dIn2 * 4200.0) * visIn;
  float haloIn = exp(-dIn2 * 240.0) * visIn;
  vec3 lBeam = col * (1.0 - rimIn * 0.2 - haloIn * 0.05);
  lBeam = mix(lBeam, vec3(0.99, 0.77, 0.4), clamp(rimIn * 0.3 + haloIn * 0.1, 0.0, 0.45));
  lBeam = mix(lBeam, vec3(1.0, 0.99, 0.97), coreIn * 0.98);
  col = mix(col + warmWhite * amtIn * 1.35, lBeam, u_light);

  // 2. Internal white beam through crystal (only on prism pixels).
  if (glassOn > 0.5) {
    vec2 sgMid = segGlow(ro, rd, u_entry, u_ex[2]);
    float dM2 = sq(sgMid.x);
    float intAmt = (1.0 / (1.0 + dM2 * 12000.0) * 1.3 + 1.0 / (1.0 + dM2 * 280.0) * 0.24);
    float coreM = exp(-dM2 * 42000.0);
    float rimM = exp(-dM2 * 4800.0);
    vec3 dInt = col + warmWhite * intAmt * 1.35 + vec3(0.3, 0.5, 0.9) * (1.0 / (1.0 + dM2 * 90.0)) * 0.07;
    vec3 lInt = col * (1.0 - rimM * 0.48);
    lInt = mix(lInt, vec3(0.9, 0.52, 0.13), clamp(rimM * 0.62, 0.0, 0.78));
    lInt = mix(lInt, vec3(1.0, 0.99, 0.94), coreM * 0.9);
    col = mix(dInt, lInt, u_light);
  }

  // Entry & exit-face star glows (ray-point perpendicular distance, cheap).
  float eg = pointGlow(ro, rd, u_entry, 2400.0) + pointGlow(ro, rd, u_entry, 280.0) * 0.22;
  float xg = pointGlow(ro, rd, u_ex[2], 2000.0) + pointGlow(ro, rd, u_ex[2], 220.0) * 0.28;
  float eVis = 1.0 - step(tScene + 0.06, dot(u_entry - ro, rd));
  float xVis = (1.0 - step(tOpaque + 0.05, dot(u_ex[2] - ro, rd))) * mix(1.0, 0.85, glassOn);
  float starSum = (eg * eVis + xg * xVis);
  vec3 gAdd = vec3(1.0, 0.95, 0.84) * starSum * 1.05;
  vec3 lStar = mix(col, vec3(0.98, 0.66, 0.24), clamp(starSum * 0.4, 0.0, 0.65));
  lStar = mix(lStar, vec3(1.0, 0.99, 0.95), clamp(starSum * 1.1, 0.0, 0.95));
  col = mix(col + gAdd, lStar, u_light);

  // 3. Continuous dispersed spectral fan sheet: E -> (land[4] .. land[0]), singularity-free axial Gaussian cone.
  vec3 E = u_ex[2];
  vec3 vR = u_land[4] - E;
  vec3 vB = u_land[0] - E;
  vec3 midVec = (vR + vB) * 0.5;
  float lenM = max(length(midVec), 0.05);
  vec3 M = midVec / lenM;
  vec3 vBlue = vB - vR;
  float wSpan = max(length(vBlue - M * dot(vBlue, M)), 0.05);
  vec3 perpVec = (vBlue - M * dot(vBlue, M)) / wSpan;
  vec3 nF = cross(vR, vB);
  float nFl = length(nF);
  vec3 nFn = nF / max(nFl, 1e-6);
  float dnF = dot(rd, nFn);
  float safeDnF = abs(dnF) < 1e-6 ? -1e-6 : dnF;
  float tFan = dot(E - ro, nFn) / safeDnF;
  float tLimit = mix(tOpaque, tGlass + 0.85, glassOn);
  float fanVis = step(1e-4, abs(dnF)) * step(0.0, tFan) * (1.0 - step(tLimit, tFan));

  if (fanVis > 0.001) {
    vec3 v2 = (ro + rd * tFan) - E;
    float along = dot(v2, M);
    float dSpec = dot(v2, perpVec);
    float uA = along / lenM;
    float halfW = max(mix(wSpan * 0.09, wSpan * 0.56, clamp(uA, 0.0, 1.15)), 0.025);
    float uN = dSpec / halfW;
    float bell = exp(-uN * uN * 1.35);
    float halo = exp(-uN * uN * 0.42) * 0.28;
    float alongEnv = smoothstep(-0.03, 0.06, uA) * (1.0 - smoothstep(0.9, 1.13, uA));
    float radial = 1.0 / (1.0 + uA * uA * 0.7);
    float sCol = clamp(0.5 - dSpec / wSpan, 0.0, 1.0);
    vec3 tint = specColor(sCol);
    float purity = mix(smoothstep(0.02, 0.24, uA), smoothstep(0.0, 0.13, uA), u_light);
    vec3 fanCol = mix(warmWhite, tint, purity);
    float amt = (bell * 0.9 + halo) * alongEnv * radial * fanVis * mix(1.0, 0.62, glassOn);
    vec3 dFan = col + fanCol * amt * 1.45;
    vec3 lFan = mix(col, mix(col * 0.62, fanCol, 0.88), clamp(amt * 1.6, 0.0, 0.9));
    col = mix(dFan, lFan, u_light);
  }

  // Vignette, tone map, subtle film grain.
  vec2 scr = gl_FragCoord.xy / u_res;
  float vr = length((scr - vec2(0.5, 0.52)) * vec2(1.05, 1.0));
  col *= 1.0 - mix(0.2, 0.05, u_light) * vr * vr;
  col = mix(1.0 - exp(-col * 1.15), col, u_light);
  float grain = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
  col += grain * mix(0.005, 0.003, u_light);
  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`

const SPECTRUM_HEX = ['#4757FF', '#0DC7D9', '#38DB5C', '#FFC224', '#FF331F'] as const

function fmtPts(pts: Array<[number, number]>): string {
  return pts.map((p) => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ')
}

function hull2d(pts: Array<[number, number]>): Array<[number, number]> {
  const s = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1])
  const crossZ = (o: [number, number], a: [number, number], b: [number, number]) =>
    (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
  const lower: Array<[number, number]> = []
  for (const p of s) {
    while (lower.length >= 2 && crossZ(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop()
    lower.push(p)
  }
  const upper: Array<[number, number]> = []
  for (let i = s.length - 1; i >= 0; i--) {
    const p = s[i]
    while (upper.length >= 2 && crossZ(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop()
    upper.push(p)
  }
  upper.pop()
  lower.pop()
  return lower.concat(upper)
}

const SVG_SCENE = (() => {
  const rot = rotY(BASE_YAW)
  const toW = (lx: number, ly: number, lz: number): Vec3 =>
    add(PRISM_CENTER, applyMat(rot, [lx, ly, lz]))
  const blB = projectBenchPoint(toW(-0.55, -1.1, -0.6))
  const brB = projectBenchPoint(toW(0.45, -1.1, -0.6))
  const apB = projectBenchPoint(toW(0.06, 0.2, -0.6))
  const blF = projectBenchPoint(toW(-0.55, -1.1, 0.6))
  const brF = projectBenchPoint(toW(0.45, -1.1, 0.6))
  const apF = projectBenchPoint(toW(0.06, 0.2, 0.6))

  const faces: Array<{ pts: Array<[number, number]>; z: number }> = [
    { pts: [blB, brB, apB], z: 0 },
    { pts: [blB, blF, apF, apB], z: 0 },
    { pts: [brB, brF, apF, apB], z: 0 },
    { pts: [blF, brF, apF], z: 0 }
  ]
  const camRo: Vec3 = [3.1, 2.4, 5.9]
  const localFaces: Vec3[][] = [
    [toW(-0.55, -1.1, -0.6), toW(0.45, -1.1, -0.6), toW(0.06, 0.2, -0.6)],
    [toW(-0.55, -1.1, -0.6), toW(-0.55, -1.1, 0.6), toW(0.06, 0.2, 0.6), toW(0.06, 0.2, -0.6)],
    [toW(0.45, -1.1, -0.6), toW(0.45, -1.1, 0.6), toW(0.06, 0.2, 0.6), toW(0.06, 0.2, -0.6)],
    [toW(-0.55, -1.1, 0.6), toW(0.45, -1.1, 0.6), toW(0.06, 0.2, 0.6)]
  ]
  localFaces.forEach((verts, i) => {
    let d = 0
    for (const v of verts) {
      const w = sub(v, camRo)
      d += Math.hypot(w[0], w[1], w[2])
    }
    faces[i].z = d / verts.length
  })
  faces.sort((a, b) => b.z - a.z)

  const board = [
    projectBenchPoint([-2.9, FLOOR_Y, -2.4]),
    projectBenchPoint([4.2, FLOOR_Y, -2.4]),
    projectBenchPoint([4.2, FLOOR_Y, 2.8]),
    projectBenchPoint([-2.9, FLOOR_Y, 2.8])
  ]
  const ring = (y: number, r: number, n: number, cx = 0, cz = 0): Array<[number, number]> => {
    const out: Array<[number, number]> = []
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2
      out.push(projectBenchPoint([cx + Math.cos(a) * r, y, cz + Math.sin(a) * r]))
    }
    return out
  }
  const stageTop = ring(-0.81, 0.97, 48)
  const stageBot = ring(FLOOR_Y, 0.97, 48)
  const ringBand = ring(-0.85, 0.972, 48)

  const uB: Vec3 = norm([BEAM_DIR[2], 0, -BEAM_DIR[0]])
  const vB: Vec3 = [
    BEAM_DIR[1] * uB[2] - BEAM_DIR[2] * uB[1],
    BEAM_DIR[2] * uB[0] - BEAM_DIR[0] * uB[2],
    BEAM_DIR[0] * uB[1] - BEAM_DIR[1] * uB[0]
  ]
  const tubePts: Array<[number, number]> = []
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2
    const off: Vec3 = [
      uB[0] * Math.cos(a) * 0.205 + vB[0] * Math.sin(a) * 0.205,
      uB[1] * Math.cos(a) * 0.205 + vB[1] * Math.sin(a) * 0.205,
      uB[2] * Math.cos(a) * 0.205 + vB[2] * Math.sin(a) * 0.205
    ]
    const back = sub(add(BEAM_SRC, scale(BEAM_DIR, -1.18)), off)
    const front = add(BEAM_SRC, off)
    tubePts.push(projectBenchPoint(back), projectBenchPoint(front))
  }
  const tubeHull = hull2d(tubePts)
  const muzzleRing: Array<[number, number]> = []
  for (let i = 0; i < 32; i++) {
    const a = (i / 32) * Math.PI * 2
    muzzleRing.push(
      projectBenchPoint([
        BEAM_SRC[0] + (uB[0] * Math.cos(a) + vB[0] * Math.sin(a)) * 0.205,
        BEAM_SRC[1] + (uB[1] * Math.cos(a) + vB[1] * Math.sin(a)) * 0.205,
        BEAM_SRC[2] + (uB[2] * Math.cos(a) + vB[2] * Math.sin(a)) * 0.205
      ])
    )
  }

  const postCenter = sub(BEAM_SRC, scale(BEAM_DIR, 0.58))
  const postTopY = postCenter[1] - 0.18
  const postPts = [
    ...ring(FLOOR_Y, 0.056, 24, postCenter[0], postCenter[2]),
    ...ring(postTopY, 0.056, 24, postCenter[0], postCenter[2])
  ]

  const tr = traceDispersion(rot)
  const pMuzzle = projectBenchPoint(add(BEAM_SRC, scale(BEAM_DIR, 0.02)))
  const pEntry = projectBenchPoint(tr.entry)
  const pExits = tr.exits.map(projectBenchPoint)
  const pLands = tr.lands.map(projectBenchPoint)
  const pExitMid = pExits[2]

  return {
    faces,
    board,
    stageTop,
    stageBot,
    ringBand,
    tubeHull,
    muzzleRing,
    postPts: hull2d(postPts),
    pMuzzle,
    pMuzzleFront: projectBenchPoint(BEAM_SRC),
    pEntry,
    pExits,
    pLands,
    pExitMid
  }
})()

function OpticalBenchFallback({ light }: { light: boolean }): JSX.Element {
  const s = SVG_SCENE
  const lineCol = light ? '#3E4652' : '#CBD8E6'
  const boardFill = light ? '#E4E1D7' : '#14171D'
  const boardEdge = light ? '#C4BFB1' : '#2A2F3A'
  const stageTopFill = light ? '#D5D1C6' : '#1C2028'
  const stageBotFill = light ? '#C5C0B4' : '#101319'
  const brass = light ? '#A37A35' : '#C89B4E'
  const tubeFill = light ? '#CCC8BD' : '#1D212A'

  return (
    <svg
      viewBox="0 0 1200 680"
      preserveAspectRatio="xMidYMid slice"
      className="h-full w-full"
      role="img"
      aria-label="Optical prism dispersion bench"
    >
      <defs>
        <linearGradient id="ob-v2-board" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={boardFill} stopOpacity={light ? 0.4 : 0.3} />
          <stop offset="55%" stopColor={boardFill} stopOpacity={light ? 0.95 : 0.9} />
          <stop offset="100%" stopColor={boardFill} stopOpacity="1" />
        </linearGradient>
        <linearGradient id="ob-v2-glass" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={light ? '#CFE2EC' : '#B9E2F2'} stopOpacity={light ? 0.42 : 0.2} />
          <stop offset="55%" stopColor={light ? '#EEF5F8' : '#7FA8C4'} stopOpacity={light ? 0.2 : 0.09} />
          <stop offset="100%" stopColor={brass} stopOpacity={light ? 0.24 : 0.18} />
        </linearGradient>
        <radialGradient id="ob-v2-fan" cx="0%" cy="0%" r="100%">
          <stop offset="0%" stopColor="#FFEBC2" stopOpacity={light ? 0.55 : 0.42} />
          <stop offset="38%" stopColor="#F6C453" stopOpacity={light ? 0.24 : 0.18} />
          <stop offset="100%" stopColor="#FF5A36" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="ob-v2-beam" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor={light ? '#D99A2B' : '#FFE6B3'} stopOpacity="0.25" />
          <stop offset="45%" stopColor={light ? '#D98E1B' : '#FFE8BE'} stopOpacity="0.95" />
          <stop offset="100%" stopColor={light ? '#D98E1B' : '#FFF6E3'} stopOpacity="1" />
        </linearGradient>
        <linearGradient id="ob-v2-spectrum" x1="0" y1="0" x2="1" y2="0.2">
          <stop offset="0%" stopColor="#3D70FF" />
          <stop offset="25%" stopColor="#1FCCB3" />
          <stop offset="50%" stopColor="#FACC3D" />
          <stop offset="75%" stopColor="#FA8029" />
          <stop offset="100%" stopColor="#FF3821" />
        </linearGradient>
        <filter id="ob-v2-soft" x="-40%" y="-40%" width="180%" height="180%">
          <feGaussianBlur stdDeviation="9" />
        </filter>
        <filter id="ob-v2-tight" x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="3.2" />
        </filter>
      </defs>

      <polygon points={fmtPts(s.board)} fill="url(#ob-v2-board)" stroke={boardEdge} strokeWidth="1.5" />
      <polygon points={fmtPts(s.stageBot)} fill={stageBotFill} stroke={boardEdge} strokeWidth="1.2" />
      <polygon points={fmtPts(s.stageTop)} fill={stageTopFill} stroke={brass} strokeOpacity="0.55" strokeWidth="1.4" />
      <polygon points={fmtPts(s.ringBand)} fill="none" stroke={brass} strokeOpacity="0.28" strokeWidth="1" />

      <polygon points={fmtPts(s.postPts)} fill={tubeFill} stroke={boardEdge} strokeWidth="1.2" />
      <polygon points={fmtPts(s.tubeHull)} fill={tubeFill} stroke={boardEdge} strokeWidth="1.5" />
      <polygon points={fmtPts(s.muzzleRing)} fill={brass} fillOpacity={light ? 0.55 : 0.72} stroke={brass} strokeWidth="1.4" />
      <polygon points={fmtPts(s.muzzleRing.map((p) => {
        const c = s.pMuzzleFront
        return [c[0] + (p[0] - c[0]) * 0.45, c[1] + (p[1] - c[1]) * 0.45] as [number, number]
      }))} fill={light ? '#F8E3B0' : '#FFE8B8'} />

      <polygon
        points={fmtPts([s.pExitMid, s.pLands[4], s.pLands[0]])}
        fill="url(#ob-v2-fan)"
      />

      {s.faces.map((f, i) => (
        <polygon
          key={i}
          points={fmtPts(f.pts)}
          fill="url(#ob-v2-glass)"
          stroke={lineCol}
          strokeOpacity={light ? 0.55 : 0.65}
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
      ))}

      <line
        x1={s.pMuzzle[0]}
        y1={s.pMuzzle[1]}
        x2={s.pEntry[0]}
        y2={s.pEntry[1]}
        stroke={light ? '#E0A030' : '#FFE2A8'}
        strokeWidth="12"
        strokeLinecap="round"
        opacity={light ? 0.22 : 0.2}
        filter="url(#ob-v2-soft)"
      />
      <line
        x1={s.pMuzzle[0]}
        y1={s.pMuzzle[1]}
        x2={s.pEntry[0]}
        y2={s.pEntry[1]}
        stroke="url(#ob-v2-beam)"
        strokeWidth="2.6"
        strokeLinecap="round"
      />

      <line
        x1={s.pEntry[0]}
        y1={s.pEntry[1]}
        x2={s.pExitMid[0]}
        y2={s.pExitMid[1]}
        stroke={light ? '#D98E1B' : '#FFF3D6'}
        strokeWidth="6"
        strokeLinecap="round"
        opacity="0.45"
        filter="url(#ob-v2-tight)"
      />
      <line
        x1={s.pEntry[0]}
        y1={s.pEntry[1]}
        x2={s.pExitMid[0]}
        y2={s.pExitMid[1]}
        stroke={light ? '#D98E1B' : '#FFF7E8'}
        strokeWidth="2"
        strokeLinecap="round"
      />

      <g opacity="0.24" filter="url(#ob-v2-tight)">
        {s.pExits.map((p, k) => (
          <line
            key={'g' + k}
            x1={p[0]}
            y1={p[1]}
            x2={s.pLands[k][0]}
            y2={s.pLands[k][1]}
            stroke={SPECTRUM_HEX[k]}
            strokeWidth="9"
            strokeLinecap="round"
          />
        ))}
      </g>
      {s.pExits.map((p, k) => (
        <line
          key={k}
          x1={p[0]}
          y1={p[1]}
          x2={s.pLands[k][0]}
          y2={s.pLands[k][1]}
          stroke={SPECTRUM_HEX[k]}
          strokeWidth="2.4"
          strokeLinecap="round"
          opacity={light ? 0.88 : 0.95}
        />
      ))}
      {s.pLands.map((p, k) => (
        <ellipse
          key={'l' + k}
          cx={p[0]}
          cy={p[1]}
          rx="13"
          ry="6"
          fill={SPECTRUM_HEX[k]}
          opacity={light ? 0.45 : 0.7}
          filter="url(#ob-v2-tight)"
        />
      ))}
      <line
        x1={s.pLands[0][0]}
        y1={s.pLands[0][1]}
        x2={s.pLands[4][0]}
        y2={s.pLands[4][1]}
        stroke="url(#ob-v2-spectrum)"
        strokeWidth="5"
        strokeLinecap="round"
        opacity="0.65"
        filter="url(#ob-v2-tight)"
      />
    </svg>
  )
}

export default function OpticalBench3D(): JSX.Element {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const wrapRef = useRef<HTMLDivElement | null>(null)
  const [hardFallback, setHardFallback] = useState(false)
  const [webglReady, setWebglReady] = useState(false)
  const view = useAppStore((state) => state.view)
  const resolvedTheme = useResolvedTheme()
  const lightRef = useRef(resolvedTheme === 'light')
  lightRef.current = resolvedTheme === 'light'
  const viewRef = useRef(view)
  viewRef.current = view
  const syncRef = useRef<(() => void) | null>(null)

  useEffect(() => {
    syncRef.current?.()
  }, [resolvedTheme, view])

  useEffect(() => {
    const canvas = canvasRef.current
    const wrap = wrapRef.current
    if (!canvas || !wrap) return

    let gl: WebGLRenderingContext | null = null
    let program: WebGLProgram | null = null
    let buffer: WebGLBuffer | null = null
    let vsObj: WebGLShader | null = null
    let fsObj: WebGLShader | null = null
    let raf = 0
    let disposed = false
    let contextLost = false
    let ready = false
    let linkTimer = 0
    let linkDeadlineTimer = 0
    let syncTimer = 0

    const reduceQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
    const pointerTarget = { x: 0, y: 0 }
    const pointer = { x: 0, y: 0 }

    const cleanupGl = () => {
      if (!gl) return
      if (buffer) gl.deleteBuffer(buffer)
      if (program) gl.deleteProgram(program)
      if (vsObj) gl.deleteShader(vsObj)
      if (fsObj) gl.deleteShader(fsObj)
      buffer = null
      program = null
      vsObj = null
      fsObj = null
    }

    const clearTimers = () => {
      if (raf) {
        window.cancelAnimationFrame(raf)
        raf = 0
      }
      if (linkTimer) {
        window.clearTimeout(linkTimer)
        linkTimer = 0
      }
      if (linkDeadlineTimer) {
        window.clearTimeout(linkDeadlineTimer)
        linkDeadlineTimer = 0
      }
      if (syncTimer) {
        window.clearTimeout(syncTimer)
        syncTimer = 0
      }
    }

    const failHard = () => {
      if (disposed) return
      ready = false
      clearTimers()
      cleanupGl()
      setWebglReady(false)
      setHardFallback(true)
    }

    try {
      const context = canvas.getContext('webgl', {
        alpha: false,
        antialias: false,
        depth: false,
        stencil: false,
        preserveDrawingBuffer: true,
        powerPreference: 'high-performance'
      })
      if (!context) {
        setHardFallback(true)
        return
      }
      gl = context
      const parallelExt = context.getExtension('KHR_parallel_shader_compile')

      const resize = () => {
        if (disposed || contextLost || !ready || !gl) return
        const rect = wrap.getBoundingClientRect()
        const dpr = Math.min(window.devicePixelRatio || 1, 1.5)
        const w = Math.max(1, Math.round(rect.width * dpr))
        const h = Math.max(1, Math.round(rect.height * dpr))
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w
          canvas.height = h
        }
        syncRef.current?.()
      }

      const startFrameLoop = () => {
        if (!gl || !program || contextLost || disposed) return
        context.useProgram(program)

        const buf = context.createBuffer()
        if (!buf) throw new Error('buffer alloc failed')
        buffer = buf
        context.bindBuffer(context.ARRAY_BUFFER, buf)
        context.bufferData(
          context.ARRAY_BUFFER,
          new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
          context.STATIC_DRAW
        )
        const posLoc = context.getAttribLocation(program, 'a_pos')
        context.enableVertexAttribArray(posLoc)
        context.vertexAttribPointer(posLoc, 2, context.FLOAT, false, 0, 0)

        const uRes = context.getUniformLocation(program, 'u_res')
        const uTime = context.getUniformLocation(program, 'u_time')
        const uLight = context.getUniformLocation(program, 'u_light')
        const uRot = context.getUniformLocation(program, 'u_rot')
        const uRotInv = context.getUniformLocation(program, 'u_rotInv')
        const uPtr = context.getUniformLocation(program, 'u_ptr')
        const uYaw = context.getUniformLocation(program, 'u_yaw')
        const uEntry = context.getUniformLocation(program, 'u_entry')
        const uEx = context.getUniformLocation(program, 'u_ex[0]')
        const uLand = context.getUniformLocation(program, 'u_land[0]')
        const uPlanes = context.getUniformLocation(program, 'u_planes')
        context.uniform4fv(uPlanes, PLANE_FLAT)

        const start = performance.now()
        const exBuf = new Float32Array(15)
        const landBuf = new Float32Array(15)
        const rotBuf = new Float32Array(9)
        const rotInvBuf = new Float32Array(9)

        const drawFrame = (nowMs: number) => {
          if (!gl || !program || contextLost || disposed || !ready) return
          const w = canvas.width
          const h = canvas.height
          if (w === 0 || h === 0) return
          gl.viewport(0, 0, w, h)
          const reduced = reduceQuery.matches
          const elapsed = reduced ? 2.4 : (nowMs - start) / 1000
          if (!reduced) {
            pointer.x += (pointerTarget.x - pointer.x) * 0.06
            pointer.y += (pointerTarget.y - pointer.y) * 0.06
          }
          const yaw =
            BASE_YAW +
            (reduced ? 0 : Math.sin(elapsed * 0.26) * 0.055 + pointer.x * 0.055)
          const m = rotY(yaw)
          rotInvBuf.set(m)
          rotBuf.set(transpose(m))
          gl.uniformMatrix3fv(uRot, false, rotBuf)
          gl.uniformMatrix3fv(uRotInv, false, rotInvBuf)
          gl.uniform2f(uRes, w, h)
          gl.uniform1f(uTime, elapsed)
          gl.uniform1f(uLight, lightRef.current ? 1 : 0)
          gl.uniform2f(uPtr, reduced ? 0 : pointer.x, reduced ? 0 : pointer.y)
          gl.uniform1f(uYaw, yaw)

          const d = traceDispersion(m)
          gl.uniform3fv(uEntry, d.entry)
          for (let k = 0; k < 5; k++) {
            exBuf.set(d.exits[k], k * 3)
            landBuf.set(d.lands[k], k * 3)
          }
          gl.uniform3fv(uEx, exBuf)
          gl.uniform3fv(uLand, landBuf)
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
        }

        const shouldAnimate = () =>
          ready &&
          !disposed &&
          !contextLost &&
          !reduceQuery.matches &&
          viewRef.current === 'home' &&
          !document.hidden

        const tick = (nowMs: number) => {
          raf = 0
          if (!shouldAnimate()) return
          drawFrame(nowMs)
          raf = window.requestAnimationFrame(tick)
        }

        const syncLoop = () => {
          if (raf) {
            window.cancelAnimationFrame(raf)
            raf = 0
          }
          if (!ready || disposed || contextLost) return
          if (shouldAnimate()) {
            raf = window.requestAnimationFrame(tick)
          } else {
            drawFrame(performance.now())
          }
        }

        syncRef.current = syncLoop
        const rect = wrap.getBoundingClientRect()
        const dpr = Math.min(window.devicePixelRatio || 1, 1.5)
        canvas.width = Math.max(1, Math.round(rect.width * dpr))
        canvas.height = Math.max(1, Math.round(rect.height * dpr))
        ready = true
        drawFrame(performance.now())
        syncLoop()
        if (!disposed && !contextLost) setWebglReady(true)
      }

      vsObj = context.createShader(context.VERTEX_SHADER)
      fsObj = context.createShader(context.FRAGMENT_SHADER)
      program = context.createProgram()
      if (!vsObj || !fsObj || !program) throw new Error('shader alloc failed')
      context.shaderSource(vsObj, VERT_SRC)
      context.compileShader(vsObj)
      context.shaderSource(fsObj, FRAG_SRC)
      context.compileShader(fsObj)
      context.attachShader(program, vsObj)
      context.attachShader(program, fsObj)
      context.linkProgram(program)
      const prog = program

      const finishLink = () => {
        if (disposed || contextLost || ready) return
        try {
          const linked = context.getProgramParameter(prog, context.LINK_STATUS)
          const vsOk = context.getShaderParameter(vsObj as WebGLShader, context.COMPILE_STATUS)
          const fsOk = context.getShaderParameter(fsObj as WebGLShader, context.COMPILE_STATUS)
          if (!linked || !vsOk || !fsOk) {
            failHard()
            return
          }
          startFrameLoop()
        } catch {
          failHard()
        }
      }

      if (parallelExt) {
        linkDeadlineTimer = window.setTimeout(() => {
          if (!ready) failHard()
        }, 25000)
        const poll = () => {
          linkTimer = 0
          if (disposed || contextLost || ready) return
          const done = context.getProgramParameter(prog, parallelExt.COMPLETION_STATUS_KHR)
          if (done) {
            if (linkDeadlineTimer) {
              window.clearTimeout(linkDeadlineTimer)
              linkDeadlineTimer = 0
            }
            finishLink()
            return
          }
          linkTimer = window.setTimeout(poll, 40)
        }
        linkTimer = window.setTimeout(poll, 40)
      } else {
        syncTimer = window.setTimeout(() => {
          syncTimer = 0
          finishLink()
        }, 60)
      }

      const onPointerMove = (event: PointerEvent) => {
        const rect = wrap.getBoundingClientRect()
        if (rect.width <= 0 || rect.height <= 0) return
        pointerTarget.x = ((event.clientX - rect.left) / rect.width) * 2 - 1
        pointerTarget.y = -(((event.clientY - rect.top) / rect.height) * 2 - 1)
      }
      const onPointerLeave = () => {
        pointerTarget.x = 0
        pointerTarget.y = 0
      }
      const onContextLost = (event: Event) => {
        event.preventDefault()
        contextLost = true
        ready = false
        clearTimers()
        setWebglReady(false)
        setHardFallback(true)
      }
      const onReduceChange = () => syncRef.current?.()

      const ro = new ResizeObserver(resize)
      ro.observe(wrap)
      wrap.addEventListener('pointermove', onPointerMove)
      wrap.addEventListener('pointerleave', onPointerLeave)
      canvas.addEventListener('webglcontextlost', onContextLost)
      document.addEventListener('visibilitychange', onReduceChange)
      reduceQuery.addEventListener('change', onReduceChange)

      return () => {
        syncRef.current = null
        disposed = true
        clearTimers()
        ro.disconnect()
        wrap.removeEventListener('pointermove', onPointerMove)
        wrap.removeEventListener('pointerleave', onPointerLeave)
        canvas.removeEventListener('webglcontextlost', onContextLost)
        document.removeEventListener('visibilitychange', onReduceChange)
        reduceQuery.removeEventListener('change', onReduceChange)
        cleanupGl()
      }
    } catch {
      failHard()
      return
    }
  }, [])

  const showSvg = hardFallback || !webglReady

  return (
    <div
      ref={wrapRef}
      className="relative h-full w-full select-none overflow-hidden"
      data-testid="optical-bench"
      data-fallback={showSvg ? 'true' : 'false'}
    >
      <canvas
        ref={canvasRef}
        className="block h-full w-full transition-opacity duration-500"
        style={{ opacity: hardFallback || !webglReady ? 0 : 1 }}
        aria-label="Optical dispersion instrument"
      />
      <div
        className="pointer-events-none absolute inset-0 transition-opacity duration-500"
        style={{ opacity: showSvg ? 1 : 0, visibility: showSvg ? 'visible' : 'hidden' }}
      >
        <OpticalBenchFallback light={resolvedTheme === 'light'} />
      </div>
    </div>
  )
}
