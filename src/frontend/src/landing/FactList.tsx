export function FactList({ facts }: { facts: Array<{ term: string; text: string }> }) {
  return (
    <dl className="mt-8 grid gap-x-6 md:mt-12 md:grid-cols-2 lg:grid-cols-3">
      {facts.map(({ term, text }) => (
        <div key={term} className="border-t border-line-strong pt-3.5 pb-5 text-base max-md:pt-3 max-md:pb-4 max-md:last:pb-0">
          <dt className="font-semibold">{term}</dt>
          <dd className="mt-0.5 text-pretty text-fg-muted">{text}</dd>
        </div>
      ))}
    </dl>
  );
}
