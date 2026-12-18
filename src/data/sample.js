import { CATALOGUE } from '../domain/catalogue.js';

/**
 * Sample network for demos: 40 fictional Quinckle Food Store locations.
 * Coordinates are approximate area centres in Pune, not real store addresses.
 */
const AREAS = [
  ['Kothrud', 18.5074, 73.8077],
  ['Baner', 18.5590, 73.7868],
  ['Aundh', 18.5580, 73.8075],
  ['Pashan', 18.5410, 73.7930],
  ['Wakad', 18.5990, 73.7620],
  ['Hinjewadi', 18.5913, 73.7389],
  ['Bavdhan', 18.5150, 73.7800],
  ['Warje', 18.4830, 73.8000],
  ['Karve Nagar', 18.4890, 73.8200],
  ['Deccan', 18.5167, 73.8410],
  ['Shivajinagar', 18.5308, 73.8475],
  ['Swargate', 18.5018, 73.8636],
  ['Camp', 18.5130, 73.8790],
  ['Koregaon Park', 18.5362, 73.8940],
  ['Kalyani Nagar', 18.5480, 73.9020],
  ['Viman Nagar', 18.5679, 73.9143],
  ['Kharadi', 18.5510, 73.9470],
  ['Hadapsar', 18.5010, 73.9260],
  ['Magarpatta', 18.5150, 73.9290],
  ['Mundhwa', 18.5330, 73.9290],
  ['Katraj', 18.4530, 73.8580],
  ['Bibwewadi', 18.4780, 73.8640],
  ['Dhankawadi', 18.4650, 73.8530],
  ['Sinhagad Road', 18.4800, 73.8260],
  ['Kondhwa', 18.4690, 73.8900],
  ['Undri', 18.4560, 73.9150],
  ['NIBM Road', 18.4760, 73.9010],
  ['Wanowrie', 18.4900, 73.9000],
  ['Yerawada', 18.5520, 73.8800],
  ['Vishrantwadi', 18.5720, 73.8790],
  ['Dhanori', 18.5970, 73.8950],
  ['Lohegaon', 18.5960, 73.9180],
  ['Wagholi', 18.5800, 73.9800],
  ['Pimpri', 18.6270, 73.8010],
  ['Chinchwad', 18.6440, 73.7890],
  ['Pimple Saudagar', 18.5980, 73.7980],
  ['Pimple Nilakh', 18.5790, 73.7880],
  ['Bhosari', 18.6210, 73.8500],
  ['Nigdi', 18.6510, 73.7690],
  ['Ravet', 18.6480, 73.7440],
];

const slug = (name) => name.toLowerCase().replace(/\s+/g, '-');

export const sampleStores = () =>
  AREAS.map(([area, lat, lon]) => ({
    id: slug(area),
    name: `Quinckle ${area}`,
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
