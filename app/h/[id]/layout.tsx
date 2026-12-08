import { headers } from "next/headers";
import { notFound } from "next/navigation";

export const instant = false;
import { BundleProvider, type Bundle } from "@/components/bundle";
import { HouseholdGate } from "@/components/household-gate";
import { ProfilePrompt } from "@/components/profile-prompt";
import { SiteChrome } from "@/components/site-chrome";
import { loadHouseholdBundle } from "@/lib/households";
import { HiddenProvider } from "@/components/hidden";
import { listHidden, type HiddenItem } from "@/lib/hidden";
import { NotForUsProvider } from "@/components/not-for-us";
import { listNotForUs, type NotForUsEntry } from "@/lib/not-for-us";

export default async function HouseholdLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<unknown>;
}) {
  await headers();
  const { id } = (await params) as { id: string };
  const bundle = await loadHouseholdBundle(id);
  if (!bundle) notFound();
  let hidden: HiddenItem[] = [];
  try {
    hidden = await listHidden(id);
  } catch {
    hidden = [];
  }
  let notForUs: NotForUsEntry[] = [];
  try {
    notForUs = await listNotForUs(id);
  } catch {
    notForUs = [];
  }
  const updated = bundle.dataUpdatedAt
    ? new Date(bundle.dataUpdatedAt).toLocaleDateString("en-US", {
        month: "long",
        day: "numeric",
        year: "numeric",
      })
    : "";
  // The family code and read token never go to the browser.
  const { code: _code, readToken: _readToken, ...publicMeta } = bundle.meta;
  void _code;
  void _readToken;
  const clientBundle = { ...bundle, meta: publicMeta };
  return (
    <BundleProvider value={clientBundle as unknown as Bundle}>
      <HouseholdGate id={bundle.meta.id} name={bundle.meta.name}>
        <HiddenProvider initial={hidden}>
        <NotForUsProvider initial={notForUs}>
        <SiteChrome
          notices={
            <>
              {bundle.placeholder ? (
                <p className="sign-panel mb-4 p-4 text-lg">{bundle.placeholderNote}</p>
              ) : null}
              {bundle.dataNote ? (
                <p className="ribbon mb-4 px-4 py-3 text-lg">
                  Your list was updated {updated}: {bundle.dataNote}
                </p>
              ) : null}
              <ProfilePrompt />
            </>
          }
        >
          {children}
        </SiteChrome>
        </NotForUsProvider>
        </HiddenProvider>
      </HouseholdGate>
    </BundleProvider>
  );
}
