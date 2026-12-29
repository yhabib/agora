import Iter "mo:core/Iter";
import Map "mo:core/Map";
import Nat "mo:core/Nat";
import Principal "mo:core/Principal";
import Set "mo:core/Set";
import Text "mo:core/Text";
import Time "mo:core/Time";
import Types "../types";
import Auth "../lib/Auth";
import Entropy "../lib/Entropy";
import ProjectsLib "../lib/Projects";
import RateLimit "../lib/RateLimit";
import Validation "../lib/Validation";

mixin (
  admins : Set.Set<Principal>,
  projects : Map.Map<Text, Types.ProjectInternal>,
  apiKeys : Map.Map<Text, Text>,
  feedback : Map.Map<Nat, Types.FeedbackInternal>,
  limiter : RateLimit.Limiter,
) {
  func projectView(p : Types.ProjectInternal) : Types.Project {
    p.toView(ProjectsLib.countFor(feedback, p.id), limiter.usage(p.id, Time.now()));
  };

  public query ({ caller }) func listProjects() : async Types.Result_Projects {
    if (not admins.isAdmin(caller)) { return #err(#notAuthorized) };
    let counts = ProjectsLib.countAll(feedback);
    let now = Time.now();
    #ok(
      projects.values().map(
        func p = p.toView(counts.get(p.id) ?? ProjectsLib.noCounts(), limiter.usage(p.id, now))
      ).toArray()
    );
  };

  public shared ({ caller }) func createProject(input : Types.CreateProjectInput) : async Types.Result_Project {
    if (not admins.isAdmin(caller)) { return #err(#notAuthorized) };
    let id = switch (Validation.projectId(input.id)) {
      case (#ok(id)) { id };
      case (#err(e)) { return #err(e) };
    };
    let fields = switch (Validation.projectFields(input)) {
      case (#ok(f)) { f };
      case (#err(e)) { return #err(e) };
    };
    if (projects.containsKey(id)) {
      return #err(#conflict("a project with id \"" # id # "\" already exists"));
    };
    let apiKey = await* Entropy.newApiKey();
    // Re-check after the await: another call may have taken the id.
    if (projects.containsKey(id)) {
      return #err(#conflict("a project with id \"" # id # "\" already exists"));
    };
    let project = ProjectsLib.new(id, fields, apiKey, Time.now());
    projects.add(id, project);
    apiKeys.add(apiKey, id);
    #ok(projectView(project));
  };

  public shared ({ caller }) func updateProject(id : Text, input : Types.UpdateProjectInput) : async Types.Result_Project {
    if (not admins.isAdmin(caller)) { return #err(#notAuthorized) };
    let ?project = projects.get(id) else return #err(#notFound);
    let fields = switch (Validation.projectFields(input)) {
      case (#ok(f)) { f };
      case (#err(e)) { return #err(e) };
    };
    project.name := fields.name;
    project.description := fields.description;
    project.color := fields.color;
    project.allowedOrigins := fields.allowedOrigins;
    #ok(projectView(project));
  };

  public shared ({ caller }) func setProjectArchived(id : Text, archived : Bool) : async Types.Result_Project {
    if (not admins.isAdmin(caller)) { return #err(#notAuthorized) };
    let ?project = projects.get(id) else return #err(#notFound);
    project.archived := archived;
    #ok(projectView(project));
  };

  public shared ({ caller }) func rotateProjectKey(id : Text) : async Types.Result_Project {
    if (not admins.isAdmin(caller)) { return #err(#notAuthorized) };
    if (not projects.containsKey(id)) { return #err(#notFound) };
    let apiKey = await* Entropy.newApiKey();
    // Re-fetch after the await: the project may have been deleted.
    let ?project = projects.get(id) else return #err(#notFound);
    apiKeys.remove(project.apiKey);
    project.apiKey := apiKey;
    apiKeys.add(apiKey, id);
    #ok(projectView(project));
  };

  /// Starts all rate limits of the project from 0, also those of its threads.
  public shared ({ caller }) func resetLimits(projectId : Text) : async Types.Result_Project {
    if (not admins.isAdmin(caller)) { return #err(#notAuthorized) };
    let ?project = projects.get(projectId) else return #err(#notFound);
    limiter.reset(projectId);
    #ok(projectView(project));
  };

  /// Deletes the project, its API key, and all of its feedback.
  public shared ({ caller }) func deleteProject(id : Text) : async Types.Result_ {
    if (not admins.isAdmin(caller)) { return #err(#notAuthorized) };
    let ?project = projects.get(id) else return #err(#notFound);
    let doomed = feedback.values().filter(func f = f.projectId == id).map(func f = f.id).toArray();
    for (fid in doomed.values()) { feedback.remove(fid) };
    apiKeys.remove(project.apiKey);
    projects.remove(id);
    limiter.reset(id);
    #ok;
  };
};
