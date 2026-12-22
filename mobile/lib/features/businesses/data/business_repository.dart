import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/network/api_client.dart';
import '../../../core/providers.dart';
import '../domain/business_models.dart';

/// `/businesses/*` public pages and the small `/engagement` calls.
class BusinessRepository {
  BusinessRepository(this._api);
  final ApiClient _api;

  Future<BusinessDetail> bySlug(String slug) async {
    final data = await _api.get(
      '/businesses/by-slug/${Uri.encodeComponent(slug)}',
      auth: AuthMode.optional,
      viewerKey: true,
    );
    return BusinessDetail.fromJson(Map<String, dynamic>.from(data! as Map));
  }

  /// Fire-and-forget view count; failures are ignored on purpose.
  Future<void> recordView(String businessId) async {
    try {
      await _api.post('/businesses/$businessId/views', auth: AuthMode.optional, viewerKey: true);
    } catch (_) {}
  }

  Future<void> reportPhone(
    String businessId, {
    required String numberKey,
    required String reason,
    String? note,
  }) => _api.post(
    '/businesses/$businessId/phone-reports',
    body: {
      'numberKey': numberKey,
      'reason': reason,
      if (note != null && note.trim().isNotEmpty) 'note': note.trim(),
    },
    auth: AuthMode.optional,
  );

  Future<EngagementState> engagement(String businessId) async =>
      EngagementState.fromJson(await _api.get('/engagement/businesses/$businessId'));

  Future<void> setSaved(String businessId, bool saved) async {
    final path = '/engagement/businesses/$businessId/save';
    if (saved) {
      await _api.put(path);
    } else {
      await _api.delete(path);
    }
  }

  Future<void> setFollowing(String businessId, bool following) async {
    final path = '/engagement/businesses/$businessId/follow';
    if (following) {
      await _api.put(path);
    } else {
      await _api.delete(path);
    }
  }
}

final businessRepositoryProvider = Provider<BusinessRepository>(
  (ref) => BusinessRepository(ref.watch(apiClientProvider)),
);
