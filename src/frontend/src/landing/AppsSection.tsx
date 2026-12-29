import { CodeCard } from "./CodeCard";
import { HOW } from "./content";
import { FactList } from "./FactList";
import { Section } from "./Section";

/** The section "How it works", with the 6 facts. The file has the name of the section that was here before. */
export function AppsSection() {
  return (
    <Section
      id="how"
      title={HOW.title}
      text={HOW.text}
      aside={<p className="mt-3 max-w-[560px] text-base text-pretty text-fg-muted">{HOW.detail}</p>}
      below={<FactList facts={HOW.facts} />}
    >
      <CodeCard />
    </Section>
  );
}
