/* Project Blue Ridge Readiness: blackout power planner (reference implementation).
 *
 * Pure, dependency-free. Works in Node (CommonJS) and in the browser (window.PowerPlanner).
 *
 *   plan(input, planner, powerCatalog) -> {
 *     runningW, surgeW, dailyWh, recommendations[],            // the four keys your assistant asked for
 *     tier, tierLabel, generator, batteryWh, solarW, fuel, shoppingList, explain[], ...
 *   }
 *
 * planner      = parsed shared/power-planner.json
 * powerCatalog = parsed shared/power.json (for product ids, prices and links)
 * Both may be passed as input.planner / input.powerCatalog instead. In Node they are loaded
 * from the JSON files next to this file if omitted.
 * plan() does not load or need power-planner.extras.json (reference_impl, examples, sources).
 *
 * Nothing here gives electrical wiring instructions. Anything that touches the breaker panel
 * says "have an electrician do it".
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PowerPlanner = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var PANEL_W = 160; // pw011 portable panel, watts
  var ceil = Math.ceil, max = Math.max, min = Math.min, round = Math.round;
  function r0(x) { return round(x); }
  function r1(x) { return round(x * 10) / 10; }
  function r2(x) { return round(x * 100) / 100; }
  function ceilTo(x, step) { return ceil(x / step) * step; }
  function fmt(n) { return String(r0(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  function money(n) { return '$' + (Math.round(n * 100) / 100).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 }); }

  var FLAG_TEXT = {
    needs_240v_outlet: 'Needs a generator or power station with a 240 V outlet (look for a 30 A L14-30 outlet).',
    needs_transfer_switch_or_inlet: 'Hard-wired: run it through a generator inlet plus an interlock or transfer switch that an electrician installs.',
    hardwired_needs_transfer_switch: 'Hard-wired: it can only run from a generator through a transfer switch or interlock that an electrician installs.',
    estimate_from_motor_size: 'This number is an estimate from the motor size. Read the pump nameplate (amps x 240 V) or ask the well installer.',
    avoid_on_backup: 'Uses a lot of power. A different way to do the same job is cheaper on backup power.',
    big_generator: 'Needs a large generator (7,500 W or more) or a standby generator an electrician installs.',
    soft_start_recommended: 'Ask an HVAC technician about a soft-start kit; it greatly reduces the start-up jolt.',
    life_support_call_supplier: 'Medical oxygen must not stop. Call your equipment supplier and doctor for a backup plan BEFORE an outage; do not depend only on a generator.',
    battery_only_option: 'Can run on a battery alone (no generator needed): a CPAP battery plus a power station.'
  };

  function loadDefaults() {
    var out = {};
    if (typeof require === 'function') {
      try {
        var path = require('path'), fs = require('fs');
        var cand = [__dirname, path.join(__dirname, '..', 'shared')];
        for (var i = 0; i < cand.length; i++) {
          var p = path.join(cand[i], 'power-planner.json');
          if (!out.planner && fs.existsSync(p)) out.planner = JSON.parse(fs.readFileSync(p, 'utf8'));
          var q = path.join(cand[i], 'power.json');
          if (!out.catalog && fs.existsSync(q)) out.catalog = JSON.parse(fs.readFileSync(q, 'utf8'));
        }
      } catch (e) { /* ignore */ }
    }
    return out;
  }

  function flattenCatalog(cat) {
    var m = {};
    ((cat && cat.categories) || []).forEach(function (c) {
      (c.items || []).forEach(function (it) { m[it.key] = it; });
    });
    return m;
  }

  /* Accept both short keys and the wizard's power_* answer keys. */
  function normalize(input) {
    var i = input || {};
    function pick() { for (var k = 0; k < arguments.length; k++) if (i[arguments[k]] !== undefined && i[arguments[k]] !== null) return i[arguments[k]]; return undefined; }
    var owned = pick('power_already_owned', 'already_owned') || [];
    return {
      household: pick('household', 'power_household') || 'demo',
      appliances: pick('appliances', 'power_appliances') || [],
      custom_loads: pick('custom_loads', 'power_custom_loads') || [],
      days: Number(pick('days_offgrid', 'power_days_offgrid') || 3),
      budgetTotal: pick('budget_total', 'power_budget_total'),
      budgetMonthly: pick('budget_monthly', 'budget_monthly_gear'),
      ownRent: pick('own_or_rent') || 'own',
      fuel: pick('fuel_pref', 'power_fuel_pref') || 'either',
      sun: pick('sun_site', 'power_sun_site') || 'yard_can_aim',
      wind: pick('wind_site') || 'unknown',
      windMph: Number(pick('wind_avg_mph', 'power_wind_avg_mph')),
      useWind: !!pick('use_wind', 'power_use_wind'),
      windTurbineW: Number(pick('wind_turbine_w', 'power_wind_turbine_w')),
      climate: pick('climate_priorities') || 'both',
      panel: pick('panel_brand') || 'unknown',
      owned: owned,
      cpapMake: pick('cpap_make', 'power_cpap_make') || 'other_or_unknown',
      ownedGenW: pick('owned_generator_w', 'power_owned_generator_w'),
      ownedGear: pick('owned_gear', 'power_owned_gear') || [],
      comfort: pick('comfort', 'power_comfort'),
      softStart: !!pick('soft_start_ac', 'power_soft_start_ac'),
      stagger: i.stagger !== false
    };
  }

  function resolveItems(n, P) {
    var byId = {};
    P.appliances.forEach(function (a) { byId[a.id] = a; });
    var items = [], unknown = [];
    n.appliances.forEach(function (sel) {
      var id = typeof sel === 'string' ? sel : sel.id;
      var a = byId[id];
      if (!a) { unknown.push(id); return; }
      var qty = (sel && sel.qty) || 1;
      var hours = (sel && sel.hours !== undefined && sel.hours !== null) ? sel.hours : a.default_hours_per_day;
      var duty = (sel && sel.duty_cycle !== undefined) ? sel.duty_cycle : a.duty_cycle;
      var rw = (sel && sel.running_w) || a.running_w;
      var sw = (sel && sel.surge_w !== undefined) ? sel.surge_w : a.surge_w;
      items.push({ id: a.id, name: a.name, qty: qty, hours: hours, duty: duty, running_w: rw, surge_w: sw,
        tags: a.tags || [], voltage: a.voltage, critical: !!a.critical || (a.tags || []).indexOf('medical') >= 0,
        pattern: a.use_pattern, seasons: a.seasons || ['winter', 'summer'], flags: a.flags || [] });
    });
    (n.custom_loads || []).forEach(function (c, k) {
      items.push({ id: 'custom_' + k, name: c.name || 'Custom load', qty: c.qty || 1, hours: c.hours || 1, duty: c.duty_cycle || 1,
        running_w: c.running_w || 0, surge_w: c.surge_w || 0, tags: c.tags || [], voltage: c.voltage || '120V',
        critical: !!c.critical, pattern: c.use_pattern || 'always', seasons: ['winter', 'summer'], flags: [] });
    });
    return { items: items, unknown: unknown };
  }

  function seasonTotals(items, season, K, stagger) {
    var inS = items.filter(function (it) { return it.seasons.indexOf(season) >= 0; });
    var always = 0, shorts = [], wh = 0, crit = 0, critRun = 0, surge = 0, has240 = 0;
    inS.forEach(function (it) {
      var run = it.running_w * it.qty;
      var e = run * it.hours * it.duty;
      wh += e;
      if (it.critical) { crit += e; critRun += run; }
      if (it.surge_w > surge) surge = it.surge_w;
      if (it.voltage === '240V') has240++;
      if (it.pattern === 'short') shorts.push(run); else always += run;
    });
    shorts.sort(function (a, b) { return b - a; });
    var shortSum = stagger ? shorts.slice(0, 2).reduce(function (s, v) { return s + v; }, 0) : shorts.reduce(function (s, v) { return s + v; }, 0);
    return {
      season: season,
      runningW: r0(always + shortSum),
      surgeW: r0(surge),
      dailyWh: r0(wh * K.loss),
      criticalWh: r0(crit * K.loss),
      criticalRunningW: r0(critRun),
      has240: has240,
      itemCount: inS.length
    };
  }

  function evalCond(c, ctx) {
    if (c.always) return true;
    if (c.any_of) return c.any_of.some(function (x) { return evalCond(x, ctx); });
    if (c.all_of) return c.all_of.every(function (x) { return evalCond(x, ctx); });
    if (c.tags_any) return c.tags_any.some(function (t) { return ctx.tags.indexOf(t) >= 0; });
    if (c.metric) {
      var v = ctx.metrics[c.metric];
      if (c.gte !== undefined && !(v >= c.gte)) return false;
      if (c.gt !== undefined && !(v > c.gt)) return false;
      if (c.lte !== undefined && !(v <= c.lte)) return false;
      if (c.lt !== undefined && !(v < c.lt)) return false;
      return true;
    }
    return false;
  }


  var SOFT_START_REDUCTION = 0.70; // planning figure from maker "up to 75%" claims

  function typeLib(P) {
    var m = {};
    (P.owned_gear_types || []).forEach(function (ty) { m[ty.type] = ty; });
    return m;
  }
  function isGenType(ty) { return ty && String(ty).indexOf('generator_') === 0; }

  function resolveOwnedGear(n, P) {
    var lib = typeLib(P);
    var raw = (n.ownedGear || []).slice();
    var hasGen = raw.some(function (e) { return e && isGenType(e.type); });
    if (n.ownedGenW && !hasGen) {
      raw.push({ type: 'generator_portable', running_w: Number(n.ownedGenW), qty: 1 });
    }
    var gens = [], stations = [], panelW = 0, storedWh = 0, gasGal = 0, propLb = 0, entries = [];
    raw.forEach(function (e) {
      if (!e || !e.type) return;
      var T = lib[e.type] || {};
      var qty = (e.qty != null && e.qty !== '') ? Number(e.qty) : 1;
      if (!(qty > 0)) qty = 1;
      var row = { type: e.type, name: T.name || e.type, category: T.category, qty: qty };
      if (T.category === 'generator' || isGenType(e.type)) {
        var runGiven = e.running_w != null && e.running_w !== '';
        var surgeGiven = e.surge_w != null && e.surge_w !== '';
        row.running_w = Number(runGiven ? e.running_w : T.running_w) || 0;
        // Type default surge only when they picked a type with no custom running watts.
        // If they entered running watts (including legacy power_owned_generator_w), scale
        // starting watts from that figure so a 7,500 W unit is not stuck at the 6,250 W type default.
        if (surgeGiven) row.starting_w = Number(e.surge_w) || 0;
        else if (!runGiven && T.surge_w) row.starting_w = Number(T.surge_w) || 0;
        else row.starting_w = 0;
        var ratio = (T.running_w && T.surge_w) ? (T.surge_w / T.running_w) : 1.25;
        if (!row.starting_w && row.running_w) row.starting_w = r0(row.running_w * ratio);
        else if (!row.running_w && row.starting_w) row.running_w = r0(row.starting_w / ratio);
        if (row.starting_w < row.running_w) row.starting_w = row.running_w;
        row.fuel = e.fuel || T.fuel || 'gasoline';
        row.gal_per_hour_half_load = T.gal_per_hour_half_load;
        row.lb_per_hour_half_load = T.lb_per_hour_half_load;
        gens.push(row);
      } else if (T.category === 'power_station' || e.type === 'power_station') {
        row.wh = Number(e.wh != null ? e.wh : T.wh) || 0;
        row.output_w = Number(e.w != null ? e.w : (e.running_w != null ? e.running_w : T.w)) || 0;
        row.starting_w = Number(e.surge_w != null ? e.surge_w : T.surge_w) || row.output_w;
        var dodS = T.usable_dod != null ? T.usable_dod : 0.80;
        row.usable_wh = row.wh * qty * dodS;
        stations.push(row);
        storedWh += row.usable_wh;
      } else if (T.category === 'solar' || e.type === 'solar_panel') {
        row.w = Number(e.w != null ? e.w : T.w) || 0;
        panelW += row.w * qty;
      } else if (T.category === 'battery') {
        row.wh = Number(e.wh != null ? e.wh : T.wh) || 0;
        row.chemistry = T.chemistry;
        var dodB = T.usable_dod != null ? T.usable_dod : 0.50;
        row.usable_wh = row.wh * qty * dodB;
        storedWh += row.usable_wh;
      } else if (e.type === 'fuel_gasoline') {
        row.gallons = Number(e.gallons != null ? e.gallons : e.qty) || 0;
        gasGal += row.gallons;
      } else if (e.type === 'fuel_propane') {
        row.lb = Number(e.lb != null ? e.lb : e.qty) || 0;
        propLb += row.lb;
      }
      entries.push(row);
    });
    var runningW = 0, startingW = 0;
    gens.forEach(function (g) {
      runningW += g.running_w * g.qty;
      if (g.starting_w > startingW) startingW = g.starting_w;
    });
    stations.forEach(function (s) {
      runningW += s.output_w * s.qty;
      if (s.starting_w > startingW) startingW = s.starting_w;
    });
    return {
      entries: entries, generators: gens, stations: stations,
      panelW: panelW, storedWh: r0(storedWh),
      gasoline_gal: gasGal, propane_lb: propLb,
      runningW: r0(runningW), startingW: r0(startingW),
      display_w: startingW || runningW,
      hasGenerator: gens.length > 0,
      hasStation: stations.length > 0
    };
  }

  function comfortInclude(P, level) {
    var seen = {}, tags = [], tagSeen = {};
    function walk(lv) {
      var L = P.comfort_levels && P.comfort_levels[lv];
      if (!L) return;
      if (L.inherits) walk(L.inherits);
      (L.include_ids || []).forEach(function (id) { seen[id] = 1; });
      (L.include_tags || []).forEach(function (x) { if (!tagSeen[x]) { tagSeen[x] = 1; tags.push(x); } });
    }
    walk(level);
    return { seen: seen, tags: tags, level: P.comfort_levels && P.comfort_levels[level] };
  }

  function itemInComfort(it, inc) {
    if (inc.seen[it.id]) return true;
    return (it.tags || []).some(function (tg) { return inc.tags.indexOf(tg) >= 0; });
  }

  function comfortAddList(P, level) {
    var list = [];
    function walk(lv) {
      var L = P.comfort_levels && P.comfort_levels[lv];
      if (!L) return;
      if (L.inherits) walk(L.inherits);
      (L.add_appliances || []).forEach(function (x) { list.push(x); });
    }
    walk(level);
    return list;
  }

  function householdComfortAdd(P, household, level) {
    var hd = (P.household_defaults || {})[household] || {};
    var block = ((hd.comfort_add || {})[level]) || [];
    var add = [], exclude = [];
    if (Array.isArray(block)) add = block.slice();
    else if (block && typeof block === 'object') {
      add = (block.add || []).slice();
      exclude = (block.exclude || []).slice();
    }
    var exKey = (hd.comfort_add || {})[level + '_exclude'];
    if (Array.isArray(exKey)) exclude = exclude.concat(exKey);
    return { add: add, exclude: exclude };
  }

  function mergeComfortItem(items, rec, P) {
    var resolved = resolveItems({ appliances: [rec], custom_loads: [] }, P);
    if (!resolved.items.length) return;
    var neu = resolved.items[0];
    var existing = null;
    items.forEach(function (it) { if (it.id === neu.id) existing = it; });
    if (existing) {
      if (neu.qty > existing.qty) existing.qty = neu.qty;
    } else {
      items.push(neu);
    }
  }

  function applyComfortToItems(items, level, P, household) {
    if (!level || !P.comfort_levels || !P.comfort_levels[level]) return items;
    var inc = comfortInclude(P, level);
    var L = inc.level;
    var keep = items.map(function (it) {
      var copy = {};
      Object.keys(it).forEach(function (k) { copy[k] = it[k]; });
      return copy;
    });
    comfortAddList(P, level).forEach(function (rec) { mergeComfortItem(keep, rec, P); });
    var hh = householdComfortAdd(P, household, level);
    hh.add.forEach(function (rec) { mergeComfortItem(keep, rec, P); });
    if (hh.exclude.length) keep = keep.filter(function (it) { return hh.exclude.indexOf(it.id) < 0; });
    if (level !== 'normal_life') keep = keep.filter(function (it) { return itemInComfort(it, inc); });
    var ess = comfortInclude(P, 'essentials').seen;
    var mult = (L && L.hour_multiplier) || 1;
    var applies = (L && L.hour_multiplier_applies_to) || 'all';
    return keep.map(function (it) {
      var copy = {};
      Object.keys(it).forEach(function (k) { copy[k] = it[k]; });
      var nonEss = !ess[it.id] && !(it.tags || []).some(function (tg) { return tg === 'medical' || tg === 'critical'; });
      var use = (applies === 'all') || (applies === 'non_essential' && nonEss);
      if (use && mult !== 1) copy.hours = min(24, +(copy.hours * mult).toFixed(2));
      return copy;
    });
  }

  function applySoftStartToItems(items, on) {
    if (!on) return items;
    return items.map(function (it) {
      var isAc = (it.tags || []).indexOf('ac') >= 0 || (it.tags || []).indexOf('heat_pump') >= 0 || (it.flags || []).indexOf('soft_start_recommended') >= 0;
      if (!isAc || !it.surge_w) return it;
      var c = {};
      Object.keys(it).forEach(function (k) { c[k] = it[k]; });
      c.surge_w = r0(it.surge_w * (1 - SOFT_START_REDUCTION));
      c._soft_start_applied = true;
      return c;
    });
  }

  function pickSoftStartProduct(items, P) {
    var extras = P.planner_extra_products || [];
    var ids = {};
    items.forEach(function (it) { ids[it.id] = true; });
    var pick = null;
    extras.forEach(function (pr) {
      (pr.applies_to || []).forEach(function (a) { if (ids[a] && !pick) pick = pr; });
    });
    if (!pick) {
      var hasAc = items.some(function (it) { return (it.tags || []).indexOf('ac') >= 0 || (it.tags || []).indexOf('heat_pump') >= 0; });
      if (hasAc && extras.length) pick = extras[0];
    }
    return pick;
  }

  function acNameFromItems(items) {
    var ac = null;
    items.forEach(function (it) {
      if ((it.tags || []).indexOf('ac') >= 0 || (it.tags || []).indexOf('heat_pump') >= 0 || (it.flags || []).indexOf('soft_start_recommended') >= 0) {
        if (!ac || it.surge_w > ac.surge_w) ac = it;
      }
    });
    if (!ac) return 'air conditioner';
    var short = (ac.name || '').split(',')[0].trim().toLowerCase();
    return short || 'air conditioner';
  }

  function totalsFromItems(items, seasons, K, stagger, clim) {
    var by = {};
    seasons.forEach(function (s) { by[s] = seasonTotals(items, s, K, stagger); });
    var design = seasons[0], best = -1;
    seasons.forEach(function (s) {
      var need = by[s].dailyWh / (clim[s] || 1);
      if (need > best) { best = need; design = s; }
    });
    return {
      runningW: max.apply(null, seasons.map(function (s) { return by[s].runningW; })),
      surgeW: max.apply(null, seasons.map(function (s) { return by[s].surgeW; })),
      dailyWh: by[design].dailyWh,
      designSeason: design
    };
  }

  function cpapWatts(items) {
    var w = 0;
    items.forEach(function (it) { if (it.tags.indexOf('cpap') >= 0) w = max(w, it.running_w); });
    return w;
  }

  function plan(input, planner, powerCatalog) {
    var n = normalize(input);
    var defaults = (!planner || !powerCatalog) ? loadDefaults() : {};
    var P = planner || (input && input.planner) || defaults.planner;
    var catRaw = powerCatalog || (input && input.powerCatalog) || defaults.catalog;
    if (!P) throw new Error('plan(): pass the planner JSON (shared/power-planner.json) as the 2nd argument');
    var CAT = flattenCatalog(catRaw);
    (P.planner_extra_products || []).forEach(function (it) {
      var id = it.id || it.key;
      if (id && !CAT[id]) CAT[id] = it;
    });
    var A = P.assumptions, K = {
      loss: A.inverter_and_charging_losses.value,
      dod: A.battery_depth_of_discharge.lifepo4,
      derate: A.solar_panel_derate.value,
      genLoad: A.generator_max_load.value,
      cloudy: A.cloudy_day_output_fraction.value,
      badShare: A.bad_weather_share_of_days.value,
      reserve: A.fuel_reserve_factor.value,
      batDays: A.days_of_battery_autonomy,
      fe: A.fuel_energy_planning,
      sunF: A.sun_site_factor,
      cap: A.starter_cap_for_tier_d
    };

    var explain = [], warnings = [], recs = [];
    var res = resolveItems(n, P);
    var poolItems = res.items;
    if (res.unknown.length) warnings.push('Unknown appliance ids ignored: ' + res.unknown.join(', '));
    if (!poolItems.length) {
      return { runningW: 0, surgeW: 0, dailyWh: 0, recommendations: [], tier: null, explain: ['Pick at least one thing you want to keep running.'], warnings: warnings };
    }
    var items = n.comfort ? applyComfortToItems(poolItems, n.comfort, P, n.household) : poolItems;
    if (!items.length) {
      warnings.push('Nothing on your list fits the "' + n.comfort + '" comfort level, so we kept the full list you checked.');
      items = poolItems;
    }
    if (n.softStart) items = applySoftStartToItems(items, true);

    // ---------- seasons ----------
    var seasons = n.climate === 'cold' ? ['winter'] : n.climate === 'hot' ? ['summer'] : ['winter', 'summer'];
    var clim = (P.climate.households[n.household] || {}).planning_peak_sun_hours || { winter: 3.5, summer: 5.0 };
    var sunFactor = K.sunF[n.sun] !== undefined ? K.sunF[n.sun] : 0.9;
    var by_season = {};
    seasons.forEach(function (s) { by_season[s] = seasonTotals(items, s, K, n.stagger); });
    var design = seasons[0], bestNeed = -1;
    seasons.forEach(function (s) {
      var need = by_season[s].dailyWh / (clim[s] || 1);
      if (need > bestNeed) { bestNeed = need; design = s; }
    });
    var D = by_season[design];
    var runningW = max.apply(null, seasons.map(function (s) { return by_season[s].runningW; }));
    var surgeW = max.apply(null, seasons.map(function (s) { return by_season[s].surgeW; }));
    var dailyWh = D.dailyWh; // the design (hardest) season: the one that needs the most solar
    var peakDailyWh = max.apply(null, seasons.map(function (s) { return by_season[s].dailyWh; }));
    var peakNeed = max.apply(null, seasons.map(function (s) { return by_season[s].runningW + by_season[s].surgeW; }));
    var runningForGen = max.apply(null, seasons.map(function (s) { return by_season[s].runningW; }));
    var criticalWh = D.criticalWh, criticalRunW = D.criticalRunningW;
    var has240 = max.apply(null, seasons.map(function (s) { return by_season[s].has240; }));
    var tags = []; items.forEach(function (it) { it.tags.forEach(function (t) { if (tags.indexOf(t) < 0) tags.push(t); }); });
    var medical = tags.indexOf('medical') >= 0;
    var sunHours = clim[design];

    var comfortEstimates = {};
    ['essentials', 'comfortable', 'normal_life'].forEach(function (lv) {
      if (!P.comfort_levels || !P.comfort_levels[lv]) return;
      var its = applyComfortToItems(poolItems, lv, P, n.household);
      if (n.softStart) its = applySoftStartToItems(its, true);
      if (!its.length) { comfortEstimates[lv] = { runningW: 0, surgeW: 0, dailyWh: 0, itemCount: 0 }; return; }
      var tot = totalsFromItems(its, seasons, K, n.stagger, clim);
      comfortEstimates[lv] = { runningW: tot.runningW, surgeW: tot.surgeW, dailyWh: tot.dailyWh, itemCount: its.length, designSeason: tot.designSeason, label: P.comfort_levels[lv].label };
    });

    // ---------- tier ----------
    var ctx = { tags: tags, metrics: { dailyWh: dailyWh, runningW: runningW, surgeW: surgeW, daysOffgrid: n.days, has240V: has240, criticalWh: criticalWh } };
    var tier = 'A', tierWhy = '', ruleId = '';
    for (var ri = 0; ri < P.recommendation_rules.length; ri++) {
      var rule = P.recommendation_rules[ri];
      if (evalCond(rule.if, ctx)) { tier = rule.tier; tierWhy = rule.why; ruleId = rule.id; break; }
    }
    var T = P.tiers[tier];
    var rent = n.ownRent === 'rent';
    var noFuel = n.fuel === 'none';
    var ownsGen = (n.owned || []).some(function (x) { return x === 'gas_generator' || x === 'propane_or_dual_fuel_generator'; }) || !!n.ownedGenW;
    var sunUsable = sunFactor >= 0.5;

    // ---------- generator size ----------
    var genMinRunning = r0(runningForGen / K.genLoad);      // keep the load at 75% of the running rating
    var genMinStarting = r0(peakNeed);                      // running watts + the biggest single surge
    var genRequired = r0(max(genMinRunning, genMinStarting / 1.25)); // single "running-watt class" number (starting rating is typically about 1.25x running)
    var generator = null;
    var wantsGenerator = !noFuel && (tier === 'C' || tier === 'D' || (tier === 'B' && !sunUsable) || (tier === 'A' && sunFactor === 0));
    var genSizeInfo = { required_running_watts: genRequired, min_running_rating_w: genMinRunning, min_starting_rating_w: genMinStarting, rule: 'running rating >= running W / 0.75 AND starting rating >= running W + biggest surge W', running_w: runningForGen, biggest_surge_w: surgeW };
    var fuelKind = n.fuel === 'propane' ? 'propane' : n.fuel === 'gas' ? 'gas' : 'either';
    function genRating(g) {
      if (fuelKind === 'gas') return g.running_w_gas;
      if (fuelKind === 'propane') return g.running_w_propane;
      return min(g.running_w_gas, g.running_w_propane);
    }
    if (!noFuel) {
      var cands = P.generator_catalog.slice().sort(function (a, b) { return a.running_w_gas - b.running_w_gas; });
      var pick = null;
      cands.forEach(function (g) {
        if (pick) return;
        if (has240 && String(g.outlets).indexOf('240') < 0) return;
        if (genRating(g) >= genMinRunning && g.starting_w >= genMinStarting) pick = g;
      });
      if (!pick) pick = cands[cands.length - 1];
      generator = { id: pick.id, name: pick.name, class: pick.class, running_w: genRating(pick), starting_w: pick.starting_w, outlets: pick.outlets,
        big_enough: genRating(pick) >= genMinRunning && pick.starting_w >= genMinStarting, spec_confidence: pick.spec_confidence };
      if (!generator.big_enough) {
        warnings.push('Your list needs about ' + fmt(genRequired) + ' W, more than the biggest portable generator in the catalog (' + fmt(generator.running_w) + ' W). Remove the biggest loads (central AC, electric heat) or ask a dealer and an electrician about a standby generator or two generators.');
      }
    }
    // ---------- owned gear and the gap ----------
    var owned = resolveOwnedGear(n, P);
    var neededPeak = runningW + surgeW;
    var runningCovered = owned.runningW >= runningW;
    var surgeCovered = owned.startingW >= neededPeak;
    var softStartProduct = null, softStartFixes = false, surgeOnly = false;
    if (runningCovered && !surgeCovered) {
      surgeOnly = true;
      var reducedItems = applySoftStartToItems(items, true);
      var reduced = totalsFromItems(reducedItems, seasons, K, n.stagger, clim);
      if (owned.startingW >= reduced.runningW + reduced.surgeW) {
        softStartFixes = true;
        softStartProduct = pickSoftStartProduct(items, P);
      } else {
        softStartProduct = pickSoftStartProduct(items, P);
      }
    }
    // Size a new generator to the gap (or the full need if they have none).
    if (owned.hasGenerator && !noFuel) {
      if (runningCovered && (surgeCovered || softStartFixes)) {
        generator = { id: null, name: 'Your current generator', class: owned.generators[0] && owned.generators[0].type === 'generator_inverter' ? 'inverter' : 'open_frame', running_w: owned.runningW, starting_w: owned.startingW, outlets: 'see the label', big_enough: true, owned: true, spec_confidence: 'from the gear you entered' };
        genRequired = 0;
      } else if (!runningCovered) {
        var gapRun = max(0, runningW - owned.runningW);
        var gapStart = max(0, neededPeak - owned.startingW);
        genMinRunning = r0(gapRun / K.genLoad);
        genMinStarting = r0(max(gapStart, gapRun + surgeW));
        genRequired = r0(max(genMinRunning, genMinStarting / 1.25));
        var cands2 = P.generator_catalog.slice().sort(function (a, b) { return a.running_w_gas - b.running_w_gas; });
        var pick2 = null;
        cands2.forEach(function (g) {
          if (pick2) return;
          if (has240 && String(g.outlets).indexOf('240') < 0) return;
          if (genRating(g) >= genMinRunning && g.starting_w >= genMinStarting) pick2 = g;
        });
        if (!pick2) pick2 = cands2[cands2.length - 1];
        generator = { id: pick2.id, name: pick2.name, class: pick2.class, running_w: genRating(pick2), starting_w: pick2.starting_w, outlets: pick2.outlets, big_enough: genRating(pick2) >= genMinRunning && pick2.starting_w >= genMinStarting, sized_to: 'gap', owned: false, spec_confidence: pick2.spec_confidence };
      }
    }
    genSizeInfo.owned_running_w = owned.runningW;
    genSizeInfo.owned_starting_w = owned.startingW;
    if (n.ownedGenW) genSizeInfo.owned_generator_w = Number(n.ownedGenW);

    // ---------- wind (computed before solar so a chosen turbine lowers the solar and fuel targets) ----------
    var WM = A.wind_model || { counted_share: 0.5, capacity_factor_cap: 0.25, minimum_useful_avg_mph: 9 };
    var hhWind = (P.climate.households[n.household] || {}).wind || {};
    var siteAvg = { open_windy: 12, some_wind: 10, sheltered: 7, unknown: 7 }[n.wind] || 7;
    var windAvg, windAvgSource;
    if (isFinite(n.windMph) && n.windMph > 0) { windAvg = n.windMph; windAvgSource = 'your number'; }
    else if (typeof hhWind.default_avg_mph === 'number') { windAvg = hhWind.default_avg_mph; windAvgSource = 'area average'; }
    else { windAvg = siteAvg; windAvgSource = 'your answer about the site'; }
    function turbineDailyWh(t) {
      var kwhYr = 0.01328 * t.rotor_ft * t.rotor_ft * windAvg * windAvg * windAvg; // DOE: AEO = 0.01328 x D^2 x V^3
      return min(kwhYr * 1000 / 365, t.rated_w * 24 * WM.capacity_factor_cap);
    }
    var turbines = P.wind_turbines || [{ id: 'w400', label: '400 W, 12 V', rated_w: 400, volts: 12, rotor_ft: 3.8, kit_id: 'pw090' }];
    var turbine = turbines.filter(function (t) { return t.rated_w === n.windTurbineW; })[0] || turbines[0];
    var windEstWh = r0(turbineDailyWh(turbine));
    var windBonus400 = r0(turbineDailyWh(turbines[0]));
    var windLow = windAvg < WM.minimum_useful_avg_mph;
    var windSelected = !!n.useWind && !rent;
    var windCountedWh = windSelected ? r0(windEstWh * WM.counted_share) : 0;
    var windSuitable = tier === 'D' && !rent && (n.wind === 'open_windy' || n.wind === 'some_wind');
    var windNote;
    if (rent) windNote = 'You rent, so a wind turbine is not an option here.';
    else {
      windNote = 'At about ' + r1(windAvg) + ' mph average wind (' + windAvgSource + '), a ' + turbine.label + ' turbine makes roughly ' + fmt(windEstWh) + ' Wh a day, which is about ' + (dailyWh > 0 ? r0(100 * windEstWh / dailyWh) : 0) + '% of the ' + fmt(dailyWh) + ' Wh your list uses.';
      windNote += windLow ? ' Output is low below about 9 to 10 mph average, so wind is a supplement to solar, not a replacement.' : ' That is a useful supplement to solar, but never count on wind alone.';
      if (windSelected) windNote += ' Your plan counts only half of that (' + fmt(windCountedWh) + ' Wh a day) toward solar and fuel, and your battery stays sized for a calm night.';
    }
    var wind = { assumed_avg_mph: r1(windAvg), avg_source: windAvgSource, suitable_to_consider: windSuitable, selected: windSelected,
      bonus_wh_per_day_400w_turbine: windBonus400, turbine: { id: turbine.id, label: turbine.label, rated_w: turbine.rated_w, volts: turbine.volts, rotor_ft: turbine.rotor_ft, kit_id: turbine.kit_id },
      est_wh_per_day: windEstWh, counted_wh_per_day: windCountedWh, low_wind: windLow, minimum_useful_avg_mph: WM.minimum_useful_avg_mph,
      pct_of_daily_need: dailyWh > 0 ? r0(100 * windEstWh / dailyWh) : 0, note: windNote };

    // ---------- solar ----------
    var solarTarget = max(0, (tier === 'C' ? criticalWh : dailyWh) - windCountedWh);
    var effSun = sunHours * sunFactor;
    var solarFull = effSun > 0 ? solarTarget / (effSun * K.derate) : 0;
    var solarCap = { A: 400, B: 800, C: 480, D: K.cap.panels * PANEL_W }[tier];
    var solarW = effSun > 0 ? min(solarFull, solarCap) : 0;
    solarW = solarW > 0 ? ceilTo(solarW, 10) : 0;
    var solarWBeforeOwned = solarW;
    if (owned.panelW > 0) solarW = max(0, solarW - owned.panelW);

    // ---------- battery ----------
    var batDays = min(n.days, K.batDays[tier]);
    var batTarget = tier === 'C' ? criticalWh : dailyWh;
    var batteryWh = r0(batTarget * batDays / K.dod);
    var acNeeded = tier === 'C' ? criticalRunW : runningW;

    function pickStations(whNeed, acNeed, maxUnits) {
      var best = null;
      P.station_catalog.forEach(function (s) {
        var p = CAT[s.id] && CAT[s.id].price;
        if (!p || s.ac_w < acNeed) return;
        var units = ceil(whNeed / s.wh);
        if (units > maxUnits) units = maxUnits;
        var cost = units * p;
        var score = cost + (units * s.wh < whNeed ? 1e6 : 0);
        if (!best || score < best.score || (score === best.score && units < best.units)) best = { id: s.id, units: units, cost: cost, score: score, wh: s.wh, ac_w: s.ac_w, includes_panel_w: s.includes_panel_w || 0, short: units * s.wh < whNeed };
      });
      return best;
    }
    var stationNeedWh = tier === 'C' ? max(batteryWh, 250) : max(batteryWh, 250);
    stationNeedWh = max(0, stationNeedWh - (owned.storedWh || 0));
    var stationMax = tier === 'D' ? K.cap.battery_blocks : 4;
    var station = (stationNeedWh >= 50) ? pickStations(stationNeedWh, min(acNeeded, 2400), stationMax) : null;
    if (acNeeded > 2400 && (tier === 'A' || tier === 'B')) warnings.push('Some loads (' + fmt(acNeeded) + ' W running) are more than the biggest power station in the catalog can handle (2,400 W). Use the generator for those.');

    // ---------- fuel ----------
    var genClass = generator ? generator.class : 'inverter';
    var whPerGal = genClass === 'open_frame' ? K.fe.gasoline_wh_per_gal_open_frame_generator : K.fe.gasoline_wh_per_gal_inverter_generator;
    var whPerLb = genClass === 'open_frame' ? K.fe.propane_wh_per_lb_open_frame_generator : K.fe.propane_wh_per_lb_inverter_generator;
    var solarForFuel = (tier === 'D') ? solarFull : solarW;
    var solarClearWh = solarForFuel * effSun * K.derate;
    var genWhClear = max(0, dailyWh - solarClearWh - windCountedWh);
    var genWhCloudy = max(0, dailyWh - K.cloudy * solarClearWh - windCountedWh);
    var genWhExpected = (1 - K.badShare) * genWhClear + K.badShare * genWhCloudy;
    var usesGenerator = !!generator && wantsGenerator;
    var gasGalDay = genWhExpected / whPerGal, propLbDay = genWhExpected / whPerLb;
    var fuel = {
      applies: usesGenerator,
      generator_wh_per_day_expected: r0(genWhExpected),
      generator_wh_per_day_cloudy_worst: r0(genWhCloudy),
      gasoline_gal_per_day: r1(gasGalDay * 10) / 10,
      propane_lb_per_day: r1(propLbDay),
      days: n.days,
      gasoline_gal_storage: ceil(gasGalDay * n.days * K.reserve),
      propane_lb_storage: ceil(propLbDay * n.days * K.reserve),
      gasoline_cans_5gal: ceil(gasGalDay * n.days * K.reserve / 5),
      propane_20lb_cylinders: ceil(propLbDay * n.days * K.reserve / 20),
      shelf_life: A.fuel_shelf_life,
      note: 'Planning numbers (about ' + fmt(whPerGal) + ' Wh per gallon of gasoline, ' + fmt(whPerLb) + ' Wh per pound of propane at light loads). A real generator burns more at low load and when cold.'
    };
    fuel.gasoline_gal_per_day = r2(gasGalDay);
    var fuelNotes = [];
    if (usesGenerator && fuel.gasoline_gal_storage > 25 && fuelKind !== 'propane') fuelNotes.push(A.gasoline_home_storage_note + ' For ' + n.days + ' days you would need about ' + fuel.gasoline_gal_storage + ' gallons: use propane (' + fuel.propane_20lb_cylinders + ' x 20 lb cylinders or a bulk tank) for the long haul.');
    fuel.notes = fuelNotes;

    var solarDailyOwned = owned.panelW * (sunHours * sunFactor) * K.derate;
    var genFillWh = owned.hasGenerator ? max(0, dailyWh - solarDailyOwned) : 0;
    var ownedDailyWh = r0(solarDailyOwned + (owned.hasGenerator ? genFillWh : 0));
    var fuelDaysOnHand = null;
    if (owned.hasGenerator && (owned.gasoline_gal > 0 || owned.propane_lb > 0)) {
      var daysGas = (gasGalDay > 0 && owned.gasoline_gal > 0) ? (owned.gasoline_gal / gasGalDay) : 0;
      var daysProp = (propLbDay > 0 && owned.propane_lb > 0) ? (owned.propane_lb / propLbDay) : 0;
      // If the generator can use either fuel, the days add. If it is gas-only or propane-only, count only that fuel.
      var fuels = owned.generators.map(function (g) { return g.fuel; }).join(' ');
      var canGas = /gas|either|gasoline/i.test(fuels);
      var canProp = /propane|either/i.test(fuels);
      fuelDaysOnHand = r1((canGas ? daysGas : 0) + (canProp ? daysProp : 0));
    }
    var dailyCovered = solarDailyOwned >= dailyWh || (owned.hasGenerator && genFillWh >= 0 && (fuelDaysOnHand == null || fuelDaysOnHand >= n.days) && runningCovered && (surgeCovered || softStartFixes));
    if (!owned.hasGenerator && !owned.hasStation && owned.panelW <= 0 && owned.storedWh <= 0) dailyCovered = false;
    if (owned.hasGenerator && runningCovered && (surgeCovered || softStartFixes)) dailyCovered = (fuelDaysOnHand == null || fuelDaysOnHand >= n.days);
    if (!owned.hasGenerator && solarDailyOwned + owned.storedWh / max(n.days, 1) >= dailyWh) dailyCovered = true;
    var fuelOk = (fuelDaysOnHand == null) || (fuelDaysOnHand >= n.days) || !owned.hasGenerator || (solarDailyOwned >= dailyWh);
    var gapCovered = runningCovered && (surgeCovered || softStartFixes) && dailyCovered && fuelOk && !(softStartFixes && !n.softStart);
    // Owned-plus-kit is not yet "covered" until they have the kit; electrical coverage without the kit is false.
    if (softStartFixes && !n.softStart) gapCovered = false;
    if (fuelDaysOnHand != null && fuelDaysOnHand < n.days && owned.hasGenerator && solarDailyOwned < dailyWh) gapCovered = false;
    var gapDaily = 0;
    if (!owned.hasGenerator) gapDaily = max(0, dailyWh - solarDailyOwned);
    else if (fuelDaysOnHand != null && fuelDaysOnHand < n.days && solarDailyOwned < dailyWh) gapDaily = r0(max(0, dailyWh - solarDailyOwned));
    var gap = {
      runningW: max(0, r0(runningW - owned.runningW)),
      surgeW: max(0, r0(neededPeak - owned.startingW)),
      dailyWh: r0(gapDaily),
      fuelDaysOnHand: fuelDaysOnHand,
      covered: !!gapCovered,
      runningCovered: runningCovered,
      surgeCovered: surgeCovered,
      surgeOnly: surgeOnly,
      softStartFixes: softStartFixes,
      dailyCovered: !!dailyCovered
    };
    fuel.fuelDaysOnHand = fuelDaysOnHand;
    owned.solarDailyWh = r0(solarDailyOwned);
    owned.dailyWh = ownedDailyWh;

    // ---------- small-space electric heater and window AC: what it takes to run them from batteries and solar ----------
    var smallSpace = null;
    var smallItems = items.filter(function (it) { return it.tags.indexOf('small_space') >= 0 || it.id === 'space_heater'; });
    if (smallItems.length) {
      var best = null;
      var perSeason = [];
      seasons.forEach(function (s) {
        var its = smallItems.filter(function (it) { return it.seasons.indexOf(s) >= 0; });
        if (!its.length) return;
        var wh = 0, run = 0, surge = 0;
        its.forEach(function (it) { wh += it.running_w * it.qty * it.hours * it.duty * K.loss; run += it.running_w * it.qty; if (it.surge_w > surge) surge = it.surge_w; });
        var heat = its.some(function (it) { return it.id.indexOf('space_heater') === 0; });
        var cool = its.some(function (it) { return it.id.indexOf('window_ac') === 0; });
        perSeason.push({ season: s, wh: wh, run: run, surge: surge, heat: heat, cool: cool });
        if (!best || wh > best.wh) best = { season: s, wh: wh, run: run, surge: surge };
      });
      if (best) {
        var sunS = (clim[best.season] || 1) * sunFactor;
        var has1500 = smallItems.some(function (it) { return it.id === 'space_heater'; });
        smallSpace = { season: best.season, wh_per_day: r0(best.wh), running_w: r0(best.run), surge_w: r0(best.surge),
          battery_wh_to_run_on_battery: r0(best.wh / K.dod), power_stations_1kwh: ceil(best.wh / K.dod / 1000),
          solar_w_to_run_on_solar: ceilTo(best.wh / (sunS * K.derate), 10),
          has_1500w_heater: has1500, ids: smallItems.map(function (it) { return it.id; }) };
        var what = function (p) { return p.heat && p.cool ? 'small heater and air conditioner' : p.heat ? 'small electric heater' : 'window air conditioner'; };
        var lines = perSeason.map(function (p) {
          return 'On a ' + p.season + ' day your ' + what(p) + ' uses about ' + fmt(r0(p.wh)) + ' Wh and pulls about ' + fmt(r0(p.run)) + ' W' + (p.surge ? ' (an extra ' + fmt(r0(p.surge)) + ' W for a moment to start)' : '') + '.';
        });
        smallSpace.note = lines.join(' ') + ' To run only the ' + best.season + ' load from power stations you would need about ' + fmt(smallSpace.battery_wh_to_run_on_battery) + ' Wh of battery (about ' + smallSpace.power_stations_1kwh + ' stations of 1 kWh) and about ' + fmt(smallSpace.solar_w_to_run_on_solar) + ' W of solar panels. A generator is the cheaper way to run them.' +
          (has1500 ? ' A 1,500 W heater empties a 1 to 2 kWh power station in about an hour, so use the 750 W low setting, a heated blanket, or the generator.' : '');
      }
    }

    // ---------- shopping list ----------
    var shop = [];
    function pname(id) {
      var c = CAT[id];
      if (!c) return 'a listed item';
      return c.generic_name || c.name;
    }
    function nightsLabel(n) {
      if (n == null) return 'about 0.8-1 night dry, depending on pressure';
      var core = (n === 1) ? 'about 1 night per charge' : (n > 1 ? ('about ' + n + ' nights per charge') : ('about ' + n + ' of a night per charge'));
      return core + ' with the humidifier off (about 0.8-1 night dry, depending on pressure)';
    }
    var PW044_NOTE = 'Not priced: refill or exchange locally at Walmart, Tractor Supply or a propane dealer. Typical cage exchanges in late 2026 were about $20-$27 and often hold 15 lb, not a full 20 lb; a local refill of your own cylinder is often a better value. Check your store. Not included in the total.';
    function addItem(id, qty, reason, phase, opts) {
      if (!CAT[id] || qty <= 0) return;
      opts = opts || {};
      var c = CAT[id];
      var priced = (typeof c.price === 'number');
      var exists = shop.filter(function (s) { return s.id === id; })[0];
      if (exists) {
        exists.qty += qty;
        exists.line_total = priced ? r2(c.price * exists.qty) : null;
        if (opts.priority != null && (exists.priority == null || opts.priority < exists.priority)) exists.priority = opts.priority;
        return;
      }
      var priceNote = opts.price_note || (!priced ? 'No confirmed online price; not included in the total.' : null);
      if (id === 'pw044' && !priced) priceNote = PW044_NOTE;
      shop.push({
        id: id, name: c.name, generic_name: c.generic_name, qty: qty,
        price: priced ? c.price : null, price_status: priced ? c.price_status : (c.price_status || 'not_priced'),
        line_total: priced ? r2(c.price * qty) : null, url: c.url || null,
        reason: reason, phase: phase, priority: opts.priority != null ? opts.priority : 50,
        pick_one_of: opts.pick_one_of || undefined, unpriced: !priced, price_note: priceNote
      });
    }
    var cpapQty = 0; items.forEach(function (it) { if (it.tags.indexOf('cpap') >= 0) cpapQty += it.qty; });
    var med = null;
    if (medical) {
      var cw = cpapWatts(items);
      var make = n.cpapMake;
      var medItems = [], nightsPer = cw ? r1(95 * 0.85 / (cw * 8)) : null;
      if (cpapQty > 0) {
        if (make === 'philips_dreamstation') { medItems.push(['pw024', cpapQty], ['pw025', cpapQty]); }
        else if (make === 'resmed_airsense_11') { medItems.push(['pw020', cpapQty], ['pw022', cpapQty]); }
        else if (make === 'resmed_airsense_10') { medItems.push(['pw020', cpapQty], ['pw023', cpapQty]); }
        else if (make === 'resmed_airmini') { medItems.push(['pw020', cpapQty]); }
        else { medItems.push(['pw020', cpapQty]); }
        medItems.push(['pw030', 1]);
      }
      if (tags.indexOf('meds') >= 0) { medItems.push(['pw070', 1], ['pw071', 1]); }
      var unknownMake = (make === 'other_or_unknown');
      med = { cpap_count: cpapQty, nights_per_battery_estimate: nightsPer, products: medItems.filter(function (m) { return m[1] > 0; }).map(function (m) { return m[0]; }),
        battery_only_option: 'A 95 Wh CPAP battery runs ' + nightsLabel(nightsPer) + ', with no generator at all. Recharge it by day from the power station or a solar panel. Keep one fully charged battery per CPAP user.',
        cable_note: unknownMake ? ('Pick the cable that matches your machine. We listed the ' + pname('pw022') + ', and the ' + pname('pw023') + ' is the alternative. A Philips DreamStation uses a ' + pname('pw024') + ' and its cable kit. Tell us the make and model to pick for you.') : null,
        oxygen_note: tags.indexOf('oxygen') >= 0 ? FLAG_TEXT.life_support_call_supplier : null };
    }
    if (med) {
      med.products.forEach(function (id) {
        var q = (id === 'pw071' || id === 'pw070' || id === 'pw030') ? 1 : cpapQty;
        addItem(id, q, 'Battery-only plan for the CPAP and medicines (works with no generator).', 1, { priority: 10 });
      });
      if (n.cpapMake === 'other_or_unknown' && cpapQty > 0) {
        addItem('pw022', 1, 'Pick the cable that matches your machine (this is the ' + pname('pw022') + '; the ' + pname('pw023') + ' is the alternative).', 1, { priority: 12, pick_one_of: ['pw022', 'pw023'] });
      }
    }
    // safety
    var hasFuel = usesGenerator || (tier === 'C' || tier === 'D');
    addItem('pw100', 1, 'Carbon monoxide alarms for the sleeping areas.', 1, { priority: 20 });
    // station + panels
    var genElectricallyCovers = owned.hasGenerator && runningCovered && (surgeCovered || softStartFixes);
    if (genElectricallyCovers) { station = null; }
    var stationUsed = null;
    if (station && !(tier === 'C' && !criticalWh)) {
      stationUsed = station;
      addItem(station.id, station.units, 'Power station(s): about ' + fmt(station.units * station.wh) + ' Wh total for ' + (tier === 'C' ? 'the critical loads (CPAP, phones, lights, medicines)' : 'your loads'), 1, { priority: 30 });
    }
    var panelCount = 0;
    if (solarW > 0 && !genElectricallyCovers) {
      var bundled = stationUsed ? stationUsed.includes_panel_w * stationUsed.units : 0;
      panelCount = ceil(max(0, solarW - bundled) / PANEL_W);
      if (panelCount > 0) addItem('pw011', panelCount, 'About ' + fmt(solarW) + ' W of solar panels (portable, ' + PANEL_W + ' W each' + (bundled ? ', plus ' + bundled + ' W that comes with the station' : '') + ').', 2, { priority: 20 });
      if (panelCount > 0) addItem('pw013', ceil(panelCount / 2), 'Solar extension cable(s) so the panels sit in the sun, not by the station.', 2, { priority: 25 });
    }
    // generator route
    var skipNewGenerator = (owned.hasGenerator && (gap.covered || (runningCovered && (surgeCovered || softStartFixes)))) || !!(generator && generator.owned);
    if (usesGenerator && generator && generator.id && !skipNewGenerator) {
      var reasonGen = owned.hasGenerator ? ('Generator sized for the remaining gap of about ' + fmt(genRequired) + ' W (' + generator.name + '). Your current generator covers about ' + fmt(owned.runningW) + ' running watts.') : ('Generator sized for ' + fmt(genRequired) + ' W (' + generator.name + ').');
      addItem(generator.id, 1, reasonGen, 2, { priority: 10 });
    }
    if (softStartFixes && softStartProduct && !n.softStart) {
      addItem(softStartProduct.id || softStartProduct.key, 1, 'Soft-start kit for the ' + acNameFromItems(items) + ': cuts the start-up jolt so your current generator can start it. An HVAC technician should install a kit on a central AC.', 2, { priority: 15 });
    }
    var fuelAlreadyCovers = (fuelDaysOnHand != null && fuelDaysOnHand >= n.days);
    if (usesGenerator && !fuelAlreadyCovers) {
      var daysStillNeeded = (fuelDaysOnHand != null) ? max(0, n.days - fuelDaysOnHand) : n.days;
      var cans = max(1, min(ceil(gasGalDay * daysStillNeeded * K.reserve / 5) || 1, 5));
      var props = max(1, min(ceil(propLbDay * daysStillNeeded * K.reserve / 20) || 1, 4));
      if (daysStillNeeded > 0.05) {
      if (fuelKind !== 'propane') { addItem('pw125', cans, 'Gasoline cans (store outdoors; rotate every 6-12 months)' + (fuelDaysOnHand != null ? ': enough for the remaining ' + r1(daysStillNeeded) + ' days.' : '.'), 2, { priority: 40 }); addItem('pw124', ceil(cans / 2) || 1, 'Fuel stabilizer for stored gasoline.', 2, { priority: 45 }); addItem('pw126', 1, 'Funnel with screen.', 3, { priority: 30 }); }
      if (fuelKind !== 'gas') { addItem('pw044', props, 'Propane cylinders (stores for years; refill or exchange locally)' + (fuelDaysOnHand != null ? ': enough for the remaining ' + r1(daysStillNeeded) + ' days.' : '.'), 2, { priority: 42, price_note: PW044_NOTE }); }
      }
    }
    if (usesGenerator && !(generator && generator.owned && (rent))) {
      if (!rent && (tier === 'C' || tier === 'D') && !owned.generators.some(function (g) { return g.type === 'generator_standby'; })) {
        var interlockOk = ['square_d', 'unknown'].indexOf(n.panel) >= 0;
        if (n.panel === 'square_d') addItem('pw051', 1, 'Interlock kit for a Square D panel (an electrician installs it; permit may apply).', 3, { priority: 10 });
        else addItem('pw050', 1, 'Transfer switch (an electrician installs it). An interlock kit only fits certain panels (the ' + pname('pw051') + ' fits Square D).', 3, { priority: 10 });
        addItem('pw052', 1, 'Outdoor generator inlet box with cord (electrician mounts it).', 3, { priority: 12 });
        addItem('pw053', 1, 'Heavy 30 A generator cord (keeps the generator 20 ft from the house).', 2, { priority: 30 });
      } else if (rent && (tier === 'C' || tier === 'D' || usesGenerator)) {
        addItem('pw054', 2, 'Heavy 12-gauge outdoor extension cords (renters: no panel work; run cords from the generator outdoors).', 2, { priority: 35 });
      }
      if (!skipNewGenerator) {
        addItem('pw103', 1, 'Generator cover/tent for rain and snow (follow the maker).', 3, { priority: 20 });
        if (generator && generator.class === 'open_frame') addItem('pw104', 1, 'Wheel kit for a heavy generator.', 3, { priority: 22 });
      }
      ['pw120', 'pw122', 'pw128'].forEach(function (id) { addItem(id, 1, 'Upkeep supplies for the generator.', 3, { priority: 30 }); });
      addItem('pw129', 1, 'Multimeter for checking batteries, fuses and cords.', 3, { priority: 40 });
    }
    // tier D extras
    if (tier === 'D') {
      addItem('pw131', 1, 'Panel cleaning kit.', 3, { priority: 45 }); addItem('pw134', 1, 'MC4 crimp tool for solar wiring.', 3, { priority: 40 });
      if (windSuitable && !windSelected) { addItem('pw090', 1, 'Small wind turbine kit (only if your measured wind averages 10+ mph).', 3, { priority: 50 }); addItem('pw091', 1, 'Wind and solar controller.', 3, { priority: 52 }); addItem('pw092', 1, 'Guyed tower kit.', 3, { priority: 54 }); }
    }
    if (windSelected) {
      addItem(turbine.kit_id, 1, 'Small wind turbine (' + turbine.label + ', with charge controller). ' + (windLow ? 'Average wind is low here, so expect only a small supplement.' : 'Counted at half of its estimated output.'), 3, { priority: 50 });
      addItem('pw145', 1, 'Dump load for the wind charge controller (required so the turbine never runs unloaded).', 3, { priority: 51 });
      addItem('pw091', 1, 'Optional: one controller for wind and solar together.', 3, { priority: 52 });
      addItem('pw092', 1, 'Tower or mast (check local zoning and height limits first).', 3, { priority: 54 });
      addItem('pw146', 1, 'Fused wiring, disconnect and grounding for the turbine.', 3, { priority: 56 });
    }
    shop.sort(function (a, b) {
      if (a.phase !== b.phase) return a.phase - b.phase;
      var pa = a.priority != null ? a.priority : 50, pb = b.priority != null ? b.priority : 50;
      if (pa !== pb) return pa - pb;
      return a.id < b.id ? -1 : (a.id > b.id ? 1 : 0);
    });
    var priced = shop.filter(function (s) { return s.line_total !== null; });
    var totalCost = r2(priced.reduce(function (s, x) { return s + x.line_total; }, 0));
    var unpricedItems = shop.filter(function (s) { return s.line_total === null; });
    var unpriced = unpricedItems.map(function (s) { return s.id; });
    var phaseTotals = { 1: 0, 2: 0, 3: 0 };
    priced.forEach(function (s) { phaseTotals[s.phase] += s.line_total; });
    var budgetInfo = null;
    var bt = Number(n.budgetTotal) || null, bm = Number(n.budgetMonthly) || null;
    if (bt || bm) {
      budgetInfo = { total_cost: totalCost, phase_totals: { phase1_safety_and_medical_and_station: r2(phaseTotals[1]), phase2_solar_generator_cords: r2(phaseTotals[2]), phase3_electrician_upkeep_extras: r2(phaseTotals[3]) } };
      if (bt) { budgetInfo.budget_total = bt; budgetInfo.fits = totalCost <= bt; var cum = 0, fitPh = 0; [1, 2, 3].forEach(function (p) { cum += phaseTotals[p]; if (cum <= bt) fitPh = p; }); budgetInfo.phases_that_fit = fitPh; }
      if (bm) { budgetInfo.budget_monthly = bm; budgetInfo.months_to_buy_everything = ceil(totalCost / bm); }
    }

    if (budgetInfo && budgetInfo.budget_total && !budgetInfo.fits) {
      budgetInfo.advice = 'This plan costs about ' + money(totalCost) + ', more than your ' + money(budgetInfo.budget_total) + ' budget. Buy in phases: phase 1 (safety, medical battery and power station) is about ' + money(phaseTotals[1]) + '; phase 2 (solar, generator, cords) about ' + money(phaseTotals[2]) + '; phase 3 (electrician work, upkeep supplies, extras) about ' + money(phaseTotals[3]) + '. You can also drop loads from the list (electric heat, dryer, central AC are the most expensive) and the plan will shrink.';
    }
    // ---------- plain-English explanation ----------
    var kwh = r1(dailyWh / 1000);
    explain.push('Together, the things you picked use about ' + fmt(dailyWh) + ' watt-hours a day (about ' + kwh + ' kWh). That is the "fuel tank" your backup power has to fill every day.');
    explain.push(surgeW > 0 ? 'At the same moment they pull about ' + fmt(runningW) + ' watts, and the biggest motor needs an extra ' + fmt(surgeW) + ' watts for a couple of seconds to start. So the generator or power station has to deliver about ' + fmt(runningW + surgeW) + ' watts at its peak.' : 'At the same moment they pull about ' + fmt(runningW) + ' watts, and nothing on your list needs a big start-up jolt.');
    explain.push(tierWhy);
    var solarCover = (effSun > 0 && dailyWh > 0) ? min(100, r0(100 * solarW * effSun * K.derate / dailyWh)) : 0;
    if (smallSpace) explain.push(smallSpace.note);
    if (windSelected) explain.push(windNote);
    explain.push('Your best fit is ' + T.label + '.');
    if (design === 'summer' && seasons.length > 1) explain.push('Summer (fans and air conditioning) is the heavier season for this house, so solar is sized for summer.');
    else if (seasons.length > 1) explain.push('Winter (short days and heat) is the hardest season for this house, so solar is sized for winter.');
    var ownedCoversElec = owned.hasGenerator && runningCovered && (surgeCovered || softStartFixes);
    if (tier === 'A' && !ownedCoversElec) explain.push('You do not need a generator. A power station of about ' + fmt(batteryWh) + ' Wh (' + batDays + ' day' + (batDays > 1 ? 's' : '') + ' of your loads) plus about ' + fmt(solarW) + ' W of solar panels keeps phones, lights and the CPAP going.');
    if (tier === 'B' && !ownedCoversElec) explain.push(usesGenerator ? 'Your sun is limited, so a small quiet generator (' + (generator ? generator.name : 'about 2,000 W') + ') is the better choice, with a power station for night.' : 'A power station of about ' + fmt(batteryWh) + ' Wh with about ' + fmt(solarW) + ' W of solar panels covers about ' + solarCover + '% of your daily need on a clear day. A small generator is the backup for cloudy weeks.');
    if (tier === 'C' && !ownedCoversElec) explain.push('Because of the ' + (tags.indexOf('well_pump') >= 0 ? 'well pump' : tags.indexOf('ac') >= 0 ? 'air conditioner' : 'heat or large loads') + ', you need a generator of about ' + fmt(genRequired) + ' watts' + (generator ? ' (' + generator.name + ')' : '') + ', connected safely by an electrician, plus a power station of about ' + fmt(batteryWh) + ' Wh for the critical items.');
    if (tier === 'D' && !ownedCoversElec) explain.push('For ' + n.days + '+ days you need to make your own power: about ' + fmt(solarFull) + ' W of solar panels (' + ceil(solarFull / PANEL_W) + ' panels), a battery bank of about ' + fmt(batteryWh) + ' Wh, and a generator of about ' + fmt(genRequired) + ' W for bad-weather days. The shopping list below is a starter (up to ' + K.cap.panels + ' portable panels and ' + K.cap.battery_blocks + ' battery blocks); a system this big is normally quoted by an installer.');
    if (usesGenerator && !ownedCoversElec) explain.push('On a typical bad-weather mix, the generator burns about ' + fuel.gasoline_gal_per_day + ' gallons of gasoline or ' + fuel.propane_lb_per_day + ' lb of propane a day. For ' + n.days + ' days, store about ' + fuel.gasoline_gal_storage + ' gal of gasoline or ' + fuel.propane_20lb_cylinders + ' propane 20 lb cylinders.');
    if (usesGenerator && ownedCoversElec) explain.push('On a typical day the generator would burn about ' + fuel.gasoline_gal_per_day + ' gallons of gasoline or ' + fuel.propane_lb_per_day + ' lb of propane at this load.');
    fuelNotes.forEach(function (x) { explain.push(x); });
    if (owned.hasGenerator || owned.hasStation || owned.panelW || owned.storedWh) {
      if (gap.covered) {
        explain.push('Your current generator covers it' + (owned.display_w ? ' (about ' + fmt(owned.runningW) + ' running watts)' : '') + '.');
        if (fuelDaysOnHand != null) explain.push('The fuel you already have on hand would last about ' + fuelDaysOnHand + ' days at this load.');
      } else if (surgeOnly && softStartFixes) {
        explain.push('Your ' + fmt(owned.display_w) + ' W generator runs everything except the ' + acNameFromItems(items) + '\'s startup; a soft-start kit fixes that.');
        explain.push('Starting motors one at a time also helps, but the air conditioner\'s start-up jolt is still the one to fix.');
      } else if (surgeOnly) {
        explain.push('Your ' + fmt(owned.display_w) + ' W generator can keep everything running, but it may not handle the ' + acNameFromItems(items) + '\'s start-up jolt. A soft-start kit or starting motors one at a time may help; if not, you need a generator with a higher starting rating.');
      } else if (fuelDaysOnHand != null && fuelDaysOnHand < n.days && runningCovered && (surgeCovered || softStartFixes)) {
        explain.push('Your current generator can run this list, but the fuel you have on hand would last about ' + fuelDaysOnHand + ' days, short of the ' + n.days + ' days you wanted.');
      } else if (owned.hasGenerator && !runningCovered) {
        explain.push('Your ' + fmt(owned.display_w) + ' W generator covers about ' + fmt(owned.runningW) + ' of the ' + fmt(runningW) + ' running watts this list needs. We sized a generator for the remaining gap.');
      } else if (!owned.hasGenerator && (owned.hasStation || owned.panelW)) {
        var ess = comfortEstimates.essentials || {};
        var comf = comfortEstimates.comfortable || {};
        if (n.comfort === 'comfortable' || !n.comfort) {
          if (owned.solarDailyWh + owned.storedWh >= (ess.dailyWh || 0) && owned.solarDailyWh + owned.storedWh < dailyWh) {
            explain.push('The power station and solar you already have would cover an essentials-only day, but not this comfortable-level day (about ' + fmt(dailyWh) + ' watt-hours).');
          }
        }
        if (owned.solarDailyWh) explain.push('Your panels would make about ' + fmt(owned.solarDailyWh) + ' watt-hours on a clear ' + (design === 'summer' ? 'summer' : 'winter') + ' day.');
      }
    }
    if (n.comfort && P.comfort_levels && P.comfort_levels[n.comfort]) {
      explain.push('These totals are for the "' + P.comfort_levels[n.comfort].label + '" comfort level. Essentials would be about ' + fmt((comfortEstimates.essentials || {}).dailyWh || 0) + ' watt-hours a day; comfortable about ' + fmt((comfortEstimates.comfortable || {}).dailyWh || 0) + '; normal life about ' + fmt((comfortEstimates.normal_life || {}).dailyWh || 0) + '.');
    }
    if (med) explain.push(med.battery_only_option);
    if (unpricedItems.length) {
      explain.push('These items have no confirmed online price and are not in the total: ' + unpricedItems.map(function (s) { return s.generic_name || s.name; }).join('; ') + '.');
    }
    if (budgetInfo && budgetInfo.advice) explain.push(budgetInfo.advice);
    if (noFuel && (has240 || tier === 'C' || tier === 'D')) explain.push('You chose no generator. Without one, a 240 V well pump, a central AC and electric heat will not run from portable batteries. Consider a hand pump, a window AC and wood or propane heat.');
    if (rent && (tier === 'C' || tier === 'D')) explain.push('You rent, so we skipped the electrician items. Run the generator outdoors and use cords to power the things you can plug in; hard-wired items cannot run from it.');
    if (!sunUsable) explain.push('Your spot has little or no sun, so solar is not practical there: use a generator and keep the battery charged from it.');
    var flagSet = {};
    items.forEach(function (it) { it.flags.forEach(function (f) { if (FLAG_TEXT[f] && !flagSet[f]) { flagSet[f] = it.name; } }); });
    Object.keys(flagSet).forEach(function (f) { if (f !== 'battery_only_option') warnings.push(flagSet[f] + ': ' + FLAG_TEXT[f]); });
    if (items.some(function (it) { return it.id === 'central_ac_2ton' || it.id === 'central_ac_3_4ton'; }) && !n.softStart) warnings.push('Central AC: ask an HVAC technician about a soft-start kit; it greatly reduces the start-up jolt and the generator size.');

    // ---------- recommendations[] ----------
    var sysIds = (T.products.core || []).slice();
    recs.push({ id: 'system', kind: 'system', tier: tier, title: T.label, plain: T.one_line,
      product_ids: shop.filter(function (s) { return s.phase <= 2; }).map(function (s) { return s.id; }), why: tierWhy,
      cost_estimate: totalCost, cost_range_for_tier: T.cost_range_usd });
    if (med) recs.push({ id: 'medical', kind: 'medical', title: 'Battery-only plan for the CPAP and medicines', plain: med.battery_only_option, product_ids: med.products, note: med.cable_note });
    if (solarW > 0) recs.push({ id: 'solar', kind: 'solar', title: 'Solar: about ' + fmt(solarW) + ' W of panels', plain: 'Sized for ' + (design === 'summer' ? 'summer' : 'winter') + ' sun (' + sunHours + ' peak sun hours at your location, x ' + sunFactor + ' for your site, x 0.75 for real-world losses).', product_ids: ['pw011', 'pw013', 'pw001'].filter(function (x) { return CAT[x]; }), watts_full_need: r0(solarFull) });
    if (usesGenerator) recs.push({ id: 'fuel', kind: 'fuel', title: 'Fuel to store for ' + n.days + ' days', plain: fuel.gasoline_gal_storage + ' gal of stabilized gasoline or ' + fuel.propane_20lb_cylinders + ' x 20 lb propane cylinders (planning numbers).', product_ids: ['pw124', 'pw125', 'pw044'] });
    recs.push({ id: 'safety', kind: 'safety', title: 'Safety', plain: T.safety.join(' '), product_ids: ['pw100', 'pw101', 'pw102'] });
    if (usesGenerator) recs.push({ id: 'maintenance', kind: 'maintenance', title: 'Upkeep', plain: T.maintenance.join(' '), product_ids: ['pw120', 'pw122', 'pw124', 'pw128', 'pw129'] });
    if (windSelected) recs.push({ id: 'wind', kind: 'wind', title: 'Wind: ' + turbine.label + ' turbine, about ' + fmt(windEstWh) + ' Wh a day', plain: wind.note + ' Pair it with solar and a battery; a charge controller with a dump load, a tower and heavy wiring are part of the cost.', product_ids: [turbine.kit_id, 'pw145', 'pw091', 'pw092', 'pw146'].filter(function (x) { return CAT[x]; }), wh_per_day: windEstWh, counted_wh_per_day: windCountedWh });
    else if (windSuitable) recs.push({ id: 'wind', kind: 'wind', title: 'Wind (bonus only)', plain: wind.note, product_ids: ['pw090', 'pw091', 'pw092'] });
    var avoid = items.filter(function (it) { return it.flags.indexOf('avoid_on_backup') >= 0; }).map(function (it) { return it.id; });
    if (avoid.length) recs.push({ id: 'avoid', kind: 'avoid', title: 'Think twice about these on backup power', plain: 'These use a lot of power: ' + avoid.join(', ') + '. See each item for a cheaper way (propane heater, camp stove, fans, a closed-off room).', appliance_ids: avoid });

    // all-weather
    var hh = P.climate.households[n.household] || {};
    var allWeather = JSON.parse(JSON.stringify(T.all_weather));
    if (hh.all_weather_notes) allWeather.household_notes = hh.all_weather_notes;
    if (windSuitable || windSelected) allWeather.calm = allWeather.calm + ' Wind (if your site is windy) can add power on stormy nights, but never count on it.';

    return {
      runningW: runningW, surgeW: surgeW, dailyWh: dailyWh, recommendations: recs,
      tier: tier, tierLabel: T.label, tierRule: ruleId, tierSummary: T.one_line,
      generatorRequiredW: genRequired, generator: generator, generatorSizing: genSizeInfo,
      batteryWh: batteryWh, batteryDays: batDays, station: stationUsed ? { id: stationUsed.id, units: stationUsed.units, wh_each: stationUsed.wh, ac_w_each: stationUsed.ac_w } : null,
      solarW: solarW, solarCoveragePct: solarCover, peakDailyWh: peakDailyWh, solarWFullNeed: r0(solarFull), panelCount: panelCount, sunHoursUsed: sunHours, sunFactor: sunFactor, designSeason: design,
      fuel: fuel, smallSpace: smallSpace, gap: gap, owned: owned, comfort_estimates: comfortEstimates, comfort: n.comfort || null, wind: wind, medical: med,
      shoppingList: shop, totalCost: totalCost, unpricedIds: unpriced, unpriced: unpricedItems.map(function (s) { return { id: s.id, name: s.generic_name || s.name, price_note: s.price_note }; }), budget: budgetInfo,
      criticalWh: criticalWh, by_season: by_season,
      suggestedProductIds: shop.map(function (s) { return s.id; }),
      allWeather: allWeather, explain: explain, warnings: warnings,
      breakdown: items.map(function (it) { return { id: it.id, name: it.name, qty: it.qty, running_w: it.running_w, hours: it.hours, duty_cycle: it.duty, wh_per_day: r0(it.running_w * it.qty * it.hours * it.duty * K.loss) }; }),
      assumptions_used: { loss_factor: K.loss, battery_dod: K.dod, solar_derate: K.derate, generator_max_load: K.genLoad, cloudy_fraction: K.cloudy, bad_weather_share: K.badShare, fuel_reserve: K.reserve, sun_hours_planning: clim, sun_site_factor: sunFactor }
    };
  }

  return { plan: plan };
});
