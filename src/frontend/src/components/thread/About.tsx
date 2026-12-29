import type { Feedback } from "../../api/types";
import { MarkGlyph } from "../MarkGlyph";

/** The thing that the user pointed at in the app. The SDK sends it as plain metadata. */
export function About({ metadata }: { metadata: Feedback["metadata"] }) {
  const meta = new Map(metadata);
  const about = meta.get("about");
  if (!about) return null;
  const region = meta.get("aboutIn");
  const screen = meta.get("screen");

  return (
    <p className="flex items-start gap-1.5 text-xs text-fg-muted">
      <MarkGlyph className="size-4 shrink-0" />
      <span className="min-w-0 [overflow-wrap:anywhere]">
        About: {about}
        {region && `, in ${region}`}
        {screen && screen !== region && `, on ${screen}`}
      </span>
    </p>
  );
}
