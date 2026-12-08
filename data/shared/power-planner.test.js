// Quick node test for shared/power-planner.js. Run: node test-power-planner.js
// The three (well, six) households below are EXAMPLES ONLY, not real answers.
const fs = require('fs'), path = require('path'), assert = require('assert');
const { plan } = require('./power-planner.js');
const planner = JSON.parse(fs.readFileSync(path.join(__dirname, 'power-planner.json'), 'utf8'));
assert(planner.extras_file === 'power-planner.extras.json', 'main file should point at the extras file');
assert(!planner.sources && !planner.examples && !planner.reference_impl, 'reference_impl, examples, and sources should live in the extras file, not the runtime planner');
const extras = JSON.parse(fs.readFileSync(path.join(__dirname, planner.extras_file), 'utf8'));
const examples = extras.examples;
assert(Array.isArray(examples) && examples.length > 0, 'extras file should include examples');
assert(Array.isArray(extras.sources) && extras.sources.length > 0, 'extras file should include sources');
assert(extras.reference_impl && extras.reference_impl.export === 'plan', 'extras file should include reference_impl');
const catPath = [path.join(__dirname, 'power.json'), '/cursor/stores/store-80aa5754-7fa1-4bc9-82bc-7ad378932e0c/blue-ridge-readiness-data/shared/power.json', path.join(__dirname, '..', 'power.json')].find(p => fs.existsSync(p));
const catalog = JSON.parse(fs.readFileSync(catPath, 'utf8'));
const ids = new Set(); catalog.categories.forEach(c => c.items.forEach(i => ids.add(i.key)));
(planner.planner_extra_products || []).forEach(p => ids.add(p.id));

// schema checks
const need = ['id', 'name', 'category', 'running_w', 'surge_w', 'default_hours_per_day'];
planner.appliances.forEach(a => { need.forEach(k => assert(a[k] !== undefined, a.id + ' missing ' + k)); assert(Array.isArray(a.tags || []), a.id + ' tags'); });
const srcIds = new Set(extras.sources.map(s => s.id));
planner.appliances.forEach(a => a.source.forEach(s => assert(srcIds.has(s), a.id + ' unknown source ' + s)));
(planner.formulas && planner.formulas.items || []).forEach(f => (f.source || []).forEach(s => assert(srcIds.has(s), 'formula ' + f.id + ' unknown source ' + s)));
Object.values(planner.tiers).forEach(t => [...t.products.core, ...t.products.optional].forEach(p => assert(ids.has(p), 'tier product not in power.json: ' + p)));
planner.generator_catalog.concat(planner.station_catalog).forEach(g => assert(ids.has(g.id), 'catalog id ' + g.id));

let fails = 0;
examples.forEach((ex, i) => {
  const out = plan(ex.input, planner, catalog);
  ['runningW', 'surgeW', 'dailyWh', 'recommendations'].forEach(k => assert(out[k] !== undefined, 'missing ' + k));
  assert(Array.isArray(out.recommendations) && out.recommendations.length > 0);
  out.suggestedProductIds.forEach(p => assert(ids.has(p), 'unknown product id ' + p));
  const ok = out.tier === ex.expected_tier;
  if (!ok) fails++;
  console.log('\n=== Example ' + (i + 1) + ': ' + ex.label);
  console.log('tier', out.tier, ok ? '(as expected)' : '(EXPECTED ' + ex.expected_tier + ')', '|', out.tierLabel);
  console.log('runningW', out.runningW, 'surgeW', out.surgeW, 'dailyWh', out.dailyWh, '| design season', out.designSeason);
  console.log('generator needs', out.generatorRequiredW, 'W ->', out.generator ? out.generator.id + ' ' + out.generator.name : 'none');
  console.log('battery Wh', out.batteryWh, '| station', JSON.stringify(out.station), '| solar W', out.solarW, '(' + out.panelCount + ' x 160 W) full need', out.solarWFullNeed);
  console.log('fuel/day: gas', out.fuel.gasoline_gal_per_day, 'gal | propane', out.fuel.propane_lb_per_day, 'lb | storage for', out.fuel.days, 'days:', out.fuel.gasoline_gal_storage, 'gal gas or', out.fuel.propane_20lb_cylinders, 'x 20 lb propane | applies', out.fuel.applies);
  console.log('shopping:', out.shoppingList.map(s => s.id + ' x' + s.qty).join(', '));
  console.log('total $' + out.totalCost, 'unpriced:', out.unpricedIds.join(',') || '-', out.budget ? '| budget ' + JSON.stringify(out.budget) : '');
  out.explain.forEach(e => console.log('  - ' + e));
  out.warnings.forEach(w => console.log('  ! ' + w));
});
// invariants
const a = plan({ appliances: ['fridge'], days_offgrid: 3 }, planner, catalog), b = plan({ appliances: ['fridge', 'chest_freezer'], days_offgrid: 3 }, planner, catalog);
assert(b.dailyWh > a.dailyWh && b.runningW >= a.runningW, 'monotonic');
const w1 = plan({ appliances: ['well_pump_half'], days_offgrid: 3 }, planner, catalog);
assert(w1.tier === 'C' && w1.generator && w1.generator.running_w >= w1.generatorRequiredW, 'well pump -> C with big enough generator');
const wizardStyle = plan({ power_household: 'demo', power_appliances: [{ id: 'cpap_dry' }, { id: 'led_lights' }], power_days_offgrid: 3 }, planner, catalog);
assert(wizardStyle.tier === 'A' && wizardStyle.medical, 'wizard key names accepted; CPAP gets a battery-only plan');

