'use strict'
const $ = (id) => document.getElementById(id),
  world = $('world'),
  ctx = world.getContext('2d'),
  panel = $('panel')
const clamp = (n, min, max) => Math.max(min, Math.min(n, max)),
  rng = (a, b) => a + Math.random() * (b - a)
const icon = (i) => '<i class="icon" aria-hidden="true" data-icon="' + i + '"></i>'
const fishPic = (s) =>
  s.slot === 8
    ? '<i class="fish bonus" aria-hidden="true" style="background-position:' + s.area * 25 + '% 0"></i>'
    : '<i aria-hidden="true" class="fish" style="background-image:url(art/fish' +
      s.area +
      '.png);background-position:' +
      ((s.slot % 4) * 100) / 3 +
      '% ' +
      (s.slot >> 2) * 100 +
      '%"></i>'
function icons() {
  document.querySelectorAll('[data-icon]').forEach((e) => {
    const i = +e.dataset.icon
    e.style.backgroundPosition = ((i % 4) * 100) / 3 + '% ' + ((i >> 2) * 100) / 3 + '%'
  })
}
const key = 'MinaGoesFishing.1',
  defaults = () => ({
    cash: 0,
    bait: 0,
    chests: 0,
    hat: 0,
    claimed: {},
    area: 0,
    gear: Array(gear.length).fill(0),
    records: {},
    count: 0,
    relaxed: true,
    reduced: false,
    music: false,
    mute: false,
    volume: 0.45,
    clock: 0,
  })
let save = defaults(),
  storage = true
try {
  const raw = JSON.parse(localStorage.getItem(key) || '{}')
  if (raw && typeof raw === 'object') {
    for (const field of Object.keys(save))
      if (typeof raw[field] === typeof save[field] && raw[field] !== null) save[field] = raw[field]
    if (Number.isFinite(raw.pending) && raw.pending > 0) save.pending = raw.pending
  }
  if (!Number.isInteger(save.area) || !zones[save.area]) save.area = 0
  save.volume = clamp(save.volume, 0, 1)
  save.gear = gear.map((_, i) => (Number.isInteger(save.gear[i]) ? clamp(save.gear[i], 0, 3) : 0))
  save.records = Object.fromEntries(
    Object.entries(save.records).filter(([i, n]) => species[i] && Number.isInteger(n) && n > 0),
  )
  if (!Number.isInteger(save.hat) || save.hat < 0 || save.hat > zones.length) save.hat = 0
} catch {
  storage = false
}
if (save.pending) {
  save.cash += save.pending
  save.pending = 0
  persist()
}
function persist() {
  try {
    localStorage.setItem(key, JSON.stringify(save))
    storage = true
  } catch {
    storage = false
  }
}
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
let W,
  H,
  surface,
  waterHeight,
  unit,
  boatX,
  fish = [],
  state = 'idle',
  time = 0,
  t = 0,
  hook = { x: 0.57, d: 0 },
  target = null,
  held = false,
  tension = 0,
  catchInfo = null
let pageArea = 0,
  section = 0
let baited = false,
  locked = null
let effects = [],
  shake = 0,
  steering = false,
  startX = 0,
  startY = 0,
  selection = null
let pointer = null,
  aim = null,
  keys = new Set(),
  noteEnd = 0,
  active = '',
  audio,
  ready = false,
  paused = false
const zone = () => zones[save.area],
  level = (i) => save.gear[i] || 0,
  limit = () => Math.min(1, (10 + level(1) * 8) / zone().depth)
