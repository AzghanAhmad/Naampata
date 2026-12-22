import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../features/auth/presentation/widgets/verification_banner.dart';
import '../../features/notifications/presentation/notifications_providers.dart';
import '../../shared/widgets/widgets.dart';
import '../theme/app_colors.dart';
import 'app_header.dart';
import 'routes.dart';

/// Bottom navigation shell: Home, Search, Saved, Notifications, Profile.
/// Hosts the offline banner and the unverified-account banner above the
/// current tab.
class AppShell extends ConsumerWidget {
  const AppShell({super.key, required this.navigationShell});
  final StatefulNavigationShell navigationShell;

  static const _tabs = [
    (Icons.home_outlined, Icons.home_rounded, 'Home'),
    (Icons.search_rounded, Icons.search_rounded, 'Search'),
    (Icons.bookmark_border_rounded, Icons.bookmark_rounded, 'Saved'),
    (Icons.notifications_none_rounded, Icons.notifications_rounded, 'Notifications'),
    (Icons.person_outline_rounded, Icons.person_rounded, 'Profile'),
  ];

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    // Badge hook: unread count for the Notifications tab (0 for guests).
    final unread = ref.watch(unreadNotificationsProvider);
    return Scaffold(
      appBar: AppHeader(returnTo: Routes.tabRoots[navigationShell.currentIndex]),
      drawer: const AppDrawer(),
      body: Column(
        children: [
          const Column(children: [OfflineBanner(), VerificationBanner()]),
          Expanded(child: navigationShell),
        ],
      ),
      bottomNavigationBar: SafeArea(
        top: false,
        child: Padding(
          padding: const EdgeInsets.fromLTRB(12, 4, 12, 8),
          child: Material(
            color: AppColors.surface,
            elevation: 3,
            shadowColor: Colors.black26,
            borderRadius: BorderRadius.circular(20),
            clipBehavior: Clip.antiAlias,
            // Labels keep a fixed size so "Notifications" always fits.
            child: MediaQuery.withClampedTextScaling(
              maxScaleFactor: 1.0,
              child: NavigationBarTheme(
                data: NavigationBarTheme.of(context).copyWith(
                  height: 64,
                  labelTextStyle: WidgetStateProperty.resolveWith(
                    (s) => TextStyle(
                      fontSize: 10.5,
                      letterSpacing: -0.1,
                      fontWeight: s.contains(WidgetState.selected)
                          ? FontWeight.w700
                          : FontWeight.w500,
                      color: s.contains(WidgetState.selected)
                          ? AppColors.brand700
                          : AppColors.muted,
                    ),
                  ),
                ),
                child: NavigationBar(
                  labelBehavior: NavigationDestinationLabelBehavior.alwaysShow,
                  selectedIndex: navigationShell.currentIndex,
                  onDestinationSelected: (i) => navigationShell.goBranch(
                    i,
                    initialLocation: i == navigationShell.currentIndex,
                  ),
                  destinations: [
                    for (final (icon, selected, label) in _tabs)
                      NavigationDestination(
                        icon: _tabIcon(icon, label, unread),
                        selectedIcon: _tabIcon(selected, label, unread),
                        label: label,
                      ),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }

  /// Adds the unread badge to the Notifications tab only.
  static Widget _tabIcon(IconData icon, String label, int unread) {
    if (label != 'Notifications' || unread <= 0) return Icon(icon);
    return Badge(label: Text(unread > 99 ? '99+' : '$unread'), child: Icon(icon));
  }
}
