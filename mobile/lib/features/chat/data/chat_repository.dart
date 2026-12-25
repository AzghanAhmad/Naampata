import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/network/api_client.dart';
import '../../../core/providers.dart';
import '../domain/chat_models.dart';

Map<String, dynamic> _asMap(Object? d) =>
    d is Map ? Map<String, dynamic>.from(d) : <String, dynamic>{};

class ChatRepository {
  ChatRepository(this._api);
  final ApiClient _api;

  Future<Paged<ChatThread>> threads({int page = 1}) => _api.getPaged(
    '/chats',
    ChatThread.fromJson,
    query: {'page': page, 'limit': 20},
  );

  /// Messages are oldest first.
  Future<Paged<ChatMessage>> messages(String threadId, {int page = 1}) =>
      _api.getPaged(
        '/chats/$threadId/messages',
        ChatMessage.fromJson,
        query: {'page': page, 'limit': 100},
      );

  /// Needs [text] or [imageUrl] (a URL returned by `POST /uploads`), or both.
  Future<ChatMessage> send(
    String threadId, {
    String? text,
    String? imageUrl,
  }) async => ChatMessage.fromJson(
    _asMap(
      await _api.post('/chats/$threadId/messages', body: _body(text, imageUrl)),
    ),
  );

  /// First message to a business. Returns the thread (an existing one when
  /// the user already chatted with that business).
  Future<ChatThread> start(
    String businessId, {
    String? text,
    String? imageUrl,
  }) async => ChatThread.fromJson(
    _asMap(
      await _api.post(
        '/chats',
        body: {'businessId': businessId, ..._body(text, imageUrl)},
      ),
    ),
  );

  static Map<String, dynamic> _body(String? text, String? imageUrl) {
    final t = (text ?? '').trim();
    return {
      if (t.isNotEmpty) 'text': t,
      if ((imageUrl ?? '').isNotEmpty) 'imageUrl': imageUrl,
    };
  }
}

final chatRepositoryProvider = Provider<ChatRepository>(
  (ref) => ChatRepository(ref.watch(apiClientProvider)),
);
