import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../features/auth/presentation/auth_controller.dart';
import '../../features/notifications/presentation/notifications_providers.dart';
import '../../shared/widgets/widgets.dart';
import '../theme/app_colors.dart';
import 'routes.dart';

/// Confirms, then signs out (header and drawer).
Future<void> confirmHeaderSignOut(BuildContext context, WidgetRef ref) async {
  final ok = await showConfirmDialog(
    context,
    title: 'Sign out of NAAMPATA?',
    message: 'You can sign in again any time.',
    confirmLabel: 'Sign out',
  );
  if (ok) await ref.read(authControllerProvider.notifier).signOut();
}

/// Shared orange header of the five tab roots: menu icon (leftmost, opens the left
/// drawer), logo, then bell and sign out / sign in on the right.
class AppHeader extends ConsumerWidget implements PreferredSizeWidget {
  const AppHeader({super.key, this.returnTo = Routes.home});

  /// Where "Sign in" returns to (the current tab root).
  final String returnTo;

  @override
  Size get preferredSize => const Size.fromHeight(kToolbarHeight);

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final signedIn = ref.watch(isSignedInProvider);
    final unread = ref.watch(unreadNotificationsProvider);
    return AppBar(
      backgroundColor: AppColors.brand500,
      foregroundColor: Colors.white,
      surfaceTintColor: Colors.transparent,
      elevation: 0,
      scrolledUnderElevation: 0,
      automaticallyImplyLeading: false,
      systemOverlayStyle: SystemUiOverlayStyle.light.copyWith(statusBarColor: Colors.transparent),
      leading: Builder(
        builder: (ctx) => IconButton(
          key: const Key('header-menu'),
          tooltip: 'Menu',
          icon: const Icon(Icons.menu_rounded),
          onPressed: () {
            final s = Scaffold.of(ctx);
            s.isDrawerOpen ? s.closeDrawer() : s.openDrawer();
          },
        ),
      ),
      titleSpacing: 4,
      title: Align(
        alignment: Alignment.centerLeft,
        child: Semantics(
          button: true,
          label: 'NAAMPATA home',
          child: InkWell(
            key: const Key('header-logo'),
            onTap: () => context.go(Routes.home),
            child: Image.asset(
              'assets/images/logo-white.png',
              height: 28,
              fit: BoxFit.contain,
              alignment: Alignment.centerLeft,
              errorBuilder: (_, _, _) => const Text(
                'NAAMPATA',
                style: TextStyle(color: Colors.white, fontWeight: FontWeight.w800),
              ),
            ),
          ),
        ),
      ),
      actionsIconTheme: const IconThemeData(color: Colors.white),
      actions: [
        IconButton(
          key: const Key('header-bell'),
          tooltip: 'Notifications',
          onPressed: () => context.go(Routes.notifications),
          icon: unread > 0
              ? Badge(
                  label: Text(unread > 99 ? '99+' : '$unread'),
                  child: const Icon(Icons.notifications_none_rounded),
                )
              : const Icon(Icons.notifications_none_rounded),
        ),
        if (signedIn)
          IconButton(
            key: const Key('header-logout'),
            tooltip: 'Sign out',
            icon: const Icon(Icons.logout_rounded),
            onPressed: () => confirmHeaderSignOut(context, ref),
          )
        else
          IconButton(
            key: const Key('header-signin'),
            tooltip: 'Sign in',
            icon: const Icon(Icons.login_rounded),
            onPressed: () => context.go(Routes.loginReturning(returnTo)),
          ),
        const SizedBox(width: 4),
      ],
    );
  }
}

/// Side menu opened from the header's menu icon.
class AppDrawer extends ConsumerWidget {
  const AppDrawer({super.key});

  static const _items = <(IconData, String, String, bool)>[
    (Icons.home_outlined, 'Home', Routes.home, false),
    (Icons.search_rounded, 'Search', Routes.search, false),
    (Icons.bookmark_border_rounded, 'Saved', Routes.saved, false),
    (Icons.notifications_none_rounded, 'Notifications', Routes.notifications, false),
    (Icons.chat_bubble_outline_rounded, 'Messages', '/chat', true),
    (Icons.assignment_outlined, 'My requests', '/requests', true),
    (Icons.star_outline_rounded, 'My reviews', '/account/reviews', true),
    (Icons.storefront_outlined, 'My business', '/my-business', true),
    (Icons.workspace_premium_outlined, 'Plans', '/plans', false),
    (Icons.support_agent_rounded, 'Support', '/support', false),
    (Icons.settings_outlined, 'Settings', '/settings', true),
    (Icons.person_outline_rounded, 'Profile', Routes.profile, false),
  ];

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final user = ref.watch(currentUserProvider);
    final t = Theme.of(context).textTheme;

    void go(String path, {required bool needsAuth}) {
      Navigator.of(context).pop();
      final router = GoRouter.of(context);
      if (needsAuth && user == null) {
        router.go(Routes.loginReturning(path));
      } else if (Routes.tabRoots.contains(path)) {
        router.go(path);
      } else {
        router.push(path);
      }
    }

    return Drawer(
      child: SafeArea(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Container(
              key: const Key('drawer-header'),
              width: double.infinity,
              color: AppColors.brand500,
              padding: const EdgeInsets.fromLTRB(20, 20, 20, 16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Image.asset(
                    'assets/images/logo-white.png',
                    height: 30,
                    fit: BoxFit.contain,
                    errorBuilder: (_, _, _) => const SizedBox(height: 30),
                  ),
                  const SizedBox(height: 14),
                  Text(
                    user == null ? 'Welcome' : user.displayName,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: t.titleMedium?.copyWith(
                      color: Colors.white,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                  if (user != null)
                    Text(
                      user.email,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: t.bodySmall?.copyWith(color: Colors.white),
                    ),
                ],
              ),
            ),
            Expanded(
              child: ListView(
                padding: EdgeInsets.zero,
                children: [
                  for (final (icon, label, path, needsAuth) in _items)
                    ListTile(
                      key: Key('drawer-$label'),
                      leading: Icon(icon, color: AppColors.navy700),
                      title: Text(label),
                      onTap: () => go(path, needsAuth: needsAuth),
                    ),
                ],
              ),
            ),
            const Divider(height: 1),
            if (user != null)
              ListTile(
                key: const Key('drawer-signout'),
                leading: const Icon(Icons.logout_rounded, color: AppColors.danger),
                title: const Text('Sign out'),
                onTap: () async {
                  await confirmHeaderSignOut(context, ref);
                  if (context.mounted) Navigator.of(context).pop();
                },
              )
            else ...[
              ListTile(
                key: const Key('drawer-signin'),
                leading: const Icon(Icons.login_rounded, color: AppColors.navy700),
                title: const Text('Sign in'),
                onTap: () {
                  Navigator.of(context).pop();
                  GoRouter.of(context).go(Routes.loginReturning(Routes.home));
                },
              ),
              ListTile(
                key: const Key('drawer-join'),
                leading: const Icon(Icons.person_add_alt_1_outlined, color: AppColors.navy700),
                title: const Text('Join'),
                onTap: () {
                  Navigator.of(context).pop();
                  GoRouter.of(context).go(Routes.registerReturning(Routes.home));
                },
              ),
            ],
            const SizedBox(height: 8),
          ],
        ),
      ),
    );
  }
}
