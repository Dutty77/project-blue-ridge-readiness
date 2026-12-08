"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useLists } from "@/components/bundle";
import { useProgress } from "@/components/progress-provider";
import { Badge, SignTitle, Tape } from "@/components/r4";

type Q = { id: string; by: string; question: string; at: number; answer: string | null; answeredAt: number | null; status: string; seenAt: number | null };

export function HelpView() {
  const { meta } = useLists();
  const base = `/h/${meta.id}`;
  const { user } = useProgress();
  const [questions, setQuestions] = useState<Q[] | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const load = useCallback(async () => {
    const response = await fetch("/api/help", { credentials: "include", cache: "no-store" });
    if (!response.ok) return;
    const body = (await response.json()) as { questions: Q[]; unread: number };
    setQuestions(body.questions);
    if (body.unread) {
      await fetch("/api/help/seen", { method: "POST", credentials: "include" });
      window.dispatchEvent(new Event("drp:help-seen"));
    }
  }, []);
  useEffect(() => {
    if (user) void load();
  }, [user, load]);

  const ask = async (event: React.FormEvent) => {
    event.preventDefault();
    if (text.trim().length < 3) return;
    setBusy(true);
    setMessage("");
    const response = await fetch("/api/help", {
      method: "POST",
      credentials: "include",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ question: text }),
    });
    const body = await response.json().catch(() => ({}));
    setBusy(false);
    if (!response.ok) {
      setMessage(body.error ?? "That did not send. Try again.");
      return;
    }
    setText("");
    setMessage("Sent! Your assistant answers questions every night. The answer will show up right here, with a red dot on Help.");
    void load();
  };

  const FAQ: Array<[string, React.ReactNode]> = [
    ["How do I check something off?", <>Open <Link href={`${base}/week`}>This week</Link> and tap the box next to an item. Everyone in the house sees it.</>],
    ["How do I log what I bought?", <>Tap <Link href={`${base}/add`}>I bought stuff</Link> on any page and choose Scan receipt. Take photos of the whole receipt (several for a long one) and your assistant adds every item within a couple of hours. No receipt? Choose Snap item or Type it. New items show under Just added on the home page, where you can tap one to fix it.</>],
    ["How do I log what is already on the shelf?", <>Use the big − and + buttons on each item in <Link href={`${base}/inventory`}>Inventory</Link> and the other lists, or type the number.</>],
    ["I bought something that is not on the list.", <>Use <Link href={`${base}/add`}>I bought stuff</Link>. It goes on your My Additions list.</>],
    ["Where are the sales?", <>On <Link href={`${base}/deals`}>Deals</Link>. They are updated every morning for the stores near you. Tick “Got it” when you buy one.</>],
    ["Can I get a spreadsheet of everything?", <>Yes. On <Link href={`${base}/inventory`}>Inventory</Link> or the home page, tap “Download inventory spreadsheet”. It opens in Excel, Numbers or Google Sheets.</>],
    ["How do I print a list?", <>Each list has a Print button. Prints are plain black on white.</>],
    ["Why does a list ask me questions?", <>The answers on <Link href={`${base}/profile`}>Profile</Link> tailor the lists to your home, like whether you have a generator, chickens or a well.</>],
    ["Can I use it without internet?", <>Yes. Checks are saved on the phone and shared when you are back online. See <Link href="/install">Install</Link> to put it on your home screen.</>],
  ];

  return (
    <div>
      <SignTitle kicker="Questions answered every night" title="Ask for help" sub="Stuck, curious or not sure what to buy? Ask in plain words. No question is too small." />
      <form id="ask" onSubmit={ask} className="paper-card relative grid scroll-mt-28 gap-3 p-5">
        <Badge kind="seal" big="?" small="ASK" color="sage" className="cb-corner" />
        <label className="grid gap-1 text-lg font-semibold" htmlFor="help-q">
          Your question
        </label>
        <textarea id="help-q" className="field min-h-32" value={text} onChange={(e) => setText(e.target.value)} placeholder="e.g. How much water should we store for the chickens?" />
        <div>
          <button type="submit" className="print-btn" disabled={busy || !user}>
            {busy ? "Sending…" : "Send"}
          </button>
        </div>
        {message ? <p className="text-lg" role="status">{message}</p> : null}
      </form>

      <section className="mt-10">
        <SignTitle as="h2" slab kicker="Your household" title="Your questions" />
        {questions === null ? <p className="text-lg">Loading…</p> : null}
        {questions && !questions.length ? <p className="text-lg">No questions yet.</p> : null}
        <ul className="grid gap-5">
          {(questions ?? []).map((q) => (
            <li key={q.id} className="paper-card relative p-4">
              {q.answer && !q.seenAt ? <Badge kind="banner" big="NEW ANSWER" color="brick" className="cb-tag !w-[118px]" /> : <Tape at="tr" />}
              <p className="newsprint">
                {q.by} asked · {new Date(q.at).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
              </p>
              <p className="mt-1 text-xl font-semibold whitespace-pre-wrap">{q.question}</p>
              {q.answer ? (
                <div className="mt-3 border-l-4 border-[var(--sage-deep)] pl-3">
                  <p className="newsprint">Your assistant answered</p>
                  <p className="text-lg whitespace-pre-wrap">{q.answer}</p>
                </div>
              ) : (
                <p className="mt-2 text-base text-[var(--ink-soft)]">Waiting for tonight’s answers.</p>
              )}
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-10">
        <SignTitle as="h2" slab kicker="Quick answers" title="Common questions" />
        <div className="grid gap-3">
          {FAQ.map(([q, a]) => (
            <details key={q} className="paper-card p-4">
              <summary className="min-h-11 cursor-pointer text-xl font-semibold">{q}</summary>
              <p className="guide mt-2 text-lg">{a}</p>
            </details>
          ))}
        </div>
      </section>
    </div>
  );
}
