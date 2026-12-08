"""Rebuild weekly-health.json against the current health.json (Dec 4, 2026 CPAP / hearing-aid correction).
- Drops scheduled lines whose item no longer exists in health.json (old CPAP lines).
- Adds unpriced hearing-aid supplies to the first open week after the last purchase week, as $0 lines to confirm.
- Recomputes week costs, running totals, last purchase week and the top-level totals.
Usage: python3 rebuild-weekly-health.py <data-dir>
"""
import json, sys, os, re

root = sys.argv[1]

def health_keys(h):
    keys = set()
    for c in h.get("categories", []):
        for i in c.get("items", []):
            keys.add(i["key"])
    for i in (h.get("dog") or {}).get("items", []):
        keys.add(i["key"])
    for extra in ("pantry_gear", "prescriptions_and_cpap", "children_optional", "optional_extras"):
        v = h.get(extra)
        items = []
        if isinstance(v, dict):
            for val in v.values():
                if isinstance(val, list):
                    items.extend(val)
        elif isinstance(v, list):
            items = v
        for i in items:
            if isinstance(i, dict) and i.get("key"):
                keys.add(i["key"])
    return keys

for hh in sorted(os.listdir(os.path.join(root, "households"))):
    d = os.path.join(root, "households", hh)
    hp, wp = os.path.join(d, "health.json"), os.path.join(d, "weekly-health.json")
    if not (os.path.exists(hp) and os.path.exists(wp)):
        continue
    h, w = json.load(open(hp)), json.load(open(wp))
    keys = health_keys(h)
    dropped = []
    for wk in w["weeks"]:
        keep = []
        for it in wk["items"]:
            if it["key"] in keys:
                keep.append(it)
            else:
                dropped.append((wk["week"], it["key"], it["cost"]))
        wk["items"] = keep
        wk["dog_items"] = [it for it in wk.get("dog_items", []) if it["key"] in keys]
    scheduled = {it["key"] for wk in w["weeks"] for it in wk["items"] + wk.get("dog_items", [])}
    added = []
    for c in h.get("categories", []):
        if not c["category"].lower().startswith("hearing"):
            continue
        new = [i for i in c["items"] if i["key"] not in scheduled]
        if not new:
            continue
        last = max([wk["week"] for wk in w["weeks"] if wk["items"] or wk.get("dog_items")] or [0])
        target = next((wk for wk in w["weeks"] if wk["week"] > last and not wk["items"]), None)
        if target is None:
            continue
        target["theme"] = c["category"]
        target["stores"] = ["Pharmacy or audiologist"]
        target["note"] = "Not priced yet. Confirm battery size (or rechargeable), wax guards and domes with the audiologist before buying."
        for i in new:
            target["items"].append({
                "key": i["key"], "item": i["name"], "packs": i.get("year_qty") or 1, "pack": i.get("clean_pick") or i.get("unit", ""),
                "quantity": i.get("year_qty") or 1, "unit": i.get("unit", "each"), "cost": 0, "store": i.get("best_store", ""),
                "url": i.get("url") or None, "status": "not_priced", "ebt_eligible": False, "rotate": bool(i.get("rotation")), "dog": False,
            })
            added.append(i["key"])
    if not any(k.startswith("cpap") or "cpap" in k for k in keys) and not any("CPAP" in json.dumps(i) for i in (h.get("prescriptions_and_cpap") or {}).get("cpap_items", [])):
        for wk in w["weeks"]:
            t = wk.get("theme") or ""
            t2 = re.sub(r"\s*\+\s*CPAP\b|\bCPAP\s*\+\s*", "", t).strip()
            if t2 != t:
                wk["theme"] = t2 or "Reserve week"
    budget = w.get("weekly_budget", 50)
    run = 0.0
    for wk in w["weeks"]:
        people = round(sum(it["cost"] for it in wk["items"]), 2)
        dog = round(sum(it["cost"] for it in wk.get("dog_items", [])), 2)
        wk["est_cost_people"] = people
        wk["dog_cost"] = dog
        wk["est_cost"] = round(people + dog, 2)
        run = round(run + wk["est_cost"], 2)
        wk["cumulative"] = run
        wk["budget_cumulative"] = budget * wk["week"]
        if not wk["items"] and not wk.get("dog_items") and wk.get("theme") not in (None, "", "Reserve week"):
            wk["theme"] = "Reserve week"
            wk["stores"] = []
    active = [wk["week"] for wk in w["weeks"] if any(it["cost"] for it in wk["items"] + wk.get("dog_items", []))]
    last = max(active) if active else 0
    w["last_purchase_week"] = last
    w["weeks_needed"] = last
    lastwk = next((wk for wk in w["weeks"] if wk["week"] == last), None)
    if lastwk:
        w["last_purchase_date"] = lastwk["date"]
    dog_total = round(sum(it["cost"] for wk in w["weeks"] for it in wk.get("dog_items", [])), 2)
    total = round(sum(wk["est_cost"] for wk in w["weeks"]), 2)
    w["total"] = total
    w["dog_health_total"] = dog_total
    for k in ("people_total_incl_gear_and_cpap", "people_cash_total"):
        if k in w:
            w[k] = round(total - dog_total, 2)
    if "cash_total" in w:
        w["cash_total"] = total
    if "people_total_incl_gear_and_cpap" in w:
        w["people_total_incl_gear"] = w.pop("people_total_incl_gear_and_cpap") if hh in ("demo", "demo") else w["people_total_incl_gear_and_cpap"]
    w["rebuilt"] = "2026-12-04: schedule rebuilt against health.json after the CPAP / hearing-aid correction (CPAP corrections)."
    json.dump(w, open(wp, "w"), indent=1, ensure_ascii=False)
    print(hh, "dropped", dropped, "added", added, "total", total, "last week", last)
