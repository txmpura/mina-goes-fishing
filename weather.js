const theme = new Audio()
theme.preload = 'none'
theme.src = 'willow.wav'
theme.loop = true
function syncAudio() {
  theme.volume = save.volume * 0.4
  if (!save.music || save.mute || paused || document.hidden) theme.pause()
  else theme.play().catch(() => {})
}
function conditions() {
  const seconds = save.clock + (save.area >= 3 ? 120 : 0)
  const night = seconds % 240 >= 120,
    wet = Math.floor(save.clock / 60) % 3 === 1
  return {
    night,
    wet,
    weather: wet
      ? save.area === 3
        ? 'Snow'
        : 'Rain'
      : night
        ? 'Clear'
        : save.area >= 3
          ? 'Twilight'
          : save.area === 1
            ? 'Breezy'
            : 'Sunny',
  }
}
function daylight() {
  const { night, weather } = conditions()
  $('day').textContent =
    (night ? 'Night ' : 'Day ') + (1 + Math.floor(save.clock / 240)) + ' · ' + weather
  $('place').querySelector('i').className = night ? 'icon moon' : 'icon'
}
function atmosphere(clock) {
  const { wet } = conditions(),
    phase = (save.clock + (save.area >= 3 ? 120 : 0)) % 240
  const darkness = clamp(Math.min((phase - 105) / 18, (240 - phase) / 18), 0, 1)
  if (darkness > 0) {
    ctx.fillStyle = 'rgba(21,18,74,' + darkness * (save.area >= 3 ? 0.14 : 0.61) + ')'
    ctx.fillRect(0, 0, W, H)
    ctx.fillStyle = 'rgba(255,248,185,' + darkness + ')'
    for (const [x, y, s, r] of dots) ctx.fillRect(x * W, y * surface * 0.62, r, r)
    if (save.area < 3) {
      const x = W * 0.61,
        y = surface * 0.34,
        r = Math.min(H * 0.035, W * 0.04)
      ctx.beginPath()
      ctx.arc(x, y, r, 0, Math.PI * 2)
      ctx.fill()
    }
  } else if (save.area >= 3) {
    ctx.fillStyle = 'rgba(120,190,224,.12)'
    ctx.fillRect(0, 0, W, H)
  }
  if (wet) {
    ctx.fillStyle = 'rgba(27,38,73,.18)'
    ctx.fillRect(0, 0, W, H)
    ctx.fillStyle = 'rgba(234,255,255,.65)'
    const snow = save.area === 3
    for (const [u, v, s, r] of dots) {
      let y = (v + clock * (snow ? 0.17 : 1.16)) % 1
      const x = (u + 1 - y * 0.09) % 1
      ctx.fillRect(Math.round(x * W), Math.round(y * surface), snow ? 4 : 2, snow ? 4 : 11)
    }
  }
}
