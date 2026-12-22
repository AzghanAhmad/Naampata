import 'hours.dart';

class BusinessCategory {
  const BusinessCategory({required this.id, required this.name, this.parentId});
  final String id;
  final String name;
  final String? parentId;
}

class BusinessMedia {
  const BusinessMedia({required this.kind, required this.url, this.alt, this.sortOrder = 0});
  final String kind;
  final String url;
  final String? alt;
  final int sortOrder;
}

class BusinessLocation {
  const BusinessLocation({
    this.countryCode,
    this.cityId,
    this.cityName,
    this.area,
    this.street,
    this.landmark,
    this.latitude,
    this.longitude,
    this.showStreetPublicly,
  });

  final String? countryCode;
  final String? cityId;
  final String? cityName;
  final String? area;
  final String? street;
  final String? landmark;
  final double? latitude;
  final double? longitude;

  /// Only present on owner payloads; an explicit `false` hides the street.
  final bool? showStreetPublicly;

  factory BusinessLocation.fromJson(Map<String, dynamic> j) {
    String? s(String k) {
      final v = j[k];
      return v is String && v.trim().isNotEmpty ? v.trim() : null;
    }

    return BusinessLocation(
      countryCode: s('countryCode'),
      cityId: s('cityId'),
      cityName: s('cityName'),
      area: s('area'),
      street: s('street'),
      landmark: s('landmark'),
      latitude: (j['latitude'] as num?)?.toDouble(),
      longitude: (j['longitude'] as num?)?.toDouble(),
      showStreetPublicly: j['showStreetPublicly'] as bool?,
    );
  }
}

/// `GET /businesses/by-slug/:slug` (LIVE only).
class BusinessDetail {
  const BusinessDetail({
    required this.id,
    required this.slug,
    required this.name,
    this.publicPath,
    this.tagline,
    this.description,
    this.category,
    this.contactEmail,
    this.contactPhone,
    this.whatsapp,
    this.website,
    this.languages = const [],
    this.products = const [],
    this.priceRange,
    this.yearEstablished,
    this.operatingModes = const [],
    this.serviceArea = const {},
    this.ratingAverage,
    this.ratingCount = 0,
    this.fastResponse = false,
    this.location = const BusinessLocation(),
    this.hours,
    this.media = const [],
  });

  final String id;
  final String slug;
  final String name;
  final String? publicPath;
  final String? tagline;
  final String? description;
  final BusinessCategory? category;
  final String? contactEmail;
  final String? contactPhone;
  final String? whatsapp;
  final String? website;
  final List<String> languages;
  final List<String> products;
  final String? priceRange;
  final int? yearEstablished;
  final List<String> operatingModes;
  final Map<String, dynamic> serviceArea;
  final double? ratingAverage;
  final int ratingCount;
  final bool fastResponse;
  final BusinessLocation location;
  final OpeningHours? hours;
  final List<BusinessMedia> media;

  String? get logoUrl => _firstOf('LOGO');
  String? get coverUrl => _firstOf('COVER');
  List<String> get gallery => [for (final m in media.where((m) => m.kind == 'GALLERY')) m.url];

  String? _firstOf(String kind) => media.where((m) => m.kind == kind).map((m) => m.url).firstOrNull;

  /// A home-based business shows area + city only; no street, no pin.
  bool get isHomeBased => operatingModes.contains('HOME_BASED');

  bool get hidesStreet => isHomeBased || location.showStreetPublicly == false;

  /// Coordinates may be shown on a map only for a non-home-based listing
  /// that is not online only.
  bool get canShowPin =>
      !hidesStreet &&
      location.latitude != null &&
      location.longitude != null &&
      !(operatingModes.isNotEmpty && operatingModes.every((m) => m == 'ONLINE'));

  /// `street, area, city, country`, or `area, city, country` when private.
  /// A plus code is never part of it.
  String addressLine({String? countryName}) {
    final l = location;
    final parts = hidesStreet
        ? [l.area, l.cityName, countryName]
        : [l.street, l.area, l.cityName, countryName];
    return parts.where((e) => e != null && e.trim().isNotEmpty).join(', ');
  }

  /// `Area, City` for the header.
  String get areaCity =>
      [location.area, location.cityName].where((e) => e != null && e.isNotEmpty).join(', ');

