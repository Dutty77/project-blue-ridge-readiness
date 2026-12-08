#!/usr/bin/env python3
"""Build food.json, health.json, and the 52-week schedules.

Every price below is copied from the household research checked
Friday, December 4, 2026. Nothing new is priced. Estimates stay
marked as estimates. Ranges stay ranges.
"""

from __future__ import annotations

import json
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1] / "data"
START = "2027-01-01"


def add_days(iso: str, days: int) -> str:
    y, m, d = (int(p) for p in iso.split("-"))
    # Howard Hinnant civil_from_days, via ordinal arithmetic.
    import datetime

    return (datetime.date(y, m, d) + datetime.timedelta(days=days)).isoformat()


def money(cents: int) -> float:
    return round(cents / 100, 2)


def cents(amount: float) -> int:
    return int(round(amount * 100))


def week_bounds(n: int) -> tuple[str, str]:
    start = add_days(START, (n - 1) * 7)
    end = add_days(start, 6)
    return start, end


# ---------------------------------------------------------------------------
# Food
# ---------------------------------------------------------------------------

FOOD_ITEMS = [
    {
        "id": "rice",
        "category": "Core calories",
        "name": "White rice",
        "pick": "Conventional white rice, 20 lb bag",
        "packs": 13,
        "packLabel": "20 lb bag",
        "about": "260 lb (the plan asked for 250 lb; the bag is 20 lb)",
        "price": 11.57,
        "priceStatus": "listed",
        "store": "Walmart Supercenter, Wytheville",
        "url": None,
        "pay": "EBT",
        "rotate": False,
        "weekCap": 2,
        "kcal": 1656 * 20,
        "shelfLife": "Decades if you seal it in mylar with oxygen absorbers and keep the bags in food-grade buckets. In the store bag, plan on a couple of years.",
        "storage": "Pack it the day you buy it. Plastic buckets alone are not an oxygen barrier.",
        "notes": "Keep this conventional. Organic white rice was about $2 to $4 a pound, which would add hundreds of dollars.",
    },
    {
        "id": "salt",
        "category": "Core calories",
        "name": "Iodized salt",
        "pick": "Iodized table salt, 26 oz",
        "packs": 16,
        "packLabel": "26 oz container",
        "about": "26 lb (the plan asked for about 25 lb)",
        "price": 0.94,
        "priceStatus": "listed",
        "store": "Walmart Supercenter, Wytheville",
        "url": None,
        "pay": "EBT",
        "rotate": False,
        "weekCap": 4,
        "kcal": 0,
        "shelfLife": "Indefinite if kept dry. Do not pack it with oxygen absorbers.",
        "storage": "Keep the container closed and dry. Iodine matters more than an 'organic' salt.",
        "notes": "26 oz is 1.625 lb, so 16 containers is 26 lb.",
    },
    {
        "id": "sugar",
        "category": "Core calories",
        "name": "White sugar",
        "pick": "Conventional white sugar, 25 lb bag",
        "packs": 7,
        "packLabel": "25 lb bag",
        "about": "175 lb (the plan asked for 180 lb; bags are 25 lb, and 175 is inside the 150–210 lb range)",
        "price": 18.24,
        "priceStatus": "listed",
        "store": "Walmart Supercenter, Wytheville",
        "url": None,
        "pay": "EBT",
        "rotate": False,
        "weekCap": 1,
        "kcal": 1745 * 25,
        "shelfLife": "Very long if kept dry. Do not use oxygen absorbers with sugar.",
        "storage": "Pack in mylar or a sealed bucket without oxygen absorbers. Keep it bone dry.",
        "notes": "Keep conventional. Organic sugar commonly costs two or three times as much.",
    },
    {
        "id": "beans",
        "category": "Core calories",
        "name": "Dried beans",
        "pick": "Dried pinto beans, 20 lb bag",
        "packs": 9,
        "packLabel": "20 lb bag",
        "about": "180 lb",
        "price": 16.48,
        "priceStatus": "listed",
        "store": "Walmart Supercenter, Wytheville",
        "url": None,
        "pay": "EBT",
        "rotate": False,
        "weekCap": 1,
        "kcal": 1588 * 20,
        "shelfLife": "Decades when sealed in mylar with oxygen absorbers. In the store bag, a couple of years.",
        "storage": "Pack like rice. A 50 lb Sam's Club bag was listed at $33.98 ($0.68/lb) if someone already has a membership. This plan uses the Wytheville Walmart 20 lb bag at $16.48.",
        "notes": "Start with conventional bulk. Add organic canned beans when the extra cost is about a quarter or less.",
    },
    {
        "id": "oats",
        "category": "Core calories",
        "name": "Rolled oats",
        "pick": "Conventional rolled oats, 42 oz",
        "packs": 35,
        "packLabel": "42 oz canister or bag",
        "about": "about 92 lb (the plan asked for 90 lb)",
        "price": 4.38,
        "priceStatus": "listed",
        "store": "Walmart Supercenter, Wytheville",
        "url": None,
        "pay": "EBT",
        "rotate": False,
        "weekCap": 4,
        "kcal": round(1762 * 42 / 16),
        "shelfLife": "Many years sealed in mylar with oxygen absorbers. A year or two in the store canister.",
        "storage": "Pack extras in mylar. Leave one canister out for breakfast.",
        "notes": "Great Value Organic oats, 18 oz, were $3.82 ($3.40/lb) on Dec 4. That is a fair upgrade for the canister you eat daily, not for all 90 lb.",
    },
    {
        "id": "pasta",
        "category": "Core calories",
        "name": "Organic spaghetti",
        "pick": "Great Value Organic spaghetti, 17.6 oz",
        "packs": 55,
        "packLabel": "17.6 oz box",
        "about": "about 60.5 lb (the plan asked for 60 lb)",
        "price": 1.98,
        "priceStatus": "verified",
        "store": "Walmart Supercenter, Wytheville",
        "url": "https://www.walmart.com/ip/Great-Value-Organic-Spaghetti-17-6-oz/129327167",
        "pay": "EBT",
        "rotate": False,
        "weekCap": 8,
        "kcal": round(1687 * 17.6 / 16),
        "shelfLife": "Many years in mylar with oxygen absorbers. A couple of years in the box.",
        "storage": "This is one of the organic upgrades worth paying for. Aldi Simply Nature spaghetti was $2.19 a pound if you pass an Aldi.",
        "notes": "Organic pasta was about $50 to $70 more than store-brand conventional pasta for 60 lb.",
    },
    {
        "id": "wheat",
        "category": "Core calories",
        "name": "Hard wheat berries",
        "pick": "Home Storage Center hard red or hard white wheat, 25 lb",
        "packs": 10,
        "packLabel": "25 lb bag",
        "about": "250 lb",
        "price": 17.30,
        "priceStatus": "listed",
        "store": "Home Storage Center — Richmond or the online store",
        "url": "https://www.churchofjesuschrist.org/life/home-storage-centers/prices-locations?lang=eng",
        "pay": "Debit",
        "rotate": False,
        "weekCap": 1,
        "kcal": 1497 * 25,
        "shelfLife": "30 years or more when it is the Home Storage Center pack, kept cool and dry.",
        "storage": "Leave it in the original #10 cans or foil pouches. Debit or credit only. Not EBT. The $17.30 price is from the Dec 4, 2026 check. Confirm Richmond or online before you pay.",
        "notes": "Skip this if nobody will grind wheat or make tortillas. The rest of the plan still feeds the house.",
    },
    {
        "id": "milk",
        "category": "Core calories",
        "name": "Nonfat powdered milk",
        "pick": "Home Storage Center nonfat dry milk, 27 oz pouch",
        "packs": 71,
        "packLabel": "27 oz pouch",
        "about": "about 120 lb",
        "price": 6.92,
        "priceStatus": "listed",
        "store": "Home Storage Center — Richmond or the online store",
        "url": "https://www.churchofjesuschrist.org/life/home-storage-centers/prices-locations?lang=eng",
        "pay": "Debit",
        "rotate": False,
        "weekCap": 7,
        "kcal": round(1633 * 27 / 16),
        "shelfLife": "The long-life pack is listed at 15 to 20 years if unopened and kept cool.",
        "storage": "Do not repack it. Debit or credit only, not EBT. Confirm the live price. Grocery dry milk is usually shorter-dated.",
        "notes": "71 pouches is the 120 lb plan. Raising milk toward 180 lb adds calories and calcium if money allows later.",
    },
    {
        "id": "potatoes",
        "category": "Core calories",
        "name": "Instant potato flakes",
        "pick": "Home Storage Center potato flakes, #10 can",
        "packs": 8,
        "packLabel": "#10 can (about 3 lb in the plan's math)",
        "about": "about 24 lb, inside the 20–30 lb range",
        "price": 8.67,
        "priceStatus": "listed",
        "store": "Home Storage Center — Richmond or the online store",
        "url": "https://www.churchofjesuschrist.org/life/home-storage-centers/prices-locations?lang=eng",
        "pay": "Debit",
        "rotate": False,
        "weekCap": 1,
        "kcal": 1680 * 3,
        "shelfLife": "Long-life pack, on the order of 10 to 30 years unopened.",
        "storage": "Leave the cans sealed. Debit or credit only.",
        "notes": "The Dec 4 notes priced a #10 can at $8.67 and treated it as about 3 lb.",
    },
    {
        "id": "onions",
        "category": "Core calories",
        "name": "Dehydrated onions",
        "pick": "Home Storage Center dried onions, #10 can",
        "packs": 4,
        "packLabel": "#10 can",
        "about": "4 of the 12 dried-produce cans",
        "price": 10.00,
        "priceStatus": "listed",
        "store": "Home Storage Center — Richmond or the online store",
        "url": "https://www.churchofjesuschrist.org/life/home-storage-centers/prices-locations?lang=eng",
        "pay": "Debit",
        "rotate": False,
        "weekCap": 2,
        "kcal": 1600,
        "shelfLife": "Long-life pack, unopened.",
        "storage": "Leave the cans sealed. These replace fresh onion in almost every dinner.",
        "notes": "Listed at $10.00 a can on Dec 4.",
    },
    {
        "id": "carrots",
        "category": "Core calories",
        "name": "Dehydrated carrots",
        "pick": "Home Storage Center dried carrots, #10 can",
        "packs": 4,
        "packLabel": "#10 can",
        "about": "4 of the 12 dried-produce cans",
        "price": 10.50,
        "priceStatus": "listed",
        "store": "Home Storage Center — Richmond or the online store",
        "url": "https://www.churchofjesuschrist.org/life/home-storage-centers/prices-locations?lang=eng",
        "pay": "Debit",
        "rotate": False,
        "weekCap": 2,
        "kcal": 1500,
        "shelfLife": "Long-life pack, unopened.",
        "storage": "Leave the cans sealed.",
        "notes": "Listed at $10.50 a can on Dec 4.",
    },
    {
        "id": "apples",
        "category": "Comfort and snacks",
        "name": "Dried apple slices",
        "pick": "Home Storage Center dried apples, #10 can",
        "packs": 4,
        "packLabel": "#10 can",
        "about": "4 of the 12 dried-produce cans",
        "price": 13.33,
        "priceStatus": "listed",
        "store": "Home Storage Center — Richmond or the online store",
        "url": "https://www.churchofjesuschrist.org/life/home-storage-centers/prices-locations?lang=eng",
        "pay": "Debit",
        "rotate": False,
        "weekCap": 1,
        "kcal": 1400,
        "shelfLife": "The notes list HSC apple slices at about 30 years.",
        "storage": "This is the long-life fruit. Grocery raisins cover the rest.",
        "notes": "Listed at $13.33 a can on Dec 4.",
    },
    {
        "id": "honey",
        "category": "Core calories",
        "name": "Honey",
        "pick": "Filtered honey",
        "packs": 24,
        "packLabel": "about 1 lb",
        "about": "24 lb",
        "price": 5.00,
        "priceStatus": "estimate",
        "store": "Walmart Supercenter, Wytheville",
        "url": None,
        "pay": "EBT",
        "rotate": False,
        "weekCap": 4,
        "kcal": 1384,
        "shelfLife": "Indefinite if sealed. It can crystallize. Warm the jar in water to soften it. Do not use oxygen absorbers.",
        "storage": "Keep jars sealed. The $5 a pound figure is the plan's estimate, not a shelf tag. Write the real jar price over it.",
        "notes": "Buy whatever jar the store has. Do not hunt a one-pound jar if a larger one is cheaper per pound.",
    },
    {
        "id": "quinoa",
        "category": "Core calories",
        "name": "Organic quinoa",
        "pick": "Member's Mark organic quinoa, 64 oz",
        "packs": 8,
        "packLabel": "4 lb bag",
        "about": "32 lb (the plan asked for 30 lb; the bag is 4 lb)",
        "price": 9.98,
        "priceStatus": "listed",
        "store": "Sam's Club (no club in Wytheville)",
        "url": None,
        "pay": "EBT in the club",
        "rotate": False,
        "weekCap": 1,
        "kcal": 1669 * 4,
        "shelfLife": "Many years in mylar with oxygen absorbers.",
        "storage": "Listed at $8.78 to $9.98 for 64 oz. This schedule uses $9.98 so the week is not short. Skip the trip if you are not already going. A Costco 4.5 lb bag was about $13.04.",
        "notes": "There is no Sam's Club in Wytheville. This line waits for a trip someone is already taking.",
    },
    {
        "id": "oil",
        "category": "Fats to rotate",
        "name": "Vegetable oil",
        "pick": "Liquid vegetable oil, 1 gallon",
        "packs": 2,
        "packLabel": "1 gallon",
        "about": "2 gallons",
        "price": 9.66,
        "priceStatus": "listed",
        "store": "Walmart Supercenter, Wytheville",
        "url": None,
        "pay": "EBT",
        "rotate": True,
        "weekCap": 1,
        "kcal": 30800,
        "shelfLife": "About a year. This is a rotate item, not a 30-year food.",
        "storage": "Keep it cool and dark. Buy a little, use it, replace it. Do not case-pack oil for decades.",
        "notes": "Fat is the thin spot in this pantry. Oil, shortening, peanut butter, and nuts are what make meals filling.",
    },
    {
        "id": "shortening",
        "category": "Fats to rotate",
        "name": "Canned shortening",
        "pick": "Canned shortening, 3 lb",
        "packs": 4,
        "packLabel": "3 lb can",
        "about": "12 lb",
        "price": 6.97,
        "priceStatus": "listed",
        "store": "Walmart Supercenter, Wytheville",
        "url": None,
        "pay": "EBT",
        "rotate": True,
        "weekCap": 1,
        "kcal": 4082 * 3,
        "shelfLife": "Longer than liquid oil, still a rotate item. Plan on using it within a couple of years.",
        "storage": "Keep cans cool. Grab baking powder on the same trip. Baking powder had no price in the Dec 4 notes, so it is not in the weekly total. Rotate baking powder every 1 to 2 years.",
        "notes": "Used for biscuits, tortillas, and pan frying.",
    },
    {
        "id": "pb",
        "category": "Fats to rotate",
        "name": "Peanut butter",
        "pick": "Store-brand peanut butter",
        "packs": 10,
        "packLabel": "about 1 lb",
        "about": "10 lb",
        "price": 2.24,
        "priceStatus": "estimate",
        "store": "Walmart Supercenter, Wytheville",
        "url": None,
        "pay": "EBT",
        "rotate": True,
        "weekCap": 3,
        "kcal": 2664,
        "shelfLife": "Rotate within about a year or two. Do not treat it as long-term storage.",
        "storage": "The $2.24 a pound figure is the plan's store-brand estimate. A Costco Kirkland organic two-pack (two 28 oz jars) was $11.34 if you already shop there.",
        "notes": "Buy the jar in front of you and use these weeks as the reminder, not as a guaranteed tag.",
    },
    {
        "id": "tuna",
        "category": "Cans",
        "name": "Canned tuna",
        "pick": "Store-brand canned tuna",
        "packs": 48,
        "packLabel": "1 can",
        "about": "48 cans, half of the 96-can meat plan",
        "price": 0.96,
        "priceStatus": "listed",
        "store": "Walmart Supercenter, Wytheville",
        "url": None,
        "pay": "EBT",
        "rotate": False,
        "weekCap": 12,
        "kcal": 140,
        "shelfLife": "Low-acid cans keep peak quality about 2 to 5 years. A sound can can stay safe past the date. Throw out bulging, leaking, or badly rusted cans.",
        "storage": "Cool and dry. Keep the labels on.",
        "notes": "Listed at $0.96 on Dec 4. The calorie figure is a rough estimate for a typical can.",
    },
    {
        "id": "chicken",
        "category": "Cans",
        "name": "Canned chicken",
        "pick": "Canned chicken, 12.5 oz, sold as a 4-pack",
        "packs": 12,
        "packLabel": "4-pack (4 cans)",
        "about": "48 cans, the other half of the 96-can meat plan",
        "price": 9.97,
        "priceStatus": "listed",
        "store": "Walmart Supercenter, Wytheville",
        "url": None,
        "pay": "EBT",
        "rotate": False,
        "weekCap": 2,
        "kcal": 420 * 4,
        "shelfLife": "Low-acid. Peak quality about 2 to 5 years. Discard damaged cans.",
        "storage": "Cool and dry.",
        "notes": "The 4-pack was listed at $9.97, which is about $2.49 a can. The plan's blended meat average of $1.50 mixed this with 96-cent tuna.",
    },
    {
        "id": "veg",
        "category": "Cans",
        "name": "Canned vegetables",
        "pick": "Low-acid vegetables: corn, green beans, carrots, or potatoes",
        "packs": 160,
        "packLabel": "1 can",
        "about": "160 cans",
        "price": 0.85,
        "priceStatus": "estimate",
        "store": "Walmart Supercenter, Wytheville",
        "url": None,
        "pay": "EBT",
        "rotate": False,
        "weekCap": 16,
        "kcal": 90,
        "shelfLife": "Low-acid. Peak quality about 2 to 5 years.",
        "storage": "Favor corn, green beans, potatoes, and carrots. Skip organic when conventional cans are on a 50-cent rollback. Great Value Organic green beans were $1.73 and corn $1.82 when checked.",
        "notes": "The working price is about $0.85 to $1.00, or $0.50 on rollback. $0.85 is the planning estimate.",
    },
    {
        "id": "rte",
        "category": "Cans",
        "name": "Ready-to-eat canned meals",
        "pick": "Low-acid chili, stew, or similar",
        "packs": 48,
        "packLabel": "1 can",
        "about": "48 cans",
        "price": 1.48,
        "priceStatus": "estimate",
        "store": "Walmart Supercenter, Wytheville",
        "url": None,
        "pay": "EBT",
        "rotate": False,
        "weekCap": 8,
        "kcal": 400,
        "shelfLife": "Low-acid. Peak quality about 2 to 5 years. Keep tomato-heavy cans modest; high-acid food fades faster.",
        "storage": "Cool and dry.",
        "notes": "$1.48 is the plan's estimate, not one specific can.",
    },
    {
        "id": "soup",
        "category": "Cans",
        "name": "Canned soup",
        "pick": "Low-acid canned soup",
        "packs": 60,
        "packLabel": "1 can",
        "about": "60 cans",
        "price": 1.00,
        "priceStatus": "estimate",
        "store": "Dollar General, Example Town, or Walmart Wytheville",
        "url": None,
        "pay": "EBT",
        "rotate": False,
        "weekCap": 10,
        "kcal": 250,
        "shelfLife": "Low-acid soups, about 2 to 5 years at best quality.",
        "storage": "The notes pointed at $1 cream soups. Check the label. Cream soups are fine. Skip dented cans.",
        "notes": "$1.00 is the planning estimate.",
    },
    {
        "id": "popcorn",
        "category": "Comfort and snacks",
        "name": "Popcorn kernels",
        "pick": "Jolly Time organic yellow kernels, 20 oz",
        "packs": 16,
        "packLabel": "20 oz bag",
        "about": "20 lb",
        "price": 3.37,
        "priceStatus": "verified",
        "store": "Walmart Supercenter, Wytheville",
        "url": "https://www.walmart.com/ip/Jolly-Time-Organic-Yellow-Kernel-Popping-Corn-20-Oz/630406250",
        "pay": "EBT",
        "rotate": False,
        "weekCap": 3,
        "kcal": round(1670 * 20 / 16),
        "shelfLife": "Very long if kept dry and packed. One of the cheapest comfort foods.",
        "storage": "Pack like rice if you want it to last. Conventional warehouse kernels have been near $1.25 a pound if you would rather spend less.",
        "notes": "Verified at $3.37 on Dec 4.",
    },
    {
        "id": "raisins",
        "category": "Comfort and snacks",
        "name": "Raisins",
        "pick": "Great Value raisins, 20 oz",
        "packs": 12,
        "packLabel": "20 oz box",
        "about": "15 lb",
        "price": 4.38,
        "priceStatus": "listed",
        "store": "Walmart Supercenter, Wytheville",
        "url": None,
        "pay": "EBT",
        "rotate": True,
        "weekCap": 2,
        "kcal": round(1360 * 20 / 16),
        "shelfLife": "About 1 to 2 years. Not a 30-year food. The HSC apples cover long-life fruit.",
        "storage": "Cool and dry. Not organic at this price.",
        "notes": "Listed at $4.38 for 20 oz ($3.50/lb).",
    },
    {
        "id": "nuts",
        "category": "Comfort and snacks",
        "name": "Nuts",
        "pick": "Peanuts or mixed nuts, a small bag",
        "packs": 8,
        "packLabel": "about 1 lb",
        "about": "8 lb, meant to be eaten",
        "price": 6.50,
        "priceStatus": "estimate",
        "store": "Walmart Supercenter, Wytheville",
        "url": None,
        "pay": "EBT",
        "rotate": True,
        "weekCap": 2,
        "kcal": 2600,
        "shelfLife": "Months to about a year. Oily foods go stale. Do not pack a decade of nuts.",
        "storage": "Buy small, eat them, replace them. $6.50 a pound is the plan's estimate.",
        "notes": "Organic is fine when the price is close.",
    },
    {
        "id": "applesauce",
        "category": "Comfort and snacks",
        "name": "Applesauce cups",
        "pick": "Aldi Simply Nature unsweetened applesauce, 6 cups",
        "packs": 6,
        "packLabel": "6 × 4 oz cups",
        "about": "36 cups",
        "price": 2.19,
        "priceStatus": "listed",
        "store": "Aldi price from the Dec 4 check",
        "url": None,
        "pay": "EBT",
        "rotate": True,
        "weekCap": 3,
        "kcal": 300,
        "shelfLife": "High-acid. Best quality about 12 months.",
        "storage": "There is no Aldi in Example Town. The listed price is Aldi Simply Nature, $2.19 for six cups. At Food Lion or Walmart, buy unsweetened cups and expect a different tag.",
        "notes": "Confirm the cup says unsweetened if you care. This price is not a Wytheville shelf tag.",
    },
    {
        "id": "coffee",
        "category": "Comfort and snacks",
        "name": "Coffee",
        "pick": "Conventional ground coffee",
        "packs": 8,
        "packLabel": "about 1 lb",
        "about": "8 lb, plus a box of tea when you see one",
        "price": 7.00,
        "priceStatus": "estimate",
        "store": "Walmart Supercenter, Wytheville",
        "url": None,
        "pay": "EBT",
        "rotate": True,
        "weekCap": 2,
        "kcal": 0,
        "shelfLife": "About 1 to 2 years sealed. Tea lasts longer.",
        "storage": "Great Value Organic Sumatra, 12 oz, was listed at $11.02 and was out of stock. That is too steep. Use a conventional bag or a cheaper organic on sale. $7 a pound is the plan's estimate.",
        "notes": "Tea was not given its own price. Add a box when the week has a couple of dollars left.",
    },
    {
        "id": "noodles",
        "category": "Comfort and snacks",
        "name": "Ramen",
        "pick": "Ramen noodles, 12-pack",
        "packs": 2,
        "packLabel": "12-pack",
        "about": "24 packs, a small rotating stash",
        "price": 3.58,
        "priceStatus": "listed",
        "store": "Walmart Supercenter, Wytheville",
        "url": None,
        "pay": "EBT",
        "rotate": True,
        "weekCap": 1,
        "kcal": 380 * 12,
        "shelfLife": "About a year. Convenience only, not the calorie plan.",
        "storage": "Do not build the year out of ramen. Flavor comes from bouillon and dried onion.",
        "notes": "Listed at $3.58 for a 12-pack.",
    },
    {
        "id": "rice-sides",
        "category": "Comfort and snacks",
        "name": "Flavored rice mixes",
        "pick": "Boxed rice side",
        "packs": 12,
        "packLabel": "1 box",
        "about": "12 boxes, convenience only",
        "price": 1.15,
        "priceStatus": "listed",
        "store": "Walmart Supercenter, Wytheville",
        "url": None,
        "pay": "EBT",
        "rotate": True,
        "weekCap": 4,
        "kcal": 800,
        "shelfLife": "About 1 to 2 years.",
        "storage": "A small stash for nights when nobody wants to season plain rice.",
        "notes": "Listed at $1.15 a box.",
    },
    {
        "id": "comfort",
        "category": "Comfort and snacks",
        "name": "Comfort basket",
        "pick": "Crackers, hard candy, a few chocolate bars, spices, bouillon, vinegar, or hot sauce",
        "packs": 8,
        "packLabel": "one shopping basket",
        "about": "the plan's $120 comfort allowance",
        "price": 15.00,
        "priceStatus": "estimate",
        "store": "Walmart Supercenter, Wytheville, or Dollar General",
        "url": None,
        "pay": "EBT",
        "rotate": True,
        "weekCap": 1,
        "kcal": 2000,
        "shelfLife": "Mixed. Hard candy lasts years if dry. Chocolate about 1 to 2 years cool and dark. Crackers, months. Spices 2 to 4 years. Vinegar, almost indefinitely.",
        "storage": "Great Value dark chocolate bars were listed around $1.86 for 3.52 oz. The $15 is one eighth of the $120 the plan set aside, not a single product's price.",
        "notes": "Spend it on what the house will actually eat. Leave chocolate and crackers in their packages.",
    },
]

