import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/network/api_client.dart';
import '../../../core/providers.dart';
import '../domain/place.dart';

/// `/places/*` (all public).
class PlacesRepository {
  PlacesRepository(this._api);
  final ApiClient _api;

  static const citiesPageSize = 40;

  Future<List<Country>> countries() async {
    final data = await _api.get('/places/countries', auth: AuthMode.none);
    return _maps(data).map(Country.fromJson).toList();
  }

  Future<List<Region>> regions(String countryCode, {String? q}) async {
    final data = await _api.get(
      '/places/countries/$countryCode/regions',
      query: {'q': q},
      auth: AuthMode.none,
    );
    return _maps(data).map(Region.fromJson).toList();
  }

  Future<Paged<City>> cities(String countryCode, {String? q, String? regionId, int page = 1}) =>
      _api.getPaged(
        '/places/countries/$countryCode/cities',
        City.fromJson,
        query: {'q': q, 'regionId': regionId, 'page': page, 'limit': citiesPageSize},
        auth: AuthMode.none,
      );

  /// The nearest stored city, or null. The device point is never stored.
  Future<City?> nearest(double lat, double lng) async {
    final data = await _api.get(
      '/places/nearest',
      query: {'lat': lat, 'lng': lng},
      auth: AuthMode.none,
    );
    return data is Map ? City.fromJson(Map<String, dynamic>.from(data)) : null;
  }

  static Iterable<Map<String, dynamic>> _maps(Object? data) =>
      data is List ? data.whereType<Map>().map((e) => Map<String, dynamic>.from(e)) : const [];
}

final placesRepositoryProvider = Provider<PlacesRepository>(
  (ref) => PlacesRepository(ref.watch(apiClientProvider)),
);
