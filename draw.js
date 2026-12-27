'use strict'
function image(src) {
  const img = new Image()
  img.src = 'art/' + src + '.png'
  return img
}
const bonus = image('bonus'),
  mina = image('mina'),
  boat = image('boat'),
  scenes = zones.map((z, i) => image('scenes/' + i)),
  sheets = zones.map((z, i) => image('fish' + i))
const dots = Array.from({ length: 46 }, () => [
  Math.random(),
  Math.random(),
  rng(0.017, 0.045),
  rng(0.8, 2.8),
])
function resize() {
  W = innerWidth
  H = innerHeight
  const scale = Math.min(2, devicePixelRatio, 1920 / W)
  world.width = Math.round(W * scale)
  world.height = Math.round(H * scale)
  ctx.setTransform(scale, 0, 0, scale, 0, 0)
  unit = Math.min(W / 1140, H / 730)
  surface = Math.round(H * (W < H ? 0.421 : 0.454))
  waterHeight = H - surface - (H < 540 ? 55 : W < 760 ? 96 : 107)
  boatX = W * (W < H ? 0.32 : 0.3)
  if (ready) draw()
}
window.addEventListener('resize', resize)
function fishArt(s, x, y, width, dir, angle = 0) {
  const special = s.slot === 8,
    img = special ? bonus : sheets[s.area],
    w = img.width / (special ? 5 : 4),
    h = img.height / 2
  ctx.save()
  ctx.translate(Math.round(x), Math.round(y))
  ctx.scale(dir > 0 ? -1 : 1, 1)
  ctx.rotate(angle)
  ctx.drawImage(
    img,
    (special ? s.area : s.slot % 4) * w,
    special ? 0 : Math.floor(s.slot / 4) * h,
    w,
    h,
    -width / 2,
    -width / 2,
    width,
    width,
  )
  ctx.restore()
}
function frame(name, ms) {
  const a = motion[name],
    total = a.reduce((sum, f) => sum + f.ms, 0)
  if (still()) return a[{ excited: 5, sad: 8, reeling: 0, casting: 0 }[name] || 0]
  if (name === 'casting') ms = Math.min(total - 1, ms)
  else ms %= total
  for (const f of a) {
    if (ms < f.ms) return f
    ms -= f.ms
  }
  return a[0]
}
function skipper(clock) {
  const width = Math.min(W * 0.59, H * 0.51, 420),
    scale = width / 770
  const bob = still() ? 0 : Math.sin(clock * 1.8) * 2
  const y = surface + width * 0.021 + bob
  if (level(6)) {
    const x = boatX - width * 0.426,
      base = y - width * 0.22,
      h = width * 0.255
    ctx.fillStyle = '#401f36'
    ctx.fillRect(x, base - h, 4, h)
    ctx.fillStyle = ['', '#f4614a', '#28bfb2', '#f6bd28'][level(6)]
    ctx.strokeStyle = '#481e39'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(x, base - h)
    ctx.lineTo(x + width * 0.155, base - h + width * 0.036)
    ctx.lineTo(x, base - h + width * 0.08)
    ctx.closePath()
    ctx.fill()
    ctx.stroke()
  }
  ctx.drawImage(boat, boatX - width / 2, y - width * 0.32, width, (width * boat.height) / boat.width)
  const pose = {
    idle: t > 18 ? 'sleeping' : 'idle',
    cast: 'casting',
    sink: 'casting',
    bite: 'casting',
    reel: 'reeling',
    lost: 'sad',
    win: 'excited',
  }[state]
  const sprite = frame(
    pose,
    pose === 'casting'
      ? t * 1430 + (state === 'cast' ? 0 : 1900)
      : pose === 'reeling' && !held
        ? 0
        : t * 1000,
  )
  const left = boatX - 130 * scale,
    top = y - width * 0.177 - 338 * scale
  ctx.drawImage(
    mina,
    sprite.x,
    sprite.y,
    448,
    352,
    Math.round(left),
    Math.round(top),
    448 * scale,
    352 * scale,
  )
  wear(pose, sprite, left, top, scale)
  const [x1, y1] = sprite.tip || [240, 180]
  ctx.fillStyle = '#d6ffff'
  for (let i = 0; i < 13; i++)
    ctx.fillRect(
      boatX - width * 0.55 + i * width * 0.086,
      surface + Math.round(Math.sin(i * 25 + clock * 1.6) * 2),
      width * (0.035 + 0.03 * Math.sin(i * 2 + clock)),
      3,
    )
  return { x: left + x1 * scale, y: top + y1 * scale }
}
const fishSize = (s) =>
  Math.min(W * 0.135, Math.max(28, H * 0.085)) * (s.slot === 8 ? 1.53 : 0.91 + s.slot * 0.17)