DOG_FOOD = [
    {
        "id": "kibble",
        "name": "Pedigree dry dog food",
        "pick": "Pedigree Complete Nutrition Adult, Grilled Steak and Vegetable, 50 lb",
        "packs": 6,
        "packLabel": "50 lb bag",
        "about": "300 lb, a little buffer for a 40–50 lb dog",
        "price": 25.97,
        "priceStatus": "verified",
        "store": "Walmart Supercenter, Wytheville",
        "url": "https://www.walmart.com/ip/Pedigree-Adult-Grilled-Steak-and-Vegetable-Flavor-Dry-Dog-Food-50-Pounds/49585273",
        "pay": "Debit only",
        "rotate": True,
        "kcal": 0,
        "shelfLife": "About 12 to 18 months from the manufacture date. Do not pack kibble with oxygen absorbers.",
        "storage": "Original bag, inside a lidded bin, cool and dry. Keep two or three bags, not all six on the same date.",
        "notes": "If the 50 lb bag is out, Pedigree High Protein Chicken, 44 lb, was also $25.97. Seven of those bags cover about 308 lb ($181.79) instead of six 50 lb bags ($155.82).",
    },
    {
        "id": "dog-cans",
        "name": "Canned dog food",
        "pick": "Pedigree chopped dinner, chicken and beef variety, 12 × 13.2 oz",
        "packs": 2,
        "packLabel": "12-pack",
        "about": "24 cans",
        "price": 19.94,
        "priceStatus": "verified",
        "store": "Walmart Supercenter, Wytheville",
        "url": "https://www.walmart.com/ip/Pedigree-Complete-Nutrition-Beef-and-Chicken-Variety-12-Pk-Dogs/14906404",
        "pay": "Debit only",
        "rotate": False,
        "kcal": 0,
        "shelfLife": "Unopened cans often last 2 years or more. Discard bulging, leaking, or rusted cans.",
        "storage": "With the human cans. This is a backup, not the everyday diet.",
        "notes": "SNAP cannot buy pet food.",
    },
]