// household defaults: the demo household exists
const auIds = (planner.household_defaults['demo'].appliances || []).map(a => a.id || a);
assert(Array.isArray(auIds), 'demo household defaults exist');

// user-facing strings must not show raw product ids
const idRe = /\bpw\d{3}\b/;
function collectUserText(out) {
  const bits = []
    .concat(out.explain || [])
    .concat(out.warnings || [])
    .concat((out.shoppingList || []).map(s => s.reason))
    .concat((out.recommendations || []).map(r => (r.plain || '') + ' ' + (r.note || '') + ' ' + (r.title || '')));
  if (out.medical) bits.push(out.medical.battery_only_option, out.medical.cable_note);
  return bits.filter(Boolean);
}
examples.forEach((ex, i) => {
  const out = plan(ex.input, planner, catalog);
  collectUserText(out).forEach(s => assert(!idRe.test(s), 'user-facing text in example ' + (i + 1) + ' contains a raw product id: ' + s));
  const list = out.shoppingList;
  for (let k = 1; k < list.length; k++) {
    const a = list[k - 1], b = list[k];
    const ok = a.phase < b.phase || (a.phase === b.phase && (a.priority || 50) <= (b.priority || 50));
    assert(ok, 'shoppingList not sorted by phase then priority at example ' + (i + 1) + ': ' + a.id + ' then ' + b.id);
  }
});
const unk = plan({ household: 'demo', appliances: ['cpap_dry', 'led_lights'], days_offgrid: 3, cpap_make: 'other_or_unknown' }, planner, catalog);
assert(unk.medical && /pick the cable that matches your machine/i.test(unk.medical.cable_note), 'unknown CPAP make should say pick the cable that matches your machine');
assert(/0\.8-1 night dry/.test(unk.medical.battery_only_option) && /0\.8 of a night/.test(unk.medical.battery_only_option), 'CPAP runtime should use the computed figure and the 0.8-1 range: ' + unk.medical.battery_only_option);
assert(unk.shoppingList.some(s => s.id === 'pw022' && (s.pick_one_of || []).includes('pw023')), 'unknown make lists AirSense 11 cable with AirSense 10 alternative');
assert(!idRe.test(unk.medical.cable_note), 'cable_note should use product names, not raw ids: ' + unk.medical.cable_note);

// pw044 stays unpriced and is labeled
const withFuel = plan({ household: 'demo', appliances: ['fridge', 'furnace_blower_half'], days_offgrid: 7, fuel_pref: 'either', own_or_rent: 'own' }, planner, catalog);
const cyl = withFuel.shoppingList.find(s => s.id === 'pw044');
if (cyl) {
  assert(cyl.price == null && cyl.unpriced, 'pw044 should stay unpriced');
  assert(/not priced/i.test(cyl.price_note) && /not included in the total/i.test(cyl.price_note), 'pw044 needs a clear unpriced label');
  assert(withFuel.unpriced.some(u => u.id === 'pw044' && /not priced/i.test(u.price_note)), 'unpriced[] should describe the propane cylinder');
}

