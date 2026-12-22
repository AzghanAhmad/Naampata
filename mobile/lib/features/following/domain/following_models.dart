import '../../saved/domain/saved_models.dart';

/// `GET /engagement/following` row.
class FollowedBusiness {
  const FollowedBusiness({
    required this.id,
    required this.name,
    this.category = '',
    this.city = '',
    this.href = '',
    this.logoUrl,
  });

  final String id;
  final String name;
  final String category;
  final String city;
  final String href;
  final String? logoUrl;

  String get subtitle => [category, city].where((e) => e.isNotEmpty).join(' · ');

  String? get route {
    final slug = slugFromHref(href);
    return slug == null ? null : '/business/$slug';
  }

  factory FollowedBusiness.fromJson(Map<String, dynamic> j) => FollowedBusiness(
    id: '${j['id']}',
    name: '${j['listingName'] ?? j['name'] ?? ''}',
    category: '${j['category'] ?? ''}',
    city: '${j['city'] ?? ''}',
    href: '${j['href'] ?? ''}',
    logoUrl: j['logoUrl'] as String?,
  );
}
