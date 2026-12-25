import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart';

import '../../../core/network/api_client.dart';
import '../../../core/providers.dart';

/// Saved store copy of the Paid Plan price for a country
/// (`GET /plans/prices?country=XX`, public). Amounts are minor units.
class PlanPrices {
  const PlanPrices({
    required this.currency,
    required this.monthlyMinor,
    required this.yearlyMinor,
    this.savePercent,
  });

  final String currency;
  final int monthlyMinor;
  final int yearlyMinor;
  final int? savePercent;

  static int _digits(String currency) =>
      NumberFormat.simpleCurrency(name: currency).decimalDigits ?? 2;

  String _fmt(num minor) {
    final digits = _digits(currency);
    final value = minor / _pow10(digits);
    return NumberFormat.simpleCurrency(name: currency, decimalDigits: digits).format(value);
  }

  static num _pow10(int n) {
    var r = 1;
    for (var i = 0; i < n; i++) {
      r *= 10;
    }
    return r;
  }

  String get monthly => _fmt(monthlyMinor);
  String get yearly => _fmt(yearlyMinor);
  String get yearlyPerMonth => _fmt(yearlyMinor / 12);

  /// Null when the API has no saved price for the country.
  static PlanPrices? fromResponse(Object? data) {
    if (data is! Map) return null;
    final p = data['price'];
    if (p is! Map) return null;
    final monthly = (p['monthlyMinor'] as num?)?.toInt();
    final yearly = (p['yearlyMinor'] as num?)?.toInt();
    final currency = p['currency'];
    if (monthly == null || yearly == null || currency is! String || currency.length != 3) {
      return null;
    }
    final save = (p['savePercent'] as num?)?.toInt();
    return PlanPrices(
      currency: currency.toUpperCase(),
      monthlyMinor: monthly,
      yearlyMinor: yearly,
      savePercent: save != null && save > 0 ? save : null,
    );
  }
}

class PlansRepository {
  PlansRepository(this._api);
  final ApiClient _api;

  Future<PlanPrices?> prices(String country) async => PlanPrices.fromResponse(
    await _api.get('/plans/prices', query: {'country': country}, auth: AuthMode.none),
  );
}

final plansRepositoryProvider = Provider<PlansRepository>(
  (ref) => PlansRepository(ref.watch(apiClientProvider)),
);