// caveats and static notes should not show raw ids
planner.caveats.forEach(c => assert(!idRe.test(c), 'caveat has raw product id: ' + c));
const cpapNote = planner.appliances.find(a => a.id === 'cpap_dry').note;
assert(cpapNote && !idRe.test(cpapNote) && /0\.8-1 night dry/.test(cpapNote), 'cpap_dry note should use the 0.8-1 range and no raw ids');


// ----- owned gear, comfort levels, and gap coverage -----
function byId(id) { return examples.find(e => e.id === id); }
function noNewGen(out) { return !out.shoppingList.some(s => /^pw04[0-3]$/.test(s.id)); }

const covers = plan(byId('owned_covers_all').input, planner, catalog);
console.log('\n=== Owned gear: generator covers everything ===');
console.log('gap', JSON.stringify(covers.gap), 'shopping', covers.shoppingList.map(s => s.id).join(', '));
covers.explain.forEach(e => console.log('  - ' + e));
assert(covers.gap && covers.gap.covered, 'owned 7500 W gen should cover the list: ' + JSON.stringify(covers.gap));
assert(covers.gap.runningCovered && covers.gap.surgeCovered, 'running and surge should be covered');
assert(covers.gap.fuelDaysOnHand != null && covers.gap.fuelDaysOnHand >= 7, '200 lb of propane should last 7 days, got ' + covers.gap.fuelDaysOnHand);
assert(noNewGen(covers), 'should not recommend a new generator when the owned one covers it: ' + covers.shoppingList.map(s => s.id).join(', '));
assert(covers.explain.some(e => /your current generator covers it/i.test(e)), 'explain should say the current generator covers it: ' + covers.explain.join(' | '));

const surge = plan(byId('owned_surge_only_ac').input, planner, catalog);
console.log('\n=== Owned gear: surge-only gap (window AC) ===');
console.log('need', surge.runningW, 'surge', surge.surgeW, 'peak', surge.runningW + surge.surgeW, 'owned', JSON.stringify({run: surge.owned.runningW, start: surge.owned.startingW}));
console.log('gap', JSON.stringify(surge.gap), 'shopping', surge.shoppingList.map(s => s.id + ' x' + s.qty).join(', '));
surge.explain.forEach(e => console.log('  - ' + e));
assert(surge.gap.runningCovered, 'running watts should be covered');
assert(surge.gap.surgeOnly, 'should be a surge-only shortfall');
assert(surge.gap.softStartFixes, 'a soft-start kit should close the AC startup gap');
assert(!surge.gap.covered, 'not covered until they have the kit');
assert(noNewGen(surge), 'surge-only gap should not add a bigger generator');
assert(surge.shoppingList.some(s => s.id === 'px002' || s.id === 'px001'), 'should list a priced soft-start kit, got ' + surge.shoppingList.map(s => s.id).join(', '));
assert(surge.explain.some(e => /soft-start kit/i.test(e) && /startup/i.test(e)), 'explain should mention the AC startup and a soft-start kit: ' + surge.explain.join(' | '));
const kit = surge.shoppingList.find(s => s.id === 'px002' || s.id === 'px001');
assert(kit && typeof kit.price === 'number' && kit.url, 'soft-start kit must have a real price and URL');

const fuelShort = plan(byId('owned_fuel_short').input, planner, catalog);
console.log('\n=== Owned gear: fuel-days shortfall ===');
console.log('gap', JSON.stringify(fuelShort.gap), 'fuel/day', fuelShort.fuel.gasoline_gal_per_day, 'shopping', fuelShort.shoppingList.map(s => s.id).join(', '));
fuelShort.explain.forEach(e => console.log('  - ' + e));
assert(fuelShort.gap.runningCovered && fuelShort.gap.surgeCovered, 'electrical load should be covered');
assert(fuelShort.gap.fuelDaysOnHand != null && fuelShort.gap.fuelDaysOnHand < 7, '2 gallons should not last 7 days, got ' + fuelShort.gap.fuelDaysOnHand);
assert(!fuelShort.gap.covered, 'fuel shortfall means not covered');
assert(noNewGen(fuelShort), 'should not buy a new generator when the owned one can run the list');
assert(fuelShort.shoppingList.some(s => s.id === 'pw125' || s.id === 'pw044'), 'should list more fuel');
assert(fuelShort.explain.some(e => /fuel you have on hand would last about/i.test(e) && /short of the 7 days/i.test(e)), 'explain the fuel-days shortfall: ' + fuelShort.explain.join(' | '));

