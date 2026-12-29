import Text "mo:core/Text";
import Types "../src/backend/types";
import FeedbackLib "../src/backend/lib/Feedback";

// The byte search must find the same threads as `toLower` plus `contains`.

func thread(message : Text) : Types.FeedbackInternal {
  FeedbackLib.new(1, "p", "agt_x", { kind = #bug; message; title = ?"-"; name = null; email = null; userId = null; metadata = [] }, 0);
};

let texts = [
  "",
  "a",
  "aaab",
  "The Quick brown FOX jumps",
  "abababac",
  "100% of foo_BAR [x] {X}",
  "@`[{ ~^",
  "ÉCOLE niño, straße in KÖLN",
  "Привет мир",
  "ΣΟΦΙΑ",
  "Μαΐου",
  "日本語のテキスト",
  "ends with 🎉",
];
let needles = [
  "a", "b", "aab", "aaaa", "abac", "bac", "ababac", "QUICK", "fox jumps", "jumps!", "%", "_bar", "[x]", "{x}", "@`", "`@",
  "é", "École", "NIÑO", "Straße", "köln", "привет", "МИР", "σοφ", "Μαΐου", "ΜΑΐ", "本語", "語本", "🎉", "a text that is longer than most of the messages",
];

for (text in texts.values()) {
  for (needle in needles.values()) {
    let lower = needle.toLower();
    let expected = text.toLower().contains(#text lower);
    assert thread(text).matchesSearch(lower) == expected;
  };
};

// Each public field is part of the search. Notes and metadata are not.
let f = FeedbackLib.new(
  7,
  "p",
  "agt_x",
  { kind = #bug; message = "in message"; title = ?"In Title"; name = ?"In Name"; email = ?"in@mail"; userId = ?"in-user"; metadata = [("k", "in metadata")] },
  0,
);
f.tags := ["in-tag"];
ignore f.addMessage(#admin, "In Reply", 0);
f.addNote("in note", 0);
for (needle in ["in message", "in title", "in name", "in@mail", "in-user", "in-tag", "in reply"].values()) {
  assert f.matchesSearch(needle);
};
for (needle in ["in metadata", "in note"].values()) { assert not f.matchesSearch(needle) };

// `updatedAt` moves only with a change that the submitter can see.
let t = thread("m");
t.addNote("private", 1);
t.setRead(true);
assert t.deleteNote(1);
t.setStatus(#new, 2); // the same status
assert t.updatedAt == 0;
t.setStatus(#planned, 3);
assert t.updatedAt == 3 and t.lastActivityAt == 0;
t.setKind(#feature, 4);
assert t.updatedAt == 4;
ignore t.addMessage(#admin, "public", 5);
assert t.updatedAt == 5 and t.lastActivityAt == 5;
