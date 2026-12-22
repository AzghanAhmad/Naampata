import '../../../shared/extensions/formatting.dart';

enum RequestScope {
  local('LOCAL'),
  national('NATIONAL'),
  international('INTERNATIONAL');

  const RequestScope(this.api);
  final String api;

  static RequestScope? parse(Object? v) {
    for (final s in values) {
      if (s.api == '$v'.toUpperCase()) return s;
    }
    return null;
  }

  String get badge => switch (this) {
    local => 'Local',
    national => 'National',
    international => 'Worldwide',
  };
}

/// Live / Closed / Expired, derived like the web (`requests.service.ts`).
enum RequestState {
  live('Live'),
  closed('Closed'),
  expired('Expired');

  const RequestState(this.label);
  final String label;
}

/// Requests live 7 days when the API sends no `expiresAt`.
const Duration kRequestLife = Duration(days: 7);

class ConsumerRequest {
  const ConsumerRequest({
    required this.id,
    required this.title,
    required this.description,
    required this.status,
    required this.createdAt,
    this.categoryIds = const [],
    this.cityIds = const [],
    this.countryCode,
    this.scope,
    this.radiusKm,
    this.budget,
    this.matchedCount = 0,
    this.responseCount = 0,
    this.expiresAt,
    this.photos = const [],
    this.editedAt,
  });

  final String id;
  final String title;
  final String description;

  /// `OPEN` or `CLOSED`.
  final String status;
  final DateTime createdAt;
  final List<String> categoryIds;
  final List<String> cityIds;
  final String? countryCode;
  final RequestScope? scope;
  final int? radiusKm;
  final String? budget;
  final int matchedCount;
  final int responseCount;
  final DateTime? expiresAt;
  final List<String> photos;
  final DateTime? editedAt;

  DateTime get effectiveExpiry => expiresAt ?? createdAt.add(kRequestLife);

  RequestScope get effectiveScope =>
      scope ??
      (cityIds.isNotEmpty
          ? RequestScope.local
          : (countryCode != null ? RequestScope.national : RequestScope.international));

  RequestState stateAt(DateTime now) {
    if (status.toUpperCase() == 'CLOSED') return RequestState.closed;
    return effectiveExpiry.isAfter(now) ? RequestState.live : RequestState.expired;
  }

  /// "Sent to 3 businesses · 2 businesses responded · Expires in 4 hours"
  /// (web `requests/page.tsx`: the expiry part only while Live).
  String summaryLine({DateTime? now}) {
    final at = now ?? DateTime.now();
    final parts = [
      'Sent to ${countLabel('business', matchedCount, plural: 'businesses')}',
      '${countLabel('business', responseCount, plural: 'businesses')} responded',
      if (stateAt(at) == RequestState.live) expiryText(effectiveExpiry, now: at),
    ];
    return parts.join(' · ');
  }

  factory ConsumerRequest.fromJson(Map<String, dynamic> j) {
    List<String> strings(Object? v) => [for (final e in (v as List?) ?? const []) '$e'];
    final cats = strings(j['categoryIds']);
    final cities = strings(j['cityIds']);
    return ConsumerRequest(
      id: '${j['id']}',
      title: '${j['title'] ?? ''}',
      description: '${j['description'] ?? ''}',
      status: '${j['status'] ?? 'OPEN'}',
      createdAt: DateTime.tryParse('${j['createdAt'] ?? ''}') ?? DateTime.now(),
      categoryIds: cats.isNotEmpty ? cats : [if (j['categoryId'] != null) '${j['categoryId']}'],
      cityIds: cities.isNotEmpty ? cities : [if (j['cityId'] != null) '${j['cityId']}'],
      countryCode: j['countryCode'] as String?,
      scope: RequestScope.parse(j['scope']),
      radiusKm: (j['radiusKm'] as num?)?.toInt(),
      budget: j['budget'] as String?,
      matchedCount: (j['matchedCount'] as num?)?.toInt() ?? 0,
      responseCount: (j['responseCount'] as num?)?.toInt() ?? 0,
      expiresAt: DateTime.tryParse('${j['expiresAt'] ?? ''}'),
      photos: strings(j['photos']),
      editedAt: DateTime.tryParse('${j['editedAt'] ?? ''}'),
    );
  }
}

