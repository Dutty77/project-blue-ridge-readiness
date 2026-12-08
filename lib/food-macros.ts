export type Macro = "carbs" | "protein" | "fat" | "mixed";
export type Sub = { id: string; label: string };
export type MacroNode = { id: Macro; label: string; blurb: string; subs: Sub[] };

export const MACROS: MacroNode[] = [
  {
    id: "carbs",
    label: "Carbs",
    blurb: "Grains, starches, fruit, vegetables and sugar",
    subs: [
      { id: "rice_starches", label: "Rice and starches" },
      { id: "wheat_flour", label: "Wheat and flour" },
      { id: "pasta_noodles", label: "Pasta and noodles" },
      { id: "oats_cereal", label: "Oats and grains" },
      { id: "bread", label: "Bread and bakery" },
      { id: "canned_veg", label: "Canned vegetables" },
      { id: "fresh_veg", label: "Fresh vegetables" },
      { id: "dried_veg", label: "Dried vegetables" },
      { id: "fruit", label: "Fruit" },
      { id: "sugar_honey", label: "Sugar and honey" },
      { id: "treats", label: "Snacks and treats" },
    ],
  },
  {
    id: "protein",
    label: "Protein",
    blurb: "Meat, fish, beans and dairy",
    subs: [
      { id: "canned_meat", label: "Canned meat and fish" },
      { id: "fresh_meat", label: "Fresh and frozen meat" },
      { id: "dried_beans", label: "Dried beans" },
      { id: "canned_beans", label: "Canned beans" },
      { id: "milk", label: "Milk" },
      { id: "cheese", label: "Cheese" },
    ],
  },
  {
    id: "fat",
    label: "Fat",
    blurb: "Oils, nuts and cream",
    subs: [
      { id: "oil_shortening", label: "Oil and shortening" },
      { id: "nuts_pb", label: "Nuts and peanut butter" },
      { id: "cream", label: "Cream and toppings" },
    ],
  },
  {
    id: "mixed",
    label: "Meals and flavor",
    blurb: "Ready meals, soups, sauces and seasonings",
    subs: [
      { id: "canned_meals", label: "Canned meals" },
      { id: "soups_broth", label: "Soups and broth" },
      { id: "sauces", label: "Sauces" },
      { id: "bouillon_spices", label: "Bouillon and spices" },
      { id: "drinks", label: "Coffee and tea" },
    ],
  },
];

export function subById(id: string): { macro: MacroNode; sub: Sub } | null {
  for (const macro of MACROS) {
    const sub = macro.subs.find((s) => s.id === id);
    if (sub) return { macro, sub };
  }
  return null;
}

// Which macro group and subcategory each food plan line belongs to (moved from the /preview/macros demo so the
// Inventory category filter can use the same grouping).

export const PLAN_PLACE: Record<string, [string, [number, number, number]]> = {
  rice: ["rice_starches", [0.9, 0.08, 0.02]],
  potato: ["rice_starches", [0.9, 0.09, 0.01]],
  flavored_rice: ["rice_starches", [0.8, 0.1, 0.1]],
  wheat: ["wheat_flour", [0.8, 0.15, 0.05]],
  pasta: ["pasta_noodles", [0.8, 0.15, 0.05]],
  ramen: ["pasta_noodles", [0.55, 0.08, 0.37]],
  oats_conv: ["oats_cereal", [0.68, 0.14, 0.18]],
  oats_org: ["oats_cereal", [0.68, 0.14, 0.18]],
  quinoa: ["oats_cereal", [0.7, 0.15, 0.15]],
  popcorn: ["oats_cereal", [0.78, 0.12, 0.1]],
  veg: ["canned_veg", [0.75, 0.15, 0.1]],
  dehydveg: ["dried_veg", [0.85, 0.1, 0.05]],
  dried_fruit: ["fruit", [0.95, 0.03, 0.02]],
  applesauce: ["fruit", [0.98, 0.01, 0.01]],
  fruitcups: ["fruit", [0.97, 0.02, 0.01]],
  sugar: ["sugar_honey", [1, 0, 0]],
  honey: ["sugar_honey", [1, 0, 0]],
  sweets: ["treats", [0.65, 0.05, 0.3]],
  tuna: ["canned_meat", [0, 0.95, 0.05]],
  chicken: ["canned_meat", [0, 0.8, 0.2]],
  beans: ["dried_beans", [0.7, 0.25, 0.05]],
  milk: ["milk", [0.58, 0.4, 0.02]],
  wholemilk: ["milk", [0.3, 0.21, 0.49]],
  uhtmilk: ["milk", [0.3, 0.21, 0.49]],
  oil: ["oil_shortening", [0, 0, 1]],
  shortening: ["oil_shortening", [0, 0, 1]],
  pb: ["nuts_pb", [0.14, 0.16, 0.7]],
  nuts: ["nuts_pb", [0.15, 0.15, 0.7]],
  rte: ["canned_meals", [0.55, 0.15, 0.3]],
  soup: ["soups_broth", [0.55, 0.2, 0.25]],
  salt: ["bouillon_spices", [0, 0, 0]],
  spices: ["bouillon_spices", [0, 0, 0]],
  condiments: ["bouillon_spices", [0, 0, 0]],
  coffee: ["drinks", [0, 0, 0]],
};

