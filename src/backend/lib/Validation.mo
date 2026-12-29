import Array "mo:core/Array";
import List "mo:core/List";
import Nat "mo:core/Nat";
import Result "mo:core/Result";
import Text "mo:core/Text";
import Types "../types";
import TextUtil "TextUtil";

/// Input validation shared by the Candid and HTTP paths. Error texts are
/// shown verbatim in the UI and in HTTP `bad_request` messages.
module {
  type Error = Types.Error;

  public let maxMessage = 5000;
  public let maxTitle = 200;
  public let maxName = 100;
  public let maxEmail = 254;
  public let maxUserId = 200;
  public let maxMetadataKeys = 20;
  public let maxMetadataKey = 50;
  public let maxMetadataValue = 500;
  public let maxTags = 10;
  public let maxTag = 30;
  public let maxOrigins = 10;
  public let maxOrigin = 200;
  public let maxProjectName = 60;
  public let maxProjectDescription = 280;

  public let colors : [Text] = [
    "slate",
    "red",
    "orange",
    "amber",
    "green",
    "teal",
    "sky",
    "blue",
    "indigo",
    "violet",
    "pink",
  ];

  /// Trimmed body, 1–5000 characters. `what` names the field in the error.
  public func body(raw : Text, what : Text) : Result.Result<Text, Error> {
    let t = raw.trimWs();
    if (t.isEmpty() or t.size() > maxMessage) {
      return #err(#invalid(what # " must be 1–5000 characters"));
    };
    #ok(t);
  };

  func optionalMax(value : ?Text, max : Nat, what : Text) : Result.Result<?Text, Error> {
    let v = TextUtil.optional(value);
    switch (v) {
      case (?t) {
        if (t.size() > max) {
          return #err(#invalid(what # " must be at most " # max.toText() # " characters"));
        };
      };
      case null {};
    };
    #ok(v);
  };

  public func submission(input : Types.SubmitInput) : Result.Result<Types.CleanSubmission, Error> {
    let message = switch (body(input.message, "message")) {
      case (#ok(m)) { m };
      case (#err(e)) { return #err(e) };
    };
    let title = switch (optionalMax(input.title, maxTitle, "title")) {
      case (#ok(v)) { v };
      case (#err(e)) { return #err(e) };
    };
    let name = switch (optionalMax(input.name, maxName, "name")) {
      case (#ok(v)) { v };
      case (#err(e)) { return #err(e) };
    };
    let email = switch (optionalMax(input.email, maxEmail, "email")) {
      case (#ok(v)) { v };
      case (#err(e)) { return #err(e) };
    };
    switch (email) {
      case (?e) {
        if (not e.contains(#char '@')) {
          return #err(#invalid("email must contain @"));
        };
      };
      case null {};
    };
    let userId = switch (optionalMax(input.userId, maxUserId, "userId")) {
      case (#ok(v)) { v };
      case (#err(e)) { return #err(e) };
    };
    if (input.metadata.size() > maxMetadataKeys) {
      return #err(#invalid("metadata must have at most 20 keys"));
    };
    let metadata = List.empty<(Text, Text)>();
    for ((rawKey, value) in input.metadata.values()) {
      let key = rawKey.trimWs();
      if (key.isEmpty() or key.size() > maxMetadataKey) {
        return #err(#invalid("metadata keys must be 1–50 characters"));
      };
      if (value.size() > maxMetadataValue) {
        return #err(#invalid("metadata values must be at most 500 characters"));
      };
      // Later duplicates win.
      switch (metadata.findIndex(func((k, _)) = k == key)) {
        case (?i) { metadata.put(i, (key, value)) };
        case null { metadata.add((key, value)) };
      };
    };
    #ok({
      kind = input.kind;
      message;
      title;
      name;
      email;
      userId;
      metadata = metadata.toArray();
    });
  };

  /// Lowercase, trim, drop empties, dedupe; each 1–30 chars, at most 10.
  public func tags(raw : [Text]) : Result.Result<[Text], Error> {
    let out = List.empty<Text>();
    for (t in raw.values()) {
      let tag = t.trimWs().toLower();
      if (not tag.isEmpty()) {
        if (tag.size() > maxTag) {
          return #err(#invalid("tags must be 1–30 characters"));
        };
        if (not out.contains(tag)) { out.add(tag) };
      };
    };
    if (out.size() > maxTags) {
      return #err(#invalid("at most 10 tags"));
    };
    #ok(out.toArray());
  };

  public type ProjectFields = {
    name : Text;
    description : Text;
    color : Text;
    allowedOrigins : [Text];
  };

  public func projectFields(input : ProjectFields) : Result.Result<ProjectFields, Error> {
    let name = input.name.trimWs();
    if (name.isEmpty() or name.size() > maxProjectName) {
      return #err(#invalid("name must be 1–60 characters"));
    };
    let description = input.description.trimWs();
    if (description.size() > maxProjectDescription) {
      return #err(#invalid("description must be at most 280 characters"));
    };
    let color = input.color.trimWs().toLower();
    if (not colors.contains(color)) {
      return #err(#invalid("color must be one of: " # colors.values().join(", ")));
    };
    let origins = List.empty<Text>();
    for (o in input.allowedOrigins.values()) {
      let origin = normalizeOrigin(o);
      if (not origin.isEmpty()) {
        if (
          not (origin.startsWith(#text "http://") or origin.startsWith(#text "https://")) or origin.size() > maxOrigin
        ) {
          return #err(#invalid("allowed origins must start with http:// or https://"));
        };
        if (not origins.contains(origin)) { origins.add(origin) };
      };
    };
    if (origins.size() > maxOrigins) {
      return #err(#invalid("at most 10 allowed origins"));
    };
    #ok({ name; description; color; allowedOrigins = origins.toArray() });
  };

  /// Trimmed, lowercased, without trailing "/".
  public func normalizeOrigin(raw : Text) : Text {
    let t = raw.trimWs().toLower();
    t.stripEnd(#char '/') ?? t;
  };

  public func projectId(raw : Text) : Result.Result<Text, Error> {
    let id = raw.trimWs();
    if (not id.isSlug()) {
      return #err(#invalid("id must be 2–40 characters: lowercase letters, digits and dashes, starting with a letter or digit"));
    };
    #ok(id);
  };
};
