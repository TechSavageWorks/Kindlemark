// Kindlemark: all game content. Tune numbers here; the engine reads these tables.
(function (root) {
  const K = (root.K = root.K || {});

  // yields are [harvest, labor, insight, embers]
  K.TERRAIN = [
    { key: 'deep', name: 'Deep water', y: [1, 0, 0, 1], mv: 1, def: 0, water: 2 },
    { key: 'shoal', name: 'Shoals', y: [2, 0, 0, 1], mv: 1, def: 0, water: 1 },
    { key: 'meadow', name: 'Meadow', y: [3, 0, 0, 0], mv: 1, def: 0 },
    { key: 'steppe', name: 'Steppe', y: [2, 1, 0, 0], mv: 1, def: 0 },
    { key: 'grove', name: 'Grove', y: [1, 2, 0, 0], mv: 2, def: 0.25 },
    { key: 'hill', name: 'Highland', y: [1, 2, 0, 0], mv: 2, def: 0.35 },
    { key: 'marsh', name: 'Marsh', y: [1, 0, 1, 0], mv: 2, def: -0.1 },
    { key: 'dune', name: 'Dunes', y: [0, 1, 0, 1], mv: 1, def: 0 },
    { key: 'frost', name: 'Frostland', y: [1, 1, 0, 0], mv: 1, def: 0 },
    { key: 'peak', name: 'Peak', y: [0, 0, 1, 0], mv: 99, def: 0, block: true },
    { key: 'lake', name: 'Lake', y: [2, 0, 0, 2], mv: 1, def: 0, water: 1, lake: true },   // new terrain goes at the end: saves store its number
  ];
  // How a new world is shaped. Each setting has three steps; the middle one is the usual world.
  K.WORLD = {
    land: { name: 'Land', opts: ['Scattered', 'Balanced', 'Broad'], d: 'How much of the world is land.' },
    shape: { name: 'Shape', opts: ['Islands', 'Continents', 'One great land'], d: 'How the land is gathered.' },
    wet: { name: 'Rain', opts: ['Dry', 'Mild', 'Wet'], d: 'Dry worlds have more dunes and steppe. Wet worlds have more groves, marsh, rivers and lakes.' },
    temp: { name: 'Warmth', opts: ['Cold', 'Temperate', 'Warm'], d: 'How far the frost reaches from the top and bottom of the map.' },
    age: { name: 'Ground', opts: ['Rugged', 'Rolling', 'Worn flat'], d: 'How many highlands and peaks there are.' },
    finds: { name: 'Riches', opts: ['Sparse', 'Usual', 'Plentiful'], d: 'How often sunfruit, ironroot, glowstone, sea-amber and sunken archives turn up.' },
  };

  K.FIND = {
    sunfruit: { name: 'Sunfruit', y: [2, 0, 0, 0] },
    ironroot: { name: 'Ironroot', y: [0, 2, 0, 0] },
    glowstone: { name: 'Glowstone', y: [0, 0, 2, 0] },
    amber: { name: 'Sea-amber', y: [0, 0, 0, 2] },
    ruin: { name: 'Sunken archive', y: [0, 0, 0, 0] },
  };

  K.IMPROVE = {
    terrace: { name: 'Terrace', y: [1, 0, 0, 0], on: ['meadow', 'steppe', 'marsh'], turns: 4, tech: 'terracing' },
    paddock: { name: 'Paddock', y: [1, 0, 0, 0], on: ['hill', 'dune', 'frost'], turns: 3, tech: 'herding' },
    quarry: { name: 'Quarry', y: [0, 1, 0, 0], on: ['hill', 'dune', 'frost'], turns: 4, tech: 'kilnwork' },
    lodge: { name: 'Timber lodge', y: [0, 1, 0, 0], on: ['grove'], turns: 4, tech: 'kilnwork' },
    sail: { name: 'Wind sail', y: [0, 0, 0, 2], on: ['steppe', 'dune', 'frost'], turns: 5, tech: 'windcraft' },
    beacon: { name: 'Beacon', y: [0, 0, 1, 0], on: ['meadow', 'steppe', 'grove', 'hill', 'marsh', 'dune', 'frost'], turns: 5, tech: 'beaconry', light: 2 },
  };

  // Each people has a trait that lasts all game and a gift it starts with: a discovery, a unit or embers.
  K.FACTIONS = [
    { key: 'tessari', name: 'Tessari Reach', color: '#e8604c', dark: '#9c3428', leader: 'Admiral Ysolde Quay', trait: 'Harbor-born', blurb: 'Every worked water tile gives +1 ember.', start: { tech: 'keelcraft' },
      towns: ['Saltmere', 'Cinderquay', 'Ninefathom', 'Gullhaven', 'Brackwater', 'Tidelock', 'Coralgate', 'Merrow', 'Anchorhold', 'Spume'] },
    { key: 'oru', name: 'Oru Compact', color: '#2f9e9a', dark: '#17605e', leader: 'Speaker Imbeko Oru', trait: 'Long memory', blurb: 'Towns produce 20% more insight.', start: { tech: 'starcharts' },
      towns: ['Orudan', 'Inkwell', 'Seventh Shelf', 'Mirrorfen', 'Quillstead', 'Tallow', 'Abacus', 'Lorn Archive', 'Vellum', 'Codex Bay'] },
    { key: 'halden', name: 'Halden Marches', color: '#7a5bc7', dark: '#483080', leader: 'Marshal Brannic Holt', trait: 'Shieldwall', blurb: 'Fighting units are 15% stronger.', start: { tech: 'slingcraft', units: ['warden'] },
      towns: ['Haldenfast', 'Ironholt', 'Greywatch', 'Marrowgate', 'Stagfell', 'Oxbridle', 'Thornkeep', 'Rook Hill', 'Barrowdun', 'Vigil'] },
    { key: 'venn', name: 'Venn Choir', color: '#e0a21b', dark: '#8f620a', leader: 'Cantor Liesl Venn', trait: 'Bright voices', blurb: 'Towns cast light one tile further.', start: { tech: 'weaving' },
      towns: ['Vennlight', 'Matins', 'Bellmoor', 'Hollow Hymn', 'Candlewick', 'Antiphon', 'Goldenhour', 'Chantry', 'Evensong', 'Refrain'] },
    { key: 'skarn', name: 'Skarn Drovers', color: '#b5652f', dark: '#70391a', leader: 'Herdmother Tamsin Skarn', trait: 'Far herds', blurb: 'Every worked steppe and dune tile gives +1 harvest.', start: { tech: 'herding', units: ['wayfarer'] },
      towns: ['Skarnfold', 'Longdrove', 'Hornwell', 'Saltlick', 'Windrow', 'Farpasture', 'Dustmeet', 'Wether', 'Lowing', 'Trailsend'] },
    { key: 'cindral', name: 'Cindral Kilns', color: '#d1578f', dark: '#8a2c58', leader: 'Kilnmaster Odo Cindral', trait: 'Kiln-fired', blurb: 'Buildings cost 20% less labor.', start: { tech: 'kilnwork', units: ['tender'] },
      towns: ['Cindral', 'Bisque', 'Claypit', 'Glazewater', 'Potters Row', 'Slipgate', 'Ashbank', 'Stoneware', 'Wedgefield', 'Crazing'] },
    { key: 'auric', name: 'Auric Remnant', color: '#4d8fd9', dark: '#285a96', leader: 'Provost Selene Auric', trait: 'Lamp-lore', blurb: 'Great works cost 20% less labor.', start: { embers: 60 },
      towns: ['Aurel', 'Penance', 'Wickfast', 'Low Noon', 'Trimstone', 'Glasswatch', 'Collar Hill', 'Ninth Hour', 'Sconce', 'Afterlight'] },
    { key: 'brake', name: 'Brakewood Kin', color: '#2f6b3a', dark: '#17401f', leader: 'Reeve Hollis Brake', trait: 'Deep roots', blurb: 'Every worked grove and marsh tile gives +1 labor.', start: { tech: 'trailcraft' },
      towns: ['Brakehollow', 'Charring', 'Mossgate', 'Bowdrill', 'Fernlow', 'Coppice', 'Rootmere', 'Greenhithe', 'Tinder', 'Oakhanger'] },
  ];
  K.RIVALS = { small: 3, standard: 5, large: 7 };   // the most rivals each size of world has room for
  K.GLOAM = { key: 'gloam', name: 'The Gloam', color: '#3a3357', dark: '#1a1630', towns: [] };

  // str: strength. mv: tiles a turn. rng: strikes from that far and takes no hurt. siege: times stronger against towns.
  // guard: times stronger when defending. bane: times stronger against the Gloam. sea: lives on water (1 = shoals
  // only, 2 = any water) and is built in a town on the coast. fly: crosses land and water alike. nocap: cannot take a town.
  K.UNITS = {
    wayfarer: { name: 'Wayfarer', str: 5, mv: 3, cost: 18, sight: 3, role: 'scout', d: 'Fast explorer that sees further than anyone.' },
    founders: { name: 'Founders', str: 0, mv: 2, cost: 40, civ: true, role: 'found', d: 'Settles a new town. The home town loses 1 population.' },
    tender: { name: 'Tender', str: 0, mv: 2, cost: 26, civ: true, role: 'work', d: 'Improves land and raises beacons.' },
    packtrain: { name: 'Packtrain', str: 0, mv: 3, cost: 38, civ: true, role: 'trade', tech: 'barter', d: 'Sells a load in a distant town, then loads again at home. It can run its route by itself, or add its labor to a great work.' },
    envoy: { name: 'Envoy', str: 0, mv: 3, cost: 44, civ: true, role: 'envoy', tech: 'heraldry', d: 'Parleys in a foreign town: better relations, and one discovery they know that you do not.' },
    warden: { name: 'Warden', str: 10, mv: 2, cost: 24, role: 'melee', d: 'Dependable line fighter and garrison.' },
    hearthguard: { name: 'Hearthguard', str: 9, mv: 2, cost: 26, guard: 1.5, role: 'melee', tech: 'shieldcraft', d: 'Tall shields. Half as strong again when defending.' },
    billhook: { name: 'Billhook', str: 14, mv: 2, cost: 34, role: 'melee', tech: 'bronzework', d: 'Bronze hooks on long hafts. A hard-hitting line fighter.' },
    slinger: { name: 'Slinger', str: 8, mv: 2, cost: 28, rng: 2, role: 'ranged', tech: 'slingcraft', d: 'Strikes from two tiles away.' },
    archer: { name: 'Yewbow', str: 13, mv: 2, cost: 42, rng: 2, role: 'ranged', tech: 'bowyery', d: 'A tall bow. Strikes harder from two tiles away.' },
    ridgeback: { name: 'Ridgeback', str: 15, mv: 4, cost: 44, role: 'melee', tech: 'taming', d: 'Swift beast-rider for raids and pursuit.' },
    gatebreaker: { name: 'Gatebreaker', str: 12, mv: 2, cost: 50, siege: 3, role: 'melee', tech: 'siegecraft', d: 'A roofed ram. Weak in the field, fearsome against towns.' },
    pikeguard: { name: 'Pikeguard', str: 20, mv: 2, cost: 54, role: 'melee', tech: 'alloying', d: 'Heavy armored line fighter.' },
    bulwark: { name: 'Bulwark', str: 17, mv: 2, cost: 56, guard: 1.5, role: 'melee', tech: 'bulwarks', d: 'A walking wall. Half as strong again when defending.' },
    lancer: { name: 'Ridge lancer', str: 24, mv: 4, cost: 70, role: 'melee', tech: 'stirrups', d: 'A couched lance at full gallop.' },
    stormglass: { name: 'Stormglass', str: 21, mv: 2, cost: 72, rng: 2, siege: 1.6, role: 'ranged', tech: 'optics', d: 'Focused-light engine. Excels against towns.' },
    emberblade: { name: 'Emberblade', str: 27, mv: 2, cost: 78, bane: 1.5, role: 'melee', tech: 'tempering', d: 'Blades that hold their heat. Half as strong again against the Gloam.' },
    colossus: { name: 'Colossus', str: 38, mv: 3, cost: 115, role: 'melee', tech: 'resonance', d: 'A walking bronze giant.' },
    stormrider: { name: 'Stormrider', str: 34, mv: 5, cost: 110, role: 'melee', tech: 'stormriding', d: 'The fastest thing on land, and it hits like weather.' },
    mirrorshield: { name: 'Mirrorshield', str: 28, mv: 2, cost: 100, guard: 1.5, role: 'melee', tech: 'aegis', d: 'Polished shields that turn light and blows alike. Half as strong again when defending.' },
    sunlance: { name: 'Sunlance', str: 33, mv: 2, cost: 125, rng: 3, siege: 1.5, role: 'ranged', tech: 'focusedfire', d: 'A beam that reaches three tiles. Strong against towns.' },
    skiff: { name: 'Skiff', str: 6, mv: 4, cost: 24, sight: 3, sea: 1, role: 'scout', tech: 'keelcraft', d: 'A light boat for the shoals. Sees far.' },
    wavecutter: { name: 'Wavecutter', str: 14, mv: 4, cost: 44, sea: 2, role: 'melee', tech: 'sailcloth', d: 'An oared fighting ship. Sinks anything crossing on rafts.' },
    boltbarge: { name: 'Bolt barge', str: 18, mv: 3, cost: 70, rng: 2, sea: 2, role: 'ranged', tech: 'boltdecks', d: 'A deck of heavy crossbows. Strikes the shore from two tiles out.' },
    ironprow: { name: 'Ironprow', str: 32, mv: 5, cost: 105, sea: 2, role: 'melee', tech: 'plating', d: 'A plated ram-ship. Rules the open water.' },
    thunderhull: { name: 'Thunderhull', str: 34, mv: 4, cost: 135, rng: 3, siege: 1.4, sea: 2, role: 'ranged', tech: 'broadsides', d: 'A floating battery. Reaches three tiles inland.' },
    kite: { name: 'Cloud kite', str: 8, mv: 6, cost: 60, sight: 4, fly: true, nocap: true, role: 'scout', tech: 'windcraft', d: 'A rider under a great paper kite. Crosses land and water alike, and sees furthest of all.' },
    skybarge: { name: 'Skybarge', str: 30, mv: 5, cost: 140, rng: 2, siege: 1.5, fly: true, nocap: true, role: 'ranged', tech: 'skycraft', d: 'A lifted hull that rains fire from above. Crosses land and water alike.' },
    // Each people makes one unit of its own in place of a common one. only: the people. for: the unit it takes the place of.
    // wild: rough ground does not slow it.
    reachrunner: { name: 'Reachrunner', str: 16, mv: 5, cost: 44, sight: 3, sea: 2, role: 'melee', tech: 'sailcloth', only: 'tessari', for: 'wavecutter', d: 'The Tessari fighting ship. Stronger and faster than a Wavecutter, and it sees further.' },
    starshot: { name: 'Starshot', str: 12, mv: 2, cost: 42, rng: 3, role: 'ranged', tech: 'bowyery', only: 'oru', for: 'archer', d: 'Oru archers who reckon every shot. Strikes from three tiles away.' },
    marchwarden: { name: 'Marchwarden', str: 10, mv: 2, cost: 26, guard: 1.8, role: 'melee', tech: 'shieldcraft', only: 'halden', for: 'hearthguard', d: 'The Halden shield line. Four fifths stronger when defending.' },
    cantor: { name: 'Cantor', str: 14, mv: 2, cost: 34, bane: 1.4, role: 'melee', tech: 'bronzework', only: 'venn', for: 'billhook', d: 'Venn fighters who sing the watch. Two fifths stronger against the Gloam.' },
    longrider: { name: 'Longrider', str: 15, mv: 5, cost: 40, role: 'melee', tech: 'taming', only: 'skarn', for: 'ridgeback', d: 'Skarn riders raised in the saddle. Faster and cheaper than a Ridgeback.' },
    firecart: { name: 'Firecart', str: 14, mv: 2, cost: 44, siege: 3, role: 'melee', tech: 'siegecraft', only: 'cindral', for: 'gatebreaker', d: 'A Cindral kiln on wheels. Stronger and cheaper than a Gatebreaker, and as fearsome against towns.' },
    lampwright: { name: 'Lampwright', str: 23, mv: 2, cost: 72, rng: 2, siege: 1.8, role: 'ranged', tech: 'optics', only: 'auric', for: 'stormglass', d: 'The old tower\'s great lens, kept by the Auric. Stronger than a Stormglass, and harder on towns.' },
    stalker: { name: 'Brake stalker', str: 9, mv: 2, cost: 28, rng: 2, wild: true, role: 'ranged', tech: 'slingcraft', only: 'brake', for: 'slinger', d: 'Brakewood hunters. They strike from two tiles away, and groves, marsh and highland do not slow them.' },
    shade: { name: 'Shade', str: 7, mv: 2, cost: 0, role: 'melee', gloam: true, d: 'Hungry mist. Weaker inside any light.' },
    dread: { name: 'Dreadshade', str: 17, mv: 2, cost: 0, role: 'melee', gloam: true, d: 'Old, patient mist.' },
    umbra: { name: 'Umbral', str: 29, mv: 2, cost: 0, role: 'melee', gloam: true, d: 'The dark that was here before the first fire.' },
  };

  // y: flat yields. pct: share added to a yield. cheer, def (town defense) and light (tiles of reach) add up.
  // coast: needs water next to the town. wide: the town ignores the unrest of a wide realm.
  K.BUILDINGS = {
    granary: { name: 'Root cellar', cost: 34, tech: 'terracing', d: '+2 harvest. Keeps 40% of stored food after growth.', y: [2, 0, 0, 0] },
    hearth: { name: 'Hearth hall', cost: 38, tech: 'hearthrites', d: '+2 cheer.', cheer: 2 },
    drill: { name: 'Muster yard', cost: 36, tech: 'mustering', d: 'New fighting units start with 1 rank.' },
    story: { name: 'Story house', cost: 44, tech: 'starcharts', d: '+2 insight, and +25% insight.', y: [0, 0, 2, 0], pct: [0, 0, 0.25, 0] },
    dock: { name: 'Slipway', cost: 46, tech: 'netcraft', coast: true, d: '+1 harvest, +1 ember. Ships built here start with 1 rank. Needs the coast.', y: [1, 0, 0, 1] },
    mill: { name: 'Paper mill', cost: 46, tech: 'papermaking', d: '+2 labor, +1 insight.', y: [0, 2, 1, 0] },
    walls: { name: 'Ringwall', cost: 48, tech: 'masonry', d: 'Town defense +10.', def: 10 },
    lantern: { name: 'Lantern tower', cost: 50, tech: 'beaconry', d: 'Town light reaches 1 tile further. +1 insight.', y: [0, 0, 1, 0], light: 1 },
    market: { name: 'Night market', cost: 52, tech: 'barter', d: '+3 embers, and +25% embers.', y: [0, 0, 0, 3], pct: [0, 0, 0, 0.25] },
    scriptorium: { name: 'Scriptorium', cost: 58, tech: 'scribing', d: '+2 insight, +1 cheer.', y: [0, 0, 2, 0], cheer: 1 },
    cistern: { name: 'Cistern', cost: 60, tech: 'waterworks', d: 'Town can grow past 7. +1 harvest.', y: [1, 0, 0, 0] },
    court: { name: 'Moot hall', cost: 70, tech: 'mootlaw', d: '+1 cheer. This town ignores the unrest of a wide realm.', cheer: 1, wide: true },
    guild: { name: 'Guildhall', cost: 78, tech: 'guilds', d: '+3 labor, and +25% labor.', y: [0, 3, 0, 0], pct: [0, 0.25, 0, 0] },
    garden: { name: 'Song garden', cost: 84, tech: 'festivals', d: '+3 cheer.', cheer: 3 },
    bank: { name: 'Counting house', cost: 90, tech: 'ledgers', d: '+2 embers, and +40% embers.', y: [0, 0, 0, 2], pct: [0, 0, 0, 0.4] },
    lens: { name: 'Lens academy', cost: 96, tech: 'optics', d: '+4 insight, and +25% insight.', y: [0, 0, 4, 0], pct: [0, 0, 0.25, 0] },
    infirmary: { name: 'Infirmary', cost: 80, tech: 'physic', d: 'Units here heal fully each turn. Town can grow past 13.' },
    glasshouse: { name: 'Glasshouse', cost: 100, tech: 'glassblowing', d: '+4 harvest.', y: [4, 0, 0, 0] },
    bastion: { name: 'Star bastion', cost: 110, tech: 'starforts', d: 'Town defense +16.', def: 16 },
    dynamo: { name: 'Hum engine', cost: 130, tech: 'resonance', d: '+5 labor, and +50% labor.', y: [0, 5, 0, 0], pct: [0, 0.5, 0, 0] },
    arena: { name: 'Kite field', cost: 120, tech: 'carnival', d: '+4 cheer.', cheer: 4 },
    // Each people raises one building of its own in place of a common one, and it does everything the common one does.
    chandlery: { name: 'Chandlery', cost: 46, tech: 'netcraft', coast: true, only: 'tessari', for: 'dock', d: '+1 harvest, +2 embers. Ships built here start with 1 rank. Needs the coast.', y: [1, 0, 0, 2] },
    memoryhall: { name: 'Memory hall', cost: 44, tech: 'starcharts', only: 'oru', for: 'story', d: '+3 insight, and +25% insight.', y: [0, 0, 3, 0], pct: [0, 0, 0.25, 0] },
    marchkeep: { name: 'March keep', cost: 36, tech: 'mustering', only: 'halden', for: 'drill', d: 'New fighting units start with 1 rank. Town defense +4.', def: 4 },
    chantry: { name: 'Chantry', cost: 38, tech: 'hearthrites', only: 'venn', for: 'hearth', d: '+2 cheer, +1 insight.', cheer: 2, y: [0, 0, 1, 0] },
    droveyard: { name: 'Drove yard', cost: 34, tech: 'terracing', only: 'skarn', for: 'granary', d: '+2 harvest, +1 labor. Keeps 40% of stored food after growth.', y: [2, 1, 0, 0] },
    kilnrow: { name: 'Kiln row', cost: 46, tech: 'papermaking', only: 'cindral', for: 'mill', d: '+3 labor, +1 insight.', y: [0, 3, 1, 0] },
    coalexchange: { name: 'Coal exchange', cost: 52, tech: 'barter', only: 'auric', for: 'market', d: '+4 embers, and +25% embers.', y: [0, 0, 0, 4], pct: [0, 0, 0, 0.25] },
    thornhedge: { name: 'Thorn hedge', cost: 40, tech: 'masonry', only: 'brake', for: 'walls', d: 'Town defense +10. +1 harvest. A living wall, and cheaper than stone.', def: 10, y: [1, 0, 0, 0] },
  };
  // Work a town can do that builds nothing and never finishes.
  K.TASKS = { coal: { name: 'Coalmaking', cost: Infinity, d: 'Turns every 2 labor into 1 ember for as long as you leave it. Nothing is built.' } };

  // y, pct and cheer work in the town that holds the great work. Everything under "all" works in every town of its
  // owner. sight, heal, xp, beacon, ward and free are spelled out in each d.
  K.WORKS = {
    firsthearth: { name: 'The First Hearth', cost: 70, tech: 'weaving', d: '+2 harvest and +2 cheer here.', y: [2, 0, 0, 0], cheer: 2 },
    cairn: { name: 'The Cairn of Ways', cost: 70, tech: 'trailcraft', d: 'All your units see 1 tile further.', sight: 1 },
    spring: { name: 'The Healing Spring', cost: 90, tech: 'herblore', d: 'Your units heal twice as fast.', heal: 2 },
    loom: { name: 'The Loom of Names', cost: 140, tech: 'scripts', d: '+4 insight here, and +50% insight.', y: [0, 0, 4, 0], pct: [0, 0, 0.5, 0] },
    choir: { name: 'The Standing Choir', cost: 150, tech: 'masonry', d: '+2 cheer in all your towns.', all: { cheer: 2 } },
    vault: { name: 'The Ember Vault', cost: 120, tech: 'coinage', d: '+4 embers here, and +50% embers.', y: [0, 0, 0, 4], pct: [0, 0, 0, 0.5] },
    saltroad: { name: 'The Salt Road', cost: 130, tech: 'waystations', d: '+2 embers in all your towns.', all: { y: [0, 0, 0, 2] } },
    kilns: { name: 'The Hundred Kilns', cost: 130, tech: 'greatkilns', d: '+2 labor in all your towns.', all: { y: [0, 2, 0, 0] } },
    gallery: { name: 'The Whispering Gallery', cost: 130, tech: 'scribing', d: '+2 insight in all your towns.', all: { y: [0, 0, 2, 0] } },
    wardstones: { name: 'The Wardstones', cost: 130, tech: 'wardcraft', d: 'Defense +6 in all your towns.', all: { def: 6 } },
    tidegate: { name: 'The Tide Gate', cost: 140, tech: 'tidetables', coast: true, d: '+3 harvest and +3 embers here. Needs the coast.', y: [3, 0, 0, 3] },
    orchard: { name: 'The Everorchard', cost: 120, tech: 'waterworks', d: '+5 harvest here.', y: [5, 0, 0, 0] },
    stair: { name: 'The Long Stair', cost: 180, tech: 'guilds', d: 'All your towns cast light 1 tile further.', all: { light: 1 } },
    organ: { name: 'The Tidal Organ', cost: 170, tech: 'deepkeels', d: '+8 embers here.', y: [0, 0, 0, 8] },
    bell: { name: 'The Mustering Bell', cost: 170, tech: 'drillbooks', d: 'Every new fighting unit of yours starts with 1 more rank.', xp: 20 },
    almanac: { name: 'The Great Almanac', cost: 180, tech: 'almanacs', d: '+10% harvest and +15% insight in all your towns.', all: { pct: [0.1, 0, 0.15, 0] } },
    longtable: { name: 'The Long Table', cost: 220, tech: 'statecraft', d: '6 more units cost nothing to keep.', free: 6 },
    mirrorfield: { name: 'The Mirror Field', cost: 220, tech: 'mirrorcraft', d: 'Your beacons light 1 tile further.', beacon: 1 },
    lanterns: { name: 'The Thousand Lanterns', cost: 240, tech: 'carnival', d: '+1 cheer and +1 ember in all your towns.', all: { cheer: 1, y: [0, 0, 0, 1] } },
    deepbell: { name: 'The Deep Bell', cost: 240, tech: 'banishing', d: 'The Gloam is a further 25% weaker wherever your light falls.', ward: 0.25 },
    daystar: { name: 'The Daystar', cost: 1100, tech: 'heliology', d: 'Burns the mist from the world. Completing it wins the game.' },
  };

  // How a people is governed. garrison = how many fighting units in a town each add 1 cheer.
  K.CHARTERS = {
    circle: { name: 'Elder circle', max: 0.6, garrison: 1, free: 0, pct: [0, 0, 0, 0], cheer: 0, d: 'Where every people begins. No bonus.' },
    crown: { name: 'Crown law', tech: 'masonry', max: 0.7, garrison: 3, free: 4, pct: [0, 0.1, 0, 0], cheer: 0, d: '+10% labor. 4 more units cost nothing.' },
    assembly: { name: 'Open assembly', tech: 'scripts', max: 0.9, garrison: 0, free: 0, pct: [0, 0, 0.2, 0.1], cheer: 0, weary: 1, d: '+20% insight, +10% embers. Every town loses 1 cheer in wartime.' },
    league: { name: 'Guild league', tech: 'guilds', max: 0.8, garrison: 1, free: 2, pct: [0, 0, 0, 0.3], cheer: 1, d: '+30% embers. +1 cheer in every town.' },
    creed: { name: 'Beacon creed', tech: 'lightkeeping', max: 0.6, garrison: 2, free: 3, pct: [0, 0, 0, 0], cheer: 2, light: 1, d: '+2 cheer in every town. Towns cast light 1 tile further.' },
    dawn: { name: 'Dawn order', tech: 'resonance', max: 0.7, garrison: 2, free: 6, pct: [0, 0.25, 0, 0], cheer: 0, war: 0.1, d: '+25% labor. Fighting units are 10% stronger.' },
  };
  K.UPGRADE = { warden: 'billhook', billhook: 'pikeguard', pikeguard: 'emberblade', emberblade: 'colossus', hearthguard: 'bulwark', bulwark: 'mirrorshield', slinger: 'archer', archer: 'stormglass', stormglass: 'sunlance',
    ridgeback: 'lancer', lancer: 'stormrider', skiff: 'wavecutter', wavecutter: 'ironprow', boltbarge: 'thunderhull' };
  K.MV = 3; // movement is counted in thirds, so a road step can cost one third

  // Discoveries sit in eight tiers, two to an age, and need only things from earlier tiers. cost is filled in from
  // the tier below unless given. town: yields added in every town. cheer: cheer in every town. im: yields added
  // to an improvement. d says in words what the discovery does by itself.
  K.ERAS = ['First embers', 'Lit roads', 'Bright cities', 'The long dawn'];
  K.TIER_COST = [26, 50, 110, 210, 390, 680, 1120, 1700];
  K.TECHS = {
    terracing: { name: 'Terracing', tier: 0, req: [] },
    herding: { name: 'Herding', tier: 0, req: [] },
    kilnwork: { name: 'Kilnwork', tier: 0, req: [] },
    weaving: { name: 'Weaving', tier: 0, req: [] },
    starcharts: { name: 'Star charts', tier: 0, req: [] },
    slingcraft: { name: 'Slingcraft', tier: 0, req: [] },
    keelcraft: { name: 'Keelcraft', tier: 0, req: [], d: 'Land units can cross shoals.' },
    trailcraft: { name: 'Trailcraft', tier: 0, req: [] },

    herblore: { name: 'Herb lore', tier: 1, req: ['terracing', 'herding'] },
    mustering: { name: 'Mustering', tier: 1, req: ['herding', 'slingcraft'] },
    bronzework: { name: 'Bronzework', tier: 1, req: ['kilnwork', 'slingcraft'] },
    hearthrites: { name: 'Hearth rites', tier: 1, req: ['kilnwork', 'weaving'] },
    shieldcraft: { name: 'Shieldcraft', tier: 1, req: ['weaving', 'slingcraft'] },
    tallies: { name: 'Tallies', tier: 1, req: ['starcharts', 'trailcraft'], town: [0, 0, 0, 1], d: '+1 ember in every town.' },
    netcraft: { name: 'Netcraft', tier: 1, req: ['keelcraft', 'weaving'] },
    roadcraft: { name: 'Roadcraft', tier: 1, req: ['trailcraft', 'kilnwork'], d: 'Tenders lay a road in 1 turn.' },

    papermaking: { name: 'Papermaking', tier: 2, req: ['herblore', 'weaving'] },
    taming: { name: 'Beast taming', tier: 2, req: ['herding', 'mustering'] },
    bowyery: { name: 'Bowyery', tier: 2, req: ['slingcraft', 'shieldcraft'] },
    masonry: { name: 'Masonry', tier: 2, req: ['kilnwork', 'roadcraft'] },
    beaconry: { name: 'Beaconry', tier: 2, req: ['hearthrites', 'starcharts'] },
    scripts: { name: 'Scripts', tier: 2, req: ['starcharts', 'tallies'] },
    barter: { name: 'Barter law', tier: 2, req: ['terracing', 'tallies'] },
    sailcloth: { name: 'Sailcloth', tier: 2, req: ['netcraft'] },

    greatkilns: { name: 'Great kilns', tier: 3, req: ['masonry', 'hearthrites'] },
    siegecraft: { name: 'Siegecraft', tier: 3, req: ['masonry', 'bronzework'] },
    wardcraft: { name: 'Wardcraft', tier: 3, req: ['masonry', 'beaconry'] },
    scribing: { name: 'Scribing', tier: 3, req: ['scripts', 'papermaking'] },
    heraldry: { name: 'Heraldry', tier: 3, req: ['scripts', 'barter'] },
    coinage: { name: 'Coinage', tier: 3, req: ['barter', 'bronzework'] },
    waystations: { name: 'Waystations', tier: 3, req: ['barter', 'roadcraft'] },
    tidetables: { name: 'Tide tables', tier: 3, req: ['sailcloth', 'starcharts'] },

    waterworks: { name: 'Waterworks', tier: 4, req: ['masonry', 'herblore'], im: { terrace: [1, 0, 0, 0] }, d: 'Terraces give +1 harvest.' },
    alloying: { name: 'Alloying', tier: 4, req: ['bronzework', 'greatkilns'], im: { quarry: [0, 1, 0, 0], lodge: [0, 1, 0, 0] }, d: 'Quarries and lodges give +1 labor.' },
    stirrups: { name: 'Stirrups', tier: 4, req: ['taming', 'siegecraft'], im: { paddock: [1, 0, 0, 0] }, d: 'Paddocks give +1 harvest.' },
    bulwarks: { name: 'Bulwarks', tier: 4, req: ['wardcraft', 'shieldcraft'] },
    optics: { name: 'Optics', tier: 4, req: ['beaconry', 'scribing'] },
    mootlaw: { name: 'Moot law', tier: 4, req: ['heraldry', 'scribing'] },
    guilds: { name: 'Guild charters', tier: 4, req: ['coinage', 'scribing'] },
    deepkeels: { name: 'Deep keels', tier: 4, req: ['tidetables', 'waystations'], d: 'Land units can cross deep water.' },

    festivals: { name: 'Festivals', tier: 5, req: ['mootlaw', 'waterworks'] },
    almanacs: { name: 'Almanacs', tier: 5, req: ['optics', 'waterworks'] },
    tempering: { name: 'Tempering', tier: 5, req: ['alloying', 'wardcraft'] },
    drillbooks: { name: 'Drill books', tier: 5, req: ['bulwarks', 'stirrups'] },
    lightkeeping: { name: 'Lightkeeping', tier: 5, req: ['optics', 'wardcraft'] },
    ledgers: { name: 'Ledgers', tier: 5, req: ['guilds'], town: [0, 0, 0, 1], d: '+1 ember in every town.' },
    windcraft: { name: 'Windcraft', tier: 5, req: ['deepkeels', 'papermaking'] },
    boltdecks: { name: 'Bolt decks', tier: 5, req: ['deepkeels', 'bowyery'] },

    physic: { name: 'Physic', tier: 6, req: ['festivals', 'almanacs'] },
    glassblowing: { name: 'Glassblowing', tier: 6, req: ['almanacs', 'lightkeeping'] },
    mirrorcraft: { name: 'Mirrorcraft', tier: 6, req: ['lightkeeping', 'tempering'] },
    resonance: { name: 'Resonance', tier: 6, req: ['tempering', 'ledgers'] },
    starforts: { name: 'Star forts', tier: 6, req: ['drillbooks'] },
    stormriding: { name: 'Stormriding', tier: 6, req: ['drillbooks', 'windcraft'] },
    statecraft: { name: 'Statecraft', tier: 6, req: ['mootlaw', 'ledgers'], town: [0, 0, 1, 2], d: '+2 embers and +1 insight in every town.' },
    plating: { name: 'Plating', tier: 6, req: ['boltdecks', 'tempering'] },

    carnival: { name: 'Carnival', tier: 7, req: ['physic', 'statecraft'] },
    banishing: { name: 'Banishing', tier: 7, req: ['physic', 'mirrorcraft'] },
    concord: { name: 'Concord', tier: 7, req: ['statecraft', 'glassblowing'], town: [0, 0, 2, 0], cheer: 1, d: '+2 insight and +1 cheer in every town.' },
    focusedfire: { name: 'Focused fire', tier: 7, req: ['mirrorcraft', 'glassblowing'] },
    heliology: { name: 'Heliology', tier: 7, cost: 2100, req: ['mirrorcraft', 'resonance'] },
    aegis: { name: 'Aegis', tier: 7, req: ['starforts', 'mirrorcraft'] },
    skycraft: { name: 'Skycraft', tier: 7, req: ['stormriding', 'resonance'] },
    broadsides: { name: 'Broadsides', tier: 7, req: ['plating', 'resonance'] },
  };
  for (const k in K.TECHS) { const t = K.TECHS[k]; t.era = t.tier >> 1; t.cost = t.cost || K.TIER_COST[t.tier]; }

  K.SIZES = { small: [28, 18], standard: [38, 24], large: [48, 30] };
  // Challenge. ai: what a computer town's labor, insight and embers are multiplied by. towns: how many towns a computer people founds
  // for itself. pace: turns between those towns. room: it founds nothing this close to one of your towns. war: how readily it
  // starts a war. you: the same multiplier for your own towns. cheer: free cheer in each of your towns. gloam: how thick the Gloam is.
  K.LEVELS = {
    gentle: { name: 'Gentle', ai: 0.7, towns: 4, pace: 26, room: 8, war: 0.3, you: 1.2, cheer: 1, gloam: 0.4, d: 'For learning the game. Rivals settle slowly, found four towns at most, keep well away from your land and rarely start wars. Your towns make 20% more and are easier to keep content. The Gloam is thin.' },
    calm: { name: 'Calm', ai: 0.85, towns: 5, pace: 20, room: 6, war: 0.6, you: 1.1, cheer: 0, gloam: 0.65, d: 'A relaxed game. Rivals found five towns at most and leave room around yours. Your towns make 10% more.' },
    steady: { name: 'Steady', ai: 1, towns: 7, pace: 15, room: 5, war: 1, you: 1, cheer: 0, gloam: 1, d: 'An even match. Rivals work as hard as you do and found up to seven towns, one every fifteen turns or so.' },
    fierce: { name: 'Fierce', ai: 1.25, towns: 9, pace: 10, room: 0, war: 1.3, you: 1, cheer: 0, gloam: 1.3, d: 'Rivals make 25% more, settle quickly, take land right up to your borders and are quicker to fight. The Gloam is thicker.' },
    merciless: { name: 'Merciless', ai: 1.5, towns: 12, pace: 7, room: 0, war: 1.7, you: 1, cheer: 0, gloam: 1.6, d: 'Rivals make half as much again, race for every free site and go to war when they are stronger. For players who know every rule.' },
  };
  K.MAX_TURNS = 300;
  K.PAGES = 11;   // pages of the old chronicle that can be found; the twelfth is learned
  K.LIGHT_GOAL = 0.66;
  K.TECH_PACE = 1;
  K.FOCUS = {
    balanced: [2.2, 2, 1.8, 1.5], harvest: [5, 1.5, 1, 1], labor: [2, 5, 1, 1], insight: [2, 1, 5, 1], embers: [2, 1, 1, 5],
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
