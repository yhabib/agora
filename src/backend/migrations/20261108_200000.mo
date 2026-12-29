import List "mo:core/List";
import Map "mo:core/Map";
import Principal "mo:core/Principal";
import Set "mo:core/Set";

module {
  type Kind = { #bug; #feature; #question; #general };
  type Status = { #new; #planned; #inProgress; #done; #declined };
  type Priority = { #low; #medium; #high; #urgent };
  type Author = { #user; #admin };

  type Message = { id : Nat; author : Author; body : Text; createdAt : Int };
  type Note = { id : Nat; body : Text; createdAt : Int };

  type ProjectInternal = {
    id : Text;
    var name : Text;
    var description : Text;
    var color : Text;
    var apiKey : Text;
    var allowedOrigins : [Text];
    var archived : Bool;
    createdAt : Int;
  };

  type FeedbackInternal = {
    id : Nat;
    projectId : Text;
    token : Text;
    var kind : Kind;
    var status : Status;
    var priority : ?Priority;
    title : Text;
    message : Text;
    name : ?Text;
    email : ?Text;
    userId : ?Text;
    metadata : [(Text, Text)];
    var tags : [Text];
    var unread : Bool;
    messages : List.List<Message>;
    notes : List.List<Note>;
    var nextMessageId : Nat;
    var nextNoteId : Nat;
    createdAt : Int;
    var updatedAt : Int;
    var lastActivityAt : Int;
  };

  type OldActor = {};

  type NewActor = {
    admins : Set.Set<Principal>;
    projects : Map.Map<Text, ProjectInternal>;
    apiKeys : Map.Map<Text, Text>;
    feedback : Map.Map<Nat, FeedbackInternal>;
    counters : { var nextFeedbackId : Nat };
  };

  public func migration(_ : OldActor) : NewActor {
    {
      admins = Set.empty();
      projects = Map.empty();
      apiKeys = Map.empty();
      feedback = Map.empty();
      counters = { var nextFeedbackId = 1 };
    };
  };
};
