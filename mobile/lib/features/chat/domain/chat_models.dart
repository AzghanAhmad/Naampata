import 'dart:typed_data';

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

  /// 'Photo' when the last message is a photo without text.
  final String? lastMessage;
  final DateTime? lastMessageAt;
  final int unread;

  bool get hasUnread => unread > 0;
  bool get lastIsPhoto => lastMessage == 'Photo';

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
    this.imageUrl,
    this.localImage,
  });

  final String id;

  /// Empty for a photo-only message.
  final String text;
  final bool fromMe;
  final DateTime sentAt;
  final SendState state;

  /// Uploaded photo (server messages, or a local one once uploaded).
  final String? imageUrl;

  /// Picked bytes shown by an optimistic bubble while the photo uploads.
  final Uint8List? localImage;

  bool get isLocal => state != SendState.sent;
  bool get hasImage => (imageUrl ?? '').isNotEmpty || localImage != null;

  factory ChatMessage.fromJson(Map<String, dynamic> j) {
    final url = j['imageUrl'];
    return ChatMessage(
      id: '${j['id']}',
      text: j['text'] == null ? '' : '${j['text']}',
      fromMe: j['fromMe'] == true,
      sentAt: DateTime.tryParse('${j['sentAt'] ?? ''}') ?? DateTime.now(),
      imageUrl: url is String && url.isNotEmpty ? url : null,
    );
  }

  ChatMessage withState(SendState s) => copyWith(state: s);

  ChatMessage copyWith({SendState? state, String? imageUrl}) => ChatMessage(
    id: id,
    text: text,
    fromMe: fromMe,
    sentAt: sentAt,
    state: state ?? this.state,
    imageUrl: imageUrl ?? this.imageUrl,
    localImage: localImage,
  );
}

abstract final class ChatValidation {
  static const int maxLength = 1000;

  /// Null when [text] can be sent (1..1000 characters after trimming).
  static String? message(String? text) {
    final t = (text ?? '').trim();
    if (t.isEmpty) return 'Write a message first.';
    if (t.length > maxLength) {
      return 'Messages can be at most $maxLength characters.';
    }
    return null;
  }

  /// Null when a message can be sent: a photo alone is enough, text is then optional.
  static String? compose(String? text, {required bool hasImage}) {
    final t = (text ?? '').trim();
    if (hasImage && t.isEmpty) return null;
    return message(text);
  }
}