function drawShoal(clock) {
  const boxes = [],
    focus = locked || selection
  for (const f of fish) {
    if (f === target) continue
    const size = fishSize(f.s),
      x = f.x * W,
      y = surface + f.d * waterHeight
    fishArt(f.s, x, y, size, f.dir, 0.04 * Math.sin(clock * 4 + f.phase))
    boxes.push({ f, x, y, w: size * 0.41, h: size * 0.245 })
  }
  if ((!level(5) && !focus) || target) return
  const compact = W < 640 || H < 500
  ctx.font = 'bold ' + (compact ? 12 : 15) + 'px Nunito'
  ctx.textAlign = 'center'
  ctx.lineWidth = 3
  ctx.strokeStyle = '#17213c'
  ctx.fillStyle = '#fff3a9'
  const labels = []
  for (const box of boxes) {
    const { f, x, y, w } = box
    const tag =
      focus === f
        ? '▼'
        : [
            save.records[f.s.id] ? '' : '✦',
            level(5) > 2 ? f.s.name : '',
            level(5) > 1 ? Math.round(f.d * zone().depth) + 'm' : '',
          ]
            .filter(Boolean)
            .join(' ')
    if (!tag || (!level(5) && focus !== f)) continue
    const half = ctx.measureText(tag).width / 2 + 3,
      lx = clamp(x, half, W - half),
      ly = y - w * 0.89
    // Prefer a clear silhouette when two fish cross under the radar.
    if (
      f !== focus &&
      [...boxes, ...labels].some(
        (b) => b !== box && Math.abs(lx - b.x) < half + b.w && Math.abs(ly - 5 - b.y) < 10 + b.h,
      )
    )
      continue
    labels.push({ x: lx, y: ly - 5, w: half, h: 9 })
    ctx.strokeText(tag, lx, ly)
    ctx.fillText(tag, lx, ly)
  }
}
function draw() {
  if (!ready) return
  ctx.save()
  if (shake && !still()) {
    ctx.translate(Math.sin(time * 107) * shake * 17, Math.cos(time * 79) * shake * 14)
  }
  const clock = still() ? 0 : time,
    img = scenes[save.area],
    w = Math.max(W, H * 1.18),
    cut = img.height * zone().surface
  ctx.drawImage(img, 0, 0, img.width, cut, (W - w) / 2, 0, w, surface)
  ctx.drawImage(img, 0, cut, img.width, img.height - cut, (W - w) / 2, surface, w, H - surface)
  atmosphere(clock)
  for (const [x, d, s, r] of dots) {
    const y = (d + clock * s) % 1
    ctx.fillStyle = 'rgba(255,255,218,' + (0.35 + 0.25 * Math.sin(clock * 3 + x * 120)) + ')'
    ctx.fillRect(Math.floor(W * x + 4 * Math.sin(y * 12)), Math.round(H - (H - surface) * y), r, r)
    ctx.fillRect(W * x, surface - Math.round(d * H * 0.059), r * 5, 2)
  }
  const tip = skipper(clock)
  drawShoal(clock)
  if (['cast', 'sink', 'bite', 'reel'].includes(state)) {
    const k = state === 'cast' ? clamp((t - 0.41) / 0.44, 0, 1) : 1
    const x = tip.x + (W * hook.x - tip.x) * k,
      y = tip.y + (surface + hook.d * waterHeight - tip.y) * k - H * 0.6 * k * (1 - k)
    ctx.beginPath()
    ctx.moveTo(tip.x, tip.y)
    ctx.lineTo(x, y)
    ctx.strokeStyle = '#173649aa'
    ctx.lineWidth = 3
    ctx.stroke()
    ctx.lineWidth = 1.5
    ctx.strokeStyle = '#fffaeb'
    ctx.stroke()
    if (target) fishArt(target.s, x + 24, y, Math.max(64, H * 0.13), -1, 0.25)
    ctx.fillStyle = '#391937'
    ctx.fillRect(x - 6, y - 8, 12, 16)
    ctx.fillStyle = '#f94e44'
    ctx.fillRect(x - 5, y - 6, 10, 7)
    ctx.fillStyle = '#fffce0'
    ctx.fillRect(x - 5, y, 10, 6)
    if (state === 'bite') {
      ctx.textAlign = 'center'
      ctx.font = '52px Jersey'
      ctx.lineWidth = 6
      ctx.strokeStyle = '#351932'
      ctx.fillStyle = '#ffe358'
      ctx.strokeText('!', x, y - 24)
      ctx.fillText('!', x, y - 24)
    }
  }
  if (state === 'win') {
    const k = still() ? 1 : Math.min(1, t / 0.62)
    fishArt(
      target.s,
      hook.x * W + (boatX - hook.x * W) * k,
      surface - H * (0.46 * k * (1 - k) + 0.12 * k),
      Math.min(112, H * 0.15),
      -1,
      k * 0.48,
    )
  }
  for (const e of effects) {
    const a = e.age,
      x = e.x * W + e.vx * a,
      y = surface + e.d * waterHeight + e.vy * a + 290 * a * a
    ctx.globalAlpha = 1 - a / e.life
    ctx.fillStyle = e.gold ? '#ffdb48' : '#efffff'
    ctx.fillRect(x, y, e.r, e.r)
  }
  ctx.restore()
}
let last = 0
function run(now) {
  const elapsed = Math.min(0.08, (now - last) / 1000)
  last = now
  if (!paused) {
    step(elapsed)
    draw()
  }
  requestAnimationFrame(run)
}
resize()
seed()
icons()
Promise.all([mina, boat, bonus, ...sheets, ...scenes].map((i) => i.decode()))
  .then(() => {
    ready = true
    hud()
    draw()
    requestAnimationFrame(run)
  })
  .catch(() => {
    $('hint').textContent = 'Missing artwork. Reopen index.html from the public folder.'
  })
