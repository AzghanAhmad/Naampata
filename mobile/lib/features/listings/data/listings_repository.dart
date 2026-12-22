import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/network/api_client.dart';
import '../../../core/providers.dart';
import '../domain/listing_models.dart';

/// `/listings` (public browse, optional-auth detail) and listing saves.
class ListingsRepository {
  ListingsRepository(this._api);
  final ApiClient _api;

  Future<Paged<Listing>> browse(ListingQuery q, {int page = 1}) => _api.getPaged(
    '/listings',
    Listing.fromJson,
    query: q.toParams(page: page),
    auth: AuthMode.none,
  );

  /// Live posts of one business.
  Future<Paged<Listing>> forBusiness(String businessId, {int page = 1, int limit = 10}) =>
      _api.getPaged(
        '/listings',
        Listing.fromJson,
        query: {'businessId': businessId, 'page': page, 'limit': limit},
        auth: AuthMode.none,
      );

  Future<Listing> byId(String id) async {
    final data = await _api.get('/listings/$id', auth: AuthMode.optional);
    return Listing.fromJson(Map<String, dynamic>.from(data! as Map));
  }

  Future<bool> isSaved(String id) async {
    final data = await _api.get('/engagement/listings/$id');
    return data is Map && data['saved'] == true;
  }

  Future<void> setSaved(String id, bool saved) async {
    if (saved) {
      await _api.put('/engagement/listings/$id/save');
    } else {
      await _api.delete('/engagement/listings/$id/save');
    }
  }
}

final listingsRepositoryProvider = Provider<ListingsRepository>(
  (ref) => ListingsRepository(ref.watch(apiClientProvider)),
);
