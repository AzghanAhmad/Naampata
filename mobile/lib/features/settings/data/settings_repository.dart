import '../../../core/errors/api_exception.dart';
import '../../../core/network/api_client.dart';
import '../../notifications/domain/notification_models.dart';
import '../domain/settings_models.dart';

/// Account settings endpoints under `/users/me/*` (contract 3.1).
class SettingsRepository {
  SettingsRepository(this._api);
  final ApiClient _api;

  Map<String, dynamic> _map(Object? d) =>
      d is Map ? Map<String, dynamic>.from(d) : <String, dynamic>{};

  Future<List<SessionInfo>> sessions() async {
    final data = await _api.get('/users/me/sessions');
    final list = data is List ? data : const [];
    return list
        .whereType<Map>()
        .map((e) => SessionInfo.fromJson(Map<String, dynamic>.from(e)))
        .toList();
  }

  Future<void> endSession(String id) async {
    await _api.delete('/users/me/sessions/$id');
  }

  /// `GET /users/me/activity?page=&limit=`: the list lives in `history`.
  Future<Paged<ActivityEntry>> activity({int page = 1, int limit = 50}) async {
    final data = _map(await _api.get('/users/me/activity', query: {'page': page, 'limit': limit}));
    final h = _map(data['history']);
    final items = (h['items'] is List ? h['items'] as List : const [])
        .whereType<Map>()
        .map((e) => ActivityEntry.fromJson(Map<String, dynamic>.from(e)))
        .toList();
    int n(Object? v, int d) => v is num ? v.toInt() : d;
    return Paged<ActivityEntry>(
      items: items,
      page: n(h['page'], page),
      limit: n(h['limit'], limit),
      total: n(h['total'], items.length),
      totalPages: n(h['totalPages'], 1),
    );
  }

  Future<List<NotificationPreference>> preferences() async {
    final data = await _api.get('/users/me/notifications/preferences');
    final list = data is List ? data : const [];
    return list
        .whereType<Map>()
        .map((e) => NotificationPreference.fromJson(Map<String, dynamic>.from(e)))
        .toList();
  }

  /// Sends `inApp` and `email` together (as the website does).
  Future<void> setPreference(
    NotificationCategory c, {
    required bool inApp,
    required bool email,
  }) async {
    await _api.patch(
      '/users/me/notifications/preferences',
      body: {
        'preferences': [
          {'category': c.apiName, 'inApp': inApp, 'email': email},
        ],
      },
    );
  }

  Future<void> setMarketing(bool optIn) async {
    await _api.put('/users/me/marketing', body: {'optIn': optIn});
  }

  /// `POST /users/me/export/email`. One emailed export per 7 days: a 429
  /// `EXPORT_COOLDOWN` carries the next date in its message; it is rethrown
  /// as [ExportCooldown].
  Future<ExportRequested> requestExportEmail() async {
    try {
      final data = await _api.post('/users/me/export/email');
      return ExportRequested.fromJson(_map(data));
    } on ApiException catch (e) {
      if (e.code == 'EXPORT_COOLDOWN') {
        throw ExportCooldown(DateTime.tryParse(e.message));
      }
      rethrow;
    }
  }

  /// `DELETE /users/me {password}`: 30 days to change your mind by signing in.
  Future<DeletionScheduled> deleteAccount(String password) async {
    final data = await _api.delete('/users/me', body: {'password': password});
    return DeletionScheduled.fromJson(_map(data));
  }
}

/// The weekly emailed export was already used.
class ExportCooldown implements Exception {
  const ExportCooldown(this.nextAvailableAt);
  final DateTime? nextAvailableAt;
}
