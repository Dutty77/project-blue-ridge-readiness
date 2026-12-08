import Link from "next/link";
import { PHOTO_CREDITS } from "@/lib/credits";
import { ExternalLink } from "@/components/external-link";
import thumbData from "@/data/shared/thumbnails.json";

type ThumbImage = { file: string; title: string; by: string; license: string; licenseUrl: string; page: string; origin: string };
function thumbCredits(): Array<[string, ThumbImage]> {
  const images = (thumbData as unknown as { images?: Record<string, ThumbImage> }).images ?? {};
  return Object.entries(images).sort((a, b) => a[0].localeCompare(b[0]));
}

export const metadata = { title: "Credits · Project Blue Ridge Readiness" };

export default function CreditsPage() {
  const thumbs = thumbCredits();
  return (
    <main className="mx-auto max-w-4xl px-3 py-8">
      <div className="board guide px-5 py-7 sm:px-8">
        <p className="newsprint">Photos · Textures · Fonts</p>
        <h1>Credits</h1>
        <p>Original artwork (icons, badges, ornaments and mountain art) by Project Blue Ridge Readiness.</p>
        <h2>Photographs</h2>
        <p>Most photographs come from Wikimedia Commons and are in the public domain (U.S. federal government works). The lake picture is from Pexels, under the free Pexels License. All of them are cropped and graded like aged prints.</p>
        <table>
          <thead><tr><th>Used for</th><th>Photo</th><th>By</th><th>License</th></tr></thead>
          <tbody>
            {PHOTO_CREDITS.map((p) => (
              <tr key={p.slug}><td>{p.use}</td><td><ExternalLink href={p.url}>{p.title}</ExternalLink></td><td>{p.by}</td><td>{p.license}</td></tr>
            ))}
          </tbody>
        </table>
        <p>Mountain ridges and icons are original flat vector art drawn for this site.</p>
        {thumbs.length ? (
          <>
            <h2>Item thumbnails</h2>
            <p>
              The small pictures beside list items are cropped, resized copies of free-licensed photos from Wikimedia Commons and Openverse (public domain, CC0, CC BY and CC BY-SA). Many items share one picture. Photos marked CC BY or CC BY-SA keep their license: you may reuse them under the same terms. The photographer and source for each one are below.
            </p>
            <details>
              <summary>Show all {thumbs.length} thumbnail credits</summary>
              <table>
                <thead><tr><th>Picture</th><th>Photo</th><th>By</th><th>License</th></tr></thead>
                <tbody>
                  {thumbs.map(([id, t]) => (
                    <tr key={id}>
                      <td>{id.replace(/^(crop|plant|herb)-/, "").replace(/[-_]/g, " ")}</td>
                      <td><a href={t.page} target="_blank" rel="noreferrer">{t.title}</a></td>
                      <td>{t.by}</td>
                      <td>{t.licenseUrl ? <a href={t.licenseUrl} target="_blank" rel="noreferrer">{t.license}</a> : t.license}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </details>
          </>
        ) : null}
        <h2>Fonts</h2>
        <p>Oswald and Source Sans 3, SIL Open Font License.</p>
        <h2>Deals</h2>
        <p>Sale prices come from each store’s public weekly ad or product page on the date shown. Always confirm at the store.</p>
        <p><Link href="/">Back to the houses</Link></p>
      </div>
    </main>
  );
}
