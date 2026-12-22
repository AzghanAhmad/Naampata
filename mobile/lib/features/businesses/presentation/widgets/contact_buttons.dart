import 'package:material_ui/material_ui.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../../../core/theme/app_colors.dart';
import '../../../../shared/extensions/formatting.dart';
import '../../../../shared/widgets/widgets.dart';

/// Contact URIs (pure, unit-tested). Phone keeps E.164 for `tel:`/`sms:`.
abstract final class ContactUris {
  static Uri call(String phone) => Uri(scheme: 'tel', path: phoneForUri(phone));
  static Uri sms(String phone) => Uri(scheme: 'sms', path: phoneForUri(phone));
  static Uri whatsApp(String number) => Uri.parse(whatsAppUrl(number));
  static Uri email(String address) => Uri(scheme: 'mailto', path: address.trim());
}

Future<void> launchContact(BuildContext context, Uri uri) async {
  final ok = await launchUrl(uri, mode: LaunchMode.externalApplication);
  if (!ok && context.mounted) {
    AppToast.show(context, "Couldn't open that on this phone.", error: true);
  }
}

/// Call / SMS / WhatsApp / Email: ONLY the ones the business has.
class ContactButtons extends StatelessWidget {
  const ContactButtons({
    super.key,
    this.phone,
    this.whatsapp,
    this.email,
    this.countryCode,
    this.compact = false,
  });

  final String? phone;
  final String? whatsapp;
  final String? email;
  final String? countryCode;
  final bool compact;

  bool _has(String? v) => v != null && v.trim().isNotEmpty;

  @override
  Widget build(BuildContext context) {
    final items = <Widget>[
      if (_has(phone)) ...[
        _btn(
          context,
          Icons.call_outlined,
          'Call',
          ContactUris.call(phone!),
          tooltip: formatPhoneDisplay(phone, countryCode: countryCode),
        ),
        _btn(context, Icons.sms_outlined, 'SMS', ContactUris.sms(phone!)),
      ],
      if (_has(whatsapp))
        _btn(context, Icons.chat_outlined, 'WhatsApp', ContactUris.whatsApp(whatsapp!)),
      if (_has(email))
        _btn(context, Icons.mail_outline_rounded, 'Email', ContactUris.email(email!)),
    ];
    if (items.isEmpty) return const SizedBox.shrink();
    return Wrap(spacing: 8, runSpacing: 8, children: items);
  }

  Widget _btn(BuildContext context, IconData icon, String label, Uri uri, {String? tooltip}) =>
      Tooltip(
        message: tooltip ?? label,
        child: ConstrainedBox(
          constraints: const BoxConstraints(minHeight: 48, minWidth: 48),
          child: OutlinedButton.icon(
            onPressed: () => launchContact(context, uri),
            icon: Icon(icon, size: 18),
            label: Text(label),
            style: OutlinedButton.styleFrom(
              minimumSize: const Size(48, 48),
              padding: EdgeInsets.symmetric(horizontal: compact ? 10 : 14),
              foregroundColor: AppColors.navy900,
            ),
          ),
        ),
      );
}
