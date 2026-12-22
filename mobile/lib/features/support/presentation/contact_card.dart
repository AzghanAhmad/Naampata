import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../../core/theme/app_colors.dart';
import '../../../shared/extensions/formatting.dart';
import '../../../shared/widgets/widgets.dart';
import '../../profile/presentation/url_opener.dart';
import '../domain/support_models.dart';

/// Static "Contact us" details (same as the website contact page).
class ContactCard extends ConsumerWidget {
  const ContactCard({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    Future<void> open(Uri uri) async {
      final ok = await ref.read(urlOpenerProvider)(uri);
      if (!ok && context.mounted) {
        AppToast.show(context, "We couldn't open that on this device.", error: true);
      }
    }

    return AppCard(
      padding: const EdgeInsets.symmetric(vertical: 8, horizontal: 4),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(12, 8, 12, 4),
            child: Text(
              'Contact us',
              style: Theme.of(context).textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w600),
            ),
          ),
          _row(
            Icons.mail_outline_rounded,
            SupportInfo.email,
            () => open(Uri(scheme: 'mailto', path: SupportInfo.email)),
          ),
          _row(
            Icons.phone_outlined,
            formatPhoneDisplay(SupportInfo.phone),
            () => open(Uri(scheme: 'tel', path: phoneForUri(SupportInfo.phone))),
          ),
          _row(Icons.place_outlined, SupportInfo.address, null),
        ],
      ),
    );
  }

  Widget _row(IconData icon, String text, VoidCallback? onTap) => ListTile(
    minTileHeight: 48,
    leading: Icon(icon, color: AppColors.muted),
    title: Text(text),
    onTap: onTap,
  );
}
