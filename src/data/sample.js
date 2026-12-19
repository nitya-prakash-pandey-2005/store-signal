import { CATALOGUE } from '../domain/catalogue.js';

/**
 * Sample network for demos: 120 outlets of Brightfork Burgers, an invented chain.
 * Coordinates are approximate area centers around Chicago, not real addresses.
 */
export const SAMPLE_CHAIN = 'Brightfork Burgers';

const AREAS = [
  ['The Loop', 41.8837, -87.6289],
  ['River North', 41.8924, -87.6341],
  ['Streeterville', 41.8930, -87.6200],
  ['Gold Coast', 41.9050, -87.6270],
  ['Old Town', 41.9110, -87.6370],
  ['Lincoln Park', 41.9214, -87.6513],
  ['Lakeview', 41.9400, -87.6530],
  ['Wrigleyville', 41.9480, -87.6560],
  ['Uptown', 41.9660, -87.6530],
  ['Edgewater', 41.9830, -87.6600],
  ['Rogers Park', 42.0080, -87.6670],
  ['West Ridge', 41.9990, -87.6920],
  ['Lincoln Square', 41.9680, -87.6890],
  ['Ravenswood', 41.9690, -87.6740],
  ['North Center', 41.9540, -87.6790],
  ['Roscoe Village', 41.9430, -87.6790],
  ['Bucktown', 41.9190, -87.6790],
  ['Wicker Park', 41.9080, -87.6770],
  ['Logan Square', 41.9230, -87.7090],
  ['Humboldt Park', 41.9020, -87.7220],
  ['Ukrainian Village', 41.8990, -87.6860],
  ['West Town', 41.8960, -87.6730],
  ['Fulton Market', 41.8860, -87.6500],
  ['West Loop', 41.8820, -87.6440],
  ['Greektown', 41.8780, -87.6470],
  ['Little Italy', 41.8690, -87.6560],
  ['Pilsen', 41.8560, -87.6560],
  ['Chinatown', 41.8520, -87.6320],
  ['South Loop', 41.8670, -87.6270],
  ['Bridgeport', 41.8380, -87.6510],
  ['Bronzeville', 41.8230, -87.6180],
  ['Hyde Park', 41.7940, -87.5910],
  ['Kenwood', 41.8090, -87.5960],
  ['Woodlawn', 41.7790, -87.5990],
  ['South Shore', 41.7610, -87.5750],
  ['Chatham', 41.7400, -87.6130],
  ['Englewood', 41.7790, -87.6450],
  ['Beverly', 41.7180, -87.6720],
  ['Morgan Park', 41.6900, -87.6680],
  ['Pullman', 41.6930, -87.6090],
  ['Hegewisch', 41.6540, -87.5470],
  ['Mount Greenwood', 41.6980, -87.7090],
  ['Back of the Yards', 41.8070, -87.6660],
  ['Brighton Park', 41.8190, -87.6990],
  ['McKinley Park', 41.8310, -87.6730],
  ['Little Village', 41.8440, -87.7120],
  ['North Lawndale', 41.8600, -87.7180],
  ['Garfield Park', 41.8810, -87.7220],
  ['Austin', 41.8940, -87.7650],
  ['Belmont Cragin', 41.9310, -87.7680],
  ['Portage Park', 41.9580, -87.7650],
  ['Irving Park', 41.9530, -87.7360],
  ['Avondale', 41.9390, -87.7110],
  ['Albany Park', 41.9680, -87.7240],
  ['Jefferson Park', 41.9700, -87.7600],
  ['Norwood Park', 41.9850, -87.8000],
  ['Edison Park', 42.0080, -87.8140],
  ['Dunning', 41.9530, -87.7960],
  ['Montclare', 41.9290, -87.8000],
  ['Garfield Ridge', 41.7940, -87.7700],
  ['West Lawn', 41.7730, -87.7220],
  ['Gage Park', 41.7950, -87.6960],
  ['Archer Heights', 41.8110, -87.7260],
  ['Evanston', 42.0450, -87.6880],
  ['Skokie', 42.0320, -87.7330],
  ['Lincolnwood', 42.0040, -87.7300],
  ['Wilmette', 42.0720, -87.7230],
  ['Winnetka', 42.1080, -87.7360],
  ['Glenview', 42.0700, -87.7880],
  ['Northbrook', 42.1280, -87.8290],
  ['Highland Park', 42.1820, -87.8000],
  ['Deerfield', 42.1710, -87.8450],
  ['Niles', 42.0190, -87.8030],
  ['Morton Grove', 42.0410, -87.7830],
  ['Park Ridge', 42.0110, -87.8410],
  ['Des Plaines', 42.0330, -87.8830],
  ['Mount Prospect', 42.0660, -87.9370],
  ['Arlington Heights', 42.0880, -87.9810],
  ['Palatine', 42.1100, -88.0340],
  ['Wheeling', 42.1390, -87.9290],
  ['Buffalo Grove', 42.1660, -87.9630],
  ['Schaumburg', 42.0330, -88.0830],
  ['Hoffman Estates', 42.0630, -88.1230],
  ['Elk Grove Village', 42.0040, -87.9700],
  ['Rosemont', 41.9950, -87.8840],
  ['Franklin Park', 41.9310, -87.8650],
  ['Elmwood Park', 41.9210, -87.8090],
  ['Oak Park', 41.8850, -87.7850],
  ['River Forest', 41.8980, -87.8140],
  ['Forest Park', 41.8790, -87.8140],
  ['Cicero', 41.8450, -87.7540],
  ['Berwyn', 41.8500, -87.7930],
  ['Brookfield', 41.8240, -87.8510],
  ['La Grange', 41.8050, -87.8690],
  ['Oak Brook', 41.8400, -87.9530],
  ['Elmhurst', 41.8990, -87.9400],
  ['Villa Park', 41.8890, -87.9780],
  ['Lombard', 41.8800, -88.0070],
  ['Glen Ellyn', 41.8770, -88.0670],
  ['Wheaton', 41.8660, -88.1070],
  ['Downers Grove', 41.8080, -88.0110],
  ['Westmont', 41.7950, -87.9760],
  ['Hinsdale', 41.8000, -87.9370],
  ['Naperville', 41.7500, -88.1530],
  ['Lisle', 41.8010, -88.0750],
  ['Aurora', 41.7600, -88.3200],
  ['Bolingbrook', 41.6990, -88.0680],
  ['Woodridge', 41.7470, -88.0500],
  ['Darien', 41.7520, -87.9740],
  ['Burbank', 41.7340, -87.7790],
  ['Oak Lawn', 41.7190, -87.7480],
  ['Evergreen Park', 41.7200, -87.7020],
  ['Orland Park', 41.6300, -87.8540],
  ['Tinley Park', 41.5730, -87.7930],
  ['Blue Island', 41.6570, -87.6800],
  ['Homewood', 41.5570, -87.6660],
  ['Calumet City', 41.6160, -87.5290],
  ['Lansing', 41.5650, -87.5390],
  ['Joliet', 41.5250, -88.0820],
  ['Lemont', 41.6730, -88.0010],
];

