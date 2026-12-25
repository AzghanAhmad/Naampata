import 'dart:typed_data';

import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/errors/api_exception.dart';
import '../../../core/network/paged.dart';
import '../../../core/providers.dart';
import '../../../shared/models/paged_state.dart';
import '../../auth/presentation/auth_controller.dart';
import '../data/chat_photo.dart';
import '../data/chat_repository.dart';
import '../domain/chat_models.dart';

class ChatThreadsNotifier extends PagedNotifier<ChatThread> {
  @override
  Future<Paged<ChatThread>> fetchPage(int page) {
    ref.watch(currentUserProvider);
    return ref.read(chatRepositoryProvider).threads(page: page);
  }

  /// Background refresh (poll): swaps in page 1, keeps further pages, no
  /// spinner, ignores failures.
  Future<void> poll() async {
    final cur = state.value;
    if (cur == null || cur.loadingMore) return;
    try {
      final first = await ref.read(chatRepositoryProvider).threads(page: 1);
      final fresh = state.value ?? cur;
      final ids = first.items.map((e) => e.id).toSet();
      state = AsyncData(
        fresh.copyWith(
          items: [
            ...first.items,
            ...fresh.items
                .skip(first.items.length)
                .where((e) => !ids.contains(e.id)),
          ],
          total: first.total,
          totalPages: first.totalPages < fresh.page
              ? fresh.totalPages
              : first.totalPages,
        ),
      );
    } catch (_) {}
  }

  void markRead(String threadId) {
    final cur = state.value;
    if (cur == null) return;
    state = AsyncData(
      cur.copyWith(
        items: [
          for (final t in cur.items)
            t.id == threadId ? t.copyWith(unread: 0) : t,
        ],
      ),
    );
  }
}

final chatThreadsProvider =
    AsyncNotifierProvider<ChatThreadsNotifier, PagedState<ChatThread>>(
      ChatThreadsNotifier.new,
    );

/// Server messages plus local (sending / failed) ones.
class Conversation {
  const Conversation({
    this.server = const [],
    this.local = const [],
    this.totalPages = 1,
  });
  final List<ChatMessage> server;
  final List<ChatMessage> local;
  final int totalPages;

  /// Server messages then local ones. A local photo that is already uploaded
  /// and shows up in [server] (a poll landed before the send response) is
  /// hidden, so a photo never appears twice.
  List<ChatMessage> get all {
    final mine = {
      for (final m in server)
        if (m.fromMe && m.imageUrl != null) m.imageUrl,
    };
    return [
      ...server,
      for (final m in local)
        if (!(m.state == SendState.sending &&
            m.imageUrl != null &&
            mine.contains(m.imageUrl)))
          m,
    ];
  }

  Conversation copyWith({
    List<ChatMessage>? server,
    List<ChatMessage>? local,
    int? totalPages,
  }) => Conversation(
    server: server ?? this.server,
    local: local ?? this.local,
    totalPages: totalPages ?? this.totalPages,
  );
}

class ChatMessagesNotifier extends AsyncNotifier<Conversation> {
  ChatMessagesNotifier(this.threadId);
  final String threadId;
  int _localSeq = 0;

  @override
  Future<Conversation> build() async {
    ref.watch(currentUserProvider);
    final repo = ref.read(chatRepositoryProvider);
    var page = await repo.messages(threadId);
    final all = [...page.items];
    // Long chats: read on up to 10 pages (1000 messages), oldest first.
    while (page.hasMore && page.page < 10) {
      page = await repo.messages(threadId, page: page.page + 1);
      all.addAll(page.items);
    }
    return Conversation(server: all, totalPages: page.totalPages);
  }

  /// Fetches the newest page(s) and merges by id. Silent on failure.
  Future<void> poll() async {
    final cur = state.value;
    if (cur == null) return;
    try {
      final repo = ref.read(chatRepositoryProvider);
      var page = await repo.messages(threadId, page: cur.totalPages);
      final incoming = [...page.items];
      if (page.totalPages > cur.totalPages) {
        page = await repo.messages(threadId, page: page.totalPages);
        incoming.addAll(page.items);
      }
      final latest = state.value ?? cur;
      final known = latest.server.map((m) => m.id).toSet();
      final add = incoming.where((m) => !known.contains(m.id)).toList();
      if (add.isEmpty && page.totalPages == latest.totalPages) return;
      state = AsyncData(
        latest.copyWith(
          server: [...latest.server, ...add],
          totalPages: page.totalPages,
        ),
      );
    } catch (_) {}
  }

  /// Optimistic send: the bubble shows at once (with the local photo while it
  /// uploads), then is confirmed or marked failed (tap to retry). Needs text,
  /// a photo, or both.
  Future<void> send(String? text, {Uint8List? image}) async {
    final cur = state.value;
    if (cur == null ||
        ChatValidation.compose(text, hasImage: image != null) != null) {
      return;
    }
    final local = ChatMessage(
      id: 'local-${_localSeq++}',
      text: (text ?? '').trim(),
      fromMe: true,
      sentAt: DateTime.now(),
      state: SendState.sending,
      localImage: image,
    );
    state = AsyncData(cur.copyWith(local: [...cur.local, local]));
    await _deliver(local);
  }

  Future<void> retry(String localId) async {
    final cur = state.value;
    final m = cur?.local.where((e) => e.id == localId).firstOrNull;
    if (cur == null || m == null || m.state != SendState.failed) return;
    final again = m.withState(SendState.sending);
    _replaceLocal(localId, again);
    await _deliver(again);
  }

  void discard(String localId) {
    final cur = state.value;
    if (cur == null) return;
    state = AsyncData(
      cur.copyWith(
        local: [
          for (final m in cur.local)
            if (m.id != localId) m,
        ],
      ),
    );
  }

  void _replaceLocal(String id, ChatMessage next) {
    final cur = state.value;
    if (cur == null) return;
    state = AsyncData(
      cur.copyWith(local: [for (final m in cur.local) m.id == id ? next : m]),
    );
  }

  Future<void> _deliver(ChatMessage local) async {
    var msg = local;
    try {
      if (!ref.read(isOnlineProvider)) throw ApiException.noNetwork;
      if (msg.localImage != null && msg.imageUrl == null) {
        // Upload once; a failed send keeps the URL so Retry does not re-upload.
        final url = await ref
            .read(chatPhotoPickerProvider)
            .upload(msg.localImage!);
        msg = msg.copyWith(imageUrl: url);
        _replaceLocal(local.id, msg);
      }
      final sent = await ref
          .read(chatRepositoryProvider)
          .send(
            threadId,
            text: msg.text.isEmpty ? null : msg.text,
            imageUrl: msg.imageUrl,
          );
      final cur = state.value;
      if (cur == null) return;
      final already = cur.server.any((m) => m.id == sent.id);
      state = AsyncData(
        cur.copyWith(
          server: already ? cur.server : [...cur.server, sent],
          local: [
            for (final m in cur.local)
              if (m.id != local.id) m,
          ],
        ),
      );
    } catch (e) {
      _lastError = friendlyError(e);
      _replaceLocal(local.id, msg.withState(SendState.failed));
    }
  }

  String? _lastError;

  /// Readable reason for the most recent failed send.
  String? get lastError => _lastError;
}

final chatMessagesProvider =
    AsyncNotifierProvider.family<ChatMessagesNotifier, Conversation, String>(
      ChatMessagesNotifier.new,
    );
