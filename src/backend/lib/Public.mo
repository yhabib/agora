import Map "mo:core/Map";
import Nat "mo:core/Nat";
import Result "mo:core/Result";
import Text "mo:core/Text";
import Types "../types";
import FeedbackLib "Feedback";
import ProjectsLib "Projects";
import RateLimit "RateLimit";
import Validation "Validation";

/// The public (unauthenticated) submission and thread logic shared by the
/// Candid methods and the HTTP API. Awaiting randomness happens in the
/// callers, between `prepareSubmission` and `storeSubmission`.
module {
  type Projects = Map.Map<Text, Types.ProjectInternal>;
  type ApiKeys = Map.Map<Text, Text>;
  type FeedbackStore = Map.Map<Nat, Types.FeedbackInternal>;
  type PublicError = Types.PublicError;

  public func toError(e : PublicError) : Types.Error {
    switch (e) {
      case (#invalidKey or #invalidToken or #originNotAllowed) { #notAuthorized };
      case (#notFound) { #notFound };
      case (#archived) { #invalid("project is archived") };
      case (#invalid(msg)) { #invalid(msg) };
      case (#rateLimited) { #rateLimited };
    };
  };

  /// Look up the project for an API key and check origin + archived.
  public func resolveKey(projects : Projects, apiKeys : ApiKeys, apiKey : Text, origin : ?Text) : Result.Result<Types.ProjectInternal, PublicError> {
    let ?projectId = apiKeys.get(apiKey) else return #err(#invalidKey);
    let ?project = projects.get(projectId) else return #err(#invalidKey);
    if (project.apiKey != apiKey) { return #err(#invalidKey) };
    if (not project.originAllowed(origin)) { return #err(#originNotAllowed) };
    if (project.archived) { return #err(#archived) };
    #ok(project);
  };

  /// Everything before the random token: key, origin, validation, limits.
  /// Counts the submission against the rate limits when it succeeds.
  public func prepareSubmission(
    projects : Projects,
    apiKeys : ApiKeys,
    limiter : RateLimit.Limiter,
    apiKey : Text,
    input : Types.SubmitInput,
    origin : ?Text,
    now : Int,
  ) : Result.Result<(Text, Types.CleanSubmission), PublicError> {
    let project = switch (resolveKey(projects, apiKeys, apiKey, origin)) {
      case (#ok(p)) { p };
      case (#err(e)) { return #err(e) };
    };
    let clean = switch (Validation.submission(input)) {
      case (#ok(c)) { c };
      case (#err(#invalid(msg))) { return #err(#invalid(msg)) };
      case (#err(_)) { return #err(#invalid("invalid submission")) };
    };
    if (not limiter.allowFor(project.id, RateLimit.submissionRules(project.id), now)) { return #err(#rateLimited) };
    #ok((project.id, clean));
  };

  /// Store a prepared submission (after the token was generated). Re-checks
  /// the project, since other messages may have run during the await.
  public func storeSubmission(
    projects : Projects,
    feedback : FeedbackStore,
    counters : Types.Counters,
    projectId : Text,
    clean : Types.CleanSubmission,
    token : Text,
    now : Int,
  ) : Result.Result<Types.FeedbackInternal, PublicError> {
    let ?project = projects.get(projectId) else return #err(#invalidKey);
    if (project.archived) { return #err(#archived) };
    let id = counters.nextFeedbackId;
    counters.nextFeedbackId += 1;
    let f = FeedbackLib.new(id, projectId, token, clean, now);
    feedback.add(id, f);
    #ok(f);
  };

  /// Find a thread by id and check its token (and the project's origins).
  public func authThread(
    projects : Projects,
    feedback : FeedbackStore,
    id : Nat,
    token : Text,
    origin : ?Text,
  ) : Result.Result<Types.FeedbackInternal, PublicError> {
    let ?f = feedback.get(id) else return #err(#notFound);
    if (token.size() == 0 or f.token != token) { return #err(#invalidToken) };
    switch (projects.get(f.projectId)) {
      case (?p) {
        if (not p.originAllowed(origin)) { return #err(#originNotAllowed) };
      };
      case null { return #err(#notFound) };
    };
    #ok(f);
  };

  /// A follow-up from the submitter.
  public func postUserMessage(
    projects : Projects,
    feedback : FeedbackStore,
    limiter : RateLimit.Limiter,
    id : Nat,
    token : Text,
    rawBody : Text,
    origin : ?Text,
    now : Int,
  ) : Result.Result<(Types.FeedbackInternal, Types.Message), PublicError> {
    let f = switch (authThread(projects, feedback, id, token, origin)) {
      case (#ok(f)) { f };
      case (#err(e)) { return #err(e) };
    };
    let body = switch (Validation.body(rawBody, "body")) {
      case (#ok(b)) { b };
      case (#err(#invalid(msg))) { return #err(#invalid(msg)) };
      case (#err(_)) { return #err(#invalid("invalid body")) };
    };
    // Not `#rateLimited`: it has no text, and the SDKs then tell the user to try again.
    switch (f.userLimit(body)) {
      case (?msg) { return #err(#invalid(msg)) };
      case null {};
    };
    if (not limiter.allowFor(f.projectId, RateLimit.messageRules(f.projectId, id), now)) { return #err(#rateLimited) };
    let msg = f.addMessage(#user, body, now);
    #ok((f, msg));
  };
};
