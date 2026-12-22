import 'package:cached_network_image/cached_network_image.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/theme/app_colors.dart';

/// Cached network image with a neutral placeholder and a safe error state.
class NetworkImageBox extends StatelessWidget {
  const NetworkImageBox({
    super.key,
    required this.url,
    this.width,
    this.height,
    this.fit = BoxFit.cover,
    this.radius = 12,
    this.fallbackIcon = Icons.image_outlined,
    this.semanticLabel,
  });

  final String? url;
  final double? width;
  final double? height;
  final BoxFit fit;
  final double radius;
  final IconData fallbackIcon;
  final String? semanticLabel;

  @override
  Widget build(BuildContext context) {
    Widget box(Widget child) => ClipRRect(
      borderRadius: BorderRadius.circular(radius),
      child: SizedBox(width: width, height: height, child: child),
    );
    final placeholder = ColoredBox(
      color: AppColors.slate100,
      child: Center(child: Icon(fallbackIcon, color: AppColors.placeholder)),
    );
    final u = url;
    if (u == null || u.isEmpty) return box(placeholder);
    return Semantics(
      image: true,
      label: semanticLabel,
      child: box(
        CachedNetworkImage(
          imageUrl: u,
          fit: fit,
          fadeInDuration: const Duration(milliseconds: 150),
          placeholder: (_, _) => const ColoredBox(color: AppColors.slate100),
          errorWidget: (_, _, _) => placeholder,
        ),
      ),
    );
  }
}
