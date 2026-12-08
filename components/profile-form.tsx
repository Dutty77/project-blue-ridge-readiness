"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useLists } from "@/components/bundle";
import { compressPhoto } from "@/lib/compress-photo";
import { LocationControl } from "@/components/location-control";
import {
  answersFilled,
  budgetPrefill,
  isShown,
  optionLabel,
  optionValue,
  type Answers,
  type Question,
} from "@/lib/question-schema";

export function ProfileForm() {
  const { meta, questions } = useLists();
  const router = useRouter();
  const prefill = budgetPrefill(meta);
  const [answers, setAnswers] = useState<Answers>(prefill);
  const [updatedBy, setUpdatedBy] = useState<string | null>(null);
  const [updatedAt, setUpdatedAt] = useState<number | null>(null);
  const [message, setMessage] = useState("");

  useEffect(() => {
    fetch(`/api/households/${meta.id}/profile`, { credentials: "include" })
      .then((response) => (response.ok ? response.json() : null))
      .then((body) => {
        if (!body) return;
        const saved = (body.answers ?? {}) as Answers;
        setAnswers({ ...prefill, ...saved });
        setUpdatedBy(body.updatedBy ?? null);
        setUpdatedAt(body.updatedAt ?? null);
      })
      .catch(() => undefined);
  }, [meta.id]);

  function setAnswer(id: string, value: unknown) {
    setAnswers((current) => ({ ...current, [id]: value }));
  }

  function save(event: React.FormEvent) {
    event.preventDefault();
    setMessage("Saving…");
    fetch(`/api/households/${meta.id}/profile`, {
      method: "POST",
      credentials: "include",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ answers, merge: true }),
    })
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok) {
          setMessage(body.error ?? "Could not save.");
          return;
        }
        if (body.queued) {
          // saved on this phone while offline: the lists are reloaded after the answers sync
          setMessage("Saved on this phone. Your answers will be sent when you're back online.");
          return;
        }
        setUpdatedBy(body.updatedBy);
        setUpdatedAt(body.updatedAt);
        // pets and medical answers change which items the lists show: reload the lists the layout served
        router.refresh();
        setMessage(body.filled ? "Saved. Your lists will now be tailored to your answers." : "Saved. A few answers are still open.");
      })
      .catch(() => setMessage("Could not save."));
  }

  const when = updatedAt
    ? new Date(updatedAt).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })
    : "";

  return (
    <form onSubmit={save} className="space-y-6">
      {updatedBy ? (
        <p className="text-base">
          Last updated by {updatedBy}
          {when ? ` on ${when}` : ""}.
        </p>
      ) : null}
      {questions.sections.map((section) => {
        const visible = section.questions.filter((question) => isShown(question, answers));
        if (!visible.length) return null;
        return (
          <section key={section.id} className="sign-panel p-4">
            <h2 className="font-display text-3xl">{section.title}</h2>
            {section.id === "home" ? <div className="mt-3"><LocationControl /></div> : null}
            <div className="mt-3 space-y-5">
              {visible.map((question) => (
                <QuestionField
                  key={question.id}
                  question={question}
                  value={answers[question.id]}
                  answers={answers}
                  householdId={meta.id}
                  onChange={(value) => setAnswer(question.id, value)}
                />
              ))}
            </div>
          </section>
        );
      })}
      <button type="submit" className="print-btn">
        Save household profile
      </button>
      {message ? <p className="text-lg">{message}</p> : null}
      {!answersFilled(questions, answers) ? (
        <p className="text-base">Required questions still need an answer before this profile is complete.</p>
      ) : null}
    </form>
  );
}

function QuestionField({
  question,
  value,
  answers,
  householdId,
  onChange,
}: {
  question: Question;
  value: unknown;
  answers: Answers;
  householdId: string;
  onChange: (value: unknown) => void;
}) {
  return (
    <label className="block" data-question={question.id}>
      <span className="block text-lg font-semibold">
        {question.label}
        {question.required ? " *" : ""}
      </span>
      {question.help ? <span className="mt-1 block text-base">{question.help}</span> : null}
      <span className="mt-2 block">
        <Control
          question={question}
          value={value}
          answers={answers}
          householdId={householdId}
          onChange={onChange}
        />
      </span>
    </label>
  );
}

