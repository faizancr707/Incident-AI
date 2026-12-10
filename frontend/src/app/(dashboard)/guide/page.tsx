"use client";
import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import Image from "next/image";
import {
  Search,
  BookOpen,
  Check,
  ArrowRight,
  ArrowLeft,
  ArrowUpRight,
  LifeBuoy,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { RequestState } from "@/components/ui/request-state";
import { useAuth } from "@/components/auth/auth-context";
import { apiFetch } from "@/lib/api";
import { lessons, help, type Lesson } from "@/lib/guide";

type Progress = { completed: string[] };
function GuideFigure({ lesson }: { lesson: Lesson }) {
  return (
    <figure className="overflow-hidden rounded-xl border border-porcelain-300 bg-porcelain-50">
      <a
        href={"/guide/" + lesson.screenshot + ".png"}
        target="_blank"
        rel="noreferrer"
        aria-label={"Enlarge screenshot of " + lesson.title}
      >
        <Image
          src={"/guide/" + lesson.screenshot + ".png"}
          alt={lesson.caption}
          width={1200}
          height={760}
          className="w-full h-auto"
        />
      </a>
      <figcaption className="border-t border-porcelain-200 px-4 py-3 text-xs leading-relaxed text-graphite-600">
        {lesson.caption}
      </figcaption>
    </figure>
  );
}
function HelpList({ items }: { items: typeof help }) {
  return (
    <section
      id="guide-help"
      className="rounded-2xl border border-porcelain-300 bg-white p-5 sm:p-7"
    >
      <h2 className="flex items-center gap-2 text-xl font-bold">
        <LifeBuoy className="size-5" /> FAQs and troubleshooting
      </h2>
      {items.map((h) => (
        <details
          key={h.q}
          className="border-b border-porcelain-200 py-4 last:border-0"
        >
          <summary className="cursor-pointer font-semibold text-sm">
            {h.q}
          </summary>
          <p className="mt-2 text-sm leading-relaxed text-graphite-600">
            {h.a}
          </p>
        </details>
      ))}
    </section>
  );
}
export default function Guide() {
  const { user } = useAuth();
  const client = useQueryClient();
  const key = ["guide-progress", user?.id];
  const progress = useQuery({
    queryKey: key,
    queryFn: () => apiFetch<Progress>("/settings/guide"),
  });
  const save = useMutation({
    mutationFn: ({lesson,done}:{lesson:string;done:boolean}) =>
      apiFetch<Progress>("/settings/guide/"+lesson, {
        method: "PATCH",
        body: JSON.stringify({ done }),
      }),
    onSuccess: (data) => client.setQueryData(key, data),
  });
  const [selected, setSelected] = useState(lessons[0].id);
  const [query, setQuery] = useState("");
  useEffect(() => {
    const sync = () => {
      const id = location.hash.slice(1);
      if (lessons.some((l) => l.id === id)) {
        setSelected(id);
        setQuery("");
      }
    };
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, []);
  const completed = new Set(
    (progress.data?.completed || []).filter((id) =>
      lessons.some((l) => l.id === id),
    ),
  );
  const terms = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const matches = (text: string) =>
    terms.every((t) => text.toLowerCase().includes(t));
  const filtered = lessons.filter((l) =>
    matches([l.title, l.group, l.summary, ...l.steps].join(" ")),
  );
  const questions = help.filter((h) => matches([h.q, h.a, h.type].join(" ")));
  const current = lessons.find((l) => l.id === selected) || lessons[0];
  const index = lessons.indexOf(current);
  function open(id: string) {
    setQuery("");
    setSelected(id);
    if (location.hash !== "#" + id) location.hash = id;
    requestAnimationFrame(() =>
      document
        .getElementById("lesson-heading")
        ?.focus({ preventScroll: false }),
    );
  }
  const done = completed.has(current.id);
  return (
    <div className="mx-auto max-w-7xl space-y-6 p-4 sm:p-7 lg:p-9">
      <header className="guide-header rounded-2xl bg-graphite-950 border border-graphite-800 p-6 sm:p-9 text-white">
        <div className="flex flex-wrap items-start justify-between gap-6">
          <div>
            <div className="mb-3 flex items-center gap-2 text-blue-200">
              <BookOpen size={22} />
              <span className="text-xs font-semibold uppercase tracking-widest">
                Incident AI
              </span>
            </div>
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight">
              User Guide
            </h1>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-porcelain-300">
              Follow an incident from the first alert to a shared postmortem.
            </p>
          </div>
          <div
            className="w-full sm:w-48 rounded-xl border border-graphite-700 p-4"
            aria-live="polite"
          >
            <p className="text-xs font-medium text-porcelain-300">
              Your progress
            </p>
            {progress.data ? (
              <>
                <p className="mt-1 font-semibold">
                  {completed.size} of {lessons.length} lessons
                </p>
                <progress
                  aria-label="Completed lessons"
                  className="w-full h-2 mt-2 accent-blue-300"
                  value={completed.size}
                  max={lessons.length}
                />
              </>
            ) : (
              <span className="text-sm">
                {progress.isLoading ? "Loading…" : "Unavailable"}
              </span>
            )}
          </div>
        </div>
        <label className="mt-6 flex max-w-2xl items-center gap-3 rounded-lg bg-white px-4 py-3 text-graphite-600">
          <Search className="size-4 shrink-0" />
          <input
            type="search"
            aria-label="Search the user guide"
            placeholder="Search tutorials, FAQs and troubleshooting"
            className="min-w-0 w-full bg-transparent text-sm text-graphite-950 outline-none"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
      </header>
      {terms.length > 0 ? (
        <div className="space-y-5">
          <div className="flex justify-between gap-2">
            <h2 className="font-bold" aria-live="polite">
              {filtered.length + questions.length} results
            </h2>
            <button className="text-sm underline" onClick={() => setQuery("")}>
              Clear search
            </button>
          </div>
          {filtered.length + questions.length === 0 && (
            <RequestState empty="Try a service, feature or action such as webhook, report or sign in." />
          )}
          {filtered.map((l) => (
            <button
              key={l.id}
              onClick={() => open(l.id)}
              className="block w-full rounded-xl border bg-white p-4 text-left"
            >
              <span className="text-xs text-graphite-500">{l.group}</span>
              <strong className="block mt-1">{l.title}</strong>
              <span className="text-sm text-graphite-600">{l.summary}</span>
            </button>
          ))}
          {questions.length > 0 && <HelpList items={questions} />}
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[14rem_minmax(0,1fr)] xl:grid-cols-[16rem_minmax(0,1fr)]">
          <nav
            aria-label="Guide chapters"
            className="self-start rounded-2xl border border-porcelain-300 bg-white p-4"
          >
            <h2 className="font-bold mb-3">Contents</h2>
            <select
              aria-label="Choose a tutorial"
              className="w-full border p-2 rounded lg:hidden"
              value={selected}
              onChange={(e) => open(e.target.value)}
            >
              {lessons.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.title}
                </option>
              ))}
            </select>
            <div className="hidden lg:block">
              {Array.from(new Set(lessons.map((l) => l.group))).map((group) => (
                <div key={group} className="mb-4">
                  <h3 className="my-2 text-xs font-semibold uppercase tracking-wide text-graphite-500">
                    {group}
                  </h3>
                  {lessons
                    .filter((l) => l.group === group)
                    .map((l) => (
                      <a
                        key={l.id}
                        href={"#" + l.id}
                        onClick={(e) => {
                          e.preventDefault();
                          open(l.id);
                        }}
                        aria-current={l.id === selected ? "page" : undefined}
                        className={
                          "flex items-center justify-between gap-1 p-2 rounded-md text-sm " +
                          (l.id === selected
                            ? "bg-signal-50 text-graphite-950 font-semibold"
                            : "text-graphite-700 hover:bg-porcelain-100")
                        }
                      >
                        {l.title}
                        {completed.has(l.id) && (
                          <Check size={14} aria-label="Complete" />
                        )}
                      </a>
                    ))}
                </div>
              ))}
            </div>
            <a
              href="#guide-help"
              className="block text-sm text-signal-700 underline mt-4"
            >
              FAQs and troubleshooting
            </a>
          </nav>
          <div className="min-w-0 space-y-5">
            <article className="space-y-6 rounded-2xl border border-porcelain-300 bg-white p-5 sm:p-8">
              <div>
                <p className="text-xs font-semibold text-graphite-500">
                  {current.group}
                </p>
                <h2
                  tabIndex={-1}
                  id="lesson-heading"
                  className="mt-2 text-2xl sm:text-3xl font-bold tracking-tight"
                >
                  {current.title}
                </h2>
                <p className="mt-2 text-sm text-graphite-600">
                  {current.summary}
                </p>
              </div>
              <ol className="space-y-4">
                {current.steps.map((step, i) => (
                  <li key={step} className="flex gap-3 items-start">
                    <span
                      aria-hidden
                      className="flex size-6 shrink-0 items-center justify-center rounded-full bg-signal-50 text-xs font-bold"
                    >
                      {i + 1}
                    </span>
                    <span className="text-sm leading-6 text-graphite-800">
                      {step}
                    </span>
                  </li>
                ))}
              </ol>
              <GuideFigure lesson={current} />
              <div className="flex flex-wrap gap-3 items-center justify-between">
                <Link
                  href={current.href}
                  className="flex items-center gap-1 text-sm font-semibold text-signal-700"
                >
                  {current.action}
                  <ArrowUpRight size={15} />
                </Link>
                <Button
                  aria-pressed={done}
                  isLoading={save.isPending}
                  disabled={!progress.data || save.isPending}
                  onClick={() =>
                    save.mutate({lesson:current.id,done:!done})
                  }
                >
                  <Check size={15} className="mr-2" />
                  {done ? "Completed" : "Mark complete"}
                </Button>
              </div>
              {progress.error && (
                <RequestState
                  error={progress.error}
                  retry={() => progress.refetch()}
                />
              )}
              {save.error && (
                <p role="alert" className="text-sm text-red-700">
                  Could not save progress. Try marking this lesson again.
                </p>
              )}
              <div className="flex justify-between border-t pt-4">
                <Button
                  variant="ghost"
                  disabled={index === 0}
                  onClick={() => open(lessons[index - 1].id)}
                >
                  <ArrowLeft size={15} className="mr-1" />
                  Previous
                </Button>
                <Button
                  variant="outline"
                  disabled={index === lessons.length - 1}
                  onClick={() => open(lessons[index + 1].id)}
                >
                  Next lesson
                  <ArrowRight size={15} className="ml-1" />
                </Button>
              </div>
            </article>
            <HelpList items={help} />
          </div>
        </div>
      )}
    </div>
  );
}
