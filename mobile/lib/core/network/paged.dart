/// Result of an unwrapped API call: `data` plus optional `meta`.
class ApiResponse {
  const ApiResponse(this.data, [this.meta]);
  final Object? data;
  final Map<String, dynamic>? meta;
}

/// One page of a `page/limit` list endpoint.
class Paged<T> {
  const Paged({
    required this.items,
    required this.page,
    required this.limit,
    required this.total,
    required this.totalPages,
    this.meta = const {},
  });

  final List<T> items;
  final int page;
  final int limit;
  final int total;
  final int totalPages;

  /// Full raw meta (search adds `facets`, `didYouMean`, `corrected`).
  final Map<String, dynamic> meta;

  bool get hasMore => page < totalPages;
  bool get isEmpty => items.isEmpty;

  static const empty = Paged<Never>(items: [], page: 1, limit: 20, total: 0, totalPages: 0);

  /// Parses `data` (a list) + `meta`.
  factory Paged.fromResponse(ApiResponse res, T Function(Map<String, dynamic> json) fromJson) {
    final raw = res.data;
    final list = raw is List ? raw : const [];
    final items = list.whereType<Map>().map((e) => fromJson(Map<String, dynamic>.from(e))).toList();
    final meta = res.meta ?? const <String, dynamic>{};
    int asInt(Object? v, int fallback) => v is num ? v.toInt() : (int.tryParse('$v') ?? fallback);
    final page = asInt(meta['page'], 1);
    final limit = asInt(meta['limit'], items.length);
    final total = asInt(meta['total'], items.length);
    final totalPages = asInt(meta['totalPages'], limit > 0 ? (total / limit).ceil() : 1);
    return Paged(
      items: items,
      page: page,
      limit: limit,
      total: total,
      totalPages: totalPages,
      meta: meta,
    );
  }

  Paged<R> map<R>(R Function(T) f) => Paged<R>(
    items: items.map(f).toList(),
    page: page,
    limit: limit,
    total: total,
    totalPages: totalPages,
    meta: meta,
  );
}