function Control({
  question,
  value,
  answers,
  householdId,
  onChange,
}: {
  question: Question;
  value: unknown;
  answers: Answers;
  householdId: string;
  onChange: (value: unknown) => void;
}) {
  if (question.type === "boolean") {
    return (
      <span className="flex flex-wrap gap-2">
        <Choice on={value === true} click={() => onChange(true)} label="Yes" />
        <Choice on={value === false} click={() => onChange(false)} label="No" />
      </span>
    );
  }
  if (question.type === "select") {
    return (
      <select className="field" value={typeof value === "string" ? value : ""} onChange={(event) => onChange(event.target.value)}>
        <option value="">Choose one</option>
        {(question.options ?? []).map((option) => (
          <option key={optionValue(option)} value={optionValue(option)}>
            {optionLabel(option)}
          </option>
        ))}
      </select>
    );
  }
  if (question.type === "multiselect") {
    const options = question.options ?? [];
    const allIds = options.map((option) => optionValue(option));
    // Seed Bank questions: until saved, every crop shows on the list, so start with every box checked.
    const unanswered = value === undefined || value === null;
    const picked = Array.isArray(value) ? value.map(String) : unanswered && question.default_when_unanswered === "show_all" ? allIds : [];
    const grouped = options.some((option) => typeof option !== "string" && option.group);
    let lastGroup = "";
    return (
      <span className="grid gap-2">
        {grouped ? (
          <span className="flex flex-wrap gap-2">
            <button type="button" className="chip" onClick={() => onChange(allIds)}>Check all</button>
            <button type="button" className="chip" onClick={() => onChange([])}>Clear all</button>
          </span>
        ) : null}
        {options.map((option) => {
          const optionId = optionValue(option);
          const on = picked.includes(optionId);
          const group = typeof option === "string" ? "" : option.group ?? "";
          const heading = group && group !== lastGroup ? group : "";
          if (group) lastGroup = group;
          return (
            <span key={optionId} className="contents">
              {heading ? <span className="mt-3 block text-lg font-semibold">{heading}</span> : null}
              <span className="flex items-center gap-3 text-base">
                <input
                  type="checkbox"
                  className="size-7"
                  checked={on}
                  onChange={() => onChange(on ? picked.filter((item) => item !== optionId) : [...picked, optionId])}
                />
                {optionLabel(option)}
              </span>
            </span>
          );
        })}
      </span>
    );
  }
  if (question.type === "slider") {
    const min = question.min ?? 0;
    const max = question.max ?? 100;
    const step = question.step ?? 1;
    const current = typeof value === "number" ? value : min;
    return (
      <span>
        <input
          type="range"
          className="w-full"
          min={min}
          max={max}
          step={step}
          value={current}
          onChange={(event) => onChange(Number(event.target.value))}
        />
        <span className="mt-1 block text-lg font-semibold">
          {current} {question.unit ?? ""}
        </span>
      </span>
    );
  }
  if (question.type === "number") {
    return (
      <input
        className="field"
        type="number"
        min={question.min}
        max={question.max}
        step={question.step ?? "any"}
        value={value === undefined || value === null ? "" : String(value)}
        onChange={(event) => onChange(event.target.value === "" ? "" : Number(event.target.value))}
      />
    );
  }
  if (question.type === "repeater") {
    const rows = Array.isArray(value) ? (value as Answers[]) : [];
    return (
      <span className="block space-y-3">
        {rows.map((row, index) => (
          <span key={index} className="block border-2 border-[var(--ink)] p-3">
            {(question.fields ?? [])
              .filter((field) => isShown(field, { ...answers, ...row }))
              // feet and inches share one "Height" control
              .filter((field) => !(field.id === "member_height_in" && (question.fields ?? []).some((f) => f.id === "member_height_ft")))
              .map((field) =>
                field.id === "member_height_ft" ? (
                  <span key={field.id} className="mt-2 block">
                    <HeightField
                      question={field}
                      feet={row.member_height_ft}
                      inches={row.member_height_in}
                      onChange={(feet, inches) => {
                        const copy = rows.map((item) => ({ ...item }));
                        copy[index] = { ...copy[index], member_height_ft: feet, member_height_in: inches };
                        onChange(copy);
                      }}
                    />
                  </span>
                ) : (
                <span key={field.id} className="mt-2 block">
                  <QuestionField
                    question={field}
                    value={row[field.id]}
                    answers={{ ...answers, ...row }}
                    householdId={householdId}
                    onChange={(next) => {
                      const copy = rows.map((item) => ({ ...item }));
                      copy[index] = { ...copy[index], [field.id]: next };
                      onChange(copy);
                    }}
                  />
                </span>
                ),
              )}
            <button
              type="button"
              className="mt-2 underline"
              onClick={() => onChange(rows.filter((_, rowIndex) => rowIndex !== index))}
            >
              Remove
            </button>
          </span>
        ))}
        <button type="button" className="print-btn" onClick={() => onChange([...rows, {}])}>
          Add another
        </button>
      </span>
    );
  }
  if (question.type === "photo") {
    return <PhotoAnswer householdId={householdId} value={value} onChange={onChange} />;
  }
  const long = /notes|food|other_medical|stores_other/.test(question.id);
  if (long) {
    return (
      <textarea
        className="field min-h-28"
        value={typeof value === "string" ? value : ""}
        onChange={(event) => onChange(event.target.value)}
      />
    );
  }
  return (
    <input
      className="field"
      value={typeof value === "string" ? value : ""}
      onChange={(event) => onChange(event.target.value)}
    />
  );
}

