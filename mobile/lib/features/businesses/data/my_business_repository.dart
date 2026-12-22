import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/errors/api_exception.dart';
import '../../../core/network/api_client.dart';
import '../../../core/providers.dart';
import '../domain/my_business_models.dart';

/// Owner endpoints used by the My business screen (read only).
class MyBusinessRepository {
  MyBusinessRepository(this._api);
  final ApiClient _api;

  /// `GET /businesses/mine`: null when the account has no business.
  Future<MyBusiness?> mine() async {
    try {
      final data = await _api.get('/businesses/mine');
      if (data is! Map) return null;
      return MyBusiness.fromJson(Map<String, dynamic>.from(data));
    } on ApiException catch (e) {
      if (e.statusCode == 404) return null;
      rethrow;
    }
  }

  Future<BusinessStats> stats(String businessId, String window) async {
    final data = await _api.get('/businesses/$businessId/stats', query: {'window': window});
    return BusinessStats.fromJson(
      data is Map ? Map<String, dynamic>.from(data) : <String, dynamic>{'window': window},
    );
  }

  /// `GET /requests/feed/unread` -> `{count}`.
  Future<int> unreadRequests() async {
    final data = await _api.get('/requests/feed/unread');
    final c = data is Map ? data['count'] : null;
    return c is num ? c.toInt() : 0;
  }
}

final myBusinessRepositoryProvider = Provider<MyBusinessRepository>(
  (ref) => MyBusinessRepository(ref.watch(apiClientProvider)),
);
