import Map "mo:core/Map";
import Principal "mo:core/Principal";
import Set "mo:core/Set";
import Text "mo:core/Text";
import Timer "mo:core/Timer";
import Types "types";
import RateLimit "lib/RateLimit";
import SetupCode "lib/SetupCode";
import AdminMixin "mixins/Admin";
import SetupMixin "mixins/Setup";
import ProjectsMixin "mixins/Projects";
import FeedbackMixin "mixins/Feedback";
import PublicMixin "mixins/Public";
import HttpMixin "mixins/Http";
import DocsMixin "mixins/Docs";

/// Agora backend — composition root. State lives here; the API is in mixins/.
actor {
  let admins : Set.Set<Principal>;
  let projects : Map.Map<Text, Types.ProjectInternal>;
  let apiKeys : Map.Map<Text, Text>; // apiKey → projectId
  let feedback : Map.Map<Nat, Types.FeedbackInternal>;
  let counters : Types.Counters;

  // Rate-limit windows are deliberately not persisted across upgrades.
  transient let limiter : RateLimit.Limiter = Map.empty();

  transient let setup = SetupCode.new();

  // `raw_rand` does not work during the install, so a timer makes the setup code after it.
  // An install that has an admin never starts this timer.
  if (admins.isEmpty()) {
    ignore Timer.setTimer<system>(#seconds 0, func() : async () { ignore await* SetupCode.ensure(setup, admins) });
  };

  include AdminMixin(admins, setup);
  include SetupMixin(admins, setup);
  include ProjectsMixin(admins, projects, apiKeys, feedback, limiter);
  include FeedbackMixin(admins, projects, feedback);
  include PublicMixin(projects, apiKeys, feedback, counters, limiter);
  include HttpMixin(projects, apiKeys, feedback, counters, limiter);
  include DocsMixin();
};
