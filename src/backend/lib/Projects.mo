import Array "mo:core/Array";
import Map "mo:core/Map";
import Text "mo:core/Text";
import Types "../types";
import FeedbackLib "Feedback";
import RateLimit "RateLimit";

module {
  public type Counts = {
    var feedbackCount : Nat;
    var unreadCount : Nat;
    var openCount : Nat;
    var waitingCount : Nat;
    var lastFeedbackAt : ?Int;
  };

  public func noCounts() : Counts {
    {
      var feedbackCount = 0;
      var unreadCount = 0;
      var openCount = 0;
      var waitingCount = 0;
      var lastFeedbackAt = null;
    };
  };

  public func new(
    id : Text,
    fields : { name : Text; description : Text; color : Text; allowedOrigins : [Text] },
    apiKey : Text,
    now : Int,
  ) : Types.ProjectInternal {
    {
      id;
      var name = fields.name;
      var description = fields.description;
      var color = fields.color;
      var apiKey = apiKey;
      var allowedOrigins = fields.allowedOrigins;
      var archived = false;
      createdAt = now;
    };
  };

  public func toView(self : Types.ProjectInternal, counts : Counts, usage : RateLimit.Usage) : Types.Project {
    {
      id = self.id;
      name = self.name;
      description = self.description;
      color = self.color;
      apiKey = self.apiKey;
      allowedOrigins = self.allowedOrigins;
      archived = self.archived;
      createdAt = self.createdAt;
      feedbackCount = counts.feedbackCount;
      unreadCount = counts.unreadCount;
      openCount = counts.openCount;
      waitingCount = counts.waitingCount;
      lastFeedbackAt = counts.lastFeedbackAt;
      submissionsToday = usage.submissionsToday;
      rejectedToday = usage.rejectedToday;
      limitedUntil = usage.limitedUntil;
    };
  };

  func count(self : Counts, f : Types.FeedbackInternal) {
    self.feedbackCount += 1;
    if (f.unread) { self.unreadCount += 1 };
    if (FeedbackLib.isOpen(f.status)) {
      self.openCount += 1;
      if (not f.unread) { self.waitingCount += 1 };
    };
    switch (self.lastFeedbackAt) {
      case (?at) { if (f.createdAt > at) { self.lastFeedbackAt := ?f.createdAt } };
      case null { self.lastFeedbackAt := ?f.createdAt };
    };
  };

  /// Per-project counters in one pass over all feedback.
  public func countAll(feedback : Map.Map<Nat, Types.FeedbackInternal>) : Map.Map<Text, Counts> {
    let out = Map.empty<Text, Counts>();
    for (f in feedback.values()) {
      let counts = out.get(f.projectId) ?? do {
        let first = noCounts();
        out.add(f.projectId, first);
        first;
      };
      counts.count(f);
    };
    out;
  };

  public func countFor(feedback : Map.Map<Nat, Types.FeedbackInternal>, projectId : Text) : Counts {
    let counts = noCounts();
    for (f in feedback.values()) {
      if (f.projectId == projectId) { counts.count(f) };
    };
    counts;
  };

  /// Is `origin` allowed for this project? Absent Origin is always allowed.
  public func originAllowed(self : Types.ProjectInternal, origin : ?Text) : Bool {
    if (self.allowedOrigins.size() == 0) { return true };
    switch (origin) {
      case null { true };
      case (?o) {
        let n = o.toLower().stripEnd(#char '/') ?? o.toLower();
        self.allowedOrigins.any(func a = a == n);
      };
    };
  };
};
