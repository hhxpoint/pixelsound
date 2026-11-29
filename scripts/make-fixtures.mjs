import { execFile } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import sharp from 'sharp'

const execFileAsync = promisify(execFile)
const root = path.resolve(import.meta.dirname, '..')
const artifacts = path.join(root, 'tests', '.artifacts')
const outputs = path.join(artifacts, 'outputs')
const ffmpegPath = path.join(root, 'node_modules', '@ffmpeg-installer', 'win32-x64', 'ffmpeg.exe')

const VARIANTS = [
  {
    file: 'demo-ridge.jpg',
    sky: ['#0B1020', '#4B4668', '#CE8B77'],
    sun: '#FFE0B0',
    sunX: 1720,
    sunY: 520,
    sunR: 92,
    far: ['#2B2E47', '#171A29'],
    mid: ['#1C1F30', '#0D0F19'],
    near: ['#0C0E16', '#06070B'],
    water: ['#2D2838', '#0A0B11']
  },
  {
    file: 'demo-coast.jpg',
    sky: ['#071923', '#2C6571', '#E5B47B'],
    sun: '#FFE6BD',
    sunX: 760,
    sunY: 620,
    sunR: 78,
    far: ['#17363D', '#0D1E25'],
    mid: ['#0E252C', '#07141A'],
    near: ['#071015', '#03070A'],
    water: ['#123039', '#06121A']
  },
  {
    file: 'demo-dunes.jpg',
    sky: ['#211428', '#7C495A', '#F0B685'],
    sun: '#FFD9A4',
    sunX: 1880,
    sunY: 700,
    sunR: 110,
    far: ['#5A3A48', '#2B1C27'],
    mid: ['#3C2834', '#1A111A'],
    near: ['#21161D', '#0D090E'],
    water: ['#38222B', '#140C10']
  },
  {
    file: 'demo-night.jpg',
    sky: ['#03060F', '#0C1730', '#2E4970'],
    sun: '#DCE8FF',
    sunX: 1430,
    sunY: 400,
    sunR: 64,
    far: ['#14213A', '#0A1222'],
    mid: ['#0A1424', '#050A12'],
    near: ['#05090F', '#020407'],
    water: ['#0C1B2D', '#03070D'],
    stars: true
  }
]

function stars(width, height) {
  let markup = ''
  let seed = 41
  for (let index = 0; index < 150; index += 1) {
    seed = (seed * 9301 + 49297) % 233280
    const x = (seed / 233280) * width
    seed = (seed * 9301 + 49297) % 233280
    const y = (seed / 233280) * height * 0.5
    const radius = 0.8 + (index % 4) * 0.55
    const opacity = 0.14 + (index % 7) * 0.06
    markup += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${radius}" fill="#DCE8FF" opacity="${opacity.toFixed(2)}"/>`
  }
  return markup
}

