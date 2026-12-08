"use client";

import { useMemo } from "react";
import { useLists } from "@/components/bundle";
import { estimateHouseholdSpace, fmtCu, spaceBlurb } from "@/lib/storage-space";
import { SpaceVolumeDiagram, SpaceVolumeStat } from "@/components/space-volume-diagram";

export function SpaceSection({ variant = "page" }: { variant?: "page" | "binder" }) {
  const { meta, food, health, gear, spaceProfile } = useLists();
  const { est, copy } = useMemo(() => {
    const est = estimateHouseholdSpace(meta.id, food, health, gear, { ...meta, ...spaceProfile });
    return { est, copy: spaceBlurb(est) };
  }, [meta, food, health, gear, spaceProfile]);

  if (variant === "binder") {
    return (
      <div className="space-binder">
        <p className="binder-blurb">{copy.lead}</p>
        <div className="space-binder-diagrams" style={{ display: "flex", flexWrap: "wrap", gap: "12px 18px", alignItems: "flex-start", margin: "8px 0 14px" }}>
          <div style={{ textAlign: "center" }}>
            <p className="binder-kicker" style={{ marginBottom: 4 }}>Indoors · {fmtCu(est.climate)} cu ft</p>
            <SpaceVolumeDiagram compact kind="indoor" volume={est.climate} shelfUnits={est.shelfUnits} />
          </div>
          <div style={{ textAlign: "center" }}>
            <p className="binder-kicker" style={{ marginBottom: 4 }}>Garage or shed · {fmtCu(est.nonclimate)} cu ft</p>
            <SpaceVolumeDiagram compact kind="garage" volume={est.nonclimate} />
          </div>
          <div style={{ textAlign: "center" }}>
            <p className="binder-kicker" style={{ marginBottom: 4 }}>Outdoors · {fmtCu(est.outdoor - est.firewood)} cu ft</p>
            <SpaceVolumeDiagram compact kind="outdoor" volume={est.outdoor - est.firewood} />
          </div>
          {est.hasFirewood ? (
            <div style={{ textAlign: "center" }}>
              <p className="binder-kicker" style={{ marginBottom: 4 }}>Firewood · {fmtCu(est.firewood)} cu ft</p>
              <SpaceVolumeDiagram compact kind="firewood" volume={est.firewood} firewoodCords={est.floor.firewoodCords} />
            </div>
          ) : null}
        </div>
        <p className="binder-blurb">{copy.indoor}</p>
        <p className="binder-blurb">{copy.garage}</p>
        <p className="binder-blurb">{copy.outdoor}</p>
        {copy.firewood ? <p className="binder-blurb">{copy.firewood}</p> : null}
        <p className="binder-blurb">{copy.stayInside}</p>
        <p className="binder-blurb">{copy.canGoGarage}</p>
        <p className="binder-blurb">{copy.goOutdoors}</p>
        <p className="binder-blurb">{copy.climateWarning}</p>
        <p className="binder-blurb">{copy.hogs}</p>
        <p className="binder-blurb">{copy.tips}</p>
        {copy.livestock ? <p className="binder-blurb">{copy.livestock}</p> : null}
        {copy.thin ? <p className="binder-blurb">{copy.thin}</p> : null}
      </div>
    );
  }

  return (
    <section className="band cream from-green" id="space">
      <div className="in">
        <p className="eyebrow">Space</p>
        <h2 className="band-title">How much space you&apos;ll need</h2>
        <p className="lead mt-4 text-center text-xl">{copy.lead}</p>

        <ul className="mt-8 grid gap-4 sm:grid-cols-3">
          <li className="paper-card p-5 text-center">
            <p className="eyebrow">Indoors</p>
            <SpaceVolumeStat kind="indoor" volume={est.climate} shelfUnits={est.shelfUnits}>
              <p className="mt-2 font-display text-5xl leading-none" style={{ color: "var(--green)" }}>{fmtCu(est.climate)}</p>
            </SpaceVolumeStat>
            <p className="mt-1 text-lg text-[var(--ink-soft)]">cubic feet, climate-controlled</p>
            <p className="mt-2 text-lg">{est.shelfUnits} shelf {est.shelfUnits === 1 ? "unit" : "units"} (shelves respaced for buckets)</p>
          </li>
          <li className="paper-card p-5 text-center">
            <p className="eyebrow">Garage or shed</p>
            <SpaceVolumeStat kind="garage" volume={est.nonclimate}>
              <p className="mt-2 font-display text-5xl leading-none" style={{ color: "var(--green)" }}>{fmtCu(est.nonclimate)}</p>
            </SpaceVolumeStat>
            <p className="mt-1 text-lg text-[var(--ink-soft)]">cubic feet, unconditioned</p>
            {est.floor.jugs7 ? <p className="mt-2 text-lg">{est.floor.jugs7} water jugs{est.floor.drums ? `, ${est.floor.drums} drums` : ""} — off concrete, no freeze or sun</p> : <p className="mt-2 text-lg">Empty jars, tools, and careful water storage</p>}
          </li>
          <li className="paper-card p-5 text-center">
            <p className="eyebrow">Outdoors</p>
            <SpaceVolumeStat kind="outdoor" volume={est.outdoor - est.firewood}>
              <p className="mt-2 font-display text-5xl leading-none" style={{ color: "var(--green)" }}>{fmtCu(est.outdoor - est.firewood)}</p>
            </SpaceVolumeStat>
            <p className="mt-1 text-lg text-[var(--ink-soft)]">cubic feet, not counting firewood</p>
            {est.hasFirewood ? (
              <>
                <p className="mt-2 text-lg">Plus {est.floor.firewoodCords} cords of firewood in the yard ({fmtCu(est.firewood)} cu ft)</p>
                <div className="mt-2 flex justify-center">
                  <SpaceVolumeDiagram kind="firewood" volume={est.firewood} firewoodCords={est.floor.firewoodCords} />
                </div>
              </>
            ) : <p className="mt-2 text-lg">Fuel and a generator stay outside the living space</p>}
          </li>
        </ul>

        <div className="paper-card mt-6 space-y-4 p-5 text-left text-lg leading-relaxed">
          <p>{copy.indoor}</p>
          <p>{copy.garage}</p>
          <p>{copy.outdoor}</p>
          {copy.firewood ? <p>{copy.firewood}</p> : null}
          <p>{copy.stayInside}</p>
          <p>{copy.canGoGarage}</p>
          <p>{copy.goOutdoors}</p>
          <p className="rounded-md px-3 py-3" style={{ background: "color-mix(in srgb, var(--copper) 12%, transparent)" }}>{copy.climateWarning}</p>
          <p>{copy.hogs}</p>
          <p>{copy.tips}</p>
          {copy.livestock ? <p>{copy.livestock}</p> : null}
          {copy.thin ? <p>{copy.thin}</p> : null}
        </div>
      </div>
    </section>
  );
}
