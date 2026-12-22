import 'package:flutter/foundation.dart';

import '../../maps/domain/place.dart';

/// How a business can be reached from a card (only what it has).
class BusinessContact {
  const BusinessContact({this.phone, this.whatsapp, this.email});
  final String? phone;
  final String? whatsapp;
  final String? email;

  bool get isEmpty => (phone ?? '').isEmpty && (whatsapp ?? '').isEmpty && (email ?? '').isEmpty;

  factory BusinessContact.fromJson(Map<String, dynamic> j) {
    String? s(String k) {
      final v = j[k];
      return v is String && v.trim().isNotEmpty ? v.trim() : null;
    }

    return BusinessContact(phone: s('phone'), whatsapp: s('whatsapp'), email: s('email'));
  }
}

enum ResultGroup { nearby, alsoAvailable }

/// One card in `GET /search`.
class BusinessSummary {
  const BusinessSummary({
    required this.id,
    required this.slug,
    required this.name,
    this.tagline,
    this.categoryName,
    this.categoryId,
    this.area,
    this.cityName,
    this.countryCode,
    this.thumbnailUrl,
    this.ratingAverage,
    this.ratingCount = 0,
    this.priceRange,
    this.openNow,
    this.distanceKm,
    this.group,
    this.contact = const BusinessContact(),
  });

  final String id;
  final String slug;
  final String name;
  final String? tagline;
  final String? categoryName;
  final String? categoryId;
  final String? area;
  final String? cityName;
  final String? countryCode;
  final String? thumbnailUrl;
  final double? ratingAverage;
  final int ratingCount;
  final String? priceRange;
  final bool? openNow;
  final double? distanceKm;
  final ResultGroup? group;
  final BusinessContact contact;

  /// `Area, City` (either may be missing).
  String get placeLine =>
      [area, cityName].where((e) => e != null && e.trim().isNotEmpty).join(', ');

  factory BusinessSummary.fromJson(Map<String, dynamic> j) {
    String? s(String k) {
      final v = j[k];
      return v is String && v.trim().isNotEmpty ? v : null;
    }

    return BusinessSummary(
      id: '${j['id'] ?? ''}',
      slug: s('slug') ?? '',
      name: s('name') ?? '',
      tagline: s('tagline'),
      categoryName: s('categoryName'),
      categoryId: s('categoryId'),
      area: s('area'),
      cityName: s('cityName'),
      countryCode: s('countryCode'),
      thumbnailUrl: s('thumbnailUrl'),
      ratingAverage: (j['ratingAverage'] as num?)?.toDouble(),
      ratingCount: (j['ratingCount'] as num?)?.toInt() ?? 0,
      priceRange: s('priceRange'),
      openNow: j['openNow'] as bool?,
      distanceKm: (j['distanceKm'] as num?)?.toDouble(),
      group: switch (j['group']) {
        'NEARBY' => ResultGroup.nearby,
        'ALSO_AVAILABLE' => ResultGroup.alsoAvailable,
        _ => null,
      },
      contact: j['contact'] is Map
          ? BusinessContact.fromJson(Map<String, dynamic>.from(j['contact'] as Map))
          : const BusinessContact(),
    );
  }
}

/// `meta.facets`.
class SearchFacets {
  const SearchFacets({
    this.priceRange = const {},
    this.amenities = const {},
    this.workModes = const {},
    this.sellsTo = const {},
    this.experience = const {},
    this.openNow = 0,
  });

  final Map<String, int> priceRange;
  final Map<String, int> amenities;
  final Map<String, int> workModes;
  final Map<String, int> sellsTo;
  final Map<String, int> experience;
  final int openNow;

  factory SearchFacets.fromJson(Object? raw) {
    if (raw is! Map) return const SearchFacets();
    Map<String, int> counts(Object? v) => v is Map
        ? {for (final e in v.entries) '${e.key}': (e.value as num?)?.toInt() ?? 0}
        : const {};
    return SearchFacets(
      priceRange: counts(raw['priceRange']),
      amenities: counts(raw['amenities']),
      workModes: counts(raw['workModes']),
      sellsTo: counts(raw['sellsTo']),
      experience: counts(raw['experience']),
      openNow: (raw['openNow'] as num?)?.toInt() ?? 0,
    );
  }
}

/// `meta` extras of a search page.
class SearchMeta {
  const SearchMeta({this.facets, this.didYouMean, this.corrected});
  final SearchFacets? facets;
  final String? didYouMean;
  final String? corrected;

  factory SearchMeta.from(Map<String, dynamic> meta) {
    String? s(String k) {
      final v = meta[k];
      return v is String && v.trim().isNotEmpty ? v : null;
    }

    return SearchMeta(
      facets: meta['facets'] == null ? null : SearchFacets.fromJson(meta['facets']),
      didYouMean: s('didYouMean'),
      corrected: s('corrected'),
    );
  }
}