function landscapeSvg(variant) {
  const width = 2400
  const height = 1600
  const horizon = 1080
  const { sky, sun, sunX, sunY, sunR, far, mid, near, water } = variant
  return `<svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="${horizon}" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="${sky[0]}"/>
      <stop offset="0.55" stop-color="${sky[1]}"/>
      <stop offset="1" stop-color="${sky[2]}"/>
    </linearGradient>
    <radialGradient id="sunGlow" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(${sunX} ${sunY}) scale(420)">
      <stop stop-color="${sun}" stop-opacity="0.5"/>
      <stop offset="0.4" stop-color="${sun}" stop-opacity="0.16"/>
      <stop offset="1" stop-color="${sun}" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="far" x1="0" y1="${horizon - 440}" x2="0" y2="${horizon}" gradientUnits="userSpaceOnUse">
      <stop stop-color="${far[0]}"/>
      <stop offset="1" stop-color="${far[1]}"/>
    </linearGradient>
    <linearGradient id="mid" x1="0" y1="${horizon - 300}" x2="0" y2="${horizon}" gradientUnits="userSpaceOnUse">
      <stop stop-color="${mid[0]}"/>
      <stop offset="1" stop-color="${mid[1]}"/>
    </linearGradient>
    <linearGradient id="near" x1="0" y1="${horizon - 160}" x2="0" y2="${horizon}" gradientUnits="userSpaceOnUse">
      <stop stop-color="${near[0]}"/>
      <stop offset="1" stop-color="${near[1]}"/>
    </linearGradient>
    <linearGradient id="water" x1="0" y1="${horizon}" x2="0" y2="${height}" gradientUnits="userSpaceOnUse">
      <stop stop-color="${water[0]}"/>
      <stop offset="0.55" stop-color="${water[0]}" stop-opacity="0.64"/>
      <stop offset="1" stop-color="${water[1]}"/>
    </linearGradient>
    <filter id="blur32" x="-20%" y="-20%" width="140%" height="140%">
      <feGaussianBlur stdDeviation="32"/>
    </filter>
    <filter id="blur12" x="-20%" y="-20%" width="140%" height="140%">
      <feGaussianBlur stdDeviation="12"/>
    </filter>
    <filter id="grain" x="0" y="0" width="100%" height="100%">
      <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" stitchTiles="stitch"/>
      <feColorMatrix type="saturate" values="0"/>
    </filter>
    <radialGradient id="vignette" cx="0.5" cy="0.45" r="0.8">
      <stop offset="0.55" stop-color="#000" stop-opacity="0"/>
      <stop offset="1" stop-color="#000" stop-opacity="0.5"/>
    </radialGradient>
  </defs>

  <rect width="${width}" height="${horizon}" fill="url(#sky)"/>
  ${variant.stars ? stars(width, height) : ''}
  <circle cx="${sunX}" cy="${sunY}" r="420" fill="url(#sunGlow)"/>
  <circle cx="${sunX}" cy="${sunY}" r="${sunR}" fill="${sun}" opacity="0.94"/>
  <circle cx="${sunX}" cy="${sunY}" r="${sunR + 26}" fill="${sun}" opacity="0.09" filter="url(#blur12)"/>

  <g filter="url(#blur12)" opacity="0.6">
    <path d="M0 ${horizon} L160 ${horizon - 250} L330 ${horizon - 190} L560 ${horizon - 360} L780 ${horizon - 230} L1020 ${horizon - 330} L1220 ${horizon - 210} L1450 ${horizon - 300} L1700 ${horizon - 200} L1930 ${horizon - 330} L2160 ${horizon - 220} L2400 ${horizon - 280} L2400 ${horizon} Z" fill="${far[1]}" opacity="0.55"/>
  </g>

  <path d="M0 ${horizon} L180 ${horizon - 210} L360 ${horizon - 130} L600 ${horizon - 330} L760 ${horizon - 220} L960 ${horizon - 280} L1190 ${horizon - 170} L1370 ${horizon - 300} L1580 ${horizon - 180} L1790 ${horizon - 250} L1990 ${horizon - 150} L2220 ${horizon - 260} L2400 ${horizon - 170} L2400 ${horizon} Z" fill="url(#far)"/>
  <path d="M0 ${horizon} L130 ${horizon - 90} L330 ${horizon - 160} L520 ${horizon - 130} L760 ${horizon - 250} L980 ${horizon - 150} L1180 ${horizon - 210} L1420 ${horizon - 120} L1650 ${horizon - 220} L1840 ${horizon - 130} L2060 ${horizon - 190} L2260 ${horizon - 100} L2400 ${horizon - 150} L2400 ${horizon} Z" fill="url(#mid)"/>
  <path d="M0 ${horizon} L160 ${horizon - 60} L390 ${horizon - 90} L610 ${horizon - 130} L840 ${horizon - 80} L1080 ${horizon - 140} L1310 ${horizon - 70} L1540 ${horizon - 110} L1790 ${horizon - 50} L2010 ${horizon - 100} L2250 ${horizon - 60} L2400 ${horizon - 85} L2400 ${horizon} Z" fill="url(#near)"/>

  <rect y="${horizon}" width="${width}" height="${height - horizon}" fill="url(#water)"/>
  <g opacity="0.35">
    <ellipse cx="690" cy="${horizon + 36}" rx="480" ry="18" fill="#fff" filter="url(#blur12)"/>
    <ellipse cx="1480" cy="${horizon + 18}" rx="640" ry="12" fill="#fff" filter="url(#blur32)"/>
  </g>
  <g opacity="0.2" stroke="${sun}" stroke-linecap="round">
    <path d="M${sunX - 64} ${horizon + 34} H${sunX + 74}" stroke-width="3"/>
    <path d="M${sunX - 100} ${horizon + 78} H${sunX + 120}" stroke-width="2"/>
    <path d="M${sunX - 80} ${horizon + 130} H${sunX + 84}" stroke-width="2"/>
    <path d="M${sunX - 150} ${horizon + 196} H${sunX + 160}" stroke-width="1.5"/>
    <path d="M${sunX - 120} ${horizon + 262} H${sunX + 140}" stroke-width="1.2"/>
  </g>
  <g opacity="0.08" stroke="#DCE8FF" stroke-linecap="round">
    <path d="M80 ${horizon + 90} H560" stroke-width="2"/>
    <path d="M980 ${horizon + 160} H1650" stroke-width="1.6"/>
    <path d="M260 ${horizon + 300} H900" stroke-width="1.4"/>
    <path d="M1520 ${horizon + 240} H2220" stroke-width="1.6"/>
    <path d="M120 ${horizon + 420} H840" stroke-width="1.2"/>
  </g>
  <g opacity="0.12" filter="url(#blur32)">
    <ellipse cx="1120" cy="${horizon + 50}" rx="760" ry="46" fill="#E7D7E0"/>
  </g>
  <rect width="${width}" height="${height}" filter="url(#grain)" opacity="0.055" style="mix-blend-mode:overlay"/>
  <rect width="${width}" height="${height}" fill="url(#vignette)"/>
</svg>`
}