SUPPLIES = [
    {
        "id": "bucket",
        "name": "Food-grade bucket",
        "pick": "Home Depot Leaktite 5-gallon food-grade bucket. The lid is sold separately and was not priced.",
        "targetQty": None,
        "unit": "bucket",
        "price": 5.98,
        "priceStatus": "listed",
        "store": "Home Depot",
        "url": None,
        "shelfLife": "Reusable",
        "storage": "Use a gasket lid for long-term buckets. Save gamma lids, which were not priced, for the bucket you open often.",
        "notes": "A starter packing kit was estimated at about $220 to $280, and a full pantry kit at about $450 to $550. Those are ranges, not a receipt. Buy buckets as you fill them.",
    },
    {
        "id": "mylar",
        "name": "Mylar bags and oxygen absorbers",
        "pick": "20-pack of 5-gallon mylar bags with 2000 cc absorbers",
        "targetQty": 1,
        "unit": "20-pack",
        "price": 39.94,
        "priceStatus": "listed",
        "store": "Walmart",
        "url": None,
        "shelfLife": "Store the unused bags dry.",
        "storage": "Confirm the seller and that the bags are about 5 to 7 mil. About 300 cc of absorber per gallon, or 2,000 to 3,000 cc per 5-gallon bag.",
        "notes": "Not EBT eligible. Church store item 003290 is 100 × 300 cc absorbers. The price was not shown on Dec 4, so it is not listed here.",
    },
]