const slug = (name) => name.toLowerCase().replace(/\s+/g, '-');

export const sampleStores = () =>
  AREAS.map(([area, lat, lon]) => ({
    id: slug(area),
    name: `Brightfork ${area}`,
    area,
    lat,
    lon,
    open: true,
    managerAccountId: null,
  }));

/** Small repeatable generator, so every demo starts from the same data. */
function seeded(seed) {
  let state = seed;
  return () => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return state / 2147483648;
  };
}

const LEVELS = {
  stock: { minimum: 6, extra: 14 },
  equipment: { minimum: 1, extra: 1.6 },
  staff: { minimum: 2, extra: 1.8 },
  orders: { minimum: 10, extra: 30 },
};

export function sampleStock(stores = sampleStores()) {
  const random = seeded(40);
  return stores.map((store) => ({
    storeId: store.id,
    items: Object.fromEntries(
      CATALOGUE.map((item) => {
        const { minimum, extra } = LEVELS[item.kind];
        const batch =
          item.kind === 'stock'
            ? `${item.key.slice(0, 2).toUpperCase()}-${200 + Math.floor(random() * 4)}`
            : null;
        const quantity = minimum + Math.floor(random() * (extra + 1));
        return [item.key, { quantity, minimum, reserved: 0, batch }];
      }),
    ),
  }));
}

/** Invented service dates, so the calendar shows machines in every state. */
export function sampleServices(now) {
  return sampleStores().flatMap(({ id }, i) =>
    ['fryer', 'grill'].map((machine, m) => ({
      id: `${id}.${machine}`, storeId: id, machine, history: [], updatedAt: now,
      // Most machines are fine. A few are due soon or late.
      lastAt: now - (5 + ((i * 7 + m * 31) % 68) + (i % 23 === 0 ? 45 : 0)) * 86_400_000,
    })),
  );
}
