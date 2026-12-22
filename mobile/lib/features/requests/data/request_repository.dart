import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/network/api_client.dart';
import '../../../core/providers.dart';
import '../domain/request_models.dart';

/// Inputs of create / edit. Only documented fields are sent.
class RequestDraft {
  const RequestDraft({
    required this.title,
    required this.description,
    required this.categoryIds,
    required this.place,
    this.budget,
    this.photos = const [],
  });

  final String title;
  final String description;
  final List<String> categoryIds;
  final PlaceSelection place;
  final String? budget;
  final List<String> photos;

  Map<String, dynamic> toBody() {
    final p = place;
    final local = p.scope == RequestScope.local;
    return {
      'title': title.trim(),
      'description': description.trim(),
      'categoryIds': categoryIds,
      'scope': p.scope.api,
      if (local) 'cityIds': [for (final c in p.cities) c.id],
      if (p.scope != RequestScope.international && (p.countryCode ?? '').isNotEmpty)
        'countryCode': p.countryCode,
      if (local && p.cities.length == 1) 'radiusKm': p.radiusKm,
      if ((budget ?? '').trim().isNotEmpty) 'budget': budget!.trim(),
      if (photos.isNotEmpty) 'photos': photos,
    };
  }
}

Map<String, dynamic> _asMap(Object? d) =>
    d is Map ? Map<String, dynamic>.from(d) : <String, dynamic>{};

class RequestRepository {
  RequestRepository(this._api);
  final ApiClient _api;

  Future<Paged<ConsumerRequest>> mine({int page = 1}) =>
      _api.getPaged('/requests/mine', ConsumerRequest.fromJson, query: {'page': page, 'limit': 50});

  Future<ConsumerRequest> create(RequestDraft d) async =>
      ConsumerRequest.fromJson(_asMap(await _api.post('/requests', body: d.toBody())));

  Future<ConsumerRequest> update(String id, RequestDraft d) async =>
      ConsumerRequest.fromJson(_asMap(await _api.patch('/requests/$id', body: d.toBody())));

  Future<void> close(String id) async {
    await _api.patch('/requests/$id/close');
  }

  Future<List<CategoryNode>> categories() async {
    final data = await _api.get('/categories', auth: AuthMode.none);
    return [
      for (final e in (data is List ? data : const []))
        if (e is Map) CategoryNode.fromJson(Map<String, dynamic>.from(e)),
    ];
  }

  Future<List<Country>> countries() async {
    final data = await _api.get('/places/countries', auth: AuthMode.none);
    return [
      for (final e in (data is List ? data : const []))
        if (e is Map) Country.fromJson(Map<String, dynamic>.from(e)),
    ];
  }

  Future<List<CityRef>> cities(String countryCode, {String? q}) async {
    final page = await _api.getPaged(
      '/places/countries/$countryCode/cities',
      CityRef.fromJson,
      query: {'q': q, 'limit': 30},
      auth: AuthMode.none,
    );
    return page.items;
  }

  Future<String> cityName(String id) async {
    final data = await _api.get('/places/cities/$id', auth: AuthMode.optional);
    return data is Map ? '${data['name'] ?? ''}' : '';
  }
}

final requestRepositoryProvider = Provider<RequestRepository>(
  (ref) => RequestRepository(ref.watch(apiClientProvider)),
);
