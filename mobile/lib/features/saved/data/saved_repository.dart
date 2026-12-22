import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/network/api_client.dart';
import '../../../core/providers.dart';
import '../../following/domain/following_models.dart';
import '../domain/saved_models.dart';

/// Saves and follows (`/engagement/*`). Both lists are plain arrays.
class SavedRepository {
  SavedRepository(this._api);
  final ApiClient _api;

  Future<List<SavedItem>> saved() async {
    final data = await _api.get('/engagement/saved');
    return [
      for (final e in (data is List ? data : const []))
        if (e is Map) SavedItem.fromJson(Map<String, dynamic>.from(e)),
    ];
  }

  Future<void> unsave(SavedItem item) async {
    await _api.delete(
      item.isBusiness
          ? '/engagement/businesses/${item.id}/save'
          : '/engagement/listings/${item.id}/save',
    );
  }

  Future<void> clearSaved() async {
    await _api.delete('/engagement/saved');
  }

  Future<List<FollowedBusiness>> following() async {
    final data = await _api.get('/engagement/following');
    return [
      for (final e in (data is List ? data : const []))
        if (e is Map) FollowedBusiness.fromJson(Map<String, dynamic>.from(e)),
    ];
  }

  Future<void> unfollow(String businessId) async {
    await _api.delete('/engagement/businesses/$businessId/follow');
  }
}

final savedRepositoryProvider = Provider<SavedRepository>(
  (ref) => SavedRepository(ref.watch(apiClientProvider)),
);
