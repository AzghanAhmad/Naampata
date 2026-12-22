import 'dart:convert';
import 'dart:math';

import 'package:shared_preferences/shared_preferences.dart';

/// Non-sensitive local preferences (NEVER tokens or personal data).
class AppPrefs {
  AppPrefs(this._prefs);

  final SharedPreferences _prefs;

  static const _viewerKey = 'naampata.viewerKey';
  static const _place = 'naampata.place';
  static const _recent = 'naampata.recentSearches';
  static const _onboarding = 'naampata.onboardingSeen';

  /// Random stable id sent as `x-viewer-key` for anonymous view attribution.
  String get viewerKey {
    final existing = _prefs.getString(_viewerKey);
    if (existing != null && existing.length >= 16) return existing;
    final rnd = Random.secure();
    final bytes = List<int>.generate(18, (_) => rnd.nextInt(256));
    final key = base64UrlEncode(bytes).replaceAll('=', '');
    _prefs.setString(_viewerKey, key);
    return key;
  }

  /// Chosen place as a JSON map (shape owned by the search/maps feature).
  Map<String, dynamic>? get place {
    final raw = _prefs.getString(_place);
    if (raw == null) return null;
    try {
      final decoded = jsonDecode(raw);
      return decoded is Map<String, dynamic> ? decoded : null;
    } catch (_) {
      return null;
    }
  }

  Future<void> setPlace(Map<String, dynamic>? value) =>
      value == null ? _prefs.remove(_place) : _prefs.setString(_place, jsonEncode(value));

  List<String> get recentSearches => _prefs.getStringList(_recent) ?? const [];

  /// Adds to the front, de-duplicates (case-insensitive), keeps max 10.
  Future<void> addRecentSearch(String query) {
    final q = query.trim();
    if (q.isEmpty) return Future.value();
    final list = [
      q,
      ...recentSearches.where((e) => e.toLowerCase() != q.toLowerCase()),
    ].take(10).toList();
    return _prefs.setStringList(_recent, list);
  }

  Future<void> removeRecentSearch(String query) =>
      _prefs.setStringList(_recent, recentSearches.where((e) => e != query).toList());

  Future<void> clearRecentSearches() => _prefs.remove(_recent);

  bool get onboardingSeen => _prefs.getBool(_onboarding) ?? false;
  Future<void> setOnboardingSeen() => _prefs.setBool(_onboarding, true);
}
