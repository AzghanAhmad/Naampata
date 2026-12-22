import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../../core/errors/api_exception.dart';
import '../../../core/providers.dart';
import '../../../core/theme/app_colors.dart';
import '../../../shared/widgets/widgets.dart';
import '../../auth/domain/auth_models.dart';
import '../../auth/presentation/auth_controller.dart';
import '../../profile/presentation/profile_screen.dart' show confirmSignOut;
import 'settings_providers.dart';

/// `/settings` hub.
class SettingsScreen extends ConsumerWidget {
  const SettingsScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final user = ref.watch(currentUserProvider);
    final config = ref.watch(appConfigProvider);
    if (user == null) {
      return Scaffold(
        appBar: AppBar(title: const Text('Settings')),
        body: const LoadingView(),
      );
    }
    return Scaffold(
      appBar: AppBar(title: const Text('Settings')),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            const SectionHeader('Account'),
            AppCard(
              padding: EdgeInsets.zero,
              child: Column(
                children: [
                  ListTile(
                    minTileHeight: 52,
                    leading: const Icon(Icons.mail_outline_rounded, color: AppColors.navy700),
                    title: const Text('Email'),
                    subtitle: Text(user.email),
                  ),
                  const Divider(height: 1, indent: 56),
                  Padding(
                    padding: const EdgeInsets.fromLTRB(16, 12, 16, 12),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text('Sign-in methods', style: Theme.of(context).textTheme.bodyMedium),
                        const SizedBox(height: 8),
                        Wrap(
                          spacing: 8,
                          runSpacing: 8,
                          children: [
                            for (final m in user.signInMethods)
                              Chip(
                                avatar: Icon(_methodIcon(m), size: 18),
                                label: Text(_methodLabel(m)),
                              ),
                          ],
                        ),
                        const SizedBox(height: 8),
                        Text(
                          'Adding or removing Google or Apple sign-in is not available in the app yet.',
                          style: Theme.of(context).textTheme.bodySmall
                              ?.copyWith(color: AppColors.muted),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 16),
            const SectionHeader('Security'),
            AppCard(
              padding: EdgeInsets.zero,
              child: Column(
                children: [
                  if (user.hasPassword) ...[
                    _tile(context, Icons.password_rounded, 'Change password', '/settings/password'),
                    const Divider(height: 1, indent: 56),
                  ],
                  _tile(
                    context,
                    Icons.devices_rounded,
                    'Where you are signed in',
                    '/settings/security',
                  ),
                  const Divider(height: 1, indent: 56),
                  _tile(context, Icons.history_rounded, 'Account activity', '/settings/activity'),
                ],
              ),
            ),
            const SizedBox(height: 16),
            const SectionHeader('Notifications'),
            AppCard(
              padding: EdgeInsets.zero,
              child: Column(
                children: [
                  _tile(
                    context,
                    Icons.notifications_none_rounded,
                    'Notification preferences',
                    '/settings/notifications',
                  ),
                  const Divider(height: 1, indent: 56),
                  const _MarketingSwitch(),
                ],
              ),
            ),
            const SizedBox(height: 16),
            const SectionHeader('Your data'),
            AppCard(
              padding: EdgeInsets.zero,
              child: Column(
                children: [
                  _tile(context, Icons.download_rounded, 'Download my data', '/settings/data'),
                  const Divider(height: 1, indent: 56),
                  ListTile(
                    minTileHeight: 52,
                    leading: const Icon(Icons.delete_outline_rounded, color: AppColors.danger),
                    title: const Text('Delete account', style: TextStyle(color: AppColors.danger)),
                    trailing: const Icon(Icons.chevron_right_rounded, color: AppColors.muted),
                    onTap: () => context.push('/settings/delete'),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 16),
            const SectionHeader('About this app'),
            AppCard(
              padding: EdgeInsets.zero,
              child: ListTile(
                minTileHeight: 52,
                leading: const Icon(Icons.info_outline_rounded, color: AppColors.navy700),
                title: const Text('NAAMPATA'),
                subtitle: Text(
                  'Version ${config.appVersion}'
                  '${config.isProd ? '' : ' (${config.env.name})'}',
                ),
              ),
            ),
            const SizedBox(height: 24),
            AppButton(
              label: 'Sign out',
              icon: Icons.logout_rounded,
              variant: AppButtonVariant.outline,
              onPressed: () => confirmSignOut(context, ref),
            ),
            const SizedBox(height: 8),
          ],
        ),
      ),
    );
  }

  static Widget _tile(BuildContext context, IconData icon, String label, String route) => ListTile(
    minTileHeight: 52,
    leading: Icon(icon, color: AppColors.navy700),
    title: Text(label),
    trailing: const Icon(Icons.chevron_right_rounded, color: AppColors.muted),
    onTap: () => context.push(route),
  );

  static IconData _methodIcon(SignInMethod m) => switch (m) {
    SignInMethod.email => Icons.alternate_email_rounded,
    SignInMethod.google => Icons.g_mobiledata_rounded,
    SignInMethod.apple => Icons.apple_rounded,
  };

  static String _methodLabel(SignInMethod m) => switch (m) {
    SignInMethod.email => 'Email and password',
    SignInMethod.google => 'Google',
    SignInMethod.apple => 'Apple',
  };
}

class _MarketingSwitch extends ConsumerStatefulWidget {
  const _MarketingSwitch();

  @override
  ConsumerState<_MarketingSwitch> createState() => _MarketingSwitchState();
}

class _MarketingSwitchState extends ConsumerState<_MarketingSwitch> {
  bool? _pending;

  Future<void> _set(bool v) async {
    if (!ref.read(isOnlineProvider)) {
      AppToast.error(context, ApiException.noNetwork);
      return;
    }
    setState(() => _pending = v);
    try {
      await ref.read(settingsRepositoryProvider).setMarketing(v);
      await ref.read(authControllerProvider.notifier).refreshUser();
    } on ApiException catch (e) {
      if (mounted) AppToast.error(context, e);
    } finally {
      if (mounted) setState(() => _pending = null);
    }
  }

  @override
  Widget build(BuildContext context) {
    final saved = ref.watch(currentUserProvider)?.marketingOptIn ?? false;
    return SwitchListTile(
      secondary: const Icon(Icons.campaign_outlined, color: AppColors.navy700),
      title: const Text('Marketing emails'),
      subtitle: const Text('Offers and news from NAAMPATA'),
      value: _pending ?? saved,
      onChanged: _pending == null ? _set : null,
    );
  }
}