const essVsComf = plan(byId('owned_station_solar_essentials_not_comfortable').input, planner, catalog);
console.log('\n=== Owned gear: station + solar covers essentials, not comfortable ===');
console.log('comfort_estimates', JSON.stringify(essVsComf.comfort_estimates));
console.log('owned solarDaily', essVsComf.owned.solarDailyWh, 'stored', essVsComf.owned.storedWh, 'planned daily', essVsComf.dailyWh);
essVsComf.explain.forEach(e => console.log('  - ' + e));
assert(essVsComf.comfort === 'comfortable', 'planned comfort should be comfortable');
const eWh = essVsComf.comfort_estimates.essentials.dailyWh, cWh = essVsComf.comfort_estimates.comfortable.dailyWh;
assert(eWh > 0 && cWh > eWh, 'comfortable should take more watt-hours than essentials: ' + eWh + ' vs ' + cWh);
const ownedEnergy = (essVsComf.owned.solarDailyWh || 0) + (essVsComf.owned.storedWh || 0);
assert(ownedEnergy >= eWh, 'owned station + solar should cover an essentials day: owned ' + ownedEnergy + ' vs essentials ' + eWh);
assert(essVsComf.owned.solarDailyWh < cWh, 'solar alone should not cover a comfortable day: ' + essVsComf.owned.solarDailyWh + ' vs ' + cWh);
assert(!essVsComf.gap.covered, 'comfortable level should not be fully covered');

const legacy = plan(byId('owned_legacy_watts').input, planner, catalog);
console.log('\n=== Owned gear: legacy power_owned_generator_w only ===');
console.log('owned', JSON.stringify({ runningW: legacy.owned.runningW, startingW: legacy.owned.startingW, gens: legacy.owned.generators }), 'gap', JSON.stringify(legacy.gap));
legacy.explain.forEach(e => console.log('  - ' + e));
assert(legacy.owned.hasGenerator && legacy.owned.runningW === 7500, 'legacy watts should become one 7,500 W generator, got ' + legacy.owned.runningW);
assert(legacy.owned.startingW === 9375, 'legacy 7,500 W with no surge entered should default starting to 1.25× running (9,375 W), got ' + legacy.owned.startingW);
assert(legacy.gap.runningCovered && legacy.gap.surgeCovered, '7,500 W should cover fridge and lights');
assert(legacy.explain.some(e => /your current generator covers it/i.test(e)), 'legacy path should also say the current generator covers it');
assert(noNewGen(legacy), 'legacy-owned generator should not add a new generator');

const three = plan(byId('owned_three_comforts').input, planner, catalog);
console.log('\n=== All three comfort levels on one household ===');
console.log(JSON.stringify(three.comfort_estimates, null, 0));
const cEss = three.comfort_estimates.essentials, cCom = three.comfort_estimates.comfortable, cNorm = three.comfort_estimates.normal_life;
assert(cEss && cCom && cNorm, 'all three comfort estimates should be present');
assert(cEss.dailyWh < cCom.dailyWh && cCom.dailyWh < cNorm.dailyWh, 'daily Wh should rise essentials < comfortable < normal life: ' + [cEss.dailyWh, cCom.dailyWh, cNorm.dailyWh].join(' < '));
assert(cEss.runningW <= cCom.runningW && cCom.runningW <= cNorm.runningW, 'running W should not drop as comfort rises');
// Same household, switching the comfort key
const tEss = plan(Object.assign({}, byId('owned_three_comforts').input, { power_comfort: 'essentials' }), planner, catalog);
const tCom = plan(Object.assign({}, byId('owned_three_comforts').input, { power_comfort: 'comfortable' }), planner, catalog);
const tNorm = plan(Object.assign({}, byId('owned_three_comforts').input, { power_comfort: 'normal_life' }), planner, catalog);
assert(tEss.dailyWh < tCom.dailyWh && tCom.dailyWh < tNorm.dailyWh, 'planned dailyWh should follow the comfort key: ' + [tEss.dailyWh, tCom.dailyWh, tNorm.dailyWh].join(' , '));
assert(tEss.comfort === 'essentials' && tCom.comfort === 'comfortable' && tNorm.comfort === 'normal_life');