def food_catalog() -> dict:
    items = []
    for raw in FOOD_ITEMS:
        items.append(
            {
                "id": raw["id"],
                "category": raw["category"],
                "name": raw["name"],
                "pick": raw["pick"],
                "targetQty": raw["packs"],
                "unit": raw["packLabel"],
                "about": raw["about"],
                "price": raw["price"],
                "lineCost": money(cents(raw["price"]) * raw["packs"]),
                "priceStatus": raw["priceStatus"],
                "store": raw["store"],
                "url": raw["url"],
                "pay": raw["pay"],
                "rotate": raw["rotate"],
                "kcalPerPack": raw["kcal"],
                "kcalNote": "USDA-style estimate for the progress bar, not a lab test of this package.",
                "shelfLife": raw["shelfLife"],
                "storage": raw["storage"],
                "notes": raw["notes"],
            }
        )
    categories = []
    seen = []
    for item in items:
        if item["category"] not in seen:
            seen.append(item["category"])
    for name in seen:
        group = [i for i in items if i["category"] == name]
        categories.append(
            {
                "name": name,
                "itemIds": [i["id"] for i in group],
                "lineCost": money(sum(cents(i["lineCost"]) for i in group)),
            }
        )
    return {
        "lastUpdated": "2026-12-04",
        "place": "Example Town, VA",
        "household": "3 adults and 1 dog",
        "weeklyBudget": 50,
        "currency": "USD",
        "pricesChecked": "2026-12-04",
        "calorieTarget": 2190000,
        "calorieTargetNote": "Three adults at 2,000 kcal a day for 365 days is about 2.19 million kcal. The progress bar compares what you have logged with the estimated calories in this plan. The estimates are rough.",
        "categories": categories,
        "items": items,
        "dog": [
            {
                "id": raw["id"],
                "name": raw["name"],
                "pick": raw["pick"],
                "targetQty": raw["packs"],
                "unit": raw["packLabel"],
                "about": raw["about"],
                "price": raw["price"],
                "lineCost": money(cents(raw["price"]) * raw["packs"]),
                "priceStatus": raw["priceStatus"],
                "store": raw["store"],
                "url": raw["url"],
                "pay": raw["pay"],
                "rotate": raw["rotate"],
                "shelfLife": raw["shelfLife"],
                "storage": raw["storage"],
                "notes": raw["notes"],
            }
            for raw in DOG_FOOD
        ],
        "supplies": SUPPLIES,
    }


def pack_weeks(units: list[dict], budget_cents: int = 5000, fill_cents: int = 4800) -> tuple[list[list[dict]], list[dict]]:
    remaining = list(units)
    weeks: list[list[dict]] = []
    while remaining and len(weeks) < 52:
        bucket = []
        spent = 0
        counts: Counter[str] = Counter()
        kept = []
        closed = False
        for unit in remaining:
            cap = unit["weekCap"]
            fits = (
                not closed
                and counts[unit["id"]] < cap
                and spent + unit["priceCents"] <= budget_cents
            )
            if fits:
                bucket.append(unit)
                spent += unit["priceCents"]
                counts[unit["id"]] += 1
                if spent >= fill_cents:
                    closed = True
            else:
                kept.append(unit)
        if not bucket:
            bucket = [remaining[0]]
            kept = remaining[1:]
        weeks.append(bucket)
        remaining = kept
    while len(weeks) < 52:
        weeks.append([])
    return weeks, remaining


def collapse(bucket: list[dict], detail: str = "unit") -> list[dict]:
    order = []
    grouped: dict[str, dict] = {}
    for unit in bucket:
        row = grouped.get(unit["id"])
        if row is None:
            order.append(unit["id"])
            grouped[unit["id"]] = {
                "itemId": unit["id"],
                "name": unit["name"],
                "pick": unit["pick"],
                "packs": 1,
                "unit": unit["unit"],
                "store": unit["store"],
                "url": unit["url"],
                "pay": unit["pay"],
                "priceStatus": unit["priceStatus"],
                "priceCents": unit["priceCents"],
                "rotate": unit["rotate"],
            }
        else:
            row["packs"] += 1
            row["priceCents"] += unit["priceCents"]
    rows = []
    for key in order:
        row = grouped[key]
        rows.append(
            {
                "itemId": row["itemId"],
                "name": row["name"],
                "detail": (
                    row["pick"]
                    if detail == "pick" and row["packs"] == 1
                    else f"{row['packs']} × {row['pick']}"
                    if detail == "pick"
                    else f"{row['packs']} × {row['unit']}"
                ),
                "packs": row["packs"],
                "store": row["store"],
                "url": row["url"],
                "pay": row["pay"],
                "priceStatus": row["priceStatus"],
                "price": money(row["priceCents"]),
                "rotate": row["rotate"],
            }
        )
    return rows


