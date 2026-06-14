// Catalog loader - loads real product data from catalog-final.json
// Falls back to built-in catalog if file doesn't exist
import type { Category, Diet, Product } from '../src/core/types';
import { CATEGORIES } from '../src/core/types';
import { readFileSync } from 'fs';
import { join } from 'path';

// Which mission need-slots a product of a given category can fill (§5.2).
const CATEGORY_SLOTS: Record<Category, string[]> = {
  popcorn: ['movie_night.snack_main', 'house_party.snack_main', 'exam_week.snack_main'],
  chips: [
    'movie_night.snack_secondary',
    'movie_night.snack_main',
    'house_party.snack_secondary',
    'house_party.snack_main',
    'exam_week.snack_main',
  ],
  namkeen: [
    'movie_night.snack_secondary',
    'house_party.snack_secondary',
    'exam_week.snack_main',
    'movie_night.snack_main',
  ],
  biscuits: ['movie_night.snack_secondary', 'exam_week.snack_main'],
  chocolate: ['movie_night.dessert', 'house_party.dessert', 'guest_dinner.dessert'],
  ice_cream: ['movie_night.dessert', 'house_party.dessert', 'guest_dinner.dessert'],
  dessert: ['movie_night.dessert', 'house_party.dessert', 'guest_dinner.dessert'],
  soft_drink: ['movie_night.beverage', 'house_party.beverage', 'guest_dinner.beverage'],
  juice: [
    'movie_night.beverage',
    'house_party.beverage',
    'guest_dinner.beverage',
    'fever_care.hydration',
  ],
  water: ['fever_care.hydration'],
  disposables: ['movie_night.disposables', 'house_party.disposables'],
  ice: ['house_party.ice'],
  bread: ['breakfast_essentials.bread_or_base'],
  milk: ['breakfast_essentials.dairy', 'guest_dinner.dairy'],
  curd: ['breakfast_essentials.dairy', 'guest_dinner.dairy'],
  paneer: ['guest_dinner.dairy'],
  cheese: ['breakfast_essentials.dairy'],
  butter: ['breakfast_essentials.dairy', 'breakfast_essentials.spread'],
  spread: ['breakfast_essentials.spread'],
  fruit: ['breakfast_essentials.fruit'],
  coffee: ['breakfast_essentials.beverage_hot', 'exam_week.beverage_hot'],
  tea: ['breakfast_essentials.beverage_hot', 'exam_week.beverage_hot'],
  noodles: ['exam_week.instant_food', 'fever_care.light_food'],
  pasta: ['exam_week.instant_food'],
  soup: ['exam_week.instant_food', 'fever_care.light_food'],
  rice: ['guest_dinner.staple_main'],
  atta: ['guest_dinner.staple_main'],
  vegetable: ['guest_dinner.vegetable'],
  thermometer: ['fever_care.thermometer'],
  ors: ['fever_care.hydration'],
  tissues: ['fever_care.tissues'],
  sanitizer: ['fever_care.sanitizer'],
  stationery: ['exam_week.stationery'],
  oil: [],
  eggs: [],
  dryfruit: [],
  toothpaste: [],
  soap: [],
  shampoo: [],
  handwash: [],
  detergent: [],
  cleaner: [],
};

const VEG: Diet[] = ['vegetarian'];
const VEGAN: Diet[] = ['vegetarian', 'vegan'];
const NONVEG: Diet[] = ['eggetarian', 'non_vegetarian'];

interface AnchorSpec {
  id: string;
  name: string;
  category: Category;
  brand: string;
  price_inr: number;
  unit_size: string;
  pack_units: number;
  perishable: boolean;
  diet_tags: Diet[];
  allergen_tags: string[];
  rating: number;
  complaint_rate: number;
  stock_at_store?: number;
  expiry_offset_days?: number; // relative to seed_now; sets expiry_date
  extra_slots?: string[];
}

