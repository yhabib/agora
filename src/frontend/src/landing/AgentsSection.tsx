import { useRef, useState } from "react";
import { AGENTS, CODING, codingPrompt, ENDPOINT, KEY } from "./content";
import { TEXT_LINK } from "./controls";
import { Brief, CopyButton } from "./Prompt";
import { BODY, H2, RULE } from "./Section";

const SMALL = "text-base text-pretty text-fg-muted";

/** The section "Assistant": what a person says to an assistant, and the brief for a coding agent. */
export function AgentsSection() {
  const address = useRef<HTMLElement>(null);
  return (
    <section id="agents" aria-labelledby="agents-title" className={RULE}>
      <div className="grid gap-6 lg:grid-cols-[5fr_7fr] lg:gap-x-18">
        <div className="min-w-0">
          <h2 id="agents-title" className={H2}>
            {AGENTS.title}
          </h2>
          <p className={`mt-3 ${BODY}`}>{AGENTS.text}</p>
          <div className="mt-5 flex flex-wrap items-center gap-2">
            <code
              ref={address}
              className="min-w-0 rounded-lg border border-line-strong bg-surface px-2.5 py-1.5 font-mono text-[12.5px] leading-[18px] wrap-anywhere"
            >
              {AGENTS.address}
            </code>
            <CopyButton target={address} label="Copy address" variant="secondary" className="min-w-[114px] max-md:w-full" />
          </div>
        </div>
        <div className="min-w-0">
          <ol aria-label="Things that you can say">
            {AGENTS.says.map(({ text, line }) => (
              <li key={text} className="border-t border-line py-4 first:border-t-0 first:pt-0 md:py-5">
                <p className="text-[20px] leading-7 font-semibold tracking-[-0.02em] text-balance md:text-[24px] md:leading-8">“{text}”</p>
                <p className={`mt-1.5 ${SMALL}`}>
                  {/* Each second part is the text between two backticks. */}
                  {line.split("`").map((part, i) =>
                    i % 2 ? (
                      <code key={i} className="font-mono text-[12.5px] text-fg">
                        {part}
                      </code>
                    ) : (
                      part
                    ),
                  )}
                </p>
              </li>
            ))}
          </ol>
          <p className="border-t border-line pt-3.5 text-[13px] leading-5 text-pretty text-fg-subtle">{AGENTS.guide}</p>
        </div>
      </div>
      <CodingCard />
    </section>
  );
}

function CodingCard() {
  const [endpoint, setEndpoint] = useState("");
  const [key, setKey] = useState("");
  const prompt = codingPrompt(endpoint.trim().replace(/\/+$/, "") || ENDPOINT, key.trim() || KEY);
  const [before, after] = CODING.text.split("/llms.txt");
  return (
    <article
      aria-labelledby="coding-title"
      className="mt-10 grid gap-6 rounded-[12px] border border-line-strong bg-surface p-4 md:p-6 lg:mt-14 lg:grid-cols-[5fr_7fr] lg:gap-x-18 lg:gap-y-5"
    >
      <div className="min-w-0">
        <h3 id="coding-title" className="text-[18px] leading-6 font-[650] tracking-[-0.015em]">
          {CODING.title}
        </h3>
        <p className={`mt-1.5 ${SMALL}`}>
          {before}
          <a href="/llms.txt" className={`${TEXT_LINK} font-medium max-md:py-3.5`}>
            /llms.txt
          </a>
          {after}
        </p>
      </div>
      <Brief label="Brief for a coding agent" text={CODING.brief} />
      <details className="min-w-0 border-t border-line pt-2.5 lg:col-span-2">
        <summary className={`${TEXT_LINK} flex min-h-8 w-fit items-center text-base font-medium max-md:min-h-11`}>{CODING.full.summary}</summary>
        <p className={`mt-1.5 max-w-[640px] ${SMALL}`}>{CODING.full.text}</p>
        <div className="my-3 grid gap-2 md:grid-cols-2">
          <Field label="Endpoint (optional)" type="url" placeholder={ENDPOINT} value={endpoint} onChange={setEndpoint} />
          <Field label="Project key (optional)" type="text" placeholder={KEY} value={key} onChange={setKey} />
        </div>
        <Brief label="Full contract for a coding agent" text={prompt} scroll />
      </details>
    </article>
  );
}

function Field({
  label,
  type,
  placeholder,
  value,
  onChange,
}: {
  label: string;
  type: "url" | "text";
  placeholder: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="min-w-0 text-xs font-medium text-fg-muted">
      {label}
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        autoComplete="off"
        autoCapitalize="off"
        spellCheck={false}
        className="mt-1 block h-8 w-full rounded-lg border border-control bg-surface px-2.5 font-mono text-[12px] font-normal text-ellipsis text-fg placeholder:text-fg-subtle max-md:h-11 max-md:text-[16px]"
      />
    </label>
  );
}
