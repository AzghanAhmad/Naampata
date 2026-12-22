import 'package:flutter/foundation.dart';

import '../../maps/domain/place.dart';

enum ListingKind {
  offer('OFFER', 'Offers', 'offer'),
  event('EVENT', 'Events', 'event'),
  auction('AUCTION', 'Auctions', 'auction'),
  opportunity('OPPORTUNITY', 'Opportunities', 'opportunity');

  const ListingKind(this.value, this.plural, this.noun);
  final String value;
  final String plural;
  final String noun;

  static ListingKind? parse(String? v) =>
      ListingKind.values.where((e) => e.value == v?.toUpperCase()).firstOrNull;
}

class ListingMedia {
  const ListingMedia({required this.url, this.alt});
  final String url;
  final String? alt;
}

class ListingBusiness {
  const ListingBusiness({
    required this.id,
    required this.name,
    required this.slug,
    this.cityName,
    this.area,
    this.countryCode,
  });
  final String id;
  final String name;
  final String slug;
  final String? cityName;
  final String? area;
  final String? countryCode;

  String get placeLine => [area, cityName].where((e) => e != null && e.isNotEmpty).join(', ');
}

/// A business post: offer, event, auction or opportunity (`/listings`).
class Listing {
  const Listing({
    required this.id,
    required this.kind,
    required this.title,
    this.businessId,
    this.slug,
    this.description,
    this.status,
    this.categoryId,
    this.startsAt,
    this.endsAt,
    this.visibleUntil,
    this.details = const {},
    this.media = const [],
    this.business,
  });

  final String id;
  final ListingKind kind;
  final String title;
  final String? businessId;
  final String? slug;
  final String? description;
  final String? status;
  final String? categoryId;
  final DateTime? startsAt;
  final DateTime? endsAt;
  final DateTime? visibleUntil;
  final Map<String, dynamic> details;
  final List<ListingMedia> media;
  final ListingBusiness? business;

  String? get firstImage => media.isEmpty ? null : media.first.url;

  factory Listing.fromJson(Map<String, dynamic> j) {
    String? s(String k) {
      final v = j[k];
      return v is String && v.trim().isNotEmpty ? v : null;
    }

    DateTime? d(String k) {
      final v = j[k];
      return v is String ? DateTime.tryParse(v) : null;
    }

    final mediaRaw = j['media'] is List ? j['media'] as List : const [];
    final media = [
      for (final m in mediaRaw.whereType<Map>())
        if (m['url'] is String && (m['url'] as String).isNotEmpty)
          (sort: (m['sortOrder'] as num?)?.toInt() ?? 0, m: m),
    ]..sort((a, b) => a.sort.compareTo(b.sort));
    ListingBusiness? business;
    if (j['business'] is Map) {
      final b = Map<String, dynamic>.from(j['business'] as Map);
      final loc = b['location'] is Map
          ? Map<String, dynamic>.from(b['location'] as Map)
          : const <String, dynamic>{};
      business = ListingBusiness(
        id: '${b['id'] ?? ''}',
        name: '${b['name'] ?? ''}',
        slug: '${b['slug'] ?? ''}',
        cityName: loc['cityName'] as String?,
        area: loc['area'] as String?,
        countryCode: loc['countryCode'] as String?,
      );
    }
    return Listing(
      id: '${j['id'] ?? ''}',
      kind: ListingKind.parse(j['kind'] as String?) ?? ListingKind.offer,
      title: s('title') ?? '',
      businessId: s('businessId'),
      slug: s('slug'),
      description: s('description'),
      status: s('status'),
      categoryId: s('categoryId'),
      startsAt: d('startsAt'),
      endsAt: d('endsAt'),
      visibleUntil: d('visibleUntil'),
      details: j['details'] is Map ? Map<String, dynamic>.from(j['details'] as Map) : const {},
      media: [
        for (final e in media) ListingMedia(url: e.m['url'] as String, alt: e.m['alt'] as String?),
      ],
      business: business,
    );
  }
}

enum ListingSort {
  newest('newest', 'Newest'),
  endingSoon('endingSoon', 'Ending soon'),
  startsSoon('startsSoon', 'Starting soon');

  const ListingSort(this.value, this.label);
  final String value;
  final String label;
}

@immutable
class ListingQuery {
  const ListingQuery({
    required this.kind,
    this.q = '',
    this.sort = ListingSort.newest,
    this.categoryId,
    this.place = Place.worldwide,
  });

  final ListingKind kind;
  final String q;
  final ListingSort sort;
  final String? categoryId;
  final Place place;

  ListingQuery copyWith({
    ListingKind? kind,
    String? q,
    ListingSort? sort,
    Object? categoryId = _keep,
    Place? place,
  }) => ListingQuery(
    kind: kind ?? this.kind,
    q: q ?? this.q,
    sort: sort ?? this.sort,
    categoryId: identical(categoryId, _keep) ? this.categoryId : categoryId as String?,
    place: place ?? this.place,
  );

  static const Object _keep = Object();

  Map<String, dynamic> toParams({int page = 1, int limit = 20}) => {
    'page': page,
    'limit': limit,
    'kind': kind.value,
    if (q.trim().isNotEmpty) 'q': q.trim(),
    'sort': sort.value,
    'categoryId': categoryId,
    ...place.listingParams,
  };

  @override
  bool operator ==(Object other) =>
      other is ListingQuery &&
      other.kind == kind &&
      other.q == q &&
      other.sort == sort &&
      other.categoryId == categoryId &&
      other.place == place;

  @override
  int get hashCode => Object.hash(kind, q, sort, categoryId, place);
}