def build_food_weeks() -> dict:
    units = []
    for raw in FOOD_ITEMS:
        for _ in range(raw["packs"]):
            units.append(
                {
                    "id": raw["id"],
                    "name": raw["name"],
                    "pick": raw["pick"],
                    "unit": raw["packLabel"],
                    "store": raw["store"],
                    "url": raw["url"],
                    "pay": raw["pay"],
                    "priceStatus": raw["priceStatus"],
                    "priceCents": cents(raw["price"]),
                    "weekCap": raw["weekCap"],
                    "rotate": raw["rotate"],
                    "category": raw["category"],
                }
            )
    packed, leftover_units = pack_weeks(units)
    dog_plan = {
        3: [("kibble", 1)],
        4: [("dog-cans", 1)],
        10: [("kibble", 1)],
        11: [("dog-cans", 1)],
        17: [("kibble", 1)],
        24: [("kibble", 1)],
        31: [("kibble", 1)],
        38: [("kibble", 1)],
    }
    dog_by_id = {d["id"]: d for d in DOG_FOOD}
    weeks = []
    running = 0
    for n in range(1, 53):
        start, end = week_bounds(n)
        bucket = packed[n - 1] if n - 1 < len(packed) else []
        items = collapse(bucket)
        cost = money(sum(cents(i["price"]) for i in items))
        running += cents(cost)
        dog_items = []
        for item_id, count in dog_plan.get(n, []):
            raw = dog_by_id[item_id]
            dog_items.append(
                {
                    "itemId": item_id,
                    "name": raw["name"],
                    "detail": f"{count} × {raw['packLabel']}",
                    "packs": count,
                    "store": raw["store"],
                    "url": raw["url"],
                    "pay": raw["pay"],
                    "priceStatus": raw["priceStatus"],
                    "price": money(cents(raw["price"]) * count),
                    "rotate": True,
                }
            )
        dog_cost = money(sum(cents(i["price"]) for i in dog_items))
        if items:
            top = Counter(u["category"] for u in bucket).most_common(1)[0][0]
            theme = top
            note = ""
        else:
            theme = "Food list is in"
            note = "Nothing new on the human food list. The $50 can cover a price that came in higher, or a replacement for something you already ate."
        if dog_items:
            note = (note + " " if note else "") + "Dog food is cash or debit, not EBT, and it sits outside the $50 food cap."
        weeks.append(
            {
                "week": n,
                "start": start,
                "end": end,
                "theme": theme,
                "items": items,
                "cost": cost,
                "runningTotal": money(running),
                "dog_items": dog_items,
                "dog_cost": dog_cost,
                "note": note.strip(),
            }
        )
    return {
        "lastUpdated": "2026-12-04",
        "start": START,
        "budget": 50,
        "budgetNote": "Human food is aimed at $50 a week. Dog food is extra and cannot be bought with EBT.",
        "weeks": weeks,
        "afterWeek52": collapse(leftover_units),
        "afterWeek52Note": "These packs did not fit under $50 across 52 weeks. Buy them when a week comes in under budget, or keep going past December 2027. The research put a comfortable year at about 47 to 57 weeks.",
    }


# ---------------------------------------------------------------------------
# Health
# ---------------------------------------------------------------------------

HEALTH = [
    ("bandages", "First aid", "Adhesive bandages", "Band-Aid Flexible Fabric, assorted, 100 ct", 3, 3, 8.97, "verified", "https://www.walmart.com/ip/22156370", "Years; check the adhesive", False, "Walmart", False),
    ("gauze", "First aid", "Sterile gauze", "McKesson sterile woven gauze, 4×4, 100 ct", 1, 1, 13.94, "listed", "https://www.walmart.com/ip/279561221", "Years while sealed", False, "Walmart", False),
    ("tape", "First aid", "Medical tape", "3M Transpore, 1 in × 10 yd", 2, 2, 8.95, "verified", "https://www.walmart.com/ip/826832777", "Years; the adhesive fades", False, "Walmart (third-party seller)", False),
    ("peroxide", "First aid", "Hydrogen peroxide", "Equate 3% hydrogen peroxide, 32 oz", 6, 6, 1.00, "verified", "https://www.walmart.com/ip/530449963", "About 1 to 3 years; it weakens once opened", True, "Walmart", True),
    ("alcohol", "First aid", "Isopropyl alcohol", "Equate 91% isopropyl alcohol, 32 oz", 3, 2, 3.50, "verified", "https://www.walmart.com/ip/276040459", "Years if the cap stays tight", False, "Walmart", True),
    ("ointment", "First aid", "Antibiotic ointment", "Equate triple antibiotic, 1 oz", 3, 3, 3.12, "verified", "https://www.walmart.com/ip/896959525", "Printed date, plus about 1 to 2 years", False, "Walmart", True),
    ("aloe", "First aid", "Burn gel", "Fruit of the Earth 100% aloe vera gel, 24 oz", 1, 0, 17.03, "listed", "https://www.walmart.com/ip/326709878", "Printed date, plus about 1 to 2 years", True, "Walmart", True),
    ("gloves", "First aid", "Exam gloves", "Equate nitrile, powder-free, 100 ct", 2, 0, 14.97, "listed", "https://www.walmart.com/ip/20166467621", "Years if kept dry and cool", True, "Walmart", False),
    ("tourniquet", "First aid", "Tourniquet", "North American Rescue CAT Gen 7", 2, 0, 36.49, "listed", "https://www.walmart.com/ip/977409557", "Years; look it over once a year", False, "Walmart", False),
    ("thermo", "First aid", "No-touch thermometer", "iHealth PT3 forehead thermometer", 1, 0, 22.98, "verified", "https://www.walmart.com/ip/7023057018", "Years. Batteries are separate.", True, "Walmart", False),
    ("thermo-backup", "First aid", "Backup thermometer", "Braun Baby 3-in-1 oral, rectal, or underarm", 1, 0, 19.86, "verified", "https://www.walmart.com/ip/19656224553", "Years. Replace probe covers.", True, "Walmart", False),
    ("ibuprofen", "OTC medicine", "Ibuprofen", "Equate ibuprofen 200 mg, 500 ct", 2, 2, 8.78, "verified", "https://www.walmart.com/ip/39661525", "Tablets often stay potent for years if cool and dry", False, "Walmart", False),
    ("acetaminophen", "OTC medicine", "Acetaminophen", "Equate acetaminophen 500 mg, 200 ct (2 × 100)", 2, 2, 4.14, "verified", "https://www.walmart.com/ip/15136111096", "Tablets often stay potent for years if cool and dry", False, "Walmart", False),
    ("loratadine", "OTC medicine", "Loratadine", "Equate loratadine 10 mg, 300 ct", 1, 1, 20.88, "verified", "https://www.walmart.com/ip/2691499737", "Tablets often stay potent for years past the date", False, "Walmart", False),
    ("antacid", "OTC medicine", "Antacid", "Equate Ultra Strength calcium carbonate, 160 ct", 2, 2, 4.48, "verified", "https://www.walmart.com/ip/807870834", "Tablets often stay potent for years past the date", False, "Walmart", False),
    ("loperamide", "OTC medicine", "Loperamide", "Equate loperamide 2 mg, 48 softgels", 2, 2, 4.94, "listed", "https://www.walmart.com/ip/25174459", "Softgels: check the date yearly", False, "Walmart", True),
    ("guaifenesin", "OTC medicine", "Guaifenesin", "GenCare guaifenesin 400 mg, 200 ct", 1, 0, 18.99, "listed", "https://www.walmart.com/ip/540221021", "Tablets often stay potent for years past the date", True, "Walmart", False),
    ("hydrocortisone", "OTC medicine", "Hydrocortisone", "Equate 1% hydrocortisone cream, 1 oz", 3, 3, 4.17, "verified", "https://www.walmart.com/ip/772105042", "Creams: use by the date", False, "Walmart", True),
    ("pedialyte", "OTC medicine", "Oral rehydration drink", "Pedialyte Essential Rehydration, unflavored, 1 L", 6, 0, 5.44, "listed", "https://www.walmart.com/ip/17619770", "Liquid: use by the date", True, "Walmart", True),
    ("vitamind", "Vitamins", "Vitamin D3", "Spring Valley D3 2,000 IU, 400 ct", 3, 3, 8.74, "verified", "https://www.walmart.com/ip/1728703957", "Date plus about 1 to 2 years; potency fades", False, "Walmart", False),
    ("vitaminc", "Vitamins", "Vitamin C", "Spring Valley C 1,000 mg, 250 ct", 3, 3, 9.74, "verified", "https://www.walmart.com/ip/10315364", "Date plus about 1 to 2 years; potency fades", False, "Walmart", False),
    ("multi", "Vitamins", "Multivitamin", "Centrum Minis Silver 50+, 320 ct. Swap if an adult is under 50.", 3, 2, 16.96, "listed", "https://www.walmart.com/ip/868450064", "Date plus about 1 to 2 years; potency fades", False, "Walmart", False),
    ("toothpaste", "Dental", "Toothpaste", "Tom's of Maine fluoride, or a similar simple toothpaste", 12, 0, 5.00, "estimate", "https://www.walmart.com/ip/647457148", "Years while sealed", True, "Walmart", True),
    ("floss", "Dental", "Floss", "Unwaxed or plant-wax floss", 12, 0, 2.50, "estimate", None, "Years", True, "Walmart", False),
    ("brushes", "Dental", "Toothbrushes", "Bamboo soft toothbrushes, 4-pack", 3, 0, 7.00, "estimate", None, "Years", True, "Walmart", False),
    ("castile", "Body", "Castile soap", "Dr. Bronner's Baby Unscented, 32 oz", 4, 0, 17.17, "listed", "https://www.walmart.com/ip/20167673937", "Years", False, "Walmart", False),
    ("soap", "Body", "Bar soap", "Dr. Bronner's Baby Unscented bar, 5 oz", 6, 0, 5.43, "listed", "https://www.walmart.com/ip/26598905", "Years if kept dry", False, "Walmart", False),
    ("shampoo", "Body", "Shampoo", "California Naturals Sensitive Scalp, fragrance-free, 16.5 oz", 9, 0, 7.99, "verified", "https://www.walmart.com/ip/18315069743", "About 2 to 3 years unopened", False, "Walmart", True),
    ("conditioner", "Body", "Conditioner", "California Naturals Sensitive Scalp conditioner", 6, 0, 8.00, "estimate", None, "About 2 to 3 years unopened. The price was not on the page that was checked.", False, "Walmart", True),
    ("deodorant", "Body", "Deodorant", "Tom's of Maine unscented, aluminum-free, 3.25 oz", 12, 0, 7.97, "verified", "https://www.walmart.com/ip/2780579617", "About 2 to 3 years", False, "Walmart", True),
    ("lotion", "Body", "Lotion", "Fragrance-free lotion such as Vanicream, Cetaphil, or a store brand", 6, 0, 9.00, "estimate", None, "About 2 to 3 years unopened", False, "Walmart", True),
    ("tp", "Paper and wipes", "Toilet paper", "Great Value Soft & Strong, 36 mega rolls, unscented", 2, 0, 19.67, "verified", "https://www.walmart.com/ip/14977205703", "Indefinite if kept dry", False, "Walmart", False),
    ("wipes", "Paper and wipes", "Wipes", "WaterWipes adult sensitive, 90 ct", 3, 0, 9.58, "verified", "https://www.walmart.com/ip/690095635", "About 2 to 3 years sealed", False, "Walmart", True),
    ("bleach", "Cleaning", "Plain bleach", "Clorox Regular unscented bleach, 121 oz", 4, 0, 8.33, "listed", "https://www.walmart.com/ip/341539270", "About 1 year. Rotate it.", False, "Walmart", True),
    ("vinegar", "Cleaning", "White vinegar", "Great Value distilled white vinegar, 4 × 1 gallon", 1, 0, 15.76, "verified", "https://www.walmart.com/ip/11215119197", "Indefinite", False, "Walmart", False),
    ("soda", "Cleaning", "Baking soda", "Arm & Hammer, 13.5 lb", 1, 0, 21.90, "listed", "https://www.walmart.com/ip/862991611", "Years if kept dry", False, "Walmart", False),
    ("trash", "Cleaning", "Trash bags", "Husky 42-gallon contractor bags, 40 ct", 2, 0, 18.58, "verified", "https://www.walmart.com/ip/3378358555", "Years", False, "Walmart", False),
    ("sunscreen", "Sun and bugs", "Mineral sunscreen", "Blue Lizard Sensitive Mineral SPF 50, 3 oz", 6, 0, 8.97, "verified", "https://www.walmart.com/ip/733972988", "About 3 years unopened", False, "Walmart", True),
    ("picaridin", "Sun and bugs", "Insect repellent", "Sawyer 20% picaridin, 4 oz", 3, 0, 10.99, "verified", "https://www.walmart.com/ip/21811662", "Years", False, "Walmart", False),
]