  /// Words for what the business serves, from `serviceArea`; null if unknown.
  String? get servesText {
    final sa = serviceArea;
    String? s(String k) =>
        sa[k] is String && (sa[k] as String).trim().isNotEmpty ? sa[k] as String : null;
    switch (sa['kind']) {
      case 'CITY':
        return s('cityName') ?? location.cityName;
      case 'REGIONAL':
        return s('regionName');
      case 'NATIONAL':
        return s('countryName');
      case 'INTERNATIONAL':
        final c = sa['countries'];
        if (c == 'WORLDWIDE') return 'Worldwide';
        if (c is List && c.isNotEmpty) return c.join(', ');
        return null;
    }
    return null;
  }

  /// `Based in Lahore · Lahore · On-site at the customer`.
  String truthLine() {
    final how = <String>[];
    final extras = serviceArea['extras'];
    final decl = extras is Map ? extras['serviceDeclaration'] : null;
    if (decl is List) {
      for (final d in decl) {
        how.add(switch (d) {
          'ON_SITE' => 'On-site at the customer',
          'DELIVERY' => 'Delivery',
          'ONLINE' => 'Online',
          _ => '',
        });
      }
    }
    return [
      if (location.cityName != null) 'Based in ${location.cityName}',
      ?servesText,
      ...how.where((e) => e.isNotEmpty),
    ].join(' · ');
  }

  factory BusinessDetail.fromJson(Map<String, dynamic> j) {
    String? s(String k) {
      final v = j[k];
      return v is String && v.trim().isNotEmpty ? v.trim() : null;
    }

    List<String> strings(String k) => j[k] is List
        ? [
            for (final e in j[k] as List)
              if (e is String && e.trim().isNotEmpty) e.trim(),
          ]
        : const [];

    final cat = j['category'] is Map ? Map<String, dynamic>.from(j['category'] as Map) : null;
    final mediaRaw = j['media'] is List ? j['media'] as List : const [];
    final media = [
      for (final m in mediaRaw.whereType<Map>())
        if (m['url'] is String && (m['url'] as String).isNotEmpty)
          BusinessMedia(
            kind: '${m['kind'] ?? 'GALLERY'}',
            url: m['url'] as String,
            alt: m['alt'] as String?,
            sortOrder: (m['sortOrder'] as num?)?.toInt() ?? 0,
          ),
    ]..sort((a, b) => a.sortOrder.compareTo(b.sortOrder));
    return BusinessDetail(
      id: '${j['id'] ?? ''}',
      slug: s('slug') ?? '',
      name: s('name') ?? '',
      publicPath: s('publicPath'),
      tagline: s('tagline'),
      description: s('description'),
      category: cat == null
          ? null
          : BusinessCategory(
              id: '${cat['id'] ?? ''}',
              name: '${cat['name'] ?? ''}',
              parentId: cat['parentId'] as String?,
            ),
      contactEmail: s('contactEmail'),
      contactPhone: s('contactPhone'),
      whatsapp: s('whatsapp'),
      website: s('website'),
      languages: strings('languages'),
      products: strings('products'),
      priceRange: s('priceRange'),
      yearEstablished: (j['yearEstablished'] as num?)?.toInt(),
      operatingModes: strings('operatingModes'),
      serviceArea: j['serviceArea'] is Map
          ? Map<String, dynamic>.from(j['serviceArea'] as Map)
          : const {},
      ratingAverage: (j['ratingAverage'] as num?)?.toDouble(),
      ratingCount: (j['ratingCount'] as num?)?.toInt() ?? 0,
      fastResponse: j['fastResponse'] == true,
      location: j['location'] is Map
          ? BusinessLocation.fromJson(Map<String, dynamic>.from(j['location'] as Map))
          : const BusinessLocation(),
      hours: OpeningHours.fromRows(j['hours']),
      media: media,
    );
  }
}

/// `GET /engagement/businesses/:id`.
class EngagementState {
  const EngagementState({this.saved = false, this.following = false, this.ownsListing = false});
  final bool saved;
  final bool following;
  final bool ownsListing;

  factory EngagementState.fromJson(Object? j) => j is Map
      ? EngagementState(
          saved: j['saved'] == true,
          following: j['following'] == true,
          ownsListing: j['ownsListing'] == true,
        )
      : const EngagementState();
}

const phoneReportReasons = <(String, String)>[
  ('WRONG_NUMBER', 'Wrong number'),
  ('NOT_THIS_BUSINESS', 'Not this business'),
  ('SPAM_OR_SCAM', 'Spam or scam'),
  ('OTHER', 'Something else'),
];
