import List "mo:core/List";
import Result "mo:core/Result";

module {
  // ── Enumerations ─────────────────────────────────────────────────────
  public type Kind = { #bug; #feature; #question; #general };
  public type Status = { #new; #planned; #inProgress; #done; #declined };
  public type Priority = { #low; #medium; #high; #urgent };
  public type Author = { #user; #admin };
  public type SortOrder = { #newest; #oldest; #activity };

  public type Error = {
    #notAuthorized;
    #notFound;
    #invalid : Text;
    #conflict : Text;
    #rateLimited;
  };

  // ── Internal (stable) records ────────────────────────────────────────
  public type ProjectInternal = {
    id : Text;
    var name : Text;
    var description : Text;
    var color : Text;
    var apiKey : Text;
    var allowedOrigins : [Text];
    var archived : Bool;
    createdAt : Int;
  };

  public type FeedbackInternal = {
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
    var updatedAt : Int; // the last change that the submitter can see
    var lastActivityAt : Int;
  };

  public type Counters = { var nextFeedbackId : Nat };

  /// Fixed-window rate-limit counter (transient state).
  public type Window = { var windowStart : Int; var count : Nat };

  // ── Shared (API) types ───────────────────────────────────────────────
  public type Project = {
    id : Text;
    name : Text;
    description : Text;
    color : Text;
    apiKey : Text;
    allowedOrigins : [Text];
    archived : Bool;
    createdAt : Int;
    feedbackCount : Nat;
    unreadCount : Nat;
    openCount : Nat;
    /// Open and not unread: the submitter waits, but nothing needs the team.
    waitingCount : Nat;
    /// When the newest feedback of the project arrived.
    lastFeedbackAt : ?Int;
    /// The use of the rate limits since 00:00 UTC, the last upgrade or `resetLimits`.
    submissionsToday : Nat;
    /// Submissions and user messages that got "rate limited".
    rejectedToday : Nat;
    /// When a project that reached its limit for the day accepts submissions again.
    limitedUntil : ?Int;
  };

  public type CreateProjectInput = {
    id : Text;
    name : Text;
    description : Text;
    color : Text;
    allowedOrigins : [Text];
  };

  public type UpdateProjectInput = {
    name : Text;
    description : Text;
    color : Text;
    allowedOrigins : [Text];
  };

  public type Message = {
    id : Nat;
    author : Author;
    body : Text;
    createdAt : Int;
  };

  public type Note = {
    id : Nat;
    body : Text;
    createdAt : Int;
  };

  public type FeedbackSummary = {
    id : Nat;
    projectId : Text;
    kind : Kind;
    status : Status;
    priority : ?Priority;
    title : Text;
    preview : Text;
    name : ?Text;
    email : ?Text;
    tags : [Text];
    unread : Bool;
    messageCount : Nat;
    createdAt : Int;
    updatedAt : Int;
    lastActivityAt : Int;
  };

  public type Feedback = {
    id : Nat;
    projectId : Text;
    kind : Kind;
    status : Status;
    priority : ?Priority;
    title : Text;
    message : Text;
    name : ?Text;
    email : ?Text;
    userId : ?Text;
    metadata : [(Text, Text)];
    tags : [Text];
    unread : Bool;
    messages : [Message];
    notes : [Note];
    createdAt : Int;
    updatedAt : Int;
    lastActivityAt : Int;
  };

  public type ListQuery = {
    projectId : ?Text;
    status : ?Status;
    kind : ?Kind;
    priority : ?Priority;
    tag : ?Text;
    search : ?Text;
    unreadOnly : Bool;
    openOnly : Bool;
    /// Optional, so a client that does not know the field still works.
    closedOnly : ?Bool;
    sort : SortOrder;
    offset : Nat;
    limit : Nat;
  };

  public type ListResult = {
    items : [FeedbackSummary];
    total : Nat;
  };

  public type ManyResult = {
    /// In the order of the ids.
    items : [Feedback];
    /// Ids that do not exist.
    missing : [Nat];
    /// Ids that did not fit in the answer. Ask for them in the next call.
    rest : [Nat];
  };

  public type FeedbackPatch = {
    status : ?Status;
    priority : ??Priority;
    kind : ?Kind;
    tags : ?[Text];
  };

  public type BulkPatch = {
    status : ?Status;
    read : ?Bool;
  };

  public type Stats = {
    total : Nat;
    unread : Nat;
    open : Nat;
    byStatus : [(Status, Nat)];
    byKind : [(Kind, Nat)];
    byProject : [(Text, Nat)];
    daily : [Nat];
  };

  public type Me = { principal : Principal; isAdmin : Bool; isController : Bool };

  public type SubmitInput = {
    kind : Kind;
    message : Text;
    title : ?Text;
    name : ?Text;
    email : ?Text;
    userId : ?Text;
    metadata : [(Text, Text)];
  };

  public type Receipt = { id : Nat; token : Text };

  public type PublicThread = {
    id : Nat;
    projectId : Text;
    kind : Kind;
    status : Status;
    title : Text;
    message : Text;
    messages : [Message];
    createdAt : Int;
    updatedAt : Int;
  };

  public type HeaderField = (Text, Text);

  public type HttpRequest = {
    method : Text;
    url : Text;
    headers : [HeaderField];
    body : Blob;
    certificate_version : ?Nat16;
  };

  public type HttpResponse = {
    status_code : Nat16;
    headers : [HeaderField];
    body : Blob;
    upgrade : ?Bool;
  };

  // ── Results ──────────────────────────────────────────────────────────
  public type Result_ = Result.Result<(), Error>;
  public type Result_Project = Result.Result<Project, Error>;
  public type Result_Projects = Result.Result<[Project], Error>;
  public type Result_List = Result.Result<ListResult, Error>;
  public type Result_Feedback = Result.Result<Feedback, Error>;
  public type Result_Many = Result.Result<ManyResult, Error>;
  public type Result_Nat = Result.Result<Nat, Error>;
  public type Result_Stats = Result.Result<Stats, Error>;
  public type Result_Admins = Result.Result<[Principal], Error>;
  public type Result_Receipt = Result.Result<Receipt, Error>;
  public type Result_Thread = Result.Result<PublicThread, Error>;

  // ── Internal domain results for the public (HTTP + Candid) paths ─────
  /// A submission that passed validation, ready to store.
  public type CleanSubmission = {
    kind : Kind;
    message : Text;
    title : ?Text;
    name : ?Text;
    email : ?Text;
    userId : ?Text;
    metadata : [(Text, Text)];
  };

  public type PublicError = {
    #invalidKey;
    #invalidToken;
    #notFound;
    #originNotAllowed;
    #archived;
    #invalid : Text;
    #rateLimited;
  };
};
