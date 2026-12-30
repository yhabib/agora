/** The address comes from a stranger. Without the encoding, "a@x.com?bcc=…" adds fields to the draft. */
export const mailto = (email: string) => `mailto:${encodeURIComponent(email).replaceAll("%40", "@")}`;

export const REPO = "https://github.com/yhabib/agora";

/** What Agora is, for a person who does not know it. */
export const ABOUT = __SITE_URL__ ? "/about" : REPO;
