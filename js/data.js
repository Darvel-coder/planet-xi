/* PLANET XI - teams, stadiums and pitch sizes. Pure data, shared by the engine, the 3D view and the menus. */
(function (G) {
  'use strict';

  /* st: speed, power, technique, defence (1 to 5). kit: shirt, trim, shorts, socks; alt: away, third: only where two were not enough. gk: keeper shirt.
     power: the team's special shot, thrown when the power meter is full. */
  const TEAMS = [
    {
      id: 'earth', name: 'Earth', club: 'Blue Marbles', abbr: 'EAR', st: [3, 3, 4, 3],
      kit: { a: '#ffffff', b: '#2477e8', c: '#2477e8', s: '#ffffff', pat: 'sash' }, alt: { a: '#1d2f6f', b: '#7ed957', c: '#1d2f6f', s: '#7ed957', pat: 'sash' }, gk: '#ffb62e',
      skin: '#4aa3ff', power: { name: 'Double bend', speed: 31, curve: 1.15, fx: 'bend', col: '#58d0ff' },
      names: ['Atlas', 'Sierra', 'Delta', 'Reef', 'Everest', 'Monsoon', 'Nile', 'Tundra', 'Tide', 'Savanna', 'Coral']
    },
    {
      id: 'mars', name: 'Mars', club: 'Red Rovers', abbr: 'MAR', st: [4, 3, 2, 4],
      kit: { a: '#e8432d', b: '#ffd9b8', c: '#5c1620', s: '#e8432d', pat: 'stripes' }, alt: { a: '#ffe6cf', b: '#e8432d', c: '#e8432d', s: '#ffe6cf', pat: 'stripes' }, third: { a: '#3f1026', b: '#ff8f5e', c: '#ffd9b8', s: '#3f1026', pat: 'stripes' }, gk: '#39c9a5',
      skin: '#e27a4e', power: { name: 'Dust devil', speed: 34, curve: .15, fx: 'fire', col: '#ff7a2f' },
      names: ['Olympus', 'Rusty', 'Phobos', 'Deimos', 'Crater', 'Dune', 'Ferro', 'Canyon', 'Dusty', 'Ares', 'Rocco']
    },
    {
      id: 'saturn', name: 'Saturn', club: 'Ring Rangers', abbr: 'SAT', st: [3, 3, 5, 3],
      kit: { a: '#ffc93c', b: '#6b3f1d', c: '#6b3f1d', s: '#ffc93c', pat: 'hoops' }, alt: { a: '#6b3f1d', b: '#ffc93c', c: '#ffc93c', s: '#6b3f1d', pat: 'hoops' }, gk: '#e45cae',
      skin: '#eec27a', power: { name: 'Ring swing', speed: 32, curve: 1.15, fx: 'swing', col: '#ffd45c' },
      seeds: ['Titan'], // Enceladus was called Titan until Titan got a team of its own; the old name still rolls his ratings
      names: ['Enceladus', 'Mimas', 'Rhea', 'Dione', 'Janus', 'Halo', 'Cassia', 'Pan', 'Hoop', 'Ringo', 'Tethys']
    },
    {
      id: 'jupiter', name: 'Jupiter', club: 'Big Storm', abbr: 'JUP', st: [2, 5, 2, 4],
      kit: { a: '#8f2340', b: '#ffe7c4', c: '#ffe7c4', s: '#8f2340', pat: 'halves' }, alt: { a: '#ffe7c4', b: '#8f2340', c: '#8f2340', s: '#ffe7c4', pat: 'halves' }, gk: '#4bb8ff',
      skin: '#e0a06a', power: { name: 'Heavy storm', speed: 31, curve: .2, fx: 'bowl', col: '#ff5b5b' },
      names: ['Thunder', 'Io', 'Metis', 'Juno', 'Zeus', 'Europa', 'Callisto', 'Storm', 'Ganymede', 'Tempest', 'Bolt']
    },
    {
      id: 'neptune', name: 'Neptune', club: 'Deep Freeze', abbr: 'NEP', st: [3, 3, 3, 5],
      kit: { a: '#2b2fa8', b: '#7be8ff', c: '#2b2fa8', s: '#7be8ff', pat: 'chevron' }, alt: { a: '#7be8ff', b: '#2b2fa8', c: '#ffffff', s: '#2b2fa8', pat: 'chevron' }, gk: '#ff8a3c',
      skin: '#3f66e0', power: { name: 'Ice wind', speed: 28, curve: .5, fx: 'ice', col: '#a6f4ff' },
      names: ['Triton', 'Frost', 'Nereid', 'Proteus', 'Gale', 'Marina', 'Squall', 'Trident', 'Icicle', 'Wave', 'Galatea']
    },
    {
      id: 'moon', name: 'Moon', club: 'Moonwalkers', abbr: 'MOO', st: [3, 2, 5, 3],
      kit: { a: '#25283a', b: '#ffffff', c: '#ffffff', s: '#25283a', pat: 'band' }, alt: { a: '#ffffff', b: '#25283a', c: '#25283a', s: '#ffffff', pat: 'band' }, gk: '#ff5f7a',
      skin: '#c9cbd6', power: { name: 'Zero gravity', speed: 24, curve: .3, fx: 'float', col: '#e8ecff' },
      names: ['Eclipse', 'Tycho', 'Luna', 'Selene', 'Crescent', 'Halfmoon', 'Tranquil', 'Pebble', 'Lander', 'Gibbous', 'Tide']
    },
    {
      id: 'sun', name: 'Sun', club: 'Solar Flares', abbr: 'SUN', st: [4, 5, 2, 2],
      kit: { a: '#ff7a1a', b: '#ffe14d', c: '#ffffff', s: '#ff7a1a', pat: 'burst' }, alt: { a: '#ffffff', b: '#ff7a1a', c: '#ff7a1a', s: '#ffffff', pat: 'burst' }, third: { a: '#3a1766', b: '#ffc21f', c: '#3a1766', s: '#3a1766', pat: 'burst' }, gk: '#5b4be0',
      skin: '#ffc21f', power: { name: 'Solar flash', speed: 30, curve: .25, fx: 'flash', col: '#fff07a' },
      names: ['Zenith', 'Ember', 'Noon', 'Dawn', 'Blaze', 'Photon', 'Ray', 'Helios', 'Flare', 'Aurora', 'Solstice']
    },
    {
      id: 'pluto', name: 'Pluto', club: 'Still A Planet', abbr: 'PLU', st: [5, 2, 4, 2],
      kit: { a: '#ff9ec4', b: '#ffffff', c: '#5b2a6e', s: '#ff9ec4', pat: 'heart' }, alt: { a: '#5b2a6e', b: '#ff9ec4', c: '#ff9ec4', s: '#5b2a6e', pat: 'heart' }, gk: '#8fd14f',
      skin: '#d9b48f', power: { name: 'Tiny ball', speed: 29, curve: .45, fx: 'tiny', col: '#ffb3d1' },
      names: ['Charon', 'Nix', 'Hydra', 'Styx', 'Kerby', 'Tiny', 'Lonely', 'Comeback', 'Snowy', 'Heart', 'Ninth']
    },
    {
      id: 'mercury', name: 'Mercury', club: 'Mercury Dashers', abbr: 'MER', st: [5, 2, 4, 2], style: 'counter', // counter: a burst of speed after winning the ball in their own half
      kit: { a: '#c3cede', b: '#1264ff', c: '#1264ff', s: '#c3cede', pat: 'bolt' }, alt: { a: '#1264ff', b: '#dfe8f5', c: '#dfe8f5', s: '#1264ff', pat: 'bolt' }, gk: '#ffd23d',
      skin: '#aeb9cb', power: { name: 'Mercury Skip', speed: 27, curve: 0, fx: 'skip', col: '#8fc6ff' },
      names: ['Crator', 'Flick', 'Quell', 'Varko', 'Zippy', 'Kairo', 'Quicks', 'Velio', 'Dartel', 'Mercuryx', 'Zippo']
    },
    {
      id: 'venus', name: 'Venus', club: 'Venus Vortex', abbr: 'VEN', st: [3, 3, 5, 3], tune: { FB: [-6, 0, 2, 0, 0, 0], CB: [-6, 0, 3, 0, 0, 0], CM: [0, 0, 2, 0, 0, -2], CAM: [0, -2, 2, 0, 0, -2], W: [-1, -1, 1, -2, 0, -2], ST: [1, 4, 1, 2, 0, -2] }, // tune: slower defenders, better passing
      kit: { a: '#fff0cf', b: '#7a2fd0', c: '#7a2fd0', s: '#fff0cf', pat: 'swirl' }, alt: { a: '#6a24bd', b: '#ffe2a0', c: '#fff0cf', s: '#6a24bd', pat: 'swirl' }, gk: '#2fc48d',
      skin: '#f0d9a6', power: { name: 'Vortex Bend', speed: 28, curve: 0, fx: 'vortex', col: '#8b3df0', col2: '#ffc72e' },
      names: ['Velora', 'Halia', 'Vensar', 'Crysta', 'Mistel', 'Florix', 'Vela', 'Zephira', 'Mistral', 'Vortexa', 'Sora']
    },
    {
      id: 'uranus', name: 'Uranus', club: 'Tilt Titans', abbr: 'URA', st: [4, 3, 4, 4], style: 'tilt', // tilt: ready for the next skill move sooner, and its bots try more of them
      tune: { GK: [-5, -5, 0, -5, 0, -5], FB: [-5, 0, -3, -3, -6, -3], CB: [-4, 0, -3, 0, -7, -5], CM: [-3, -4, 2, 0, -3, -3], CDM: [-2, -2, 2, 0, -4, -4], CAM: [-3, -5, 1, 2, -4, -4], W: [-5, -4, -2, -2, 0, -3], ST: [-4, 2, -3, -2, 0, -4] },
      kit: { a: '#8fe6ee', b: '#14235c', c: '#14235c', s: '#8fe6ee', pat: 'ring' }, alt: { a: '#14235c', b: '#8fe6ee', c: '#8fe6ee', s: '#14235c', pat: 'ring' }, gk: '#ff8a5c',
      skin: '#a9e8ea', power: { name: 'Tilt Strike', speed: 28, curve: 0, fx: 'tilt', col: '#3fe3ee' },
      names: ['Axion', 'Aeris', 'Cryon', 'Boran', 'Tiltar', 'Ulven', 'Zyron', 'Obliq', 'Ilyra', 'Frostax', 'Slanta']
    },
    {
      id: 'titan', name: 'Titan', club: 'Titan Thunder', abbr: 'TTN', st: [2, 5, 3, 4], style: 'hold', // hold: hard to push off the ball
      tune: { GK: [0, 0, 0, 0, 0, 0], FB: [0, 0, 0, 0, 0, 0], CB: [0, 0, 0, 0, 0, 0], CM: [0, 0, 0, 0, 0, 5], CDM: [0, 0, 0, 0, 0, 5], CAM: [0, 0, 0, 0, 0, 5], W: [0, 0, 0, 0, 0, 3], ST: [-9, 0, 0, 0, 0, 7] },
      kit: { a: '#211d27', b: '#ffa314', c: '#ffa314', s: '#211d27', pat: 'thunder' }, alt: { a: '#ffa314', b: '#211d27', c: '#211d27', s: '#ffa314', pat: 'thunder' }, gk: '#4fd0c0',
      skin: '#e8953a', power: { name: 'Heavy Launch', speed: 12, top: 36, curve: 0, fx: 'launch', col: '#ff9a1a' },
      names: ['Bulkor', 'Torven', 'Cragor', 'Heddox', 'Targon', 'Bronnix', 'Tylar', 'Othar', 'Kegra', 'Titanor', 'Rumblet']
    },
    {
      id: 'io', name: 'Io', club: 'Io Eruptors', abbr: 'IOE', st: [5, 4, 3, 2], style: 'erupt', // erupt: explosive first steps and eager to shoot, but sprinting burns more energy
      tune: { GK: [4, 4, 2, 4, 0, 4], CDM: [0, 0, 4, 2, 5, 3], FB: [1, 0, 2, 2, 3, 2], CM: [0, 0, 4, 3, 2, 1], CAM: [-9, -3, -1, -3, 0, -4], W: [0, 4, 4, 4, 0, 2], ST: [-11, -4, 0, -5, 0, -5] },
      kit: { a: '#f4511e', b: '#ffd83d', c: '#8c1414', s: '#ffd83d', pat: 'lava' }, alt: { a: '#fff3c4', b: '#d7301f', c: '#d7301f', s: '#fff3c4', pat: 'lava' }, third: { a: '#2b1a1c', b: '#ff5a1f', c: '#ff5a1f', s: '#2b1a1c', pat: 'lava' }, gk: '#35c6e8',
      skin: '#f7c531', power: { name: 'Eruption Strike', speed: 24, curve: 0, fx: 'erupt', col: '#ff4d14', col2: '#ffd83d' },
      names: ['Ashkor', 'Pyrel', 'Sulfan', 'Magmor', 'Cindro', 'Fumar', 'Ignix', 'Emberix', 'Cindrix', 'Volkar', 'Flareo']
    },
    {
      id: 'void', name: 'Black Hole', club: 'Void XI', abbr: 'VOI', st: [3, 3, 5, 3], style: 'warp', // warp: opponents read their passes a moment later
      tune: { FB: [-2, 0, 0, 0, -2, -1], CB: [-1, 0, 1, 0, -1, -1], CAM: [-2, -1, 0, -1, 0, -2], W: [-2, -1, 0, -1, 0, -1] },
      kit: { a: '#17111f', b: '#8f45ff', c: '#3c1780', s: '#17111f', pat: 'horizon' }, alt: { a: '#c3a0ff', b: '#24104d', c: '#24104d', s: '#c3a0ff', pat: 'horizon' }, gk: '#3ee08f',
      skin: '#7a4bd0', power: { name: 'Event Horizon', speed: 22, curve: 0, fx: 'hole', col: '#6b2bff', col2: '#e6d4ff' },
      names: ['Nullix', 'Umbra', 'Abysso', 'Singulo', 'Voidra', 'Quasar', 'Gravon', 'Nebulo', 'Warpix', 'Horizon', 'Obscura']
    }
  ];

  // A short story for every club, shown under the team cards before kick off.
  const STORY = {
    earth: 'The Blue Marbles learned football on beaches, streets and snowy fields all over one small planet. No superstar, just eleven players who never stop passing.',
    mars: 'Raised in red dust storms, the Red Rovers run until the other team cannot breathe. They lost the first Planet Cup final and have wanted revenge ever since.',
    saturn: 'On Saturn the pitch spins with the rings, so every kid grows up bending the ball. Their captain once scored straight from a corner, twice in one match.',
    jupiter: 'The biggest planet plays the biggest football: heavy shots, heavy shoulders, heavy storms. Small teams say playing them feels like running into weather.',
    neptune: 'The coldest, windiest planet plays cold, calm football. Deep Freeze rarely scores many, but nothing ever rattles them.',
    moon: 'Low gravity turned the Moonwalkers into masters of the high ball. Everyone thinks they are a small team, until the ball goes up.',
    sun: 'The hottest club in the solar system, in every sense. The Solar Flares attack from the first minute and try to burn the other team out before half time.',
    pluto: 'Told they were not a real planet, Pluto built a team to prove everyone wrong. Tiny, stubborn and loved by every fan who has ever been the underdog.',
    mercury: 'Closest to the Sun, with the shortest year in the system, Mercury plays like it is always late. Blink and the ball is already in your net.',
    venus: 'Under thick, swirling clouds, Venus learned to make the ball spin like a storm. Lovely to watch, horrible to defend.',
    uranus: 'Uranus spins on its side, so its players see the pitch from angles nobody else does. Expect strange runs and shots from nowhere.',
    titan: "Saturn's biggest moon got tired of living in its planet's shadow and started a club of its own. Titan Thunder plays loud, kicks high and celebrates louder.",
    io: 'No place has more volcanoes than Io, and its players run just as hot. The Eruptors explode forward from the first whistle and worry about defending later.',
    void: 'Nobody has seen where Void XI trains, because the light never came back. They pull you in with calm passes, and then the ball is somewhere else.'
  };
  for (const t of TEAMS) t.story = STORY[t.id] || '';


  /* g: gravity compared with normal. */
  const STADIUMS = [
    { id: 'orbit', name: 'Orbit Park', note: 'Normal gravity', g: 1, sky: ['#5b7cf0', '#b9c9ff'], turf: ['#3fae5c', '#4bbd68'], out: '#2f8f4c', line: '#ffffff', stand: '#e9edff', trim: '#ff5136', planet: 'earth', stars: .25 },
    { id: 'dunes', name: 'Red Dunes', note: 'Light gravity', g: .78, sky: ['#ff8f6b', '#ffd3a8'], turf: ['#c9503a', '#d65f45'], out: '#a83c2c', line: '#fff1dc', stand: '#ffe3c7', trim: '#5c1620', planet: 'mars', stars: 0 },
    { id: 'crater', name: 'Crater Dome', note: 'Moon gravity, floaty ball', g: .55, sky: ['#141a3c', '#3a4685'], turf: ['#b7bccd', '#c5cad9'], out: '#969cb2', line: '#2b3570', stand: '#5a659f', trim: '#ffc72e', planet: 'moon', stars: 1 },
    { id: 'storm', name: 'Storm City', note: 'Heavy gravity, fast drops', g: 1.35, sky: ['#ffcf7a', '#fff0c9'], turf: ['#14877c', '#1a988c'], out: '#0f6b63', line: '#fff6e0', stand: '#fff0d0', trim: '#8f2340', planet: 'jupiter', stars: 0 },
    { id: 'ice', name: 'Ice Bowl', note: 'Slippery, the ball runs far', g: 1, ice: 1, sky: ['#5ed3dc', '#d3f8f5'], turf: ['#b3daf2', '#c6e6f8'], out: '#86bfe2', line: '#2b2fa8', stand: '#ffffff', trim: '#2b2fa8', planet: 'neptune', stars: 0 }
  ];

  /* L, W pitch length and width. gw, gh goal width and height. bd, bw penalty box depth and width.
     spot: penalty distance. cr: centre circle. fk: free kicks closer than this are shot by swiping.
     form: role, place along the pitch (-1 own goal, 1 their goal), place across. */
  const SIZES = {
    4: {
      n: 4, L: 44, W: 28, gw: 5.2, gh: 2.5, bd: 8.5, bw: 17, spot: 7.8, cr: 4, cage: true, fk: 21, wall: 2,
      form: [['G', -1, 0], ['D', -.52, 0], ['F', .4, -.56], ['F', .4, .56]]
    },
    7: {
      n: 7, L: 66, W: 43, gw: 6.2, gh: 2.6, bd: 11, bw: 25, spot: 9, cr: 6, cage: false, fk: 28, wall: 3,
      form: [['G', -1, 0], ['D', -.62, -.42], ['D', -.62, .42], ['M', -.06, -.8], ['M', -.2, 0], ['M', -.06, .8], ['F', .6, 0]]
    },
    11: {
      n: 11, L: 92, W: 60, gw: 7.4, gh: 2.7, bd: 14.5, bw: 36, spot: 10.6, cr: 8.2, ga: [5, 17], cage: false, fk: 33, wall: 4,
      form: [['G', -1, 0], ['D', -.56, -.84], ['D', -.66, -.28], ['D', -.66, .28], ['D', -.56, .84],
        ['M', -.1, -.46], ['M', -.24, 0], ['M', -.1, .46], ['F', .5, -.76], ['F', .62, 0], ['F', .5, .76]]
    }
  };

  const NUMS = { 4: [1, 4, 9, 10], 7: [1, 4, 5, 11, 8, 7, 9], 11: [1, 3, 4, 5, 2, 8, 6, 10, 11, 9, 7] };

  /* The squad: eleven people per planet with fixed ratings from 1 to 99. The small games pick their people from it.
     The six numbers are real: the engine runs, shoots, passes and tackles with them. */
  const POS = ['GK', 'LB', 'CB', 'CB', 'RB', 'CM', 'CDM', 'CAM', 'LW', 'ST', 'RW'], PICK = { 4: [0, 2, 9, 7], 7: [0, 2, 3, 8, 5, 10, 9], 11: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10] };
  const LABEL = ['Pace', 'Shooting', 'Passing', 'Dribbling', 'Defending', 'Physical'], LABELG = ['Diving', 'Hands', 'Kicking', 'Reflexes', 'Speed', 'Position'];
  const ADD = { FB: [6, -16, 3, 2, 11, 2], CB: [-6, -24, -5, -12, 16, 11], CM: [-1, 0, 8, 4, 2, 3], CDM: [-4, -8, 3, -1, 13, 10], CAM: [1, 6, 10, 9, -16, -6], W: [9, 7, 4, 10, -24, -6], ST: [5, 14, -3, 6, -28, 6] };
  const WEIGHT = { FB: [.2, .02, .2, .13, .33, .12], CB: [.08, 0, .08, .04, .55, .25], CM: [.07, .15, .33, .22, .13, .1], CDM: [.06, .04, .22, .12, .38, .18], CAM: [.1, .23, .32, .32, 0, .03], W: [.23, .24, .18, .32, 0, .03], ST: [.18, .46, .06, .17, 0, .13] };
  // One star and one second star per planet, by place in the squad.
  const STAR = { earth: [7, 9], mars: [10, 2], saturn: [7, 5], jupiter: [9, 3], neptune: [2, 6], moon: [8, 7], sun: [9, 10], pluto: [8, 5], mercury: [10, 7], venus: [7, 9], uranus: [7, 9], titan: [9, 2], io: [9, 7], void: [7, 8] };
  const kind = i => ({ LB: 'FB', RB: 'FB', LW: 'W', RW: 'W' }[POS[i]] || POS[i]), dice = (s, n) => { let h = 7 + n * 101; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); h ^= h >>> 13; h = Math.imul(h, 1540483477); return ((h ^ (h >>> 15)) >>> 0) / 4294967296; };
  const seen = new Set(), SYA = ['Bom', 'Crob', 'Dru', 'Fliq', 'Gorm', 'Hux', 'Jarn', 'Kip', 'Lorb', 'Mok', 'Nup', 'Plon', 'Quib', 'Rusk', 'Sprok', 'Tib', 'Wob', 'Zeb'], SYB = ['bo', 'ax', 'eno', 'ik', 'ula', 'or', 'ini', 'esk', 'ado', 'um'];
  // What six numbers are worth in one position, and what a whole team is worth.
  const rate = (pos, s) => { const k = kind(POS.indexOf(pos)), o = k === 'GK' ? s[0] * .24 + s[1] * .22 + s[2] * .05 + s[3] * .26 + s[5] * .23 : s.reduce((a, v, n) => a + v * WEIGHT[k][n], 0) + 1; return Math.round(o); };
  const grade = t => { const avg = l => Math.round(l.reduce((a, i) => a + t.squad[i].ovr, 0) / l.length); t.att = avg([8, 9, 10]); t.mid = avg([5, 6, 7]); t.def = avg([0, 1, 2, 3, 4]); t.ovr = avg(PICK[11]); t.stars = Math.max(.5, Math.min(5, Math.round((t.ovr - 66) / 4 * 2) / 2)); return t; };
  for (const t of TEAMS) {
    const [sp, pw, te, de] = t.st, base = [61 + 5 * sp, 50 + 5 * pw, 55 + 4.5 * te, 53 + 4.5 * te, 50 + 5 * de, 54 + 2.5 * pw + 2.5 * de], [s1, s2] = STAR[t.id];
    t.squad = t.names.map((name, i) => {
      const id = t.id + (t.seeds && t.seeds[i] || name), q = (i === s1 ? 9 : i === s2 ? 6 : (dice(id, 9) - .5) * 7), k = kind(i), r = n => (dice(id, n) - .5) * 9, c = v => Math.round(Math.max(28, Math.min(97, v)));
      const s = i ? base.map((b, n) => c(b + ADD[k][n] + (t.tune && t.tune[k] ? t.tune[k][n] : 0) + q + r(n))) : [64 + 4 * de + q + r(0), 63 + 4 * de + q + r(1), 58 + 4 * te + q + r(2), 65 + 4 * de + q + r(3), 38 + 4 * sp + r(4), 63 + 4 * de + q + r(5)].map((v, n) => c(v + (t.tune && t.tune.GK ? t.tune.GK[n] : 0)));
      const o = i ? s.reduce((a, v, n) => a + v * WEIGHT[k][n], 0) + 1 : s[0] * .24 + s[1] * .22 + s[2] * .05 + s[3] * .26 + s[5] * .23; return { i, name, pos: POS[i], num: NUMS[11][i], s, ovr: Math.round(o) };
    });
    grade(t);
    // Four reserves on the bench, weaker than the team.
    t.bench = ['GK', 'CB', 'CM', 'ST'].map((pos, n) => { const k = kind(POS.indexOf(pos)), r = m => (dice(t.id + pos + 'res', m) - .5) * 8, c = v => Math.round(Math.max(28, Math.min(97, v))), s = n ? base.map((b, m) => c(b + ADD[k][m] - 6 + r(m))) : [57, 56, 52, 58, 36, 56].map((v, m) => c(v + 4 * (m === 4 ? sp : m === 2 ? te : de) + r(m))); let nm = '', q = 0; do nm = SYA[Math.floor(dice(t.id + pos, 20 + q) * SYA.length)] + SYB[Math.floor(dice(t.id + pos, 60 + q) * SYB.length)]; while (seen.has(nm) && q++ < 30); seen.add(nm); return { i: 11 + n, name: nm, pos, num: 12 + n, s, ovr: rate(pos, s) }; });
  }

  // Silly injuries: name, how often it is this one (they add up to 100), matches out in a career.
  const HURT = [['Cracked crust', 16, 1], ['Twisted orbit', 14, 1], ['Loose moon boot', 12, 1], ['Cosmic cramp', 11, 1], ['Bent antenna', 10, 2], ['Solar overheating', 9, 2], ['Gravity wobble', 8, 2], ['Frozen laces', 8, 1], ['Meteor bump', 7, 2], ['Planetary misalignment', 5, 3]];
  G.PXI = { HURT, TEAMS, STADIUMS, SIZES, NUMS, PICK, LABEL, LABELG, POS, rate, grade, ADD, kind };
  if (typeof module !== 'undefined') module.exports = G.PXI;
})(typeof window !== 'undefined' ? window : globalThis);
