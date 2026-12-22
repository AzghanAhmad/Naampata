import 'package:flutter_riverpod/misc.dart' show Override;
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import 'package:mocktail/mocktail.dart';
import 'package:naampata_mobile/core/providers.dart';
import 'package:naampata_mobile/core/theme/app_theme.dart';
import 'package:naampata_mobile/features/auth/domain/auth_models.dart';
import 'package:naampata_mobile/features/auth/presentation/auth_controller.dart';
import 'package:naampata_mobile/features/businesses/data/business_repository.dart';
import 'package:naampata_mobile/features/listings/data/listings_repository.dart';
import 'package:naampata_mobile/features/maps/data/places_repository.dart';
import 'package:naampata_mobile/features/search/data/search_repository.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'fakes.dart';

class MockSearchRepository extends Mock implements SearchRepository {}

class MockBusinessRepository extends Mock implements BusinessRepository {}

class MockListingsRepository extends Mock implements ListingsRepository {}

class MockPlacesRepository extends Mock implements PlacesRepository {}

/// Pumps [child] as the only route, with prefs, connectivity and the given
/// repository overrides. Signed out unless [signedIn].
Future<void> pumpBrowse(
  WidgetTester tester,
  Widget child, {
  List<Override> overrides = const [],
  bool signedIn = false,
  Map<String, Object> prefs = const {},
  Size size = const Size(420, 2400),
}) async {
  tester.view.physicalSize = size;
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.resetPhysicalSize);
  addTearDown(tester.view.resetDevicePixelRatio);
  SharedPreferences.setMockInitialValues(prefs);
  final sp = await SharedPreferences.getInstance();
  final router = GoRouter(
    routes: [GoRoute(path: '/', builder: (_, _) => child)],
  );
  await tester.pumpWidget(
    ProviderScope(
      retry: (_, _) => null,
      overrides: [
        sharedPreferencesProvider.overrideWithValue(sp),
        connectivityStreamProvider.overrideWith((ref) => Stream.value(true)),
        currentUserProvider.overrideWithValue(signedIn ? AppUser.fromJson(userJson()) : null),
        ...overrides,
      ],
      child: MaterialApp.router(theme: AppTheme.light(useGoogleFonts: false), routerConfig: router),
    ),
  );
  await tester.pump();
}
