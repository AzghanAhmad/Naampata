import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../features/auth/presentation/widgets/verification_banner.dart';
import '../../features/businesses/presentation/my_business_providers.dart';
import '../../features/notifications/presentation/notifications_providers.dart';
import '../../features/saved/presentation/saved_providers.dart';
import '../../shared/widgets/widgets.dart';
import '../theme/app_colors.dart';
import 'app_header.dart';
import 'routes.dart';

/// Bottom navigation shell: Home, Search, Saved, Notifications, Profile.
/// Hosts the offline banner and the unverified-account banner above the
/// current tab.
///
/// Back button: pushed screens pop normally (handled by the inner navigators);
/// on a non-Home tab root it goes to Home; on the Home root it asks
/// "Exit NAAMPATA?" and only then closes the app. An open drawer closes first.
class AppShell extends ConsumerStatefulWidget {
  const AppShell({super.key, required this.navigationShell});
  final StatefulNavigationShell navigationShell;

  @override
  ConsumerState<AppShell> createState() => _AppShellState();

  static const _tabs = [
    (Icons.home_outlined, Icons.home_rounded, 'Home'),
    (Icons.search_rounded, Icons.search_rounded, 'Search'),
    (Icons.bookmark_border_rounded, Icons.bookmark_rounded, 'Saved'),
    (Icons.notifications_none_rounded, Icons.notifications_rounded, 'Notifications'),
    (Icons.person_outline_rounded, Icons.person_rounded, 'Profile'),
  ];

  /// Adds the unread badge to the Notifications tab only.
  static Widget _tabIcon(IconData icon, String label, int unread) {
    if (label != 'Notifications' || unread <= 0) return Icon(icon);
    return Badge(label: Text(unread > 99 ? '99+' : '$unread'), child: Icon(icon));
  }
}

class _AppShellState extends ConsumerState<AppShell> with WidgetsBindingObserver {
  final _scaffoldKey = GlobalKey<ScaffoldState>();
  bool _exitDialogOpen = false;

  StatefulNavigationShell get navigationShell => widget.navigationShell;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  /// Anything that can go stale while the app was in the background.
  void _refreshStale() {
    invalidateEngagementLists(ref);
    ref.invalidate(myBusinessProvider);
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) _refreshStale();
  }

  Future<void> _onBack() async {
    final scaffold = _scaffoldKey.currentState;
    if (scaffold != null && scaffold.isDrawerOpen) {
      scaffold.closeDrawer();
      return;
    }
    if (navigationShell.currentIndex != 0) {
      navigationShell.goBranch(0);
      return;
    }
    if (_exitDialogOpen) return;
    _exitDialogOpen = true;
    final exit = await showConfirmDialog(
      context,
      title: 'Exit NAAMPATA?',
      message: 'Do you want to close the app?',
      confirmLabel: 'Exit',
      cancelLabel: 'Stay',
    );
    _exitDialogOpen = false;
    if (exit) await SystemNavigator.pop();
  }

  void _onTab(int i) {
    // Saved and Home data are cached by the IndexedStack: refetch on show.
    if (i == 2) invalidateEngagementLists(ref);
    if (i == 0) ref.invalidate(myBusinessProvider);
    navigationShell.goBranch(i, initialLocation: i == navigationShell.currentIndex);
  }

  @override
  Widget build(BuildContext context) {
    // Badge hook: unread count for the Notifications tab (0 for guests).
    final unread = ref.watch(unreadNotificationsProvider);
    return PopScope(
      canPop: false,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop) _onBack();
      },
      child: Scaffold(
        key: _scaffoldKey,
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
                    onDestinationSelected: _onTab,
                    destinations: [
                      for (final (icon, selected, label) in AppShell._tabs)
                        NavigationDestination(
                          icon: AppShell._tabIcon(icon, label, unread),
                          selectedIcon: AppShell._tabIcon(selected, label, unread),
                          label: label,
                        ),
                    ],
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
