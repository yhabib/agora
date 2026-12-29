import Map "mo:core/Map";
import Nat "mo:core/Nat";
import Text "mo:core/Text";
import RateLimit "../src/backend/lib/RateLimit";

let t0 = RateLimit.dayNs * 20_000;
let limiter : RateLimit.Limiter = Map.empty();

/// How many of `times` user messages pass, spread over the threads from `first`.
func messages(projectId : Text, first : Nat, times : Nat, now : Int) : Nat {
  var passed = 0;
  for (i in Nat.range(0, times)) {
    if (limiter.allow(RateLimit.messageRules(projectId, first + i / 10), now)) { passed += 1 };
  };
  passed;
};

// One client with many threads: 60 messages each hour for its project.
assert messages("a", 1, 100, t0) == 60;
// It leaves room for the other projects in the limit of 300 each minute.
assert limiter.allow(RateLimit.submissionRules("b"), t0);
assert messages("b", 100, 100, t0) == 60;
// The next hour starts from 0.
assert messages("a", 1, 100, t0 + RateLimit.hourNs) == 60;

// One thread: 20 messages each hour.
var passed = 0;
for (_ in Nat.range(0, 30)) { if (limiter.allow(RateLimit.messageRules("c", 500), t0)) { passed += 1 } };
assert passed == 20;

// The use of a project: submissions and rejected requests of today.
let day = t0 + RateLimit.dayNs;
func submit(now : Int) : Bool { limiter.allowFor("d", RateLimit.submissionRules("d"), now) };
for (minute in Nat.range(0, 10)) {
  for (_ in Nat.range(0, 5)) { assert submit(day + minute * RateLimit.minuteNs) };
};
let later = day + RateLimit.hourNs;
assert limiter.usage("d", day + RateLimit.minuteNs).limitedUntil == ?(day + RateLimit.dayNs);
assert not submit(later) and not submit(later);
assert limiter.usage("d", later) == { submissionsToday = 50; rejectedToday = 2; limitedUntil = ?(day + RateLimit.dayNs) };
assert limiter.usage("d", day + RateLimit.dayNs) == { submissionsToday = 0; rejectedToday = 0; limitedUntil = null };

// A reset is only for one project, and it covers the threads. "d-2" starts with the same letter.
assert limiter.allow(RateLimit.submissionRules("d-2"), later);
for (_ in Nat.range(0, 20)) { assert limiter.allow(RateLimit.messageRules("d", 900), later) };
assert not limiter.allow(RateLimit.messageRules("d", 900), later);
limiter.reset("d");
assert limiter.usage("d", later) == { submissionsToday = 0; rejectedToday = 0; limitedUntil = null };
assert submit(later) and limiter.allow(RateLimit.messageRules("d", 900), later);
assert limiter.usage("d-2", later).submissionsToday == 1;
