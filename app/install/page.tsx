import { PrintButton } from "@/components/print-button";

export default function InstallPage() {
  return (
    <article className="guide">
      <p className="newsprint !text-[var(--rust-deep)]">Keep it on the phone</p>
      <h1>Add Project Blue Ridge Readiness to the home screen</h1>
      <p>
        Open this site once while you have a signal, sign in, then add it to the home screen. After
        that the app works without the internet: every list, your counts and check-offs, the power
        planner, stores, deals and the print binder.
      </p>
      <p>
        <b>Open each page once while online so it&apos;s saved for offline use.</b> The app also saves
        your household&apos;s pages in the background a few seconds after you sign in.
      </p>
      <h2>iPhone</h2>
      <ol>
        <li>Open this page in Safari. Chrome on an iPhone cannot add a home-screen app.</li>
        <li>Tap the Share button (the square with the arrow).</li>
        <li>Scroll and tap Add to Home Screen.</li>
        <li>Tap Add. The Project Blue Ridge Readiness icon stays with your other apps.</li>
      </ol>
      <h2>Android</h2>
      <ol>
        <li>Open this page in Chrome.</li>
        <li>Tap the menu (three dots) at the top right.</li>
        <li>Tap Install app, or Add to Home screen.</li>
        <li>Confirm. The icon shows up on the home screen.</li>
      </ol>
      <h2>Using it offline</h2>
      <ul>
        <li>Sign in once while you are online. The phone remembers you, even with no signal.</li>
        <li>
          Check things off, change counts, and log what you bought (jars and meat too). A banner says
          &ldquo;Offline: your changes are saved on this phone and will sync when you&apos;re back
          online&rdquo;, with how many changes are waiting and when it last synced.
        </li>
        <li>When the signal comes back, the changes send on their own. Nothing is counted twice.</li>
        <li>
          If someone else changed the same item while you were offline, the latest change wins and
          the banner tells you who changed it.
        </li>
        <li>Downloading or uploading the spreadsheet needs a connection. Printing the binder works offline.</li>
      </ul>
      <h2>Keep the saved copy</h2>
      <p>
        Phones can clear a website&apos;s saved data to free space. The app asks the phone to keep it.
        On an iPhone, Safari may still clear it if the app isn&apos;t opened for a few weeks, so add it
        to the home screen and open it with a signal now and then (once a week is plenty). Changes
        still waiting to sync are only on that phone until then.
      </p>
      <PrintButton label="Print these steps" addedLink={false} />
    </article>
  );
}