// Anchor products — fixed ids, hand-tuned so the golden movie-night basket and
// fixtures are stable. Movie-night anchors carry the lowest complaint_rate in
// their slots so the deterministic solver always selects them.
export const ANCHORS: AnchorSpec[] = [
  // --- Brand-locked categories -------------------------------------------
  {
    id: 'p-milk-amul-taaza-1l',
    name: 'Amul Taaza Toned Milk 1L',
    category: 'milk',
    brand: 'Amul Taaza',
    price_inr: 72,
    unit_size: '1 L',
    pack_units: 1.0,
    perishable: true,
    diet_tags: VEG,
    allergen_tags: ['milk'],
    rating: 4.5,
    complaint_rate: 0.01,
    expiry_offset_days: 6,
  },
  {
    id: 'p-milk-mother-dairy-1l',
    name: 'Mother Dairy Toned Milk 1L',
    category: 'milk',
    brand: 'Mother Dairy',
    price_inr: 70,
    unit_size: '1 L',
    pack_units: 1.0,
    perishable: true,
    diet_tags: VEG,
    allergen_tags: ['milk'],
    rating: 4.3,
    complaint_rate: 0.02,
    expiry_offset_days: 6,
  },
  {
    id: 'p-milk-nandini-1l',
    name: 'Nandini Goodlife Milk 1L',
    category: 'milk',
    brand: 'Nandini',
    price_inr: 68,
    unit_size: '1 L',
    pack_units: 1.0,
    perishable: true,
    diet_tags: VEG,
    allergen_tags: ['milk'],
    rating: 4.2,
    complaint_rate: 0.03,
    expiry_offset_days: 6,
  },
  {
    id: 'p-toothpaste-colgate-100g',
    name: 'Colgate Strong Teeth 100g',
    category: 'toothpaste' as Category,
    brand: 'Colgate',
    price_inr: 95,
    unit_size: '100 g',
    pack_units: 1.0,
    perishable: false,
    diet_tags: VEGAN,
    allergen_tags: [],
    rating: 4.4,
    complaint_rate: 0.02,
  },
  {
    id: 'p-toothpaste-pepsodent-100g',
    name: 'Pepsodent Germicheck 100g',
    category: 'toothpaste' as Category,
    brand: 'Pepsodent',
    price_inr: 85,
    unit_size: '100 g',
    pack_units: 1.0,
    perishable: false,
    diet_tags: VEGAN,
    allergen_tags: [],
    rating: 4.2,
    complaint_rate: 0.03,
  },
  // --- Stale-feedback demo bread (avoid-rule target) ----------------------
  {
    id: 'p-bread-harvest-gold-400g',
    name: 'Harvest Gold White Bread 400g',
    category: 'bread',
    brand: 'Harvest Gold',
    price_inr: 45,
    unit_size: '400 g',
    pack_units: 1.0,
    perishable: true,
    diet_tags: VEG,
    allergen_tags: ['gluten'],
    rating: 4.0,
    complaint_rate: 0.04,
    expiry_offset_days: 4,
  },
  {
    id: 'p-bread-britannia-400g',
    name: 'Britannia Whole Wheat Bread 400g',
    category: 'bread',
    brand: 'Britannia',
    price_inr: 50,
    unit_size: '400 g',
    pack_units: 1.0,
    perishable: true,
    diet_tags: VEG,
    allergen_tags: ['gluten'],
    rating: 4.3,
    complaint_rate: 0.02,
    expiry_offset_days: 5,
  },
  // --- Cadence staples (history anchors) ----------------------------------
  {
    id: 'p-atta-aashirvaad-5kg',
    name: 'Aashirvaad Whole Wheat Atta 5kg',
    category: 'atta',
    brand: 'Aashirvaad',
    price_inr: 280,
    unit_size: '5 kg',
    pack_units: 1.0,
    perishable: false,
    diet_tags: VEGAN,
    allergen_tags: ['gluten'],
    rating: 4.5,
    complaint_rate: 0.01,
  },
  {
    id: 'p-detergent-surf-excel-1kg',
    name: 'Surf Excel Easy Wash 1kg',
    category: 'detergent',
    brand: 'Surf Excel',
    price_inr: 130,
    unit_size: '1 kg',
    pack_units: 1.0,
    perishable: false,
    diet_tags: VEGAN,
    allergen_tags: [],
    rating: 4.4,
    complaint_rate: 0.02,
  },
  {
    id: 'p-coffee-nescafe-100g',
    name: 'Nescafé Classic 100g',
    category: 'coffee',
    brand: 'Nescafé',
    price_inr: 290,
    unit_size: '100 g',
    pack_units: 1.0,
    perishable: false,
    diet_tags: VEGAN,
    allergen_tags: [],
    rating: 4.5,
    complaint_rate: 0.01,
  },
  // --- Biryani reel coverage (pantry-stocked items) -----------------------
  {
    id: 'p-rice-india-gate-basmati-5kg',
    name: 'India Gate Basmati Rice 5kg',
    category: 'rice',
    brand: 'India Gate',
    price_inr: 520,
    unit_size: '5 kg',
    pack_units: 1.0,
    perishable: false,
    diet_tags: VEGAN,
    allergen_tags: [],
    rating: 4.6,
    complaint_rate: 0.01,
  },
  {
    id: 'p-oil-amul-ghee-1l',
    name: 'Amul Pure Ghee 1L',
    category: 'oil',
    brand: 'Amul',
    price_inr: 610,
    unit_size: '1 L',
    pack_units: 1.0,
    perishable: false,
    diet_tags: VEG,
    allergen_tags: ['milk'],
    rating: 4.6,
    complaint_rate: 0.01,
    extra_slots: [],
  },
  {
    id: 'p-curd-amul-400g',
    name: 'Amul Masti Dahi 400g',
    category: 'curd',
    brand: 'Amul',
    price_inr: 40,
    unit_size: '400 g',
    pack_units: 1.0,
    perishable: true,
    diet_tags: VEG,
    allergen_tags: ['milk'],
    rating: 4.3,
    complaint_rate: 0.02,
    expiry_offset_days: 8,
  },
  {
    id: 'p-paneer-amul-200g',
    name: 'Amul Malai Paneer 200g',
    category: 'paneer',
    brand: 'Amul',
    price_inr: 95,
    unit_size: '200 g',
    pack_units: 1.0,
    perishable: true,
    diet_tags: VEG,
    allergen_tags: ['milk'],
    rating: 4.4,
    complaint_rate: 0.02,
    expiry_offset_days: 10,
  },
  {
    id: 'p-vegetable-onion-1kg',
    name: 'Fresh Onion 1kg',
    category: 'vegetable',
    brand: 'Local Farm',
    price_inr: 40,
    unit_size: '1 kg',
    pack_units: 2.0,
    perishable: true,
    diet_tags: VEGAN,
    allergen_tags: [],
    rating: 4.0,
    complaint_rate: 0.03,
    expiry_offset_days: 12,
  },
  {
    id: 'p-vegetable-potato-1kg',
    name: 'Fresh Potato 1kg',
    category: 'vegetable',
    brand: 'Local Farm',
    price_inr: 35,
    unit_size: '1 kg',
    pack_units: 2.0,
    perishable: true,
    diet_tags: VEGAN,
    allergen_tags: [],
    rating: 4.0,
    complaint_rate: 0.03,
    expiry_offset_days: 14,
  },
  {
    id: 'p-vegetable-tomato-1kg',
    name: 'Fresh Tomato 1kg',
    category: 'vegetable',
    brand: 'Local Farm',
    price_inr: 50,
    unit_size: '1 kg',
    pack_units: 1.0,
    perishable: true,
    diet_tags: VEGAN,
    allergen_tags: [],
    rating: 3.9,
    complaint_rate: 0.04,
    expiry_offset_days: 8,
  },
  {
    id: 'p-spread-ginger-garlic-paste-200g',
    name: 'Dabur Hommade Ginger Garlic Paste 200g',
    category: 'spread',
    brand: 'Dabur Hommade',
    price_inr: 75,
    unit_size: '200 g',
    pack_units: 1.0,
    perishable: false,
    diet_tags: VEGAN,
    allergen_tags: [],
    rating: 4.1,
    complaint_rate: 0.03,
  },
  {
    id: 'p-spread-everest-biryani-masala-50g',
    name: 'Everest Biryani Masala 50g',
    category: 'spread',
    brand: 'Everest',
    price_inr: 65,
    unit_size: '50 g',
    pack_units: 1.0,
    perishable: false,
    diet_tags: VEGAN,
    allergen_tags: [],
    rating: 4.4,
    complaint_rate: 0.02,
  },
  {
    id: 'p-vegetable-mint-100g',
    name: 'Fresh Mint Leaves 100g',
    category: 'vegetable',
    brand: 'Local Farm',
    price_inr: 20,
    unit_size: '100 g',
    pack_units: 1.0,
    perishable: true,
    diet_tags: VEGAN,
    allergen_tags: [],
    rating: 3.8,
    complaint_rate: 0.04,
    expiry_offset_days: 5,
  },
  {
    id: 'p-vegetable-coriander-100g',
    name: 'Fresh Coriander Leaves 100g',
    category: 'vegetable',
    brand: 'Local Farm',
    price_inr: 20,
    unit_size: '100 g',
    pack_units: 1.0,
    perishable: true,
    diet_tags: VEGAN,
    allergen_tags: [],
    rating: 3.8,
    complaint_rate: 0.04,
    expiry_offset_days: 5,
  },
  // --- Movie-night golden anchors (best utility in their slots) -----------
  {
    id: 'p-popcorn-act2-butter-90g',
    name: 'Act II Butter Popcorn 90g',
    category: 'popcorn',
    brand: 'Act II',
    price_inr: 90,
    unit_size: '90 g',
    pack_units: 1.0,
    perishable: false,
    diet_tags: VEG,
    allergen_tags: ['milk'],
    rating: 4.5,
    // Lowest complaint in the snack_main slot so the deterministic solver
    // always picks popcorn for snack_main (vs the cheaper Lay's anchor).
    complaint_rate: 0.005,
  },
  {
    id: 'p-soft_drink-coca-cola-2l',
    name: 'Coca-Cola 2L',
    category: 'soft_drink',
    brand: 'Coca-Cola',
    price_inr: 95,
    unit_size: '2 L',
    pack_units: 1.0,
    perishable: false,
    diet_tags: VEGAN,
    allergen_tags: [],
    rating: 4.4,
    complaint_rate: 0.01,
  },
  {
    id: 'p-chips-lays-classic-90g',
    name: "Lay's Classic Salted 90g",
    category: 'chips',
    brand: "Lay's",
    price_inr: 50,
    unit_size: '90 g',
    pack_units: 1.0,
    perishable: false,
    diet_tags: VEG,
    allergen_tags: [],
    rating: 4.3,
    complaint_rate: 0.01,
  },
  {
    id: 'p-ice_cream-amul-vanilla-1l',
    name: 'Amul Vanilla Ice Cream Tub 1L',
    category: 'ice_cream',
    brand: 'Amul',
    price_inr: 140,
    unit_size: '1 L',
    pack_units: 1.0,
    perishable: true,
    diet_tags: VEG,
    allergen_tags: ['milk'],
    rating: 4.5,
    complaint_rate: 0.01,
    expiry_offset_days: 90,
  },
  {
    id: 'p-disposables-ecoplates-6pk',
    name: 'EcoPlates Paper Plates 6-pack',
    category: 'disposables',
    brand: 'EcoPlates',
    price_inr: 60,
    unit_size: '6 pcs',
    pack_units: 1.0,
    perishable: false,
    diet_tags: VEGAN,
    allergen_tags: [],
    rating: 4.0,
    // Best (lowest complaint) in the disposables slot, so it's the line the
    // movie-night budget repair drops — a clean, named item in the UI message.
    complaint_rate: 0.02,
  },
  // --- Peanut-allergen SKUs (must be filtered for this household) ---------
  {
    id: 'p-namkeen-haldiram-peanut-sev-200g',
    name: 'Haldiram Peanut Sev 200g',
    category: 'namkeen',
    brand: 'Haldiram',
    price_inr: 55,
    unit_size: '200 g',
    pack_units: 1.0,
    perishable: false,
    diet_tags: VEG,
    allergen_tags: ['peanut'],
    rating: 4.2,
    complaint_rate: 0.02,
  },
  {
    id: 'p-spread-sundrop-peanut-butter-400g',
    name: 'Sundrop Peanut Butter 400g',
    category: 'spread',
    brand: 'Sundrop',
    price_inr: 220,
    unit_size: '400 g',
    pack_units: 1.0,
    perishable: false,
    diet_tags: VEG,
    allergen_tags: ['peanut'],
    rating: 4.3,
    complaint_rate: 0.02,
  },
  {
    id: 'p-chocolate-snickers-peanut-50g',
    name: 'Snickers Peanut Chocolate 50g',
    category: 'chocolate',
    brand: 'Snickers',
    price_inr: 40,
    unit_size: '50 g',
    pack_units: 1.0,
    perishable: false,
    diet_tags: VEG,
    allergen_tags: ['peanut', 'milk'],
    rating: 4.4,
    complaint_rate: 0.02,
  },
  {
    id: 'p-dryfruit-roasted-peanuts-500g',
    name: 'Roasted Salted Peanuts 500g',
    category: 'dryfruit',
    brand: 'Nutty Co',
    price_inr: 110,
    unit_size: '500 g',
    pack_units: 1.0,
    perishable: false,
    diet_tags: VEGAN,
    allergen_tags: ['peanut'],
    rating: 4.1,
    complaint_rate: 0.03,
  },
  // --- Near-expiry perishable (freshness exclusion test) ------------------
  {
    id: 'p-paneer-fresh-near-expiry-200g',
    name: 'FreshDay Paneer 200g (clearance)',
    category: 'paneer',
    brand: 'FreshDay',
    price_inr: 70,
    unit_size: '200 g',
    pack_units: 1.0,
    perishable: true,
    diet_tags: VEG,
    allergen_tags: ['milk'],
    rating: 3.9,
    complaint_rate: 0.05,
    expiry_offset_days: 1,
  },
  // --- Fever-care common-care items ---------------------------------------
  {
    id: 'p-thermometer-dr-trust-digital',
    name: 'Dr Trust Digital Thermometer',
    category: 'thermometer',
    brand: 'Dr Trust',
    price_inr: 199,
    unit_size: '1 pc',
    pack_units: 1.0,
    perishable: false,
    diet_tags: VEGAN,
    allergen_tags: [],
    rating: 4.3,
    complaint_rate: 0.02,
  },
  {
    id: 'p-ors-electral-200ml',
    name: 'Electral ORS Liquid 200ml',
    category: 'ors',
    brand: 'Electral',
    price_inr: 30,
    unit_size: '200 ml',
    pack_units: 1.0,
    perishable: false,
    diet_tags: VEGAN,
    allergen_tags: [],
    rating: 4.4,
    complaint_rate: 0.01,
  },
  {
    id: 'p-tissues-origami-100pull',
    name: 'Origami Facial Tissues 100-pull',
    category: 'tissues',
    brand: 'Origami',
    price_inr: 65,
    unit_size: '100 pulls',
    pack_units: 1.0,
    perishable: false,
    diet_tags: VEGAN,
    allergen_tags: [],
    rating: 4.2,
    complaint_rate: 0.02,
  },
  {
    id: 'p-sanitizer-dettol-200ml',
    name: 'Dettol Hand Sanitizer 200ml',
    category: 'sanitizer',
    brand: 'Dettol',
    price_inr: 99,
    unit_size: '200 ml',
    pack_units: 1.0,
    perishable: false,
    diet_tags: VEGAN,
    allergen_tags: [],
    rating: 4.3,
    complaint_rate: 0.02,
  },
  {
    id: 'p-soup-knorr-tomato-soup',
    name: 'Knorr Classic Veg Soup 53g',
    category: 'soup',
    brand: 'Knorr',
    price_inr: 55,
    unit_size: '53 g',
    pack_units: 1.0,
    perishable: false,
    diet_tags: VEG,
    allergen_tags: [],
    rating: 4.2,
    complaint_rate: 0.02,
  },
  // --- Exam-week stationery + instant food --------------------------------
  {
    id: 'p-stationery-classmate-notebook',
    name: 'Classmate Notebook 200 pages',
    category: 'stationery',
    brand: 'Classmate',
    price_inr: 75,
    unit_size: '1 pc',
    pack_units: 1.0,
    perishable: false,
    diet_tags: VEGAN,
    allergen_tags: [],
    rating: 4.4,
    complaint_rate: 0.01,
  },
  {
    id: 'p-noodles-maggi-2min-280g',
    name: 'Maggi 2-Minute Noodles 4-pack',
    category: 'noodles',
    brand: 'Maggi',
    price_inr: 56,
    unit_size: '280 g',
    pack_units: 1.0,
    perishable: false,
    diet_tags: VEG,
    allergen_tags: ['gluten'],
    rating: 4.5,
    complaint_rate: 0.01,
  },
  {
    id: 'p-tea-tata-gold-250g',
    name: 'Tata Tea Gold 250g',
    category: 'tea',
    brand: 'Tata Tea',
    price_inr: 150,
    unit_size: '250 g',
    pack_units: 1.0,
    perishable: false,
    diet_tags: VEGAN,
    allergen_tags: [],
    rating: 4.4,
    complaint_rate: 0.02,
  },
  // --- Breakfast spread + fruit -------------------------------------------
  {
    id: 'p-spread-kissan-mixed-fruit-jam-500g',
    name: 'Kissan Mixed Fruit Jam 500g',
    category: 'spread',
    brand: 'Kissan',
    price_inr: 145,
    unit_size: '500 g',
    pack_units: 1.0,
    perishable: false,
    diet_tags: VEGAN,
    allergen_tags: [],
    rating: 4.3,
    complaint_rate: 0.02,
  },
  {
    id: 'p-fruit-banana-6pc',
    name: 'Fresh Banana 6 pcs',
    category: 'fruit',
    brand: 'Local Farm',
    price_inr: 40,
    unit_size: '6 pcs',
    pack_units: 1.0,
    perishable: true,
    diet_tags: VEGAN,
    allergen_tags: [],
    rating: 4.1,
    complaint_rate: 0.03,
    expiry_offset_days: 6,
  },
  {
    id: 'p-butter-amul-100g',
    name: 'Amul Butter 100g',
    category: 'butter',
    brand: 'Amul',
    price_inr: 56,
    unit_size: '100 g',
    pack_units: 1.0,
    perishable: true,
    diet_tags: VEG,
    allergen_tags: ['milk'],
    rating: 4.5,
    complaint_rate: 0.01,
    expiry_offset_days: 60,
  },
];