// ----- data cleanups: no raw keys in user-facing text; short_name; distinct comfort levels -----
const rawKeyRe = /\b(power_[a-z0-9_]+|pw\d{3}|px\d{3}|owned_gear_types|planner_extra_products)\b/;
function walkUserText(obj, path, parentKey, acc) {
  const user = new Set(['help','label','plain','question','title','name','short_name','wizard_label','meaning','example','one_line','why','note','intro']);
  if (obj == null) return;
  if (typeof obj === 'string') {
    if (parentKey === 'caveats' || user.has(parentKey)) acc.push({ path, parentKey, text: obj });
    return;
  }
  if (Array.isArray(obj)) {
    obj.forEach((v, i) => walkUserText(v, path + '[' + i + ']', parentKey === 'caveats' ? 'caveats' : parentKey, acc));
    return;
  }
  if (typeof obj === 'object') {
    Object.keys(obj).forEach(k => {
      if (k === 'answer_keys' || k === 'answer_shape' || k === 'legacy_keys' || k === 'type_library' || k === 'key' || k === 'show_if' || k === 'reuse_question_id' || k === 'save_to_answers' || k === 'note_to_ui' || k === 'extras_note' || k === 'appliance_fields' || k === 'id' || k === 'default') return;
      walkUserText(obj[k], path + '.' + k, k, acc);
    });
  }
}
const userBits = [];
walkUserText(planner, '$', null, userBits);
walkUserText(planner.caveats, '$.caveats', 'caveats', userBits);
userBits.forEach(b => assert(!rawKeyRe.test(b.text), 'user-facing ' + b.parentKey + ' at ' + b.path + ' exposes a raw key: ' + b.text));

function assertShort(label, name) {
  assert(typeof name === 'string' && name.length > 0 && name.length <= 18, label + ' short_name must be 1-18 chars, got ' + JSON.stringify(name) + ' (' + (name && name.length) + ')');
}
planner.owned_gear_types.forEach(t => assertShort('owned gear ' + t.type, t.short_name));
planner.appliances.forEach(a => assertShort('appliance ' + a.id, a.short_name));
Object.keys(planner.tiers).forEach(k => assertShort('tier ' + k, planner.tiers[k].short_name));
(planner.generator_catalog || []).forEach(g => { if (g.name && g.name.length > 18) assertShort('generator ' + g.id, g.short_name); });
(planner.planner_extra_products || []).forEach(g => { if (g.name && g.name.length > 18) assertShort('extra product ' + g.id, g.short_name); });

console.log('\n=== Comfort levels by household (defaults) ===');
['demo'].forEach(h => {
  const hd = planner.household_defaults[h];
  const base = { household: h, power_appliances: hd.appliances, days_offgrid: 7, climate_priorities: (hd.defaults || {}).climate_priorities };
  const e = plan(Object.assign({}, base, { power_comfort: 'essentials' }), planner, catalog);
  const c = plan(Object.assign({}, base, { power_comfort: 'comfortable' }), planner, catalog);
  const n = plan(Object.assign({}, base, { power_comfort: 'normal_life' }), planner, catalog);
  console.log(h, 'essentials', e.runningW + ' W / ' + e.dailyWh + ' Wh', '| comfortable', c.runningW + ' W / ' + c.dailyWh + ' Wh', '| normal_life', n.runningW + ' W / ' + n.dailyWh + ' Wh');
  assert(e.dailyWh < c.dailyWh && c.dailyWh < n.dailyWh, h + ' daily Wh should differ clearly: ' + [e.dailyWh, c.dailyWh, n.dailyWh].join(' < '));
  assert(e.runningW < c.runningW && c.runningW < n.runningW, h + ' running W should differ clearly: ' + [e.runningW, c.runningW, n.runningW].join(' < '));
  const medicalIds = (hd.appliances || []).map(a => a.id || a).filter(id => {
    const ap = planner.appliances.find(x => x.id === id);
    return ap && ((ap.tags || []).includes('medical') || (ap.tags || []).includes('critical') || (ap.tags || []).includes('cpap'));
  });
  [e, c, n].forEach((out, i) => {
    const ids = (out.breakdown || []).map(b => b.id);
    medicalIds.forEach(mid => assert(ids.includes(mid), h + ' ' + ['essentials','comfortable','normal_life'][i] + ' should keep medical load ' + mid));
  });
});


