import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import 'core/routing/app_router.dart';
import 'core/theme/app_theme.dart';

/// Root widget. Provider overrides (config, prefs) are set in `main.dart`.
class NaampataApp extends ConsumerWidget {
  const NaampataApp({super.key, this.useGoogleFonts = true});
  final bool useGoogleFonts;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    return MaterialApp.router(
      title: 'NAAMPATA',
      debugShowCheckedModeBanner: false,
      theme: AppTheme.light(useGoogleFonts: useGoogleFonts),
      themeMode: ThemeMode.light,
      routerConfig: ref.watch(appRouterProvider),
      // Large system fonts are allowed, but capped so layouts stay usable.
      builder: (context, child) {
        final mq = MediaQuery.of(context);
        return MediaQuery(
          data: mq.copyWith(textScaler: mq.textScaler.clamp(maxScaleFactor: 1.6)),
          child: child ?? const SizedBox.shrink(),
        );
      },
    );
  }
}
