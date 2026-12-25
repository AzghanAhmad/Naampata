import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../../core/providers.dart';
import '../../../core/routing/routes.dart';
import '../../../core/theme/app_colors.dart';
import '../../../shared/widgets/widgets.dart';
import '../../auth/domain/auth_models.dart';
import '../../auth/presentation/auth_controller.dart';
import '../domain/profile_models.dart';
import 'url_opener.dart';

/// Confirms, then signs out. Shared by Profile and Settings.
Future<void> confirmSignOut(BuildContext context, WidgetRef ref) async {
  final ok = await showConfirmDialog(
    context,
    title: 'Sign out?',
    message: 'You can sign in again any time.',
    confirmLabel: 'Sign out',
  );
  if (ok) await ref.read(authControllerProvider.notifier).signOut();
}

/// Profile tab root. Works for guests (sign-in card + public links) and
/// signed-in users. Sign out is in the app bar AND at the bottom, and never
/// depends on a network call to show.
class ProfileScreen extends ConsumerWidget {
  const ProfileScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final user = ref.watch(currentUserProvider);
    final auth = ref.watch(authStateProvider);
    return Scaffold(
      body: SafeArea(
        child: switch (auth) {
          AuthUnknown() => const LoadingView(),
          AuthSessionOffline() => ErrorState(
            error: auth.reason,
            title: "Can't reach NAAMPATA",
            onRetry: () => ref.read(authControllerProvider.notifier).retryRestore(),
          ),
          _ => user == null ? const _GuestBody() : _SignedInBody(user: user),
        },
      ),
    );
  }
}

class _GuestBody extends StatelessWidget {
  const _GuestBody();

  @override
  Widget build(BuildContext context) {
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        AppCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                'Join NAAMPATA',
                style: Theme.of(context).textTheme.titleMedium
                    ?.copyWith(fontWeight: FontWeight.w600),
              ),
              const SizedBox(height: 4),
              const Text('Sign in to save businesses, write reviews and message businesses.'),
              const SizedBox(height: 16),
              AppButton(
                label: 'Sign in',
                onPressed: () => context.go(Routes.loginReturning(Routes.profile)),
              ),
              const SizedBox(height: 8),
              AppButton(
                label: 'Join',
                variant: AppButtonVariant.outline,
                onPressed: () => context.go(Routes.registerReturning(Routes.profile)),
              ),
            ],
          ),
        ),
        const SizedBox(height: 16),
        _MenuCard(
          items: [
            _MenuItem(
              Icons.support_agent_rounded,
              'Support',
              onTap: () => context.push('/support'),
            ),
          ],
        ),
        const SizedBox(height: 16),
        const WebLinksSection(),
      ],
    );
  }
}

class _SignedInBody extends ConsumerWidget {
  const _SignedInBody({required this.user});
  final AppUser user;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        AppCard(
          onTap: () => context.push('/profile/edit'),
          child: Row(
            children: [
              AppAvatar(name: user.fullName, imageUrl: user.avatarUrl, size: 64),
              const SizedBox(width: 16),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      user.displayName,
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: Theme.of(context).textTheme.titleMedium
                          ?.copyWith(fontWeight: FontWeight.w600),
                    ),
                    Text(
                      user.email,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: Theme.of(context).textTheme.bodyMedium
                          ?.copyWith(color: AppColors.muted),
                    ),
                    const SizedBox(height: 6),
                    user.isUnverified
                        ? const AppBadge('Email not verified', tone: BadgeTone.warning)
                        : const AppBadge('Verified', tone: BadgeTone.success),
                  ],
                ),
              ),
              const Icon(Icons.chevron_right_rounded, color: AppColors.muted),
            ],
          ),
        ),
        if (user.isUnverified)
          const Padding(
            padding: EdgeInsets.only(top: 8),
            child: Text(
              'Verify your email to post, review or message. Use "Resend email" in the banner above.',
              style: TextStyle(color: AppColors.muted),
            ),
          ),
        const SizedBox(height: 16),
        _MenuCard(
          items: [
            _MenuItem(
              Icons.storefront_outlined,
              'My business',
              onTap: () => context.push('/my-business'),
            ),
            _MenuItem(
              Icons.star_outline_rounded,
              'My reviews',
              onTap: () => context.push('/account/reviews'),
            ),
            _MenuItem(
              Icons.assignment_outlined,
              'My requests',
              onTap: () => context.push('/requests'),
            ),
            _MenuItem(
              Icons.chat_bubble_outline_rounded,
              'Messages',
              onTap: () => context.push('/chat'),
            ),
            _MenuItem(
              Icons.bookmark_border_rounded,
              'Saved & following',
              onTap: () => context.go(Routes.saved),
            ),
          ],
        ),
        const SizedBox(height: 16),
        _MenuCard(
          items: [
            _MenuItem(
              Icons.edit_outlined,
              'Edit profile',
              onTap: () => context.push('/profile/edit'),
            ),
            _MenuItem(
              Icons.notifications_none_rounded,
              'Notification settings',
              onTap: () => context.push('/settings/notifications'),
            ),
            _MenuItem(
              Icons.workspace_premium_outlined,
              'Plans',
              onTap: () => context.push('/plans'),
            ),
            _MenuItem(Icons.settings_outlined, 'Settings', onTap: () => context.push('/settings')),
            _MenuItem(
              Icons.support_agent_rounded,
              'Support',
              onTap: () => context.push('/support'),
            ),
          ],
        ),
        const SizedBox(height: 16),
        const WebLinksSection(),
        const SizedBox(height: 16),
        AppButton(
          label: 'Sign out',
          icon: Icons.logout_rounded,
          variant: AppButtonVariant.outline,
          onPressed: () => confirmSignOut(context, ref),
        ),
        const SizedBox(height: 8),
      ],
    );
  }
}

/// About / legal pages of the website, opened in the browser.
class WebLinksSection extends ConsumerWidget {
  const WebLinksSection({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final site = ref.watch(appConfigProvider).siteUrl;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const SectionHeader('About NAAMPATA'),
        _MenuCard(
          items: [
            for (final (label, path) in webLinks)
              _MenuItem(
                Icons.open_in_new_rounded,
                label,
                onTap: () async {
                  final ok = await ref.read(urlOpenerProvider)(Uri.parse('$site$path'));
                  if (!ok && context.mounted) {
                    AppToast.show(context, "We couldn't open the website.", error: true);
                  }
                },
              ),
          ],
        ),
      ],
    );
  }
}

class _MenuItem {
  const _MenuItem(this.icon, this.label, {required this.onTap});
  final IconData icon;
  final String label;
  final VoidCallback onTap;
}

class _MenuCard extends StatelessWidget {
  const _MenuCard({required this.items});
  final List<_MenuItem> items;

  @override
  Widget build(BuildContext context) {
    return AppCard(
      padding: EdgeInsets.zero,
      child: Column(
        children: [
          for (var i = 0; i < items.length; i++) ...[
            if (i > 0) const Divider(height: 1, indent: 56),
            ListTile(
              minTileHeight: 52,
              leading: Icon(items[i].icon, color: AppColors.navy700),
              title: Text(items[i].label),
              trailing: const Icon(Icons.chevron_right_rounded, color: AppColors.muted),
              onTap: items[i].onTap,
            ),
          ],
        ],
      ),
    );
  }
}
