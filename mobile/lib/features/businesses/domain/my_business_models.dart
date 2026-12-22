import 'business_models.dart';
import 'hours.dart';

/// Backend `BusinessStatus` enum, mapped exactly (unknown values keep raw).
String businessStatusLabel(String? status) => switch (status) {
  'LIVE' => 'Live',
  'PENDING' => 'Pending review',
  'DRAFT' => 'Draft',
  'DEACTIVATED' => 'Deactivated',
  'SUSPENDED' => 'Suspended',
  'DORMANT' => 'Dormant',
  'REJECTED' => 'Rejected',
  'DELETED' => 'Deleted',
  final s? when s.isNotEmpty => s,
  _ => 'Unknown',
};

/// Short explanation shown under the status when the page is not public.
String? businessStatusHint(String? status) => switch (status) {
  'PENDING' => 'Our team is reviewing your listing. It goes live once approved.',
  'DRAFT' => 'Finish and submit your listing on the website to publish it.',
  'DEACTIVATED' => 'Your listing is hidden. Reactivate it on the website.',
  'SUSPENDED' => 'Your listing was suspended. See the website for details and to appeal.',
  'DORMANT' => 'Your listing is dormant and not shown publicly.',
  'REJECTED' => 'Your listing was rejected. Edit it on the website and resubmit.',
  'DELETED' => 'This listing was deleted.',
  _ => null,
};

/// Owner view of `GET /businesses/mine` (raw business record + `myRole`).
class MyBusiness {
  const MyBusiness({
    required this.id,
    required this.slug,
    required this.name,
    required this.status,
    this.code,
    this.tagline,
    this.plan = 'FREE',
    this.myRole,
    this.categoryName,
    this.ratingAverage,
    this.ratingCount = 0,
    this.contactPhone,
    this.contactEmail,
    this.whatsapp,
    this.website,
    this.location = const BusinessLocation(),
    this.hours,
    this.media = const [],
    this.rejectedReason,
    this.suspendedReason,
  });

  final String id;
  final String slug;
  final String name;
  final String status;
  final String? code;
  final String? tagline;
  final String plan;
  final String? myRole;
  final String? categoryName;
  final double? ratingAverage;
  final int ratingCount;
  final String? contactPhone;
  final String? contactEmail;
  final String? whatsapp;
  final String? website;
  final BusinessLocation location;
  final OpeningHours? hours;
  final List<BusinessMedia> media;
  final String? rejectedReason;
  final String? suspendedReason;

  bool get isLive => status == 'LIVE';
  bool get isPaid => plan == 'PAID';

  String? _first(String kind) => media.where((m) => m.kind == kind).map((m) => m.url).firstOrNull;
  String? get logoUrl => _first('LOGO');
  String? get coverUrl => _first('COVER');

  /// Public location: `Area, City` (the street is never shown here).
  String get locationLine =>
      [location.area, location.cityName].where((e) => e != null && e.isNotEmpty).join(', ');

  String? get roleLabel => switch (myRole) {
    'OWNER' => 'Owner',
    'MANAGER' => 'Manager',
    'STAFF' => 'Staff',
    final r? when r.isNotEmpty => r,
    _ => null,
  };

  factory MyBusiness.fromJson(Map<String, dynamic> j) {
    String? s(String k) {
      final v = j[k];
      return v is String && v.trim().isNotEmpty ? v.trim() : null;
    }

    final cat = j['category'];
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
    return MyBusiness(
      id: '${j['id'] ?? ''}',
      slug: s('slug') ?? '',
      name: s('name') ?? '',
      status: s('status') ?? '',
      code: s('code'),
      tagline: s('tagline'),
      plan: s('plan') ?? 'FREE',
      myRole: s('myRole'),
      categoryName: cat is Map && cat['name'] is String ? cat['name'] as String : null,
      ratingAverage: (j['ratingAverage'] as num?)?.toDouble(),
      ratingCount: (j['ratingCount'] as num?)?.toInt() ?? 0,
      contactPhone: s('contactPhone'),
      contactEmail: s('contactEmail'),
      whatsapp: s('whatsapp'),
      website: s('website'),
      location: j['location'] is Map
          ? BusinessLocation.fromJson(Map<String, dynamic>.from(j['location'] as Map))
          : const BusinessLocation(),
      hours: OpeningHours.fromRows(j['hours']),
      media: media,
      rejectedReason: s('rejectedReason'),
      suspendedReason: s('suspendedReason'),
    );
  }
}

/// `GET /businesses/:id/stats`. Fields the API omits stay null.
class BusinessStats {
  const BusinessStats({
    required this.window,
    this.views,
    this.visitors,
    this.saves,
    this.shares,
    this.contacts,
    this.responseMedianMinutes,
    this.responseRate,
    this.responseLeads,
  });

  final String window;
  final int? views;
  final int? visitors;
  final int? saves;
  final int? shares;
  final int? contacts;
  final num? responseMedianMinutes;
  final num? responseRate;
  final int? responseLeads;

  factory BusinessStats.fromJson(Map<String, dynamic> j) {
    int? i(String k) => (j[k] as num?)?.toInt();
    final r = j['response'] is Map ? j['response'] as Map : const {};
    return BusinessStats(
      window: '${j['window'] ?? ''}',
      views: i('views'),
      visitors: i('visitors'),
      saves: i('saves'),
      shares: i('shares'),
      contacts: i('contacts'),
      responseMedianMinutes: r['medianMinutes'] as num?,
      responseRate: r['rate'] as num?,
      responseLeads: (r['leads'] as num?)?.toInt(),
    );
  }
}

const statsWindows = <(String, String)>[('7d', '7 days'), ('30d', '30 days'), ('all', 'All time')];
