"use client";

import type { FormEvent } from "react";
import { useState } from "react";
import { ScriptTitle, WaxSeal } from "@/components/r4";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type Person = { name: string; age: string; role: "adult" | "child" };
type Pet = { name: string; species: string; weightLb: string; count: string };

const SPECIES = ["dog", "cat", "bird", "rabbit", "chicken", "fish", "reptile", "other"];

export function OnboardingForm() {
  const [householdName, setHouseholdName] = useState("My household");
  const [location, setLocation] = useState("");
  const [stateCode, setStateCode] = useState("NC");
  const [zip, setZip] = useState("");
  const [people, setPeople] = useState<Person[]>([{ name: "Adult 1", age: "35", role: "adult" }]);
  const [pets, setPets] = useState<Pet[]>([]);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  function updatePerson(index: number, patch: Partial<Person>) {
    setPeople((rows) => rows.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    setError("");
    const response = await fetch("/api/onboarding", {
      method: "POST",
      credentials: "include",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        householdName,
        location,
        state: stateCode,
        zip,
        members: people.map((person) => ({ name: person.name, age: Number(person.age), role: person.role })),
        pets: pets
          .filter((pet) => pet.species)
          .map((pet) => ({
            name: pet.name,
            species: pet.species,
            weightLb: Number(pet.weightLb),
            count: Number(pet.count || 1),
          })),
      }),
    });
    const body = (await response.json()) as { error?: string; user?: { householdId: string } };
    if (!response.ok || !body.user) {
      setError(body.error ?? "Could not save the household.");
      setPending(false);
      return;
    }
    window.location.href = `/h/${body.user.householdId}`;
  }

  return (
    <div>
      <nav className="nav" aria-label="Project Blue Ridge Readiness">
        <div className="in2">
          <a className="brand !block" href="/">
            Project Blue Ridge Readiness
          </a>
        </div>
      </nav>
      <main className="band cream from-green" style={{ minHeight: "calc(100vh - 56px)", paddingTop: "calc(var(--tear) + 140px)" }}>
        <WaxSeal />
        <div className="in" style={{ maxWidth: 720 }}>
          <p className="eyebrow text-center">Your household</p>
          <ScriptTitle className="small mx-auto text-center" />
          <p className="mt-4 text-center text-xl leading-relaxed">
            Tell us who lives here, any pets, and a ZIP code. Use labels like Adult 1. Do not enter anyone else&apos;s private details.
          </p>
          <form onSubmit={submit} className="paper-card mt-6 p-5">
            <label className="block text-lg font-bold" htmlFor="house-name">
              Household name
            </label>
            <Input id="house-name" required value={householdName} onChange={(event) => setHouseholdName(event.target.value)} className="mt-1 h-14 text-lg" />
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-lg font-bold" htmlFor="location">
                  Town or area
                </label>
                <Input id="location" required placeholder="Example Town" value={location} onChange={(event) => setLocation(event.target.value)} className="mt-1 h-14 text-lg" />
              </div>
              <div>
                <label className="block text-lg font-bold" htmlFor="state">
                  State
                </label>
                <Input id="state" required maxLength={2} placeholder="NC" value={stateCode} onChange={(event) => setStateCode(event.target.value.toUpperCase())} className="mt-1 h-14 text-lg" />
              </div>
              <div>
                <label className="block text-lg font-bold" htmlFor="zip">
                  ZIP code
                </label>
                <Input id="zip" required inputMode="numeric" placeholder="00000" value={zip} onChange={(event) => setZip(event.target.value)} className="mt-1 h-14 text-lg" />
              </div>
            </div>
            <h2 className="mt-6 font-display text-4xl text-[var(--green)]">People</h2>
            {people.map((person, index) => (
              <div key={index} className="mt-3 grid gap-2 sm:grid-cols-[1fr_6rem_8rem]">
                <Input aria-label={`Person ${index + 1} name`} value={person.name} onChange={(event) => updatePerson(index, { name: event.target.value })} className="h-12 text-lg" />
                <Input aria-label={`Person ${index + 1} age`} inputMode="numeric" value={person.age} onChange={(event) => updatePerson(index, { age: event.target.value })} className="h-12 text-lg" />
                <select
                  aria-label={`Person ${index + 1} role`}
                  className="h-12 rounded-md border border-[var(--line)] bg-white px-2 text-lg"
                  value={person.role}
                  onChange={(event) => updatePerson(index, { role: event.target.value === "child" ? "child" : "adult" })}
                >
                  <option value="adult">Adult</option>
                  <option value="child">Child</option>
                </select>
              </div>
            ))}
            <button
              type="button"
              className="mt-3 text-lg font-bold text-[var(--copper-d)] underline"
              onClick={() => setPeople((rows) => [...rows, { name: `Person ${rows.length + 1}`, age: "", role: "adult" }])}
            >
              Add a person
            </button>
            <h2 className="mt-6 font-display text-4xl text-[var(--green)]">Pets</h2>
            <p className="text-base">Optional. Leave this empty if there are no pets.</p>
            {pets.map((pet, index) => (
              <div key={index} className="mt-3 grid gap-2 sm:grid-cols-4">
                <Input aria-label={`Pet ${index + 1} name`} placeholder="Name" value={pet.name} onChange={(event) => setPets((rows) => rows.map((row, i) => (i === index ? { ...row, name: event.target.value } : row)))} className="h-12 text-lg" />
                <select
                  aria-label={`Pet ${index + 1} type`}
                  className="h-12 rounded-md border border-[var(--line)] bg-white px-2 text-lg"
                  value={pet.species}
                  onChange={(event) => setPets((rows) => rows.map((row, i) => (i === index ? { ...row, species: event.target.value } : row)))}
                >
                  {SPECIES.map((species) => (
                    <option key={species} value={species}>
                      {species}
                    </option>
                  ))}
                </select>
                <Input aria-label={`Pet ${index + 1} weight`} placeholder="lb" inputMode="decimal" value={pet.weightLb} onChange={(event) => setPets((rows) => rows.map((row, i) => (i === index ? { ...row, weightLb: event.target.value } : row)))} className="h-12 text-lg" />
                <Input aria-label={`Pet ${index + 1} count`} placeholder="count" inputMode="numeric" value={pet.count} onChange={(event) => setPets((rows) => rows.map((row, i) => (i === index ? { ...row, count: event.target.value } : row)))} className="h-12 text-lg" />
              </div>
            ))}
            <button
              type="button"
              className="mt-3 text-lg font-bold text-[var(--copper-d)] underline"
              onClick={() => setPets((rows) => [...rows, { name: "", species: "dog", weightLb: "40", count: "1" }])}
            >
              Add a pet
            </button>
            {error ? <p className="mt-4 text-lg font-bold text-[var(--copper-d)]">{error}</p> : null}
            <Button type="submit" className="mt-5 h-14 w-full text-lg" disabled={pending}>
              {pending ? "Saving…" : "Open my household"}
            </Button>
          </form>
        </div>
      </main>
    </div>
  );
}