const still = () => reduced.matches || save.reduced
const found = (a = save.area) => species.filter((s) => s.area === a && save.records[s.id]).length
const unlocked = (i) => i === 0 || found(i - 1) >= 4 || !!save.records[i * 8 - 1]
function go(i) {
  if (!unlocked(i) || !zones[i]) return
  if (!['idle', 'lost'].includes(state)) {
    note('Finish this cast first')
    closePanel()
    return
  }
  save.area = i
  target = locked = null
  baited = false
  seed()
  persist()
  closePanel()
  change('idle')
  note(zone().name + ' · ' + found() + '/9 discovered')
}
function mapMenu() {
  return (
    '<p>Find four species or land the boss to sail on.</p>' +
    zones
      .map(
        (z, i) =>
          '<button class="row destination" data-cmd="go-' +
          i +
          '" ' +
          (!unlocked(i) ? 'disabled' : '') +
          '><img alt="" width="16" height="9" src="art/scenes/' +
          i +
          '.png"><span><h3>' +
          z.name +
          '</h3><small>' +
          z.depth +
          ' m · ' +
          found(i) +
          '/9 found</small></span><b>' +
          (save.area === i ? 'Here' : unlocked(i) ? 'Sail' : Math.max(0, 4 - found(i - 1)) + ' more') +
          '</b></button>',
      )
      .join('')
  )
}
const small = (s) => s.slot < 3
const boss = (s) => s.slot === 7
const needsBait = (s) => s.slot >= 5 && s.slot <= 7
const awake = (s) => (s.slot === 8 ? found(s.area) >= 5 : !boss(s) || found(s.area) >= 3)
const canBite = (s) => awake(s) && needsBait(s) === baited
function seed() {
  selection = null
  fish = species
    .filter((s) => s.area === save.area && awake(s))
    .map((s, i) => ({
      s,
      x: [0.59, 0.25, 0.78, 0.42, 0.65, 0.17, 0.83, 0.51, 0.32][i],
      d: s.depth,
      dir: i % 2 ? 1 : -1,
      phase: i * 2,
      wait: 0,
    }))
}
function wake() {
  syncAudio()
  if (!audio && window.AudioContext) audio = new AudioContext()
  if (audio?.state === 'suspended') audio.resume()
}
function sound(freq, duration = 0.11, end = freq * 1.25, kind = 'sine') {
  if (save.mute || !audio) return
  const a = audio.currentTime,
    o = audio.createOscillator(),
    v = audio.createGain()
  o.type = kind
  o.frequency.setValueAtTime(freq, a)
  o.frequency.exponentialRampToValueAtTime(end, a + duration)
  v.gain.setValueAtTime(0.001, a)
  v.gain.linearRampToValueAtTime(0.18 * save.volume, a + 0.009)
  v.gain.exponentialRampToValueAtTime(0.001, a + duration)
  o.connect(v)
  v.connect(audio.destination)
  o.start()
  o.stop(a + duration)
}
function note(text, sec = 2) {
  $('message').textContent = text
  $('message').hidden = false
  noteEnd = time + sec
}
function splash(x, d, n = 12, gold = false) {
  if (still()) return
  for (let i = 0; i < n; i++)
    effects.push({
      x,
      d,
      age: 0,
      vx: rng(-115, 115),
      vy: rng(-190, -48),
      life: rng(0.35, 0.7),
      r: rng(2, 6),
      gold,
    })
}
function change(next) {
  if (next === 'cast' || next === 'bite') {
    $('message').hidden = true
    noteEnd = 0
  }
  state = next
  t = 0
  held = false
  aim = null
  pointer = null
  hud()
}
$('bait').onclick = () => {
  $('bait').blur()
  if (state !== 'idle' && state !== 'lost') {
    note('Finish this cast first')
    return
  }
  if (!save.bait) {
    note('Keep a small catch to get two baits.')
    return
  }
  selection = null
  baited = !baited
  hud()
  note(baited ? 'Bait attracts rare fish and bosses' : 'Using the regular lure')
}
function hud() {
  daylight()
  refreshQuests()
  document.documentElement.classList.toggle('still', !!still())
  $('unsaved').hidden = storage
  $('baitLabel').textContent = 'Bait ×' + save.bait
  $('bait').setAttribute('aria-pressed', String(baited))
  $('bait').disabled = !['idle', 'lost'].includes(state)
  $('money').textContent = save.cash.toLocaleString()
  $('area').textContent = zone().name
  const action = {
    idle: 'Cast line',
    cast: 'Casting…',
    sink: 'Lift lure',
    bite: 'Hook!',
    reel: 'Reel in',
    lost: 'Try again',
    win: 'Landed!',
  }
  const hints = {
    idle: save.count
      ? ''
      : matchMedia('(pointer:coarse)').matches
        ? 'Tap a fish to cast'
        : 'Click a fish or press Space to cast',
    cast: '',
    sink: 'Drag or use arrows to steer',
    bite: 'A bite! Hold to hook and reel',
    reel: save.relaxed
      ? 'Hold to reel · Line won’t snap'
      : tension > 74
        ? 'Release to ease tension'
        : 'Hold to reel · Release to rest',
    lost: 'The fish got away',
    win: '',
  }
  $('action').querySelector('span').textContent = action[state]
  $('action').querySelector('i').dataset.icon = state === 'reel' ? 10 : 4
  $('action').disabled = !ready || ['cast', 'win'].includes(state)
  $('hint').textContent =
    state === 'idle' && selection ? selection.s.name + ' · Space to cast' : hints[state]
  $('meter').hidden = !['reel', 'sink', 'bite'].includes(state)
  icons()
}
function meter() {
  const reeling = state === 'reel'
  $('depth').textContent = (hook.d * zone().depth).toFixed(1) + ' m'
  $('strain').textContent = reeling
    ? 'Tension ' + Math.round(tension) + '%'
    : 'Line ' + Math.round(limit() * zone().depth) + ' m'
  $('bar').style.transform = 'scaleX(' + (reeling ? tension / 100 : hook.d / limit()) + ')'
  $('bar').style.background = reeling && !save.relaxed && tension > 74 ? '#ff886e' : '#7ce1ae'
}
// Keyboard targeting only cycles fish that can be reached with the selected tackle.
function available() {
  return fish.filter((f) => canBite(f.s) && f.d <= limit() + 0.03)
}
function cycle(dir) {
  const list = available()
  if (!list.length) {
    note('Try switching off bait or upgrading your line.')
    return
  }
  const i = selection ? list.indexOf(selection) : dir > 0 ? -1 : 0
  selection = list[(i + dir + list.length) % list.length]
  hud()
}
function action(x, d) {
  if (!ready || paused) return
  wake()
  if (state === 'idle' || state === 'lost') {
    locked = null
    if (x == null) {
      const list = available()
      locked = list.includes(selection) ? selection : list.find((f) => !save.records[f.s.id]) || list[0]
      if (!locked) {
        note('Switch off bait or upgrade your line.')
        return
      }
      x = locked.x
    }
    selection = null
    hud()
    if (x != null && d > 0) {
      const near = fish
        .map((f) => [f, Math.hypot((f.x - x) * W, (f.d - d) * waterHeight)])
        .sort((a, b) => a[1] - b[1])[0]
      if (near && near[1] < Math.max(28, Math.min(H * 0.068, W * 0.105))) {
        const f = near[0]
        if (f.d > limit() + 0.03) {
          note('Upgrade Line in the shop to reach that deep.')
          return
        }
        if (!canBite(f.s)) {
          note(
            baited
              ? 'Switch off bait for this fish.'
              : 'Use bait for this fish. Keep a small catch first.',
          )
          return
        }
        locked = f
      }
    }
    target = null
    hook = { x: clamp(x ?? 0.56, 0.07, 0.93), d: 0 }
    tension = 0
    change('cast')
    steering = false
    aim = d > 0 ? { x: hook.x, d } : null
    sound(290, 0.22, 820)
  } else if (state === 'bite') {
    change('reel')
    held = true
    tension = 10
    splash(hook.x, hook.d, 7)
    sound(440, 0.14, 930)
  } else if (state === 'sink' || state === 'reel') held = true
}
function lose() {
  locked = null
  target = null
  change('lost')
  sound(210, 0.24, 84)
}
function land() {
  const s = target.s,
    cm = Math.round(rng(s.lo, s.hi)),
    best = save.records[s.id] || 0
  const price = Math.round(
    s.value *
      (conditions().wet ? 1.15 : 1) *
      (1 + 0.1 * level(6)) *
      (0.85 + (0.3 * (cm - s.lo)) / (s.hi - s.lo)),
  )
  const treasure = (save.count + 1) % 5 === 0 ? 45 + save.area * 15 : 0
  if (treasure) {
    save.chests++
    save.cash += treasure
  }
  catchInfo = { s, cm, best, price, treasure }
  save.pending = price
  save.records[s.id] = Math.max(cm, best)
  save.count++
  change('win')
  splash(hook.x, 0, 23, true)
  shake = 0.22
  persist()
  sound(530, 0.34, 1350)
}
function resolve(keep = false) {
  const next = save.area + 1
  const opened = zones[next] && !catchInfo.best && found() === 4
  const extra = found() >= 5 && !fish.some((f) => f.s.slot === 8)
  const newBoss = found() >= 3 && !fish.some((f) => boss(f.s))
  save.pending = 0
  if (keep) {
    save.bait += 2
    baited = true
  } else save.cash += catchInfo.price
  target.x = rng(0.1, 0.9)
  target.d = target.s.depth
  target = null
  catchInfo = null
  persist()
  closePanel()
  change('idle')
  if (newBoss) {
    seed()
    note('The boss appeared! Try bait.', 3)
  } else if (extra) {
    seed()
    note('A bonus fish appeared! Use your regular lure.', 3)
  } else if (opened) note(zones[next].name + ' unlocked! Open the map.', 3)
  else if (keep) note('Two baits packed. Bait is on!')
  sound(880, 0.15, 1250)
}
// Give passing fish room without disturbing the selected fish or a bite.
function separate(dt) {
  for (let i = 1; i < fish.length; i++)
    for (let j = 0; j < i; j++) {
      const a = fish[i],
        b = fish[j]
      if (a === target || b === target) continue
      const dx = (a.x - b.x) * W,
        dy = (a.d - b.d) * waterHeight
      const span = (fishSize(a.s) + fishSize(b.s)) * 0.41
      const distance = Math.hypot(dx, dy * 1.55)
      if (distance >= span) continue
      const steer = dt * (span - distance) * 3.5
      const sign = Math.sign(a.s.depth - b.s.depth) || 1
      for (const [f, k] of [
        [a, 1],
        [b, -1],
      ]) {
        if (f === locked) continue
        f.d = clamp(
          f.d + (k * sign * steer) / waterHeight,
          Math.max(0.07, f.s.depth - 0.077),
          Math.min(0.93, f.s.depth + 0.077),
        )
        f.x = clamp(f.x + (k * Math.sign(dx) * steer * 0.25) / W, 0.075, 0.925)
      }
    }
}
function step(dt) {
  if (paused || !ready) return
  time += dt
  t += dt
  save.clock += dt
  shake = Math.max(0, shake - dt)
  effects = effects.filter((e) => (e.age += dt) < e.life)
  if (Math.floor(save.clock) !== Math.floor(save.clock - dt)) daylight()
  if (time > noteEnd) $('message').hidden = true
  for (const f of fish) {
    if (f === target) continue
    const { s } = f,
      p = time + f.phase
    const speed =
      s.speed *
      (s.style === 'spiral'
        ? Math.cos(p * 1.6) * 1.8
        : s.style === 'dart'
          ? 0.3 + Math.max(0, Math.sin(p * 2)) * 2
          : s.style === 'stalk'
            ? 0.7 + 0.5 * Math.cos(p)
            : s.style === 'run'
              ? 1 + Math.sin(p * 2) * 0.62
              : s.style === 'glide'
                ? 0.9 + 0.15 * Math.cos(p)
                : s.style === 'cruise'
                  ? 0.78
                  : s.style === 'hover'
                    ? 0.45 + 0.4 * Math.cos(p)
                    : s.style === 'boss'
                      ? 1 + 0.65 * Math.sin(p * 2)
                      : 1)
    f.x += f.dir * speed * dt
    if (f.x >= 0.92 || f.x <= 0.08) f.dir = f.x >= 0.92 ? -1 : 1
    f.d +=
      (s.depth +
        Math.sin(
          p * (s.style === 'spiral' ? 3.2 : s.style === 'weave' ? 2 : s.style === 'flutter' ? 3 : 0.88),
        ) *
          0.035 -
        f.d) *
      Math.min(1, dt * 2.2)
  }
  separate(dt)
  if (state === 'cast' && steering && aim) hook.x = aim.x
  if (state === 'cast' && locked) hook.x = locked.x
  if (state === 'cast' && t > 0.85) {
    const landing = aim,
      id = pointer
    change('sink')
    aim = landing
    pointer = id
    splash(hook.x, 0)
    sound(450, 0.16, 140)
  }
  if (state === 'sink') {
    let dx = (keys.has('ArrowRight') ? 1 : 0) - (keys.has('ArrowLeft') ? 1 : 0)
    let dy = held || keys.has('ArrowUp') ? -0.43 : keys.has('ArrowDown') ? 0.44 : 0.145
    if (dx || keys.has('ArrowUp') || keys.has('ArrowDown') || held) {
      locked = null
      aim = null
    }
    if (locked) aim = { x: locked.x, d: locked.d }
    if (
      aim &&
      !locked &&
      Math.abs(hook.d - aim.d) < 0.035 &&
      Math.abs(hook.x - aim.x) < 0.035 &&
      !pointer
    )
      aim = null
    if (aim) {
      dx = clamp((aim.x - hook.x) * 9, -1, 1)
      dy = clamp((aim.d - hook.d) * 4, -0.64, 0.64)
    }
    hook.x = clamp(hook.x + dx * 0.38 * dt, 0.04, 0.96)
    hook.d = clamp(hook.d + dy * dt, 0, limit())
    if (held && hook.d <= 0) {
      change('idle')
      return
    }
    let nearest = null,
      dist = Infinity
    for (const f of fish) {
      if (!canBite(f.s) || (locked && locked !== f)) continue
      const d = Math.hypot((f.x - hook.x) * 1.5, (f.d - hook.d) * 0.85)
      if (d < dist && d < 0.21 + level(4) * 0.04 && Math.abs(f.d - hook.d) < 0.115) {
        dist = d
        nearest = f
      }
    }
    if (nearest && hook.d > 0.05) {
      const f = nearest,
        pull = Math.min(1, ((0.5 + level(0) * 0.07) * dt) / Math.max(0.001, dist))
      f.dir = f.x < hook.x ? 1 : -1
      f.x += (hook.x - f.x) * pull
      f.d += (hook.d - f.d) * pull
      if (dist < 0.055) {
        target = f
        locked = null
        if (baited) {
          save.bait--
          baited = false
          persist()
        }
        change('bite')
        sound(730, 0.2, 1140)
      }
    }
  } else if (state === 'bite') {
    if (t > (save.relaxed ? 5 : 3) + level(0) * 0.4) lose()
  } else if (state === 'reel') {
    const power = target.s.slot === 8 ? 4 : target.s.slot
    const before = tension
    const surge = boss(target.s) && Math.cos(t * 3.6) > 0.4
    tension = clamp(
      tension +
        dt *
          (held
            ? (26 + power * 4 + save.area * 2 + Math.sin(t * 5) * 9 + (surge ? 12 : 0)) /
              (1 + level(3) * 0.25)
            : -54),
      0,
      100,
    )
    if (before > 74 !== tension > 74) hud()
    if (!save.relaxed && tension >= 100) {
      lose()
      note('Line snapped! Give it a rest sooner.')
      return
    }
    hook.d = clamp(
      hook.d + dt * (held ? -(0.25 + 0.06 * level(2)) / (1 + power * 0.16) : 0.025),
      0,
      limit(),
    )
    if (held) {
      hook.x += (boatX / W + 0.05 - hook.x) * dt * 1.4
      if (Math.floor(t * 7) !== Math.floor((t - dt) * 7)) sound(115, 0.043, 64, 'triangle')
    }
    hook.x = clamp(hook.x + Math.sin(t * 7) * dt * 0.057, 0.06, 0.94)
    if (hook.d <= 0) land()
  } else if (state === 'win' && t > 0.63) openPanel('catch')
  else if (state === 'lost' && t > 1.65) change('idle')
  if (target) {
    target.x = hook.x
    target.d = hook.d
  }
  if (!$('meter').hidden) meter()
}
function choice(cmd, label, primary = false) {
  return (
    '<button class="choice ' +
    (primary ? 'primary' : '') +
    '" data-cmd="' +
    cmd +
    '">' +
    label +
    '</button>'
  )
}
function price(i) {
  return Math.round(gear[i][2] * (1 + level(i) * 1.4))
}
function shop() {
  return (
    '<p>' +
    icon(0) +
    ' ' +
    save.cash.toLocaleString() +
    ' G available</p>' +
    gear
      .map(
        ([name, id, base, desc], i) =>
          '<div class="row">' +
          icon(id) +
          '<span><h3>' +
          name +
          ' · ' +
          level(i) +
          '/3</h3><small>' +
          desc +
          '</small></span><button aria-label="' +
          (level(i) >= 3 ? name + ' fully upgraded' : 'Upgrade ' + name + ' for ' + price(i) + ' gold') +
          '" data-cmd="buy-' +
          i +
          '" ' +
          (level(i) >= 3 || save.cash < price(i) ? 'disabled' : '') +
          '>' +
          (level(i) >= 3 ? 'Max' : price(i) + ' G') +
          '</button></div>',
      )
      .join('')
  )
}
function book() {
  return (
    '<div class="pages"><button data-cmd="prev" aria-label="Previous area">‹</button>' +
    zones[pageArea].name +
    '<button data-cmd="next" aria-label="Next area">›</button></div><p>' +
    Object.keys(save.records).length +
    ' / ' +
    species.length +
    ' species found</p><small>Keep a small fish for bait. Find three species to meet the boss.</small>' +
    species
      .filter((s) => s.area === pageArea)
      .map(
        (s) =>
          '<div class="row">' +
          fishPic(s) +
          '<span><h3>' +
          s.name +
          '</h3><small>' +
          Math.round(s.depth * zones[s.area].depth) +
          ' m · ' +
          (s.slot === 8 ? 'Bonus at five finds' : s.style) +
          (needsBait(s) ? ' · Bait' : '') +
          '</small></span>' +
          (save.records[s.id] ? save.records[s.id] + ' cm' : '—') +
          '</div>',
      )
      .join('')
  )
}
function guide() {
  const tips = [
    [
      4,
      'Pick a fish',
      'Tap a fish to cast at it. On a keyboard, choose with the arrows and cast with Space. Drag or use arrows underwater to steer.',
    ],
    [
      10,
      'Wait for the bite',
      'When you see !, hold the water, the gold button or Space to reel. In Normal, release before tension hits 100%.',
    ],
    [
      6,
      'Keep a snack',
      'Sell for gold or keep a small fish for two baits. Use B or the bait basket to switch between regular fish and rare catches.',
    ],
    [
      3,
      'Explore',
      'Discover three species to wake a boss, four to sail onward and five for a bonus fish. Upgrade Line for deeper water.',
    ],
    [
      7,
      'Find treasure',
      'Every fifth catch brings a chest. Rain and snow add 15% to sales. Claim quest gold and wear hats in Mina’s log.',
    ],
  ]
  return (
    tips
      .map(
        ([id, name, body]) =>
          '<div class="row">' +
          icon(id) +
          '<span><h3>' +
          name +
          '</h3><small>' +
          body +
          '</small></span></div>',
      )
      .join('') + choice('resume', 'Go fishing', true)
  )
}
function modeLabel() {
  return save.relaxed ? 'Your line never snaps.' : 'Normal mode · Release before 100% tension.'
}
function settings() {
  const box = (k, name) =>
    '<label class="row">' +
    name +
    '<input type="checkbox" name="' +
    k +
    '" data-opt="' +
    k +
    '" ' +
    (save[k] ? 'checked' : '') +
    '></label>'
  return (
    box('relaxed', 'Relaxed mode') +
    '<small id="mode">' +
    modeLabel() +
    '</small>' +
    box('reduced', 'Reduce motion') +
    box('music', 'Music') +
    box('mute', 'Mute all') +
    '<label class="row">Volume<input name="volume" aria-label="Volume" type="range" min="0" max="1" step=".05" data-opt="volume" value="' +
    save.volume +
    '"></label>' +
    choice('resume', 'Resume', true) +
    choice('help', 'How to fish') +
    choice('reset', 'Reset progress')
  )
}
function openPanel(name) {
  if (!ready || active === 'catch' || (state === 'win' && name !== 'catch')) return
  if (name === 'book' && active !== 'book') pageArea = save.area
  const scroll = active === name ? panel.scrollTop : 0
  const previous = active === name ? document.activeElement.dataset.cmd : null
  if (name === 'goals' && active !== 'goals' && !$('pending').hidden) section = 0
  paused = true
  syncAudio()
  active = name
  held = false
  keys.clear()
  pointer = null
  steering = false
  let title = {
    goals: 'Mina’s log',
    shop: 'Tackle shop',
    settings: 'Paused',
    help: 'How to fish',
    book: 'Fish journal',
    reset: 'Start over?',
    map: 'Fishing spots',
  }[name]
  let html = ''
  if (name === 'catch') {
    const { s, cm, best, price, treasure } = catchInfo
    html =
      '<div class="catch"><div class="tag">' +
      (!best && Object.keys(save.records).length === species.length
        ? 'Journal complete!'
        : !best && boss(s)
          ? 'Boss landed!'
          : !best
            ? 'New species!'
            : cm > best
              ? 'New size record!'
              : 'Nice catch!') +
      '</div>' +
      fishPic(s) +
      '<h2 id="heading">' +
      s.name +
      '</h2><p>' +
      cm +
      ' cm · Best ' +
      save.records[s.id] +
      ' cm</p>' +
      (!best && boss(s)
        ? '<div class="prize">' + hatPic(s.area + 1) + hats[s.area + 1] + ' unlocked</div>'
        : '') +
      (treasure ? '<div class="prize">' + icon(14) + ' Sunken chest · +' + treasure + ' G</div>' : '') +
      choice('sell', 'Sell for ' + price + ' G', true) +
      (small(s) ? choice('keep', 'Keep as bait ×2') : '') +
      '</div>'
  } else {
    html =
      '<div class="titlebar"><button class="close" aria-label="Close" data-cmd="resume">×</button><h2 id="heading">' +
      title +
      '</h2></div>'
    if (name === 'goals') html += board()
    if (name === 'shop') html += shop()
    if (name === 'book') html += book()
    if (name === 'settings')
      html +=
        '<p class="tag">Mina Goes Fishing</p>' +
        '<small>Unofficial fan-made game inspired by Cat Goes Fishing</small>' +
        settings()
    if (name === 'help') html += guide()
    if (name === 'map') html += mapMenu()
    if (name === 'reset')
      html +=
        '<p>Erase all of Mina’s catches, coins and gear from this browser?</p>' +
        choice('settings', 'Keep playing', true) +
        choice('erase', 'Erase save')
  }
  $('contents').innerHTML = html
  icons()
  if (!panel.open) {
    panel.showModal()
    if (!still())
      panel.animate(
        [
          { opacity: 0, transform: 'translateY(9px) scale(.98)' },
          { opacity: 1, transform: 'none' },
        ],
        { duration: 230, easing: 'ease-out' },
      )
  }
  panel.scrollTop = scroll
  const buttons = [...panel.querySelectorAll('button:enabled')]
  const focused = buttons.find((b) => b.dataset.cmd === previous) || buttons[0]
  focused?.focus({ preventScroll: true })
}
function closePanel() {
  panel.close()
  document.activeElement.blur()
  paused = false
  syncAudio()
  active = ''
  hud()
}
panel.oncancel = (e) => {
  e.preventDefault()
  if (active !== 'catch') closePanel()
}
panel.onclick = (e) => {
  const cmd = e.target.closest('[data-cmd]')?.dataset.cmd
  if (!cmd) return
  wake()
  if (/^(tab|claim|hat)-/.test(cmd)) reward(cmd)
  else if (cmd.startsWith('go-')) go(Number(cmd.slice(3)))
  else if (cmd === 'next' || cmd === 'prev') {
    pageArea = (pageArea + (cmd === 'next' ? 1 : -1) + zones.length) % zones.length
    openPanel('book')
  } else if (cmd === 'resume') closePanel()
  else if (cmd === 'sell') resolve()
  else if (cmd === 'keep') resolve(true)
  else if (cmd === 'erase') {
    save = defaults()
    section = 0
    noteEnd = 0
    effects = []
    target = catchInfo = locked = null
    baited = false
    seed()
    persist()
    closePanel()
    change('idle')
  } else if (cmd.startsWith('buy-')) {
    const i = Number(cmd.slice(4))
    if (save.cash >= price(i) && level(i) < 3) {
      save.cash -= price(i)
      save.gear[i]++
      persist()
      sound(740)
      openPanel('shop')
    }
  } else openPanel(cmd)
}
panel.oninput = (e) => {
  const k = e.target.dataset.opt
  if (k) {
    save[k] = k === 'volume' ? Number(e.target.value) : e.target.checked
    if (k === 'relaxed') $('mode').textContent = modeLabel()
    persist()
    syncAudio()
    hud()
  }
}
document.querySelectorAll('[data-panel]').forEach((b) => (b.onclick = () => openPanel(b.dataset.panel)))
$('place').onclick = () => openPanel('map')
function down(e) {
  if (paused || !ready || e.button !== 0) return
  e.preventDefault()
  e.currentTarget.setPointerCapture(e.pointerId)
  startX = e.clientX
  startY = e.clientY
  const water = e.currentTarget === world
  const d = clamp((e.clientY - surface) / waterHeight, 0, 1)
  if (water && state === 'sink') {
    locked = null
    aim = { x: e.clientX / W, d }
  } else action(water ? e.clientX / W : null, water ? d : 0)
  pointer = e.pointerId
}
world.onpointerdown = $('action').onpointerdown = down
$('action').onclick = (e) => {
  if (!e.detail && !held) action()
}
world.onpointermove = (e) => {
  if (e.pointerId === pointer && ['sink', 'cast'].includes(state)) {
    if (!steering && Math.hypot(e.clientX - startX, e.clientY - startY) < 7) return
    steering = true
    locked = null
    aim = { x: e.clientX / W, d: clamp((e.clientY - surface) / waterHeight, 0, limit()) }
  }
}
function release() {
  held = false
  pointer = null
  if (steering) aim = null
  steering = false
}
window.addEventListener('pointerup', release)
window.addEventListener('pointercancel', release)
window.onkeydown = (e) => {
  if (paused && e.code === 'KeyP' && active === 'settings' && !e.repeat) {
    closePanel()
    return
  }
  if (paused || !ready || e.ctrlKey || e.altKey || e.metaKey) return
  if (e.code === 'Escape' || (e.code === 'KeyP' && !e.repeat)) {
    e.preventDefault()
    openPanel('settings')
    return
  }
  if (e.code === 'KeyB' && !e.repeat) {
    $('bait').click()
    return
  }
  if (e.key.startsWith('Arrow') && state === 'idle') {
    e.preventDefault()
    if (!e.repeat) cycle(['ArrowUp', 'ArrowLeft'].includes(e.key) ? -1 : 1)
    return
  }
  if (e.code === 'Space' || e.key.startsWith('Arrow')) {
    if (
      e.target.closest('button') &&
      e.target !== $('action') &&
      e.code === 'Space' &&
      e.target.matches(':focus-visible') &&
      !selection &&
      state === 'idle'
    )
      return
    e.preventDefault()
    keys.add(e.key)
    if (e.code === 'Space' && !e.repeat) action()
  }
  if (e.code === 'KeyF' && !e.repeat)
    (document.fullscreenElement
      ? document.exitFullscreen()
      : document.documentElement.requestFullscreen?.()
    )?.catch(() => {})
}
window.onkeyup = (e) => {
  keys.delete(e.key)
  if (e.code === 'Space' || e.code === 'Enter') held = false
}
document.onvisibilitychange = () => {
  if (document.hidden) {
    persist()
    release()
    if (!paused && state !== 'win') openPanel('settings')
  }
}
window.addEventListener('blur', () => {
  keys.clear()
  release()
})
window.onpagehide = persist
window.render_game_to_text = () =>
  JSON.stringify({
    state,
    panel: active,
    ready,
    zone: zone().name,
    coins: save.cash,
    bait: save.bait,
    baited,
    mode: save.relaxed ? 'relaxed' : 'normal',
    gear: save.gear,
    records: save.records,
    coordinates: 'x left to right and d surface to bottom, both 0 to 1',
    hook,
    tension,
    fish: fish.map((f) => [f.s.name, +f.x.toFixed(3), +f.d.toFixed(3)]),
    hooked: target?.s.name,
  })
window.advanceTime = (ms) => {
  while (ms > 0) {
    step(Math.min(ms / 1000, 1 / 60))
    ms -= 1000 / 60
  }
  draw()
}
