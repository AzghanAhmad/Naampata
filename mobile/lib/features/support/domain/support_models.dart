/// Static support details (same as the website contact page).
abstract final class SupportInfo {
  static const email = 'support@naampata.com';
  static const phone = '+92 321 1116966';
  static const address = 'Ghakhar, Wazirabad, Punjab, Pakistan';
}

/// Topics accepted by `POST /support/tickets`. The website uses the same list
/// (`SUPPORT_TOPICS_FALLBACK`, equal to the backend default); the API only
/// exposes the live list to admins and rejects unknown topics with 400.
const List<String> supportTopics = [
  'My account',
  'My listing',
  'Payments',
  'Report a problem',
  'Feedback',
  'Something else',
];

abstract final class SupportLimits {
  static const nameMax = 100;
  static const subjectMax = 120;
  static const messageMax = 2000;

  /// The DTO allows 5000 but the service rejects user replies over 2000.
  static const replyMax = 2000;
}

enum TicketState {
  open,
  answered,
  closed;

  static TicketState fromApi(String? v) => switch (v) {
    'ANSWERED' => answered,
    'CLOSED' => closed,
    _ => open,
  };

  String get apiName => name.toUpperCase();

  String get label => switch (this) {
    open => 'Open',
    answered => 'Answered',
    closed => 'Closed',
  };
}

DateTime? _date(Object? v) => v is String ? DateTime.tryParse(v) : null;

/// A row of `GET /support/tickets` or the head of `GET /support/tickets/:id`.
class SupportTicket {
  const SupportTicket({
    required this.id,
    required this.number,
    required this.subject,
    required this.topic,
    required this.state,
    this.createdAt,
    this.lastActivityAt,
    this.messageCount = 0,
    this.messages = const [],
  });

  final String id;
  final int number;
  final String subject;
  final String topic;
  final TicketState state;
  final DateTime? createdAt;
  final DateTime? lastActivityAt;
  final int messageCount;

  /// Only filled by the detail endpoint, oldest first.
  final List<SupportMessage> messages;

  bool get isClosed => state == TicketState.closed;

  factory SupportTicket.fromJson(Map<String, dynamic> j) {
    final msgs = j['messages'];
    final list = msgs is List
        ? msgs
              .whereType<Map>()
              .map((e) => SupportMessage.fromJson(Map<String, dynamic>.from(e)))
              .toList()
        : <SupportMessage>[];
    return SupportTicket(
      id: '${j['id']}',
      number: (j['number'] as num?)?.toInt() ?? 0,
      subject: (j['subject'] as String?) ?? '',
      topic: (j['topic'] as String?) ?? '',
      state: TicketState.fromApi(j['state'] as String?),
      createdAt: _date(j['createdAt']),
      lastActivityAt: _date(j['lastActivityAt']),
      messageCount: (j['messageCount'] as num?)?.toInt() ?? list.length,
      messages: list,
    );
  }
}

class SupportMessage {
  const SupportMessage({
    required this.id,
    required this.fromTeam,
    required this.body,
    this.createdAt,
    this.attachmentUrls = const [],
  });

  final String id;

  /// `authorType == "ADMIN"`: a reply from the NAAMPATA team.
  final bool fromTeam;
  final String body;
  final DateTime? createdAt;
  final List<String> attachmentUrls;

  factory SupportMessage.fromJson(Map<String, dynamic> j) {
    final att = j['attachments'];
    return SupportMessage(
      id: '${j['id']}',
      fromTeam: j['authorType'] == 'ADMIN',
      body: (j['body'] as String?) ?? '',
      createdAt: _date(j['createdAt']),
      attachmentUrls: att is List
          ? att.whereType<Map>().map((a) => a['url']).whereType<String>().toList()
          : const [],
    );
  }
}

/// `POST /support/tickets` -> `{ticketNumber, joined}`.
class TicketCreated {
  const TicketCreated({required this.ticketNumber, required this.joined});
  final int ticketNumber;

  /// The message was added to the sender's already open ticket.
  final bool joined;

  factory TicketCreated.fromJson(Map<String, dynamic> j) => TicketCreated(
    ticketNumber: (j['ticketNumber'] as num?)?.toInt() ?? 0,
    joined: j['joined'] == true,
  );
}

// ----------------------------------------------------------------- reports --

enum ReportTargetType {
  business('BUSINESS'),
  listing('LISTING'),
  review('REVIEW'),
  user('USER'),
  request('REQUEST'),
  chat('CHAT');

  const ReportTargetType(this.api);
  final String api;

  static ReportTargetType? fromApi(String? v) {
    for (final t in values) {
      if (t.api == v?.toUpperCase()) return t;
    }
    return null;
  }

  String get noun => switch (this) {
    business => 'business',
    listing => 'post',
    review => 'review',
    user => 'person',
    request => 'request',
    chat => 'chat',
  };
}

/// Report reasons accepted by `POST /reports`, with the plain-language labels
/// of the website report dialogs ("Fake", "Spam", "Scam", "Inappropriate",
/// "Stolen photo or text (copyright)"). The web has no wording for the last
/// four enum values, so those labels are the app's.
enum ReportReason {
  fakeOrMisleading('FAKE_OR_MISLEADING', 'Fake or misleading'),
  spam('SPAM', 'Spam'),
  scam('SCAM', 'Scam'),
  inappropriate('INAPPROPRIATE', 'Inappropriate'),
  copyright('COPYRIGHT', 'Stolen photo or text (copyright)'),
  bannedOrRegulated('BANNED_OR_REGULATED', 'Banned or regulated goods or services'),
  deadOrUnsafeLink('DEAD_OR_UNSAFE_LINK', 'Dead or unsafe link'),
  childSafety('CHILD_SAFETY', 'Child safety concern'),
  other('OTHER', 'Something else');

  const ReportReason(this.api, this.label);
  final String api;
  final String label;
}

abstract final class ReportLimits {
  static const noteMax = 500;
}
