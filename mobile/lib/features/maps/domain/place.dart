/// A place the viewer is looking at: Worldwide > country > region > city.
enum PlaceKind { worldwide, country, region, city }

class Place {
  const Place({
    required this.kind,
    this.countryCode,
    this.countryName,
    this.regionId,
    this.regionName,
    this.cityId,
    this.cityName,
    this.latitude,
    this.longitude,
    this.timeZone,
  });

  static const worldwide = Place(kind: PlaceKind.worldwide);

  factory Place.country(String code, String name) =>
      Place(kind: PlaceKind.country, countryCode: code, countryName: name);

  factory Place.region({
    required String countryCode,
    String? countryName,
    required String regionId,
    required String regionName,
  }) => Place(
    kind: PlaceKind.region,
    countryCode: countryCode,
    countryName: countryName,
    regionId: regionId,
    regionName: regionName,
  );

  final PlaceKind kind;
  final String? countryCode;
  final String? countryName;
  final String? regionId;
  final String? regionName;
  final String? cityId;
  final String? cityName;
  final double? latitude;
  final double? longitude;
  final String? timeZone;

  bool get isWorldwide => kind == PlaceKind.worldwide;

  /// City: `Lahore, Punjab`; region: `Punjab`; country: `All of Pakistan`;
  /// Worldwide: `Worldwide`.
  String get label => switch (kind) {
    PlaceKind.worldwide => 'Worldwide',
    PlaceKind.country => 'All of ${countryName ?? countryCode ?? 'this country'}',
    PlaceKind.region => regionName ?? countryName ?? 'This region',
    PlaceKind.city => [cityName, regionName].where((e) => e != null && e.isNotEmpty).join(', '),
  };

  /// Short name used in "Viewing X", "No live content in X yet", "Widen to X".
  String get shortName => switch (kind) {
    PlaceKind.worldwide => 'Worldwide',
    PlaceKind.country => countryName ?? countryCode ?? 'this country',
    PlaceKind.region => regionName ?? 'this region',
    PlaceKind.city => cityName ?? 'this city',
  };

  /// The next wider place: city -> its region -> its country -> Worldwide.
  /// A city without a region goes straight to its country. Worldwide: null.
  Place? get wider {
    switch (kind) {
      case PlaceKind.worldwide:
        return null;
      case PlaceKind.country:
        return worldwide;
      case PlaceKind.region:
        return countryCode == null
            ? worldwide
            : Place.country(countryCode!, countryName ?? countryCode!);
      case PlaceKind.city:
        if (regionId != null && regionId!.isNotEmpty) {
          return Place.region(
            countryCode: countryCode ?? '',
            countryName: countryName,
            regionId: regionId!,
            regionName: regionName ?? '',
          );
        }
        if (countryCode == null) return worldwide;
        return Place.country(countryCode!, countryName ?? countryCode!);
    }
  }

  /// Query parameters for `/search` (city centre lat/lng for nearby/nearest).
  Map<String, dynamic> get searchParams => switch (kind) {
    PlaceKind.worldwide => const {},
    PlaceKind.country => {'countryCode': countryCode},
    PlaceKind.region => {'countryCode': countryCode, 'regionId': regionId},
    PlaceKind.city => {
      'countryCode': countryCode,
      'cityId': cityId,
      'lat': latitude,
      'lng': longitude,
    },
  };

  /// Query parameters for `/listings` (no lat/lng there).
  Map<String, dynamic> get listingParams => switch (kind) {
    PlaceKind.worldwide => const {},
    PlaceKind.country => {'countryCode': countryCode},
    PlaceKind.region => {'countryCode': countryCode, 'regionId': regionId},
    PlaceKind.city => {'countryCode': countryCode, 'cityId': cityId},
  };

  Map<String, dynamic> toJson() => {
    'kind': kind.name,
    'countryCode': countryCode,
    'countryName': countryName,
    'regionId': regionId,
    'regionName': regionName,
    'cityId': cityId,
    'cityName': cityName,
    'latitude': latitude,
    'longitude': longitude,
    'timeZone': timeZone,
  };

  /// Returns null for unreadable or incomplete stored values.
  static Place? tryFromJson(Map<String, dynamic>? j) {
    if (j == null) return null;
    final kind = PlaceKind.values.where((e) => e.name == j['kind']).firstOrNull;
    if (kind == null) return null;
    String? s(String k) => j[k] is String && (j[k] as String).isNotEmpty ? j[k] as String : null;
    double? d(String k) => (j[k] as num?)?.toDouble();
    final p = Place(
      kind: kind,
      countryCode: s('countryCode'),
      countryName: s('countryName'),
      regionId: s('regionId'),
      regionName: s('regionName'),
      cityId: s('cityId'),
      cityName: s('cityName'),
      latitude: d('latitude'),
      longitude: d('longitude'),
      timeZone: s('timeZone'),
    );
    final ok = switch (kind) {
      PlaceKind.worldwide => true,
      PlaceKind.country => p.countryCode != null,
      PlaceKind.region => p.countryCode != null && p.regionId != null,
      PlaceKind.city => p.countryCode != null && p.cityId != null,
    };
    return ok ? p : null;
  }

  @override
  bool operator ==(Object other) =>
      other is Place &&
      other.kind == kind &&
      other.countryCode == countryCode &&
      other.regionId == regionId &&
      other.cityId == cityId;

  @override
  int get hashCode => Object.hash(kind, countryCode, regionId, cityId);

  @override
  String toString() => 'Place($label)';
}

class Country {
  const Country({required this.code, required this.name});
  final String code;
  final String name;
  factory Country.fromJson(Map<String, dynamic> j) =>
      Country(code: '${j['code'] ?? ''}', name: '${j['name'] ?? ''}');
}

class Region {
  const Region({required this.id, required this.name});
  final String id;
  final String name;
  factory Region.fromJson(Map<String, dynamic> j) =>
      Region(id: '${j['id'] ?? ''}', name: '${j['name'] ?? ''}');
}

class City {
  const City({
    required this.id,
    required this.countryCode,
    required this.name,
    this.regionId,
    this.regionName,
    this.latitude,
    this.longitude,
    this.timeZone,
  });

  final String id;
  final String countryCode;
  final String name;
  final String? regionId;
  final String? regionName;
  final double? latitude;
  final double? longitude;
  final String? timeZone;

  factory City.fromJson(Map<String, dynamic> j) {
    final region = j['region'] is Map ? Map<String, dynamic>.from(j['region'] as Map) : null;
    return City(
      id: '${j['id'] ?? ''}',
      countryCode: '${j['countryCode'] ?? ''}',
      name: '${j['name'] ?? ''}',
      regionId: (j['regionId'] ?? region?['id']) as String?,
      regionName: region?['name'] as String?,
      latitude: (j['latitude'] as num?)?.toDouble(),
      longitude: (j['longitude'] as num?)?.toDouble(),
      timeZone: j['timeZone'] as String?,
    );
  }

  /// `Lahore, Punjab` (or just the name without a region).
  String get rowLabel => regionName == null || regionName!.isEmpty ? name : '$name, $regionName';

  Place toPlace({String? countryName}) => Place(
    kind: PlaceKind.city,
    countryCode: countryCode,
    countryName: countryName,
    regionId: regionId,
    regionName: regionName,
    cityId: id,
    cityName: name,
    latitude: latitude,
    longitude: longitude,
    timeZone: timeZone,
  );
}
