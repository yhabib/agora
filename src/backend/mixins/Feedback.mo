import Array "mo:core/Array";
import Int "mo:core/Int";
import Iter "mo:core/Iter";
import Map "mo:core/Map";
import Nat "mo:core/Nat";
import Principal "mo:core/Principal";
import Set "mo:core/Set";
import Text "mo:core/Text";
import Time "mo:core/Time";
import VarArray "mo:core/VarArray";
import Types "../types";
import Auth "../lib/Auth";
import FeedbackLib "../lib/Feedback";
import RateLimit "../lib/RateLimit";
import TextUtil "../lib/TextUtil";
import Validation "../lib/Validation";

mixin (
  admins : Set.Set<Principal>,
  projects : Map.Map<Text, Types.ProjectInternal>,
  feedback : Map.Map<Nat, Types.FeedbackInternal>,
) {
  public query ({ caller }) func listFeedback(q : Types.ListQuery) : async Types.Result_List {
    if (not admins.isAdmin(caller)) { return #err(#notAuthorized) };
    let needle = switch (TextUtil.optional(q.search)) {
      case (?s) { ?s.toLower() };
      case null { null };
    };
    let tag = switch (TextUtil.optional(q.tag)) {
      case (?t) { ?t.toLower() };
      case null { null };
    };
    let matching = feedback.values().filter(func f = f.matches(q, needle, tag)).toArray();
    let sorted = matching.sort(FeedbackLib.comparator(q.sort));
    let limit = if (q.limit == 0) { 50 } else { Nat.min(q.limit, 100) };
    #ok({
      items = FeedbackLib.page(sorted, q.offset, limit).map(FeedbackLib.toSummary);
      total = matching.size();
    });
  };

  /// Does not mark the feedback as read.
  public query ({ caller }) func getFeedback(id : Nat) : async Types.Result_Feedback {
    if (not admins.isAdmin(caller)) { return #err(#notAuthorized) };
    let ?f = feedback.get(id) else return #err(#notFound);
    #ok(f.toView());
  };

  /// At most 20 ids. Does not mark the feedback as read.
  public query ({ caller }) func getFeedbackMany(ids : [Nat]) : async Types.Result_Many {
    if (not admins.isAdmin(caller)) { return #err(#notAuthorized) };
    if (ids.size() > FeedbackLib.maxMany) { return #err(#invalid("at most 20 ids per call")) };
    #ok(FeedbackLib.many(feedback, ids));
  };

  public shared ({ caller }) func markRead(id : Nat, read : Bool) : async Types.Result_ {
    if (not admins.isAdmin(caller)) { return #err(#notAuthorized) };
    let ?f = feedback.get(id) else return #err(#notFound);
    f.setRead(read);
    #ok;
  };

  public shared ({ caller }) func updateFeedback(id : Nat, patch : Types.FeedbackPatch) : async Types.Result_Feedback {
    if (not admins.isAdmin(caller)) { return #err(#notAuthorized) };
    let ?f = feedback.get(id) else return #err(#notFound);
    // Validate everything before mutating anything.
    let tags = switch (patch.tags) {
      case (?raw) {
        switch (Validation.tags(raw)) {
          case (#ok(t)) { ?t };
          case (#err(e)) { return #err(e) };
        };
      };
      case null { null };
    };
    let now = Time.now();
    switch (patch.status) { case (?s) { f.setStatus(s, now) }; case null {} };
    switch (patch.priority) { case (?p) { f.priority := p }; case null {} };
    switch (patch.kind) { case (?k) { f.setKind(k, now) }; case null {} };
    switch (tags) { case (?t) { f.tags := t }; case null {} };
    #ok(f.toView());
  };

  /// Applies the patch to every existing id; returns how many were updated.
  public shared ({ caller }) func bulkUpdate(ids : [Nat], patch : Types.BulkPatch) : async Types.Result_Nat {
    if (not admins.isAdmin(caller)) { return #err(#notAuthorized) };
    if (ids.size() > 1000) { return #err(#invalid("at most 1000 ids per call")) };
    let now = Time.now();
    var updated = 0;
    let seen = Set.empty<Nat>();
    for (id in ids.values()) {
      switch (feedback.get(id)) {
        case (?f) {
          if (not seen.contains(id)) {
            seen.add(id);
            switch (patch.status) { case (?s) { f.setStatus(s, now) }; case null {} };
            switch (patch.read) { case (?r) { f.setRead(r) }; case null {} };
            updated += 1;
          };
        };
        case null {};
      };
    };
    #ok(updated);
  };

  /// Public reply, visible to the submitter. Marks the thread read.
  public shared ({ caller }) func reply(id : Nat, body : Text) : async Types.Result_Feedback {
    if (not admins.isAdmin(caller)) { return #err(#notAuthorized) };
    let ?f = feedback.get(id) else return #err(#notFound);
    let text = switch (Validation.body(body, "reply")) {
      case (#ok(t)) { t };
      case (#err(e)) { return #err(e) };
    };
    switch (f.replyLimit(text)) {
      case (?msg) { return #err(#invalid(msg)) };
      case null {};
    };
    ignore f.addMessage(#admin, text, Time.now());
    #ok(f.toView());
  };

  /// Private admin note.
  public shared ({ caller }) func addNote(id : Nat, body : Text) : async Types.Result_Feedback {
    if (not admins.isAdmin(caller)) { return #err(#notAuthorized) };
    let ?f = feedback.get(id) else return #err(#notFound);
    let text = switch (Validation.body(body, "note")) {
      case (#ok(t)) { t };
      case (#err(e)) { return #err(e) };
    };
    switch (f.noteLimit(text)) {
      case (?msg) { return #err(#invalid(msg)) };
      case null {};
    };
    f.addNote(text, Time.now());
    #ok(f.toView());
  };

  public shared ({ caller }) func deleteNote(id : Nat, noteId : Nat) : async Types.Result_Feedback {
    if (not admins.isAdmin(caller)) { return #err(#notAuthorized) };
    let ?f = feedback.get(id) else return #err(#notFound);
    if (not f.deleteNote(noteId)) { return #err(#notFound) };
    #ok(f.toView());
  };

  public shared ({ caller }) func deleteFeedback(id : Nat) : async Types.Result_ {
    if (not admins.isAdmin(caller)) { return #err(#notAuthorized) };
    if (not feedback.containsKey(id)) { return #err(#notFound) };
    feedback.remove(id);
    #ok;
  };

  public query ({ caller }) func getStats() : async Types.Result_Stats {
    if (not admins.isAdmin(caller)) { return #err(#notAuthorized) };
    let today = Time.now() / RateLimit.dayNs;
    let firstDay = today - 13;
    let daily = VarArray.repeat<Nat>(0, 14);
    let byStatus = VarArray.repeat<Nat>(0, 5);
    let byKind = VarArray.repeat<Nat>(0, 4);
    let byProject = Map.empty<Text, Nat>();
    for (p in projects.keys()) { byProject.add(p, 0) };
    var total = 0;
    var unread = 0;
    var open = 0;
    for (f in feedback.values()) {
      total += 1;
      if (f.unread) { unread += 1 };
      if (FeedbackLib.isOpen(f.status)) { open += 1 };
      let si = switch (f.status) {
        case (#new) { 0 };
        case (#planned) { 1 };
        case (#inProgress) { 2 };
        case (#done) { 3 };
        case (#declined) { 4 };
      };
      byStatus[si] += 1;
      let ki = switch (f.kind) {
        case (#bug) { 0 };
        case (#feature) { 1 };
        case (#question) { 2 };
        case (#general) { 3 };
      };
      byKind[ki] += 1;
      byProject.add(f.projectId, (byProject.get(f.projectId) ?? 0) + 1);
      let day = f.createdAt / RateLimit.dayNs;
      if (day >= firstDay and day <= today) {
        let idx = Int.abs(day - firstDay);
        daily[idx] += 1;
      };
    };
    #ok({
      total;
      unread;
      open;
      byStatus = FeedbackLib.allStatuses.mapEntries(func(s, i) = (s, byStatus[i]));
      byKind = FeedbackLib.allKinds.mapEntries(func(k, i) = (k, byKind[i]));
      byProject = byProject.toArray();
      daily = daily.toArray();
    });
  };
};
