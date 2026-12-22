import 'package:material_ui/material_ui.dart';

import '../../core/theme/app_colors.dart';
import 'network_image_box.dart';

/// Round avatar: image when available, otherwise initials on brand tint.
class AppAvatar extends StatelessWidget {
  const AppAvatar({super.key, this.imageUrl, this.name = '', this.size = 40});

  final String? imageUrl;
  final String name;
  final double size;

  String get _initials {
    final parts = name.trim().split(RegExp(r'\s+')).where((e) => e.isNotEmpty);
    if (parts.isEmpty) return '?';
    final first = parts.first[0];
    final last = parts.length > 1 ? parts.last[0] : '';
    return (first + last).toUpperCase();
  }

  @override
  Widget build(BuildContext context) {
    if (imageUrl != null && imageUrl!.isNotEmpty) {
      return NetworkImageBox(
        url: imageUrl,
        width: size,
        height: size,
        radius: size / 2,
        fallbackIcon: Icons.person_outline,
        semanticLabel: name.isEmpty ? 'Profile photo' : 'Photo of $name',
      );
    }
    return Semantics(
      label: name.isEmpty ? 'Profile' : name,
      child: Container(
        width: size,
        height: size,
        alignment: Alignment.center,
        decoration: const BoxDecoration(color: AppColors.brand100, shape: BoxShape.circle),
        child: Text(
          _initials,
          style: TextStyle(
            color: AppColors.brand700,
            fontWeight: FontWeight.w600,
            fontSize: size * 0.38,
          ),
        ),
      ),
    );
  }
}
