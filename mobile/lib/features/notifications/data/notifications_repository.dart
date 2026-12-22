import '../../../core/network/api_client.dart';
import '../domain/notification_models.dart';

/// `/notifications*` (contract 3.12).
class NotificationsRepository {
  NotificationsRepository(this._api);
  final ApiClient _api;

  Future<Paged<AppNotification>> list({int page = 1, int limit = 20, bool unreadOnly = false}) =>
      _api.getPaged(
        '/notifications',
        AppNotification.fromJson,
        query: {'page': page, 'limit': limit, if (unreadOnly) 'unread': true},
      );

  Future<int> unreadCount() async {
    final data = await _api.get('/notifications/unread-count');
    final c = data is Map ? data['count'] : null;
    return c is num ? c.toInt() : 0;
  }

  Future<void> markRead(String id) async {
    await _api.patch('/notifications/$id/read');
  }

  /// Returns how many were updated.
  Future<int> markAllRead() async {
    final data = await _api.patch('/notifications/read-all');
    final n = data is Map ? data['updated'] : null;
    return n is num ? n.toInt() : 0;
  }
}
