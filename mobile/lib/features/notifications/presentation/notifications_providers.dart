import 'dart:async';

import 'package:flutter/widgets.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/network/paged.dart';
import '../../../core/providers.dart';
import '../../../shared/models/paged_state.dart';
import '../../auth/presentation/auth_controller.dart';
import '../data/notifications_repository.dart';
import '../domain/notification_models.dart';

final notificationsRepositoryProvider = Provider<NotificationsRepository>(
  (ref) => NotificationsRepository(ref.watch(apiClientProvider)),
);

/// "Unread only" toggle of the list.
class UnreadOnlyNotifier extends Notifier<bool> {
  @override
  bool build() => false;
  void set(bool v) => state = v;
}

final notificationsUnreadOnlyProvider = NotifierProvider<UnreadOnlyNotifier, bool>(
  UnreadOnlyNotifier.new,
);

/// Notification list (infinite scroll). Resets on sign-out and when the filter
/// changes.
class NotificationsNotifier extends PagedNotifier<AppNotification> {
  @override
  Future<PagedState<AppNotification>> build() {
    ref.watch(currentUserProvider);
    ref.watch(notificationsUnreadOnlyProvider);
    return super.build();
  }

  @override
  Future<Paged<AppNotification>> fetchPage(int page) => ref
      .read(notificationsRepositoryProvider)
      .list(page: page, unreadOnly: ref.read(notificationsUnreadOnlyProvider));

  /// Marks one as read on the server, then locally. Errors are rethrown so the
  /// screen can say so; the list is left untouched in that case.
  Future<void> markRead(String id) async {
    final cur = state.value;
    final target = cur?.items.where((n) => n.id == id).firstOrNull;
    if (cur == null || target == null || target.read) return;
    await ref.read(notificationsRepositoryProvider).markRead(id);
    final now = state.value ?? cur;
    state = AsyncData(
      now.copyWith(items: [for (final n in now.items) n.id == id ? n.asRead() : n]),
    );
    ref.read(unreadNotificationsProvider.notifier).decrement();
  }

  Future<void> markAllRead() async {
    await ref.read(notificationsRepositoryProvider).markAllRead();
    final now = state.value;
    if (now != null) {
      state = AsyncData(now.copyWith(items: [for (final n in now.items) n.asRead()]));
    }
    ref.read(unreadNotificationsProvider.notifier).setCount(0);
  }
}

final notificationsProvider =
    AsyncNotifierProvider<NotificationsNotifier, PagedState<AppNotification>>(
      NotificationsNotifier.new,
    );

/// How often the badge is refreshed while the app is in the foreground and the
/// user is signed in (the backend has no push or websocket; web polls 60 s).
final unreadPollIntervalProvider = Provider<Duration>((ref) => const Duration(seconds: 60));

/// Unread notification count for the tab badge. `0` for guests. Polls
/// `GET /notifications/unread-count`, paused while the app is in the
/// background and refreshed as soon as it returns to the foreground.
class UnreadNotificationsNotifier extends Notifier<int> {
  Timer? _timer;
  AppLifecycleListener? _lifecycle;
  bool _active = false;

  @override
  int build() {
    final user = ref.watch(currentUserProvider);
    final interval = ref.watch(unreadPollIntervalProvider);
    ref.onDispose(_stop);
    if (user == null) return 0;

    _active = true;
    _lifecycle = AppLifecycleListener(
      onResume: () {
        if (!_active) return;
        _poll();
        _startTimer(interval);
      },
      onInactive: _stopTimer,
      onHide: _stopTimer,
      onPause: _stopTimer,
    );
    _startTimer(interval);
    scheduleMicrotask(_poll);
    return 0;
  }

  void _startTimer(Duration interval) {
    _timer?.cancel();
    _timer = Timer.periodic(interval, (_) => _poll());
  }

  void _stopTimer() {
    _timer?.cancel();
    _timer = null;
  }

  void _stop() {
    _active = false;
    _stopTimer();
    _lifecycle?.dispose();
    _lifecycle = null;
  }

  Future<void> _poll() async {
    if (!_active) return;
    try {
      final n = await ref.read(notificationsRepositoryProvider).unreadCount();
      if (_active) state = n;
    } catch (_) {
      // A failed poll keeps the last known count; the next tick tries again.
    }
  }

  /// Immediate refresh (e.g. after pull-to-refresh).
  Future<void> refresh() => _poll();

  void setCount(int n) => state = n < 0 ? 0 : n;
  void decrement() => setCount(state - 1);
}

final unreadNotificationsProvider = NotifierProvider<UnreadNotificationsNotifier, int>(
  UnreadNotificationsNotifier.new,
);