enum SearchSort {
  relevance('relevance', 'Recommended'),
  nearest('nearest', 'Nearest'),
  rating('rating', 'Highest rated'),
  reviews('reviews', 'Most reviewed'),
  newest('newest', 'Newest'),
  fastest('fastest', 'Replies fastest');

  const SearchSort(this.value, this.label);
  final String value;
  final String label;
}

/// Filters chosen in the sheet. Part of the query state.
@immutable
class SearchFilters {
  const SearchFilters({
    this.categoryId,
    this.categoryName,
    this.priceRange = const [],
    this.openNow = false,
    this.onlineNow = false,
    this.amenities = const [],
    this.workModes = const [],
    this.sellsTo = const [],
    this.experience,
  });

  final String? categoryId;
  final String? categoryName;
  final List<String> priceRange;
  final bool openNow;
  final bool onlineNow;
  final List<String> amenities;
  final List<String> workModes;
  final List<String> sellsTo;
  final int? experience;

  static const none = SearchFilters();

  int get activeCount =>
      (categoryId != null ? 1 : 0) +
      priceRange.length +
      (openNow ? 1 : 0) +
      (onlineNow ? 1 : 0) +
      amenities.length +
      workModes.length +
      sellsTo.length +
      (experience != null ? 1 : 0);

  SearchFilters copyWith({
    Object? categoryId = _keep,
    Object? categoryName = _keep,
    List<String>? priceRange,
    bool? openNow,
    bool? onlineNow,
    List<String>? amenities,
    List<String>? workModes,
    List<String>? sellsTo,
    Object? experience = _keep,
  }) => SearchFilters(
    categoryId: identical(categoryId, _keep) ? this.categoryId : categoryId as String?,
    categoryName: identical(categoryName, _keep) ? this.categoryName : categoryName as String?,
    priceRange: priceRange ?? this.priceRange,
    openNow: openNow ?? this.openNow,
    onlineNow: onlineNow ?? this.onlineNow,
    amenities: amenities ?? this.amenities,
    workModes: workModes ?? this.workModes,
    sellsTo: sellsTo ?? this.sellsTo,
    experience: identical(experience, _keep) ? this.experience : experience as int?,
  );

  static const Object _keep = Object();

  @override
  bool operator ==(Object other) =>
      other is SearchFilters &&
      other.categoryId == categoryId &&
      listEquals(other.priceRange, priceRange) &&
      other.openNow == openNow &&
      other.onlineNow == onlineNow &&
      listEquals(other.amenities, amenities) &&
      listEquals(other.workModes, workModes) &&
      listEquals(other.sellsTo, sellsTo) &&
      other.experience == experience;

  @override
  int get hashCode => Object.hash(
    categoryId,
    Object.hashAll(priceRange),
    openNow,
    onlineNow,
    Object.hashAll(amenities),
    Object.hashAll(workModes),
    Object.hashAll(sellsTo),
    experience,
  );
}

/// Everything that defines one result list (the provider family key).
@immutable
class SearchQuery {
  const SearchQuery({
    this.q = '',
    this.sort = SearchSort.relevance,
    this.filters = SearchFilters.none,
    this.place = Place.worldwide,
  });

  final String q;
  final SearchSort sort;
  final SearchFilters filters;
  final Place place;

  SearchQuery copyWith({String? q, SearchSort? sort, SearchFilters? filters, Place? place}) =>
      SearchQuery(
        q: q ?? this.q,
        sort: sort ?? this.sort,
        filters: filters ?? this.filters,
        place: place ?? this.place,
      );

  /// Query parameters for `GET /search`. Only documented fields.
  Map<String, dynamic> toParams({int page = 1, int limit = 20}) => {
    'page': page,
    'limit': limit,
    if (q.trim().isNotEmpty) 'q': q.trim(),
    'sort': sort.value,
    ...place.searchParams,
    'categoryId': filters.categoryId,
    if (filters.priceRange.isNotEmpty) 'priceRange': filters.priceRange,
    if (filters.openNow) 'openNow': true,
    if (filters.onlineNow) 'onlineNow': true,
    if (filters.amenities.isNotEmpty) 'amenities': filters.amenities,
    if (filters.workModes.isNotEmpty) 'workModes': filters.workModes,
    if (filters.sellsTo.isNotEmpty) 'sellsTo': filters.sellsTo,
    'experience': filters.experience,
  };

  @override
  bool operator ==(Object other) =>
      other is SearchQuery &&
      other.q == q &&
      other.sort == sort &&
      other.filters == filters &&
      other.place == place;

  @override
  int get hashCode => Object.hash(q, sort, filters, place);
}

/// "500+" cap for big result counts.
String resultCountText(int total) {
  final n = total > 500 ? '500+' : '$total';
  return total == 1 ? '1 business' : '$n businesses';
}
