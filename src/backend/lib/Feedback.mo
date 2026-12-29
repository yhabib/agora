import Array "mo:core/Array";
import Char "mo:core/Char";
import Int "mo:core/Int";
import List "mo:core/List";
import Map "mo:core/Map";
import Nat "mo:core/Nat";
import Nat32 "mo:core/Nat32";
import Nat8 "mo:core/Nat8";
import Order "mo:core/Order";
import Set "mo:core/Set";
import Text "mo:core/Text";
import VarArray "mo:core/VarArray";
import Types "../types";
import TextUtil "TextUtil";

/// Domain logic for feedback threads.
module {
  type FeedbackInternal = Types.FeedbackInternal;

  public let maxTitleDerived = 120;
  public let maxPreview = 200;

  // The size of a thread (docs/API.md). A Candid or HTTP answer holds 2 MB at
  // most, so a limit on the count alone is not sufficient.
  public let maxUserMessagesInARow = 10;
  public let maxMessagesForUser = 200;
  public let maxBytesForUser = 1_000_000;
  public let maxMessages = 300;
  public let maxNotes = 100;
  public let maxBytes = 1_500_000;

  public let maxMany = 20;
  let maxManyBytes = 1_900_000;

  public func isOpen(status : Types.Status) : Bool {
    switch (status) {
      case (#new or #planned or #inProgress) { true };
      case (#done or #declined) { false };
    };
  };

  public let allStatuses : [Types.Status] = [#new, #planned, #inProgress, #done, #declined];
  public let allKinds : [Types.Kind] = [#bug, #feature, #question, #general];

  public func statusText(s : Types.Status) : Text {
    switch (s) {
      case (#new) { "new" };
      case (#planned) { "planned" };
      case (#inProgress) { "inProgress" };
      case (#done) { "done" };
      case (#declined) { "declined" };
    };
  };

  public func kindText(k : Types.Kind) : Text {
    switch (k) {
      case (#bug) { "bug" };
      case (#feature) { "feature" };
      case (#question) { "question" };
      case (#general) { "general" };
    };
  };

  public func kindFromText(t : Text) : ?Types.Kind {
    switch (t) {
      case "bug" { ?#bug };
      case "feature" { ?#feature };
      case "question" { ?#question };
      case "general" { ?#general };
      case _ { null };
    };
  };

  /// Public-facing author label: admin replies are shown as "team".
  public func authorText(a : Types.Author) : Text {
    switch (a) {
      case (#user) { "user" };
      case (#admin) { "team" };
    };
  };

  /// Title: explicit title, else the first line of the message (≤ 120 chars).
  public func deriveTitle(title : ?Text, message : Text) : Text {
    switch (title) {
      case (?t) { t };
      case null { message.firstLine().truncate(maxTitleDerived) };
    };
  };

  public func preview(message : Text) : Text {
    message.flatten().truncate(maxPreview);
  };

  public func new(id : Nat, projectId : Text, token : Text, input : Types.CleanSubmission, now : Int) : FeedbackInternal {
    {
      id;
      projectId;
      token;
      var kind = input.kind;
      var status = #new;
      var priority = null;
      title = deriveTitle(input.title, input.message);
      message = input.message;
      name = input.name;
      email = input.email;
      userId = input.userId;
      metadata = input.metadata;
      var tags = [];
      var unread = true;
      messages = List.empty();
      notes = List.empty();
      var nextMessageId = 1;
      var nextNoteId = 1;
      createdAt = now;
      var updatedAt = now;
      var lastActivityAt = now;
    };
  };

  public func toSummary(self : FeedbackInternal) : Types.FeedbackSummary {
    {
      id = self.id;
      projectId = self.projectId;
      kind = self.kind;
      status = self.status;
      priority = self.priority;
      title = self.title;
      preview = preview(self.message);
      name = self.name;
      email = self.email;
      tags = self.tags;
      unread = self.unread;
      messageCount = self.messages.size();
      createdAt = self.createdAt;
      updatedAt = self.updatedAt;
      lastActivityAt = self.lastActivityAt;
    };
  };

  public func toView(self : FeedbackInternal) : Types.Feedback {
    {
      id = self.id;
      projectId = self.projectId;
      kind = self.kind;
      status = self.status;
      priority = self.priority;
      title = self.title;
      message = self.message;
      name = self.name;
      email = self.email;
      userId = self.userId;
      metadata = self.metadata;
      tags = self.tags;
      unread = self.unread;
      messages = self.messages.toArray();
      notes = self.notes.toArray();
      createdAt = self.createdAt;
      updatedAt = self.updatedAt;
      lastActivityAt = self.lastActivityAt;
    };
  };

  public func toThread(self : FeedbackInternal) : Types.PublicThread {
    {
      id = self.id;
      projectId = self.projectId;
      kind = self.kind;
      status = self.status;
      title = self.title;
      message = self.message;
      messages = self.messages.toArray();
      createdAt = self.createdAt;
      updatedAt = self.updatedAt;
    };
  };

  /// Append a thread message. User messages mark the thread unread; admin
  /// replies mark it read.
  public func addMessage(self : FeedbackInternal, author : Types.Author, body : Text, now : Int) : Types.Message {
    let msg : Types.Message = { id = self.nextMessageId; author; body; createdAt = now };
    self.messages.add(msg);
    self.nextMessageId += 1;
    self.unread := switch (author) { case (#user) { true }; case (#admin) { false } };
    self.lastActivityAt := now;
    self.updatedAt := now;
    msg;
  };

  public func addNote(self : FeedbackInternal, body : Text, now : Int) {
    self.notes.add({ id = self.nextNoteId; body; createdAt = now });
    self.nextNoteId += 1;
  };

  /// Remove a note; false when it does not exist.
  public func deleteNote(self : FeedbackInternal, noteId : Nat) : Bool {
    if (not self.notes.any(func n = n.id == noteId)) { return false };
    self.notes.retain(func n = n.id != noteId);
    true;
  };

  public func setRead(self : FeedbackInternal, read : Bool) {
    self.unread := not read;
  };

  /// The submitter sees the status and the kind, so a change moves `updatedAt`.
  /// It does not move `lastActivityAt`, which sorts the inbox by messages.
  public func setStatus(self : FeedbackInternal, status : Types.Status, now : Int) {
    if (self.status == status) { return };
    self.status := status;
    self.updatedAt := now;
  };

  public func setKind(self : FeedbackInternal, kind : Types.Kind, now : Int) {
    if (self.kind == kind) { return };
    self.kind := kind;
    self.updatedAt := now;
  };

  // ── Size limits ──────────────────────────────────────────────────────

  func bytes(text : Text) : Nat { text.encodeUtf8().size() };
  func optBytes(text : ?Text) : Nat { bytes(text ?? "") };

  /// The size of the thread in an answer, in bytes. Each record has 100 bytes
  /// for its other fields, which is more than they need.
  public func size(self : FeedbackInternal) : Nat {
    var total = 1_000 + bytes(self.title) + bytes(self.message) + optBytes(self.name) + optBytes(self.email) + optBytes(self.userId);
    for ((key, value) in self.metadata.values()) { total += 100 + bytes(key) + bytes(value) };
    for (m in self.messages.values()) { total += 100 + bytes(m.body) };
    for (n in self.notes.values()) { total += 100 + bytes(n.body) };
    total;
  };

  /// Why the submitter cannot add `body`, or `null` if there is room.
  public func userLimit(self : FeedbackInternal, body : Text) : ?Text {
    if (self.messages.size() >= maxMessagesForUser or size(self) + bytes(body) > maxBytesForUser) {
      return ?"This thread is full. Send new feedback instead.";
    };
    var inARow = 0;
    for (m in self.messages.reverseValues()) {
      if (m.author == #admin) { return null };
      inARow += 1;
      if (inARow >= maxUserMessagesInARow) {
        return ?"At most 10 messages in a row. Wait for a reply from the team.";
      };
    };
    null;
  };

  func sizeLimit(self : FeedbackInternal, body : Text) : ?Text {
    if (size(self) + bytes(body) <= maxBytes) { return null };
    ?"this thread is full: it can have 1.5 MB of text. Continue in another channel";
  };

  /// Why the team cannot add the reply `body`, or `null` if there is room.
  public func replyLimit(self : FeedbackInternal, body : Text) : ?Text {
    if (self.messages.size() < maxMessages) { return sizeLimit(self, body) };
    ?"this thread is full: it can have 300 messages. Continue in another channel";
  };

  /// Why the team cannot add the note `body`, or `null` if there is room.
  public func noteLimit(self : FeedbackInternal, body : Text) : ?Text {
    if (self.notes.size() < maxNotes) { return sizeLimit(self, body) };
    ?"this thread can have 100 notes. Delete a note first";
  };

  /// The threads of `ids`, as many as fit in one answer. The first one always
  /// fits, so a caller that asks again for `rest` comes to an end.
  public func many(store : Map.Map<Nat, FeedbackInternal>, ids : [Nat]) : Types.ManyResult {
    let items = List.empty<Types.Feedback>();
    let missing = List.empty<Nat>();
    let rest = List.empty<Nat>();
    let seen = Set.empty<Nat>();
    var total = 0;
    for (id in ids.values()) {
      if (not seen.contains(id)) {
        seen.add(id);
        switch (store.get(id)) {
          case null { missing.add(id) };
          case (?f) {
            // After the first thread that does not fit, the others wait too, so the order stays.
            if (rest.isEmpty()) { total += size(f) };
            if (rest.isEmpty() and (total <= maxManyBytes or items.isEmpty())) { items.add(toView(f)) } else { rest.add(id) };
          };
        };
      };
    };
    { items = items.toArray(); missing = missing.toArray(); rest = rest.toArray() };
  };

  // ── Listing ──────────────────────────────────────────────────────────

  /// A search text, ready for a fast byte search in UTF-8.
  type Finder = {
    lower : Blob;
    upper : Blob; // same size as `lower`: at each position, either byte matches
    skip : [var Nat32]; // for each byte, its distance to the end of the search text
    skipLast : Nat32; // the same for the last byte, without its last position
  };

  /// Capitals, but a letter whose capital has another UTF-8 size stays as it is.
  func sameSizeCapitals(text : Text) : Text {
    text.flatMap(
      func c {
        let letter = c.toText();
        let capital = letter.toUpper();
        if (capital.encodeUtf8().size() == letter.encodeUtf8().size()) { capital } else { letter };
      }
    );
  };

  /// `needle` must already be lowercased. One known limit: a capital in the
  /// thread that has another UTF-8 size than its lower case (`İ`) does not match.
  func finder(needle : Text) : Finder {
    let lower = needle.encodeUtf8();
    let capitals = needle.toUpper().encodeUtf8();
    let size = lower.size();
    let upper = if (capitals.size() == size) { capitals } else { sameSizeCapitals(needle).encodeUtf8() };
    var distance = size.toNat32();
    let skip = VarArray.repeat(distance, 256);
    var skipLast = distance;
    var i = 0;
    while (i < size) {
      distance -= 1;
      let low = lower[i].toNat();
      let up = upper[i].toNat();
      if (distance == 0) { skipLast := Nat32.min(skip[low], skip[up]) };
      skip[low] := distance;
      skip[up] := distance;
      i += 1;
    };
    { lower; upper; skip; skipLast };
  };

  /// Boyer-Moore-Horspool: look only at the byte where the last byte of the
  /// search text must be, and jump as far as that byte permits.
  func isIn(self : Finder, text : Text) : Bool {
    let bytes = text.encodeUtf8();
    let { lower; upper; skip; skipLast } = self;
    let size = lower.size();
    if (bytes.size() < size) { return false };
    // `Nat32` is 30% faster than `Nat` here, and this loop is the cost of a search.
    let end = bytes.size().toNat32();
    var last = (size - 1 : Nat).toNat32();
    while (last < end) {
      let distance = skip[bytes[last.toNat()].toNat()];
      if (distance > 0) { last +%= distance } else {
        let start = last.toNat() + 1 - size : Nat;
        var i = 0;
        while (i < size and (bytes[start + i] == lower[i] or bytes[start + i] == upper[i])) { i += 1 };
        if (i == size) { return true };
        last +%= skipLast;
      };
    };
    false;
  };

  func isInOpt(self : Finder, value : ?Text) : Bool {
    switch (value) {
      case (?v) { self.isIn(v) };
      case null { false };
    };
  };

  /// `needle` must already be lowercased. The short fields come first.
  public func matchesSearch(self : FeedbackInternal, needle : Text) : Bool {
    let f = finder(needle);
    f.isIn(self.title) or f.isInOpt(self.name) or f.isInOpt(self.email) or f.isInOpt(self.userId)
    or self.tags.any(func t = f.isIn(t))
    or f.isIn(self.message)
    or self.messages.any(func m = f.isIn(m.body));
  };

  public func matches(self : FeedbackInternal, q : Types.ListQuery, needle : ?Text, tag : ?Text) : Bool {
    switch (q.projectId) {
      case (?p) { if (self.projectId != p) { return false } };
      case null {};
    };
    switch (q.status) {
      case (?s) { if (self.status != s) { return false } };
      case null {};
    };
    switch (q.kind) {
      case (?k) { if (self.kind != k) { return false } };
      case null {};
    };
    switch (q.priority) {
      case (?p) { if (self.priority != ?p) { return false } };
      case null {};
    };
    switch (tag) {
      case (?t) { if (not self.tags.contains(t)) { return false } };
      case null {};
    };
    if (q.unreadOnly and not self.unread) { return false };
    if (q.openOnly and not isOpen(self.status)) { return false };
    if (q.closedOnly == ?true and isOpen(self.status)) { return false };
    switch (needle) {
      case (?n) { matchesSearch(self, n) };
      case null { true };
    };
  };

  public func comparator(sort : Types.SortOrder) : (FeedbackInternal, FeedbackInternal) -> Order.Order {
    switch (sort) {
      case (#newest) {
        func(a, b) = switch (Int.compare(b.createdAt, a.createdAt)) {
          case (#equal) { Nat.compare(b.id, a.id) };
          case (o) { o };
        };
      };
      case (#oldest) {
        func(a, b) = switch (Int.compare(a.createdAt, b.createdAt)) {
          case (#equal) { Nat.compare(a.id, b.id) };
          case (o) { o };
        };
      };
      case (#activity) {
        func(a, b) = switch (Int.compare(b.lastActivityAt, a.lastActivityAt)) {
          case (#equal) { Nat.compare(b.id, a.id) };
          case (o) { o };
        };
      };
    };
  };

  /// Stable slice [offset, offset + limit) clamped to the array.
  public func page<T>(items : [T], offset : Nat, limit : Nat) : [T] {
    let n = items.size();
    if (offset >= n) { return [] };
    let end = Nat.min(n, offset + limit);
    items.sliceToArray(offset, end);
  };
};