HEALTH_NOTES = {
    "loratadine": "Check the inactive ingredients for dyes.",
    "antacid": "Berry tablets are often colored. Look for a white or dye-free bottle on the shelf.",
    "loperamide": "Out of stock when checked on Dec 4.",
    "aloe": "Scan it on the UHC app. It may not be covered, which is why it is on the cash list.",
    "gloves": "Scan it on the UHC app before you pay cash.",
    "thermo": "Scan it on the UHC app. Batteries are a separate purchase and were not priced.",
    "thermo-backup": "Scan it on the UHC app.",
    "guaifenesin": "Scan it on the UHC app.",
    "pedialyte": "Dye-free unflavored bottle. Scan it. Also know the homemade mix: 6 level teaspoons of sugar and 1/2 level teaspoon of salt in 1 liter of clean water.",
    "toothpaste": "The $5 price is an estimate. A Cleure fluoride-free option was $12.99 with the size not shown. Scan toothpaste before assuming the UHC card will take it.",
    "floss": "The $2.50 price is an estimate. No single product page was priced.",
    "brushes": "The $7 price is an estimate for a 4-pack. Four brushes a person a year.",
    "conditioner": "The page did not show a price. $8 is an estimate next to the $7.99 shampoo.",
    "lotion": "The $9 price is an estimate for a fragrance-free bottle.",
    "picaridin": "Sawyer was out of stock when checked. Repel lemon eucalyptus, a 2-pack, was listed at $9.44 as a backup.",
    "multi": "One bottle is left for cash after two are bought on the UHC card.",
}

THEME = {
    "First aid": "Emergency and first aid",
    "OTC medicine": "Emergency and first aid",
    "Vitamins": "Emergency and first aid",
    "Body": "Body and hygiene",
    "Paper and wipes": "Paper and sanitation",
    "Cleaning": "Paper and sanitation",
    "Sun and bugs": "Sun, bug, and dental",
    "Dental": "Sun, bug, and dental",
}

KIDS = [
    {"band": "Infant, 0 to 2", "item": "Fever and pain", "pick": "Infant acetaminophen drops, dye-free if the store has them", "perChild": 2, "price": None, "priceStatus": "estimate", "url": None, "note": "A baby under 3 months with a fever needs a doctor, not a stockpile dose."},
    {"band": "Infant, 0 to 2", "item": "Electrolytes", "pick": "Pedialyte Essential Rehydration, unflavored, 1 L", "perChild": 4, "price": 5.44, "priceStatus": "listed", "url": "https://www.walmart.com/ip/17619770", "note": "Ask the pediatrician about amounts for a baby."},
    {"band": "Infant, 0 to 2", "item": "Diapers", "pick": "Huggies Little Snugglers fragrance-free, size 2, 29 ct", "perChild": 7, "price": 9.02, "priceStatus": "verified", "url": "https://www.walmart.com/ip/571187503", "note": "7 packs a month is a guess at 6 diapers a day. Size follows weight."},
    {"band": "Infant, 0 to 2", "item": "Wipes", "pick": "Pampers Sensitive fragrance-free, 12 packs", "perChild": 1, "price": 29.97, "priceStatus": "listed", "url": "https://www.walmart.com/ip/1043713720", "note": "One 12-pack lasts about 2 to 3 months. That duration is an estimate."},
    {"band": "Infant, 0 to 2", "item": "Diaper rash cream", "pick": "Fragrance-free zinc oxide", "perChild": 4, "price": None, "priceStatus": "estimate", "url": None, "note": "The price was not checked. Skip fragrance and dyes."},
    {"band": "Infant, 0 to 2", "item": "Formula, only if the baby uses it", "pick": "The brand and amount the pediatrician names", "perChild": 0, "price": None, "priceStatus": "estimate", "url": None, "note": "Not priced. UHC materials that were read list baby food and formula as not covered."},
    {"band": "Child, 2 to 11", "item": "Acetaminophen", "pick": "Equate Children's acetaminophen 160 mg/5 mL, dye-free, 4 oz", "perChild": 3, "price": 3.48, "priceStatus": "listed", "url": "https://www.walmart.com/ip/10324464", "note": "Dose by weight with the cup in the box."},
    {"band": "Child, 2 to 11", "item": "Ibuprofen", "pick": "Equate Children's ibuprofen 100 mg/5 mL, dye-free berry, 4 oz", "perChild": 3, "price": 4.58, "priceStatus": "listed", "url": "https://www.walmart.com/ip/878068518", "note": "Dose by weight. Ask a doctor for a child under 2."},
    {"band": "Child, 2 to 11", "item": "Allergy", "pick": "Children's Zyrtec syrup, 1 fl oz", "perChild": 2, "price": 5.98, "priceStatus": "listed", "url": "https://www.walmart.com/ip/136163915", "note": "Check the label for dyes and ask for a dye-free option."},
    {"band": "Child, 2 to 11", "item": "Electrolytes", "pick": "Pedialyte Essential Rehydration, unflavored, 1 L", "perChild": 6, "price": 5.44, "priceStatus": "listed", "url": "https://www.walmart.com/ip/17619770", "note": "The homemade sugar-and-salt mix is on the health page."},
    {"band": "Child, 2 to 11", "item": "Bandages", "pick": "Band-Aid assorted, 100 ct", "perChild": 1, "price": 8.97, "priceStatus": "verified", "url": "https://www.walmart.com/ip/22156370", "note": "Same box as the adult list. Kid-size boxes were not price-checked."},
    {"band": "Child, 2 to 11", "item": "Shampoo", "pick": "California Naturals Sensitive Scalp, fragrance-free", "perChild": 3, "price": 7.99, "priceStatus": "verified", "url": "https://www.walmart.com/ip/18315069743", "note": "Castile soap is not tear-free. Pipette tear-free baby wash was $8.97, listed."},
    {"band": "Child, 2 to 11", "item": "Toothpaste", "pick": "Aquafresh Kids fluoride, bubble mint", "perChild": 4, "price": 8.20, "priceStatus": "listed", "url": "https://www.walmart.com/ip/10453056", "note": "The size was not shown. Dentists generally want fluoride. A fluoride-free training paste was out of stock at $0.70."},
    {"band": "Child, 2 to 11", "item": "Toothbrush", "pick": "Soft kids' brush", "perChild": 4, "price": None, "priceStatus": "estimate", "url": None, "note": "Price not checked. Replace every 3 months."},
    {"band": "Child, 2 to 11", "item": "Multivitamin", "pick": "Centrum Kids chewables, 80 ct", "perChild": 4, "price": 11.25, "priceStatus": "verified", "url": "https://www.walmart.com/ip/14711335", "note": "Third-party seller. Check the label for artificial colors."},
    {"band": "Teen, 12 and up", "item": "Use the adult list", "pick": "Adult doses from the household list, plus deodorant, shampoo, and menstrual supplies if needed", "perChild": 0, "price": None, "priceStatus": "estimate", "url": None, "note": "Do not give aspirin to a teen with a viral illness."},
]