/// `GET /categories` node.
class CategoryNode {
  const CategoryNode({required this.id, required this.name, this.children = const []});
  final String id;
  final String name;
  final List<CategoryNode> children;

  factory CategoryNode.fromJson(Map<String, dynamic> j) => CategoryNode(
    id: '${j['id']}',
    name: '${j['name'] ?? ''}',
    children: [
      for (final c in (j['children'] as List?) ?? const [])
        if (c is Map) CategoryNode.fromJson(Map<String, dynamic>.from(c)),
    ],
  );
}

class Country {
  const Country({required this.code, required this.name});
  final String code;
  final String name;
  factory Country.fromJson(Map<String, dynamic> j) =>
      Country(code: '${j['code']}', name: '${j['name'] ?? j['code']}');
}

class CityRef {
  const CityRef({required this.id, required this.name, this.region});
  final String id;
  final String name;
  final String? region;

  factory CityRef.fromJson(Map<String, dynamic> j) {
    final r = j['region'];
    return CityRef(
      id: '${j['id']}',
      name: '${j['name'] ?? ''}',
      region: r is Map ? r['name'] as String? : null,
    );
  }
}

/// Where the request goes. Pure value, easy to test.
class PlaceSelection {
  const PlaceSelection({
    this.scope = RequestScope.local,
    this.countryCode,
    this.cities = const [],
    this.radiusKm = 10,
  });

  final RequestScope scope;
  final String? countryCode;
  final List<CityRef> cities;
  final int radiusKm;

  PlaceSelection copyWith({
    RequestScope? scope,
    String? countryCode,
    bool clearCountry = false,
    List<CityRef>? cities,
    int? radiusKm,
  }) => PlaceSelection(
    scope: scope ?? this.scope,
    countryCode: clearCountry ? null : (countryCode ?? this.countryCode),
    cities: cities ?? this.cities,
    radiusKm: radiusKm ?? this.radiusKm,
  );
}

/// Form rules (API limits; the server stays authoritative).
abstract final class RequestValidation {
  static const titleMin = 5, titleMax = 120;
  static const descMin = 10, descMax = 2000;
  static const budgetMax = 100;
  static const maxCategories = 3, maxCities = 3, maxPhotos = 3;
  static final _link = RegExp(r'(https?://|www\.)\S+', caseSensitive: false);

  static String? title(String? v) {
    final t = (v ?? '').trim();
    if (t.length < titleMin) {
      return 'Give your Request a short title, at least $titleMin characters.';
    }
    if (t.length > titleMax) return 'Use at most $titleMax characters.';
    if (_link.hasMatch(t)) return "Requests can't contain links.";
    return null;
  }

  static String? description(String? v) {
    final t = (v ?? '').trim();
    if (t.length < descMin) return 'Add a little more detail, at least $descMin characters.';
    if (t.length > descMax) return 'Use at most $descMax characters.';
    if (_link.hasMatch(t)) return "Requests can't contain links.";
    return null;
  }

  static String? budget(String? v) =>
      (v ?? '').length > budgetMax ? 'Use at most $budgetMax characters.' : null;

  static String? categories(List<String> ids) {
    if (ids.isEmpty) return 'Select 1 to $maxCategories categories.';
    if (ids.length > maxCategories) return 'You can choose up to $maxCategories categories.';
    return null;
  }

  static String? place(PlaceSelection p) {
    switch (p.scope) {
      case RequestScope.local:
        if (p.cities.isEmpty) return 'Tell us where you need it. Choose up to $maxCities cities.';
        if (p.cities.length > maxCities) return 'You can choose up to $maxCities cities.';
        return null;
      case RequestScope.national:
        return (p.countryCode ?? '').isEmpty ? 'Choose a country.' : null;
      case RequestScope.international:
        return null;
    }
  }
}