export async function ensureFixtures() {
  fs.mkdirSync(artifacts, { recursive: true })
  fs.mkdirSync(outputs, { recursive: true })
  const images = []
  for (const variant of VARIANTS) {
    const filePath = path.join(artifacts, variant.file)
    await sharp(Buffer.from(landscapeSvg(variant)))
      .jpeg({ quality: 92, progressive: true })
      .toFile(filePath)
    images.push(filePath)
  }

  const audio = []
  const ambient = path.join(artifacts, 'demo-ambient.wav')
  if (!fs.existsSync(ambient)) {
    const expression =
      '0.22*sin(2*PI*196*t)*(0.55+0.45*sin(2*PI*0.12*t)) + 0.16*sin(2*PI*246.94*t)*(0.55+0.45*sin(2*PI*0.09*t+1)) + 0.12*sin(2*PI*293.66*t)*(0.5+0.5*sin(2*PI*0.07*t+2)) + 0.05*sin(2*PI*392*t)*(0.5+0.5*sin(2*PI*0.3*t))'
    await execFileAsync(
      ffmpegPath,
      [
        '-hide_banner', '-loglevel', 'error', '-y',
        '-f', 'lavfi', '-i', `aevalsrc=${expression}:s=44100:d=36`,
        '-af', 'aecho=0.8:0.7:120|260:0.32|0.18,afade=t=in:st=0:d=2.2,afade=t=out:st=33.5:d=2.5',
        '-ac', '2', '-c:a', 'pcm_s16le', ambient
      ],
      { windowsHide: true }
    )
  }
  audio.push(ambient)

  const signal = path.join(artifacts, 'demo-signal.wav')
  if (!fs.existsSync(signal)) {
    const expression =
      '0.3*sin(2*PI*330*t)*(0.35+0.65*abs(sin(2*PI*0.75*t))) + 0.12*sin(2*PI*660*t)*(0.5+0.5*sin(2*PI*0.375*t))'
    await execFileAsync(
      ffmpegPath,
      [
        '-hide_banner', '-loglevel', 'error', '-y',
        '-f', 'lavfi', '-i', `aevalsrc=${expression}:s=44100:d=18`,
        '-af', 'aecho=0.7:0.6:90|180:0.28|0.16,afade=t=in:st=0:d=1,afade=t=out:st=16:d=2',
        '-ac', '2', '-c:a', 'pcm_s16le', signal
      ],
      { windowsHide: true }
    )
  }
  audio.push(signal)

  return { images, audio, outputs }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const result = await ensureFixtures()
  console.log(JSON.stringify(result, null, 2))
}
