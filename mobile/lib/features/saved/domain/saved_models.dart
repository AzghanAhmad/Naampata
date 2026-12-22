/// `GET /engagement/saved` row (business or listing card).
enum SavedType { business, listing }

class SavedItem {
  const SavedItem({
    required this.id,
    required this.type,
    required this.title,
    this.subtitle = '',
    this.href = '',
    this.imageUrl,
    this.kind,
    this.unavailable = false,
  });

  final String id;
  final SavedType type;
  final String title;
  final String subtitle;

  /// Web path (`/pk/lahore/cafe-x` or `/offers/<id>`); empty when unavailable.
  final String href;
  final String? imageUrl;
  final String? kind;
  final bool unavailable;

  bool get isBusiness => type == SavedType.business;

  /// Native route to open this item, or null when it is gone.
  String? get route {
    if (unavailable) return null;
    if (isBusiness) {
      final slug = slugFromHref(href);
      return slug == null ? null : '/business/$slug';
    }
    return '/listing/$id';
  }

  factory SavedItem.fromJson(Map<String, dynamic> j) => SavedItem(
    id: '${j['id']}',
    type: '${j['type']}'.toUpperCase() == 'LISTING' ? SavedType.listing : SavedType.business,
    title: '${j['title'] ?? ''}',
    subtitle: '${j['subtitle'] ?? ''}',
    href: '${j['href'] ?? ''}',
    imageUrl: j['imageUrl'] as String?,
    kind: j['kind'] as String?,
    unavailable: j['unavailable'] == true,
  );
}

/// Last non-empty path segment of a web path.
String? slugFromHref(String href) {
  final segs = Uri.tryParse(href)?.pathSegments.where((s) => s.isNotEmpty);
  return (segs == null || segs.isEmpty) ? null : segs.last;
}
