const hats = ['Bare ears', 'Sunday straw', 'Mushroom cap', 'Quack cap', 'Wizard hat', 'Royal crown']
const milestones = () => [
  ['First splash', 'Catch a fish', save.count >= 1],
  [
    'Bait and switch',
    'Use a small catch to land a rare fish',
    species.some((s) => needsBait(s) && save.records[s.id]),
  ],
  ['Big whiskers', 'Land a fish over one metre', Object.values(save.records).some((cm) => cm > 100)],
  ['Treasure hunter', 'Open five chests', save.chests >= 5],
  ['Shipshape', 'Upgrade all seven gear categories', save.gear.every((x) => x > 0)],
  ['Crown collector', 'Land all five bosses', zones.every((_, i) => save.records[i * 8 + 7])],
  ['Cover to cover', 'Complete the journal', Object.keys(save.records).length === species.length],
]
function quests() {
  return zones.flatMap((z, i) => [
    {
      title: z.name,
      goal: 'Discover four species',
      progress: Math.min(4, found(i)) + '/4',
      reward: 40 + 25 * i,
      done: found(i) >= 4,
    },
    {
      title: 'Crown hunt',
      goal: 'Land ' + species[i * 8 + 7].name,
      progress: '',
      reward: 90 + 40 * i,
      done: !!save.records[i * 8 + 7],
    },
  ])
}
const hatOpen = (i) => i === 0 || !!save.records[i * 8 - 1]
function hatPic(i) {
  return i
    ? '<i class="fish bonus" aria-hidden="true" style="background-position:' +
        (i - 1) * 25 +
        '% 100%"></i>'
    : '<i class="ears" aria-hidden="true"></i>'
}
function board() {
  const jobs = quests(),
    wins = milestones()
  const tabs = ['Quests', 'Awards', 'Hats']
    .map(
      (n, i) =>
        '<button data-cmd="tab-' + i + '" aria-pressed="' + (section === i) + '">' + n + '</button>',
    )
    .join('')
  const table =
    section === 0
      ? jobs
          .map(
            (q, i) =>
              '<div class="row">' +
              icon(i % 2 ? 15 : 7) +
              '<span><h3>' +
              q.title +
              '</h3><small>' +
              q.goal +
              ' ' +
              q.progress +
              '</small></span>' +
              (save.claimed[i]
                ? '<b class="tag">Paid</b>'
                : '<button data-cmd="claim-' +
                  i +
                  '" ' +
                  (q.done ? '' : 'disabled') +
                  '>' +
                  (q.done ? 'Claim ' : '') +
                  q.reward +
                  ' G</button>') +
              '</div>',
          )
          .join('')
      : section === 1
        ? '<p>' +
          wins.filter((w) => w[2]).length +
          ' / ' +
          wins.length +
          ' awards · ' +
          save.chests +
          ' chests found</p>' +
          wins
            .map(
              ([title, desc, earned]) =>
                '<div class="row">' +
                icon(15) +
                '<span><h3>' +
                title +
                '</h3><small>' +
                desc +
                '</small></span>' +
                (earned ? '<b class="tag">Earned</b>' : '') +
                '</div>',
            )
            .join('')
        : hats
            .map(
              (h, i) =>
                '<div class="row">' +
                hatPic(i) +
                '<span><h3>' +
                h +
                '</h3><small>' +
                (i ? 'Catch ' + species[i * 8 - 1].name : 'Mina’s original look') +
                '</small></span><button data-cmd="hat-' +
                i +
                '" ' +
                (save.hat === i || !hatOpen(i) ? 'disabled' : '') +
                '>' +
                (save.hat === i ? 'Worn' : hatOpen(i) ? 'Wear' : 'Locked') +
                '</button></div>',
            )
            .join('')
  return '<div class="tabs">' + tabs + '</div>' + table
}
function refreshQuests() {
  const count = quests().filter((q, i) => q.done && !save.claimed[i]).length
  $('pending').hidden = !count
  $('pending').textContent = count
}
function reward(cmd) {
  const [type, n] = cmd.split('-'),
    i = Number(n),
    q = quests()[i]
  if (type === 'claim' && q?.done && !save.claimed[i]) {
    save.claimed[i] = true
    save.cash += q.reward
    sound(880, 0.16, 1320)
  } else if (type === 'hat' && hatOpen(i)) {
    save.hat = i
    draw()
  } else if (type === 'tab') section = i
  persist()
  hud()
  openPanel('goals')
}
function wear(pose, sprite, x, y, s) {
  if (!save.hat || pose === 'sleeping') return
  const index = motion[pose].indexOf(sprite),
    lift = pose === 'excited' ? [0, 0, 14, 36, 51, 56, 48, 26, 6, 0, 13, 28, 32, 19, 5, 0][index] : 0
  const dip = pose === 'sad' ? [0, 4, 9, 15, 19, 22, 24, 24, 24, 24, 24, 23, 21, 16, 9, 3][index] : 0
  const cx = pose === 'idle' ? 222 : pose === 'sad' ? 205 : 192
  const cy = pose === 'sad' ? 108 + dip / 2 : pose === 'idle' ? 82 : 84 - lift / 2
  const w = bonus.width / 5,
    h = bonus.height / 2,
    size = (save.hat === 4 ? 102 : 94) * s
  ctx.drawImage(
    bonus,
    (save.hat - 1) * w,
    h,
    w,
    h,
    Math.round(x + s * cx - size / 2),
    Math.round(y + s * cy - size * 0.8),
    size,
    size,
  )
}
