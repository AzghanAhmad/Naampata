/// `GET /chats` row.
class ChatThread {
  const ChatThread({
    required this.id,
    required this.businessId,
    required this.businessName,
    this.lastMessage,
    this.lastMessageAt,
    this.unread = 0,
  });

  final String id;
  final String businessId;
  final String businessName;
  final String? lastMessage;
  final DateTime? lastMessageAt;
  final int unread;

  bool get hasUnread => unread > 0;

  factory ChatThread.fromJson(Map<String, dynamic> j) => ChatThread(
    id: '${j['id']}',
    businessId: '${j['businessId'] ?? ''}',
    businessName: '${j['businessName'] ?? 'Business'}',
    lastMessage: j['lastMessage'] as String?,
    lastMessageAt: DateTime.tryParse('${j['lastMessageAt'] ?? ''}'),
    unread: switch (j['unread']) {
      final num n => n.toInt(),
      true => 1,
      _ => 0,
    },
  );

  ChatThread copyWith({int? unread}) => ChatThread(
    id: id,
    businessId: businessId,
    businessName: businessName,
    lastMessage: lastMessage,
    lastMessageAt: lastMessageAt,
    unread: unread ?? this.unread,
  );
}

enum SendState { sent, sending, failed }

class ChatMessage {
  const ChatMessage({
    required this.id,
    required this.text,
    required this.fromMe,
    required this.sentAt,
    this.state = SendState.sent,
  });

  final String id;
  final String text;
  final bool fromMe;
  final DateTime sentAt;
  final SendState state;

  bool get isLocal => state != SendState.sent;

  factory ChatMessage.fromJson(Map<String, dynamic> j) => ChatMessage(
    id: '${j['id']}',
    text: '${j['text'] ?? ''}',
    fromMe: j['fromMe'] == true,
    sentAt: DateTime.tryParse('${j['sentAt'] ?? ''}') ?? DateTime.now(),
  );

  ChatMessage withState(SendState s) =>
      ChatMessage(id: id, text: text, fromMe: fromMe, sentAt: sentAt, state: s);
}

abstract final class ChatValidation {
  static const int maxLength = 1000;

  /// Null when [text] can be sent (1..1000 characters after trimming).
  static String? message(String? text) {
    final t = (text ?? '').trim();
    if (t.isEmpty) return 'Write a message first.';
    if (t.length > maxLength) return 'Messages can be at most $maxLength characters.';
    return null;
  }
}
