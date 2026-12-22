// Review models (`GET /reviews`, `/reviews/mine`, `/reviews/:id`).

enum ReviewStatus {
  checking,
  published,
  removed,
  deleted,
  unknown;

  static ReviewStatus parse(Object? v) => switch ('$v'.toUpperCase()) {
    'CHECKING' => checking,
    'PUBLISHED' => published,
    'REMOVED' => removed,
    'DELETED' => deleted,
    _ => unknown,
  };

  /// API value, used for the `status` query of `GET /reviews/mine`.
  String get api => name.toUpperCase();

  String get label => switch (this) {
    checking => 'Checking',
    published => 'Published',
    removed => 'Removed',
    deleted => 'Deleted',
    unknown => 'Unknown',
  };
}

enum ReviewSort {
  newest('newest', 'Newest'),
  highest('highest', 'Highest rated'),
  lowest('lowest', 'Lowest rated'),
  withPhotos('withPhotos', 'With photos');

  const ReviewSort(this.api, this.label);
  final String api;
  final String label;
}

/// `ReportReason` enum of the API (contract 3.13).
enum ReportReason {
  fakeOrMisleading('FAKE_OR_MISLEADING', 'Fake or misleading'),
  spam('SPAM', 'Spam'),
  scam('SCAM', 'Scam'),
  inappropriate('INAPPROPRIATE', 'Inappropriate'),
  copyright('COPYRIGHT', 'Copyright'),
  bannedOrRegulated('BANNED_OR_REGULATED', 'Banned or regulated'),
  deadOrUnsafeLink('DEAD_OR_UNSAFE_LINK', 'Dead or unsafe link'),
  childSafety('CHILD_SAFETY', 'Child safety'),
  other('OTHER', 'Something else');

  const ReportReason(this.api, this.label);
  final String api;
  final String label;
}

class ReviewPhoto {
  const ReviewPhoto({required this.id, required this.url});
  final String id;
  final String url;

  factory ReviewPhoto.fromJson(Map<String, dynamic> j) =>
      ReviewPhoto(id: '${j['id'] ?? ''}', url: '${j['url'] ?? ''}');
}

class ReviewReply {
  const ReviewReply({required this.id, required this.body, this.createdAt});
  final String id;
  final String body;
  final DateTime? createdAt;

  factory ReviewReply.fromJson(Map<String, dynamic> j) => ReviewReply(
    id: '${j['id'] ?? ''}',
    body: '${j['body'] ?? ''}',
    createdAt: DateTime.tryParse('${j['createdAt'] ?? ''}'),
  );
}

class Review {
  const Review({
    required this.id,
    required this.authorId,
    required this.authorName,
    required this.rating,
    required this.status,
    this.businessId,
    this.listingId,
    this.body,
    this.createdAt,
    this.editedAt,
    this.photos = const [],
    this.reply,
    this.helpfulCount = 0,
    this.markedHelpful = false,
    this.targetName,
    this.targetSlug,
  });

  final String id;
  final String authorId;
  final String authorName;
  final int rating;
  final ReviewStatus status;
  final String? businessId;
  final String? listingId;
  final String? body;
  final DateTime? createdAt;
  final DateTime? editedAt;
  final List<ReviewPhoto> photos;
  final ReviewReply? reply;
  final int helpfulCount;
  final bool markedHelpful;

  /// Business name, or listing title for a listing review.
  final String? targetName;
  final String? targetSlug;

  bool get isChecking => status == ReviewStatus.checking;
  bool get isListingReview => listingId != null && businessId == null;

  factory Review.fromJson(Map<String, dynamic> j) {
    Map<String, dynamic>? map(Object? v) => v is Map ? Map<String, dynamic>.from(v) : null;
    final author = map(j['author']);
    final business = map(j['business']);
    final listing = map(j['listing']);
    return Review(
      id: '${j['id']}',
      authorId: '${j['authorId'] ?? author?['id'] ?? ''}',
      authorName: '${author?['displayName'] ?? 'NAAMPATA member'}',
      rating: (j['rating'] as num?)?.toInt() ?? 0,
      status: ReviewStatus.parse(j['status']),
      businessId: j['businessId'] as String?,
      listingId: j['listingId'] as String?,
      body: j['body'] as String?,
      createdAt: DateTime.tryParse('${j['createdAt'] ?? ''}'),
      editedAt: DateTime.tryParse('${j['editedAt'] ?? ''}'),
      photos: [
        for (final p in (j['photos'] as List?) ?? const [])
          if (p is Map) ReviewPhoto.fromJson(Map<String, dynamic>.from(p)),
      ],
      reply: map(j['reply']) == null ? null : ReviewReply.fromJson(map(j['reply'])!),
      helpfulCount: (j['helpfulCount'] as num?)?.toInt() ?? 0,
      markedHelpful: j['markedHelpful'] == true,
      targetName: (business?['name'] ?? listing?['title']) as String?,
      targetSlug: (business?['slug'] ?? listing?['slug']) as String?,
    );
  }

  Review copyWith({int? helpfulCount, bool? markedHelpful}) => Review(
    id: id,
    authorId: authorId,
    authorName: authorName,
    rating: rating,
    status: status,
    businessId: businessId,
    listingId: listingId,
    body: body,
    createdAt: createdAt,
    editedAt: editedAt,
    photos: photos,
    reply: reply,
    helpfulCount: helpfulCount ?? this.helpfulCount,
    markedHelpful: markedHelpful ?? this.markedHelpful,
    targetName: targetName,
    targetSlug: targetSlug,
  );
}

/// Rating headline for a business (from `GET /businesses/:id`).
class RatingSummary {
  const RatingSummary({
    required this.businessId,
    required this.name,
    required this.average,
    required this.count,
    this.slug,
  });
  final String businessId;
  final String name;
  final double average;
  final int count;
  final String? slug;

  factory RatingSummary.fromJson(Map<String, dynamic> j) => RatingSummary(
    businessId: '${j['id']}',
    name: '${j['name'] ?? ''}',
    average: (j['ratingAverage'] as num?)?.toDouble() ?? 0,
    count: (j['ratingCount'] as num?)?.toInt() ?? 0,
    slug: j['slug'] as String?,
  );
}

/// Pure validation of the review form (mirrors the API limits).
abstract final class ReviewValidation {
  static const int bodyMax = 2000;
  static const int photosMax = 5;

  static String? rating(int rating) =>
      rating < 1 || rating > 5 ? 'Choose a star rating from 1 to 5.' : null;

  static String? body(String? text) => (text ?? '').trim().length > bodyMax
      ? 'Your review can be at most $bodyMax characters.'
      : null;
}
