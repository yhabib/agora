import Map "mo:core/Map";
import Nat "mo:core/Nat";
import Text "mo:core/Text";
import Time "mo:core/Time";
import Types "../types";
import Entropy "../lib/Entropy";
import FeedbackLib "../lib/Feedback";
import PublicLib "../lib/Public";
import RateLimit "../lib/RateLimit";

/// Public Candid API for IC apps (no authentication; API key / thread token).
mixin (
  projects : Map.Map<Text, Types.ProjectInternal>,
  apiKeys : Map.Map<Text, Text>,
  feedback : Map.Map<Nat, Types.FeedbackInternal>,
  counters : Types.Counters,
  limiter : RateLimit.Limiter,
) {
  public shared func submitFeedback(apiKey : Text, input : Types.SubmitInput) : async Types.Result_Receipt {
    let (projectId, clean) = switch (PublicLib.prepareSubmission(projects, apiKeys, limiter, apiKey, input, null, Time.now())) {
      case (#ok(v)) { v };
      case (#err(e)) { return #err(PublicLib.toError(e)) };
    };
    let token = await* Entropy.newThreadToken();
    switch (PublicLib.storeSubmission(projects, feedback, counters, projectId, clean, token, Time.now())) {
      case (#ok(f)) { #ok({ id = f.id; token }) };
      case (#err(e)) { #err(PublicLib.toError(e)) };
    };
  };

  public query func getThread(id : Nat, token : Text) : async Types.Result_Thread {
    switch (PublicLib.authThread(projects, feedback, id, token, null)) {
      case (#ok(f)) { #ok(f.toThread()) };
      case (#err(e)) { #err(PublicLib.toError(e)) };
    };
  };

  public shared func postUserMessage(id : Nat, token : Text, body : Text) : async Types.Result_Thread {
    switch (PublicLib.postUserMessage(projects, feedback, limiter, id, token, body, null, Time.now())) {
      case (#ok((f, _))) { #ok(f.toThread()) };
      case (#err(e)) { #err(PublicLib.toError(e)) };
    };
  };
};