console.log('\n=== v23: small electric heater, window AC and wind ===');
(function () {
  const app = id => planner.appliances.find(a => a.id === id);
  assert(app('space_heater_750') && app('space_heater_750').running_w === 750, 'a 750 W heater should exist');
  assert(app('space_heater').running_w === 1500, 'the 1,500 W heater stays');
  assert(app('window_ac_small').running_w >= 450 && app('window_ac_small').running_w <= 550, 'window AC runs 450-550 W');
  const ratio = (app('window_ac_small').running_w + app('window_ac_small').surge_w) / app('window_ac_small').running_w;
  assert(ratio >= 2 && ratio <= 3, 'window AC start-up draw is 2-3x running: ' + ratio);
  const base = { household: 'demo', days_offgrid: 7, climate_priorities: 'both', own_or_rent: 'own', power_appliances: [{ id: 'fridge' }, { id: 'led_lights' }, { id: 'phones' }] };
  const plain = plan(base, planner, catalog);
  const heated = plan(Object.assign({}, base, { power_appliances: base.power_appliances.concat([{ id: 'space_heater_750' }, { id: 'window_ac_small' }]) }), planner, catalog);
  assert(heated.dailyWh > plain.dailyWh, 'heater and AC add daily Wh');
  assert(heated.runningW >= plain.runningW + 750, 'heater adds running watts');
  assert(heated.surgeW >= 900, 'AC adds start-up surge');
  assert(heated.generatorRequiredW >= plain.generatorRequiredW, 'generator size follows the heater and AC');
  assert(heated.smallSpace && heated.smallSpace.wh_per_day > 0, 'a small-space block sizes the heater and AC for batteries and solar');
  assert(heated.smallSpace.battery_wh_to_run_on_battery >= heated.smallSpace.wh_per_day && heated.smallSpace.solar_w_to_run_on_solar > 0, 'battery and solar numbers for the small units');
  assert(/generator is the cheaper way/.test(heated.smallSpace.note), 'small-space note recommends the generator');
  const comf = Object.assign({}, base, { power_comfort: 'comfortable', comfort: 'comfortable', power_appliances: [{ id: 'fridge' }, { id: 'space_heater_750' }, { id: 'window_ac_small' }] });
  const cplan = plan(comf, planner, catalog);
  assert(cplan.smallSpace && cplan.smallSpace.ids.indexOf('space_heater_750') >= 0 && cplan.smallSpace.ids.indexOf('window_ac_small') >= 0, 'the picked 750 W heater and window AC count at the comfortable level');
  assert(/winter day/.test(cplan.smallSpace.note) && /summer day/.test(cplan.smallSpace.note), 'note covers both the winter heater and the summer AC');
  const eplan = plan(Object.assign({}, comf, { power_comfort: 'essentials', comfort: 'essentials' }), planner, catalog);
  assert(eplan.smallSpace && eplan.smallSpace.ids.indexOf('space_heater_750') >= 0, 'the 750 W heater still counts at the essentials level');
  const c1500 = plan(Object.assign({}, comf, { power_appliances: [{ id: 'fridge' }, { id: 'space_heater' }] }), planner, catalog);
  assert(c1500.smallSpace && c1500.smallSpace.has_1500w_heater, 'a picked 1,500 W heater counts at the comfortable level');
  const only750 = plan(Object.assign({}, base, { power_appliances: [{ id: 'space_heater_750' }] }), planner, catalog);
  assert(only750.batteryWh > 0 && only750.solarWFullNeed > 0, 'battery and solar follow a lone small heater');
  const with1500 = plan(Object.assign({}, base, { power_appliances: [{ id: 'space_heater' }] }), planner, catalog);
  assert(with1500.smallSpace.has_1500w_heater && /1 to 2 kWh power station in about an hour/.test(with1500.smallSpace.note), '1,500 W heater drains a station in about an hour, and the note says so');
  const hot = plan(Object.assign({}, base, { power_appliances: [{ id: 'space_heater' }] }), planner, catalog);
  const low = plan(Object.assign({}, base, { power_appliances: [{ id: 'space_heater_750' }] }), planner, catalog);
  assert(low.runningW === 750 && hot.runningW === 1500, 'running watts follow the heater setting');
  // wind: the area average is about 6.4 mph
  const w0 = plan(Object.assign({}, base, { power_appliances: heated.breakdown.map(b => ({ id: b.id })) }), planner, catalog);
  const wOff = plan(Object.assign({}, base, { wind_avg_mph: 12, power_appliances: heated.breakdown.map(b => ({ id: b.id })) }), planner, catalog);
  const wOn = plan(Object.assign({}, base, { wind_avg_mph: 12, use_wind: true, wind_turbine_w: 1500, power_appliances: heated.breakdown.map(b => ({ id: b.id })) }), planner, catalog);
  const demoWind = ((planner.climate.households.demo || {}).wind || {}).default_avg_mph;
  assert(typeof demoWind === 'number' && w0.wind.assumed_avg_mph === demoWind && w0.wind.avg_source === 'area average', 'the demo household gets the area wind default');
  assert(w0.wind.low_wind === true && /below about 9 to 10 mph/.test(w0.wind.note), 'low-wind note says so plainly');
  const mph = (m, id) => plan(Object.assign({}, base, { wind_avg_mph: m, power_appliances: [{ id: 'fridge' }] }), planner, catalog).wind.est_wh_per_day;
  assert(mph(7) < mph(10) && mph(10) < mph(12), 'wind output rises with average wind speed');
  const doe400 = Math.round(0.01328 * 3.8 * 3.8 * 1000 / 365 * 1000) / 1000; // 10 mph, 400 W (kWh/yr -> Wh/day)
  assert(Math.abs(plan(Object.assign({}, base, { wind_avg_mph: 10, power_appliances: [{ id: 'fridge' }] }), planner, catalog).wind.est_wh_per_day - Math.round(0.01328 * 3.8 * 3.8 * 1000 * 1000 / 365)) <= 1, 'DOE formula used: ' + doe400);
  assert(wOn.wind.selected && wOn.wind.counted_wh_per_day === Math.round(wOn.wind.est_wh_per_day * 0.5), 'half of wind output counts');
  assert(wOn.solarWFullNeed < wOff.solarWFullNeed, 'wind lowers the solar target (hybrid)');
  if (wOn.fuel.applies && wOff.fuel.applies) assert(wOn.fuel.generator_wh_per_day_expected <= wOff.fuel.generator_wh_per_day_expected, 'wind lowers generator fuel use');
  assert(wOn.batteryWh === wOff.batteryWh, 'battery stays sized for a calm night');
  assert(wOn.suggestedProductIds.includes('pw144') && wOn.suggestedProductIds.includes('pw145') && wOn.suggestedProductIds.includes('pw146') && wOn.suggestedProductIds.includes('pw092'), 'wind kit, dump load, wiring and tower are on the list');
  assert(wOff.suggestedProductIds.indexOf('pw144') < 0, 'no turbine unless chosen');
  const rent = plan(Object.assign({}, base, { own_or_rent: 'rent', wind_avg_mph: 12, use_wind: true, power_appliances: [{ id: 'fridge' }] }), planner, catalog);
  assert(!rent.wind.selected && rent.wind.counted_wh_per_day === 0, 'renters get no turbine');
  const capped = plan(Object.assign({}, base, { wind_avg_mph: 30, power_appliances: [{ id: 'fridge' }], wind_turbine_w: 400 }), planner, catalog).wind.est_wh_per_day;
  assert(capped <= 400 * 24 * 0.25, 'output is capped at 25% of the label watts: ' + capped);
  ['w400', 'w800', 'w1500'].forEach(id => { const t = planner.wind_turbines.find(x => x.id === id); assert(t && ids.has(t.kit_id), 'turbine kit exists in power.json: ' + id); });
  ['pw137', 'pw138', 'pw139', 'pw140', 'pw141', 'pw143', 'pw144', 'pw145', 'pw146'].forEach(k => assert(ids.has(k), 'power.json has ' + k));
  console.log('ok: heater/AC load, wind math and hybrid sizing');
})();

console.log(fails ? '\n' + fails + ' EXAMPLE(S) DID NOT MATCH EXPECTED TIER' : '\nALL TESTS PASSED');
process.exit(fails ? 1 : 0);