// Plan lines added after the demo was built.
const EXTRA_PLACE: Record<string, string> = {
  bakingpowder: "bread",
  yeast: "bread",
  cornmeal: "wheat_flour",
  dehyd_carrot: "dried_veg",
  dehyd_onion: "dried_veg",
  lentils: "dried_beans",
  pinto: "dried_beans",
  rte_chili: "canned_meals",
  rte_pasta: "canned_meals",
  spam: "canned_meat",
  vienna: "canned_meat",
  tomato: "canned_veg",
  veg_conv: "canned_veg",
  veg_org: "canned_veg",
};
for (const [key, sub] of Object.entries(EXTRA_PLACE)) if (!PLAN_PLACE[key]) PLAN_PLACE[key] = [sub, [0, 0, 0]];

/** Guess where a new food belongs from its name. The user can always change it. */
export function guessSub(text: string): string {
  // Receipt shorthand (for example "GV PNT BTR CRMY") spelled out first.
  const t = ` ${text.toLowerCase()} `
    .replace(/\bpnt\b/g, "peanut")
    .replace(/\bbtr\b/g, "butter")
    .replace(/\bchkn\b|\bchk\b/g, "chicken")
    .replace(/\bbf\b/g, "beef")
    .replace(/\bvgtbl|\bveg\b/g, "vegetable")
    .replace(/\bwht\b/g, "white")
    .replace(/\bmlk\b/g, "milk")
    .replace(/\bchs\b/g, "cheese");
  const rules: Array<[RegExp, string]> = [
    [/rice|potato flake|instant potato|roni/, "rice_starches"],
    [/flour|wheat/, "wheat_flour"],
    [/pasta|noodle|spaghetti|macaroni|ramen|spiral/, "pasta_noodles"],
    [/oat|quinoa|popcorn|cereal|grits/, "oats_cereal"],
    [/bread|croissant|knot|bagel|tortilla|cracker/, "bread"],
    [/pumpkin|tomato|green bean|corn|carrot|\bpeas?\b|diced potato|vegetable/, "canned_veg"],
    [/apple|lemon|fruit|raisin|peach|pear|banana/, "fruit"],
    [/sugar|honey|syrup/, "sugar_honey"],
    [/candy|chocolate|cookie|chip|snack/, "treats"],
    [/tuna|chicken breast|chunk|salmon|spam|ground beef|canned beef|keystone/, "canned_meat"],
    [/roast|steak|ham|bacon|sausage|beef|pork|turkey/, "fresh_meat"],
    [/bean|lentil|chickpea/, "canned_beans"],
    [/milk/, "milk"],
    [/cheese|velveeta/, "cheese"],
    [/oil|shortening|crisco|lard/, "oil_shortening"],
    [/peanut butter|almond|nut|pecan|walnut/, "nuts_pb"],
    [/cream|whip|half & half|half and half|butter/, "cream"],
    [/chili|ravioli|stew|meal/, "canned_meals"],
    [/soup|broth|stock/, "soups_broth"],
    [/sauce|salsa|dressing|ketchup|mustard/, "sauces"],
    [/bouillon|salt|spice|seasoning|pepper|flavor/, "bouillon_spices"],
    [/coffee|tea/, "drinks"],
  ];
  for (const [re, sub] of rules) if (re.test(t)) return sub;
  return "canned_meals";
}