DOG_HEALTH = [
    {
        "id": "petarmor",
        "name": "Flea and tick",
        "pick": "PetArmor Plus, sized to the dog. A 45 lb dog sits on the size line, so read the box. Two 6-month packs.",
        "targetQty": 2,
        "unit": "6-month pack",
        "price": 14.98,
        "priceStatus": "listed",
        "store": "Walmart",
        "url": "https://www.walmart.com/c/kp/flea-and-heartworm-prevention-for-dogs",
        "shelfLife": "Use it on the dog's normal schedule. Do not buy years ahead.",
        "storage": "The listed price was 'from $14.98' for a 6-month large-dog pack. Confirm the weight band. This is the budget pick.",
        "notes": "Cash only. The other choice is a Seresto collar, not both at full strength.",
    },
    {
        "id": "seresto",
        "name": "Flea and tick collar (the other choice)",
        "pick": "Seresto collar for dogs over 18 lb, 8 months",
        "targetQty": 0,
        "unit": "collar",
        "price": 59.97,
        "priceStatus": "listed",
        "store": "Walmart",
        "url": "https://www.walmart.com/ip/Bayer-Seresto-724089579607-Dog-Seresto-Eight-Month-Collar-Large/35491106",
        "shelfLife": "8 months of protection per collar. Two collars cover 16 months.",
        "storage": "Not on the weekly list, so you do not buy it and PetArmor. Listed at $59.97 each, so two collars are $119.94.",
        "notes": "Do not run a full-strength topical at the same time unless a vet says to.",
    },
    {
        "id": "kurgo",
        "name": "Dog first-aid kit",
        "pick": "Kurgo Dog First Aid Kit, 50-piece",
        "targetQty": 1,
        "unit": "kit",
        "price": 29.95,
        "priceStatus": "listed",
        "store": "Walmart",
        "url": "https://www.walmart.com/ip/Kurgo-Dog-First-Aid-Kit-Paprika/45799346",
        "shelfLife": "Check the supplies once a year.",
        "storage": "Keep it with the human first-aid kit. It is not a substitute for an emergency vet.",
        "notes": "Listed at $29.95 on Dec 4.",
    },
    {
        "id": "bags",
        "name": "Waste bags",
        "pick": "Glad for Pets extra-large heavy-duty bags, 90 count",
        "targetQty": 8,
        "unit": "90-count pack",
        "price": 5.51,
        "priceStatus": "listed",
        "store": "Walmart",
        "url": "https://www.walmart.com/ip/Glad-Pets-Extra-Large-Heavy-Duty-Scented-Dog-Waste-Bags-Refill-Rolls-Fresh-Scent-Tear-Resistant-Doggie-Poop-Bags-Dogs-6-rolls-Total-90-Count/117177470",
        "shelfLife": "Indefinite if kept dry.",
        "storage": "8 packs is 720 bags, about 2 a day. Buy more if you use one per walk.",
        "notes": "Listed at $5.51.",
    },
    {
        "id": "heartworm",
        "name": "Heartworm prevention",
        "pick": "A monthly chew the vet prescribes, such as Heartgard Plus for 26–50 lb, or a combo chew",
        "targetQty": 12,
        "unit": "monthly dose",
        "price": None,
        "priceStatus": "estimate",
        "store": "Vet or Walmart pharmacy, after a prescription",
        "url": "https://www.walmart.com/ip/Heartgard-Plus-Chew-for-Dogs-26-50-lbs-Green-Box/9739016697",
        "shelfLife": "Do not stockpile past what the vet will authorize.",
        "storage": "A Walmart pharmacy listing showed $75.49, but the pack count on that page was unclear. Budget about $75 to $150 for heartworm alone, or about $150 to $250 for a combo that also covers fleas.",
        "notes": "Needs a heartworm test first. A flea collar does not replace this. Virginia has heartworm.",
    },
]


def health_item_dict(row: tuple) -> dict:
    id_, cat, name, pick, qty, uhc, price, status, url, life, scan, store, rotate = row
    return {
        "id": id_,
        "category": cat,
        "name": name,
        "pick": pick,
        "targetQty": qty,
        "uhcQty": uhc,
        "cashQty": qty - uhc,
        "unit": "each",
        "price": price,
        "lineCost": money(cents(price) * qty),
        "uhcCost": money(cents(price) * uhc),
        "cashCost": money(cents(price) * (qty - uhc)),
        "priceStatus": status,
        "store": store,
        "url": url,
        "pay": "UHC card, then cash" if uhc and uhc < qty else ("UHC card" if uhc == qty else "Cash"),
        "rotate": rotate,
        "scanBeforeBuying": scan,
        "shelfLife": life,
        "storage": life,
        "notes": HEALTH_NOTES.get(id_, ""),
    }


FIXED_WEEKS = {
    1: [
        ("tourniquet", 1),
        ("pedialyte", 1),
        ("alcohol", 1),
    ],
    2: [
        ("castile", 1),
        ("shampoo", 1),
        ("deodorant", 1),
        ("soap", 1),
        ("conditioner", 1),
    ],
    3: [
        ("tp", 1),
        ("wipes", 2),
        ("bleach", 1),
    ],
    4: [
        ("sunscreen", 2),
        ("picaridin", 1),
        ("toothpaste", 2),
        ("floss", 1),
        ("brushes", 1),
    ],
}

DOG_HEALTH_WEEKS = {
    5: [("kurgo", 1), ("bags", 3)],
    6: [("petarmor", 1)],
    8: [("bags", 1)],
    14: [("bags", 1)],
    16: [("petarmor", 1)],
    21: [("bags", 1)],
    28: [("bags", 1)],
    36: [("bags", 1)],
}


