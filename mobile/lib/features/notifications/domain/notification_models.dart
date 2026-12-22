/// Notification categories (contract 3.1 / 3.12).
enum NotificationCategory {
  account,
  security,
  reviews,
  reports,
  appeals,
  support,
  business,
  listings,
  marketing,
  system;

  static NotificationCategory fromApi(String? v) => switch (v) {
    'ACCOUNT' => account,
    'SECURITY' => security,
    'REVIEWS' => reviews,
    'REPORTS' => reports,
    'APPEALS' => appeals,
    'SUPPORT' => support,
    'BUSINESS' => business,
    'LISTINGS' => listings,
    'MARKETING' => marketing,
    _ => system,
  };

  String get apiName => name.toUpperCase();

  String get label => switch (this) {
    account => 'Account',
    security => 'Security',
    reviews => 'Reviews',
    reports => 'Reports',
    appeals => 'Appeals',
    support => 'Support',
    business => 'Business activity',
    listings => 'Posts',
    marketing => 'Offers and news',
    system => 'System',
  };
}

/// One row of `GET /notifications`.
class AppNotification {
  const AppNotification({
    required this.id,
    required this.category,
    required this.title,
    required this.body,
    required this.read,
    required this.createdAt,
    this.href,
  });

  final String id;
  final NotificationCategory category;
  final String title;
  final String body;

  /// A WEBSITE path (`/account/reviews`). Map it with `nativeRouteForHref`.
  final String? href;
  final bool read;
  final DateTime? createdAt;

  factory AppNotification.fromJson(Map<String, dynamic> j) => AppNotification(
    id: '${j['id']}',
    category: NotificationCategory.fromApi(j['category'] as String?),
    title: (j['title'] as String?) ?? '',
    body: (j['body'] as String?) ?? '',
    href: (j['href'] as String?)?.trim().isEmpty ?? true ? null : (j['href'] as String).trim(),
    read: j['read'] == true,
    createdAt: j['createdAt'] is String ? DateTime.tryParse(j['createdAt'] as String) : null,
  );

  AppNotification asRead() => AppNotification(
    id: id,
    category: category,
    title: title,
    body: body,
    href: href,
    read: true,
    createdAt: createdAt,
  );
}
