import type { ReactNode } from "react";
import { describeVolumeShape, personHeightFt, type VolumeKind } from "@/lib/space-volume";

type Props = {
  kind: VolumeKind;
  volume: number;
  shelfUnits?: number;
  firewoodCords?: number;
  /** Tighter drawing for the printed binder. */
  compact?: boolean;
  /** Hide the comparison line when a parent already prints it. */
  hideCaption?: boolean;
};

type Pt = { x: number; y: number };

function project(x: number, y: number, z: number): Pt {
  return { x: (x - y) * 0.8660254, y: (x + y) * 0.5 - z };
}

function poly(pts: Pt[]): string {
  return pts.map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(" ");
}

function boxFaces(x: number, y: number, w: number, d: number, h: number) {
  const p = (xx: number, yy: number, zz: number) => project(xx, yy, zz);
  const left = [p(x, y, 0), p(x + w, y, 0), p(x + w, y, h), p(x, y, h)];
  const right = [p(x + w, y, 0), p(x + w, y + d, 0), p(x + w, y + d, h), p(x + w, y, h)];
  const top = [p(x, y, h), p(x + w, y, h), p(x + w, y + d, h), p(x, y + d, h)];
  return { left, right, top };
}

/** Tiny isometric box with a 5'9" person for scale. Size is computed from the live cubic-foot figure. */
export function SpaceVolumeDiagram({ kind, volume, shelfUnits, firewoodCords, compact = false, hideCaption = false }: Props) {
  if (volume < 0.5) return null;
  const shape = describeVolumeShape(kind, volume, { shelfUnits, firewoodCords });
  const personH = personHeightFt();

  const drawn = Math.min(shape.modules, 3);
  const gap = 0.2;
  let moduleW = shape.width;
  let moduleD = shape.depth;
  if (drawn > 1) {
    if (kind === "firewood") {
      moduleD = shape.depth / shape.modules;
    } else {
      moduleW = shape.width / shape.modules;
    }
  }

  const faces: ReturnType<typeof boxFaces>[] = [];
  for (let i = 0; i < drawn; i++) {
    if (kind === "firewood") {
      faces.push(boxFaces(0, i * (moduleD + gap), moduleW, moduleD, shape.height));
    } else {
      faces.push(boxFaces(i * (moduleW + gap), 0, moduleW, moduleD, shape.height));
    }
  }

  const personFoot = kind === "firewood"
    ? project(moduleW + 1.1, 0.3, 0)
    : project(drawn * (moduleW + gap) - gap + 0.9, moduleD * 0.15, 0);
  const personTop = { x: personFoot.x, y: personFoot.y - personH };
  // 2D person, height matches the same z-scale as the box (1 ft = 1 projected z unit).
  const ph = personH;
  const pw = 0.72;

  const allPts: Pt[] = [
    personFoot,
    personTop,
    { x: personFoot.x - pw, y: personFoot.y },
    { x: personFoot.x + pw, y: personFoot.y },
  ];
  for (const f of faces) allPts.push(...f.left, ...f.right, ...f.top);

  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of allPts) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }

  const labelH = compact ? 11 : 13;
  const padX = 3;
  const padTop = 3;
  const worldW = Math.max(maxX - minX, 1);
  const worldH = Math.max(maxY - minY, 1);
  const targetH = compact ? 64 : 72;
  const targetW = compact ? 88 : 96;
  const scale = Math.min(targetW / worldW, targetH / worldH);
  const vbW = worldW * scale + padX * 2;
  const vbH = worldH * scale + padTop + labelH + 2;

  const tx = (p: Pt): Pt => ({
    x: (p.x - minX) * scale + padX,
    y: (p.y - minY) * scale + padTop,
  });

  const stroke = "var(--green)";
  const personStroke = "var(--green)";

  const person = (() => {
    const foot = tx(personFoot);
    const headR = Math.max(1.6, 0.32 * scale);
    const headCy = foot.y - ph * scale + headR;
    const neck = headCy + headR + 0.2;
    const shoulderY = neck + 0.15 * scale;
    const hipY = foot.y - 2.15 * scale;
    const armY = shoulderY + 1.35 * scale;
    const midX = foot.x;
    const shoulder = 0.55 * scale;
    const hip = 0.28 * scale;
    const hand = 0.42 * scale;
    const body = [
      `${(midX - shoulder).toFixed(1)},${shoulderY.toFixed(1)}`,
      `${(midX + shoulder).toFixed(1)},${shoulderY.toFixed(1)}`,
      `${(midX + hip).toFixed(1)},${hipY.toFixed(1)}`,
      `${(midX + 0.22 * scale).toFixed(1)},${foot.y.toFixed(1)}`,
      `${(midX - 0.22 * scale).toFixed(1)},${foot.y.toFixed(1)}`,
      `${(midX - hip).toFixed(1)},${hipY.toFixed(1)}`,
    ].join(" ");
    const arms = `M ${(midX - shoulder).toFixed(1)} ${shoulderY.toFixed(1)} L ${(midX - shoulder - hand).toFixed(1)} ${armY.toFixed(1)} M ${(midX + shoulder).toFixed(1)} ${shoulderY.toFixed(1)} L ${(midX + shoulder + hand).toFixed(1)} ${armY.toFixed(1)}`;
    return { midX, headCy, headR, body, arms };
  })();

  const svgW = Math.round(Math.min(Math.max(vbW, 70), compact ? 100 : 118));
  const svgH = Math.round(Math.min(Math.max(vbH, 70), compact ? 86 : 96));

  return (
    <figure className="space-vol" style={{ margin: 0, display: "inline-flex", flexDirection: "column", alignItems: "center", flex: "0 0 auto", width: svgW, maxWidth: "100%" }}>
      <svg
        width={svgW}
        height={svgH}
        viewBox={`0 0 ${vbW.toFixed(1)} ${vbH.toFixed(1)}`}
        role="img"
        aria-label={shape.ariaLabel}
        style={{ display: "block", overflow: "visible" }}
      >
        {faces.map((f, i) => (
          <g key={i}>
            <polygon points={poly(f.left.map(tx))} fill="color-mix(in srgb, var(--green) 20%, var(--cream, #f4efe3))" stroke={stroke} strokeWidth="0.85" strokeLinejoin="round" />
            <polygon points={poly(f.right.map(tx))} fill="color-mix(in srgb, var(--green) 11%, var(--cream, #f4efe3))" stroke={stroke} strokeWidth="0.85" strokeLinejoin="round" />
            <polygon points={poly(f.top.map(tx))} fill="color-mix(in srgb, var(--copper) 22%, var(--cream, #f4efe3))" stroke={stroke} strokeWidth="0.85" strokeLinejoin="round" />
          </g>
        ))}
        <polygon points={person.body} fill="color-mix(in srgb, var(--green) 40%, transparent)" stroke={personStroke} strokeWidth="0.8" strokeLinejoin="round" />
        <path d={person.arms} fill="none" stroke={personStroke} strokeWidth="0.8" strokeLinecap="round" />
        <circle cx={person.midX} cy={person.headCy} r={person.headR} fill="color-mix(in srgb, var(--green) 40%, transparent)" stroke={personStroke} strokeWidth="0.8" />
        <text
          x={vbW / 2}
          y={vbH - 3}
          textAnchor="middle"
          fill="var(--ink-soft, #5c5346)"
          style={{ fontSize: compact ? 8 : 9, fontFamily: "var(--font-body), Georgia, serif" }}
        >
          {shape.label}
        </text>
      </svg>
      {hideCaption ? null : (
        <figcaption className="space-vol-cap" style={{ margin: "2px 0 0", fontSize: compact ? "0.95rem" : "1.02rem", lineHeight: 1.25, color: "var(--ink-soft)", textAlign: "center", maxWidth: compact ? "16rem" : "18rem" }}>
          {shape.comparison}
        </figcaption>
      )}
    </figure>
  );
}

export function SpaceVolumeStat({
  kind,
  volume,
  shelfUnits,
  firewoodCords,
  children,
}: Props & { children: ReactNode }) {
  if (volume < 0.5) return <>{children}</>;
  const shape = describeVolumeShape(kind, volume, { shelfUnits, firewoodCords });
  return (
    <div>
      <div className="space-vol-row" style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: "0.5rem", flexWrap: "nowrap" }}>
        <div style={{ flex: "0 0 auto" }}>{children}</div>
        <SpaceVolumeDiagram kind={kind} volume={volume} shelfUnits={shelfUnits} firewoodCords={firewoodCords} hideCaption />
      </div>
      <p className="space-vol-cap" style={{ margin: "4px 0 0", fontSize: "1.02rem", lineHeight: 1.25, color: "var(--ink-soft)", textAlign: "center" }}>
        {shape.comparison}
      </p>
    </div>
  );
}
