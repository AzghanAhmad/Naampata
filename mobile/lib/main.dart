import 'package:flutter/foundation.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'app.dart';
import 'core/config/app_config.dart';
import 'core/providers.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await initializeDateFormatting('en_GB');
  final prefs = await SharedPreferences.getInstance();
  final config = AppConfig.fromEnvironment();
  if (kDebugMode) debugPrint('NAAMPATA ${config.env.name} -> ${config.apiBaseUrl}');

  runApp(
    ProviderScope(
      // Failed providers are not retried silently: the UI shows the error
      // with a Retry button.
      retry: (_, _) => null,
      overrides: [
        appConfigProvider.overrideWithValue(config),
        sharedPreferencesProvider.overrideWithValue(prefs),
      ],
      child: const NaampataApp(),
    ),
  );
}