// Brand pools for filler generation per category.
const FILLER_BRANDS: Partial<Record<Category, string[]>> = {
  milk: ['Heritage', 'Gokul', 'Verka', 'Sudha'],
  bread: ['Modern', 'English Oven', 'The Health Factory'],
  atta: ['Pillsbury', 'Fortune', 'Annapurna', 'Patanjali'],
  rice: ['Daawat', 'Kohinoor', 'Fortune', 'Lal Qilla'],
  oil: ['Fortune', 'Saffola', 'Sundrop', 'Dhara', 'Gold Winner'],
  butter: ['Britannia', 'Mother Dairy', 'Nutralite'],
  cheese: ['Amul', 'Britannia', 'Go', 'Mozzarella Co'],
  curd: ['Mother Dairy', 'Nestlé', 'Heritage', 'Milky Mist'],
  paneer: ['Mother Dairy', 'Milky Mist', 'Gowardhan'],
  spread: ['Hershey’s', 'Nutella', 'Funfoods', 'Tops'],
  eggs: ['Eggoz', 'Keggfarms', 'Farm Fresh'],
  chips: ['Bingo', 'Pringles', 'Uncle Chipps', 'Doritos', 'Too Yumm'],
  namkeen: ['Bikaji', 'Bikano', 'Lehar', 'Balaji'],
  biscuits: ['Parle', 'Britannia', 'Sunfeast', 'Unibic', 'Oreo'],
  chocolate: ['Cadbury', 'Nestlé', 'Amul', 'Lindt', 'Ferrero'],
  popcorn: ['4700BC', 'Cornitos', 'Mr Makhana'],
  dryfruit: ['Happilo', 'Nutraj', 'Vedaka', 'True Elements'],
  soft_drink: ['Pepsi', 'Sprite', 'Thums Up', 'Mirinda', 'Limca'],
  juice: ['Real', 'Tropicana', 'Paper Boat', 'B Natural'],
  water: ['Bisleri', 'Kinley', 'Aquafina', 'Bailley'],
  coffee: ['Bru', 'Tata Coffee', 'Continental', 'Davidoff'],
  tea: ['Red Label', 'Taj Mahal', 'Society', 'Wagh Bakri'],
  noodles: ['Yippee', 'Top Ramen', 'Ching’s', 'Wai Wai'],
  pasta: ['Sunfeast', 'Bambino', 'Del Monte', 'Borges'],
  soup: ['Maggi', 'Ching’s', 'Knorr', 'Wingreens'],
  ice_cream: ['Kwality Walls', 'Mother Dairy', 'Havmor', 'Vadilal', 'NIC'],
  dessert: ['Bikano', 'Haldiram', 'Mithai Co', 'Gits'],
  fruit: ['Local Farm', 'Fresho', 'Farmley'],
  vegetable: ['Local Farm', 'Fresho', 'Green Harvest'],
  toothpaste: ['Closeup', 'Sensodyne', 'Dabur Red', 'Patanjali'],
  soap: ['Dove', 'Lux', 'Lifebuoy', 'Santoor', 'Pears'],
  shampoo: ['Head & Shoulders', 'Clinic Plus', 'Dove', 'Pantene'],
  sanitizer: ['Lifebuoy', 'Savlon', 'Himalaya'],
  handwash: ['Dettol', 'Lifebuoy', 'Savlon', 'Godrej'],
  detergent: ['Ariel', 'Tide', 'Ghadi', 'Rin', 'Wheel'],
  cleaner: ['Lizol', 'Harpic', 'Domex', 'Colin'],
  tissues: ['Premier', 'Beco', 'Solimo'],
  disposables: ['Hotpack', 'Dispowill', 'Freshee'],
  ice: ['IceBox', 'CoolCubes'],
  thermometer: ['Omron', 'Hicks', 'AccuSure'],
  ors: ['ORSL', 'Prolyte', 'Enerzal'],
  stationery: ['Camlin', 'Nataraj', 'Cello', 'Faber-Castell'],
};