function HeightField({
  question,
  feet,
  inches,
  onChange,
}: {
  question: Question;
  feet: unknown;
  inches: unknown;
  onChange: (feet: number | "", inches: number | "") => void;
}) {
  const text = (v: unknown) => (v === undefined || v === null ? "" : String(v));
  const read = (v: string) => (v === "" ? "" : Number(v));
  const ft = text(feet);
  const inch = text(inches);
  return (
    <span className="block" data-question={question.id}>
      <span className="block text-lg font-semibold">{question.label}</span>
      {question.help ? <span className="mt-1 block text-base">{question.help}</span> : null}
      <span className="mt-2 flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-base">
          <input
            className="field" style={{ width: "6.5rem" }}
            type="number"
            inputMode="numeric"
            min={0}
            max={8}
            step={1}
            aria-label="Height, feet"
            value={ft}
            onChange={(event) => onChange(read(event.target.value), read(inch))}
          />
          ft
        </label>
        <label className="flex items-center gap-2 text-base">
          <input
            className="field" style={{ width: "6.5rem" }}
            type="number"
            inputMode="decimal"
            min={0}
            max={11.5}
            step={0.5}
            aria-label="Height, inches"
            value={inch}
            onChange={(event) => onChange(read(ft), read(event.target.value))}
          />
          in
        </label>
      </span>
    </span>
  );
}

function Choice({ on, click, label }: { on: boolean; click: () => void; label: string }) {
  return (
    <button
      type="button"
      onClick={click}
      className={`min-h-12 border-2 border-[var(--ink)] px-4 text-base font-semibold ${on ? "bg-[var(--ember)] text-[var(--cream)]" : "bg-[var(--card)]"}`}
    >
      {label}
    </button>
  );
}

function PhotoAnswer({
  householdId,
  value,
  onChange,
}: {
  householdId: string;
  value: unknown;
  onChange: (value: unknown) => void;
}) {
  const ids = Array.isArray(value) ? value.map(String) : [];
  const [error, setError] = useState("");

  async function upload(file: File | undefined) {
    if (!file) return;
    setError("");
    let image: Blob;
    try {
      image = await compressPhoto(file);
    } catch (error) {
      setError(error instanceof Error ? error.message : "That photo did not compress.");
      return;
    }
    const form = new FormData();
    form.set("file", image, "proof.jpg");
    form.set("itemKey", "profile:already_owned_photos");
    const response = await fetch(`/api/households/${householdId}/photos`, {
      method: "POST",
      credentials: "include",
      body: form,
    });
    const body = await response.json();
    if (!response.ok) {
      setError(body.error ?? "The photo did not save.");
      return;
    }
    onChange([...ids, String(body.photo.id)]);
  }

  return (
    <span className="block">
      <input
        type="file"
        accept="image/*"
        capture="environment"
        className="block w-full text-base"
        onChange={(event) => void upload(event.target.files?.[0])}
      />
      {error ? <span className="mt-1 block text-base">{error}</span> : null}
      <span className="mt-2 flex flex-wrap gap-2">
        {ids.map((id) => (
          <img
            key={id}
            alt=""
            src={`/api/households/${householdId}/photos/${id}`}
            className="h-20 w-20 object-cover"
          />
        ))}
      </span>
    </span>
  );
}

