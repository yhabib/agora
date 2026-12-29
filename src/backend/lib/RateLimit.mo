import Iter "mo:core/Iter";
import Map "mo:core/Map";
import Nat "mo:core/Nat";
import Text "mo:core/Text";
import Types "../types";

/// Fixed-window rate limiting over transient counters.
module {
  public type Limiter = Map.Map<Text, Types.Window>;

  /// One limit: `max` events per `windowNs` under `key`. The key of a project
  /// starts with its id and "/", which is not a character of an id.
  public type Rule = { key : Text; max : Nat; windowNs : Int };

  public let minuteNs : Int = 60_000_000_000;
  public let hourNs : Int = 3_600_000_000_000;
  public let dayNs : Int = 86_400_000_000_000;

  // Documented limits (docs/API.md).
  public let submissionsPerMinute = 5;
  public let submissionsPerDay = 50;
  public let messagesPerHour = 20; // for one thread
  public let projectMessagesPerHour = 60;
  public let globalWritesPerMinute = 300;

  let pruneThreshold = 10_000;

  let globalRule : Rule = { key = "global"; max = globalWritesPerMinute; windowNs = minuteNs };

  public func submissionRules(projectId : Text) : [Rule] {
    [
      globalRule,
      { key = projectId # "/sub-m"; max = submissionsPerMinute; windowNs = minuteNs },
      dayRule(projectId),
    ];
  };

  public func messageRules(projectId : Text, feedbackId : Nat) : [Rule] {
    [
      globalRule,
      { key = projectId # "/msg-h"; max = projectMessagesPerHour; windowNs = hourNs },
      { key = projectId # "/msg-h/" # feedbackId.toText(); max = messagesPerHour; windowNs = hourNs },
    ];
  };

  func dayRule(projectId : Text) : Rule {
    { key = projectId # "/sub-d"; max = submissionsPerDay; windowNs = dayNs };
  };

  /// Counts what the limits reject. It limits nothing.
  func rejectedRule(projectId : Text) : Rule {
    { key = projectId # "/rejected"; max = 0; windowNs = dayNs };
  };

  func windowStart(now : Int, windowNs : Int) : Int { now - now % windowNs };

  func current(self : Limiter, rule : Rule, now : Int) : Nat {
    switch (self.get(rule.key)) {
      case (?w) {
        if (w.windowStart == windowStart(now, rule.windowNs)) { w.count } else { 0 };
      };
      case null { 0 };
    };
  };

  /// All-or-nothing: if every rule has room, count one event against each
  /// and return true; otherwise count nothing and return false.
  public func allow(self : Limiter, rules : [Rule], now : Int) : Bool {
    for (rule in rules.values()) {
      if (current(self, rule, now) >= rule.max) { return false };
    };
    for (rule in rules.values()) { count(self, rule, now) };
    if (self.size() > pruneThreshold) { prune(self, now) };
    true;
  };

  func count(self : Limiter, rule : Rule, now : Int) {
    let start = windowStart(now, rule.windowNs);
    switch (self.get(rule.key)) {
      case (?w) {
        if (w.windowStart == start) { w.count += 1 } else {
          w.windowStart := start;
          w.count := 1;
        };
      };
      case null { self.add(rule.key, { var windowStart = start; var count = 1 }) };
    };
  };

  /// The same as `allow`, for a request of a project: it also counts a rejection.
  public func allowFor(self : Limiter, projectId : Text, rules : [Rule], now : Int) : Bool {
    if (allow(self, rules, now)) { return true };
    count(self, rejectedRule(projectId), now);
    false;
  };

  public type Usage = { submissionsToday : Nat; rejectedToday : Nat; limitedUntil : ?Int };

  public func usage(self : Limiter, projectId : Text, now : Int) : Usage {
    let day = dayRule(projectId);
    let submissionsToday = current(self, day, now);
    {
      submissionsToday;
      rejectedToday = current(self, rejectedRule(projectId), now);
      limitedUntil = if (submissionsToday >= day.max) { ?(windowStart(now, dayNs) + dayNs) } else { null };
    };
  };

  /// Forget all windows of a project, also those of its threads.
  public func reset(self : Limiter, projectId : Text) {
    let own = self.keys().filter(func k = k.startsWith(#text(projectId # "/"))).toArray();
    for (k in own.values()) { self.remove(k) };
  };

  /// Drop windows older than a day (the longest window).
  func prune(self : Limiter, now : Int) {
    let stale = self.entries().filter(func((_, w)) = w.windowStart + dayNs <= now).map(func((k, _)) = k).toArray();
    for (k in stale.values()) { self.remove(k) };
  };
};