const UNIT_TEMPLATES: Partial<Record<Category, Array<{ unit: string; mult: number }>>> = {
  milk: [{ unit: '500 ml', mult: 0.5 }, { unit: '1 L', mult: 1 }],
  bread: [{ unit: '400 g', mult: 1 }, { unit: '700 g', mult: 1.75 }],
  atta: [{ unit: '1 kg', mult: 0.2 }, { unit: '5 kg', mult: 1 }],
  rice: [{ unit: '1 kg', mult: 0.2 }, { unit: '5 kg', mult: 1 }],
  oil: [{ unit: '1 L', mult: 1 }, { unit: '5 L', mult: 5 }],
  chips: [{ unit: '52 g', mult: 0.6 }, { unit: '90 g', mult: 1 }],
  namkeen: [{ unit: '200 g', mult: 1 }, { unit: '400 g', mult: 2 }],
  soft_drink: [{ unit: '750 ml', mult: 0.4 }, { unit: '2 L', mult: 1 }],
  juice: [{ unit: '1 L', mult: 1 }],
  ice_cream: [{ unit: '700 ml', mult: 0.7 }, { unit: '1 L', mult: 1 }],
};

function slug(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

// Base price per category (₹) for filler; varied deterministically by index.
const BASE_PRICE: Record<Category, number> = {
  milk: 68, bread: 48, atta: 270, rice: 480, oil: 180, butter: 54, cheese: 120,
  curd: 38, paneer: 90, spread: 130, eggs: 75, chips: 48, namkeen: 52,
  biscuits: 35, chocolate: 80, popcorn: 85, dryfruit: 250, soft_drink: 90,
  juice: 110, water: 20, coffee: 280, tea: 140, noodles: 56, pasta: 95,
  soup: 55, ice_cream: 130, dessert: 150, fruit: 60, vegetable: 45,
  toothpaste: 85, soap: 45, shampoo: 180, sanitizer: 95, handwash: 90,
  detergent: 120, cleaner: 95, tissues: 60, disposables: 65, ice: 50,
  thermometer: 210, ors: 28, stationery: 70,
};

function dietFor(category: Category): Diet[] {
  if (category === 'eggs') return NONVEG;
  const veganCats: Category[] = [
    'atta', 'rice', 'oil', 'spread', 'chips', 'namkeen', 'dryfruit',
    'soft_drink', 'juice', 'water', 'coffee', 'tea', 'noodles', 'pasta',
    'fruit', 'vegetable', 'toothpaste', 'soap', 'shampoo', 'sanitizer',
    'handwash', 'detergent', 'cleaner', 'tissues', 'disposables', 'ice',
    'thermometer', 'ors', 'stationery',
  ];
  return veganCats.includes(category) ? VEGAN : VEG;
}

function allergensFor(category: Category): string[] {
  if (category === 'milk' || category === 'curd' || category === 'paneer' ||
      category === 'cheese' || category === 'butter' || category === 'ice_cream') {
    return ['milk'];
  }
  if (category === 'bread' || category === 'noodles' || category === 'pasta' ||
      category === 'biscuits') {
    return ['gluten'];
  }
  return [];
}

function anchorToProduct(a: AnchorSpec, seedNow: Date): Product {
  const slots = a.extra_slots ?? CATEGORY_SLOTS[a.category] ?? [];
  const product: Product = {
    product_id: a.id,
    name: a.name,
    category: a.category,
    need_slots: slots,
    brand: a.brand,
    price_inr: a.price_inr,
    unit_size: a.unit_size,
    pack_units: a.pack_units,
    stock_at_store: a.stock_at_store ?? 50,
    perishable: a.perishable,
    diet_tags: a.diet_tags,
    allergen_tags: a.allergen_tags,
    rating: a.rating,
    complaint_rate: a.complaint_rate,
  };
  if (a.expiry_offset_days !== undefined) {
    const expiry = new Date(seedNow.getTime() + a.expiry_offset_days * 86_400_000);
    product.expiry_date = expiry.toISOString();
  }
  return product;
}

/** Build the full catalog: anchors first, then deterministic filler ≥300. */
export function buildCatalog(seedNow: Date): Product[] {
  const products: Product[] = [];
  const ids = new Set<string>();

  for (const a of ANCHORS) {
    const p = anchorToProduct(a, seedNow);
    if (ids.has(p.product_id)) throw new Error(`duplicate anchor id ${p.product_id}`);
    ids.add(p.product_id);
    products.push(p);
  }

  // Filler: iterate categories × brands × unit templates until ≥300 products.
  for (const category of CATEGORIES) {
    const brands = FILLER_BRANDS[category] ?? [`${category} Co`, `${category} Plus`];
    const units = UNIT_TEMPLATES[category] ?? [
      { unit: 'regular pack', mult: 1 },
      { unit: 'family pack', mult: 1.8 },
    ];
    const base = BASE_PRICE[category];
    let idx = 0;
    for (const brand of brands) {
      for (const u of units) {
        const id = `f-${category}-${slug(brand)}-${slug(u.unit)}`;
        if (ids.has(id)) {
          idx += 1;
          continue;
        }
        const priceVariation = (idx % 4) * 0.04; // 0%, 4%, 8%, 12%
        const price = Math.round(base * u.mult * (1 + priceVariation));
        const perishable = ['milk', 'bread', 'curd', 'paneer', 'cheese', 'butter',
          'fruit', 'vegetable', 'ice_cream', 'eggs'].includes(category);
        const product: Product = {
          product_id: id,
          name: `${brand} ${category.replace(/_/g, ' ')} ${u.unit}`,
          category,
          need_slots: CATEGORY_SLOTS[category] ?? [],
          brand,
          price_inr: price,
          unit_size: u.unit,
          pack_units: u.mult,
          stock_at_store: 40 + (idx % 6) * 5,
          perishable,
          diet_tags: dietFor(category),
          allergen_tags: allergensFor(category),
          rating: 3.8 + ((idx % 7) * 0.1),
          complaint_rate: 0.03 + (idx % 5) * 0.01,
        };
        if (perishable) {
          const expiry = new Date(seedNow.getTime() + (6 + (idx % 5)) * 86_400_000);
          product.expiry_date = expiry.toISOString();
        }
        ids.add(id);
        products.push(product);
        idx += 1;
      }
    }
  }

  return products;
}

/** Load real catalog from catalog-final.json if available */
interface RawCatalogProduct {
  product_id: string;
  name: string;
  brand: string;
  category: string;
  subcategory?: string;
  price_inr: number;
  unit_size: string;
  diet_tags?: Diet[];
  allergen_tags?: string[];
  typical_shelf_life_days?: number;
  need_slots?: string[];
  rating?: number;
  stock_at_store?: number;
}

function loadRealCatalog(seedNow: Date): Product[] {
  try {
    const catalogPath = join(import.meta.dirname, 'catalog-final.json');
    const data = JSON.parse(readFileSync(catalogPath, 'utf-8')) as { products: RawCatalogProduct[] };

    console.log(`✅ Loaded ${data.products.length} products from catalog-final.json`);

    // Convert to Product format, then drop items miscategorized into an EDIBLE
    // category whose name is clearly personal-care/cleaning (e.g. a "Tea Tree"
    // glycerine soap mapped to 'tea'). This keeps recipe/digest category matching
    // from ever landing on a non-food product.
    return data.products
      .map(
        (p: RawCatalogProduct) =>
          ({
            product_id: p.product_id,
            name: p.name,
            category: mapCategory(p.category, p.subcategory, p.name),
            need_slots: p.need_slots || [],
            brand: p.brand,
            price_inr: p.price_inr,
            unit_size: p.unit_size,
            pack_units: 1.0,
            stock_at_store: p.stock_at_store || 50,
            perishable: (p.typical_shelf_life_days ?? 999) < 30,
            diet_tags: p.diet_tags || ['vegetarian'],
            allergen_tags: p.allergen_tags || [],
            rating: p.rating || 4.0,
            complaint_rate: 0.02,
          }) as Product,
      )
      .filter((p) => !isMiscategorizedNonFood(p.category, p.name));
  } catch (error) {
    console.log(`⚠️  Could not load catalog-final.json: ${error}`);
    return [];
  }
}

// Edible / consumable-food categories. A product in one of these whose name
// reads like personal-care or cleaning is a mapping error (e.g. "Tea Tree" soap
// → 'tea') and should be dropped so it can't fill a recipe ingredient slot.
const EDIBLE_CATEGORIES = new Set<string>([
  'milk', 'bread', 'atta', 'rice', 'oil', 'curd', 'paneer', 'coffee', 'tea',
  'butter', 'cheese', 'eggs', 'spread', 'fruit', 'vegetable', 'noodles', 'pasta',
  'chips', 'namkeen', 'biscuits', 'chocolate', 'popcorn', 'dryfruit', 'soft_drink',
  'juice', 'water', 'soup', 'ice_cream', 'dessert', 'sugar', 'dal', 'masala',
]);
const NON_FOOD_NAME = /\b(soap|shampoo|glycerine|glycerin|conditioner|bathing|body\s?wash|face\s?wash|hand\s?wash|handwash|dishwash|detergent|toilet|sanitizer|deodorant|perfume|talc|diaper|shaving|razor|mosquito|agarbatti|incense|lotion)\b/i;

function isMiscategorizedNonFood(category: Category, name: string): boolean {
  return EDIBLE_CATEGORIES.has(category) && NON_FOOD_NAME.test(name);
}

/**
 * Map a BigBasket product to our Category enum. The top-level `category` is too
 * coarse (e.g. everything snacky → 'chips'), so we look at the more specific
 * `subcategory` and the product `name` first, falling back to the top category.
 * Order matters: most specific keywords win.
 */
function mapCategory(category: string, subcategory = '', name = ''): Category {
  const s = `${subcategory} ${name}`.toLowerCase();
  const cat = category.toLowerCase();

  // Specific food types (checked against subcategory + name first).
  if (/\bnoodle|vermicelli|hakka\b/.test(s)) return 'noodles';
  if (/\bpasta|macaroni|spaghetti\b/.test(s)) return 'pasta';
  if (/\bsoup\b/.test(s)) return 'soup';
  if (/\bpaneer|tofu\b/.test(s)) return 'paneer';
  if (/\bcurd|yogurt|yoghurt|dahi|lassi\b/.test(s)) return 'curd';
  if (/\bbutter|margarine\b/.test(s)) return 'butter';
  if (/\bcheese\b/.test(s)) return 'cheese';
  if (/\bghee|cooking oil|sunflower oil|mustard oil|olive oil\b/.test(s) || /\boil\b/.test(subcategory.toLowerCase())) return 'oil';
  if (/\batta|flour|maida|besan\b/.test(s)) return 'atta';
  if (/\bbasmati|\brice\b/.test(s)) return 'rice';
  if (/\bbread|bun|pav|bagel\b/.test(s)) return 'bread';
  if (/\bmilk\b/.test(s)) return 'milk';
  if (/\begg\b/.test(s)) return 'eggs';
  if (/\bbiscuit|cookie|cracker|rusk\b/.test(s)) return 'biscuits';
  if (/\bchocolate|candy|toffee\b/.test(s)) return 'chocolate';
  if (/\bpopcorn|makhana\b/.test(s)) return 'popcorn';
  if (/\bnamkeen|bhujia|sev|mixture\b/.test(s)) return 'namkeen';
  if (/\bchips|wafer|nachos\b/.test(s)) return 'chips';
  if (/\bdry ?fruit|almond|cashew|raisin|walnut\b/.test(s)) return 'dryfruit';
  if (/\btea\b/.test(s)) return 'tea';
  if (/\bcoffee\b/.test(s)) return 'coffee';
  if (/\bjuice\b/.test(s)) return 'juice';
  if (/\bsoft drink|cola|soda|aerated|energy drink\b/.test(s)) return 'soft_drink';
  if (/\bwater\b/.test(s)) return 'water';
  if (/\bice ?cream|kulfi\b/.test(s)) return 'ice_cream';
  if (/\bfruit|banana|apple|mango|orange\b/.test(s)) return 'fruit';
  if (/\bvegetable|onion|potato|tomato|ginger|garlic|coriander|mint\b/.test(s)) return 'vegetable';
  if (/\btoothpaste|toothbrush|oral\b/.test(s)) return 'toothpaste';
  if (/\bshampoo|conditioner\b/.test(s)) return 'shampoo';
  if (/\bsanitizer|sanitiser\b/.test(s)) return 'sanitizer';
  if (/\bhand ?wash\b/.test(s)) return 'handwash';
  if (/\bsoap|body wash|shower gel|bathing\b/.test(s)) return 'soap';
  if (/\bdetergent|washing powder|fabric\b/.test(s)) return 'detergent';
  if (/\bcleaner|floor|toilet clean|dishwash\b/.test(s)) return 'cleaner';
  if (/\btissue|napkin|kitchen towel\b/.test(s)) return 'tissues';
  if (/\bspread|jam|ketchup|sauce|paste|pickle|masala\b/.test(s)) return 'spread';

  // Fall back to the coarse top-level category.
  if (cat.includes('bakery') || cat.includes('dairy')) return 'milk';
  if (cat.includes('foodgrain') || cat.includes('staple')) return 'atta';
  if (cat.includes('beverage')) return 'soft_drink';
  if (cat.includes('fruit') || cat.includes('vegetable')) return 'vegetable';
  if (cat.includes('clean') || cat.includes('household')) return 'cleaner';
  if (cat.includes('beauty') || cat.includes('hygiene')) return 'soap';
  if (cat.includes('egg') || cat.includes('meat') || cat.includes('fish')) return 'eggs';

  return 'namkeen'; // benign snack default (won't fill staple/care mission slots)
}

/** Enhanced buildCatalog that uses real data when available */
export function buildCatalogEnhanced(seedNow: Date): Product[] {
  const realProducts = loadRealCatalog(seedNow);

  // If we have real products, lead with the hand-authored ANCHORS (the seeded
  // histories, golden tests, and personas reference these exact product_ids),
  // then append the BigBasket catalog, skipping any id collisions. This gives
  // ~40 reliable anchors + thousands of real "general items".
  if (realProducts.length > 0) {
    const anchors = ANCHORS.map((a) => anchorToProduct(a, seedNow));
    const seen = new Set<string>(anchors.map((p) => p.product_id));
    const merged: Product[] = [...anchors];
    for (const p of realProducts) {
      if (seen.has(p.product_id)) continue;
      seen.add(p.product_id);
      merged.push(p);
    }
    return merged;
  }

  // Otherwise fall back to generated anchors + filler.
  return buildCatalog(seedNow);
}