def build_health() -> tuple[dict, dict]:
    items = [health_item_dict(row) for row in HEALTH]
    by_id = {i["id"]: i for i in items}
    cash_units = []
    for item in items:
        for _ in range(item["cashQty"]):
            cash_units.append(item["id"])

    def take(item_id: str) -> dict:
        cash_units.remove(item_id)
        src = by_id[item_id]
        return {
            "itemId": item_id,
            "name": src["name"],
            "detail": src["pick"],
            "packs": 1,
            "store": src["store"],
            "url": src["url"],
            "pay": "Cash",
            "priceStatus": src["priceStatus"],
            "price": src["price"],
            "rotate": src["rotate"],
            "category": src["category"],
        }

    weeks_buckets: dict[int, list[dict]] = {n: [] for n in range(1, 53)}
    for n, pairs in FIXED_WEEKS.items():
        for item_id, count in pairs:
            for _ in range(count):
                weeks_buckets[n].append(take(item_id))

    themes = [
        "Emergency and first aid",
        "Body and hygiene",
        "Paper and sanitation",
        "Sun, bug, and dental",
    ]
    for n in range(5, 53):
        if not cash_units:
            break
        theme = themes[(n - 5) % 4]
        spent = 0
        chosen_idx: list[int] = []
        for prefer in (True, False):
            for idx, item_id in enumerate(cash_units):
                if idx in chosen_idx:
                    continue
                src = by_id[item_id]
                if prefer and THEME[src["category"]] != theme:
                    continue
                if spent + cents(src["price"]) <= 5000:
                    chosen_idx.append(idx)
                    spent += cents(src["price"])
                if spent >= 4500:
                    break
            if spent >= 4500:
                break
        if not chosen_idx:
            chosen_idx = [0]
        picked = []
        for idx in sorted(chosen_idx, reverse=True):
            picked.append(cash_units.pop(idx))
        for item_id in reversed(picked):
            src = by_id[item_id]
            weeks_buckets[n].append(
                {
                    "itemId": item_id,
                    "name": src["name"],
                    "detail": src["pick"],
                    "packs": 1,
                    "store": src["store"],
                    "url": src["url"],
                    "pay": "Cash",
                    "priceStatus": src["priceStatus"],
                    "price": src["price"],
                    "rotate": src["rotate"],
                    "category": src["category"],
                }
            )
    if cash_units:
        raise SystemExit(f"Health cash items left unpacked: {Counter(cash_units)}")

    dog_by = {d["id"]: d for d in DOG_HEALTH}
    weeks = []
    running = 0
    for n in range(1, 53):
        start, end = week_bounds(n)
        rows = collapse(
            [
                {
                    "id": row["itemId"],
                    "name": row["name"],
                    "pick": row["detail"],
                    "unit": "each",
                    "store": row["store"],
                    "url": row["url"],
                    "pay": row["pay"],
                    "priceStatus": row["priceStatus"],
                    "priceCents": cents(row["price"]),
                    "rotate": row["rotate"],
                }
                for row in weeks_buckets[n]
            ],
            detail="pick",
        )
        cost = money(sum(cents(r["price"]) for r in rows))
        running += cents(cost)
        if rows:
            theme = THEME[by_id[rows[0]["itemId"]]["category"]]
            note = ""
        else:
            theme = "Cash list is in"
            note = "The first-year cash list is bought. Later bottles of bleach, sunscreen, and other dated liquids come out of leftover weeks. Peroxide was on the UHC order, not this cash list."
        dog_items = []
        for item_id, count in DOG_HEALTH_WEEKS.get(n, []):
            src = dog_by[item_id]
            dog_items.append(
                {
                    "itemId": item_id,
                    "name": src["name"],
                    "detail": f"{count} × {src['unit']}",
                    "packs": count,
                    "store": src["store"],
                    "url": src["url"],
                    "pay": "Cash",
                    "priceStatus": src["priceStatus"],
                    "price": money(cents(src["price"]) * count),
                    "rotate": False,
                }
            )
        if n == 7:
            dog_items.append(
                {
                    "itemId": "heartworm",
                    "name": "Heartworm test and prescription",
                    "detail": "Call the vet. Do not buy a year of chews until they say how many.",
                    "packs": 0,
                    "store": "Local vet",
                    "url": dog_by["heartworm"]["url"],
                    "pay": "Cash, after the visit",
                    "priceStatus": "estimate",
                    "price": 0,
                    "rotate": False,
                }
            )
            note = (note + " " if note else "") + "Heartworm medicine is not priced on this list. A listing showed $75.49 with the pack count unclear. Budget about $75 to $150 after the test."
        dog_cost = money(sum(cents(i["price"]) for i in dog_items))
        if dog_items and n != 7:
            note = (note + " " if note else "") + "Dog health items are cash, outside the $50 human cap."
        weeks.append(
            {
                "week": n,
                "start": start,
                "end": end,
                "theme": theme,
                "items": rows,
                "cost": cost,
                "runningTotal": money(running),
                "dog_items": dog_items,
                "dog_cost": dog_cost,
                "note": note.strip(),
            }
        )

    categories = []
    seen = []
    for item in items:
        if item["category"] not in seen:
            seen.append(item["category"])
    for name in seen:
        group = [i for i in items if i["category"] == name]
        categories.append({"name": name, "itemIds": [i["id"] for i in group]})

    uhc = [i for i in items if i["uhcQty"]]
    catalog = {
        "lastUpdated": "2026-12-04",
        "place": "Example Town, VA",
        "household": "3 adults and 1 dog",
        "weeklyBudget": 50,
        "pricesChecked": "2026-12-04",
        "priceZoneNote": "Walmart.com was checked with a Sacramento ship-to on Dec 4, so the Wytheville shelf can differ a little.",
        "categories": categories,
        "items": items,
        "uhcOrder": {
            "note": "Buy this on the UHC card before the balance expires. The research read it as a UnitedHealthcare UCard (Healthy Benefits+). Open the app and scan each item. If the card runs short, drop a multivitamin or vitamin C first.",
            "items": [
                {
                    "itemId": i["id"],
                    "name": i["name"],
                    "detail": i["pick"],
                    "packs": i["uhcQty"],
                    "price": i["uhcCost"],
                    "priceStatus": i["priceStatus"],
                    "store": i["store"],
                    "url": i["url"],
                }
                for i in uhc
            ],
            "total": money(sum(cents(i["uhcCost"]) for i in uhc)),
        },
        "children": KIDS,
        "childrenNote": "Ages were not set, so these are per child and they are not on the 52-week list. Children's UHC coverage was not confirmed. Plan on cash until the plan says otherwise.",
        "feminineCare": [
            {
                "name": "Organic cotton pads",
                "pick": "Natracare Ultra Extra Regular, 3-pack of 42",
                "price": 23.77,
                "priceStatus": "listed",
                "store": "Target",
                "url": None,
                "notes": "Listed on Dec 4. Quantity per person was not set, so it is not on the weekly list.",
            },
            {
                "name": "Menstrual cup",
                "pick": "Saalt cup duo",
                "price": 51.99,
                "priceStatus": "listed",
                "store": "Target",
                "url": None,
                "notes": "Listed on Dec 4. One purchase lasts years. Not on the weekly list until someone asks for it.",
            },
        ],
        "dog": DOG_HEALTH,
        "medicalNote": "This is a shopping list, not medical advice. Ask a pharmacist or a doctor about doses, interactions, and anything you are unsure of.",
    }
    schedule = {
        "lastUpdated": "2026-12-04",
        "start": START,
        "budget": 50,
        "budgetNote": "Cash health and hygiene is aimed at $50 a week. The UHC order is separate and comes first. Dog health is extra cash.",
        "weeks": weeks,
    }
    return catalog, schedule


def main() -> None:
    # Fix health packing properly by rebuilding weeks inside build_health.
    # The function raises if the removal logic is wrong. Test it.
    food = food_catalog()
    food_weeks = build_food_weeks()
    health, health_weeks = build_health()
    ROOT.mkdir(parents=True, exist_ok=True)
    (ROOT / "food.json").write_text(json.dumps(food, indent=2) + "\n")
    (ROOT / "weekly-food.json").write_text(json.dumps(food_weeks, indent=2) + "\n")
    (ROOT / "health.json").write_text(json.dumps(health, indent=2) + "\n")
    (ROOT / "weekly-health.json").write_text(json.dumps(health_weeks, indent=2) + "\n")

    food_total = food_weeks["weeks"][-1]["runningTotal"] if False else food_weeks["weeks"][51]["runningTotal"]
    # running total is human only
    print("FOOD human running", food_weeks["weeks"][-1]["runningTotal"])
    print("FOOD weeks with items", sum(1 for w in food_weeks["weeks"] if w["items"]))
    print("HEALTH cash running", health_weeks["weeks"][-1]["runningTotal"])
    print("HEALTH weeks with items", sum(1 for w in health_weeks["weeks"] if w["items"]))
    over_f = [w["week"] for w in food_weeks["weeks"] if w["cost"] > 50.001]
    over_h = [w["week"] for w in health_weeks["weeks"] if w["cost"] > 50.001]
    print("food weeks over 50", over_f)
    print("health weeks over 50", over_h)
    print("food leftover", food_weeks["afterWeek52"])
    print("week1 food", food_weeks["weeks"][0]["cost"], food_weeks["weeks"][0]["theme"], [(i["name"], i["detail"], i["price"]) for i in food_weeks["weeks"][0]["items"]])
    print("week1 health", health_weeks["weeks"][0]["cost"], [(i["name"], i["price"]) for i in health_weeks["weeks"][0]["items"]])
    print("week4 health", health_weeks["weeks"][3]["cost"])
    print("uhc", health["uhcOrder"]["total"])


if __name__ == "__main__":
    main()
